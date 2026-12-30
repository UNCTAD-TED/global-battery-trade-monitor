import { h, link } from './reportTools.js';
import { draftSymbol } from './readingAid.js';
import { compareWording } from './redlineDiff.js';

const MODES = [['inline', 'Inline'], ['split', 'Side by side']];
const TYPE_LABEL = { differs: 'Wording differs', july: 'July only', october: 'October only' };

// Draft text is kept verbatim so each side reconstructs exactly. Metadata is trimmed.
const verbatim = v => (typeof v === 'string' ? v : '');
const meta = v => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const typeOf = run => (run.before && run.after ? 'differs' : run.before ? 'july' : 'october');

function renderRef(name, side) {
    const page = side.lastPage ? 'pp. ' + side.page + '–' + side.lastPage : 'p. ' + meta(side.page);
    const brackets = side.text.match(/[\[\]]/g)?.join('') || 'none';
    const symbol = meta(side?.symbol);
    const pdf = meta(side?.url);
    const word = meta(side?.wordUrl);
    const bracketLabel = side.labels ? side.labels.length + ' bracketed paragraphs' :
        brackets === ']' ? 'Unpaired ] in extract' : brackets === 'none' ? 'No brackets in extract' : 'Brackets in extract ' + brackets;
    const links = [
        pdf.startsWith('https://') && link(`PDF · ${page} ↗`, pdf, 'ng-link'),
        word.startsWith('https://') && link('Word ↗', word, 'ng-link')
    ].filter(Boolean);
    return h('div', 'rl-ref',
        h('p', 'ng-label', `${name} 2026`),
        h('h3', 'rl-ref-title', meta(side?.label) || 'Unlabelled paragraph'),
        symbol && h('p', 'ng-kicker ng-symbol', draftSymbol(symbol), h('span','rl-brackets', ' · ' + bracketLabel)),
        links.length
            ? h('p', 'rl-links', links.flatMap((a, i) => (i ? [' · ', a] : [a])))
            : h('p', 'ng-muted', 'No direct source link supplied.'));
}

// One difference. `sides` picks which of the two texts this view shows; a side with no text leaves an empty gap marker.
function renderChange(run, index, total, sides) {
    const type = typeOf(run);
    const el = h('span', 'rl-change',
        sides.includes('before') && run.before ? h('del', 'rl-del', run.before) : null,
        sides.includes('after') && run.after ? h('ins', 'rl-ins', run.after) : null);
    for (const node of el.children) {
        if (!node.textContent.trim()) {
            node.classList.add('rl-space');
            node.title = 'Spacing difference';
        }
    }
    el.dataset.change = index;
    el.dataset.type = type;
    if (el.firstChild) {
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', `Difference ${index + 1} of ${total}: ${TYPE_LABEL[type]}`);
    } else {
        el.classList.add('rl-gap');
        el.setAttribute('aria-hidden', 'true');
    }
    return el;
}

function renderDoc(label, runs, sides, total) {
    let index = 0;
    const doc = h('div', 'ng-paper rl-doc',
        h('div', 'rl-text', runs.map(run => {
            if (run.kind === 'bracket') {
                if (!sides.includes('before')) return null;
                const bracket = h('del', 'rl-bracket', run.before);
                bracket.title = 'July opening bracket. See the note on the October Word file.';
                return bracket;
            }
            return run.kind === 'change' ? renderChange(run, index++, total, sides) : run.before;
        })));
    doc.tabIndex = 0;
    doc.setAttribute('role', 'region');
    doc.setAttribute('aria-label', label);
    return doc;
}

// Scroll only the containers inside the redline, so the page itself does not move.
function scrollInside(root, mark) {
    for (let box = mark.parentElement; box && root.contains(box); box = box.parentElement) {
        if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY)) {
            const m = mark.getBoundingClientRect();
            box.scrollTop += m.top - box.getBoundingClientRect().top - Math.max(5, (box.clientHeight - m.height) / 2);
            return;
        }
    }
}

function renderPassages(pair) {
    const root = h('div', 'rl rl-block',
        h('p', 'rl-explain', 'Compared as whole passages. The wording or structure differs too much for reliable word alignment.'),
        h('div', 'rl-columns', [pair.source, pair.dest].map((side, i) => {
            const name = i ? 'October' : 'July';
            const lines = side.text.split('\n\n').map((text, j) => {
                const line = h('span', 'rl-line', text);
                if (side.labels) {
                    line.dataset.label = side.labels[j];
                    line.setAttribute('role', 'group');
                    line.setAttribute('aria-label', side.labels[j]);
                }
                return line;
            });
            const doc = h('div', 'ng-paper rl-doc', h('div', 'rl-text', lines.flatMap((line,j) => j ? ['\n\n', line] : [line])));
            doc.tabIndex = 0;
            doc.setAttribute('role', 'region');
            doc.setAttribute('aria-label', name + ' draft text');
            return h('section', 'rl-col rl-col-' + name.toLowerCase(), renderRef(name, side), doc);
        })));
    root.dataset.mode = 'passages';
    root.dataset.pair = pair.id;
    return root;
}

