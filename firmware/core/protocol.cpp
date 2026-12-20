#include "protocol.hpp"
#include "scale.hpp"

#include <cmath>
#include <stdexcept>
#include <utility>
#include <nlohmann/json.hpp>

namespace brewer {
namespace {

using Json = nlohmann::json;
constexpr int protocolVersion = 1;

Recipe readRecipe(const Json& value)
{
    Recipe recipe = {
        value.at("id").get<std::string>(),
        value.at("coffeeGrams").get<double>(),
        value.at("waterGrams").get<double>(),
        {}
    };
    const auto& pours = value.at("pours");
    if (!pours.is_array() || pours.empty() || pours.size() > 30) {
        throw std::invalid_argument("Recipe must contain 1–30 pours");
    }
    for (const auto& pour : pours) {
        const auto& pause = pour.at("pauseSec");
        if (!pause.is_number_integer() || pause < 0 || pause > 9999) {
            throw std::invalid_argument("pauseSec must be an integer from 0 to 9999");
        }
        recipe.pours.push_back({
            pour.at("targetGrams").get<double>(), std::chrono::seconds(pause.get<int>())
        });
    }
    return recipe;
}

}  // namespace

std::string encodeRecipe(const Recipe& recipe)
{
    auto pours = Json::array();
    for (const auto& pour : recipe.pours) {
        pours.push_back({{"targetGrams", pour.targetGrams},
                         {"pauseSec", std::chrono::duration_cast<std::chrono::seconds>(pour.pause).count()}});
    }
    return Json{{"id", recipe.id}, {"coffeeGrams", recipe.coffeeGrams},
                {"waterGrams", recipe.waterGrams}, {"pours", pours}}.dump();
}

std::optional<Recipe> decodeRecipe(std::string_view message)
{
    try {
        auto recipe = readRecipe(Json::parse(message));
        if (validate(recipe).empty()) return recipe;
    } catch (const std::exception&) {
        return std::nullopt;
    }
    return std::nullopt;
}

std::string encodeState(const Snapshot& snapshot)
{
    const auto& state = snapshot.brew;
    Json message = {
        {"version", protocolVersion}, {"type", "state"}, {"seq", snapshot.seq},
        {"elapsedMs", state.elapsed.count()}, {"remainingMs", state.remaining.count()},
        {"weightG", std::round(state.weightGrams * 10) / 10}, {"phase", phaseName(state.phase)}
    };
    if (snapshot.sessionId.empty()) {
        message.update(Json{{"sessionId", nullptr}, {"recipeId", nullptr},
                            {"stepIndex", nullptr}, {"targetG", nullptr}});
    } else {
        message.update(Json{{"sessionId", snapshot.sessionId}, {"recipeId", snapshot.recipeId},
                            {"stepIndex", state.stepIndex}, {"targetG", snapshot.targetGrams}});
    }
    return message.dump();
}

ProtocolReply handleCommand(Scale& stand, std::string_view message)
{
    Json requestId = nullptr;
    std::string code = "invalid_message";
    std::string reason;
    std::string replyState;
    try {
        if (message.size() > maxCommandBytes) {
            throw std::invalid_argument("Expected a text command of at most 32 KiB");
        }
        const auto command = Json::parse(message);
        const auto& id = command.at("requestId");
        if (!id.is_string() || id.get_ref<const std::string&>().empty() ||
            id.get_ref<const std::string&>().size() > 100) {
            throw std::invalid_argument("requestId must contain 1–100 bytes");
        }
        requestId = id;
        const auto& version = command.at("version");
        if (!version.is_number_integer() || version != protocolVersion) {
            code = "unsupported_version";
            throw std::invalid_argument("Only protocol version 1 is supported");
        }
        const auto type = command.at("type").get<std::string>();
        if (type == "loadRecipe") {
            code = "invalid_recipe";
            // Parse before calling the stand so a failed load preserves the current session.
            const auto recipe = readRecipe(command.at("recipe"));
            reason = validate(recipe);
            if (reason.empty()) {
                code = "invalid_state";
                reason = stand.load(recipe);
            }
        } else if (type == "start" || type == "tare" || type == "finish") {
            code = "invalid_state";
            if (type == "start") {
                reason = stand.start();
            } else if (type == "tare") {
                reason = stand.tare();
            } else {
                reason = stand.finish();
            }
        } else if (type == "getState") {
            replyState = encodeState(stand.snapshot());
        } else {
            code = "unknown_command";
            reason = "Unknown command type";
        }
    } catch (const Json::exception&) {
        reason = "Missing field, invalid JSON or unexpected field type";
    } catch (const std::invalid_argument& error) {
        reason = error.what();
    }

    Json reply = {{"version", protocolVersion}, {"type", "ack"}, {"requestId", requestId},
                  {"ok", reason.empty()}};
    if (!reason.empty()) {
        reply["error"] = {{"code", code}, {"message", reason}};
    }
    return {reply.dump(), std::move(replyState)};
}

}  // namespace brewer
