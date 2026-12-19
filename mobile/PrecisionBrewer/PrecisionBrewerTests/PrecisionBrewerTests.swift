import Foundation
import Testing
@testable import PrecisionBrewer

@MainActor
struct PrecisionBrewerTests {
    #if targetEnvironment(simulator)
    @Test func bluetoothInSimulator() async throws {
        let model = BrewViewModel()
        model.useBluetooth = true
        model.connect()
        let deadline = ContinuousClock.now.advanced(by: .seconds(2))
        while model.connection == .connecting && ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(20))
        }
        #expect(model.connection == .disconnected)
        #expect(model.error?.contains("Wi-Fi") == true)
    }
    #endif

    @Test func idleSnapshot() throws {
        let json = #"{"version":1,"type":"state","sessionId":null,"recipeId":null,"seq":5,"elapsedMs":0,"remainingMs":0,"weightG":0,"stepIndex":null,"targetG":null,"phase":"idle"}"#
        guard case let .state(state) = try ScaleSocket.decode(Data(json.utf8)) else {
            Issue.record("Ожидался снимок")
            return
        }
        #expect(state.sessionId == nil)
        #expect(state.stepIndex == nil)
        #expect(state.elapsedMs == 0)
    }

    @Test func rejection() throws {
        let json = #"{"version":1,"type":"ack","requestId":"2","ok":false,"error":{"code":"invalid_state","message":"Load a recipe before starting"}}"#
        guard case let .ack(ack) = try ScaleSocket.decode(Data(json.utf8)) else {
            Issue.record("Ожидался ответ на команду")
            return
        }
        #expect(ack.requestId == "2")
        #expect(!ack.ok)
        #expect(ack.error?.code == "invalid_state")
    }

    @Test func rejectsUnknownVersion() {
        #expect(throws: URLError.self) {
            try ScaleSocket.decode(Data(#"{"version":2,"type":"state"}"#.utf8))
        }
    }

    @Test func rejectsInvalidAddress() {
        let model = BrewViewModel()
        model.address = "https://example.com/api"
        model.connect()
        #expect(model.error != nil)
        #expect(model.connection == .disconnected)
        #expect(!model.allows(.loadRecipe))
    }

    // Включается только с выделенным стендом: тест запускает настоящий пролив.
    @Test(.enabled(if: ProcessInfo.processInfo.environment["BREWER_TEST_URL"] != nil))
    func liveExchange() async throws {
        let model = BrewViewModel()
        model.address = try #require(ProcessInfo.processInfo.environment["BREWER_TEST_URL"])
        defer { model.disconnect() }
        func wait(_ seconds: Int = 6, until condition: () -> Bool) async throws {
            let end = ContinuousClock.now.advanced(by: .seconds(seconds))
            while !condition() {
                if let error = model.error {
                    Issue.record("Ошибка обмена: \(error)")
                    throw URLError(.badServerResponse)
                }
                guard ContinuousClock.now < end else { throw URLError(.timedOut) }
                try await Task.sleep(for: .milliseconds(50))
            }
        }

        model.connect()
        try await wait { model.allows(.loadRecipe) }
        #expect(!model.allows(.start))
        model.send(.loadRecipe)
        #expect(!model.allows(.start))
        try await wait { model.allows(.start) }
        #expect(model.notice == "ОС подтвердила загрузку рецепта.")
        model.send(.tare)
        try await wait { model.allows(.start) }
        model.send(.start)
        try await wait { model.state?.phase == .pause }
        let first = try #require(model.state)
        #expect(first.weightG == 40)
        #expect(first.stepIndex == 0)
        #expect(!model.allows(.tare))
        model.disconnect()
        let count = model.samples.count
        try await Task.sleep(for: .seconds(1))
        #expect(model.samples.count == count)
        model.connect()
        try await wait { model.connection.isConnected }
        let recovered = try #require(model.state)
        #expect(recovered.sessionId == first.sessionId)
        #expect(recovered.remainingMs < first.remainingMs)
        #expect(recovered.elapsedMs > first.elapsedMs)
        #expect(Set(model.samples.map(\.segment)).count == 2)
        try await wait(55) { model.state?.stepIndex == 1 && model.state?.phase == .pause }
        #expect(model.state?.weightG == 150)
        try await wait(40) { model.allows(.finish) }
        #expect(model.state?.weightG == 250)
        model.send(.finish)
        try await wait { model.state?.phase == .done }
        let elapsed = model.state?.elapsedMs
        try await Task.sleep(for: .milliseconds(350))
        #expect(model.state?.elapsedMs == elapsed)
        model.send(.loadRecipe)
        try await wait { model.allows(.start) }
        #expect(model.state?.sessionId != first.sessionId)
        #expect(model.samples.isEmpty)
    }
}
