import * as d3 from 'd3';
import { STATE, METRIC_FORMAT, MAP_DISCLAIMER } from './config.js';
import { DataLoader } from './dataLoader.js';
import { POLICY_TIMELINE } from './storyData.js';
import { Calc, Findings, name as prose, pct as fpct, longDate, twoReportsNote } from './storyFindings.js';
import { StoryCharts, shortName, fadeIn } from './storyCharts.js';
import { createStoryMap } from './storyMap.js';
import { MatrixView } from './matrixView.js';
import { cssVar, ISO_MAP } from './baseMap.js';
import { noteBlocks, itemsHtml, sourcesHtml } from './storyCards.js';
import { chapterNo } from './storyMode.js';
import { bindProfileSearch, profileHash } from './profileSearch.js';
import { homeIntro, homeTools } from './home.js';
import { initFlowIntro } from './flowIntro.js';
import { initHomePreviews } from './homePreviews.js';
import { loadComparison } from './comparisonData.js';
import { mountComparison } from './baselComparison.js';
import { reportNav, reportView, reportTitle, showReport, comparisonOrigin } from './reportViews.js';
import './styles/baselComparison.css';

// Layers 1 and 2 (docs/design/LAYERS_V3.md): the entry page (#home) with five questions, and one page per
// question (#q=<id>). Every answer is computed from public/data when the page runs (no report figures here);
// the notes of the matching story chapter (src/storyData.js, verbatim and sourced) follow, set apart:
// "From the SMEP reports (IS)" and "Notes on the HS codes (WCO)", each only where it has content.
// Layer 3 is the explorer (src/main.js); "Explore in detail" links open it in the matching state.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = iso => shortName(iso);
const pct = v => fpct(v);   // whole per cent, one decimal below 10% (as in the story)
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const lc = t => t.charAt(0).toLowerCase() + t.slice(1);   // first letter only: codes such as HS stay in capitals
const Y = 2024;
const prov = 'ᵖ';
// products as phrases in running text (the list labels, such as "Lead-acid (8507.10 + 8507.20)", are not phrases)
const PHRASE = { BAT_ALL: 'batteries (HS 8507)', BAT_LIION: 'lithium-ion batteries (8507.60)', BAT_LA: 'lead-acid batteries (8507.10, 8507.20)', SPENT_11: 'spent lead-acid batteries (8549.11)', SPENT_ALL: 'spent batteries of all chemistries' };
const phrase = p => PHRASE[p.id] || lc(p.label);
const reported = (iso, y) => (STATE.meta.reporting[iso]?.[String(y)] || '').length > 0;
const explorerHash = (s, q) => '#' + new URLSearchParams({ p: s.product, y: s.year || Y, m: s.metric, v: s.view || 'map', s: s.preset || 'GLOBAL', q, ...(s.hs ? { hs: '1' } : {}) }).toString();

// ── computations (shared by the entry and the question pages)
async function exporters(product, metric) {
    const sum = await DataLoader.loadSummary(product);
    const isW = metric === 'weight', y = String(Y);
    const tot = isW ? sum.world[y].xw : sum.world[y].x;
    const list = Object.entries(sum.economies).map(([iso, ys]) => {
        const r = ys[y];
        if (!r || r.xs !== 'own' || (isW && r.xflag)) return null;
        const v = isW ? r.xw : r.x;
        return v > 0 ? { iso, v } : null;
    }).filter(Boolean).sort((a, b) => b.v - a.v);
    const k = isW ? 'xw' : 'x';
    return { tot, list, v0: sum.world['2016']?.[k], v1: sum.world[y][k], n0: sum.world['2016']?.nx, n1: sum.world[y]?.nx };
}
async function importers(product, metric) {
    const sum = await DataLoader.loadSummary(product);
    const isW = metric === 'weight', y = String(Y);
    const tot = isW ? sum.world[y].mw : sum.world[y].m;
    const list = Object.entries(sum.economies).map(([iso, ys]) => {
        const r = ys[y];
        if (!r || r.ms !== 'own' || (isW && r.mflag)) return null;
        const v = isW ? r.mw : r.m;
        return v > 0 ? { iso, v } : null;
    }).filter(Boolean).sort((a, b) => b.v - a.v);
    return { tot, list, xw: sum.world[y].xw, x: sum.world[y].x };
}
async function corridors(product) {
    const f = (await DataLoader.loadFlows(product, Y)).filter(d => d.src !== 'e' && d.w > 0);
    const vals = f.map(d => d.w).sort((a, b) => b - a);
    const tot = d3.sum(vals);
    let acc = 0, n = 0;
    while (n < vals.length && acc < tot / 2) acc += vals[n++];
    return { n, all: vals.length, flows: f, tot, half: acc };
}
async function twoReports(product, metric) {
    const f = (await DataLoader.loadFlows(product, Y)).filter(d => d.src !== 'e');
    const xk = metric === 'weight' ? 'xw' : 'xv', mk = metric === 'weight' ? 'mw' : 'mv';
    const big = d => Math.max(d[xk] || 0, d[mk] || 0);
    const top = f.filter(d => big(d) > 0).sort((a, b) => big(b) - big(a)).slice(0, 12);
    const one = top.filter(d => !(d[xk] > 0 && d[mk] > 0)).length;
    const k = top.filter(d => d[xk] > 0 && d[mk] > 0 && Math.abs(d[mk] / d[xk] - 1) > 0.25).length;
    const both = f.filter(d => d[xk] > 0 && d[mk] > 0);
    const sx = d3.sum(both, d => d[xk]), sm = d3.sum(both, d => d[mk]);
    return { top, one, k, n: top.length, both: both.length, diff: sx ? sm / sx - 1 : 0, xk, mk };
}
const signed = d => `${d >= 0 ? '+' : '−'}${Math.abs(d) < 0.1 ? (Math.abs(d) * 100).toFixed(1) : Math.round(Math.abs(d) * 100)}%`;

