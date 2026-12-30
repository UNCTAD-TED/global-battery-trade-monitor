// Recovery facilities. Table 3 candidate rows as reported evidence, never summed, converted or located.
import { recovery } from './baselOperations.js';
import { explain } from './readingAid.js';
import { h, link, fmt, downloadCSV } from './reportTools.js';
import { renderReportMap } from './reportMap.js';
import './styles/baselFacilities.css';

const PAGE_SIZE = 20;
const DEFAULT_YEAR = 2024;

// basis -> [short label, plain reading of the raw entry]
const BASIS = {
    annual: ['Annual', 'Stated per year. Not converted or added up.'],
    monthly: ['Monthly', 'Stated per month. Not converted to a yearly figure.'],
    positive: ['Number only', 'The form requests annual tonnes. This entry gives only a number.'],
    zero: ['Zero', 'Reported as zero.'],
    other: ['Other text', 'Free text that could not be normalised. Read it as reported.'],
    missing: ['Blank or n/a', 'No capacity entered, or marked unavailable or not applicable.']
};
const BASIS_ORDER = ['annual', 'monthly', 'positive', 'zero', 'other', 'missing'];
const IMPORTED = [['yes', 'Yes'], ['no', 'No'], ['missing', 'Not reported']];

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const basisOf = f => (BASIS[f.basis] ? f.basis : 'missing');
const importedOf = f => (f.imported === 'Yes' ? 'yes' : f.imported === 'No' ? 'no' : 'missing');
const tokenCache = new WeakMap();
function tokens(f) {
    let t = tokenCache.get(f);
    if (!t) {
        t = String(f.ops || '').split(/[|;,]|\band\b/i)
            .map(s => s.trim().toUpperCase().replace(/^R\s+(\d+)$/, 'R$1')).filter(Boolean);
        tokenCache.set(f, t);
    }
    return t;
}
const storageOnly = f => tokens(f).length > 0 && tokens(f).every(t => t === 'R13');

function opt(value, text) {
    const o = h('option', '', text);
    o.value = value;
    return o;
}

