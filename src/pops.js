import {validateBundle,validateQuantities} from './popsValidation.js';
import {h,link} from './reportTools.js';
import {loadReports} from './reportData.js';
import './styles/pops.css';

const datasets = {
    pops: ['chemicals','pcb'],
    pcb: ['pcb'],
    pfas: ['chemicals','pfas'],
    management: ['management'],
    circular: ['chemicals','circular']
};
const views = {
    pops: () => import('./popsCoverage.js').then(m=>m.mountPopsCoverage),
    pcb: () => import('./popsPCB.js').then(m=>m.mountPopsPCB),
    pfas: () => import('./popsPFAS.js').then(m=>m.mountPopsPFAS),
    management: () => import('./popsManagement.js').then(m=>m.mountPopsManagement),
    circular: () => import('./popsCircular.js').then(m=>m.mountPopsCircular)
};
const store = new Map();
function fetchTables(name) {
    if (!store.has(name)) store.set(name, fetch('data/pops-'+name+'.json').then(async r=>{
        if (!r.ok) throw new Error('POPs data unavailable');
        const {tables,extracted}=await r.json();
        if (extracted!=='2026-12-17' || !tables) throw new Error('Inconsistent POPs snapshot');
        validateBundle(name,tables);
        return Object.fromEntries(Object.entries(tables).map(([key,[fields,...rows]])=>{
            if (!rows.length || rows.some(row=>row.length!==fields.length)) throw new Error('Invalid '+key);
            return [key,rows.map(row=>Object.fromEntries(fields.map((f,i)=>[f,row[i]])))];
        }));
    }).catch(e=>{store.delete(name);throw e;}));
    return store.get(name);
}
export async function showPops(root,view,title,params,names,current,replace) {
    const [mount,bc,...bundles]=await Promise.all([views[view](),loadReports('coverage',names),...['parties',...datasets[view]].map(fetchTables)]);
    if(!current())return;
    if (bc.extracted!=='2026-12-16')throw new Error('Different Basel snapshot');
    const data=Object.assign({},...bundles);
    try {
        validateQuantities(data);
    } catch (error) {
        // A mismatch can come from either file. Retry with fresh inputs.
        for (const name of ['parties',...datasets[view]]) store.delete(name);
        throw error;
    }
    data.names={...bc.names,...Object.fromEntries(data.countries.map(p=>[p.iso,p.name]))};
    data.byParty=new Map(data.countries.map(p=>[p.iso,p]));
    data.basel=bc.countries.flatMap(p=>p.cells.map(c=>({iso:p.iso,year:String(c.year),submitted:c.date,url:c.url})));
    data.byBasel=new Map(data.basel.map(r=>[r.iso+r.year,r]));
    for(const row of data.legacy||[]){
        const orig=data.byBasel.get(row.iso+row.year);
        if(orig) { orig.url=row.url; if(!orig.submitted)orig.submitted=row.submitted; }
        else { data.byBasel.set(row.iso+row.year,row); data.basel.push(row); }
    }
    const head=h('h1','',title);head.id='comparison-h';head.tabIndex=-1;
    const body=h('div','br-body ps-body');
    const help=h('details','ps-help',
        h('summary','','Sources and original reports'),
        h('p','','Choose a party to find its report. For Stockholm cycles 3–6 and Basel, select a language and press Start. Early Stockholm reports open in the archive. Cycle 1 links to parts A, B and C separately. Stockholm Part B, sections V and VI cover disposal and trade. Part C, section III covers PCB equipment, liquids and other waste. Basel tables 4 and 5 cover exports and imports, numbered 6 and 7 through 2015.'),
        h('p','',link('Stockholm reports by cycle','https://chm.pops.int/Countries/Reporting/NationalReports/tabid/3668/Default.aspx'),' · ',
          link('Basel reporting system','https://www.basel.int/tabid/3356/Default.aspx'),' · ',
          link('Basel waste codes and annexes','https://www.basel.int/Portals/4/download.aspx?e=UNEP-CHW-IMPL-CONVTEXT-2023.English.pdf'),' · ',link('UN Comtrade','https://comtradeplus.un.org/')));
    root.replaceChildren(h('div','br-page ps-page',h('div','ps-top',head,help),body,
        h('footer','br-source','Stockholm national reports and UN Comtrade extracted 17 December 2026. Basel reports extracted 16 December 2026. Basel 2025 and Stockholm 2026 data are partial. Missing data do not imply zero activity.')));
    mount(body,data,params,state=>{
        if(current()) replace(new URLSearchParams({reports:view,...Object.fromEntries(Object.entries(state).filter(([,v])=>v!=='' && v!=null))}));
    });
}