const PRODUCTS = {
    sources: [['BAT_ALL', 'All batteries'], ['BAT_LIION', 'Lithium-ion'], ['BAT_LA', 'Lead-acid']],
    spent: [['SPENT_11', 'Spent lead-acid (8549.11)'], ['SPENT_ALL', 'All spent batteries']],
    reports: [['SPENT_11', 'Spent lead-acid (8549.11)'], ['BAT_ALL', 'All batteries (HS 8507)']],
};
const MEASURES = [['value', 'Value'], ['weight', 'Weight']];

export const QUESTIONS = [
    {
        id: 'sources', action: 'Map exports', title: 'Where do batteries come from?', story: 'battery-boom',
        defaults: { pr: 'BAT_ALL', me: 'value' },
        async answer() {
            const e = await exporters('BAT_ALL', 'value');
            const a = e.list[0];
            return {
                num: pct(a.v / e.tot),
                text: `of world battery exports by value came from ${prose(a.iso)}, based on exporters’ own reports.`,
                caption: 'Share of world exports by value',
                rows: e.list.slice(0, 4).map(d => [nm(d.iso), d.v / e.tot, pct(d.v / e.tot)]),
            };
        },
    },
    {
        id: 'spent', action: 'Trace routes', title: 'Where do spent batteries go?', story: 'where-spent-go',
        defaults: { pr: 'SPENT_11', me: 'weight' },
        async answer() {
            const c = await Calc.spent();
            const top = c.flows.slice(0, c.n);
            const estimates = top.filter(d => d.wb === 'comtrade_estimate');
            const first = estimates.length > 0 && top.slice(0, estimates.length).every(d => d.wb === 'comtrade_estimate' && d.src === 'x');
            const last = top.at(-1);
            const note = first && estimates.length === top.length - 1 && last?.src === 'm'
                ? `UN Comtrade estimated the first ${estimates.length === 3 ? 'three' : estimates.length} export weights. The last route uses ${nm(last.i)}’s import weight.`
                : estimates.length ? `UN Comtrade estimated ${estimates.length} of these ${c.n} weights.` : '';
            return {
                num: `${c.n} of ${c.flows.length} routes`,
                text: `account for ${(100 * c.half / c.tot).toFixed(1)}% of the spent lead-acid battery weight on the map.`,
                note,
                caption: 'Share of mapped weight',
                rows: top.map(d => [`${nm(d.e)} → ${nm(d.i)}`, d.w / c.tot, `${(100 * d.w / c.tot).toFixed(1)}%`]),
            };
        },
    },
    {
        id: 'reports', action: 'Compare reports', title: 'Do exporters and importers agree?', story: 'two-reports',
        defaults: { pr: 'SPENT_11', me: 'weight' },
        async answer() {
            const { top, k, one } = await Calc.reports();
            const n = top.length;
            return {
                num: `${k} of ${n}`,
                text: 'top routes for spent lead-acid batteries show a gap of more than 25% of the export weight.',
                note: 'Ranked by the higher available weight.',
                caption: 'Number of routes',
                rows: [['Gap above 25%', k], ['Gap up to 25%', n - k - one], ['One weight available', one]]
                    .map(([label, count]) => [label, count / n, count]),
            };
        },
    },
    {
        id: 'blind', action: 'Check coverage', title: 'Who uses the newer battery codes?', story: 'cannot-see',
        defaults: {},
        async answer() {
            const z = (await Calc.hs()).byYear.at(-1);
            return {
                num: `${z.h6} of ${z.all} economies`,
                text: 'reported trade under the 2022 Harmonized System (HS). It separates spent batteries into five groups.',
                caption: 'Number of economies',
                rows: [['HS 2022', z.h6], ['Earlier HS versions', z.old], ['No 2024 data in UN Comtrade', z.all - z.rep]]
                    .map(([label, count]) => [label, count / z.all, count]),
            };
        },
    },
    {
        id: 'jai', action: 'View regional trade', title: 'Japan, ASEAN and India: who trades with whom?', story: 'regional-rules',
        defaults: {},
        async answer() { const h = await Findings['regional-rules'](); return { num: h.num, text: h.text.split(':')[0] }; },
    },
];

// The notes of a story chapter, set apart from the computed text: "From the SMEP reports (IS)" and "Notes on the
// HS codes (WCO)", verbatim, with their sources. Nothing is shown where a chapter has no notes.
function reportsHtml(id, level = 2) {
    return noteBlocks(id).map(b => `<section class="qp-reports qp-notes-${b.kind}" aria-label="${esc(b.label)}">
        <h${level} class="qp-h2">${esc(b.head)}</h${level}>
        <p class="qp-rnote">${b.kind === 'report' ? 'Text from the SMEP project reports' : 'Notes on the HS nomenclature'}, not from the UN Comtrade data on this page.</p>
        ${itemsHtml(b.items)}${sourcesHtml(b.srcs)}
      </section>`).join('');
}
const numsHtml = nums => `<div class="qp-nums">${nums.map(([v, l]) => `<div class="qp-num"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
const tabs = (key, items, cur, label) => `<div class="tb-fld"><span class="tb-cap">${esc(label)}</span><div class="tb-seg" role="group" aria-label="${esc(label)}">${items.map(([v, l]) =>
    `<button class="btn-toggle ${v === cur ? 'active' : ''}" type="button" data-qsw="${key}" data-val="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div></div>`;

