// Keep the larger evidence file off the home page, coverage matrix and recovery map.
const cache = new Map();
function loadFile(name) {
    if (!cache.has(name)) {
        // Coverage revalidates so a stale or erroneous browser-cached response cannot persist.
        const promise = fetch('data/basel-' + name + '.json', name === 'coverage' ? { cache: 'no-cache' } : undefined).then(async response => {
            if (!response.ok) throw new Error('Could not load ' + name);
            const data = await response.json();
            if (!data || typeof data.extracted !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.extracted) || !(data.countries || data.rows || data.entries || data.totals || data.fieldsByText)?.length) {
                throw new Error('Incomplete Basel data');
            }
            return data;
        }).catch(err => { cache.delete(name); throw err; });
        cache.set(name, promise);
    }
    return cache.get(name);
}

function unpack(fields, values) {
    if (fields.length !== values.length) throw new Error('Unexpected Basel data columns');
    const obj = {};
    fields.forEach((key, i) => { obj[key] = values[i]; });
    return obj;
}

// Fail loudly: a missing or inconsistent count must never be shown as zero.
function validateCoverage(years, countries) {
    const count = v => Number.isInteger(v) && v >= 0;
    if (!Array.isArray(years) || !years.length || !years.every((y, i) => Number.isInteger(y) && (!i || y > years[i - 1]))) throw new Error('Incomplete coverage years');
    const seen = new Set();
    for (const p of countries) {
        if (!p.iso || seen.has(p.iso) || !Array.isArray(p.cells) || p.cells.length !== years.length) throw new Error('Incomplete coverage data');
        seen.add(p.iso);
        p.cells.forEach((c, i) => {
            if (c.year !== years[i] || ![c.x, c.m, c.candidateX, c.candidateM].every(count)
                || c.candidateX > c.x || c.candidateM > c.m) throw new Error('Inconsistent coverage counts');
            if (![c.date, c.url, c.status, c.xs, c.ms].every(s => typeof s === 'string')) throw new Error('Inconsistent coverage report fields');
            if (c.url) {
                let u;
                try { u = new URL(c.url); } catch { throw new Error('Invalid coverage report link'); }
                if (u.protocol !== 'https:' || u.hostname !== 'ers.basel.int' || u.port || u.username || u.password
                    || u.searchParams.get('readonly') !== '1') throw new Error('Invalid coverage report link');
            }
            // Submission dates and report links come from independent lists.
            if (c.date && !/^\d{2}\/\d{2}\/\d{4}$/.test(c.date)) throw new Error('Invalid coverage report date');
            const sum = [0, 0];
            for (const k of ['A1160', 'A1170', 'B1090']) {
                const a = c.codes?.[k];
                if (!Array.isArray(a) || a.length !== 4 || !a.every(count)
                    || a[0] > c.candidateX || a[1] > c.candidateM || a[2] > a[0] || a[3] > a[1]) throw new Error('Inconsistent coverage codes');
                sum[0] += a[0]; sum[1] += a[1];
            }
            if (sum[0] > c.candidateX || sum[1] > c.candidateM) throw new Error('Inconsistent coverage codes');
        });
    }
}

// A truncated index must never look like a valid search with no matching rows.
function checkRecordCounts(countries, records) {
    const remaining = new Map(), seen = new Set();
    for (const p of countries) for (const cell of p.cells) {
        remaining.set(p.iso + cell.year + 'X', cell.candidateX);
        remaining.set(p.iso + cell.year + 'M', cell.candidateM);
    }
    for (const r of records) {
        const key = r.iso + r.year + r.side;
        if (!r.id || seen.has(r.id) || !Array.isArray(r.tags) || !(remaining.get(key) > 0)) throw new Error('Invalid candidate record');
        seen.add(r.id);
        remaining.set(key, remaining.get(key) - 1);
    }
    if ([...remaining.values()].some(n => n !== 0)) throw new Error('Missing candidate records');
}

export async function loadReports(view, names) {
    try {
        return await readReports(view, names);
    } catch (error) {
        // Re-read the inputs together on retry, including a stale or malformed
        // supplemental file that may have passed the initial HTTP checks.
        cache.delete('coverage');
        if (!['coverage','facilities'].includes(view)) cache.delete('records');
        if (view === 'records') cache.delete('classification');
        else cache.delete(view);
        throw error;
    }
}

async function readReports(view, names) {
    const [base, evidence, extra] = await Promise.all([
        loadFile('coverage'),
        ['coverage','facilities'].includes(view) ? null : loadFile('records'),
        // The national-code lookup only provides an optional onward link in the record browser.
        view === 'records' ? loadFile('classification').catch(() => null) : ['classification','facilities','transit'].includes(view) ? loadFile(view) : null,
    ]);
    if ([evidence, extra].some(file => file && file.extracted !== base.extracted)) throw new Error('Basel snapshot dates differ');
    let countries;
    try {
        countries = base.countries.map(p => ({
            ...p, cells: p.cells.map(row => unpack(base.fields, row)),
        }));
        if (view === 'coverage' || view === 'records') validateCoverage(base.years, countries);
    } catch (err) {
        cache.delete('coverage'); // a corrupt response must not stay cached, or Retry could never recover
        throw err;
    }
    const data = { extracted: base.extracted, years: base.years, countries,
        names: { ...names, ...Object.fromEntries(countries.map(p => [p.iso, p.name])) } };
    if (evidence || view === 'facilities') {
        const urls = new Map();
        for (const c of countries) for (const cell of c.cells) urls.set(c.iso + cell.year, cell.url);
        if (view === 'facilities') {
            data.facilities = extra.entries.map(r => ({ ...r, url: urls.get(r.iso + r.year) || '' }));
            return data;
        }
        const keys = Array.isArray(extra?.keys) && new Map(extra.keys);
        const total = Array.isArray(extra?.totals) && new Map(extra.totals.map(([year,k,n]) => [year + k,n]));
        if (view === 'classification' && (!keys || !total)) throw new Error('Incomplete national code data');
        const via = extra?.fieldsByText && new Map(extra.fieldsByText.map(([key,status,codes]) => [key,{viaStatus:status,via:codes}]));
        data.records = evidence.rows.map(row => {
            const r = unpack(evidence.fields, row);
            r.e = r.side === 'X' ? r.iso : r.partner;
            r.i = r.side === 'M' ? r.iso : r.partner;
            r.url = urls.get(r.iso + r.year);
            if (keys && total) {
                r.natKey = keys.get(r.national);
                r.natTotal = total.get(r.year + r.natKey);
                if (r.natKey == null || (r.natKey && !r.natTotal)) {
                    if (view !== 'records') throw new Error('Incomplete national code data');
                    r.natKey = null;
                }
            }
            if (via) {
                if (!via.has(r.transit)) throw new Error('Incomplete transit data');
                Object.assign(r, via.get(r.transit));
            }
            return r;
        });
    }
    if (view === 'records') checkRecordCounts(countries, data.records);
    return data;
}
