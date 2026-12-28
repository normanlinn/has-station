import XCTest

/// Real taps on the demo pages (made-up data, no account), for what a still picture cannot show.
final class TapTests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private func open(_ demo: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-demo", demo]
        app.launch()
        return app
    }

    func testDayInModifyFlightsOpens() {
        let app = open("modify")
        let day = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Day 16,'")).firstMatch
        XCTAssertTrue(day.waitForExistence(timeout: 120))
        day.tap()
        XCTAssertTrue(app.buttons["Add flight"].waitForExistence(timeout: 60), "Tapping a day opens its flights")
        XCTAssertFalse(app.buttons["Save changes"].isEnabled, "Nothing to save yet")
        app.buttons["Not operating"].firstMatch.tap()
        let reason = app.buttons["Cancelled"]
        XCTAssertTrue(reason.waitForExistence(timeout: 30))
        reason.tap()
        XCTAssertTrue(app.buttons["Operating"].waitForExistence(timeout: 30), "The flight can be put back")
        XCTAssertTrue(app.buttons["Save changes"].isEnabled, "The change can be saved")
    }

    func testWhatsNewGoesThroughItsPagesAndCloses() {
        let app = open("whatsnew0")
        let next = app.buttons["Next"], done = app.buttons["Done"]
        XCTAssertTrue(next.waitForExistence(timeout: 120))
        for _ in 0..<8 where !done.exists { next.tap(); _ = done.waitForExistence(timeout: 3) }
        XCTAssertTrue(done.exists, "The last page has Done")
        done.tap()
        XCTAssertTrue(done.waitForNonExistence(timeout: 30), "Done closes What's New")
    }

    func testJetBridgeAnswersNeedNoScrolling() {
        let app = open("question")
        let yes = app.buttons["YES"], tabs = app.buttons["Home"]
        XCTAssertTrue(yes.waitForExistence(timeout: 120))
        XCTAssertTrue(app.buttons["NO"].exists)
        XCTAssertTrue(tabs.waitForExistence(timeout: 30))
        XCTAssertLessThanOrEqual(yes.frame.maxY, tabs.frame.minY, "YES and NO end above the tab bar")
    }

    /// Rows inside a Workspace page lead to their own page.
    private func opens(_ demo: String, row text: String, title: String) {
        let app = open(demo)
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 120))
        row.tap()
        XCTAssertTrue(app.navigationBars[title].waitForExistence(timeout: 30), "Tapping \(text) opens \(title)")
    }

    /// An account that may only read QA signs in with a password alone, so the password is asked before Face ID.
    func testFaceIDSetupAsksForThePassword() {
        let app = open("onlysecurity")
        let setUp = app.buttons["Set up Face ID on this iPhone"]
        XCTAssertTrue(setUp.waitForExistence(timeout: 120))
        XCTAssertFalse(app.buttons["Home"].exists, "Only the QA tabs are shown")
        setUp.tap()
        XCTAssertTrue(app.alerts["Enter your password"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.alerts.secureTextFields.firstMatch.exists)
    }

    func testRequestInWorkspaceOpens() { opens("request", row: "Request New Access", title: "Case details") }
    func testPersonInOrganizationOpens() { opens("orgtab", row: "Nora North", title: "Employee profile") }
    func testStatisticsInWorkspaceAdminOpens() { opens("admin", row: "Statistics", title: "Statistics") }
}
