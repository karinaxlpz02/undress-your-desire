# Undress Your Desire

Standalone project based on page `/6` from [seduce-me-1](https://github.com/karinaxlpz02/seduce-me-1). The page includes the Shared Desires collection, globe, grid, and paths views, note sharing, and the supplemental love page.

## Project layout

```text
desired-paths/
├── index.html             Main collection page
├── src/                   Editable JavaScript and local note data
├── assets/
│   ├── css/               Main page styles
│   ├── fonts/             Fonts used by both pages
│   └── js/                Browser-ready app bundle
├── love/                  Supplemental love page
├── licenses/              Third-party license notices
├── package.json           Project scripts and dependencies
└── vite.speech.config.js  Build settings for the speech fallback
```

## Preview

The live site is [undress-your-desire](https://karinaxlpz02.github.io/undress-your-desire/).

From this folder, run:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. The collection loads notes from Are.na and uses the local sample list if that request is unavailable.

## Speech fallback

Speech recognition support depends on the browser. To rebuild the on-device fallback bundle, run `npm install` and then `npm run build:speech`. The first on-device transcription may download the Whisper Tiny model.
