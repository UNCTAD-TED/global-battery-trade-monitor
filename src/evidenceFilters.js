// Waste descriptions: compact filter strip. Year and reporting party, a search box that narrows
// inside the chosen tag, a count bar for the tags, and two disclosures for the rest.
// Built once. The parent owns state and counts; this file only reads st and reports patches.
import { h, fmt } from './reportTools.js';
import './styles/evidenceFilters.css';

const MAIN = [
  ['all', null],
  ['black_mass_text', 'Black mass'],
  ['Li_ion_text', 'Lithium-ion'],
  ['Li_text', 'Lithium'],
  ['battery_text', 'Batteries'],
  ['lead_text', 'Lead'],
];

export function evidenceFilters({ st, data, nm, tags, onChange }) {
  const label = new Map(tags);
  const mainKeys = new Set(MAIN.map(([k]) => k));
  const main = MAIN.filter(([k]) => label.has(k)).map(([k, s]) => [k, s || label.get(k)]);
  const rest = tags.filter(([k]) => !mainKeys.has(k));
  let counts = {};
  let uid = 0;
  const id = (s) => `evf-${s}-${++uid}`;

  const field = (text, control, cls = '') => {
    const c = id('f');
    control.id = c;
    const l = h('label', 'evf-lbl', text);
    l.htmlFor = c;
    return h('div', 'evf-field ' + cls, l, control);
  };
  const select = (cls, options, key) => {
    const s = h('select', 'bev-select ' + cls);
    const fill = () => {
      const have = new Set();
      s.replaceChildren();
      for (const [v, t] of options) {
        have.add(v);
        const o = h('option', '', t);
        o.value = v;
        s.append(o);
      }
      if (st[key] && !have.has(st[key])) {
        const o = h('option', '', st[key] + ' (no records)');
        o.value = st[key];
        s.append(o);
      }
      s.value = st[key] || '';
    };
    fill();
    s.addEventListener('change', () => onChange({ [key]: s.value }));
    return { s, fill };
  };

  const years = select('', [['all', 'All years'], ...[...data.years].reverse().map((y) => [String(y), y === 2025 ? '2025 (partial)' : String(y)])], 'year');
  const party = select('', [['', 'Any'], ...data.countries.map((c) => [c.iso, nm(c.iso)])], 'iso');
  const partners = [...new Set((data.records || []).map((r) => r.partner).filter(Boolean))]
    .sort((a, b) => nm(a).localeCompare(nm(b)));
  const partner = select('', [['', 'Any'], ...partners.map((c) => [c, nm(c)])], 'partner');
  const side = select('', [['', 'Both'], ['X', 'Exports'], ['M', 'Imports']], 'side');

  // free text
  const q = h('input', 'bev-search evf-q');
  q.type = 'search';
  q.autocomplete = 'off';
  q.value = st.q || '';
  q.addEventListener('input', () => {
    clear.hidden = !q.value;
    onChange({ q: q.value });
  });
  const clear = h('button', 'evf-clear', '×');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear search text');
  clear.hidden = !q.value;
  clear.addEventListener('click', () => {
    q.value = '';
    clear.hidden = true;
    onChange({ q: '' });
    q.focus();
  });
  const qField = field('Search within the selected tag', h('span', 'evf-qwrap'), 'evf-wide');
  // field() set the id on the wrapper; move it to the input so the label points at the control
  const wrap = qField.querySelector('.evf-qwrap');
  q.id = wrap.id;
  wrap.removeAttribute('id');
  wrap.append(q, clear);
  q.placeholder = 'Description, code or record ID';

  const reset = h('button', 'evf-reset', 'Reset');
  reset.type = 'button';
  reset.addEventListener('click', () => onChange({ reset: true }));

  // tag count bars
  const rows = new Map();
  const bar = (key, text) => {
    const val = h('span', 'evf-n', '');
    const fill = h('span', 'evf-fill');
    const b = h('button', 'evf-tag', h('span', 'evf-name', text), h('span', 'evf-track', fill), val);
    b.type = 'button';
    b.dataset.tag = key;
    b.title = (label.get(key) || text);
    b.addEventListener('click', () => onChange({ tag: st.tag === key ? 'all' : key }));
    rows.set(key, { b, fill, val, text });
    return b;
  };
  const chart = (list) => h('div', 'evf-bars', list.map(([k, t]) => bar(k, t)));
  const caption = h('div','evf-caption',h('strong','','Select a search tag'),
    h('span','','Counts before text search · Tags can overlap'));
  const mainBars = chart(main);
  mainBars.setAttribute('role', 'group');
  mainBars.setAttribute('aria-label', 'Search tag. Counts use the current year, party, partner and direction, before the text search.');
  const codeBars = chart(rest);
  codeBars.setAttribute('role', 'group');
  codeBars.setAttribute('aria-label', 'Code and review tags');

  const moreSum = h('summary', 'evf-sum', h('span', 'evf-sumt', 'More filters'), h('span', 'evf-active'));
  const more = h('details', 'evf-d evf-more', moreSum,
    h('div', 'evf-body', field('Partner', partner.s), field('Direction', side.s)));
  const codeSum = h('summary', 'evf-sum', h('span', 'evf-sumt', 'Codes & checks'));
  const codes = h('details', 'evf-d evf-codes', codeSum, codeBars);

  const el = h('div', 'evf',
    h('div', 'evf-main', field('Year', years.s), field('Reporting party', party.s), qField, reset),
    caption, mainBars,
    h('div', 'evf-foot', more, codes));
  if (st.partner || st.side) more.open = true;

  function refresh(next) {
    if (next) counts = next;
    years.s.value = st.year;
    if (years.s.value !== st.year) years.fill();
    party.s.value = st.iso || '';
    if (party.s.value !== (st.iso || '')) party.fill();
    partner.s.value = st.partner || '';
    if (partner.s.value !== (st.partner || '')) partner.fill();
    side.s.value = st.side || '';
    if (q.value !== (st.q || '')) q.value = st.q || '';
    clear.hidden = !q.value;

    const vals = [...rows.keys()].map((k) => counts[k]).filter(Number.isFinite);
    const max = Math.max(0, ...vals);
    for (const [k, r] of rows) {
      const n = counts[k];
      const on = st.tag === k;
      r.b.setAttribute('aria-pressed', on ? 'true' : 'false');
      r.b.classList.toggle('is-on', on);
      r.val.textContent = fmt(n);
      r.fill.style.width = Number.isFinite(n) && max > 0 ? (n / max) * 100 + '%' : '0';
      r.b.setAttribute('aria-label', `${r.text}: ${fmt(n)} ${n === 1 ? 'record' : 'records'}`);
    }
    if (rest.some(([k]) => k === st.tag)) codes.open = true;

    const act = [];
    if (st.partner) act.push(nm(st.partner));
    if (st.side) act.push(st.side === 'X' ? 'Exports' : 'Imports');
    const a = moreSum.querySelector('.evf-active');
    a.textContent = act.length ? act.join(' · ') : '';
    a.title = act.join(' · ');
  }

  refresh();
  return { el, refresh, focusYear: () => years.s.focus({ preventScroll: true }) };
}
