// Methodology modal (spec 7.8): renders docs/METHODOLOGY.md, so the page and the document stay the same.
import md from '../docs/METHODOLOGY.md?raw';
import { longDate } from './storyFindings.js';

const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

// Minimal Markdown: headings, paragraphs, lists (one level, with continuation lines), tables.
export function renderMarkdown(src, tradeNote = '') {
    const lines = src.replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) { i++; continue; }
        let m;
        if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
            const lv = m[1].length;
            if (lv > 1) {
                const section = m[2].match(/^(\d+[a-z]?(?:\.\d+)?)\.?\s/)?.[1];
                const anchor = section ? ` data-method="${section}"` : '';
                out.push(`<h${lv + 1} class="method-section-title"${anchor}>${inline(m[2])}</h${lv + 1}>`);
                if (section === '1' && tradeNote) out.push(`<p class="method-note">${esc(tradeNote)}</p>`);
            }
            i++; continue;
        }
        if (l.startsWith('|')) {
            const rows = [];
            while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i]); i++; }
            const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
            const head = cells(rows[0]);
            const body = rows.slice(2).map(cells);
            out.push(`<table class="si-table method-table"><thead><tr>${head.map(h => `<th class="al">${inline(h)}</th>`).join('')}</tr></thead>
              <tbody>${body.map(r => `<tr>${r.map(c => `<td class="al">${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
            continue;
        }
        if (/^(\s*)([-*]|\d+\.)\s+/.test(l)) {
            const ordered = /^\s*\d+\./.test(l);
            const items = [];
            while (i < lines.length && lines[i].trim() && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || /^\s{2,}/.test(lines[i]))) {
                if (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^\s{3,}/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
                else items[items.length - 1] += ' ' + lines[i].trim();
                i++;
                // blank line followed by an indented continuation stays in the item
                while (i < lines.length && !lines[i].trim() && /^\s{2,}\S/.test(lines[i + 1] || '')) i++;
            }
            const tag = ordered ? 'ol' : 'ul';
            out.push(`<${tag} class="method-list">${items.map(t => `<li>${inline(t)}</li>`).join('')}</${tag}>`);
            continue;
        }
        const para = [];
        while (i < lines.length && lines[i].trim() && !/^(#|\||\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
        out.push(`<p class="method-note">${inline(para.join(' '))}</p>`);
    }
    return out.join('\n');
}

// Section numbers refer to docs/METHODOLOGY.md. Keep the full document
// available when opening a report, with its own methods in view first.
const sections = {
    profile: '5.1', compare: '12', national: '13', coverage: '13', codes: '13', records: '13',
    classification: '14', facilities: '14', transit: '14',
    pops: '15', pcb: '15.1', pfas: '15.2', management: '15.3', circular: '15.4',
    library: '15a', issues: '15a.1', paragraphs: '15a.2', redline: '15a.3',
};

export const Methodology = {
    html(buildInfo) {
        if (!buildInfo) return renderMarkdown(md);
        const notes = [`Trade data extracted on ${longDate(buildInfo.extracted)}.`];
        if (buildInfo.reconcile_mode === 'exporter_first') {
            notes.push('The reported trade map uses the exporter’s figures. It uses the importer’s figures (†) when the exporter has no annual export data.');
        }
        if (buildInfo.weights?.country_total === 'partner_sum') notes.push('In Trade flows, an economy’s reported weight is the sum of its partner rows. Country profile uses a separate weight check for all spent batteries (section 5.1).');
        if (buildInfo.estimation) notes.push('The Monitor’s experimental estimates appear only in the Estimated view.');
        return renderMarkdown(md, notes.join(' '));
    },

    position(body, view) {
        const section = sections[view];
        const heading = section && body.querySelector(`[data-method="${section}"]`);
        // Scroll only the dialog. Do not change the URL or the page underneath.
        body.scrollTop = heading
            ? body.scrollTop + heading.getBoundingClientRect().top - body.getBoundingClientRect().top - 14
            : 0;
        body.setAttribute('aria-label', heading ? `Methodology, ${heading.textContent}` : 'Methodology text');
    },
};
