import { recovery, disposal } from './baselOperations.js';
import { baselEntry, explain } from './readingAid.js';
import { h, link, fmt } from './reportTools.js';
import { field, kpis, bars, reportTable, amount, csvButton, unitB, source, baselSource, countryOptions, linkedIso, linkedYear, yearOptions, mapPanel } from './popsTools.js';

const STREAMS = ['Batteries', 'Electronics', 'Automotive', 'Plastics', 'Other'];
const TAGS = ['POPs', 'PBDE', 'HBCD', 'PFOS', 'PFOA', 'PFHxS', 'PFAS'];
const GENERIC = new Set(['POPs', 'PFAS']);
const BFR = ['tetra/pentaBDE', 'hexa/heptaBDE', 'decaBDE', 'HBCD'];
const CASE_IDS = new Set(['T5_2024:8291', 'T5_2024:8292', 'T5_2024:8293']);
const KEYS = ['stream', 'tag', 'iso', 'year', 'partner', 'byear', 'biso'];

const CASE = { stream:'Batteries', iso:'ESP', year:'2024', partner:'GBR', tag:'' };
const TERM_NAMES = { PBDE:'Polybrominated diphenyl ethers', HBCD:'Hexabromocyclododecane' };
const term = value => explain(value, TERM_NAMES[value]);
const entryLink = r => link(r.id, '#reports=records&year=2024&tag=all&iso=ESP&partner=GBR&id=' + encodeURIComponent(r.id));
const activity = r => r.activity[0] + r.activity.slice(1).toLowerCase();
const yCode = code => code === 'Y31' ? explain(code, 'Basel Convention, Annex I. Lead and lead compounds.') : code;

// The source screen matched the trailing “e waste” of “rinse waste”.
// Correct only that derived label and keep the original records and weights.
function checkStream(row) {
    if (!row.streams.includes('Electronics') || !/\brinse waste\b/i.test(row.description) ||
        /\b(?:WEEE|EEE|FPD)\b|circuit board|electronic|\be[- ]?waste|électronique|electrónic/i.test(row.description)) return row;
    const other = row.streams.filter(s => s !== 'Electronics');
    return {...row, streams: other.length ? other : ['Other']};
}

const wording = r => {
    const t = r.tags || [];
    const kind = !t.length ? 'No POP term' : t.every(x => GENERIC.has(x)) ? 'Generic term' : 'Named term';
    return r.uncertain ? kind + ', possible wording' : kind;
};

const btn = (text, onclick) => {
    const b = h('button', 'ps-btn', text);
    b.type = 'button';
    b.onclick = onclick;
    return b;
};

