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


// Let pointer input go through the native presentation layer to WebKit.
final class DisplayView: NSImageView {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

@MainActor
func testDisplay(_ window: NSWindow, _ root: NSView, _ web: WKWebView) async throws {
    let actual = web.frame
    let overlay = DisplayView(frame: actual)
    overlay.imageScaling = .scaleAxesIndependently
    let config = WKSnapshotConfiguration()
    config.afterScreenUpdates = false
    window.display()
    try await Task.sleep(nanoseconds: 300_000_000)
    capture(window, "redraw")
    let frame = try await web.takeSnapshot(configuration: config)
    overlay.image = frame
    root.addSubview(overlay)
    root.needsDisplay = true
    try await Task.sleep(nanoseconds: 400_000_000)
    capture(window, "native-layer")
    print("[presentation] native layer passes hit test: \(root.hitTest(NSPoint(x:190,y:140)) !== overlay)")
    _ = try await web.evaluateJavaScript("document.querySelector('.gallery-link')?.click(); 1")
    try await Task.sleep(nanoseconds: 1_100_000_000)
    _ = try await web.evaluateJavaScript("""
        Array.from(document.querySelectorAll('.action-grid button')).find(b=>b.innerText.includes('双爪'))?.click(); 1
        """)
    try await Task.sleep(nanoseconds: 700_000_000)
    var latest = frame
    let start = Date()
    for _ in 1...10 {
        latest = try await web.takeSnapshot(configuration: config)
        overlay.image = latest
    }
    print("[presentation] 10 frames in \(Date().timeIntervalSince(start)) seconds")
    try await Task.sleep(nanoseconds: 300_000_000)
    capture(window, "native-paw")
    try await snapshot(web, "action")
    let sibling = NSWindow(contentRect: window.convertToScreen(actual), styleMask: [.borderless], backing: .buffered, defer: false)
    sibling.isReleasedWhenClosed = false
    sibling.ignoresMouseEvents = true
    sibling.isOpaque = false
    sibling.hasShadow = false
    sibling.backgroundColor = .clear
    let surface = DisplayView(frame: actual)
    surface.image = latest
    sibling.contentView = surface
    window.addChildWindow(sibling, ordered: .above)
    sibling.orderFront(nil)
    try await Task.sleep(nanoseconds: 500_000_000)
    capture(sibling, "separate-surface")
    window.removeChildWindow(sibling)
    sibling.orderOut(nil)
    sibling.close()
    web.alphaValue = 0.01
    try await Task.sleep(nanoseconds: 300_000_000)
    capture(window, "muted-webview")
    web.removeFromSuperview()
    try await Task.sleep(nanoseconds: 300_000_000)
    capture(window, "detached-webview")
}

// Exercise the delivered web assets in an isolated WKWebView. This does not
// change motion preferences or require control of other apps on the Mac.
@MainActor
func checkActions(_ web: WKWebView) async throws {
    let test = try String(contentsOfFile: "tools/check-macos-actions.js", encoding: .utf8)
    let mode = try await web.evaluateJavaScript(test)
    print("[actions] \(mode ?? "no mode")")
    try await Task.sleep(nanoseconds: 1_100_000_000)
    for i in 0..<12 {
        let target = try await web.evaluateJavaScript("window.sukiCheck.select(\(i))")
        try await Task.sleep(nanoseconds: 650_000_000)
        let current = try await web.evaluateJavaScript("window.sukiCheck.verify(\(i))")
        guard let name = current as? String, let expected = target as? String, name == expected else {
            throw NSError(domain: "Unexpected action", code: i)
        }
        print("[actions] \(i) \(name) OK")
        try await snapshot(web, "gesture-\(i)")
        if i == 2 {
            try await Task.sleep(nanoseconds: 290_000_000)
            let motion = try await web.evaluateJavaScript("window.sukiCheck.verifyRun()")
            print("[actions] run \(motion ?? "no sample")")
            try await snapshot(web, "run-later")
        }
    }
    let count = try await web.evaluateJavaScript("window.sukiCheck.count()")
    guard (count as? Int) == 12 else { throw NSError(domain: "Missing poses", code: 1) }
    print("PASS: 12 distinct rendered 3D poses in the system WKWebView")
    _ = try await web.evaluateJavaScript("window.sukiCheck.startTutu()")
    let deadline = Date().addingTimeInterval(40)
    while Date() < deadline {
        try await Task.sleep(nanoseconds: 250_000_000)
        let status = try await web.evaluateJavaScript("window.sukiCheck.tutuStatus") as? String
        if status == "pending" { continue }
        try await snapshot(web, "tutu")
        guard status == "passed" else {
            print("Tutu: \(status ?? "missing result")")
            throw NSError(domain: "Tutu rendering", code: 1)
        }
        print("PASS: Tutu is second of eight, with a painted timer, follower and distinct double-paw and sleep frames")
        return
    }
    throw NSError(domain: "Tutu timed out", code: 2)
}

@MainActor
func trial(_ name: String) async throws {
    let native = name == "appkit" || name == "native-end"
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
    if name == "actions" {
        try await checkActions(web)
        return
    }
    capture(window, name)
    try await snapshot(web, name)
    let status = try await web.evaluateJavaScript("""
      (()=>{
        const c=document.querySelector('canvas.cat-model')
        if(!c) return 'missing canvas'
        const ctx=c.getContext('2d')
        if(!ctx) return 'no software canvas'
        let a; try {a=ctx.getImageData(0,0,c.width,c.height).data} catch(e){return String(e)}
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
    if name == "readback" { try await testDisplay(window, root, web) }
}

@main
struct PresentationCheck {
    @MainActor static func main() {
        guard ProcessInfo.processInfo.environment["GITHUB_ACTIONS"] == "true" else { return }
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        Task { @MainActor in
            if CommandLine.arguments.contains("--actions") {
                do { try await trial("actions") }
                catch {
                    print("[actions] \(error) \((error as NSError).userInfo)")
                    exit(1)
                }
                app.terminate(nil)
                return
            }
            print("[presentation] Metal device available: \(MTLCreateSystemDefaultDevice() != nil)")
            for name in ["appkit", "clear", "readback", "native-end"] {
                do { try await trial(name) }
                catch { print("[presentation] \(name) error: \(error.localizedDescription)") }
            }
            app.terminate(nil)
        }
        app.run()
    }
}
