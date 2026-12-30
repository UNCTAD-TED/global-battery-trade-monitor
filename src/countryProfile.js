import { loadEvidence, evidenceView } from './profileEvidence.js';
import { DataLoader } from './dataLoader.js';
import { STATE } from './config.js';
import { noProductSplit, tradeCoverage } from './tradeLabels.js';
import { recovery, disposal } from './baselOperations.js';
import { baselEntry, explain } from './readingAid.js';
import { flagUrl } from './economyFlag.js';
import { bindProfileSearch, profileSearch } from './profileSearch.js';
import './styles/countryProfile.css';

let data;
async function loadProfile() {
    if (!data) {
        const response = await fetch('data/country-profile.json');
        if (!response.ok) throw new Error('Profile data unavailable');
        data = await response.json();
    }
    return data;
}

export async function mountProfile(root, params, current, replace, back) {
    const D = await loadProfile();
    if (!current()) return;
    const page = document.getElementById('pages');
    const $ = (id) => root.querySelector('#prf-' + id);
    const esc = (s) =>
        String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
    const fmt = (n) => (Number.isFinite(n) ? nf.format(n) : '–');
    const weight = fmt;
    const name = (k) => esc(D.people[k]?.name || k || 'Unspecified'),
        money = (n) => (Number.isFinite(n) ? '$' + fmt(n) : '–');
    const link = (text, q) => `<a href="#${esc(new URLSearchParams(q))}">${esc(text)} →</a>`;
    const original = (text, url) =>
        /^https:\/\//.test(url)
            ? `<a class="original" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`
            : '';
    const opts = (pairs, current) =>
        pairs
            .map(
                ([v, t]) =>
                    `<option value="${esc(v)}" ${String(v) === String(current) ? 'selected' : ''}>${esc(t)}</option>`,
            )
            .join('');
    const codes = [
        ['A1160', 'Waste lead-acid batteries'],
        ['A1170', 'Unsorted or certain hazardous waste batteries'],
        ['B1090', 'Batteries meeting a specification, with exclusions'],
    ];
    const available = (c) => c && (c.url || c.date || c.x || c.m);
    const annual = (reports, params = {}) => ({ reports, iso, year, ...params });
    const stamp = (d) =>
        d
            ? new Intl.DateTimeFormat('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
              }).format(new Date(d + 'T00:00:00Z'))
            : 'No date listed';
    let iso, year, product, side, pair, cycle, unit;
    const keys = Object.keys(D.people);
    const q = params;
    const requested = (q.get('iso') || '').trim().toUpperCase();
    iso = keys.includes(requested) ? requested : null;
    year = D.years.includes(+q.get('year')) ? +q.get('year') : 2024;
    side = q.get('side') === 'M' ? 'M' : 'X';
    pair = q.get('pair') || '';
    cycle = [1, 2, 3, 4, 5, 6].includes(+q.get('cycle')) ? +q.get('cycle') : 6;
    product = DataLoader.product(q.get('product'))?.id || 'SPENT_ALL';
    unit = q.get('unit') === 'value' ? 'value' : 'weight';
    let [summary, research] = await Promise.all([iso ? DataLoader.loadSummary(product).catch(() => null) : null, loadEvidence(iso)]);
    if (!current()) return;
    root.className = 'country-profile';
    root.innerHTML = `
<div class="identity">
<div><h1 class="kicker" id="comparison-h" tabindex="-1">Country profile</h1>
<button id="prf-choose" aria-haspopup="dialog"><img id="prf-flag" alt=""><span id="prf-country"></span><i></i></button><span id="prf-iso"></span></div>
<div class="year"><label for="prf-year">Report and trade year</label><div><button id="prf-prev" aria-label="Previous year">←</button><select id="prf-year"></select><button id="prf-next" aria-label="Next year">→</button></div></div>
</div>
<nav aria-label="Profile sections">
<button data-go="annual">Overview</button><button data-go="research">Country evidence</button><button data-go="route">Compare routes</button>
<button data-go="evidence">Waste records</button><button data-go="operations">Treatment &amp; transit</button><button data-go="policy">Submissions &amp; POPs</button>
</nav>
<p id="prf-msg" role="status"></p>
<section id="prf-annual"><div id="prf-basel"></div><div id="prf-trade"></div></section>
<section id="prf-research"></section>
<section id="prf-route"></section>
<section id="prf-evidence"></section>
<section id="prf-operations"></section>
<section id="prf-policy"></section>
<footer id="prf-sources"></footer>
<dialog id="prf-picker" aria-label="Choose an economy or party"><div class="line"><h2>Choose an economy or party</h2><button id="prf-close">Close</button></div>
${profileSearch('profile-search')}</dialog>`;
    if (back && /^#(?:p=|reports=national)/.test(back.hash)) {
        const returnLink = document.createElement('a');
        returnLink.href = back.hash;
        returnLink.textContent = '← ' + back.label;
        returnLink.className = 'prf-return';
        returnLink.onclick = (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            history.go(-back.steps);
        };
        root.querySelector('.identity').insertBefore(returnLink, root.querySelector('.year'));
    } else {
        const home = document.createElement('a');
        home.className = 'prf-return mobile-home';
        home.href = '#home';
        home.textContent = '← Home';
        root.querySelector('.identity').insertBefore(home, root.querySelector('.year'));
    }
    const picker = $('picker');
    bindProfileSearch(picker.querySelector('.profile-search'), (code) => {
        picker.close();
        if (code === iso) return;
        const next = new URLSearchParams({ reports: 'profile', iso: code, year, product, unit, cycle });
        if (iso && root.querySelector('nav [data-go="research"][aria-current="location"]')) reader.write(next);
        location.hash = '#' + next;
    });
    $('choose').onclick = () => {
        picker.showModal();
        picker.querySelector('input').focus();
    };
    $('close').onclick = () => picker.close();
    if (!iso) {
        $('country').textContent = 'Choose an economy or party';
        $('flag').hidden = true;
        $('msg').textContent = requested
            ? 'Country code not found. Search by name or code.'
            : 'Select a country to see trade, waste records and submissions.';
        root.querySelector('nav').hidden = true;
        root.querySelector('.year').hidden = true;
        root.querySelectorAll('section').forEach((s) => (s.hidden = true));
        return;
    }
    let yearWarning = q.has('year') && year !== +q.get('year') ? 'Requested year unavailable. Showing 2024. ' : '';
    const reader = evidenceView($('research'), research, q, {esc,fmt,original,setYear,save,name,iso});
    function save() {
        const q = new URLSearchParams({ reports: 'profile', iso, year });
        if (product !== 'SPENT_ALL') q.set('product', product);
        if (unit !== 'weight') q.set('unit', unit);
        if (side === 'M') q.set('side', side);
        if (pair) q.set('pair', pair);
        if (cycle !== 6) q.set('cycle', cycle);
        reader.write(q);
        replace(q);
    }
    function render() {
        const p = D.people[iso],
            c = D.cells[iso]?.[year];
        document.title = p.name + ' · ' + year + ' | Country profile — Global Battery Trade Monitor';
        root.querySelector('h1').setAttribute('aria-label', 'Country profile · ' + p.name + ' · ' + year);
        $('country').textContent = p.name;
        $('iso').textContent = iso;
        $('choose').setAttribute('aria-label', p.name + ' — change economy or party');
        const flag = flagUrl(iso);
        $('flag').hidden = !flag;
        if (flag) $('flag').src = flag;
        $('year').value = year;
        $('prev').disabled = year === D.years[0];
        $('next').disabled = year === D.years.at(-1);
        $('msg').textContent =
            yearWarning +
            (year === 2025
                ? '2025 Basel reporting is incomplete. UN Comtrade in this edition ends in 2024.'
                : year <= 2015
                  ? 'Earlier Basel reporting format · Tables 6 and 7. UN Comtrade in this edition starts in 2016.'
                  : '');
        reader.render(year);
        basel(c);
        trade();
        routes();
        evidence(c);
        operations(c);
        policy();
        save();
    }
    function basel(c) {
        const date = c?.date
            ? 'Submitted ' + stamp(c.date.split('/').reverse().join('-'))
            : 'No submission date listed';
        let content = '';
        if (available(c)) {
            let warnings = [];
            const values = codes
                .map(([code, label]) => {
                    const cells = ['X', 'M'].map((s, i) => {
                        const a = c.amounts?.[code + s];
                        if (!a) return '<td>–</td>';
                        const [t, n, total, flags] = a;
                        const alert = Object.keys(flags).length;
                        if (alert)
                            warnings.push(
                                esc(code) +
                                    ' ' +
                                    (i ? 'imports' : 'exports') +
                                    ' · ' +
                                    Object.entries(flags)
                                        .map(([k, v]) => fmt(v) + ' of ' + n + ' eligible rows · ' + esc(k))
                                        .join(', '),
                            );
                        const detail = link(
                            t == null ? 'Review' : weight(t),
                            annual('codes', { code, side: s, metric: 'tonnes' }),
                        );
                        return `<td>${detail}${alert ? ' *' : ''}${n < total ? `<small>${n} of ${total} eligible</small>` : ''}</td>`;
                    });
                    return `<tr><th scope="row"><strong>${code}</strong><small>${label}</small></th>${cells.join('')}</tr>`;
                })
                .join('');
            content = `<table><caption>Unadjusted weight by waste code · tonnes</caption><thead><tr><th>Basel code</th><th>Exports</th><th>Imports</th></tr></thead><tbody>${values}</tbody></table>
 <p class="muted">– No qualifying weight. Trade may still have occurred. Totals require one code, positive tonnes and a named foreign partner.</p>
 ${warnings.length ? '<details class="note"><summary>* Totals include flagged rows. Check details</summary><p>Flags can overlap.</p>' + warnings.map((w) => '<p>' + w + '</p>').join('') + '</details>' : ''}`;
        }
        $('basel').innerHTML = `<div class="line"><h2>Battery waste</h2>${original('Original report', c?.url)}</div>
 <div class="source">Basel Convention · Report year ${year}${c ? ' · ' + date : ''}</div>
 ${content || `<p class="empty">${c ? 'No report date, link or waste rows in this extract.' : 'This entry is outside the Basel roster in this edition.'}</p>`}
 ${c ? `<div class="actions">${link('National report', annual('national'))}${link('Reporting coverage', annual('coverage'))}</div>` : ''}`;
        $('basel')
            .querySelectorAll('tbody strong')
            .forEach((el) => el.replaceChildren(baselEntry(el.textContent)));
    }
    const src = (s) =>
        ({ own: 'Reporting economy', mirror: 'Partners’ reports', none: 'No report' })[s] || 'No report';
    function trade() {
        const years = DataLoader.productYears(product),
            entries = summary?.economies?.[iso] || {},
            r = entries[year],
            w = unit === 'weight';
        const audited = (y,s) => {
            if (!w || product !== 'SPENT_ALL') return null;
            const row=research?.weights[y]?.[s.toUpperCase()];
            return row && row.annual_basis !== 'monthly_only' ? row : null;
        };
        // The legacy product summary pads missing own reports with zero.
        // Preserve labelled mirror values but require an annual record for own weights.
        const absentAnnual = (y,s) => w && product==='SPENT_ALL' &&
            !audited(y,s) && entries[y]?.[s+'s']==='own';
        const coverage = (y,s) => tradeCoverage(entries[y],s,iso,y,product);
        const reporter = (y,s) => {
            if (absentAnnual(y,s) && !research) return 'Weight unavailable';
            if (absentAnnual(y,s)) return research.weights[y]?.[s.toUpperCase()]?.annual_basis==='monthly_only'
                ? 'Monthly records only' : 'No annual weight';
            const check=audited(y,s);
            if (check?.invalid) return 'Weight checks unavailable';
            if (!check) {
                const info=coverage(y,s);
                if (info.status==='no_hs_split') return 'No HS split';
                if (info.status==='no_product_entry') return 'No product entry';
                const who=src(entries[y]?.[s+'s']);
                if (w && info.status==='weight_unavailable') return who+' · Weight unavailable';
                return who;
            }
            if (check.annual_basis==='partner_reference') return 'Partner-based reference';
            if (check.annual_basis==='unresolved') return 'Incomplete weight';
            return 'World total';
        };
        const metric = (y, s) => {
            const check=audited(y,s);
            if(check?.invalid) return null;
            if(check)return check.annual_t ?? check.reference_t;
            if (absentAnnual(y,s)) return null;
            const info=coverage(y,s);
            if (!years.includes(y) || info.status==='no_product_entry') return null;
            return w ? info.weight : info.value;
        };
        const label = (v) => (w ? weight(v) : money(v));
        const max = Math.max(Number.EPSILON, ...years.flatMap((y) => ['x', 'm'].map((s) => metric(y, s) || 0)));
        const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
        const short = (v) => (v > 0 ? (v < 0.01 ? '&lt;0.01' : compact.format(v)) : '');
        const bars = years
            .map((y) => {
                const a = metric(y, 'x'),
                    b = metric(y, 'm');
                const tip = `${y} · Exports ${label(a)} (${reporter(y,'x')}), imports ${label(b)} (${reporter(y,'m')}), ${w ? 'tonnes' : 'USD'}`;
                const bar = (v, k) =>
                    `<span class="prf-bar"><i class="${k} ${audited(y,k)?.annual_basis==='partner_reference' ? 'reference' : !audited(y,k) && entries[y]?.[k + 's'] === 'mirror' ? 'mirror' : ''}" style="height:${v > 0 ? (100 * v) / max : 0}%">${v > 0 ? '' : fmt(v)}</i></span>`;
                return `<button data-year="${y}" aria-pressed="${y === year}" title="${tip}" aria-label="${tip}"><span class="prf-mini">${short(a)}</span>${bar(a, 'x')}${bar(b, 'm')}<span class="prf-mini">${short(b)}</span><small>${y}</small></button>`;
            })
            .join('');
        const amounts = ['x', 'm']
            .map(
                (s) =>
                    `<div><b class="${s}">${s === 'x' ? 'Exports' : 'Imports'}</b> · ${reporter(year,s)}<strong>${label(metric(year, s))}${w && metric(year, s) != null ? ' t' : ''}</strong>${w && metric(year,s)!=null && (audited(year,s) ? audited(year,s).codes.some(c=>+(c.status==='world_positive'?c.world_weight_estimated:c.partner_weight_estimated)) : coverage(year,s).estimated) ? '<small>Includes UN Comtrade estimates</small>' : ''}${w && !audited(year,s) && metric(year,s)!=null && coverage(year,s).partial ? '<small>Known weight only · some weights missing</small>' : ''}${w && !audited(year,s) && coverage(year,s).namedGap ? '<small>Total exceeds the weight on named routes</small>' : ''}${w && metric(year,s)!=null && r?.[s + 'flag'] ? '<small>Check weight in Trade flows</small>' : ''}</div>`,
            )
            .join('');
        const prov = D.provisional.includes(year);
        $('trade').innerHTML =
            `<div class="line"><h2>Customs trade</h2><select id="prf-product" aria-label="Trade product">${opts(
                STATE.products.products.map((p) => [
                    p.id,
                    p.id === 'SPENT_ALL'
                        ? 'Spent batteries'
                        : p.id === 'BAT_ALL'
                          ? 'Batteries · new or used'
                          : p.label,
                ]),
                product,
            )}</select></div>
 <div class="source">UN Comtrade · ${year}${prov ? ' (provisional)' : ''} · ${esc(DataLoader.product(product).label)}</div>
 ${
     !D.people[iso].m
         ? '<p class="empty">No separate economy in this trade dataset.</p>'
         : !summary?.economies
         ? '<p class="note" role="alert">The customs summary could not be loaded. <button class="text" id="prf-retry-product">Retry</button></p>'
         : `
 ${r && years.includes(year) ? '<div class="amounts">' + amounts + '</div>' : '<p class="empty">' + (years.includes(year) ? 'No product summary for this economy and year.' : 'This product is available for ' + years[0] + '–' + years.at(-1) + '.') + '</p>'}
 ${noProductSplit(iso, year, product) ? '<p class="note">No separate HS code for this product in the reporting economy’s classification.</p>' : ''}
 <div class="trend${product === 'SPENT_ALL' ? ' split-hs' : ''}"><div class="prf-axis"><b>Exports</b><b>Imports</b></div>${bars}</div>
 <div class="actions"><select id="prf-unit" aria-label="Trade measure">${opts(
     [
         ['weight', 'Net weight · t'],
         ['value', 'Value · USD'],
     ],
     unit,
 )}</select>${years.includes(year) ? link('Trade flows', { p: product, y: year, m: unit, v: 'map', s: 'GLOBAL', c: iso }) : ''}</div>
 <p class="muted">Select a year. Pale stripes show mirror reports. ${product === 'SPENT_ALL' ? 'New HS codes from 2022.' : ''}</p>
 ${w && product==='SPENT_ALL' ? '<div class="ev-overview"><small>'+(research?'Dark stripes use partner weights where World figures are missing or zero. A dash means no usable annual weight. Trade flows uses the original series and may differ.':'Weight checks unavailable. Reporter weights are hidden until the data load. Reload to try again.')+'</small><button class="ev-open" data-go="research" data-open-weights="1">Check weights by code →</button></div>':''}`
 }`;
    }

    function routes() {
        const supported = [2022, 2023, 2024].includes(year),
            at = side === 'X' ? 1 : 2;
        const all = D.routes.filter((r) => r[0] === year && r[at] === iso);
        const hits = (r) => r.slice(3, 7).filter(Boolean).length;
        const key = (r) => r[1] + '-' + r[2],
            other = (r) => D.people[r[3 - at]]?.name || r[3 - at];
        all.sort((a, b) => hits(b) - hits(a) || other(a).localeCompare(other(b), 'en'));
        const current = all.find((r) => key(r) === pair) || all[0];
        pair = current ? key(current) : '';
        const both = all.filter((r) => (r[3] || r[4]) && (r[5] || r[6])).length;
        const four = all.filter((r) => hits(r) === 4).length;
        const options = all.map((r) => [key(r), other(r) + ' · ' + hits(r) + '/4 weights']);
        let panel = '';
        if (current) {
            const [y, e, i, bx, bm, cx, cm, flags, est, ex = [], im = []] = current;
            const records = (who, ids, dir) =>
                ids.length === 1
                    ? link('Basel ' + (dir === 'X' ? 'export' : 'import') + ' row', {
                          reports: 'records',
                          iso: who,
                          year,
                          tag: 'all',
                          side: dir,
                          id: ids[0],
                      })
                    : ids.length
                      ? link(ids.length + ' Basel ' + (dir === 'X' ? 'export' : 'import') + ' rows', {
                            reports: 'records',
                            iso: who,
                            year,
                            tag: 'A1160',
                            side: dir,
                            partner: dir === 'X' ? i : e,
                        })
                      : '';
            const max = Math.max(...current.slice(3, 7));
            const plot = (n, s) =>
                `<div class="cell"><div class="track"><i class="${s}" style="width:${n ? (100 * n) / max : 0}%"></i></div><strong>${weight(n)}</strong></div>`;
            panel = `<div class="routeplot">
 <div class="line"><h3>${name(e)} → ${name(i)}</h3>${link('Compare reports', { compare: y, pair, scope: 'all' })}</div>
 <table><thead><tr><th>Tonnes</th><th>Basel · A1160</th><th>Comtrade · <span data-hs>HS 8549.11</span></th></tr></thead>
 <tbody><tr><th>${name(e)}<small>Export report</small></th><td>${plot(bx, 'x')}</td><td>${plot(cx, 'x')}</td></tr>
 <tr><th>${name(i)}<small>Import report</small></th><td>${plot(bm, 'm')}</td><td>${plot(cm, 'm')}</td></tr></tbody></table>
 <div class="actions">${records(e, ex, 'X')}${records(i, im, 'M')}</div>
 <p class="muted">– No positive match. The four reports can overlap. Equal weights do not identify a shipment.</p>
 ${flags.length ? '<p class="note">' + esc(flags.join(' ')) + '</p>' : ''}${est ? '<p class="note">UN Comtrade identifies an estimate on the ' + (est === 'x' ? 'export' : 'import') + ' side.</p>' : ''}</div>`;
        }
        const controls = `<div class="switch"><button id="prf-out" aria-pressed="${side === 'X'}">Exports</button><button id="prf-in" aria-pressed="${side === 'M'}">Imports</button></div>
 ${current ? `<label>${side === 'X' ? 'Destination' : 'Origin'}<select id="prf-partner">${opts(options, pair)}</select></label><p class="muted">${all.length} ${all.length === 1 ? 'route' : 'routes'} · ${both} in both systems · ${four} with all four weights</p>` : '<p class="muted">No matching routes in this direction.</p>'}`;
        $('route').innerHTML =
            `<div class="duo"><div><h2>Compare a route</h2><p class="source">Spent lead-acid batteries · ${year}${year === 2024 ? ' · provisional trade' : ''}</p>
 ${supported ? controls : '<p>Comparable years</p>' + [2022, 2023, 2024].map((y) => `<button class="text" data-year="${y}">${y}</button>`).join(' ')}
 </div>${panel || '<p class="empty">' + (supported ? 'Check the other direction or another year. A missing weight does not establish zero trade.' : 'The four-report comparison covers 2022–2024. Choosing a year updates the whole annual view.') + '</p>'}</div>`;
        $('route').querySelector('[data-hs]')?.replaceChildren(explain('HS 8549.11'));
    }
    function evidence(c) {
        const has = available(c),
            n = has ? c.cx + c.cm : 0;
        const rows = (c?.sample || [])
            .map(
                ([id, s, partner, code, text, t, r, d, section]) =>
                    `<tr><th>${s === 'X' ? 'Export to' : 'Import from'} ${partner ? name(partner) : 'unspecified partner'}<small>${esc(code || 'No standalone code')}</small></th><td>${esc(text || 'No description')}${text?.length === 155 ? '…' : ''}<small>${esc([r, d].filter(Boolean).join(' · '))}</small></td><td>${weight(t)}</td><td><small>Table ${(year <= 2015 ? 6 : 4) + (s === 'M' ? 1 : 0)}${section ? ' · Section ' + esc(section) : ''}</small>${link('Record', annual('records', { id, tag: 'all' }))}</td></tr>`,
            )
            .join('');
        $('evidence').innerHTML =
            `<div class="line"><h2>Underlying waste records · ${year}</h2>${c ? link('All candidate records', annual('records', { tag: 'all' })) : ''}</div>
 ${
     has
         ? `<div class="source">Candidates include the source rows behind the code totals above and additional keyword matches. One row can cover several shipments.</div>
 <div class="split">${['X', 'M'].map((s, i) => `<div><b>${i ? 'Imports' : 'Exports'} · Table ${(year <= 2015 ? 6 : 4) + i}</b><strong>${fmt(i ? c.cm : c.cx)} <small>of ${fmt(i ? c.m : c.x)} waste rows</small></strong>${link('Inspect ' + (i ? 'imports' : 'exports'), annual('national', { side: s }))}</div>`).join('')}</div>
 ${n ? `<p class="muted">${n === 1 ? 'One candidate row.' : 'Showing ' + c.sample.length + ' of ' + n + ' candidates, eligible rows first.'} A weight applies to the entire reported row.</p><div class="scroll"><table class="sample"><thead><tr><th>Direction</th><th>Description and operations as reported</th><th>Tonnes</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>No candidates found in this extract. Trade may still have occurred.</p>'}
 <p class="muted">Counts below apply to the candidate rows searched here. A zero means no matching text or code.</p><div class="actions">${link('Black mass mentions (' + fmt(c.bm || 0) + ')', annual('records', { tag: 'black_mass_text' }))}${link('National codes (' + fmt(c.nc || 0) + ' rows)', annual('classification', { tag: 'all' }))}</div>`
         : '<p class="empty">No annual record available here.</p>'
 }`;
    }
    function operations(c) {
        const op = Object.entries(c?.ops || {}),
            v = Object.entries(c?.via || {});
        $('operations').innerHTML = `<h2>Treatment and transit · ${year}</h2>
 <div class="source">Basel Convention · Separate records. A listing does not establish where a shipment was treated.</div>
 ${
     !c
         ? '<p class="empty">No Basel roster entry for this selection.</p>'
         : `
 <div class="thirds"><div><h3>Reported operations</h3>${op.map(([k, n]) => `<p><b>${esc(k)}</b> · ${n} ${n === 1 ? 'row' : 'rows'}<br>${esc(recovery[k]?.[1] || disposal[k] || 'Check the original code')}</p>`).join('') || '<p>No standard operation codes found here.</p>'}<small>Up to five codes. One row may list several.</small></div>
 <div><h3>Recovery facilities</h3>${c?.fac ? `<p>${c.fac[0]} candidate listings · ${c.fac[1]} flagged for repetition</p><small>Listings can cover multiple sites and materials.</small>` : '<p>No candidate listings in this extract. Facilities may still exist.</p>'}${c ? link('Facility records', annual('facilities')) : ''}</div>
 <div><h3>Transit countries</h3>${v.length ? `<p>${v.map(([k, n]) => name(k) + ' · ' + n).join('<br>')}</p><small>Up to four reported countries, by row count. Order of travel is unknown.</small>` : '<p>No coded transit mentions found here.</p>'}${c ? link('Transit records', annual('transit', { tag: 'all' })) : ''}</div></div>`
 }`;
    }
    function policy() {
        const docs = D.docs[iso] || [],
            s = D.people[iso].cycles;
        const files = docs
            .map(
                ([id, who, role, period, stream, format, url]) =>
                    `<li>${link(period + ' · ' + (stream === 'OWB' ? 'Other waste batteries' : 'Waste lead-acid batteries'), { reports: 'library', doc: id })}<small>${esc(who)} · ${esc(role)} · ${esc(id)} · ${original(format, url)}</small></li>`,
            )
            .join('');
        $('policy').innerHTML = `<h2>Submissions and persistent organic pollutants (POPs)</h2>
 <p class="source">Separate reporting periods · Independent of the annual selector</p>
 <div class="split"><div><h3>Battery consultations · 2023–2026</h3>
 ${files ? `<p>${docs.length} listed ${docs.length === 1 ? 'attachment' : 'attachments'} · Roles as filed</p><ul>${files}</ul>` : '<p>No submission linked to this name. This does not imply a position.</p>'}
 <small>Joint filings stay under the collective name. Listings may include duplicate files.</small>${link('Full library', { reports: 'library' })}</div>
 <div><h3>Stockholm Convention · National reports</h3>
 ${
     s
         ? `<label>Reporting cycle<select id="prf-cycle">${opts(
               [6, 5, 4, 3, 2, 1].map((c) => [c, 'Cycle ' + c + (c === 6 ? ' · 2026 (partial)' : '')]),
               cycle,
           )}</select></label><p>Submission date · ${stamp(s[cycle - 1])}</p>
 <small>Reporting cycles can span multiple data years. A missing date does not establish non-submission.</small>${link('POPs coverage', { reports: 'pops', cycle, iso, show: 'submissions' })}`
         : '<p>Outside the Stockholm roster in this snapshot.</p>'
 }</div></div>`;
    }

    function setYear(y) {
        if (!D.years.includes(+y)) return;
        yearWarning = '';
        year = +y;
        render();
    }
    $('year').innerHTML = opts(
        [...D.years].reverse().map((y) => [y, String(y)]),
        2024,
    );
    $('prev').onclick = () => setYear(year - 1);
    $('next').onclick = () => setYear(year + 1);
    function refreshPart(part, id) {
        part();
        save();
        $(id)?.focus({ preventScroll: true });
    }
    let pendingProduct = 0;
    root.addEventListener('change', async (e) => {
        const { value } = e.target,
            id = e.target.id.slice(4);
        if (id === 'year') setYear(value);
        if (id === 'product') {
            const request = ++pendingProduct;
            const field = e.target;
            field.disabled = true;
            $('trade').setAttribute('aria-busy', 'true');
            try {
                const next = await DataLoader.loadSummary(value);
                if (!current() || request !== pendingProduct) return;
                if (!next?.economies) throw new Error('Invalid product summary');
                product = value;
                summary = next;
                const focus = field.isConnected && document.activeElement === document.body;
                trade();
                save();
                if (focus) $(id)?.focus({ preventScroll: true });
            } catch {
                if (!current() || request !== pendingProduct) return;
                field.disabled = false;
                field.value = product;
                if (!summary?.economies) return;
                $('trade').querySelector('[role="alert"]')?.remove();
                $('trade').insertAdjacentHTML(
                    'beforeend',
                    '<p class="note" role="alert">Could not load this product. Previous selection retained. Try again.</p>',
                );
            } finally {
                if (current() && request === pendingProduct) $('trade').removeAttribute('aria-busy');
            }
        }
        if (id === 'unit') {
            unit = value;
            refreshPart(trade, id);
        }
        if (id === 'partner') {
            pair = value;
            refreshPart(routes, id);
        }
        if (id === 'cycle') {
            cycle = +value;
            refreshPart(policy, id);
        }
    });
    root.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.id === 'prf-retry-product') {
            if (!$('product').disabled) $('product').dispatchEvent(new Event('change', {bubbles:true}));
            return;
        }
        if (btn.dataset.year) {
            const fromTrend = btn.closest('.trend');
            setYear(btn.dataset.year);
            if (!fromTrend) {
                $('out')?.focus({ preventScroll: true });
                $('route').scrollIntoView({ block: 'start' });
                return;
            }
            root.querySelector('.trend [data-year="' + year + '"]')?.focus({ preventScroll: true });
        }
        if (btn.id === 'prf-out' || btn.id === 'prf-in') {
            side = btn.id === 'prf-out' ? 'X' : 'M';
            pair = '';
            refreshPart(routes, btn.id.slice(4));
        }
        if (btn.dataset.go) {
            if (btn.dataset.go==='research') reader.show(btn.dataset.openWeights?'weights':undefined); else reader.exit();
            const el = $(btn.dataset.go);
            el.tabIndex = -1;
            el.focus({ preventScroll: true });
            if (btn.dataset.go === 'annual') page.scrollTop = 0;
            else el.scrollIntoView({ block: 'start' });
            markSection(btn.dataset.go);
        }
    });
    $('sources').innerHTML =
        `<details><summary>Sources and inclusion rules</summary><p>Basel · ${stamp(D.snapshots[0])}. Each weight requires one standalone code, positive tonnes and one identified foreign partner. Potential repeats stay flagged in unadjusted sums. A dash is unavailable or excluded. A report row may describe several shipments or mixed waste.</p>
<p>UN Comtrade · ${stamp(D.snapshots[1])}. Totals use the selected product and reporting side, including partners’ reports where marked. Some weights may be estimated by UN Comtrade. The Monitor’s experimental estimates are excluded. Spent batteries use HS 8548.10 through HS 2017, then 8549.11–19 under HS 2022. Product coverage changes between classifications.</p>
<p>Lead-acid routes use positive weights from each reporting side. A discrepancy alone says nothing about legality. The route comparison is independent of the trade product selector.</p>
<p>Consultation files · ${stamp(D.snapshots[2])}. Stockholm reporting register · ${stamp(D.snapshots[3])}. The roster reflects the snapshots. Historical membership varies.</p></details>
<p>UN Trade and Development (UNCTAD) · Experimental country profile · Global Battery Trade Monitor</p>`;

    root.addEventListener('click', (event) => {
        const anchor = event.target.closest('a[href^="#"]');
        if (!anchor || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return;
        history.replaceState(
            { ...history.state, profileBack: { hash: location.hash, scroll: page.scrollTop, href: anchor.hash } },
            '',
        );
    });
    render();

    // Two short sections at the end can share one viewport. Keep the reader's
    // explicit destination selected while its heading remains visible.
    function markSection(id) {
        root.querySelectorAll('nav [data-go]').forEach((btn) =>
            btn.setAttribute('aria-current', btn.dataset.go === id ? 'location' : 'false'),
        );
    }
    markSection('annual');
    const nav = new IntersectionObserver(
        () => {
            const threshold = page.getBoundingClientRect().top + page.clientHeight * 0.28;
            const selected = root.querySelector('nav [aria-current="location"]')?.dataset.go;
            if (
                page.scrollTop + page.clientHeight >= page.scrollHeight - 2 &&
                selected &&
                $(selected).getBoundingClientRect().top >= page.getBoundingClientRect().top
            )
                return;
            const active = [...root.querySelectorAll('section')]
                .filter((el) => el.getBoundingClientRect().top < threshold)
                .at(-1);
            markSection(active?.id.slice(4) || 'annual');
        },
        { root: page, rootMargin: '0px 0px -70% 0px' },
    );
    root.querySelectorAll('section').forEach((section) => nav.observe(section));
    if ((q.has('analysis') || q.has('control') || q.has('topic')) && !back) {
        requestAnimationFrame(()=>{if(current()) $('research').scrollIntoView({block:'start'});});
    }
    return {disconnect(){ nav.disconnect(); reader.disconnect(); }};
}
