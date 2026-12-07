import SwiftUI

struct BrewerTabs: View {
    private enum Tab { case recipes, brew, profile }
    @State private var tab = Tab.brew
    @State private var account = AccountModel()
    @State private var brew = BrewViewModel()

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                if account.user != nil {
                    RecipeCatalogView(account: account, canSelect: brew.canSelectRecipe) { item in
                        brew.selectRecipe(item.scaleRecipe, title: item.title)
                        tab = .brew
                    }
                } else {
                    ContentUnavailableView {
                        Label("Каталог V60", systemImage: "book")
                    } description: {
                        Text("Войдите в общий аккаунт Brew Notes, чтобы открыть свои рецепты и избранное.")
                    } actions: {
                        Button("Открыть профиль") { tab = .profile }
                    }
                    .navigationTitle("Рецепты")
                }
            }
            .tabItem { Label("Рецепты", systemImage: "book") }.tag(Tab.recipes)
            ContentView(model: brew)
                .tabItem { Label("Заваривание", systemImage: "drop") }.tag(Tab.brew)
            ProfileView(account: account)
                .tabItem { Label("Профиль", systemImage: "person") }.tag(Tab.profile)
        }
        .task { await account.restore() }
        .onChange(of: account.user?.id) { old, new in
            if new != nil { tab = .recipes }
            else if old != nil {
                // Убираем личный рецепт и измерения предыдущего пользователя.
                let address = brew.address
                brew.disconnect()
                brew = BrewViewModel()
                brew.address = address
                tab = .profile
            }
        }
        .onDisappear { brew.disconnect() }
    }
}
