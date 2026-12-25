import { esc, moveLabel, numbered, epdOfFen, uciToMove } from '../util.js';
import { loadLessonIndex, loadLesson, openingAt, nameForFens, lessonMeta } from '../data.js';
import { engine, MIN_ELO, MAX_ELO, DEFAULT_ELO } from '../engine.js';
import { addGame, recordMistake, setLast, getState } from '../progress.js';
import { stageHtml, mountBoard } from './common.js';

let preset = null;
let lastSetup = { choice: 'lesson:italian:main', color: null, elo: DEFAULT_ELO, mode: 'normal' };
export function setPlayPreset(p) { preset = p; }

export async function render(root) {
  const index = await loadLessonIndex();
  const libChoice = preset?.kind === 'library' ? openingAt(preset.index) : null;
  if (libChoice) lastSetup.choice = 'library:' + libChoice.i;
  preset = null;
  root.innerHTML = stageHtml('<div class="play-side"></div>', { extraControls: '' });
  const side = root.querySelector('.play-side');
  const board = mountBoard(root, { movable: 'none' });
  let game = null;

  function optionsHtml() {
    let html = '';
    if (lastSetup.choice.startsWith('library:')) { const o = openingAt(+lastSetup.choice.slice(8)); if (o) html += `<optgroup label="From the library"><option value="library:${o.i}">${esc(o.name)} (moves only)</option></optgroup>`; }
    for (const l of index) html += `<optgroup label="${esc(l.name)} (${l.side === 'white' ? 'White' : 'Black'})">${l.lines.map(x => `<option value="lesson:${esc(l.id)}:${esc(x.id)}">${esc(l.name)}: ${esc(x.title)}</option>`).join('')}</optgroup>`;
    return html;
  }

  function drawSetup() {
    board.lockNav = false; board.setMovable('none');
    side.innerHTML = `<h1>Play against the engine</h1>
      <p class="muted">Pick an opening line and a colour. The engine follows the line, then plays on to a full game.</p>
      <label class="field">Opening and line<select id="choice">${optionsHtml()}</select></label>
      <p class="small muted">Any other named line: open it in the <a href="#library">Library</a> and press "Play this line against the engine".</p>
      <div class="row" style="margin:8px 0"><span class="small muted">Your colour</span>
        <label class="row small"><input type="radio" name="color" value="w" style="width:22px;height:22px"> White</label>
        <label class="row small"><input type="radio" name="color" value="b" style="width:22px;height:22px"> Black</label></div>
      <label class="field">Engine strength: <strong id="elov"></strong><input id="elo" class="slider" type="range" min="${MIN_ELO}" max="${MAX_ELO}" step="50"></label>
      <p class="small muted">Strength uses Stockfish's own rating limit (UCI_Elo). The browser engine uses a small network, so treat the number as approximate.</p>
      <label class="field">Mode<select id="mode"><option value="normal">Normal</option><option value="mistake">Opponent makes a common mistake</option></select></label>
      <p class="small muted" id="modenote"></p>
      <div class="row" style="margin-top:8px"><button type="button" class="btn" id="start">Start game</button></div>
      ${recentGamesHtml()}`;
    const choice = side.querySelector('#choice'), elo = side.querySelector('#elo'), elov = side.querySelector('#elov'), mode = side.querySelector('#mode'), note = side.querySelector('#modenote');
    choice.value = lastSetup.choice; if (!choice.value) choice.selectedIndex = 0;
    elo.value = lastSetup.elo;
    const showElo = () => { elov.textContent = +elo.value >= MAX_ELO ? 'full strength' : elo.value; };
    showElo(); elo.addEventListener('input', showElo);
    mode.value = lastSetup.mode;
    async function refresh() {
      const c = choice.value;
      const isLesson = c.startsWith('lesson:');
      const meta = isLesson ? lessonMeta(c.split(':')[1]) : null;
      mode.querySelector('[value=mistake]').disabled = !isLesson;
      if (!isLesson) mode.value = 'normal';
      const def = lastSetup.color || (meta ? (meta.side === 'white' ? 'w' : 'b') : 'w');
      const radios = side.querySelectorAll('[name=color]');
      if (mode.value === 'mistake' && meta) {
        const want = meta.side === 'white' ? 'w' : 'b';
        radios.forEach(r => { r.checked = r.value === want; r.disabled = true; });
        note.textContent = `You play ${meta.side === 'white' ? 'White' : 'Black'}. The engine will play into one of the lesson's common mistakes; find the punishment.`;
      } else {
        radios.forEach(r => { r.disabled = false; if (![...radios].some(x => x.checked)) r.checked = r.value === def; });
        note.textContent = '';
      }
      const sans = await bookFor(c, 'normal');
      board.load(sans.sans, { cursor: 'end' });
      board.setOrientation((side.querySelector('[name=color]:checked')?.value || def) === 'w' ? 'white' : 'black');
    }
    choice.addEventListener('change', refresh); mode.addEventListener('change', refresh);
    side.querySelectorAll('[name=color]').forEach(r => r.addEventListener('change', () => board.setOrientation(r.value === 'w' ? 'white' : 'black')));
    side.querySelector('#start').addEventListener('click', () => {
      lastSetup = { choice: choice.value, color: side.querySelector('[name=color]:checked')?.value || 'w', elo: +elo.value, mode: mode.value };
      startGame();
    });
    refresh();
  }

  function recentGamesHtml() {
    const g = getState().games.slice(0, 5);
    if (!g.length) return '';
    return `<h2>Recent games</h2><div class="list">${g.map(x => `<div class="item"><span>${esc(x.opening)}<span class="sub">${x.color === 'w' ? 'White' : 'Black'} · ${esc(x.result)} · ${x.elo >= MAX_ELO ? 'full strength' : x.elo}</span></span></div>`).join('')}</div>`;
  }

  // Returns {sans, label, lessonId, lineId, mistake}
  async function bookFor(choice, mode) {
    if (choice.startsWith('library:')) { const o = openingAt(+choice.slice(8)); return { sans: o.sans, label: o.name }; }
    const [, lid, lineId] = choice.split(':');
    const L = await loadLesson(lid);
    const line = L.lines.find(l => l.id === lineId) || L.lines[0];
    if (mode === 'mistake' && L.mistakes.length) {
      const m = L.mistakes[Math.floor(Math.random() * L.mistakes.length)];
      return { sans: m.sans.slice(0, m.mistakePly + 1), label: `${L.name}: punish a common mistake`, lessonId: lid, lineId, mistake: m };
    }
    return { sans: line.moves.map(m => m.san), label: `${L.name}: ${line.title}`, lessonId: lid, lineId };
  }

  async function startGame() {
    engine.cancelAll();
    const book = await bookFor(lastSetup.choice, lastSetup.mode);
    const color = lastSetup.color;
    const g = game = { book, color, elo: lastSetup.elo, over: false, result: null, dead: false };
    board.load([]); board.setShapes([]);
    board.setOrientation(color === 'w' ? 'white' : 'black');
    board.lockNav = true;
    side.innerHTML = `<h1>${esc(book.label)}</h1>
      <p class="muted">You play ${color === 'w' ? 'White' : 'Black'} · engine ${g.elo >= MAX_ELO ? 'at full strength' : 'at ' + g.elo}</p>
      <div class="status" aria-live="polite"></div>
      <div class="row" style="margin-top:8px" id="gact"><button type="button" class="btn ghost" id="resign">Resign</button><button type="button" class="btn ghost" id="newg">New game</button></div>
      <div id="gres"></div>`;
    const status = side.querySelector('.status');
    side.querySelector('#resign').addEventListener('click', () => { if (!g.over) end('You resigned', color === 'w' ? '0-1' : '1-0'); });
    side.querySelector('#newg').addEventListener('click', () => { g.dead = true; engine.cancelAll(); drawSetup(); });
    const inBook = () => board.sans.every((s, i) => s === book.sans[i]);
    const myTurn = () => (board.length % 2 === 0 ? 'w' : 'b') === color;
    function update() {
      if (g.dead || g.over) return;
      const c = board.chessAt();
      if (c.isGameOver()) {
        if (c.isCheckmate()) end(c.turn() === color ? 'You were checkmated' : 'You won by checkmate', c.turn() === 'w' ? '0-1' : '1-0');
        else end(c.isStalemate() ? 'Draw by stalemate' : c.isThreefoldRepetition() ? 'Draw by repetition' : c.isInsufficientMaterial() ? 'Draw: not enough material' : 'Draw by the fifty-move rule', '1/2-1/2');
        return;
      }
      const book_ = inBook() && board.length < book.sans.length;
      if (myTurn()) {
        board.setMovable(color === 'w' ? 'white' : 'black');
        status.textContent = book_ ? `Your move. The line continues with ${moveLabel(board.length, book.sans[board.length])}.` : 'Your move.';
      } else {
        board.setMovable('none');
        status.textContent = book_ ? 'Engine plays the book move…' : 'Engine is thinking…';
        if (book_) setTimeout(() => { if (!g.dead && !g.over) { board.push(book.sans[board.length]); update(); } }, 450);
        else engine.bestMove(board.fen, { elo: g.elo, movetime: g.elo >= MAX_ELO ? 1000 : 600 }).then(uci => {
          if (g.dead || g.over || !uci) return;
          board.push(uciToMove(uci)); update();
        }).catch(e => { if (e.message !== 'cancelled') status.textContent = 'The engine could not move: ' + e.message; });
      }
    }
    board.onUserMove = (mv, b) => { if (g.over || !myTurn()) return false; const m = b.push(mv); if (!m) return false; update(); return true; };
    async function end(text, result) {
      g.over = true; g.result = result; board.setMovable('none'); board.lockNav = false; engine.cancelAll();
      side.querySelector('#resign')?.remove();
      status.textContent = `${text}. Analysing the opening…`;
      const sans = board.sans;
      let left = sans.findIndex((s, i) => i < book.sans.length && s !== book.sans[i]);
      const followedAll = left === -1 && sans.length >= book.sans.length;
      if (left === -1) left = Math.min(sans.length, book.sans.length);
      const named = nameForFens(board.fens.slice(0, left + 1));
      const leftBy = left < sans.length ? ((left % 2 === 0 ? 'w' : 'b') === color ? 'you' : 'the engine') : null;
      // Analyse the user's moves up to about 15 moves after the book ends.
      const upto = Math.min(sans.length, left + 30);
      const fens = board.fens;
      const evals = [];
      for (let i = 0; i <= upto; i++) {
        if (g.dead) return;
        status.textContent = `${text}. Analysing the opening (${i}/${upto})…`;
        const c = board.chessAt(i);
        if (c.isCheckmate()) { evals.push({ cp: -100000, pv: [] }); continue; }
        if (c.isGameOver()) { evals.push({ cp: 0, pv: [] }); continue; }
        try { evals.push((await engine.analyse(fens[i], { depth: 11, movetime: 800 }))[0] || { cp: 0, pv: [] }); } catch { evals.push(null); }
      }
      const errs = [];
      for (let i = 0; i < upto; i++) {
        if ((i % 2 === 0 ? 'w' : 'b') !== color || !evals[i] || !evals[i + 1]) continue;
        if (Math.abs(evals[i].cp) > 400) continue; // the game was already decided
        const loss = evals[i].cp + evals[i + 1].cp;
        const bestUci = evals[i].pv[0];
        if (loss >= 50 && bestUci) {
          const c = board.chessAt(i); let best;
          try { best = c.move(uciToMove(bestUci)).san; } catch { continue; }
          if (best === sans[i]) continue;
          errs.push({ ply: i, played: sans[i], better: best, loss, fen: fens[i] });
        }
      }
      errs.sort((a, b) => b.loss - a.loss);
      const top = errs.slice(0, 3);
      for (const e of top) recordMistake({ key: `game|${epdOfFen(e.fen)}|${e.played}`, lesson: book.lessonId || null, line: book.lineId || null, label: book.label, played: moveLabel(e.ply, e.played), better: moveLabel(e.ply, e.better), fen: e.fen });
      const summary = { at: Date.now(), opening: book.label, color, elo: g.elo, mode: lastSetup.mode, result: `${text} (${result})`, plies: sans.length, pgn: numbered(sans),
        left: { ply: left, by: leftBy, followedAll, name: named?.name || null }, mistakes: top.map(e => ({ ply: e.ply, played: e.played, better: e.better, loss: e.loss })) };
      addGame(summary);
      status.textContent = text + '.';
      const fmt = l => l > 50000 ? 'allows mate' : `costs about ${(l / 100).toFixed(1)} pawns`;
      side.querySelector('#gres').innerHTML = `<div class="card review"><h3>Where the game left the known line</h3>
        <p>${followedAll ? `The whole prepared line was played (${book.sans.length} half-moves, up to ${esc(moveLabel(book.sans.length - 1, book.sans[book.sans.length - 1]))}); the game continued from there.` : leftBy ? `At move <strong>${esc(moveLabel(left, sans[left]))}</strong>, ${leftBy === 'you' ? 'you' : 'the engine'} left the line${left < book.sans.length ? ` (the line continues ${esc(moveLabel(left, book.sans[left]))})` : ''}.` : 'The game ended before leaving the line.'}
        ${named ? ` The last named opening by position was <strong>${esc(named.name)}</strong> (${esc(named.eco)}).` : ''}</p>
        ${book.mistake ? `<h3>The opponent's mistake</h3><p>${esc(book.mistake.title)}. ${esc(book.mistake.punish)}</p>` : ''}
        <h3>Your biggest opening mistakes</h3>
        ${top.length ? '<ul class="plans">' + top.map(e => `<li><strong>${esc(moveLabel(e.ply, e.played))}</strong> ${fmt(e.loss)} by Stockfish; better was <strong>${esc(e.better)}</strong>.</li>`).join('') + '</ul>' : '<p>No opening move of yours lost half a pawn or more by Stockfish. Well played.</p>'}
        <p class="small muted">${esc(numbered(sans))}</p>
        <div class="row"><button type="button" class="btn" id="again">Play again</button><button type="button" class="btn ghost" id="setup">Change setup</button></div></div>`;
      side.querySelector('#again').addEventListener('click', startGame);
      side.querySelector('#setup').addEventListener('click', drawSetup);
    }
    update();
    setLast('play', `Game: ${book.label}`, board.fen);
  }

  drawSetup();
  return () => { if (game) game.dead = true; engine.cancelAll(); board.destroy(); };
}
