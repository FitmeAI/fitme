# FitMe AI Coach

FitMe is a personal fitness coaching web app: mobile-number (SMS code) login, a health and goal quiz with BMI and calorie targets, personalised gym, home, yoga and cardio plans, advanced per-muscle programs, a guided workout player, AI camera form check (on-device pose tracking), meal plans, wearable data import (Apple Health, Fitbit, WHOOP, Garmin, Oura, Zepp, Samsung), live coaching with booking and chat, and an AI coach.

## Structure
- `index.html`, `css/`, `js/` – the app (no build step; plain HTML, CSS and JavaScript)
- `js/config.js` – Supabase project URL and publishable key
- `js/backend.js` – SMS login and the Supabase data layer
- `mp/` – MediaPipe pose model and runtime (on-device form check)
- `supabase/migrations/` – database tables and row-level security
- `supabase/functions/coach/` – optional AI coach Edge Function (needs `ANTHROPIC_API_KEY` secret)

## Setup
1. Apply `supabase/migrations/0001_fitme_schema.sql` to your Supabase project.
2. In Supabase: Authentication → Sign In / Providers → Phone: enable it and add your SMS provider (Twilio, MessageBird, Vonage or TextLocal).
3. Put your project URL and publishable key in `js/config.js`.
4. Host the folder (GitHub Pages: Settings → Pages → Deploy from branch `main`, root).
5. The first person to log in becomes the coach admin.

## Connected workout system (December 2026)
Real-trainer exercise videos, music (Apple Music, Spotify, YouTube Music), TV casting and AirPlay, and iOS/Android
apps with Capacitor. Start with [docs/CONNECTED_WORKOUT_PLAN.md](docs/CONNECTED_WORKOUT_PLAN.md). Setup guides:
[Apple Music](docs/APPLE_MUSIC_SETUP.md), [Spotify](docs/SPOTIFY_SETUP.md), [YouTube](docs/YOUTUBE_INTEGRATION.md),
[Google Cast](docs/GOOGLE_CAST_SETUP.md), [iOS](docs/APPLE_DEVELOPER_CONFIG.md), [Android](docs/ANDROID_CONFIG.md),
[Deployment](docs/DEPLOYMENT.md), [Video library](docs/VIDEO_LIBRARY.md), [Testing report](docs/TESTING_REPORT.md),
[Known limitations](docs/KNOWN_LIMITATIONS.md). Environment template: `.env.example`.