export function mountPopsCircular(root, data, params, change) {
    const all = Array.isArray(data.circular) ? data.circular.map(checkStream) : [];
    const years = [...new Set(all.map(r => r.year).filter(Boolean))].sort().reverse();
    const pick = (key, ok, def) => { const v = params.get(key); return v != null && ok(v) ? v : def; };
    const st = {
        stream: pick('stream', v => STREAMS.includes(v), ''),
        tag: pick('tag', v => TAGS.includes(v) || v === 'any' || v === 'none', ''),
        iso: linkedIso(params.get('iso')),
        year: pick('year', v => v === 'all' || linkedYear(v), years.includes('2024') ? '2024' : 'all'),
        partner: linkedIso(params.get('partner')),
        byear: pick('byear', v => /^\d{4}$/.test(v), ''),
        biso: linkedIso(params.get('biso'))
    };

    const set = patch => {
        Object.assign(st, patch);
        change(Object.fromEntries(KEYS.map(k => [k, st[k] && !(k === 'year' && st.year === (years.includes('2024') ? '2024' : 'all')) ? st[k] : ''])));
        draw();
    };

    const matches = (r, skip='') =>
        (skip==="stream" || !st.stream || r.streams.includes(st.stream)) &&
        (skip==="iso" || !st.iso || r.iso === st.iso) &&
        (!st.partner || r.partner === st.partner) &&
        (st.year === 'all' || r.year === st.year) &&
        (skip==="tag" || !st.tag || (st.tag === 'none' ? !r.tags.length : st.tag === 'any' ? r.tags.length : r.tags.includes(st.tag)));

    const name = iso => data.names[iso] || iso;
    const spain = all.filter(r => CASE_IDS.has(r.id) && r.iso === 'ESP' && r.activity === 'IMPORT' &&
        r.partner === 'GBR' && r.year === '2024' && r.streams.includes('Batteries'));

    function showCase() {
        set(CASE);
        const title = root.querySelector('.pc-case h2');
        title.tabIndex = -1;
        title.focus({preventScroll:true});
        title.scrollIntoView({block:'start'});
    }

    function flows(rows, applied) {
        const headers = ['ID', 'Year', 'Reporter', 'Activity', 'Partner', 'Waste (t)', 'Code', 'National code', 'Description', 'Operations', 'Streams', 'POP terms', 'Wording', 'Y code'];
        const raw = rows.map(r => [r.id, r.year, r.iso, r.activity, r.partner || r.rawPartner, r.amount_text, r.code, r.national, r.description, r.ops, r.streams.join('; '), r.tags.join('; '), wording(r), r.y]);
        const cells = rows.map(r => {
            if (applied) return [entryLink(r), amount(r.amount_text, 't'), r.description];
            const route = r.activity === 'IMPORT' ? 'Import from ' : 'Export to ';
            return [
                [h('strong', '', name(r.iso), ' · ', r.year), h('div','',route, name(r.partner) || r.rawPartner), baselSource(data, r.iso, r.year)],
                amount(r.amount_text, 't'),
                [h('div','',r.description), h('div', 'pc-streams',r.streams.join(', '))],
                [h('div','pc-terms',r.tags.map(term)), wording(r)],
                [CASE_IDS.has(r.id) ? entryLink(r) : r.id,
                    r.code && h('div','', 'Basel · ', baselEntry(r.code)),
                    r.y && h('div','', 'Y code · ', yCode(r.y)),
                    r.national && h('div','', 'National · ', r.national),
                    r.ops && h('div','pc-terms',r.ops.split('|').map(code=>explain(code,recovery[code]?.[1] || disposal[code])))]
            ];
        });
        return [raw, headers, cells];
    }

    function bfrSection() {
        
        const base = (data.E || []).filter(r => r.cycle === '6' && r.annual && BFR.includes(r.substance));
        const byears = [...new Set(base.map(r => r.year).filter(Boolean))].sort().reverse();
        const rows = base.filter(r=>(!st.byear || r.year === st.byear) && (!st.biso || r.iso === st.biso));
        const head = ['Substance', 'Year', 'Party', 'Activity', 'Purpose', 'Partner', 'Amount as reported'];
        const raw = rows.map(r => [r.substance, r.year, r.iso, r.activity, r.purpose, r.partner || r.reported_partner, r.amount_text + ' ' + unitB(r)]);
        const trade = rows.filter(r => r.activity !== 'DISPOSAL').length;
        const parties = new Set(rows.map(r => r.iso)).size;
        const portugal = rows.filter(r => r.iso === 'PRT' && r.year === '2025' && r.activity === 'DISPOSAL');
        return h('section', 'ps-panel pc-bfr',
            h('div', 'ps-head', h('h2', 'ps-title', 'Brominated flame retardants in Stockholm reports'),
                csvButton('stockholm-cycle6-brominated.csv', head, raw)),
            h('p', 'ps-note', 'Cycle 6 · These annual records use their own filters. The bars count records for each substance group.'),
            h('div', 'ps-filters',
                field('Year', st.byear, yearOptions(byears,st.byear), v=>set({byear:v})),
                field('Party', st.biso, countryOptions(data, base.map(r => r.iso),st.biso), v=>set({biso:v}))),
            h('p', 'pc-count', fmt(rows.length), rows.length === 1 ? ' record · ' : ' records · ', fmt(parties),
                parties === 1 ? ' party · ' : ' parties · ', fmt(trade), trade === 1 ? ' trade record for use (kg) · ' : ' trade records for use (kg) · ', fmt(rows.length - trade), ' disposal records (t)'),
            bars(BFR.map(s => [s, rows.filter(r => r.substance === s).length])),
            portugal.length > 1 && new Set(portugal.map(r=>r.amount_text)).size === 1 &&
                h('p','ps-note', 'Portugal reports ', amount(portugal[0].amount_text, 't'), ' for each of ', portugal.length, ' groups in 2025. The quantities may overlap. Do not add them.'),
            reportTable(['Substance','Year','Reporting party','Activity','Partner','Reported amount','Report'], rows.map(r => [
                explain(r.substance, r.raw_chemical.trim()), r.year, name(r.iso), [activity(r), r.purpose].filter(Boolean).join(' '),
                name(r.partner) || r.reported_partner, amount(r.amount_text, unitB(r)), source(data, r.iso, '6')
            ]), 12, [5]),
            h('p', 'ps-note', link('Map decaBDE reporting coverage', '#reports=pops&cycle=6&substance=decaBDE&show=annual')));
    }

    function batteryCase(applied) {
        return h('section', 'ps-panel pc-case',
            h('div', 'ps-head', h('h2', 'ps-title', 'Battery case · Spain’s imports from the United Kingdom, 2024'),
                applied ? h('strong', '', 'Showing the case') : btn('Show the case', showCase)),
            h('p', 'ps-note', 'Spain reported possible POPs in plastic battery casings. Weights cover the entire waste entries.'),
            applied && h('div', 'pc-terms',
                baselEntry('A1160'), yCode('Y31'),
                explain('160601*', 'National code as reported. Entry 16 06 01* in the European List of Waste covers lead batteries.'),
                explain('R4', recovery.R4[1]), baselSource(data, 'ESP', '2024'),
                link('European List of Waste ↗', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL%3A2001%3A349%3AFULL#page=31')));
    }

    function draw() {
        const rows = all.filter(r=>matches(r));
        const applied = Object.entries(CASE).every(([key,value])=>st[key] === value) &&
            spain.length === CASE_IDS.size && rows.length === spain.length && spain.every(r=>rows.includes(r));
        const [raw, headers, cells] = flows(rows, applied);
        const named = rows.filter(r => r.tags.some(t => !GENERIC.has(t))).length;
        const tagged = rows.filter(r => r.tags.length).length;
        const countries = new Set(rows.map(r => r.iso));
        const count = new Map();
        all.filter(r=>matches(r,'iso')).forEach(r => count.set(r.iso, (count.get(r.iso) || 0) + 1));

        const records = h('section', 'ps-panel pc-rows' + (applied ? ' pc-selected' : ''),
            h('div', 'ps-head', h('h2', 'ps-title', applied ? `Original rows (${rows.length})` : 'Original rows'),
                csvButton('basel-circular-screened.csv', headers, raw)),
            applied ? h('p', 'ps-note', 'Open a row ID for details. The first two entries share a description but have different weights.')
                : h('p','ps-note', 'Weights cover whole waste entries. The codes and descriptions are reported text.'),
            rows.some(r=>!r.tags.length) && h('p', 'ps-note', 'Rows without a term provide context only. Some plastic entries include code 16 01 19 for automotive plastics. ',
                link('European List of Waste ↗','https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL%3A2001%3A349%3AFULL#page=31')),
            !applied && st.partner && h('p', 'ps-note', 'Partner · ', name(st.partner), ' ', btn('Clear partner', () => set({partner:''}))),
            reportTable(applied ? ['Row ID','Waste weight','Original description'] :
                ['Reporter and year','Waste weight','Description and streams','Terms and wording','Row ID and codes'], cells, 10, [1]));
        root.replaceChildren(
            h('p', 'ps-lead', 'This selection of Basel records uses keywords or waste codes. A reference to ', explain('POPs'), ' cannot confirm their presence or quantity.'),
            h('div', 'ps-filters',
                field('Stream', st.stream, [['', 'All streams'], ...STREAMS.map(s => [s, s])], v => set({ stream: v })),
                field('Term', st.tag, [['', 'All rows'], ['any', 'Any POP term'], ['none', 'No POP term'], ...TAGS.map(t => [t, t])], v => set({ tag: v })),
                field('Reporter', st.iso, countryOptions(data, all.map(r => r.iso),st.iso), v => set({ iso: v })),
                field('Partner', st.partner, countryOptions(data, all.map(r => r.partner),st.partner), v => set({ partner: v })),
                field('Data year', st.year, yearOptions(years,st.year,'all'), v => set({ year: v })),
                btn('Reset filters', () => set({ year:'2024', iso:'', partner:'', stream:'', tag:'' }))),
            kpis([
                [rows.length, 'Selected Basel records', st.year === 'all' ? '2001 and 2021–2025' : st.year === '2025' ? '2025 · partial' : st.year],
                [countries.size, 'Reporting parties'],
                [tagged, 'With a search term', `${named} specific · ${tagged-named} generic only`],
                [rows.filter(r => r.uncertain).length, 'Uncertainty flagged', 'English phrases such as “may contain”']
            ]),
            ...(!rows.length ? [h('p','ps-note','No matching rows in this screened subset. This does not establish zero activity.')] : []),
            ...(spain.length === CASE_IDS.size ? [batteryCase(applied)] : []),
            ...(applied ? [records] : []),
            h('div', 'ps-split pc-charts',
                h('section', 'ps-panel', h('h2', 'ps-title', 'Rows by waste stream'),
                    h('p', 'ps-note', 'Each chart shows all choices for its own filter. One row can appear in several bars.'),
                    bars(STREAMS.map(s => [s, all.filter(r => matches(r,'stream') && r.streams.includes(s)).length,
                        () => set({stream:st.stream === s ? '' : s})]), {active:st.stream}),
                    h('h2', 'ps-title', 'Rows by search term'),
                    h('p','ps-note','The POPs bar counts generic references to persistent organic pollutants. Each row may also name substances or groups.'),
                    bars([...TAGS.map(t => [t, all.filter(r => matches(r,'tag') && r.tags.includes(t)).length,
                        () => set({tag:st.tag === t ? '' : t})]),
                        ['No term', all.filter(r => matches(r,'tag') && !r.tags.length).length,
                            () => set({tag:st.tag === 'none' ? '' : 'none'})]], {active:st.tag === 'none' ? 'No term' : st.tag})),
                h('section', 'ps-panel', h('h2', 'ps-title', 'Records by reporter'),
                    mapPanel(data, [...count], st.iso, iso => set({ iso:st.iso === iso ? '' : iso })))),
            ...(!applied ? [records] : []),
            bfrSection());
    }

    draw();
}
