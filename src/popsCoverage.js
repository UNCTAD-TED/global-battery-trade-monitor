import { explain } from './readingAid.js';
import { h, link, fmt } from './reportTools.js';
import { field, kpis, bars, reportTable, csvButton, reportUrl, source, baselSource, mapPanel, countryOptions, linkedIso, linkedYear, yearOptions, cycleOptions } from './popsTools.js';

const CYCLES = [...cycleOptions, ['2', 'Cycle 2'], ['1', 'Cycle 1']];
const SHOWS = [['submissions', 'Stockholm submissions'], ['annual', 'Annual quantity rows'], ['bilateral', 'Single-partner rows'], ['basel', 'Basel submissions']];
const pick = (v, list, d) => list.includes(v) ? v : d;
const uniq = a => [...new Set(a)].filter(Boolean);
const count = (m, k) => m.set(k, (m.get(k) || 0) + 1);

export function mountPopsCoverage(root, data, params, change) {
    const names = data.names || {};
    const isos = data.countries.map(c => c.iso);
    const q = params || new URLSearchParams();
    const state = {
        cycle: pick(q.get('cycle'), CYCLES.map(c => c[0]), '6'),
        year: linkedYear(q.get('year')),
        substance: q.get('substance') || '',
        iso: linkedIso(q.get('iso')),
        show: pick(q.get('show'), SHOWS.map(s => s[0]), 'submissions')
    };
    const set = patch => {
        if ('cycle' in patch) patch.show='submissions';
        else if (state.show !== 'basel' && ('substance' in patch || 'year' in patch)) patch.show='annual';
        Object.assign(state, patch);
        change({ ...state });
        draw();
    };

    function selectOnMap(iso) {
        const selecting = iso !== state.iso;
        set({ iso: selecting ? iso : '' });
        const heading = root.querySelector(selecting ? '.ps-roster h2' : '.ps-coverage-map h2');
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'start'});
    }

    function draw() {
        const hasParts = Number(state.cycle) >= 3;
        const cyc = String(state.cycle);
        if (!hasParts) { state.show='submissions'; state.year=''; }
        const E0 = hasParts ? data.E.filter(r => String(r.cycle) === cyc && r.activity !== 'PRODUCTION') : [];
        const C0 = hasParts ? data.C.filter(r => String(r.cycle) === cyc) : [];
        const years = uniq([...E0, ...C0].filter(r=>r.annual).map(r => r.year)).sort().reverse();
        const substances = uniq(E0.filter(r=>r.annual).map(r => r.substance)).sort();
        if (state.substance && !substances.includes(state.substance)) {
            if (hasParts && data.E.some(r=>r.substance===state.substance)) substances.push(state.substance);
            else state.substance = '';
        }
        const withC = !state.substance || state.substance === 'PCB';
        const parts = withC ? 'Part B or C' : 'Part B only';
        const E = E0.filter(r => (!state.year || r.year === state.year) && (!state.substance || r.substance === state.substance));
        const C = withC ? C0.filter(r => !state.year || r.year === state.year) : [];
        const baselYear = state.year || '2024';

        const nB = new Map(), nC = new Map(), nBi = new Map();
        E.forEach(r => { if (r.annual) count(nB, r.iso); if (r.bilateral) count(nBi, r.iso); });
        C.forEach(r => { if (r.annual) count(nC, r.iso); });
        const basel = new Map(data.basel.filter(r => r.year === baselYear).map(r => [r.iso, r]));
        const baselScope = !basel.size ? `Basel reports for ${baselYear} are outside this dataset (2001–2025).`
            : baselYear === '2025' ? 'Basel data for 2025 are partial.'
            : !state.year ? 'Basel defaults to 2024.' : '';

        const roster = data.countries.map(c => {
            const date = c['c' + cyc] || '';
            const b = nB.get(c.iso) || 0, cc = nC.get(c.iso) || 0, bi = nBi.get(c.iso) || 0;
            return { c, date, b, cc, bi, basel: basel.get(c.iso) };
        });
        const submitted = roster.filter(r => r.date).length;
        const annual = roster.filter(r => r.b + r.cc > 0).length;
        const bilateral = roster.filter(r => r.bi > 0).length;

        const mapRows = roster.map(r => [r.c.iso, state.show === 'basel' ? (r.basel?.submitted ? 1 : 0) : state.show === 'submissions' ? (r.date ? 1 : 0) : state.show === 'annual' ? r.b + r.cc : r.bi]).filter(r => r[1] > 0);

        const subCount = new Map();
        const seen = new Set();
        E0.forEach(r => { if ((!state.year || state.year===r.year) && r.annual && r.substance && !seen.has(r.substance + r.iso)) { seen.add(r.substance + r.iso); count(subCount, r.substance); } });
        const subBars = [...subCount].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, n]) => [s, n, () => set({ substance: state.substance===s ? '' : s })]);
        const cycleBars = CYCLES.map(([v, l]) => [l, data.countries.filter(c => c['c' + v]).length, () => set({ cycle: v, year: '', substance: '' })]);

        const rows = roster.filter(r => !state.iso || r.c.iso === state.iso);
        const head = ['Party', 'ISO', 'Stockholm submitted', 'Annual B rows', 'Annual C rows', 'Bilateral B rows', 'Basel submitted · ' + baselYear];
        const counts = r => hasParts && r.date ? [r.b, withC ? r.cc : '', r.bi] : ['', '', ''];
        const rawRows = rows.map(r => [r.c.name, r.c.iso, r.date, ...counts(r), r.basel?.submitted, reportUrl(data,r.c.iso,cyc),r.basel?.url, ...(cyc==='1'?[r.c.url1a,r.c.url1c]:[])]);
        const tableRows = rows.map(r => {
            // Display both registers as year-month-day. Keep original strings in downloads.
            const date = r.basel?.submitted?.split('/').reverse().join('-');
            return [
                [r.c.name, ' (', r.c.iso, ')'],
                [h('div', '', r.date || '—'), r.date && source(data, r.c.iso, cyc),
                    hasParts && r.date && link('Management', `#reports=management&iso=${encodeURIComponent(r.c.iso)}&cycle=${encodeURIComponent(cyc)}`, 'ps-management-link')],
                ...counts(r).map((v, i) => i === 1 && hasParts && !withC ? 'n/a' : v === '' ? '—' : fmt(v)),
                [h('div', '', date || (r.basel?.url ? 'Date unavailable' : '—')), r.basel?.url && baselSource(data, r.c.iso, baselYear)]
            ];
        });
        const sel = state.iso ? names[state.iso] || state.iso : '';
        const labels = ['Party', 'Stockholm date · cycle ' + cyc, 'Part B annual rows', 'Part C annual rows', 'Part B single-partner rows', 'Basel date · ' + baselYear];
        const noExtract = ' No quantity data were extracted for this cycle. A dash does not mean zero activity.';
        const pcbRows = state.iso && rows[0]?.date ? C.filter(r => r.iso === state.iso && r.annual) : [];
        const pcbYears = new Set(pcbRows.map(r => r.year));
        const pcbContext = pcbRows.length
            ? ` ${sel}: ${fmt(pcbRows.length)} ${pcbRows.length === 1 ? 'record' : 'records'} across ${pcbYears.size} ${pcbYears.size === 1 ? 'year' : 'years'}.`
            : '';
        const descriptions = [
            'The party submitting the national report. The three letters in brackets identify the party. Selecting one party narrows this table only.',
            `When the party submitted its Stockholm Convention report for cycle ${cyc}. The report can cover several data years. The date is shown as year-month-day.`,
            'Records of a positive quantity for one year in Part B of the Stockholm report. These cover imports, exports and disposal, excluding production. The count is not a weight.' + (hasParts ? '' : noExtract),
            'Part C counts positive annual quantities of polychlorinated biphenyls (PCBs) reported for destruction, import or export. A year can have several records.'
                + (!hasParts ? noExtract : !withC ? ' Not applicable to the selected substance.' : pcbContext),
            'Part B import or export records that identify one foreign partner and a positive quantity for one year. This counts records, not distinct partners. These records are already included in Part B annual rows.' + (hasParts ? '' : noExtract),
            `When the party submitted its separate Basel Convention report for ${baselYear}. This is a reporting year, not a Stockholm cycle. ` +
                (baselScope || 'Changing the data year changes the Basel report shown here.')
        ];
        const scope = [state.year || 'All years', state.substance || 'All substances'].join(' · ');
        const partyTable = h('section', 'ps-panel ps-roster',
            h('div', 'ps-head', h('h2', 'ps-title', sel || 'Stockholm parties'),
                h('div','ps-actions', sel && clear(), csvButton('pops-coverage-cycle' + cyc + '.csv', [...head,'Stockholm URL','Basel URL',...(cyc==='1'?['Stockholm Part A URL','Stockholm Part C URL']:[])], rawRows))),
            h('p', 'ps-note', hasParts ? [h('strong','',scope), '. Zero counts mean no rows match. Activity may still have occurred. '] : '',
                'A dash means no date or no extract. ', hasParts && !withC && 'Part C applies only to PCB. ', baselScope),
            cyc==='2' && h('p','ps-note','The submission dataset lists Congo. The historical index names the Democratic Republic of the Congo. See the ',link('archived report','https://article15.pops.int/round2/Print/PrePrint.aspx?PlayerId=130'),' and ',link('cycle index','https://article15.pops.int/round2/Reports/Reports.aspx'),'. No direct country assignment has been made for that document.'),
            reportTable(labels, tableRows, 12, [2,3,4], (label,i) => explain(label,descriptions[i],{preferAbove:true})));
        const mapTitle = SHOWS.find(([v])=>state.show===v)[1] + (state.show==='basel' ? ' · '+baselYear : ' · cycle '+cyc);
        const mapNote = state.show === 'basel'
            ? [basel.size ? `${mapRows.length} parties on the Stockholm list have a Basel submission date. ` : '', baselScope]
            : state.show === 'submissions' ? 'Each point represents a party with a submission date for this cycle.'
            : [scope, state.show === 'annual' ? (withC ? ' · Parts B and C' : ' · Part B only') : ' · Part B trade with one foreign partner per row'];
        const fullNames = uniq(E0.filter(r=>r.substance === state.substance && r.annual).map(r=>r.raw_chemical?.trim()));
        const quantityNote = fullNames.length === 1 && fullNames[0] !== state.substance
            ? (fullNames[0].includes(state.substance) ? fullNames[0] : state.substance + ' · ' + fullNames[0]) : '';

        root.replaceChildren(
            h('p', 'ps-lead', 'Choose a party from the list or map to see its reports on persistent organic pollutants ', h('span', 'ps-short-name', '(', explain('POPs'), ').')),
            h('div', 'ps-filters ps-coverage-filters',
                field('Reporting cycle', cyc, CYCLES, v => set({ cycle: v, year: '', substance: '' })),
                hasParts && field('Data year', state.year, yearOptions(years,state.year), v => set({ year: v })),
                hasParts && field('Substance', state.substance, [['', 'All substances'], ...substances.map(s => [s, s])], v => set({ substance: v })),
                field('Party in table', state.iso, countryOptions(data, isos,state.iso), v => set({ iso: v })),
                hasParts && field('Map shows', state.show, SHOWS, v => set({ show: v }))),
            kpis([
                [submitted, 'Parties with a submission date', 'Cycle ' + cyc + ' · ' + fmt(roster.length) + ' parties listed'],
                hasParts ? [annual, 'Parties with annual quantities', parts + ' · positive amount in a single year'] : ['n/a', 'Annual quantities', 'No extract for this cycle'],
                hasParts ? [bilateral, 'Parties identifying a trade partner', 'Part B · one foreign partner per annual trade row'] : ['n/a', 'Trade partners', 'No extract for this cycle']
            ]),
            h('p', 'ps-note', hasParts ? ['Part B covers disposal and trade. Part C covers ', explain('PCB'), ' destruction and trade. Production is excluded. ',
                quantityNote && h('span', 'ps-substance-name', quantityNote)] : 'Cycles 1 and 2 show submission dates and original reports only. Quantity data start in cycle 3.'),
            ...(sel ? [partyTable] : []),
            h('div', 'ps-split',
                h('section', 'ps-panel ps-coverage-map', h('h2', 'ps-title', mapTitle),
                    h('p', 'ps-note', mapNote),
                    state.show === 'basel' && !basel.size ? null : mapPanel(data, mapRows, state.iso, selectOnMap)),
                h('section', 'ps-panel',
                    h('h2', 'ps-title', 'Stockholm submissions by cycle'), bars(cycleBars, {active:CYCLES.find(([v])=>v===cyc)[1]}),
                    hasParts && h('h2', 'ps-title', 'Parties reporting each substance'),
                    hasParts && h('p', 'ps-note', 'Annual quantities in Part B only · ', state.year || 'All years', ' · Up to eight substances'),
                    hasParts && bars(subBars, {active:state.substance}))),
            ...(sel ? [] : [partyTable])
        );

        function clear() {
            const b = h('button', 'ps-btn', 'Clear selection');
            b.type = 'button';
            b.addEventListener('click', () => {
                set({iso:''});
                root.querySelectorAll('.ps-field select')[hasParts ? 3 : 1].focus();
            });
            return b;
        }
    }
    draw();
}
