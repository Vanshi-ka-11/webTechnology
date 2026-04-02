# Carrot

Carrot is a local-first music player built with plain HTML, CSS, and JavaScript. It feels like a lightweight Spotify-style app, but everything stays in the browser on the user's device.

## Features

- Local user accounts with separate libraries per user
- Upload songs from your device and keep them saved in the browser
- Play, pause, seek, skip, shuffle, and repeat tracks
- Like songs and manage custom playlists
- Rename playlists, delete playlists, and reorder playlist tracks
- Edit song title, artist, album, and cover art
- Best-effort metadata and cover extraction from supported audio files
- Drag-and-drop song upload
- Search, sort, and filter your library
- Recently played history and Up Next queue
- Backup and restore your library with import/export
- Theme switcher, keyboard shortcuts, and installable PWA support

## Built With

- HTML5
- CSS3
- Vanilla JavaScript
- IndexedDB for songs, playlists, and user records
- localStorage for session and theme preferences
- Service Worker + Web App Manifest for install support

## Running Locally

Use a local server for the best experience. PWA install support and the service worker will not work over `file://`.

### Option 1: Live Server

1. Open the project folder in VS Code.
2. Start the `Live Server` extension.
3. Open the local URL in your browser.

### Option 2: Python

```bash
python -m http.server 5500
```

Then open `http://localhost:5500`.

## How It Works

- Songs, playlists, likes, and per-user data are stored locally in `IndexedDB`.
- Theme and current login session are stored in `localStorage`.
- Uploaded music files are not sent to a backend.
- Accounts are local to the current browser profile on the current device.
- To move your library to another device or browser, use `Backup` and `Import`.

## Install As An App

Carrot can be installed like an app in supported browsers.

- The `Install App` button uses the browser's PWA install flow.
- Install works best on `localhost`, Live Server, or `https`.
- Installing changes how the app launches, but it does not create cloud sync.
- Your library still belongs to the same browser profile unless you export and import it elsewhere.

## Keyboard Shortcuts

- `Space` play or pause
- `Left Arrow` previous track
- `Right Arrow` next track
- `L` like or unlike the current song
- `S` toggle shuffle
- `R` cycle repeat mode
- `/` focus search
- `T` switch theme
- `?` open shortcut help

## Project Structure

- [index.html](./index.html) app structure and UI
- [styles.css](./styles.css) styling and themes
- [script.js](./script.js) app logic, storage, playback, and UI state
- [manifest.json](./manifest.json) PWA metadata
- [service-worker.js](./service-worker.js) offline shell caching
- [favicon.svg](./favicon.svg) app icon

## Notes

- This is a frontend-only project with no backend or cloud database.
- Music data is persistent in the browser, but clearing browser storage can remove it.
- Metadata extraction is best-effort and depends on the uploaded file format.
