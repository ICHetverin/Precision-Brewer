#include "stand.hpp"

#include <algorithm>
#include <chrono>
#include <utility>
#include <ixwebsocket/IXUuid.h>

namespace brewer {
namespace {

constexpr double platformLoadGrams = 350;
constexpr double flowGramsPerSecond = 25;

}  // namespace

Stand::Stand() : lastTick_(Clock::now()), processId_(ix::uuid4())
{
    brew_.sample(platformLoadGrams, lastTick_);
    brew_.tare();
}

std::string Stand::load(Recipe recipe)
{
    if (const auto reason = validate(recipe); !reason.empty()) {
        return reason;
    }

    std::lock_guard lock(mutex_);
    if (!brew_.load(std::move(recipe))) {
        return "Cannot replace a recipe during brewing";
    }
    addedGrams_ = 0;
    brew_.sample(platformLoadGrams, Clock::now());
    // Each run starts with a virtual empty server and a dry filter.
    brew_.tare();
    ++session_;
    return {};
}

std::string Stand::loadDemo()
{
    using namespace std::chrono_literals;
    return load({"v60-demo", 15, 250, {{40, 45s}, {150, 30s}, {250, 0s}}});
}

std::string Stand::tare()
{
    std::lock_guard lock(mutex_);
    return brew_.tare() ? "" : "Tare is unavailable while brewing";
}

std::string Stand::start()
{
    std::lock_guard lock(mutex_);
    if (!brew_.start()) {
        return "Load a recipe before starting";
    }
    lastTick_ = Clock::now();
    return {};
}

std::string Stand::finish()
{
    std::lock_guard lock(mutex_);
    return brew_.finish(Clock::now()) ? "" : "Finish is available after the final pour";
}

void Stand::tick()
{
    std::lock_guard lock(mutex_);
    const auto now = Clock::now();
    const auto state = brew_.state(now);
    if (state.phase == Phase::armed || state.phase == Phase::pour) {
        const double seconds = std::chrono::duration<double>(now - lastTick_).count();
        addedGrams_ = std::min(brew_.recipe().pours[state.stepIndex].targetGrams + 1e-6,
                               addedGrams_ + flowGramsPerSecond * seconds);
    }
    brew_.sample(platformLoadGrams + addedGrams_, now);
    lastTick_ = now;
}

Snapshot Stand::snapshot()
{
    std::lock_guard lock(mutex_);
    const auto state = brew_.state(Clock::now());
    const auto& recipe = brew_.recipe();
    const double target = recipe.pours.empty() ? 0 : recipe.pours[state.stepIndex].targetGrams;
    const auto id = session_ == 0 ? "" : processId_ + "-" + std::to_string(session_);
    return {state, recipe.id, id, ++sequence_, target};
}

}  // namespace brewer
