import { DataLoader } from './dataLoader.js';

export const YEARS = [2022, 2023, 2024];

// Signed tonnes at the precision of the source extracts. Missing operands have no difference.
export const difference = (a,b) => Number.isFinite(a) && Number.isFinite(b) ? Number((a-b).toFixed(6)) : null;

// A full outer join on year and direction. Never use the map's reconciled
// weight or fill a missing side with the partner's observation.
export async function loadComparison() {
    const [basel, ...flows] = await Promise.all([
        fetch('data/basel-a1160.json').then(response => {
            if (!response.ok) throw new Error('A1160 data unavailable');
            return response.json();
        }),
        ...YEARS.map(year => DataLoader.loadFlows('SPENT_11', year).catch(() => [])),
    ]);
    const pairs = new Map();
    function row(year, e, i) {
        const id = [year, e, i].join('-');
        if (!pairs.has(id)) pairs.set(id, { year, e, i, bx: null, bm: null, cx: null, cm: null,
            est: null, flags: [], xUrl: basel.reports[year + '-' + e], mUrl: basel.reports[year + '-' + i] });
        return pairs.get(id);
    }
    for (const [index, year] of YEARS.entries()) {
        const entries = basel.rows.filter(r => r.year === year);
        const trade = flows[index].filter(d => d.src !== 'e' && (d.xw > 0 || d.mw > 0));
        // Never create one-sided routes from a failed annual extract.
        if (!entries.length || !trade.length) continue;
        for (const { e, i, bx, bm, flags } of entries) {
            const r = row(year, e, i);
            r.flags = flags;
            if (bx > 0) r.bx = bx;
            if (bm > 0) r.bm = bm;
        }
        for (const d of trade) {
            const r = row(year, d.e, d.i);
            if (d.xw > 0) r.cx = d.xw;
            if (d.mw > 0) r.cm = d.mw;
            if (d.wb === 'comtrade_estimate' && ((d.src === 'x' && r.cx) || (d.src === 'm' && r.cm))) r.est = d.src;
        }
    }
    if (!pairs.size) throw new Error('No complete comparison years');
    return { rows: [...pairs.values()], extracted: basel.extracted, extraNames: basel.extraNames };
}
