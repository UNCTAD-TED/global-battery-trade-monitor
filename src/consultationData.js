// The Home preview and the document tools share one validated, lazy request.
let snapshot;
const text = value => typeof value === 'string' && value.trim().length > 0;
const https = url => text(url) && url.startsWith('https://');

// Check linked records before caching. A failed reference must never leave the
// previous issue on screen, or turn a missing draft into a redline deletion.
function indexById(rows) {
    if (!Array.isArray(rows) || !rows.length) throw new Error('Missing consultation records');
    const index = new Map();
    for (const row of rows) {
        if (!text(row?.id) || index.has(row.id) || !['OWB', 'WLAB'].includes(row.stream))
            throw new Error('Invalid consultation record');
        index.set(row.id, row);
    }
    return index;
}

function validate(data) {
    if (data?.date !== '2026-12-17') throw new Error('Invalid consultation snapshot');
    const documents = indexById(data.documents);
    const issues = indexById(data.issues);
    const pairs = indexById(data.pairs);
    for (const stream of ['OWB', 'WLAB']) {
        if (!data.documents.some(doc => doc.stream === stream)) throw new Error('Missing consultation stream');
    }
    for (const doc of data.documents) {
        if (![doc.name, doc.row, doc.period, doc.round, doc.role, doc.format, doc.sha256].every(text) ||
            !https(doc.url) || !https(doc.indexUrl) || !Array.isArray(doc.notes) || !doc.notes.every(text) ||
            !Array.isArray(doc.duplicates) || !doc.duplicates.every(id => documents.has(id)))
            throw new Error('Invalid consultation attachment');
    }
    for (const issue of data.issues) {
        if (!text(issue.title) || ![issue.examples, issue.references, issue.pairs].every(Array.isArray) ||
            !issue.pairs.every(id => pairs.get(id)?.issue === issue.id))
            throw new Error('Invalid issue record');
        for (const ref of [...issue.examples, ...issue.references]) {
            if (documents.get(ref.doc)?.stream !== issue.stream || (ref.related && !issues.has(ref.related)))
                throw new Error('Invalid consultation reference');
        }
    }
    for (const pair of data.pairs) {
        const issue = issues.get(pair.issue);
        if (issue?.stream !== pair.stream || !issue.pairs.includes(pair.id) ||
            ![pair.source, pair.dest].every(side => text(side?.text) && text(side.label) &&
                text(side.symbol) && https(side.url) && https(side.wordUrl)))
            throw new Error('Invalid draft comparison');
    }
}

export function loadConsultations() {
    return snapshot ??= fetch('data/basel-consultations.json').then(async response => {
        if (!response.ok) throw new Error('Consultations unavailable');
        const data = await response.json();
        validate(data);
        return data;
    }).catch(error => { snapshot = undefined; throw error; });
}
