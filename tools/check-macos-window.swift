import AppKit
import ApplicationServices
import CoreGraphics
import Foundation
import ScreenCaptureKit

// Exercise the same Launch Services path as opening the unzipped app in Finder.
// No synthetic clicks or Accessibility permissions are needed to see our window.
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

// Sample the model area of the runner's fresh timer window. A completely
// empty stage and the old low-colour pixel sprite both pass a launch-only test.
func hasRenderedCat(_ filename: String = "timer.png") -> Bool {
    guard let data = try? Data(contentsOf: URL(fileURLWithPath: filename)),
          let image = NSBitmapImageRep(data: data) else { return false }
    let w = image.pixelsWide, h = image.pixelsHigh
    let step = max(1, w / 170)
    for flip in [false, true] {
        var dark = 0, golden = 0, samples = 0, opaque = 0
        var colours = Set<Int>()
        for j in stride(from: h*185/1000, to: h*469/1000, by: step) {
            let y = flip ? h-1-j : j
            for x in stride(from: w*325/1000, to: w*675/1000, by: step) {
                guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
                samples += 1
                if c.alphaComponent < 0.8 { continue }
                opaque += 1
                let r = Int(c.redComponent * 255)
                let g = Int(c.greenComponent * 255)
                let b = Int(c.blueComponent * 255)
                if r < 143 && g < 123 && b < 117 { dark += 1 }
                if r > 157 && r-g > 36 && g-b > 26 && b < 174 { golden += 1 }
                colours.insert(r * 65536 + g * 256 + b)
            }
        }
        print("Timer model region: \(samples) samples, \(opaque) opaque, \(dark) dark, \(golden) ginger, \(colours.count) colours")
        if samples > 500 && dark * 20 > samples && golden * 20 > samples && colours.count * 6 > samples {
            return true
        }
    }
    return false
}

// Ask the system for only the app window we just opened. On virtual Macs
// the screencapture utility can return a PNG with just the traffic lights.
@available(macOS 14.0, *)
func isolatedCapture(_ id: CGWindowID, _ pid: pid_t, composite: Bool, to filename: String = "timer.png") -> Bool {
    final class Capture {
        var png: Data?
        var finished = false
    }
    let result = Capture()
    let task = Task { @MainActor in
        defer { result.finished = true }
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
            guard let target = content.windows.first(where: {
                $0.windowID == id && $0.owningApplication?.processID == pid
            }) else {
                print("ScreenCaptureKit could not find the timer window")
                return
            }
            let config = SCStreamConfiguration()
            config.width = Int(target.frame.width)
            config.height = Int(target.frame.height)
            config.showsCursor = false
            config.ignoreShadowsSingleWindow = true
            let filter: SCContentFilter
            if composite {
                // Keep the filter restricted to this PID and this window ID.
                // Some compositors put content in attached window layers.
                guard let display = content.displays.first(where: { $0.frame.contains(target.frame) }) else { return }
                filter = SCContentFilter(display: display, including: [target])
                config.sourceRect = target.frame.offsetBy(dx: -display.frame.minX, dy: -display.frame.minY)
                if #available(macOS 14.2, *) { config.includeChildWindows = true }
            } else {
                filter = SCContentFilter(desktopIndependentWindow: target)
            }
            let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
            result.png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])
        } catch { print("ScreenCaptureKit failed: \(error.localizedDescription)") }
    }
    let limit = Date().addingTimeInterval(5)
    while !result.finished && Date() < limit {
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    task.cancel()
    guard let png = result.png else { return false }
    do {
        try png.write(to: URL(fileURLWithPath: filename), options: .atomic)
        print("Captured \(filename) with ScreenCaptureKit, composite=\(composite)")
        return true
    } catch { return false }
}

