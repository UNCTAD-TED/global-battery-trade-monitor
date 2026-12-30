// Waste descriptions: the result list. Rows arrive sorted by year and directed route, so the two
// reporting sides of one route sit together under a shared heading. A heading groups rows for
// reading only; it never says that two rows describe the same shipment.
import './styles/evidenceList.css';

const PAGE = 50;
const ROLE = { X: 'Export report', M: 'Import report' };

const node = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};
const num = (n) => n.toLocaleString('en');

export function evidenceList({ st, data, nm, mark, weight, onSelect }) {
  const ul = node('ul', 'bev-list');
  ul.setAttribute('aria-label','Matching records grouped by route');
  const status = node('span', 'bev-pageinfo');
  const prev = node('button', 'bev-pagebtn', '‹ Previous');
  const next = node('button', 'bev-pagebtn', 'Next ›');
  prev.type = next.type = 'button';
  const pager = node('div', 'bev-pager', prev, status, next);
  const el = node('div', 'bev-listwrap', ul, pager);
  el.setAttribute('data-evidence-list', '');

  let rows = [];
  let page = 0;
  let stop = '';           // id holding the roving tab stop

  const pages = () => Math.max(1, Math.ceil(rows.length / PAGE));
  const items = () => [...ul.querySelectorAll('.bev-item')];
  const selected = () => ul.querySelector('.bev-item.is-on');

  const groupKey = (r) => (r.e && r.i ? `${r.year}|${r.e}|${r.i}` : `${r.year}|${r.iso}|${r.side}|${r.partner || ''}`);
  const groupLabel = (r) => (r.e && r.i ? `${nm(r.e)} → ${nm(r.i)}` : `${nm(r.iso)} · no valid partner`);

  const reveal = (b) => {
    if (!b) return;
    const w = el.getBoundingClientRect();
    const r = b.getBoundingClientRect();
    const foot = pager.hidden ? 0 : pager.offsetHeight;
    if (r.top < w.top) el.scrollTop -= w.top - r.top;
    else if (r.bottom > w.bottom - foot) el.scrollTop += r.bottom - (w.bottom - foot);
  };

  const mark1 = (r) => {
    const w = weight(r);
    const b = node('button', 'bev-item' + (r.id === st.id ? ' is-on' : ''),
      node('span', 'bev-head',
        node('span', 'bev-route',
          node('span', 'bev-role bev-role-' + (r.side === 'M' ? 'm' : 'x'), ROLE[r.side] || 'Report'),
          node('span', 'bev-who', ' · ' + nm(r.iso))),
        node('strong', 'bev-tonnes' + (w.miss ? ' is-miss' : ''), w.t)),
      node('span', 'bev-meta', r.rawCode || 'Basel field blank'),
      node('span', 'bev-snip', mark(String(r.text || '').slice(0, 140) || 'No description', st.q)));
    b.type = 'button';
    b.dataset.id = r.id;
    b.setAttribute('aria-pressed', r.id === st.id ? 'true' : 'false');
    b.tabIndex = r.id === stop ? 0 : -1;
    b.addEventListener('click', () => choose(r, b));
    return b;
  };

  function choose(r, b) {
    stop = r.id;
    for (const x of items()) {
      const on = x.dataset.id === r.id;
      x.classList.toggle('is-on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
    }
    b.focus({ preventScroll: true });
    reveal(b);
    onSelect(r);
  }

  function draw() {
    const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
    ul.replaceChildren();
    let key = null;
    let group = null;
    const heads = [];
    for (const r of slice) {
      const k = groupKey(r);
      if (k !== key) {
        key = k;
        const li = node('li', 'bev-group', node('span', 'bev-year', String(r.year)), node('h3', 'bev-pair', groupLabel(r)));
        const count = node('span', 'bev-count-note');
        li.append(count);
        heads.push([count, 0]);
        group = heads[heads.length - 1];
        ul.append(li);
      }
      group[1] += 1;
      const li = node('li', 'bev-row', mark1(r));
      ul.append(li);
    }
    for (const [c, n] of heads) c.textContent = n > 1 ? `${n} rows${rows.length > PAGE ? ' on this page' : ''}` : '';
    if (!items().some((b) => b.tabIndex === 0)) {
      const first = selected() || items()[0];
      if (first) first.tabIndex = 0;
    }
    pager.hidden = rows.length <= PAGE;
    const a = page * PAGE + 1;
    const z = Math.min(rows.length, a + PAGE - 1);
    status.textContent = rows.length ? `${num(a)}–${num(z)} of ${num(rows.length)}` : '';
    prev.disabled = page === 0;
    next.disabled = page >= pages() - 1;
  }

  const go = (p, from) => {
    page = Math.min(Math.max(p, 0), pages() - 1);
    if (from) {
      const first = rows[page * PAGE];
      stop = first.id;
      onSelect(first, true);
    }
    draw();
    el.scrollTop = 0;
    if (from && from.disabled) (from === next ? prev : next).focus({ preventScroll: true });
  };
  prev.addEventListener('click', () => go(page - 1, prev));
  next.addEventListener('click', () => go(page + 1, next));

  ul.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    let to = null;
    if (e.key === 'ArrowDown') to = i + 1;
    else if (e.key === 'ArrowUp') to = i - 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = list.length - 1;
    else return;
    e.preventDefault();
    let t = list[to];
    if (!t && to >= list.length && page < pages() - 1) {
      go(page + 1);
      t = items()[0];
    } else if (!t && to < 0 && page > 0) {
      go(page - 1);
      const l = items();
      t = l[l.length - 1];
      el.scrollTop = el.scrollHeight;
    }
    if (!t) return;
    for (const x of items()) x.tabIndex = x === t ? 0 : -1;
    t.focus({ preventScroll: true });
    reveal(t);
  });

  function render(next_) {
    rows = next_ || [];
    const k = st.id ? rows.findIndex((r) => r.id === st.id) : -1;
    page = k >= 0 ? Math.floor(k / PAGE) : 0;
    stop = k >= 0 ? st.id : '';
    draw();
    el.scrollTop = 0;
    reveal(selected());
  }

  function focusSelected() {
    const k = rows.findIndex((r) => r.id === st.id);
    if (k >= 0 && Math.floor(k / PAGE) !== page) {
      page = Math.floor(k / PAGE);
      stop = st.id;
      draw();
    }
    const b = selected() || items()[0];
    if (!b) return;
    b.focus({ preventScroll: true });
    reveal(b);
    if (window.matchMedia('(max-width: 820px)').matches) b.scrollIntoView({ block: 'nearest' });
  }

  return { el, render, focusSelected };
}
