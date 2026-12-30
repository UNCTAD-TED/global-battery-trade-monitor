import { explain } from './readingAid.js';
import { disposal, recovery } from './baselOperations.js';
import { h, fmt, link } from './reportTools.js';
import { field, bars, table, reportTable, csvButton, source, baselSource, mapPanel, countryOptions, linkedIso, linkedYear, yearOptions, cycleOptions } from './popsTools.js';

const INDICATORS = [
    ['stock_strategy', 'B15 Stockpile strategy'],
    ['stock_found', 'B16 Stockpiles found'],
    ['stock_manage', 'B17 Stockpile management'],
    ['article_strategy', 'B18 Articles in use strategy'],
    ['waste_manage', 'B19 Waste management'],
    ['site_strategy', 'B21 Contaminated site strategy'],
    ['site_found', 'B22 Contaminated sites found'],
    ['site_remedy', 'B23 Site remediation'],
    ['pcb_inventory', 'C14 PCB inventory'],
    ['pcb_difficulty', 'C12 PCB plan difficulties'],
    ['pcb_strategy', 'C1 PCB strategy'],
    ['pcb_equipment', 'C7 PCB equipment'],
    ['up_inventory', 'B12 Unintentional POPs inventory'],
    ['pfos_exemption', 'D1 PFOS exemption']
];
const SITE_KEYS = INDICATORS.slice(0, 7).map(i => i[0]);
const ANSWERS = [['', 'All answers'], ['yes', 'Yes'], ['no', 'No'], ['progress', 'In progress'], ['unknown', 'Information unavailable'], ['missing', 'Blank or absent field'], ['unavailable', 'No report in this snapshot']];
const question = label => label.replace(/^([BCD])([0-9]+) /, 'Part $1 · Question $2 · ');

function operations(raw) {
    if (!raw) return '—';
    return raw.split('|').map(token => {
        const code = token.replaceAll(' ', '');
        const meaning = Object.hasOwn(recovery, code) ? recovery[code][1]
            : Object.hasOwn(disposal, code) ? disposal[code] : 'Incomplete or unrecognised operation code. Check the original entry.';
        return explain(token, meaning);
    });
}
const pick = (v, valid, dflt) => valid.includes(v) ? v : dflt;

function classify(row, key) {
    if (!row) return 'unavailable';
    const v = String(row[key] ?? '').trim();
    if (!v) return 'missing';
    if (/^Information not available/i.test(v)) return 'unknown';
    if (/^yes/i.test(v)) return 'yes';
    if (/^no\b/i.test(v)) return 'no';
    if (/^currently/i.test(v)) return 'progress';
    return 'missing';
}

