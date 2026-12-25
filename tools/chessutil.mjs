import { Chess } from '../lib/chess.js';
// EPD key: placement, side, castling, en-passant square only if an en-passant capture is legal.
export function epdOf(c) {
  const f = c.fen().split(' ');
  let ep = f[3];
  if (ep !== '-') {
    const ok = c.moves({ verbose: true }).some(m => m.flags.includes('e'));
    if (!ok) ep = '-';
  }
  return [f[0], f[1], f[2], ep].join(' ');
}
export function parsePgnMoves(pgn) {
  return pgn.replace(/\{[^}]*\}/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
}
export function play(sans, fen) {
  const c = fen ? new Chess(fen) : new Chess();
  const list = typeof sans === 'string' ? parsePgnMoves(sans) : sans;
  for (const s of list) c.move(s);
  return c;
}
