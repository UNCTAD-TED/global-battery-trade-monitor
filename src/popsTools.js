import { h, link, fmt, downloadCSV } from './reportTools.js';
import { renderReportMap } from './reportMap.js';
import './styles/pops.css';

export const cycleOptions = [6,5,4,3].map(n => [String(n),'Cycle ' + n + ' · ' + (2002+4*n) + (n===6?' (partial)':'')]);
// Group the integer part only. Preserve reported precision and free text.
export function amount(value, unit) {
    const text = String(value ?? '').trim();
    if (!text) return '—';
    if (/\bweight missing$|kg$/i.test(text)) return text;
    let number = text;
    if (/^\d+(\.\d+)?$/.test(text)) {
        const [whole, decimal] = text.split('.');
        number = [whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','), decimal].filter(Boolean).join('.');
    }
    return unit === 'see original' ? number + ' (see report for unit)' : number + ' ' + unit;
}

export function unitB(r) {
    if (r.cycle !== '6') return 'see original';
    return r.activity === 'DISPOSAL' ? 't' : 'kg';
}
// A valid linked country or year can have no records in this extract.
// Keep that filter visible so a missing subset never expands to global totals.
export const linkedIso = value => /^(?:[a-z]{3}|EU)$/i.test(value || '') ? value.toUpperCase() : '';
export const linkedYear = (value,fallback='') => /^\d{4}$/.test(value || '') ? value : fallback;
export function yearOptions(years,selected,all='') {
    const choices = years.map(y=>[y,y]);
    if (selected && selected!==all && !years.includes(selected)) choices.unshift([selected,selected]);
    return [[all,'All years'], ...choices];
}
export function countryOptions(data,isos,selected='') {
    const items = [...new Set([...isos,selected])].filter(Boolean).map(i => [i,data.names[i] || i]);
    return [['','All parties'],...items.sort((a,b)=>a[1].localeCompare(b[1], 'en'))];
}
export function field(label,value,choices,onchange) {
    const control = h('select','ps-select',choices.map(([key,title])=>new Option(title,key)));
    control.value = String(value);
    control.addEventListener('change',()=>{
        const parent = control.closest('.ps-body');
        onchange(control.value);
        if (parent && !control.isConnected) [...parent.querySelectorAll('label.ps-field')].find(l=>l.firstChild.textContent===label)?.querySelector('select')?.focus({preventScroll:true});
    });
    return h('label',label === 'Reporting cycle' ? 'ps-field ps-cycle' : 'ps-field',h('span','',label),control);
}
export function kpis(items) {
    return h('dl','ps-kpis',items.map(([value,label,hint])=> h('div','ps-kpi',
        h('dt','',label), h('dd','ps-number', typeof value==='number'?fmt(value):value),
        hint ? h('dd','ps-hint',hint) : null)));
}
export function bars(rows, { active, summary = false, describe = null } = {}) {
    const max=Math.max(1,...rows.map(r=>r[1]));
    if (!rows.length) return h('p','ps-note','No matching records.');
    return h('ul','ps-bars',rows.map(([label,n,fn])=>{
        const fill=h('span','ps-fill');
        fill.style.width=(100*n/max)+'%';
        const el=h(fn?'button':'div','ps-bar',h('span','',label),h('strong',summary ? 'ps-number' : '',fmt(n)),h('span','ps-track',fill));
        if(fn){
            el.type='button';
            if (active !== undefined) el.setAttribute('aria-pressed', String(label === active));
            el.addEventListener('click',()=>{
                const parent = el.closest('.ps-body');
                const restore = document.activeElement === el;
                fn();
                if (restore && parent && !el.isConnected) {
                    const target = [...parent.querySelectorAll('button.ps-bar')].find(b=>b.firstChild.textContent===label);
                    target?.focus({preventScroll:true});
                }
            });
        }
        return h('li','',describe ? describe(label,el) : el);
    }));
}
// Reuse each column name as a visible row label at small widths.
export function reportTable(headers, rows, size, numeric = [], makeLabel = null) {
    // Interactive labels need separate nodes on desktop and mobile. Create
    // the mobile controls only for the rows on the current page.
    const grid = table(makeLabel ? headers.map(makeLabel) : headers, rows, size, numeric, (value, i) => {
        const label = h('span', 'pf-label', makeLabel ? makeLabel(headers[i],i) : headers[i]);
        if (!makeLabel) label.setAttribute('aria-hidden', 'true');
        return [label, h('span', 'pf-cell', value == null || value === '' ? '—' : value)];
    });
    grid.classList.add('pf-table');
    return grid;
}

