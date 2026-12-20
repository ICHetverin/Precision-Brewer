#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <array>
#include <cmath>

namespace brewer {

class Sensor {
public:
    void begin(Preferences& settings)
    {
        pinMode(clockPin, OUTPUT);
        digitalWrite(clockPin, LOW);
        pinMode(dataPin, INPUT_PULLUP);
        const auto stored = settings.getDouble("countsPerGram", 0);
        if (std::isfinite(stored) && std::abs(stored) >= 0.1) factor_ = stored;
    }

    bool poll()
    {
        if (digitalRead(dataPin)) return false;
        std::uint32_t value = 0;
        portENTER_CRITICAL(&lock_);
        delayMicroseconds(1);
        for (int bit = 0; bit < 25; ++bit) {
            digitalWrite(clockPin, HIGH);
            delayMicroseconds(1);
            if (bit < 24) value = (value << 1) | digitalRead(dataPin);
            digitalWrite(clockPin, LOW);
            delayMicroseconds(1);
        }
        const bool released = digitalRead(dataPin);
        portEXIT_CRITICAL(&lock_);
        if (!released || value == 0x7FFFFF || value == 0x800000) {
            count_ = 0;
            sum_ = 0;
            index_ = 0;
            return false;
        }
        const auto sample = value & 0x800000U
            ? static_cast<std::int32_t>(value) - 16777216 : static_cast<std::int32_t>(value);
        if (count_ == readings_.size()) sum_ -= readings_[index_];
        else ++count_;
        readings_[index_] = sample;
        sum_ += sample;
        index_ = (index_ + 1) % readings_.size();
        lastReading_ = millis();
        if (count_ == readings_.size() && !zeroSet_) captureZero();
        return ready();
    }

    bool live() const { return count_ == readings_.size() && millis() - lastReading_ <= 750; }
    bool ready() const { return live() && zeroSet_ && factor_ != 0; }
    double grams() const { return (average() - zero_) / factor_; }

    void captureZero()
    {
        zero_ = average();
        zeroSet_ = true;
    }

    bool calibrate(double knownGrams, Preferences& settings)
    {
        if (!live() || !zeroSet_ || !std::isfinite(knownGrams) ||
            knownGrams <= 0 || knownGrams > 2000) return false;
        const double difference = average() - zero_;
        if (std::abs(difference) < 100) return false;
        const double factor = difference / knownGrams;
        if (std::abs(factor) < 0.1 || settings.putDouble("countsPerGram", factor) != sizeof(double)) {
            return false;
        }
        factor_ = factor;
        return true;
    }

private:
    double average() const { return static_cast<double>(sum_) / readings_.size(); }
    static constexpr int dataPin = 4;
    static constexpr int clockPin = 5;
    std::array<std::int32_t, 4> readings_{};
    std::size_t count_ = 0;
    std::size_t index_ = 0;
    std::int64_t sum_ = 0;
    std::uint32_t lastReading_ = 0;
    double factor_ = 0;
    double zero_ = 0;
    bool zeroSet_ = false;
    portMUX_TYPE lock_ = portMUX_INITIALIZER_UNLOCKED;
};

}  // namespace brewer
