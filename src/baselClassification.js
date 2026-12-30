import { baselEntry } from './readingAid.js';
import './styles/baselClassification.css';
import { h, link, fmt, downloadCSV } from './reportTools.js';

const TAGS = [
    ['black_mass_text', 'Black mass in text'],
    ['Li_ion_text', 'Lithium-ion in text'],
    ['Li_text', 'Lithium text'],
    ['exact', 'Three standalone codes'],
    ['A1160', 'A1160'],
    ['A1170', 'A1170'],
    ['B1090', 'B1090'],
    ['battery_text', 'Battery text'],
    ['all', 'All candidate records']
];
const SIDES = [['both', 'Both'], ['X', 'Exports'], ['M', 'Imports']];
const BLANK = '__blank';
const MISSING = '__missing';
const OTHER = '__other';
const PAGE = 25;
const SVGNS = 'http://www.w3.org/2000/svg';

const yearLabel = y => (y === 2025 ? '2025 (partial)' : String(y));
const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const rowCount = n => `${fmt(n)} ${n === 1 ? 'row' : 'rows'}`;
const fraction = (n, total) => `${fmt(n)} of ${rowCount(total)}`;

function svg(tag, attrs = {}, ...children) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
    for (const c of children.flat()) if (c != null && c !== false) el.append(c);
    return el;
}

function tagMatch(r, tag) {
    if (tag === 'all') return true;
    if (tag === 'exact') return r.code === 'A1160' || r.code === 'A1170' || r.code === 'B1090';
    return Array.isArray(r.tags) && r.tags.includes(tag);
}

