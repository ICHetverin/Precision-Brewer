import Foundation
import Observation

enum BrewCategory: String, CaseIterable {
    case espresso = "Эспрессо"
    case filter = "Воронка"
}

struct CompletedBrew: Codable, Identifiable {
    let id: String
    let recipeID: String
    let title: String
    let date: Date
    let grams: Double
    let elapsedMs: Int
}

@Observable final class BrewJournal {
    private let key: String
    private(set) var entries: [CompletedBrew]
    private var rates: [String: Double]

    init(userID: String) {
        key = "brewer.journal." + userID
        entries = UserDefaults.standard.data(forKey: key)
            .flatMap { try? JSONDecoder().decode([CompletedBrew].self, from: $0) } ?? []
        rates = UserDefaults.standard.dictionary(forKey: key + ".rates") as? [String: Double] ?? [:]
    }

    func target(for recipeID: String) -> Double? { rates[recipeID] }

    func setTarget(_ rate: Double, for recipeID: String) {
        guard rate.isFinite && rate > 0 else { return }
        rates[recipeID] = rate
        UserDefaults.standard.set(rates, forKey: key + ".rates")
    }

    // Весы общие: сохраняем в аккаунт только сессии, старт которых
    // подтвердили этому клиенту. Привязка переживает переподключение.
    func markStarted(session: String, title: String) {
        UserDefaults.standard.set(["session": session, "title": title], forKey: key + ".active")
    }

    func record(session: String, recipeID: String, snapshot: BrewState) {
        guard let active = UserDefaults.standard.dictionary(forKey: key + ".active"),
              active["session"] as? String == session, let title = active["title"] as? String,
              !entries.contains(where: { $0.id == session }) else { return }
        entries.insert(CompletedBrew(id: session, recipeID: recipeID, title: title, date: Date(),
                                     grams: snapshot.weightG, elapsedMs: snapshot.elapsedMs), at: 0)
        if let data = try? JSONEncoder().encode(entries) {
            UserDefaults.standard.set(data, forKey: key)
            UserDefaults.standard.removeObject(forKey: key + ".active")
        }
    }
}
