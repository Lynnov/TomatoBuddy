import AppKit
import Metal
import WebKit

// Differential test on disposable macOS runners. The first window draws only
// native AppKit shapes. The others load the same built frontend from localhost.
// This harness is not linked into the application or the distributed archive.
final class ColourBar: NSView {
    override func draw(_ rect: NSRect) {
        NSColor.systemOrange.setFill()
        NSBezierPath(rect: bounds).fill()
        NSColor.systemBlue.setFill()
        NSBezierPath(ovalIn: bounds.insetBy(dx: 12, dy: 4)).fill()
    }
}

@MainActor
func capture(_ window: NSWindow, _ name: String) {
    print("[presentation] \(name) id=\(window.windowNumber) active=\(NSApp.isActive) key=\(window.isKeyWindow) visible=\(window.occlusionState.contains(.visible)) level=\(window.level.rawValue)")
    guard window.windowNumber > 0 && CGPreflightScreenCaptureAccess() else { return }
    let tool = Process()
    tool.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
    tool.arguments = ["-x", "-o", "-l", String(window.windowNumber), "presentation/\(name).png"]
    do { try tool.run(); tool.waitUntilExit() } catch { print(error.localizedDescription) }
}

@MainActor
func snapshot(_ view: WKWebView, _ name: String) async throws {
    let config = WKSnapshotConfiguration()
    config.afterScreenUpdates = false
    let image = try await view.takeSnapshot(configuration: config)
    guard let data = image.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: data),
          let png = bitmap.representation(using: .png, properties: [:]) else { return }
    try png.write(to: URL(fileURLWithPath: "presentation/\(name)-page.png"))
}

@MainActor
func trial(_ name: String) async throws {
    let native = name == "appkit"
    let transparent = !native && name != "opaque"
    let switchStyle = name == "retitled"
    let normal: NSWindow.StyleMask = [.titled, .closable, .resizable, .miniaturizable]
    let initial: NSWindow.StyleMask = switchStyle ? [.borderless, .resizable, .miniaturizable] : normal
    let frame = NSRect(x: 0, y: 0, width: 380, height: 560)
    let window = NSWindow(contentRect: frame, styleMask: initial, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.title = "TomatoBuddy"
    window.isOpaque = !transparent
    window.backgroundColor = transparent ? .clear : .windowBackgroundColor
    let root = NSView(frame: frame)
    window.contentView = root
    defer { window.orderOut(nil); window.close() }
    let setup = WKWebViewConfiguration()
    setup.websiteDataStore = .nonPersistent()
    if transparent { setup.setValue(false, forKey: "drawsBackground") }
    var script = "window.__TOMATO_BUDDY_SOFTWARE_3D__=true;"
    if name == "readback" {
        script += """
        const context = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(kind,options) {
          return context.call(this,kind,kind==='2d' ? {...options,willReadFrequently:true} : options)
        }
        """
    }
    setup.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    var page: WKWebView?
    if native {
        root.addSubview(ColourBar(frame: frame))
    } else {
        let web = WKWebView(frame: frame, configuration: setup)
        web.autoresizingMask = [.width, .height]
        root.addSubview(web)
        page = web
    }
    window.center()
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    guard let web = page else {
        try await Task.sleep(nanoseconds: 1_000_000_000)
        capture(window, name)
        return
    }
    web.load(URLRequest(url: URL(string: "http://127.0.0.1:59684/")!))
    let deadline = Date().addingTimeInterval(12)
    while Date() < deadline {
        try await Task.sleep(nanoseconds: 250_000_000)
        if (try? await web.evaluateJavaScript("document.querySelector('canvas.cat-model')?.width > 300")) as? Bool == true { break }
    }
    if switchStyle {
        window.styleMask = normal
        window.setContentSize(frame.size)
        window.center()
    }
    try await Task.sleep(nanoseconds: 1_600_000_000)
    capture(window, name)
    try await snapshot(web, name)
    let status = try await web.evaluateJavaScript("""
      (()=>{
        const c=document.querySelector('canvas.cat-model')
        if(!c) return 'missing canvas'
        const ctx=c.getContext('2d')
        if(!ctx) return 'no software canvas'
        const a=ctx.getImageData(0,0,c.width,c.height).data
        let n=0
        for(let i=3;i<a.length;i+=16) if(a[i]>180) n++
        return [document.visibilityState,c.dataset.renderer,c.width,c.height,n].join(' ')
      })()
    """)
    print("[presentation] \(name) \(status as? String ?? "unknown")")
    window.level = NSWindow.Level(rawValue: 5)
    try await Task.sleep(nanoseconds: 850_000_000)
    capture(window, name+"-floating")
    try await snapshot(web, name+"-floating")
}

@main
struct PresentationCheck {
    @MainActor static func main() {
        guard ProcessInfo.processInfo.environment["GITHUB_ACTIONS"] == "true" else { return }
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        Task { @MainActor in
            print("[presentation] Metal device available: \(MTLCreateSystemDefaultDevice() != nil)")
            for name in ["appkit", "opaque", "clear", "retitled", "readback"] {
                do { try await trial(name) }
                catch { print("[presentation] \(name) error: \(error.localizedDescription)") }
            }
            app.terminate(nil)
        }
        app.run()
    }
}
