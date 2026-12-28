import AppKit
import CoreGraphics
import Foundation

// Exercise the same Launch Services path as opening the unzipped app in Finder.
// No synthetic clicks or Accessibility permissions are needed to see our window.
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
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
        if windowID > 0 && CGPreflightScreenCaptureAccess() {
            let screenshot = Process()
            screenshot.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
            screenshot.arguments = ["-x", "-o", "-l", String(windowID), "timer.png"]
            do {
                try screenshot.run()
                screenshot.waitUntilExit()
            } catch { print("Optional screenshot unavailable") }
        }
        print("PASS: \(identifier) finished launching. Its main window remained on screen for 8 seconds.")
        _ = app.terminate()
        exit(0)
    }
}
application?.terminate()
fail("No stable main window appeared in 45 seconds")
