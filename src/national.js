import { h, link } from './reportTools.js';
import { nationalDirectory } from './nationalDirectory.js';
import { nationalReport } from './nationalReport.js';
import { nationalRows } from './nationalRows.js';
import './styles/national.css';

// Country changes create a history entry. Adjusting the filters, year or open row
// updates only the current entry, so Back always returns to the original list.
export function mountNational(root, data, params, change) {
    const iso = (params.get('iso') || '').trim().toUpperCase();
    const country = data.countries.find(c => c.iso === iso);
    const requested = params.get('year');
    const valid = data.years.includes(Number(requested));
    let year = valid ? Number(requested) : 2024;
    let side = country && ['M', 'X'].includes(params.get('side')) ? params.get('side') : '';
    const filters = {
        region: data.countries.some(c => c.region === params.get('region')) ? params.get('region') : '',
        query: params.get('query') || '',
        sort: /^-?(name|date|candidates|share)$/.test(params.get('sort')) ? params.get('sort') : '-candidates'
    };
    function state(party) {
        const values = {year};
        if (party) values.iso = party;
        if (party && side) values.side = side;
        if (filters.region) values.region = filters.region;
        if (filters.query) values.query = filters.query;
        if (filters.sort !== '-candidates') values.sort = filters.sort;
        return values;
    }
    const partyHref = party => '#' + new URLSearchParams({reports:'national', ...state(party)});
    const sync = () => change(state(country?.iso));
    const page = document.getElementById('pages');
    const title = root.parentElement.querySelector('#comparison-h');
    const actions = h('div', 'nat-actions');
    title.after(actions);
    root.parentElement.classList.add('nat-page');
    const warning = h('p', 'nat-warning');
    if (iso && !country) warning.append('This party is not in the current roster. Choose a party below. ');
    if (requested && !valid) warning.append('The requested year is unavailable. Showing 2024.');
    if (warning.textContent) {
        warning.setAttribute('role','status');
        root.before(warning);
        sync();
    }
    function render() {
        const matrix = new URLSearchParams({reports:'coverage', year});
        if (country) matrix.set('iso', country.iso);
        else if (filters.region) matrix.set('region', filters.region);
        actions.replaceChildren(link('Country-by-year matrix', '#' + matrix));
        if (country) {
            actions.prepend(link(filters.query || filters.region ? '← Back to results' : '← All parties', partyHref('')));
            const selection = {data, country, year, side};
            root.replaceChildren(nationalReport({
                ...selection,
                detail: side ? nationalRows({data, country:country.iso, year, side}) : null,
                setSide(value) {
                    side = value;
                    sync();
                    render();
                    if (!value) return;
                    requestAnimationFrame(() => {
                        const row = root.querySelector('.nr-row.is-open');
                        if (!row || !row.isConnected) return;
                        const bounds = page.getBoundingClientRect();
                        const top = row.getBoundingClientRect().top;
                        if (top < bounds.top || top > bounds.bottom - 310) row.scrollIntoView({block:'start'});
                    });
                },
                setYear(value) { year = value; sync(); render(); }
            }));
        } else {
            root.replaceChildren(nationalDirectory({
                data, year, partyHref, ...filters,
                setYear(value) {
                    const key = document.activeElement.id;
                    year = value;
                    sync();
                    render();
                    (document.getElementById(key) || root.querySelector('select'))?.focus({preventScroll:true});
                },
                setFilters(next) {
                    Object.assign(filters, next);
                    sync();
                    if (filters.region) matrix.set('region',filters.region);
                    else matrix.delete('region');
                    actions.lastElementChild.href = '#' + matrix;
                }
            }));
        }
    }
    render();
    root.addEventListener('click', event => {
        const anchor = event.target.closest('a[href^="#"]');
        if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        history.replaceState({...history.state, nationalBack: {
            hash:location.hash, scroll:page.scrollTop, href:anchor.getAttribute('href')
        }}, '');
    });
    const back = history.state?.nationalBack;
    if (back?.hash === location.hash) requestAnimationFrame(() => {
        if (!root.isConnected || location.hash !== back.hash) return;
        page.scrollTop = back.scroll;
        [...root.querySelectorAll('a')].find(a => a.getAttribute('href') === back.href)?.focus({preventScroll:true});
    });
}
