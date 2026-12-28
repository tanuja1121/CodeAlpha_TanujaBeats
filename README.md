# TANUJA BEATS

A responsive music player built with plain HTML, CSS, and JavaScript for the CodeAlpha Frontend Development internship.

## How to run

1. Extract the ZIP file completely.
2. Open `index.html` in a modern browser to play the included tracks.
3. For the full web app and service worker experience, open the project in VS Code and use Live Server, or run `python -m http.server 8000` in the project directory and visit `http://localhost:8000`.
4. Deploy the project directory to an HTTPS static host (GitHub Pages, Netlify, Vercel). The web player can be installed as a PWA on browsers that support installation after the first successful online load.

## Features

- HTML/CSS player interface and responsive layout.
- JavaScript audio controls: play, pause, next, previous, and playlist selection.
- Current track title, artist, duration, and playback position.
- Seekable progress bar, volume slider and mute/unmute.
- Playlist search, favorite tracks, autoplay, shuffle, and repeat all/one.
- Add personal audio files with the Add songs button. Files are kept locally in IndexedDB when supported and when storage is available; no audio is uploaded to a server. A local file's display title and artist are inferred from its filename (for example, `Artist - Song.mp3`).
- Light/dark theme, visualizer (frequency analysis on HTTP/HTTPS; a visual animation fallback on local files), and saved preferences.
- Keyboard shortcuts: Space toggles play/pause, Left/Right seeks five seconds, M toggles mute. Native keyboard controls remain available when focused on buttons or sliders.
- Offline PWA cache includes all demo audio and images. Browser autoplay policy requires a user-initiated first playback.

## Android version

The optional `TANUJA_BEATS.apk` is a debug-signed Android build of this same HTML/CSS/JS project, with a native audio file picker. It requires Android 6.0 or above and a recent Android System WebView. Install through your phone's package installer after permitting installation from the file source if required. No device-level install test was performed. The APK is for local testing, not a Play Store release. Local-file storage and audio format support vary with Android WebView/browser capabilities.

The Android wrapper source is in `android/`. To build with the Android SDK, set `ANDROID_HOME` and use `bash android/build-apk.sh`; it expects platform and build tools 35. Android Studio can also open the Gradle project in that folder.

## Files

- `index.html`: interface and controls
- `style.css`: desktop and mobile styling
- `script.js`: audio control, playlist, filtering, storage, and visualizer
- `manifest.json`, `sw.js`: installable/offline PWA
- `assets/`: bundled demo tracks, cover images, and icons
- `android/`: optional Android wrapper source

## Demo audio and artwork

The three short instrumental demo tracks (Midnight Drift, Sunrise Theory, Afterglow) were generated as original demo music for this project using an AI audio tool. "Tanuja Beats Studio" is a display label for the demo collection, not a claim of human authorship. No commercial songs are included. Add your own authorized audio files to play other music.

Cover photos from Unsplash:
- Midnight Drift: [Victor Li](https://unsplash.com/de/fotos/hochhauser-in-der-nacht-aAGqXcnnV8c)
- Sunrise Theory: [Benjamin Chambon](https://unsplash.com/photos/sunrise-over-misty-mountains-with-warm-orange-sky-hwLI8K9zcq0)
- Afterglow: [Unsplash photo](https://images.unsplash.com/photo-1641667353663-2de3fba2da96)

## Study guide

To explain this project in an internship review, start with the HTML audio element and the functions `loadTrack()`, `playAudio()`, `togglePlay()`, `nextTrack()`, and `updateProgress()` in script.js. Explain how the player listens for the audio element's events to update its interface and advance the playlist. Review the code and try adding another track before submitting.
