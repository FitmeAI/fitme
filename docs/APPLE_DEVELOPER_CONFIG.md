# iOS app configuration (Xcode)

Needs a Mac with Xcode 16+, CocoaPods, and an Apple Developer Program membership.

```
npm install
npm run build:www          # copies the site into www/
npx cap sync ios           # copies www/ into the app and installs pods (google-cast-sdk)
npx cap open ios
```

In Xcode:
1. **Signing & Capabilities**: pick your team. Bundle ID `ai.fitme.app` (change it in `capacitor.config.json` if needed).
2. Add capabilities: **Background Modes > Audio, AirPlay, and Picture in Picture** (already in Info.plist as
   `UIBackgroundModes=audio`), and **MusicKit** in the App ID on developer.apple.com.
3. Info.plist already has: `NSAppleMusicUsageDescription`, `NSCameraUsageDescription` (AI form check),
   `NSLocalNetworkUsageDescription` and `NSBonjourServices` (Cast discovery), `FitMeCastAppID`.
4. Icons and splash: put a 1024×1024 `icon.png` and a 2732×2732 `splash.png` in `assets/`, run
   `npx @capacitor/assets generate`.
5. Run on a real iPhone. AirPlay, MusicKit and Cast do not work in the Simulator.

Native code: `MainViewController.swift` registers `FitMeMediaPlugin.swift`, which sets the audio session
(`.playback`, mix with others and duck them, AirPlay and Bluetooth A2DP), shows `AVRoutePickerView`, reports route
changes (headphones unplugged) and interruptions (calls, Siri) to the web layer, and wraps native MusicKit and the
Google Cast iOS sender. `AppDelegate.swift` starts `GCKCastContext`.
