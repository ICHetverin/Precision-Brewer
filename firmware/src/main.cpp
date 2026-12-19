#include <Arduino.h>
#include <Preferences.h>
#include <esp_system.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>

#include "key.hpp"
#include "panel.hpp"
#include "radio.hpp"
#include "scale.hpp"
#include "sensor.hpp"

namespace brewer {
namespace {

using namespace std::chrono_literals;

enum class Page { splash, menu, weigh, recipe, espresso };
enum class Key { up, down, ok, back };
enum class Calibration { inactive, zero, reference };

struct KeyBinding { int pin; Key action; };

// The GPIOs are listed in physical order, looking from the front of Prototype 1.
constexpr std::array<KeyBinding, 4> buttons{{
    {6, Key::back}, {7, Key::up}, {16, Key::down}, {17, Key::ok},
}};
constexpr int displayWidth = 320;
constexpr const char* titles[]{"Pure Weigh", "Brew Guide", "Espresso Shot"};
constexpr const char* subtitles[]{"Weight and tare", "Guided recipe", "Shot timer and yield"};
constexpr auto background = 0x211916u;
constexpr auto card = 0x49362cu;
constexpr auto foreground = 0xf6e9d8u;
constexpr auto accent = 0xe9aa72u;
constexpr auto muted = 0xcbb8a4u;

class Device final : public Scale {
public:
    void begin()
    {
        Serial.begin(115200);
        settings_.begin("brewer", false);
        sensor_.begin(settings_);
        for (const auto& button : buttons) pinMode(button.pin, INPUT_PULLUP);
        panel_.init();
        panel_.setRotation(settings_.getBool("screenFlipped", false) ? 3 : 1);
        panel_.setTextDatum(textdatum_t::top_left);
        const auto stored = settings_.getString("recipe");
        if (const auto recipe = decodeRecipe(std::string_view(stored.c_str(), stored.length()))) {
            brew_.load(*recipe);
        } else {
            brew_.load({"v60-demo", 15, 250, {{40, 45s}, {150, 30s}, {250, 0s}}});
        }
        nextSession();
        drawPage();
        splashUntil_ = Clock::now() + 1400ms;
        radio_.begin();
        Serial.println("z: zero sensor | c 100: calibrate with a 100 g weight");
    }

    void tick()
    {
        const auto now = Clock::now();
        if (sensor_.poll()) {
            brew_.sample(sensor_.grams(), now);
        }
        if (page_ == Page::splash && now >= splashUntil_) {
            navigate(queuedRecipePage_ ? Page::recipe : Page::menu);
        }
        pollKeys();
        readSerial();
        radio_.tick();
        if (redraw_) drawPage();
        if (now >= nextFrame_ && page_ != Page::splash && page_ != Page::menu) {
            drawReading(now);
            nextFrame_ = now + 100ms;
        }
    }

    std::string load(Recipe recipe) override
    {
        if (calibration_ != Calibration::inactive) return "Finish scale calibration first";
        if (active() || shotStarted_) return "Finish the current brew before loading a recipe";
        if (const auto reason = validate(recipe); !reason.empty()) return reason;
        const auto saved = encodeRecipe(recipe);
        if (settings_.putString("recipe", saved.c_str()) != saved.size()) return "Could not store recipe";
        brew_.load(std::move(recipe));
        nextSession();
        if (page_ == Page::splash) queuedRecipePage_ = true;
        else navigate(Page::recipe);
        return {};
    }

    std::string tare() override
    {
        if (!sensor_.ready()) return "Calibrate the HX711 and wait for a stable reading";
        if (active() || shotStarted_) return "Tare is unavailable while brewing";
        brew_.sample(sensor_.grams(), Clock::now());
        return brew_.tare() ? "" : "Tare is unavailable";
    }

    std::string start() override
    {
        if (calibration_ != Calibration::inactive) return "Finish scale calibration first";
        if (brew_.state(Clock::now()).phase != Phase::ready || shotStarted_) {
            return "Load a recipe before starting";
        }
        if (const auto reason = tare(); !reason.empty()) return reason;
        brew_.start();
        if (page_ == Page::splash) queuedRecipePage_ = true;
        else navigate(Page::recipe);
        return {};
    }

    std::string finish() override
    {
        return brew_.finish(Clock::now()) ? "" : "Wait for the final pour";
    }

