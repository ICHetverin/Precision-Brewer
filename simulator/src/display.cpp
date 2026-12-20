#include "display.hpp"
#include "stand.hpp"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <optional>
#include <stdexcept>
#include <string>
#include <SDL.h>
#include <lvgl.h>
#include <src/drivers/sdl/lv_sdl_mouse.h>
#include <src/drivers/sdl/lv_sdl_window.h>

namespace brewer {
namespace {

using namespace std::chrono_literals;

const char* instruction(Phase phase)
{
    switch (phase) {
    case Phase::idle: return "Load a recipe";
    case Phase::ready: return "Ready to start";
    case Phase::armed: return "Waiting for first pour";
    case Phase::pour: return "Pour water";
    case Phase::pause: return "Pause";
    case Phase::drain: return "Wait for drawdown";
    case Phase::done: return "Brew complete";
    }
    return "";
}

int handleQuit(void* data, SDL_Event* event)
{
    if (event->type == SDL_QUIT) {
        *static_cast<std::atomic<bool>*>(data) = true;
        return 0;
    }
    return 1;
}

class Buzzer {
public:
    Buzzer()
    {
        if (SDL_InitSubSystem(SDL_INIT_AUDIO) != 0) {
            return;
        }
        SDL_AudioSpec format{};
        format.freq = 48000;
        format.format = AUDIO_S16SYS;
        format.channels = 1;
        format.samples = 1024;
        device_ = SDL_OpenAudioDevice(nullptr, 0, &format, nullptr, 0);
        if (device_) {
            SDL_PauseAudioDevice(device_, 0);
        }
    }

    ~Buzzer()
    {
        if (device_) {
            SDL_CloseAudioDevice(device_);
        }
    }

