import XCTest

/// Drives the app through the steps of the JSON plan at `PLAN`. web-simulator's
/// `fidelity/reference/setup.sh` copies this file here; `simulator.mjs` there writes the plans.
final class SimulatorReferenceTests: XCTestCase {
    private struct Plan: Decodable {
        let variant: String
        let output: String
        let screens: [Screen]
    }

    private struct Screen: Decodable {
        let name: String
        let steps: [Step]
    }

    /// One of the README's steps: the field that is set names it.
    private struct Step: Decodable {
        let source: String
        let tab: String?
        let tap: Target?
        let hold: Target?
        let press: Target?
        let at: [Double]?
        let ms: Double?
        let swipe: Target?
        let dir: String?
        let by: Double?
        let drag: [Double]?
        let to: [Double]?
        let scrollTo: Target?
        let type: String?
        let into: Target?
        let back: Bool?
        let waitFor: Target?
        let wait: Double?
        let mark: String?
    }

    private struct Target: Decodable {
        let key: String?
        let label: String?
        let match: String?
        let kind: String?
        let index: Int?
        let args: [Argument]?
    }

    private struct Argument: Decodable {
        let value: any CVarArg

        init(from decoder: any Decoder) throws {
            let container = try decoder.singleValueContainer()
            if let number = try? container.decode(Int.self) { value = number } else { value = try container.decode(String.self) }
        }
    }

    private struct Element: Encodable {
        let kind: String
        let label: String
        let value: String
        let frame: [Double]
        let enabled: Bool
        let selected: Bool
    }

    private struct Failure: Error {
        let message: String
        init(_ message: String) { self.message = message }
    }

    private static let bundleId = "org.ntust.app.TigerDuck"
    private static let instant = ISO8601DateFormatter().date(from: "2026-12-15T09:41:00+08:00") ?? .now

    private var driver: AppDriver!
    private var plan: Plan!
    /// What XCTest or AppDriver would have failed the test with. The screen fails instead.
    private var issue: String?

    @MainActor private var app: XCUIApplication { driver.app }

    override func record(_ issue: XCTIssue) {
        self.issue = self.issue ?? issue.compactDescription
    }

    override func setUpWithError() throws {
        let path = try XCTUnwrap(ProcessInfo.processInfo.environment["PLAN"])
        plan = try JSONDecoder().decode(Plan.self, from: Data(contentsOf: URL(filePath: path)))
    }

    // MARK: - Tests

    /// Signs in to the app and its mail. `simulator.mjs` keeps what the app then has as the state every screen starts from.
    @MainActor
    func testPrepare() {
        report("prepare") {
            driver = AppDriver()
            driver.launch(clock: AppDriver.frozenClock(at: Self.instant), offline: true)
            driver.signInToMailIfNeeded()
            try check()
            app.terminate()
            app.launch()
            _ = try settledScreen()
            app.terminate()
        }
    }

    /// A screen whose steps start with those of the one before it goes on from there.
    @MainActor
    func testCapture() {
        var played: [String]?
        for screen in plan.screens {
            report(screen.name) {
                let shot = output("\(screen.name).png"), list = output("\(screen.name).json")
                let error = output("\(screen.name).error.txt")
                for file in [shot, list, error] { try? FileManager.default.removeItem(at: file) }
                do {
                    try FileManager.default.createDirectory(atPath: plan.output, withIntermediateDirectories: true)
                    let steps = screen.steps.map(\.source), before = played ?? []
                    let goesOn = played != nil && steps.starts(with: before)
                    played = nil
                    if !goesOn { try open() }
                    for step in screen.steps.dropFirst(goesOn ? before.count : 0) { try perform(step) }
                    // iOS's scroll indicator stands still a while before it goes.
                    if let last = screen.steps.last, last.drag != nil || last.swipe != nil || last.scrollTo != nil { Thread.sleep(forTimeInterval: 1.5) }
                    let png = try settledScreen()
                    let elements = try shownElements()
                    try check()
                    try png.write(to: shot)
                    try Self.encoder.encode(elements).write(to: list)
                    played = steps
                } catch {
                    let message = Self.message(error)
                    try? Data("\(message)\n\n\(tree())".utf8).write(to: output("\(screen.name).error.txt"))
                    throw error
                }
            }
        }
    }

