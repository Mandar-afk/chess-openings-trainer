# Decisions

Choices made while building without being able to ask. Each was the simplest sensible option; all can be changed.

## Stack and hosting

- **No build step.** Plain ES modules and plain CSS, so the files can be served by any static host and edited directly. Libraries are vendored in `lib/` and `engine/` for local use; an import map in `index.html` points to them.
- **Board: chessground** (the board used by lichess). Best tap-and-drag behaviour on phones, built-in arrows and circles. Downside: GPL-3.0 (see `LICENSES.md`).
- **Rules: chess.js** for legality, SAN, checkmate/stalemate/repetition/fifty-move rules, in both the app and the checking tools.
- **Engine: Stockfish 19 "lite single-threaded" WebAssembly build** in a Web Worker. It needs no special server headers (multi-threaded builds need cross-origin isolation, which most simple hosts do not provide), is about 1.8 MB, and keeps the page responsive on phones. If WebAssembly is blocked or fails to start within 12 seconds, the app falls back to the ASM.js build (slower and weaker, but works almost everywhere).
- **Routes** use simple hash names (`#home`, `#library`, `#lesson-italian`, `#opening-123`, `#play`, `#explore`), which work on any static host.

## Login and progress sync

- **Login: Supabase Auth with an email sign-in link** (free tier). No passwords exist anywhere: you type your email, open the link on the same device, and you are signed in. Sessions stay signed in.
- **Storage:** one table, `progress_docs` (user id, key, JSON data, time). Row-level security lets each signed-in user read and write only their own rows; anonymous visitors have no access. Tested by simulating two users in the database: each sees only their own rows and cannot change the other's.
- **Progress is also kept in the browser** (localStorage), so the app works offline and without signing in. The header shows "Synced to your account" or "Saved on this device only".
- **Merging between devices:** learned/studied lines are united (nothing learned is ever lost), mistakes are merged by keeping the higher count, games are united by id, and for settings the newer change wins. The app never writes before its first read has answered, and it re-reads when you return to the tab.
- **The publishable key is in `js/config.js`.** A static site cannot sign anyone in without it; it is designed to be public and only allows what the row-level security policies allow. No secret key is in the code.
- **Sign-in link instead of a 6-digit code**, because Supabase's default email contains a link. The link must be opened in the same browser only for the first sign-in on that device.

## Hosting

- **GitHub Pages** from the `main` branch of the public repository, served as plain static files (no build step). The engine, board and rules libraries are served from the repository itself, so the site does not depend on any CDN.

## Library

- **Dataset:** lichess-org/chess-openings (CC0), all 3,865 named lines. Each line was replayed with chess.js when building `data/openings.json` (0 illegal lines).
- **Recognition by position:** every named line is stored with its position key (EPD; the en-passant square only counts when an en-passant capture is legal). On any board the app walks back through the moves to the last position that has a name, so different move orders reaching the same position get the same name.
- **"Full lesson" vs "Moves only":** a library line is labelled "Full lesson" only if its exact final position appears on one of the lesson lines. Everything else is labelled "Moves only", with a link to a related lesson of the same family when there is one. Positions before the end of a lesson's defining moves (such as 1.e4) are not claimed by any lesson.
- **Search:** text that looks like an ECO code (A–E plus digits) searches codes; text that starts like a move list searches move prefixes (with or without move numbers); anything else searches names (accents ignored, every word must match).
- **No statistics are shown.** No free, named source of win rates is used, so none are displayed anywhere.

## Lessons

- **Every move of both sides has a reason.** A move repeated in a later line can reuse the reason given in an earlier line for the same move from the same position.
- **"View as"** flips the board and sets which side you play in the replay check; the lesson text itself already covers plans for both sides.
- **"Studied"** means the line was stepped through to its last move; a lesson is shown as finished (✓) when every line has been studied. **"Learned"** means the replay check was passed.

## Replay check and wrong moves

- **Sound alternative or mistake:** the app compares Stockfish's evaluation (depth 12, at most 1.5 s per position) after your move with the evaluation after the lesson move. If yours is no more than 0.40 pawns worse (or better), it is called a sound move outside the lesson, not a mistake, and you can continue with the lesson move (the replay continues and can still be passed) or play on against the engine (not counted as learned).
- **Mistakes:** the move is not taken back. Stockfish plays the other side at full strength (0.8 s per move) and you play on. "Stop and review" (or the end of the game) shows: the move, the evaluation before/after from your side, Stockfish's refutation line, the material it wins along that line, the lesson's own explanation when your move is one of the lesson's traps/mistakes, the moves actually played after it, and the lesson move with its reason. Then "Restart from this position" or "Restart line".
- **No streaks, daily reviews or spaced repetition**, as requested.
- Mistakes from replays and games are counted for "most frequent mistakes" on the home screen (up to 150 kept).

## Play against the engine

- **Strength** uses Stockfish's UCI_Elo setting from 1350 to 3150, and the top of the slider (3190) is full strength with no limit. Default 1500. The lite network is weaker than full Stockfish, so the rating numbers are approximate.
- **Engine moves** take 0.6 s (1.0 s at full strength). Book moves are played instantly from the chosen line while both sides follow it.
- **"Opponent makes a common mistake"** picks one of the lesson's opponent-mistake entries at random; the engine plays into it and then plays on at the chosen strength. You play the lesson's side in this mode.
- **Any library line** can be played from its page ("Play this line against the engine").
- **After the game:** where the game left the prepared line (move, who left, last named opening by position), and your three biggest mistakes among your moves up to about 15 moves after leaving the line (positions already decided by more than 4 pawns are skipped), using Stockfish at depth 11. A short summary of each game is saved.

## Design

- The board is the largest element on every board screen. Phones: full-width board that stays in view (sticky) while the text scrolls underneath. Laptops (≥ 900 px): text beside the board.
- Light and dark modes follow the system or host setting, with an Auto/Light/Dark switch in the header.
- Tap-to-move and drag both work; keyboard: ← → step, Home/End, F flips the board.
- The home screen has no game effects or streaks; it shows "Continue where you left off" (which reopens the exact lesson tab and item) and progress by opening for White and Black.

## Lesson content

- Each lesson's repertoire choices are listed in `notes/decisions-*.md` (for example: Najdorf in the Sicilian, Classical 3...Nf6 in the French, Leningrad in the Dutch, 4.d3 against the Two Knights in the Italian, the Exchange Variation against the Queen's Gambit Declined in the Queen's Gambit lesson).
- Where a line runs past well-known theory, it continues with Stockfish's first choice rather than a guessed move. A few book moves were replaced by Stockfish's choice where the book move lost more than about half a pawn.
- A handful of lines show a weaker opponent move on purpose; Stockfish's verdict is given in the text, and any move losing 0.9 pawns or more is marked as a mistake.
- Lessons are checked by `node tools/verify-lessons.mjs` against Stockfish 16 (native, depth 18): legality and exact move notation (chess.js), names against the dataset, every lesson move within 0.90 pawns of the best move unless marked as a mistake, traps losing at least 1.5 pawns and mistakes at least 0.7, every punishing move Stockfish's best (within 0.45), and a clear edge at the end.
- No player names, dates or history claims are used, because they could not be checked.

## Git

- Commits are authored by Mandar <mandarjk07@gmail.com> only.
