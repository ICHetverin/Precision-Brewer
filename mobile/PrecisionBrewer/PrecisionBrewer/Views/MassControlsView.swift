import SwiftUI

struct MassControlsView: View {
    let model: BrewViewModel

    var body: some View {
        HStack {
            Button("Тара") { model.send(.tare) }
                .disabled(!model.allows(.tare))
            Button("Завершить") { model.send(.finish) }
                .disabled(!model.allows(.finish))
        }
        .buttonStyle(.bordered)
    }
}
