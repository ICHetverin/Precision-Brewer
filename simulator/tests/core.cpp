#include "brew.hpp"

#include <cstdlib>
#include <iostream>

namespace {

void check(bool condition, const char* message)
{
    if (!condition) {
        std::cerr << message << '\n';
        std::exit(1);
    }
}

}  // namespace

int main()
{
    using namespace brewer;
    using namespace std::chrono_literals;
    Brew brew;
    const auto zero = Clock::time_point{};
    const Recipe recipe{"v60", 15, 250, {{40, 45s}, {150, 20s}, {250, 0s}}};

    check(!brew.start(), "Start must require a recipe");
    brew.sample(350, zero);
    check(brew.tare() && brew.load(recipe) && brew.start(), "Tare, load and start must succeed");
    brew.sample(350.5, zero + 6s);
    check(brew.state(zero + 6s).phase == Phase::armed, "Small changes must leave the timer armed");
    brew.sample(351, zero + 7s);
    check(brew.state(zero + 7s).elapsed == 0ms, "Timer must start on the first pour");
    brew.sample(391, zero + 10s);
    brew.sample(389, zero + 20s);
    const auto pause = brew.state(zero + 20s);
    check(pause.phase == Phase::pause && pause.remaining == 35s && pause.elapsed == 13s,
          "Overshoot must trigger one pause which survives a falling sample");
    check(!brew.load(recipe) && !brew.tare() && !brew.finish(zero + 20s),
          "Commands must preserve an active pause");

    brew.sample(390, zero + 55s);
    check(brew.state(zero + 55s).stepIndex == 1, "First pause must advance to step two");
    brew.sample(500, zero + 60s);
    check(brew.state(zero + 60s).remaining == 20s, "Step two must use its configured pause");
    brew.sample(500, zero + 80s);
    brew.sample(600, zero + 90s);
    check(brew.state(zero + 90s).phase == Phase::drain, "Final target must enter drawdown");
    check(brew.finish(zero + 100s), "Manual finish must succeed in drawdown");
    const auto finished = brew.state(zero + 120s);
    check(finished.phase == Phase::done && finished.elapsed == 93s, "Finish must freeze the timer");

    auto invalid = recipe;
    invalid.pours.back().targetGrams = 249;
    check(!brew.load(invalid) && brew.state(zero + 121s).phase == Phase::done,
          "An invalid recipe must preserve the previous session");
    check(brew.load(recipe) && brew.state(zero + 122s).elapsed == 0ms, "A new load must reset the timer");
}