export function table(headers,rows,size=12,numeric=[],formatCell=null) {
    if(!rows.length)return h('p','ps-empty','No matching records. Try another selection.');
    const body=h('tbody','');
    const t=h('table','ps-table',h('thead','',h('tr','',headers.map((text,i)=>h('th',numeric.includes(i)?'ps-amount':'',text)))),body);
    const pane=h('div','ps-scroll',t);
    pane.tabIndex=0;
    const prev=h('button','ps-btn','Previous'),next=h('button','ps-btn','Next');
    const status=h('span','');
    status.setAttribute('role','status');
    let offset=0;
    function paint(){
        const end=Math.min(rows.length,offset+size);
        body.replaceChildren(...rows.slice(offset,end).map(row=>h('tr','',row.map((cell,i)=>
            h('td',numeric.includes(i)?'ps-amount':'',formatCell ? formatCell(cell,i) : (cell==null||cell===''?'—':cell))))));
        status.textContent=fmt(offset+1)+'–'+fmt(end)+' of '+fmt(rows.length);
        prev.disabled=!offset;
        next.disabled=end>=rows.length;
    }
    prev.onclick=()=>{offset-=size;paint();};
    next.onclick=()=>{offset+=size;paint();};
    paint();
    return h('div','ps-grid',pane, rows.length>size?h('div','ps-pager',prev,status,next):null);
}
export function csvButton(filename,headers,rawRows) {
    const b=h('button','ps-btn ps-csv','Download CSV ('+fmt(rawRows.length)+')');
    b.type='button';
    b.disabled=!rawRows.length;
    b.addEventListener('click',()=>{
        const state=new URLSearchParams(location.hash.slice(1));
        const page=state.get('reports');
        const filters=[...b.closest('.ps-body').querySelectorAll('label.ps-field')].map(l=>l.firstChild.textContent+' '+l.querySelector('select')?.selectedOptions[0]?.text).join(' | ');
        downloadCSV(filename,[...headers,'Page selections (fixed examples have separate scope)','Monitor view','Stockholm and Comtrade snapshot','Basel snapshot'],
            rawRows.map(row=>[...row,filters,page,'2026-12-17','2026-12-16']));
    });
    return b;
}
export function reportUrl(data,iso,cycle) {
    const p=data.byParty.get(iso);
    if (!p?.['c'+cycle]) return '';
    if (p['url'+cycle]) return p['url'+cycle];
    if (cycle==='1') return 'https://article15.pops.int/round1/ListNationalReports.aspx';
    if (cycle==='2') return 'https://article15.pops.int/round2/Reports/Reports.aspx';
    return p['url'+cycle] || '';
}
export function source(data,iso,cycle) {
    const u=reportUrl(data,iso,cycle);
    if(!u)return h('span','ps-muted','—');
    const party=data.byParty.get(iso);
    if (cycle==='1' && party.url1a && party.url1 && party.url1c) {
        return h('span','','Stockholm ',...['A','B','C'].map((part,i)=>link(part+' ↗',[party.url1a,party.url1,party.url1c][i],'ps-source')));
    }
    const a=link(party['url'+cycle]?'Stockholm ↗':'Cycle index ↗',u,'ps-source');
    a.title=(data.names[iso]||iso)+' · cycle '+cycle;
    a.setAttribute('aria-label','Stockholm report · '+a.title);
    return a;
}
export function baselSource(data,iso,year) {
    const u=data.byBasel.get(iso+year)?.url;
    if(!u)return h('span','ps-muted','—');
    const a=link('Basel ↗',u,'ps-source');
    a.title=(data.names[iso]||iso)+' · '+year;
    a.setAttribute('aria-label','Basel report · '+a.title);
    return a;
}
export function mapPanel(data,rows,selected,onPick) {
    const box=h('div','ps-map');
    const markers=rows.filter(([iso,n])=>iso&&n>0).map(([iso,n,description])=>({
        iso,role:'site',count:n,label:(data.names[iso]||iso)+' · '+(description ?? fmt(n))
    }));
    if(!markers.length)return h('p','ps-empty','No matching parties on this map.');
    renderReportMap(box,{markers,selected,onSelect:onPick,partyMap:true});
    box.querySelector('svg')?.setAttribute('aria-label','Parties in the current selection');
    const omitted = box.querySelector('small');
    if (omitted) {
        const shown = new Set([...box.querySelectorAll('.br-marker')].map(dot=>dot.dataset.iso));
        const others = markers.filter(m=>!shown.has(m.iso));
        omitted.replaceChildren('Additional parties · ', ...others.map(m=>{
            const b=h('button','ps-btn',m.label);
            b.onclick=()=>onPick(m.iso);
            return b;
        }));
    }
    return box;
}
