// Word-level diff for the Interactive Redline. Pure: no DOM, no state.

// Words, numbers, whitespace runs; every other character (%, ×, -, punctuation) is its own token.
const TOKEN = /[\p{L}\p{M}]+[\p{N}]+(?:[\p{L}\p{M}\p{N}]+)?|[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*|\s+|./gsu;
const CONTENT = /^[\p{L}\p{N}]/u;
// Function words that may be smoothed away between large replacements. Negations and modals are not listed.
const WEAK = new Set(('a an the of to in on at by for from with as and or but that which this these those ' +
    'is are was were be been being it its their there than then so').split(' '));
// Largest word-by-word table to fill; beyond it the differing middle is reported as one change.
const MAX_CELLS = 2_000_000;

const tokenize = s => s.match(TOKEN) || [];
const isContent = token => CONTENT.test(token);
const isWeak = token => WEAK.has(token.toLowerCase());
const weight = token => (isWeak(token) ? 1 : 2 + token.length);
const contentTokens = s => tokenize(s).filter(isContent);

// Content tokens matched in both sequences, as [indexInA, indexInB], heaviest total first.
function anchors(a, b) {
    const ia = a.flatMap((t, i) => (isContent(t) ? [i] : []));
    const ib = b.flatMap((t, i) => (isContent(t) ? [i] : []));
    if (ia.length * ib.length > MAX_CELLS) return [];

    const cols = ib.length + 1;
    const best = new Int32Array((ia.length + 1) * cols);
    for (let i = ia.length - 1; i >= 0; i--) {
        for (let j = ib.length - 1; j >= 0; j--) {
            const skip = Math.max(best[(i + 1) * cols + j], best[i * cols + j + 1]);
            const x = a[ia[i]];
            best[i * cols + j] = x === b[ib[j]] ? Math.max(skip, best[(i + 1) * cols + j + 1] + weight(x)) : skip;
        }
    }

    const pairs = [];
    let i = 0;
    let j = 0;
    while (i < ia.length && j < ib.length) {
        const x = a[ia[i]];
        if (x === b[ib[j]] && best[i * cols + j] === best[(i + 1) * cols + j + 1] + weight(x)) {
            pairs.push([ia[i++], ib[j++]]);
        } else if (best[(i + 1) * cols + j] >= best[i * cols + j + 1]) {
            i++;
        } else {
            j++;
        }
    }
    return pairs;
}

function commonPrefix(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
}

function commonSuffix(a, b, limit) {
    let n = 0;
    while (n < limit && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
}

// Pushes a run, merging it into the previous one of the same kind.
function push(out, kind, before, after) {
    if (!before && !after) return;
    const last = out[out.length - 1];
    if (last?.kind === kind) {
        last.before += before;
        last.after += after;
    } else {
        out.push({ kind, before, after });
    }
}

// Unanchored stretch between two matches: shared edge tokens (spaces, punctuation) stay unchanged.
function pushGap(out, a, b) {
    const head = commonPrefix(a, b);
    const tail = commonSuffix(a, b, Math.min(a.length, b.length) - head);
    push(out, 'same', a.slice(0, head).join(''), a.slice(0, head).join(''));
    push(out, 'change', a.slice(head, a.length - tail).join(''), b.slice(head, b.length - tail).join(''));
    push(out, 'same', a.slice(a.length - tail).join(''), b.slice(b.length - tail).join(''));
}

// Folds a same run into its neighbouring changes when it holds nothing but function words
// (or nothing at all) and is small next to both of them.
function smoothOnce(runs) {
    const size = run => Math.max(contentTokens(run.before).length, contentTokens(run.after).length);
    for (let i = 1; i < runs.length - 1; i++) {
        const [prev, run, next] = [runs[i - 1], runs[i], runs[i + 1]];
        if (run.kind !== 'same' || prev.kind !== 'change' || next.kind !== 'change') continue;
        const words = contentTokens(run.before);
        if (!words.every(isWeak) || words.length * 2 > Math.min(size(prev), size(next))) continue;
        runs.splice(i - 1, 3, {
            kind: 'change',
            before: prev.before + run.before + next.before,
            after: prev.after + run.after + next.after
        });
        return true;
    }
    return false;
}

export function diffText(julyText, octText) {
    const a = tokenize(String(julyText ?? ''));
    const b = tokenize(String(octText ?? ''));

    const head = commonPrefix(a, b);
    const tail = commonSuffix(a, b, Math.min(a.length, b.length) - head);
    const midA = a.slice(head, a.length - tail);
    const midB = b.slice(head, b.length - tail);

    const runs = [];
    push(runs, 'same', a.slice(0, head).join(''), a.slice(0, head).join(''));
    let i = 0;
    let j = 0;
    for (const [ma, mb] of [...anchors(midA, midB), [midA.length, midB.length]]) {
        pushGap(runs, midA.slice(i, ma), midB.slice(j, mb));
        if (ma < midA.length) push(runs, 'same', midA[ma], midA[ma]);
        i = ma + 1;
        j = mb + 1;
    }
    push(runs, 'same', a.slice(a.length - tail).join(''), a.slice(a.length - tail).join(''));

    while (smoothOnce(runs));
    return runs;
}

// In ¶ 224 the shared word "waste" refers to different things. Align from
// the first shared predicate, preserving each subject as a complete phrase.
export function compareWording(id, before, after) {
    if (id === 'owb-224') {
        const predicate = ' is primarily composed of graphite';
        const i = before.indexOf(predicate);
        const j = after.indexOf(predicate);
        if (i <= 1 || j <= 1 || !before.startsWith('[') || !after.startsWith('['))
            throw new Error('Review the ¶ 224 comparison boundary');
        return [
            {kind: 'same', before: '[', after: '['},
            {kind: 'change', before: before.slice(1,i), after: after.slice(1,j)},
            ...diffText(before.slice(i), after.slice(j))
        ];
    }
    return diffText(before, after);
}
