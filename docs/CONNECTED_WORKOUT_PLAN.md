# FitMe AI connected workout system: audit and implementation plan

Backup of the code before this work: branch `backup/pre-connected-workouts`.

## 1. Audit of the existing app (what was already there)

| Area | Where | Notes |
|---|---|---|
| App shell | `index.html`, `js/app.js` (about 2,000 lines, one block-scoped SPA) | No build step. GitHub Pages serves the repo root. Cache busting with `?v=N` on script tags. |
| Routing | `go(tab)`, `render()`, `V = {...}[tab]`, `after[tab]` hooks, hash routing | Tabs: Today, Workouts, My plan, Food, Live, Coach. Light theme only on Workouts screens. |
| Workout player | `openPlayer`, `plStep`, `plFinish` in `js/app.js` | Already used end timestamps (`PL.end`) rather than counting ticks. Steps: `time`, `rest`, `reps`. Logged to `S.logs.workouts`. |
| Exercise pages | `showEx(id)` | Steps, cues, mistakes, AI form check button. |
| Exercise data | `js/data.js` (`E(...)` records, warm-up, cool-down, yoga, flows, classes) | 68 strength/cardio exercises plus yoga poses and classes. |
| Demonstrations | `js/figs.js`, `js/anim.js` | Animated line figures. A 3D coach exists in `src/human3d.js` but is switched off (`NO3D`). |
| AI form check | `js/pose.js`, `mp/` (MediaPipe) | Runs on device; reached from Today, exercise pages and the player. |
| Auth and storage | `js/backend.js`, `vendor/supabase.js`, `js/config.js` | Quick mode (guest, localStorage) until Supabase is set up; Supabase `docs` table with RLS otherwise. |
| Database | `supabase/migrations/0001_fitme_schema.sql` | `admins`, `profiles`, `docs`, `is_admin()`, RLS on all. |
| Edge Functions | `supabase/functions/coach` | Claude proxy, secret `ANTHROPIC_API_KEY`. |
| PWA | `manifest.webmanifest`, icons | Installable; no service worker. |
| Dependencies | Supabase JS (vendored), MediaPipe (vendored), three.js (bundled, unused) | No npm build for the site. |

## 2. What was added

| Feature | Files |
|---|---|
| Real-trainer video library (33 licensed Pexels clips, 8 s loops, 720p and 480p, posters) | `data/video_sources.txt`, `.github/workflows/videos.yml`, `video/`, `scripts/video-catalog.mjs`, `data/videos.json` |
| Central media state manager, capability detection, video helpers | `js/media.js` (`window.FMMedia`, `FMMedia.snapshot()`) |
| Player upgrade: trainer video stage, Restart, Full screen, Captions (WebVTT from the steps), Quality (Auto/720p/480p), progress, done counter, time left of total, rest preview of the next move, saved state and Resume banner, wake lock, lock-screen controls, pause on interruption | `js/app.js` (`plStage`, `plMediaBar`, `plAfter`, `plSave`, `plRestoreOffer`), `css/app.css` |
| Exercise pages and workout detail thumbnails use the trainer clips | `exStage`, `wkThumb` |
| Music providers with one interface (`connect, disconnect, authenticate, search, getPlaylists, getCurrentTrack, play, pause, resume, next, previous, seek, setVolume, getPlaybackState, getCapabilities`) | `js/media.js`: `apple`, `spotify`, `youtube` adapters |
| Music panel: providers and status, 7 categories, search, playlists with artwork, now playing, transport, volume, mute, mini-player in the workout player, disconnect, preference sync | `openMusic`, `musicMini`, `musicPrefSync` |
| Device panel: Chromecast/Google TV, AirPlay, Remote Playback, Bluetooth guidance, TV browser | `openDevices`, Cast sender in `js/media.js` |
| Branded Cast receiver | `receiver.html` |
| Supabase tables with RLS and indexes | `supabase/migrations/0002_connected_workouts.sql` |
| Apple Music developer token function | `supabase/functions/apple-music-token` |
| Capacitor iOS and Android apps | `package.json`, `capacitor.config.json`, `scripts/build-www.mjs`, `ios/`, `android/` |
| Native plugin: audio session, AirPlay route picker, route and interruption events, native MusicKit (iOS), audio focus and Bluetooth events (Android), Google Cast senders (both) | `ios/App/App/FitMeMediaPlugin.swift`, `android/.../FitMeMediaPlugin.java`, `CastOptionsProvider.java` |

## 3. Design rules followed

* The existing timer model was kept (timestamps), not replaced. One interval per step, cleared on every transition.
* Music and the workout have separate lifecycles. A video change never calls any music method.
* Spotify is a remote control for the person's Spotify app or speaker. Its audio is never combined with FitMe video.
* Unavailable features are disabled with the reason shown, never simulated.
* No secrets in front-end code. Apple's private key lives in an Edge Function secret. Spotify uses PKCE.
* GitHub Pages keeps working: the site has no build step; Capacitor copies the site into `www/` for the apps.
