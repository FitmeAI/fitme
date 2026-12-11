# YouTube and YouTube Music

YouTube Music has **no public API** for third-party apps to sign in, search, or control playback. FitMe therefore:

1. **Opens YouTube Music** with an official link (`https://music.youtube.com/search?q=...`) for the chosen category
   or search. On phones this opens the YouTube Music app if it is installed.
2. **Plays an embeddable YouTube video or playlist** that the person pastes, in YouTube's official IFrame player
   (`https://www.youtube.com/iframe_api`), with YouTube's own branding and controls. Play, pause, next, previous,
   seek and volume use the documented player API. Videos whose owners block embedding show YouTube's message
   (errors 101/150) and FitMe explains it.

FitMe labels the embed as "a YouTube video, not YouTube Music", never extracts audio, never downloads anything, and
never hides the player. These limits are shown in the music panel.
