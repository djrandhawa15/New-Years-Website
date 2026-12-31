# Our 2026 Recap — Keepsake Edition

Interactive 2026 keepsake web app with **IndexedDB** persistence, **Export/Import `recap-data.json`** backup buttons, and an **Express** server that saves edits locally and can publish uploaded photos plus recap data to a GitHub repository.

## Folder Structure

```text
our-2026-recap/
├── index.html          # Main keepsake web app (GitHub Pages ready)
├── server.js           # Optional Node/Express server for saving to disk
├── package.json        # Node dependencies
├── render.yaml         # Render Web Service Blueprint
├── .gitignore
├── README.md
└── recap-data/         # Auto-populated when using server.js
    └── .gitkeep
```

## GitHub photo and data uploads

The browser sends recap updates to the Express server. The server uploads photo files to `recap-data/photos/` and the updated JSON to `recap-data/data.json` using GitHub's Contents API. Image files are content-addressed, so identical photos are not uploaded repeatedly. The app coalesces rapid autosaves before syncing.

**GitHub Pages is static hosting and cannot accept repository writes by itself.** To publish uploads, run this app through the included Node server (or another trusted Node host) and configure these environment variables on that server:

- `GITHUB_TOKEN`: a fine-grained GitHub token restricted to this repository with **Contents: Read and write** permission.
- `GITHUB_REPOSITORY`: repository in `owner/repo` format.
- `GITHUB_BRANCH`: target branch (optional; defaults to `main`).

Keep the token secret: do not place it in `index.html`, commit it, or expose it to browser code. Then install dependencies and start the server:

```bash
npm install
npm start
```

Open the Node-hosted site. The Customize drawer reports whether changes were uploaded to GitHub. Photo files are committed under `recap-data/photos/`, and the committed JSON refers to those images by raw GitHub URLs.

If the server credentials are not configured, the app continues saving in IndexedDB and on the server, but cannot publish to GitHub.

## Deploy on Render

1. Push this project to GitHub, then in Render choose **New → Blueprint** and select the repository containing `render.yaml`.
2. During setup, enter `GITHUB_REPOSITORY` as `owner/repo` and paste your fine-grained token into the secret prompt for `GITHUB_TOKEN`. The Blueprint sets `GITHUB_BRANCH` to `main`; change it if your repository uses a different branch.
3. Deploy the Blueprint. Render uses `npm install` and `npm start`, and checks `/healthz`. Open the generated `onrender.com` URL; add your custom domain in the Render service's **Settings → Custom Domains** when ready.

The app loads the saved JSON from GitHub if Render's local filesystem has been cleared during a restart. Photos and recap JSON continue to be committed to the configured repository.

## GitHub Pages without a Node server

You can still publish the static site to GitHub Pages, but uploads will remain in that browser's IndexedDB. Set `USE_SERVER_API` to `false` in `index.html` to disable requests to a nonexistent API. Use **Export data.json** to back up or transfer data. For automatic GitHub commits, the page must call a trusted server; a GitHub token must never be embedded in the static page.
