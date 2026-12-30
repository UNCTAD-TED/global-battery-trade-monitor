// Reporting coverage: country x year matrix, filter strip and a live country-year panel.
import { h, link, downloadCSV, fmt } from './reportTools.js';
import { baselEntry, explain } from './readingAid.js';
import { flagUrl } from './economyFlag.js';
import './styles/baselCoverage.css';

const CODES = ['A1160', 'A1170', 'B1090'];
// Keep the original CSV labels separate from the plain-language display.
const STATES = [
  { name: 'No submission date', label: 'No date recorded', path: 'M5 12h14',
    help: 'No submission date or waste movement records were found here. This alone cannot establish whether the party submitted a report.' },
  { name: 'Dated, no waste rows', label: 'Date, no waste records', path: 'M5 3h9l5 5v13H5z M14 3v6h5',
    help: 'The register lists a submission date. The export and import tables contain no waste movement records in this dataset.' },
  { name: 'Other waste rows', label: 'No single-code match', path: 'M4 5h16v14H4z M4 10h16 M4 14.5h16 M10 10v9',
    help: 'The report contains waste export or import records. None lists a selected battery code on its own. A description may still mention batteries.' },
  { name: 'Selected code, no eligible rows', label: 'Code found, check details', path: 'M12 3 22 21H2z M12 9v5 M12 17.5v.1',
    help: 'A selected code appears, but no matching record has both a positive weight in tonnes and one identified foreign trading partner.' },
  { name: 'Eligible rows', label: 'Code, weight and partner', path: 'M4 12l5 5L20 6',
    help: 'At least one record has a single selected battery code, a positive weight in tonnes and one identified foreign partner. This does not confirm a matching shipment.' },
];
const linkNote = 'A report link is available, but the register gives no submission date. The main icon still describes the records.';
const icon = i => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = at(document.createElementNS(ns,'svg'), { viewBox:'0 0 24 24', 'aria-hidden':'true', class:'bcv-icon' });
  svg.append(at(document.createElementNS(ns,'path'),{d:STATES[i].path}));
  return svg;
};
const flagImage = iso => {
  const src = flagUrl(iso);
  return src ? at(h('img','economy-flag'),{src,alt:'',width:'16',height:'12',loading:'lazy'}) : null;
};
const DASH = '—';

const at = (node, attrs) => { for (const k in attrs) node.setAttribute(k, attrs[k]); return node; };
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

