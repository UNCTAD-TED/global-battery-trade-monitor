import { h, link } from './reportTools.js';
import { loadReports } from './reportData.js';
import { YEARS as comparisonYears } from './comparisonData.js';
import { longDate } from './storyFindings.js';
import './styles/reportViews.css';

const views = {
    profile: ['Country profile', 'Country profile', '#reports=profile'],
    compare: ['Basel vs UN Comtrade', 'One route, four annual reports', '#compare=2024'],
    national: ['National reports', 'National reports', '#reports=national'],
    coverage: ['Country-by-year matrix', 'Reporting coverage', '#reports=coverage'],
    codes: ['Waste codes', 'Battery waste codes', '#reports=codes'],
    records: ['Waste descriptions', 'Waste descriptions', '#reports=records'],
    classification: ['Classification', 'Battery classification explorer', '#reports=classification'],
    facilities: ['Recovery facilities', 'Recovery facilities', '#reports=facilities'],
    transit: ['Transit countries', 'Reported transit countries', '#reports=transit'],
};

const consultations = {
    library: 'Document Library',
    issues: 'Issue Explorer',
    paragraphs: 'Paragraph Comparison',
    redline: 'Interactive Redline'
};

const pops = {
    pops: ['Reporting coverage','POPs reporting coverage'],
    pcb: ['PCB destruction & trade','PCB destruction and trade'],
    pfas: ['PFAS trade & waste','PFAS trade and waste'],
    management: ['Management','POPs management'],
    circular: ['Circular economy','POPs in the circular economy']
};

export function reportView(params) {
    const tab = params.get('reports');
    return tab && (Object.hasOwn(views, tab) || Object.hasOwn(pops, tab) || Object.hasOwn(consultations, tab)) ? tab : params.has('reports') ? 'coverage' : 'compare';
}
export function reportSection(params) {
    const tab = reportView(params);
    if (tab === 'profile') return 'profile';
    return Object.hasOwn(consultations, tab) ? 'guidelines' : Object.hasOwn(pops, tab) ? 'pops' : 'basel';
}

export const reportTitle = params => {
    const tab = reportView(params);
    return consultations[tab] || (views[tab] || pops[tab])[1];
};

// Use the same view keys as the router, grouped by the reader's purpose.
const navGroups = {
    basel: [
        ['Country reports', ['national', 'coverage']],
        ['Waste records', ['codes', 'records', 'classification']],
        ['Facilities and trade', ['facilities', 'transit', 'compare']],
    ],
    guidelines: [
        ['Read documents', ['library', 'issues']],
        ['Compare drafts', ['paragraphs', 'redline']],
    ],
    pops: [
        ['Reporting and trade', ['pops', 'pcb', 'pfas']],
        ['Waste management', ['management', 'circular']],
    ],
};
const navLabel = key => Object.hasOwn(consultations, key) ? consultations[key] : Object.hasOwn(pops, key) ? pops[key][0] : views[key][0];
const navHref = key => key === 'compare' ? views.compare[2] : '#reports=' + key;

const tasks = {
    national: 'Open an original report or check earlier years',
    coverage: 'Check submission dates and available data',
    codes: 'Find partners and weights by Basel code',
    records: 'Search the wording in a report',
    classification: 'Match national codes to Basel entries',
    facilities: 'Find listed sites and recovery operations',
    transit: 'See which countries a report mentions',
    compare: 'Compare four reports on a lead-acid route',
};

// The shared menu carries the reporter and year only. A transit country, a
// partner or an endpoint selected on a route is never a reporting party.
export function comparisonOrigin(params) {
    const from = params.get('fromYear');
    const valid = /^20\d{2}$/.test(from) && +from >= 2001 && +from <= 2025 && !comparisonYears.includes(+from);
    return params.get('compare') === String(comparisonYears.at(-1)) && (valid || from === 'all') ? from : null;
}

