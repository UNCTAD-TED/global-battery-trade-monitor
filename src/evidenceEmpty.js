import { h, link, fmt } from './reportTools.js';

// Report availability is independent of a hit in the screened text index.
export function evidenceEmpty({ data, st, base, hitsAcrossYears, onChange, detail }) {
    const party = data.countries.find(p => p.iso === st.iso);
    const cell = party?.cells.find(c => c.year === Number(st.year));
    const left = h('section', 'bev-empty', h('h2', '', 'No matching records'));
    const action = (label, patch) => {
        const button = h('button', 'bev-recover', label);
        button.type = 'button';
        button.addEventListener('click', () => onChange(patch));
        left.append(button);
    };
    const black = st.tag === 'black_mass_text';
    const limited = st.pair || st.partner || st.side;
    const none = cell && !limited && base.length === 0 && cell.x + cell.m > 0;
    if (cell && cell.x + cell.m === 0) {
        const evidence = cell.date ? 'A submission date is on record.' : cell.url
            ? 'A report link is available, with no submission date in this extract.'
            : 'This extract has no submission date or report link for this party and year.';
        left.append(h('p', '', evidence + ' No waste rows were extracted. This does not establish zero trade.'));
    } else if (none) {
        left.append(h('p', '', 'None of the ' + fmt(cell.x + cell.m) + ' waste records met the battery screening criteria. This does not rule out trade.'));
    } else {
        left.append(h('p', '', base.length ? 'No indexed row matches all the selected conditions.'
            : 'No battery-related candidates are available for this selection.'),
        h('p', '', (black ? 'Other wording may be missed. ' : '') + 'A search alone cannot establish whether a report was submitted or waste was traded.'));
    }
    if (base.length) action('Show all ' + fmt(base.length) + ' candidates in this scope', { tag: 'all', q: '' });
    if (st.q) action('Clear text and keep this tag', {q:''});
    if (limited) action('Remove route, partner and direction filters', { pair: '', partner: '', side: '' });
    if (st.year !== 'all' && hitsAcrossYears.length) {
        const byYear = new Map();
        for (const r of hitsAcrossYears) byYear.set(r.year, (byYear.get(r.year) || 0) + 1);
        left.append(h('h3', '', 'Same search in other years'));
        for (const [year, n] of [...byYear].sort(([a],[b]) => Math.abs(a-st.year)-Math.abs(b-st.year) || b-a).slice(0,3)) {
            action(year + (year === 2025 ? ' (partial)' : '') + ' · ' + fmt(n) + (n === 1 ? ' match' : ' matches'), {year: String(year)});
        }
    }
    if (cell && !limited && !base.length && !hitsAcrossYears.length) {
        const nearest = party.cells.filter(c=>c.candidateX + c.candidateM > 0)
            .sort((a,b)=>Math.abs(a.year-cell.year)-Math.abs(b.year-cell.year) || b.year-a.year)[0];
        if (nearest) action('Change year and show all battery candidates for ' + party.name + ' in ' + nearest.year + (nearest.year === 2025 ? ' (partial)' : ''),
            {year:String(nearest.year),tag:'all',q:''});
    }
    if (party && !limited) action('Search all reporting parties', {iso: ''});
    if (!base.length && !hitsAcrossYears.length && !limited && !party) action('Reset search', { reset: true });

    detail.replaceChildren();
    if (!cell) {
        detail.append(h('p', 'bev-placeholder', 'Select a reporting party and a single year to check submission dates and report coverage.'));
        return left;
    }
    const older = cell.year <= 2015;
    const summary = h('div', 'bev-availability',
        h('h2', 'bev-title', party.name + ' · ' + cell.year + (cell.year === 2025 ? ' (partial)' : '')),
        h('p', 'bev-sub', cell.date ? 'Submission date on record · ' + cell.date + ' (day/month/year)' : 'No submission date is listed in this extract.'),
        h('h3', '', 'All waste types before filtering'),
        h('p', '', 'Export records (Table ' + (older ? 6 : 4) + '): ' + fmt(cell.x) + ' · Import records (Table ' + (older ? 7 : 5) + '): ' + fmt(cell.m)),
        h('h3', '', 'Battery-related candidates before filtering'),
        h('p', '', 'Export records · ' + fmt(cell.candidateX) + '   /   Import records · ' + fmt(cell.candidateM)),
        cell.url ? link('Open the original report ↗', cell.url) : h('p', '', 'No direct report link in this extract.'),
        link('Check reporting coverage', '#reports=coverage&year=' + cell.year + '&iso=' + encodeURIComponent(party.iso)),
        link('View national report summary', '#reports=national&year=' + cell.year + '&iso=' + encodeURIComponent(party.iso)));
    detail.append(summary);
    return left;
}
