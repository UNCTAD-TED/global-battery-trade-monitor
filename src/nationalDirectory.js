// National report directory: find a party, open its report page. Source text is rendered as text nodes only.
import { h, link, fmt } from './reportTools.js';
import { explain } from './readingAid.js';
import { economyFlag } from './economyFlag.js';
import './styles/nationalDirectory.css';

const SORTS = ['name', 'date', 'candidates', 'share'];
const CODES = ['A1160', 'A1170', 'B1090'];
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DASH = '–';
// Parse dd/mm/yyyy into { iso, text, key }; null when absent or not a real calendar date.
function parseDate(d) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(d || '').trim());
    if (!m) return null;
    const day = +m[1], mon = +m[2], yr = +m[3];
    const t = new Date(Date.UTC(yr, mon - 1, day));
    if (t.getUTCFullYear() !== yr || t.getUTCMonth() !== mon - 1 || t.getUTCDate() !== day) return null;
    const p = n => String(n).padStart(2, '0');
    return { iso: `${yr}-${p(mon)}-${p(day)}`, text: `${day} ${MONTHS[mon - 1]} ${yr}`, key: yr * 10000 + mon * 100 + day };
}

const HELP = {
    party: 'The Party to the Basel Convention, as printed in the extract. Select the name to open its national report page.',
    date: 'Submission date as listed on the Basel reporting site, and the report link when one is listed. The date and the link are listed independently. A missing date does not mean no report was submitted.',
    candidates: 'Rows extracted from the report as possible battery waste movements: exports plus imports. These are counts of rows, not tonnes or shipments. A dash means nothing is listed for the year and no rows were extracted; it does not mean no trade.',
    share: 'Of the candidate rows, how many report a single standalone code (A1160, A1170 or B1090), a positive weight, and an identified foreign partner country. Shown as n of N rows; no percentage is given when N is zero.',
};

function summarize(party, year) {
    const c = party.cells.find(cell => cell.year === year);
    if (!c) return { party, c: null, state: 'none', N: 0, n: 0, avail: false };
    const N = c.candidateX + c.candidateM;
    let n = 0;
    for (const k of CODES) { const a = c.codes?.[k]; if (a) n += a[2] + a[3]; }
    const state = c.date && c.url ? 'both' : c.date ? 'date' : c.url ? 'link' : 'none';
    // Unavailable: nothing listed at all and no extracted rows. Anything else is a real (possibly zero) count.
    const avail = state !== 'none' || c.x + c.m + N > 0;
    return { party, c, state, N, n, avail, pd: parseDate(c.date), dk: parseDate(c.date)?.key ?? null };
}

