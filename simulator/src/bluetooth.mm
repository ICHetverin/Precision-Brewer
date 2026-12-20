#import <CoreBluetooth/CoreBluetooth.h>
#import <Foundation/Foundation.h>

#include "bluetooth.hpp"
#include "protocol.hpp"
#include "stand.hpp"

#include <algorithm>
#include <deque>
#include <iostream>

namespace {

NSString* const serviceUUID = @"8EE44001-278A-4E27-B94A-C646F38B0B21";
NSString* const commandsUUID = @"8EE44002-278A-4E27-B94A-C646F38B0B21";
NSString* const eventsUUID = @"8EE44003-278A-4E27-B94A-C646F38B0B21";

}  // namespace

@interface BrewerPeripheral : NSObject <CBPeripheralManagerDelegate>
- (instancetype)initWithStand:(brewer::Stand&)stand;
- (void)shutdown;
@end

@implementation BrewerPeripheral {
    brewer::Stand* _stand;
    dispatch_queue_t _queue;
    dispatch_source_t _timer;
    CBPeripheralManager* _manager;
    CBMutableCharacteristic* _commands;
    CBMutableCharacteristic* _events;
    CBCentral* _client;
    std::string _incoming;
    std::deque<std::string> _replies;
    std::string _sending;
    std::size_t _offset;
}

- (instancetype)initWithStand:(brewer::Stand&)stand
{
    self = [super init];
    if (self) {
        _stand = &stand;
        _queue = dispatch_queue_create("precision-brewer.bluetooth", DISPATCH_QUEUE_SERIAL);
        _manager = [[CBPeripheralManager alloc] initWithDelegate:self queue:_queue];
        _timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, _queue);
        dispatch_source_set_timer(_timer, dispatch_time(DISPATCH_TIME_NOW, 0),
                                  200 * NSEC_PER_MSEC, 20 * NSEC_PER_MSEC);
        __weak BrewerPeripheral* weakSelf = self;
        dispatch_source_set_event_handler(_timer, ^{ [weakSelf publishState]; });
        dispatch_resume(_timer);
    }
    return self;
}

- (void)shutdown
{
    dispatch_sync(_queue, ^{
        dispatch_source_cancel(self->_timer);
        self->_manager.delegate = nil;
        if (self->_manager.state == CBManagerStatePoweredOn) {
            [self->_manager stopAdvertising];
            [self->_manager removeAllServices];
        }
        self->_stand = nullptr;
    });
}

- (void)resetClient
{
    _client = nil;
    _incoming.clear();
    _replies.clear();
    _sending.clear();
    _offset = 0;
}

- (void)advertise
{
    [_manager startAdvertising:@{CBAdvertisementDataLocalNameKey: @"Precision Brewer",
                                  CBAdvertisementDataServiceUUIDsKey: @[[CBUUID UUIDWithString:serviceUUID]]}];
}

- (void)peripheralManagerDidUpdateState:(CBPeripheralManager*)manager
{
    [self resetClient];
    if (manager.state != CBManagerStatePoweredOn) {
        if (manager.state != CBManagerStateUnknown && manager.state != CBManagerStateResetting) {
            std::cerr << "Bluetooth unavailable (CoreBluetooth state " << manager.state << ")\n";
        }
        return;
    }
    _commands = [[CBMutableCharacteristic alloc] initWithType:[CBUUID UUIDWithString:commandsUUID]
        properties:CBCharacteristicPropertyWrite value:nil permissions:CBAttributePermissionsWriteable];
    _events = [[CBMutableCharacteristic alloc] initWithType:[CBUUID UUIDWithString:eventsUUID]
        properties:CBCharacteristicPropertyNotify value:nil permissions:0];
    auto* service = [[CBMutableService alloc] initWithType:[CBUUID UUIDWithString:serviceUUID] primary:YES];
    service.characteristics = @[_commands, _events];
    [manager addService:service];
}

- (void)peripheralManager:(CBPeripheralManager*)manager didAddService:(CBService*)service error:(NSError*)error
{
    if (error == nil) {
        [self advertise];
    } else {
        std::cerr << "Bluetooth service: " << error.localizedDescription.UTF8String << '\n';
    }
}