function baselLinks(nav, active, names) {
    const scope = h('span', 'br-nav-scope');
    const party = h('span', 'br-nav-party');
    const period = h('span', 'br-nav-period');
    const next = link('National report →', '#reports=national', 'br-nav-next');
    scope.append(party, period, next);
    const panel = nav.querySelector('.br-nav-panel');
    nav.append(scope);
    const note = h('div', 'br-nav-note');
    panel.prepend(note);
    const links = [...panel.querySelectorAll('a')];
    const latest = String(comparisonYears.at(-1));
    return (params, roster) => {
        if (roster) names = roster;
        const comparing = active === 'compare';
        const selected = params.get(comparing ? 'compare' : 'year');
        const restore = comparing ? comparisonOrigin(params) : null;
        const raw = restore || selected;
        const all = (active === 'records' || restore) && raw === 'all';
        const year = /^20\d{2}$/.test(raw) && +raw >= 2001 && +raw <= 2025 ? raw : latest;
        const iso = comparing
            ? (params.get('reporter') === params.get('search') ? params.get('reporter') || '' : '')
            : (params.get('iso') || '').trim().toUpperCase();
        const reporter = /^[A-Z]{3}$/.test(iso) && Object.hasOwn(names, iso) ? iso : '';
        const name = reporter ? names[reporter] : '';
        const label = year === '2025' ? '2025 (partial)' : year;
        const comparable = comparisonYears.includes(+year);
        const display = all ? 'All years' : label;
        party.textContent = name;
        party.hidden = !reporter;
        period.textContent = restore ? latest : display;
        next.hidden = !reporter || active === 'national' || all;
        next.textContent = restore ? `National report · ${year} →` : 'National report →';
        note.textContent = all
            ? `Other views open in ${latest}${name ? ' for ' + name : ''}. Other filters reset.`
            : `Switch views with ${name ? name + ' and ' : ''}${label}. Other filters reset.`;
        if (restore) note.textContent = all
            ? `Waste descriptions will show all years. Other views open in ${latest}. Other filters reset.`
            : `Return to ${name ? name + ' in ' : ''}${label} in other views. Other filters reset.`;
        for (const a of links) {
            const key = a.dataset.view;
            const query = new URLSearchParams();
            let hint = tasks[key];
            if (key === 'compare') {
                const target = comparable ? year : latest;
                query.set('compare', target);
                if (reporter) {
                    query.set('scope', 'all');
                    query.set('search', reporter);
                    query.set('reporter', reporter);
                }
                if (name || !comparable || all) {
                    hint = (comparable && !all ? '' : `Opens ${target} · `) +
                        (name ? `Lead-acid routes to or from ${name}` : 'Lead-acid routes, 2022–2024');
                }
                if (!comparable || all) query.set('fromYear', raw);
            } else {
                query.set('reports',key);
                if (raw || reporter) query.set('year',all && key === 'records' ? 'all' : year);
                if (reporter) {
                    query.set('iso',reporter);
                    if (key === 'records' || key === 'classification') query.set('tag','all');
                }
            }
            a.href = '#' + (key === active ? params : query);
            a.lastChild.textContent = hint;
            if (key === 'national') next.href = '#' + query;
        }
    };
}

