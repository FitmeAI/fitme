# Spotify setup

## What FitMe does with Spotify
FitMe is a **remote control for Spotify Connect**: you sign in with Spotify (Authorization Code with PKCE, no client
secret), pick a playlist, and it plays in your Spotify app, computer or speaker. FitMe shows the track, artwork,
play, pause, next, previous, seek and volume. Spotify audio is **never** played inside FitMe or mixed with FitMe
workout videos, because Spotify's Developer Policy forbids synchronising its recordings with visual media.
Controlling playback needs Spotify **Premium**; FitMe checks `product` from `/v1/me` and disables controls otherwise.

The Web Playback SDK (playing Spotify inside the page) is intentionally not used: it would put Spotify audio in the
same screen as the workout videos, which needs written approval from Spotify.

## Steps
1. developer.spotify.com > Dashboard > Create app. APIs: **Web API**.
2. Redirect URIs (exactly):
   * `https://fitmeai.github.io/fitme/`
   * `http://127.0.0.1:8080/` for local testing
   * `https://localhost/` (Android app) and `capacitor://localhost/` (iOS app)
3. Copy the **Client ID** (public) into `js/config.js` > `media.spotifyClientId`. Never use the client secret.
4. New apps start in **Development mode** (up to 25 named users). Add testers under *User Management*. For public
   launch apply for **Extended Quota Mode**; Spotify reviews commercial use.

## Native apps
The Spotify iOS SDK and Android App Remote SDK are downloaded from Spotify's GitHub releases and need the app's
bundle ID / package name and signing fingerprint registered in the dashboard. They also only control the Spotify
app (App Remote). Until they are added, the native apps use the same PKCE web flow and Spotify Connect control, and
the "Open Spotify" hand-off.

## Tokens
The PKCE access and refresh tokens stay on the device (localStorage, or Capacitor Preferences in the apps).
`user_music_connections.encrypted_refresh_token` exists for a later server-side refresh, but clients cannot read or
write that column.
