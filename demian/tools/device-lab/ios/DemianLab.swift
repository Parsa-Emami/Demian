import Foundation
import Combine
import SwiftUI
import WebKit
import UIKit

@main
struct DemianLabApp: App {
    var body: some Scene {
        WindowGroup { LabView() }
    }
}

private struct GameView: UIViewRepresentable {
    let web: WKWebView

    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

@MainActor
private struct LabView: View {
    @StateObject private var capture = Capture()
    @Environment(\.scenePhase) private var phase
    private let tick = Timer.publish(every: 15, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button(capture.running ? "Stop" : "Record") { capture.toggle() }
                    .disabled(capture.busy)
                    .frame(minHeight: 44)
                Text(capture.message).font(.caption).frame(maxWidth: .infinity)
                if let url = capture.file {
                    ShareLink(item: url) { Text("Export") }
                }
            }.padding(.horizontal)
            GameView(web: capture.web)
        }
        .onReceive(tick) { _ in capture.sample() }
        .onChange(of: phase) { _, value in
            if value != .active { capture.interrupt() }
        }
    }
}

@MainActor
private final class Capture: ObservableObject {
    @Published private(set) var busy = false
    @Published private(set) var running = false
    @Published private(set) var message = "Wait for the menu, then record"
    @Published private(set) var file: URL?

    let web = WKWebView()
    private var samples = [[String: Any]]()
    private var start = ContinuousClock.now
    private var startedAt = ""
    private var browserStart = ""
    private var wasMonitoring = false
    private var interrupted = false

    init() {
        let url = URL(string: "https://parsa-emami.github.io/Demian/?deviceQa=1")!
        web.load(URLRequest(url: url))
    }

