import SwiftUI

struct FlowGauge: View {
    let rate: Double?
    let target: Double?

    private var ratio: Double? {
        guard let rate, let target, target > 0 else { return nil }
        return rate / target
    }

    private var color: Color {
        guard let ratio else { return .secondary }
        switch abs(ratio - 1) {
        case ...0.1: return .green
        case ...0.25: return .yellow
        case ...0.5: return .orange
        default: return .red
        }
    }

    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Text("Скорость влива").font(.headline)
                Spacer()
                Text(rate.map { $0.formatted(.number.precision(.fractionLength(1))) + " г/с" } ?? "—")
                    .monospacedDigit()
            }
            GeometryReader { geometry in
                ZStack {
                    Capsule().fill(.secondary.opacity(0.18))
                    Capsule().fill(color)
                        .frame(width: geometry.size.width * min(1, max(0, (ratio ?? 0) / 2)))
                }
                .animation(.linear(duration: 0.1), value: ratio)
            }.frame(height: 10)
            HStack {
                if let target { Text("Цель \(target.formatted()) г/с") }
                Spacer()
                if let ratio {
                    Text(abs(ratio - 1) <= 0.1 ? "В пределах цели" : ratio < 1 ? "Медленнее цели" : "Быстрее цели")
                }
            }.font(.caption)
        }.accessibilityElement(children: .combine)
    }
}
