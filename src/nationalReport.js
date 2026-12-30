// National report view: one party's year strip and its export / import battery-candidate rows.
import { h, link, fmt } from './reportTools.js';
import { profileHash } from './profileSearch.js';
import { flagUrl } from './economyFlag.js';
import { explain } from './readingAid.js';
import './styles/nationalReport.css';

const CODES = ['A1160', 'A1170', 'B1090'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Date and link are independent register fields; each combination is its own state.
const STATES = {
  both: { short: 'Date + link', long: 'Submission date and report link both listed.' },
  date: { short: 'Date only', long: 'Submission date listed, but no report link.' },
  link: { short: 'Link only', long: 'Report link listed, but no submission date in the register.' },
  none: { short: 'Not listed', long: 'Neither a submission date nor a report link is listed in this extract.' },
};

const isCount = v => Number.isInteger(v) && v >= 0;
const sum = (cell, i) => CODES.reduce((n, k) => n + (Number(cell.codes?.[k]?.[i]) || 0), 0);
const tables = y => (y <= 2015 ? [6, 7] : [4, 5]);
const stateOf = c => (c.date && c.url ? 'both' : c.date ? 'date' : c.url ? 'link' : 'none');

function niceDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || '');
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${+m[1]} ${MON[+m[2] - 1]} ${m[3]}` : (s || '');
}

function flag(iso) {
  const src = flagUrl(iso);
  if (!src) return null;
  const img = h('img', 'economy-flag nr-flag');
  img.src = src; img.alt = ''; img.width = 24; img.height = 18;
  return img;
}

const LIST_URL = 'https://ers.basel.int/eRSodataReports2/ReportBC_DashBoard.html';
const hasRows = c => !!c && ((isCount(c.x) && c.x > 0) || (isCount(c.m) && c.m > 0));
// No date, no link and no rows: the extract says nothing about this year.
const isBlank = c => !c || (!c.date && !c.url && !hasRows(c));

const set = (el, attrs) => { for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };

// Focus survives the shell's re-render when a keyboard user changed the selection.
let refocus = null;

export function nationalReport({ data, country, year, side, setYear, setSide, detail }) {
  const years = data.years;
  const last = years[years.length - 1];
  const cells = new Map(country.cells.map(c => [c.year, c]));
  const cell = cells.get(year);
  const [tx, tm] = tables(year);

  /* ---------- Top: party, year, original report ---------- */
  const state = cell ? stateOf(cell) : 'none';
  const blank = isBlank(cell);
  const dateText = cell?.date ? `Submission date on record: ${niceDate(cell.date)}` : 'No submission date in the register';
  const open = cell?.url
    ? link(`Open ${year} original report ↗`, cell.url, 'nr-open')
    : link('Open official report list ↗', LIST_URL, 'nr-open');

  const previous=history.state?.fromProfile;
  const prior=new URLSearchParams(previous?.slice(1));
  const returning=prior.get('iso')===country.iso && Number(prior.get('year'))===year;
  const profile=link(returning?'← Country profile':'Country profile →',
      returning?previous:profileHash(country.iso,year,null,null,side),'profile-link');
  if(returning) profile.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();history.back();
  };
  const top = h('header', 'nr-top',
    h('div', 'nr-who',
      flag(country.iso),
      h('h2', 'nr-name', country.name),
      h('span', 'nr-iso', country.iso),
      h('span', 'nr-year', String(year)),
      year === last ? h('span', 'nr-partial', 'Partial year') : null,
      profile),
    h('div', 'nr-act',
      open,
      cell?.url ? h('p', 'nr-hint', `In the report, choose Table ${tx} for exports or Table ${tm} for imports.`)
        : h('p', 'nr-hint', `No direct ${year} link in this extract. Find the party in the official list.`)),
    h('p', 'nr-facts',
      h('span', 'nr-fact', blank ? 'No report date, link or waste rows in this extract.' : dateText),
      cell && state === 'link' ? h('span', 'nr-fact nr-fact-note', 'A missing date does not mean the report was not submitted.') : null,
      year <= 2015 ? h('span', 'nr-fact nr-fact-note', 'Earlier format: Table 6 exports, Table 7 imports.') : null));

  /* ---------- Year strip ---------- */
  // Both directions use the same scale. Position encodes direction, never a signed quantity.
  const peak = Math.max(1, ...years.flatMap(y => {
    const c = cells.get(y);
    return [c?.x, c?.m].filter(isCount);
  }));
  const half = (direction, count) => {
    const bar = isCount(count) && count > 0
      ? set(h('i', 'nr-bar nr-seg-' + direction), { style: `height:${100 * count / peak}%` })
      : null;
    return set(h('span', 'nr-half nr-' + direction,
      h('span', 'nr-cnt', isCount(count) ? fmt(count) : '–'),
      h('span', 'nr-plot', bar)), { 'aria-hidden': 'true' });
  };
  const btns = years.map(y => {
    const c = cells.get(y);
    const st = c ? stateOf(c) : 'none';
    const empty = isBlank(c);
    const x = empty ? null : c.x;
    const m = empty ? null : c.m;
    const describe = n => isCount(n) ? fmt(n) : 'unavailable';
    const label = `${y}${y === last ? ', partial year' : ''}. `
      + (empty ? 'No report date, link or waste rows in this extract.'
        : `All waste types. Export rows: ${describe(x)}. Import rows: ${describe(m)}. ${STATES[st].long}`);
    const b = h('button', `nr-yr is-${st}${y === year ? ' is-sel' : ''}`,
      half('x', x), half('m', m),
      h('span', 'nr-y', y === last ? `${y}*` : String(y)));
    set(b, { type: 'button', 'data-year': String(y), title: label, 'aria-label': label, 'aria-pressed': String(y === year), tabindex: y === year ? '0' : '-1' });
    return b;
  });
  const strip = set(h('div', 'nr-strip', btns), { role: 'group', 'aria-label': 'Report rows by year for all waste types. Exports above the line, imports below.' });
  const axis = set(h('div', 'nr-axis',
    h('span', 'nr-axis-x', 'Export rows ↑'),
    h('span', 'nr-axis-m', 'Import rows ↓'),
    h('span', 'nr-y', 'Year')), { 'aria-hidden': 'true' });
  const chart = h('div', 'nr-chart', axis, strip);

  const sel = set(h('select', 'nr-ysel'), { 'aria-label': 'Choose reporting year' });
  for (const y of years) {
    const o = h('option', '', y === last ? `${y} (partial)` : String(y));
    o.value = String(y);
    if (y === year) o.selected = true;
    sel.append(o);
  }
  sel.addEventListener('change', () => {
    const y = Number(sel.value);
    refocus = { select: true };
    if (y !== year) setYear(y);
  });

  strip.addEventListener('click', e => {
    const b = e.target.closest('.nr-yr');
    if (!b) return;
    const y = Number(b.dataset.year);
    if (y !== year && e.detail === 0) refocus = { year: y };
    if (y !== year) setYear(y);
  });
  strip.addEventListener('keydown', e => {
    const b = e.target.closest('.nr-yr');
    if (!b) return;
    const i = btns.indexOf(b);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: btns.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const n = btns[Math.max(0, Math.min(btns.length - 1, to))];
    for (const x of btns) x.tabIndex = x === n ? 0 : -1;
    n.focus({ preventScroll: true });
    // Keep the focused button visible without moving the page.
    const pad = 8, l = n.offsetLeft, r = l + n.offsetWidth;
    if (l - pad < strip.scrollLeft) strip.scrollLeft = Math.max(0, l - pad);
    else if (r + pad > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = r + pad - strip.clientWidth;
  });

  const key = h('p', 'nr-key',
    '0 = no rows extracted · – = unavailable · * ' + last + ' is a partial year');

  const scrollHint = h('span', 'nr-scrollhint', 'Scroll sideways or choose a year above.');
  const stripHead = h('div', 'nr-sh',
    h('h3', 'nr-h', 'All waste types by year'),
    h('label', 'nr-ypick', sel),
    h('p', 'nr-sub', 'Counts of rows in the national report. One row can cover several shipments.'),
    scrollHint);

  /* ---------- Side rows ---------- */
  const rows = h('div', 'nr-rows');
  // strict = one selected code, positive weight and one foreign partner (the directory's count).
  const sideRow = (code, label, tbl, all, cand, strict) => {
    const have = isCount(all) && isCount(cand);
    const open = side === code;
    let main, flow, sub;

    if (!have) {
      main = h('span', 'nr-num is-na', '–');
      flow = h('span', 'nr-of', 'Counts unavailable');
      sub = h('span', 'nr-line', 'This extract has no row counts for this table and year.');
    } else {
      main = h('span', 'nr-num' + (cand === 0 ? ' is-zero' : ''), fmt(cand));
      flow = h('span', 'nr-of', `of ${fmt(all)} ${code === 'X' ? 'export' : 'import'} ${all === 1 ? 'row' : 'rows'}`);
      sub = all === 0
        ? h('span', 'nr-line nr-zero', 'No rows in the extract for this table. The date or link alone does not show whether trade occurred.')
        : cand === 0
          ? h('span', 'nr-line nr-zero', 'No matches in the extracted rows. Trade may still have occurred.')
          : h('span', 'nr-line', h('b', '', fmt(strict)), ' with a single code, weight and partner',
              cand > strict ? ` · ${fmt(cand - strict)} other ${cand - strict === 1 ? 'candidate' : 'candidates'}` : '');
    }

    // Share of all rows: strict | other candidates | other rows.
    let meter = null;
    if (have && all > 0) {
      const seg = (cls, n) => (n > 0 ? set(h('i', 'nr-ms ' + cls), { style: `flex:${n} 0 0` }) : null);
      meter = set(h('span', 'nr-meter', seg('nr-ms-one', strict), seg('nr-ms-oth', cand - strict), seg('nr-ms-rest', all - cand)), { 'aria-hidden': 'true' });
    }

    const desc = !have ? 'unavailable'
      : all === 0 ? 'no rows in the extract'
      : cand === 0 ? `no matches in ${fmt(all)} rows; trade may still have occurred`
      : `${fmt(cand)} candidates of ${fmt(all)} rows. ${fmt(strict)} with a single code, weight and partner`;
    const b = h('button', 'nr-side', h('span', 'nr-lead', h('span', 'nr-dir', label), h('span', 'nr-tbl', `Table ${tbl}`)),
      h('span', 'nr-fig', main, flow), h('span', 'nr-body', meter, sub), h('span', 'nr-chev'));
    set(b, { type: 'button', 'data-side': code, 'aria-expanded': String(open), 'aria-label': `${label}, Table ${tbl}, ${year}: ${desc}. ${open ? 'Hide' : 'Show'} records.` });
    b.addEventListener('click', e => {
      if (e.detail === 0) refocus = { side: code };
      setSide(open ? '' : code);
    });
    const panel = h('div', 'nr-detail', open ? detail : null);
    panel.hidden = !open;
    panel.id = 'nr-detail-' + code;
    b.setAttribute('aria-controls', panel.id);
    return h('div', 'nr-row' + (open ? ' is-open' : ''), b, panel);
  };

  if (blank) {
    rows.append(h('p', 'nr-none', 'The extract cannot establish whether this party submitted a report or traded battery waste. Check the official report list.'));
  } else {
    rows.append(
      sideRow('X', 'Exports', tx, cell.x, cell.candidateX, sum(cell, 2)),
      sideRow('M', 'Imports', tm, cell.m, cell.candidateM, sum(cell, 3)));
  }

  const rowKey = blank ? null : h('ul', 'nr-key nr-key-rows',
    h('li', '', set(h('i', 'nr-sw nr-ms-one'), { 'aria-hidden': 'true' }), explain('Code, weight and partner', 'This row lists A1160, A1170 or B1090 on its own, a positive weight in tonnes and one identified foreign partner.')),
    h('li', '', set(h('i', 'nr-sw nr-ms-oth'), { 'aria-hidden': 'true' }), 'Other candidates'),
    h('li', '', set(h('i', 'nr-sw nr-ms-rest'), { 'aria-hidden': 'true' }), 'Other waste rows'));

  const rowHead = h('div', 'nr-sh',
    h('h3', 'nr-h', explain('Possible battery waste', 'A battery waste code or a keyword in the description flagged these rows for review. A row may cover multiple shipments.'), ` · ${year}`),
    blank ? null : h('p', 'nr-sub', 'Rows flagged by code or keyword. Select a direction to check the records.'));

  const root = h('section', 'nr', top, stripHead, chart, key, rowHead, rowKey, rows);
  root.setAttribute('aria-label', `${country.name} national report, ${year}`);

  // Bring the selected year into view inside the strip only; the page never scrolls.
  const place = (tries = 4) => {
    if (!root.isConnected) { if (tries) requestAnimationFrame(() => place(tries - 1)); return; }
    const sel = strip.querySelector('.is-sel');
    if (sel) {
      const width = sel.getBoundingClientRect().width;
      const before = Math.floor((strip.clientWidth / width - 1) / 2);
      strip.scrollLeft = Math.max(0, sel.offsetLeft - before * width);
    }
    root.classList.toggle('is-scrolling', strip.scrollWidth > strip.clientWidth + 1);
    if (refocus) {
      const t = refocus.select ? root.querySelector('.nr-ysel')
        : refocus.year ? strip.querySelector(`[data-year="${refocus.year}"]`)
        : root.querySelector(`.nr-side[data-side="${refocus.side}"]`);
      t?.focus({ preventScroll: true });
      refocus = null;
    }
  };
  requestAnimationFrame(() => place());

  return root;
}
