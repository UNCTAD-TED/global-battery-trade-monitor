// Reported transit countries. Populates the root it is given. Transit countries are an unordered set
// read from the original transit field. Nothing here implies a route, an order or a total across countries.
import { explain } from './readingAid.js';
import { h, link, fmt, downloadCSV } from './reportTools.js';
import { renderReportMap } from './reportMap.js';
import './styles/baselTransit.css';

const PAGE = 20;
const RANK_SHORT = 10;
const DEFAULT_YEAR = 2024;
const THREE = ['A1160', 'A1170', 'B1090'];
const CODES = THREE;
const TAGS = [
    ['three', 'Three battery codes'], ['A1160', 'A1160'], ['A1170', 'A1170'], ['B1090', 'B1090'],
    ['black_mass_text', 'Black mass text'], ['Li_ion_text', 'Lithium-ion text'], ['all', 'All candidates']
];
const SIDES = [['', 'Both'], ['X', 'Export reports'], ['M', 'Import reports']];
const STATUSES = [
    ['', 'All'], ['coded', 'Fully coded'], ['multi', 'Several countries'], ['review', 'Needs review'], ['missing', 'No country stated']
];
const ROLE_WORD = { export: 'Exporter', import: 'Importer', transit: 'Transit country' };
const NOTE = 'Each row is one report record and not necessarily one shipment. Transit countries are an unordered set from the original field and do not show a route. Weights are not added across rows or countries. Codes and text alone do not tell the battery chemistry.';

const viaOf = r => Array.isArray(r.via) ? r.via : [];
const statusOf = r => r.viaStatus === 'coded' || r.viaStatus === 'review' ? r.viaStatus : 'missing';
const isMulti = r => statusOf(r) === 'coded' && viaOf(r).length > 1;
const pairOf = r => r.e && r.i ? `${r.e}-${r.i}` : '';
const rowsWord = n => n === 1 ? 'row' : 'rows';
const hasWeight = r => Number.isFinite(r.tonnes);

function matchTag(r, tag) {
    if (tag === 'all') return true;
    if (tag === 'three') return THREE.includes(r.code);
    if (CODES.includes(tag)) return r.code === tag;
    return Array.isArray(r.tags) && r.tags.includes(tag);
}

function coverage(rows) {
    const c = { total: rows.length, coded: 0, multi: 0, review: 0, missing: 0 };
    for (const r of rows) {
        const st = statusOf(r);
        c[st]++;
        if (isMulti(r)) c.multi++;
    }
    return c;
}

// Each report row counts once for every country in its own set. Counts are never summed across countries.
function ranking(rows) {
    const counts = new Map();
    for (const r of rows) for (const iso of viaOf(r)) counts.set(iso, (counts.get(iso) || 0) + 1);
    return [...counts.entries()];
}

