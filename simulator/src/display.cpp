#include "display.hpp"
#include "stand.hpp"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdio>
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
        lv_obj_set_style_bg_color(screen, lv_color_hex(0x171a18), 0);
        lv_obj_set_style_text_color(screen, lv_color_hex(0xf4f5f4), 0);

        label("Precision Brewer", 24, 20);
        label("MASS (g)", 24, 59);
        weight_ = label("", 24, 79);
        lv_obj_set_style_text_font(weight_, &lv_font_montserrat_36, 0);
        status_ = label("", 230, 20);
        detail_ = label("", 230, 48);
        timers_ = label("", 230, 76);

        label("Mass over time (last 120 s)", 24, 135);
        chart_ = lv_chart_create(screen);
        lv_obj_set_pos(chart_, 24, 158);
        lv_obj_set_size(chart_, 512, 132);
        lv_chart_set_point_count(chart_, 240);
        lv_chart_set_div_line_count(chart_, 3, 5);
        series_ = lv_chart_add_series(chart_, lv_color_hex(0x1a8061), LV_CHART_AXIS_PRIMARY_Y);

        demo_ = button("Load V60", 24, &Stand::loadDemo);
        tare_ = button("Tare", 152, &Stand::tare);
        start_ = button("Start", 280, &Stand::start);
        finish_ = button("Done", 408, &Stand::finish);
        message_ = label("", 24, 362);
    }

    void update(const Snapshot& snapshot)
    {
        const auto& state = snapshot.brew;
        const auto phase = state.phase;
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

    static lv_obj_t* label(const char* text, int x, int y)
    {
        auto* object = lv_label_create(lv_screen_active());
        lv_obj_set_pos(object, x, y);
        lv_label_set_text(object, text);
        return object;
    }

    lv_obj_t* button(const char* text, int x, Command command)
    {
        auto* object = lv_button_create(lv_screen_active());
        lv_obj_set_pos(object, x, 310);
        lv_obj_set_size(object, 112, 38);
        auto* caption = lv_label_create(object);
        lv_label_set_text(caption, text);
        lv_obj_center(caption);

        auto& action = actions_[actionCount_++];
        action = {this, command};
        lv_obj_add_event_cb(object, click, LV_EVENT_CLICKED, &action);
        return object;
    }

    Stand& stand_;
    Buzzer buzzer_;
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
