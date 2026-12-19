#pragma once

#include "brew.hpp"

namespace brewer {

struct Snapshot {
    State brew;
    std::string recipeId;
    std::string sessionId;
    std::uint64_t seq;
    double targetGrams;
};

class Scale {
public:
    virtual ~Scale() = default;
    virtual std::string load(Recipe recipe) = 0;
    virtual std::string tare() = 0;
    virtual std::string start() = 0;
    virtual std::string finish() = 0;
    virtual Snapshot snapshot() = 0;
};

}  // namespace brewer
