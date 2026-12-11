# Known limitations

* **Trainer videos** are licensed Pexels clips from many different people, settings and angles, not one consistent
  FitMe trainer, and mostly a single camera view. 49 of 68 exercises and most yoga poses have no clip yet and still
  show the animated figure. Clips are 7 to 30 seconds (as long as the source allows), looped seamlessly, without audio.
* **Apple Music** needs an Apple Developer membership, a MusicKit key and the token function deployed. Full songs
  need the person's Apple Music subscription. Android native MusicKit needs Apple's SDK added by hand.
* **Spotify** works as a remote for the Spotify app or a Spotify Connect speaker only, needs Premium for control, and
  is limited to 25 test users until Spotify approves Extended Quota Mode. Spotify audio is never played over FitMe
  videos. The native Spotify SDKs are not bundled.
* **YouTube Music** has no public playback API. FitMe can only open YouTube Music, or play an embeddable YouTube
  video in YouTube's own player.
* **Chromecast and Google TV** from the website need Chrome (not Safari or Firefox). The custom FitMe receiver needs
  registration (US$5); until then Google's Default Media Receiver shows the clip without FitMe branding.
* **AirPlay** from the website needs Safari. A web page cannot list or connect Bluetooth devices; pairing is done in
  system settings.
* **Smart TVs** are supported only through AirPlay, Google Cast, or a TV's own browser where it plays MP4 video.
* **Native apps** were generated and the native code written, but they have not been compiled or run. They need a
  Mac with Xcode, Android Studio, signing, and testing on real devices.
* **Video streaming** uses progressive MP4 at 720p and 480p (clips up to 30 seconds), not HLS/DASH, because adaptive
  streaming adds nothing for clips this short. The quality menu switches between the two files.
* **Resume after interruption** keeps the step and time left for up to 6 hours on the same device.
* **Music preferences** sync to Supabase only after Supabase sign-in is set up; in quick mode they stay on the device.
