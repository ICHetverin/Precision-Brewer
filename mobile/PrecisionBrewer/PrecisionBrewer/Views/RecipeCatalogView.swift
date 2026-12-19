import SwiftUI

struct RecipeCatalogView: View {
    @AppStorage("brewer.demo.favorites") private var favoriteIDs = ""
    private var favorites: Set<String> { Set(favoriteIDs.split(separator: ",").map(String.init)) }
    @Binding var category: BrewCategory
    let select: (CatalogRecipe) -> Void
    @State private var favoritesOnly = false

    var body: some View {
        List {
            Picker("Способ", selection: $category) {
                ForEach(BrewCategory.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            Picker("Показать", selection: $favoritesOnly) {
                Text("Все").tag(false)
                Text("Избранное").tag(true)
            }
            .pickerStyle(.segmented)
            let items = CatalogRecipe.demoRecipes.filter {
                $0.category == category && (!favoritesOnly || favorites.contains($0.id))
            }
            if items.isEmpty {
                ContentUnavailableView(favoritesOnly ? "Пока нет избранных рецептов" : "В разделе пока нет рецептов",
                                       systemImage: favoritesOnly ? "heart" : "book")
            }
            ForEach(items) { item in
                Button { select(item) } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.title).font(.headline)
                        Text("\(item.method.name) · кофе \(item.coffeeGrams.formatted()) г · \(item.category == .espresso ? "выход" : "вода") \(item.waterGrams.formatted()) г")
                            .font(.subheadline).foregroundStyle(.secondary)
                        if favorites.contains(item.id) { Label("В избранном", systemImage: "heart.fill").font(.caption) }
                    }
                }
                .swipeActions {
                    Button {
                        var ids = favorites
                        if !ids.insert(item.id).inserted { ids.remove(item.id) }
                        favoriteIDs = ids.sorted().joined(separator: ",")
                    } label: {
                        Label(favorites.contains(item.id) ? "Убрать из избранного" : "В избранное",
                              systemImage: favorites.contains(item.id) ? "heart.slash" : "heart")
                    }.tint(.pink)
                }
            }
        }
        .navigationTitle("Рецепты")

    }
}

struct RecipeSheet: View {
    let item: CatalogRecipe
    let journal: BrewJournal
    let canSelect: Bool
    let select: () -> Void
    @State private var rate: Double?

    var body: some View {
        NavigationStack {
            Form {
                Section(item.method.name) {
                    LabeledContent("Кофе", value: "\(item.coffeeGrams.formatted()) г")
                    LabeledContent(item.category == .espresso ? "Выход напитка" : "Вода", value: "\(item.waterGrams.formatted()) г")
                    if let seconds = item.totalTimeSec {
                        LabeledContent("Время по рецепту", value: "\(seconds) с")
                    }
                    ForEach(item.pours.indices, id: \.self) { index in
                        let pour = item.pours[index]
                        LabeledContent("Пролив \(index + 1) · \(pour.targetGrams.formatted()) г",
                                       value: "Пауза \(pour.pauseSec) с")
                    }
                }
                Section("Целевая скорость, г/с") {
                    TextField("Введите скорость", value: $rate, format: .number)
                        .keyboardType(.decimalPad)
                }
                if !item.isCompatible {
                    Text("Для загрузки нужны возрастающие цели проливов до полной массы воды.")
                }
                Button("Выбрать для заваривания") {
                    if let rate { journal.setTarget(rate, for: item.id) }
                    select()
                }.disabled(!item.isCompatible || !canSelect || (rate ?? 0) <= 0)
            }
            .navigationTitle(item.title)
            .navigationBarTitleDisplayMode(.inline)
        }
        .onAppear { rate = journal.target(for: item.id) ?? item.targetRate }
    }
}
