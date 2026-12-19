import Foundation
import Testing
@testable import PrecisionBrewer

@MainActor
struct AccountTests {
    @Test func scaleCompatibility() throws {
        func recipe(method: String = "m-v60", targets: [Double] = [40, 250],
                    pause: Int = 0) -> CatalogRecipe {
            CatalogRecipe(id: "example", title: "Test", methodId: method, method: .init(name: "V60"),
                          coffeeGrams: 15, waterGrams: 250,
                          pours: targets.map { Pour(targetGrams: $0, pauseSec: pause) }, isFavorite: false)
        }
        #expect(recipe().isCompatible)
        #expect(recipe(method: "m-espresso").isCompatible)
        #expect(!recipe(method: "m-espresso", targets: []).isCompatible)
        #expect(!recipe(method: "m-aeropress").isCompatible)
        #expect(!recipe(targets: [40, 39, 250]).isCompatible)
        #expect(!recipe(targets: [40, 240]).isCompatible)
        #expect(!recipe(pause: -1).isCompatible)
    }

    @Test(.enabled(if: ProcessInfo.processInfo.environment["BREWER_TEST_API"] != nil))
    func accountLifecycle() async throws {
        let address = try #require(ProcessInfo.processInfo.environment["BREWER_TEST_API"])
        let email = "\(UUID().uuidString)@example.test"
        let password = UUID().uuidString
        let suite = "brewer-tests-\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let account = AccountModel(defaults: defaults)
        account.address = address
        await account.authenticate(name: "iOS Test", email: email, password: password)
        let id = try #require(account.user?.id)
        await account.refresh()
        let demo = try #require(account.recipes.first { $0.id == "demo-v60" })
        await account.toggleFavorite(demo)
        let restored = AccountModel(defaults: defaults)
        await restored.restore()
        #expect(restored.user?.id == id)
        await restored.refresh()
        #expect(restored.recipes.first { $0.id == demo.id }?.isFavorite == true)
        let api = try APIClient(address: address)
        let token = try #require(try await TokenStore().read(api.base.absoluteString))
        try await api.logout(token: token)
        await restored.refresh()
        #expect(restored.user == nil)
        #expect(restored.recipes.isEmpty)
        #expect(try await TokenStore().read(api.base.absoluteString) == nil)
        await restored.authenticate(name: nil, email: email, password: UUID().uuidString)
        #expect(restored.user == nil && restored.message != nil)
        await restored.authenticate(name: nil, email: email, password: password)
        #expect(restored.user?.id == id)
        let session = try #require(try await TokenStore().read(api.base.absoluteString))
        await restored.logout()
        #expect(try await TokenStore().read(api.base.absoluteString) == nil)
        await #expect(throws: APIError.self) { try await api.me(token: session) }
    }
}
