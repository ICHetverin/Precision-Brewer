import SwiftUI

struct RecipeCatalogView: View {
    let account: AccountModel
    let canSelect: Bool
    let select: (CatalogRecipe) -> Void
    @State private var favoritesOnly = false

    var body: some View {
        List {
            Picker("Показать", selection: $favoritesOnly) {
                Text("Все V60").tag(false)
                Text("Избранное").tag(true)
            }
            .pickerStyle(.segmented)
            if let error = account.catalogError {
                Label(error, systemImage: "exclamationmark.triangle").foregroundStyle(.red)
                Button("Повторить запрос") { Task { await account.refresh() } }
            }
            if account.loadingRecipes { ProgressView("Загрузка…") }
            let items = account.recipes.filter { !favoritesOnly || $0.isFavorite }
            if items.isEmpty && !account.loadingRecipes && account.catalogError == nil {
                ContentUnavailableView(favoritesOnly ? "Нет избранных V60" : "Нет совместимых V60",
                                       systemImage: favoritesOnly ? "heart" : "book")
            }
            ForEach(items) { item in
                NavigationLink {
                    Form {
                        Section(item.method.name) {
                            LabeledContent("Кофе", value: "\(item.coffeeGrams.formatted()) г")
                            LabeledContent("Вода", value: "\(item.waterGrams.formatted()) г")
                        }
                        Section("Проливы") {
                            ForEach(item.pours.indices, id: \.self) { index in
                                let pour = item.pours[index]
                                LabeledContent("Шаг \(index + 1) · \(pour.targetGrams.formatted()) г",
                                               value: "Пауза \(pour.pauseSec) с")
                            }
                        }
                        Button("Выбрать для заваривания") { select(item) }.disabled(!canSelect)
                    }
                    .navigationTitle(item.title)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.title).font(.headline)
                        Text("\(item.method.name) · кофе \(item.coffeeGrams.formatted()) г · вода \(item.waterGrams.formatted()) г")
                            .font(.subheadline).foregroundStyle(.secondary)
                        if item.isFavorite { Label("В избранном", systemImage: "heart.fill").font(.caption) }
                    }
                }
                .swipeActions {
                    Button { Task { await account.toggleFavorite(item) } } label: {
                        Label(item.isFavorite ? "Убрать из избранного" : "В избранное",
                              systemImage: item.isFavorite ? "heart.slash" : "heart")
                    }.tint(.pink).disabled(account.loadingRecipes)
                }
            }
        }
        .navigationTitle("Рецепты")
        .refreshable { await account.refresh() }
        .toolbar {
            Button { Task { await account.refresh() } } label: {
                Label("Обновить", systemImage: "arrow.clockwise")
            }.disabled(account.loadingRecipes)
        }
        .task(id: account.user?.id) { await account.refresh() }
    }
}
