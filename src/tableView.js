import { reportedFigure, estimateNotice } from './tradeLabels.js';
import { CONFIG, STATE, fmtMetric, isProvisional } from './config.js';
import { DataLoader } from './dataLoader.js';

// "Table" view (docs/design/EXPLORER_V4.md): the flows in view (the same top 20 / 40 as the map and the ranked
// list) as a sortable table with the columns of the CSV export, † for the importer's report and est. for
// experimental estimates. A row opens the pair history (click, or Enter on the focused row).
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = iso => STATE.countryNames[iso] || iso;

// the weight basis codes of the data, in words (also explained in the CSV notes)
const WB = { reported: 'reported', comtrade_estimate: 'UN Comtrade estimate', missing: 'value without weight', no_record: 'no record' };

const COLS = [
    { k: 'rank', l: '#', num: true, v: (d, k) => k + 1 },
    { k: 'e', l: 'Exporter', v: d => nm(d.e) },
    { k: 'i', l: 'Importer', v: d => nm(d.i) },
    { k: 'fc', l: 'Flow category', v: d => CONFIG.flowShort[d.fc] || '' },
    { k: 'val', l: 'Value shown', num: true, v: d => DataLoader.val(d), metricDependent: true },
    { k: 'src', l: 'Source', v: d => (DataLoader.isEst(d) ? 'estimate' : d.src === 'm' ? 'importer †' : 'exporter') },
    { k: 'xv', l: 'Exporter report (US$)', num: true, v: d => d.xv, raw: true },
    { k: 'mv', l: 'Importer report (US$)', num: true, v: d => d.mv, raw: true },
    { k: 'xw', l: 'Export weight', num: true, v: d => d.xw, raw: true },
    { k: 'mw', l: 'Import weight', num: true, v: d => d.mw, raw: true },
    { k: 'wb', l: 'Original weight basis', v: d => WB[d.wb] ?? (d.wb || '').replace(/_/g, ' ') },
];

// Keep the selected heading in view when the sort arrow changes column widths.
// Only move the table horizontally, leaving the page and the vertical scroll alone.
function focusTableControl(control) {
    if (!control) return;
    control.focus({preventScroll:true});
    if (!control.hasAttribute('data-tsort')) return;
    revealColumn(control);
    // A viewport resize or pointer-driven focus scroll can finish after the click.
    requestAnimationFrame(() => {
        if (control === document.activeElement) revealColumn(control);
    });
}

function revealColumn(control) {
    const pane = control.closest('.tv-scroll');
    if (!pane || pane.scrollWidth <= pane.clientWidth) return;
    const bounds = pane.getBoundingClientRect();
    const button = control.getBoundingClientRect();
    const left = bounds.left + pane.clientLeft;
    const right = left + pane.clientWidth;
    if (button.right > right) pane.scrollLeft += Math.ceil(button.right - right) + 6;
    else if (button.left < left) pane.scrollLeft -= Math.ceil(left - button.left) + 6;
}