export function nationalDirectory({ data, year, sort = 'name', query = '', region = '', setYear, setFilters, partyHref }) {
    const state = { sort: sort || 'name', query: query || '', region: region || '' };
    const parsed = () => state.sort.startsWith('-') ? { key: state.sort.slice(1), dir: -1 } : { key: state.sort, dir: 1 };
    if (!SORTS.includes(parsed().key)) state.sort = 'name';
    const regions = [...new Set(data.countries.map(p => p.region).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (state.region && !regions.includes(state.region)) state.region = '';
    const rows = data.countries.map(p => summarize(p, year));
    const maxYear = data.years[data.years.length - 1];

    const root = h('section', 'nd');
    root.setAttribute('aria-label', 'National report directory');

    // Search
    const inputId = 'nd-q';
    const input = h('input', 'nd-input');
    input.type = 'search'; input.id = inputId; input.value = state.query;
    input.placeholder = 'Name or code, e.g. JPN';
    input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('enterkeyhint', 'go');
    const label = h('label', 'nd-flabel', 'Find a country or party');
    label.htmlFor = inputId;
    const magnifier = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    magnifier.setAttribute('viewBox', '0 0 20 20'); magnifier.setAttribute('class', 'nd-mag'); magnifier.setAttribute('aria-hidden', 'true');
    magnifier.setAttribute('focusable', 'false');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '8.5'); circle.setAttribute('cy', '8.5'); circle.setAttribute('r', '5.5');
    const handle = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    handle.setAttribute('d', 'M12.6 12.6 18 18');
    magnifier.append(circle, handle);

    const yearSel = h('select', 'nd-select');
    yearSel.id = inputId + '-y';
    for (const y of [...data.years].reverse()) {
        const o = h('option', '', String(y)); o.value = y; o.selected = y === year; yearSel.append(o);
    }
    yearSel.addEventListener('change', () => setYear?.(+yearSel.value));
    const regSel = h('select', 'nd-select');
    regSel.id = inputId + '-r';
    const all = h('option', '', 'All regions'); all.value = ''; regSel.append(all);
    for (const r of regions) { const o = h('option', '', r); o.value = r; o.selected = r === state.region; regSel.append(o); }
    const sortSel = h('select', 'nd-select');
    sortSel.id = inputId + '-s';
    const sortLabels = { name: 'Party name', date: 'Submitted', candidates: 'Battery candidates', share: 'Code, weight and partner' };
    for (const k of SORTS) for (const d of ['', '-']) {
        const order = k === 'name' ? (d ? 'Z to A' : 'A to Z') : k === 'date' ? (d ? 'latest first' : 'earliest first') : (d ? 'highest first' : 'lowest first');
        const o = h('option', '', sortLabels[k] + ' · ' + order);
        o.value = d + k; sortSel.append(o);
    }
    const field = (text, id, el, cls) => h('div', 'nd-field ' + cls, Object.assign(h('label', 'nd-flabel', text), { htmlFor: id }), el);

    const count = h('p', 'nd-count');
    count.setAttribute('role', 'status'); count.setAttribute('aria-live', 'polite');
    const notes = h('div', 'nd-notes');
    if (year === maxYear && year >= 2025) notes.append(h('p', 'nd-note', `${year} is a partial year: reports are still arriving, so missing entries may be late rather than absent.`));
    if (year < 2016) notes.append(h('p', 'nd-note', 'Reports for earlier years may use older reporting formats, so counts can be lower or less complete.'));

    const clearBtn = h('button', 'nd-clear', 'Clear'); clearBtn.type = 'button';
    const searchBox = h('div', 'nd-searchbox', magnifier, input, clearBtn);
    const legend = h('p', 'nd-legend', 'Counts refer to report rows, not shipments. A dash means data are unavailable or no share can be calculated.');

    // Table
    const tbody = h('tbody');
    const th = (key, text, helpKey, extra = '') => {
        const btn = h('button', 'nd-sortbtn', text, h('span', 'nd-arrow'));
        btn.type = 'button';
        btn.title = `Sort by ${text.toLowerCase()}`;
        btn.dataset.key = key;
        btn.addEventListener('click', () => {
            const p = parsed();
            setSort(p.key === key ? (p.dir > 0 ? '-' : '') + key : (key === 'name' ? '' : '-') + key);
        });
        const help = h('button', 'nd-help', '?');
        help.setAttribute('aria-label', `About ${text}`);
        help.title = `About ${text}`;
        const cell = h('th', 'nd-th nd-th-' + key + extra, h('span', 'nd-thin', btn, explain(text, HELP[helpKey], { control: help })));
        cell.scope = 'col';
        return cell;
    };
    const heads = [th('name', 'Party', 'party'), th('date', 'Submitted', 'date'),
        th('candidates', 'Battery candidates', 'candidates'), th('share', 'Code, weight and partner', 'share')];
    const table = h('table', 'nd-table', h('caption', 'nd-sr', `Basel national reports for ${year}, one row per party`),
        h('thead', '', h('tr', '', heads)), tbody);
    const empty = h('div', 'nd-empty');
    empty.hidden = true;

    function setSort(s) {
        state.sort = s; sortSel.value = s; sync(); render();
    }
    function sync() { setFilters?.({ sort: state.sort, query: state.query, region: state.region }); }

    function matches() {
        const q = fold(state.query);
        return rows.filter(r => (!state.region || r.party.region === state.region)
            && (!q || fold(r.party.name).includes(q) || fold(r.party.iso).startsWith(q)));
    }
    function sorted(list) {
        const { key, dir } = parsed();
        const val = r => key === 'date' ? r.dk : key === 'candidates' ? (r.avail ? r.N : null)
            : key === 'share' ? (r.avail && r.N > 0 ? r.n / r.N : null) : null;
        const byName = (a, b) => a.party.name.localeCompare(b.party.name, 'en', { sensitivity: 'base' });
        return [...list].sort((a, b) => {
            if (key === 'name') return dir * byName(a, b);
            const x = val(a), y = val(b);
            if (x == null || y == null) return x == null && y == null ? byName(a, b) : x == null ? 1 : -1; // unknown always last
            return x === y ? byName(a, b) : dir * (x - y);
        });
    }

    function partyCell(r) {
        const a = h('a', 'nd-link', r.party.name);
        a.href = partyHref(r.party.iso);
        a.dataset.iso = r.party.iso;
        const flag = h('span', 'nd-flag'); flag.innerHTML = economyFlag(r.party.iso);
        const sub = h('span', 'nd-sub', r.party.iso + (r.party.region ? ' · ' + r.party.region : ''));
        return h('td', 'nd-td nd-td-name', h('span', 'nd-party', flag, h('span', 'nd-pname', a, sub)));
    }
    function dateCell(r) {
        const c = r.c;
        const td = h('td', 'nd-td nd-td-date');
        td.dataset.label = 'Submitted';
        const hasDate = !!c?.date, hasLink = !!c?.url;
        const line = h('span', 'nd-dateline');
        if (hasDate) {
            const t = h('span', 'nd-date', r.pd ? r.pd.text : c.date);
            line.append(t);
        } else if (hasLink) line.append(h('span', 'nd-dim', 'Date not listed'));
        else line.append(h('span', 'nd-dim', 'No date or link listed'));
        if (hasLink) {
            const l = link('Open report ↗', c.url, 'nd-ext');
            l.setAttribute('aria-label', `Open ${r.party.name} ${year} report on the Basel site (new tab)`);
            line.append(' ', l);
        } else if (hasDate) line.append(' ', h('span', 'nd-dim', 'No direct link'));
        td.append(line);
        return td;
    }
    function candCell(r) {
        const td = h('td', 'nd-td nd-td-cand');
        td.dataset.label = 'Candidates';
        if (!r.avail) { td.append(h('span', 'nd-dim', DASH), h('span', 'nd-sr', 'Not available')); return td; }
        td.append(h('span', 'nd-num', fmt(r.N)));
        if (r.N) td.append(h('span', 'nd-small', `${fmt(r.c.candidateX)} export · ${fmt(r.c.candidateM)} import`));
        return td;
    }
    function shareCell(r) {
        const td = h('td', 'nd-td nd-td-share');
        td.dataset.label = 'Code, weight and partner';
        if (!r.avail || !r.N) { td.append(h('span', 'nd-dim', DASH), h('span', 'nd-sr', 'Not available')); return td; }
        const pct = Math.round(r.n / r.N * 100);
        const bar = h('span', 'nd-bar'); bar.setAttribute('aria-hidden', 'true');
        const fill = h('span', 'nd-fill'); fill.style.width = (r.n / r.N * 100) + '%'; bar.append(fill);
        td.append(h('span', 'nd-sharetext', h('strong', '', fmt(r.n)), ` of ${fmt(r.N)} ${r.N === 1 ? 'candidate' : 'candidates'}`, h('span', 'nd-pct', ` · ${pct}%`)), bar);
        return td;
    }

    function render() {
        const list = sorted(matches());
        const withDate = list.filter(r => r.c?.date).length;
        const filtered = list.length !== rows.length;
        count.textContent = (filtered ? `${list.length} of ${rows.length} parties` : `${rows.length} parties`) + ` · ${withDate} with a submission date`;
        clearBtn.hidden = !state.query;
        const { key, dir } = parsed();
        heads.forEach(cell => {
            const k = cell.querySelector('.nd-sortbtn').dataset.key;
            cell.setAttribute('aria-sort', k === key ? (dir > 0 ? 'ascending' : 'descending') : 'none');
            cell.classList.toggle('nd-active', k === key);
        });
        tbody.replaceChildren(...list.map(r => {
            const tr = h('tr', 'nd-row', partyCell(r), dateCell(r), candCell(r), shareCell(r));
            return tr;
        }));
        table.hidden = !list.length;
        empty.hidden = !!list.length;
        if (!list.length) {
            const b = h('button', 'nd-clear nd-clear-big', 'Show all parties'); b.type = 'button';
            b.addEventListener('click', () => { state.query = ''; state.region = ''; input.value = ''; regSel.value = ''; sync(); render(); input.focus(); });
            empty.replaceChildren(h('p', 'nd-empty-t', `No party matches “${state.query.trim()}”${state.region ? ' in ' + state.region : ''}.`),
                h('p', 'nd-small', 'Try part of the name, or the three-letter ISO code.'), b);
        }
    }

    input.addEventListener('input', () => { state.query = input.value; sync(); render(); });
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            const first = tbody.querySelector('.nd-link');
            if (first && state.query.trim()) { e.preventDefault(); first.click(); }
        } else if (e.key === 'Escape' && state.query) {
            e.preventDefault(); state.query = ''; input.value = ''; sync(); render();
        }
    });
    clearBtn.addEventListener('click', () => { state.query = ''; input.value = ''; sync(); render(); input.focus(); });
    regSel.addEventListener('change', () => { state.region = regSel.value; sync(); render(); });
    sortSel.value = state.sort;
    sortSel.addEventListener('change', () => setSort(sortSel.value));

    // Make the whole row a target for pointer users; keyboard users use the real link.
    tbody.addEventListener('click', e => {
        if (e.target.closest('a, button') || window.getSelection?.().toString()) return;
        const tr = e.target.closest('tr');
        const a = tr?.querySelector('.nd-link');
        if (a) a.click();
    });

    root.append(
        h('div', 'nd-controls',
            h('div', 'nd-field nd-f-search', label, searchBox),
            field('Year', inputId + '-y', yearSel, 'nd-f-year'),
            field('Region', inputId + '-r', regSel, 'nd-f-region'),
            field('Sort by', inputId + '-s', sortSel, 'nd-f-sort')),
        count, legend, notes, table, empty);
    render();
    return root;
}
