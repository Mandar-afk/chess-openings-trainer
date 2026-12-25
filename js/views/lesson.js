import { Chess } from 'chess.js';
import { esc, epdOfFen, moveLabel, numbered, parseMoves } from '../util.js';
import { loadLesson, lessonMeta, PLANNED } from '../data.js';
import { toShapes } from '../board.js';
import { engine, MAX_ELO } from '../engine.js';
import { setLast, markViewed, markLearned, lessonProgress, recordMistake, onProgress, getState } from '../progress.js';
import { reviewHtml } from '../review.js';
import { stageHtml, mountBoard } from './common.js';

const SOUND_MARGIN = 40; // centipawns: a move this close to the lesson move counts as sound

export async function render(root, id) {
  const meta = lessonMeta(id);
  if (!meta) {
    const planned = PLANNED.find(p => p[0] === id);
    root.innerHTML = `<div class="card"><h1>${esc(planned ? planned[1] : 'Lesson')}</h1><p>This lesson is still being written.</p><a class="btn" href="#home">Back to home</a></div>`;
    return;
  }
  const L = await loadLesson(id);
  const sideName = L.side === 'white' ? 'White' : 'Black';
  root.innerHTML = stageHtml(`
    <p><a href="#home">← Home</a></p>
    <h1>${esc(L.name)}</h1>
    <p><span class="tag">Repertoire for ${sideName}</span> <span class="tag plain">${esc(L.eco || '')}</span></p>
    <div class="row small"><span class="muted">View as</span>
      <button type="button" class="btn small ghost" data-view="white">White</button>
      <button type="button" class="btn small ghost" data-view="black">Black</button></div>
    <div class="tabs" role="tablist">
      ${['idea:Idea', 'lines:Lines', 'structures:Structures', 'traps:Traps', 'mistakes:Mistakes'].map(t => { const [k, n] = t.split(':'); return `<button type="button" role="tab" data-tab="${k}">${n}</button>`; }).join('')}
    </div>
    <div class="pane"></div>
    <p class="kbd">Keyboard: ← → to step through moves, Home/End, F to flip.</p>`);
  const pane = root.querySelector('.pane');
  let viewAs = L.side;
  let tab = 'idea';
  let sel = { lines: 0, structures: 0, traps: 0, mistakes: 0 };
  let onBoardChange = () => {};
  let replay = null; // active replay state
  const board = mountBoard(root, { movable: 'both', onChange: (b, why) => onBoardChange(b, why), onUserMove: (mv, b) => onUserMove(mv, b) });
  board.setOrientation(viewAs);
  let onUserMove = (mv, b) => { b.push(mv); return true; };

  function setView(c) {
    viewAs = c; board.setOrientation(c);
    root.querySelectorAll('[data-view]').forEach(b => { b.classList.toggle('ghost', b.dataset.view !== c); });
  }
  root.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { setView(b.dataset.view); if (replay) startReplay(replay.lineIdx, replay.restartPly ?? 0); }));
  setView(viewAs);
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

  function resetBoardMode() {
    stopReplay();
    board.lockNav = false; board.setMovable('both');
    onUserMove = (mv, b) => { b.push(mv); return true; };
  }

  function showTab(t, keepSel = false) {
    tab = t;
    root.querySelectorAll('[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
    resetBoardMode();
    if (t === 'idea') drawIdea();
    else if (t === 'lines') drawLines();
    else if (t === 'structures') drawStructures();
    else drawTactics(t);
  }

  // ---------- idea ----------
  function drawIdea() {
    board.load(L.lines[0].moves.slice(0, startLen()).map(m => m.san), { cursor: 'end' });
    board.setShapes([]);
    onBoardChange = () => {};
    pane.innerHTML = L.idea.map(p => `<p>${esc(p)}</p>`).join('') +
      `<h2>What you will learn</h2><ul class="plans">
        <li>${L.lines.length} lines with a reason for every move</li>
        <li>${L.structures.length} typical structures with plans for both sides</li>
        <li>${L.traps.length} traps (to set and to avoid)</li>
        <li>${L.mistakes.length} common opponent mistakes and how to punish them</li></ul>
      <button type="button" class="btn" id="go-main">Start with the main line</button>`;
    pane.querySelector('#go-main').addEventListener('click', () => { sel.lines = 0; showTab('lines'); });
    setLast('lesson-' + id, `${L.name}: the main idea`, board.fen);
  }
  function startLen() { return parseMoves(L.start).length; }

  // ---------- lines ----------
  function lineListHtml() {
    const p = lessonProgress(id);
    return `<div class="list">${L.lines.map((l, i) => `<button type="button" class="item${i === sel.lines ? ' on' : ''}" data-line="${i}"><span>${esc(l.title)}<span class="sub">${esc(l.name)}</span></span><span>${p.learned[l.id] ? '<span class="check" title="Learned">✓ learned</span>' : p.viewed[l.id] ? '<span class="small muted">studied</span>' : ''}</span></button>`).join('')}</div>`;
  }
  function drawLines() {
    const line = L.lines[sel.lines];
    pane.innerHTML = `
      <div class="card"><h2 style="margin-top:0">${esc(line.title)}</h2>
      <div class="why" aria-live="polite"></div>
      <details class="small"><summary>About this line</summary><p class="muted">${esc(line.name)}</p><p>${esc(line.summary)}</p></details>
      <div class="row" style="margin-top:10px"><button type="button" class="btn ghost" id="next">Next move ▶</button><button type="button" class="btn" id="replay">Replay check as ${viewAs === 'white' ? 'White' : 'Black'}</button></div></div>
      <h3>All lines in this lesson</h3>` + lineListHtml();
    pane.querySelectorAll('[data-line]').forEach(b => b.addEventListener('click', () => { sel.lines = +b.dataset.line; drawLines(); }));
    pane.querySelector('#replay').addEventListener('click', () => startReplay(sel.lines, 0));
    pane.querySelector('#next').addEventListener('click', () => board.step(1));
    const whyEl = pane.querySelector('.why');
    board.load(line.moves.map(m => m.san), { cursor: 0 });
    onBoardChange = b => {
      if (replay) return;
      const i = b.cursor;
      if (b.positions.length - 1 !== line.moves.length || b.sans.some((s, k) => s !== line.moves[k].san)) { whyEl.innerHTML = '<p class="muted">You left the lesson line. Use ⏮ or pick the line again to return.</p>'; b.setShapes([]); return; }
      if (i === 0) { whyEl.innerHTML = `<p>${esc(line.summary)}</p><p class="muted">Press ▶ (or the right arrow key) to step through the ${line.moves.length} moves.</p>`; b.setShapes([]); return; }
      const m = line.moves[i - 1];
      whyEl.innerHTML = `<p class="small muted">Move ${i} of ${line.moves.length}</p><p><span class="mvname">${esc(moveLabel(i - 1, m.san))}</span> ${esc(m.why)}</p>`;
      b.setShapes(toShapes(m.arrows, m.highlights));
      if (i === line.moves.length) { markViewed(id, line.id); whyEl.insertAdjacentHTML('beforeend', '<p class="small muted">End of the line. Now try the replay check without hints.</p>'); }
    };
    onBoardChange(board);
    setLast('lesson-' + id, `${L.name}: ${line.title}`, line.fens[line.fens.length - 1], { tab: 'lines', i: sel.lines });
  }

  // ---------- replay check ----------
  function stopReplay() { if (replay) { replay.dead = true; replay = null; } engine.cancelAll(); }
  function startReplay(lineIdx, fromPly) {
    stopReplay();
    const line = L.lines[lineIdx];
    const color = viewAs === 'white' ? 'w' : 'b';
    const r = replay = { lineIdx, line, color, mode: 'book', restartPly: fromPly, mistake: null, dead: false };
    board.load(line.moves.slice(0, fromPly).map(m => m.san), { cursor: 'end' });
    board.setShapes([]);
    board.lockNav = true;
    board.setMovable(color === 'w' ? 'white' : 'black');
    onBoardChange = () => {};
    pane.innerHTML = `<div class="card"><h2 style="margin-top:0">Replay check: ${esc(line.title)}</h2>
      <p>Play ${color === 'w' ? 'White' : 'Black'}'s moves from memory. No hints; the app plays the other side.</p>
      <div class="status" aria-live="polite"></div>
      <div class="row" id="ractions" style="margin-top:10px"></div></div><div id="rreview"></div>`;
    const status = pane.querySelector('.status'), actions = pane.querySelector('#ractions');
    const setStatus = (html, bad = false) => { status.innerHTML = html; status.classList.toggle('bad', bad); };
    const setActions = list => {
      actions.innerHTML = list.map((a, i) => `<button type="button" class="btn${a.ghost ? ' ghost' : ''}" data-a="${i}">${esc(a.label)}</button>`).join('');
      actions.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => list[+b.dataset.a].run()));
    };
    const baseActions = () => [{ label: 'Restart line', ghost: true, run: () => startReplay(lineIdx, 0) }, { label: 'Back to the lesson', ghost: true, run: () => showTab('lines') }];
    setActions(baseActions());
    const total = line.moves.length;
    const myTurn = () => (board.length % 2 === 0 ? 'w' : 'b') === color;
    const remaining = () => line.moves.slice(board.length).filter((_, k) => ((board.length + k) % 2 === 0 ? 'w' : 'b') === color).length;
    const appMove = san => setTimeout(() => { if (r.dead) return; board.push(san); afterAnyMove(); }, 420);
    function finished() {
      markLearned(id, line.id);
      board.lockNav = false; board.setMovable('none');
      setStatus(`<strong>Well done.</strong> You played the whole line from memory. It is marked as learned; you can redo it whenever you like.`);
      setActions([{ label: 'Redo', run: () => startReplay(lineIdx, 0) }, ...baseActions().slice(1)]);
    }
    function afterAnyMove() {
      if (r.dead) return;
      if (r.mode === 'book') {
        if (board.length >= total) { finished(); return; }
        if (myTurn()) setStatus(`Your move. ${remaining()} of your moves left in this line.`);
        else appMove(line.moves[board.length].san);
      } else if (r.mode === 'free' || r.mode === 'punish') {
        const c = board.chessAt();
        if (c.isGameOver()) { gameOver(c); return; }
        if (!myTurn()) engineReply();
      }
    }
    async function engineReply() {
      try {
        const uci = await engine.bestMove(board.fen, { elo: MAX_ELO, movetime: 800 });
        if (r.dead || !uci) return;
        board.push({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        if (r.mode === 'punish') r.mistake.punished = board.sans.slice(r.mistake.ply + 1);
        afterAnyMove();
      } catch (e) { if (e.message !== 'cancelled') setStatus('The engine could not move: ' + esc(e.message), true); }
    }
    function gameOver(c) {
      board.setMovable('none'); board.lockNav = false;
      const res = c.isCheckmate() ? (c.turn() === color ? 'You were checkmated.' : 'You gave checkmate.') : 'The game is drawn.';
      if (r.mode === 'punish') showReview(res); else setStatus(res);
    }
    function showReview(prefix = '') {
      if (!r.mistake) return;
      board.setMovable('none'); board.lockNav = false; r.mode = 'done'; engine.cancelAll();
      const m = r.mistake;
      setStatus(`${esc(prefix)} Here is what happened.`, true);
      pane.querySelector('#rreview').innerHTML = `<div class="card">${reviewHtml(m)}</div>`;
      setActions([
        { label: 'Restart from this position', run: () => startReplay(lineIdx, m.ply) },
        { label: 'Restart line', ghost: true, run: () => startReplay(lineIdx, 0) },
        { label: 'Back to the lesson', ghost: true, run: () => showTab('lines') },
      ]);
    }
    onUserMove = async (mv, b) => {
      if (r.dead) return false;
      if (r.mode === 'done') return false;
      if (r.mode !== 'book') { const ok = b.push(mv); if (!ok) return false; afterAnyMove(); return true; }
      const ply = b.length;
      const expected = line.moves[ply];
      const before = b.fen;
      const played = b.push(mv);
      if (!played) return false;
      if (played.san === expected.san) { afterAnyMove(); return true; }
      // Different move: judge it with the engine.
      b.setMovable('none');
      setStatus('Checking your move with Stockfish…');
      try {
        const lessonFen = (() => { const c = new Chess(before); c.move(expected.san); return c.fen(); })();
        const afterUser = await engine.analyse(b.fen, { depth: 12, movetime: 1500 });
        const afterLesson = await engine.analyse(lessonFen, { depth: 12, movetime: 1500 });
        if (r.dead) return true;
        const userScore = -(afterUser[0]?.cp ?? 0), lessonScore = -(afterLesson[0]?.cp ?? 0);
        if (lessonScore - userScore <= SOUND_MARGIN) {
          setStatus(`<strong>${esc(moveLabel(ply, played.san))} is a sound move</strong>, just not the lesson's choice, so it does not count as a mistake. The lesson plays <strong>${esc(moveLabel(ply, expected.san))}</strong>: ${esc(expected.why)}`);
          setActions([
            { label: 'Continue with the lesson move', run: () => { b.positions.pop(); b.cursor = b.length; b.push(expected.san); b.setMovable(color === 'w' ? 'white' : 'black'); setActions(baseActions()); afterAnyMove(); } },
            { label: 'Play on against the engine', ghost: true, run: () => { r.mode = 'free'; b.setMovable(color === 'w' ? 'white' : 'black'); setStatus('Playing on against Stockfish at full strength. This replay is not counted as learned.'); setActions(baseActions()); afterAnyMove(); } },
            ...baseActions(),
          ]);
          return true;
        }
        const tactic = L.tactics.get(epdOfFen(before) + '|' + played.san);
        r.mistake = { ply, played: played.san, fenBefore: before, fenAfter: b.fen, userColor: color, evalBest: lessonScore, evalPlayed: userScore, pvAfter: afterUser[0]?.pv || [], better: { san: expected.san, why: expected.why }, punished: [], tactic };
        recordMistake({ key: `${id}|${epdOfFen(before)}|${played.san}`, lesson: id, line: line.id, label: `${L.name}, ${line.title}`, played: moveLabel(ply, played.san), better: moveLabel(ply, expected.san), fen: before });
        r.mode = 'punish';
        b.setMovable(color === 'w' ? 'white' : 'black');
        setStatus(`<strong>${esc(moveLabel(ply, played.san))} is a mistake.</strong> Play on: Stockfish now plays at full strength to show you why. Stop whenever you like for the review.`, true);
        setActions([{ label: 'Stop and review', run: () => showReview() }, ...baseActions()]);
        afterAnyMove();
      } catch (e) {
        if (e.message === 'cancelled') return true;
        setStatus('Stockfish is not available, so the move could not be judged. The lesson move was ' + esc(moveLabel(ply, expected.san)) + '.', true);
        setActions([{ label: 'Take back and continue', run: () => { b.positions.pop(); b.cursor = b.length; b.sync(); b.setMovable(color === 'w' ? 'white' : 'black'); setActions(baseActions()); afterAnyMove(); } }, ...baseActions()]);
      }
      return true;
    };
    afterAnyMove();
    setLast('lesson-' + id, `${L.name}: replay of ${line.title}`, line.fens[line.fens.length - 1], { tab: 'lines', i: lineIdx });
  }

  // ---------- structures ----------
  function drawStructures() {
    const s = L.structures[sel.structures];
    pane.innerHTML = `<div class="card"><h2 style="margin-top:0">${esc(s.title)}</h2><p>${esc(s.text)}</p>
      <div class="split"><div><h3>Plans for White</h3><ul class="plans">${s.white.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
      <div><h3>Plans for Black</h3><ul class="plans">${s.black.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div></div>
      <p class="small muted">Reached after ${esc(numbered(s.sans))}</p></div>
      <h3>All structures</h3><div class="list">${L.structures.map((x, i) => `<button type="button" class="item${i === sel.structures ? ' on' : ''}" data-s="${i}"><span>${esc(x.title)}</span></button>`).join('')}</div>`;
    pane.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { sel.structures = +b.dataset.s; drawStructures(); }));
    board.load(s.sans, { cursor: 'end' });
    const shapes = toShapes(s.arrows, s.highlights);
    onBoardChange = b => b.setShapes(b.cursor === s.sans.length ? shapes : []);
    onBoardChange(board);
    setLast('lesson-' + id, `${L.name}: ${s.title}`, board.fen, { tab: 'structures', i: sel.structures });
  }

  // ---------- traps and mistakes ----------
  function drawTactics(kind) {
    const list = kind === 'traps' ? L.traps : L.mistakes;
    const t = list[sel[kind]];
    const intro = kind === 'traps' ? '<p class="small muted">"Set" traps are ones you set for your opponent; "avoid" traps are ones you must not fall into.</p>' : `<p class="small muted">Mistakes opponents often make against this opening, and how to punish them. Try them in Play with "Opponent makes a common mistake".</p>`;
    pane.innerHTML = `<div class="card"><h2 style="margin-top:0">${esc(t.title)}</h2>${t.kind ? `<p><span class="tag${t.kind === 'avoid' ? ' warn' : ''}">${t.kind === 'set' ? 'A trap you set' : 'A trap to avoid'}</span></p>` : ''}<div class="tstat" aria-live="polite"></div><h3>Why it is a mistake</h3><p>${esc(t.explain)}</p><h3>The punishment</h3><p>${esc(t.punish)}</p>
      <p class="small muted">${esc(numbered(t.sans))}</p>
      <div class="row"><button type="button" class="btn ghost" id="tnext">Next move ▶</button></div></div>
      ${intro}<div class="list">${list.map((x, i) => `<button type="button" class="item${i === sel[kind] ? ' on' : ''}" data-t="${i}"><span>${esc(x.title)}</span>${x.kind ? `<span class="tag${x.kind === 'avoid' ? ' warn' : ''}">${x.kind === 'set' ? 'Set' : 'Avoid'}</span>` : ''}</button>`).join('')}</div>`;
    pane.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { sel[kind] = +b.dataset.t; drawTactics(kind); }));
    pane.querySelector('#tnext').addEventListener('click', () => board.step(1));
    const st = pane.querySelector('.tstat');
    board.load(t.sans, { cursor: t.mistakePly });
    const mp = t.mistakePly;
    onBoardChange = b => {
      const i = b.cursor;
      let html, shapes = [];
      if (i < mp) html = `<p class="small muted">Step forward to reach the critical position.</p>`;
      else if (i === mp) { html = `<p><strong>Critical position.</strong> ${mp % 2 === 0 ? 'White' : 'Black'} is about to go wrong. Press ▶ to see the mistake.</p>`; }
      else if (i === mp + 1) { const p = b.positions[i]; html = `<p><strong>The mistake: ${esc(moveLabel(mp, p.san))}</strong></p>`; shapes = [{ orig: p.from, dest: p.to, brush: 'red' }]; }
      else if (i < t.sans.length) { const p = b.positions[i]; html = `<p>${esc(moveLabel(i - 1, p.san))}</p>`; }
      else { html = `<p><strong>Final position.</strong></p>`; shapes = toShapes(t.arrows, t.highlights); }
      st.innerHTML = html;
      b.setShapes(shapes);
    };
    onBoardChange(board);
    setLast('lesson-' + id, `${L.name}: ${t.title}`, board.fen, { tab: kind, i: sel[kind] });
  }

  const off = onProgress(() => { if (tab === 'lines' && !replay) { const listEl = pane.querySelector('.list'); if (listEl) { listEl.outerHTML = lineListHtml(); pane.querySelectorAll('[data-line]').forEach(b => b.addEventListener('click', () => { sel.lines = +b.dataset.line; drawLines(); })); } } });
  const last = getState().meta.last;
  if (last?.route === 'lesson-' + id && last.sub && ['lines', 'structures', 'traps', 'mistakes'].includes(last.sub.tab)) {
    const max = { lines: L.lines, structures: L.structures, traps: L.traps, mistakes: L.mistakes }[last.sub.tab].length;
    sel[last.sub.tab] = Math.min(last.sub.i | 0, max - 1);
    showTab(last.sub.tab, true);
  } else showTab('idea', true);
  return () => { off(); stopReplay(); board.destroy(); };
}
