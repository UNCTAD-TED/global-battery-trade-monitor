// The ERS extract includes free text. Render all source values as text nodes.
export function h(tag, className, ...children) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    for (const child of children.flat(Infinity)) {
        if (child != null && child !== false) el.append(child);
    }
    return el;
}

export function link(text, href, className = '') {
    const a = h('a', className, text);
    if (href.startsWith('#')) a.href = href;
    else if (href.startsWith('https://')) {
        a.href = href;
        a.rel = 'noopener noreferrer';
        a.target = '_blank';
    }
    return a;
}

const nf = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
export const fmt = v => !Number.isFinite(v) ? '—' : v > 0 && v < 0.000001 ? '<0.000001' : nf.format(v);

export function downloadCSV(filename, headers, rows) {
    const cell = value => {
        if (value == null) return '';
        let s = String(value);
        if (typeof value === 'string' && /^(?:\s*[=+\-@]|[\t\r\n])/.test(s)) s = "'" + s;
        return '"' + s.replaceAll('"', '""') + '"';
    };
    const csv = [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv, '\r\n'], { type: 'text/csv;charset=utf-8' }));
    const a = h('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