// Test real buttons in the signed archive on a disposable GitHub-hosted
// Mac only. Never ask the system for permissions or adjust preferences.
// The shipped application does not include this test.
func sampleActions(_ app: NSRunningApplication, _ windowID: Int, useKit: Bool) {
    let env = ProcessInfo.processInfo.environment
    guard env["GITHUB_REPOSITORY"] == "Lynnov/TomatoBuddy",
          env["GITHUB_ACTIONS"] == "true", env["RUNNER_ENVIRONMENT"] == "github-hosted",
          env["DIGEST"]?.count == 64, app.bundleIdentifier == "com.tomatobuddy.desktop" else { return }
    print("[native actions] reduce motion: \(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)")
    guard CGPreflightPostEventAccess() else {
        print("[native actions] Skipping without existing event access")
        return
    }
    let pid = app.processIdentifier
    func ownWindow(_ id: Int, _ width: Int) -> CGRect? {
        guard !app.isTerminated,
              let windows = CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(id)) as? [[String: Any]],
              let win = windows.first(where: {
                  ($0[kCGWindowOwnerPID as String] as? Int) == Int(pid)
                    && ($0[kCGWindowNumber as String] as? Int) == id
              }), let b = win[kCGWindowBounds as String] as? [String: NSNumber],
              b["Width"]?.intValue == width, let h = b["Height"], let x = b["X"], let y = b["Y"]
        else { return nil }
        return CGRect(x: x.doubleValue, y: y.doubleValue, width: CGFloat(width), height: h.doubleValue)
    }
    func pause(_ duration: TimeInterval) {
        RunLoop.current.run(until: Date().addingTimeInterval(duration))
    }
    // WKWebView buttons can be owned by WebContent instead of the host.
    // Restrict traversal to the windows of the exact app opened by this test.
    // Every press targets a named button or the proved window + PID, never a
    // desktop mouse position. Do not use system-wide accessibility or events.
    let host = AXUIElementCreateApplication(pid)
    func attribute(_ node: AXUIElement, _ key: String) -> CFTypeRef? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(node, key as CFString, &value) == .success else { return nil }
        return value
    }
    func children(_ node: AXUIElement) -> [AXUIElement] {
        (attribute(node, "AXChildren") as? [AXUIElement]) ?? []
    }
    func labels(_ node: AXUIElement) -> [String] {
        ["AXTitle","AXDescription","AXValue"].compactMap {
            (attribute(node, $0) as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        }
    }
    func press(_ label: String, _ point: CGPoint) -> Bool {
        guard AXIsProcessTrusted() else { return false }
        var hit: AXUIElement?
        let status = AXUIElementCopyElementAtPosition(host, Float(point.x), Float(point.y), &hit)
        print("[native actions] App hit test: \(status.rawValue), active=\(app.isActive)")
        pause(0.25)
        let windows = (attribute(host,"AXWindows") as? [AXUIElement]) ?? []
        var search = windows.isEmpty ? children(host) : windows
        var roles: [String:Int] = [:]
        var next = 0
        while next < search.count && next < 220 {
            let node = search[next]
            next += 1
            guard let role = attribute(node, "AXRole") as? String else { continue }
            roles[role,default:0] += 1
            let nested = children(node)
            if ["AXButton","AXCheckBox","AXSwitch","AXToggle","AXRadioButton"].contains(role) {
                let names = labels(node) + nested.flatMap { labels($0) }
                if names.contains(label) {
                    guard !app.isTerminated, ownWindow(windowID,380)?.contains(point) == true else { return false }
                    let result = AXUIElementPerformAction(node, "AXPress" as CFString)
                    print("[native actions] Named control \(label) \(role) press: \(result.rawValue)")
                    return result == .success
                }
            }
            search.append(contentsOf: nested.prefix(220))
        }
        print("[native actions] No \(label) button. Window controls by role: \(roles)")
        return false
    }
    var number = 1
    func click(_ x: CGFloat, _ y: CGFloat, _ label: String) -> Bool {
        guard let rect = ownWindow(windowID, 380), (560...610).contains(Int(rect.height)) else { return false }
        let point = CGPoint(x: rect.minX + x, y: rect.maxY - 560 + y)
        guard rect.contains(point) else { return false }
        if press(label, point) { return true }
        // Use AppKit window-relative event coordinates when the web process
        // hasn't published its accessibility elements. The PID alone cannot
        // tell AppKit which of the timer and companion windows should receive it.
        guard !app.isTerminated, app.isActive, CGPreflightPostEventAccess(),
              ownWindow(windowID,380) == rect else { return false }
        for type in [NSEvent.EventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
            let move = type == .mouseMoved
            let at = NSPoint(x: x, y: 560 - y)
            guard let e = NSEvent.mouseEvent(with: type, location: at, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: windowID,
                context: nil, eventNumber: number, clickCount: move ? 0 : 1,
                pressure: type == .leftMouseDown ? 1 : 0),
                  let cg = e.cgEvent, !app.isTerminated else { return false }
            cg.location = point
            cg.setIntegerValueField(.mouseEventWindowUnderMousePointer, value: Int64(windowID))
            cg.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent, value: Int64(windowID))
            cg.postToPid(pid)
            number += 1
            pause(0.12)
        }
        print("[native actions] Sent \(label) to own window \(windowID)")
        return true
    }
    func capture(_ id: Int, _ width: Int, _ name: String) -> Bool {
        guard ownWindow(id, width) != nil else { return false }
        if useKit, #available(macOS 14.0, *) {
            return isolatedCapture(CGWindowID(id), pid, composite: false, to: "native-\(name).png")
        }
        let tool = Process()
        tool.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        tool.arguments = ["-x", "-o", "-l", String(id), "native-\(name).png"]
        do { try tool.run(); tool.waitUntilExit() } catch { return false }
        print("[native actions] \(name) capture status \(tool.terminationStatus)")
        return tool.terminationStatus == 0
    }
    func bitmap(_ name: String) -> NSBitmapImageRep? {
        guard let png = try? Data(contentsOf: URL(fileURLWithPath: "native-\(name).png")) else { return nil }
        return NSBitmapImageRep(data: png)
    }
    func cursorPainted(_ name: String, _ side: Int) -> Bool {
        guard let image = bitmap(name), image.pixelsWide == image.pixelsHigh,
              image.pixelsWide == side || image.pixelsWide == 2 * side else { return false }
        var clear = 0, dark = 0, gold = 0
        let strideBy = image.pixelsWide / side
        for y in stride(from: 0, to: image.pixelsHigh, by: strideBy) {
            for x in stride(from: 0, to: image.pixelsWide, by: strideBy) {
                guard let c = image.colorAt(x:x,y:y)?.usingColorSpace(.sRGB) else { continue }
                if c.alphaComponent < 0.1 { clear += 1; continue }
                if c.alphaComponent < 0.75 { continue }
                if c.redComponent < 0.55 && c.greenComponent < 0.48 { dark += 1 }
                if c.redComponent > 0.61 && c.redComponent - c.greenComponent > 0.14
                    && c.greenComponent - c.blueComponent > 0.1 { gold += 1 }
            }
        }
        print("[native actions] \(side) pt cursor clear=\(clear) dark=\(dark) gold=\(gold)")
        let area = side * side
        return clear > area / 5 && dark > area / 50 && gold > area / 100
    }
    // Exclude the label and button grid when comparing rendered poses.
    func stage(_ name: String, selected: Int) -> [Int]? {
        guard let image = bitmap(name), image.pixelsWide >= 380 else { return nil }
        for flip in [false, true] {
            func pixel(_ x: Int, _ y: Int) -> NSColor? {
                let scale = image.pixelsWide / 380
                let top = image.pixelsHigh - (560-y)*scale
                return image.colorAt(x:x*scale, y:flip ? image.pixelsHigh-1-top : top)?.usingColorSpace(.sRGB)
            }
            let pressed = (0..<12).filter { i in
                guard let c = pixel(32 + (i%4)*87, 386 + (i/4)*52) else { return false }
                return c.redComponent > 0.92 && c.greenComponent > 0.81
                    && c.blueComponent < 0.9 && c.redComponent - c.blueComponent > 0.09
            }
            if pressed != [selected] { continue }
            var sample: [Int] = []
            for y in stride(from: 75, to: 296, by: 3) {
                for x in stride(from: 60, to: 320, by: 3) {
                    guard let c = pixel(x,y) else { return nil }
                    sample.append(Int(255*c.greenComponent))
                }
            }
            return sample
        }
        return nil
    }
    // The untouched profile starts with a 380 by 560 timer, follow off.
    guard click(122, 530, "鼠标跟随") else { return }
    pause(3)
    _ = capture(windowID, 380, "follow")
    let wins = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0) as? [[String:Any]] ?? []
    let ids = wins.filter { ($0[kCGWindowOwnerPID as String] as? Int) == Int(pid) }
        .compactMap { $0[kCGWindowNumber as String] as? Int }
    guard let id = ids.first(where: { ownWindow($0, 80)?.height == 80 }),
          capture(id, 80, "cursor"), cursorPainted("cursor", 80),
          click(343, 32, "设置") else { return }
    pause(0.8)
    // Both choices must resize the same painted, transparent window.
    guard capture(windowID, 380, "settings"), click(271, 454, "迷你") else { return }
    pause(1.2)
    guard ownWindow(id, 56)?.height == 56,
          capture(id, 56, "mini"), cursorPainted("mini", 56),
          click(329, 454, "小号") else { return }
    pause(1.2)
    guard ownWindow(id, 80)?.height == 80,
          capture(id, 80, "small"), cursorPainted("small", 80),
          click(37, 32, "返回") else { return }
    pause(0.8)
    guard click(122, 530, "鼠标跟随") else { return }
    pause(0.5)
    guard click(281, 32, "动作") else { return }
    pause(1.8)
    guard capture(windowID, 380, "gallery"), var previous = stage("gallery", selected: 0) else {
        print("[native actions] No selected sitting pose")
        return
    }
    for (name, y, index) in [("both",449,5),("sleep",502,9)] {
        guard click(146, CGFloat(y), name == "both" ? "举双爪" : "打盹") else { return }
        pause(1.2)
        guard capture(windowID, 380, name), let pose = stage(name, selected: index) else {
            print("[native actions] Missing selection: \(name)")
            return
        }
        let differences = zip(previous, pose).filter { abs($0.0-$0.1) > 16 }.count
        print("[native actions] \(name) changed stage samples: \(differences)")
        guard differences > 200 else { return }
        previous = pose
    }
    do {
        try Data("80 56 80 both sleep\n".utf8).write(to: URL(fileURLWithPath: "native-actions.ok"))
        print("PASS: native cursor 80 -> 56 -> 80 points, both paws and sleep on the signed app")
    } catch { print("[native actions] \(error)") }
}

