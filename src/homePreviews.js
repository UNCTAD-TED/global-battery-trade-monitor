import { h, link } from './reportTools.js';
import { loadConsultations } from './consultationData.js';
import './styles/homePreviews.css';

// Home task previews. The trade preview is markup owned by flowIntro and is never touched.
// The other three load their figures only after an intentional hover or focus, then cache them.
const FIRST_YEAR = 2016, LAST_FULL_YEAR = 2024;
const SOURCES = {
    basel: 'data/basel-coverage.json',
    pops: 'data/pops-parties.json'
};
const FEATURED = ['owb-224', 'owb-248', 'owb-265'];
const HOVER_DELAY = 130;

const nf = new Intl.NumberFormat('en');
const text = v => (typeof v === 'string' ? v.trim() : '');

function getJSON(url) {
    return fetch(url).then(r => {
        if (!r.ok) throw new Error(url + ' unavailable');
        return r.json();
    });
}

function head(title, scope) {
    return h('header', 'hp-head', h('h3', 'hp-title', title), h('p', 'hp-scope', scope));
}

function action(label, href) {
    return h('p', 'hp-action', link(label, href), h('span', 'hp-arrow'));
}

// Clickable column chart. Each item: {label, value, href, aria, partial}.
function barChart(items, max, caption) {
    const list = h('ol', 'hp-bars');
    items.forEach((item, i) => {
        const a = link('', item.href, 'hp-bar' + (item.partial ? ' is-partial' : ''));
        a.setAttribute('aria-label', item.aria);
        a.style.setProperty('--h', (max ? Math.max(item.value / max, item.value ? .02 : 0) : 0).toFixed(4));
        a.style.setProperty('--i', i);
        a.append(h('span', 'hp-bar-n', nf.format(item.value)), h('span', 'hp-bar-fill'), h('span', 'hp-bar-l', item.label));
        list.append(h('li', item.partial ? 'hp-partial' : '', a));
    });
    return h('div', 'hp-chart', list, caption && h('p', 'hp-note', caption));
}

const BASEL_DATE = /^\d{2}\/\d{2}\/\d{4}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Parties with a submission date per year. Cells are arrays addressed through data.fields,
// never by property name or by position in data.years. Anything unexpected throws, so the
// panel falls back to the plain link instead of showing mismatched zeros.
function baselPreview(data) {
    const fields = Array.isArray(data?.fields) ? data.fields : [];
    const countries = Array.isArray(data?.countries) ? data.countries : [];
    const yi = fields.indexOf('year'), di = fields.indexOf('date');
    if (yi < 0 || di < 0 || !countries.length) throw new Error('Unexpected coverage layout');
    const byYear = new Map();
    for (const c of countries) {
        if (!c || !Array.isArray(c.cells)) throw new Error('Unexpected country cells');
        const id = text(c.iso) || text(c.name);
        for (const cell of c.cells) {
            if (!Array.isArray(cell)) throw new Error('Unexpected cell');
            const year = cell[yi];
            if (!Number.isInteger(year)) throw new Error('Unexpected year');
            if (!byYear.has(year)) byYear.set(year, new Set());
            const date = cell[di];
            if (!id || typeof date !== 'string' || (date && !BASEL_DATE.test(date))) throw new Error('Unexpected submission');
            if (date) byYear.get(year).add(id);
        }
    }
    const full = [];
    for (let y = FIRST_YEAR; y <= LAST_FULL_YEAR; y++) {
        if (!byYear.has(y)) throw new Error('Missing year ' + y);
        full.push({ year: y, value: byYear.get(y).size });
    }
    if (!full.some(d => d.value)) throw new Error('No dates');
    const part = byYear.has(LAST_FULL_YEAR + 1) ? { year: LAST_FULL_YEAR + 1, value: byYear.get(LAST_FULL_YEAR + 1).size } : null;
    const items = full.map(d => ({
        label: String(d.year), value: d.value,
        href: `#reports=coverage&year=${d.year}`,
        aria: `${d.year}: ${nf.format(d.value)} parties with a submission date. Open coverage for ${d.year}.`
    }));
    return [
        head('Parties with a submission date', `${FIRST_YEAR}–${LAST_FULL_YEAR}, by year.`),
        barChart(items, Math.max(...full.map(d => d.value))),
        h('p', 'hp-note', 'Select a year to open coverage.'),
        part && h('p', 'hp-partial-link', link(`${part.year} (partial year): ${nf.format(part.value)} parties so far`, `#reports=coverage&year=${part.year}`)),
        action('Open the country-by-year matrix', '#reports=coverage')
    ];
}

function popsPreview(data) {
    const [fields, ...rows] = data?.tables?.countries || [];
    if (!Array.isArray(fields) || !rows.length) throw new Error('Empty parties');
    const items = [1, 2, 3, 4, 5, 6].map(n => {
        const col = fields.indexOf('c' + n);
        if (col < 0) throw new Error('Missing cycle column');
        const value = rows.filter(r => Array.isArray(r) && typeof r[col] === 'string' && ISO_DATE.test(r[col])).length;
        return {
            label: 'Cycle ' + n, value, partial: n === 6,
            href: `#reports=pops&cycle=${n}&show=submissions`,
            aria: `Cycle ${n}: ${nf.format(value)} parties with a submission date${n === 6 ? ', cycle in progress' : ''}. Open submissions for cycle ${n}.`
        };
    });
    if (!items.some(d => d.value)) throw new Error('No submission dates');
    return [
        head('Submissions by reporting cycle', `Parties with a Stockholm Convention submission date in each cycle.`),
        barChart(items, Math.max(...items.map(d => d.value)), 'Cycle 6 is partial.'),
        action('Open reporting cycles', '#reports=pops')
    ];
}

