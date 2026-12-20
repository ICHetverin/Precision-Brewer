#pragma once

#include "brew.hpp"

#include <cstddef>
#include <string>
#include <string_view>

namespace brewer {

class Scale;
struct Snapshot;
inline constexpr std::size_t maxCommandBytes = 32 * 1024;

struct ProtocolReply {
    std::string ack;
    std::string state;
};

std::string encodeRecipe(const Recipe& recipe);
std::optional<Recipe> decodeRecipe(std::string_view message);
std::string encodeState(const Snapshot& snapshot);
ProtocolReply handleCommand(Scale& stand, std::string_view message);

}  // namespace brewer
