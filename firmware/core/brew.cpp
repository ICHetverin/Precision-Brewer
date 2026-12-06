#include "brew.hpp"

#include <algorithm>
#include <cmath>
#include <utility>

namespace brewer {
namespace {

bool inRange(double value, double minimum, double maximum)
{
    return std::isfinite(value) && value >= minimum && value <= maximum;
}

}  // namespace

std::string validate(const Recipe& recipe)
{
    if (recipe.id.empty() || recipe.id.size() > 100) {
        return "Recipe id must contain 1–100 bytes";
    }
    if (!inRange(recipe.coffeeGrams, 0.1, 100) || !inRange(recipe.waterGrams, 0.1, 2000)) {
        return "Coffee or water mass is out of range";
    }
    if (recipe.pours.empty() || recipe.pours.size() > 30) {
        return "Recipe must contain 1–30 pours";
    }

    double previousTarget = 0;
    for (const Pour& pour : recipe.pours) {
        if (!inRange(pour.targetGrams, 0.1, recipe.waterGrams) ||
            pour.targetGrams <= previousTarget || pour.pause < Milliseconds::zero() ||
            pour.pause > std::chrono::seconds(9999)) {
            return "Pour targets must increase and pauseSec must be between 0 and 9999";
        }
        previousTarget = pour.targetGrams;
    }
    if (previousTarget != recipe.waterGrams) {
        return "Final pour target must equal waterGrams";
    }
    return {};
}

const char* phaseName(Phase phase)
{
    switch (phase) {
    case Phase::idle: return "idle";
    case Phase::ready: return "ready";
    case Phase::armed: return "armed";
    case Phase::pour: return "pour";
    case Phase::pause: return "pause";
    case Phase::drain: return "drain";
    case Phase::done: return "done";
    }
    return "idle";
}

bool Brew::load(Recipe recipe)
{
    if (state_.phase != Phase::idle && state_.phase != Phase::ready && state_.phase != Phase::done) {
        return false;
    }
    if (!validate(recipe).empty()) {
        return false;
    }

    recipe_ = std::move(recipe);
    state_ = {};
    state_.phase = Phase::ready;
    state_.weightGrams = rawGrams_ - tareGrams_;
    startedAt_.reset();
    return true;
}

bool Brew::tare()
{
    if (state_.phase != Phase::idle && state_.phase != Phase::ready && state_.phase != Phase::done) {
        return false;
    }
    tareGrams_ = rawGrams_;
    state_.weightGrams = 0;
    return true;
}

bool Brew::start()
{
    if (state_.phase != Phase::ready) {
        return false;
    }
    state_.phase = Phase::armed;
    return true;
}

bool Brew::finish(Clock::time_point now)
{
    if (state_.phase != Phase::drain) {
        return false;
    }
    state_.elapsed = state(now).elapsed;
    state_.phase = Phase::done;
    return true;
}

void Brew::advance()
{
    if (state_.stepIndex + 1 == recipe_.pours.size()) {
        state_.phase = Phase::drain;
    } else {
        ++state_.stepIndex;
        state_.phase = Phase::pour;
    }
}

void Brew::sample(double rawGrams, Clock::time_point now)
{
    if (std::isfinite(rawGrams)) {
        rawGrams_ = rawGrams;
        state_.weightGrams = rawGrams_ - tareGrams_;
    }

    // Ignore small changes on the unloaded platform until water actually arrives.
    if (state_.phase == Phase::armed && state_.weightGrams >= std::min(1.0, recipe_.pours.front().targetGrams)) {
        startedAt_ = now;
        state_.phase = Phase::pour;
    }

    if (state_.phase == Phase::pause && now >= pauseUntil_) {
        advance();
    }
    if (state_.phase != Phase::pour) {
        return;
    }

    const Pour& pour = recipe_.pours[state_.stepIndex];
    if (state_.weightGrams >= pour.targetGrams) {
        if (pour.pause == Milliseconds::zero()) {
            advance();
        } else {
            pauseUntil_ = now + pour.pause;
            state_.phase = Phase::pause;
        }
    }
}

State Brew::state(Clock::time_point now) const
{
    State snapshot = state_;
    if (startedAt_ && state_.phase != Phase::done) {
        snapshot.elapsed = std::chrono::duration_cast<Milliseconds>(now - *startedAt_);
    }
    if (state_.phase == Phase::pause) {
        snapshot.remaining = std::max(Milliseconds::zero(),
            std::chrono::ceil<Milliseconds>(pauseUntil_ - now));
    }
    return snapshot;
}

}  // namespace brewer
