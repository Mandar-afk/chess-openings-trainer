// Node wrapper around a native Stockfish binary, with a disk cache of evaluations.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';

const BIN = process.env.STOCKFISH || '/usr/games/stockfish';
const CACHE = new URL('./.evalcache.json', import.meta.url);
let cache = {};
try { if (existsSync(CACHE)) cache = JSON.parse(readFileSync(CACHE, 'utf8')); } catch { cache = {}; }
let dirty = 0;
export function saveCache() {
  if (!dirty) return;
  // merge with what other processes saved meanwhile
  let disk = {};
  try { if (existsSync(CACHE)) disk = JSON.parse(readFileSync(CACHE, 'utf8')); } catch {}
  cache = Object.assign(disk, cache);
  const tmp = new URL('./.evalcache.' + process.pid + '.tmp', import.meta.url);
  writeFileSync(tmp, JSON.stringify(cache));
  renameSync(tmp, CACHE);
  dirty = 0;
}

class Engine {
  constructor() {
    this.p = spawn(BIN, [], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.buf = '';
    this.waiters = [];
    this.p.stdout.on('data', d => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        for (const w of [...this.waiters]) w(line);
      }
    });
    this.send('uci'); this.send('setoption name Hash value 64'); this.send('setoption name Threads value 1');
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  until(pred, onLine) {
    return new Promise(res => {
      const w = line => { onLine && onLine(line); if (pred(line)) { this.waiters = this.waiters.filter(x => x !== w); res(line); } };
      this.waiters.push(w);
    });
  }
  async analyse(fen, depth, multipv = 1) {
    const lines = {};
    this.send('setoption name MultiPV value ' + multipv);
    this.send('position fen ' + fen);
    this.send('go depth ' + depth);
    await this.until(l => l.startsWith('bestmove'), l => {
      if (!l.startsWith('info') || !l.includes(' pv ')) return;
      const t = l.split(' ');
      const g = k => t[t.indexOf(k) + 1];
      if (+g('depth') < depth - 0) return; // keep only final-depth lines
      const mpv = l.includes(' multipv ') ? +g('multipv') : 1;
      let cp;
      if (t.includes('mate')) { const m = +g('mate'); cp = m > 0 ? 100000 - m : -100000 - m; }
      else cp = +g('cp');
      lines[mpv] = { cp, pv: t.slice(t.indexOf('pv') + 1) };
    });
    return Object.keys(lines).sort((a, b) => a - b).map(k => lines[k]);
  }
  quit() { this.send('quit'); }
}

export class Pool {
  constructor(n = +(process.env.SF_PROCS || 2)) { this.free = Array.from({ length: n }, () => new Engine()); this.q = []; this.all = [...this.free]; }
  async get() { if (this.free.length) return this.free.pop(); return new Promise(r => this.q.push(r)); }
  put(e) { const r = this.q.shift(); if (r) r(e); else this.free.push(e); }
  // Returns [{cp, pv:[uci...]}] from side-to-move point of view.
  async eval(fen, depth = +(process.env.SF_DEPTH || 18), multipv = 1) {
    const key = depth + '|' + multipv + '|' + fen;
    if (cache[key]) return cache[key];
    const e = await this.get();
    try { const r = await e.analyse(fen, depth, multipv); cache[key] = r; dirty++; if (dirty % 25 === 0) saveCache(); return r; }
    finally { this.put(e); }
  }
  close() { saveCache(); for (const e of this.all) e.quit(); }
}
