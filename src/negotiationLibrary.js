import { h, link, downloadCSV } from './reportTools.js';
import { libraryFileId, explain } from './readingAid.js';
import { libraryIndex, searchLibrary, guidelines, fold, unique } from './librarySearch.js';

const SIZE = 8;
const https = value => value?.startsWith('https://');
function button(label, css, onClick) {
    const el = h('button', css, label);
    el.type = 'button';
    el.addEventListener('click', onClick);
    return el;
}

// Build marks from original grapheme boundaries, never from offsets into folded text.
function highlight(text, terms) {
    if (!text || !terms.length) return text;
    const source = fold(text);
    const offsets = [];
    for (const match of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
        for (let i = 0; i < fold(match[0]).length; i++) offsets.push(match.index);
    }
    offsets.push(text.length);
    const pieces = [];
    let cursor = 0;
    for (let i = 0; i < source.length; i++) {
        const term = terms.find(t => source.startsWith(t, i));
        if (!term) continue;
        const end = offsets[i + term.length];
        pieces.push(text.slice(cursor, offsets[i]), h('mark', '', text.slice(offsets[i], end)));
        cursor = end;
        i += term.length - 1;
    }
    return [...pieces, text.slice(cursor)];
}

function download(entries, date) {
    const headers = [
        'File ID', 'Listing row', 'Stream', 'Period', 'Round', 'Role as listed', 'Name', 'Format', 'Language',
        'File URL', 'Listing URL', 'Call draft', 'Call draft URL', 'SHA-256', 'Notes', 'Listed duplicates', 'Cited by issue IDs'
    ];
    const rows = entries.map(({ doc, groups }) => [
        doc.id, doc.row, doc.stream, doc.period, doc.round, doc.role, doc.name, doc.format, doc.language,
        doc.url, doc.indexUrl, doc.draft, doc.draftUrl, doc.sha256,
        doc.notes.join(' | '), doc.duplicates.join(' | '), groups.map(g => g.issue.id).join(' | ')
    ]);
    downloadCSV(`battery-negotiation-library-${date}.csv`, headers, rows);
}

function issueSection({ issue, notes }, index, terms, commentary) {
    const mark = text => highlight(text, terms);
    const pairs = issue.pairs.map(id => index.pairs.get(id)).filter(Boolean);
    return h('section', 'lib-section',
        h('h3', '', link(issue.title, '#reports=issues&issue=' + encodeURIComponent(issue.id))),
        notes.map(note => h('div', 'lib-note',
            note.excerpt ? [
                h('p', 'lib-label', 'Source excerpt'),
                h('blockquote', '', '“', mark(note.excerpt), '”')
            ] : h('p', 'lib-label', 'Source reference only'),
            h('p', 'lib-locator', https(note.url) && note.url.includes('#page=')
                ? link([mark(note.locator), ' ↗'], note.url) : mark(note.locator)),
            note.caution && h('p', 'lib-caution', h('strong', '', 'Monitor note · '), note.caution),
            note.summary && h('details', '', h('summary', '', 'Monitor summary'),
                h('p', '', commentary ? mark(note.summary) : note.summary),
                note.reason && h('p', 'lib-reason-given', note.reason))
        )),
        commentary && h('details', '', h('summary', '', 'Monitor context'),
            h('p', '', mark(issue.question)), h('p', '', mark(issue.context))),
        pairs.length > 0 && h('div', 'lib-pairs', h('strong', '', 'Compare paragraphs'),
            pairs.map(pair => link(pair.title + ' · ' + pair.dest.label,
                '#reports=paragraphs&pair=' + encodeURIComponent(pair.id))))
    );
}

function fileDetails(doc) {
    const rows = [['Monitor file ID', doc.id], ['Listing row', doc.row], ['Guideline', doc.stream],
        ['Period', doc.period], ['Round', doc.round], ['Role as listed', doc.role],
        ['Format', doc.format], ['Language', doc.language], ['SHA-256', doc.sha256]];
    return h('details', 'lib-section', h('summary', '', 'Draft and file details'),
        doc.draft && h('div', 'lib-note', h('strong', '', 'Draft linked in the call for comments'),
            h('p', '', https(doc.draftUrl) ? link(doc.draft + ' ↗', doc.draftUrl) : doc.draft),
            h('p', 'lib-caution', 'The attachment may refer to a different edition.')),
        h('dl', '', rows.filter(([, v]) => v).map(([key, value]) =>
            h('div', '', h('dt', '', key), h('dd', '', value)))));
}

