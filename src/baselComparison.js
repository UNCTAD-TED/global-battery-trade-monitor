// "One route, four annual reports": spent lead-acid batteries (HS 8549.11 / Basel A1160), exporter and importer reports
// in two systems (Basel national reports, UN Comtrade). All untrusted text goes through textContent / Node.append.
// The four-bar matrix and the inspector are separate modules; this file owns the shell, list, filters, URL state and CSV.
import { explain } from './readingAid.js';
import { YEARS, difference } from './comparisonData.js';
import { longDate } from './storyFindings.js';
import { flagUrl } from './economyFlag.js';
import { routeMatrix } from './routeMatrix.js';
import { routeInspector } from './routeInspector.js';
const SCOPES = [['four', 'All four reports'], ['both', 'Both systems'], ['all', 'Any report']];
const SCOPE_MEANING = {
    four: 'Both economies have a positive weight in each system.',
    both: 'Each system has at least one positive weight.',
    all: 'At least one of the four weights is available.',
};
const SORTS = [['weight', 'Weight'], ['gap', 'Largest gap'], ['name', 'Route name']];
const DASHBOARD = 'https://www.basel.int/Countries/NationalReporting/ReportingDashboard/tabid/8105/Default.aspx';
const NF = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
const FIELDS = ['bx', 'bm', 'cx', 'cm'];
const SPREAD_NOTE = 'The largest weight is at least 100 times the smallest. Check the source records and units. Figures are shown as supplied.';
const CSV_NOTE = 'Blank weights mean no positive match. UN Comtrade own estimates can only be identified on the map-selected side (x export, m import). Differences alone cannot establish illegal trade.';
const DIRECTIONAL = /^Basel (import|export)/i;
// tiny positive weights never round to a bare 0
const fmt = (v, nf, floor) => v > 0 && v < floor ? `<${floor}` : nf.format(v);
const formatTonnes = v => fmt(v, NF, 0.000001);

const h = (tag, cls, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
    return n;
};
const safeUrl = u => { try { return /^https?:$/.test(new URL(u).protocol) ? u : null; } catch { return null; } };
const has = v => v != null && Number.isFinite(v);
const top = r => Math.max(0, ...FIELDS.map(f => r[f] || 0));
const tradeTop = r => Math.max(r.cx || 0, r.cm || 0);
// Compare only the same reporter across systems. Unavailable gaps sort after actual zeroes.
const sideGap = (r,s) => {
    const d = difference(r['c' + s], r['b' + s]);
    return d === null ? -1 : Math.abs(d);
};
const gap = r => Math.max(sideGap(r,'x'),sideGap(r,'m'));
const gapSide = r => sideGap(r,'x') === sideGap(r,'m') ? 'Both sides' : sideGap(r,'x') > sideGap(r,'m') ? 'Exports' : 'Imports';
const wideSpread = r => top(r) >= 100 * Math.min(...FIELDS.map(f => r[f] || Infinity));
const nReports = r => FIELDS.filter(f => has(r[f])).length;
const inScope = (r, scope) => scope === 'four' ? FIELDS.every(f => r[f] > 0)
    : scope === 'both' ? (r.bx > 0 || r.bm > 0) && (r.cx > 0 || r.cm > 0)
    : nReports(r) > 0;
const flagImg = iso => {
    const src = flagUrl(iso);
    if (!src) return null;
    const i = h('img', 'economy-flag'); i.src = src; i.alt = ''; i.width = 16; i.height = 12; i.draggable = false;
    return i;
};

// Match positive, unrounded tonnes across the two reporting systems.
// The same weight may appear in two, three or all four columns.
export function matchingWeights(r) {
    const labels = { bx: 'Basel exports', bm: 'Basel imports', cx: 'UN Comtrade exports', cm: 'UN Comtrade imports' };
    const values = [...new Set([r.bx,r.bm].filter(v => has(v) && v > 0 && (v === r.cx || v === r.cm)))];
    const matches = values.map(v => {
        const columns = FIELDS.filter(key => r[key] === v);
        const reports = columns.length === 4 ? 'All four reports' :
            new Intl.ListFormat('en', {type:'conjunction'}).format(columns.map(key => labels[key]));
        return `${reports} show ${formatTonnes(v)} t.`;
    });
    return matches.length ? matches.join(' ') + ' Equal weights do not identify a shipment.' : '';
}

