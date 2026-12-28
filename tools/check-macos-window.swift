import AppKit
import CoreGraphics
import Foundation

// Exercise the same Launch Services path as opening the unzipped app in Finder.
// No synthetic clicks or Accessibility permissions are needed to see our window.
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

// Sample the model area of the runner's fresh timer window. A completely
// empty stage and the old low-colour pixel sprite both pass a launch-only test.
func hasRenderedCat() -> Bool {
    guard let data = try? Data(contentsOf: URL(fileURLWithPath: "timer.png")),
          let image = NSBitmapImageRep(data: data) else { return false }
    let w = image.pixelsWide, h = image.pixelsHigh
    let step = max(1, w / 170)
    for flip in [false, true] {
        var dark = 0, golden = 0, samples = 0
        var colours = Set<Int>()
        for j in stride(from: h*185/1000, to: h*469/1000, by: step) {
            let y = flip ? h-1-j : j
            for x in stride(from: w*325/1000, to: w*675/1000, by: step) {
                guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
                let r = Int(c.redComponent * 255)
                let g = Int(c.greenComponent * 255)
                let b = Int(c.blueComponent * 255)
                if r < 143 && g < 123 && b < 117 { dark += 1 }
                if r > 157 && r-g > 36 && g-b > 26 && b < 174 { golden += 1 }
                colours.insert(r * 65536 + g * 256 + b)
                samples += 1
            }
        }
        print("Timer model region: \(samples) samples, \(dark) dark, \(golden) ginger, \(colours.count) colours")
        if samples > 500 && dark * 20 > samples && golden * 20 > samples && colours.count * 6 > samples {
            return true
        }
    }
    return false
}

let path = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true).standardizedFileURL
guard let identifier = Bundle(url: path)?.bundleIdentifier else {
    fail("Missing application identifier")
}
let options = NSWorkspace.OpenConfiguration()
options.createsNewApplicationInstance = true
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
    if firstVisible == nil {
        firstVisible = Date()
        windowID = window[kCGWindowNumber as String] as? Int ?? 0
        print("Visible timer window for pid \(app.processIdentifier), id \(windowID)")
    }
    if let start = firstVisible, Date().timeIntervalSince(start) >= 8 {
        if ProcessInfo.processInfo.environment["GITHUB_ACTIONS"] == "true",
           windowID > 0 && CGPreflightScreenCaptureAccess() {
            if Date() < nextCapture { continue }
            let screenshot = Process()
            screenshot.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
            screenshot.arguments = ["-x", "-o", "-l", String(windowID), "timer.png"]
            do {
                try screenshot.run()
                screenshot.waitUntilExit()
            } catch { fail("Could not capture the runner's timer window") }
            if screenshot.terminationStatus != 0 || !hasRenderedCat() {
                if Date().timeIntervalSince(start) > 30 {
                    _ = app.terminate()
                    fail("The timer appeared, but the model area did not contain a rendered cat")
                }
                nextCapture = Date().addingTimeInterval(3)
                continue
            }
            print("PASS: found the dark and ginger coat in the application window")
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
