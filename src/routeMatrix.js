// Route matrix: one route, four annual weights on one common scale.
// Reporter rows (exporter, importer) by reporting system columns (Basel A1160, UN Comtrade HS 8549.11).
// Standalone: the caller owns the route header, caveats, links and the inspector (#bc-inspector).
import './styles/routeMatrix.css';
import { difference } from './comparisonData.js';

const has = v => v != null && Number.isFinite(v);
const MINUS = '−';
const FIELDS = ['bx', 'bm', 'cx', 'cm'];

const h = (tag, cls, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
    return n;
};

// Short marker for a directional Basel note; the full text stays in the inspector (and the title).
const KEYWORDS = [[/acid/i, 'Waste acid'], [/no description|missing description|description/i, 'No description'],
    [/repeat|duplicate/i, 'Repeated fields']];
function shortFlag(text) {
    const s = String(text);
    for (const [re, label] of KEYWORDS) if (re.test(s)) return label;
    const rest = s.replace(/^Basel\s+(export|import)s?\b[\s:,–—-]*(report(s|ed)?\b[\s:,–—-]*)?/i, '').trim();
    const words = rest.split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
    if (!words) return 'Note';
    const t = words.length > 24 ? words.slice(0, 23) + '…' : words;
    return t.charAt(0).toUpperCase() + t.slice(1);
}

// a signed difference in tonnes without floating-point residue (weights carry at most 6 decimals)
function signed(d, formatTonnes) {
    if (d === 0) return '0 t';
    return `${d > 0 ? '+' : MINUS}${formatTonnes(Math.abs(d))} t`;
}

