extension CatalogRecipe {
    static let demoRecipes = [
        CatalogRecipe(id: "local-espresso", title: "Двойной эспрессо", methodId: "m-espresso",
                      method: Method(name: "Эспрессо", type: "espresso"),
                      coffeeGrams: 18, waterGrams: 36, pours: [Pour(targetGrams: 36, pauseSec: 0)],
                      isFavorite: false, totalTimeSec: 30, targetRate: 1.2),
        CatalogRecipe(id: "local-v60", title: "Классический V60", methodId: "m-v60",
                      method: Method(name: "Hario V60", type: "pourover"),
                      coffeeGrams: 15, waterGrams: 250,
                      pours: [Pour(targetGrams: 40, pauseSec: 45), Pour(targetGrams: 150, pauseSec: 30),
                              Pour(targetGrams: 250, pauseSec: 0)],
                      isFavorite: false, totalTimeSec: 125, targetRate: 5)
    ]
}
