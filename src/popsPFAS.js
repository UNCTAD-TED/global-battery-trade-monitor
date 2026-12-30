import { explain } from './readingAid.js';
import { h, link, fmt } from './reportTools.js';
import { field, kpis, bars, unitB, amount, reportTable, csvButton, source, baselSource, mapPanel, countryOptions, linkedIso, linkedYear, yearOptions, cycleOptions } from './popsTools.js';

const SUBS = ['PFOS', 'PFOA', 'PFHxS'];
const PURPOSES = [['', 'All purposes'], ['use', 'For use'], ['final', 'For final disposal'], ['disposal', 'Disposal activity']];
const pick = (v, ok, fallback) => ok.includes(v) ? v : fallback;
const uniq = a => [...new Set(a)];

function matchPurpose(r, p) {
    if (p === 'use') return r.purpose === 'for use';
    if (p === 'final') return r.purpose === 'for final disposal';
    if (p === 'disposal') return r.activity === 'DISPOSAL';
    return true;
}

export function mountPopsPFAS(root, data, params, change) {
    const all = (data.E || []).filter(r => SUBS.includes(r.substance) && r.activity !== 'PRODUCTION');
    const cycles = cycleOptions.map(c => c[0]);
    const s = {
        cycle: pick(params.get('cycle'), cycles, '6'),
        year: linkedYear(params.get('year')),
        substance: pick(params.get('substance'), SUBS, ''),
        iso: linkedIso(params.get('iso')),
        purpose: pick(params.get('purpose'), PURPOSES.map(p => p[0]), '')
    };
    const set = patch => { Object.assign(s, patch); change({ ...s }); draw(); };

    const sample = data.pfasBasel.find(r => r.year === '2024' && r.exporter === 'NZL' && r.importer === 'AUS' && r.substance === 'PFOA');
    const name = iso => data.names[iso] || iso;
    const route = r => name(r.exporter) + ' to ' + name(r.importer);
    const fixed = () => h('p', 'pf-fixed', 'Cycle 6 · Fixed comparison');

    function draw() {
        const inCycle = all.filter(r => r.cycle === s.cycle);
        const years = uniq(inCycle.map(r => r.year).filter(Boolean)).sort().reverse();
        const base = inCycle.filter(r => (!s.year || r.year === s.year) && (!s.substance || r.substance === s.substance) && matchPurpose(r, s.purpose));
        const rows = base.filter(r => !s.iso || r.iso === s.iso);

        const counts = new Map();
        base.forEach(r => counts.set(r.iso, (counts.get(r.iso) || 0) + 1));
        const parties = uniq(rows.map(r => r.iso)).length;
        const bySub = SUBS.map(x => [x, inCycle.filter(r => r.substance === x && (!s.year || s.year===r.year) && (!s.iso || s.iso===r.iso) && matchPurpose(r,s.purpose)).length, () => set({ substance: s.substance===x ? '' : x })]);
        const byAct = ['EXPORT', 'IMPORT', 'DISPOSAL'].map(a => [a[0] + a.slice(1).toLowerCase(), rows.filter(r => r.activity === a).length]);

        const applied = sample && s.cycle === '6' && rows.length === 1 && rows[0].source_id === sample.sc_id;
        root.replaceChildren(
            h('p', 'ps-lead', 'Stockholm Part B covers trade and disposal for three ', explain('PFAS'), ' groups here. Quantities may include mixtures and related compounds. Production is excluded.'),
            h('div', 'ps-filters',
                field('Reporting cycle', s.cycle, cycleOptions, v => set({ cycle: v, year: '', iso: '' })),
                field('Data year', s.year, yearOptions(years,s.year), v => set({ year: v })),
                field('Substance', s.substance, [['', 'All three'], ...SUBS.map(x => [x, x])], v => set({ substance: v })),
                field('Party', s.iso, countryOptions(data, data.countries.map(r => r.iso),s.iso), v => set({ iso: v })),
                field('Purpose', s.purpose, PURPOSES, v => set({ purpose: v }))),
            kpis([
                [rows.length, 'Records'],
                [parties, 'Reporting parties'],
                [rows.filter(r => r.annual).length, 'Annual records', 'Single year, positive amount'],
                [rows.filter(r => r.bilateral).length, 'Bilateral records', 'Single foreign partner']
            ]),
            h('div', 'ps-split',
                h('section', 'ps-panel', h('h2', 'ps-title', 'Records by reporting party'), mapPanel(data, [...counts], s.iso, iso => set({ iso: iso === s.iso ? '' : iso }))),
                h('section', 'ps-panel pf-groups', h('h2', 'ps-title', 'Records across all three groups'), bars(bySub,{
                    active:s.substance,
                    describe:(label,control)=>explain(label,undefined,{control,preferAbove:true})
                }),
                    h('p','ps-note','Chemical names · ',explain('PFOS'),' · ',explain('PFOA'),' · ',explain('PFHxS')),
                    h('h2', 'ps-title', 'Selected records by activity'), bars(byAct))),
            records(rows, applied),
            example(applied),
            baselPilot(),
            trade()
        );
    }

    function example(applied) {
        if (!sample) return null;
        const exports = sample.evidence.filter(r => r.iso === sample.exporter && r.activity === 'EXPORT');
        const named = exports.filter(r => r.tags.includes(sample.substance));
        const generic = exports.filter(r => r.tags.length === 1 && r.tags[0] === 'PFAS');
        const waste = rows => fmt(rows.reduce((v, r) => v + Number(r.amount_text), 0)) + ' t';
        const inspect = h('button', 'ps-btn', 'Filter to this export');
        inspect.onclick = () => {
            set({cycle:'6', year:sample.year, iso:sample.exporter, substance:sample.substance, purpose:'final'});
            const target = root.querySelector('.pf-records .ps-title');
            target.tabIndex = -1;
            target.focus({preventScroll:true});
            target.scrollIntoView({block:'start'});
        };
        return h('section', 'ps-panel pf-example',
            h('p', 'pf-fixed', 'Cycle 6 · Fixed example'),
            h('div', 'ps-head', h('h2', 'ps-title', 'New Zealand to Australia, 2024'),
                applied ? h('strong', '', 'Export selected') : inspect),
            h('p', 'ps-note', 'Similar weights do not establish a common shipment or the mass of pure PFOA. Australia’s import records appear separately below.'),
            h('div', 'pf-columns',
                h('div', '',
                    h('h3', '', 'Stockholm · Export for final disposal'),
                    h('p', '', h('strong', '', amount(sample.amount_text, 'kg')), ' (', fmt(Number(sample.amount_text) / 1000), ' t)'),
                    h('p', '', explain(sample.substance), ', its salts and related compounds'),
                    source(data, sample.exporter, '6')),
                h('div', '',
                    h('h3', '', 'Basel · Waste exported by New Zealand'),
                    h('dl', '',
                        h('dt', '', 'Entries naming PFOA (', named.length, ')'), h('dd', '', waste(named)),
                        h('dt', '', 'Entries naming only ', explain('PFAS'), ' (', generic.length, ')'), h('dd', '', waste(generic)),
                        h('dt', '', 'Waste in these entries'), h('dd', '', waste(exports))),
                    baselSource(data, sample.exporter, sample.year))));
    }

    function records(rows, applied) {
        const heads = ['Cycle', 'Party', 'Year', 'Period', 'Substance', 'Activity', 'Purpose', 'Partner', 'Amount as reported', 'Annual', 'Bilateral', 'Original name', 'Question', 'Unit', 'Source URL'];
        const raw = rows.map(r => [r.cycle, r.name || r.iso, r.year, r.period, r.substance, r.activity, r.purpose, r.partner || r.reported_partner, r.amount_text, r.annual ? 'yes' : 'no', r.bilateral ? 'yes' : 'no', r.raw_chemical, r.question, unitB(r), data.byParty.get(r.iso)?.['url'+r.cycle]]);
        return h('section', 'ps-panel pf-records',
            h('div', 'ps-head', h('h2', 'ps-title', applied ? 'Reported records · New Zealand export selected' : 'Reported records'), csvButton('pfas-part-b-records.csv', heads, raw)),
            !rows.length && s.iso && h('p', 'ps-note', name(s.iso), ' · Cycle ', s.cycle, ' · ',
                data.byParty.get(s.iso)?.['c'+s.cycle] ? 'A submission date is on file. No trade or disposal rows match these filters. ' :
                    'No submission date is on file for this party and cycle. ',
                'Production is excluded. No match does not establish zero activity. ', source(data,s.iso,s.cycle)),
            reportTable(['Party', 'Year or period', 'Substance', 'Activity', 'Partner', 'Reported amount', 'Report'], rows.map(r => [
                name(r.iso), r.year || r.period.replaceAll('|', ', '), r.substance,
                [r.activity[0] + r.activity.slice(1).toLowerCase(), r.purpose].filter(Boolean).join(' '),
                name(r.partner) || r.reported_partner, amount(r.amount_text, unitB(r)), source(data, r.iso, r.cycle)
            ]), 6, [5]));
    }

    function baselPilot() {
        const heads = ['Year', 'Substance', 'Exporter', 'Importer', 'Stockholm id', 'Stockholm (kg)', 'Basel id', 'Basel activity', 'Basel year', 'Basel waste (t)', 'Basel tags', 'Match type', 'Description'];
        const kind = (r, e) => (e.tags || []).includes(r.substance) ? `Same family named (${r.substance})` : e.tags.some(t=>t!=='PFAS') ? 'Other term ('+e.tags.join(', ')+')' : 'Generic PFAS only';
        const raw = [];
        const view = [];
        for (const r of data.pfasBasel || []) {
            const ev = r.evidence || [];
            ev.forEach(e => raw.push([r.year, r.substance, r.exporter, r.importer, r.sc_id, r.amount_text, e.id, e.activity, e.year, e.amount_text, (e.tags || []).join('; '), kind(r, e), e.description]));
            if (!ev.length) raw.push([r.year, r.substance, r.exporter, r.importer, r.sc_id, r.amount_text, '', '', '', '', '', 'No Basel row', '']);
            view.push([r.year, route(r),
                [h('div', '', r.substance, ' · ', amount(r.amount_text, 'kg')), source(data, r.exporter, '6')],
                ev.length ? ev.map(e => h('div', 'pf-entry',
                    h('div', '', h('strong', '', name(e.iso), e.activity === 'EXPORT' ? ' export' : ' import', ' · ', e.year, ' · ', amount(e.amount_text, 't')), ' ', baselSource(data, e.iso, e.year)),
                    h('div', '', kind(r, e)), e.description)) : 'No candidate']);
        }
        const candidates = raw.filter(row => row[6]).length;
        return h('section', 'ps-panel pf-basel', fixed(),
            h('div', 'ps-head', h('h2', 'ps-title', `Final disposal · ${view.length} Stockholm exports compared with Basel`), csvButton('pfas-basel-pilot.csv', heads, raw)),
            h('p', 'ps-note', 'Basel weights cover waste, including contaminated materials or foam. A generic PFAS description cannot confirm the substance.'),
            h('p', 'ps-note', `The CSV lists ${candidates} possible Basel records and ${raw.length - candidates} export without a candidate. Do not add repeated Stockholm quantities.`),
            reportTable(['Year', 'Route', 'Stockholm export', 'Possible Basel records'], view, 7));
    }

    function customs(value, url, reporter) {
        const entries = value ? value.split(' | ').map(item => {
            const [code, ...rest] = item.split(' ');
            return h('div', '', 'HS ', code, ' · ', amount(rest.join(' '), 'kg'));
        }) : h('div', 'ps-muted', 'No candidate');
        return [entries, link(reporter + ' query ↗', url || '', 'ps-source')];
    }

    function trade() {
        const heads = ['Year', 'Exporter', 'Importer', 'Stockholm id', 'Stockholm (kg)', 'Comtrade importer kg', 'Comtrade exporter kg', 'Direct check', 'Reverse check'];
        const d = data.pfosTrade || [];
        const raw = d.map(r => [r.year, r.exporter, r.importer, r.sc_id, r.sc_value, r.ct_import, r.ct_export, r.url, r.mirrorUrl]);
        const view = d.map(r => [r.year, route(r),
            [h('div', '', amount(r.sc_value, 'kg')), source(data, r.importer, '6')],
            customs(r.ct_import, r.url, 'Importer'), customs(r.ct_export, r.mirrorUrl, 'Exporter')]);
        const candidates = d.filter(r => r.ct_import);
        const missing = candidates.filter(r => r.ct_import.includes('weight missing'));
        return h('section', 'ps-panel pf-trade', fixed(),
            h('div', 'ps-head', h('h2', 'ps-title', 'For use · PFOS imports compared with UN Comtrade'), csvButton('pfos-comtrade-pilot.csv', heads, raw)),
            h('p', 'ps-note', `Of ${d.length} Stockholm imports, ${candidates.length - missing.length} have possible matches with net weights in UN Comtrade importer data. For ${missing.length} more, the importer data lack weights. The other ${d.length - candidates.length} have no candidate. No exporter matches were found.`),
            h('p', 'ps-note', explain('PFOS'), ' · UN Comtrade shows net weight for Harmonized System (HS) codes 290431–290436 and 382487 (2022 edition). Mixtures limit comparability. Queries cover multiple economies and both trade directions. They cannot verify individual shipments.'),
            reportTable(['Year', 'Route', 'Stockholm import', 'Comtrade · importer', 'Comtrade · exporter'], view, 12));
    }

    draw();
}
