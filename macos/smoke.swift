// Only run in the isolated macOS CI session. Check our own window geometry,
// never capture the screen, grant TCC access or connect to another device.
import AppKit
import CoreGraphics
import Foundation

func testLaunch(_ binary: String) throws {
    let app = Process()
    app.executableURL = URL(fileURLWithPath: binary)
    app.standardOutput = FileHandle.nullDevice
    app.standardError = FileHandle.nullDevice
    try app.run()
    defer {
        if app.isRunning {
            app.terminate()
        }
    }

    let deadline = Date().addingTimeInterval(45)
    var visibleSince: Date?
    while app.isRunning && Date() < deadline {
        let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
            as? [[String: Any]] ?? []
        let visible = windows.contains { window in
            guard (window[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == app.processIdentifier,
                  let rect = window[kCGWindowBounds as String] as? [String: NSNumber] else { return false }
            return (rect["Width"]?.intValue ?? 0) >= 600 && (rect["Height"]?.intValue ?? 0) >= 360
        }
        if visible {
            if let since = visibleSince, Date().timeIntervalSince(since) >= 3 {
                print("YoriDesk displayed its desktop window on Apple Silicon.")
                return
            }
            if visibleSince == nil { visibleSince = Date() }
        } else {
            visibleSince = nil
        }
        Thread.sleep(forTimeInterval: 0.5)
    }
    let message = app.isRunning ? "Window did not appear" : "Exited with status \(app.terminationStatus)"
    throw NSError(domain: "YoriDeskLaunch", code: 1,
                  userInfo: [NSLocalizedDescriptionKey: message])
}

do {
    try testLaunch(CommandLine.arguments[1])
} catch {
    fputs("Mac UI smoke test failed: \(error.localizedDescription)\n", stderr)
    exit(1)
}