export function mountComparison(root, rows, names, initial, onChange) {
    const nm = iso => names?.[iso] || iso;
    const economy = iso => h('span','bc-name',flagImg(iso),nm(iso));
    const key = r => `${r.e}-${r.i}`;
    const label = r => `${nm(r.e)} → ${nm(r.i)}`;
    const init = initial || {};
    const state = {
        year: YEARS.includes(+init.year) ? +init.year : 2024,
        pair: init.pair || '',
        scope: SCOPES.some(s => s[0] === init.scope) ? init.scope : 'four',
        search: init.search || '',
        sort: SORTS.some(([id]) => id === init.sort) ? init.sort : 'weight',
    };
    const byYear = new Map(YEARS.map(y => [y, rows.filter(r => r.year === y && inScope(r, 'all'))]));
    const yearRows = () => byYear.get(state.year);
    const matches = r => {
        const q = state.search.trim().toLowerCase();
        const route = q.match(/^([a-z]{3})\s*(?:->|→|-| to )\s*([a-z]{3})$/);
        if (route) return key(r) === (route[1] + '-' + route[2]).toUpperCase();
        if (/^[A-Z]{3}$/.test(state.search.trim()) && Object.hasOwn(names, q.toUpperCase())) return [r.e, r.i].includes(q.toUpperCase());
        return !q || [r.e, r.i, nm(r.e), nm(r.i)].some(s => String(s).toLowerCase().includes(q));
    };
    const byWeight = (a, b) => tradeTop(b) - tradeTop(a) || top(b) - top(a);
    const byName = (a, b) => nm(a.e).localeCompare(nm(b.e)) || nm(a.i).localeCompare(nm(b.i));
    const filtered = () => yearRows().filter(r => inScope(r, state.scope) && matches(r))
        .sort((a,b) => state.sort === 'name' ? byName(a, b) || byWeight(a, b)
            : (state.sort === 'gap' && gap(b) - gap(a)) || byWeight(a, b) || byName(a, b));
    let pending = '';   // notice to show after the next update (initial deep-link widening)

    // ── static shell (built once, so search focus, cursor and list scroll survive every update)
    const btn = (cls, text, data) => {
        const b = h('button', cls, text); b.type = 'button';
        for (const [k, v] of Object.entries(data || {})) b.dataset[k] = v;
        return b;
    };
    const yearBtns = YEARS.map(y => {
        const unavailable = !byYear.get(y).length;
        const note = unavailable ? ' unavailable' : y === 2024 ? ' provisional' : '';
        const b = btn('bc-btn', [String(y), note && h('span', 'bc-sub', note)], { year: y });
        b.disabled = unavailable;
        return b;
    });
    const scopeBtns = SCOPES.map(([id, text]) => {
        const b = btn('bc-btn', [text + ' (', h('span', 'bc-count'), ')'], { scope: id });
        b.title = SCOPE_MEANING[id];
        return b;
    });
    const sortBtns = SORTS.map(([id, text]) => btn('bc-btn bc-sortbtn', text, { sort: id }));
    const search = h('input', 'bc-search'); search.type = 'search'; search.id = 'bc-search'; search.value = state.search;
    search.placeholder = 'Name, code or CAN-KOR'; search.autocomplete = 'off';
    const clearBtn = btn('bc-btn bc-clear', 'Clear', { action: 'clear-search' });
    clearBtn.setAttribute('aria-label', 'Clear economy search');
    const csvBtn = h('button', 'bc-btn bc-csv', 'Download CSV'); csvBtn.type = 'button';
    const status = h('div', 'bc-status');
    const live = h('span', 'bc-sr'); live.setAttribute('role', 'status');
    const list = h('ul', 'bc-list');
    const listWrap = h('div', 'bc-listwrap'); list.setAttribute('aria-label', 'Directed flows');
    listWrap.append(list);
    const detail = h('section', 'bc-detail');
    const title = h('h1', null, 'One route, four annual reports'); title.id = 'comparison-h'; title.tabIndex = -1;
    const group = (text, btns) => { const g = h('div', 'bc-group', btns); g.setAttribute('role', 'group'); g.setAttribute('aria-label', text); return g; };
    const searchLbl = h('div', 'bc-field', h('label', 'bc-lbl', 'Find an economy or route'), h('span', 'bc-searchrow', search, clearBtn)); searchLbl.firstChild.htmlFor = 'bc-search';
    const link = h('a', null, 'Basel Convention national reporting dashboard'); link.href = DASHBOARD; link.target = '_blank'; link.rel = 'noopener';
    const methods = h('details', 'bc-methods',
        h('summary', null, 'Methods and sources'),
        h('p', 'bc-caveat', 'Coverage, timing and waste classifications can differ. Annual totals cannot identify individual shipments or establish illegal trade. See the ', link, '.'),
        h('p', 'bc-caveat', 'The Monitor can identify UN Comtrade estimates only on the side used for the map. Unmarked weights may also be estimates.'),
        h('p', 'bc-caveat', CSV_NOTE),
        h('p', 'bc-caveat', `Basel reports extracted on ${longDate(init.baselDate)} · UN Comtrade extracted on ${longDate(init.tradeDate)} · 2024 provisional`));
    root.replaceChildren(h('div', 'bc',
        h('header', 'bc-head', title,
            h('p', 'bc-subtitle', 'Spent lead-acid batteries · Basel ', explain('A1160'), ' and UN Comtrade ', explain('HS 8549.11'), ' · tonnes per year · 2024 provisional')),
        h('div', 'bc-controls',
            searchLbl,
            h('div', 'bc-control', h('span','bc-lbl','Year'), group('Year', yearBtns)),
            h('div', 'bc-control', h('span','bc-lbl','Routes by available reports'), group('Scope', scopeBtns)),
            csvBtn),
        status, live,
        h('div', 'bc-layout',
            h('div', 'bc-side',
                h('div', 'bc-listhead', h('span', 'bc-lbl', 'Sort'), group('Sort', sortBtns)),
                listWrap),
            detail),
        methods));

    const changedYear = h('p', 'br-year-change');
    if (init.year && !YEARS.includes(+init.year)) {
        changedYear.setAttribute('role','status');
        changedYear.textContent = 'The requested year is unavailable. Showing ' + state.year + '. Available years are ' + YEARS[0] + '–' + YEARS.at(-1) + '.';
        title.after(changedYear);
    }

    // ── list
    let listKey = '';
    function renderList(fl) {
        const sig = [state.year, state.scope, state.search, state.sort, fl.length].join('|');
        if (sig === listKey) return false;
        listKey = sig;
        if (!fl.length) { list.replaceChildren(h('li', 'bc-empty', 'No routes match.')); listWrap.scrollTop = 0; return true; }
        list.replaceChildren(...fl.map(r => {
            const measure = state.sort === 'gap' ? (gap(r) < 0 ? 'N/A' : formatTonnes(gap(r)) + ' t')
                : formatTonnes(tradeTop(r) || top(r)) + ' t';
            const b = h('button', 'bc-item',
                h('span', 'bc-route', economy(r.e), h('span', 'bc-arrow', '→'), economy(r.i)),
                h('span', 'bc-meta', h('span', 'bc-measure', measure),
                    state.sort === 'gap' ? (gap(r) >= 0 ? gapSide(r) : null) : (!tradeTop(r) ? 'Basel' : null),
                    wideSpread(r) ? h('strong', 'bc-review', 'Check scale') : null));
            b.type = 'button'; b.dataset.pair = key(r);
            b.title = `${label(r)} · ${nReports(r)}/4 weights · ${state.sort === 'gap' ? 'Largest difference between systems' : (tradeTop(r) ? 'UN Comtrade' : 'Basel') + ' maximum'}`;
            return h('li', null, b);
        }));
        listWrap.scrollTop = 0;
        return true;
    }
    // scroll only the list container, never the window
    function reveal(center, sel = list.querySelector('.is-on')) {
        if (!sel) return;
        const top0 = sel.offsetTop, bottom = top0 + sel.offsetHeight, view = listWrap.clientHeight;
        if (center || top0 < listWrap.scrollTop || bottom > listWrap.scrollTop + view) {
            const centered = Math.max(0, top0 - (view - sel.offsetHeight) / 2);
            // Start on a complete row when the selected route is near the top.
            const start = centered < sel.offsetHeight && bottom <= view ? 0 : centered;
            // Align the top edge with the start of a route rather than its metadata.
            let first = sel.closest('li');
            while (first.previousElementSibling && first.offsetTop > start) first = first.previousElementSibling;
            listWrap.scrollTop = first.offsetTop + view >= bottom ? first.offsetTop : start;
        }
    }
    function markSelected() {
        for (const b of list.querySelectorAll('.bc-item')) {
            const on = b.dataset.pair === state.pair;
            b.classList.toggle('is-on', on);
            b.tabIndex = on ? 0 : -1;
            if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        }
    }

    // ── detail
    function reportLink(url, text) {
        const u = url && safeUrl(url);
        if (!u) return null;
        const a = h('a', null, text); a.href = u; a.target = '_blank'; a.rel = 'noopener';
        return h('li', null, a);
    }
    const action = (text, name) => btn('bc-btn bc-recover', text, { action: name });
    function recovery() {
        return h('div', 'bc-recovery',
            state.search ? action('Clear search', 'clear-search') : null,
            state.scope !== 'all' ? action('Show any report', 'widen') : null);
    }
    let disposeInspector;
    function renderDetail(fl) {
        disposeInspector?.();
        disposeInspector = null;
        const r = fl.find(x => key(x) === state.pair);
        if (!r) {
            detail.replaceChildren(h('div', 'bc-empty', h('p', null, 'No routes match this selection. Change the scope or the filter.'), recovery()));
            return;
        }
        const max = top(r) || 1;
        const shared = matchingWeights(r);
        const context = h('div','bc-mobile-context', h('span', null, `${state.year} · Spent lead-acid batteries`));
        const routes = h('button','bc-back','Change filters or route');
        routes.type = 'button';
        routes.addEventListener('click', () => {
            const on = list.querySelector('.is-on');
            reveal(true, on || undefined);
            (on || search).focus({preventScroll:true});
            listWrap.scrollIntoView({block:'end'});
        });
        context.append(routes);
        const { panel, onInspect, dispose } = routeInspector({ r, nm, formatTonnes, baselDate: init.baselDate,
            historyAvailable: init.economies?.[r.e] && init.economies?.[r.i] });
        disposeInspector = dispose;
        const matrix = routeMatrix({ r, nm, formatTonnes, max, onInspect });
        if (state.sort === 'gap' && gap(r) >= 0) {
            for (const s of ['x','m']) if (sideGap(r,s) === gap(r)) matrix.querySelector('.rm-d-' + s).classList.add('is-ranked');
        }
        const links = [reportLink(r.xUrl, `Table 4 · ${nm(r.e)} exports${r.bx ? '' : ' (no matching weight)'}`),
            reportLink(r.mUrl, `Table 5 · ${nm(r.i)} imports${r.bm ? '' : ' (no matching weight)'}`)].filter(Boolean);
        const evidence = h('a', 'bc-back bc-evidence', 'Inspect the A1160 rows →');
        evidence.href = `#reports=records&year=${r.year}&tag=A1160&pair=${key(r)}`;
        // direction-specific notes are drawn beside their bars by the matrix; every other note stays here
        const notes = (r.flags || []).filter(f => !DIRECTIONAL.test(String(f)));
        detail.replaceChildren(...[
            context,
            h('div', 'bc-route-head',
                h('h2', 'bc-pair', economy(r.e), ' → ', economy(r.i)),
                r.bx || r.bm ? evidence : null),
            h('p', 'bc-pairsub', `${state.year}${state.year === 2024 ? ' (provisional)' : ''} · ${nReports(r)} of 4 weights · Scale 0 to ${formatTonnes(max)} t · Select a weight for details.`),
            nReports(r) < 4 ? h('p', 'bc-missnote', 'A dashed line means no matching weight. Missing data cannot establish zero trade.') : null,
            wideSpread(r) ? h('p', 'bc-review', SPREAD_NOTE) : null,
            notes.length ? h('div', 'bc-flags bc-route-notes', h('strong', '', 'Source note' + (notes.length > 1 ? 's' : '')), h('ul', null, notes.map(f => h('li', null, String(f))))) : null,
            matrix,
            panel,
            shared ? h('p','bc-matching', shared) : null,
            links.length ? h('div', 'bc-links', h('h3', null, 'Official national reports'), h('ul', null, links)) : null,
        ].filter(Boolean));
    }

    // ── controls and CSV
    function csv(fl) {
        const cell = v => {
            if (v == null) return '';
            const s = String(v);
            return `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
        };
        const head = ['year', 'exporter_iso3', 'exporter', 'importer_iso3', 'importer', 'basel_export_t', 'basel_import_t', 'comtrade_export_t', 'comtrade_import_t', 'comtrade_estimated_side', 'basel_review_flags', 'table4_url', 'table5_url'];
        head.push('basel_code','hs_code','basel_extracted','comtrade_extracted','provisional','scale_review','interpretation');
        head.push('export_comtrade_minus_basel_t','import_comtrade_minus_basel_t','basel_import_minus_export_t','comtrade_import_minus_export_t');
        const body = fl.map(r => [r.year, r.e, nm(r.e), r.i, nm(r.i), r.bx, r.bm, r.cx, r.cm, r.est, (r.flags || []).join(' | '), r.xUrl, r.mUrl,
            'A1160', '854911', init.baselDate, init.tradeDate, r.year === 2024, wideSpread(r) ? SPREAD_NOTE : '', CSV_NOTE,
            difference(r.cx,r.bx), difference(r.cm,r.bm), difference(r.bm,r.bx), difference(r.cm,r.cx)].map(cell).join(','));
        return '﻿' + [head.join(','), ...body].join('\r\n') + '\r\n';
    }
    function download() {
        const url = URL.createObjectURL(new Blob([csv(filtered())], { type: 'text/csv;charset=utf-8' }));
        const a = h('a'); a.href = url; a.download = `battery-trade-comparison-${state.year}-${state.scope}.csv`;
        root.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    let lastPair = '';
    let preferredPair = state.pair;
    function changeYear(year) {
        changedYear.remove();
        state.year = year;
        const keep = yearRows().find(r => key(r) === preferredPair && matches(r));
        if (!keep) return;
        state.pair = preferredPair;
        if (!inScope(keep, state.scope)) {
            state.scope = 'all';
            pending = 'Showing Any report to keep this route in view.';
        }
    }
    function update() {
        if (!yearRows().length) {
            yearBtns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.year === state.year)));
            scopeBtns.forEach(b => { b.disabled = true; b.querySelector('.bc-count').textContent = '–'; });
            sortBtns.forEach(b => { b.disabled = true; });
            csvBtn.disabled = search.disabled = clearBtn.hidden = true;
            status.textContent = live.textContent = 'The comparison data for ' + state.year + ' could not be loaded. Choose another year or reload this page.';
            return;
        }
        search.disabled = false;
        scopeBtns.forEach(b => { b.disabled = false; });
        sortBtns.forEach(b => { b.disabled = false; });
        const fl = filtered();
        const previous = state.pair;
        const prevRow = previous && yearRows().find(r => key(r) === previous);
        if (!state.pair && lastPair && fl.some(r => key(r) === lastPair)) state.pair = lastPair;
        if (!fl.some(r => key(r) === state.pair)) state.pair = fl[0] ? key(fl[0]) : '';
        if (state.pair) {
            lastPair = state.pair;
            if (!preferredPair) preferredPair = state.pair;
        }
        const fellBack = previous && previous !== state.pair;
        const notice = fellBack
            ? `${prevRow ? label(prevRow) : previous.split('-').map(nm).join(' to ')} is outside this selection.${state.pair ? ' Showing the first route instead.' : ''}`
            : pending;
        pending = '';
        yearBtns.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.year === state.year)));
        sortBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
        const base = yearRows().filter(matches);
        scopeBtns.forEach(b => {
            b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope));
            b.querySelector('.bc-count').textContent = String(base.filter(r => inScope(r, b.dataset.scope)).length);
        });
        clearBtn.hidden = !state.search;
        const count = `${fl.length} of ${base.length} ${state.search.trim() ? 'matching ' : ''}routes in ${state.year}`;
        status.replaceChildren(h('strong', '', count), ' · ',
            state.sort === 'gap' ? 'Largest absolute gap between systems for the same reporter. ' : h('span', 'bc-meaning', SCOPE_MEANING[state.scope], ' '),
            explain('How routes are sorted', 'Weight ranks the larger UN Comtrade weight first, followed by Basel-only routes. Largest gap ranks the absolute difference between systems for the exporter or importer, whichever is larger. N/A means neither side has both weights. Route name sorts by exporter then importer. Check scale means the largest weight is at least 100 times the smallest.'));
        if (notice) status.append(h('strong', 'bc-review bc-notice', ' ' + notice));
        if (!fl.length) status.append(' ', recovery());
        live.textContent = [count, notice, state.pair && 'Selected ' + state.pair.split('-').map(nm).join(' to ')].filter(Boolean).join('. ');
        csvBtn.disabled = !fl.length;
        const rebuilt = renderList(fl); markSelected(); renderDetail(fl);
        reveal(rebuilt);
    }
    const emit = () => onChange?.({ year: state.year, pair: state.pair, scope: state.scope, search: state.search, sort: state.sort });

    root.addEventListener('click', e => {
        const t = e.target.closest('button');
        if (!t || !root.contains(t)) return;
        if (t.dataset.year) { changeYear(+t.dataset.year); }
        else if (t.dataset.scope) { preferredPair = ''; state.scope = t.dataset.scope; }
        else if (t.dataset.sort) { state.sort = t.dataset.sort; }
        else if (t.dataset.action === 'clear-search') { state.search = ''; search.value = ''; update(); emit(); search.focus({ preventScroll: true }); return; }
        else if (t.dataset.action === 'widen') { state.scope = 'all'; }
        else if (t.dataset.pair) { preferredPair = state.pair = t.dataset.pair; update(); emit();
            // on phones the detail sits below the list, so bring it into view after a tap
            if (getComputedStyle(detail).position === 'static') detail.scrollIntoView({ block: 'start' });
            return; }
        else { if (t === csvBtn) download(); return; }
        update(); emit();
    });
    search.addEventListener('input', () => { state.search = search.value; preferredPair = ''; update(); emit(); });
    list.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const items = [...list.querySelectorAll('.bc-item')], i = items.indexOf(document.activeElement);
        const next = items[i + (e.key === 'ArrowDown' ? 1 : -1)];
        if (i >= 0 && next) { e.preventDefault(); next.focus(); }
    });

    // an explicit, valid pair is never dropped: widen the scope (and clear the filter) until it is listed
    const wanted = state.pair && yearRows().find(r => key(r) === state.pair);
    if (wanted && !(inScope(wanted, state.scope) && matches(wanted))) {
        const said = [];
        if (!inScope(wanted, state.scope)) { state.scope = 'all'; said.push('scope widened to Any report'); }
        if (!matches(wanted)) { state.search = ''; search.value = ''; said.push('search cleared'); }
        pending = `This route is not in the requested selection: ${said.join(' and ')}.`;
    }
    update();
    reveal(true);
    if (wanted && matchMedia('(max-width:820px)').matches) {
        requestAnimationFrame(() => {
            if (detail.isConnected) detail.parentElement.scrollIntoView({ block: 'start' });
        });
    }
    // A projector or browser zoom can change both the visible list height
    // and the number of lines per route. Keep keyboard navigation in place.
    const listResize = new ResizeObserver(() => {
        if (!listWrap.isConnected) { listResize.disconnect(); return; }
        if (!listWrap.clientHeight) return;
        reveal(false, list.querySelector('.bc-item:focus') || undefined);
    });
    listResize.observe(listWrap);
    if (state.scope !== init.scope || state.search !== (init.search || '') || state.year !== +init.year || (init.pair && state.pair !== init.pair)) emit();
    return () => { disposeInspector?.(); listResize.disconnect(); root.replaceChildren(); };
}