export function mountTransit(root, data, params, change) {
    const records = Array.isArray(data.records) ? data.records : [];
    const names = data.names || {};
    const years = Array.isArray(data.years) && data.years.length ? data.years : [DEFAULT_YEAR];
    const extracted = data.extracted || '';
    const nm = iso => names[iso] || iso;
    const lab = iso => iso ? (names[iso] ? `${names[iso]} (${iso})` : iso) : 'Not stated';
    const sortName = (a, b) => nm(a).localeCompare(nm(b), 'en');

    const byId = new Map();
    const byYear = new Map();
    for (const r of records) {
        byId.set(r.id, r);
        if (!r.ok) continue;
        if (!byYear.has(r.year)) byYear.set(r.year, []);
        byYear.get(r.year).push(r);
    }

    const get = k => params.get(k) || '';
    const yearIn = Number(get('year'));
    const sideIn = get('side');
    const s = {
        year: years.includes(yearIn) ? yearIn : years.includes(DEFAULT_YEAR) ? DEFAULT_YEAR : years[years.length - 1],
        tag: TAGS.some(t => t[0] === get('tag')) ? get('tag') : 'three',
        iso: get('iso'),
        partner: get('partner'),
        side: ['export','X'].includes(sideIn) ? 'X' : ['import','M'].includes(sideIn) ? 'M' : '',
        via: get('via'),
        pair: /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(get('pair')) ? get('pair') : '',
        status: STATUSES.some(t => t[0] && t[0] === get('status')) ? get('status') : '',
        id: get('id'),
        page: Math.max(0, (parseInt(get('page'), 10) || 1) - 1)
    };
    const pageGiven = params.has('page');
    let view = { base: [], rank: [], cov: coverage([]), rows: [] };
    let showAllRank = false;
    const itemBtns = new Map();
    let rankBtns = new Map();
    const narrow = window.matchMedia ? window.matchMedia('(max-width: 900px)') : { matches: false };

    function push() {
        const o = { year: s.year };
        if (s.tag !== 'three') o.tag = s.tag;
        if (s.iso) o.iso = s.iso;
        if (s.partner) o.partner = s.partner;
        if (s.side) o.side = s.side === 'X' ? 'export' : 'import';
        if (s.via) o.via = s.via;
        if (s.pair) o.pair = s.pair;
        if (s.status) o.status = s.status;
        if (s.id) o.id = s.id;
        if (s.page > 0) o.page = s.page + 1;
        change(o);
    }

    /* ---------- persistent controls ---------- */
    let uid = 0;
    function selectField(label, onChange) {
        const id = `btr-f-${++uid}-${Math.random().toString(36).slice(2, 7)}`;
        const el = h('select', 'btr-select');
        el.id = id;
        const lbl = h('label', 'btr-lbl', label);
        lbl.htmlFor = id;
        el.addEventListener('change', () => onChange(el.value));
        return { el, wrap: h('div', 'btr-field', lbl, el) };
    }
    function fillSelect(el, opts, value) {
        const list = value && !opts.some(o => o[0] === value) ? [...opts, [value, lab(value)]] : opts;
        el.replaceChildren(...list.map(([v, t]) => {
            const o = h('option', '', t);
            o.value = v;
            return o;
        }));
        el.value = value;
    }
    function filtersChanged() {
        s.page = 0;
        render({ dropId: true });
        push();
    }

    const fYear = selectField('Year', v => {
        s.year = Number(v);
        // Retain the chosen countries even if the new year has no matches.
        s.id = '';
        filtersChanged();
    });
    const fTag = selectField('Waste code or text', v => { s.tag = v; filtersChanged(); });
    const fIso = selectField('Reporting country', v => { s.iso = v; filtersChanged(); });
    const fPartner = selectField('Partner country', v => { s.partner = v; filtersChanged(); });
    const fVia = selectField('Transit country', v => { s.via = v; filtersChanged(); });

    function toggleGroup(label, defs, onPick) {
        const btns = defs.map(([v, t]) => {
            const count = h('span', 'btr-sub');
            const b = h('button', 'btr-btn', h('span', '', t), count);
            b.type = 'button';
            b.addEventListener('click', () => onPick(v));
            return { v, b, count };
        });
        const group = h('div', 'btr-group', btns.map(x => x.b));
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', label);
        return { group, btns };
    }
    const sideGroup = toggleGroup('Report side', SIDES, v => { s.side = v; filtersChanged(); });
    // The distribution cards below are the coding filter. This row only adds the subset of fully coded rows.
    const statusGroup = toggleGroup('Subset of fully coded rows', STATUSES.filter(t => t[0] === 'multi'), v => pickStatus(v));
    function pickStatus(v) {
        s.status = s.status === v ? '' : v;
        if (s.status === 'review' || s.status === 'missing') s.via = '';
        s.page = 0;
        render({ dropId: true, reveal: true, focusStat: v });
        push();
    }

    const controls = h('div', 'btr-controls',
        fYear.wrap, fTag.wrap, fIso.wrap, fPartner.wrap, fVia.wrap,
        h('div', 'btr-field btr-sidefield', h('span', 'btr-lbl', 'Report side'), sideGroup.group));
    controls.id = 'btr-controls';
    const summary = h('p', 'btr-summary');
    const editBtn = h('button', 'btr-btn btr-edit', 'Edit filters');
    editBtn.type = 'button';
    editBtn.setAttribute('aria-controls', 'btr-controls');
    editBtn.setAttribute('aria-expanded', 'false');
    editBtn.addEventListener('click', () => {
        const open = root2.classList.toggle('is-edit');
        editBtn.setAttribute('aria-expanded', String(open));
        editBtn.textContent = open ? 'Done' : 'Edit filters';
    });
    const summaryRow = h('div', 'btr-summaryrow', summary, editBtn);
    let statBtns = new Map();
    const chips = h('div', 'btr-chips');
    const yearNote = h('p', 'btr-note');
    const cover = h('section', 'btr-cover');
    cover.setAttribute('aria-label', 'Transit coding coverage');

    /* ---------- map column ---------- */
    const mapTitle = h('h2', 'btr-h2');
    const mapBox = h('div', 'btr-mapbox');
    const mapWrap = h('div', 'btr-mapwrap', mapBox);
    mapWrap.setAttribute('role', 'group');
    mapWrap.setAttribute('aria-label', 'Country map. The lists give the same information as text.');
    const legend = h('ul', 'btr-legend');
    const mapNote = h('p', 'btr-mapnote');
    const detail = h('div', 'btr-detail');
    detail.tabIndex = -1;
    detail.tabIndex = -1;

    /* ---------- list column ---------- */
    const rankBox = h('div', 'btr-rank');
    const rankMore = h('button', 'btr-btn btr-rankmore');
    rankMore.type = 'button';
    rankMore.addEventListener('click', () => { showAllRank = !showAllRank; drawRank(); });
    const rankWrap = h('section', 'btr-card',
        h('h2', 'btr-h2', 'Rows naming each transit country'),
        h('p', 'btr-sub2', 'One row can count for several countries. Select a country to see its rows.'),
        rankBox, rankMore);

    const csvBtn = h('button', 'btr-btn btr-csv');
    csvBtn.type = 'button';
    csvBtn.addEventListener('click', exportCSV);
    const listStatus = h('p', 'btr-status');
    listStatus.setAttribute('role', 'status');
    const listUl = h('ul', 'btr-list');
    const listWrap = h('div', 'btr-listwrap', listUl);
    listWrap.tabIndex = 0;
    listWrap.setAttribute('role', 'region');
    listWrap.setAttribute('aria-label', 'Reporting rows');
    const prev = h('button', 'btr-btn', 'Previous');
    const next = h('button', 'btr-btn', 'Next');
    prev.type = next.type = 'button';
    const pageLbl = h('span', 'btr-pagelbl');
    prev.addEventListener('click', () => gotoPage(s.page - 1));
    next.addEventListener('click', () => gotoPage(s.page + 1));
    const pager = h('div', 'btr-pager', prev, pageLbl, next);
    const backToFilters = h('button', 'btr-btn', 'Back to filters');
    backToFilters.type = 'button';
    backToFilters.addEventListener('click', () => {
        const target = editBtn.getClientRects().length ? editBtn : fYear.el;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'center'});
    });
    const listHeading = h('h2', 'btr-h2', 'Reporting rows');
    listHeading.tabIndex = -1;
    const listCard = h('section', 'btr-card btr-listcard',
        listHeading,
        h('p', 'btr-sub2', 'Only fully identified rows can match a transit country.'),
        h('div', 'btr-statusrow', statusGroup.group, backToFilters),
        h('div', 'btr-listhead', listStatus, csvBtn),
        listWrap, pager);

    const caveat = h('p', 'btr-caveat', NOTE + ' Map dots sit at country level and show no site locations. ',
        link('Basel waste codes and annexes', 'https://www.basel.int/Portals/4/download.aspx?e=UNEP-CHW-IMPL-CONVTEXT-2023.English.pdf'));

    const root2 = h('div', 'btr',
        h('p', 'btr-intro', 'Reported countries have no stated order. Battery codes · ',
            explain('A1160', 'Basel Convention, Annex VIII. Waste lead-acid batteries, whole or crushed.'), ', ', explain('A1170'), ' and ', explain('B1090'), '.'),
        yearNote, summaryRow, controls, chips, cover,
        h('div', 'btr-layout',
            h('div', 'btr-left',
                h('section', 'btr-card', mapTitle, legend, mapWrap, mapNote),
                detail),
            h('div', 'btr-right', rankWrap, listCard)),
        caveat);
    root.replaceChildren(root2);

    /* ---------- drawing ---------- */
    function compare(a, b) {
        const order = { coded: 0, review: 1, missing: 2 };
        const d = order[statusOf(a)] - order[statusOf(b)];
        if (d) return d;
        const wa = hasWeight(a), wb = hasWeight(b);
        if (wa !== wb) return wa ? -1 : 1;
        if (wa && a.tonnes !== b.tonnes) return b.tonnes - a.tonnes;
        return String(a.id).localeCompare(String(b.id));
    }
    const statusMatch = r => !s.status || (s.status === 'multi' ? isMulti(r) : statusOf(r) === s.status);

    function render(opts = {}) {
        if (s.via && ['review','missing'].includes(s.status)) s.status = '';
        const pool = (byYear.get(s.year) || []).filter(r => matchTag(r, s.tag));
        const base = pool.filter(r =>
            (!s.iso || r.iso === s.iso) && (!s.partner || r.partner === s.partner) &&
            (!s.side || r.side === s.side) && (!s.pair || pairOf(r) === s.pair));
        const rank = ranking(base).sort((a, b) => b[1] - a[1] || sortName(a[0], b[0]));
        const rows = base.filter(r => (!s.via || viaOf(r).includes(s.via)) && statusMatch(r)).sort(compare);
        view = { base, rank, cov: coverage(base), rows };

        if (opts.dropId) s.id = '';
        if (s.id && !rows.some(r => r.id === s.id)) s.id = '';
        if (!s.id && rows.length && (s.pair || s.status === 'review' || s.status === 'missing')) s.id = rows[0].id;
        if (opts.first && s.id && !pageGiven) {
            const idx = rows.findIndex(r => r.id === s.id);
            if (idx >= 0) s.page = Math.floor(idx / PAGE);
        }
        s.page = Math.min(s.page, Math.max(0, Math.ceil(rows.length / PAGE) - 1));

        drawControls(pool);
        drawCover();
        drawRank();
        drawList();
        drawSelection();
        const target = opts.focusRank ? rankBtns.get(opts.focusRank) : opts.focusStat ? statBtns.get(opts.focusStat) : null;
        if (opts.reveal) {
            listHeading.focus({preventScroll:true});
            listHeading.scrollIntoView({block:'start'});
        } else if (target) target.focus({preventScroll:true});
    }

    function distinct(pool, key) {
        const counts = new Map();
        for (const r of pool) if (r[key]) counts.set(r[key], (counts.get(r[key]) || 0) + 1);
        return [...counts.entries()].sort((a, b) => sortName(a[0], b[0])).map(([iso, n]) => [iso, `${nm(iso)} (${fmt(n)})`]);
    }

    function drawControls(pool) {
        fillSelect(fYear.el, [...years].map(y => [String(y), y === 2025 ? '2025 (partial)' : String(y)]), String(s.year));
        fillSelect(fTag.el, TAGS, s.tag);
        fillSelect(fIso.el, [['', 'All reporters'], ...distinct(pool, 'iso')], s.iso);
        fillSelect(fPartner.el, [['', 'All partners'], ...distinct(pool, 'partner')], s.partner);
        fillSelect(fVia.el, [['', 'Any transit country'],
            ...view.rank.slice().sort((a, b) => sortName(a[0], b[0])).map(([iso, n]) => [iso, `${nm(iso)} (${fmt(n)})`])], s.via);
        for (const { v, b } of sideGroup.btns) b.setAttribute('aria-pressed', String(v === s.side));
        const c = view.cov;
        const filtered = s.via ? coverage(view.base.filter(r => viaOf(r).includes(s.via))) : c;
        for (const { v, b, count } of statusGroup.btns) {
            b.setAttribute('aria-pressed', String(v === s.status));
            count.textContent = fmt(filtered.multi);
        }
        const sideName = SIDES.find(t => t[0] === s.side)[1];
        const parts = [String(s.year), TAGS.find(t => t[0] === s.tag)[1], s.iso ? nm(s.iso) : 'All reporters',
            s.partner ? 'Partner ' + nm(s.partner) : null, s.via ? 'Transit ' + nm(s.via) : null, sideName];
        summary.textContent = parts.filter(Boolean).join(' · ');
        yearNote.replaceChildren(...(s.year === 2025 ? ['2025 is partial. Some countries have not reported yet.']
            : s.year <= 2015 ? ['Reports for 2001 to 2015 use an earlier format with different section numbering. Read transit coverage with care.'] : []));
        yearNote.hidden = !yearNote.childNodes.length;

        const chipList = [];
        if (s.pair) {
            const [a, b] = s.pair.split('-');
            chipList.push(chip('Reports from', `${nm(a)} to ${nm(b)}`, () => { s.pair = ''; filtersChanged(); }));
        }
        if (s.via) chipList.push(chip('Transit', nm(s.via), () => { s.via = ''; filtersChanged(); }));
        if (s.via || s.status || s.pair) {
            const n = view.rows.length;
            const exports = view.rows.filter(r => r.side === 'X').length;
            const importers = new Set(view.rows.map(r => r.i));
            const to = importers.size === 1 ? ' · Importer ' + nm(view.rows[0].i) : '';
            chipList.push(h('strong', 'btr-result', fmt(n) + ' matching ' + rowsWord(n) +
                ' · Export reports ' + fmt(exports) + ' · Import reports ' + fmt(n - exports) + to));
        }
        if (s.iso || s.partner || s.side || s.status || s.pair || s.via || s.tag !== 'three') {
            const reset = h('button', 'btr-btn btr-reset', 'Reset filters');
            reset.type = 'button';
            reset.addEventListener('click', () => {
                Object.assign(s, { tag: 'three', iso: '', partner: '', side: '', via: '', pair: '', status: '', id: '' });
                filtersChanged();
                (narrow.matches ? editBtn : fYear.el).focus();
            });
            chipList.push(reset);
        }
        chips.replaceChildren(...chipList);
        chips.hidden = !chipList.length;
    }

    function chip(kind, text, onClear) {
        const x = h('button', 'btr-x', 'Clear');
        x.type = 'button';
        x.setAttribute('aria-label', `Clear ${kind.toLowerCase()} ${text}`);
        x.addEventListener('click', () => { onClear(); (narrow.matches ? editBtn : fVia.el).focus(); });
        return h('span', 'btr-chip', h('span', 'btr-chiplbl', kind), h('strong', '', text), x);
    }

    function drawCover() {
        const c = view.cov;
        const pct = n => {
            if (!c.total) return '—';
            const value = n / c.total * 100;
            if (n > 0 && value < 1) return '<1%';
            if (n < c.total && value > 99) return '>99%';
            return Math.round(value) + '%';
        };
        const w = n => c.total ? `${n / c.total * 100}%` : '0%';
        const seg = (cls, n) => {
            const el = h('span', `btr-seg ${cls}`);
            el.style.width = w(n);
            return el;
        };
        statBtns = new Map();
        // Each figure is a filter for the row list. Counts always use all rows in view.
        const stat = (key, label, n, sub, cls, note) => {
            const on = s.status === key;
            const b = h('button', 'btr-statbtn' + (on ? ' is-on' : ''),
                h('span', 'btr-statn', fmt(n)), h('span', 'btr-statl', label), h('span', 'btr-stats', sub),
                note ? h('span', 'btr-statnote', note) : null);
            b.type = 'button';
            b.setAttribute('aria-pressed', String(on));
            b.setAttribute('aria-label', `${label}: ${fmt(n)} rows, ${sub}. ${on ? 'Selected. Press to show all rows.' : 'Show these rows.'}`);
            b.disabled = !n && !on;
            b.addEventListener('click', () => pickStatus(key));
            statBtns.set(key, b);
            return h('li', `btr-stat ${cls}`, b);
        };
        const bar = h('div', 'btr-bar', seg('is-coded', c.coded), seg('is-review', c.review), seg('is-missing', c.missing));
        bar.setAttribute('aria-hidden', 'true');
        const coded = stat('coded', 'Fully coded', c.coded, pct(c.coded), 'is-coded' + (s.status === 'multi' ? ' is-part' : ''));
        if (c.coded) coded.append(h('span','btr-included', `Of these, ${fmt(c.multi)} ${c.multi === 1 ? 'names' : 'name'} several countries.`));
        cover.replaceChildren(
            h('p','btr-coverline', c.total ? [
                h('strong', '', `${fmt(c.coded)} of ${fmt(c.total)}`),
                ' report rows have fully identified transit countries.'
            ] : 'No report rows match these filters.'),
            ...(c.total ? [bar, h('ul', 'btr-stats-list', coded,
                stat('review', 'Needs review', c.review, pct(c.review), 'is-review'),
                stat('missing', 'No country stated', c.missing, pct(c.missing), 'is-missing', 'Transit unknown'))] : []),
            h('p','btr-scope','Select a count to filter the list. Totals include both partners’ reports when both are selected. One movement may appear twice.'));
    }

    function drawRank() {
        rankBtns = new Map();
        const rank = view.rank;
        if (!rank.length) {
            rankBox.replaceChildren(h('p', 'btr-empty', view.base.length
                ? 'None of these rows names a recognised transit country.' : 'No report rows match these filters.'));
            rankMore.hidden = true;
            return;
        }
        const short = narrow.matches ? 5 : RANK_SHORT;
        const shown = showAllRank ? rank : rank.slice(0, short);
        const chosen = rank.findIndex(([iso]) => iso === s.via);
        if (!showAllRank && chosen >= short) shown.push(rank[chosen]);
        const max = rank[0][1];
        const items = shown.map(([iso, n]) => {
            const fill = h('span', 'btr-rankfill');
            fill.style.width = `${n / max * 100}%`;
            const b = h('button', 'btr-rankitem' + (iso === s.via ? ' is-on' : ''),
                h('span', 'btr-rankname', nm(iso)),
                h('span', 'btr-rankn', `${fmt(n)} ${rowsWord(n)}`),
                h('span', 'btr-ranktrack', fill));
            b.type = 'button';
            b.setAttribute('aria-pressed', String(iso === s.via));
            b.addEventListener('click', () => {
                s.via = s.via === iso ? '' : iso;
                s.page = 0;
                render({ dropId: true, focusRank: iso, reveal: s.via === iso });
                push();
            });
            rankBtns.set(iso, b);
            return h('li', '', b);
        });
        rankBox.replaceChildren(h('ol', 'btr-ranklist', items));
        rankMore.hidden = rank.length <= short || (!showAllRank && shown.length === rank.length);
        rankMore.textContent = showAllRank ? 'Show fewer' : `Show all ${fmt(rank.length)} countries`;
    }

    function itemNode(r) {
        const via = viaOf(r);
        const st = statusOf(r);
        const stText = st === 'review' ? 'Text not matched' : st === 'missing' ? 'No country stated' : via.length > 1 ? 'Several countries' : 'Fully coded';
        const meta = [
            r.code || r.rawCode || 'No code',
            hasWeight(r) ? `${fmt(r.tonnes)} tonnes` : 'No usable weight',
            `${r.side === 'X' ? 'Export' : 'Import'} report by ${nm(r.iso)}`
        ].join(' · ');
        const transitText = st === 'coded' ? via.map(nm).join(', ') : stText;
        const on = r.id === s.id;
        const b = h('button', 'btr-item' + (on ? ' is-on' : ''),
            h('span', 'btr-route', `${r.e ? nm(r.e) : 'Exporter not stated'} to ${r.i ? nm(r.i) : 'importer not stated'}`),
            h('span', 'btr-meta', meta),
            h('span', 'btr-via', h('span', `btr-badge is-${st}`, stText), st === 'coded' ? h('span', 'btr-vianames', transitText) : null));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => {
            s.id = r.id;
            drawSelection();
            push();
            const pos = detail.getBoundingClientRect();
            if (narrow.matches || pos.top < 65 || pos.top > innerHeight - 145) {
                detail.focus({preventScroll:true});
                detail.scrollIntoView({block:'start'});
            }
        });
        itemBtns.set(r.id, b);
        return h('li', '', b);
    }

    // Zero matches: say which filter emptied the list and offer the way back.
    function emptyItem() {
        const narrowedByCoding = view.base.length && (s.via || s.status);
        const b = h('button', 'btr-btn', narrowedByCoding ? 'Clear transit and coding filters' : 'Reset filters');
        b.type = 'button';
        b.addEventListener('click', () => {
            if (narrowedByCoding) Object.assign(s, { via: '', status: '' });
            else Object.assign(s, { tag: 'three', iso: '', partner: '', side: '', via: '', pair: '', status: '' });
            filtersChanged();
        });
        return h('li', 'btr-empty', h('p', '', narrowedByCoding
            ? `None of the ${fmt(view.base.length)} rows in this view match the transit or coding choice.`
            : `No ${s.year} report rows match these filters.`), b);
    }

    function drawList() {
        const category = STATUSES.find(([key]) => key === s.status)?.[1];
        listHeading.textContent = ['Reporting rows', s.via && nm(s.via), s.status && category].filter(Boolean).join(' · ');
        itemBtns.clear();
        const rows = view.rows;
        const pages = Math.max(1, Math.ceil(rows.length / PAGE));
        const start = s.page * PAGE;
        const slice = rows.slice(start, start + PAGE);
        listUl.replaceChildren(...(slice.length ? slice.map(itemNode) : [emptyItem()]));
        listWrap.scrollTop = 0;
        const sub = rows.length && rows.length < view.base.length ? ` · ${fmt(view.base.length)} in this view` : '';
        listStatus.textContent = rows.length
            ? `Showing ${fmt(start + 1)} to ${fmt(start + slice.length)} of ${fmt(rows.length)} ${rowsWord(rows.length)}${sub}`
            : 'No rows to show';
        pageLbl.textContent = `Page ${s.page + 1} of ${pages}`;
        prev.disabled = s.page <= 0;
        next.disabled = s.page >= pages - 1;
        csvBtn.disabled = !rows.length;
        csvBtn.textContent = `Download CSV (${fmt(rows.length)})`;
        pager.hidden = pages <= 1;
    }

    function gotoPage(p) {
        const pages = Math.max(1, Math.ceil(view.rows.length / PAGE));
        s.page = Math.min(Math.max(0, p), pages - 1);
        drawList();
        drawSelection();
        push();
    }

    function rowMarkers(r) {
        const via = viaOf(r);
        const out = [];
        const seen = new Set();
        const add = (iso, role, label) => {
            if (!iso || seen.has(iso)) return;
            seen.add(iso);
            out.push({ iso, role, count: 1, label });
        };
        const overlap = iso => via.includes(iso) ? ', also named as transit' : '';
        add(r.e, 'export', `${nm(r.e)}, exporter${overlap(r.e)}`);
        add(r.i, 'import', `${nm(r.i)}, importer${overlap(r.i)}`);
        for (const v of via) add(v, 'transit', `${nm(v)}, transit country`);
        return out;
    }

    function onMapSelect(iso) {
        const r = s.id ? byId.get(s.id) : null;
        if (r && !viaOf(r).includes(iso)) return;
        s.via = s.via === iso ? '' : iso;
        s.page = 0;
        render({ focusRank: iso, reveal: s.via === iso });
        push();
    }

    function legendItem(role, text) {
        const sw = h('span', `btr-sw is-${role}`);
        sw.setAttribute('aria-hidden', 'true');
        return h('li', 'btr-legitem', sw, text);
    }

    function drawSelection() {
        for (const [id, b] of itemBtns) {
            b.classList.toggle('is-on', id === s.id);
            b.setAttribute('aria-pressed', String(id === s.id));
        }
        const r = s.id ? byId.get(s.id) : null;
        const markers = r ? rowMarkers(r)
            : view.rank.map(([iso, n]) => ({ iso, role: 'transit', count: n, label: `${nm(iso)}, ${fmt(n)} ${rowsWord(n)}` }));
        const selected = r ? (viaOf(r).includes(s.via) ? s.via : null) : (s.via || null);
        mapTitle.textContent = r ? 'Selected row on the map' : 'Transit countries by number of report rows';
        mapBox.replaceChildren();
        try {
            renderReportMap(mapBox, { markers, selected, onSelect: onMapSelect, overview: !r });
        } catch {
            mapBox.append(h('p', 'btr-empty', 'The map could not be drawn. The lists give the same information.'));
        }
        if (r) {
            const overlap = viaOf(r).some(v => v === r.e || v === r.i);
            legend.replaceChildren(legendItem('export', 'Exporter'), legendItem('import', 'Importer'),
                legendItem('transit', 'Transit country, unordered'));
            mapNote.textContent = 'Dots sit at country level and show no route or order.' +
                (overlap ? ' A country that is also an exporter or importer is drawn once in its own colour.' : '');
        } else {
            legend.replaceChildren(legendItem('transit', 'Circle size shows how many rows name each country.'));
            mapNote.textContent = 'Select a row to see its exporter, importer and transit countries. Dots sit at country level and show no route.';
        }
        detail.replaceChildren(...detailNodes(r));
    }

    function kv(k, v) {
        if (v == null || v === '' || v === false) return null;
        return h('div', 'btr-kv', h('dt', '', k), h('dd', '', v));
    }

    function detailNodes(r) {
        if (!s.id) return [h('p', 'btr-empty btr-pick', 'Select a reporting row to see the original wording, codes and weight.')];
        if (!r) return [h('p', 'btr-empty btr-pick', 'That row was not found in the data.')];
        const via = viaOf(r);
        const st = statusOf(r);
        const inList = view.rows.some(x => x.id === r.id);
        const roles = rowMarkers(r).map(m => {
            const sw = h('span', `btr-sw is-${m.role}`);
            sw.setAttribute('aria-hidden', 'true');
            return h('li', 'btr-role', sw, h('span', 'btr-rolelbl', m.role === 'transit' ? 'Transit' : ROLE_WORD[m.role]), nm(m.iso),
                m.role !== 'transit' && via.includes(m.iso) ? h('em', 'btr-ovl', 'also named as transit') : null);
        });
        const stText = st === 'coded' ? 'Fully recognised'
            : st === 'review' ? 'Needs review. The text could not be matched fully to countries.' : 'No country stated. Transit cannot be determined from this field.';
        const weight = hasWeight(r)
            ? `${fmt(r.tonnes)} tonnes${r.amount ? `, original ${r.amount}` : ''}`
            : r.amount ? `No usable weight, original ${r.amount}` : 'Not stated';
        const codeText = r.code || r.rawCode || 'No code';
        const rawCodeNote = r.rawCode && r.rawCode !== r.code ? `original ${r.rawCode}` : '';
        const pairBtn = r.e && r.i && s.pair !== pairOf(r) ? (() => {
            const b = h('button', 'btr-btn', `Browse this exporter and importer pair`);
            b.type = 'button';
            b.addEventListener('click', () => {
                s.pair = pairOf(r);
                s.page = 0;
                render({reveal:true});
                push();
            });
            return b;
        })() : null;
        const closeBtn = h('button', 'btr-btn', 'Close row');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', () => {
            const previous = itemBtns.get(s.id) || listHeading;
            s.id = '';
            drawSelection();
            push();
            previous.focus();
        });
        const recordHref = `#reports=records&tag=all&year=${encodeURIComponent(r.year)}&iso=${encodeURIComponent(r.iso)}&id=${encodeURIComponent(r.id)}`;
        const reportLink = typeof r.url === 'string' && r.url.startsWith('https://')
            ? link('Original report', r.url, 'btr-link') : h('span', 'btr-muted', 'No original report link');
        return [
            h('section', 'btr-card btr-selected',
                h('h2', 'btr-h2', `${r.e ? nm(r.e) : 'Exporter not stated'} to ${r.i ? nm(r.i) : 'importer not stated'}`),
                h('p', 'btr-sub2', `${r.side === 'X' ? 'Export' : 'Import'} report by ${nm(r.iso)} for ${r.year}. This is one report record.`),
                inList ? null : h('p', 'btr-review', 'This row is outside the current filters.'),
                h('ul', 'btr-roles', roles),
                via.length ? h('p', 'btr-sub2', 'Transit countries are an unordered set. No sequence is implied.') : null,
                h('dl', 'btr-dl',
                    kv('Original transit field', r.transit ? h('span', 'btr-raw', r.transit) : 'Not stated'),
                    kv('Transit coding', stText),
                    kv('Basel code', [codeText, rawCodeNote ? ` (${rawCodeNote})` : '']),
                    kv('Matched tags', Array.isArray(r.tags) && r.tags.length ? r.tags.join(', ') : ''),
                    kv('Original description', r.text ? h('span', 'btr-raw', r.text) : ''),
                    kv('Weight in this row', weight),
                    kv('Y codes', r.y), kv('H codes', r.hazard), kv('R codes', r.recovery), kv('D codes', r.disposal),
                    kv('National code', r.national),
                    kv('Section', r.section),
                    kv('Repeat', r.repeat ? 'Same as another row apart from the section number' : '')),
                h('p', 'btr-sub2', 'The weight is for this row only and is not added across rows or countries.'),
                h('div', 'btr-actions',
                    link('Open in records', recordHref, 'btr-link'), reportLink, pairBtn, closeBtn))
        ];
    }

    function exportCSV() {
        const rows = view.rows;
        if (!rows.length) return;
        const filters = [
            `year ${s.year}`, `match ${TAGS.find(t => t[0] === s.tag)[1]}`,
            s.iso && `reporter ${s.iso}`, s.partner && `partner ${s.partner}`,
            s.side && (s.side === 'X' ? 'export reports' : 'import reports'),
            s.pair && `pair ${s.pair}`, s.via && `transit ${s.via}`, s.status && `coding ${s.status}`
        ].filter(Boolean).join(' | ');
        const note = NOTE + (s.year === 2025 ? ' 2025 is partial.' : '') + (s.year <= 2015 ? ' Earlier reporting format.' : '');
        const headers = ['Extracted', 'Filters', 'Record ID', 'Year', 'Report side', 'Reporter ISO3', 'Reporter', 'Exporter ISO3', 'Exporter',
            'Importer ISO3', 'Importer', 'Partner ISO3', 'Original partner code', 'Basel code', 'Original Basel code', 'Matched tags',
            'Description', 'Original amount', 'Tonnes', 'Original transit field', 'Transit ISO3 (unordered)', 'Transit coding',
            'Y codes', 'H codes', 'R codes', 'D codes', 'National code', 'Section', 'Repeat row', 'Original report URL', 'Note'];
        const body = rows.map(r => [
            extracted, filters, r.id, r.year, r.side === 'X' ? 'Export' : 'Import', r.iso, nm(r.iso) || '', r.e, r.e ? nm(r.e) : '',
            r.i, r.i ? nm(r.i) : '', r.partner, r.rawPartner, r.code, r.rawCode, (r.tags || []).join('|'),
            r.text, r.amount, hasWeight(r) ? r.tonnes : null, r.transit, viaOf(r).join('|'), statusOf(r),
            r.y, r.hazard, r.recovery, r.disposal, r.national, r.section, r.repeat ? 'yes' : 'no', r.url, note
        ]);
        downloadCSV(`basel-transit-countries-${s.year}.csv`, headers, body);
    }

    render({ first: true });
}