// Test Launch Services and a real second process separately. Hiding the
// original first catches a second process that just exits without waking it.
func checkSingleInstance(_ app: NSRunningApplication, _ windowID: Int, _ path: URL) {
    func stop(_ message: String) -> Never {
        _ = app.terminate()
        fail(message)
    }
    func eventually(_ condition: () -> Bool) -> Bool {
        let limit = Date().addingTimeInterval(8)
        while Date() < limit && !app.isTerminated {
            if condition() { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.1))
        }
        return false
    }
    // Test the actual WindowServer state. NSRunningApplication.isHidden
    // can lag in a command-line process without an AppKit event loop.
    func originalOnScreen() -> Bool {
        guard let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                                       kCGNullWindowID) as? [[String: Any]] else {
            stop("Cannot read the list of visible windows")
        }
        return windows.contains {
            ($0[kCGWindowOwnerPID as String] as? Int) == Int(app.processIdentifier)
                && ($0[kCGWindowNumber as String] as? Int) == windowID
        }
    }
    func state(_ label: String) {
        print("[reopen] \(label) PID \(app.processIdentifier) window \(windowID) onScreen=\(originalOnScreen()) hidden=\(app.isHidden) active=\(app.isActive)")
    }
    func hideOriginal(_ label: String) {
        guard !app.isTerminated, originalOnScreen() else { stop("No timer to hide for \(label)") }
        let requested = app.hide()
        state("\(label) hide returned \(requested)")
        func offScreen() -> Bool {
            guard !originalOnScreen() else { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(0.35))
            return !app.isTerminated && !originalOnScreen()
        }
        if !eventually(offScreen) {
            // Some hosted sessions decline hide from a background command.
            // Only address our own verified app and only with existing access.
            let env = ProcessInfo.processInfo.environment
            guard env["GITHUB_REPOSITORY"] == "Lynnov/TomatoBuddy",
                  env["GITHUB_ACTIONS"] == "true", env["RUNNER_ENVIRONMENT"] == "github-hosted",
                  app.bundleIdentifier == "com.tomatobuddy.desktop", !app.isTerminated,
                  AXIsProcessTrusted() else {
                stop("Could not hide the test timer for \(label)")
            }
            let target = AXUIElementCreateApplication(app.processIdentifier)
            let result = AXUIElementSetAttributeValue(target, "AXHidden" as CFString, kCFBooleanTrue)
            state("\(label) AXHidden returned \(result.rawValue)")
            guard eventually(offScreen) else {
                state("\(label) hide timeout")
                stop("Could not take the original timer off screen before \(label)")
            }
        }
        state("\(label) confirmed off screen")
    }

    hideOriginal("Finder")
    let reopen = NSWorkspace.OpenConfiguration()
    reopen.createsNewApplicationInstance = false
    reopen.activates = true
    var reopenedPID: pid_t?
    NSWorkspace.shared.openApplication(at: path, configuration: reopen) { running, error in
        if let error = error { stop("Reopen failed: \(error)") }
        reopenedPID = running?.processIdentifier
    }
    guard eventually({ reopenedPID == app.processIdentifier && originalOnScreen() }) else {
        state("Finder timeout")
        stop("Finder-style reopen did not restore the same timer")
    }

    RunLoop.current.run(until: Date().addingTimeInterval(0.75))
    state("Finder restored")
    hideOriginal("direct launch")
    let second = Process()
    second.executableURL = Bundle(url: path)?.executableURL
    do { try second.run() } catch { stop("Second launch failed: \(error)") }
    guard eventually({ !second.isRunning }) else {
        if second.isRunning { second.terminate() }
        stop("A duplicate timer process kept running")
    }
    guard second.terminationStatus == 0, eventually(originalOnScreen) else {
        state("second process exited with \(second.terminationStatus)")
        stop("The second launch did not wake the original timer")
    }
    state("direct launch restored")
    print("PASS: both launches restored PID \(app.processIdentifier), window \(windowID)")
}

