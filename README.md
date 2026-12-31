# Our 2026 Recap — Keepsake Edition

Interactive 2026 keepsake web app with **IndexedDB** persistence (so uploaded photos and audio stay saved in your browser without the 5MB `localStorage` limit), **Export/Import `recap-data.json`** backup buttons, and an optional **Express** server that physically saves data into `recap-data/data.json`.

## Folder Structure

```text
our-2026-recap/
├── index.html          # Main keepsake web app (GitHub Pages ready)
├── server.js           # Optional Node/Express server for saving to disk
├── package.json        # Node dependencies
├── .gitignore
├── README.md
└── recap-data/         # Auto-populated when using server.js
    └── .gitkeep
```

## Option 1: GitHub Pages (Static)
1. Upload this folder's contents to your GitHub repository.
2. Go to **Settings → Pages** and select your main branch root.
3. Edits and uploaded photos save automatically in **IndexedDB**. Use **Export data.json** / **Import data.json** inside the **Edit / Customize** drawer to back up or transfer your recap between devices.

## Option 2: Self-Hosted / Node.js Server
1. Open `index.html` and change line ~492 from:
   ```js
   const USE_SERVER_API = false;
   ```
   to:
   ```js
   const USE_SERVER_API = true;
   ```
2. Install dependencies and start the server:
   ```bash
   npm install
   npm start
   ```
3. Open `http://localhost:3000`. All changes and uploaded photos will save directly into `recap-data/data.json`.
