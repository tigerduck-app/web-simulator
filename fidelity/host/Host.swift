import SwiftUI
import WebKit

@main
struct Host: App {
    var body: some Scene {
        WindowGroup {
            Page().ignoresSafeArea().statusBarHidden().persistentSystemOverlays(.hidden)
        }
    }
}

struct Page: UIViewRepresentable {
    func makeCoordinator() -> Worker { Worker() }
    func makeUIView(context: Context) -> WKWebView { context.coordinator.web }
    func updateUIView(_: WKWebView, context: Context) {}
}

/// The page gets no safe area, as in the iframe a host shows it in.
final class Web: WKWebView {
    override var safeAreaInsets: UIEdgeInsets { .zero }
}

/// Asks shoot.mjs for the next command, runs it and sends the answer with the next question.
/// Launch arguments: the port shoot.mjs listens on, and the build it knows this app by.
@MainActor
final class Worker: NSObject, WKNavigationDelegate {
    struct Command: Decodable {
        /// The page to load first; none keeps the one there is.
        let url: URL?
        /// Runs before any script of the page.
        let start: String
        /// The body of an async function that returns a string.
        let script: String
    }

    let web = Web()
    private var loading: CheckedContinuation<Void, Error>?

    override init() {
        super.init()
        web.navigationDelegate = self
        let scroll = web.scrollView
        scroll.contentInsetAdjustmentBehavior = .never
        scroll.bounces = false
        scroll.pinchGestureRecognizer?.isEnabled = false
        scroll.showsVerticalScrollIndicator = false
        scroll.showsHorizontalScrollIndicator = false
        UIApplication.shared.isIdleTimerDisabled = true
        Task { await work() }
    }

    private func work() async {
        let arguments = CommandLine.arguments
        guard arguments.count > 2 else { return }
        let device = ProcessInfo.processInfo.environment["SIMULATOR_UDID"] ?? ""
        var request = URLRequest(url: URL(string: "http://localhost:\(arguments[1])/?build=\(arguments[2])&device=\(device)")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 86_400
        var answer = ""
        while true {
            request.httpBody = Data(answer.utf8)
            answer = ""
            // Nobody listens between two runs of shoot.mjs.
            guard let (data, _) = try? await URLSession.shared.data(for: request),
                  let command = try? JSONDecoder().decode(Command.self, from: data) else {
                try? await Task.sleep(for: .milliseconds(200))
                continue
            }
            do {
                answer = try await run(command)
            } catch {
                let reason = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
                answer = String(decoding: try! JSONEncoder().encode(["failed": reason]), as: UTF8.self)
            }
        }
    }

    private func run(_ command: Command) async throws -> String {
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: command.start, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if let url = command.url {
            try await withCheckedThrowingContinuation {
                loading = $0
                web.load(URLRequest(url: url))
            }
        }
        return try await web.callAsyncJavaScript(command.script, contentWorld: .page) as? String ?? ""
    }

    private func loaded(_ error: Error? = nil) {
        if let error { loading?.resume(throwing: error) } else { loading?.resume() }
        loading = nil
    }

    func webView(_: WKWebView, didFinish _: WKNavigation!) { loaded() }
    func webView(_: WKWebView, didFail _: WKNavigation!, withError error: Error) { loaded(error) }
    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) { loaded(error) }
    func webViewWebContentProcessDidTerminate(_: WKWebView) {
        loaded(NSError(domain: "Shoot", code: 1, userInfo: [NSLocalizedDescriptionKey: "the page's process ended"]))
    }
}