    void signal(Phase phase)
    {
        if (!device_) {
            return;
        }
        std::array<std::int16_t, 4800> samples{};
        const double frequency = phase == Phase::done ? 880 : 660;
        for (std::size_t i = 0; i < samples.size(); ++i) {
            const auto edge = std::min({i, samples.size() - i - 1, std::size_t(240)});
            const auto envelope = static_cast<double>(edge) / 240;
            samples[i] = static_cast<std::int16_t>(
                4800 * envelope * std::sin(6.28318530718 * frequency * i / 48000));
        }
        SDL_ClearQueuedAudio(device_);
        SDL_QueueAudio(device_, samples.data(), sizeof(samples));
    }

private:
    SDL_AudioDeviceID device_ = 0;
};

class Screen {
public:
    explicit Screen(Stand& stand) : stand_(stand)
    {
        auto* screen = lv_screen_active();
        lv_obj_remove_flag(screen, LV_OBJ_FLAG_SCROLLABLE);
        lv_obj_set_style_bg_color(screen, lv_color_hex(0x211916), 0);
        lv_obj_set_style_text_color(screen, lv_color_hex(0xf4f5f4), 0);

        splash_ = panel(screen);
        centeredLabel(splash_, "PRECISION", 0, -22, &lv_font_montserrat_36, 0xf6e9d8);
        centeredLabel(splash_, "B R E W E R", 0, 20, LV_FONT_DEFAULT, 0xe9aa72);
        auto* accent = lv_obj_create(splash_);
        lv_obj_remove_style_all(accent);
        lv_obj_set_size(accent, 44, 3);
        lv_obj_set_style_bg_color(accent, lv_color_hex(0xe9aa72), 0);
        lv_obj_set_style_bg_opa(accent, LV_OPA_COVER, 0);
        lv_obj_align(accent, LV_ALIGN_CENTER, 0, 49);

        menu_ = panel(screen);
        label("Precision Brewer", 24, 21, menu_, &lv_font_montserrat_36);
        label("Choose a mode", 26, 70, menu_, LV_FONT_DEFAULT, 0xcbb8a4);
        modeCard("01", "Pure Weigh", "Quick weighing and tare", 105, Page::weigh);
        modeCard("02", "Brew Guide", "Step-by-step recipes", 192, Page::recipe);
        modeCard("03", "Espresso Shot", "Shot timer and yield", 279, Page::espresso);

        recipe_ = panel(screen);
        navButton("Modes", 24, 16, Page::menu, recipe_);
        label("Brew Guide", 118, 22, recipe_, LV_FONT_DEFAULT, 0xe9aa72);
        label("MASS (g)", 24, 63, recipe_);
        weight_ = label("", 24, 81, recipe_, &lv_font_montserrat_36);
        status_ = label("", 260, 56, recipe_);
        detail_ = label("", 260, 78, recipe_);
        timers_ = label("", 260, 100, recipe_);

        label("Mass over time (last 120 s)", 24, 138, recipe_, LV_FONT_DEFAULT, 0xcbb8a4);
        chart_ = lv_chart_create(recipe_);
        lv_obj_set_pos(chart_, 24, 158);
        lv_obj_set_size(chart_, 512, 132);
        lv_obj_set_style_bg_color(chart_, lv_color_hex(0x302722), 0);
        lv_obj_set_style_border_width(chart_, 0, 0);
        lv_obj_set_style_line_color(chart_, lv_color_hex(0x6a5245), LV_PART_MAIN);
        lv_chart_set_point_count(chart_, 240);
        lv_chart_set_div_line_count(chart_, 3, 5);
        series_ = lv_chart_add_series(chart_, lv_color_hex(0xe9aa72), LV_CHART_AXIS_PRIMARY_Y);

        demo_ = button("Load V60", 24, &Stand::loadDemo);
        tare_ = button("Tare", 152, &Stand::tare);
        start_ = button("Start", 280, &Stand::start);
        finish_ = button("Done", 408, &Stand::finish);
        message_ = label("", 24, 362, recipe_, LV_FONT_DEFAULT, 0xe9aa72);

        manual_ = panel(screen);
        navButton("Modes", 24, 16, Page::menu, manual_);
        manualTitle_ = label("", 118, 22, manual_, LV_FONT_DEFAULT, 0xe9aa72);
        label("NET MASS", 24, 83, manual_, LV_FONT_DEFAULT, 0xcbb8a4);
        manualWeight_ = label("0.0 g", 24, 107, manual_, &lv_font_montserrat_36);
        shotTime_ = label("", 302, 81, manual_, &lv_font_montserrat_36);
        shotGoal_ = label("36 g yield  /  18 g dose", 302, 128, manual_, LV_FONT_DEFAULT, 0xcbb8a4);
        auto* divider = lv_obj_create(manual_);
        lv_obj_remove_style_all(divider);
        lv_obj_set_pos(divider, 24, 183);
        lv_obj_set_size(divider, 512, 1);
        lv_obj_set_style_bg_opa(divider, LV_OPA_COVER, 0);
        lv_obj_set_style_bg_color(divider, lv_color_hex(0x6a5245), 0);
        label("VIRTUAL SENSOR", 24, 210, manual_, LV_FONT_DEFAULT, 0xcbb8a4);
        manualButton("-1 g", 24, 240, &Screen::lessMass);
        manualButton("+1 g", 152, 240, &Screen::moreMass);
        manualButton("+10 g", 280, 240, &Screen::addLoad);
        manualButton("Tare", 408, 240, &Screen::manualTare);
        shotButton_ = manualButton("Start shot", 24, 310, &Screen::toggleShot);
        shotReset_ = manualButton("Reset shot", 152, 310, &Screen::resetShot);
        show(Page::splash);
    }