export function routeMatrix({ r, nm, formatTonnes, max, onInspect }) {
    const scale = max > 0 ? max : 1;
    const flagsFor = f => (r.flags || []).filter(x => (f === 'bx' ? /^Basel export/i : /^Basel import/i).test(String(x)));

    function cell(f) {
        const isX = f === 'bx' || f === 'cx', isB = f[0] === 'b';
        const est = !isB && r.est === (isX ? 'x' : 'm');
        const who = nm(isX ? r.e : r.i), v = r[f];
        const ok = has(v);
        const val = ok ? `${formatTonnes(v)} t` : 'No matching weight';
        const fill = h('span', 'bc-fill' + (isX ? ' is-x' : ' is-m') + (est ? ' is-est' : ''));
        fill.style.width = ok && v > 0 ? `${Math.min(100, v / scale * 100)}%` : '0';
        const track = h('span', 'bc-track' + (ok && v === 0 ? ' is-zero' : ''), fill);
        const flags = isB ? flagsFor(f) : [];
        const noSource = isB && !ok && !(isX ? r.xUrl : r.mUrl);
        const lbl = h('span', 'bc-barlbl',
            est ? h('em', 'bc-estnote', 'Estimated by UN Comtrade') : null,
            noSource ? h('span', 'bc-source-missing', 'No national report linked') : null,
            flags.length ? h('span', 'bc-flags', flags.map(t => { const c = h('span', 'rm-flag', shortFlag(t)); c.title = String(t); return c; })) : null);
        const b = h('button', 'bc-bar rm-cell' + (ok ? '' : ' is-missing'), h('span', 'bc-val', val), track, lbl);
        b.type = 'button';
        b.dataset.field = f;
        b.setAttribute('aria-expanded', 'false');
        b.setAttribute('aria-controls', 'bc-inspector');
        b.setAttribute('aria-label', `${isB ? 'Basel national reports' : 'UN Comtrade'}, ${isX ? 'exports' : 'imports'} reported by ${who}: ${val}`
            + `${est ? ', estimated by UN Comtrade' : ''}${noSource ? ', no national report linked' : ''}`
            + `${flags.length ? '. Note: ' + flags.map(shortFlag).join(', ') : ''}. Show details`);
        return b;
    }

    const rowLabel = (cls, kind, who) => {
        const n = h('div', 'rm-rowlbl ' + cls, h('strong', null, kind), h('span', 'rm-who', who));
        n.title = `${kind} · ${who}`;
        return n;
    };
    // a = minuend, b = subtrahend; an and bn name the operands for screen readers and tooltips
    const delta = (cls, a, b, lead, an, bn) => {
        const d = difference(a, b);
        const okd = d !== null;
        const txt = okd ? signed(d, formatTonnes) : 'N/A';
        const line = h('span', 'rm-dline');
        line.setAttribute('aria-hidden', 'true');
        if (okd && d !== 0) {
            // same route max as the weight bars: half the line spans 0 to max, no minimum width
            const fill = h('span', 'rm-dfill ' + (d > 0 ? 'is-pos' : 'is-neg'));
            fill.style.width = `${Math.min(50, Math.abs(d) / scale * 50)}%`;
            line.append(fill);
        }
        let sr, tip;
        if (okd) {
            const w = `${formatTonnes(Math.abs(d))} tonnes`;
            sr = `${an} minus ${bn}: ${d === 0 ? 'zero tonnes, the two weights are equal'
                : `${d > 0 ? 'plus' : 'minus'} ${w}, ${an} is ${d > 0 ? 'higher' : 'lower'} than ${bn}`}`;
            tip = `${an} ${formatTonnes(a)} t ${MINUS} ${bn} ${formatTonnes(b)} t = ${txt}`;
        } else {
            const miss = [has(a) ? null : an, has(b) ? null : bn].filter(Boolean).join(' and ');
            sr = `${an} minus ${bn}: not available, no matching weight for ${miss}`;
            tip = `N/A: no matching weight for ${miss}, so the difference cannot be calculated.`;
        }
        const val = h('span', 'rm-dval', txt);
        val.setAttribute('aria-hidden', 'true');
        const ld = h('span', 'rm-dlead', lead);
        ld.setAttribute('aria-hidden', 'true');
        const n = h('div', 'rm-delta ' + cls, ld, val, line, h('span', 'rm-sr', sr));
        n.title = tip;
        if (!okd) n.classList.add('is-none');
        return n;
    };

    const dHead = h('div', 'rm-head rm-h-d', 'UN Comtrade ' + MINUS + ' Basel', h('small', null, 'tonnes'));
    dHead.title = 'Arithmetic difference between two reported weights, in tonnes. It is not a judgement of either figure.';

    const root = h('div', 'rm',
        h('div', 'rm-head rm-h-b', 'Basel national reports', h('small', null, 'A1160')),
        h('div', 'rm-head rm-h-c', 'UN Comtrade', h('small', null, 'HS 8549.11')),
        dHead,
        rowLabel('rm-l-x', 'Exports', nm(r.e)),
        rowLabel('rm-l-m', 'Imports', nm(r.i)),
        FIELDS.map(cell),
        delta('rm-d-x', r.cx, r.bx, 'UN Comtrade ' + MINUS + ' Basel · exports',
            `UN Comtrade exports reported by ${nm(r.e)}`, `Basel exports reported by ${nm(r.e)}`),
        delta('rm-d-m', r.cm, r.bm, 'UN Comtrade ' + MINUS + ' Basel · imports',
            `UN Comtrade imports reported by ${nm(r.i)}`, `Basel imports reported by ${nm(r.i)}`),
        h('div', 'rm-rowlbl rm-l-n', h('strong', null, 'Imports ' + MINUS + ' exports')),
        delta('rm-n-b', r.bm, r.bx, 'Basel', `Basel imports reported by ${nm(r.i)}`, `Basel exports reported by ${nm(r.e)}`),
        delta('rm-n-c', r.cm, r.cx, 'UN Comtrade', `UN Comtrade imports reported by ${nm(r.i)}`, `UN Comtrade exports reported by ${nm(r.e)}`));
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', `Four annual weights for ${nm(r.e)} to ${nm(r.i)}, common scale 0 to ${formatTonnes(scale)} t`);

    root.addEventListener('click', e => {
        const b = e.target.closest('button.rm-cell');
        if (b && root.contains(b)) onInspect?.(b.dataset.field, b);
    });
    return root;
}
