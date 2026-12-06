#include "server.hpp"
#include "stand.hpp"

#include <chrono>
#include <cmath>
#include <stdexcept>
#include <utility>
#include <nlohmann/json.hpp>

namespace brewer {
namespace {

using Json = nlohmann::json;
using namespace std::chrono_literals;
constexpr int protocolVersion = 1;
constexpr std::size_t maxCommandBytes = 32 * 1024;

Json stateMessage(const Snapshot& snapshot)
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
    return message;
}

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

void send(ix::WebSocket& client, const Json& message)
{
    client.sendText(message.dump());
}

void handle(Stand& stand, ix::WebSocket& client, const ix::WebSocketMessage& message)
{
    Json requestId = nullptr;
    std::string code = "invalid_message";
    std::string reason;
    Json replyState;
    try {
        if (message.binary || message.str.size() > maxCommandBytes) {
            throw std::invalid_argument("Expected a text command of at most 32 KiB");
        }
        const auto command = Json::parse(message.str);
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
            replyState = stateMessage(stand.snapshot());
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
    send(client, reply);
    if (!replyState.is_null()) {
        send(client, replyState);
    }
}

}  // namespace

Server::Server(Stand& stand, const std::string& host, int port)
    : server_(port, host, 8, 8), stand_(stand)
{
    server_.disablePerMessageDeflate();
    server_.setOnClientMessageCallback([&stand](auto, ix::WebSocket& client, const auto& message) {
        if (message->type == ix::WebSocketMessageType::Open) {
            if (message->openInfo.uri != "/" || message->openInfo.headers.count("Origin") != 0) {
                client.close(1008, "Expected a native client on /");
                return;
            }
            send(client, stateMessage(stand.snapshot()));
        } else if (message->type == ix::WebSocketMessageType::Message) {
            handle(stand, client, *message);
        }
    });
}

std::string Server::start()
{
    const auto [ok, error] = server_.listen();
    if (!ok) {
        return error;
    }
    server_.start();
    publisher_ = std::thread([this] {
        while (!stopping_) {
            const auto deadline = Clock::now() + 100ms;
            const auto clients = server_.getClients();
            if (!clients.empty()) {
                const auto message = stateMessage(stand_.snapshot()).dump();
                for (const auto& client : clients) {
                    if (client->getReadyState() == ix::ReadyState::Open) {
                        client->sendText(message);
                    }
                }
            }
            std::this_thread::sleep_until(deadline);
        }
    });
    return {};
}

Server::~Server()
{
    stopping_ = true;
    if (publisher_.joinable()) {
        publisher_.join();
        server_.stop();
    }
}

}  // namespace brewer