let path = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true).standardizedFileURL
guard let identifier = Bundle(url: path)?.bundleIdentifier else {
    fail("Missing application identifier")
}
guard NSRunningApplication.runningApplications(withBundleIdentifier: identifier).isEmpty else {
    fail("Please quit the existing TomatoBuddy before testing the archive")
}
let options = NSWorkspace.OpenConfiguration()
options.createsNewApplicationInstance = true
options.activates = true
var application: NSRunningApplication?
NSWorkspace.shared.openApplication(at: path, configuration: options) { app, error in
    if let error = error {
        fail("Launch failed: \(error)")
    }
    application = app
}

let deadline = Date().addingTimeInterval(45)
var firstVisible: Date?
var nextCapture = Date()
var windowID = 0
var checkedIsolated = false
while Date() < deadline {
    RunLoop.current.run(until: Date().addingTimeInterval(0.25))
    guard let app = application else { continue }
    guard app.bundleIdentifier == identifier,
          app.bundleURL?.resolvingSymlinksInPath().path == path.resolvingSymlinksInPath().path else {
        fail("The opened application doesn't match the unzipped bundle")
    }
    if app.isTerminated { fail("Application exited during startup") }
    guard app.isFinishedLaunching else { continue }
    let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                              kCGNullWindowID) as? [[String: Any]] ?? []
    guard let window = windows.first(where: { entry in
        guard let pid = entry[kCGWindowOwnerPID as String] as? Int,
              let bounds = entry[kCGWindowBounds as String] as? [String: Any],
              let width = bounds["Width"] as? NSNumber, let height = bounds["Height"] as? NSNumber
        else { return false }
        return pid == Int(app.processIdentifier) && width.intValue >= 300 && height.intValue >= 360
    }) else { firstVisible = nil; continue }
    let currentID = window[kCGWindowNumber as String] as? Int ?? 0
    if firstVisible == nil || currentID != windowID {
        firstVisible = Date()
        windowID = currentID
        checkedIsolated = false
        if !app.isActive { _ = app.activate(options: [.activateAllWindows]) }
        print("Visible timer window for pid \(app.processIdentifier), id \(windowID)")
    }
    if let start = firstVisible, Date().timeIntervalSince(start) >= 8 {
        if ProcessInfo.processInfo.environment["GITHUB_ACTIONS"] == "true",
           windowID > 0 && CGPreflightScreenCaptureAccess() {
            if Date() < nextCapture { continue }
            let bounds = window[kCGWindowBounds as String] as? [String: Any] ?? [:]
            let alpha = (window[kCGWindowAlpha as String] as? NSNumber)?.doubleValue ?? -1
            let layer = (window[kCGWindowLayer as String] as? NSNumber)?.intValue ?? -1
            print("Timer id \(windowID), active=\(app.isActive), hidden=\(app.isHidden), asleep=\(CGDisplayIsAsleep(CGMainDisplayID())), layer=\(layer), alpha=\(alpha), \(bounds)")
            let screenshot = Process()
            screenshot.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
            screenshot.arguments = ["-x", "-o", "-l", String(windowID), "timer.png"]
            do {
                try screenshot.run()
                screenshot.waitUntilExit()
            } catch { fail("Could not capture the runner's timer window") }
            let firstFrame = screenshot.terminationStatus == 0 && hasRenderedCat()
            var rendered = firstFrame
            if !rendered && !checkedIsolated {
                checkedIsolated = true
                if #available(macOS 14.0, *) {
                    rendered = (isolatedCapture(CGWindowID(windowID), app.processIdentifier, composite: false) && hasRenderedCat())
                        || (isolatedCapture(CGWindowID(windowID), app.processIdentifier, composite: true) && hasRenderedCat())
                }
                if !app.isActive { _ = app.activate(options: [.activateAllWindows]) }
            }
            if !rendered {
                if Date().timeIntervalSince(start) > 30 {
                    _ = app.terminate()
                    fail("The timer appeared, but the model area did not contain a rendered cat")
                }
                nextCapture = Date().addingTimeInterval(3)
                continue
            }
            print("PASS: found the dark and ginger coat in the application window")
            // Resample the same window after another second. Preserve both
            // images for visual comparison, including on reduced-motion hosts.
            if firstFrame {
                RunLoop.current.run(until: Date().addingTimeInterval(1.1))
                guard !app.isTerminated,
                      let active = CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(windowID)) as? [[String: Any]],
                      active.contains(where: {
                          ($0[kCGWindowOwnerPID as String] as? Int) == Int(app.processIdentifier)
                           && ($0[kCGWindowNumber as String] as? Int) == windowID
                      }) else { fail("Application window disappeared after first paint") }
                let later = Process()
                later.executableURL = screenshot.executableURL
                later.arguments = ["-x", "-o", "-l", String(windowID), "timer-later.png"]
                do {
                    try later.run()
                    later.waitUntilExit()
                } catch { fail("Second capture failed") }
                guard later.terminationStatus == 0 && hasRenderedCat("timer-later.png") else {
                    _ = app.terminate()
                    fail("The rendered cat did not persist")
                }
                print("PASS: the next sample still contains the rendered cat")
            }
            sampleActions(app, windowID, useKit: !firstFrame)
        } else {
            print("No capture permission or outside CI. Checking window stability only.")
        }
        print("PASS: \(identifier) finished launching. Its main window remained on screen for 8 seconds.")
        checkSingleInstance(app, windowID, path)
        _ = app.terminate()
        exit(0)
    }
}
application?.terminate()
fail("No stable main window appeared in 45 seconds")
