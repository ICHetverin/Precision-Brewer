#include "server.hpp"
#include "stand.hpp"
#include "protocol.hpp"

#include <chrono>

namespace brewer {
using namespace std::chrono_literals;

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
            client.sendText(encodeState(stand.snapshot()));
        } else if (message->type == ix::WebSocketMessageType::Message) {
            const auto reply = handleCommand(stand, message->binary ? std::string_view{} : message->str);
            client.sendText(reply.ack);
            if (!reply.state.empty()) {
                client.sendText(reply.state);
            }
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
                const auto message = encodeState(stand_.snapshot());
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
