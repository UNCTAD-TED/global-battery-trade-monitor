import { explain } from './readingAid.js';
import { h, link, fmt } from './reportTools.js';
import { field, kpis, bars, table, csvButton, source, baselSource, mapPanel, countryOptions, linkedIso, linkedYear, yearOptions, cycleOptions } from './popsTools.js';

const CYCLES = ['3', '4', '5', '6'];
const ACTS = ['Destruction', 'Import', 'Export'];
const MATRICES = ['Equipment', 'Liquid', 'Other waste', 'Unspecified'];
const matrixOf = r => MATRICES.includes(r.matrix) ? r.matrix : 'Unspecified';
const uniq = a => [...new Set(a)];
const pick = (v, ok, d = '') => ok.includes(v) ? v : d;

export function mountPopsPCB(root, data, params, change) {
    const C = data.C || [], M = data.pcbMatches || [], D = data.details || [];
    const name = iso => (data.names && data.names[iso]) || iso;
    const cycleYears = cycle => uniq([...C.filter(r=>r.annual), ...M].filter(r=>r.cycle===cycle).map(r=>r.year).filter(Boolean)).sort().reverse();
    const state = {
        cycle: pick(params.get('cycle'), CYCLES, '6'),
        year: linkedYear(params.get('year')),
        iso: linkedIso(params.get('iso')),
        activity: pick(params.get('activity'), ACTS),
        matrix: pick(params.get('matrix'), MATRICES)
    };
    const set = patch => {
        Object.assign(state, patch);
        change({ ...state });
        draw();
    };

    function draw() {
        const s = state;
        const years = cycleYears(s.cycle);
        const inScope = r => r.cycle === s.cycle && (!s.year || r.year === s.year);
        const cAll = C.filter(r => inScope(r) && r.annual);
        const filter = skip => cAll.filter(r => (skip==='iso'|| !s.iso || r.iso === s.iso) && (skip==='activity'|| !s.activity || r.activity === s.activity) && (skip==='matrix'|| !s.matrix || matrixOf(r) === s.matrix));
        const cRows = filter();
        const mRows = M.filter(r => inScope(r) && (!s.iso || r.exporter === s.iso || r.importer === s.iso));
        const example = M.find(r => r.cycle === '6' && r.year === '2024' && r.exporter === 'MDV' && r.importer === 'BEL');

        root.replaceChildren(
            h('p', 'ps-lead', 'Compare Stockholm reports on polychlorinated biphenyls (', explain('PCB'), ') with Basel waste records. Read Parts B and C separately. Reporting cycles overlap.'),
            h('div', 'ps-filters',
                field('Reporting cycle', s.cycle, cycleOptions, v => set({ cycle: pick(v, CYCLES, '6'), year: '' })),
                field('Data year', s.year, yearOptions(years,s.year), v => set({ year: v })),
                field('Party', s.iso, countryOptions(data, uniq([...data.countries.map(p=>p.iso), ...C.map(r => r.iso), ...M.flatMap(r => [r.exporter, r.importer])]),s.iso), v => set({ iso: v }))),
            matchSection(mRows, example),
            partC(cAll, cRows, filter),
            difficulty()
        );
    }

    function sUnit() { return state.cycle === '6' ? 'Stockholm (kg)' : 'Stockholm (see original)' }

    function matchSection(rows, example) {
        const headers = ['Cycle', 'Year', 'Exporter', 'Importer', 'Stockholm side', sUnit(), 'Basel match', 'Basel waste (t)', 'Basel record ids'];
        const raw = rows.map(r => [r.cycle, r.year, name(r.exporter), name(r.importer), r.sc_side, r.sc_value, r.level, r.basel_amounts, r.basel_ids]);
        const reporter = r => r.sc_side === 'EXPORT' ? r.exporter : r.importer;
        // Keep source units and strings in the CSV. Only cycle 6 Part B has a verified kg unit here.
        const inKg = state.cycle === '6';
        const view = rows.map(r => [
            r.year, name(r.exporter), name(r.importer),
            inKg && r.sc_value !== '' && Number.isFinite(+r.sc_value)
                ? [h('span','ps-value',fmt(+r.sc_value / 1000)),h('small','ps-muted ps-value',fmt(+r.sc_value),' kg')]
                : r.sc_value,
            r.basel_amounts ? r.basel_amounts.split(' | ').map(amount=>h('span','ps-value',amount)) : '—',
            r.level,
            h('div','ps-evidence',name(reporter(r)), ' · ',source(data, reporter(r), r.cycle), (r.evidence || []).map(e =>
                h('div','',name(e.iso),' · ', baselSource(data, e.iso, e.year))))
        ]);
        const matched = rows.filter(r => r.level === 'A3180').length;
        const heading = h('div', 'ps-head', h('h2', 'ps-title', 'Part B · Trade for final disposal'), csvButton('pcb-part-b-basel-matches.csv', headers, raw));
        const counts = kpis([[rows.length, 'Part B rows'], [matched, 'A3180 candidate'], [rows.filter(r => r.level === 'Y10 only').length, 'Y10 only'], [rows.filter(r => r.level === 'No candidate').length, 'No candidate']]);
        const exampleSelected = example && state.year === example.year && state.iso === example.exporter
            && rows.length === 1 && rows[0] === example && example.evidence?.length === 1;
        if (exampleSelected) {
            // One matched route in the CSV, two distinct national reports on screen.
            const e = example.evidence[0];
            const title = h('p', 'ps-case', h('strong', '', `Showing example · ${name(example.exporter)} → ${name(example.importer)}, ${example.year}`));
            title.tabIndex = -1;
            return h('section', 'ps-panel ps-pcb-selection', heading, title,
                table(['Report', 'Reported by', 'Amount'], [
                    [source(data, reporter(example), example.cycle), [name(reporter(example)), h('small','ps-muted','Export')],
                        [h('strong','ps-value',fmt(+example.sc_value / 1000),' t'),h('small','ps-muted ps-value',fmt(+example.sc_value),' kg')]],
                    [baselSource(data, e.iso, e.year), [name(e.iso), h('small','ps-muted','Import')],
                        [h('strong','ps-value',example.basel_amounts,' t'),h('small','ps-muted ps-value','Waste')]],
                ], 2, [2]),
                h('p','ps-note','The reports may refer to different shipments. The Basel entry ', explain(e.code), ' gives a waste weight. It does not establish the weight of PCBs. Do not add the amounts.'),
                counts);
        }
        const show = h('button', 'ps-btn', 'Show this example');
        show.type = 'button';
        show.onclick = () => {
            set({ cycle: '6', year: example.year, iso: example.exporter, activity: '', matrix: '' });
            const selected = root.querySelector('.ps-pcb-selection .ps-case');
            selected?.focus({preventScroll:true});
            const caution = root.querySelector('.ps-pcb-selection .ps-note');
            if (selected && caution && caution.getBoundingClientRect().bottom > innerHeight)
                selected.scrollIntoView({block:'center'});
        };
        return h('section', 'ps-panel', heading,
            h('p', 'ps-note', 'Basel entries ', explain('A3180'), ' and ', explain('Y10'), ' flag possible records for the same route and year. Both partners may report the same waste. Do not add their amounts.'),
            example && h('div', 'ps-callout ps-case',
                h('strong', '', `Cycle 6 example · ${name(example.exporter)} to ${name(example.importer)}, ${example.year}. `),
                `Maldives reported ${fmt(+example.sc_value / 1000)} t (${fmt(+example.sc_value)} kg) to Stockholm. Belgium reported ${example.basel_amounts} t of waste to Basel. `,
                'The reports may refer to different shipments. ', source(data, example.exporter, '6'), ' ', baselSource(data, example.importer, example.year), ' · ', show),
            counts,
            !inKg && h('p','ps-note','Stockholm amounts appear as reported. Check the original unit before comparing them with Basel tonnes.'),
            table(['Year', 'Exporter', 'Importer', inKg ? 'Stockholm (t)' : 'Stockholm amount', 'Basel waste (t)', 'Basel candidate', 'Reporting party and source'], view, 5, [3,4]));
    }

    function partC(all, rows, filter) {
        const headers = ['Cycle', 'Year', 'Party', 'Activity', 'Matrix', state.cycle==='6'?'Amount (t)':'Amount as recorded', 'Question', 'Source row','Stockholm URL'];
        const raw = rows.map(r => [r.cycle, r.year, name(r.iso), r.activity, r.matrix, r.amount_text, r.question, r.source_row, data.byParty.get(r.iso)?.['url'+r.cycle]]);
        const byIso = new Map();
        filter('iso').forEach(r => byIso.set(r.iso, (byIso.get(r.iso) || 0) + 1));
        const cell = (a, m) => rows.filter(r => r.activity === a && matrixOf(r) === m).length;
        const unit = state.cycle === '6' ? 'Cycle 6 amounts are recorded in metric tonnes.' : 'Check the unit in the original report for this cycle, as amounts are shown as recorded.';
        return h('section', 'ps-panel',
            h('div', 'ps-head', h('h2', 'ps-title', 'Part C annual destruction and trade'), csvButton('pcb-part-c.csv', headers, raw)),
            h('div','ps-filters',
                field('Part C activity', state.activity, [['', 'All activities'], ...ACTS.map(a => [a, a])], v => set({ activity: v })),
                field('Part C matrix', state.matrix, [['', 'All matrices'], ...MATRICES.map(a => [a, a])], v => set({ matrix: v }))),
            h('p', 'ps-note', `Part C has no partner countries. Only annual rows are shown and each entry counts once. ${unit} The map shows all parties. Each chart compares all options for its own filter.`),
            kpis([[rows.length, 'Annual rows', `${all.length} before Party, activity and matrix filters`], [uniq(rows.map(r=>r.iso)).length, 'Parties reporting'], [rows.filter(r => r.activity === 'Destruction').length, 'Destruction rows']]),
            h('div', 'ps-split',
                mapPanel(data, [...byIso].map(([iso, n]) => [iso, n]), state.iso, iso => set({ iso: iso === state.iso ? '' : iso })),
                h('div', '',
                    h('h3', '', 'Rows by activity'), bars(ACTS.map(a => [a, filter('activity').filter(r => r.activity === a).length, () => set({ activity: state.activity===a?'':a })])),
                    h('h3', '', 'Rows by matrix'), bars(MATRICES.map(m => [m, filter('matrix').filter(r => matrixOf(r) === m).length, () => set({ matrix: state.matrix===m?'':m })])))),
            h('h3', '', 'Domestic destruction against import and export, rows'),
            table(['Matrix', 'Destruction (domestic)', 'Import', 'Export'], MATRICES.map(m => [m, ...ACTS.map(a => fmt(cell(a, m)))]), 5, [1,2,3]),
            table(['Year', 'Party', 'Activity', 'Matrix', state.cycle === '6' ? 'Amount (t)' : 'Amount as recorded', 'Question', 'Original'],
                rows.map(r => [r.year, name(r.iso), r.activity, r.matrix, r.amount_text, r.question, source(data, r.iso, r.cycle)]), 12, [4]));
    }

    function difficulty() {
        const rows = D.filter(r => r.cycle === state.cycle && (!state.iso || r.iso === state.iso));
        const all = D.filter(r => r.cycle === state.cycle);
        const kind = r => { const t = (r.pcb_difficulty || '').trim().toLowerCase(); return t.startsWith('yes') ? 'Yes' : /^no\b/.test(t) ? 'No' : t ? 'Other' : 'No answer'; };
        const count = k => all.filter(r => kind(r) === k).length;
        return h('section', 'ps-panel',
            h('h2', 'ps-title', 'Reported difficulties with PCB'),
            h('p', 'ps-note', 'Global answers for this cycle. Select a Party to see its response below.'),
            kpis([[count('Yes'), 'Parties reporting difficulties', `of ${all.length} submitted reports`], [count('No'), 'No difficulties']]),
            bars(['Yes', 'No', 'Other', 'No answer'].map(k => [k, count(k)])),
            h('p', 'ps-note', link('See all parties in the management view', `#reports=management&indicator=pcb_difficulty&cycle=${encodeURIComponent(state.cycle)}`)),
            state.iso && table(['Party', 'Answer', 'Original'], rows.map(r => [r.name || name(r.iso), r.pcb_difficulty || '—', source(data, r.iso, r.cycle)]), 5));
    }

    draw();
}