    Snapshot snapshot() override
    {
        const auto state = brew_.state(Clock::now());
        const auto& recipe = brew_.recipe();
        return {state, recipe.id, sessionId_, ++seq_, recipe.pours[state.stepIndex].targetGrams};
    }

private:
    bool active() const
    {
        const auto phase = brew_.state(Clock::now()).phase;
        return phase == Phase::armed || phase == Phase::pour || phase == Phase::pause || phase == Phase::drain;
    }

    void nextSession()
    {
        char value[25];
        const auto high = static_cast<unsigned long>(esp_random());
        const auto low = static_cast<unsigned long>(esp_random());
        std::snprintf(value, sizeof(value), "%08lx%08lx-%04x", high, low, ++session_ & 0xFFFF);
        sessionId_ = value;
    }

    void navigate(Page page)
    {
        page_ = page;
        notice_.clear();
        redraw_ = true;
        nextFrame_ = {};
    }

    void pollKeys()
    {
        const auto now = millis();
        for (std::size_t i = 0; i < buttons.size(); ++i) {
            const auto& button = buttons[i];
            const auto event = keys_[i].poll(digitalRead(button.pin) == LOW, now, button.action == Key::ok);
            if (event == KeyEvent::press) {
                press(button.action);
            } else if (event == KeyEvent::hold) {
                if (page_ == Page::menu) {
                    const bool flipped = panel_.getRotation() == 1;
                    panel_.setRotation(flipped ? 3 : 1);
                    settings_.putBool("screenFlipped", flipped);
                    redraw_ = true;
                } else {
                    press(Key::back);
                }
            }
        }
    }

    bool saveCalibration(double reference)
    {
        if (!sensor_.calibrate(reference, settings_)) return false;
        brew_.sample(0, Clock::now());
        brew_.tare();
        return true;
    }

    void pressCalibration(Key key)
    {
        if (key == Key::back) {
            calibration_ = Calibration::inactive;
            navigate(Page::weigh);
            return;
        }

        notice_.clear();
        if (calibration_ == Calibration::zero) {
            if (key != Key::ok) return;
            if (!sensor_.live()) {
                notice_ = "Waiting for HX711";
                return;
            }
            sensor_.captureZero();
            calibration_ = Calibration::reference;
            redraw_ = true;
            return;
        }

        if (key == Key::up) referenceGrams_ = std::min(2000, referenceGrams_ + 10);
        if (key == Key::down) referenceGrams_ = std::max(10, referenceGrams_ - 10);
        if (key == Key::ok) {
            if (saveCalibration(referenceGrams_)) {
                calibration_ = Calibration::inactive;
                navigate(Page::weigh);
                notice_ = "Calibration saved";
            } else {
                notice_ = sensor_.live() ? "Place a stable known weight" : "Waiting for HX711";
            }
        }
    }

    void press(Key key)
    {
        if (page_ == Page::splash) return;
        if (calibration_ != Calibration::inactive) {
            pressCalibration(key);
            return;
        }
        if (page_ == Page::menu) {
            if (key == Key::up) selected_ = (selected_ + 2) % 3;
            if (key == Key::down) selected_ = (selected_ + 1) % 3;
            if (key == Key::ok) {
                constexpr Page modes[]{Page::weigh, Page::recipe, Page::espresso};
                navigate(modes[selected_]);
            }
            redraw_ = true;
            return;
        }

        if (key == Key::back) {
            stopShot();
            navigate(Page::menu);
            return;
        }
        notice_.clear();
        if (page_ == Page::weigh && key == Key::ok) notice_ = tare();
        if (page_ == Page::weigh && key == Key::up) {
            calibration_ = Calibration::zero;
            redraw_ = true;
        }
        if (page_ == Page::recipe && key == Key::up) notice_ = tare();
        if (page_ == Page::recipe && key == Key::ok) {
            switch (brew_.state(Clock::now()).phase) {
            case Phase::ready: notice_ = start(); break;
            case Phase::drain: notice_ = finish(); break;
            case Phase::done:
                brew_.load(brew_.recipe());
                nextSession();
                break;
            default: break;
            }
        }
        if (page_ != Page::espresso) return;
        if (key == Key::up) notice_ = tare();
        if (key == Key::down && !shotStarted_) shotElapsed_ = 0ms;
        if (key == Key::ok) {
            if (shotStarted_) stopShot();
            else {
                notice_ = tare();
                if (notice_.empty()) {
                    shotStarted_ = Clock::now();
                    shotElapsed_ = 0ms;
                }
            }
        }
    }

