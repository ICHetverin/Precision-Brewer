#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace brewer {

using Clock = std::chrono::steady_clock;
using Milliseconds = std::chrono::milliseconds;

enum class Phase { idle, ready, armed, pour, pause, drain, done };

struct Pour {
    double targetGrams;
    Milliseconds pause;
};

struct Recipe {
    std::string id;
    double coffeeGrams;
    double waterGrams;
    std::vector<Pour> pours;
};

struct State {
    Phase phase = Phase::idle;
    std::size_t stepIndex = 0;
    double weightGrams = 0;
    Milliseconds elapsed{0};
    Milliseconds remaining{0};
};

std::string validate(const Recipe& recipe);
const char* phaseName(Phase phase);

class Brew {
public:
    bool load(Recipe recipe);
    bool tare();
    bool start();
    bool finish(Clock::time_point now);
    void sample(double rawGrams, Clock::time_point now);
    State state(Clock::time_point now) const;
    const Recipe& recipe() const { return recipe_; }

private:
    void advance();

    Recipe recipe_{};
    State state_{};
    double rawGrams_ = 0;
    double tareGrams_ = 0;
    std::optional<Clock::time_point> startedAt_;
    Clock::time_point pauseUntil_{};
};

}  // namespace brewer