let navSeq = 0;
export function reportNav(active, params, names) {
    const section = Object.hasOwn(consultations, active) ? 'guidelines' : Object.hasOwn(pops, active) ? 'pops' : 'basel';
    const cls = { guidelines: 'br-nav ng-nav', pops: 'br-nav ps-nav', basel: 'br-nav br-main-nav' }[section];
    const name = { guidelines: 'Battery guidelines', pops: 'Stockholm POPs', basel: 'Basel Convention' }[section];
    const nav = h('nav', cls);
    nav.setAttribute('aria-label', { guidelines: 'Basel Convention battery consultations', pops: 'Persistent organic pollutants', basel: 'Basel reports and consultations' }[section]);

    const id = 'br-nav-panel-' + (++navSeq);
    const label = {basel: 'Browse reports', guidelines: 'Browse tools', pops: 'Browse topics'}[section];
    const toggle = h('button', 'br-nav-toggle', h('span', 'br-nav-current', label), h('span', 'br-nav-chev'));
    if (section === 'basel') toggle.firstChild.replaceChildren(
        h('span', 'br-nav-full', label), h('span', 'br-nav-short', 'Basel reports'));
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', id);
    toggle.lastChild.setAttribute('aria-hidden', 'true');

    const panel = h('div', 'br-nav-panel');
    panel.id = id;
    panel.hidden = true;
    for (const [heading, items] of navGroups[section]) {
        const group = h('div', 'br-nav-group', h('span', 'br-nav-h', heading));
        for (const key of items) {
            const a = link(navLabel(key), navHref(key));
            if (section === 'basel') {
                a.dataset.view = key;
                a.append(h('span', 'br-nav-hint'));
            }
            if (key === active) a.setAttribute('aria-current', 'page');
            group.append(a);
        }
        panel.append(group);
    }
    nav.append(h('strong', '', name), toggle, panel);
    const sync = section === 'basel' ? baselLinks(nav, active, names) : () => {};
    sync(params);

    // Document listeners exist only while the panel is open and remove themselves
    // as soon as the nav has left the page.
    const onOutside = e => {
        if (!nav.isConnected) return close(false);
        if (!nav.contains(e.target)) close(false);
    };
    function close(refocus) {
        document.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('hashchange', onRoute);
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
        if (refocus) toggle.focus();
    }
    function onRoute() { close(false); }
    function open() {
        panel.hidden = false;
        panel.scrollTop = 0;
        toggle.setAttribute('aria-expanded', 'true');
        nav.classList.add('is-open');
        document.addEventListener('pointerdown', onOutside, true);
        window.addEventListener('hashchange', onRoute);
    }
    toggle.addEventListener('click', () => panel.hidden ? open() : close(false));
    nav.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !panel.hidden) { e.stopPropagation(); close(true); }
        if (section !== 'basel' || e.altKey || e.ctrlKey || e.metaKey ||
            !['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
        if (panel.hidden && (e.target !== toggle || !e.key.startsWith('Arrow'))) return;
        e.preventDefault();
        if (panel.hidden) open();
        const links = [...panel.querySelectorAll('a')];
        const i = links.indexOf(e.target);
        const last = links.length - 1;
        const index = e.key === 'Home' ? 0 : e.key === 'End' ? last :
            e.key === 'ArrowUp' ? (i <= 0 ? last : i - 1) : (i === last ? 0 : i + 1);
        links[index].focus();
    });
    nav.addEventListener('focusin', e => {
        if (!panel.hidden && e.target.closest('.br-nav-scope')) close(false);
    });
    nav.addEventListener('focusout', e => {
        if (!panel.hidden && e.relatedTarget && !nav.contains(e.relatedTarget)) close(false);
    });
    panel.addEventListener('click', e => {
        const a = e.target.closest('a');
        if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (a.hasAttribute('aria-current') && section === 'basel') e.preventDefault();
        close(true);
    });
    return { element: nav, sync };
}

const loaders = {
    national: () => import('./national.js').then(m => m.mountNational),
    coverage: () => import('./baselCoverage.js').then(m => m.mountCoverage),
    codes: () => import('./baselCodes.js').then(m => m.mountCodes),
    records: () => import('./baselEvidence.js').then(m => m.mountRecords),
    classification: () => import('./baselClassification.js').then(m => m.mountClassification),
    facilities: () => import('./baselFacilities.js').then(m => m.mountFacilities),
    transit: () => import('./baselTransit.js').then(m => m.mountTransit),
};