    void stopShot()
    {
        if (shotStarted_) {
            shotElapsed_ = std::chrono::duration_cast<Milliseconds>(Clock::now() - *shotStarted_);
            shotStarted_.reset();
        }
    }

    void text(const char* label, int x, int y, std::uint32_t color, const lgfx::IFont& font)
    {
        panel_.setTextColor(color);
        panel_.setFont(&font);
        panel_.drawString(label, x, y);
    }

    bool showsDetails() const
    {
        return page_ == Page::recipe || page_ == Page::espresso;
    }

    int massCardWidth() const
    {
        return showsDetails() ? 164 : 288;
    }

    void centered(const char* label, int y, std::uint32_t color, const lgfx::IFont& font)
    {
        text(label, (displayWidth - panel_.textWidth(label, &font)) / 2, y, color, font);
    }

    void drawPage()
    {
        redraw_ = false;
        panel_.fillScreen(background);
        if (page_ == Page::splash) {
            centered("PRECISION BREWER", 94, foreground, fonts::Font4);
            panel_.fillRoundRect(136, 132, 48, 3, 1, accent);
            return;
        }

        text("PRECISION BREWER", 16, 10, accent, fonts::Font2);
        if (page_ == Page::menu) {
            text("Choose a mode", 16, 30, foreground, fonts::Font4);
            for (int i = 0; i < 3; ++i) {
                const int y = 61 + i * 49;
                const bool selected = i == selected_;
                const auto color = selected ? background : foreground;
                panel_.fillRoundRect(16, y, 288, 44, 8, selected ? accent : card);
                text(titles[i], 26, y + 3, color, fonts::Font4);
                text(subtitles[i], 27, y + 26, selected ? background : muted, fonts::Font2);
            }
            text("UP / DOWN  |  OK Select  |  Hold OK Flip", 16, 218, muted, fonts::Font2);
            return;
        }

        const int index = page_ == Page::weigh ? 0 : page_ == Page::recipe ? 1 : 2;
        const bool calibrating = calibration_ != Calibration::inactive;
        text(calibrating ? "Calibration" : titles[index], 16, 30, foreground, fonts::Font4);
        panel_.fillRoundRect(16, 63, massCardWidth(), 101, 8, card);
        if (showsDetails()) panel_.fillRoundRect(188, 63, 116, 101, 8, card);

        const auto* heading = calibration_ == Calibration::zero ? "STEP 1 OF 2"
            : calibrating ? "REFERENCE MASS" : "NET MASS";
        text(heading, 26, 74, muted, fonts::Font2);
        const char* controls;
        if (calibrating) {
            controls = calibration_ == Calibration::zero ? "OK Capture zero" : "UP / DOWN 10 g   |   OK Save";
        } else {
            controls = page_ == Page::weigh ? "OK Tare   |   UP Calibrate"
                : page_ == Page::recipe ? "OK Start / Done / Reload   |   UP Tare"
                : "OK Start / Stop   |   DOWN Reset";
        }
        text(controls, 16, 198, accent, fonts::Font2);
        text(calibrating ? "BACK Cancel" : "BACK Menu", 16, 220, foreground, fonts::Font2);
        text("Hold OK also goes back", 143, 220, muted, fonts::Font2);
    }

    static const char* brewLabel(Phase phase)
    {
        switch (phase) {
        case Phase::ready: return "Ready";
        case Phase::armed: return "First pour";
        case Phase::pour: return "Pour";
        case Phase::pause: return "Pause";
        case Phase::drain: return "Drawdown";
        case Phase::done: return "Complete";
        default: return "Load recipe";
        }
    }

