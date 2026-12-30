// Waste descriptions: a searchable browser of candidate records from the Basel national reports.
// Counts rows, never sums tonnes and never assigns a chemistry.
import { h, link, downloadCSV, fmt } from './reportTools.js';
import { explain } from './readingAid.js';
import { evidenceFilters } from './evidenceFilters.js';
import { evidenceList } from './evidenceList.js';
import { renderEvidenceDetail } from './evidenceDetail.js';
import { evidenceEmpty } from './evidenceEmpty.js';
import './styles/baselEvidence.css';

const EXACT = ['A1160', 'A1170', 'B1090'];
const DEFAULTS = { year: '2024', tag: 'black_mass_text' };
const TAGS = [
  ['black_mass_text', 'Black mass in text'],
  ['Li_ion_text', 'Lithium-ion in text'],
  ['Li_text', 'Lithium in text'],
  ['battery_text', 'Battery in text'],
  ['lead_text', 'Lead in text'],
  ['exact', 'Any standalone battery code'],
  ['A1160', 'Code A1160 only'],
  ['A1170', 'Code A1170 only'],
  ['B1090', 'Code B1090 only'],
  ['outside', 'Battery text, no standalone code'],
  ['code_review', 'Nonstandard code matches'],
  ['review', 'Needs review'],
  ['all', 'All candidates'],
];
const TAG_HELP = {
  black_mass_text: 'Descriptions mentioning black mass or selected translations.',
  Li_ion_text: 'The description mentions lithium-ion.',
  Li_text: 'The description mentions lithium.',
  battery_text: 'The description mentions batteries.',
  lead_text: 'The description matches both battery and lead search terms.',
  exact: 'The code is exactly A1160, A1170 or B1090.',
  A1160: 'Waste lead-acid batteries, whole or crushed.',
  A1170: 'Unsorted batteries and certain other hazardous waste batteries.',
  B1090: 'Specified waste batteries, with exclusions for lead, cadmium and mercury.',
  outside: 'Battery text with none of the three standalone codes.',
  code_review: 'A code that contains one of these codes but is not a standalone match.',
  review: 'Repeated rows, acid-only text, missing text or ineligible rows.',
  all: 'All battery-related candidates, including rows outside the code totals.',
};

const matchTag = {
  exact: (r) => EXACT.includes(r.code),
  outside: (r) => r.tags.includes('battery_text') && !EXACT.includes(r.code),
  review: (r) => r.repeat || r.tags.includes('acid_only') || !String(r.text || '').trim() || !r.ok,
  all: () => true,
};

const sideName = (s) => (s === 'X' ? 'Export' : s === 'M' ? 'Import' : '');

