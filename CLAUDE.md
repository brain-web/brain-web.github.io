# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running locally

Serve the site with any static HTTP server from the repo root. The recommended package is `http-server` (not in this repo's dependencies — install globally or use `npx`):

```bash
npx http-server .
```

For HTTPS (required by some browser APIs like camera/mic for the videoconference feature), provide `cert.pem` and `key.pem` in the repo root and pass them as flags (`https.conf.js` exports the same two files for servers that take a config file):

```bash
npx http-server . -S -C cert.pem -K key.pem
```

## Linting

```bash
npx eslint@8 .
```

The config is a legacy `.eslintrc.js`, which ESLint 9 and later do not read by default, hence the pinned version. ESLint uses the `naat` config (`eslint-config-naat` from [neuroanatomy/eslint-config-naat](https://github.com/neuroanatomy/eslint-config-naat)). Globals that come from CDN scripts (Firebase, Quasar, Vue, D3, etc.) are declared with `/* globals ... */` comments at the top of each file rather than in config.

## Architecture

This is a **static GitHub Pages site** with no build step — all JS is vanilla or loaded from CDN. Pages are self-contained HTML files in per-feature subdirectories.

### Firebase backend

All user data and real-time state is stored in a single Firebase Realtime Database project (`cartographer-a6f04`). The credentials live in `js/init-firebase.js` (already committed — these are public API keys for a Firebase project using security rules). Authentication is GitHub OAuth via FirebaseUI.

`js/init-firebase.js` exports these globals used by all authenticated pages:
- `startFirebase()` — initialises FirebaseUI auth
- `initApp({loginUserFn, logoutUserFn})` — wires Firebase auth state changes
- `signIn()` / `signOut()`

### Pages and their key files

| Page | Directory | Notes |
|------|-----------|-------|
| Landing | `index.html` + `js/main.js` + `css/main.css` | jQuery-based scroll/nav/filter |
| Community | `community/` | D3 force-directed graph of users; ES modules via `<script type="module">` in `community/index.html` |
| Projects | `projects/` | Vue 2 + Quasar; fetches GitHub API for repos tagged `brainweb` |
| Series | `series/` | Vue 2 + Quasar; event series page, Firebase used for sign-in only |
| Videoconference | `videoconference/` | Jitsi Meet external API; room labels stored in Firebase `rooms` ref |
| User profile | `user/` | Firebase auth + profile; imports `brainweb-data.js` and `brainweb-firebase.js` from `community/` |
| Posters | `posters/` | lib-jitsi-meet poster session rooms; config in `posters/config.js` |
| OHBM 2020 | `ohbm2020/` | Legacy event pages |

### Community page module structure

The community page is the most complex and uses ES modules:

- `brainweb.js` — top-level orchestrator; imports the data, Firebase, graph and UI modules; debounces redraws after database changes; adds the logged user once both the circle and the sign-in have arrived, in either order
- `brainweb-data.js` — conversion between the Firebase dictionary and the people array, skill filtering, GitHub user lookup
- `brainweb-firebase.js` — Firebase read/write of `circles/<circleName>`
- `brainweb-graph.js` — runs the layout worker and draws the graph with D3 v5 (SVG + force simulation)
- `brainweb-cache.js` — keeps the latest layout in `localStorage`
- `brainweb-ui.js` — Vue app, user card display and search
- `brainweb-user.js` — adds the logged user to the circle
- `brainweb-card.js` — Vue mixin for the logged user's skill card; saves on every change, on Save and on close
- `worker.js` — web worker computing the layout with `umap-js.min.js` and `ml.min.js`

The layout is computed as follows (`worker.js`). People are compared by the number of skills they share. A 2D UMAP embedding gives the initial positions, and a 5D embedding is used both to prune links (each node keeps its 8 nearest neighbours including itself) and to colour nodes (k-means, with k = √N of the people who have skills; the palette has 12 colours, so they can repeat). People without skills are placed on an ellipse around the graph. Because of the 0.5 background weight added to only one triangle of the matrix, a kept neighbour later in the list gets a link even with no shared skill. Nothing is drawn for fewer than 15 people.

The cache key is a hash of each person's uid, name and skills. Bump `CACHE_VERSION` in `brainweb-cache.js` when changing the layout algorithm, or browsers will keep showing the old one.

Pages with the collapsible navigation menu need jQuery and Bootstrap's JavaScript, or the menu does not open on small screens. Only the community page has a viewport meta tag.

### Videoconference rooms

`videoconference/index.js` reads/writes a Firebase `rooms` ref to persist room labels. Clicking a room launches a Jitsi meeting (on `jitsi.deuxfleurs.fr`) in `videoconference/room.html`. The `posters/` page uses an older lib-jitsi-meet integration with its own config in `posters/config.js`.
