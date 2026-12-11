# Deployment

## Website (GitHub Pages) — unchanged
Push to `main`. Pages serves the repo root. Bump `?v=N` on the script and CSS tags in `index.html` when JS or CSS
changes. The `node_modules/` and `www/` folders are git-ignored; `ios/` and `android/` are ignored by Pages users.

## Videos
Edit `data/video_sources.txt` and push; the **Build exercise videos** workflow commits the files. Then
`node scripts/video-catalog.mjs` and push `data/videos.json`.

## Supabase
```
supabase link --project-ref sgteufsmklryflyulgrn
supabase db push                                  # applies 0001 and 0002
node scripts/video-catalog.mjs --sql | supabase db execute   # optional exercise_videos seed
supabase functions deploy coach apple-music-token --no-verify-jwt
supabase secrets set ...                          # see .env.example
```

## Apps
* Development build: `npm run build:www:dev && npx cap sync` (sets `FITME_ENV=development` in config).
* Production build: `npm run build:www && npx cap sync`, then archive in Xcode / build a signed bundle in Android
  Studio. See `APPLE_DEVELOPER_CONFIG.md` and `ANDROID_CONFIG.md`.

## Remaining external configuration (cannot be done from the repository)
| Item | Who | Cost |
|---|---|---|
| Apple Developer Program, MusicKit key, App ID with MusicKit, App Store listing | Apple account owner | US$99/yr |
| Spotify app Client ID, redirect URIs, Extended Quota review for public launch | Spotify developer account | free |
| Google Cast custom receiver registration and test device serials | Google account | US$5 once |
| Supabase: apply migrations, deploy functions, set secrets | Supabase project owner | free tier |
| `PEXELS_API_KEY` repo secret (optional, for creator names) | GitHub repo admin | free |
| Builds and real-device tests (Mac with Xcode, Android Studio, iPhone, Android phone, Apple TV, Chromecast) | developer | — |
