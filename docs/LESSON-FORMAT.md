# Lesson file format

Each opening lesson is one JSON file in `data/lessons/<id>.json`. The app reads these files directly, so a new opening can be added without changing app code (then run `node tools/build-index.mjs`).

`data/lessons/italian.json` is the reference lesson. Every other lesson must reach at least the same depth.

## Top level

| field | meaning |
|---|---|
| `id` | file name without `.json` |
| `name` | display name, e.g. "Italian Game" |
| `side` | `"white"` or `"black"`: whose repertoire the lesson teaches |
| `eco` | ECO range as text, e.g. `"C50-C54"` |
| `families` | dataset family names this lesson belongs to (text before the `:` in lichess names), e.g. `["Italian Game"]` |
| `start` | PGN of the defining moves; every line, structure, trap and mistake must begin with these moves |
| `idea` | 2-4 plain paragraphs: the main idea |
| `lines` | main line first, then the important variations (at least 5 lines in total) |
| `structures` | at least 2 typical pawn structures with plans for both sides |
| `traps` | at least 3; at least one `"set"` (the lesson side sets it) and one `"avoid"` (the lesson side must avoid it) |
| `mistakes` | at least 3 common opponent mistakes at 1200-1800 level and how to punish them |

## Lines

```json
{ "id": "main", "title": "Main line: ...", "name": "<exact lichess dataset name reached on this line>",
  "summary": "2-3 sentences",
  "moves": [ { "san": "e4", "why": "short reason", "arrows": ["e2e4"], "highlights": ["d5"] }, ... ] }
```

- `moves` start from the initial position (full game from move 1), at least 12 plies.
- Every move of both sides needs a `why`. A move may omit `why` only if the same move from the same position was explained in an earlier line of this lesson (the app reuses that text).
- `name` must be an exact opening name in `data/openings.json`, and the line must pass through a position that has that name (transpositions count).
- A move that is deliberately weak (to show a common error inside a line) must have `"mistake": true` and a `why` that says so. Prefer putting such errors in `mistakes` instead.
- Arrows: `"e2e4"` (green), or with a colour prefix `"r:e2e4"`, `"b:..."`, `"y:..."`. Highlights (circles): `"d5"` or `"r:d5"`.

## Structures

```json
{ "title": "...", "moves": "PGN from move 1 to the typical position", "text": "what the structure is about",
  "white": ["plan", "plan", ...], "black": ["plan", "plan", ...], "arrows": [...], "highlights": [...] }
```

At least 2 plans per side.

## Traps and mistakes

```json
{ "kind": "set", "title": "...", "moves": "PGN from move 1 through the punishment", "mistakePly": 9,
  "explain": "why the move is bad", "punish": "how it is punished and what to play instead", "arrows": [...], "highlights": [...] }
```

- `mistakePly` is the 0-based index of the bad move in the move list (ply 0 = White's first move).
- `traps[].kind`: `set` = the opponent of the lesson side blunders; `avoid` = the lesson side blunders. `mistakes` are always the opponent's.
- Checked by Stockfish: a trap's bad move must lose at least 1.50 pawns, a mistake's at least 0.70; every punishing move after it must be Stockfish's best (within 0.45, or keep a 4-pawn edge); the final position must be at least +1.50 (traps) or +0.70 (mistakes) for the punishing side. The victim's later moves can be anything natural.

## Checks

```
node tools/verify-lessons.mjs <id>          # schema, depth, legality, names, Stockfish checks
node tools/explore.mjs "e4 e5 Nf3" --all    # every legal move with its loss: finds mistakes/traps
node tools/explore.mjs "e4 e5 Nf3"          # Stockfish's top 5 moves with lines
```

A lesson is complete only when `verify-lessons` reports PASS.