// Cite only the July paragraph here. October working labels may combine multiple numbering systems.
function guidelinesPreview(data) {
    const pairs = (Array.isArray(data?.pairs) ? data.pairs : []).filter(p => p && text(p.id) && text(p.title) && text(p.source?.label) && text(p.dest?.label));
    const picks = FEATURED.map(id => pairs.find(p => p.id === id)).filter(Boolean);
    if (picks.length < FEATURED.length) throw new Error('Featured pairs missing');
    return [
        head('July and October 2026 drafts', 'These passages are proposals. The final wording may change.'),
        h('ul', 'hp-rows', picks.map(p => {
            const a = link('', `#reports=redline&pair=${encodeURIComponent(p.id)}&mode=split`, 'hp-row');
            a.append(
                h('span', 'hp-row-t', text(p.title)),
                h('span', 'hp-row-l', `July draft · ${text(p.source.label)}`),
                h('span', 'hp-row-a', 'Compare wording →'));
            return h('li', '', a);
        })),
        action('Explore all issues', '#reports=issues')
    ];
}

const BUILD = { basel: baselPreview, pops: popsPreview, guidelines: guidelinesPreview };
const FALLBACK = {
    basel: ['Open the country-by-year matrix', '#reports=coverage'],
    pops: ['Open reporting cycles', '#reports=pops'],
    guidelines: ['Explore all issues', '#reports=issues']
};

export function initHomePreviews(home) {
    const rows = [...home.querySelectorAll('.hm-section[data-task]')];
    const panels = new Map([...home.querySelectorAll('[data-preview]')].map(p => [p.dataset.preview, p]));
    const cache = new Map();
    let active = rows.find(r => r.classList.contains('is-active'))?.dataset.task || rows[0]?.dataset.task;
    const compact = matchMedia('(max-width: 900px)');

    function render(key, panel, build) {
        if (panel.dataset.state === 'ready') return;
        panel.dataset.state = 'loading';
        panel.setAttribute('aria-busy', 'true');
        if (!panel.firstChild) panel.append(h('p', 'hp-note', 'Loading…'));
        let promise = cache.get(key);
        if (!promise) {
            promise = (key === 'guidelines' ? loadConsultations() : getJSON(SOURCES[key])).then(BUILD[key]);
            cache.set(key, promise);
            promise.catch(() => cache.delete(key));
        }
        return promise.then(nodes => {
            panel.replaceChildren(...nodes.flat().filter(Boolean).map(n => n.cloneNode(true)));
            panel.dataset.state = 'ready';
        }, () => {
            // No numbers on failure: just the plain link, and a retry on the next intentional visit.
            const [label, href] = FALLBACK[key];
            panel.replaceChildren(h('p', 'hp-note', 'Figures could not be loaded.'), action(label, href));
            panel.dataset.state = 'failed';
        }).finally(() => panel.removeAttribute('aria-busy'));
    }

    function show(key) {
        if (compact.matches) key = 'trade';
        if (!panels.has(key)) return;
        active = key;
        rows.forEach(r => r.classList.toggle('is-active', r.dataset.task === key));
        panels.forEach((p, k) => { p.hidden = k !== key; });
        const panel = panels.get(key);
        if (key !== 'trade' && BUILD[key] && panel.dataset.state !== 'ready') {
            if (panel.dataset.state !== 'loading') return render(key, panel);
            return cache.get(key)?.catch(() => {});
        }
    }
    compact.addEventListener('change', () => show('trade'));

    const focusInPanel = () => [...panels.values()].some(p => p.contains(document.activeElement));
    const firstTarget = panel => panel.querySelector('a[href], button, [tabindex]:not([tabindex="-1"])');
    const lastFocus = new Map();

    for (const row of rows) {
        const key = row.dataset.task;
        let hoverTimer = 0;
        const cancel = () => { clearTimeout(hoverTimer); hoverTimer = 0; };
        // Mouse only, and only after real movement over the row: a pointer at rest under a changing
        // layout never switches the preview. Leaving before the delay cancels the switch.
        row.addEventListener('pointermove', e => {
            if (compact.matches || e.pointerType !== 'mouse' || key === active || hoverTimer) return;
            hoverTimer = setTimeout(() => {
                hoverTimer = 0;
                if (!focusInPanel()) show(key);   // never hide a chart the user is focused in
            }, HOVER_DELAY);
        });
        row.addEventListener('pointerleave', cancel);
        row.addEventListener('focusin', e => { cancel(); lastFocus.set(key, e.target); show(key); });
        // ArrowRight enters this task's own preview; ArrowLeft in the preview returns to the task.
        row.addEventListener('keydown', e => {
            if (compact.matches || e.key !== 'ArrowRight' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (!e.target.closest('a, button, summary, [tabindex]')) return;
            const panel = panels.get(key);
            if (!panel) return;
            e.preventDefault();
            lastFocus.set(key, e.target);
            Promise.resolve(show(key)).then(() => {
                if (compact.matches || document.activeElement !== e.target) return;
                const t = firstTarget(panel);
                if (t && !panel.hidden) t.focus({ focusVisible: true });
            });
        });
    }
    panels.forEach((panel, key) => panel.addEventListener('keydown', e => {
        if (compact.matches || e.key !== 'ArrowLeft' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const back = lastFocus.get(key);
        const target = back && back.isConnected ? back : rows.find(r => r.dataset.task === key)?.querySelector('a, button, [tabindex]');
        if (!target) return;
        e.preventDefault();
        target.focus({ focusVisible: true });
    }));
    return { select: show };
}
