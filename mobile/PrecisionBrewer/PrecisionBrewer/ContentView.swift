import Charts
import SwiftUI

struct ContentView: View {
    @Bindable var model: BrewViewModel
    let recent: [CatalogRecipe]
    let choose: (BrewCategory) -> Void
    let openRecipe: (CatalogRecipe) -> Void
    @State private var showConnection = false

    private var brewing: Bool {
        guard let phase = model.state?.phase else { return false }
        return [.armed, .pour, .pause, .drain].contains(phase)
    }

    var body: some View {
        NavigationStack {
            Form {
                if brewing {
                    Section {
                        FlowGauge(rate: model.connection.isConnected ? model.flow : nil,
                                  target: model.state?.recipeId.flatMap { model.journal?.target(for: $0) })
                    }
                } else {
                    if !recent.isEmpty {
                        Section("Недавние рецепты") {
                            ForEach(recent) { item in Button(item.title) { openRecipe(item) } }
                        }
                    }
                    Section("Что завариваем сегодня?") {
                        ForEach(BrewCategory.allCases, id: \.self) { method in
                            Button { choose(method) } label: {
                                Label(method.rawValue, systemImage: method == .espresso ? "cup.and.saucer" : "drop")
                                    .font(.headline)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
                if !model.connection.isConnected {
                    Button { showConnection = true } label: {
                        Label("Подключить весы", systemImage: "dot.radiowaves.left.and.right")
                    }
                }
                if model.hasSelection || brewing || model.state?.phase == .done {
                    Section(model.state?.recipeId == model.recipe.id || model.hasSelection ? model.recipeTitle : "Заваривание на весах") {
                        if model.hasSelection && !brewing {
                            Text("Кофе \(model.recipe.coffeeGrams.formatted()) г · вода \(model.recipe.waterGrams.formatted()) г")
                            if model.loadingRecipe {
                                ProgressView(value: model.loadAcknowledged ? 2 : 1, total: 3)
                                    .accessibilityLabel("Этап загрузки рецепта")
                                Text(model.loadAcknowledged ? "Ожидаем готовность весов…" : "Ждём ответ весов…")
                            } else if model.allows(.start) {
                                ProgressView(value: 1).tint(.green)
                                Button("Начать") { model.send(.start) }
                                    .buttonStyle(.borderedProminent).controlSize(.large)
                                    .frame(maxWidth: .infinity)
                            } else {
                                Button("Загрузить на весы") { model.send(.loadRecipe) }
                                    .disabled(!model.allows(.loadRecipe))
                            }
                        }
                        MassControlsView(model: model)
                        if let notice = model.notice { Text(notice).font(.footnote) }
                    }
                }
                if let error = model.error {
                    Label(error, systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.red)
                }
                if let state = model.state {
                    Section(model.connection.isConnected ? "Показания весов" : "Последние показания") {
                        let pause = state.phase == .pause
                        ZStack {
                            Circle().stroke(.secondary.opacity(0.18), lineWidth: 9)
                            if let total = timerTotal(state), total > 0 {
                                let elapsed = pause ? total * 1000 - state.remainingMs : state.elapsedMs
                                Circle().trim(from: 0, to: min(1, max(0, Double(elapsed) / (Double(total) * 1000))))
                                    .stroke(.tint, style: StrokeStyle(lineWidth: 9, lineCap: .round))
                                    .rotationEffect(.degrees(-90))
                            }
                            VStack {
                                Text(pause ? "До конца паузы" : "Общее время").font(.caption)
                                Text(time(pause ? state.remainingMs : state.elapsedMs, roundUp: pause))
                                    .font(.system(.largeTitle, design: .rounded).bold())
                            }
                        }
                        .frame(height: 180).frame(maxWidth: .infinity)
                        Text("\(state.weightG.formatted(.number.precision(.fractionLength(1)))) г")
                            .font(.largeTitle.bold())
                        if let target = state.targetG {
                            LabeledContent("Цель пролива", value: "\(target.formatted()) г")
                        }
                        LabeledContent("Фаза", value: state.phase.title)
                        if let step = state.stepIndex {
                            LabeledContent("Шаг", value: "\(step + 1)")
                        }
                        LabeledContent("Общее время", value: time(state.elapsedMs))
                        if state.phase == .pause {
                            LabeledContent("До конца паузы", value: time(state.remainingMs, roundUp: true))
                        }
                    }
                    .monospacedDigit()
                }
                if !model.samples.isEmpty {
                    Section(model.state?.phase == .done ? "Итоговый график" : "Масса воды") {
                        Chart(model.samples) { sample in
                            LineMark(x: .value("Время, с", Double(sample.elapsedMs) / 1000),
                                     y: .value("Масса, г", sample.weightG),
                                     series: .value("Участок", sample.segment))
                        }
                        .chartXAxisLabel("Время, с")
                        .chartYAxisLabel("Масса, г")
                        .frame(height: 180)
                    }
                }
            }
            .navigationTitle("Заваривание")
            .toolbar {
                Button { showConnection = true } label: {
                    Label(model.connection.title, systemImage: model.useBluetooth ? "antenna.radiowaves.left.and.right" : "wifi")
                }.accessibilityLabel("Весы: " + model.connection.title)
            }
            .sheet(isPresented: $showConnection) {
                NavigationStack {
                    Form {
                        Section {
                            Picker("Подключение", selection: $model.useBluetooth) {
                                Text("Wi-Fi").tag(false)
                                Text("Bluetooth LE").tag(true)
                            }.pickerStyle(.segmented).disabled(isActive)
                            if model.useBluetooth {
                                Text("Включите весы ESP32-S3 с сервисом Precision Brewer.")
                            } else {
                            TextField("Адрес WebSocket", text: $model.address)
                                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                                .disabled(isActive)
                            }
                            ConnectionStatusView(connectionState: model.connection)
                            Button(isActive ? "Отключиться" : "Подключиться") {
                                if isActive { model.disconnect() } else { model.connect() }
                            }
                            if let error = model.error { Text(error).foregroundStyle(.red) }
                        }
                    }
                    .navigationTitle("Подключение весов")
                    .toolbar { Button("Готово") { showConnection = false } }
                }.presentationDetents([.medium, .large])
            }
        }

    }

    private func timerTotal(_ state: BrewState) -> Int? {
        guard state.recipeId == model.recipe.id else { return nil }
        if state.phase == .pause, let step = state.stepIndex, model.recipe.pours.indices.contains(step) {
            return model.recipe.pours[step].pauseSec
        }
        return model.recipeSeconds
    }

    private var isActive: Bool { model.connection.isConnected || model.connection == .connecting }

    private func time(_ milliseconds: Int, roundUp: Bool = false) -> String {
        let seconds = milliseconds / 1000 + (roundUp && milliseconds % 1000 > 0 ? 1 : 0)
        return String(format: "%02ld:%02ld", seconds / 60, seconds % 60)
    }
}