    void drawReading(Clock::time_point now)
    {
        char value[48];
        const auto state = brew_.state(now);
        const bool sensorReady = sensor_.ready();
        panel_.startWrite();
        panel_.fillRect(208, 9, 96, 17, background);
        text(radio_.connected() ? "BLE connected" : "BLE ready", 208, 10, muted, fonts::Font2);

        panel_.fillRect(24, 98, massCardWidth() - 16, 44, card);
        if (calibration_ == Calibration::zero) std::snprintf(value, sizeof(value), "Empty scale");
        else if (calibration_ == Calibration::reference) std::snprintf(value, sizeof(value), "%d g", referenceGrams_);
        else if (sensorReady) std::snprintf(value, sizeof(value), "%.1f g", state.weightGrams);
        else std::snprintf(value, sizeof(value), "-- g");
        text(value, 26, 105, foreground, fonts::Font4);

        if (showsDetails()) panel_.fillRect(196, 70, 100, 86, card);
        if (sensorReady && page_ == Page::recipe) {
            const auto target = brew_.recipe().pours[state.stepIndex].targetGrams;
            std::snprintf(value, sizeof(value), "%s %zu", brewLabel(state.phase), state.stepIndex + 1);
            text(value, 198, 74, foreground, fonts::Font2);
            std::snprintf(value, sizeof(value), "Target %.1f g", target);
            text(value, 198, 94, muted, fonts::Font2);
            std::snprintf(value, sizeof(value), "Elapsed %lld s",
                static_cast<long long>(state.elapsed.count() / 1000));
            text(value, 198, 114, muted, fonts::Font2);
            if (state.phase == Phase::pause) {
                std::snprintf(value, sizeof(value), "Pause %lld s",
                    static_cast<long long>((state.remaining.count() + 999) / 1000));
                text(value, 198, 134, accent, fonts::Font2);
            }
        } else if (sensorReady && page_ == Page::espresso) {
            const auto duration = shotStarted_
                ? std::chrono::duration_cast<Milliseconds>(now - *shotStarted_) : shotElapsed_;
            text("SHOT TIME", 198, 74, muted, fonts::Font2);
            std::snprintf(value, sizeof(value), "%.1f s", duration.count() / 1000.0);
            text(value, 198, 98, foreground, fonts::Font4);
            text("Target 36 g", 198, 131, state.weightGrams >= 36 ? accent : muted, fonts::Font2);
        }

        panel_.fillRect(16, 172, 288, 19, background);
        if (!notice_.empty()) {
            text(notice_.c_str(), 16, 173, accent, fonts::Font2);
        } else if (calibration_ != Calibration::inactive) {
            text(calibration_ == Calibration::zero ? "Remove all weight" : "Place the displayed weight",
                 16, 173, muted, fonts::Font2);
        } else if (!sensorReady) {
            text(sensor_.live() ? "Pure Weigh: UP to calibrate" : "Waiting for HX711", 16, 173, accent, fonts::Font2);
        }
        panel_.endWrite();
    }

    void readSerial()
    {
        while (Serial.available()) {
            const auto c = static_cast<char>(Serial.read());
            if (c == '\r') continue;
            if (c == '\n') {
                if (!serialOverflow_ && !active() && !shotStarted_ &&
                    calibration_ == Calibration::inactive) {
                    if (serial_ == "z" && sensor_.live()) {
                        sensor_.captureZero();
                        if (sensor_.ready()) tare();
                        Serial.println("Sensor zero captured");
                    } else if (serial_.rfind("c ", 0) == 0) {
                        char* end = nullptr;
                        const char* value = serial_.c_str() + 2;
                        const auto reference = std::strtod(value, &end);
                        if (end != value && *end == '\0' && saveCalibration(reference)) {
                            Serial.println("Calibration saved");
                        } else Serial.println("Zero an empty platform first, then add a known weight");
                    }
                }
                serial_.clear();
                serialOverflow_ = false;
            } else if (serial_.size() < 30) {
                serial_.push_back(c);
            } else {
                serialOverflow_ = true;
            }
        }
    }

    Panel panel_;
    Preferences settings_;
    Sensor sensor_;
    Brew brew_;
    Radio radio_{*this};
    Page page_ = Page::splash;
    Calibration calibration_ = Calibration::inactive;
    int referenceGrams_ = 100;
    std::array<KeyState, buttons.size()> keys_{};
    std::string sessionId_;
    std::string notice_;
    std::string serial_;
    std::uint64_t seq_ = 0;
    unsigned session_ = 0;
    int selected_ = 0;
    bool redraw_ = true;
    bool queuedRecipePage_ = false;
    bool serialOverflow_ = false;
    Clock::time_point splashUntil_{};
    Clock::time_point nextFrame_{};
    std::optional<Clock::time_point> shotStarted_;
    Milliseconds shotElapsed_{0};
};

Device device;

}  // namespace
}  // namespace brewer

void setup() { brewer::device.begin(); }
void loop() { brewer::device.tick(); delay(2); }
