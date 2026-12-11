# Android app configuration

Needs Android Studio (Ladybug or newer) and JDK 17+.

```
npm install
npm run build:www
npx cap sync android
npx cap open android
```

* Package `ai.fitme.app`. Change in `capacitor.config.json` and `android/app/build.gradle` if needed.
* Permissions in `AndroidManifest.xml`: Internet, network state, camera (AI form check), wake lock.
* Google Cast: `play-services-cast-framework` and `mediarouter` are in `app/build.gradle`;
  `CastOptionsProvider.java` is registered in the manifest; custom receiver ID in `res/values/strings.xml`.
* `FitMeMediaPlugin.java`: audio focus with ducking (calls and other apps pause the workout), Bluetooth and wired
  output connect/disconnect events, Cast route chooser, load, play, pause, stop.
* Icons and splash: `npx @capacitor/assets generate` (same `assets/` folder as iOS).
* Release: Build > Generate Signed Bundle. Register the SHA-1 with Spotify if you add the App Remote SDK.