export function mountClassification(root, data, params, change) {
    const records = Array.isArray(data?.records) ? data.records : [];
    const years = Array.isArray(data?.years) && data.years.length ? data.years : [2024];
    const names = data?.names || {};
    const nameOf = iso => (iso ? names[iso] || iso : '—');

    const qYear = parseInt(params.get('year'), 10);
    const state = {
        year: years.includes(qYear) ? qYear : years.includes(2024) ? 2024 : years[years.length - 1],
        tag: TAGS.some(t => t[0] === params.get('tag')) ? params.get('tag') : 'black_mass_text',
        iso: params.get('iso') || '',
        side: ['X', 'M'].includes(params.get('side')) ? params.get('side') : 'both',
        national: params.get('national') || '',
        basel: params.get('basel') || '',
        page: 0
    };
    let view = null;
    let refocus = '';

    const sync = () => change({
        year: state.year,
        tag: state.tag,
        iso: state.iso,
        side: state.side === 'both' ? '' : state.side,
        national: state.national,
        basel: state.basel
    });

    // ---- controls (persistent) ----
    const idp = 'bcl' + Math.random().toString(36).slice(2, 7);
    const yearSel = h('select', 'bcl-select', years.slice().reverse().map(y => h('option', '', yearLabel(y))));
    yearSel.id = idp + '-year';
    [...yearSel.options].forEach((o, i) => { o.value = String(years[years.length - 1 - i]); });
    const tagSel = h('select', 'bcl-select', TAGS.map(([v, l]) => { const o = h('option', '', l); o.value = v; return o; }));
    tagSel.id = idp + '-tag';
    const isoSel = h('select', 'bcl-select');
    isoSel.id = idp + '-iso';
    const natSel = h('select', 'bcl-select');
    natSel.id = idp + '-nat';
    const sideBtns = SIDES.map(([v, l]) => {
        const b = h('button', 'bcl-btn', l);
        b.type = 'button';
        b.addEventListener('click', () => {
            state.side = v; state.national = ''; state.basel = ''; state.page = 0;
            render(); sync();
        });
        b.dataset.side = v;
        return b;
    });
    const field = (label, ctl, cls = '') => {
        const lab = h('label', 'bcl-lbl', label);
        lab.htmlFor = ctl.id;
        return h('div', 'bcl-field ' + cls, lab, ctl);
    };
    const reset = () => { state.national = ''; state.basel = ''; state.page = 0; };
    yearSel.addEventListener('change', () => { state.year = +yearSel.value; reset(); render(); sync(); });
    tagSel.addEventListener('change', () => { state.tag = tagSel.value; reset(); render(); sync(); });
    isoSel.addEventListener('change', () => { state.iso = isoSel.value; reset(); render(); sync(); });
    natSel.addEventListener('change', () => { state.national = natSel.value; state.basel = ''; state.page = 0; render(); sync(); });

    const sideGroup = h('div', 'bcl-group', sideBtns);
    sideGroup.setAttribute('role', 'group');
    sideGroup.setAttribute('aria-label', 'Trade direction');

    const defYear = years.includes(2024) ? 2024 : years[years.length - 1];
    const isDefault = () => state.year === defYear && state.tag === 'black_mass_text' && !state.iso && state.side === 'both';
    const resetAll = () => {
        state.year = defYear; state.tag = 'black_mass_text'; state.iso = ''; state.side = 'both';
        state.national = ''; state.basel = ''; state.page = 0;
        render(); sync(); natSel.focus();
    };
    const fsum = h('button', 'bcl-fsum');
    fsum.type = 'button';
    fsum.setAttribute('aria-expanded', 'false');
    const resetBtn = h('button', 'bcl-btn bcl-reset', 'Reset filters');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', resetAll);
    const fbody = h('div', 'bcl-fbody is-shut',
        field('Year', yearSel, 'bcl-f-year'),
        field('Search tag', tagSel),
        field('Reporter', isoSel),
        h('div', 'bcl-field bcl-f-side', h('span', 'bcl-lbl', 'Direction'), sideGroup));
    fbody.id = idp + '-fbody';
    fsum.setAttribute('aria-controls', fbody.id);
    fsum.addEventListener('click', () => {
        const open = fbody.classList.toggle('is-shut') === false;
        fsum.setAttribute('aria-expanded', String(open));
        fsum.querySelector('.bcl-fsum-e').textContent = open ? 'Done' : 'Edit';
    });
    const controls = h('div', 'bcl-controls',
        field('National code in matching rows', natSel, 'bcl-f-nat'),
        h('div', 'bcl-filters', h('div', 'bcl-frow', fsum, resetBtn), fbody));

    const notice = h('div', 'bcl-notes');
    const figures = h('div', 'bcl-figures');
    const flowHead = h('div', 'bcl-flowhead');
    const flowBox = h('div', 'bcl-flowbox');
    const preview = h('aside', 'bcl-preview');
    preview.setAttribute('aria-label', 'First matching record');
    const evHead = h('div', 'bcl-evhead');
    const evBody = h('div', 'bcl-evbody');
    const live = h('p', 'bcl-sr');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');

    const flowSec = h('section', 'bcl-flow', flowHead, flowBox);
    const main = h('div', 'bcl-main', flowSec, preview);
    const wrap = h('div', 'bcl', controls, notice, figures, main,
        h('section', 'bcl-evidence', evHead, evBody),
        live);
    root.append(wrap);

    // ---- data ----
    function compute() {
        const base = records.filter(r => r.year === state.year && (state.side === 'both' || r.side === state.side) && tagMatch(r, state.tag));
        const repCount = new Map();
        for (const r of base) repCount.set(r.iso, (repCount.get(r.iso) || 0) + 1);
        if (state.iso && !repCount.has(state.iso)) repCount.set(state.iso, 0);
        const matches = state.iso ? base.filter(r => r.iso === state.iso) : base;

        const nat = new Map();
        for (const r of matches) {
            const k = r.natKey || BLANK;
            nat.set(k, (nat.get(k) || 0) + 1);
        }
        const natList = [...nat].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        if (!nat.has(state.national)) {
            const first = natList.find(e => e[0] !== BLANK) || natList[0];
            state.national = first ? first[0] : '';
        }
        const rows = matches.filter(r => (r.natKey || BLANK) === state.national);

        const groups = new Map();
        let missing = 0;
        for (const r of rows) {
            const c = (r.rawCode || '').trim();
            if (!c) missing++;
            else groups.set(c, (groups.get(c) || 0) + 1);
        }
        const sorted = [...groups].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        const top = sorted.slice(0, 6);
        const rest = sorted.slice(6);
        const nodes = top.map(([k, n]) => ({ key: k, label: k, n, kind: 'code' }));
        if (rest.length) nodes.push({ key: OTHER, label: `Other codes (${rest.length})`, n: rest.reduce((s, e) => s + e[1], 0), kind: 'other' });
        if (missing) nodes.push({ key: MISSING, label: 'Basel field blank', n: missing, kind: 'missing' });
        if (state.basel && !nodes.some(n => n.key === state.basel)) state.basel = '';
        const topKeys = new Set(top.map(e => e[0]));
        const pass = r => {
            if (!state.basel) return true;
            const c = (r.rawCode || '').trim();
            if (state.basel === MISSING) return !c;
            if (state.basel === OTHER) return c && !topKeys.has(c);
            return c === state.basel;
        };
        const shown = rows.filter(pass).sort((a, b) =>
            a.iso.localeCompare(b.iso) || a.side.localeCompare(b.side) ||
            (a.partner || '').localeCompare(b.partner || '') || String(a.id).localeCompare(String(b.id)));
        const parties = new Set(rows.map(r => r.iso)).size;
        return {
            base, repCount, matches, natList, rows, nodes, shown, parties,
            distinct: groups.size, missing,
            context: state.national !== BLANK && rows.length && Number.isFinite(rows[0].natTotal) ? rows[0].natTotal : null
        };
    }

    // ---- rendering ----
    function natLabel(k) { return k === BLANK ? 'Blank or placeholder' : k; }

    function renderControls(v) {
        yearSel.value = String(state.year);
        tagSel.value = state.tag;
        const reps = [...v.repCount].sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0])));
        isoSel.replaceChildren(
            ...[['', `All reporters (${rowCount(v.base.length)})`], ...reps.map(([iso, n]) => [iso, `${nameOf(iso)} (${rowCount(n)})`])]
                .map(([val, label]) => { const o = h('option', '', label); o.value = val; return o; }));
        isoSel.value = state.iso;
        natSel.replaceChildren(...v.natList.map(([k, n]) => {
            const o = h('option', '', `${natLabel(k)} (${rowCount(n)})`);
            o.value = k;
            return o;
        }));
        natSel.value = state.national;
        natSel.disabled = !v.natList.length;
        if (natSel.disabled) natSel.append(new Option('No codes match these filters', ''));
        for (const b of sideBtns) b.setAttribute('aria-pressed', String(b.dataset.side === state.side));
        const tagLabel = TAGS.find(t => t[0] === state.tag)[1];
        const sideLabel = SIDES.find(s => s[0] === state.side)[1];
        fsum.replaceChildren(
            h('span', 'bcl-fsum-k', 'Filters'),
            h('span', 'bcl-fsum-v', [yearLabel(state.year), tagLabel, state.iso ? nameOf(state.iso) : 'All reporters', sideLabel].join(' · ')),
            h('span', 'bcl-fsum-e', fbody.classList.contains('is-shut') ? 'Edit' : 'Done'));
        resetBtn.hidden = isDefault();
    }

    function renderNotes() {
        const items = [];
        if (state.year === 2025) items.push('2025 is a partial year, so counts may rise as reports arrive.');
        if (state.year <= 2015) items.push('Reports for 2001 to 2015 use an earlier reporting format, so national code and Basel code columns may be filled differently.');
        notice.replaceChildren(...items.map(t => h('p', 'bcl-note', t)));
    }

    function renderFigures(v) {
        const tile = (label, value, sub, cls = '') => h('div', 'bcl-fig ' + cls,
            h('div', 'bcl-figlbl', label), h('div', 'bcl-figval', value), sub && h('div', 'bcl-figsub', sub));
        if (!v.rows.length) { figures.replaceChildren(); return; }
        figures.replaceChildren(...[
            tile('Matching rows', fmt(v.rows.length), `${natLabel(state.national)}, ${yearLabel(state.year)}`),
            tile('Reporting parties', fmt(v.parties), 'In these rows'),
            tile(v.distinct === 1 ? 'Distinct Basel entry' : 'Distinct Basel entries', fmt(v.distinct),
                v.missing ? `Field blank in ${rowCount(v.missing)}` : 'No blank fields'),
            v.context != null && tile('All waste rows with this code', fmt(v.context),
                `All parties and directions, ${yearLabel(state.year)}`, 'is-context'),
        ].filter(Boolean));
    }

    function pick(key) {
        state.basel = state.basel === key ? '' : key;
        state.page = 0;
        refocus = key;
        render();
        sync();
    }

    function renderFlow(v) {
        flowBox.replaceChildren();
        main.classList.toggle('is-empty', !v.rows.length);
        if (!v.rows.length) {
            flowHead.replaceChildren();
            const act = (label, fn) => {
                const b = h('button', 'bcl-btn', label);
                b.type = 'button';
                b.addEventListener('click', () => {
                    fn(); reset(); render(); sync();
                    (natSel.disabled ? flowBox.querySelector('button, a') : natSel)?.focus();
                });
                return b;
            };
            const acts = [
                state.iso && act('All reporters', () => { state.iso = ''; }),
                state.side !== 'both' && act('Both directions', () => { state.side = 'both'; }),
                state.tag !== 'all' && act('All candidate records', () => { state.tag = 'all'; })
            ].filter(Boolean);
            flowBox.append(
                h('p', 'bcl-empty', `No records match these filters in ${yearLabel(state.year)}. This does not mean there was no report or trade.`),
                h('div', 'bcl-acts', acts, link('Check coverage', '#reports=coverage&year=' + state.year + (state.iso ? '&iso=' + encodeURIComponent(state.iso) : ''))));
            return;
        }
        const total = v.rows.length;
        flowHead.replaceChildren(
            h('div', 'bcl-headtxt',
                h('h2', 'bcl-h2', 'Basel entries on these rows'),
                h('p', 'bcl-lede', 'Select an entry to see its records. Codes on the same row may have different meanings.')),
            state.basel && (() => {
                const b = h('button', 'bcl-btn bcl-clear', 'Clear Basel selection');
                b.type = 'button';
                b.addEventListener('click', () => pick(state.basel));
                return b;
            })());

        const nodes = v.nodes;
        const W = 640, LX = 170, RX = 390, NW = 14, LH = 98, MINSLOT = 36, GAP = 18;
        const thick = nodes.map(n => (LH * n.n) / total);
        const leftH = thick.reduce((s, t) => s + t, 0);
        const slots = thick.map(t => Math.max(MINSLOT, t));
        const rightH = slots.reduce((s, t) => s + t, 0) + GAP * (nodes.length - 1);
        const H = Math.max(rightH, leftH) + 48;
        const ly = (H - leftH) / 2;
        let ry = (H - rightH) / 2;
        let lc = ly;

        const sel = state.basel;
        const natText = natLabel(state.national);
        const g = svg('g');
        const ribbons = svg('g');
        const nodeEls = svg('g');
        nodes.forEach((n, i) => {
            const t = thick[i];
            const slot = slots[i];
            const rc = ry + slot / 2;
            const y1 = rc - t / 2;
            const x0 = LX + NW, x1 = RX, mx = (x0 + x1) / 2;
            const d = `M${x0},${lc} C${mx},${lc} ${mx},${y1} ${x1},${y1} L${x1},${y1 + t} C${mx},${y1 + t} ${mx},${lc + t} ${x0},${lc + t} Z`;
            const state2 = sel ? (sel === n.key ? ' is-on' : ' is-dim') : '';
            const band = svg('path', { d, class: `bcl-rib bcl-k-${n.kind}${state2}` });
            band.addEventListener('click', () => pick(n.key));
            ribbons.append(band);
            const label = `${n.label}, ${fraction(n.n, total)}`;
            const node = svg('g', {
                class: `bcl-node bcl-k-${n.kind}${state2}`, role: 'button', tabindex: '0',
                'aria-pressed': String(sel === n.key), 'aria-label': label, 'data-key': n.key
            },
                svg('title', {}, label),
                svg('rect', { class: 'bcl-hit', x: RX - 6, y: ry, width: W - RX + 6, height: slot }),
                svg('rect', { class: 'bcl-bar', x: RX, y: y1, width: NW, height: t }),
                svg('text', { class: 'bcl-nl', x: RX + NW + 10, y: rc - 3 }, trunc(n.label, 24)),
                svg('text', { class: 'bcl-ns', x: RX + NW + 10, y: rc + 14 }, fraction(n.n, total)));
            node.addEventListener('click', () => pick(n.key));
            node.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(n.key); }
            });
            nodeEls.append(node);
            lc += t;
            ry += slot + GAP;
        });
        g.append(
            ribbons,
            svg('rect', { class: 'bcl-src', x: LX, y: ly, width: NW, height: leftH }),
            svg('text', { class: 'bcl-cap', x: LX - 10, y: H / 2 - 22, 'text-anchor': 'end' }, 'National code'),
            svg('text', { class: 'bcl-nl', x: LX - 10, y: H / 2 - 4, 'text-anchor': 'end' }, trunc(natText, 22)),
            svg('text', { class: 'bcl-ns', x: LX - 10, y: H / 2 + 14, 'text-anchor': 'end' }, rowCount(total)),
            svg('text', { class: 'bcl-cap', x: RX, y: 12 }, 'Reported Basel entry'),
            nodeEls);
        const chart = svg('svg', {
            class: 'bcl-svg', viewBox: `0 0 ${W} ${H + 8}`, role: 'group',
            'aria-label': `National code ${natText} and Basel codes on the same report rows. Use the buttons to filter the evidence table.`
        }, svg('title', {}, `Basel entries reported alongside ${natText}`), g);

        // Narrow screens use readable rows instead of the diagram.
        const list = h('ul', 'bcl-rows');
        for (const n of nodes) {
            const b = h('button', `bcl-row bcl-k-${n.kind}${sel === n.key ? ' is-on' : ''}${sel && sel !== n.key ? ' is-dim' : ''}`,
                h('span', 'bcl-rowtop', h('span', 'bcl-rowname', n.label), h('span', 'bcl-rowval', fraction(n.n, total))),
                h('span', 'bcl-track', (() => { const f = h('span', 'bcl-fill'); f.style.width = Math.max(1, (n.n / total) * 100) + '%'; return f; })()));
            b.type = 'button';
            b.dataset.key = n.key;
            b.setAttribute('aria-pressed', String(sel === n.key));
            b.addEventListener('click', () => pick(n.key));
            list.append(h('li', '', b));
        }
        flowBox.append(chart, list, h('p', 'bcl-foot',
            v.nodes.some(n => n.kind === 'other') ? 'Less frequent entries are grouped after the first six.' : 'A blank field does not establish regulatory status.'));
        if (v.nodes.some(n => n.key === 'A1020')) flowBox.append(h('p', 'bcl-foot bcl-a1020',
                baselEntry('A1020'), ' covers waste containing any of six listed elements or their compounds. It does not identify battery chemistry.'));
    }

    function renderPreview(v) {
        preview.replaceChildren();
        if (!v.rows.length) return;
        const n = v.shown.length;
        const r = v.shown[0];
        const nodeSel = v.nodes.find(x => x.key === state.basel);
        preview.append(h('h2', 'bcl-pvh', 'First matching record'),
            h('p', 'bcl-pvcount', `1 of ${fmt(n)}${nodeSel ? ' · ' + nodeSel.label : ' · ' + natLabel(state.national)}`));
        if (!r) return;
        const dl = h('dl', 'bcl-pvdl',
            h('dt', '', 'National code'), h('dd', '', r.national || 'Not reported'),
            h('dt', '', 'Basel code'), h('dd', '', baselEntry(r.rawCode) || h('em', 'bcl-none', 'Not reported')));
        const recHref = `#reports=records&year=${r.year}&tag=all&id=${encodeURIComponent(r.id)}&iso=${encodeURIComponent(r.iso)}`;
        const reporter = nameOf(r.iso);
        const partner = r.partner ? nameOf(r.partner) : r.rawPartner || 'Partner not stated';
        preview.append(
            h('p', 'bcl-pvmeta', r.side === 'X' ? `${reporter} → ${partner}` : `${partner} → ${reporter}`),
            h('p', 'bcl-pvside', `${r.side === 'X' ? 'Export' : 'Import'} report by ${reporter} · ${r.year}`),
            h('p', 'bcl-pvtext', r.text ? '“' + r.text + '”' : 'No description reported.'),
            dl,
            h('p', 'bcl-pvlinks',
                r.url ? link('Open source document', r.url, 'bcl-plink') : h('span', 'bcl-pvnone', 'No source link in this record.'),
                link('View record', recHref, 'bcl-plink')));
    }

    function csvRows(v) {
        const ext = data?.extracted || '';
        return v.shown.map(r => [
            ext, r.id, r.year, r.side === 'X' ? 'Export' : 'Import', r.iso, nameOf(r.iso), r.partner, r.rawPartner,
            r.national, r.natKey, r.rawCode, r.code, r.y, r.hazard, r.recovery, r.disposal, r.text, r.amount,
            r.tonnes, r.ok, (r.tags || []).join(' '), r.url,
            `#reports=records&year=${r.year}&tag=all&id=${encodeURIComponent(r.id)}&iso=${r.iso}`
        ]);
    }

    function renderEvidence(v) {
        evHead.replaceChildren();
        evBody.replaceChildren();
        if (!v.rows.length) return;
        const n = v.shown.length;
        const pages = Math.max(1, Math.ceil(n / PAGE));
        state.page = Math.min(state.page, pages - 1);
        const from = state.page * PAGE;
        const slice = v.shown.slice(from, from + PAGE);
        const nodeSel = v.nodes.find(x => x.key === state.basel);

        const csv = h('button', 'bcl-btn bcl-csv', 'Download CSV');
        csv.type = 'button';
        csv.addEventListener('click', () => downloadCSV(
            `basel-classification-${state.year}-${state.tag}-${state.national.slice(0,45)}${state.basel ? '-' + state.basel.slice(0,30) : ''}.csv`.replace(/[^\w.-]+/g, '_'),
            ['extracted', 'id', 'year', 'direction', 'reporter', 'reporter_name', 'partner', 'raw_partner', 'national_code',
                'national_key', 'basel_code_reported', 'basel_code_standalone', 'y_codes', 'hazard', 'recovery', 'disposal',
                'description', 'amount', 'tonnes', 'eligible_weight_and_partner', 'tags', 'source_url', 'record_link'],
            csvRows(v)));
        evHead.append(
            h('div', 'bcl-headtxt',
                h('h2', 'bcl-h2', 'Supporting records'),
                h('p', 'bcl-lede', nodeSel
                    ? `Showing ${fmt(n)} of ${fmt(v.rows.length)} records where the Basel entry is ${nodeSel.label}. Data extracted ${data?.extracted || 'on an unknown date'}.`
                    : `Showing all ${fmt(n)} records for this national code. Select a Basel entry above to narrow the list. Data extracted ${data?.extracted || 'on an unknown date'}.`)),
            csv);

        const th = t => h('th', '', t);
        const rowsEl = slice.map(r => {
            const td = (label, ...c) => { const e = h('td', '', ...c); e.dataset.label = label; return e; };
            return h('tr', '',
                td('Direction', r.side === 'X' ? 'Export' : 'Import'),
                td('Reporter', nameOf(r.iso)),
                td('Partner', r.partner ? nameOf(r.partner) : r.rawPartner || '—'),
                td('National code', r.national || '—'),
                td('Basel code', baselEntry(r.rawCode) || h('em', 'bcl-none', 'Not reported')),
                td('Waste categories (Y)', r.y || '—'),
                td('Recovery (R) or disposal (D)', [r.recovery, r.disposal].filter(Boolean).join(' / ') || '—'),
                td('Description', r.text || '—'),
                td('Evidence', link('View record', `#reports=records&year=${r.year}&tag=all&id=${encodeURIComponent(r.id)}&iso=${encodeURIComponent(r.iso)}`, 'bcl-ev')));
        });
        const table = h('table', 'bcl-table',
            h('caption', 'bcl-sr', 'Candidate records for the selected national code'),
            h('thead', '', h('tr', '', ['Direction', 'Reporter', 'Partner', 'National code', 'Basel code', 'Waste categories (Y)', 'Recovery (R) or disposal (D)', 'Description', 'Evidence'].map(th))),
            h('tbody', '', rowsEl));
        const scroller = h('div', 'bcl-scroll', table);
        scroller.tabIndex = 0;
        scroller.setAttribute('role', 'region');
        scroller.setAttribute('aria-label', 'Supporting records table');

        const prev = h('button', 'bcl-btn', 'Previous');
        const next = h('button', 'bcl-btn', 'Next');
        prev.type = next.type = 'button';
        prev.disabled = state.page === 0;
        next.disabled = state.page >= pages - 1;
        const go = d => {
            state.page += d;
            renderEvidence(v);
            const current = evBody.querySelector('.bcl-scroll');
            current.focus({preventScroll:true});
            current.scrollIntoView({block:'start'});
            live.textContent = evBody.querySelector('.bcl-pageinfo').textContent;
        };
        prev.addEventListener('click', () => go(-1));
        next.addEventListener('click', () => go(1));
        const pager = h('div', 'bcl-pager', prev,
            h('span', 'bcl-pageinfo', n ? `Records ${fmt(from + 1)} to ${fmt(from + slice.length)} of ${fmt(n)}, page ${state.page + 1} of ${pages}` : 'No records'),
            next);
        evBody.append(scroller, pager, h('p', 'bcl-foot',
            'Each row is one report record and not necessarily one shipment. Mixed codes and text hits do not show which battery chemistry the tonnage covers.'));
    }

    function render() {
        view = compute();
        renderControls(view);
        renderNotes();
        renderFigures(view);
        renderFlow(view);
        renderPreview(view);
        renderEvidence(view);
        live.textContent = view.rows.length
            ? `${fmt(view.shown.length)} records shown for ${natLabel(state.national)} in ${yearLabel(state.year)}.`
            : 'No records match these filters. Use the buttons to widen them.';
        if (refocus) {
            const target = [...wrap.querySelectorAll('[data-key]')].find(e => e.dataset.key === refocus && e.getClientRects().length);
            target?.focus?.();
            refocus = '';
        }
    }

    render();
}
