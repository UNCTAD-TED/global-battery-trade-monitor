// Battery waste codes. Basel-only annual series explorer for one standalone code and one reporting direction.
import { h, link, downloadCSV, fmt } from './reportTools.js';
import { baselEntry } from './readingAid.js';
import './styles/baselCodes.css';

const CODES = [
  { id: 'A1170', desc: 'Unsorted and certain hazardous waste batteries' },
  { id: 'A1160', desc: 'Waste lead-acid batteries' },
  { id: 'B1090', desc: 'Batteries meeting a specification, with exclusions' },
];
const SIDES = [
  { id: 'X', label: 'Exports' },
  { id: 'M', label: 'Imports' },
];
const METRICS = [
  { id: 'parties', label: 'Eligible reporting parties', short: 'reporting parties' },
  { id: 'tonnes', label: 'Eligible tonnes', short: 'eligible tonnes' },
  { id: 'rows', label: 'Eligible rows', short: 'eligible rows' },
];
const FLAGS = {
  repeat: 'Possible repeat',
  large: 'Large raw value',
  nodesc: 'No waste description',
  acid: 'Waste acid text',
};
const PAGE = 10;
const TOP = 5;
const LARGE = 100000;
const FIRST_CURRENT = 2016;
const PARTIAL = 2025;

const attr = (node, o) => { for (const k in o) node.setAttribute(k, o[k]); return node; };
const flagsOf = r => {
  const f = [];
  if (r.repeat) f.push('repeat');
  if (r.tonnes != null && r.tonnes >= LARGE) f.push('large');
  if (!String(r.text || '').trim()) f.push('nodesc');
  if (r.tags.includes('acid_only')) f.push('acid');
  return f;
};
// Round only the preview. The source table and CSV retain the reported precision.
function compactTonnes(value) {
  const rounded = value >= 1000 ? Math.round(value) : Math.round(value * 10) / 10;
  return rounded && fmt(rounded) !== fmt(value) ? '≈' + fmt(rounded) : fmt(value);
}
const short = v => {
  if (v == null) return '–';
  if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e4) return Math.round(v / 1e3) + 'k';
  return v < 0.1 ? '<0.1' : fmt(Math.round(v * 10) / 10);
};

