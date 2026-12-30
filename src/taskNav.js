// Header "All tasks" disclosure (desktop). On phones the same list sits inside the #btn-menu sheet.
import { PHONE_Q } from './config.js';

export function initTaskNav() {
    const root = document.getElementById('task-nav');
    const btn = document.getElementById('task-nav-btn');
    if (!root || !btn || root.dataset.bound) return;
    root.dataset.bound = '1';
    const menu = document.getElementById('task-nav-menu');
    const isOpen = () => root.classList.contains('open');
    const set = (open, refocus) => {
        root.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
        if (!open && refocus && btn.getClientRects().length) btn.focus();
    };
    // only items that are on screen: an edition may hide some, and a closed popover has none
    const visible = () => [btn, ...menu.querySelectorAll('.mode-tab')].filter(el => el.getClientRects().length && !el.closest('[hidden], [inert]'));
    btn.addEventListener('click', () => {
        set(!isOpen());
        if (isOpen()) (menu.querySelector('.mode-tab.on, .mode-tab[aria-current]') || visible().find(el => el !== btn))?.focus();
    });
    // choosing a task (the native data-act / hash handlers still run) closes the menu
    menu.addEventListener('click', (e) => { if (e.target.closest('.mode-tab')) set(false, isOpen()); });
    document.addEventListener('pointerdown', (e) => { if (isOpen() && !root.contains(e.target)) set(false); });
    document.addEventListener('focusin', (e) => { if (isOpen() && !root.contains(e.target)) set(false); });
    root.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); set(false, true); return; }
        if (!isOpen() || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
        const items = visible();
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    });
    // Tab out of the header (or past the last task) leaves the popover closed, not hanging
    root.addEventListener('focusout', (e) => { if (isOpen() && e.relatedTarget && !root.contains(e.relatedTarget)) set(false); });
    // a layout change (phone / desktop) closes it; a keyboard resize must not, so no window resize listener
    const close = () => set(false);
    window.addEventListener('hashchange', close);
    matchMedia(PHONE_Q).addEventListener?.('change', close);
}
