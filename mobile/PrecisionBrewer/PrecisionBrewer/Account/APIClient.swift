import Foundation

struct BrewerUser: Decodable {
    let id: String
    let name: String
    let email: String
}

struct CatalogRecipe: Decodable, Identifiable {
    struct Method: Decodable { let name: String; var type: String? = nil }
    let id: String
    let title: String
    let methodId: String
    let method: Method
    let coffeeGrams: Double
    let waterGrams: Double
    let pours: [Pour]
    let isFavorite: Bool

    var totalTimeSec: Int? = nil
    var targetRate: Double? = nil

    var category: BrewCategory? {
        if methodId == "m-espresso" || method.type == "espresso" { return .espresso }
        if methodId == "m-v60" || method.type == "pourover" { return .filter }
        return nil
    }

    var scaleRecipe: Recipe {
        Recipe(id: id, coffeeGrams: coffeeGrams, waterGrams: waterGrams, pours: pours)
    }

    var isCompatible: Bool {
        guard category != nil, (1...100).contains(id.utf8.count),
              (0.1...100).contains(coffeeGrams), (0.1...2000).contains(waterGrams),
              (1...30).contains(pours.count), pours.last?.targetGrams == waterGrams else { return false }
        var previous = 0.0
        for pour in pours {
            guard (0.1...waterGrams).contains(pour.targetGrams), pour.targetGrams > previous,
                  (0...9999).contains(pour.pauseSec) else { return false }
            previous = pour.targetGrams
        }
        return true
    }
}

struct APIError: LocalizedError {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}

struct LoginResponse: Decodable {
    let user: BrewerUser
    let accessToken: String
}

private final class RejectRedirect: NSObject, URLSessionTaskDelegate {
    // POST может содержать пароль. Ни тело, ни Bearer не должны уйти по редиректу.
    nonisolated func urlSession(_ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct APIClient {
    static let defaultAddress = "http://127.0.0.1:8787/api"
    let base: URL
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.timeoutIntervalForRequest = 12
        return URLSession(configuration: config, delegate: RejectRedirect(), delegateQueue: nil)
    }()

    init(address: String) throws {
        guard let parts = URLComponents(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
              ["http", "https"].contains(parts.scheme?.lowercased() ?? ""),
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil, let url = parts.url else {
            throw APIError(status: 0, message: "Введите адрес API, включая http:// или https:// и путь /api.")
        }
        base = url
    }

    private func request(_ path: String, method: String = "GET", token: String? = nil,
                         body: Data? = nil, query: [URLQueryItem] = []) async throws -> Data {
        let url = base.appending(path: path).appending(queryItems: query)
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpBody = body
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        let (data, response) = try await Self.session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200..<300).contains(http.statusCode) else {
            struct Failure: Decodable { let message: String }
            let failure = try? JSONDecoder().decode(Failure.self, from: data)
            throw APIError(status: http.statusCode, message: failure?.message ?? "Ошибка HTTP \(http.statusCode)")
        }
        return data
    }

    func authenticate(name: String?, email: String, password: String) async throws -> LoginResponse {
        var fields = ["email": email, "password": password, "sessionMode": "token"]
        fields["name"] = name
        let path = name == nil ? "auth/login" : "auth/register"
        let data = try await request(path, method: "POST", body: JSONEncoder().encode(fields))
        return try JSONDecoder().decode(LoginResponse.self, from: data)
    }

    func me(token: String) async throws -> BrewerUser {
        struct Response: Decodable { let user: BrewerUser }
        return try await JSONDecoder().decode(Response.self, from: request("me", token: token)).user
    }

    func logout(token: String) async throws {
        _ = try await request("auth/logout", method: "POST", token: token)
    }

    func recipes(token: String) async throws -> [CatalogRecipe] {
        struct Page: Decodable { let items: [CatalogRecipe]; let total: Int; let limit: Int }
        var result: [CatalogRecipe] = []
        var seen = Set<String>()
        var page = 1
        while true {
            let query = [URLQueryItem(name: "limit", value: "100"), URLQueryItem(name: "page", value: String(page))]
            let data = try await request("recipes", token: token, query: query)
            let response = try JSONDecoder().decode(Page.self, from: data)
            result += response.items.filter { $0.category != nil && seen.insert($0.id).inserted }
            if response.items.isEmpty || page * response.limit >= response.total { return result }
            page += 1
        }
    }

    func favorite(_ recipe: CatalogRecipe, token: String) async throws -> CatalogRecipe {
        let body = try JSONEncoder().encode(["isFavorite": !recipe.isFavorite])
        let data = try await request("recipes/\(recipe.id)/favorite", method: "PUT", token: token, body: body)
        return try JSONDecoder().decode(CatalogRecipe.self, from: data)
    }
}