export function mountCodes(root, data, params, change) {
  const years = data.years;
  const name = iso => (data.names && data.names[iso]) || iso || '';
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const y0 = Number(params.get('year'));
  const state = {
    year: years.includes(y0) ? y0 : 2024,
    code: pick(params.get('code'), CODES.map(c => c.id), 'A1170'),
    side: pick(params.get('side'), ['X', 'M'], 'X'),
    iso: params.get('iso') || '',
    partner: params.get('partner') || '',
    metric: pick(params.get('metric'), METRICS.map(m => m.id), 'parties'),
  };
  let page = 0;

  const pool = {};
  for (const r of data.records) {
    if (!r.code || (r.side !== 'X' && r.side !== 'M')) continue;
    (pool[r.code + r.side] = pool[r.code + r.side] || []).push(r);
  }

  function commit() {
    const o = {};
    for (const k in state) if (state[k] !== '' && state[k] != null) o[k] = state[k];
    change(o);
  }

  // controls, built once and synced in place so focus is kept
  const btnSets = {};
  function group(label, key, items, text, cls = 'bcd-btn') {
    const g = attr(h('div', 'bcd-group bcd-g-' + key), { role: 'group', 'aria-label': label });
    btnSets[key] = items.map(it => {
      const b = attr(h('button', cls, ...text(it)), { type: 'button' });
      b.addEventListener('click', () => {
        if (state[key] === it.id) return;
        state[key] = it.id;
        if (key !== 'metric') page = 0;
        update();
      });
      g.append(b);
      return { it, b };
    });
    return h('div', 'bcd-ctl', h('span', 'bcd-lbl', label), g);
  }
  const codeCtl = group('Battery waste type', 'code', CODES, c => [h('span', 'bcd-desc', c.desc), h('span', 'bcd-codeid', c.id)], 'bcd-choice');
  const sideCtl = group('Direction', 'side', SIDES, s => [h('strong', null, s.label)]);

  const mkSel = (id, label, key) => {
    const s = attr(h('select', 'bcd-select'), { id });
    s.addEventListener('change', () => {
      state[key] = s.value;
      page = 0;
      update();
    });
    return { s, field: h('div', 'bcd-field', attr(h('label', 'bcd-lbl', label), { for: id }), s) };
  };
  const isoSel = mkSel('bcd-iso', 'Reporting party', 'iso');
  const partnerSel = mkSel('bcd-partner', 'Partner', 'partner');
  const clearBtn = attr(h('button', 'bcd-btn bcd-clear', 'Clear countries'), { type: 'button' });
  clearBtn.addEventListener('click', () => {
    state.iso = '';
    state.partner = '';
    page = 0;
    update();
    isoSel.s.focus({ preventScroll: true });
  });
  const controls = h('div', 'bcd-controls', codeCtl, h('div', 'bcd-ctlrow', sideCtl, isoSel.field, partnerSel.field, clearBtn));

  const fill = (sel, values, cur, all, available) => {
    const opts = [['', all]].concat(
      [...values].sort((a, b) => name(a).localeCompare(name(b))).map(v => [v, `${name(v)} (${v})`]),
    );
    sel.replaceChildren(...opts.map(([v, t]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = v && available && !available.has(v) ? t + ' · no matches in any year' : t;
      return o;
    }));
    sel.value = cur;
  };
  function syncControls() {
    const base = pool[state.code + state.side] || [];
    const isos = new Set(data.countries.map(c => c.iso));
    const partners = new Set(base.map(r => r.partner).filter(Boolean));
    if (state.iso) isos.add(state.iso);
    if (state.partner) partners.add(state.partner);
    fill(isoSel.s, isos, state.iso, 'All reporting parties', new Set(base.map(r => r.iso)));
    fill(partnerSel.s, partners, state.partner, 'All partners');
    clearBtn.hidden = !(state.iso || state.partner);
    for (const key of ['code', 'side', 'metric']) {
      for (const { it, b } of btnSets[key] || []) b.setAttribute('aria-pressed', String(state[key] === it.id));
    }
  }

  // output regions
  const metricCtl = group('Annual measure', 'metric', METRICS, m => [({ parties: 'Reporting parties', tonnes: 'Tonnes', rows: 'Rows' })[m.id]]);
  for (const {it, b} of btnSets.metric) b.setAttribute('aria-label', it.label);
  const chartHead = h('div', 'bcd-charthead');
  const chartBox = h('div', 'bcd-chartbox');
  const legend = h('ul', 'bcd-legend');
  const statsBox = h('div', 'bcd-statsbox');
  const routesBox = h('div', 'bcd-routesbox');
  const linksBox = h('div', 'bcd-links');
  const status = attr(h('p', 'bcd-status'), { 'aria-live': 'polite' });
  const leadBox = h('div', 'bcd-lead');
  const topBox = h('div', 'bcd-top');

  // year stepper, built once so focus stays on it
  const stepBtn = (cls, text, label) => attr(h('button', 'bcd-stepbtn ' + cls, text), { type: 'button', 'aria-label': label });
  const prevYear = stepBtn('bcd-prev-year', '‹', 'Previous year');
  const nextYear = stepBtn('bcd-next-year', '›', 'Next year');
  const stepYear = h('strong', 'bcd-stepyear');
  const stepSub = h('span', 'bcd-stepsub');
  const stepper = attr(h('div', 'bcd-step', prevYear, h('div', 'bcd-stepmid', stepYear, stepSub), nextYear), { role: 'group', 'aria-label': 'Selected year' });
  for (const [b, d] of [[prevYear, -1], [nextYear, 1]]) {
    b.addEventListener('click', () => {
      const y = years[years.indexOf(state.year) + d];
      if (y != null) setYear(y);
    });
  }
  function setYear(y, focusChart) {
    state.year = y;
    page = 0;
    commit();
    render();
    if (focusChart) chartBox.querySelector('.bcd-col.is-on').focus({ preventScroll: true });
  }

  const explain = h('details', 'bcd-explain',
    h('summary', 'bcd-sum', 'How to read this page'),
    h('ul', 'bcd-notes',
      h('li', null, 'Only rows whose Basel code is exactly the selected standalone code are counted. Mixed codes and waste description hits are never used to assign tonnes to a code or to a battery chemistry.'),
      h('li', null, 'A row is eligible when it reports a positive weight and a valid partner that differs from the reporting party. Other rows stay visible as matching rows and are left out of totals.'),
      h('li', null, 'Each series uses one code and one reporting direction. Figures are unadjusted. Individual entries of 100,000 tonnes or more are flagged for review.'),
      h('li', null, `Source quality varies. Reports for 2001 to 2015 use an earlier format, and ${PARTIAL} is a partial year. One report row can cover multiple shipments. Export and import reports can overlap.`),
      h('li', null, `Data extracted ${data.extracted || 'on an unknown date'}.`)));

  root.append(h('div', 'bcd',
    controls,
    h('div', 'bcd-grid',
      h('section', 'bcd-result', stepper, status, leadBox, topBox),
      h('section', 'bcd-chartsec', h('div', 'bcd-charttop', chartHead, h('div', 'bcd-metric', metricCtl)), legend, chartBox)),
    h('section', 'bcd-sec', statsBox),
    h('section', 'bcd-sec', routesBox),
    linksBox,
    explain));

  function update() {
    syncControls();
    commit();
    render();
  }

  function recordsHref(extra) {
    const p = new URLSearchParams({ reports: 'records', year: String(state.year) });
    const f = Object.assign({ iso: state.iso, partner: state.partner, tag: state.code, side: state.side }, extra);
    for (const k in f) if (f[k]) p.set(k, f[k]);
    return '#' + p.toString();
  }

  function render() {
    const code = CODES.find(c => c.id === state.code);
    const side = SIDES.find(s => s.id === state.side);
    const metric = METRICS.find(m => m.id === state.metric);
    const rows = (pool[state.code + state.side] || []).filter(
      r => (!state.iso || r.iso === state.iso) && (!state.partner || r.partner === state.partner),
    );
    const byYear = new Map(years.map(y => [y, []]));
    for (const r of rows) if (byYear.has(r.year)) byYear.get(r.year).push(r);
    const sum = list => {
      const ok = list.filter(r => r.ok);
      let t = 0;
      for (const r of ok) t += r.tonnes || 0;
      return { rows: list.length, ok, eligible: ok.length, parties: new Set(ok.map(r => r.iso)).size, tonnes: ok.length ? t : null };
    };
    const series = years.map(y => {
      const s = sum(byYear.get(y));
      const v = !s.eligible ? null : state.metric === 'tonnes' ? s.tonnes : state.metric === 'rows' ? s.eligible : s.parties;
      return { year: y, s, v };
    });
    const scope = [state.iso && `Reporter · ${name(state.iso)}`, state.partner && `Partner · ${name(state.partner)}`].filter(Boolean).join(' / ');

    // chart
    chartHead.replaceChildren(
      h('h2', 'bcd-h2', baselEntry(code.id), ` ${side.label.toLowerCase()} by year`),
      h('p', 'bcd-sub2', scope || 'Select a year to see its routes.'));
    const max = Math.max(0, ...series.map(p => p.v || 0));
    const displayValue = v => state.metric === 'tonnes' && v >= 1000 && !Number.isInteger(v)
      ? 'about ' + fmt(Math.round(v)) : fmt(v);
    const metricValue = v => displayValue(v) + ' ' + (v === 1 ? {parties:'reporting party', rows:'eligible row', tonnes:'eligible tonne'}[state.metric] : metric.short);
    const chart = attr(h('div', 'bcd-chart by-' + state.metric + ' ' + (state.side === 'X' ? 'is-x' : 'is-m')), { role: 'group', 'aria-label': `Annual ${metric.short}, select a year` });
    const cols = series.map(p => {
      const miss = p.v == null;
      const cls = ['bcd-col'];
      if (p.year < FIRST_CURRENT) cls.push('is-old');
      if (p.year === PARTIAL) cls.push('is-partial');
      if (miss) cls.push('is-missing');
      if (p.year === state.year) cls.push('is-on');
      if ((p.year - 2001) % 4 === 0 && Math.abs(p.year - state.year) >= 2) cls.push('is-tick');
      const bar = h('span', 'bcd-bar');
      if (!miss) bar.style.height = ((p.v / max) * 86) + '%';
      const b = attr(h('button', cls.join(' '),
        h('span', 'bcd-plot', h('span', 'bcd-v', miss ? '–' : short(p.v)), bar),
        h('span', 'bcd-yr', h('span', 'bcd-y4', String(p.year)), h('span', 'bcd-y2', "'" + String(p.year).slice(2)))), {
        type: 'button',
        'aria-pressed': String(p.year === state.year),
        tabindex: p.year === state.year ? '0' : '-1',
        'aria-label': `${p.year}${p.year === PARTIAL ? ' partial year' : ''}${p.year < FIRST_CURRENT ? ' earlier reporting format' : ''}, ${miss ? 'no eligible values' : `${fmt(p.v)} ${metric.short}`}`,
      });
      b.title = b.getAttribute('aria-label');
      b.addEventListener('click', () => setYear(p.year, true));
      b.addEventListener('keydown', e => {
        const i = years.indexOf(p.year);
        const to = e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowRight' ? i + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? years.length - 1 : null;
        if (to == null) return;
        e.preventDefault();
        if (to >= 0 && to < years.length) setYear(years[to], true);
      });
      return b;
    });
    chart.append(...cols);
    const summary = max ? `Peak · ${metricValue(max)}` : 'No eligible values for these filters';
    const readout = h('div', 'bcd-axis', summary);
    const peek = e => {
      const col = e.target.closest('.bcd-col');
      if (!col) return;
      const p = series[cols.indexOf(col)];
      readout.textContent = `${p.year} · ${p.v == null ? 'No eligible value' : fmt(p.v) + ' ' + metric.short}`;
    };
    chart.addEventListener('mouseover', peek);
    chart.addEventListener('focusin', peek);
    chart.addEventListener('mouseleave', () => { readout.textContent = summary; });
    chart.addEventListener('focusout', () => { readout.textContent = summary; });
    chartBox.replaceChildren(
      readout,
      state.metric === 'tonnes' && max > 0
        ? h('p', 'bcd-quality', 'Reported weights are unadjusted. ',
          series.some(p => p.s.ok.some(r => r.tonnes >= LARGE))
            ? 'This series includes entries of 100,000 tonnes or more. Check units in the original reports before comparing years.'
            : 'Reporting coverage can vary by year.')
        : '',
      chart);
    legend.style.setProperty('--bar', state.side === 'X' ? 'var(--rep-x)' : 'var(--rep-m)');
    legend.replaceChildren(
      h('li', null, h('i', 'bcd-key is-old'), '2001–2015 earlier format'),
      h('li', null, h('i', 'bcd-key is-cur'), '2016–2024 current format'),
      h('li', null, h('i', 'bcd-key is-partial'), `${PARTIAL} incomplete`),
      h('li', null, h('b', 'bcd-dash', '–'), 'No eligible value'));

    // selected year stats
    const cur = series.find(p => p.year === state.year).s;
    const flagCount = {};
    for (const r of cur.ok) for (const f of flagsOf(r)) flagCount[f] = (flagCount[f] || 0) + 1;
    const flagKeys = Object.keys(FLAGS).filter(k => flagCount[k]);
    const stat = (label, val, missing) => h('div', 'bcd-stat' + (missing ? ' is-missing' : ''), h('dt', 'bcd-statl', label), h('dd', 'bcd-statv', val));
    const none = !cur.eligible;
    stepYear.textContent = String(state.year);
    stepSub.textContent = `${code.id} ${side.label.toLowerCase()}${state.year === PARTIAL ? ' · partial year' : state.year < FIRST_CURRENT ? ' · earlier format' : ''}`;
    for (const [b, d] of [[prevYear, -1], [nextYear, 1]]) b.setAttribute('aria-disabled', String(years.indexOf(state.year) + d < 0 || years.indexOf(state.year) + d >= years.length));
    leadBox.replaceChildren(...[
      h('p', 'bcd-sub2', 'Included rows have this code alone, a positive weight and one foreign partner.'),
      cur.ok.some(r => r.tonnes >= LARGE)
        ? h('p', 'bcd-warn', `Check entries of ${fmt(LARGE)} tonnes or more against the original reports.`)
        : null,
    ].filter(Boolean));
    statsBox.replaceChildren(...[
      h('h2', 'bcd-h2', `${state.year}, ${code.id} ${side.label.toLowerCase()} in detail`),
      h('dl', 'bcd-stats',
        stat('Matching standalone rows', fmt(cur.rows)),
        stat('Eligible rows', fmt(cur.eligible)),
        stat('Eligible reporting parties', none ? 'None' : fmt(cur.parties), none),
        stat('Unadjusted eligible tonnes', none ? 'No eligible value' : fmt(cur.tonnes), none)),
      h('div', 'bcd-flags',
        h('h3', 'bcd-h3', 'Review flags among eligible rows'),
        flagKeys.length
          ? h('ul', null, flagKeys.map(k => h('li', null, `${FLAGS[k]}, ${fmt(flagCount[k])} ${flagCount[k] === 1 ? 'row' : 'rows'}`)))
          : h('p', null, 'No review flags.')),
    ].filter(Boolean));

    // routes
    const routeMap = new Map();
    // The link opens every matching description, including rows omitted from the weight.
    const matchingByPair = new Map();
    for (const r of byYear.get(state.year)) {
      const key = r.iso + '|' + r.partner;
      matchingByPair.set(key, (matchingByPair.get(key) || 0) + 1);
    }
    for (const r of cur.ok) {
      const key = r.iso + '|' + r.partner;
      let o = routeMap.get(key);
      if (!o) {
        o = { iso: r.iso, partner: r.partner, from: state.side === 'X' ? r.iso : r.partner, to: state.side === 'X' ? r.partner : r.iso, tonnes: 0, rows: 0, flags: new Set() };
        routeMap.set(key, o);
      }
      o.tonnes += r.tonnes || 0;
      o.rows += 1;
      for (const f of flagsOf(r)) o.flags.add(f);
    }
    const routes = [...routeMap.values()].sort((a, b) => b.tonnes - a.tonnes || b.rows - a.rows || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
    const pages = Math.max(1, Math.ceil(routes.length / PAGE));
    page = Math.min(page, pages - 1);
    const slice = routes.slice(page * PAGE, page * PAGE + PAGE);
    const review = o => (o.flags.size ? [...o.flags].map(f => FLAGS[f]).join(', ') : 'None');
    const cell = (label, cls, ...c) => attr(h('td', cls, ...c), { 'data-label': label });
    const num = (label, t) => cell(label, 'bcd-num', t);
    const pager = (label, delta, off) => {
      const b = attr(h('button', 'bcd-btn', label), { type: 'button', 'data-dir': String(delta) });
      b.disabled = off;
      b.addEventListener('click', () => {
        page += delta;
        render();
        routesBox.querySelector('.bcd-tablewrap').scrollIntoView({ block: 'nearest' });
        const again = routesBox.querySelector(`[data-dir="${delta}"]:not(:disabled)`) || routesBox.querySelector('.bcd-pager button:not(:disabled)');
        if (again) again.focus({ preventScroll: true });
      });
      return b;
    };
    const rowCount = o => {
      const n = matchingByPair.get(o.iso + '|' + o.partner);
      return n === o.rows ? `${fmt(n)} ${n === 1 ? 'row' : 'rows'}` : `${fmt(o.rows)} of ${fmt(n)} rows included`;
    };
    const reporter = state.side === 'X' ? 'exporter' : 'importer';
    const best = routes.length ? routes[0].tonnes : 1;
    function emptyRoutes() {
      if (cur.rows) return h('p', 'bcd-empty', 'All matches were excluded from the weight total. ',
        link('Check the matching records', recordsHref({})));
      const cell = data.countries.find(c => c.iso === state.iso)?.cells.find(c => c.year === state.year);
      const note = cell ? (cell.date ? 'A submission date is on file. ' : 'No submission date is on file. ') : '';
      const box = h('div', 'bcd-empty', h('p', null,
        `No matching entries for ${code.id} alone in this selection. ${note}Missing matches do not establish zero trade.`));
      const nearest = series.filter(p => p.s.eligible).sort((a,b) =>
        Math.abs(a.year - state.year) - Math.abs(b.year - state.year) || b.year - a.year)[0];
      if (nearest) {
        const jump = attr(h('button', 'bcd-btn', `Show routes in ${nearest.year}`), {type:'button'});
        jump.addEventListener('click', () => {
          setYear(nearest.year);
          topBox.querySelector('.bcd-toproute').focus();
        });
        box.append(jump);
      }
      if (cell) box.append(link('Check reporting coverage', '#reports=coverage&iso=' + encodeURIComponent(state.iso) + '&year=' + state.year));
      return box;
    }
    topBox.className = 'bcd-top ' + (state.side === 'X' ? 'is-x' : 'is-m');
    topBox.replaceChildren(...[
      h('h2', 'bcd-h3', routes.length ? `Top routes · ${state.year}` : `Routes in ${state.year}`),
      routes.length ? h('p', 'bcd-sub2', `By unadjusted tonnes · Reported by the ${reporter}`) : '',
      routes.length
        ? h('ol', 'bcd-toplist', routes.slice(0, TOP).map((o, i) => {
          const a = link('', recordsHref({ iso: o.iso, partner: o.partner }), 'bcd-toproute');
          const fl = o.flags.size ? ' · ' + review(o) : '';
          a.setAttribute('aria-label', `Rank ${i + 1}, ${name(o.from)} to ${name(o.to)}, ${fmt(o.tonnes)} unadjusted tonnes, ${rowCount(o)}${fl}. Open matching records`);
          const fill = h('i', 'bcd-fill');
          fill.style.width = (o.tonnes / best) * 100 + '%';
          a.append(
            h('span', 'bcd-rk', String(i + 1)),
            h('span', 'bcd-rt', h('strong', 'bcd-rn', `${name(o.from)} → ${name(o.to)}`),
              h('span', 'bcd-rm' + (o.flags.size ? ' is-flag' : ''), rowCount(o) + fl)),
            h('span', 'bcd-tv', compactTonnes(o.tonnes), h('small', null, ' t')),
            h('span', 'bcd-meter', fill));
          return h('li', null, a);
        }))
        : emptyRoutes(),
    ]);
    routesBox.replaceChildren(...[
      routes.length ? h('h2', 'bcd-h2', `All directed routes in ${state.year}`) : null,
      routes.length ? h('p', 'bcd-sub2', 'Ranked by unadjusted eligible tonnes. Each figure is a sum of raw reported rows from one reporting party. Routes are not added up across directions.') : null,
      routes.length
        ? h('div', 'bcd-tablewrap',
          h('table', 'bcd-table',
            h('caption', 'bcd-sr', `Routes for ${code.id} ${side.label.toLowerCase()} in ${state.year}`),
            h('thead', null, h('tr', null,
              ['Rank', 'Route (from, to)', 'Reported by', 'Eligible tonnes', 'Eligible rows', 'Review', 'Records'].map((t, i) => attr(h('th', i > 2 && i < 5 ? 'bcd-num' : null, t), { scope: 'col' })))),
            h('tbody', null, slice.map((o, i) => h('tr', null,
              num('Rank', String(page * PAGE + i + 1)),
              attr(h('th', 'bcd-routecell', `${name(o.from)} → ${name(o.to)}`), {scope:'row'}),
              cell('Reported by', null, name(o.iso)),
              num('Eligible tonnes', fmt(o.tonnes)),
              num('Eligible rows', matchingByPair.get(o.iso + '|' + o.partner) === o.rows ? fmt(o.rows) : rowCount(o)),
              cell('Review', o.flags.size ? 'bcd-rev' : null, review(o)),
              cell('Records', null, attr(link('View rows', recordsHref({ iso: o.iso, partner: o.partner }), 'bcd-a'), { 'aria-label': `View rows for ${name(o.from)} to ${name(o.to)}` })))))))
        : null,
      routes.length > PAGE
        ? h('div', 'bcd-pager',
          pager('Previous', -1, page === 0),
          h('span', 'bcd-pageinfo', `Routes ${page * PAGE + 1} to ${Math.min(routes.length, page * PAGE + PAGE)} of ${fmt(routes.length)}`),
          pager('Next', 1, page >= pages - 1))
        : null,
    ].filter(Boolean));

    // links and CSV
    const csvAnnual = () => downloadCSV(`basel-${state.code}-${state.side}-annual.csv`,
      ['year', 'code', 'direction', 'reporting_party_filter', 'partner_filter', 'matching_rows', 'eligible_rows', 'eligible_reporting_parties', 'eligible_tonnes', 'reporting_format', 'note', 'extracted'],
      series.map(p => [p.year, state.code, state.side, state.iso, state.partner, p.s.rows, p.s.eligible, p.s.eligible ? p.s.parties : '', p.s.tonnes == null ? '' : p.s.tonnes,
        p.year < FIRST_CURRENT ? 'earlier' : 'current', p.year === PARTIAL ? 'partial year' : '', data.extracted]));
    const csvRoutes = () => downloadCSV(`basel-${state.code}-${state.side}-routes-${state.year}.csv`,
      ['rank', 'year', 'code', 'direction', 'from', 'to', 'reporting_party', 'partner', 'eligible_tonnes', 'eligible_rows', 'review', 'partial', 'extracted'],
      routes.map((o, i) => [i + 1, state.year, state.code, state.side, o.from, o.to, o.iso, o.partner, o.tonnes, o.rows, o.flags.size ? review(o) : '', state.year === PARTIAL, data.extracted]));
    const dl = (text, fn, off) => {
      const b = attr(h('button', 'bcd-btn', text), { type: 'button' });
      b.disabled = !!off;
      b.addEventListener('click', fn);
      return b;
    };
    linksBox.replaceChildren(
      link(`View all ${fmt(cur.rows)} matching ${cur.rows === 1 ? 'record' : 'records'} for ${state.year}, including excluded rows`, recordsHref({}), 'bcd-main'),
      h('div', 'bcd-dl',
        dl('Download annual series, all years (CSV)', csvAnnual),
        dl(`Download routes for ${state.year} (CSV)`, csvRoutes, !routes.length)));

    const currentValue = series.find(p => p.year === state.year).v;
    const measured = currentValue == null ? 'No eligible value' : metricValue(currentValue);
    const included = cur.rows ? `${fmt(cur.eligible)} of ${fmt(cur.rows)} matching ${cur.rows === 1 ? 'row' : 'rows'} included` : 'No matching rows';
    status.replaceChildren(h('span', 'bcd-sr', `${state.year}${state.year === PARTIAL ? ' (partial)' : ''} · `),
      h('strong', '', measured), h('span', 'bcd-included', included));
  }

  syncControls();
  render();
}
