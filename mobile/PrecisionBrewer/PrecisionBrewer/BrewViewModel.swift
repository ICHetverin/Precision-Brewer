import Foundation
import Observation

@MainActor @Observable
final class BrewViewModel {
    var useBluetooth = false
    var address = "ws://127.0.0.1:8765/"
    private(set) var connection: ConnectionState = .disconnected
    private(set) var state: BrewState?
    private(set) var samples: [BrewSample] = []
    private(set) var notice: String?
    private(set) var error: String?

    private(set) var recipe = Recipe.v60
    private(set) var recipeTitle = "Тестовый V60"
    private(set) var recipeSeconds: Int?
    private(set) var hasSelection = false
    private(set) var flow: Double?
    private var flowWindow: [BrewState] = []
    var journal: BrewJournal?
    var loadingRecipe: Bool { pending?.command == .loadRecipe || awaitingLoadedState }
    var loadAcknowledged: Bool { awaitingLoadedState || confirmedSession != nil }

    private var requestedRecipeID: String?

    var canSelectRecipe: Bool {
        pending == nil && !awaitingLoadedState && [.idle, .ready, .done].contains(state?.phase ?? .idle)
    }

    func selectRecipe(_ recipe: Recipe, title: String, seconds: Int? = nil) {
        guard canSelectRecipe else { return }
        hasSelection = true
        self.recipe = recipe
        recipeSeconds = seconds
        recipeTitle = title
        confirmedSession = nil
        notice = nil
    }

    private var socket: (any ScaleTransport)?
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
        let client: any ScaleTransport
        let url: URL?
        if useBluetooth {
            url = nil
            client = BluetoothScale()
        } else {
            guard let parts = URLComponents(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
                  ["ws", "wss"].contains(parts.scheme?.lowercased() ?? ""),
                  let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
                  ["", "/"].contains(parts.path), parts.query == nil, parts.fragment == nil,
                  let socketURL = parts.url else {
                error = "Введите адрес стенда, например ws://127.0.0.1:8765/"
                return
            }
            url = socketURL
            client = ScaleSocket(url: socketURL)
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
                let seconds = useBluetooth && connection == .connecting ? 30 : 8
                if lastStateAt.duration(to: .now) >= .seconds(seconds) {
                    lost("Весы не прислали состояние за \(seconds) с.")
                    return
                }
            }
        }
    }

    func disconnect() {
        flowWindow.removeAll()
        flow = nil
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
        let wasConnected = connection.isConnected
        disconnect()
        connection = wasConnected ? .connectionLost : .disconnected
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
            notice = "ОС подтвердила загрузку рецепта."
            confirmLoadIfReady()
        } else {
            deadline?.cancel()
            if pending.command == .start, let session = confirmedSession {
                journal?.markStarted(session: session, title: recipeTitle)
            }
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

    // Средняя скорость за короткое окно одного пролива. После паузы,
    // пропуска телеметрии или переподключения нужны новые измерения.
    private func updateFlow(_ snapshot: BrewState) {
        if snapshot.phase != .pour || snapshot.sessionId != state?.sessionId ||
            snapshot.stepIndex != state?.stepIndex ||
            snapshot.elapsedMs - (state?.elapsedMs ?? 0) > 1000 {
            flowWindow.removeAll()
            flow = nil
        }
        guard snapshot.phase == .pour else { return }
        flowWindow.append(snapshot)
        flowWindow.removeAll { snapshot.elapsedMs - $0.elapsedMs > 1000 }
        if let first = flowWindow.first, snapshot.elapsedMs - first.elapsedMs >= 300 {
            flow = max(0, (snapshot.weightG - first.weightG) * 1000 / Double(snapshot.elapsedMs - first.elapsedMs))
        }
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
        updateFlow(snapshot)
        if snapshot.phase == .done, let session = snapshot.sessionId, let recipeID = snapshot.recipeId,
           state?.phase != .done || state?.sessionId != session {
            journal?.record(session: session, recipeID: recipeID, snapshot: snapshot)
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
