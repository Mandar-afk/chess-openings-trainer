// Loads the opening dataset, the lesson index and lesson files.
import { Chess } from 'chess.js';
import { epdOf, parseMoves } from './util.js';

let openings = null, byEpd = null, families = null, lessonIndex = null, coverage = null;
const lessonCache = new Map();

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

export async function loadOpenings() {
  if (openings) return openings;
  const list = await getJson('data/openings.json');
  openings = list.map((o, i) => ({ i, eco: o.e, name: o.n, sans: o.s.split(' '), epd: o.k, family: o.n.split(':')[0], lower: o.n.toLowerCase() }));
  byEpd = new Map(openings.map(o => [o.epd, o]));
  const fam = new Map();
  for (const o of openings) { if (!fam.has(o.family)) fam.set(o.family, []); fam.get(o.family).push(o); }
  families = [...fam.entries()].map(([name, items]) => ({ name, items })).sort((a, b) => a.name.localeCompare(b.name));
  return openings;
}
export const getFamilies = () => families;
export const openingAt = i => openings?.[i];
export const openingByEpd = epd => byEpd?.get(epd);

export async function loadLessonIndex() {
  if (lessonIndex) return lessonIndex;
  try { lessonIndex = await getJson('data/lessons/index.json'); } catch { lessonIndex = []; }
  try { coverage = await getJson('data/lesson-coverage.json'); } catch { coverage = {}; }
  return lessonIndex;
}
export const coveredBy = epd => coverage?.[epd];
export const lessonMeta = id => lessonIndex?.find(l => l.id === id);
export function lessonForFamily(family) { return lessonIndex?.find(l => (l.families || []).includes(family)); }

// The 22 openings in the order the user listed them (names for lessons still in progress).
export const PLANNED = [
  ['italian', 'Italian Game', 'white'], ['ruy-lopez', 'Ruy Lopez', 'white'], ['scotch', 'Scotch Game', 'white'], ['vienna', 'Vienna Game', 'white'],
  ['queens-gambit', "Queen's Gambit", 'white'], ['london', 'London System', 'white'], ['catalan', 'Catalan Opening', 'white'], ['english', 'English Opening', 'white'],
  ['sicilian', 'Sicilian Defence', 'black'], ['french', 'French Defence', 'black'], ['caro-kann', 'Caro-Kann Defence', 'black'], ['scandinavian', 'Scandinavian Defence', 'black'],
  ['pirc-modern', 'Pirc and Modern Defence', 'black'], ['petrov', "Petrov's Defence", 'black'],
  ['qgd', "Queen's Gambit Declined", 'black'], ['qga', "Queen's Gambit Accepted", 'black'], ['slav', 'Slav Defence', 'black'], ['semi-slav', 'Semi-Slav Defence', 'black'],
  ['nimzo-indian', 'Nimzo-Indian Defence', 'black'], ['kings-indian', "King's Indian Defence", 'black'], ['grunfeld', 'Grünfeld Defence', 'black'], ['dutch', 'Dutch Defence', 'black'],
];

// Lesson file with derived data: every move gets a `why` (inherited from an earlier line
// when the same move from the same position was explained there) and its EPD.
export async function loadLesson(id) {
  if (lessonCache.has(id)) return lessonCache.get(id);
  const L = await getJson(`data/lessons/${id}.json`);
  const whyMap = new Map();
  for (const line of L.lines) {
    const c = new Chess();
    line.fens = [c.fen()];
    for (const m of line.moves) {
      const key = epdOf(c) + '|' + m.san;
      if (m.why) { if (!whyMap.has(key)) whyMap.set(key, m.why); }
      else m.why = whyMap.get(key) || '';
      m.epd = epdOf(c);
      const mv = c.move(m.san);
      m.from = mv.from; m.to = mv.to;
      line.fens.push(c.fen());
    }
  }
  (L.traps ||= []).forEach(t => { t.section = 'trap'; }); (L.mistakes ||= []).forEach(t => { t.section = 'mistake'; });
  const tagged = [...L.traps, ...L.mistakes];
  L.tactics = new Map();
  for (const t of tagged) {
    const sans = parseMoves(t.moves); t.sans = sans;
    const c = new Chess();
    sans.forEach((s, i) => { if (i === t.mistakePly) L.tactics.set(epdOf(c) + '|' + s, t); c.move(s); });
  }
  for (const s of L.structures || []) s.sans = parseMoves(s.moves);
  L.whyMap = whyMap;
  lessonCache.set(id, L);
  return L;
}

// Deepest named opening along a list of FENs (walks back from the end).
export function nameForFens(fens) {
  if (!byEpd) return null;
  for (let i = fens.length - 1; i >= 0; i--) {
    const o = byEpd.get(epdOf(new Chess(fens[i])));
    if (o) return { ...o, atPly: i };
  }
  return null;
}
