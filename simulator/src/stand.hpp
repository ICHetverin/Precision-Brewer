#pragma once

#include "scale.hpp"

#include <mutex>
#include <string>

namespace brewer {

class Stand final : public Scale {
public:
    Stand();
    std::string load(Recipe recipe) override;
    std::string loadDemo();
    std::string tare() override;
    std::string start() override;
    std::string finish() override;
    void tick();
    Snapshot snapshot() override;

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
