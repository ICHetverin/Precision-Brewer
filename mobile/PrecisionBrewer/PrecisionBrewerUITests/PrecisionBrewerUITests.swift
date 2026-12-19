//
//  PrecisionBrewerUITests.swift
//  PrecisionBrewerUITests
//
//  Created by Роман Максимов on 06/12/2026.
//

import XCTest

final class PrecisionBrewerUITests: XCTestCase {

    @MainActor
    func testOfflineDemoRecipesAndProfile() {
        let app = XCUIApplication()
        app.launch()
        for (method, title) in [("Эспрессо", "Двойной эспрессо"), ("Воронка", "Классический V60")] {
            app.tabBars.buttons["Заваривание"].tap()
            app.buttons[method].tap()
            let recipe = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", title)).firstMatch
            XCTAssertTrue(recipe.waitForExistence(timeout: 4))
            recipe.tap()
            let select = app.buttons["Выбрать для заваривания"]
            XCTAssertTrue(select.isEnabled)
            select.tap()
        }
        app.tabBars.buttons["Аккаунт"].tap()
        XCTAssertTrue(app.staticTexts["Демо-профиль"].exists)
    }

    @MainActor
    func testLaunchPerformance() throws {
        // This measures how long it takes to launch your application.
        measure(metrics: [XCTApplicationLaunchMetric()]) {
            XCUIApplication().launch()
        }
    }
}
