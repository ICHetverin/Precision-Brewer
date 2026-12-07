//
//  PrecisionBrewerUITests.swift
//  PrecisionBrewerUITests
//
//  Created by Роман Максимов on 06/12/2026.
//

import XCTest

final class PrecisionBrewerUITests: XCTestCase {

    override func setUpWithError() throws {
        // Put setup code here. This method is called before the invocation of each test method in the class.

        // In UI tests it is usually best to stop immediately when a failure occurs.
        continueAfterFailure = false

        // In UI tests it’s important to set the initial state - such as interface orientation - required for your tests before they run. The setUp method is a good place to do this.
    }

    override func tearDownWithError() throws {
        // Put teardown code here. This method is called after the invocation of each test method in the class.
    }

    @MainActor
    func testDisconnectedControls() throws {
        let app = XCUIApplication()
        app.launch()

        XCTAssertTrue(app.buttons["Подключиться"].exists)
        XCTAssertTrue(app.staticTexts["Нет соединения"].exists)
        XCTAssertFalse(app.buttons["Старт"].isEnabled)
        XCTAssertFalse(app.buttons["Тара"].isEnabled)
        XCTAssertFalse(app.buttons["Завершить"].isEnabled)
    }

    @MainActor
    func testLoadFromScaleScreen() throws {
        guard let address = ProcessInfo.processInfo.environment["BREWER_TEST_URL"] else {
            throw XCTSkip("Для загрузки рецепта нужен отдельный стенд.")
        }
        let app = XCUIApplication()
        app.launch()
        let field = app.textFields["Адрес WebSocket"]
        let initial = try XCTUnwrap(field.value as? String)
        field.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.5)).tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: initial.count))
        field.typeText(address + "\n")

        XCTAssertEqual(field.value as? String, address)
        app.buttons["Подключиться"].tap()
        XCTAssertTrue(app.staticTexts["Подключено"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["Старт"].isEnabled)
        app.buttons["Загрузить рецепт 40 → 150 → 250 г"].tap()
        XCTAssertTrue(app.staticTexts["ОС подтвердила загрузку V60."].waitForExistence(timeout: 6))
        XCTAssertTrue(app.buttons["Старт"].isEnabled)
    }

    @MainActor
    func testLaunchPerformance() throws {
        // This measures how long it takes to launch your application.
        measure(metrics: [XCTApplicationLaunchMetric()]) {
            XCUIApplication().launch()
        }
    }
}
