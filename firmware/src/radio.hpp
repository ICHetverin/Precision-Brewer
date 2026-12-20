#pragma once

#include "protocol.hpp"
#include <NimBLEDevice.h>
#include <deque>
#include <mutex>

namespace brewer {

class Radio final : private NimBLEServerCallbacks, private NimBLECharacteristicCallbacks {
public:
    explicit Radio(Scale& scale) : scale_(scale) {}
    void begin();
    void tick();
    bool connected();

private:
    void onDisconnect(NimBLEServer*, NimBLEConnInfo&, int) override;
    void onSubscribe(NimBLECharacteristic*, NimBLEConnInfo&, std::uint16_t) override;
    void onWrite(NimBLECharacteristic*, NimBLEConnInfo&) override;

    Scale& scale_;
    std::mutex mutex_;
    NimBLECharacteristic* events_ = nullptr;
    std::optional<std::uint16_t> peer_;
    std::uint32_t generation_ = 0;
    std::string incoming_;
    std::optional<std::string> command_;
    std::deque<std::string> replies_;
    std::string outgoing_;
    std::size_t offset_ = 0;
    Clock::time_point nextState_{};
    Clock::time_point nextPacket_{};
    bool discard_ = false;
};

}  // namespace brewer
