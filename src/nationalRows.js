// Inline national-report rows for one party, year and trade direction. Rows are loaded only
// when the coverage counts say candidates exist. A zero is never presented as "no trade".
import { h, link, fmt } from './reportTools.js';
import { explain, baselEntry } from './readingAid.js';
import './styles/nationalRows.css';

const CODES = ['A1160', 'A1170', 'B1090'];
const FIRST = 12;
const STEP = 12;

export function nationalRows({ data, country, year, side }) {
    const isX = side === 'X';
    const dir = isX ? 'Exports' : 'Imports';
    const name = data.names?.[country] || country;
    const table = 'Table ' + (year <= 2015 ? (isX ? 6 : 7) : (isX ? 4 : 5));
    const cell = data.countries.find(p => p.iso === country)?.cells.find(c => c.year === year);
    const root = h('section', 'nx');
    const headId = 'nx-h-' + country + year + side;
    root.setAttribute('aria-labelledby', headId);
    const heading = h('h4', 'nx-title', `${name} · ${year} · ${dir} · ${table}`);
    heading.id = headId;
    root.append(heading);
    if (!cell) {
        root.append(h('p', 'nx-note', 'No coverage entry exists for this party and year, so no rows can be listed.'));
        return root;
    }

    const all = isX ? cell.x : cell.m;
    const cand = isX ? cell.candidateX : cell.candidateM;
    const recordsHref = `#reports=records&year=${year}&iso=${encodeURIComponent(country)}&side=${side}&tag=all`;
    const original = () => cell.url
        ? link('Open the original national report', cell.url, 'nx-link')
        : null;

    if (cand === 0) {
        const what = isX ? 'export' : 'import';
        root.append(
            h('p', 'nx-note', all > 0
                ? `The search found no battery code or keyword matches in ${fmt(all)} extracted ${what} ${all === 1 ? 'row' : 'rows'}. Other wording may have been used.`
                : `No ${what} rows were extracted for any waste. This does not establish whether trade took place.`),
            cell.url ? h('p', 'nx-note', original()) : null,
        );
        return root;
    }

    const body = h('div', 'nx-body');
    body.setAttribute('aria-live', 'polite');
    root.append(body);
    let seq = 0;

    function fail(message) {
        body.replaceChildren(
            h('p', 'nx-note', message + ' The coverage counts show ' + fmt(cand) + ' candidate ' + (cand === 1 ? 'row' : 'rows') + ', so this is not a zero.'),
            h('p', 'nx-actions',
                retryButton(),
                link('Open the records page', recordsHref, 'nx-link'),
                cell.url ? original() : null));
    }

    function retryButton() {
        const b = h('button', 'nx-btn', 'Retry');
        b.type = 'button';
        b.addEventListener('click', load);
        return b;
    }

    function load() {
        const mine = ++seq;
        body.replaceChildren(h('p', 'nx-note', 'Loading rows…'));
        body.setAttribute('aria-busy', 'true');
        import('./reportData.js').then(m => m.loadReports('nationalRows', data.names)).then(loaded => {
            if (mine !== seq || !root.isConnected) return;
            body.removeAttribute('aria-busy');
            if (loaded.extracted !== data.extracted) throw new Error('The row data comes from a different extraction (' + loaded.extracted + ') than the coverage counts (' + data.extracted + ').');
            const rows = (loaded.records || []).filter(r => r.year === year && r.iso === country && r.side === side);
            const single = rows.filter(r => CODES.includes(r.code));
            const strict = single.filter(r => r.ok);
            const sum = (k) => CODES.reduce((n, c) => n + (cell.codes?.[c]?.[k] ?? NaN), 0);
            const wantSingle = sum(isX ? 0 : 1);
            const wantStrict = sum(isX ? 2 : 3);
            if (rows.length !== cand) throw new Error(`The row data has ${rows.length} rows but the coverage counts show ${cand}.`);
            if (single.length !== wantSingle || strict.length !== wantStrict) throw new Error('Single-code row counts do not match the coverage counts.');
            render(rows, loaded.names || data.names, strict.length);
        }).catch(err => {
            if (mine !== seq || !root.isConnected) return;
            body.removeAttribute('aria-busy');
            fail('The rows could not be checked against the coverage counts (' + (err?.message || 'load error') + ').');
        });
    }

    function render(rows, names, strictN) {
        const ordered = rows.map((r, i) => [r, i])
            .sort((a, b) => Boolean(b[0].code && b[0].ok) - Boolean(a[0].code && a[0].ok) || a[1] - b[1])
            .map(x => x[0]);
        let shown = Math.min(FIRST, ordered.length);
        const tbody = h('tbody');
        const status = h('p', 'nx-note nx-count');
        status.setAttribute('aria-live', 'polite');
        const more = h('button', 'nx-btn', '');
        more.type = 'button';

        const rowEl = r => {
            const usable = Number.isFinite(r.tonnes);
            const partner = r.partner ? (names[r.partner] || r.partner) : (r.rawPartner || 'None identified');
            const checks = [r.code ? 'Single code' : 'No single code', r.ok ? 'Positive weight, one partner' : 'Check weight or partner'];
            const tr = h('tr', 'nx-row',
                h('td', 'nx-code', r.code ? baselEntry(r.code) : (r.rawCode || 'Blank')),
                h('td', 'nx-desc', r.text || 'No description'),
                h('td', 'nx-num', usable ? fmt(r.tonnes) + ' t' : 'No usable weight'),
                h('td', 'nx-partner', partner),
                h('td', 'nx-checks', checks.join(' · ')),
                h('td', 'nx-open', link(r.section ? 'Record, section ' + r.section : 'Record',
                    `#reports=records&year=${year}&iso=${encodeURIComponent(country)}&side=${side}&tag=all&id=${encodeURIComponent(r.id)}`)));
            ['Code', 'Description', 'Weight', 'Partner', 'Checks', ''].forEach((l, i) => tr.children[i].dataset.label = l);
            return tr;
        };

        function paint() {
            tbody.replaceChildren(...ordered.slice(0, shown).map(rowEl));
            status.textContent = ordered.length > FIRST ? `Showing ${shown} of ${ordered.length} rows.` : '';
            more.hidden = shown >= ordered.length;
            more.textContent = `Show ${Math.min(STEP, ordered.length - shown)} more`;
        }
        more.addEventListener('click', () => { shown = Math.min(ordered.length, shown + STEP); paint(); });

        const cap = h('caption', 'nx-cap', strictN && strictN < ordered.length ? 'Rows with a single code, positive weight and one foreign partner appear first.' : '');
        const tbl = h('table', 'nx-table', cap,
            h('thead', '', h('tr', '', ...['Code', 'Original description', 'Weight', 'Partner', 'Checks', 'Record'].map(t => h('th', '', t === 'Checks'
                ? explain(t, 'Single code means exactly one of A1160, A1170 or B1090. The weight and partner check needs a positive numeric weight in tonnes and one identified partner other than the reporter. Rows that fail either check are not shown to be wrong.')
                : t)))),
            tbody);
        tbl.querySelectorAll('th').forEach(th => th.scope = 'col');
        paint();
        body.replaceChildren(
            h('div', 'nx-scroll', tbl), status, more,
            h('p', 'nx-actions',
                link('Search these records', recordsHref, 'nx-link'),
                cell.url ? original() : null));
    }

    load();
    return root;
}
