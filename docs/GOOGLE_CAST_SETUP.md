# Google Cast (Chromecast, Google TV, TVs with Chromecast built in)

## Works today without registration
The web sender (Chrome on Android, Windows, macOS, ChromeOS) and both native senders use Google's **Default Media
Receiver**. Casting sends the current trainer clip (public MP4 on GitHub Pages) with its title and poster, looping.
The timer and controls stay on the phone, and each exercise change loads the next clip on the TV.

## FitMe branded receiver
`receiver.html` is a CAF Web Receiver that shows the exercise title, workout progress (step X of Y) and the FitMe
mark, and supports play, pause and stop from the phone or TV remote. To use it:
1. Pay the one-time US$5 fee at the Google Cast SDK Developer Console.
2. Add a **Custom Receiver** with URL `https://fitmeai.github.io/fitme/receiver.html`.
3. Register your Chromecast's serial number for testing (unpublished receivers only run on registered devices).
4. Put the Application ID in `js/config.js` (`media.castAppId`), in `ios/App/App/Info.plist` (`FitMeCastAppID`, and
   add `_<APPID>._googlecast._tcp` to `NSBonjourServices`), and in `android/app/src/main/res/values/strings.xml`
   (`fitme_cast_app_id`).
5. Publish the receiver when ready.

FitMe never sends third-party music to the receiver. Music keeps playing from its own service.