    void update(const Snapshot& snapshot)
    {
        const auto& state = snapshot.brew;
        const auto phase = state.phase;
        const auto now = Clock::now();
        if (page_ == Page::splash && now >= splashUntil_) {
            show(Page::menu);
        }
        const bool active = phase == Phase::armed || phase == Phase::pour ||
                            phase == Phase::pause || phase == Phase::drain;
        if (active && page_ != Page::splash && page_ != Page::recipe) {
            finishShot();
            show(Page::recipe);
        }
        setEnabled(recipeBack_, !active);
        updateManual(now);
        if (snapshot.sessionId != session_) {
            session_ = snapshot.sessionId;
            chartTime_ = -500ms;
            chartMaximum_ = 1;
            lv_chart_set_all_value(chart_, series_, LV_CHART_POINT_NONE);
        }
        const bool phaseChanged = phase != previousPhase_;
        if (phaseChanged && phase != Phase::idle && phase != Phase::ready && phase != Phase::armed) {
            buzzer_.signal(phase);
        }

        char text[100];
        std::snprintf(text, sizeof(text), "%.1f", state.weightGrams);
        lv_label_set_text(weight_, text);
        lv_label_set_text(status_, instruction(phase));
        if (phase == Phase::idle) {
            lv_label_set_text(detail_, "");
        } else {
            std::snprintf(text, sizeof(text), "Step %zu   Target %.1f g",
                          state.stepIndex + 1, snapshot.targetGrams);
            lv_label_set_text(detail_, text);
        }

        const auto totalSeconds = std::chrono::duration_cast<std::chrono::seconds>(state.elapsed).count();
        const auto pauseSeconds = std::chrono::ceil<std::chrono::seconds>(state.remaining).count();
        std::snprintf(text, sizeof(text), "Time %02lld:%02lld   Pause %lld s",
                      static_cast<long long>(totalSeconds / 60), static_cast<long long>(totalSeconds % 60),
                      static_cast<long long>(pauseSeconds));
        lv_label_set_text(timers_, text);

        const bool reachedFinalTarget = phaseChanged &&
            (phase == Phase::drain || (phase == Phase::done && previousPhase_ != Phase::drain));
        const bool inProgress = phase == Phase::pour || phase == Phase::pause || phase == Phase::drain;
        if (reachedFinalTarget || (inProgress && state.elapsed >= chartTime_ + 500ms)) {
            const auto grams = static_cast<int>(std::lround(state.weightGrams));
            const auto maximum = std::max(static_cast<int>(std::ceil(snapshot.targetGrams)), grams);
            if (chartMaximum_ < maximum) {
                chartMaximum_ = maximum;
                lv_chart_set_range(chart_, LV_CHART_AXIS_PRIMARY_Y, 0, chartMaximum_);
            }
            lv_chart_set_next_value(chart_, series_, grams);
            chartTime_ = state.elapsed;
        }
        previousPhase_ = phase;

        const bool available = phase == Phase::idle || phase == Phase::ready || phase == Phase::done;
        setEnabled(demo_, available);
        setEnabled(tare_, available);
        setEnabled(start_, phase == Phase::ready);
        setEnabled(finish_, phase == Phase::drain);
    }

private:
    enum class Page { splash, menu, recipe, weigh, espresso };
    using ManualCommand = void (Screen::*)();
    struct ManualAction { Screen* screen; ManualCommand command; };
    struct Navigation { Screen* screen; Page destination; };

    static lv_obj_t* panel(lv_obj_t* parent)
    {
        auto* object = lv_obj_create(parent);
        lv_obj_remove_style_all(object);
        lv_obj_remove_flag(object, LV_OBJ_FLAG_SCROLLABLE);
        lv_obj_set_size(object, lv_pct(100), lv_pct(100));
        return object;
    }