- (void)peripheralManagerDidStartAdvertising:(CBPeripheralManager*)manager error:(NSError*)error
{
    if (error == nil) {
        std::cout << "Bluetooth advertising as Precision Brewer" << std::endl;
    } else {
        std::cerr << "Bluetooth advertising: " << error.localizedDescription.UTF8String << '\n';
    }
}

- (void)peripheralManager:(CBPeripheralManager*)manager central:(CBCentral*)central
    didSubscribeToCharacteristic:(CBCharacteristic*)characteristic
{
    if (characteristic != _events || _client != nil) {
        return;
    }
    _client = central;
    [manager stopAdvertising];
    [self publishState];
}

- (void)peripheralManager:(CBPeripheralManager*)manager central:(CBCentral*)central
    didUnsubscribeFromCharacteristic:(CBCharacteristic*)characteristic
{
    if (characteristic == _events && [central.identifier isEqual:_client.identifier]) {
        [self resetClient];
        [self advertise];
    }
}

- (void)peripheralManager:(CBPeripheralManager*)manager didReceiveWriteRequests:(NSArray<CBATTRequest*>*)requests
{
    CBATTError result = CBATTErrorSuccess;
    for (CBATTRequest* request in requests) {
        if (request.characteristic != _commands || ![request.central.identifier isEqual:_client.identifier]) {
            result = CBATTErrorWriteNotPermitted;
            break;
        }
        if (request.offset != 0 || request.value.length == 0) {
            result = CBATTErrorInvalidOffset;
            break;
        }
        if (_incoming.size() + request.value.length > brewer::maxCommandBytes + 1) {
            _incoming.clear();
            result = CBATTErrorInvalidAttributeValueLength;
            break;
        }
        if (_replies.size() >= 16) {
            _incoming.clear();
            result = CBATTErrorInsufficientResources;
            break;
        }
        _incoming.append(static_cast<const char*>(request.value.bytes), request.value.length);
        const auto newline = _incoming.find('\n');
        if (newline != std::string::npos) {
            if (newline + 1 != _incoming.size()) {
                _incoming.clear();
                result = CBATTErrorInvalidPdu;
                break;
            }
            const auto reply = brewer::handleCommand(*_stand, std::string_view(_incoming).substr(0, newline));
            _incoming.clear();
            _replies.push_back(reply.ack + '\n');
            if (!reply.state.empty()) {
                _replies.push_back(reply.state + '\n');
            }
        }
    }
    if (requests.firstObject) {
        [manager respondToRequest:requests.firstObject withResult:result];
    }
    [self flush];
}

- (void)publishState
{
    if (_client != nil && _sending.empty() && _replies.empty()) {
        _sending = brewer::encodeState(_stand->snapshot()) + '\n';
        [self flush];
    }
}

- (void)peripheralManagerIsReadyToUpdateSubscribers:(CBPeripheralManager*)manager
{
    [self flush];
}

- (void)flush
{
    if (_client == nil || _client.maximumUpdateValueLength == 0) {
        return;
    }
    while (!_sending.empty() || !_replies.empty()) {
        if (_sending.empty()) {
            _sending = std::move(_replies.front());
            _replies.pop_front();
        }
        const auto length = std::min<std::size_t>(_client.maximumUpdateValueLength, _sending.size() - _offset);
        auto* packet = [NSData dataWithBytes:_sending.data() + _offset length:length];
        if (![_manager updateValue:packet forCharacteristic:_events onSubscribedCentrals:@[_client]]) {
            return;
        }
        _offset += length;
        if (_offset == _sending.size()) {
            _sending.clear();
            _offset = 0;
        }
    }
}
@end

namespace brewer {

struct Bluetooth::Impl {
    BrewerPeripheral* peripheral;
};

Bluetooth::Bluetooth(Stand& stand)
    : impl_(std::make_unique<Impl>())
{
    impl_->peripheral = [[BrewerPeripheral alloc] initWithStand:stand];
}

Bluetooth::~Bluetooth()
{
    [impl_->peripheral shutdown];
}

}  // namespace brewer
