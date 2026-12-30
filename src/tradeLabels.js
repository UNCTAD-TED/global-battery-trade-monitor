import { STATE, METRIC_FORMAT } from './config.js';
import { DataLoader } from './dataLoader.js';
import coverage from './summaryCoverage.json';

// HS 2012 introduced lithium-ion as a separate code. HS 2022 split spent batteries.
export function noProductSplit(iso, year = STATE.year, product = STATE.product) {
    const hs = STATE.meta.hs_version?.[iso]?.[year];
    return product === 'BAT_LIION' ? /^H[0-3]$/.test(hs)
        : /^SPENT_1[12349]$/.test(product) && /^H[0-5]$/.test(hs);
}

// Sparse annotations derived from the two reporting sides of the bundled annual files.
// A zero stored for an absent weight must stay distinct from a measured or rounded zero.
export function tradeCoverage(row, side, iso, year = STATE.year, product = STATE.product) {
    const source = row?.[side+'s'];
    if (!source || source === 'none') return { status: 'no_data', value: null, weight: null };
    if (source === 'own' && noProductSplit(iso, year, product))
        return { status: 'no_hs_split', value: null, weight: null };
    const flags = coverage[product + year]?.[iso + side] || '';
    const value = row[side], raw = row[side+'w'];
    const partial = flags.includes('p');
    const missing = raw == null || (raw === 0 && value > 0 && flags !== 'z');
    const status = flags === 'n' ? 'no_product_entry' : missing ? 'weight_unavailable'
        : partial ? 'partial_weight' : flags === 'z' ? 'zero_at_source_precision' : 'available';
    return { status, value, weight: missing ? null : raw, partial,
        // The generator emits the share only if positive, then rounds to three decimals.
        estimated: flags.includes('e') || row[side+'est'] != null,
        namedGap: flags.includes('g') };
}

// Raw partner reports stay separate from the value selected for the map.
// In particular, a flow omitted from a submitted annual return is not a reported zero.
export function reportedFigure(d, key, year = STATE.year, product = STATE.product) {
    const side = key[0];
    const weight = key[1] === 'w';
    if (d[key] != null) return METRIC_FORMAT[weight ? 'weight' : 'value'].fmt(d[key]);
    if (d[side + (weight ? 'v' : 'w')] != null) return weight ? 'no weight' : 'no value';
    const iso = side === 'x' ? d.e : d.i;
    if (!DataLoader.reported(iso, year, side.toUpperCase())) return 'no annual data';
    return noProductSplit(iso, year, product) ? 'no HS split' : 'no record';
}

export function estimateNotice() {
    if (STATE.basis !== 'estimated') return '';
    const text = DataLoader.estActive()
        ? 'Experimental estimates are marked separately. They are not official statistics.'
        : `No experimental ${STATE.metric} estimates are available. Figures are as reported.`;
    return `<p class="trade-basis">${text}</p>`;
}