export function mountRecords(root, data, params, change) {
  const names = data.names || {};
  const nm = (c) => (c ? (names[c] ? `${names[c]} (${c})` : c) : '');
  const recs = data.records || [];
  const byId = new Map(recs.map((r) => [r.id, r]));
  const get = (k) => (params && params.get(k)) || '';

  const st = {
    year: get('year') || DEFAULTS.year,
    tag: TAGS.some((t) => t[0] === get('tag')) ? get('tag') : DEFAULTS.tag,
    iso: get('iso'),
    partner: get('partner'),
    side: get('side') === 'X' || get('side') === 'M' ? get('side') : '',
    q: get('search'),
    pair: /^[A-Z]{3}-[A-Z]{3}$/.test(get('pair')) ? get('pair') : '',
    id: get('id'),
  };
  const invalidYear = st.year !== 'all' && !data.years.some(year => String(year) === st.year);
  if (invalidYear) st.year = DEFAULTS.year;

  // The first preview is not a pinned record. Preserve only deliberate choices.
  let pinned = !!st.id;
  const sync = () => {
    const o = {};
    for (const k of ['year', 'tag', 'iso', 'partner', 'side', 'pair']) if (st[k]) o[k] = st[k];
    if (pinned && st.id) o.id = st.id;
    if (st.q) o.search = st.q;
    change(o);
  };


  // Preserve the original reporter/record ordering for the first occurrence of each route.
  // Grouping never pairs individual shipments or merges repeated rows.
  const collator = new Intl.Collator('en', { numeric: true });
  const ordered = [...recs].sort((a,b) => b.year-a.year || a.iso.localeCompare(b.iso) || collator.compare(a.id,b.id));
  const predicates = TAGS.map(([key]) => [key, matchTag[key] || (EXACT.includes(key)
    ? r => r.code === key : r => r.tags.includes(key))]);
  const tagTest = Object.fromEntries(predicates);
  const scoped = r => (!st.iso || r.iso === st.iso) && (!st.partner || r.partner === st.partner)
      && (!st.side || r.side === st.side) && (!st.pair || r.e + '-' + r.i === st.pair);
  let base = [], rows = [], counts = {}, scopeKey;
  function query() {
    const key = JSON.stringify([st.year,st.iso,st.partner,st.side,st.pair]);
    if (key !== scopeKey) {
      base = ordered.filter(r => (st.year === 'all' || String(r.year) === st.year) && scoped(r));
      counts = Object.fromEntries(predicates.map(([k,test]) => [k,base.filter(test).length]));
      scopeKey = key;
    }
    const q = st.q.trim().toLowerCase();
    const hit = r => tagTest[st.tag](r) && (!q || [r.text,r.rawCode,r.code,r.national,r.y,r.hazard,r.recovery,r.disposal,r.id]
        .some(x => x != null && String(x).toLowerCase().includes(q)));
    const routes = new Map();
    for (const r of base) {
      if (!hit(r)) continue;
      const key = r.e && r.i ? [r.year,r.e,r.i].join('|') : r.id;
      if (!routes.has(key)) routes.set(key, []);
      routes.get(key).push(r);
    }
    rows = Array.from(routes.values()).flat();
    return !rows.length && st.year !== 'all' ? ordered.filter(r => scoped(r) && hit(r)) : [];
  }

  const csv = h('button', 'bev-btn bev-csv', 'Download matches (CSV)');
  csv.type = 'button';
  csv.addEventListener('click', () => {
    downloadCSV(
      `waste-descriptions-${st.year}-${st.tag}.csv`,
      ['id', 'year', 'side', 'reporter', 'partner', 'exporter', 'importer', 'code', 'raw code', 'description', 'original amount', 'tonnes', 'eligible', 'tags', 'repeat', 'national code', 'Y', 'H', 'transit', 'R', 'D', 'section', 'report URL', 'raw partner', 'extracted', 'partial', 'note'],
      rows.map((r) => [r.id, r.year, r.side, r.iso, r.partner, r.e, r.i, r.code, r.rawCode, r.text, r.amount, r.tonnes, r.ok ? 'yes' : 'no', r.tags.join(' '), r.repeat ? 'yes' : 'no', r.national, r.y, r.hazard, r.transit, r.recovery, r.disposal, r.section, r.url, r.rawPartner, data.extracted, r.year === 2025, 'Eligibility tests weight and partner only. Text hits cannot establish chemistry.']),
    );
  });

  const mark = (text, q) => {
    const s = String(text);
    const t = q.trim().toLowerCase();
    if (!t) return [s];
    const out = [];
    const pattern = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    let i = 0;
    for (const match of s.matchAll(pattern)) {
      out.push(s.slice(i, match.index), h('mark', 'bev-mark', match[0]));
      i = match.index + match[0].length;
    }
    out.push(s.slice(i));
    return out;
  };
  const weight = (r) => {
    if (r.tonnes == null) return { t: 'No usable weight', miss: true };
    if (r.tonnes <= 0) return { t: `${fmt(r.tonnes)} t reported, not a usable weight`, miss: true };
    return { t: `${fmt(r.tonnes)} t`, miss: false };
  };

  const pairNote = h('div','bev-pairnote');
  const summary = h('summary','bev-search-summary');
  const filters = evidenceFilters({ st, data, nm, tags: TAGS, onChange });
  const panel = h('details', 'bev-route-filters', summary);
  const status = h('p','bev-status');
  status.tabIndex = -1;
  status.setAttribute('role','status');
  const help = h('p','bev-help');
  const detail = h('section','bev-detail');
  detail.tabIndex = -1;
  detail.setAttribute('aria-label','Selected record');
  const layout = h('div','bev-layout');
  const note = h('p','bev-outside');
  note.hidden = true;
  const list = evidenceList({st,data,nm,mark,weight,onSelect});
  const notes = h('details','bev-notes', h('summary','','How to read these records'),
    h('p','','The index covers battery-related candidates in the extracted national reports. A description can match several tags. Other wording may be missed. A text match alone cannot establish chemistry or battery tonnage.'),
    h('p','','Each record is one report row. Several shipments may be combined, and export and import reports can overlap. Do not add these weights. Reports through 2015 use an earlier format. Reporting for 2025 is incomplete.'));
  if (st.pair) panel.append(filters.el);
  const view = h('div','bev',pairNote, st.pair ? panel : filters.el,
    h('div','bev-resultline',status,csv),help,note,layout,notes);
  const changedYear = h('p','br-year-change');
  if (invalidYear) {
    changedYear.setAttribute('role','status');
    changedYear.textContent = 'The requested year is unavailable. Showing ' + st.year + '.';
    view.prepend(changedYear);
  }
  root.append(view);

  function back() {
    list.focusSelected();
    list.el.scrollIntoView({block:'center'});
  }
  function renderRecord(r) {
    renderEvidenceDetail({detail,r,st,nm,data,tags:TAGS,mark,weight,back,
      sync: () => { pinned = true; sync(); }});
  }
  function onSelect(r, paging = false) {
    pinned = !paging;
    st.id = r.id;
    note.hidden = true;
    renderRecord(r);
    sync();
    if (!paging && matchMedia('(max-width:820px)').matches) {
      detail.focus({preventScroll:true});
      detail.scrollIntoView({block:'start'});
    }
  }
  function onChange(patch) {
    if (patch.year || patch.reset) changedYear.remove();
    const restore = layout.contains(document.activeElement);
    const wasPair = !!st.pair;
    if (patch.reset) Object.assign(st, DEFAULTS, {iso:'',partner:'',side:'',pair:'',q:''});
    else Object.assign(st, patch);
    pinned = false;
    st.id = '';
    update();
    if (restore) {
      status.focus();
    } else if (wasPair && !st.pair) {
      filters.focusYear();
      filters.el.scrollIntoView({block:'nearest'});
    }
  }
  function showPair() {
    pairNote.hidden = !st.pair;
    if (!st.pair) {
      if (panel.isConnected) panel.replaceWith(filters.el);
      return;
    }
    const active = [st.year === 'all' ? 'All years' : st.year, TAGS.find(([k])=>k === st.tag)[1],
        nm(st.iso), nm(st.partner), sideName(st.side), st.q && '“' + st.q + '”'];
    summary.textContent = 'Filters · ' + active.filter(Boolean).join(' · ');
    pairNote.replaceChildren();
    const clear = h('button','bev-btn','Clear pair');
    clear.type = 'button';
    clear.addEventListener('click', () => onChange({pair:''}));
    const actions = h('span','bev-pair-actions');
    if (st.tag === 'A1160' && +st.year >= 2022 && +st.year <= 2024 &&
        base.some(r => r.code === 'A1160' && r.ok)) {
      actions.append(link('← Four-report comparison', '#compare=' + st.year + '&pair=' + st.pair));
    }
    actions.append(clear);
    pairNote.append(h('strong','',st.pair.split('-').map(iso=>names[iso] || iso).join(' → ')),actions);
  }
  function update() {
    const hitsAcrossYears = query();
    const selected = st.id && rows.find(r=>r.id === st.id);
    note.hidden = true;
    if (st.id && !selected) {
      pinned = false;
      note.textContent = byId.has(st.id) ? 'The linked row is outside these filters.' : 'The linked row is unavailable in this extract.';
      if (rows.length) note.append(' The first matching row is shown.');
      const requested = byId.get(st.id);
      if (requested) {
        const open = h('button','bev-btn','Show the linked record');
        open.type = 'button';
        open.addEventListener('click', () => {
          changedYear.remove();
          Object.assign(st,{id:requested.id,year:String(requested.year),tag:'all',pair:'',partner:'',side:'',iso:'',q:''});
          pinned = true;
          update();
          detail.focus();
        });
        note.append(' ',open);
      }
      note.hidden = false;
    }
    st.id = selected ? selected.id : rows[0]?.id || '';
    showPair();
    filters.refresh(counts);
    csv.hidden = csv.disabled = !rows.length;
    const parties = new Set(rows.map(r => r.iso)).size;
    const year = st.year === 'all' ? ' across all years' : ' in ' + st.year + (st.year === '2025' ? ' (partial)' : '');
    status.replaceChildren(h('span','bev-count',fmt(rows.length)));
    if (rows.length) {
      status.append(rows.length === 1 ? ' record from ' : ' records from ',h('span','bev-count',fmt(parties)),
          parties === 1 ? ' reporting party' : ' reporting parties',year);
      if (st.pair && EXACT.includes(st.tag)) {
        status.append(' · ' + fmt(rows.filter(r=>r.ok).length) + ' of ' + fmt(rows.length) + ' in code totals');
      }
      layout.replaceChildren(list.el,detail);
      list.render(rows);
      renderRecord(byId.get(st.id));
    } else {
      const cell = data.countries.find(p=>p.iso === st.iso)?.cells.find(c=>c.year === +st.year);
      const black = st.tag === 'black_mass_text' && !st.q && !st.pair && !st.partner && !st.side;
      if (black && cell && cell.x + cell.m > 0) status.append(' black mass matches · ' + fmt(cell.x + cell.m) + ' waste records in total');
      else status.append(' matches' + year);
      layout.replaceChildren(evidenceEmpty({data,st,base,hitsAcrossYears,onChange,detail}),detail);
    }
    help.replaceChildren();
    help.hidden = !rows.length;
    if (EXACT.includes(st.tag)) help.append(explain(st.tag),' · ');
    help.append(TAG_HELP[st.tag]);
    help.append(' ',st.pair ? 'Reports can overlap. Do not add these weights.' : 'Rows may overlap and do not identify individual shipments.');
    sync();
  }

  if (byId.has(st.id)) {
    if (!get('year')) st.year = String(byId.get(st.id).year);
    if (!get('tag')) st.tag = 'all';
  }
  update();
}
