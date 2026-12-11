import Foundation
import AVFoundation
import AVKit
import MediaPlayer
import MusicKit
import Capacitor
import GoogleCast

/// Native media features the web layer cannot do on iOS:
/// - audio session that mixes with music and survives the silent switch
/// - AirPlay route picker (Apple TV, AirPlay speakers and TVs) and the active route
/// - route changes (Bluetooth headphones unplugged / reconnected) and interruptions (calls, Siri)
/// - Apple Music through native MusicKit (authorization, subscription check, ApplicationMusicPlayer)
@objc(FitMeMediaPlugin)
public class FitMeMediaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FitMeMediaPlugin"
    public let jsName = "FitMeMedia"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configureAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showRoutePicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "currentRoute", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicAuthorize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicCapabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicSearch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicPlayPlaylist", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicControl", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "musicNowPlaying", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "castShowDialog", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "castLoad", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "castControl", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "castState", returnType: CAPPluginReturnPromise),
    ]
    private var picker: AVRoutePickerView?

    override public func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        try? configureSession()
    }

    private func configureSession() throws {
        let s = AVAudioSession.sharedInstance()
        // Playback keeps voice cues audible with the silent switch on; mixWithOthers + duckOthers lets Apple Music
        // or Spotify keep playing and dips them while the coach speaks. AirPlay and Bluetooth A2DP allowed.
        try s.setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers, .duckOthers, .allowAirPlay, .allowBluetoothA2DP])
        try s.setActive(true)
    }

    @objc func configureAudio(_ call: CAPPluginCall) {
        do { try configureSession(); call.resolve() } catch { call.reject(error.localizedDescription) }
    }

    @objc func showRoutePicker(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let view = self.bridge?.viewController?.view else { return call.reject("No view") }
            let p = self.picker ?? AVRoutePickerView(frame: CGRect(x: -100, y: -100, width: 1, height: 1))
            p.prioritizesVideoDevices = call.getBool("video") ?? true
            if p.superview == nil { view.addSubview(p) }
            self.picker = p
            // AVRoutePickerView has no public "open" API; tapping its internal button is the documented-by-usage way.
            for case let b as UIButton in p.subviews { b.sendActions(for: .touchUpInside) }
            call.resolve()
        }
    }

    private func routeInfo() -> [String: Any] {
        let outs = AVAudioSession.sharedInstance().currentRoute.outputs
        return ["outputs": outs.map { ["name": $0.portName, "type": $0.portType.rawValue] },
                "airplay": outs.contains { $0.portType == .airPlay },
                "bluetooth": outs.contains { [.bluetoothA2DP, .bluetoothLE, .bluetoothHFP].contains($0.portType) }]
    }
    @objc func currentRoute(_ call: CAPPluginCall) { call.resolve(routeInfo()) }

    @objc private func routeChanged(_ n: Notification) {
        var info = routeInfo()
        if let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt, let r = AVAudioSession.RouteChangeReason(rawValue: raw) {
            info["reason"] = r == .oldDeviceUnavailable ? "deviceDisconnected" : r == .newDeviceAvailable ? "deviceConnected" : "other"
        }
        notifyListeners("routeChange", data: info)
    }

    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let t = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        var data: [String: Any] = ["state": t == .began ? "began" : "ended"]
        if t == .ended, let o = n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt { data["shouldResume"] = AVAudioSession.InterruptionOptions(rawValue: o).contains(.shouldResume) }
        if t == .ended { try? AVAudioSession.sharedInstance().setActive(true) }
        notifyListeners("interruption", data: data)
    }

    // MARK: Apple Music (native MusicKit). Needs the MusicKit App Service enabled for the App ID.
    @objc func musicAuthorize(_ call: CAPPluginCall) {
        Task { let s = await MusicAuthorization.request(); call.resolve(["status": "\(s)"]) }
    }
    @objc func musicCapabilities(_ call: CAPPluginCall) {
        Task {
            var out: [String: Any] = ["authorization": "\(MusicAuthorization.currentStatus)"]
            if MusicAuthorization.currentStatus == .authorized, let sub = try? await MusicSubscription.current {
                out["canPlayCatalogContent"] = sub.canPlayCatalogContent
                out["canBecomeSubscriber"] = sub.canBecomeSubscriber
            }
            call.resolve(out)
        }
    }
    @objc func musicSearch(_ call: CAPPluginCall) {
        let term = call.getString("term") ?? "workout"
        Task {
            do {
                var req = MusicCatalogSearchRequest(term: term, types: [Playlist.self]); req.limit = 10
                let res = try await req.response()
                call.resolve(["playlists": res.playlists.map { ["id": $0.id.rawValue, "name": $0.name, "by": $0.curatorName ?? "", "art": $0.artwork?.url(width: 120, height: 120)?.absoluteString ?? ""] }])
            } catch { call.reject(error.localizedDescription) }
        }
    }
    @objc func musicPlayPlaylist(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { return call.reject("id required") }
        Task {
            do {
                let r = MusicCatalogResourceRequest<Playlist>(matching: \.id, equalTo: MusicItemID(id))
                guard let pl = try await r.response().items.first else { return call.reject("Playlist not found") }
                let player = ApplicationMusicPlayer.shared
                player.queue = [pl]
                try await player.play()
                call.resolve()
            } catch { call.reject(error.localizedDescription) }
        }
    }
    @objc func musicControl(_ call: CAPPluginCall) {
        let p = ApplicationMusicPlayer.shared
        Task {
            do {
                switch call.getString("action") ?? "" {
                case "pause": p.pause()
                case "resume", "play": try await p.play()
                case "next": try await p.skipToNextEntry()
                case "previous": try await p.skipToPreviousEntry()
                case "seek": p.playbackTime = call.getDouble("seconds") ?? 0
                default: return call.reject("Unknown action")
                }
                call.resolve()
            } catch { call.reject(error.localizedDescription) }
        }
    }
    @objc func musicNowPlaying(_ call: CAPPluginCall) {
        let p = ApplicationMusicPlayer.shared
        var out: [String: Any] = ["playing": p.state.playbackStatus == .playing]
        if let e = p.queue.currentEntry { out["name"] = e.title; out["by"] = e.subtitle ?? ""; out["art"] = e.artwork?.url(width: 200, height: 200)?.absoluteString ?? "" }
        call.resolve(out)
    }

    // MARK: Google Cast (iOS sender). Context is set up in AppDelegate.
    @objc func castShowDialog(_ call: CAPPluginCall) { DispatchQueue.main.async { GCKCastContext.sharedInstance().presentCastDialog(); call.resolve() } }
    @objc func castState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let s = GCKCastContext.sharedInstance().sessionManager.currentCastSession
            call.resolve(["connected": s != nil, "device": s?.device.friendlyName ?? ""])
        }
    }
    @objc func castLoad(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url") ?? "") else { return call.reject("url required") }
        DispatchQueue.main.async {
            guard let client = GCKCastContext.sharedInstance().sessionManager.currentCastSession?.remoteMediaClient else { return call.reject("Not casting") }
            let md = GCKMediaMetadata(metadataType: .generic)
            md.setString(call.getString("title") ?? "FitMe AI", forKey: kGCKMetadataKeyTitle)
            md.setString(call.getString("subtitle") ?? "", forKey: kGCKMetadataKeySubtitle)
            if let img = URL(string: call.getString("image") ?? "") { md.addImage(GCKImage(url: img, width: 720, height: 480)) }
            let b = GCKMediaInformationBuilder(contentURL: url); b.contentType = "video/mp4"; b.streamType = .buffered; b.metadata = md
            b.customData = call.getObject("customData")
            let o = GCKMediaLoadOptions(); o.autoplay = true; o.repeatMode = .single
            client.loadMedia(b.build(), with: o)
            call.resolve()
        }
    }
    @objc func castControl(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let sm = GCKCastContext.sharedInstance().sessionManager
            guard let c = sm.currentCastSession?.remoteMediaClient else { return call.reject("Not casting") }
            switch call.getString("action") ?? "" {
            case "pause": c.pause()
            case "play", "resume": c.play()
            case "stop": sm.endSessionAndStopCasting(true)
            default: return call.reject("Unknown action")
            }
            call.resolve()
        }
    }
}
