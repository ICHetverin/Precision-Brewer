import Foundation

protocol ScaleTransport: AnyObject {
    func close()
    func send(_ command: ScaleCommandType, id: String, recipe: Recipe) async throws
    func receive() async throws -> ScaleSocket.Event
}

/// Один экземпляр обслуживает одно подключение. Все сетевые ожидания асинхронны.
final class ScaleSocket: ScaleTransport {
    enum Event {
        case state(BrewState)
        case ack(ScaleAck)
    }

    private let task: URLSessionWebSocketTask

    init(url: URL) {
        task = URLSession.shared.webSocketTask(with: url)
        task.resume()
    }

    func close() {
        task.cancel(with: .goingAway, reason: nil)
    }

    func send(_ command: ScaleCommandType, id: String, recipe: Recipe) async throws {
        let data = try Self.encode(command, id: id, recipe: recipe)
        try await task.send(.string(String(decoding: data, as: UTF8.self)))
    }

    static func encode(_ command: ScaleCommandType, id: String, recipe: Recipe) throws -> Data {
        let data: Data
        if command == .loadRecipe {
            let load = LoadRecipeCommand(version: 1, type: command, requestId: id, recipe: recipe)
            data = try JSONEncoder().encode(load)
        } else {
            data = try JSONEncoder().encode(ScaleCommand(version: 1, type: command, requestId: id))
        }
        return data
    }

    func receive() async throws -> Event {
        guard case let .string(frame) = try await task.receive() else {
            throw URLError(.cannotParseResponse)
        }
        return try Self.decode(Data(frame.utf8))
    }

    static func decode(_ data: Data) throws -> Event {
        let decoder = JSONDecoder()
        let header = try decoder.decode(MessageHeader.self, from: data)
        guard header.version == 1 else { throw URLError(.cannotParseResponse) }
        switch header.type {
        case "state": return .state(try decoder.decode(BrewState.self, from: data))
        case "ack": return .ack(try decoder.decode(ScaleAck.self, from: data))
        default: throw URLError(.cannotParseResponse)
        }
    }
}
