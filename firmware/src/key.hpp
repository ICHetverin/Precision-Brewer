#pragma once

#include <cstdint>

namespace brewer {

enum class KeyEvent { none, press, hold };

class KeyState {
public:
    KeyEvent poll(bool raw, std::uint32_t now, bool supportsHold)
    {
        if (raw != raw_) {
            raw_ = raw;
            changedAt_ = now;
        }
        if (raw != pressed_ && now - changedAt_ >= debounceMs) {
            pressed_ = raw;
            if (pressed_) {
                pressedAt_ = now;
                held_ = false;
                return supportsHold ? KeyEvent::none : KeyEvent::press;
            }
            if (supportsHold && !held_) {
                return changedAt_ - pressedAt_ >= holdMs ? KeyEvent::hold : KeyEvent::press;
            }
        }
        if (supportsHold && pressed_ && raw_ && !held_ && now - pressedAt_ >= holdMs) {
            held_ = true;
            return KeyEvent::hold;
        }
        return KeyEvent::none;
    }

private:
    static constexpr std::uint32_t debounceMs = 25;
    static constexpr std::uint32_t holdMs = 700;
    bool raw_ = false;
    bool pressed_ = false;
    bool held_ = false;
    std::uint32_t changedAt_ = 0;
    std::uint32_t pressedAt_ = 0;
};

}  // namespace brewer
