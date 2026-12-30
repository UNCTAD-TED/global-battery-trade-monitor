// Explicit boundaries for the reviewed snapshot. Never compare an inferred heading
// or a fragment of the combined 262–266 alternative against a whole passage.
const headings = new Map([
    ['Alt. 224', 'Alt. 224 '],
    ['Alt. 224 bis', 'Alt. 224 bis. '],
    ['Alt. 225', 'Alt. 225 '],
    ['Alt. 248', 'Alt. . 248: '],
    ['Alt. 262÷266', 'Alt. 262÷266 '],
]);

// These passages were substantially recast. Word matches can link unrelated concepts.
const passages = new Set(['owb-211', 'owb-248-alt-248', 'owb-265']);
const annotations = {
    'owb-224': 'July says “is a waste”. October says “derived from waste LIBs” and lists the same four metals later. Neither draft determines waste status.',
    'owb-248': 'The July phrase “is a waste containing” does not appear here in October. The comparison does not establish waste status.',
    'owb-248-alt-248': 'The heading in the Word extract reads “Alt. . 248:”. The marked PDF also shows revision text.',
    'owb-265': 'October mentions Figure 6. See also July ¶ 266 in the combined alternative comparison.',
    'wlab-y48': 'Opening excerpt only. The list continues in both drafts. The superscript 16 in the PDFs is a footnote marker.'
};

function reading(pair) {
    const item = { ...pair, originalIds: [pair.id] };
    if (pair.id === 'owb-11') {
        item.note = 'The October Word file marks the opening bracket for deletion but retains the closing bracket. This unmatched bracket is flagged separately and excluded from the count. It does not indicate agreement.';
    }
    if (pair.id === 'wlab-y48') {
        for (const key of ['source','dest']) {
            item[key] = { ...pair[key], text: pair[key].text.replace(/ \[…\]$/, '') };
        }
        item.dest.lastPage = 16;
        item.note = '';
    }
    if (pair.id === 'owb-211') {
        item.source = { ...pair.source, lastPage: 62 };
        item.dest = { ...pair.dest, lastPage: 69 };
    }
    item.note = [item.note, annotations[pair.id]].filter(Boolean).join(' ');
    item.passage = passages.has(pair.id);
    return item;
}

function body(side) {
    const prefix = headings.get(side.label);
    if (!prefix || !side.text.startsWith(prefix)) throw new Error('Check the alternative heading in the draft');
    return { ...side, text: side.text.slice(prefix.length) };
}

export function redlinePairs(pairs) {
    const group = pairs.filter(p => p.dest.label === 'Alt. 262÷266')
        .sort((a, b) => a.source.label.localeCompare(b.source.label));
    return pairs.flatMap(pair => {
        const item = reading(pair);
        if (!pair.alternative) return [item];
        if (!group.includes(pair)) return [{ ...item, dest: body(pair.dest) }];
        if (pair !== group[0]) return [];
        if (group.map(p => p.source.label).join('|') !== '¶ 262|¶ 264|¶ 265|¶ 266' ||
            !group.every(p => p.dest.text === pair.dest.text && p.dest.url === pair.dest.url &&
                p.source.url === pair.source.url && p.stream === 'OWB' && p.alternative))
            throw new Error('Check the source range for the combined alternative');
        return [{
            ...item, id: 'owb-262-266-alt', passage: true, title: 'Alkaline battery treatment',
            originalIds: group.map(p => p.id),
            source: { ...pair.source, label: '¶¶ 262–266', labels: group.map(p => p.source.label), text: group.map(p => p.source.text).join('\n\n') },
            dest: body(pair.dest),
            note: 'One October alternative covers the full range. July paragraphs 262, 264, 265 and 266 are read together. July ¶ 263 contains only a full stop.'
        }];
    });
}

