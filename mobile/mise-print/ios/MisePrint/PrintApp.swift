import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = PrintController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class PrintController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, UIPrintInteractionControllerDelegate {
    private let host = "mise-backoffice-nine.vercel.app"
    private let startPath = "/mise-print/freneze"
    private let paperSize = CGSize(width: 60 * 72 / 25.4, height: 60 * 72 / 25.4)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 22 / 255, green: 24 / 255, blue: 18 / 255, alpha: 1)

        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(WeakMessageHandler(self), name: "misePrint")
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            webView.topAnchor.constraint(equalTo: safe.topAnchor),
            webView.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
        ])
        if let url = URL(string: "https://\(host)\(startPath)") {
            webView.load(URLRequest(url: url))
        }
    }

    private func trustedURL(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == host && (url.port == nil || url.port == 443)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame != nil else {
            decisionHandler(.cancel)
            return
        }
        guard action.targetFrame?.isMainFrame == true else {
            decisionHandler(.allow)
            return
        }
        guard let url = action.request.url, trustedURL(url),
              [startPath, "/login", "/pin-login"].contains(url.path) else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "misePrint", message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url, trustedURL(url), url.path == startPath,
              let fields = message.body as? [String: String],
              let label = Label(fields: fields) else { return }

        guard UIPrintInteractionController.isPrintingAvailable else {
            showError("A impressão AirPrint não está disponível neste aparelho.")
            return
        }
        let printer = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = label.product
        info.outputType = .grayscale
        printer.delegate = self
        printer.printInfo = info
        printer.printingItem = render(label)
        let completion: UIPrintInteractionController.CompletionHandler = { [weak self] _, _, error in
            if error != nil { self?.showError("Confira a impressora AirPrint antes de tentar novamente.") }
        }
        if UIDevice.current.userInterfaceIdiom == .pad {
            let anchor = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            printer.present(from: anchor, in: view, animated: true, completionHandler: completion)
        } else {
            printer.present(animated: true, completionHandler: completion)
        }
    }

    func printInteractionController(_ controller: UIPrintInteractionController, choosePaper paperList: [UIPrintPaper]) -> UIPrintPaper {
        UIPrintPaper.bestPaper(forPageSize: paperSize, withPapersFrom: paperList)
    }

    private func showError(_ message: String) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    private func render(_ label: Label) -> Data {
        let page = CGRect(origin: .zero, size: paperSize)
        let margin: CGFloat = 11
        let width = page.width - 2 * margin
        return UIGraphicsPDFRenderer(bounds: page).pdfData { renderer in
            renderer.beginPage()

            func line(_ text: String, y: CGFloat, height: CGFloat, size: CGFloat,
                      weight: UIFont.Weight = .regular, alignment: NSTextAlignment = .left,
                      wrap: Bool = false) {
                let paragraph = NSMutableParagraphStyle()
                paragraph.alignment = alignment
                paragraph.lineBreakMode = wrap ? .byCharWrapping : .byTruncatingTail
                let attributes: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: size, weight: weight),
                    .paragraphStyle: paragraph,
                    .foregroundColor: UIColor.black,
                ]
                (text as NSString).draw(with: CGRect(x: margin, y: y, width: width, height: height),
                                        options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine],
                                        attributes: attributes, context: nil)
            }

            func rule(at y: CGFloat) {
                renderer.cgContext.fill(CGRect(x: margin, y: y, width: width, height: 1))
            }

            let size: CGFloat = label.product.count > 48 ? 11 : 13
            line(label.product, y: 9, height: 41, size: size, weight: .bold, wrap: true)
            line(label.category, y: 53, height: 19, size: 7, wrap: true)
            line(label.method, y: 73, height: 10, size: 8)

            rule(at: 85)
            line("MANIPULAÇÃO: \(label.manipulation)", y: 91, height: 12, size: 8)
            line("VALIDADE:", y: 108, height: 12, size: 9, weight: .bold)
            line(label.expiry, y: 102, height: 22, size: 15, weight: .bold, alignment: .right)
            line("ATÉ \(label.time)", y: 124, height: 11, size: 8, alignment: .right)
            rule(at: 136)
            line("RESP.: \(label.responsible)", y: 141, height: 12, size: 8, weight: .medium)
            line("#\(label.id)", y: 153, height: 10, size: 7)
        }
    }
}

private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: PrintController?

    init(_ target: PrintController) { self.target = target }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}

private struct Label {
    let product: String
    let category: String
    let method: String
    let responsible: String
    let manipulation: String
    let expiry: String
    let time: String
    let id: String

    init?(fields: [String: String]) {
        guard let product = fields["product"], (1...80).contains(product.count),
              let category = fields["category"], category.count <= 120,
              let method = fields["method"], method.count <= 80,
              let responsible = fields["responsible"], responsible.count <= 120,
              let manipulation = fields["manipulation"], manipulation.count <= 10,
              let expiry = fields["expiry"], expiry.count <= 10,
              let time = fields["time"], time.count <= 5,
              let id = fields["id"], id.count == 6 else { return nil }
        self.product = product
        self.category = category
        self.method = method
        self.responsible = responsible
        self.manipulation = manipulation
        self.expiry = expiry
        self.time = time
        self.id = id
    }
}
