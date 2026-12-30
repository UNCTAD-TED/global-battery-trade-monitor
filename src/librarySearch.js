// One result per listed attachment. Shared hashes and listing rows are not keys.
export const guidelines = { OWB: 'Other waste batteries', WLAB: 'Waste lead-acid batteries' };
export const fold = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const unique = items => [...new Set(items.filter(Boolean))];

export function libraryIndex(data) {
    const byDoc = new Map(data.documents.map(doc => [doc.id, []]));
    for (const issue of data.issues) {
        const groups = new Map();
        for (const note of [...issue.examples, ...issue.references]) {
            if (!groups.has(note.doc)) groups.set(note.doc, []);
            groups.get(note.doc).push(note);
        }
        for (const [id, notes] of groups) byDoc.get(id)?.push({ issue, notes });
    }
    const entries = data.documents.map(doc => {
        const groups = byDoc.get(doc.id);
        const notes = groups.flatMap(g => g.notes);
        const issues = groups.map(g => g.issue);
        const coverage = notes.some(n => n.excerpt) ? 'excerpt' : notes.length ? 'reference' : 'untagged';
        const fields = {
            Submitter: [doc.name],
            'File ID': [doc.id, doc.row],
            Period: [doc.period, doc.round],
            Guideline: [doc.stream, guidelines[doc.stream]],
            Role: [doc.role],
            File: [doc.format, doc.language],
            Draft: [doc.draft],
            Excerpt: notes.map(n => n.excerpt),
            Locator: notes.map(n => n.locator),
            'Issue tag': issues.flatMap(i => [i.title, i.id]),
            // Opt-in so a Monitor interpretation cannot look like a source match.
            Commentary: [...issues.flatMap(i => [i.context, i.question]), ...notes.map(n => n.summary)]
        };
        return {
            doc, groups, coverage,
            facets: { period: [doc.period], role: [doc.role], stream: [doc.stream],
                issue: issues.map(i => i.id), coverage: [coverage] },
            fields: Object.entries(fields).map(([key, values]) => [key, fold(values.filter(Boolean).join(' '))])
        };
    });
    const options = (key, labels = {}) => unique(entries.map(e => e.doc[key])).map(v => [v, labels[v] || v]);
    const filters = [
        ['issue', 'Issue (Monitor tag)', data.issues.map(i => [i.id, i.title])],
        ['period', 'Consultation period', options('period')],
        ['stream', 'Guideline', options('stream', guidelines)],
        ['role', 'Role as listed', options('role')],
        ['coverage', 'Issue links', [['excerpt', 'With excerpts'], ['reference', 'References only'], ['untagged', 'Untagged files']]]
    ];
    return { entries, filters, byId: new Map(entries.map(e => [e.doc.id, e])),
        pairs: new Map(data.pairs.map(p => [p.id, p])) };
}

export function searchLibrary(index, state) {
    const terms = unique(fold(state.q).split(/\s+/));
    const counts = new Map(index.filters.map(([key]) => [key, new Map()]));
    const active = index.filters.map(([key]) => key).filter(key => state[key]);
    const results = [];
    for (const entry of index.entries) {
        const matches = [];
        if (terms.length) {
            const found = new Set();
            for (const [label, text] of entry.fields) {
                if (!text || (label === 'Commentary' && !state.commentary)) continue;
                const hits = terms.filter(term => text.includes(term));
                if (hits.length) matches.push(label);
                for (const term of hits) found.add(term);
            }
            if (found.size !== terms.length) continue;
        }
        // A count reflects the query and every filter except its own.
        const missed = active.filter(key => !entry.facets[key].includes(state[key]));
        if (missed.length > 1) continue;
        for (const [key, tally] of counts) {
            if (missed.length && missed[0] !== key) continue;
            for (const v of entry.facets[key]) tally.set(v, (tally.get(v) || 0) + 1);
        }
        if (!missed.length) results.push({ ...entry, matches });
    }
    // The snapshot is in latest-round order. A stable sort retains that order within a name.
    if (state.sort === 'name') results.sort((a, b) => a.doc.name.localeCompare(b.doc.name, 'en'));
    return { results, counts, terms };
}
