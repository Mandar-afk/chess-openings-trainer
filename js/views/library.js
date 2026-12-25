import { esc, parseMoves } from '../util.js';
import { loadOpenings, getFamilies, coveredBy, lessonForFamily } from '../data.js';

let lastQuery = '', lastFilter = false;

function itemHtml(o) {
  const cov = coveredBy(o.epd);
  return `<a class="item" href="#opening-${o.i}"><span><span class="eco">${esc(o.eco)}</span> ${esc(o.name)}<span class="sub">${esc(o.sans.slice(0, 12).join(' '))}${o.sans.length > 12 ? ' …' : ''}</span></span>${cov ? '<span class="tag">Full lesson</span>' : '<span class="tag plain">Moves only</span>'}</a>`;
}

export async function render(root) {
  const openings = await loadOpenings();
  root.innerHTML = `<h1>Opening library</h1>
    <p class="muted">${openings.length} named openings and variations from the lichess chess-openings dataset. Search by name, ECO code (like C50) or moves (like 1.e4 e5 2.Nf3).</p>
    <div class="row" style="margin:10px 0"><input id="q" type="search" placeholder="Search name, ECO or moves" aria-label="Search openings" style="flex:1 1 260px">
    <label class="row small"><input id="flt" type="checkbox" style="width:22px;height:22px"> Only lines with a full lesson</label></div>
    <div id="res"></div>`;
  const q = root.querySelector('#q'), flt = root.querySelector('#flt'), res = root.querySelector('#res');
  q.value = lastQuery; flt.checked = lastFilter;
  function search() {
    lastQuery = q.value; lastFilter = flt.checked;
    const text = q.value.trim();
    const keep = o => !flt.checked || coveredBy(o.epd);
    if (!text) {
      res.innerHTML = getFamilies().map((f, fi) => {
        const items = f.items.filter(keep);
        if (!items.length) return '';
        const lesson = lessonForFamily(f.name);
        return `<details class="fam" data-f="${fi}"><summary><strong>${esc(f.name)}</strong> <span class="count">${items.length}</span>${lesson ? ' <span class="tag">Lesson</span>' : ''}</summary><div class="list"></div></details>`;
      }).join('') || '<p class="muted">Nothing matches.</p>';
      return;
    }
    let hits;
    const eco = /^[a-e]\d{0,2}$/i.test(text);
    const moves = parseMoves(text);
    const looksMoves = /^(\d+\.|[a-h][1-8]\b|[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|O-O)/.test(text) && moves.length > 0;
    if (eco) hits = openings.filter(o => o.eco.toLowerCase().startsWith(text.toLowerCase()));
    else if (looksMoves) hits = openings.filter(o => moves.length <= o.sans.length && moves.every((m, i) => o.sans[i] === m || o.sans[i].replace(/[+#]/g, '') === m.replace(/[+#]/g, '')));
    else { const words = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/); hits = openings.filter(o => { const n = o.lower.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return words.every(w => n.includes(w)); }); }
    hits = hits.filter(keep);
    if (looksMoves) hits.sort((a, b) => a.sans.length - b.sans.length);
    else if (!eco) hits.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
    const shown = hits.slice(0, 150);
    res.innerHTML = `<p class="muted small">${hits.length} match${hits.length === 1 ? '' : 'es'}${hits.length > 150 ? ', showing the first 150' : ''}.</p><div class="list">${shown.map(itemHtml).join('')}</div>`;
  }
  res.addEventListener('toggle', e => {
    const d = e.target; if (!d.matches?.('details.fam') || !d.open) return;
    const list = d.querySelector('.list'); if (list.childElementCount) return;
    const f = getFamilies()[+d.dataset.f];
    list.innerHTML = f.items.filter(o => !flt.checked || coveredBy(o.epd)).map(itemHtml).join('');
  }, true);
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 150); });
  flt.addEventListener('change', search);
  search();
  q.focus({ preventScroll: true });
}