    private func thermal() -> String? {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: return "nominal"
        case .fair: return "fair"
        case .serious: return "serious"
        case .critical: return "critical"
        @unknown default: return nil
        }
    }

    func interrupt() {
        if running || busy { interrupted = true }
    }

    func sample() {
        guard running else { return }
        let device = UIDevice.current
        let elapsed = start.duration(to: .now).components
        let ms = elapsed.seconds * 1000 + elapsed.attoseconds / 1_000_000_000_000_000
        if let last = samples.last?["elapsedMs"] as? Int64, ms <= last { return }
        let power: String
        switch device.batteryState {
        case .unplugged: power = "discharging"
        case .charging, .full: power = "external"
        default: power = "unknown"
        }
        var row: [String: Any] = ["elapsedMs": ms, "power": power, "interrupted": interrupted]
        if let status = thermal() { row["thermal"] = status }
        let level = device.batteryLevel
        if level >= 0 && level <= 1 { row["batteryPct"] = (Double(level) * 10000).rounded() / 100 }
        samples.append(row)
        message = "\(elapsed.seconds / 60) min · \(power) · \(row["thermal"] ?? "unknown")"
    }

    func toggle() {
        guard !busy else { return }
        #if targetEnvironment(simulator) || targetEnvironment(macCatalyst)
        message = "Use an iPhone"
        #else
        guard UIDevice.current.userInterfaceIdiom == .phone, !ProcessInfo.processInfo.isiOSAppOnMac else {
            message = "Use an iPhone"
            return
        }
        guard let url = web.url, url.scheme == "https", url.host == "parsa-emami.github.io",
              ["/Demian", "/Demian/"].contains(url.path) else {
            if running { finish(nil) }
            message = "Open Demian Practice"
            return
        }
        busy = true
        if running { endRecording() } else { beginRecording() }
        #endif
    }

    private func beginRecording() {
        samples.removeAll()
        interrupted = false
        wasMonitoring = UIDevice.current.isBatteryMonitoringEnabled
        UIDevice.current.isBatteryMonitoringEnabled = true
        let utc = ISO8601DateFormatter()
        utc.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        startedAt = utc.string(from: Date())
        start = .now
        web.evaluateJavaScript("""
        (() => {
          const qa = window.demianGameApplication?.deviceQa
          if (!qa || qa.session.running) return null
          qa.panel.querySelector('[data-qa-start]').click()
          return qa.session.running ? qa.session.metadata.startedAt : null
        })()
        """) { [weak self] result, _ in
            guard let self else { return }
            self.busy = false
            guard let stamp = result as? String else {
                UIDevice.current.isBatteryMonitoringEnabled = self.wasMonitoring
                self.message = "Wait for the menu. Stop existing QA first."
                return
            }
            self.browserStart = stamp
            self.file = nil
            self.running = true
            self.sample()
        }
    }

    private func endRecording() {
        sample()
        web.evaluateJavaScript("""
        (() => {
          const qa = window.demianGameApplication?.deviceQa
          if (!qa?.session.running) return null
          qa.panel.querySelector('[data-qa-stop]').click()
          const { schemaVersion, evidenceType, physicalPhoneVerified, activeGameplayMs, elapsedMs, markers,
                  markerOverflow, targetSegments, segmentOverflow, firstPlayableFrames, launchOverflow,
                  frameIntervalMs, frameRates, eventToRenderSubmissionMs, metadata } = qa.session.report()
          const settings = Object.fromEntries(['frameRate','quality','finish','motion','hudContrast','hudVisible','worldCharacters','heliaTravel']
              .map(key => [key, metadata.settings?.[key]]).filter(([,value]) => value !== undefined))
          return { schemaVersion, evidenceType, physicalPhoneVerified, activeGameplayMs, elapsedMs,
                   markers: markers.filter(m => ['background', 'foreground', 'settings'].includes(m.label) || m.label.startsWith('viewport:') ||
                                  m.label.startsWith('session:paused:'))
                                   .map(m => ({ label: m.label.startsWith('viewport:') ? 'viewport' : m.label.split(':', 2).join(':') })),
                   targetSegments: targetSegments.map(s => ({ context: s.context.split(':', 2).join(':'), character:
                     ['helia', 'hannaneh', 'mixed'].includes(s.character) ? s.character : null,
                     targetFps: s.targetFps, intervals: s.intervals, activeMs: s.activeMs,
                     ...(metadata.activeRounds === true ? { startOffsetMs: s.startOffsetMs, endOffsetMs: s.endOffsetMs,
                         inputSamples: s.inputSamples } : {}) })),
                   eventToRenderSubmissionMs: { count: eventToRenderSubmissionMs.count },
                   firstPlayableFrames: firstPlayableFrames.map(({ gameId, character }) => ({ gameId,
                     ...(metadata.activeRounds === true ? { character: ['helia', 'hannaneh'].includes(character) ? character : null } : {}) })),
                   markerOverflow, segmentOverflow, launchOverflow,
                   frameIntervalMs, frameRates, metadata: { release: metadata.release, sourceCommit: /^[0-9a-f]{40}$/.test(metadata.sourceCommit) ? metadata.sourceCommit : null, startedAt: metadata.startedAt,
                     ...(metadata.activeRounds === true ? { activeRounds: true } : {}),
                     viewport: metadata.viewport, dpr: metadata.dpr, settings } }
        })()
        """) { [weak self] result, _ in
            self?.finish(result as? [String: Any])
        }
    }

    private func finish(_ qa: [String: Any]?) {
        UIDevice.current.isBatteryMonitoringEnabled = wasMonitoring
        running = false
        busy = false
        guard let qa, let metadata = qa["metadata"] as? [String: Any],
              metadata["startedAt"] as? String == browserStart else {
            message = "QA changed or closed. Repeat the run."
            return
        }
        do {
            let capture: [String: Any] = ["schema": 1, "source": "ios-wkwebview",
                                          "startedAt": startedAt, "samples": samples, "qa": qa]
            let data = try JSONSerialization.data(withJSONObject: capture)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("practice-\(UUID().uuidString).json")
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            file = url
            message = "Export before recording again"
        } catch {
            message = "Could not save this recording"
        }
    }
}