export function mountFacilities(root, data, params, change) {
    const all = Array.isArray(data?.facilities) ? data.facilities : [];
    const names = data?.names || {};
    const partyName = iso => names[iso] || iso;
    const yearsFromData = Array.isArray(data?.years) ? data.years : [];
    const years = [...new Set([...yearsFromData, ...all.map(f => f.year)])].filter(Number.isFinite).sort((a, b) => b - a);
    const extracted = data?.extracted || '';

    // ---- state from the URL
    const pYear = parseInt(params.get('year'), 10);
    const st = {
        year: years.includes(pYear) ? pYear : years.includes(DEFAULT_YEAR) ? DEFAULT_YEAR : (years[0] ?? DEFAULT_YEAR),
        op: (params.get('op') || '').trim().toUpperCase(),
        imp: IMPORTED.some(([v]) => v === params.get('imported')) ? params.get('imported') : '',
        basis: Object.hasOwn(BASIS, params.get('basis')) ? params.get('basis') : '',
        q: (params.get('q') || '').trim(),
        iso: /^[A-Za-z]{3}$/.test(params.get('iso') || '') ? params.get('iso').toUpperCase() : '',
        page: Math.max(1, parseInt(params.get('page'), 10) || 1)
    };

    function push() {
        const out = { year: st.year, op: st.op, imported: st.imp, basis: st.basis, q: st.q, iso: st.iso, page: st.page > 1 ? st.page : '' };
        for (const k of Object.keys(out)) if (out[k] === '' || out[k] == null) delete out[k];
        change(out);
    }

    // ---- controls
    const ctl = {
        year: h('select', 'bfa-select'),
        op: h('select', 'bfa-select'),
        imp: h('select', 'bfa-select'),
        basis: h('select', 'bfa-select'),
        q: h('input', 'bfa-search')
    };
    ctl.q.type = 'search';
    ctl.q.placeholder = 'Name, code or description';
    ctl.q.autocomplete = 'off';
    ctl.q.value = st.q;

    const yearLabel = y => `${y}${y === 2025 ? ' (partial)' : y <= 2015 ? ' (earlier format)' : ''}`;
    ctl.year.replaceChildren(...years.map(y => opt(String(y), yearLabel(y))));
    ctl.year.value = String(st.year);
    ctl.imp.replaceChildren(opt('', 'All answers'), ...IMPORTED.map(([v, t]) => opt(v, t)));
    ctl.imp.value = st.imp;
    ctl.basis.replaceChildren(opt('', 'All entries'), ...BASIS_ORDER.map(b => opt(b, BASIS[b][0])));
    ctl.basis.value = st.basis;

    function field(id, label, control, cls = '') {
        control.id = `bfa-${id}`;
        const l = h('label', 'bfa-lbl', label);
        l.htmlFor = control.id;
        return h('div', `bfa-field ${cls}`.trim(), l, control);
    }

    const resetBtn = h('button', 'bfa-btn', 'Reset filters');
    resetBtn.type = 'button';
    const csvBtn = h('button', 'bfa-btn bfa-csv', 'Download CSV');
    csvBtn.type = 'button';
    // phone: secondary filters sit behind a summary/edit toggle; on wide screens they are always shown
    const editBtn = h('button', 'bfa-btn bfa-edit');
    editBtn.type = 'button';
    const more = h('div', 'bfa-more',
        field('imp', 'Treats imports', ctl.imp, 'bfa-field-s'),
        field('basis', 'Capacity basis', ctl.basis),
        field('q', 'Keyword search', ctl.q, 'bfa-field-w'));
    more.id = 'bfa-more';
    editBtn.setAttribute('aria-controls', 'bfa-more');
    const secondaryCount = () => (st.imp ? 1 : 0) + (st.basis ? 1 : 0) + (st.q ? 1 : 0);
    function syncEdit() {
        const open = more.classList.contains('is-open');
        const n = secondaryCount();
        editBtn.setAttribute('aria-expanded', String(open));
        editBtn.textContent = (open ? 'Hide filters' : 'More filters') + (n ? ` (${n} active)` : '');
    }
    editBtn.addEventListener('click', () => { more.classList.toggle('is-open'); syncEdit(); });
    if (secondaryCount()) more.classList.add('is-open');

    const controls = h('div', 'bfa-controls',
        field('year', 'Year', ctl.year, 'bfa-field-s'),
        field('op', 'Recovery operation', ctl.op, 'bfa-field-s'),
        editBtn,
        more,
        h('div', 'bfa-actions', resetBtn, csvBtn)
    );

    // ---- regions
    const yearNote = h('p', 'bfa-note');
    const kpis = h('ul', 'bfa-kpis');
    const status = h('p', 'bfa-status');
    status.setAttribute('role', 'status');
    const mapHost = h('div', 'bfa-map');
    const legend = h('p', 'bfa-legend',
        h('span', 'bfa-dot'),
        'Circles show row counts by country. Exact site locations are unavailable here.');
    const listHost = h('div', 'bfa-listwrap');
    listHost.tabIndex = -1;
    const selBar = h('div', 'bfa-selbar');
    const peekHost = h('div', 'bfa-peekhost');
    const dirHead = h('h2', 'bfa-h2', 'Directory');
    dirHead.tabIndex = -1;
    const dirMeta = h('p', 'bfa-dirmeta');
    const dirList = h('ol', 'bfa-rows');
    const pager = h('nav', 'bfa-pager');
    pager.setAttribute('aria-label', 'Directory pages');
    const backBtn = h('button', 'bfa-link', 'Back to map');
    backBtn.type = 'button';

    const listHead = h('h2', 'bfa-h3', 'Rows by reporting party');
    const mapHead = h('h2', 'bfa-h3', 'Table 3 · Reporting parties');
    mapHead.tabIndex = -1;
    const skip = h('button', 'bfa-link bfa-skip', 'Skip map to reporting parties');
    skip.type = 'button';
    skip.onclick = () => (listHost.querySelector('button') || listHost).focus();
    peekHost.setAttribute('aria-live', 'polite');
    const layout = h('div', 'bfa-layout',
        h('div', 'bfa-mapcol', mapHead, legend, skip, mapHost),
        h('div', 'bfa-listcol', h('div', 'bfa-sel', selBar, peekHost), listHead, listHost)
    );

    root.replaceChildren(h('div', 'bfa',
        h('p', 'bfa-lead',
            'Table 3 lists possible battery recovery facilities. One row may cover several sites.'),
        controls, yearNote, status,
        layout,
        h('h2', 'bfa-h3 bfa-summarytitle', 'All matching parties · counts may overlap'), kpis,
        h('p', 'bfa-caveat', 'See ', link('Annex IV B recovery codes','https://www.basel.int/Portals/4/download.aspx?e=UNEP-CHW-IMPL-CONVTEXT-2023.English.pdf#page=46'), '. The ', link('Basel reporting manual (p. 31)', 'https://www.basel.int/Portals/4/download.aspx?d=UNEP-CHW-NationalReporting-Manual-2019.English.pdf#page=31'),
            ' requests annual capacity in metric tonnes. Some entries specify a monthly figure. The capacity filter describes the wording of each entry. Check the original before comparing figures.'),
        h('section', 'bfa-dir', h('div', 'bfa-dirhead', dirHead, backBtn), h('p', 'bfa-dircap', 'Capacity is shown as reported. Periods vary and are not comparable.'), dirMeta, dirList, pager),
        h('p', 'bfa-caveat',
            'Rows with the same label for the same party and year are kept separate and flagged, since they may be different entries or true duplicates. Storage alone is recovery operation R13. ',
            'Labels are shortened and some contact details are omitted. Capacity text is shown as reported. It is never added up, converted or read as throughput. Map positions are country level.'),
        h('p', 'bfa-caveat', extracted ? `Data extracted ${extracted}.` : null)
    ));

    // ---- data helpers
    let opsFor = null;
    function rebuildOps() {
        const counts = new Map();
        for (const f of all) if (f.year === st.year) for (const t of new Set(tokens(f))) counts.set(t, (counts.get(t) || 0) + 1);
        if (st.op && !counts.has(st.op)) counts.set(st.op, 0);
        const codes = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        ctl.op.replaceChildren(opt('', 'All operations'), ...codes.map(c => {
            const label = Object.hasOwn(recovery, c) ? c + ' · ' + recovery[c][0] : c;
            return opt(c, `${label} (${counts.get(c)})`);
        }));
        ctl.op.value = st.op;
        opsFor = st.year;
    }

    const hay = new WeakMap();
    function haystack(f) {
        let s = hay.get(f);
        if (s == null) {
            s = [f.name, f.description, f.ops, f.capacity, partyName(f.iso), f.iso].map(v => String(v ?? '')).join(' ').toLowerCase();
            hay.set(f, s);
        }
        return s;
    }

    function passes(f) {
        if (st.op && !tokens(f).includes(st.op)) return false;
        if (st.imp && importedOf(f) !== st.imp) return false;
        if (st.basis && basisOf(f) !== st.basis) return false;
        if (st.q && !haystack(f).includes(st.q.toLowerCase())) return false;
        return true;
    }

    const rowOrder = (a, b) =>
        partyName(a.iso).localeCompare(partyName(b.iso), 'en') ||
        String(a.id).localeCompare(String(b.id), 'en', { numeric: true });

    function filterText() {
        const parts = [`Year ${st.year}`];
        if (st.op) parts.push(`Operation ${st.op}`);
        if (st.imp) parts.push(`Imported wastes ${IMPORTED.find(([v]) => v === st.imp)[1]}`);
        if (st.basis) parts.push(`Capacity basis ${BASIS[st.basis][0]}`);
        if (st.q) parts.push(`Keyword "${st.q}"`);
        if (st.iso) parts.push(`Party ${partyName(st.iso)}`);
        return parts.join(', ');
    }

    // ---- render
    let base = [];
    let shown = [];
    let ranked = [];
    const itemBtns = new Map();
    let mapKey = '';

    function renderYearNote() {
        const msg = st.year === 2025
            ? '2025 reporting is incomplete. Missing rows do not imply a lack of facilities.'
            : st.year <= 2015
                ? `${st.year} uses the earlier reporting format (2001 to 2015). Fields may be absent and are not directly comparable with later years.`
                : '';
        yearNote.textContent = msg;
        yearNote.hidden = !msg;
    }

    function renderKpis() {
        const parties = new Set(base.map(f => f.iso));
        const withCap = base.filter(f => String(f.capacity ?? '').trim());
        const unavailable = withCap.filter(f => basisOf(f) === 'missing').length;
        const zero = withCap.filter(f => basisOf(f) === 'zero').length;
        const items = [
            [base.length, 'Candidate rows'],
            [parties.size, 'Reporting parties'],
            [withCap.length, 'Non-empty capacity fields', `${fmt(zero)} zero · ${fmt(unavailable)} unavailable or N/A · ${fmt(withCap.length-zero-unavailable)} other entries`],
            [base.filter(f => importedOf(f) === 'yes').length, 'Rows reporting treatment of imports'],
            [base.filter(storageOnly).length, ['Storage only (', explain('R13',recovery.R13[1]), ')']],
            [base.filter(f => f.repeat).length, 'Rows with possible repeats']
        ];
        kpis.replaceChildren(...items.map(([v, l, note]) =>
            h('li', 'bfa-kpi', h('span', 'bfa-kv', fmt(v)), h('span', 'bfa-kl', l), note ? h('span', 'bfa-kn', note) : null)));
    }

    function renderList() {
        itemBtns.clear();
        if (!ranked.length) {
            listHost.replaceChildren(h('p', 'bfa-empty', yearTotal() ? 'No parties match these filters.' : `No candidate entries in this extract for ${st.year}.`));
            return;
        }
        const max = Math.max(1, ...ranked.map(r => r[1]));
        const ul = h('ul', 'bfa-list', ranked.map(([iso, n]) => {
            const b = h('button', 'bfa-item',
                h('span', 'bfa-cname', partyName(iso)),
                h('span', 'bfa-cnum', plural(n,'row','rows')),
                h('span', 'bfa-cbar'));
            b.type = 'button';
            b.style.setProperty('--w', `${(n / max) * 100}%`);
            b.setAttribute('aria-label', `${partyName(iso)}, ${plural(n, 'row', 'rows')}`);
            b.addEventListener('click', () => toggle(iso));
            itemBtns.set(iso, b);
            return h('li', '', b);
        }));
        listHost.replaceChildren(ul);
    }

    const yearTotal = () => all.reduce((n, f) => n + (f.year === st.year ? 1 : 0), 0);

    function jumpToDirectory() {
        dirHead.scrollIntoView({ block: 'start' });
        dirHead.focus({ preventScroll: true });
    }
    backBtn.addEventListener('click', () => {
        mapHead.scrollIntoView({ block: 'start' });
        mapHead.focus({ preventScroll: true });
    });

    function renderSelection() {
        const parties = new Set(base.map(f => f.iso)).size;
        const summary = !base.length
            ? (yearTotal()
                ? `${st.year} · No rows match these filters. Reset them to see all ${fmt(yearTotal())} rows.`
                : `${st.year} · No candidate entries identified. Facilities may still exist.`)
            : `${st.year} · ${plural(base.length, 'candidate row', 'candidate rows')} across ${plural(parties, 'party', 'parties')}.`;
        shown = (st.iso ? base.filter(f => f.iso === st.iso) : base).slice().sort(rowOrder);
        status.replaceChildren();
        if (st.iso) {
            const remove = h('button', 'bfa-unscope bfa-clear', 'Clear country');
            remove.type = 'button';
            remove.onclick = () => { toggle(st.iso, true); ctl.year.focus(); };
            status.append(h('strong', '', `${partyName(st.iso)} · ${plural(shown.length, 'row', 'rows')} in directory`), remove,
                h('span', 'bfa-map-total', 'Map · ' + summary));
        } else status.textContent = summary;
        renderPeek();
        for (const [iso, b] of itemBtns) {
            const on = iso === st.iso;
            b.setAttribute('aria-pressed', String(on));
            b.classList.toggle('is-on', on);
            if (on) {
                const top = b.parentElement.offsetTop, hgt = b.offsetHeight;
                if (top < listHost.scrollTop || top + hgt > listHost.scrollTop + listHost.clientHeight) {
                    listHost.scrollTop = Math.max(0, top - Math.round(listHost.clientHeight / 3));
                }
            }
        }
        renderMap();
        renderDirectory();
    }

    function renderPeek() {
        peekHost.replaceChildren();
        const jump = h('button', 'bfa-link', `Jump to full directory (${plural(shown.length, 'row', 'rows')})`);
        jump.type = 'button';
        jump.addEventListener('click', jumpToDirectory);
        if (!st.iso) {
            selBar.replaceChildren(h('span', 'bfa-seltxt', 'Select a country to see its entries.'), jump);
            return;
        }
        selBar.replaceChildren(
            h('span', 'bfa-seltxt', h('strong', '', partyName(st.iso)), ` · ${plural(shown.length, 'row', 'rows')}`));
        const f = shown[0];
        if (!f) {
            const total = all.filter(r => r.year === st.year && r.iso === st.iso).length;
            peekHost.replaceChildren(h('p', 'bfa-peek bfa-peek-empty', total
                ? `No rows for ${partyName(st.iso)} match the other filters (${plural(total, 'row', 'rows')} before filtering). Reset filters or clear the country.`
                : `${partyName(st.iso)} has no candidate Table 3 entries here for ${st.year}. This is not evidence of no facilities.`));
            return;
        }
        const raw = String(f.capacity ?? '').trim();
        const toks = tokens(f);
        peekHost.replaceChildren(h('div', 'bfa-peek',
            h('p', 'bfa-peekkicker', `First matching entry · ${st.year}`),
            h('p', 'bfa-pname', String(f.name || '').trim() || 'Label unavailable'),
            h('p', 'bfa-pmeta',
                toks.length ? toks.map(t => Object.hasOwn(recovery, t) ? `${t} ${recovery[t][0]}` : t).join(' · ') : 'Operations not reported',
                storageOnly(f) ? ' · Storage only' : ''),
            h('p', 'bfa-pmeta', 'Reported capacity · ', raw ? h('span', 'bfa-raw', raw) : 'Not stated', raw ? ` (${BASIS[basisOf(f)][0]})` : ''),
            f.repeat ? h('p', 'bfa-warn', 'Possible repeat label.') : null,
            jump));
    }

    function renderMap() {
        const markers = ranked.filter(([, n]) => n > 0).map(([iso, n]) => ({
            iso, role: 'site', count: n, label: `${partyName(iso)}, ${plural(n, 'row', 'rows')}`
        }));
        const key = JSON.stringify([markers.map(m => [m.iso, m.count]), st.iso]);
        if (key === mapKey) return;
        mapKey = key;
        const box = h('div', 'bfa-mapbox');
        mapHost.replaceChildren(box);
        try {
            renderReportMap(box, { markers, selected: st.iso || null, onSelect: iso => {
                toggle(iso);
                itemBtns.get(iso)?.focus({preventScroll:true});
            } });
        } catch (e) {
            box.replaceChildren(h('p', 'bfa-empty', 'The map could not be drawn. Use the party list instead.'));
        }
    }

    function card(f) {
        const b = basisOf(f);
        const toks = tokens(f);
        const only13 = storageOnly(f);
        const raw = String(f.capacity ?? '').trim();
        const url = typeof f.url === 'string' && f.url.startsWith('https://') ? f.url : '';
        return h('li', 'bfa-row' + (f.repeat ? ' is-repeat' : ''),
            h('div', 'bfa-rowhead',
                h('h3', 'bfa-name', String(f.name || '').trim() || 'Label unavailable'),
                h('span', 'bfa-rowmeta', `${partyName(f.iso)}, ${f.year}, entry ${f.id}`)),
            h('p', 'bfa-desc', String(f.description || '').trim() || 'Description unavailable.'),
            f.repeat ? h('p', 'bfa-warn', 'Possible repeat. This label appears more than once for this party and year. It may be a separate entry or a duplicate.') : null,
            h('dl', 'bfa-facts',
                h('div', 'bfa-fact',
                    h('dt', '', 'Recovery operations'),
                    h('dd', '',
                        toks.length ? h('span', 'bfa-chips', toks.map(t => Object.hasOwn(recovery,t) ? h('span', 'bfa-chip', explain(t,recovery[t][1]), h('span', 'bfa-opname', recovery[t][0])) : h('span','', t))) : 'Not reported',
                        only13 ? h('span', 'bfa-sub', 'Storage only') : null)),
                h('div', 'bfa-fact',
                    h('dt', '', 'Imported wastes treated'),
                    h('dd', '', IMPORTED.find(([v]) => v === importedOf(f))[1])),
                h('div', 'bfa-fact',
                    h('dt', '', 'Capacity as reported'),
                    h('dd', '', raw ? h('span', 'bfa-raw', raw) : 'Blank')),
                h('div', 'bfa-fact',
                    h('dt', '', 'Reading'),
                    h('dd', '', h('strong', '', BASIS[b][0]), h('span', 'bfa-sub', BASIS[b][1])))),
            h('p', 'bfa-src', url ? link('Open annual report', url) : 'No annual report link'));
    }

    function renderDirectory() {
        const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
        st.page = Math.min(st.page, pages);
        const from = (st.page - 1) * PAGE_SIZE;
        const slice = shown.slice(from, from + PAGE_SIZE);
        dirMeta.textContent = shown.length
            ? `Showing ${fmt(from + 1)} to ${fmt(from + slice.length)} of ${plural(shown.length, 'row', 'rows')}. ${filterText()}.`
            : `No rows. ${filterText()}.`;
        const recover = h('button', 'bfa-btn bfa-recover', st.iso && base.length ? 'Show all parties' : 'Reset filters');
        recover.type = 'button';
        recover.addEventListener('click', () => (st.iso && base.length ? toggle(st.iso, true) : resetAll()));
        dirList.replaceChildren(...(slice.length
            ? slice.map(card)
            : [h('li', 'bfa-empty', yearTotal()
                ? 'No candidate rows match these filters. '
                : `No Table 3 rows were reported for ${st.year}. Choose another year. `, yearTotal() ? recover : null)]));
        csvBtn.disabled = !shown.length;
        csvBtn.textContent = `Download CSV (${fmt(shown.length)})`;

        const prev = h('button', 'bfa-btn', 'Previous');
        const next = h('button', 'bfa-btn', 'Next');
        prev.type = next.type = 'button';
        prev.disabled = st.page <= 1;
        next.disabled = st.page >= pages;
        prev.addEventListener('click', () => goPage(st.page - 1));
        next.addEventListener('click', () => goPage(st.page + 1));
        pager.replaceChildren(prev, h('span', 'bfa-pageof', `Page ${fmt(st.page)} of ${fmt(pages)}`), next);
        pager.hidden = pages <= 1;
    }

    function update() {
        if (opsFor !== st.year) rebuildOps();
        syncEdit();
        renderYearNote();
        base = all.filter(f => f.year === st.year && passes(f));
        const counts = new Map();
        for (const f of base) counts.set(f.iso, (counts.get(f.iso) || 0) + 1);
        if (st.iso && !counts.has(st.iso)) counts.set(st.iso, 0);
        ranked = [...counts].sort((a, b) => b[1] - a[1] || partyName(a[0]).localeCompare(partyName(b[0]), 'en'));
        renderKpis();
        renderList();
        renderSelection();
    }

    // ---- actions
    function toggle(iso, forceClear = false) {
        st.iso = forceClear || st.iso === iso ? '' : iso;
        st.page = 1;
        push();
        renderSelection();
        if (st.iso) {
            const box = peekHost.getBoundingClientRect();
            if (box.top < 72 || box.bottom > innerHeight) peekHost.scrollIntoView({block:'nearest'});
        }
    }

    function goPage(p) {
        st.page = p;
        push();
        renderDirectory();
        dirHead.focus();
    }

    function filtersChanged() {
        syncEdit();
        st.page = 1;
        push();
        update();
    }

    ctl.year.addEventListener('change', () => { st.year = parseInt(ctl.year.value, 10); mapKey = ''; filtersChanged(); });
    ctl.op.addEventListener('change', () => { st.op = ctl.op.value; filtersChanged(); });
    ctl.imp.addEventListener('change', () => { st.imp = ctl.imp.value; filtersChanged(); });
    ctl.basis.addEventListener('change', () => { st.basis = ctl.basis.value; filtersChanged(); });
    ctl.q.addEventListener('input', () => { st.q = ctl.q.value.trim(); filtersChanged(); });
    function resetAll() {
        Object.assign(st, { op: '', imp: '', basis: '', q: '', iso: '' });
        ctl.op.value = ctl.imp.value = ctl.basis.value = ctl.q.value = '';
        filtersChanged();
    }
    resetBtn.addEventListener('click', resetAll);
    csvBtn.addEventListener('click', () => {
        if (!shown.length) return;
        const headers = ['Year', 'Party ISO3', 'Party', 'Entry id', 'Facility entry', 'Description', 'Recovery operations', 'Original operation field',
            'Imported wastes treated', 'Capacity as reported', 'Capacity basis', 'Possible repeat label', 'Annual report URL', 'Filters applied', 'Data extracted'];
        const filters = filterText();
        const rows = shown.map(f => [f.year, f.iso, partyName(f.iso), f.id, f.name || '', f.description || '', tokens(f).join('|'), f.ops,
            IMPORTED.find(([v]) => v === importedOf(f))[1], f.capacity ?? '', BASIS[basisOf(f)][0], f.repeat ? 'Yes' : 'No', f.url || '', filters, extracted]);
        downloadCSV(`basel-recovery-facilities-${st.year}${st.iso ? '-' + st.iso : ''}.csv`, headers, rows);
    });

    update();
}
