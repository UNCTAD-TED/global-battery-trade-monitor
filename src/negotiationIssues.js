import { explain, libraryFileId } from './readingAid.js';
import { h, link } from './reportTools.js';

// Issues view. Rail on the left, selected issue on the right.
// All values are rendered as text nodes. Links to other views set only the params they need.

let groupCounter = 0;

const isHttps = url => typeof url === 'string' && url.startsWith('https://');

function reportHref(view, values) {
    return '#' + new URLSearchParams({ reports: view, ...values });
}

function internalLink(text, href, accessibleName) {
    const a = link(text, href, 'ng-link');
    if (accessibleName) a.setAttribute('aria-label', accessibleName);
    return a;
}

// Returns null for non-https urls, which h() skips.
function externalLink(text, url, accessibleName) {
    if (!isHttps(url)) return null;
    const a = link(text, url, 'ng-link');
    a.setAttribute('aria-label', `${accessibleName} (opens in a new tab)`);
    return a;
}

const streamLabel = stream => stream === 'OWB' ? 'Other waste batteries' : 'Waste lead-acid batteries';

function pairLabel(pair) {
    const label = `July ${pair.source?.label ?? ''} → October ${pair.dest?.label ?? ''}`;
    return label.replace(/\s+/g, ' ').trim();
}

function countText(issue) {
    const n = issue.examples?.length ?? 0;
    if (!n) return issue.references?.length ? 'Sources' : 'Draft only';
    return n === 1 ? '1 example' : `${n} examples`;
}

function chunk(items, size) {
    const rows = [];
    for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
    return rows;
}

function field(label, content, className) {
    return h('div', `ng-comment-field ${className}`, h('p', 'ng-label', label), content);
}

