import SwiftUI

struct MassControlsView: View {
    let model: BrewViewModel

    var body: some View {
        HStack {
            Button("Тара") { model.send(.tare) }
                .disabled(!model.allows(.tare))
            Button("Старт") { model.send(.start) }
                .buttonStyle(.borderedProminent)
                .disabled(!model.allows(.start))
            Button("Завершить") { model.send(.finish) }
                .disabled(!model.allows(.finish))
        }
        .buttonStyle(.bordered)
    }
}
