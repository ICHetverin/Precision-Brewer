import Charts
import SwiftUI

struct ContentView: View {
    @State private var model = BrewViewModel()
    @FocusState private var editingAddress: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section("Стенд") {
                    TextField("Адрес WebSocket", text: $model.address)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($editingAddress)
                        .disabled(isActive)
                    ConnectionStatusView(connectionState: model.connection)
                    Button(isActive ? "Отключиться" : "Подключиться") {
                        editingAddress = false
                        if isActive { model.disconnect() } else { model.connect() }
                    }
                }
                Section("V60 · 15 г кофе · 250 г воды") {
                    Button("Загрузить рецепт 40 → 150 → 250 г") { model.send(.loadRecipe) }
                        .disabled(!model.allows(.loadRecipe))
                    MassControlsView(model: model)
                    if let notice = model.notice { Text(notice) }
                }
                if let error = model.error {
                    Label(error, systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.red)
                }
                if let state = model.state {
                    Section(model.connection.isConnected ? "Показания весов" : "Последние показания") {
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
                    Section("Масса воды") {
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
            .navigationTitle("Precision Brewer")
        }
        .onDisappear { model.disconnect() }
    }

    private var isActive: Bool { model.connection.isConnected || model.connection == .connecting }

    private func time(_ milliseconds: Int, roundUp: Bool = false) -> String {
        let seconds = milliseconds / 1000 + (roundUp && milliseconds % 1000 > 0 ? 1 : 0)
        return String(format: "%02ld:%02ld", seconds / 60, seconds % 60)
    }
}

#Preview {
    ContentView()
}