export function renderRedline(pair, mode, onMode, selected = 0, onSelect = () => {}) {
    if (pair.passage) return renderPassages(pair);
    const view = mode === 'split' ? 'split' : 'inline';
    const julyText = verbatim(pair?.source?.text);
    const octoberText = verbatim(pair?.dest?.text);
    const runs = compareWording(pair.id, julyText, octoberText);
    if (pair.id === 'owb-11' && runs[0]?.before === '[' && runs[0].after === '') {
        runs[0].kind = 'bracket';
    }
    const joined = key => runs.map(run => run[key]).join('');
    const intact = joined('before') === julyText && joined('after') === octoberText;
    const changes = intact ? runs.filter(run => run.kind === 'change') : [];
    const total = changes.length;

    const modeButtons = MODES.map(([value, label]) => {
        const button = h('button', 'ng-action rl-mode', value === 'split'
            ? [h('span','ng-wide-label',label),h('span','ng-short-label','Stacked')]
            : label);
        button.type = 'button';
        button.dataset.mode = value;
        button.setAttribute('aria-pressed', String(value === view));
        button.addEventListener('click', () => value !== view && onMode(value));
        return button;
    });
    const modes = h('div', 'rl-modes', modeButtons);
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'View');

    const legend = h('ul', 'rl-legend',
        h('li', 'rl-key rl-key-july', h('span', 'rl-sample', 'July text')),
        h('li', 'rl-key rl-key-october', h('span', 'rl-sample', 'October text')),
        h('li', 'rl-key', h('span', 'rl-sample rl-key-current', 'Selected change')));
    legend.setAttribute('aria-label', 'Legend');

    const previous = h('button', 'ng-action rl-step rl-prev', '←');
    const next = h('button', 'ng-action rl-step rl-next', '→');
    previous.type = next.type = 'button';
    const position = h('span', 'ng-count rl-position');
    const kind = h('span', 'rl-type');
    const status = h('span', 'rl-status', h('span','rl-counter', 'Change ',position), ' ', kind);
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    previous.setAttribute('aria-label','Previous difference');
    next.setAttribute('aria-label','Next difference');
    previous.title = 'Previous difference';
    next.title = 'Next difference';
    const nav = h('div', 'rl-nav', previous, status, next);
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Differences');

    const refs = [renderRef('July', pair?.source), renderRef('October', pair?.dest)];
    let content;
    if (!intact) {
        content = [h('p', 'ng-note rl-error', 'The comparison could not be displayed for this pair.'), h('div', 'rl-sources', refs)];
    } else if (view === 'split') {
        content = h('div', 'rl-columns',
            h('section', 'rl-col rl-col-july', refs[0], renderDoc('July draft text', runs, ['before'], total)),
            h('section', 'rl-col rl-col-october', refs[1], renderDoc('October draft text', runs, ['after'], total)));
    } else {
        content = [h('div', 'rl-sources', refs), renderDoc('July and October draft text with differences marked', runs, ['before', 'after'], total)];
    }

    const footnoteText = verbatim(pair?.dest?.footnote).trim();
    let footnote = null;
    if (footnoteText) {
        footnote = h('div', 'ng-note rl-footnote',
            h('p', 'ng-label', 'October footnote 3'),
            h('p', 'ng-muted', 'October only, after the final full stop and before the closing bracket. This draft note is outside the comparison and does not establish a Convention rule.'),
            h('div', 'rl-text', footnoteText));
        footnote.setAttribute('role', 'group');
        footnote.setAttribute('aria-label', 'October footnote 3, not part of the comparison');
    }

    const root = h('div', `rl rl-${view}`,
        h('div', 'ng-toolbar rl-toolbar', modes, total > 0 && [legend, nav]),
        intact && !total ? h('p', 'ng-note rl-unchanged', 'No text differences in this excerpt. Text outside the excerpt was not compared.') : null,
        content,
        footnote);
    root.dataset.mode = view;
    if (pair?.id) root.dataset.pair = pair.id;

    let current = 0;

    // Both columns share a change index in split mode, so the matching blocks are highlighted together.
    function activate(index, initial = false) {
        if (index < 0 || index >= total) return;
        current = index;
        if (!initial) onSelect(index);
        for (const el of root.querySelectorAll('.rl-current')) {
            el.classList.remove('rl-current');
            el.removeAttribute('aria-current');
        }
        const marks = root.querySelectorAll(`.rl-change[data-change="${index}"]`);
        for (const el of marks) {
            el.classList.add('rl-current');
            el.setAttribute('aria-current', 'true');
        }
        position.textContent = `${index + 1} of ${total}`;
        const run = changes[index];
        kind.textContent = (run.before + run.after).trim() ? TYPE_LABEL[typeOf(run)] : 'Spacing';
        previous.disabled = index <= 0;
        next.disabled = index >= total - 1;

        // A button that just became disabled would drop keyboard focus; hand it to the other one.
        const active = document.activeElement;
        if (active === next && next.disabled) previous.focus();
        else if (active === previous && previous.disabled) next.focus();

        // Not attached yet on first render, so wait for layout and keep the scroll inside the redline.
        const scrollMarks = () => {
            marks.forEach(el => scrollInside(root, el));
            if (!initial) {
                const visible = Array.from(marks).find(el => !el.classList.contains('rl-gap'));
                visible?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
        };
        if (initial) requestAnimationFrame(scrollMarks);
        else scrollMarks();
    }

    previous.addEventListener('click', () => activate(current - 1));
    next.addEventListener('click', () => activate(current + 1));
    root.addEventListener('click', event => {
        const mark = event.target.closest('.rl-change');
        if (mark) activate(Number(mark.dataset.change));
    });

    if (total) activate(selected >= 0 && selected < total ? selected : 0, true);
    else {
        position.textContent = 'No differences';
        previous.disabled = next.disabled = true;
    }
    return root;
}
