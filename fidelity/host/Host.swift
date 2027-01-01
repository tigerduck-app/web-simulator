import SwiftUI
import WebKit

@main
struct Host: App {
    var body: some Scene {
        WindowGroup {
            Pages().ignoresSafeArea().statusBarHidden().persistentSystemOverlays(.hidden)
        }
    }
}

/// Several pages lie over each other, and each draws as if it were alone.
struct Pages: UIViewRepresentable {
    func makeCoordinator() -> [Worker] {
        let arguments = CommandLine.arguments
        guard arguments.count > 3, let count = Int(arguments[3]) else { return [] }
        return (0 ..< count).map { Worker(page: $0, port: arguments[1], build: arguments[2]) }
    }

    func makeUIView(context: Context) -> UIView {
        let all = UIView()
        for worker in context.coordinator {
            worker.web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            all.addSubview(worker.web)
        }
        return all
    }

    func updateUIView(_: UIView, context: Context) {}
}

/// The page gets no safe area, as in the iframe a host shows it in.
final class Web: WKWebView {
    override var safeAreaInsets: UIEdgeInsets { .zero }
}

/// Asks shoot.mjs for the next command, runs it and sends the answer with the next question.
/// Launch arguments: the port shoot.mjs listens on, the build it knows this app by, and how many pages to hold.
@MainActor
final class Worker: NSObject, WKNavigationDelegate {
    struct Command: Decodable {
        /// The page to load first; none keeps the one there is.
        let url: URL?
        /// Answers with a picture of the page, as a PNG, in place of what the script returns.
        let picture: Bool?
        /// Runs before any script of that page.
        let start: String?
        /// The body of an async function that returns a string.
        let script: String
    }

    let web = Web()
    private var loading: CheckedContinuation<Void, Error>?

    init(page: Int, port: String, build: String) {
        super.init()
        web.navigationDelegate = self
        let scroll = web.scrollView
        scroll.contentInsetAdjustmentBehavior = .never
        scroll.bounces = false
        scroll.pinchGestureRecognizer?.isEnabled = false
        scroll.showsVerticalScrollIndicator = false
        scroll.showsHorizontalScrollIndicator = false
        UIApplication.shared.isIdleTimerDisabled = true
        Task { await work(page, port, build) }
    }

    private func work(_ page: Int, _ port: String, _ build: String) async {
        var request = URLRequest(url: URL(string: "http://localhost:\(port)/?build=\(build)&page=\(page)")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 86_400
        // Each has its own, for one lets only a few questions wait at a time.
        let session = URLSession(configuration: .ephemeral)
        var answer = Data()
        while true {
            request.httpBody = answer
            answer = Data()
            // Nobody listens between two runs of shoot.mjs, which turns to the first page first.
            guard let (data, _) = try? await session.data(for: request),
                  let command = try? JSONDecoder().decode(Command.self, from: data) else {
                try? await Task.sleep(for: .milliseconds(page == 0 ? 200 : 1000))
                continue
            }
            do {
                answer = try await run(command)
            } catch {
                let reason = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
                answer = try! JSONEncoder().encode(["failed": reason])
            }
        }
    }

    private func run(_ command: Command) async throws -> Data {
        if let url = command.url {
            let scripts = web.configuration.userContentController
            scripts.removeAllUserScripts()
            scripts.addUserScript(WKUserScript(source: command.start ?? "", injectionTime: .atDocumentStart, forMainFrameOnly: true))
            try await withCheckedThrowingContinuation {
                loading = $0
                web.load(URLRequest(url: url))
            }
        }
        let answer = try await web.callAsyncJavaScript(command.script, contentWorld: .page) as? String ?? ""
        return command.picture == true ? picture() : Data(answer.utf8)
    }

    /// What iOS puts on the screen for this page alone, whatever lies over it.
    private func picture() -> Data {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 3
        format.opaque = true
        format.preferredRange = .standard
        return UIGraphicsImageRenderer(bounds: web.bounds, format: format).pngData { _ in
            web.drawHierarchy(in: web.bounds, afterScreenUpdates: false)
        }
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
