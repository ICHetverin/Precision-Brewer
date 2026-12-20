#include "radio.hpp"
#include "scale.hpp"

#include <algorithm>
#include <utility>

namespace brewer {

using namespace std::chrono_literals;

void Radio::begin()
{
    NimBLEDevice::init("Precision Brewer");
    auto* server = NimBLEDevice::createServer();
    server->setCallbacks(this, false);
    server->advertiseOnDisconnect(true);
    auto* service = server->createService("8EE44001-278A-4E27-B94A-C646F38B0B21");
    auto* commands = service->createCharacteristic("8EE44002-278A-4E27-B94A-C646F38B0B21", NIMBLE_PROPERTY::WRITE);
    events_ = service->createCharacteristic("8EE44003-278A-4E27-B94A-C646F38B0B21", NIMBLE_PROPERTY::NOTIFY);
    commands->setCallbacks(this);
    events_->setCallbacks(this);
    service->start();

    auto* advertising = NimBLEDevice::getAdvertising();
    advertising->addServiceUUID(service->getUUID());
    advertising->enableScanResponse(true);
    advertising->setName("Precision Brewer");
    advertising->start();
}

void Radio::onDisconnect(NimBLEServer*, NimBLEConnInfo& info, int)
{
    std::lock_guard lock(mutex_);
    if (peer_ == info.getConnHandle()) {
        peer_.reset();
        ++generation_;
    }
}

void Radio::onSubscribe(NimBLECharacteristic*, NimBLEConnInfo& info, std::uint16_t mode)
{
    std::lock_guard lock(mutex_);
    const auto handle = info.getConnHandle();
    if (mode == 0 && peer_ == handle) {
        peer_.reset();
    } else if (mode != 0 && !peer_) {
        peer_ = handle;
    } else {
        return;
    }
    ++generation_;
    incoming_.clear();
    command_.reset();
    replies_.clear();
    outgoing_.clear();
    offset_ = 0;
    discard_ = false;
    nextState_ = {};
    nextPacket_ = {};
}

void Radio::onWrite(NimBLECharacteristic* characteristic, NimBLEConnInfo& info)
{
    std::lock_guard lock(mutex_);
    if (peer_ != info.getConnHandle()) return;

    const auto packet = characteristic->getValue();
    for (std::size_t index = 0; index < packet.size(); ++index) {
        const auto byte = static_cast<char>(packet.data()[index]);
        if (byte == '\n') {
            if (!command_) command_ = discard_ ? std::string{} : std::move(incoming_);
            incoming_.clear();
            discard_ = false;
        } else if (!discard_) {
            if (incoming_.size() < maxCommandBytes) incoming_.push_back(byte);
            else discard_ = true;
        }
    }
}

bool Radio::connected()
{
    std::lock_guard lock(mutex_);
    return peer_.has_value();
}

void Radio::tick()
{
    std::optional<std::string> command;
    std::uint32_t generation = 0;
    {
        std::lock_guard lock(mutex_);
        if (!peer_) return;
        generation = generation_;
        if (command_ && replies_.size() < 4) {
            command = std::move(command_);
            command_.reset();
        }
    }

    ProtocolReply reply;
    if (command) reply = handleCommand(scale_, *command);

    std::lock_guard lock(mutex_);
    if (!peer_ || generation != generation_) return;
    if (command) {
        replies_.push_back(std::move(reply.ack) + '\n');
        if (!reply.state.empty()) replies_.push_back(std::move(reply.state) + '\n');
    }
    const auto now = Clock::now();
    if (now < nextPacket_) return;
    if (outgoing_.empty()) {
        if (!replies_.empty()) {
            outgoing_ = std::move(replies_.front());
            replies_.pop_front();
        } else if (now >= nextState_) {
            outgoing_ = encodeState(scale_.snapshot()) + '\n';
            nextState_ = now + 200ms;
        } else {
            return;
        }
    }
    const auto length = std::min<std::size_t>(20, outgoing_.size() - offset_);
    if (events_->notify(reinterpret_cast<const std::uint8_t*>(outgoing_.data() + offset_), length, *peer_)) {
        offset_ += length;
        if (offset_ == outgoing_.size()) {
            outgoing_.clear();
            offset_ = 0;
        }
    }
    nextPacket_ = now + 5ms;
}

}  // namespace brewer
