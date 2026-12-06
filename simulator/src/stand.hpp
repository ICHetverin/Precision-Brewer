#pragma once

#include "brew.hpp"

#include <mutex>
#include <string>

namespace brewer {

struct Snapshot {
    State brew;
    std::string recipeId;
    std::string sessionId;
    std::uint64_t seq;
    double targetGrams;
};

class Stand {
public:
    Stand();
    std::string load(Recipe recipe);
    std::string loadDemo();
    std::string tare();
    std::string start();
    std::string finish();
    void tick();
    Snapshot snapshot();

private:
    std::mutex mutex_;
    Brew brew_;
    Clock::time_point lastTick_;
    const std::string processId_;
    std::uint64_t session_ = 0;
    std::uint64_t sequence_ = 0;
    double addedGrams_ = 0;
};

}  // namespace brewer
