import Foundation
import Observation

@MainActor @Observable
final class AccountModel {
    private let store = TokenStore()
    private let defaults: UserDefaults
    private var token: String?
    private var client: APIClient?
    private(set) var user: BrewerUser?
    private(set) var recipes: [CatalogRecipe] = []
    private(set) var busy = false
    private(set) var loadingRecipes = false
    private(set) var needsRestore = true
    private(set) var message: String?
    private(set) var catalogError: String?
    var address: String

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        address = defaults.string(forKey: "apiAddress") ?? APIClient.defaultAddress
    }

    func restore() async {
        guard needsRestore, !busy else { return }
        busy = true
        defer { busy = false }
        do {
            let api = try APIClient(address: address)
            client = api
            token = try await store.read(api.base.absoluteString)
            if let token { user = try await api.me(token: token) }
            needsRestore = false
            message = nil
        } catch {
            if (error as? APIError)?.status == 401 { await expire() }
            else { message = error.localizedDescription }
        }
    }

    func authenticate(name: String?, email: String, password: String) async {
        guard !busy, user == nil else { return }
        busy = true
        message = nil
        defer { busy = false }
        do {
            let api = try APIClient(address: address)
            let result = try await api.authenticate(name: name, email: email, password: password)
            try await store.save(result.accessToken, endpoint: api.base.absoluteString)
            client = api
            token = result.accessToken
            user = result.user
            defaults.set(api.base.absoluteString, forKey: "apiAddress")
            needsRestore = false
        } catch { message = error.localizedDescription }
    }

    func refresh() async {
        guard let client, let token, !loadingRecipes, !busy else { return }
        loadingRecipes = true
        catalogError = nil
        defer { if self.token == token { loadingRecipes = false } }
        do {
            let list = try await client.recipes(token: token)
            if self.token == token { recipes = list }
        } catch { await handleCatalogError(error, token: token) }
    }

    func toggleFavorite(_ recipe: CatalogRecipe) async {
        guard let client, let token, !loadingRecipes, !busy else { return }
        loadingRecipes = true
        catalogError = nil
        defer { if self.token == token { loadingRecipes = false } }
        do {
            let updated = try await client.favorite(recipe, token: token)
            if self.token == token, let index = recipes.firstIndex(where: { $0.id == updated.id }) {
                recipes[index] = updated
            }
        } catch { await handleCatalogError(error, token: token) }
    }

    private func handleCatalogError(_ error: Error, token: String) async {
        guard self.token == token, !busy else { return }
        if (error as? APIError)?.status == 401 {
            busy = true
            await expire()
            busy = false
        } else if !Task.isCancelled { catalogError = error.localizedDescription }
    }

    private func expire() async {
        do {
            if let client { try await store.remove(client.base.absoluteString) }
            clear()
            message = "Сессия истекла. Войдите снова."
        } catch { clear(); message = error.localizedDescription }
    }

    private func clear() {
        user = nil
        token = nil
        client = nil
        recipes = []
        catalogError = nil
        loadingRecipes = false
        needsRestore = false
    }

    func logout() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            if let client { try await store.remove(client.base.absoluteString) }
        } catch { message = error.localizedDescription; return }
        let oldClient = client
        let oldToken = token
        clear()
        message = nil
        do {
            if let oldClient, let oldToken { try await oldClient.logout(token: oldToken) }
        } catch { message = "Локальный выход выполнен. Сервер не подтвердил отзыв сессии." }
    }
}
