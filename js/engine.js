// Stockfish in a Web Worker (WASM lite single-threaded build, ASM.js fallback).
// All work goes through a queue so only one search runs at a time.

// "local": engine files served next to the app (engine/). "cdn": the same pinned stockfish.js 19.0.2
// build loaded from jsDelivr inside a blob worker (the wasm path is passed in the worker URL hash).
const CDN = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/';
function blobWorkerUrl(script, hash) {
  const u = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(script)});`], { type: 'text/javascript' }));
  return hash ? u + '#' + encodeURIComponent(hash) : u;
}
const CDN_MODE = typeof window !== 'undefined' && window.COT_ENGINE_SOURCE === 'cdn';
const WASM = CDN_MODE ? () => blobWorkerUrl(CDN + 'stockfish-19-lite-single.js', CDN + 'stockfish-19-lite-single.wasm') : 'engine/stockfish-19-lite-single.js';
const ASM = CDN_MODE ? () => blobWorkerUrl(CDN + 'stockfish-19-asm.js') : 'engine/stockfish-19-asm.js';
export const MIN_ELO = 1350, MAX_ELO = 3190, DEFAULT_ELO = 1500;

class Engine {
  constructor() {
    this.worker = null; this.kind = null; this.ready = null;
    this.listeners = new Set(); this.queue = Promise.resolve(); this.gen = 0; this.busy = false;
    this.status = 'idle';
  }
  start() {
    if (this.ready) return this.ready;
    this.ready = this._boot(WASM, 'wasm', 12000).catch(() => this._boot(ASM, 'asm', 30000)).catch(e => { this.status = 'failed'; throw e; });
    return this.ready;
  }
  _boot(url, kind, timeout) {
    return new Promise((resolve, reject) => {
      let w;
      try { w = new Worker(typeof url === 'function' ? url() : url); } catch (e) { reject(e); return; }
      const t = setTimeout(() => { w.terminate(); reject(new Error('timeout')); }, timeout);
      w.onerror = e => { clearTimeout(t); w.terminate(); reject(e); };
      w.onmessage = e => {
        const text = typeof e.data === 'string' ? e.data : String(e.data);
        for (const line of text.split('\n')) {
          if (line.trim() === 'uciok') {
            clearTimeout(t);
            this.worker = w; this.kind = kind; this.status = 'ready';
            w.onmessage = ev => { const s = typeof ev.data === 'string' ? ev.data : String(ev.data); for (const l of s.split('\n')) if (l) for (const f of [...this.listeners]) f(l.trim()); };
            w.onerror = () => { this.status = 'failed'; };
            this.send('setoption name Hash value 16');
            this.send('isready');
            resolve(kind);
          }
        }
      };
      w.postMessage('uci');
    });
  }
  send(cmd) { this.worker?.postMessage(cmd); }
  // Drops every queued search and stops the running one.
  cancelAll() { this.gen++; if (this.busy) this.send('stop'); }
  _enqueue(fn) {
    const gen = this.gen;
    const p = this.queue.then(async () => {
      if (gen !== this.gen) throw new Error('cancelled');
      await this.start();
      this.busy = true;
      try { return await fn(); } finally { this.busy = false; }
    });
    this.queue = p.catch(() => {});
    return p.then(r => { if (gen !== this.gen) throw new Error('cancelled'); return r; });
  }
  _search(fen, go, { multipv = 1, elo = null } = {}) {
    return new Promise(resolve => {
      const lines = {};
      const on = l => {
        if (l.startsWith('info') && l.includes(' pv ')) {
          const t = l.split(' ');
          const g = k => t[t.indexOf(k) + 1];
          const mpv = t.includes('multipv') ? +g('multipv') : 1;
          let cp;
          if (t.includes('mate')) { const m = +g('mate'); cp = m > 0 ? 100000 - m : -100000 - m; }
          else if (t.includes('cp')) cp = +g('cp'); else return;
          if (t.includes('lowerbound') || t.includes('upperbound')) return;
          lines[mpv] = { cp, depth: +g('depth'), pv: t.slice(t.indexOf('pv') + 1) };
        } else if (l.startsWith('bestmove')) {
          this.listeners.delete(on);
          const best = l.split(' ')[1];
          const out = Object.keys(lines).sort((a, b) => a - b).map(k => lines[k]);
          if (!out.length && best && best !== '(none)') out.push({ cp: 0, depth: 0, pv: [best] });
          resolve({ best: best === '(none)' ? null : best, lines: out });
        }
      };
      this.listeners.add(on);
      if (elo && elo < MAX_ELO) { this.send('setoption name UCI_LimitStrength value true'); this.send('setoption name UCI_Elo value ' + Math.max(1320, Math.round(elo))); }
      else this.send('setoption name UCI_LimitStrength value false');
      this.send('setoption name MultiPV value ' + multipv);
      this.send('position fen ' + fen);
      this.send('go ' + go);
    });
  }
  // Analysis at full strength. Returns lines [{cp, pv}] with cp from the side to move.
  analyse(fen, { depth = 12, movetime = null, multipv = 1 } = {}) {
    return this._enqueue(() => {
      const go = this.kind === 'asm' ? 'movetime ' + (movetime || 1500) : (movetime ? `depth ${depth} movetime ${movetime}` : 'depth ' + depth);
      return this._search(fen, go, { multipv });
    }).then(r => r.lines);
  }
  // A move to play at a given strength (MAX_ELO = full strength).
  bestMove(fen, { elo = MAX_ELO, movetime = 700 } = {}) {
    return this._enqueue(() => this._search(fen, 'movetime ' + (this.kind === 'asm' ? Math.max(movetime, 1200) : movetime), { elo })).then(r => r.best);
  }
}

export const engine = new Engine();
