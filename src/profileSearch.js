import './styles/profileSearch.css';
import names from './profileNames.json';
import { economyFlag } from './economyFlag.js';

const codes = Object.keys(names).sort((a, b) => names[a][0].localeCompare(names[b][0], 'en'));
const fold = (text) =>
    text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
export const profileName = (iso) => (Object.hasOwn(names, iso) ? names[iso][0] : null);

export function profileHash(iso, year = 2024, product, unit, side) {
    const query = new URLSearchParams({ reports: 'profile', iso, year });
    if (product && product !== 'SPENT_ALL') query.set('product', product);
    if (unit === 'value') query.set('unit', unit);
    if (side === 'M') query.set('side', side);
    return '#' + query;
}

export function profileSearch(id) {
    return `<div class="profile-search">
        <label for="${id}">Country profile</label>
        <div class="profile-field">
            <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/></svg>
            <input id="${id}" role="combobox" aria-expanded="false" aria-controls="${id}-list" aria-autocomplete="list"
                placeholder="Search by name or code" autocomplete="off" type="search" maxlength="100">
        </div>
        <ul role="listbox" aria-label="Economies and parties" id="${id}-list" hidden></ul>
        <span role="status" class="sr-only"></span>
    </div>`;
}

// Keep focus in the field, including when moving through results on a keyboard.
export function bindProfileSearch(root, select) {
    const field = root.querySelector('input'),
        list = root.querySelector('ul');
    const dialog = root.closest('dialog');
    let index = -1,
        matches = [];
    function close() {
        list.hidden = true;
        field.setAttribute('aria-expanded', 'false');
        field.removeAttribute('aria-activedescendant');
        index = -1;
    }
    function activate(next) {
        if (!matches.length) return;
        list.children[index]?.setAttribute('aria-selected', 'false');
        index = (next + matches.length) % matches.length;
        const current = list.children[index];
        current.setAttribute('aria-selected', 'true');
        field.setAttribute('aria-activedescendant', current.id);
        current.scrollIntoView({ block: 'nearest' });
    }
    function show() {
        const q = fold(field.value.trim());
        const exact = q.toUpperCase();
        matches = codes.includes(exact)
            ? [exact]
            : codes.filter((k) => fold(k + ' ' + names[k].join(' ')).includes(q));
        if (q) {
            const rank = (k) =>
                Math.min(...names[k].map((n) => (fold(n) === q ? 0 : fold(n).startsWith(q) ? 1 : 2)));
            matches.sort((a, b) => rank(a) - rank(b));
        }
        index = -1;
        field.removeAttribute('aria-activedescendant');
        list.replaceChildren(
            ...matches.map((iso, i) => {
                const item = document.createElement('li');
                item.id = field.id + '-' + iso;
                item.dataset.result = i;
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', 'false');
                item.innerHTML = economyFlag(iso) + '<span></span><small>' + iso + '</small>';
                const flag = item.querySelector('img');
                if (flag) flag.loading = 'lazy';
                item.querySelector('span').textContent = profileName(iso);
                return item;
            }),
        );
        const message = matches.length ? matches.length + ' results' : 'No matches. Try another name or code.';
        root.querySelector('[role=status]').textContent = message;
        if (!matches.length) list.innerHTML = '<li role="presentation">' + message + '</li>';
        list.hidden = false;
        list.scrollTop = 0;
        field.setAttribute('aria-expanded', 'true');
        if (q && matches.length) activate(0);
    }
    function choose(i) {
        const iso = matches[i];
        if (!iso) return;
        field.value = '';
        close();
        select(iso);
    }
    field.onfocus = field.oninput = show;
    field.onclick = () => {
        if (list.hidden) show();
    };
    field.onkeydown = (e) => {
        if (e.isComposing) return;
        if (e.key === 'Escape' && !dialog && !list.hidden) {
            e.preventDefault();
            e.stopPropagation();
            close();
        } else if (e.key === 'Enter' && index >= 0) {
            e.preventDefault();
            choose(index);
        } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault();
            if (list.hidden) show();
            activate(e.key === 'ArrowDown' ? index + 1 : index < 0 ? matches.length - 1 : index - 1);
        }
    };
    list.onmousedown = (e) => e.preventDefault();
    list.onclick = (e) => {
        const row = e.target.closest('[data-result]');
        if (row) choose(+row.dataset.result);
    };
    if (!dialog) field.onblur = close;
}
