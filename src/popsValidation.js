// Row counts come from the independently tabulated party/cycle totals in
// pops-parties.json. Missing quantity rows must not become apparent zeroes.
const required = {
    parties: {countries:'iso name c1 c2 c3 c4 c5 c6', details:'iso cycle annual raw bilateral production c15_rows c16_rows c17_rows', legacy:'iso year url submitted'},
    chemicals: {E:'iso cycle year substance activity amount_text purpose annual bilateral'},
    pcb: {C:'iso cycle year activity amount_text matrix annual', pcbMatches:'cycle year exporter importer sc_id evidence'},
    pfas: {pfasBasel:'year substance exporter importer sc_id evidence', pfosTrade:'year exporter importer sc_id sc_value'},
    management: {sites:'iso cycle question substance raw', facilities:'iso year id kind description'},
    circular: {circular:'id iso year activity description amount_text tags streams'}
};

export function validateBundle(name,tables) {
    for (const [key,columns] of Object.entries(required[name])) {
        const fields=tables[key]?.[0];
        if (!Array.isArray(fields) || fields.length!==new Set(fields).size ||
            columns.split(' ').some(col=>!fields.includes(col))) throw new Error('Missing POPs columns in '+key);
    }
}

export function validateQuantities({countries,details,E,C}) {
    const records = new Map();
    const roster = new Set(countries.map(r=>r.iso));
    if (roster.size!==countries.length) throw new Error('Duplicate POPs party');
    for (const party of countries) for (const cycle of ['3','4','5','6']) {
        if (party['c'+cycle]) records.set(party.iso+cycle, {raw:0,annual:0,bilateral:0,production:0,c15_rows:0,c16_rows:0,c17_rows:0});
    }
    for (const r of E || []) {
        const counts=records.get(r.iso+r.cycle);
        if (!counts || typeof r.annual!=='boolean' || typeof r.bilateral!=='boolean') throw new Error('Invalid Part B row');
        if (r.activity==='PRODUCTION') counts.production++;
        else {
            counts.raw++;
            if (r.annual) counts.annual++;
            if (r.bilateral) counts.bilateral++;
        }
    }
    const partC={Destruction:'c15_rows',Import:'c16_rows',Export:'c17_rows'};
    for (const r of C || []) {
        const counts=records.get(r.iso+r.cycle);
        if (!counts || typeof r.annual!=='boolean' || !Object.hasOwn(partC,r.activity)) throw new Error('Invalid Part C row');
        if (r.annual) counts[partC[r.activity]]++;
    }
    const keys=[...(E?['raw','annual','production','bilateral']:[]),...(C?Object.values(partC):[])];
    for (const row of details) {
        const k=row.iso+row.cycle;
        const counts=records.get(k);
        if (!counts || keys.some(field=>String(counts[field])!==String(row[field]))) throw new Error('Inconsistent POPs totals for '+k);
        records.delete(k);
    }
    if (records.size) throw new Error('Missing POPs reports');
}