export function mountPopsManagement(root, data, params, change) {
    const countries = data.countries || [];
    const names = data.names || {};
    const facilities = data.facilities || [];
    const years = [...new Set(facilities.map(f => String(f.year)).filter(Boolean))].sort().reverse();
    const cycles = cycleOptions.map(c => c[0]);
    const state = {
        cycle: pick(params.get('cycle'), cycles, '6'),
        indicator: pick(params.get('indicator'), INDICATORS.map(i => i[0]), 'stock_found'),
        answer: pick(params.get('answer'), ANSWERS.map(a => a[0]), ''),
        iso: linkedIso(params.get('iso')),
        substance: params.get('substance') || '',
        fyear: params.get('fyear')==='all' ? 'all' : linkedYear(params.get('fyear'), years.includes('2024') ? '2024' : years[0] || '')
    };
    function alignFilters(partyChosen) {
        if (!state.iso || !state.answer) return;
        const row = data.details.find(d => d.cycle === state.cycle && d.iso === state.iso);
        if (classify(row, state.indicator) === state.answer) return;
        // Respect the most recent selection. Never show a party outside the active answer group.
        if (partyChosen) state.answer = '';
        else state.iso = '';
    }
    const set = patch => {
        Object.assign(state, patch);
        alignFilters(!!patch.iso);
        if (!('substance' in patch) && ('answer' in patch || 'indicator' in patch || 'cycle' in patch || 'iso' in patch)) state.substance = '';
        change({ ...state });
        draw();
    };

    function openParty(iso) {
        set({iso});
        const target = root.querySelector(iso ? '.pm-detail h2' : '.pm-list h2');
        target.tabIndex = -1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
    }

    function draw() {
        const detailMap = new Map((data.details || []).filter(d => d.cycle === state.cycle).map(d => [d.iso, d]));
        const absentFields = new Set(INDICATORS.filter(([k]) => ![...detailMap.values()].some(row => row[k]?.trim())).map(([k]) => k));
        const absent = absentFields.has(state.indicator);
        const answers = ANSWERS.map(([k,l]) => [k, k === 'missing' && absent ? 'No data for this question' : l]);
        const answerLabel = Object.fromEntries(answers);
        const label = INDICATORS.find(i => i[0] === state.indicator)[1];
        const all = countries.map(c => ({ c, cls: classify(detailMap.get(c.iso), state.indicator) }));
        const tally = Object.fromEntries(ANSWERS.slice(1).map(a => [a[0], 0]));
        all.forEach(r => tally[r.cls]++);
        const list = all.filter(r => (!state.answer || r.cls === state.answer) && (!state.iso || r.c.iso === state.iso));
        const mapRows = all.filter(r => (state.answer ? r.cls === state.answer : r.cls !== 'unavailable')).map(r => [r.c.iso, 1, answerLabel[r.cls]]);
        const listRows = list.map(r => [r.c.name, answerLabel[r.cls], String(detailMap.get(r.c.iso)?.[state.indicator] ?? ''), r.c.iso]);
        const total = all.length;

        const filters = h('div', 'ps-filters pm-filters',
            field('Reporting cycle', state.cycle, cycleOptions, v => set({ cycle: v })),
            field('Indicator', state.indicator, INDICATORS, v => set({ indicator: v })),
            field('Answer', state.answer, answers, v => set({ answer: v })),
            field('Party in table', state.iso, countryOptions(data, countries.map(c => c.iso),state.iso), v => set({ iso: v })));

        const summary = h('section', 'ps-panel ps-answers',
            h('h2', 'ps-title', question(label)),
            h('p', 'ps-note', `Cycle ${state.cycle} · ${fmt(detailMap.size)} reports from ${fmt(total)} listed parties`),
            absent && h('p', 'ps-note', 'The extract contains no answers to this question for this cycle. Check the original reports before drawing conclusions.'),
            bars(answers.slice(1).map(([k, l]) => [l, tally[k], () => set({answer:state.answer===k ? '' : k})]),
                {active:answerLabel[state.answer], summary:true}),
            !absent && h('p','ps-note','“In progress” groups answers beginning with “Currently”. Blanks include fields missing from the extract.'));

        const mapTitle = state.answer ? answerLabel[state.answer] : 'Parties with a report';
        const left = h('section', 'ps-panel pm-map', h('h2', 'ps-title', mapTitle, ' (', fmt(mapRows.length), ')'),
            mapPanel(data, mapRows, state.iso, iso => openParty(iso === state.iso ? '' : iso)));

        const listPanel = h('section', 'ps-panel pm-list',
            h('div', 'ps-head', h('h2', 'ps-title', `Parties (${fmt(list.length)})`),
                csvButton(`pops-management-${state.indicator}-cycle${state.cycle}.csv`, ['Party', 'Answer', 'Original answer', 'ISO'], listRows)),
            h('p', 'ps-note', question(label), ' · ', answerLabel[state.answer], '. Select a party to check the available responses.'),
            reportTable(['Party', 'Answer', 'Original answer', 'Report'], list.map((r,i) => {
                const button = h('button', 'ps-btn', r.c.name);
                button.onclick = () => openParty(r.c.iso);
                return [button, listRows[i][1], listRows[i][2], source(data, r.c.iso, state.cycle)];
            })));

        root.replaceChildren(h('p', 'ps-lead', 'Select an answer to filter the map and table. Reports on ', explain('POPs'), ', including ', explain('PCB'), ' and ', explain('PFOS'), ', do not establish compliance.'),
            filters, h('div', 'ps-split ps-management', summary, left),
            ...[detailPanel(detailMap, absentFields), listPanel, sitesPanel(detailMap)].filter(Boolean), facilityPanel());
    }

    function detailPanel(detailMap, absentFields) {
        if (!state.iso) return null;
        const row = detailMap.get(state.iso);
        const name = names[state.iso] || state.iso;
        const clear = h('button','ps-btn','Clear party');
        clear.onclick = () => openParty('');
        const title = h('h2', 'ps-title', `${name}, cycle ${state.cycle}`);
        if (!row) return h('section', 'ps-panel pm-detail', h('div','ps-head', title, clear),
            h('p', 'ps-note', 'No report in this snapshot. No answer can be inferred.'));
        const rows = INDICATORS.map(([k, label]) => [label, row[k] || '']);
        const view = INDICATORS.map(([k, label]) => [
            k === state.indicator ? h('strong','',question(label)) : question(label),
            row[k] || (absentFields.has(k) ? 'No data for this question in this cycle' : 'Blank or absent field')
        ]);
        return h('section', 'ps-panel pm-detail',
            h('div', 'ps-head', title, h('div','pm-actions', clear, source(data, state.iso, state.cycle),
                csvButton(`pops-detail-${state.iso}-cycle${state.cycle}.csv`, ['Question', 'Original answer'], rows))),
            table(['Question', 'Response or availability'], view, view.length));
    }

    function sitesPanel(detailMap) {
        if (!SITE_KEYS.includes(state.indicator)) return null;
        const hits = (data.sites || []).filter(s => s.cycle === state.cycle && s.question === state.indicator && (!state.answer || classify(detailMap.get(s.iso), state.indicator)===state.answer) && (!state.iso || s.iso === state.iso));
        const counts = new Map();
        hits.forEach(s => counts.set(s.substance, (counts.get(s.substance) || 0) + 1));
        const subs = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        if (!counts.has(state.substance)) state.substance = '';
        const shown = state.substance ? hits.filter(s => s.substance === state.substance) : hits;
        const rows = shown.map(s => [names[s.iso] || s.iso, s.substance, s.raw, s.years || '']);
        const parties = new Set(shown.map(s=>s.iso)).size;
        return h('section', 'ps-panel pm-sites',
            h('div', 'ps-head', h('h2', 'ps-title', 'Reported substances'),
                csvButton(`pops-substances-${state.indicator}-cycle${state.cycle}.csv`, ['Party', 'Substance', 'Original text', 'Years'], rows)),
            h('p', 'ps-note', 'Bars count mentions in the selected answers, not sites. A missing mention does not establish absence.'),
            hits.length ? field('Substance', state.substance, [['', 'All substances'], ...subs.map(([s, n]) => [s, `${s} (${fmt(n)})`])], v => set({ substance: v })) : null,
            hits.length ? bars(subs.slice(0,12).map(([s,n]) => [s,n,() => set({substance:state.substance === s ? '' : s})]), {active:state.substance}) : null,
            h('p', 'ps-note pm-count', state.substance || 'All substances', ' · ', fmt(shown.length), shown.length === 1 ? ' mention' : ' mentions', ' · ', fmt(parties), parties === 1 ? ' party' : ' parties'),
            shown.length ? reportTable(['Party', 'Substance', 'Original text', 'Years', 'Report'],
                shown.map((s,i) => [...rows[i], source(data, s.iso, state.cycle)])) : null);
    }

    function facilityPanel() {
        const hits = facilities.filter(f => state.fyear === 'all' || String(f.year) === state.fyear);
        const rows = hits.map(f => [names[f.iso] || f.iso, f.year, f.kind, f.id, [f.ops, f.description, f.capacity].filter(Boolean).join(' | ')]);
        const parties = new Set(hits.map(f => f.iso)).size;
        return h('section', 'ps-panel pm-facilities',
            h('div', 'ps-head', h('h2', 'ps-title', 'Treatment facilities mentioned in Basel reports'),
                csvButton(`pops-facility-keywords-${state.fyear}.csv`, ['Party', 'Year', 'Kind', 'Facility', 'Keyword context'], rows)),
            h('p', 'ps-note', 'Only the Basel year filters these records. Keyword matches can include negative statements or references to printed circuit boards. Check the original description before interpreting ', explain('PCB'), '.'),
            field('Basel year', state.fyear, yearOptions(years,state.fyear,'all'), v => set({ fyear: v })),
            h('p', 'ps-note pm-count', fmt(hits.length), hits.length === 1 ? ' matching record' : ' matching records', ' · ', fmt(parties), parties === 1 ? ' party' : ' parties'),
            h('p', 'ps-note', 'One facility may appear more than once. Table headings and reported operation codes can differ. Capacity entries cannot establish actual treatment or capacity dedicated to POPs. ',
                link('Basel Annex IV ↗', 'https://www.basel.int/Portals/4/download.aspx?e=UNEP-CHW-IMPL-CONVTEXT-2023.English.pdf#page=45')),
            reportTable(['Party and year', 'Source table and row ID', 'Reported operations', 'Original description', 'Capacity field'],
                hits.map(f => [
                    [h('div','', names[f.iso] || f.iso, ' · ', f.year), baselSource(data, f.iso, f.year)],
                    [h('div','', 'Table ', f.id[1], ' · ', f.kind), explain(f.id, 'Basel data extract. The identifier combines the source table, reporting year and row in the extract. It does not identify a unique facility.')], h('span', 'pm-operations', operations(f.ops)), f.description, f.capacity
                ])));
    }

    const initial = state.iso;
    alignFilters(false);
    if (initial !== state.iso) change({...state});
    draw();
}