export const TableView = {
    el: null,
    sort: { k: 'val', dir: -1 },

    init(el) {
        this.el = el;
        el.addEventListener('click', (e) => {
            // phones: the table shows the names and the figure; "All columns" shows the rest (2026-11-06)
            if (e.target.closest('[data-tallcols]')) {
                this._all = !this._all;
                if (!this._all && !this.primaryKeys().includes(this.sort.k)) this.sort = {k:'val', dir:-1};
                this.render();
                this.el.querySelector('[data-tallcols]')?.focus({ preventScroll: true });
                return;
            }
            const h = e.target.closest('[data-tsort]');
            if (h) {
                const k = h.dataset.tsort;
                this.sort = { k, dir: this.sort.k === k ? -this.sort.dir : (COLS.find(c => c.k === k)?.num ? -1 : 1) };
                this.render();
                focusTableControl(this.el.querySelector(`[data-tsort="${k}"]`));
                return;
            }
            const r = e.target.closest('tr[data-pair]');
            if (r) { const [a, b] = r.dataset.pair.split('|'); document.dispatchEvent(new CustomEvent('bm:arc-click', { detail: { e: a, i: b } })); }
        });
        el.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const r = e.target.closest('tr[data-pair]');
            if (!r) return;
            e.preventDefault();
            const [a, b] = r.dataset.pair.split('|');
            document.dispatchEvent(new CustomEvent('bm:arc-click', { detail: { e: a, i: b } }));
        });
    },

    primaryKeys() {
        const keys = ['rank','e','i','val'];
        if (this.el.clientWidth >= 690) {
            keys.push('src', ...(STATE.metric === 'weight' ? ['xw','mw'] : ['xv','mv']));
        }
        return keys;
    },

    render() {
        if (!this.el) return;
        // The delayed resize pass can run just after the user sorts.
        // Retain horizontal position across both renders of the expanded table.
        const left = this._all ? this.el.querySelector('.tv-scroll')?.scrollLeft : 0;
        const a = document.activeElement;
        const keep = a && this.el.contains(a) ? (a.dataset?.pair ? `tr[data-pair="${a.dataset.pair}"]` : a.dataset?.tsort ? `[data-tsort="${a.dataset.tsort}"]` : null) : null;
        const p = DataLoader.product();
        const flows = (STATE.filteredData || []).map((d, k) => ({ d, k }));
        const primary = this.primaryKeys();
        // Retain every sortable field in the expanded table, in a predictable order.
        const cols = [...primary.map(key => COLS.find(c => c.k === key)), ...COLS.filter(c => !primary.includes(c.k))];
        if (!this._all && !primary.includes(this.sort.k)) this.sort = {k:'val', dir:-1};
        const col = COLS.find(c => c.k === this.sort.k) || COLS[4];
        const sv = x => { const v = col.v(x.d, x.k); return v == null ? (col.num ? -Infinity : '') : v; };
        flows.sort((x, y) => { const a1 = sv(x), b1 = sv(y); return (typeof a1 === 'number' ? a1 - b1 : String(a1).localeCompare(String(b1))) * this.sort.dir; });
        const est = DataLoader.estActive();
        const unit = STATE.metric === 'weight' ? 'weight (tonnes)' : 'value (US dollars)';
        const classes = c => `${c.num ? 'num' : 'l'} tv-c-${c.k}${primary.includes(c.k) ? '' : ' tv-extra'}`;
        const head = cols.map(c => {
            const on = this.sort.k === c.k;
            const lab = c.k === 'val' ? `${STATE.metric === 'weight' ? 'Weight' : 'Value'} shown` : c.l;
            return `<th scope="col" class="${classes(c)}" aria-sort="${on ? (this.sort.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" class="th-btn" data-tsort="${c.k}">${esc(lab)}${on ? `<span aria-hidden="true"> ${this.sort.dir < 0 ? '↓' : '↑'}</span>` : ''}</button></th>`;
        }).join('') + (est ? '<th scope="col" class="l tv-extra">Experimental estimate (90% interval)</th>' : '');
        const rows = flows.map(({ d, k }) => {
            const isE = DataLoader.isEst(d), iv = DataLoader.interval(d);
            const cells = cols.map(c => {
                let v = c.v(d, k);
                if (c.k === 'val') v = `${isE ? '≈' : ''}${fmtMetric(v)}${d.src === 'm' ? '<sup class="dag">†</sup>' : ''}${isE ? ' <span class="est-badge">est.</span>' : ''}`;
                else if (c.raw) {
                    const label = reportedFigure(d, c.k);
                    v = v == null ? `<span class="muted">${label}</span>` : label;
                }
                else v = esc(v);
                return `<td class="${classes(c)}">${v}</td>`;
            }).join('');
            const estCell = est ? `<td class="l tv-extra">${isE ? `${fmtMetric(DataLoader.val(d))}${iv ? ` (${fmtMetric(iv[0])} – ${fmtMetric(iv[1])})` : ''}` : '<span class="muted">—</span>'}</td>` : '';
            return `<tr data-pair="${d.e}|${d.i}" tabindex="0" class="${STATE.highlightPair === `${d.e}|${d.i}` ? 'on' : ''}" aria-label="${esc(nm(d.e))} to ${esc(nm(d.i))}: ${esc(fmtMetric(DataLoader.val(d)))}${d.src === 'm' ? ', importer’s report' : ''}${isE ? ', estimate' : ''}. Open the pair history">${cells}${estCell}</tr>`;
        }).join('');
        const scope = STATE.scopeFlows || [];
        const count = n => n.toLocaleString('en-US');
        const eligible = scope.filter(d => DataLoader.val(d) > 0 && STATE.flowFilters.has(d.fc)).length;
        const measure = STATE.metric === 'weight' ? 'weight' : 'value';
        const subset = STATE.flowFilters.size < Object.keys(CONFIG.flowColors).length ? ' in visible categories' : '';
        const sortAdvice = this._all ? 'Scroll across for all columns.' : 'Select a heading to sort or a row to open its history.';
        this.el.innerHTML = `<div class="tv">
            <div class="tv-head">
              <button type="button" class="btn-line tv-allcols" data-tallcols aria-pressed="${!!this._all}">${this._all ? 'Fewer columns' : 'All columns'}</button>
              <h2 class="tv-title">${esc(p.label)} &middot; ${STATE.year}${isProvisional(STATE.year) ? ' (provisional)' : ''} &middot; ${unit}</h2>
              ${estimateNotice()}
              <p class="tv-scope"><b>${count(flows.length)} shown</b> of ${count(eligible)} with positive ${measure} under the map rule${subset}. Selection: ${count(scope.length)} directed ${scope.length === 1 ? 'pair' : 'pairs'}.</p>
              <p class="tv-note">${sortAdvice} <b class="dag">†</b> Importer’s report used when annual export data are unavailable.${est ? ' ≈ marks an experimental estimate.' : ''}</p>
            </div>
            ${flows.length ? `<div class="tv-scroll" tabindex="0" role="region" aria-label="Ranked trade flows"><table class="tv-table${this._all ? ' all-cols' : ''}"><caption class="sr-only">Flows in view, ${esc(p.label)}, ${STATE.year}</caption><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
                : '<p class="cl-empty">No flows with data in this selection. Try another year or product, or all economies.</p>'}
          </div>`;
        const scroll = this.el.querySelector('.tv-scroll');
        if (left && scroll) scroll.scrollLeft = left;
        if (keep) focusTableControl(this.el.querySelector(keep));
        else if (!left && scroll && this._all && !primary.includes(this.sort.k)) {
            // The delayed resize can replace the focused button. Preserve the sorted
            // column without taking focus back from another part of the page.
            const sorted = scroll.querySelector('th[aria-sort]:not([aria-sort="none"]) button');
            if (sorted) revealColumn(sorted);
        }
    },
};
