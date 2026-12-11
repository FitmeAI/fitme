# Testing report (11 December 2026)

Environment: headless Chromium 158 (Playwright) at a 390×844 phone size, serving the repo locally; PostgreSQL 16
with a Supabase-style `auth` stub. No physical phones, TVs, Apple TV, Chromecast or Bluetooth devices were available,
and no Apple, Spotify or Cast credentials exist yet. Anything that needs those is marked **Not tested** with the reason.

| # | Area | Result | How it was checked |
|---|---|---|---|
| 1 | Existing authentication (guest / quick mode) | Pass | App loads signed in as guest; all six tabs render. SMS/Supabase login unchanged (Supabase not set up yet). |
| 2 | Existing workout plans | Pass | My plan > Start opens the player. Yoga steps without a clip fall back to the animated figure. |
| 3 | Exercise video playback | Pass | Player and exercise page: `<video>` reaches readyState 4, plays muted and looped, 720p chosen by Auto. Missing file swaps to the figure. |
| 4 | Exercise transitions | Pass | Skip through 4 steps: video changes per move, rest shows "Up next" preview of the next clip. |
| 5 | Workout timers | Pass | Timer uses end timestamps; one interval per step, cleared on each change; Restart resets time and video. |
| 6 | Rest timers | Pass | Rest steps count down, +15 s and Skip rest work. |
| 7 | AI form check | Pass (route) | Form tab renders; buttons from exercise page and player still route there. Camera not available headless. |
| 8 | Apple Music connection | Not tested | Needs Apple Developer MusicKit key and token function. Card shows "Not set up yet" and is disabled. |
| 9 | Apple Music playback | Not tested | Same as above; needs a subscriber account on a real device or browser. |
| 10 | Spotify authentication | Not tested | Needs a Spotify Client ID. PKCE code reviewed against Spotify's documented flow. Card disabled until configured. |
| 11 | Spotify playback eligibility | Not tested | Premium check (`/v1/me` product) implemented; needs an account. |
| 12 | YouTube Music hand-off | Pass | Link opens `music.youtube.com/search?q=…` in a new tab. |
| 13 | YouTube embedded player | Not tested here | Container blocks youtube.com. Uses the official IFrame API; test in a normal browser. |
| 14 | AirPlay | Not tested | Needs Safari or the iOS app with an AirPlay receiver. Button hidden where unsupported (verified in Chromium). |
| 15 | Apple TV | Not tested | Same as 14. |
| 16 | Bluetooth routing | Not tested | Needs a device. Web shows guidance only; native route events implemented. |
| 17 | Chromecast | Not tested | Needs Chrome with a Cast device; SDK is blocked in this container. Shown as unavailable in headless Chromium. |
| 18 | Google TV | Not tested | Same as 17. |
| 19 | Smart TV compatibility | Not tested | No universal claim is made; TV browser option is described as "may not play video well". |
| 20 | Background / foreground | Partly | State saved on every step; reload shows "Resume your workout?" and resumes at the same step with time left. Native background audio not tested. |
| 21 | Music interruptions | Not tested | Native interruption events pause the workout timer; needs a device. |
| 22 | Network disconnection | Partly | Missing video falls back to the figure (simulated with a failed request). |
| 23 | Supabase RLS | Pass | Local Postgres: own media preferences visible (1), other user sees 0, writing another user's row is refused, `encrypted_refresh_token` cannot be read by clients, non-admins cannot edit `exercise_videos`, 33 seeded videos readable. Found and fixed a leak where a column-only revoke left the token readable. |
| 24 | Mobile Safari | Not tested | No Safari engine here. |
| 25 | Android Chrome | Not tested | Emulated phone viewport in Chromium only. |
| 26 | Native iOS | Not tested | Project generated with Capacitor 7; Swift not compiled (needs a Mac with Xcode). |
| 27 | Native Android | Not tested | Project generated; not compiled (no Android SDK in this environment). |

No JavaScript errors from the new code during the runs. One existing error appears only with the test profile
used here (meal pool reading a missing field), unrelated to this work.
