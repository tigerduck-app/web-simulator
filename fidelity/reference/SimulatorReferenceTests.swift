import Accelerate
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
        /// It opens something, or waits.
        var onlyOpens: Bool { tap != nil || hold != nil || press != nil || waitFor != nil || wait != nil }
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

    /// A screen shot since the app was opened, on the way to the ones after it.
    private struct Stop {
        let steps: [Step]
        let png: Data
        func leads(to other: [Step]) -> Bool { other.map(\.source).starts(with: steps.map(\.source)) }
    }

    /// A screen goes on from the one before it if its steps start with that one's, or else from one further back on the way.
    @MainActor
    func testCapture() {
        var way: [Stop] = []
        for screen in plan.screens {
            report(screen.name) {
                let shot = output("\(screen.name).png"), list = output("\(screen.name).json")
                let error = output("\(screen.name).error.txt")
                for file in [shot, list, error] { try? FileManager.default.removeItem(at: file) }
                do {
                    try FileManager.default.createDirectory(atPath: plan.output, withIntermediateDirectories: true)
                    let last = way.last
                    var before = way.filter { $0.leads(to: screen.steps) }
                    if let last, before.count < way.count { before = (try? goBack(from: last, to: before)) ?? [] }
                    way = []
                    if before.isEmpty { try open() }
                    for step in screen.steps.dropFirst(before.last?.steps.count ?? 0) { try perform(step) }
                    // iOS's scroll indicator stands still a while before it goes.
                    if let last = screen.steps.last, last.drag != nil || last.swipe != nil || last.scrollTo != nil { Thread.sleep(forTimeInterval: 1.5) }
                    let png = try settledScreen()
                    let elements = try (try? shownElements()) ?? shownElements()
                    try check()
                    try png.write(to: shot)
                    try Self.encoder.encode(elements).write(to: list)
                    way = before + [Stop(steps: screen.steps, png: png)]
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
                let go = output("go")
                try? FileManager.default.removeItem(at: go)
                emit(["ready": true])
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
    /// for a launch that takes simctl one. XCTest's own is there once, for the arguments: the app does not find
    /// the academic calendar among them then, and is started again.
    @MainActor
    private func open() throws {
        if driver == nil {
            driver = AppDriver()
            driver.launch(clock: AppDriver.frozenClock(at: Self.instant), offline: true)
        }
        let ready = output("opened")
        try? FileManager.default.removeItem(at: ready)
        emit(["open": app.launchArguments])
        let end = Date.now.addingTimeInterval(60)
        while !FileManager.default.fileExists(atPath: ready.path) {
            guard Date.now < end else { throw Failure("simulator.mjs did not open the app") }
            usleep(20_000)
        }
        try FileManager.default.removeItem(at: ready)
        // XCTest asks an app that has only just started once a second. The page shows sooner than that. It hears of the
        // new process in the run loop, and takes the app for ended until then.
        let shown = Date.now.addingTimeInterval(20)
        func pause() { RunLoop.current.run(until: Date.now.addingTimeInterval(0.05)) }
        while (try? checkLook()) == nil, Date.now < shown { pause() }
        while true {
            let problem: any Error
            do {
                if try tab("feature_home_short") != nil { break }
                problem = Failure("the app is not signed in")
            } catch {
                problem = error
            }
            guard Date.now < shown else { throw problem }
            pause()
        }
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

    // MARK: - Way back

    /// Closes what was opened since one of the screens on the way until the page looks as in its shot, and returns the way
    /// there. Nothing when it does not, and after a scroll or typed text: the app starts anew then.
    @MainActor
    private func goBack(from last: Stop, to way: [Stop]) throws -> [Stop] {
        func onlyOpened(since stop: Stop) -> Bool { last.steps.dropFirst(stop.steps.count).allSatisfy(\.onlyOpens) }
        guard let nearest = way.last, onlyOpened(since: nearest) else { return [] }
        var png = last.png
        for _ in 0..<3 {
            guard try close() else { return [] }
            let next = try settledScreen()
            if let at = way.lastIndex(where: { onlyOpened(since: $0) && Self.look(next, like: $0.png) }) { return Array(way[...at]) }
            if Self.look(next, like: png) { return [] }
            png = next
        }
        return []
    }

    /// Whether two shots show the same. iOS draws glass anew each time, up to two steps of 255 apart.
    private static func look(_ one: Data, like other: Data) -> Bool {
        func samples(_ png: Data) -> [Float] {
            guard let data = UIImage(data: png)?.cgImage?.dataProvider?.data as Data? else { return [] }
            var floats = [Float](repeating: 0, count: data.count)
            data.withUnsafeBytes { vDSP_vfltu8($0.bindMemory(to: UInt8.self).baseAddress!, 1, &floats, 1, vDSP_Length(data.count)) }
            return floats
        }
        if one == other { return true }
        let a = samples(one), b = samples(other)
        return !a.isEmpty && a.count == b.count && vDSP.maximumMagnitude(vDSP.subtract(a, b)) <= 2
    }

    /// Closes the alert, sheet, page or menu that lies on top.
    @MainActor
    private func close() throws -> Bool {
        let tree = try snapshot()
        func button(_ within: any XCUIElementSnapshot, _ passes: (any XCUIElementSnapshot) -> Bool) throws -> CGRect? {
            try Self.all(in: within) { try $0.elementType == .button && passes($0) && Self.isHittable($0) }.last?.frame
        }
        let closing = driver.text("action_close"), cancelling = driver.text("action_cancel")
        if let alert = Self.all(in: tree, where: { $0.elementType == .alert }).last {
            guard let cancel = try button(alert, { $0.label == cancelling }) else { return false }
            point(cancel.midX, cancel.midY).tap()
        } else if let control = try button(tree, { $0.identifier == "BackButton" }) ?? button(tree, { $0.label == closing }) {
            point(control.midX, control.midY).tap()
        } else {
            // Beside a menu or above a low sheet, where the page has no control.
            point(3, 300).tap()
        }
        try check()
        return true
    }

    // MARK: - Steps

    @MainActor
    private func perform(_ step: Step) throws {
        do {
            if let key = step.tab {
                guard let tab = try tab(key) else { throw Failure("no such tab") }
                point(tab.midX, tab.midY).tap()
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
                drag(from: point(from[0], from[1]), to: point(to[0], to[1]), press: (step.ms ?? 50) / 1000, hold: 0.5)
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
        let frame = try find(target)
        return point(frame.midX, frame.midY)
    }

    @MainActor
    private func drag(from start: XCUICoordinate, to end: XCUICoordinate, press: TimeInterval = 0.05, hold: TimeInterval = 0) {
        start.press(forDuration: press, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: hold)
    }

    /// A list makes its rows as they come near the screen, so a missing element may be further down.
    @MainActor
    private func scroll(to target: Target) throws {
        let top = 120.0, bottom = 760.0, x = app.frame.midX
        let index = target.index ?? 0
        for _ in 0..<25 {
            var distance = 400.0
            let there = try frames(of: target, onlyHittable: false)
            if there.count > index {
                let frame = there[index]
                if frame.minY >= top, frame.maxY <= bottom { return }
                distance = frame.maxY > bottom ? min(frame.maxY - bottom + 20, 400) : max(frame.minY - top - 20, -400)
            }
            let start = distance > 0 ? 650.0 : 250.0
            drag(from: point(x, start), to: point(x, start - distance), hold: 0.3)
        }
        throw Failure("not reached by scrolling")
    }

    // MARK: - Elements

    /// The elements that pass, in the order of the tree. One snapshot answers for all of them: XCTest takes one
    /// anew for each element that is asked by itself.
    private static func all(in tree: any XCUIElementSnapshot, where passes: (any XCUIElementSnapshot) throws -> Bool) rethrows -> [any XCUIElementSnapshot] {
        try tree.children.flatMap { try (passes($0) ? [$0] : []) + all(in: $0, where: passes) }
    }

    /// The app's elements at this moment. A snapshot for tests does not know what covers them; with the
    /// source of XCTest's own snapshot it asks the app when that is needed.
    @MainActor
    private func snapshot() throws -> any XCUIElementSnapshot {
        let tree = try app.snapshot()
        let source = (app.value(forKey: "lastSnapshot") as? NSObject)?.value(forKey: "dataSource")
        (tree as? NSObject)?.setValue(source, forKey: "dataSource")
        return tree
    }

    /// Where the elements stand that a target names.
    @MainActor
    private func frames(of target: Target, onlyHittable: Bool) throws -> [CGRect] {
        var wanted = target.label ?? ""
        if let key = target.key {
            wanted = driver.text(key)
            if let args = target.args { wanted = String(format: wanted, locale: .current, arguments: args.map(\.value)) }
        }
        func matches(_ text: String?) -> Bool {
            switch target.match {
            case "prefix": text?.hasPrefix(wanted) ?? false
            case "contains": text?.contains(wanted) ?? false
            default: text == wanted
            }
        }
        return try Self.all(in: snapshot()) { element in
            // A field without a label shows its placeholder, and is called that.
            try (matches(element.label) || matches(element.placeholderValue))
                && (target.kind == nil || Self.kinds[element.elementType] == target.kind)
                && (!onlyHittable || Self.isHittable(element))
        }.map(\.frame)
    }

    @MainActor
    private func tab(_ key: String) throws -> CGRect? {
        let label = driver.text(key)
        return Self.all(in: try snapshot()) { $0.elementType == .tabBar }
            .flatMap { Self.all(in: $0) { $0.elementType == .button && $0.label == label } }.first?.frame
    }

    @MainActor
    private func find(_ target: Target) throws -> CGRect {
        let index = target.index ?? 0
        let deadline = Date.now.addingTimeInterval(10)
        var problem: any Error
        repeat {
            do {
                let shown = try frames(of: target, onlyHittable: true)
                if shown.count > index { return shown[index] }
                problem = Failure("no such element on screen")
            } catch {
                problem = error
            }
            try check()
            usleep(100_000)
        } while Date.now < deadline
        throw problem
    }

    /// What `XCUIElement.isHittable` answers after it has looked for the element again. The app has no answer for one
    /// that went since the snapshot.
    private static func isHittable(_ element: any XCUIElementSnapshot) throws -> Bool {
        let result = (element as? NSObject)?.perform(NSSelectorFromString("hitPoint:"), with: nil)?.takeUnretainedValue() as? NSObject
        guard let hittable = result?.value(forKey: "isHittable") as? Bool else { throw Failure("the app does not tell whether \"\(element.label)\" can be tapped") }
        return hittable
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

    /// The elements on screen. A snapshot also has the controls that a sheet, a menu or a bar covers.
    @MainActor
    private func shownElements() throws -> [Element] {
        let tree = try snapshot(), screen = tree.frame
        func shown(_ element: any XCUIElementSnapshot) throws -> [Element] {
            let frame = element.frame, onScreen = !frame.isEmpty && frame.intersects(screen)
            let covered = try onScreen && Self.controls[element.elementType] != nil && !Self.isHittable(element)
            var found: [Element] = []
            if onScreen, !covered, let kind = Self.kind(of: element) {
                found.append(Element(
                    kind: kind, label: Self.label(of: element), value: element.value.map { "\($0)" } ?? "",
                    frame: [frame.minX, frame.minY, frame.width, frame.height].map { (Double($0) * 100).rounded() / 100 },
                    enabled: element.isEnabled, selected: element.isSelected
                ))
            }
            return try found + element.children.flatMap(shown)
        }
        return try shown(tree)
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
