# Shelfie
 
A lightweight, local-first ebook reader. Read EPUB, MOBI, AZW3, FB2, CBZ and PDF files with full control over how a page looks. No account, no cloud, no tracking: your books and reading data stay on your device.
 
Built as a mobile-first web app, with Android packaging via Capacitor.
 
> **Status:** active development. See [Known limitations](#known-limitations) and [Roadmap](#roadmap).
 
| Library | Library2 | Appearance | Dark mode |
|---|---|---|---|
| <img src="screenshots/1.png" width="200"> | <img src="screenshots/2.png" width="200"> | <img src="screenshots/appearance.png" width="200"> | <img src="screenshots/dark-mode.png" width="200"> |
<!-- Only use books you have the right to display (public-domain titles are a good choice). -->
 
## Features
 
**Library**
- Cover shelf with a featured "Continue reading" card
- Tabs for Reading Now, All Books, and Collections
- Grid and list views; sort by recent, title, author, or progress; filter by format
- Search by title or author; duplicate detection on import
- Long-press actions: add to collection, mark finished, remove
 
**Reading**
- Paginated and continuous-scroll modes
- Tap zones, swipe gestures, and a tap-to-toggle reading menu
- Table of contents, in-book search, bookmarks, highlights, and notes
- Reading position is saved automatically and restored when you reopen a book
 
**Appearance**
- Themes: Auto (matches the app), Paper, Sepia, Dusk, Night, and custom colors
- Font family and size, line, letter and paragraph spacing, margins, alignment, hyphenation
- Brightness overlay and keep-screen-on
- Adjustable interface size and a Lite mode for older devices
 
**Settings and data**
- Configurable tap zones with presets (including left-handed)
- Export and import your library metadata and highlights as a JSON backup
- Delete all data from the app at any time
 
## Supported formats
 
| Format | Engine |
|---|---|
| EPUB, MOBI, AZW3, FB2, CBZ | [foliate-js](https://github.com/johnfactotum/foliate-js) |
| PDF | [pdf.js](https://github.com/mozilla/pdf.js) |
 
Shelfie supports **DRM-free** files only. Books protected by DRM (for example from Kindle or Kobo stores) cannot be opened.
 
## Tech stack
 
- React and TypeScript
- Vite
- Tailwind CSS
- Zustand (settings and UI state)
- Dexie (IndexedDB storage for books, covers, progress, highlights)
- lucide-react (icons)
- Capacitor (Android packaging)
 
## Architecture
 
- All reading-engine code is isolated behind a single `BookRenderer` component. The rest of the UI never talks to foliate-js or pdf.js directly, so engines can be swapped or upgraded in one place.
- All reading options live in one `ReaderSettings` object that is passed to the renderer.
- Book files are stored as blobs in IndexedDB on the device. Nothing is uploaded anywhere.
- Gestures (tap zones, swipes, long-press) are handled by one shared module used by both the EPUB-family and PDF renderers.
 
## Getting started
 
### Prerequisites
 
- [Node.js](https://nodejs.org/) LTS (check with `node -v`)
- Git
 
### Install and run
 
```bash
git clone <your-repo-url>
cd <your-repo-folder>
npm install
npm run dev
```
 
Open the local address printed in the terminal (usually `http://localhost:3000` or `http://localhost:5173`). In Chrome, press `F12` and then `Ctrl+Shift+M` to preview a phone-sized screen.
 
If `npm install` fails with an `ERESOLVE` peer-dependency error, create a file named `.npmrc` in the project root containing:
 
```
legacy-peer-deps=true
```
 
Shelfie has no AI features and needs no API key. If your setup asks for a `GEMINI_API_KEY` from the original project template, a placeholder value is enough.
 
### Try it on your phone (same Wi-Fi)
 
```bash
npm run dev -- --host
```
 
Open the network address it prints (for example `http://192.168.x.x:3000`) in your phone's browser.
 
### Production build
 
```bash
npm run build
```
 
The output is written to `dist/`.
 
## Building for Android
 
Android packaging uses [Capacitor](https://capacitorjs.com/). You need [Android Studio](https://developer.android.com/studio) with the Android SDK installed, and `JAVA_HOME` and `ANDROID_HOME` set (or use `npx cap open android` and run from Android Studio).
 
```bash
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npx cap init          # app name: Shelfie, web dir: dist
npm run build
npx cap add android   # first time only
npx cap sync android
npx cap run android
```
 
After every code change, repeat `npm run build` and `npx cap sync android`.
 
To debug the app running on a phone or emulator, open `chrome://inspect/#devices` in Chrome on your computer.
 
**Release notes**
- Choose your final app ID before the first real install (for example `com.yourname.shelfie`). Changing it later makes Android treat it as a different app.
- Keep your release keystore out of git and back it up somewhere safe.
- Increase `versionCode` for every release.
 
## Privacy
 
Shelfie makes no network requests of its own, collects no analytics, and has no accounts. Your library lives in your device's browser storage. Use **Settings → Export** to back up your data, and note that uninstalling the app or clearing site data deletes it.
 
## Known limitations
 
- The reading engines may currently be loaded from a CDN, which means opening books needs an internet connection until they are bundled into the project.
- Page-curl animation is not available; page turns use a slide or no animation.
- PDF search highlighting can drift on multi-column layouts, and some PDFs with non-embedded fonts may render imperfectly.
- Text options (font, spacing, margins) do not apply to PDFs or fixed-layout books and comics.
- Support for MOBI, AZW3, FB2, and CBZ is newer than EPUB and PDF and may have rough edges.
 
## Roadmap
 
- [ ] Bundle foliate-js and pdf.js locally for fully offline use
- [ ] Android build with native back button, keep-awake, and volume-key page turns
- [ ] App icon and release signing
- [ ] Text-to-speech
- [ ] Reading statistics
 
## Contributing
 
Issues and pull requests are welcome. For bugs, please include the file format, what you did, what happened, what you expected, and any console errors.
 
## License
 
<!-- Choose a license (MIT is a common choice) and add a LICENSE file. -->
 
Shelfie is released under the **[LICENSE NAME]** license. See [LICENSE](LICENSE).
 
## Acknowledgements
 
- [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT) for EPUB, MOBI, AZW3, FB2, and CBZ rendering
- [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0) by Mozilla for PDF rendering
- Reading fonts under the SIL Open Font License
 
Shelfie is an independent project. It is inspired by the calm, content-first feel of modern reading apps but is not affiliated with or endorsed by Apple or any other reading app.
 
