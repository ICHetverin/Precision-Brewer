#include "display.hpp"
#include "server.hpp"
#include "stand.hpp"
#ifdef __APPLE__
#include "bluetooth.hpp"
#endif

#include <charconv>
#include <chrono>
#include <csignal>
#include <exception>
#include <iostream>
#include <memory>
#include <string>
#include <string_view>
#include <thread>

namespace {

volatile std::sig_atomic_t interrupted = 0;

void stop(int)
{
    interrupted = 1;
}

bool shouldStop()
{
    return interrupted != 0;
}

void usage()
{
    std::cout << "Usage: brew_sim [--headless] [--ble] [--bind IPv4-address] [--port 1-65535]\n";
}

}  // namespace

int main(int argc, char** argv)
{
    using namespace std::chrono_literals;
    std::string host = "127.0.0.1";
    int port = 8765;
    bool headless = false;
    bool bluetooth = false;
    for (int i = 1; i < argc; ++i) {
        const std::string_view flag(argv[i]);
        if (flag == "--help") {
            usage();
            return 0;
        }
        if (flag == "--headless") {
            headless = true;
        } else if (flag == "--ble") {
            bluetooth = true;
        } else if (flag == "--bind" && i + 1 < argc) {
            host = argv[++i];
        } else if (flag == "--port" && i + 1 < argc) {
            const std::string_view value(argv[++i]);
            const auto end = value.data() + value.size();
            const auto result = std::from_chars(value.data(), end, port);
            if (result.ec != std::errc{} || result.ptr != end || port < 1 || port > 65535) {
                usage();
                return 2;
            }
        } else {
            usage();
            return 2;
        }
    }

    std::signal(SIGINT, stop);
    std::signal(SIGTERM, stop);
    try {
        brewer::Stand stand;
        brewer::Server server(stand, host, port);
        if (const auto error = server.start(); !error.empty()) {
            std::cerr << "WebSocket: " << error << '\n';
            return 1;
        }
        std::cout << "WebSocket ready on ws://" << host << ':' << port << '/' << std::endl;
#ifdef __APPLE__
        std::unique_ptr<brewer::Bluetooth> radio;
        if (bluetooth) {
            radio = std::make_unique<brewer::Bluetooth>(stand);
        }
#else
        if (bluetooth) {
            std::cerr << "Bluetooth requires macOS.\n";
            return 2;
        }
#endif
        if (headless) {
            while (!shouldStop()) {
                stand.tick();
                std::this_thread::sleep_for(10ms);
            }
        } else {
            brewer::runWindow(stand, shouldStop);
        }
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
