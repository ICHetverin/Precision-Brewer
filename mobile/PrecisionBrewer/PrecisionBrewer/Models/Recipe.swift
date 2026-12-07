struct Recipe: Codable {
    let id: String
    let coffeeGrams: Double
    let waterGrams: Double
    let pours: [Pour]

    static let v60 = Recipe(id: "ios-v60", coffeeGrams: 15, waterGrams: 250, pours: [
        Pour(targetGrams: 40, pauseSec: 45),
        Pour(targetGrams: 150, pauseSec: 30),
        Pour(targetGrams: 250, pauseSec: 0)
    ])
}
