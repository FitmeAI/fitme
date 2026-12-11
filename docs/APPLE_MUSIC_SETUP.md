# Apple Music setup

FitMe uses MusicKit on the Web in the browser and native MusicKit in the iOS app. Both need an Apple Developer
Program membership (US$99 a year) and the person needs an Apple Music subscription for full songs.

## 1. Create the MusicKit key (Apple Developer account)
1. Sign in at developer.apple.com > Certificates, Identifiers & Profiles.
2. **Identifiers** > add a **Media ID** (for example `media.ai.fitme.app`), enable MusicKit.
3. **Keys** > add a key, tick **Media Services (MusicKit, ShazamKit, Apple Music Feed)**, pick the Media ID.
4. Download the `.p8` file once. Note the **Key ID** and your **Team ID**.

## 2. Store the key in Supabase (never in the app)
```
supabase secrets set APPLE_TEAM_ID=XXXXXXXXXX APPLE_MUSICKIT_KEY_ID=YYYYYYYYYY \
  APPLE_MUSICKIT_PRIVATE_KEY="$(cat AuthKey_YYYYYYYYYY.p8)" \
  ALLOWED_ORIGINS=https://fitmeai.github.io,capacitor://localhost,https://localhost
supabase functions deploy apple-music-token --no-verify-jwt
```
The function signs a 12-hour ES256 developer token, caches it, and only answers the listed origins.

## 3. Turn it on in the app
In `js/config.js` set `media.appleMusicTokenUrl` to
`https://sgteufsmklryflyulgrn.supabase.co/functions/v1/apple-music-token`, bump `?v=` in `index.html`, push.
The Apple Music card in the music panel then becomes active: Connect, search, your library playlists, play, pause,
next, previous, seek, volume, and lowering music while the coach speaks.

## 4. iOS app (native MusicKit)
* In the App ID `ai.fitme.app`, enable **MusicKit** under App Services.
* `NSAppleMusicUsageDescription` is already in `Info.plist`.
* Native methods are in `FitMeMediaPlugin.swift`: `musicAuthorize`, `musicCapabilities` (subscription check),
  `musicSearch`, `musicPlayPlaylist`, `musicControl`, `musicNowPlaying`. Audio follows the system route, so AirPlay
  and Bluetooth work.

## 5. Android
Apple's MusicKit for Android SDK is downloaded from the Apple Developer site (it is not on Maven). Add the AARs to
`android/app/libs`, then wire them to `FitMeMediaPlugin.java` following Apple's sample. Until then, the Android app
uses MusicKit on the Web inside the WebView, which supports authorization and playback where Apple allows it.
