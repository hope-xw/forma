// On an isolated iPhone 17 Simulator, start the five pilot servers on
// 127.0.0.1:45871–45875 before running this Safari UI test target.
// Inspect the matching viewport, focus and event counts in the server log.
import XCTest

@MainActor
final class Pilot: XCTestCase {
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    var web: XCUIElement { safari.webViews.firstMatch }

    override func setUp() {
        super.setUp()
        continueAfterFailure = false
    }

    func start(_ port: Int, _ screen: String = "") {
        let query = (screen == "Detail" ? "?direct=1&" : "?") + "run=" + UUID().uuidString
        let fragment = screen.isEmpty ? "" : "#screen=" + screen
        let url = URL(string: "http://127.0.0.1:\(port)/" + query + fragment)!
        print("PILOT open \(url)")
        XCUIDevice.shared.system.open(url)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 8))
        XCTAssertTrue(web.waitForExistence(timeout: 7))
        Thread.sleep(forTimeInterval: 0.8)
        print("PILOT screen \(safari.frame) web \(web.frame)")
    }

    func photo(_ name: String) {
        let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        image.name = name
        image.lifetime = .keepAlways
        add(image)
        print("PILOT shot \(name)")
    }

    func item(_ label: String) -> XCUIElement {
        web.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    func check(_ label: String, _ name: String) {
        let target = item(label)
        if !target.exists && !target.waitForExistence(timeout: 5) {
            photo("missing-" + name)
            print("PILOT missing \(label) \(safari.debugDescription)")
            XCTFail("Expected \(label)")
            return
        }
        print("PILOT check \(label) at \(target.frame)")
        photo(name)
    }

    func tap(_ name: String) {
        let element = item(name)
        guard (element.exists || element.waitForExistence(timeout: 4)) && element.isHittable else {
            photo("miss-" + name)
            print("PILOT miss \(name) \(web.debugDescription)")
            XCTFail("Not hittable: \(name)")
            return
        }
        print("PILOT tap \(name) \(element.frame)")
        element.tap()
        Thread.sleep(forTimeInterval: 0.45)
    }

    func orders(_ port: Int, _ theme: String) {
        start(port, "Orders")
        check("已付款", theme + "-start")
        tap("Open")
        check("订单 A-1024 详情", theme + "-detail")
        tap("Back")
        check("已付款", theme + "-back")
        start(port, "Detail")
        check("订单 A-1024 详情", theme + "-direct")
        tap("Home")
        check("已付款", theme + "-home")
    }

    func testLight() { orders(45871, "light") }
    func testDark() { orders(45872, "dark") }

    func point(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate {
        safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: x, dy: y))
    }

    func drag(_ amount: CGFloat) {
        let origin = point(175, 515)
        let end = point(175, 515 + amount)
        origin.press(forDuration: 0.08, thenDragTo: end, withVelocity: XCUIGestureVelocity(rawValue: 160), thenHoldForDuration: 0.3)
        Thread.sleep(forTimeInterval: 0.65)
    }

    func testAura() {
        start(45873, "mkt-mobile")
        check("移动主按钮", "aura-start")
        let startY = item("移动主按钮").frame.minY
        drag(-110)
        check("移动主按钮", "aura-scroll")
        let scrolledY = item("移动主按钮").frame.minY
        XCTAssertGreaterThan(startY - scrolledY, 45)
        tap("移动主按钮")
        check("工作区切换器", "aura-workspace")
        XCTAssertTrue(item("工作区切换器").isHittable)
        tap("工作区切换器")
        check("移动主按钮", "aura-back")
        let backY = item("移动主按钮").frame.minY
        XCTAssertEqual(backY, scrolledY, accuracy: 2)
        drag(80)
        check("移动主按钮", "aura-resume")
        XCTAssertGreaterThan(item("移动主按钮").frame.minY, backY + 20)
    }

    func testOriginal() {
        start(45875, "mkt-mobile")
        check("移动主按钮", "aura-original-start")
        drag(-110)
        tap("移动主按钮")
        check("工作区切换器", "aura-original-workspace")
        tap("工作区切换器")
        check("查看移动版原型", "aura-original-desktop")
    }

    func testRightEdge() {
        start(45874)
        check("联系邮箱", "form-right-start")
        let field = item("联系邮箱")
        point(337, field.frame.midY).tap()
        let shown = safari.keyboards.firstMatch.waitForExistence(timeout: 2)
        print("PILOT right-side keyboard shown \(shown)")
        photo("form-right-tap")
        XCTAssertTrue(shown)
        if shown {
            point(180, 111).tap()
        }
    }

    func testForm() {
        start(45874)
        check("联系邮箱", "form-start")
        let targetWidth = safari.frame.width - 24
        XCTAssertEqual(item("联系邮箱").frame.width, targetWidth, accuracy: 2)
        tap("联系邮箱")
        let keyboard = safari.keyboards.firstMatch
        let visible = keyboard.waitForExistence(timeout: 4)
        photo("form-focused")
        print("PILOT keyboard shown \(visible)")
        XCTAssertTrue(visible)
        XCTAssertLessThan(item("联系邮箱").frame.maxY, keyboard.frame.minY)
        XCTAssertEqual(item("联系邮箱").frame.width, targetWidth, accuracy: 2)
        item("联系邮箱").typeText("designer@example.test")
        Thread.sleep(forTimeInterval: 0.5)
        photo("form-typed")
        point(180, 111).tap()
        Thread.sleep(forTimeInterval: 0.7)
        let hidden = !keyboard.exists
        print("PILOT keyboard hidden \(hidden)")
        photo("form-dismissed")
        XCTAssertTrue(hidden)
        XCTAssertEqual(item("联系邮箱").frame.width, targetWidth, accuracy: 2)
        tap("提交表单")
        check("已收到反馈", "form-sent")
    }
}