export function mountLibrary(body, data, params, update) {
    const index = libraryIndex(data);
    const narrow = window.matchMedia('(max-width:780px)');
    const phone = () => narrow.matches;
    const scroll = body.closest('#pages');
    const count = entries => entries.length + (entries.length === 1 ? ' attachment' : ' attachments');
    const requested = params.get('doc') || '';
    const state = {
        q: (params.get('q') || '').slice(0, 200),
        sort: params.get('sort') === 'name' ? 'name' : '',
        commentary: params.get('commentary') === '1' ? '1' : ''
    };
    const invalidFilters = [];
    const clean = new URLSearchParams(params);
    for (const [key, title, options] of index.filters) {
        const value = params.get(key);
        if (value && !options.some(([v]) => v === value)) {
            invalidFilters.push(title);
            clean.delete(key);
        }
        state[key] = value || '';
    }
    if (invalidFilters.length) {
        // A stale facet must not turn a shared selection into an unfiltered export.
        const notice = h('p', 'lib-alert', 'Unrecognized filters in this link. Check ' + invalidFilters.join(', ') + '.');
        notice.setAttribute('role', 'alert');
        clean.delete('page');
        clean.set('reports', 'library');
        const retry = link('Remove unrecognized filters', '#' + clean, 'ng-link');
        body.append(h('div', 'ng-library', notice, retry));
        return;
    }
    let chosen = requested;
    let page = Math.max(0, (parseInt(params.get('page'), 10) || 1) - 1);
    let reading = !!requested && params.get('list') !== '1';
    let results, terms, selected;
    const root = h('div', 'ng-library');
    const input = h('input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 200;
    input.placeholder = 'Submitter, file ID, issue or excerpt';
    input.setAttribute('aria-label', 'Search submitters, file details, issues and excerpts');
    input.value = state.q;
    input.oninput = () => change('q', input.value);
    const withExcerpts = index.entries.filter(e => e.coverage === 'excerpt').length;
    const tagged = index.entries.filter(e => e.groups.length).length;
    const hint = h('span', 'lib-hint', `Only ${withExcerpts} of ${index.entries.length} files have searchable excerpts. `,
        h('strong', '', 'No full-text search.'));
    hint.id = 'lib-hint';
    input.setAttribute('aria-describedby', hint.id);
    const reset = button('Reset', 'ng-link lib-reset', clear);
    const csv = button('Export CSV', 'ng-link', () => download(results, data.date));
    const toggle = button('Filters', 'lib-toggle', () => expand(!root.classList.contains('filtering')));
    toggle.setAttribute('aria-controls', 'lib-filters');
    toggle.setAttribute('aria-expanded', 'false');
    const top = h('div', 'ng-library-toolbar', h('div', 'ng-library-search', input), toggle, hint, reset, csv);
    top.setAttribute('role', 'search');
    const applied = h('div', 'lib-applied');
    const filters = h('div', 'lib-filters');
    filters.id = 'lib-filters';
    const apply = button('', 'lib-apply', () => { expand(false); showResults(); });
    const status = h('h2', 'ng-library-status');
    status.tabIndex = -1;
    status.setAttribute('aria-live', 'polite');
    const sort = button('', 'ng-link', () => change('sort', state.sort ? '' : 'name'));
    const resultsHead = h('div', 'lib-head', status, sort);
    const scope = h('p', 'lib-scope');
    const alert = h('p', 'lib-alert');
    const rows = h('tbody');
    const table = h('table', 'lib-results',
        h('thead', '', h('tr', '', ['Submitter', 'Consultation', 'File'].map(name => h('th', '', name)))), rows);
    table.setAttribute('aria-label', 'Consultation attachments');
    const empty = h('div', 'ng-library-empty');
    const prev = button('←', 'lib-step', () => step(-1));
    const next = button('→', 'lib-step', () => step(1));
    prev.setAttribute('aria-label', 'Previous attachments');
    next.setAttribute('aria-label', 'Next attachments');
    const range = h('select');
    range.setAttribute('aria-label', 'Jump to attachment range');
    range.onchange = () => step(range.selectedIndex - page);
    const pager = h('div', 'lib-pager', prev, range, next);
    const detail = h('article', 'ng-library-detail');
    const resultsPanel = h('div', 'lib-list', resultsHead, scope, alert, table, empty, pager);
    const grid = h('div', 'lib-grid', filters, resultsPanel, detail);
    root.append(top, applied, grid);
    body.append(root);

    // The controls stay mounted while the results and per-option counts change.
    const controls = [];
    for (const [key, title, options] of index.filters) {
        if (key === 'issue') {
            const select = h('select', '', h('option', '', 'All tags and untagged files'));
            select.options[0].value = '';
            select.onchange = () => change(key, select.value);
            filters.append(h('label', 'lib-field', title, select));
            for (const [v, label] of options) {
                const el = h('option', '', label);
                el.value = v;
                select.append(el);
                controls.push({ key, v, label, el, select });
            }
        } else {
            const group = h('fieldset', '', h('legend', '', title));
            filters.append(group);
            for (const [v, label] of options) {
                const value = h('span', 'lib-num');
                const bar = key === 'period' ? h('i') : null;
                const el = button([h('span', '', label), value, bar && h('span', 'lib-bar', bar)], 'lib-option',
                    () => change(key, state[key] === v ? '' : v));
                group.append(el);
                controls.push({ key, v, label, el, bar, value });
            }
        }
    }
    const extra = h('input');
    extra.type = 'checkbox';
    extra.onchange = () => change('commentary', extra.checked ? '1' : '');
    filters.append(h('label', 'lib-extra', extra, 'Include Monitor commentary in search'), apply);

    function expand(open) {
        root.classList.toggle('filtering', open);
        toggle.setAttribute('aria-expanded', String(open));
    }

    function updateFilters(counts) {
        applied.replaceChildren();
        const remove = (key, label) => {
            const chip = button(label + ' ×', 'lib-chip', () => {
                change(key, '');
                input.focus();
            });
            chip.setAttribute('aria-label', 'Remove ' + label);
            applied.append(chip);
        };
        const max = Math.max(1, ...counts.get('period').values());
        for (const { key, v, label, el, bar, select, value } of controls) {
            const n = counts.get(key).get(v) || 0;
            const on = state[key] === v;
            if (!on && !n && document.activeElement === el) status.focus({ preventScroll: true });
            el.disabled = !n && !on;
            if (select) {
                el.textContent = label + ' (' + n + ')';
                el.selected = on;
                if (!state[key]) select.value = '';
            } else {
                el.setAttribute('aria-pressed', String(on));
                el.setAttribute('aria-label', label + ', ' + n + (n === 1 ? ' attachment' : ' attachments'));
                value.textContent = n;
                if (bar) bar.style.width = (100 * n / max) + '%';
            }
            if (on) remove(key, label);
        }
        extra.checked = !!state.commentary;
        if (extra.checked) remove('commentary', 'Monitor commentary');
        const n = applied.childElementCount;
        toggle.textContent = n ? 'Filters (' + n + ')' : 'Filters';
        apply.textContent = results.length ? 'Show ' + count(results) : 'View results';
        reset.disabled = !(n || state.q || state.sort || chosen || page);
        csv.textContent = 'Export CSV (' + results.length + ')';
        csv.disabled = !results.length;
    }

    function sync() {
        const query = Object.fromEntries(Object.entries(state).filter(([, value]) => value));
        if (chosen) query.doc = chosen;
        if (page) query.page = page + 1;
        if (chosen && !reading && phone()) query.list = '1';
        update(query);
    }

    function change(key, value) {
        state[key] = value;
        page = 0;
        reading = false;
        refresh();
        sync();
    }

    function clear() {
        for (const key in state) state[key] = '';
        input.value = '';
        chosen = '';
        expand(false);
        change('q', '');
        input.focus();
    }

    function showResults() {
        status.focus({ preventScroll: true });
        status.scrollIntoView({ block: 'nearest' });
    }

    function step(delta) {
        chosen = '';
        page += delta;
        reading = false;
        refresh();
        sync();
        showResults();
    }

    function row({ doc, matches, coverage }) {
        const action = button(highlight(doc.name, terms), 'ng-library-item', event => select(doc.id, event.detail === 0));
        action.dataset.id = doc.id;
        action.setAttribute('aria-label', [doc.name, doc.id, doc.period, guidelines[doc.stream], doc.format].join(' · '));
        const badge = { excerpt: 'Excerpt', reference: 'Reference' }[coverage];
        const reason = matches.filter(v => v !== 'Submitter');
        const tr = h('tr', '',
            h('td', '', action, h('small', '', doc.role + ' · ' + doc.id),
                reason.length > 0 && h('small', 'lib-reason', 'Matched in ' + reason.join(' · ').toLowerCase())),
            h('td', '', doc.period, h('small', '', guidelines[doc.stream] || doc.stream)),
            h('td', '', doc.format, badge && !matches.includes(badge) && h('small', 'lib-reason', badge)));
        tr.onclick = e => { if (!e.target.closest('button')) select(doc.id, false); };
        return tr;
    }

    function refresh(initial = false) {
        const found = searchLibrary(index, state);
        results = found.results;
        terms = found.terms.sort((a, b) => b.length - a.length);
        const pos = chosen ? results.findIndex(e => e.doc.id === chosen) : -1;
        const invalid = initial && chosen && pos < 0;
        if (pos >= 0) page = Math.floor(pos / SIZE);
        else chosen = '';
        page = Math.min(page, Math.max(0, Math.ceil(results.length / SIZE) - 1));
        const start = page * SIZE;
        const visible = results.slice(start, start + SIZE);
        selected = invalid ? null : (results[pos] || visible[0]);
        if (!selected) reading = false;
        updateFilters(found.counts);
        status.textContent = count(results);
        sort.textContent = state.sort ? 'Sort by latest' : 'Sort by name';
        sort.hidden = !results.length;
        alert.textContent = invalid ? (index.byId.has(requested)
            ? 'This attachment is outside the filters. Reset or select a result.'
            : 'Unknown file ID. Select an attachment from the list.') : '';
        alert.hidden = !invalid;
        if (invalid) {
            reset.disabled = false;
            csv.disabled = true;
        }
        scope.textContent = state.issue
            ? `Monitor tags cover ${tagged} of ${index.entries.length} files. Untagged files may discuss this issue.`
            : '';
        scope.hidden = !scope.textContent;
        rows.replaceChildren(...visible.map(row));
        table.hidden = !visible.length;
        empty.hidden = !!visible.length;
        if (!visible.length) {
            empty.replaceChildren(h('h3', '', 'No matching attachments'),
                h('p', '', 'A file may discuss this topic outside the indexed passages.'),
                terms.length ? button('Clear search', 'ng-link', () => {
                    input.value = '';
                    change('q', '');
                    input.focus();
                }) : button('Reset filters', 'ng-link', clear));
        }
        // Rebuild only if the number of results changes, never on a page turn.
        if (range.dataset.total !== String(results.length)) {
            range.dataset.total = results.length;
            range.replaceChildren();
            for (let i = 0; i < results.length; i += SIZE) {
                range.append(h('option', '', (i + 1) + '–' + Math.min(i + SIZE, results.length) + ' of ' + results.length));
            }
        }
        range.selectedIndex = page;
        prev.disabled = !page;
        next.disabled = start + SIZE >= results.length;
        pager.hidden = results.length <= SIZE;
        renderDetail();
    }

    function select(id, keyboard) {
        chosen = id;
        selected = results.find(e => e.doc.id === id);
        alert.hidden = true;
        csv.disabled = false;
        if (phone()) {
            // Keep a real list entry with the selected row and the scroll position.
            reading = false;
            sync();
            history.replaceState({ ...history.state, libraryRow: id, libraryY: scroll.scrollTop }, '');
            history.pushState({ libraryDetail: true }, '');
        }
        reading = true;
        renderDetail();
        sync();
        if (phone()) {
            scroll.scrollTop = 0;
            detail.querySelector('h2').focus({ preventScroll: true });
        } else {
            const target = keyboard ? detail.querySelector('.ng-action') || detail.querySelector('h2') : activeRow();
            target?.focus({ preventScroll: true });
            if (detail.getBoundingClientRect().top < scroll.getBoundingClientRect().top) {
                grid.scrollIntoView({ block: 'start' });
            }
            if (keyboard) target.scrollIntoView({ block: 'nearest' });
        }
    }

    function activeRow() {
        return rows.querySelector('[aria-pressed="true"]');
    }
    function back() {
        if (history.state?.libraryDetail) {
            history.back();
            return;
        }
        reading = false;
        root.classList.remove('reading');
        sync();
        activeRow()?.focus();
    }

    function duplicate(id) {
        if (!results.some(e => e.doc.id === id)) clear();
        chosen = id;
        reading = true;
        refresh();
        sync();
        detail.querySelector('h2').focus();
    }

    function showSelection() {
        const current = phone() ? chosen : selected?.doc.id;
        for (const el of rows.querySelectorAll('button')) {
            el.setAttribute('aria-pressed', String(el.dataset.id === current));
        }
    }

    function renderDetail() {
        showSelection();
        root.classList.toggle('reading', reading);
        detail.hidden = !selected;
        detail.replaceChildren();
        if (!selected) return;

        const { doc, groups, matches } = selected;
        const heading = h('h2', 'ng-title', doc.name);
        heading.tabIndex = -1;
        heading.id = 'lib-name';
        detail.setAttribute('aria-labelledby', heading.id);
        const draftNotes = doc.notes.filter(n => n.startsWith('Edition check required.'));
        const notes = doc.notes.filter(n => !draftNotes.includes(n));
        const score = g => {
            const text = fold(g.notes.map(n => [n.excerpt, n.locator].join(' ')).join(' '));
            return (g.issue.id === state.issue ? 2 : 0) + Number(terms.some(t => text.includes(t)));
        };
        const sorted = [...groups].sort((a, b) => score(b) - score(a));
        const info = fileDetails(doc);
        if (matches.includes('Draft')) info.open = true;
        const commentary = matches.includes('Commentary');
        detail.append(
            button('← Back to ' + count(results), 'ng-link lib-back', back),
            h('div', 'ng-library-detail-top', 'Monitor file ID ', libraryFileId(doc.id), ' · ', doc.period, ' · ', doc.round),
            heading,
            h('p', 'lib-description', guidelines[doc.stream], ' (', explain(doc.stream), ')'),
            h('p', 'lib-description', [doc.role, doc.name === 'EU and its Member States' && 'Joint filing',
                doc.format, doc.language].filter(Boolean).join(' · ')),
            h('div', 'lib-links',
                https(doc.url) ? link('Open official file ↗', doc.url, 'ng-action') : 'No official file link listed.',
                https(doc.indexUrl) && link('Official listing ↗', doc.indexUrl)),
            ...notes.map(n => h('p', 'lib-caution', h('strong', '', 'Monitor note · '), n)),
            ...sorted.map(g => issueSection(g, index, terms, commentary)),
            ...(!groups.length ? [h('p', 'lib-untagged', 'No issue tagged. Check the original file for relevant passages.')] : []),
            ...draftNotes.filter(n => !groups.some(g => g.notes.some(note => note.caution?.includes('edition'))))
                .map(n => h('p', 'lib-caution', h('strong', '', 'Monitor note · '), n)),
            info
        );
        detail.querySelector('.ng-action')?.setAttribute('aria-label', `Open official file for ${doc.name}, ${doc.period} (${doc.format}, new tab)`);
        if (commentary) for (const el of detail.querySelectorAll('details:has(mark)')) el.open = true;
        if (doc.duplicates.length) {
            const links = unique(doc.duplicates).map(id => {
                const other = index.byId.get(id)?.doc;
                if (!other) return h('li', '', id + ' is unavailable.');
                return h('li', '', button([other.id, ' · ', other.name], 'ng-link', () => duplicate(id)),
                    ' · ', other.stream, ' · ', other.period);
            });
            detail.append(h('section', 'lib-section', h('h3', '', 'Listed duplicates'),
                h('ul', 'ng-library-plain', links),
                h('p', 'lib-caution', 'Each listing counts separately. Opening a hidden file resets filters.')));
        }
    }

    rows.onkeydown = event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const items = [...rows.querySelectorAll('button')];
        const pos = items.indexOf(event.target);
        const actions = { ArrowDown: pos + 1, ArrowUp: pos - 1, Home: 0, End: items.length - 1 };
        if (!Object.hasOwn(actions, event.key)) return;
        event.preventDefault();
        items[actions[event.key]]?.focus();
    };
    root.onkeydown = e => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        if (root.classList.contains('filtering')) {
            expand(false);
            toggle.focus();
        } else if (reading && phone()) back();
        else if (detail.contains(e.target)) activeRow()?.focus();
    };
    const totals = h('p', 'lib-summary',
        count(index.entries), ' · ', unique(data.documents.map(d => d.round)).length, ' consultation rounds · ',
        unique(data.documents.map(d => d.row)).length, ' listing rows · ',
        unique(data.documents.map(d => d.sha256)).length, ' unique file hashes');
    root.append(totals);
    refresh(true);
    // On resize an automatic desktop preview is not an explicit phone selection.
    const observer = new ResizeObserver(() => {
        if (!root.isConnected) return observer.disconnect();
        showSelection();
    });
    observer.observe(root);
    if (phone() && !reading && chosen && history.state?.libraryRow === chosen) {
        const y = history.state.libraryY;
        requestAnimationFrame(() => {
            if (!root.isConnected) return;
            scroll.scrollTop = y;
            activeRow()?.focus({ preventScroll: true });
        });
    }
}