export async function showReport(root, params, names, current, replace, syncNav) {
    const view = reportView(params);
    if (Object.hasOwn(consultations, view)) {
        const { showConsultations } = await import('./negotiations.js');
        return showConsultations(root, view, consultations[view], params, current, replace);
    }
    if(Object.hasOwn(pops,view)){
        const {showPops}=await import('./pops.js');
        return showPops(root,view,pops[view][1],params,names,current,replace);
    }
    let mount, data;
    try {
        [mount, data] = await Promise.all([loaders[view](), loadReports(view === 'national' ? 'coverage' : view, names)]);
    } catch (err) {
        if (!current()) return;
        const retry = h('button', 'br-retry', 'Retry');
        retry.type = 'button';
        retry.addEventListener('click', async () => {
            if (!current()) return;
            retry.disabled = true;
            try {
                await showReport(root, params, names, current, replace, syncNav);
            } catch (e) {
                console.error(e);
                if (current() && retry.isConnected) retry.disabled = false;
            }
            if (!current()) return;
            // Return control to the heading of whichever view is now shown (new page or error again).
            const heading = root.querySelector('#comparison-h');
            if (heading) heading.focus({ preventScroll: true });
        });
        const message = view === 'records' ? 'Waste records unavailable. No counts are shown. Please try again.'
            : `${reportTitle(params)} could not be loaded. No figures are shown. Please try again.`;
        const alert = h('div', 'br-error', h('p', '', message),
            retry, h('p', '', link('Official Basel national reports list', 'https://www.basel.int/Procedures/NationalReporting/tabid/1332/Default.aspx')));
        alert.setAttribute('role', 'alert');
        const errTitle = h('h1', '', reportTitle(params));
        errTitle.id = 'comparison-h';
        errTitle.tabIndex = -1;
        root.replaceChildren(h('div', 'br-page br-national', errTitle, alert));
        return;
    }
    if (!current()) return;
    // The Basel roster includes reporting parties missing from trade metadata.
    syncNav(params, Object.fromEntries(data.countries.map(c => [c.iso, c.name])));
    const title = h('h1', '', reportTitle(params));
    title.id = 'comparison-h';
    title.tabIndex = -1;
    const body = h('div', 'br-body');
    const source = link('Basel Convention national reports', 'https://www.basel.int/Countries/NationalReporting/ReportingDashboard/tabid/8105/Default.aspx');
    const foot = h('footer', 'br-source', source, ' · Extracted ' + longDate(data.extracted) + ' · 2025 reporting is incomplete.');
    root.replaceChildren(h('div', 'br-page br-national', title, body, foot));
    if (view === 'classification') {
        const references = h('details', 'br-ref',
            h('summary', '', 'Official classifications and comparison limits'),
            h('p', '', 'The diagram shows entries on the same report row. Each jurisdiction defines its own codes. Equal strings across countries can have different meanings.'),
            h('p', '', link('Basel entries', 'https://www.basel.int/Portals/4/download.aspx?d=UNEP-CHW-IMPL-CONVTEXT.English.pdf'),
                ' · A1160 covers waste lead-acid batteries. A1170 includes unsorted and certain other battery wastes. B1090 applies to specified waste batteries subject to exclusions.'),
            h('p', '', link('HS 2022, Chapter 85', 'https://www.wcoomd.org/-/media/wco/public/global/pdf/topics/nomenclature/instruments-and-tools/hs-nomenclature-2022/2022/1685_2022e.pdf?la=en#page=19'),
                ' · ', link('Compare A1160 with HS 8549.11', '#compare=2024'),
                ' for lead-acid waste. HS 8549.13 spans multiple chemistries. No one-to-one conversion is assumed.'),
            h('p', '', link('EU waste list guidance', 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=oj%3AJOC_2018_124_R#page=62'),
                ' · 19 12 11* covers a broader group of hazardous residues from mechanical treatment. ',
                link('EU Decision 2025/934', 'https://eur-lex.europa.eu/eli/dec_del/2025/934/oj/eng'),
                ' introduces 19 14 02* for specific lithium-based electrode mixtures from 9 November 2026. The reports shown here predate that change.'));
        foot.before(references);
    }
    mount(body, data, params, state => {
        if (current()) replace(new URLSearchParams({ reports: view, ...state }));
    });
}
