# Third-party licences and what they require

| Component | Where | Licence | If you publish the site or its code |
|---|---|---|---|
| Stockfish 19 via stockfish.js (lite single-threaded WASM build and ASM.js build) | `engine/` | GPL-3.0 (`engine/STOCKFISH-COPYING.txt`) | You must offer the complete corresponding source of the engine files you distribute (the stockfish.js and Stockfish sources, e.g. by linking the exact release), keep the licence and copyright notices, and not add extra restrictions. Serving it to users over the web counts as distributing it, because the files are downloaded to the browser. |
| chessground 9.2.1 | `lib/chessground/`, `css/chessground.*.css` | GPL-3.0-or-later (`lib/chessground/LICENSE`) | chessground is linked into the app's own JavaScript, so the app as a whole becomes a GPL-3.0 work when distributed: publish the full source of the app (all of `js/`, `css/`, `index.html`, `data/`, `tools/`) under GPL-3.0, keep notices, and include the licence text. |
| cburnett chess pieces (inside `css/chessground.cburnett.css`) | `css/` | Colin M.L. Burnett's set, distributed with chessground; available under GPL (also BSD/GFDL in the original upload) | Covered by the GPL obligations above; keep the attribution. |
| chess.js 1.4.0 | `lib/chess.js` | BSD-2-Clause (`lib/CHESSJS-LICENSE`) | Keep the copyright notice and licence text with the source and in any documentation of binary/minified redistribution. |
| supabase-js 2.120.0 | `lib/supabase.js` | MIT (`lib/SUPABASE-LICENSE`) | Keep the copyright notice and licence text. |
| lichess-org/chess-openings dataset | `data/openings.json`, `tools/openings-src/` | CC0 1.0 (public domain dedication) | Nothing required. Crediting lichess is polite but optional. |
| Lesson texts (`data/lessons/`) | written for this project | yours | Yours to license as you like (they become part of the GPL app source if you publish the app). |

## Practical summary

- This repository is public, so it is released under GPL-3.0 (`LICENSE`). Keep the notices below when copying it.
- Publishing the site or the repository: release the app under GPL-3.0, include a `LICENSE` file with the GPL-3.0 text, keep `engine/STOCKFISH-COPYING.txt`, `lib/chessground/LICENSE` and `lib/CHESSJS-LICENSE`, and link to the Stockfish / stockfish.js source for the exact version used (stockfish npm package 19.0.2).
- Swapping chessground for an MIT board library would remove the GPL requirement for the app code itself, but Stockfish would still need its source offered.

## Tooling (not shipped to users)

- `tools/verify-lessons.mjs` and `tools/explore.mjs` drive a native Stockfish binary (GPL-3.0) as a separate program; that does not affect the app's licence.
