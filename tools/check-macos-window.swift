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
func isolatedCapture(_ id: CGWindowID, _ pid: pid_t, composite: Bool) -> Bool {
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
        try png.write(to: URL(fileURLWithPath: "timer.png"), options: .atomic)
        print("Checking ScreenCaptureKit timer image, composite=\(composite)")
        return hasRenderedCat()
    } catch { return false }
}

// Optional integration check for an isolated CI host with existing access.
// No permission prompts or preference changes. Only our newly launched
// application's accessibility tree and its original window are eligible.
func sampleActions(_ app: NSRunningApplication, _ windowID: Int) {
    let env = ProcessInfo.processInfo.environment
    guard env["GITHUB_ACTIONS"] == "true", env["DIGEST"]?.count == 64,
          app.bundleIdentifier == "com.tomatobuddy.desktop" else { return }
    print("[native actions] reduce motion: \(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)")
    guard AXIsProcessTrusted() else {
        print("[native actions] No existing Accessibility access. Skipping button test.")
        return
    }
    let pid = app.processIdentifier
    let root = AXUIElementCreateApplication(pid)
    func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
        var value: CFTypeRef?
        let status = AXUIElementCopyAttributeValue(element, key as CFString, &value)
        return status == .success ? value : nil
    }
    func press(_ label: String) -> Bool {
        var queue = [root], next = 0
        while next < queue.count && next < 180 {
            let element = queue[next]
            next += 1
            if (attribute(element, "AXRole") as? String) == "AXButton" {
                let names = ["AXTitle", "AXDescription"].compactMap { attribute(element,$0) as? String }
                if names.contains(label) {
                    var owner: pid_t = 0
                    guard !app.isTerminated, AXUIElementGetPid(element, &owner) == .success, owner == pid else { return false }
                    return AXUIElementPerformAction(element, "AXPress" as CFString) == .success
                }
            }
            if let children = attribute(element, "AXChildren") as? [AXUIElement] {
                queue.append(contentsOf: children.prefix(180))
            }
        }
        return false
    }
    for (label, name) in [("动作","gallery"),("举双爪","both"),("打盹","sleep")] {
        guard press(label) else { print("[native actions] Unavailable: \(name)"); return }
        RunLoop.current.run(until: Date().addingTimeInterval(1.2))
        guard !app.isTerminated,
              let windows = CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(windowID)) as? [[String:Any]],
              windows.contains(where: { ($0[kCGWindowOwnerPID as String] as? Int) == Int(pid) }) else { return }
        let tool = Process()
        tool.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        tool.arguments = ["-x","-o","-l",String(windowID),"native-\(name).png"]
        do { try tool.run(); tool.waitUntilExit() } catch { return }
        if tool.terminationStatus != 0 { return }
        print("[native actions] Captured \(name)")
    }
}

let path = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true).standardizedFileURL
guard let identifier = Bundle(url: path)?.bundleIdentifier else {
    fail("Missing application identifier")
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
                    rendered = isolatedCapture(CGWindowID(windowID), app.processIdentifier, composite: false)
                        || isolatedCapture(CGWindowID(windowID), app.processIdentifier, composite: true)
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
                sampleActions(app, windowID)
            }
        } else {
            print("No capture permission or outside CI. Checking window stability only.")
        }
        print("PASS: \(identifier) finished launching. Its main window remained on screen for 8 seconds.")
        _ = app.terminate()
        exit(0)
    }
}
application?.terminate()
fail("No stable main window appeared in 45 seconds")
