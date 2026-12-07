import Foundation
import Observation

@MainActor @Observable
final class BrewViewModel {
    var address = "ws://127.0.0.1:8765/"
    private(set) var connection: ConnectionState = .disconnected
    private(set) var state: BrewState?
    private(set) var samples: [BrewSample] = []
    private(set) var notice: String?
    private(set) var error: String?

    private(set) var recipe = Recipe.v60
    private(set) var recipeTitle = "Тестовый V60"
    private var requestedRecipeID: String?

    var canSelectRecipe: Bool {
        pending == nil && !awaitingLoadedState
    }

    func selectRecipe(_ recipe: Recipe, title: String) {
        guard canSelectRecipe else { return }
        self.recipe = recipe
        recipeTitle = title
        confirmedSession = nil
        notice = nil
    }

    private var socket: ScaleSocket?
    private var reader: Task<Void, Never>?
    private var watchdog: Task<Void, Never>?
    private var deadline: Task<Void, Never>?
    private var lastStateAt = ContinuousClock.now
    private var lastSequenceOnConnection: Int?
    private var segment = 0
    private var pending: (id: String, command: ScaleCommandType)?
    private var confirmedSession: String?
    private var previousLoadSession: String?
    private var awaitingLoadedState = false
    private var endpoint: URL?

    func connect() {
        guard connection != .connecting, !connection.isConnected else { return }
        guard let parts = URLComponents(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
              ["ws", "wss"].contains(parts.scheme?.lowercased() ?? ""),
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              ["", "/"].contains(parts.path), parts.query == nil, parts.fragment == nil,
              let url = parts.url else {
            error = "Введите адрес стенда, например ws://127.0.0.1:8765/"
            return
        }
        if endpoint != url {
            state = nil
            samples = []
            confirmedSession = nil
        }
        endpoint = url
        error = nil
        notice = nil
        connection = .connecting
        lastSequenceOnConnection = nil
        segment += 1
        let client = ScaleSocket(url: url)
        socket = client
        lastStateAt = .now

        // Старый receive может завершиться уже после переподключения.
        // Сравнение экземпляров защищает новое соединение от его результата.
        reader = Task {
            do {
                while !Task.isCancelled {
                    let event = try await client.receive()
                    guard socket === client else { return }
                    switch event {
                    case .state(let snapshot):
                        apply(snapshot)
                    case .ack(let ack): acknowledge(ack)
                    }
                }
            } catch {
                guard socket === client else { return }
                lost(error.localizedDescription)
            }
        }
        watchdog = Task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                guard socket === client else { return }
                if lastStateAt.duration(to: .now) >= .seconds(8) {
                    lost("Стенд не прислал состояние за 8 секунд.")
                    return
                }
            }
        }
    }

    func disconnect() {
        let client = socket
        socket = nil
        reader?.cancel()
        watchdog?.cancel()
        deadline?.cancel()
        client?.close()
        pending = nil
        awaitingLoadedState = false
        connection = .disconnected
        notice = nil
    }

    private func lost(_ reason: String) {
        disconnect()
        connection = .connectionLost
        error = reason
    }

    func allows(_ command: ScaleCommandType) -> Bool {
        guard connection.isConnected, pending == nil, !awaitingLoadedState, let state else { return false }
        switch command {
        case .loadRecipe, .tare: return [.idle, .ready, .done].contains(state.phase)
        case .start: return state.phase == .ready && confirmedSession != nil && confirmedSession == state.sessionId
        case .finish: return state.phase == .drain
        case .getState: return true
        }
    }

    func send(_ command: ScaleCommandType) {
        guard allows(command), let socket else { return }
        let recipe = self.recipe
        let id = UUID().uuidString
        pending = (id, command)
        notice = "Ожидаем подтверждение…"
        error = nil
        if command == .loadRecipe {
            requestedRecipeID = recipe.id
            previousLoadSession = state?.sessionId
            confirmedSession = nil
        }
        deadline = Task {
            try? await Task.sleep(for: .seconds(5))
            guard !Task.isCancelled, self.socket === socket else { return }
            if pending?.id == id || awaitingLoadedState {
                pending = nil
                awaitingLoadedState = false
                notice = nil
                error = "Истекло время ожидания ответа на команду. Проверьте текущие показания весов."
            }
        }
        Task {
            do { try await socket.send(command, id: id, recipe: recipe) }
            catch {
                guard self.socket === socket else { return }
                lost(error.localizedDescription)
            }
        }
    }

    private func acknowledge(_ ack: ScaleAck) {
        guard let pending, pending.id == ack.requestId else { return }
        self.pending = nil
        if !ack.ok {
            deadline?.cancel()
            error = ack.error.map { "\($0.code): \($0.message)" } ?? "ОС отклонила команду."
            notice = nil
        } else if pending.command == .loadRecipe {
            awaitingLoadedState = true
            notice = "ОС подтвердила загрузку V60."
            confirmLoadIfReady()
        } else {
            deadline?.cancel()
            notice = "ОС подтвердила команду \(pending.command.rawValue)."
        }
    }

    // ack и state публикуются независимо. Проверяем условие при получении каждого.
    private func confirmLoadIfReady() {
        guard awaitingLoadedState, let state, let id = state.sessionId,
              id != previousLoadSession, state.recipeId == requestedRecipeID, state.phase == .ready else { return }
        confirmedSession = id
        awaitingLoadedState = false
        deadline?.cancel()
    }

    private func apply(_ snapshot: BrewState) {
        // seq общий для всех сессий процесса. После нового подключения
        // процесс мог перезапуститься и начать счёт заново.
        if let lastSequenceOnConnection, snapshot.seq <= lastSequenceOnConnection { return }
        if let state, state.sessionId == snapshot.sessionId, state.sessionId != nil,
           snapshot.seq <= state.seq { return }
        lastSequenceOnConnection = snapshot.seq
        lastStateAt = .now
        if snapshot.sessionId != state?.sessionId {
            samples = []
            confirmedSession = nil
        }
        state = snapshot
        connection = .connected
        confirmLoadIfReady()
        switch snapshot.phase {
        case .pour, .pause, .drain, .done:
            guard samples.last?.elapsedMs != snapshot.elapsedMs else { return }
            samples.append(BrewSample(id: snapshot.seq, segment: segment,
                                      elapsedMs: snapshot.elapsedMs, weightG: snapshot.weightG))
        default: break
        }
    }
}