    /// Waits for `record.mjs` to start the video between the launch and the steps.
    @MainActor
    func testRecord() {
        for screen in plan.screens {
            report(screen.name) {
                try open()
                _ = try settledScreen()
                emit(["ready": true])
                let go = output("go")
                guard driver.wait(timeout: 30, until: { FileManager.default.fileExists(atPath: go.path) }) else {
                    throw Failure("the recording did not start")
                }
                for step in screen.steps {
                    let start = Date.now.timeIntervalSince1970
                    try perform(step)
                    emit(["step": step.source, "start": start, "end": Date.now.timeIntervalSince1970])
                }
                _ = try settledScreen()
            }
        }
    }

    // MARK: - Launch

    /// `simulator.mjs` puts the signed-in state back and starts the app: XCTest needs twelve seconds
    /// for a launch that takes simctl one. XCTest's own is there for the arguments: the app does not find
    /// the academic calendar among them then, and is started again.
    @MainActor
    private func open() throws {
        let ready = output("opened")
        try? FileManager.default.removeItem(at: ready)
        emit(["open": driver?.app.launchArguments as Any? ?? NSNull()])
        let end = Date.now.addingTimeInterval(60)
        while !FileManager.default.fileExists(atPath: ready.path) {
            guard Date.now < end else { throw Failure("simulator.mjs did not open the app") }
            usleep(100_000)
        }
        try FileManager.default.removeItem(at: ready)
        if driver == nil {
            driver = AppDriver()
            driver.launch(clock: AppDriver.frozenClock(at: Self.instant), offline: true)
            return try open()
        }
        guard driver.tabButton("feature_home_short").waitForExistence(timeout: 20) else { throw Failure("the app is not signed in") }
        try check()
        try checkLook()
    }

