import XCTest

@MainActor
final class WebRecipeTests: XCTestCase {
    func testBrewWebsiteFavorite() throws {
        let env = ProcessInfo.processInfo.environment
        guard let api = env["BREWER_TEST_API"], let ws = env["BREWER_TEST_URL"],
              let email = env["BREWER_WEB_EMAIL"], let password = env["BREWER_WEB_PASSWORD"],
              let title = env["BREWER_WEB_TITLE"] else {
            throw XCTSkip("Нужны изолированные стенды и V60 из избранного тестового веб-аккаунта.")
        }
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-apiAddress", api]
        app.launch()
        func profile() { app.tabBars.buttons["Аккаунт"].tap() }
        func login() {
            let field = app.textFields["Email"]
            XCTAssertTrue(field.waitForExistence(timeout: 8))
            if field.value as? String != email {
                field.tap()
                field.typeText(email + "\n")
            }
            app.secureTextFields["Пароль"].tap()
            app.secureTextFields["Пароль"].typeText(password + "\n")
            app.buttons["Войти"].tap()
            XCTAssertTrue(app.tabBars.buttons["Рецепты"].waitForExistence(timeout: 12))
        }
        func favorite() -> XCUIElement {
            app.tabBars.buttons["Рецепты"].tap()
            app.segmentedControls.buttons["Избранное"].tap()
            return app.buttons.matching(NSPredicate(format: "label CONTAINS %@", title)).firstMatch
        }

        if app.tabBars.buttons["Аккаунт"].waitForExistence(timeout: 3) {
            profile()
            app.buttons["Выйти"].tap()
        }
        login()
        XCTAssertTrue(favorite().waitForExistence(timeout: 10))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Рецепты"].waitForExistence(timeout: 12))
        let item = favorite()
        XCTAssertTrue(item.waitForExistence(timeout: 8))
        item.tap()
        let rate = app.textFields["Введите скорость"]
        if rate.value as? String == "Введите скорость" {
            rate.tap()
            rate.typeText("10")
        }
        app.buttons["Выбрать для заваривания"].tap()
        func scales() {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Весы:'")).firstMatch.tap()
        }
        scales()
        let field = app.textFields["Адрес WebSocket"]
        let initial = try XCTUnwrap(field.value as? String)
        field.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.5)).tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: initial.count))
        field.typeText(ws + "\n")
        app.buttons["Подключиться"].tap()
        XCTAssertTrue(app.staticTexts["Подключено"].waitForExistence(timeout: 10))
        app.buttons["Готово"].tap()
        let load = app.buttons["Загрузить на весы"]
        load.tap()
        XCTAssertTrue(app.staticTexts["ОС подтвердила загрузку рецепта."].waitForExistence(timeout: 6))
        app.buttons["Начать"].tap()
        XCTAssertTrue(app.staticTexts["Фаза, Пауза"].waitForExistence(timeout: 12))
        scales()
        app.buttons["Отключиться"].tap()
        app.buttons["Подключиться"].tap()
        XCTAssertTrue(app.staticTexts["Подключено"].waitForExistence(timeout: 10))
        app.buttons["Готово"].tap()
        let finish = app.buttons["Завершить"]
        XCTAssertTrue(finish.wait(for: \.isEnabled, toEqual: true, timeout: 110))
        finish.tap()
        app.swipeUp()
        XCTAssertTrue(app.staticTexts["Итоговый график"].waitForExistence(timeout: 8))
        profile()
        XCTAssertTrue(app.staticTexts["Email, " + email].exists)
        if let id = env["BREWER_WEB_USER_ID"] { XCTAssertTrue(app.staticTexts["ID, " + id].exists) }
        app.buttons["Выйти"].tap()
        login()
        XCTAssertTrue(favorite().waitForExistence(timeout: 8))
        profile()
        app.buttons["Выйти"].tap()
    }
}