export const Pages = {
    el: null,
    cur: null,

    init(el, { onNavigate }) {
        this.el = el;
        this.onNavigate = onNavigate;
        el.innerHTML = `<section id="page-home" class="pg pg-home hidden" aria-labelledby="home-h"></section>
            <section id="page-q" class="pg pg-q hidden" aria-labelledby="q-h"></section>`;
        el.tabIndex = -1;
        el.addEventListener('click', (e) => {
            const sw = e.target.closest('[data-qsw]');
            if (sw) { this.setSwitch(sw.dataset.qsw, sw.dataset.val); }
        });
    },

    has(id) { return QUESTIONS.some(q => q.id === id); },
    isOpen() { return this.el && !this.el.classList.contains('hidden'); },
    hide() { this._reportResize?.disconnect(); this._nav = (this._nav || 0) + 1; if (this.el) this.el.classList.add('hidden'); document.body.classList.remove('pages-open'); },
    show() { this._reportResize?.disconnect(); this._nav = (this._nav || 0) + 1; this.el.classList.remove('hidden'); document.body.classList.add('pages-open'); this.el.scrollTop = 0; window.scrollTo(0, 0); },

    // ── Layer 1: the entry
    async showHome(explore) {
        this.show();
        this.cur = null;
        const h = this.el.querySelector('#page-home'), q = this.el.querySelector('#page-q');
        q.classList.add('hidden');
        h.classList.remove('hidden');
        if (!h.dataset.done) {
            h.dataset.done = '1';
            h.innerHTML = `${homeIntro}
              <details class="hm-more">
              <summary><span>More tools and trade questions</span></summary>
              <div class="pg-in">
                ${homeTools}
                <h2 class="home-section">Trade in detail <span>2024 · Provisional data</span></h2>
                <ul class="q-grid">${QUESTIONS.map(qq => `<li class="q-item"><a class="q-block" href="#q=${qq.id}" data-q="${qq.id}">
                    <h3 class="q-title">${esc(qq.title)}</h3>
                    <p class="q-answer" id="qa-${qq.id}">&nbsp;</p>
                    <span class="q-thumb" id="qt-${qq.id}"></span>
                    <span class="q-go">${esc(qq.action)} <span aria-hidden="true">&rarr;</span></span></a></li>`).join('')}</ul>
                <div class="pg-ways">
                  <a class="pg-way" href="#story"><b>Take the guided story <span aria-hidden="true">&rarr;</span></b><span>Eight short chapters, computed from the UN Comtrade data</span></a>
                  <a class="pg-way" id="home-explore" href="#p=SPENT_ALL&y=2024&m=weight&v=map&s=GLOBAL"><b>Explore trade data <span aria-hidden="true">&rarr;</span></b><span>View the map, matrix and trade reports or download the data</span></a>
                  <div class="pg-way pg-find"><label for="home-search"><b>Find an economy in trade data</b></label>
                    <div class="search"><input id="home-search" type="search" placeholder="Economy&hellip;" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="home-search-list"><ul id="home-search-list" class="search-list hidden" role="listbox" aria-label="Economies"></ul></div></div>
                </div>
                <p class="pg-src"><strong>Trade data</strong> · UN Comtrade and UNCTAD calculations. Data extracted ${esc(longDate(STATE.buildInfo?.extracted))}. 2024 data are provisional. <strong>Map</strong> · ${MAP_DISCLAIMER}</p>
              </div>
              </details>`;
            bindProfileSearch(h.querySelector('.profile-search'), iso => {
                location.hash = profileHash(iso);
            });
            this.onNavigate?.('home-ready');
            this.intro = initFlowIntro(h, () => this.onNavigate?.('replaced'));
            this.previews = initHomePreviews(h);
            this.fillHome();
        }
        const flow = new URLSearchParams(location.hash.slice(1)).get('flow');
        this.intro.select(flow);
        if (flow) {
            this.previews.select('trade');
            h.querySelector('.flow-intro').scrollIntoView({block: 'nearest'});
        }
        if (explore) h.querySelector('#home-explore').setAttribute('href', explore);
    },

    // Each figure and its labels use the same population as the accompanying sentence.
    async fillHome() {
        this._homeFilled = true;
        await Promise.all(QUESTIONS.map(async q => {
            const el = this.el.querySelector(`#qa-${q.id}`);
            const visual = this.el.querySelector(`#qt-${q.id}`);
            try {
                const a = await q.answer();
                const text = a.text.startsWith(a.num) ? a.text.slice(a.num.length) : a.text;
                el.innerHTML = `<b>${esc(a.num)}</b> ${esc(text.trim())}${text.endsWith('.') ? '' : '.'}`
                    + (a.note ? ` <span>${esc(a.note)}</span>` : '');
                if (a.rows) {
                    visual.innerHTML = `<span class="q-unit">${esc(a.caption)}</span>`
                        + a.rows.map(([label, share, value]) => `<span class="q-stat">
                            <span>${esc(label).replace('Republic of Korea','Republic of Korea')}</span> <b>${esc(value)}</b>
                            <i aria-hidden="true" style="width:${100 * share}%"></i>
                          </span>`).join('');
                } else if (q.id === 'jai') {
                    visual.setAttribute('aria-hidden', 'true');
                    await this.matrixThumb(visual);
                }
            } catch {
                if (!el.textContent.trim()) el.textContent = 'Trade figures could not be loaded.';
            }
        }));
    },

    async matrixThumb(el) {
        const W = 220, H = 74;
        const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('height', H);
        const flows = await DataLoader.loadFlows('SPENT_ALL', Y);
        const saved = { preset: STATE.preset, metric: STATE.metric, year: STATE.year, basis: STATE.basis };
        Object.assign(STATE, { preset: 'JAI', metric: 'weight', year: Y, basis: 'reported' });
        let res;
        try { res = MatrixView.compute(flows); } finally { Object.assign(STATE, saved); }
        const n = res.order.length, cs = Math.min(3.2, (H - 4) / n - 0.6);
        const pos = res.cells.filter(c => c.v > 0 && (c.state === 'value' || c.state === 'dagger')).map(c => Math.log(c.v));
        const t = d3.scaleLinear().domain(d3.extent(pos)).range([0.15, 1]);
        const ramp = d3.interpolateRgb(cssVar('--un-blue-lightest'), cssVar('--un-blue-dark'));
        svg.selectAll('rect').data(res.cells).join('rect').attr('x', c => c.b * (cs + 0.6)).attr('y', c => 1 + c.a * (cs + 0.6))
            .attr('width', cs).attr('height', cs)
            .attr('fill', c => (c.state === 'nodata' ? cssVar('--grey-bg') : c.v > 0 ? ramp(t(Math.log(c.v))) : cssVar('--white')))
            .attr('stroke', c => (c.state === 'dagger' || c.state === 'zero-dagger' ? cssVar('--grey') : 'none')).attr('stroke-width', 0.5);
        svg.append('text').attr('class', 'q-tl').attr('x', n * (cs + 0.6) + 12).attr('y', 24).text('rows export to columns');
        svg.append('text').attr('class', 'q-tl').attr('x', n * (cs + 0.6) + 12).attr('y', 38).text('grey = no data');
        fadeIn(svg.selectAll('rect').nodes(), { step: 6, order: el => d3.select(el).datum()?.a ?? 0 });
    },

    // Keep the source and scroll position in this history entry, out of shared URLs.
    restoreProfilePosition() {
        const back = history.state?.profileBack;
        if (back?.hash !== location.hash || !this.el.querySelector('.country-profile')) return false;
        const target = [...this.el.querySelectorAll('.country-profile a')].find(a => a.hash === back.href);
        this.el.scrollTop = back.scroll;
        target?.focus({ preventScroll:true });
        return true;
    },

    async showProfile(root, params, current) {
        const back = this.profileOrigin = history.state?.profileOrigin;
        const replace = query => {
            if (!current()) return;
            history.replaceState(history.state, '', '#' + query);
            this.onNavigate?.('replaced');
        };
        root.innerHTML = '<div class="bc" role="status">Loading country profile…</div>';
        try {
            const { mountProfile } = await import('./countryProfile.js');
            if (!current()) return;
            const observer = await mountProfile(root, params, current, replace, back);
            if (current()) this._reportResize = observer;
            else observer?.disconnect();
        } catch (error) {
            if (!current()) return;
            console.error(error);
            root.innerHTML = '<div class="bc" role="alert"><h1 id="comparison-h" tabindex="-1">Country profile unavailable</h1><button type="button">Retry</button></div>';
            root.querySelector('button').onclick = () => this.showComparison(params);
        }
    },

    // ── Layer 2: source comparison or one question
    async showComparison(params) {
        this.show();
        this.cur = null;
        const nav = this._nav;
        this.el.querySelector('#page-home').classList.add('hidden');
        const page = this.el.querySelector('#page-q');
        page.classList.remove('hidden');
        page.setAttribute('aria-labelledby', 'comparison-h');
        const root = document.createElement('div');
        const view = reportView(params);
        if (view === 'profile') {
            page.replaceChildren(root);
            return this.showProfile(root, params, () => this._nav === nav);
        }
        const localNav = reportNav(view, params, STATE.countryNames);
        page.replaceChildren(localNav.element, root);
        const current = () => this._nav === nav;
        const replace = query => {
            if (!current()) return;
            history.replaceState(history.state, '', '#' + query);
            localNav.sync(query);
            this.onNavigate?.('replaced');
        };
        root.innerHTML = '<div class="bc" role="status">Loading reports…</div>';
        try {
            if (view !== 'compare') {
                await showReport(root, params, STATE.countryNames, current, replace, localNav.sync);
                return;
            }
            const { rows, extracted, extraNames } = await loadComparison();
            if (this._nav !== nav) return;
            localNav.sync(params, { ...extraNames, ...STATE.countryNames });
            const from = comparisonOrigin(params);
            let reporter = params.get('reporter');
            const notice = document.createElement('p');
            notice.className = 'br-year-change';
            notice.setAttribute('role','status');
            if (from) {
                notice.textContent = from === 'all' ? 'This comparison shows one year at a time. Opening 2024.'
                    : `No comparison for ${from}. Showing 2024. Available years are 2022–2024.`;
            }
            mountComparison(root, rows, { ...extraNames, ...STATE.countryNames }, {
                baselDate: extracted, tradeDate: STATE.buildInfo.extracted, economies: STATE.eco,
                year: params.get('compare'), pair: params.get('pair'), scope: params.get('scope'), search: params.get('search'),
                sort: params.get('sort'),
            }, ({ year, pair, scope, search, sort }) => {
                if (this._nav !== nav) return;
                const query = new URLSearchParams({ compare: year, scope });
                if (+year !== 2024) notice.textContent = '';
                if (notice.textContent) query.set('fromYear',from);
                if (pair) query.set('pair', pair);
                if (search) query.set('search', search);
                if (reporter && reporter === search) query.set('reporter', reporter);
                else reporter = '';
                if (sort && sort !== 'weight') query.set('sort', sort);
                replace(query);
            });
            if (notice.textContent) root.querySelector('#comparison-h').after(notice);
        } catch (err) {
            if (this._nav !== nav) return;
            console.error(err);
            root.innerHTML = '<div class="bc" role="alert"><h1 id="comparison-h" tabindex="-1">Comparison unavailable</h1><p>The data could not be loaded. No figures are shown.</p><button type="button" class="br-retry">Retry</button></div>';
            if (view !== 'compare') root.querySelector('h1').textContent = reportTitle(params) + ' unavailable';
            root.querySelector('.br-retry').onclick = async () => {
                if (!current()) return;
                await this.showComparison(params);
                if (page.contains(document.activeElement) || document.activeElement === document.body) page.querySelector('#comparison-h')?.focus({preventScroll:true});
            };
        }
    },

    async showQuestion(id, params = {}) {
        const q = QUESTIONS.find(x => x.id === id);
        this.show();
        this.cur = id;
        const home = this.el.querySelector('#page-home'), el = this.el.querySelector('#page-q');
        el.setAttribute('aria-labelledby', 'q-h');
        home.classList.add('hidden');
        el.classList.remove('hidden');
        const o = { ...q.defaults, ...Object.fromEntries(Object.entries(params).filter(([k, v]) => v && (k === 'pr' || k === 'me'))) };
        if (PRODUCTS[id] && !PRODUCTS[id].some(([v]) => v === o.pr)) o.pr = q.defaults.pr;
        if (o.me && !MEASURES.some(([v]) => v === o.me)) o.me = q.defaults.me;
        this._o = o;
        const k = QUESTIONS.indexOf(q), prev = QUESTIONS[(k + QUESTIONS.length - 1) % QUESTIONS.length], next = QUESTIONS[(k + 1) % QUESTIONS.length];
        const sw = [];
        if (PRODUCTS[id]) sw.push(tabs('pr', PRODUCTS[id], o.pr, 'Product'));
        if (id === 'sources' || id === 'reports') sw.push(tabs('me', MEASURES, o.me, 'Measure'));
        el.innerHTML = `<div class="qp">
            <div class="qp-main">
              <h1 id="q-h" class="qp-h1" tabindex="-1">${esc(q.title)}</h1>
              ${sw.length ? `<div class="qp-switches">${sw.join('')}</div>` : ''}
              <div class="qp-visual" id="qp-visual"><div class="qp-map" id="qp-map" aria-hidden="true"></div><div class="qp-chart" id="qp-chart"></div></div>
              <p class="qp-caption" id="qp-caption"></p>
            </div>
            <div class="qp-side">
              <div id="qp-nums" aria-live="polite"></div>
              <div class="qp-text" id="qp-text"></div>
              <p class="qp-go"><a class="btn-solid qp-explore" id="qp-explore" href="#">Explore in detail <span aria-hidden="true">&rarr;</span></a>
                 <a class="btn-line" href="#story=${chapterNo(q.story)}">In the guided story <span aria-hidden="true">&rarr;</span></a></p>
              <div class="qp-sidechart" id="qp-sidechart"></div>
              <div id="qp-reports"></div>
            </div>
          </div>
          <div id="qp-extra"></div>
          <nav class="qp-nav" aria-label="Questions">
            <a class="btn-line" href="#q=${prev.id}"><span aria-hidden="true">&larr;</span> ${esc(prev.title)}</a>
            <a class="btn-line" href="#home">All questions</a>
            <a class="btn-line" href="#q=${next.id}">${esc(next.title)} <span aria-hidden="true">&rarr;</span></a>
          </nav>`;
        if (!this.map) this.mapHost = null;
        // the map engine is created once per page render (its element is new)
        this.map = null;
        await this.renderQ(id, o);
        // A resize can move the labels above the points. Recompute the scale
        // without replaying the entrance or changing the selected measure.
        if (id === 'reports' && this.cur === id && this._o === o && this.isOpen()) {
            const host = el.querySelector('#qp-chart');
            let width = host.clientWidth;
            this._reportResize = new ResizeObserver(() => {
                if (!host.clientWidth || width === host.clientWidth || this.cur !== id) return;
                width = host.clientWidth;
                this.renderQ(id, this._o, false);
            });
            this._reportResize.observe(host);
        }
    },

    async setSwitch(key, val) {
        if (!this.cur) return;
        const o = { ...this._o, [key]: val };
        const p = new URLSearchParams({ q: this.cur, ...(o.pr ? { pr: o.pr } : {}), ...(o.me ? { me: o.me } : {}) });
        history.replaceState(null, '', '#' + p.toString());
        this.onNavigate?.('replaced');
        const had = document.activeElement?.dataset?.qsw;
        this._o = o;
        this.el.querySelectorAll(`[data-qsw="${key}"]`).forEach(b => { const on = b.dataset.val === val; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
        await this.renderQ(this.cur, o);
        if (had) this.el.querySelector(`[data-qsw="${key}"][data-val="${val}"]`)?.focus({ preventScroll: true });
    },

    getMap() {
        if (!this.map) this.map = createStoryMap(this.el.querySelector('#qp-map'));
        return this.map;
    },
    useMap(on) {
        this.el.querySelector('#qp-map').classList.toggle('hidden', !on);
        this.el.querySelector('#qp-chart').classList.toggle('hidden', on);
        this.el.querySelector('#qp-caption').classList.toggle('hidden', !on);
        this.el.querySelector('#qp-visual').classList.toggle('is-chart', !on);
    },
    caption(t) { this.el.querySelector('#qp-caption').innerHTML = `${esc(t)} <strong>Source:</strong> UN Comtrade; UNCTAD calculations. <strong>Map</strong> · ${MAP_DISCLAIMER}`; },
    setExplore(state) { this.el.querySelector('#qp-explore').setAttribute('href', explorerHash(state, this.cur)); },
    setNums(nums) { this.el.querySelector('#qp-nums').innerHTML = numsHtml(nums); },
    setText(ps) { this.el.querySelector('#qp-text').innerHTML = ps.map(p => `<p>${p}</p>`).join(''); },

    async renderQ(id, o, animate = true) {
        const seq = (this._seq = (this._seq || 0) + 1);
        const nav = this._nav;
        const left = () => seq !== this._seq || nav !== this._nav || this.cur !== id;   // another page or switch since
        const fmtOf = m => METRIC_FORMAT[m].fmt;
        const reportsEl = this.el.querySelector('#qp-reports');
        const side = this.el.querySelector('#qp-sidechart');
        const chart = this.el.querySelector('#qp-chart');
        side.innerHTML = '';
        if (id === 'sources') {
            const p = DataLoader.product(o.pr), fmt = fmtOf(o.me);
            const e = await exporters(o.pr, o.me);
            if (left()) return;
            this.useMap(true);
            const m = this.getMap();
            // one sequence: the spikes grow (or take their new height after a switch: the same economy keeps its spike)
            m.batch(() => {
                m.setFlows([], {}); m.setLabels([]); m.setLand('base');
                m.setSpikes({ items: e.list.slice(0, 60).map(d => ({ iso: d.iso, v: d.v, lonlat: STATE.countryCoords[d.iso], name: nm(d.iso) })), fmt, labels: 7, color: cssVar('--un-blue-dark') });
                m.setView({ world: true, maxK: 1 }, 0);
            });
            const [a, b, c] = e.list, top5 = d3.sum(e.list.slice(0, 5), d => d.v) / e.tot;
            this.setNums([[fmt(e.tot), `world exports of ${esc(phrase(p))}, 2024${prov}`], [pct(a.v / e.tot), `${esc(nm(a.iso))}, the largest exporter`], [pct(top5), 'the five largest exporters together']]);
            this.setText([
                `In 2024${prov}, <b>${esc(cap(prose(a.iso)))}</b> accounted for <b>${pct(a.v / e.tot)}</b> of world exports of ${esc(phrase(p))} by ${o.me} (its own report), followed by ${esc(prose(b.iso))} (${pct(b.v / e.tot)}) and ${esc(prose(c.iso))} (${pct(c.v / e.tot)}).`,
                // "World" is the sum of the economies that reported: fewer did for 2024, so the change is not like for like
                e.v0 ? `World exports went from ${fmt(e.v0)} in 2016 to <b>${fmt(e.v1)}</b> in 2024${prov}.${e.n0 && e.n1 ? ` 2024 data are provisional: ${e.n1} economies had reported their exports, against ${e.n0} for 2016.` : ' 2024 data are provisional.'}` : '',
                `Each spike is an economy’s own report of its exports${o.me === 'weight' ? '; weights flagged as unreliable are left out' : ''}. “World” is the sum of the reporting economies.`,
            ].filter(Boolean));
            this.caption(`${p.label}, exports by the exporter’s own report, ${o.me === 'weight' ? 'tonnes' : 'US$'}, 2024${prov}; spike height = exports.`);
            this.setExplore({ product: o.pr, metric: o.me, view: 'map', preset: 'GLOBAL' });
            reportsEl.innerHTML = reportsHtml('today-tomorrow');
        } else if (id === 'spent') {
            const p = DataLoader.product(o.pr), fmt = fmtOf('weight');
            const [c, im] = await Promise.all([corridors(o.pr), importers(o.pr, 'weight')]);
            if (left()) return;
            this.useMap(true);
            const m = this.getMap();
            const col = cssVar('--un-blue-text');
            const list = c.flows.sort((a, b) => b.w - a.w).slice(0, 20).map(d => ({ e: d.e, i: d.i, a: STATE.countryCoords[d.e], b: STATE.countryCoords[d.i], v: d.w, dagger: d.src === 'm', color: col, metric: 'weight' })).filter(d => d.a && d.b);
            const lab = new Map();
            list.slice(0, 8).forEach(f => [f.e, f.i].forEach(iso => { if (!lab.has(iso)) lab.set(iso, { text: nm(iso), lonlat: STATE.countryCoords[iso] }); }));
            // one sequence: the corridors draw on from exporter to importer, the largest first; then the names.
            // After a switch the corridors both products share keep their identity and take their new width.
            m.batch(() => {
                m.setSpikes(null); m.setLand('base');
                m.setFlows(list, {});
                m.setLabels([...lab.values()]);
                m.setView({ world: true }, 0);
            });
            const top = im.list[0];
            // one total for the first two tiles: the weight recorded in the flows (exporter's report, or the importer's †);
            // the importer's share is of world imports (importers' own reports)
            const mappedShare = `${(100 * c.half / c.tot).toFixed(1)}%`;
            const estimates = c.flows.slice(0, c.n).filter(d => d.wb === 'comtrade_estimate').length;
            this.setNums([[String(c.n), `largest routes account for ${mappedShare} of mapped weight`], [fmt(c.tot), `total weight across ${c.all.toLocaleString('en-US')} routes, 2024${prov}`], [pct(top.v / im.tot), `${esc(nm(top.iso))}’s share of world imports by weight`]]);
            this.setText([
                `The <b>${c.n}</b> largest routes for ${esc(phrase(p))} account for <b>${mappedShare}</b> of the weight on the map.${estimates ? ` UN Comtrade estimated ${estimates} of those ${c.n} weights.` : ''}`,
                `The largest importer by its own report was <b>${esc(prose(top.iso))}</b>, with ${pct(top.v / im.tot)} of world imports (the sum of importers’ own reports).`,
                'The map uses the exporter’s figure. A dashed arrow uses the importer’s figure where the exporter has no annual export data. Mt means million tonnes.',
            ]);
            this.caption(`${p.label}, 2024${prov}, 20 largest routes by weight. Arrows point to the importer. Dashed lines use import weights.`);
            this.setExplore({ product: o.pr, metric: 'weight', view: 'map', preset: 'GLOBAL' });
            reportsEl.innerHTML = reportsHtml('where-spent-go');
            this.extraSouthAsia();
        } else if (id === 'reports') {
            const p = DataLoader.product(o.pr);
            const r = await twoReports(o.pr, o.me);
            if (left()) return;
            this.useMap(false);
            chart.innerHTML = '';
            await StoryCharts.gap(chart, chart, { product: o.pr, year: Y, metric: o.me, n: 12, grow: animate });
            if (left()) return;
            this.setNums([[`${r.k} of ${r.n}`, 'routes with a gap above 25%'],
                [String(r.one), `routes with only one ${o.me} available`],
                [signed(r.diff), `imports vs exports across all ${r.both.toLocaleString('en-US')} matched routes`]]);
            this.setText([
                `For <b>${r.k}</b> of the ${r.n} largest routes for ${esc(phrase(p))}, imports differed from exports by more than 25% of the export ${o.me}. The gap was 25% or less on ${r.n - r.k - r.one} routes.${r.one ? ` On ${r.one} routes, only one side’s ${o.me} was available.` : ''}`,
                `Across all ${r.both.toLocaleString('en-US')} routes with positive ${o.me}s on both sides, total import ${o.me} was <b>${fpct(Math.abs(r.diff))} ${r.diff >= 0 ? 'higher' : 'lower'}</b> than total export ${o.me}.`,
                twoReportsNote(o.me),
            ]);
            this.setExplore({ product: o.pr, metric: o.me, view: 'gap', preset: 'GLOBAL' });
            reportsEl.innerHTML = '';
        } else if (id === 'blind') {
            const h = await Findings['cannot-see']();
            const vis = await DataLoader.loadVisibility();
            if (left()) return;
            this.useMap(true);
            const m = this.getMap();
            const blue = cssVar('--un-blue-light');
            m.batch(() => {
                m.setFlows([], {}); m.setSpikes(null); m.setLabels([]);
                m.setLand('hs2024', code => {
                    const e = ISO_MAP[parseInt(code, 10)];
                    if (!e || !reported(e, 2024)) return null;
                    return STATE.meta.hs_version[e]?.['2024'] === 'H6' ? blue : 'hatch';
                });
                m.setView({ world: true, maxK: 1.2 }, 0);
            });
            const ecos = STATE.meta.economies.map(e => e.iso);
            const notRep = ecos.filter(i => !reported(i, 2024)).length;
            const s11 = ['2022', '2023', '2024'].map(y => { const w = vis.WORLD?.X?.[y]?.w || {}; const t = d3.sum(Object.values(w)); return t ? (w['11'] || 0) / t : 0; });
            const lo = Math.round(d3.min(s11) * 100), hi = Math.round(d3.max(s11) * 100);
            const v24 = vis.WORLD?.X?.['2024']?.v || {}, v11 = d3.sum(Object.values(v24)) ? (v24['11'] || 0) / d3.sum(Object.values(v24)) : 0;   // the same share by value (no weight checks)
            this.setNums([[esc(h.num), 'economies reported 2024 in HS 2022, with the split of spent batteries'], [`${lo === hi ? lo : `${lo}–${hi}`}%`, `of the reported export weight of spent batteries was recorded under 8549.11 (lead-acid), 2022–2024${prov}: exporters’ own reports, economies whose weights pass the checks${v11 ? `; by value, ${pct(v11)} in 2024${prov}` : ''}`], [String(notRep), `economies had no 2024 data in UN Comtrade on ${esc(longDate(STATE.buildInfo?.extracted))}`]]);
            this.setText([`<b>${esc(h.num)}</b> ${esc(h.text)}.`, esc(h.note)]);   // the HS note itself is in the WCO block below
            this.caption('Reporting status for 2024. Blue = reported in HS 2022 (spent batteries split into 8549.11–8549.19); hatched = reported in an earlier HS version (no split); grey = no 2024 data in UN Comtrade.');
            this.setExplore({ product: 'SPENT_ALL', metric: 'weight', view: 'map', preset: 'GLOBAL', hs: true });
            side.innerHTML = '<div class="qp-hs"></div>';
            await StoryCharts.hs(side.firstChild, side, { grow: true });
            if (left()) return;
            reportsEl.innerHTML = reportsHtml('cannot-see');
        } else if (id === 'jai') {
            const h = await Findings['regional-rules']();
            const mem = new Set(STATE.meta.presets.JAI.members);
            const f = (await DataLoader.loadFlows('SPENT_ALL', Y)).filter(d => d.src !== 'e' && mem.has(d.e) && mem.has(d.i) && d.w > 0).sort((a, b) => b.w - a.w);
            if (left()) return;
            this.useMap(false);
            chart.innerHTML = '';
            await StoryCharts.matrix(chart, chart, { grow: true });
            if (left()) return;
            const fmt = fmtOf('weight'), tot = d3.sum(f, d => d.w), big = f[0];
            this.setNums([[esc(h.num), 'economies had no 2024 data in UN Comtrade'], [fmt(tot), `trade within the group, 2024${prov}, weight`],
                [big ? `${big.e} → ${big.i}` : '—', big ? `largest flow in the group (${fmt(big.w)})` : 'no flow in the group']]);
            this.setText([`<b>${esc(h.num)}</b> ${esc(h.text)}.`, esc(h.note), 'Rows export to columns. White = no trade recorded; grey = no data (neither side reported); hatched = the importer’s report is used (†).']);
            this.setExplore({ product: 'SPENT_ALL', metric: 'weight', view: 'matrix', preset: 'JAI' });
            reportsEl.innerHTML = reportsHtml('regional-rules');
        }
        if (id !== 'spent') this.el.querySelector('#qp-extra').innerHTML = '';
    },

    // On "Where do spent batteries go?": South Asia and Bangladesh (story chapters 6 and 7)
    async extraSouthAsia() {
        const el = this.el.querySelector('#qp-extra');
        if (el.dataset.done === 'spent' && el.innerHTML) return;
        el.dataset.done = 'spent';
        const [b, e] = await Promise.all([Findings.bangladesh(), Findings['evidence-policy']()]);
        const tl = POLICY_TIMELINE.BGD || [];
        const bgd = explorerHash({ product: 'BAT_LA', metric: 'value', view: 'map', preset: 'GLOBAL' }, 'spent') + '&c=BGD';
        const sas = explorerHash({ product: 'SPENT_ALL', metric: 'weight', view: 'map', preset: 'SAS' }, 'spent');
        el.innerHTML = `<section class="qp-extra" aria-labelledby="qx-h">
            <h2 id="qx-h" class="qp-h2 qp-xh">South Asia and Bangladesh</h2>
            <div class="qp-xcols">
              <div class="qp-xcol">
                <h3 class="qp-h3">When recycling goes wrong: Bangladesh</h3>
                ${b ? `<p class="qp-find"><b>${esc(b.num)}</b> ${esc(b.text)}.</p><p class="qp-fnote">${esc(b.note || '')} UN Comtrade data.</p>` : ''}
                ${reportsHtml('bangladesh', 4)}
                <h4 class="qp-h4">Policy timeline (IS, BVC)</h4>
                <ol class="tl">${tl.map(t => `<li><span class="tl-y">${esc(t.year)}</span><span class="tl-t">${esc(t.text)}${t.note ? ` <em>${esc(t.note)}</em>` : ''} <span class="sc-cite">(${t.src} ${esc(t.page)})</span></span></li>`).join('')}</ol>
                <p class="qp-go"><a class="btn-line" href="${bgd}">Bangladesh in the explorer <span aria-hidden="true">&rarr;</span></a> <a class="btn-line" href="#story=${chapterNo('bangladesh')}">Story chapter ${chapterNo('bangladesh')} <span aria-hidden="true">&rarr;</span></a></p>
              </div>
              <div class="qp-xcol">
                <h3 class="qp-h3">From evidence to policy</h3>
                ${e ? `<p class="qp-find"><b>${esc(e.num)}</b> ${esc(e.text)}.</p><p class="qp-fnote">${esc(e.note || '')} UN Comtrade data.</p>` : ''}
                ${reportsHtml('evidence-policy', 4)}
                <p class="qp-go"><a class="btn-line" href="${sas}">South Asia in the explorer <span aria-hidden="true">&rarr;</span></a> <a class="btn-line" href="#story=${chapterNo('evidence-policy')}">Story chapter ${chapterNo('evidence-policy')} <span aria-hidden="true">&rarr;</span></a></p>
              </div>
            </div>
          </section>`;
    },

    title() {
        const q = QUESTIONS.find(x => x.id === this.cur);
        return q ? q.title : null;
    },
};
