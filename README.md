# Openings trainer

A chess openings trainer that works on phone and laptop:

**Live site:** https://mandar-afk.github.io/chess-openings-trainer/

It has a library of every named opening from the lichess chess-openings dataset, deep lessons on 22 main openings, a replay check, and games against Stockfish running in the browser.

## Run it locally

No build step and no install. From this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser. To use it on a phone on the same Wi-Fi network, open `http://<your computer's local IP>:8000` on the phone.

(Opening `index.html` directly from disk does not work, because browsers block the data files and the engine worker on `file://` pages.)

## Folders

- `index.html`, `css/`, `js/`: the app (plain ES modules)
- `js/views/`: one file per screen (home, library, opening page, free board, lesson, play)
- `lib/`: chess.js (rules), chessground (board) and supabase-js (sign-in and sync)
- `engine/`: Stockfish compiled to WebAssembly (with an ASM.js fallback)
- `data/openings.json`: the opening library, built from `tools/openings-src/*.tsv`
- `data/lessons/*.json`: one file per lesson; `data/lessons/index.json` and `data/lesson-coverage.json` are generated
- `tools/`: build and checking scripts (Node 18+)
- `docs/LESSON-FORMAT.md`: how to write a lesson

## Adding or changing a lesson

1. Write `data/lessons/<id>.json` following `docs/LESSON-FORMAT.md`.
2. Check it: `node tools/verify-lessons.mjs <id>` (needs a Stockfish binary; set `STOCKFISH=/path/to/stockfish` if it is not at `/usr/games/stockfish`).
3. Rebuild the index: `node tools/build-index.mjs`.

No app code changes are needed.

## Progress and sign-in

Progress is always stored in the browser (localStorage). Signing in with an email link (Supabase Auth) also syncs it between devices. Each signed-in user can only read and write their own rows: the table and its row-level security policies are in `supabase/migrations/`. The Supabase URL and publishable key are in `js/config.js`; the publishable key is meant to be public and grants nothing beyond those policies.

To use your own Supabase project: create a free project, run the migration in its SQL editor, put its URL and publishable key in `js/config.js`, and under Authentication > URL Configuration set the Site URL to the address where the site is hosted.

## Licences

See `LICENSES.md`. Stockfish and chessground are GPL-3.0: publishing the site or its code means publishing the whole app's source under GPL-3.0.

## Checking lessons

```
node tools/verify-lessons.mjs            # all lessons, needs a native stockfish binary (STOCKFISH=/path)
node tools/build-index.mjs && node tools/checklist.mjs
```
