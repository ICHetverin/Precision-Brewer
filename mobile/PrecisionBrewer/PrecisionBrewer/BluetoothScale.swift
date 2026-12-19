import Foundation
import CoreBluetooth

// Предлагаемый профиль Precision Brewer. Делегаты CoreBluetooth работают
// на main queue; JSON v1 общий с WebSocket. Один объект на подключение.
@MainActor final class BluetoothScale: NSObject, ScaleTransport, @preconcurrency CBCentralManagerDelegate, @preconcurrency CBPeripheralDelegate {
    private let serviceID = CBUUID(string: "8EE44001-278A-4E27-B94A-C646F38B0B21")
    private let commandID = CBUUID(string: "8EE44002-278A-4E27-B94A-C646F38B0B21")
    private let eventID = CBUUID(string: "8EE44003-278A-4E27-B94A-C646F38B0B21")
    private var central: CBCentralManager?
    private var peripheral: CBPeripheral?
    private var command: CBCharacteristic?
    private var received = Data()
    private var writeReply: CheckedContinuation<Void, Error>?
    private var closed = false
    private let frames = AsyncThrowingStream<Data, Error>.makeStream(bufferingPolicy: .bufferingOldest(64))

    override init() {
        super.init()
        #if targetEnvironment(simulator)
        unavailable("В симуляторе используйте Wi-Fi для связи с локальным стендом. Для Bluetooth LE запустите приложение на iPhone.")
        #else
        // TCC завершает процесс до вызова делегата, если в собранном
        // приложении отсутствует описание доступа к Bluetooth.
        guard let purpose = Bundle.main.object(forInfoDictionaryKey: "NSBluetoothAlwaysUsageDescription") as? String,
              !purpose.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            unavailable("В этой сборке отсутствует описание доступа к Bluetooth. Пересоберите приложение в Xcode.")
            return
        }
        central = CBCentralManager(delegate: self, queue: .main)
        #endif
    }

    private func unavailable(_ message: String) {
        end(NSError(domain: "PrecisionBrewer.Bluetooth", code: 1,
                    userInfo: [NSLocalizedDescriptionKey: message]))
    }

    func close() { end(URLError(.cancelled)) }

    private func end(_ error: Error) {
        guard !closed else { return }
        closed = true
        if central?.state == .poweredOn {
            central?.stopScan()
            if let peripheral { central?.cancelPeripheralConnection(peripheral) }
        }
        frames.continuation.finish(throwing: error)
        writeReply?.resume(throwing: error)
        writeReply = nil
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        guard !closed else { return }
        switch central.state {
        case .poweredOn: central.scanForPeripherals(withServices: [serviceID])
        case .unknown, .resetting: break
        case .unauthorized:
            unavailable("Разрешите Precision Brewer доступ к Bluetooth в настройках конфиденциальности iPhone.")
        case .poweredOff:
            unavailable("Включите Bluetooth в настройках iPhone и повторите подключение.")
        case .unsupported:
            unavailable("Bluetooth LE недоступен на этом устройстве. Выберите Wi-Fi.")
        @unknown default:
            unavailable("Не удалось определить состояние Bluetooth. Повторите подключение.")
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        guard !closed, self.peripheral == nil else { return }
        central.stopScan()
        self.peripheral = peripheral
        peripheral.delegate = self
        central.connect(peripheral)
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.discoverServices([serviceID])
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        end(error ?? URLError(.cannotConnectToHost))
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        end(error ?? URLError(.networkConnectionLost))
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard error == nil, let service = peripheral.services?.first(where: { $0.uuid == serviceID }) else {
            end(error ?? URLError(.unsupportedURL))
            return
        }
        peripheral.discoverCharacteristics([commandID, eventID], for: service)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard error == nil, let items = service.characteristics,
              let command = items.first(where: { $0.uuid == commandID && $0.properties.contains(.write) }),
              let events = items.first(where: { $0.uuid == eventID && $0.properties.contains(.notify) }) else {
            end(error ?? URLError(.cannotParseResponse))
            return
        }
        self.command = command
        peripheral.setNotifyValue(true, for: events)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic,
                    error: Error?) {
        if let error { end(error) }
        else if !characteristic.isNotifying { end(URLError(.networkConnectionLost)) }
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        if let error { end(error); return }
        guard !closed, characteristic.uuid == eventID, let data = characteristic.value else { return }
        received.append(data)
        while let newline = received.firstIndex(of: 10) {
            let frame = Data(received[..<newline])
            received.removeSubrange(...newline)
            guard frame.count <= 32768 else { end(URLError(.dataLengthExceedsMaximum)); return }
            if case .dropped = frames.continuation.yield(frame) {
                end(URLError(.cannotDecodeContentData))
                return
            }
        }
        if received.count > 32768 { end(URLError(.dataLengthExceedsMaximum)) }
    }

    func receive() async throws -> ScaleSocket.Event {
        var iterator = frames.stream.makeAsyncIterator()
        guard let frame = try await iterator.next() else { throw URLError(.networkConnectionLost) }
        return try ScaleSocket.decode(frame)
    }

    func send(_ type: ScaleCommandType, id: String, recipe: Recipe) async throws {
        guard let peripheral, let command else { throw URLError(.notConnectedToInternet) }
        var data = try ScaleSocket.encode(type, id: id, recipe: recipe)
        data.append(10)
        let size = max(1, peripheral.maximumWriteValueLength(for: .withResponse))
        for start in stride(from: 0, to: data.count, by: size) {
            guard !closed, writeReply == nil else { throw URLError(.networkConnectionLost) }
            let chunk = data.subdata(in: start..<min(start + size, data.count))
            try await withCheckedThrowingContinuation { reply in
                writeReply = reply
                peripheral.writeValue(chunk, for: command, type: .withResponse)
            }
        }
    }

    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        guard characteristic.uuid == commandID, let reply = writeReply else { return }
        writeReply = nil
        if let error { reply.resume(throwing: error) } else { reply.resume() }
    }
}
