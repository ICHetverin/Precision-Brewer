import SwiftUI

struct BrewerTabs: View {
    enum Tab { case brew, recipes, history, account }
    @State private var tab = Tab.brew
    @State private var category = BrewCategory.filter
    @State private var brew = BrewViewModel()
    @State private var journal = BrewJournal(userID: "offline-demo")
    @State private var detail: CatalogRecipe?

    private var recent: [CatalogRecipe] {
        var seen = Set<String>()
        return Array(journal.entries.compactMap { entry -> CatalogRecipe? in
            guard seen.insert(entry.recipeID).inserted else { return nil }
            return CatalogRecipe.demoRecipes.first { $0.id == entry.recipeID }
        }.prefix(3))
    }

    var body: some View {
        TabView(selection: $tab) {
            ContentView(model: brew, recent: recent, choose: { method in
                category = method
                tab = .recipes
            }, openRecipe: { detail = $0 })
                .tabItem { Label("Заваривание", systemImage: "drop") }.tag(Tab.brew)
            NavigationStack {
                RecipeCatalogView(category: $category) { detail = $0 }
            }
            .tabItem { Label("Рецепты", systemImage: "book") }.tag(Tab.recipes)
            NavigationStack {
                List(journal.entries) { entry in
                    VStack(alignment: .leading, spacing: 5) {
                        Text(entry.title).font(.headline)
                        Text(entry.date.formatted(date: .abbreviated, time: .shortened))
                        Text("\(entry.grams.formatted()) г · \(Duration.milliseconds(entry.elapsedMs).formatted(.time(pattern: .minuteSecond)))")
                    }
                }
                .overlay {
                    if journal.entries.isEmpty { ContentUnavailableView("Завершённых завариваний пока нет", systemImage: "clock") }
                }
                .navigationTitle("История завариваний")
            }
            .tabItem { Label("История", systemImage: "clock") }.tag(Tab.history)
            NavigationStack {
                Form {
                    Section("Профиль") {
                        Label("Демо-профиль", systemImage: "person.crop.circle")
                        Text("Рецепты доступны без входа. История и избранное сохраняются на этом устройстве.")
                            .foregroundStyle(.secondary)
                    }
                }
                .navigationTitle("Аккаунт")
            }
                .tabItem { Label("Аккаунт", systemImage: "person") }.tag(Tab.account)
        }
        .sheet(item: $detail) { item in
            RecipeSheet(item: item, journal: journal, canSelect: brew.canSelectRecipe) {
                brew.selectRecipe(item.scaleRecipe, title: item.title, seconds: item.totalTimeSec)
                detail = nil
                tab = .brew
                if brew.allows(.loadRecipe) { brew.send(.loadRecipe) }
            }
        }
        .onAppear { brew.journal = journal }
        .onDisappear { brew.disconnect() }
    }
}
