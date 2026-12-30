// Inline detail for one bar of the Basel vs UN Comtrade 2x2 chart. Shows the source and caveats of the clicked
// weight; for a positive Basel weight it lazily loads the matching national records. Never alters comparison data.
import './styles/routeInspector.css';
import { h, link } from './reportTools.js';
import { loadReports } from './reportData.js';

// field -> [source, table / basis, direction word, reporter role]
const LABEL = {
    bx: ['Basel national reports', 'Table 4', 'export', 'exporter'],
    bm: ['Basel national reports', 'Table 5', 'import', 'importer'],
    cx: ['UN Comtrade', 'exporter report', 'export', 'exporter'],
    cm: ['UN Comtrade', 'importer report', 'import', 'importer'],
};
const TOLERANCE = 0.000001;
const safeHttps = u => { try { const p = new URL(u); return p.protocol === 'https:' && !p.username && !p.password ? p.href : ''; } catch { return ''; } };

export function routeInspector({ r, nm, formatTonnes, baselDate, historyAvailable }) {
    const panel = h('section', 'ri-panel');
    panel.id = 'bc-inspector';
    panel.hidden = true;
    panel.tabIndex = -1;
    let current = null;   // { field, button, scope }
    let token = 0;        // invalidates late async results

    function setExpanded(button, on) {
        if (button?.isConnected) button.setAttribute('aria-expanded', String(on));
    }
    function onKey(e) {
        if (e.key !== 'Escape' || !current) return;
        e.preventDefault();
        e.stopPropagation();
        close(true);
    }
    function detach(c) {
        if (!c) return;
        c.scope.removeEventListener('keydown', onKey);
        c.scope.classList.remove('ri-compact');
    }
    function close(restore) {
        token++;
        const prev = current;
        current = null;
        panel.hidden = true;
        panel.classList.remove('ri-open');
        panel.replaceChildren();
        detach(prev);
        if (prev) {
            setExpanded(prev.button, false);
            if (restore && prev.button.isConnected) {
                prev.button.classList.add('ri-return');
                prev.button.addEventListener('blur', () => prev.button.classList.remove('ri-return'), { once: true });
                prev.button.focus({ focusVisible: true });
            }
        }
    }

    function fact(label, value) {
        return h('div', 'ri-fact', h('dt', 'ri-term', label), h('dd', 'ri-def', value));
    }

    function sourceLinks(field) {
        const isX = field === 'bx', year = r.year, pair = r.e + '-' + r.i;
        const url = safeHttps((isX ? r.xUrl : r.mUrl) || '');
        const side = isX ? 'X' : 'M';
        const items = [];
        if (url) items.push(h('li', null, link(`Official national report · ${nm(isX ? r.e : r.i)} ${year}`, url, 'ri-link')));
        else items.push(h('li', 'ri-muted', 'No official national report is linked for this side.'));
        items.push(h('li', null, link('See these A1160 records',
            `#reports=records&year=${year}&tag=A1160&pair=${encodeURIComponent(pair)}&side=${side}`, 'ri-link')));
        return h('ul', 'ri-links', items);
    }

    function retryBox(field, box, message) {
        const retry = h('button', 'ri-btn', 'Try again');
        retry.type = 'button';
        retry.addEventListener('click', () => loadRows(field, box));
        return h('div', null, h('p', 'ri-warn', message), retry);
    }

    async function loadRows(field, box) {
        const mine = ++token;
        box.replaceChildren(h('p', 'ri-muted', 'Loading national records…'));
        box.setAttribute('aria-busy', 'true');
        const side = field === 'bx' ? 'X' : 'M', value = r[field];
        let data;
        try {
            data = await loadReports('routeRows', {});
        } catch {
            if (mine !== token || !box.isConnected) return;
            box.removeAttribute('aria-busy');
            box.replaceChildren(retryBox(field, box, 'The national records could not be loaded. The chart value is unchanged.'));
            return;
        }
        if (mine !== token || !box.isConnected) return;
        box.removeAttribute('aria-busy');
        if (baselDate && data?.extracted !== baselDate) {
            box.replaceChildren(h('p', 'ri-warn', 'The records are from a different Basel extraction than the chart, so they are not shown. The chart value is unchanged.'));
            return;
        }
        const rows = (data.records || []).filter(x => x.code === 'A1160' && x.ok && x.e === r.e && x.i === r.i
            && x.year === r.year && x.side === side && x.tonnes > 0);
        if (!rows.length) {
            box.replaceChildren(h('p', 'ri-warn', 'No matching records were found for this weight. The chart value is unchanged.'));
            return;
        }
        const sum = rows.reduce((s, x) => s + x.tonnes, 0);
        const out = [];
        if (Math.abs(sum - value) > TOLERANCE) {
            out.push(h('p', 'ri-warn', `These records add up to ${formatTonnes(sum)} t, not ${formatTonnes(value)} t. Check the source report.`));
        }
        const list = h('ul', 'ri-recs');
        for (const x of rows) {
            const href = `#reports=records&year=${r.year}&tag=A1160&pair=${encodeURIComponent(r.e + '-' + r.i)}&side=${side}&id=${encodeURIComponent(x.id)}`;
            list.append(h('li', 'ri-rec',
                h('span', 'ri-rec-t', x.text || 'No description'),
                h('span', 'ri-rec-m', x.section ? `Section ${x.section} · ` : '', h('strong', null, `${formatTonnes(x.tonnes)} t`), ' · ',
                    link('Open record', href, 'ri-link'))));
        }
        out.push(h('h4', 'ri-sub', `${rows.length} matching record${rows.length > 1 ? 's' : ''}`), list);
        box.replaceChildren(...out);
    }

    function render(field) {
        const [system, table, dir, role] = LABEL[field];
        const isBasel = field[0] === 'b', isX = field[1] === 'x';
        const v = r[field];
        const hasWeight = v > 0;
        const reporter = nm(isX ? r.e : r.i), partner = nm(isX ? r.i : r.e);
        const est = !isBasel && hasWeight && r.est === (isX ? 'x' : 'm');
        const closeBtn = h('button', 'ri-close', 'Close');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', () => close(true));
        const title = h('h3', 'ri-title', `${system} · ${dir} weight`);
        title.id = 'ri-title-' + field;
        panel.setAttribute('aria-labelledby', title.id);
        const head = h('div', 'ri-head', title, closeBtn);

        const source = isBasel
            ? `Waste code A1160 (spent lead-acid batteries) · ${table}, ${dir} report`
            : `HS 8549.11 (spent lead-acid batteries) · ${table}`;
        const facts = h('dl', 'ri-facts',
            fact('Source', source),
            fact('Reporter and partner', `${reporter} (${role}) · ${partner}`),
            fact('Year', r.year + (r.year === 2024 ? ' (provisional)' : '')),
            fact('Weight', hasWeight ? `${formatTonnes(v)} t` : (isBasel ? 'No matching weight' : 'No UN Comtrade weight')));

        const notes = h('div', 'ri-notes');
        if (isBasel) {
            notes.append(h('p', 'ri-note', 'Countries may count, time and classify waste differently, so weights can differ.'));
            const flags = (r.flags || []).filter(f => (isX ? /^Basel export/i : /^Basel import/i).test(String(f)) || !/^Basel (export|import)/i.test(String(f)));
            if (flags.length) notes.append(h('div', 'ri-flags', h('strong', null, 'Source note' + (flags.length > 1 ? 's' : '')),
                h('ul', null, flags.map(f => h('li', null, String(f))))));
        } else if (hasWeight) {
            notes.append(h('p', 'ri-note', est
                ? 'UN Comtrade estimated this weight.'
                : 'Only the weight used on the map carries an estimate flag. Other weights may also be estimates.'));
            notes.append(h('p', 'ri-note', 'Yearly total in tonnes. It does not show individual shipments.'));
        }
        notes.append(h('p', 'ri-note', hasWeight
            ? 'A difference between weights does not show illegal trade.'
            : 'No weight does not mean no trade.'));

        const body = [head, facts, notes];
        if (isBasel) {
            body.push(sourceLinks(field));
            if (hasWeight) {
                const box = h('div', 'ri-rows');
                body.push(box);
                loadRows(field, box);
            }
        } else if (historyAvailable) {
            const back = new URLSearchParams(location.hash.slice(1));
            back.set('compare', r.year);
            back.set('pair', r.e + '-' + r.i);
            body.push(h('p', 'ri-actions', link('Open trade pair history',
                '#p=SPENT_11&y=' + r.year + '&m=weight&v=map&s=GLOBAL&route=' + r.e + '-' + r.i
                + '&comparison=' + encodeURIComponent(back.toString()), 'ri-link')));
        } else {
            body.push(h('p','ri-muted','This route has no separate entry in the trade map.'));
        }
        panel.replaceChildren(...body);
    }

    function onInspect(field, button) {
        if (!LABEL[field]) return;
        if (current && current.field === field && current.button === button) { close(true); return; }
        if (current) { setExpanded(current.button, false); detach(current); token++; }
        // Escape is handled on the detail section that holds this chart, never on document.
        const scope = button.closest('.bc-detail') || panel;
        current = { field, button, scope };
        scope.addEventListener('keydown', onKey);
        scope.classList.add('ri-compact');
        button.setAttribute('aria-controls', 'bc-inspector');
        setExpanded(button, true);
        const wasHidden = panel.hidden;
        panel.hidden = false;
        render(field);
        if (wasHidden) {
            panel.classList.remove('ri-open');
            void panel.offsetWidth;
            panel.classList.add('ri-open');
        }
        // Keyboard users land on the panel (title announced via aria-labelledby); Escape or Close returns to the bar.
        panel.focus({ preventScroll: true });
        const box = panel.getBoundingClientRect();
        if (box.top < 0 || box.bottom > (window.innerHeight || document.documentElement.clientHeight)) {
            panel.scrollIntoView({ block: 'nearest' });
        }
    }

    return { panel, onInspect, dispose: () => close(false) };
}
