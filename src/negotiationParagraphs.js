import { draftSymbol, explain } from './readingAid.js';
import { h, link } from './reportTools.js';
import { redlinePairs } from './redlinePairs.js';
import { renderRedline } from './negotiationRedline.js';
import './styles/redline.css';

const list = v => (Array.isArray(v) ? v : []);
const text = v => (typeof v === 'string' ? v.trim() : '');
const isLinkable = url => /^(https:\/\/|#)/.test(text(url));
const hash = (view, extra) => '#' + new URLSearchParams({ reports: view, ...extra });
const paragraphs = value => text(value).split(/\n+/).filter(Boolean);
const refLabel = side => text(side?.label) || 'unlabelled';
const refKey = side => {
    const key = `${text(side?.symbol)}|${text(side?.label)}`;
    return key === '|' ? '' : key;
};

const groupName = stream => stream === 'OWB' ? 'Other waste batteries' : 'Waste lead-acid batteries';

// Other pairs in the same guideline that share this pair's July or October paragraph.
function sharedPairs(ordered, pair, side) {
    const key = refKey(pair[side]);
    if (!key) return [pair];
    return ordered.filter(p => p.stream === pair.stream && refKey(p[side]) === key);
}

export function mountParagraphs(body, data, params, update) {
    const redline = params.get('reports') === 'redline';
    const initialChange = Number(params.get('change'));
    let change = Number.isSafeInteger(initialChange) && initialChange > 0 ? initialChange - 1 : 0;
    let mode = params.get('mode') === 'split' ? 'split' : 'inline';
    const ordinary = list(data?.pairs).filter(p => p && text(p.id));
    const pairs = redline ? redlinePairs(ordinary) : ordinary;
    const issues = new Map(list(data?.issues).map(issue => [issue.id, issue]));
    const documents = new Map(list(data?.documents).map(doc => [doc.id, doc]));

    const root = h('div', redline ? 'ng-paragraphs rl-page' : 'ng-paragraphs');
    body.append(root);

    if (!pairs.length) {
        root.append(h('p', 'ng-muted', 'No paragraph pairs are available.'));
        return;
    }

    const groups = new Map();
    for (const pair of pairs) {
        const stream = text(pair.stream);
        if (!groups.has(stream)) groups.set(stream, []);
        groups.get(stream).push(pair);
    }
    const ordered = [...groups.values()].flat();

    const requestedId = text(params?.get('pair'));
    const requested = ordered.find(p => p.id === requestedId || p.originalIds?.includes(requestedId));
    let current = requested || ordered[0];
    let notFound = Boolean(requestedId) && !requested;
    if (notFound) change = 0;

    // Rail with every pair, grouped by guideline. Built once so focus stays on the pressed button.
    const railButtons = new Map();
    const rail = h('nav', 'ng-rail ng-pair-rail');
    rail.setAttribute('aria-label', 'Paragraph pairs by guideline');
    for (const [stream, items] of groups) {
        const buttons = items.map(pair => {
            const button = h('button', 'ng-choice',
                h('span', 'ng-pair-title', text(pair.title) || pair.id),
                h('span', 'ng-pair-meta', `${refLabel(pair.source)} → ${refLabel(pair.dest)}`),
                pair.alternative && h('span', 'ng-tag', 'Alternative'));
            button.type = 'button';
            button.addEventListener('click', () => select(pair, { scroll: true }));
            railButtons.set(pair.id, button);
            return button;
        });
        const details = h('details', 'ng-pair-group',
            h('summary', null, `${groupName(stream)} (${items.length})`),
            h('div', 'ng-pair-choices', buttons));
        details.open = true;
        rail.append(details);
    }

    const previous = h('button', 'ng-action ng-pair-step', '← Previous');
    const next = h('button', 'ng-action ng-pair-step', 'Next →');
    previous.type = next.type = 'button';
    previous.setAttribute('aria-label','Previous paragraph pair');
    next.setAttribute('aria-label','Next paragraph pair');
    previous.title = 'Previous paragraph pair';
    next.title = 'Next paragraph pair';
    previous.replaceChildren('←', h('span','ng-pair-step-text',' Previous'));
    next.replaceChildren(h('span','ng-pair-step-text','Next '),'→');
    previous.addEventListener('click', () => select(ordered[ordered.indexOf(current) - 1]));
    next.addEventListener('click', () => select(ordered[ordered.indexOf(current) + 1]));
    const position = h('span', 'ng-count ng-pair-position');
    position.setAttribute('aria-live', 'polite');
    const selector = h('select', 'ng-compact-pair');
    selector.setAttribute('aria-label', 'Paragraph or table entry');
    for (const pair of ordered) {
        const option = h('option', '', `${pair.stream} · ${pair.source.label} → ${pair.dest.label}`);
        option.title = pair.title;
        if (option.textContent.length > 22) option.dataset.long = 'true';
        option.value = pair.id;
        selector.append(option);
    }
    selector.addEventListener('change', () => select(ordered[selector.selectedIndex]));
    const toolbar = h('div', 'ng-toolbar ng-pair-toolbar', previous, next, position);
    toolbar.setAttribute('role', 'group');
    toolbar.setAttribute('aria-label', 'Step through pairs');

    const content = h('div', 'ng-pair-content');
    const panel = h('div', 'ng-panel ng-pair-panel', content);
    root.append(h('div', 'ng-grid ng-pair-layout', h('div','ng-pair-sidebar', selector, toolbar, rail), panel));

    function renderSide(period, side) {
        const label = text(side?.label);
        const page = text(side?.page);
        const symbol = text(side?.symbol);
        const textParas = paragraphs(side?.text);
        const footnote = paragraphs(side?.footnote);
        const section = h('section', 'ng-paper ng-pair-side',
            h('p', 'ng-label', period),
            h('h3', 'ng-pair-ref', label || 'Unlabelled paragraph', page && h('span', 'ng-muted', ` · page ${page}`)),
            symbol && h('p', 'ng-kicker ng-symbol', draftSymbol(symbol)),
            textParas.length
                ? h('div', 'ng-pair-text', textParas.map(p => h('p', null, p)))
                : h('p', 'ng-muted', 'No text supplied.'),
            footnote.length > 0 && h('div', 'ng-note ng-pair-footnote',
                h('p', 'ng-label', 'Footnote 3'),
                footnote.map(p => h('p', null, p))),
            isLinkable(side?.url)
                ? h('p', 'ng-pair-source', link(`PDF · page ${page} ↗`, side.url, 'ng-link'),
                    isLinkable(side.wordUrl) && [' · ', link('Marked Word draft ↗', side.wordUrl, 'ng-link')])
                : h('p', 'ng-muted ng-pair-source', 'No direct source link supplied.'));
        section.setAttribute('aria-label', period);
        return section;
    }

    function renderVariants(kind, heading, members) {
        if (members.length < 2) return null;
        const otherSide = kind === 'source' ? 'dest' : 'source';
        const period = kind === 'source' ? 'October' : 'July';
        const buttons = members.map(member => {
            const ref = refLabel(member[otherSide]).replace(/^Alt[.] /, 'Alternative ');
            const label = `${period} ${ref}${member.alternative && !ref.includes('Alternative') ? ' · alternative' : ''}`;
            const button = h('button', 'ng-pair-variant',
                h('span','ng-wide-label', label),
                h('span','ng-short-label', refLabel(member[otherSide]) + (member.alternative && !ref.includes('Alternative') ? ' (alt.)' : '')));
            button.title = label;
            button.setAttribute('aria-label',label);
            button.type = 'button';
            button.dataset.kind = kind;
            button.dataset.pair = member.id;
            button.setAttribute('aria-pressed', String(member.id === current.id));
            button.addEventListener('click', () => select(member, { variant: kind }));
            return button;
        });
        const group = h('div', 'ng-pair-variants', h('p', 'ng-label',
            h('span','ng-wide-label',heading),
            h('span','ng-short-label',(kind === 'source' ? 'October' : 'July') + ' versions for ' + heading.replace('Compare with ',''))),
            h('div', 'ng-toolbar', buttons));
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', heading);
        return group;
    }

    function renderRelated(pair) {
        const issue = issues.get(pair.issue);
        const examples = [...list(issue?.examples), ...list(issue?.references)];
        const section = h('section', 'ng-pair-related', h('h3', null, 'Related material'));

        if (issue) {
            section.append(
                h('p', 'ng-label', 'Issue Explorer'),
                h('p', null, link(`Open issue ${text(issue.title) || issue.id}`, hash('issues', { issue: issue.id }), 'ng-action')));
        } else {
            section.append(h('p', 'ng-muted', 'The issue for this pair is not in the issue list.'));
            return section;
        }

        if (!examples.length) {
            section.append(h('p', 'ng-muted', 'No library records are listed under this issue.'));
            return section;
        }

        const items = examples.map(example => {
            const doc = documents.get(example.doc);
            const filing = doc?.name === 'EU and its Member States' ? 'Party · One joint filing' : doc?.role;
            const meta = [example.doc, filing, doc?.round, doc?.period, text(example.locator), !example.summary && 'Source only'].filter(Boolean).join(' · ');
            return h('li', 'ng-pair-record',
                doc
                    ? link(text(doc.name) || doc.id, hash('library', { doc: doc.id }), 'ng-link')
                    : h('span', null, example.doc),
                ' ',
                h('span', 'ng-muted', doc ? meta : `${meta} · record not in library data`));
        });
        const details = h('details', 'ng-pair-records',
            h('summary', null, `Library records listed under this issue (${examples.length})`),
            h('p', 'ng-muted', 'These records are listed under the issue. They are not necessarily linked to this pair or to its wording.'),
            h('ul', 'ng-pair-record-list', items));
        details.open = examples.length <= 5;
        section.append(details);
        return section;
    }

    function saveSelection() {
        const state = { pair: current.id };
        if (redline && change > 0) state.change = String(change + 1);
        if (redline && mode === 'split') state.mode = mode;
        update(state);
    }

    function switchMode(nextMode) {
        if (nextMode === mode) return;
        mode = nextMode;
        saveSelection();
        render();
        content.querySelector(`button[data-mode="${mode}"]`)?.focus({preventScroll: true});
    }

    function render() {
        const pair = current;
        const heading = h('h2', 'ng-title ng-pair-heading', text(pair.title) || pair.id);
        heading.tabIndex = -1;
        const source = pair.source;
        const dest = pair.dest;
        const targetView = redline ? 'paragraphs' : 'redline';
        const targetPair = pair.originalIds?.includes(requestedId) ? requestedId : pair.originalIds?.[0] || pair.id;
        const destination = hash(targetView, {pair: targetPair});
        const tab = body.closest('#page-q')?.querySelector('.ng-nav a[href^="#reports=' + targetView + '"]');
        if (tab) tab.href = destination;
        const note = text(pair.note) && h('p','ng-note ng-pair-note',pair.note);
        if (note && redline && pair.id === 'owb-224') {
            note.classList.add('ng-context-note');
            // Emphasise only the quoted wording in the reading note. The two source texts stay intact.
            const fragments = pair.note.split(/(“[^”]+”)/);
            note.replaceChildren(...fragments.map((part,i) => i % 2 ? h('strong', null, part) : part));
        }
        content.replaceChildren(...[
            h('header', 'ng-pair-head',
                h('p', 'ng-kicker', explain(pair.stream), h('span','ng-wide-label',' · ', source.label, ' → ', dest.label),
                    /\bBM\b/.test(source.text + ' ' + dest.text) && [' · ', explain('BM'), ' = black mass'],
                    /\bLIBs\b/.test(source.text + ' ' + dest.text) && ' · LIBs = lithium-ion batteries'),
                h('div', 'ng-issue-bar', heading, link(redline ? 'Plain text' : 'View redline →', destination, 'ng-action ng-pair-switch')),
                pair.alternative && h('p', null, h('span', 'ng-tag', 'Alternative pairing'))),
            notFound && h('p', 'ng-note', 'The pair in the link was not found. The first pair is shown.'),
            note,
            renderVariants('source', `Compare with July ${refLabel(source)}`, sharedPairs(ordered, pair, 'source')),
            renderVariants('dest', `Compare with October ${refLabel(dest)}`, sharedPairs(ordered, pair, 'dest')),
            redline ? renderRedline(pair, mode, switchMode, change, index => {
                change = index;
                saveSelection();
            }) : h('div', 'ng-columns ng-pair-columns',
                renderSide('July 2026 draft', source),
                renderSide('October 2026 draft', dest)),
            renderRelated(pair)
        ].filter(Boolean));
    }

    function sync() {
        const index = ordered.indexOf(current);
        for (const [id, button] of railButtons) button.setAttribute('aria-pressed', String(id === current.id));
        selector.value = current.id;
        const row = railButtons.get(current.id);
        if (row && rail.clientHeight) {
            row.closest('details').open = true;
            const offset = row.getBoundingClientRect().top - rail.getBoundingClientRect().top;
            if (offset < 40 || offset + row.offsetHeight > rail.clientHeight) rail.scrollTop += offset - 48;
        }
        previous.disabled = index <= 0;
        next.disabled = index >= ordered.length - 1;
        position.replaceChildren(h('span','ng-wide-label',`Pair ${index + 1} of ${ordered.length}`),
            h('span','ng-short-label',`Pair ${index + 1}/${ordered.length}`));
    }

    function select(target, { scroll = false, variant = '' } = {}) {
        if (!target || target === current) return;
        const active = document.activeElement;
        const onStep = active === previous || active === next;
        change = 0;
        current = target;
        notFound = false;
        saveSelection();
        sync();
        render();

        // Keep focus on the control the reader used, even though some controls were rebuilt or disabled.
        if (onStep) {
            const other = active === previous ? next : previous;
            (active.disabled ? other : active).focus();
        } else if (variant) {
            const same = [...content.querySelectorAll('.ng-pair-variant')]
                .find(b => b.dataset.kind === variant && b.dataset.pair === target.id);
            (same || content.querySelector('.ng-pair-heading')).focus();
        }
        if (scroll && panel.getBoundingClientRect().top < 65) panel.scrollIntoView({ block: 'start' });
    }

    sync();
    render();
}
