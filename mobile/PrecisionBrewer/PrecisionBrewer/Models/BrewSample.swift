struct BrewSample: Identifiable {
    let id: Int  // seq снимка внутри сессии
    let segment: Int
    let elapsedMs: Int
    let weightG: Double
}