    /// The simulator can keep the wrong appearance or language without any error.
    @MainActor
    private func checkLook() throws {
        let language = Locale.preferredLanguages.first ?? ""
        guard plan.variant.hasPrefix(String(language.prefix(2))) else { throw Failure("the simulator's language is \(language)") }
        guard let image = XCUIScreen.main.screenshot().image.cgImage,
              let pixel = image.cropping(to: CGRect(x: 6, y: image.height / 2, width: 1, height: 1)),
              let context = CGContext(
                  data: nil, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
              )
        else { throw Failure("no screenshot") }
        context.draw(pixel, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        let color = Array(UnsafeRawBufferPointer(start: context.data, count: 3)).map(Int.init)
        let page = plan.variant.hasSuffix("dark") ? [0, 0, 0] : [242, 242, 247]
        guard zip(color, page).allSatisfy({ abs($0 - $1) <= 2 }) else {
            throw Failure("the page is \(color), not the \(page) of \(plan.variant)")
        }
    }

    // MARK: - Steps

    @MainActor
    private func perform(_ step: Step) throws {
        do {
            if let key = step.tab {
                let button = driver.tabButton(key)
                guard button.exists else { throw Failure("no such tab") }
                point(button.frame.midX, button.frame.midY).tap()
            } else if let target = step.tap {
                try middle(of: target).tap()
            } else if let target = step.hold {
                try middle(of: target).press(forDuration: 1)
            } else if let target = step.press, let ms = step.ms {
                try middle(of: target).press(forDuration: ms / 1000)
            } else if let place = step.at {
                let there = point(place[0], place[1])
                if let ms = step.ms { there.press(forDuration: ms / 1000) } else { there.tap() }
            } else if let target = step.swipe, let dir = step.dir, let by = step.by {
                let way = ["left": CGVector(dx: -by, dy: 0), "right": CGVector(dx: by, dy: 0),
                           "up": CGVector(dx: 0, dy: -by), "down": CGVector(dx: 0, dy: by)][dir]
                guard let way else { throw Failure("no direction \(dir)") }
                let start = try middle(of: target)
                drag(from: start, to: start.withOffset(way))
            } else if let from = step.drag, let to = step.to {
                drag(from: point(from[0], from[1]), to: point(to[0], to[1]), hold: 0.5)
            } else if let target = step.scrollTo {
                try scroll(to: target)
            } else if let text = step.type, let target = step.into {
                try middle(of: target).tap()
                app.typeText(text)
            } else if step.back == true {
                let y = app.frame.midY
                point(1, y).press(forDuration: 0.05, thenDragTo: point(app.frame.width - 60, y))
            } else if let target = step.waitFor {
                _ = try find(target)
            } else if let ms = step.wait {
                Thread.sleep(forTimeInterval: ms / 1000)
            } else if step.mark == nil {
                throw Failure("unknown step")
            }
            try check()
        } catch {
            throw Failure("\(step.source): \(Self.message(error))")
        }
    }

    @MainActor
    private func point(_ x: Double, _ y: Double) -> XCUICoordinate {
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y))
    }

    @MainActor
    private func middle(of target: Target) throws -> XCUICoordinate {
        let frame = try find(target).frame
        return point(frame.midX, frame.midY)
    }

    @MainActor
    private func drag(from start: XCUICoordinate, to end: XCUICoordinate, hold: TimeInterval = 0) {
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: hold)
    }

    /// A list makes its rows as they come near the screen, so a missing element may be further down.
    @MainActor
    private func scroll(to target: Target) throws {
        let top = 120.0, bottom = 760.0, x = app.frame.midX
        let element = query(target).element(boundBy: target.index ?? 0)
        for _ in 0..<25 {
            var distance = 400.0
            if element.exists {
                let frame = element.frame
                if frame.minY >= top, frame.maxY <= bottom { return }
                distance = frame.maxY > bottom ? min(frame.maxY - bottom + 20, 400) : max(frame.minY - top - 20, -400)
            }
            let start = distance > 0 ? 650.0 : 250.0
            drag(from: point(x, start), to: point(x, start - distance), hold: 0.3)
        }
        throw Failure("not reached by scrolling")
    }

    // MARK: - Elements

    @MainActor
    private func query(_ target: Target) -> XCUIElementQuery {
        var label = target.label ?? ""
        if let key = target.key {
            label = driver.text(key)
            if let args = target.args { label = String(format: label, locale: .current, arguments: args.map(\.value)) }
        }
        let comparison = ["prefix": "BEGINSWITH", "contains": "CONTAINS"][target.match ?? ""] ?? "=="
        // A field without a label shows its placeholder, and is called that.
        let named = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label \(comparison) %@ OR placeholderValue \(comparison) %@", label, label))
        guard let kind = target.kind else { return named }
        return named.matching(Self.predicate(for: Self.kinds.filter { $0.value == kind }))
    }

    @MainActor
    private func find(_ target: Target) throws -> XCUIElement {
        let matches = query(target), index = target.index ?? 0
        let deadline = Date.now.addingTimeInterval(10)
        repeat {
            let shown = matches.allElementsBoundByIndex.filter(\.isHittable)
            if shown.count > index { return shown[index] }
            try check()
            usleep(200_000)
        } while Date.now < deadline
        throw Failure("no such element on screen")
    }

    private static let kinds: [XCUIElement.ElementType: String] = [
        .button: "button", .link: "link", .staticText: "text", .image: "image", .cell: "cell", .tab: "tab",
        .textField: "field", .secureTextField: "field", .searchField: "field", .textView: "field",
        .switch: "switch", .toggle: "switch", .slider: "slider", .stepper: "stepper", .datePicker: "picker",
        .picker: "picker", .pickerWheel: "picker", .segmentedControl: "segments", .progressIndicator: "progress",
        .navigationBar: "navbar", .tabBar: "tabbar", .toolbar: "toolbar", .sheet: "sheet", .alert: "alert",
        .menu: "menu", .menuItem: "button", .popover: "popover", .keyboard: "keyboard", .webView: "web",
    ]

    private static let headerTrait = UInt64(UIAccessibilityTraits.header.rawValue)

    private static func kind(of element: any XCUIElementSnapshot) -> String? {
        let kind = kinds[element.elementType]
        guard kind == "text" || kind == nil, let object = element as? NSObject,
              object.responds(to: NSSelectorFromString("traits")),
              let traits = object.value(forKey: "traits") as? UInt64, traits & headerTrait != 0
        else { return kind }
        return "header"
    }

    private static func label(of element: any XCUIElementSnapshot) -> String {
        element.label.isEmpty ? element.placeholderValue ?? "" : element.label
    }

    private static let controls = kinds.filter { ["button", "link", "field", "switch", "slider", "stepper", "picker"].contains($0.value) }

    /// The elements on screen. A snapshot also has the controls that a sheet, a menu or a bar covers;
    /// only the live element, the one with the same label and frame, tells whether it can be tapped.
    @MainActor
    private func shownElements() throws -> [Element] {
        let screen = app.frame
        func isCovered(_ element: any XCUIElementSnapshot) -> Bool {
            let same = app.descendants(matching: element.elementType).matching(NSPredicate(format: "label == %@", element.label))
            let live = (0..<same.count).lazy.map { same.element(boundBy: $0) }.first { $0.frame == element.frame }
            return live.map { !$0.isHittable } ?? false
        }
        func shown(_ element: any XCUIElementSnapshot) -> [Element] {
            let frame = element.frame, onScreen = !frame.isEmpty && frame.intersects(screen)
            let covered = onScreen && Self.controls[element.elementType] != nil && isCovered(element)
            var found: [Element] = []
            if onScreen, !covered, let kind = Self.kind(of: element) {
                found.append(Element(
                    kind: kind, label: Self.label(of: element), value: element.value.map { "\($0)" } ?? "",
                    frame: [frame.minX, frame.minY, frame.width, frame.height].map { (Double($0) * 100).rounded() / 100 },
                    enabled: element.isEnabled, selected: element.isSelected
                ))
            }
            return found + element.children.flatMap(shown)
        }
        return shown(try app.snapshot())
    }

    private static func predicate(for kinds: [XCUIElement.ElementType: String]) -> NSPredicate {
        NSPredicate(format: "elementType IN %@", kinds.keys.map { NSNumber(value: $0.rawValue) })
    }

    @MainActor
    private func tree() -> String {
        func lines(_ element: any XCUIElementSnapshot, _ depth: Int) -> [String] {
            let name = Self.kind(of: element), label = Self.label(of: element)
            let shown = name != nil || !label.isEmpty
            let line = String(repeating: "  ", count: depth) + "\(name ?? "other") \"\(label)\" \(element.frame)"
            return (shown ? [line] : []) + element.children.flatMap { lines($0, shown ? depth + 1 : depth) }
        }
        guard let snapshot = try? app.snapshot() else { return "the app has no elements" }
        return lines(snapshot, 0).joined(separator: "\n")
    }

    // MARK: - Screenshot

    /// The first shot that equals the one before it, or the last one after five seconds.
    @MainActor
    private func settledScreen() throws -> Data {
        var last = XCUIScreen.main.screenshot().pngRepresentation
        let deadline = Date.now.addingTimeInterval(5)
        while Date.now < deadline {
            usleep(250_000)
            let next = XCUIScreen.main.screenshot().pngRepresentation
            if next == last { return next }
            last = next
        }
        emit(["note": "still moving after 5 s"])
        return last
    }

    // MARK: - Report

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return encoder
    }()

    private static func message(_ error: any Error) -> String { (error as? Failure)?.message ?? "\(error)" }

    private func output(_ name: String) -> URL { URL(filePath: plan.output).appending(path: name) }

    private func check() throws {
        guard let issue else { return }
        self.issue = nil
        throw Failure(issue)
    }

    @MainActor
    private func report(_ name: String, _ work: @MainActor () throws -> Void) {
        let start = Date.now
        var error: String?
        issue = nil
        do { try work() } catch let failure { error = Self.message(failure) }
        emit(["screen": name, "seconds": Date.now.timeIntervalSince(start), "error": error as Any? ?? NSNull()])
    }

    /// One line for `simulator.mjs`, which reads the test's output.
    private func emit(_ fields: [String: Any]) {
        guard let line = try? JSONSerialization.data(withJSONObject: fields) else { return }
        print("[reference] " + String(decoding: line, as: UTF8.self))
        fflush(stdout)
    }
}
