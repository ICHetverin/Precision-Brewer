#pragma once

#include <atomic>
#include <string>
#include <thread>
#include <ixwebsocket/IXWebSocketServer.h>

namespace brewer {

class Stand;

class Server {
public:
    Server(Stand& stand, const std::string& host, int port);
    ~Server();
    std::string start();

private:
    ix::WebSocketServer server_;
    std::atomic<bool> stopping_{false};
    std::thread publisher_;
    Stand& stand_;
};

}  // namespace brewer