export function mountIssues(body, data, params, update) {
    const issues = Array.isArray(data?.issues) ? data.issues : [];
    const docs = new Map((data?.documents ?? []).map(doc => [doc.id, doc]));
    const pairs = new Map((data?.pairs ?? []).map(pair => [pair.id, pair]));

    if (!issues.length) {
        body.append(h('div', 'ng-issues', h('p', 'ng-note', 'No issues are available in this release.')));
        return;
    }

    const requested = params.get('issue');
    let selected = requested ? issues.find(issue => issue.id === requested) : issues[0];

    // Rail. Built once so keyboard focus survives a selection.
    const buttons = new Map();
    const select = h('select', 'ng-issue-select');
    if (!selected) {
        const placeholder = h('option', '', 'Choose an issue');
        placeholder.value = '';
        placeholder.disabled = true;
        select.append(placeholder);
    }
    const groups = new Map();
    for (const issue of issues) {
        const key = issue.stream || '';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(issue);
    }

    const list = h('div', 'ng-issue-list');
    for (const [stream, items] of groups) {
        const headingId = `ng-issue-group-${++groupCounter}`;
        const heading = h('p', 'ng-label ng-issue-group-title', streamLabel(stream));
        heading.id = headingId;
        const group = h('div', 'ng-issue-group', heading);
        group.setAttribute('role', 'group');
        group.setAttribute('aria-labelledby', headingId);

        const optgroup = h('optgroup');
        optgroup.label = streamLabel(stream);

        for (const issue of items) {
            const button = h('button', 'ng-choice',
                h('span', 'ng-issue-name', issue.title),
                h('span', 'ng-count', countText(issue)));
            button.type = 'button';
            button.addEventListener('click', () => choose(issue));
            buttons.set(issue.id, button);
            group.append(button);

            const option = h('option', null, issue.title);
            option.value = issue.id;
            optgroup.append(option);
        }
        list.append(group);
        select.append(optgroup);
    }

    select.addEventListener('change', () => {
        const issue = issues.find(item => item.id === select.value);
        if (issue) choose(issue);
    });

    const picker = h('label', 'ng-field ng-issue-picker', h('span', null, 'Issue'), select);
    const rail = h('nav', 'ng-rail ng-issue-nav', picker, list);
    rail.setAttribute('aria-label', 'Issues');

    const panel = h('section', 'ng-panel ng-issue-panel');
    panel.setAttribute('aria-label', 'Selected issue');

    function choose(issue) {
        if (issue === selected) return;
        selected = issue;
        syncRail();
        panel.replaceChildren(renderIssue(issue));
        update({ issue: issue.id });
    }

    function syncRail() {
        for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === selected?.id));
        select.value = selected?.id ?? '';
    }

    function renderIssue(issue) {
        const examples = issue.examples ?? [];
        const related = (issue.pairs ?? []).map(id => pairs.get(id)).filter(Boolean);
        return h('div', 'ng-issue',
            h('header', 'ng-issue-head',
                h('p', 'ng-kicker', explain(issue.stream), ' · ', streamLabel(issue.stream),
                    issue.id === 'plastic' && [' · ', explain('Y48'), ' / ', explain('A3210')]),
                h('div', 'ng-issue-bar', h('h2', 'ng-title', issue.title),
                    related.length > 0 && link(`Compare ${pairLabel(related[0])}`, reportHref('paragraphs', {pair: related[0].id}), 'ng-action')),
                h('p', 'ng-issue-question', issue.question),
                issue.context && h('p', 'ng-muted ng-issue-context', issue.context)),
            examples.length ? renderComments(examples) : null,
            issue.references?.length > 0 && h('section','ng-issue-section ng-paper',
                h('h3','','Related files'),
                issue.references.map(ref => h('p','ng-reference',
                    internalLink(docs.get(ref.doc).name, reportHref('library',{doc:ref.doc})), ' · ', libraryFileId(ref.doc), ' · ', ref.locator,
                    ref.related ? [' · ', internalLink('See the related editorial request', reportHref('issues',{issue:ref.related}))] :
                        h('span','ng-muted',' · Source only. The edition or requested change is uncertain.')))),
            renderPairs(related, !examples.length));
    }

    function renderComments(examples) {
        return h('section', 'ng-issue-section ng-comments',
            h('h3', null, 'Selected submissions'),
            h('p', 'ng-note', 'August 2026 · These proposals do not indicate how a party voted or its standing position.'),
            chunk(examples, 2).map(row => h('div', 'ng-columns ng-comment-row', row.map(renderComment))));
    }

    function renderComment(example) {
        const doc = docs.get(example.doc);
        const name = doc?.name || 'Document not in the library';
        const original = isHttps(example.url) ? example.url : doc?.url;
        const meta = [libraryFileId(example.doc), doc?.period && ' · ' + doc.period];
        // Copy only explicit PDF page references. Paragraphs and comment IDs
        // in the same locator are not page numbers.
        const pages = example.locator?.includes('PDF p.')
            ? [...example.locator.matchAll(/\bp\. (\d+)/g)].map(m => m[1]) : [];
        const pageRef = pages.length ? `PDF ${pages.length > 1 ? 'pp.' : 'p.'} ${pages.join(', ')}` : '';

        return h('article', 'ng-paper ng-comment',
            h('div','ng-comment-heading',
                h('p', 'ng-kicker', 'File ', meta, doc?.role && [' · ', doc.name === 'EU and its Member States' ? 'Party · Joint filing' : doc.role]),
                h('p', 'ng-comment-links',
                externalLink('Original file', original, `Original file for ${name}`),
                original && pageRef && h('span', 'ng-muted ng-pdf-ref', pageRef),
                doc ? internalLink('Library detail', reportHref('library', { doc: doc.id }), `Library detail for ${name}`) : null)),
            h('h4', 'ng-comment-name', name),
            example.summary && field('Proposal in brief', h('p', 'ng-comment-summary', example.summary), 'ng-comment-summary-field'),
            (example.locator || example.caution) && h('div','ng-comment-locator-field',
                example.locator && h('p','ng-muted ng-comment-locator',example.locator),
                example.caution && h('p', 'ng-note', h('strong', '', 'Source note. '), example.caution)),
            example.reason && field('Reason given', h('p', 'ng-comment-reason', example.reason), 'ng-comment-reason-field'),
            example.excerpt && field('Source excerpt', h('blockquote', 'ng-excerpt', example.excerpt), 'ng-comment-excerpt-field'),
            doc?.draft && h('p', 'ng-muted ng-comment-draft',
                'Draft linked in the call for comments · ',
                externalLink(doc.draft, doc.draftUrl, `Draft ${doc.draft}`) ?? doc.draft));
    }

    function renderPairs(related, readDrafts) {
        if (!related.length) {
            return h('section', 'ng-issue-section ng-pairs',
                h('h3', null, 'Draft paragraphs'),
                h('p', 'ng-muted', 'No paragraph pairs are linked to this issue.'));
        }

        const sets = [
            { title: 'Matched paragraphs', items: related.filter(pair => !pair.alternative) },
            { title: 'Alternative texts', items: related.filter(pair => pair.alternative) },
        ].filter(set => set.items.length);

        return h('section', 'ng-issue-section ng-pairs',
            h('h3', null, 'Draft paragraphs, July → October'),
            readDrafts && h('p', 'ng-note', 'Open a pair below to read the draft texts side by side.'),
            h('p', 'ng-muted ng-pairs-caveat', 'A matching or renumbered paragraph does not show that a proposal was taken up.'),
            sets.map(set => h('div', 'ng-pair-set',
                h('h4', null, set.title),
                h('ul', 'ng-pair-list', set.items.map(renderPairItem)))));
    }

    function renderPairItem(pair) {
        return h('li', 'ng-pair-item',
            internalLink(pairLabel(pair), reportHref('paragraphs', { pair: pair.id })),
            pair.title && [' ', h('span', 'ng-muted ng-pair-title', pair.title)],
            pair.alternative && [' ', h('span', 'ng-tag', 'Alternative')],
            internalLink('Redline →', reportHref('redline', {pair: pair.id}), 'Open redline for ' + pairLabel(pair)));
    }

    syncRail();
    if (selected) panel.append(renderIssue(selected));
    else {
        const notice = h('p', 'ng-note', 'The issue in this link was not found. Choose an issue to view its sources.');
        notice.setAttribute('role', 'alert');
        panel.append(notice);
    }
    body.append(h('div', 'ng-issues', h('div', 'ng-grid', rail, panel)));
}