    static void visibility(lv_obj_t* object, bool visible)
    {
        if (visible) lv_obj_remove_flag(object, LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(object, LV_OBJ_FLAG_HIDDEN);
    }

    void show(Page page)
    {
        if (page != Page::espresso) finishShot();
        page_ = page;
        visibility(splash_, page == Page::splash);
        visibility(menu_, page == Page::menu);
        visibility(recipe_, page == Page::recipe);
        visibility(manual_, page == Page::weigh || page == Page::espresso);
        const bool espresso = page == Page::espresso;
        lv_label_set_text(manualTitle_, espresso ? "Espresso Shot" : "Pure Weigh");
        for (auto* object : {shotButton_, shotReset_, shotTime_, shotGoal_}) {
            visibility(object, espresso);
        }
    }

    static lv_obj_t* styledButton(lv_obj_t* parent, int x, int y, int width, int height,
                                  unsigned background = 0x49362c)
    {
        auto* object = lv_button_create(parent);
        lv_obj_set_pos(object, x, y);
        lv_obj_set_size(object, width, height);
        lv_obj_set_style_radius(object, 10, 0);
        lv_obj_set_style_shadow_width(object, 0, 0);
        lv_obj_set_style_bg_color(object, lv_color_hex(background), 0);
        lv_obj_set_style_bg_color(object, lv_color_hex(0x76513a), LV_STATE_PRESSED);
        lv_obj_set_style_bg_color(object, lv_color_hex(0x322c29), LV_STATE_DISABLED);
        lv_obj_set_style_text_color(object, lv_color_hex(0x9f9087), LV_STATE_DISABLED);
        return object;
    }

    void attachNavigation(lv_obj_t* object, Page destination)
    {
        auto& nav = navigation_[navigationCount_++];
        nav = {this, destination};
        lv_obj_add_event_cb(object, [](lv_event_t* event) {
            const auto& action = *static_cast<Navigation*>(lv_event_get_user_data(event));
            action.screen->show(action.destination);
        }, LV_EVENT_CLICKED, &nav);
    }

    void navButton(const char* caption, int x, int y, Page destination, lv_obj_t* parent)
    {
        auto* object = styledButton(parent, x, y, 72, 34);
        centeredLabel(object, caption);
        attachNavigation(object, destination);
        if (parent == recipe_) recipeBack_ = object;
    }

    void modeCard(const char* number, const char* title, const char* detail, int y, Page destination)
    {
        auto* object = styledButton(menu_, 24, y, 512, 74);
        label(number, 6, 14, object, LV_FONT_DEFAULT, 0xe9aa72);
        label(title, 43, 4, object, &lv_font_montserrat_20);
        label(detail, 43, 31, object, LV_FONT_DEFAULT, 0xcbb8a4);
        label(">", 469, 14, object, LV_FONT_DEFAULT, 0xe9aa72);
        attachNavigation(object, destination);
    }

    lv_obj_t* manualButton(const char* caption, int x, int y, ManualCommand command)
    {
        auto* object = styledButton(manual_, x, y, 112, 42);
        centeredLabel(object, caption);
        auto& action = manualActions_[manualActionCount_++];
        action = {this, command};
        lv_obj_add_event_cb(object, [](lv_event_t* event) {
            auto& action = *static_cast<ManualAction*>(lv_event_get_user_data(event));
            (action.screen->*action.command)();
        }, LV_EVENT_CLICKED, &action);
        return object;
    }

    void lessMass() { manualRaw_ = std::max(0, manualRaw_ - 1); }
    void moreMass() { manualRaw_ = std::min(2000, manualRaw_ + 1); }
    void addLoad() { manualRaw_ = std::min(2000, manualRaw_ + 10); }
    void manualTare() { manualZero_ = manualRaw_; }

    void toggleShot()
    {
        if (shotStarted_) finishShot();
        else {
            manualTare();
            shotElapsed_ = 0ms;
            shotStarted_ = Clock::now();
        }
    }

    void finishShot()
    {
        if (shotStarted_) {
            shotElapsed_ = std::chrono::duration_cast<Milliseconds>(Clock::now() - *shotStarted_);
            shotStarted_.reset();
        }
    }

    void resetShot()
    {
        shotStarted_.reset();
        shotElapsed_ = 0ms;
        manualTare();
    }

    void updateManual(Clock::time_point now)
    {
        if (page_ != Page::weigh && page_ != Page::espresso) return;
        char text[48];
        const int net = manualRaw_ - manualZero_;
        std::snprintf(text, sizeof(text), "%d.0 g", net);
        lv_label_set_text(manualWeight_, text);
        if (page_ != Page::espresso) return;

        const auto elapsed = shotStarted_
            ? std::chrono::duration_cast<Milliseconds>(now - *shotStarted_) : shotElapsed_;
        const auto count = static_cast<long long>(elapsed.count());
        std::snprintf(text, sizeof(text), "%02lld:%02lld.%lld", count / 60000,
                      count / 1000 % 60, count / 100 % 10);
        lv_label_set_text(shotTime_, text);
        lv_label_set_text(lv_obj_get_child(shotButton_, 0), shotStarted_ ? "Stop shot" : "Start shot");
        lv_obj_set_style_text_color(shotGoal_, lv_color_hex(net >= 36 ? 0x9bcc96 : 0xcbb8a4), 0);
    }

    using Command = std::string (Stand::*)();

    struct Action {
        Screen* screen;
        Command command;
    };

    static void click(lv_event_t* event)
    {
        auto& action = *static_cast<Action*>(lv_event_get_user_data(event));
        const auto result = (action.screen->stand_.*action.command)();
        lv_label_set_text(action.screen->message_, result.c_str());
    }

    static void setEnabled(lv_obj_t* object, bool enabled)
    {
        if (enabled) {
            lv_obj_remove_state(object, LV_STATE_DISABLED);
        } else {
            lv_obj_add_state(object, LV_STATE_DISABLED);
        }
    }

    static lv_obj_t* label(const char* text, int x, int y, lv_obj_t* parent,
                           const lv_font_t* font = LV_FONT_DEFAULT, unsigned color = 0xf6e9d8)
    {
        auto* object = lv_label_create(parent);
        lv_obj_set_pos(object, x, y);
        lv_obj_set_style_text_font(object, font, 0);
        lv_obj_set_style_text_color(object, lv_color_hex(color), 0);
        lv_label_set_text(object, text);
        return object;
    }

    static void centeredLabel(lv_obj_t* parent, const char* text, int x = 0, int y = 0,
                              const lv_font_t* font = LV_FONT_DEFAULT, unsigned color = 0xf6e9d8)
    {
        lv_obj_align(label(text, 0, 0, parent, font, color), LV_ALIGN_CENTER, x, y);
    }

    lv_obj_t* button(const char* text, int x, Command command)
    {
        auto* object = styledButton(recipe_, x, 310, 112, 40);
        centeredLabel(object, text);

        auto& action = actions_[actionCount_++];
        action = {this, command};
        lv_obj_add_event_cb(object, click, LV_EVENT_CLICKED, &action);
        return object;
    }

    Stand& stand_;
    Buzzer buzzer_;
    Page page_ = Page::splash;
    const Clock::time_point splashUntil_ = Clock::now() + 1400ms;
    lv_obj_t *splash_, *menu_, *recipe_, *manual_, *recipeBack_;
    lv_obj_t *manualTitle_, *manualWeight_, *shotTime_, *shotGoal_, *shotButton_, *shotReset_;
    std::array<Navigation, 5> navigation_{};
    std::size_t navigationCount_ = 0;
    std::array<ManualAction, 6> manualActions_{};
    std::size_t manualActionCount_ = 0;
    int manualRaw_ = 0;
    int manualZero_ = 0;
    std::optional<Clock::time_point> shotStarted_;
    Milliseconds shotElapsed_{0};
    std::array<Action, 4> actions_{};
    std::size_t actionCount_ = 0;
    Phase previousPhase_ = Phase::idle;
    std::string session_;
    Milliseconds chartTime_{-500};
    int chartMaximum_ = 1;
    lv_obj_t *weight_, *status_, *detail_, *timers_, *chart_, *message_;
    lv_obj_t *demo_, *tare_, *start_, *finish_;
    lv_chart_series_t* series_;
};

}  // namespace

void runWindow(Stand& stand, bool (*shouldStop)())
{
    if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_TIMER) != 0) {
        throw std::runtime_error(std::string("SDL video initialization failed: ") + SDL_GetError());
    }
    lv_init();
    auto* display = lv_sdl_window_create(560, 400);
    if (!display) {
        lv_deinit();
        SDL_Quit();
        throw std::runtime_error("Could not create the LVGL window");
    }
    lv_sdl_window_set_title(display, "Precision Brewer");
    lv_indev_set_display(lv_sdl_mouse_create(), display);

    std::atomic<bool> quit{false};
    SDL_SetEventFilter(handleQuit, &quit);
    {
        Screen screen(stand);
        auto nextUpdate = Clock::now();
        while (!quit && !shouldStop()) {
            stand.tick();
            const auto now = Clock::now();
            if (now >= nextUpdate) {
                screen.update(stand.snapshot());
                nextUpdate = now + 50ms;
            }
            lv_timer_handler();
            SDL_Delay(10);
        }
        lv_deinit();
    }
    SDL_SetEventFilter(nullptr, nullptr);
    SDL_Quit();
}

}  // namespace brewer