export function mountCoverage(root, data, params, change) {
  const years = data.years;
  const last = years[years.length - 1];
  const countries = [...data.countries].sort((a, b) => a.name.localeCompare(b.name));
  const regions = [...new Set(countries.map((c) => c.region).filter(Boolean))].sort();

  // Only reporting years present in the data are accepted; anything else is flagged and normalised.
  const prepYears = years.filter((y) => y >= 2016);
  const rawYear = (params.get('year') || '').trim();
  const py = /^\d{4}$/.test(rawYear) ? parseInt(rawYear, 10) : NaN;
  const badYear = rawYear !== '' && !years.includes(py);
  const rawPrep = (params.get('prepare') || '').trim();
  const pp = /^\d{4}$/.test(rawPrep) ? parseInt(rawPrep, 10) : NaN;
  const badPrep = rawPrep !== '' && !prepYears.includes(pp);
  const st = {
    year: years.includes(py) ? py : (years.includes(2024) ? 2024 : last),
    code: CODES.includes(params.get('code')) ? params.get('code') : 'all',
    region: regions.includes(params.get('region')) ? params.get('region') : '',
    search: (params.get('search') || '').trim(),
    iso: (params.get('iso') || '').trim().toUpperCase(),
    auto: !(params.get('iso') || '').trim(),
    prepare: prepYears.includes(pp) ? pp : 0,
    yearNote: [badYear ? `Year “${rawYear}” is not available.` : '', badPrep ? `Preparation year “${rawPrep}” is not available.` : ''].filter(Boolean).join(' '),
  };
  if (st.yearNote) st.yearNote += ` Showing ${st.year}${st.prepare ? ` and ${st.prepare}` : ''}.`;
  const scope = () => (st.code === 'all' ? CODES : [st.code]);
  const yIdx = () => years.indexOf(st.year);

  // Classify a cell for the selected code scope
  function classify(c) {
    let m = 0, e = 0;
    for (const k of scope()) {
      const a = (c.codes && c.codes[k]) || [];
      m += num(a[0]) + num(a[1]);
      e += num(a[2]) + num(a[3]);
    }
    const any = num(c.x) + num(c.m) > 0;
    return { m, e, any, s: e > 0 ? 4 : m > 0 ? 3 : any ? 2 : c.date ? 1 : 0, flag: !!c.url && !c.date };
  }

  // Build the matrix once, 190 rows by 25 columns
  const rows = countries.map((c) => {
    const th = h('th', 'bcv-rowh');
    const btn = at(h('button', 'bcv-name', h('span','bcv-party',flagImage(c.iso),c.name), h('span', 'bcv-iso', c.iso)), { type: 'button', tabindex: '-1' });
    th.append(btn);
    at(th, { scope: 'row' });
    const tr = h('tr', 'bcv-row', th);
    const tds = years.map((y, i) => {
      const td = at(h('td', 'bcv-c'), { role: 'gridcell', tabindex: '-1' });
      td._y = i;
      tr.append(td);
      return td;
    });
    const r = { c, tr, th, btn, tds, vis: true, hay: (c.name + ' ' + c.iso).toLowerCase() };
    btn._r = r;
    tds.forEach((td) => { td._r = r; });
    return r;
  });

  function paintCells() {
    for (const r of rows) {
      r.tds.forEach((td, i) => {
        const cell = r.c.cells[i];
        const k = classify({ ...cell, year: years[i] });
        const flag = k.flag;
        if (td.dataset.s !== String(k.s)) {
          td.replaceChildren(icon(k.s));
          if (flag) td.append(at(h('sup','bcv-link-mark','!'),{'aria-hidden':'true'}));
        }
        td.setAttribute('data-s', k.s);
        td.classList.toggle('is-flag', flag);
        const label = `${r.c.name}, ${years[i]}${years[i] === last ? ' (partial year)' : ''}. ${STATES[k.s].label}.`
          + (k.s >= 3 ? ` Matching records: ${fmt(k.m)}. Meeting all three criteria: ${fmt(k.e)}.` : '')
          + (flag ? ' A report link exists but no submission date.' : '');
        td._description = STATES[k.s].help + (flag ? ' ' + linkNote : '');
        td.setAttribute('aria-label', label);
        td.setAttribute('aria-description', td._description);
      });
    }
  }

  // Controls
  const ySel = at(h('select', 'bcv-sel', years.map((y) => at(h('option', '', y === last ? `${y} (partial)` : String(y)), { value: String(y) }))), { id: 'bcv-year' });
  const cSel = at(h('select', 'bcv-sel', [at(h('option', '', 'All three codes'), { value: 'all' }), ...CODES.map((k) => at(h('option', '', ({A1160:'A1160 · Lead-acid',A1170:'A1170 · Other waste batteries',B1090:'B1090 · Batteries meeting a specification'})[k]), { value: k }))]), { id: 'bcv-code' });
  const rSel = at(h('select', 'bcv-sel', [at(h('option', '', 'All regions'), { value: '' }), ...regions.map((r) => at(h('option', '', r), { value: r }))]), { id: 'bcv-region' });
  const sIn = at(h('input', 'bcv-in'), { id: 'bcv-search', type: 'search', placeholder: 'ISO code or name', autocomplete: 'off' });
  ySel.value = String(st.year); cSel.value = st.code; rSel.value = st.region; sIn.value = st.search;
  const field = (id, lbl, ctl) => h('div', 'bcv-field', at(h('label', 'bcv-lbl', lbl), { for: id }), ctl);
  const csvBtn = at(h('button', 'bcv-btn', 'Download CSV'), { type: 'button' });

  const prepSel = at(h('select', 'bcv-sel', at(h('option', '', 'Not selected'), { value: '' }),
    prepYears.map((y) => at(h('option', '', String(y)), { value: String(y) }))), { id: 'bcv-prepare' });
  prepSel.value = st.prepare ? String(st.prepare) : '';
  const guideBox = at(h('div', 'bcv-guide'), { hidden: '' });

  const topline = h('div', 'bcv-top');
  const note = h('p', 'bcv-note');
  const live = at(h('p', 'bcv-sr'), { 'aria-live': 'polite' });
  const notice = at(h('div', 'bcv-notice'), { role: 'status', hidden: '' });
  const nbtn = (t, fn) => { const b = at(h('button', 'bcv-nbtn', t), { type: 'button' }); b.addEventListener('click', fn); return b; };
  const emptyTxt = h('span', '', '');
  const emptyBtn = nbtn('Clear filters', () => clearFilters());
  const empty = at(h('p', 'bcv-empty', emptyTxt, ' ', emptyBtn), { hidden: '' });

  const legend = h('ul', 'bcv-legend',
    STATES.map((s, i) => h('li', 'bcv-key',
      at(h('span','bcv-sw bcv-c',icon(i)),{'data-s':i,'aria-hidden':'true'}), explain(s.label,s.help))),
    h('li', 'bcv-key', at(h('span','bcv-sw is-flag','!'),{'aria-hidden':'true'}),explain('Link without date',linkNote)));

  // Matrix table
  const yearBtns = years.map((y, i) => {
    const b = at(h('button', 'bcv-yr', y === last ? `${y}*` : String(y)), { type: 'button', 'aria-label': `Select ${y}${y === last ? ', partial year' : y <= 2015 ? ', earlier reporting format' : ''}`, tabindex: '-1' });
    b._i = i;
    return b;
  });
  const heads = yearBtns.map((b, i) => {
    const th = at(h('th', 'bcv-yh' + (years[i] <= 2015 ? ' is-early' : '') + (years[i] === last ? ' is-partial' : ''), b), { scope: 'col' });
    return th;
  });
  const corner = at(h('th', 'bcv-corner', explain('Party','A country or other party to the Basel Convention. The three letters identify it in the data.')), { scope: 'col' });
  const thead = h('thead', '', h('tr', '', corner, heads));
  const tbody = h('tbody', '', rows.map((r) => r.tr));
  const table = at(h('table', 'bcv-grid', thead, tbody), { role: 'grid', 'aria-label': 'Reporting coverage by party and year. Arrow keys move between cells.', 'aria-rowcount': String(rows.length + 1), 'aria-colcount': String(years.length + 1) });
  const wrap = at(h('div', 'bcv-wrap', table), { role: 'region', 'aria-label': 'Coverage matrix, scrollable' });

  const detail = at(h('section', 'bcv-detail'), { tabindex: '-1', 'aria-label': 'Selected party and year' });

  root.replaceChildren(h('div', 'bcv',
    h('p', 'bcv-lede', 'Start from a party’s original report, then check its records for ',
      baselEntry('A1160'), ', ', baselEntry('A1170'), ' or ', baselEntry('B1090'), '.'),
    h('div', 'bcv-controls',
      field('bcv-year', 'Report to review', ySel), field('bcv-prepare', 'Preparing for', prepSel), field('bcv-code', 'Battery code', cSel), field('bcv-region', 'Region', rSel), field('bcv-search', 'Search', sIn), csvBtn),
    guideBox, notice,
    topline, note, live,
    h('p', 'bcv-rule', 'Each number counts parties, not shipments. To compare a record, we need a single matching code, a positive weight and one foreign partner.'),
    h('div', 'bcv-layout',
      h('div', 'bcv-main', legend,
        h('p', 'bcv-hint', 'Select a cell for details. Hover or tap a label for help. * 2025 is incomplete.'), wrap, empty),
      detail),
    h('p', 'bcv-caveat', 'The 190 entries reflect the current roster. Historical membership varies. Missing records do not imply zero trade. Reporting for 2025 is incomplete. Reports from 2001 to 2015 use an earlier format.')));

  // State
  let vis = rows;
  let sel = { td: null, r: null, y: -1 };
  let entry = null;
  const hasElig = (r, i) => classify({ ...r.c.cells[i], year: years[i] }).e > 0;
  const known = () => (st.iso ? rows.find((x) => x.c.iso === st.iso) : null);

  function applyFilter() {
    const q = st.search.toLowerCase();
    vis = [];
    for (const r of rows) {
      r.vis = (!st.region || r.c.region === st.region) && (!q || r.hay.includes(q));
      r.tr.hidden = !r.vis;
      if (r.vis) vis.push(r);
    }
    empty.hidden = vis.length > 0;
    emptyTxt.textContent = `0 of ${fmt(rows.length)} parties match these filters.`;
    table.setAttribute('aria-rowcount', String(vis.length + 1));
  }

  function clearFilters() {
    st.region = ''; st.search = ''; rSel.value = ''; sIn.value = '';
    applyFilter(); sync(true);
  }
  function clearSelection() { st.iso = ''; st.auto = true; sync(true); }

  // An explicit party is never swapped for another; only an automatic default may move.
  function pickFocus() {
    if (st.iso && !st.auto) { const r = known(); return r && r.vis ? r : null; }
    let r = st.iso ? vis.find((x) => x.c.iso === st.iso) : null;
    if (!r) r = vis.find((x) => hasElig(x, yIdx())) || vis[0] || null;
    st.iso = r ? r.c.iso : '';
    st.auto = true;
    return r;
  }

  function renderNotice() {
    const msgs = [], btns = [];
    if (st.yearNote) msgs.push(st.yearNote);
    if (!st.auto && st.iso) {
      const r = known();
      if (!r) { msgs.push(`Party ${st.iso} is not in this extract.`); btns.push(nbtn('Clear selection', clearSelection)); }
      else if (!r.vis) {
        msgs.push(`${r.c.name} (${st.iso}) is hidden by filters.`
          + (vis.length === 1 ? ` One party matches: ${vis[0].c.name}. Press Enter in the search box to select it.` : ''));
        if (vis.length) btns.push(nbtn('Clear filters', clearFilters));
      }
    }
    notice.hidden = !msgs.length;
    notice.replaceChildren(...(msgs.length ? [h('span', '', msgs.join(' ')), ' ', ...btns] : []));
  }

  function stat(label, n, total, help) {
    return h('div', 'bcv-stat', h('b', 'bcv-n', fmt(n)), h('span', 'bcv-of', `of ${fmt(total)}`), h('span', 'bcv-sl', explain(label,help)));
  }

  function renderTop() {
    const i = yIdx();
    let d = 0, a = 0, m = 0, e = 0;
    for (const r of vis) {
      const cell = r.c.cells[i];
      const k = classify({ ...cell, year: st.year });
      if (cell.date) d++;
      if (k.any) a++;
      if (k.s >= 3) m++;
      if (k.s === 4) e++;
    }
    const n = vis.length;
    topline.replaceChildren(
      stat('Submission date listed', d, n, 'Parties with a date in the register for the selected reporting year. A missing date does not establish non-compliance.'),
      stat('Waste movements reported', a, n, `Parties with at least one export or import record for any type of waste in Basel Tables ${tables(st.year)[0]} or ${tables(st.year)[1]}.`),
      stat(st.code === 'all' ? 'Battery code found' : `Code ${st.code} found`, m, n, 'Parties with a record listing one selected battery code by itself. A mention in a description alone does not count.'),
      stat('Code, weight and partner', e, n, STATES[4].help));
    csvBtn.textContent = 'CSV · ' + n + (n === 1 ? ' party' : ' parties') + ' × ' + years.length + ' years';
    csvBtn.disabled = n === 0;
    note.textContent = st.year === last ? `${st.year} is partial. The selected parties have ${d} submission dates and ${vis.filter(r => r.c.cells[i].url).length} published report links.`
      : st.year <= 2015 ? `${st.year} uses the earlier reporting format.` : '';
    live.textContent = `${st.year}. ${fmt(d)} dates, ${fmt(a)} with waste rows, ${fmt(m)} code matches, ${fmt(e)} meeting all criteria, out of ${fmt(n)} parties.`;
  }

  let colCls = -1;
  function mark() {
    const r = pickFocus();
    const i = yIdx();
    if (entry) { entry.tabIndex = -1; entry = null; }
    if (sel.td) { sel.td.classList.remove('is-sel'); sel.td.removeAttribute('aria-selected'); sel.td.tabIndex = -1; sel.r.tr.classList.remove('is-row'); }
    if (colCls >= 0) { heads[colCls].classList.remove('is-col'); yearBtns[colCls].removeAttribute('aria-pressed'); for (const x of rows) x.tds[colCls].classList.remove('is-col'); }
    colCls = i;
    heads[i].classList.add('is-col'); yearBtns[i].setAttribute('aria-pressed', 'true');
    for (const x of rows) x.tds[i].classList.add('is-col');
    // keep one header button and one cell in the tab sequence
    yearBtns.forEach((b) => { b.tabIndex = -1; });
    yearBtns[i].tabIndex = 0;
    if (!r) {
      sel = { td: null, r: null, y: -1 };
      // No selection: keep the grid reachable through the first visible cell.
      if (vis[0]) { entry = vis[0].tds[i]; entry.tabIndex = 0; }
      return;
    }
    const td = r.tds[i];
    td.classList.add('is-sel'); td.setAttribute('aria-selected', 'true'); td.tabIndex = 0;
    r.tr.classList.add('is-row');
    sel = { td, r, y: i };
  }

  function reveal(td) {
    const w = wrap.getBoundingClientRect(), t = td.getBoundingClientRect();
    const lx = w.left + wrap.clientLeft + corner.offsetWidth, ty = w.top + wrap.clientTop + thead.offsetHeight;
    if (t.left < lx) wrap.scrollLeft -= lx - t.left; else if (t.right > w.left + wrap.clientLeft + wrap.clientWidth) wrap.scrollLeft += t.right - w.left - wrap.clientLeft - wrap.clientWidth;
    if (t.top < ty) wrap.scrollTop -= ty - t.top; else if (t.bottom > w.top + wrap.clientTop + wrap.clientHeight) wrap.scrollTop += t.bottom - w.top - wrap.clientTop - wrap.clientHeight;
  }

  function pushUrl() {
    const o = { year: st.year };
    // A suggested cell is not a reporter filter chosen by the reader.
    if (st.iso && !st.auto) o.iso = st.iso;
    if (st.code !== 'all') o.code = st.code;
    if (st.region) o.region = st.region;
    if (st.search) o.search = st.search;
    if (st.prepare) o.prepare = st.prepare;
    change(o);
  }

  const cnt = (v) => fmt(typeof v === 'number' ? v : null);
  const tables = (y) => (y <= 2015 ? [6, 7] : [4, 5]);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const niceDate = (s) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || '') || /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    if (!m) return s || '';
    const iso = m[1].length === 4;
    const d = +(iso ? m[3] : m[1]), mo = +m[2], y = iso ? m[1] : m[3];
    return mo >= 1 && mo <= 12 ? `${d} ${MON[mo - 1]} ${y}` : s;
  };
  const MANUAL = 'https://www.basel.int/Portals/4/download.aspx?d=UNEP-CHW-NationalReporting-Manual-2025.English.pdf';
  const FORMATS = 'https://www.basel.int/Countries/NationalReporting/Formatandmanualsfornationalreporting/tabid/8754/Default.aspx';
  const REPORT_LIST = 'https://ers.basel.int/eRSodataReports2/ReportBC_DashBoard.html';
  const DECISION = 'https://www.basel.int/Portals/4/download.aspx?d=UNEP-CHW-COP.17-BC-17-2.English.pdf';

  function renderGuide() {
    const p = st.prepare;
    guideBox.hidden = !p;
    if (!p) { guideBox.replaceChildren(); return; }
    const [tx, tm] = tables(p);
    guideBox.replaceChildren(
      h('p', '', h('strong', '', `${p} guidance`), ` · Table ${tx} for exports and Table ${tm} for imports. Figures below refer to ${st.year}.`),
      p >= 2025
        ? h('ul', '',
            h('li', '', link('Reporting tables ↗', MANUAL + '#page=34')),
            h('li', '', link('New optional question 3(h)(iii) on maritime transit ↗', MANUAL + '#page=23')),
            h('li', '', link('Column 6 guidance on weight received ↗', MANUAL + '#page=37')),
            h('li', '', link('Decision BC-17/2 ↗', DECISION)))
        : h('p', '', link(`Official ${p} format and manual ↗`, FORMATS)));
  }
  prepSel.addEventListener('change', () => { st.prepare = parseInt(prepSel.value, 10) || 0; renderGuide(); pushUrl(); });

  function renderDetail() {
    const r = sel.r;
    if (!r) {
      const kn = known();
      const t = !st.iso ? 'No party selected' : kn ? `${kn.c.name} is hidden by filters` : `${st.iso} is not in this extract`;
      detail.replaceChildren(h('h2', 'bcv-dh', t), h('p', 'bcv-dsub', 'Clear the filters or choose a party in the grid.'));
      return;
    }
    const c = r.c, cell = c.cells[sel.y], k = classify({ ...cell, year: st.year });
    const [tx, tm] = tables(st.year);
    const kv = (a, b) => [h('dt', '', a), h('dd', '', b)];
    const isInt = Number.isInteger;
    const cx = cell.candidateX, cm = cell.candidateM;
    const haveCand = isInt(cx) && isInt(cm);
    const allWaste = num(cell.x) + num(cell.m);
    const codeName = st.code === 'all' ? 'any of the three battery codes' : st.code;

    const nCand = haveCand ? cx + cm : -1;
    const candCell = (n, side, kind) => {
      if (!haveCand) return DASH;
      if (!(n > 0)) return cnt(n);
      const a = link(cnt(n), `#reports=records&year=${st.year}&iso=${encodeURIComponent(c.iso)}&tag=all&side=${side}`, '');
      return at(a, { 'aria-label': `${cnt(n)} ${kind} candidates for ${c.name}, ${st.year}. Open the records.` });
    };
    const row = (label, all, cand, side, kind) => h('tr', '', at(h('th', '', label), { scope: 'row' }), h('td', '', cnt(all)), h('td', '', candCell(cand, side, kind)));
    const summary = at(h('table', 'bcv-tbl bcv-sumtbl',
      h('caption', '', `${st.year} report, rows in the extract`),
      h('thead', '', h('tr', '', at(h('th', '', 'Direction'), { scope: 'col' }),
        at(h('th', '', explain('All waste rows', 'Every export or import entry in the report, for any type of waste.')), { scope: 'col' }),
        at(h('th', '', explain('Battery candidates', 'Rows picked out by any battery code or battery keyword in the description. A narrower exact match lists one selected code on its own.')), { scope: 'col' }))),
      h('tbody', '', row(`Table ${tx} · Exports`, cell.x, cx, 'X', 'export'), row(`Table ${tm} · Imports`, cell.m, cm, 'M', 'import'))), {});
    const distinction = haveCand && (nCand > 0 || k.m > 0)
      ? h('p', 'bcv-muted', `Candidates: any battery code or keyword (${fmt(nCand)}). Exact match: ${codeName} on its own (${fmt(k.m)}).`) : null;

    const codeHelp = {
      Code: 'Basel waste code. Hover a code for its meaning.',
      Exports: 'Export entries that list this code on its own.',
      Imports: 'Import entries that list this code on its own.',
      'Exports with weight and partner': 'Export entries with a positive weight in tonnes and one identified foreign partner.',
      'Imports with weight and partner': 'Import entries with a positive weight in tonnes and one identified foreign partner.',
    };
    const codeTbl = at(h('table', 'bcv-tbl',
      h('thead', '', h('tr', '', Object.keys(codeHelp).map((t) => at(h('th', '', explain(t, codeHelp[t])), { scope: 'col' })))),
      h('tbody', '', CODES.map((code) => {
        const a = (cell.codes && cell.codes[code]) || [];
        return h('tr', scope().includes(code) ? 'is-on' : '', at(h('th', '', baselEntry(code)), { scope: 'row' }), ...[0, 1, 2, 3].map((j) => h('td', '', cnt(a[j] === undefined ? 0 : a[j]))));
      }))), {});

    const recTag = st.code === 'all' ? 'exact' : st.code;
    const cmpOk = st.year >= 2022 && st.year <= 2024 && (st.code === 'all' || st.code === 'A1160');
    const links = h('ul', 'bcv-links',
      k.m ? h('li', '', link('Matched records for this party and year', `#reports=records&year=${st.year}&iso=${encodeURIComponent(c.iso)}&tag=${recTag}`, '')) : null,
      nCand !== 0 ? h('li', '', link('Search all candidate descriptions for this party', `#reports=records&year=${st.year}&iso=${c.iso}&tag=all`)) : null,
      cmpOk ? h('li', '', link(`Separate comparison: ${c.iso} in A1160 vs UN Comtrade${st.year === 2024 ? ' (2024 provisional)' : ''}`, `#compare=${st.year}&scope=all&search=${encodeURIComponent(c.iso)}&reporter=${encodeURIComponent(c.iso)}`, '')) : null);

    const statusLabel = value => !value ? DASH : ['VF', 'SL', 'AR', 'AR - FP', 'NO'].includes(value)
      ? explain(value, 'Table status as supplied by the Basel register. The register gives no definition for this code. See the record counts for data availability.')
      : value;
    const retrieved = data.extracted ? `Data retrieved ${niceDate(data.extracted)}.` : '';
    // The warning below already explains a link without a date, so the date line stays short.
    const dateLine = cell.date ? `Submission date on record: ${niceDate(cell.date)}. ${retrieved}`
      : k.flag ? (retrieved || 'No submission date recorded.')
      : `No submission date in this extract. ${retrieved}`;
    const xm = `${fmt(num(cell.x))} export and ${fmt(num(cell.m))} import`;
    const resultText = allWaste === 0 ? 'No waste rows in this extract. Check the original report to see whether the party explicitly reported no movements.'
      : haveCand && nCand === 0 ? `No battery candidates found among the report’s ${xm} waste records. This does not mean zero trade.`
      : k.s === 4 ? (k.m === 1 ? 'One record lists a matching code, a positive weight and one foreign partner.' : `${fmt(k.e)} of ${fmt(k.m)} matching records ${k.e === 1 ? 'meets' : 'meet'} the comparison criteria.`)
      : k.s === 3 ? `${fmt(k.m)} matching ${k.m === 1 ? 'record lists' : 'records list'} ${codeName}, but none has both a positive weight and one foreign partner.`
      : k.s === 2 ? `Across all waste types, the report lists ${xm} records. None lists ${codeName} on its own. This does not mean zero trade.`
      : STATES[k.s].help;

    detail.replaceChildren(...[
      h('h2', 'bcv-dh', flagImage(c.iso), c.name, h('span', 'bcv-iso', c.iso)),
      h('p', 'bcv-dsub', `${c.region || 'Region not stated'}, ${st.year}${st.year === last ? ' (partial year)' : ''}`),
      h('div', 'bcv-original',
        cell.url
          ? [link(`Open ${c.name}’s ${st.year} report ↗`, cell.url),
            h('p', 'bcv-muted', `On the first page, choose Table ${tx} for exports or Table ${tm} for imports.`)]
          : [h('p', 'bcv-nolink', 'No direct report link in this extract.'),
            h('p', 'bcv-muted', link('Find it in the official report list ↗', REPORT_LIST))]),
      cell.url ? h('p', 'bcv-muted bcv-officiallist', link('Official report list ↗', REPORT_LIST)) : null,
      h('p', 'bcv-dates', dateLine.trim()),
      k.flag ? h('p', 'bcv-warn', 'The register links to a report but lists no submission date.') : null,
      st.year <= 2015 ? h('p', 'bcv-muted', 'Reports to 2015 use the earlier format: Table 6 for exports and Table 7 for imports.') : null,

      link('View this party across years →', `#reports=national&year=${st.year}&iso=${encodeURIComponent(c.iso)}`, 'bcv-party-years'),
      summary,
      distinction,
      h('p', 'bcv-badge', at(h('span', 'bcv-sw bcv-c', icon(k.s)), { 'data-s': k.s, 'aria-hidden': 'true' }), explain(STATES[k.s].label, STATES[k.s].help)),
      h('p', 'bcv-result', resultText),

      h('details', 'bcv-more', h('summary', '', 'Records by battery code'),
        h('p', 'bcv-muted', 'Only rows listing one of these codes on its own. Each row is a report entry, not necessarily one shipment.'),
        h('div', 'bcv-tblwrap', codeTbl)),
      h('details', 'bcv-more', h('summary', '', 'Register details'),
        h('dl', 'bcv-dl',
          kv(explain('Status register', 'Date in the separate reporting status register. It can differ from the submission date.'), cell.status ? niceDate(cell.status) : DASH),
          kv(explain('Export table status', `Status recorded for Table ${tx}, which covers waste exports.`), statusLabel(cell.xs)), kv(explain('Import table status', `Status recorded for Table ${tm}, which covers waste imports.`), statusLabel(cell.ms)),
          kv(explain('UN Comtrade, all goods', 'Availability of customs data for all goods in this year. This does not establish whether batteries were traded.'), ({ XM: 'Exports and imports', X: 'Exports', M: 'Imports' })[cell.ct] || DASH),
          kv(explain('HS version', 'Edition of the Harmonized System used for customs statistics in UN Comtrade.'), ({ H2: '2002', H3: '2007', H4: '2012', H5: '2017', H6: '2022' })[cell.hs] || cell.hs || DASH)),
        h('p', 'bcv-muted', 'Table status codes come from the Basel register.')),

      ...(links.childElementCount ? [h('h3', 'bcv-h3', 'Explore the data'), links] : []),
    ].filter(Boolean));
  }

  function sync(push) {
    if (push) st.yearNote = '';
    mark(); renderTop(); renderDetail(); renderGuide(); renderNotice();
    if (push) { pushUrl(); if (sel.td) reveal(sel.td); }
  }

  function select(r, i, opts = {}) {
    st.iso = r.c.iso; st.auto = false; st.year = years[i];
    ySel.value = String(st.year);
    sync(true);
    const td = r.tds[i];
    if (opts.focus) td.focus({ preventScroll: true });
    reveal(td);
    if (opts.detail && window.matchMedia('(max-width: 900px)').matches) detail.focus();
  }

  // Events
  // Share one tooltip across all years. Hovering must never change the selection.
  const tip = at(h('div','bcv-cell-tip'),{role:'tooltip',hidden:''});
  root.querySelector('.bcv-main').append(tip);
  let shown, cleanup;
  function hideCell() {
    cleanup?.abort();
    shown = null;
    tip.hidden = true;
  }
  function showCell(td) {
    if (!td || td === shown) return;
    hideCell();
    shown = td;
    tip.replaceChildren(h('strong','',td.getAttribute('aria-label')),td._description);
    tip.hidden = false;
    const b = td.getBoundingClientRect();
    tip.style.left = Math.max(8,Math.min(b.left,wrap.getBoundingClientRect().right-tip.offsetWidth,innerWidth-tip.offsetWidth-12))+'px';
    tip.style.top = (b.top > tip.offsetHeight + 14 ? b.top - tip.offsetHeight - 7 : b.bottom + 7)+'px';
    cleanup = new AbortController();
    const opts = {capture:true,signal:cleanup.signal};
    document.addEventListener('scroll',hideCell,opts);
    window.addEventListener('resize',hideCell,opts);
    document.addEventListener('keydown',e=>{
      if (e.key === 'Escape') { hideCell(); e.stopPropagation(); }
    },opts);
    document.addEventListener('pointerdown',hideCell,opts);
    window.addEventListener('hashchange',hideCell,opts);
  }
  table.addEventListener('pointermove',e=>{
    if (e.pointerType !== 'mouse') return;
    const td = e.target.closest('td.bcv-c');
    if (td) showCell(td);
    else if (shown) hideCell();
  });
  table.addEventListener('pointerleave',hideCell);
  table.addEventListener('focusin',e=>{
    if (e.target.matches('td.bcv-c:focus-visible')) showCell(e.target);
  });
  table.addEventListener('focusout',hideCell);
  wrap.addEventListener('click', (e) => {
    const td = e.target.closest('td.bcv-c');
    if (td) return select(td._r, td._y, { focus: true, detail: true });
    const yb = e.target.closest('.bcv-yr');
    if (yb && sel.r) return select(sel.r, yb._i, { focus: false });
    if (yb) { st.year = years[yb._i]; ySel.value = String(st.year); sync(true); return; }
    const nb = e.target.closest('.bcv-name');
    if (nb) select(nb._r, yIdx(), { focus: true, detail: true });
  });
  wrap.addEventListener('keydown', (e) => {
    const td = e.target.closest && e.target.closest('td.bcv-c');
    if (!td) return;
    const r = td._r;
    let ri = vis.indexOf(r), yi = td._y;
    switch (e.key) {
      case 'ArrowLeft': yi--; break;
      case 'ArrowRight': yi++; break;
      case 'ArrowUp': ri--; break;
      case 'ArrowDown': ri++; break;
      case 'PageUp': ri -= 8; break;
      case 'PageDown': ri += 8; break;
      case 'Home': if (e.ctrlKey) ri = 0; else yi = 0; break;
      case 'End': if (e.ctrlKey) ri = vis.length - 1; else yi = years.length - 1; break;
      case 'Enter': case ' ': e.preventDefault(); select(r, yi, { focus: true, detail: true }); return;
      default: return;
    }
    e.preventDefault();
    ri = Math.max(0, Math.min(vis.length - 1, ri)); yi = Math.max(0, Math.min(years.length - 1, yi));
    select(vis[ri], yi, { focus: true });
  });
  ySel.addEventListener('change', () => { st.year = parseInt(ySel.value, 10); sync(true); if (sel.td) reveal(sel.td); });
  cSel.addEventListener('change', () => { st.code = cSel.value; paintCells(); sync(true); });
  rSel.addEventListener('change', () => { st.region = rSel.value; applyFilter(); sync(true); });
  sIn.addEventListener('input', () => { st.search = sIn.value.trim(); applyFilter(); sync(true); });
  // A unique visible match can be confirmed with Enter.
  sIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && vis.length === 1) { e.preventDefault(); select(vis[0], yIdx(), { focus: true }); }
  });

  csvBtn.addEventListener('click', () => {
    const head = ['iso', 'name', 'region', 'year', 'partial_year', 'submission_date', 'report_url', 'report_status', 'export_table_status', 'import_table_status', 'comtrade_status', 'hs_version',
      'all_waste_export_rows', 'all_waste_import_rows',
      ...CODES.flatMap((k) => [`${k}_export_rows`, `${k}_import_rows`, `${k}_eligible_export_rows`, `${k}_eligible_import_rows`]),
      'selected_code', 'selected_matched_rows', 'selected_eligible_rows', 'coverage_state', 'link_without_date', 'region_filter', 'search_filter', 'extracted'];
    const out = [];
    for (const r of vis) {
      r.c.cells.forEach((cell, i) => {
        const k = classify({ ...cell, year: years[i] });
        out.push([r.c.iso, r.c.name, r.c.region, years[i], years[i] === last ? 'yes' : 'no', cell.date || '', cell.url || '', cell.status || '', cell.xs || '', cell.ms || '', cell.ct || '', cell.hs || '',
          cell.x, cell.m,
          ...CODES.flatMap((code) => { const a = (cell.codes && cell.codes[code]) || []; return [0, 1, 2, 3].map((j) => num(a[j])); }),
          st.code, k.m, k.e, STATES[k.s].name, k.flag ? 'yes' : 'no', st.region, st.search, data.extracted]);
      });
    }
    downloadCSV(`reporting-coverage-${st.code}-${vis.length}-parties.csv`, head, out);
  });

  applyFilter();
  paintCells();
  sync(false);
  if (badYear || badPrep) pushUrl();
  // Layout can change after loading fonts or switching to a narrow window.
  // ResizeObserver is scoped to this element so it can be collected on navigation.
  new ResizeObserver(() => {
    if (sel.td && wrap.clientWidth) reveal(sel.td);
  }).observe(wrap);
  if (sel.td) requestAnimationFrame(() => {
    if (!sel.td || !wrap.isConnected) return;
    wrap.scrollTop = Math.max(0, sel.r.tr.offsetTop - wrap.clientHeight / 3);
    wrap.scrollLeft = Math.max(0, sel.td.offsetLeft - (wrap.clientWidth + corner.offsetWidth) / 2);
    reveal(sel.td);
  });
  // Back-navigation: remember scroll/open details before leaving through a same-tab internal link,
  // and restore only when returning to that exact hash (state lives in the history entry itself).
  const pagesEl = document.getElementById('pages');
  const mores = () => [...root.querySelectorAll('details.bcv-more')];
  root.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download') || a.origin !== location.origin) return;
    history.replaceState({
      ...(history.state || {}),
      bcvBack: {
        hash: location.hash, page: pagesEl ? pagesEl.scrollTop : 0,
        top: wrap.scrollTop, left: wrap.scrollLeft, more: mores().map((d) => d.open),
      },
    }, '');
  });
  const back = history.state && history.state.bcvBack;
  if (back && back.hash === location.hash) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!root.isConnected || !wrap.isConnected || back.hash !== location.hash) return;
    mores().forEach((d, i) => { if (back.more[i]) d.open = true; });
    wrap.scrollTop = back.top;
    wrap.scrollLeft = back.left;
    if (pagesEl) pagesEl.scrollTop = back.page;
  }));
}
