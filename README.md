# Roller Coaster Racer for Android

The Roller Coaster Racer maze game as an Android app. The whole game is a single
web page bundled inside the app (`app/src/main/assets/index.html`, with three.js
built in), shown full screen in a WebView. It runs fully offline and keeps best
times on the device.

- Package: `com.rollercoasterracer.game`
- Runs on Android 8.0 (API 26) and newer
- Targets Android 16 (API 36), as Google Play requires for new apps since 31 August 2026

## Build on GitHub (nothing to install)

Upload this project to a GitHub repository. The workflow in
`.github/workflows/build-apk.yml` builds the app automatically; open the **Actions**
tab, click the latest **Build APK** run, and download **roller-coaster-racer-apk**
from the Artifacts section. It's a zip containing `app-debug.apk`.

## Play in a browser

The game is a single web page, so it also runs in any modern browser. It's published at
**https://darthpsykoz.github.io/Roller-coaster-racer/** by `.github/workflows/pages.yml`
whenever the game on `main` changes. Every other branch gets a preview at
`https://darthpsykoz.github.io/Roller-coaster-racer/preview/<branch>/`, updated after each
build. One-time setup: **Settings > Pages > Build and
deployment > Source: GitHub Actions**. You can also just open
`app/src/main/assets/index.html` from disk. Best times are kept per browser.

## Build and run with Android Studio

1. Open Android Studio, choose **Open**, and select this folder.
2. Let Gradle sync (first time it downloads Gradle 8.13 and the Android plugin).
3. Plug in a phone with USB debugging on (or start an emulator) and press **Run**.

## Build from the command line

Needs JDK 17 or newer and the Android SDK (set `ANDROID_HOME`, or create
`local.properties` containing `sdk.dir=/path/to/Android/sdk`).

    ./gradlew assembleDebug          # Windows: gradlew.bat assembleDebug

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`. Install it with

    adb install -r app/build/outputs/apk/debug/app-debug.apk

or copy it to the phone and open it (allow installs from that source when asked).

## Publishing on Google Play

Google Play takes a signed **app bundle** (`.aab`), which the GitHub build makes once the
upload key is in the repository secrets:

1. **Settings > Secrets and variables > Actions > New repository secret**, four times:
   `UPLOAD_KEYSTORE_BASE64` (the key file `upload-key.jks`, base64-encoded),
   `UPLOAD_STORE_PASSWORD`, `UPLOAD_KEY_ALIAS` and `UPLOAD_KEY_PASSWORD`.
2. Push a change (or **Actions > Build APK > Run workflow**). The run's Artifacts then
   include **roller-coaster-racer-play-bundle**, a zip containing `app-release.aab`.
3. Upload `app-release.aab` in the Play Console (keep **Play App Signing** on).

Keep `upload-key.jks` and its password safe and private: every update must be signed with
the same upload key. The version code is the build's run number, so each build can be
uploaded as a newer version.

## Game modes

The main menu has **Maze** (find your way through one-way loops; 15 levels plus random
mazes), **Coin Run** (an endless ride: collect coins to speed up, jump and lean past
obstacles, pick the open branch at splits) and **Customize** (coaster size and colour,
rider boy/girl and clothes colour).

## Controls on a phone

- The pod speeds up on its own. Hold **Brake** to slow down.
- Tap **◀ Lean** or **Lean ▶** to take the left or right branch at the next switch
  (the blue hoop marks the next switch, the glowing blue path shows where you'll go, and a label says which way). Each
  tap moves one step (left, straight, right): from right, ◀ goes straight and ◀ again goes left. The choice stays
  for every switch until you change it; tapping the label also goes straight.
- Coin Run: hold **◀ Lean** / **Lean ▶** to lean (the last lean picks the branch at the
  next split) and tap **Jump** to jump.
- Tap the minimap for the full map. The back gesture closes the map, then returns to the
  level list, and only leaves the app from the level list.

## Updating the game

The app shows whatever is in `app/src/main/assets/index.html`. To ship a new version of
the game, replace that file with the new standalone HTML (the one with three.js inlined)
and rebuild. Nothing else needs to change.

## Notes

- No internet permission is requested. The page's Google Fonts link simply fails offline
  and the game falls back to the phone's system font.
- Light and dark mode follow the phone's setting.
- The screen stays on while the app is open.
