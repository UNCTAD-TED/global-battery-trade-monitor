// Use only for the Monitor's own labels. Never expand codes inside source quotations.
import { h } from './reportTools.js';
import './styles/readingAid.css';

const terms = {
    Y48: 'Basel Convention, Annex II. Plastic waste requiring special consideration. This entry has exclusions, including hazardous plastic waste covered by A3210.',
    A3210: 'Basel Convention, Annex VIII. Hazardous plastic waste, including mixtures, with Annex I constituents at levels that give the waste an Annex III hazardous characteristic.',
    A3180: 'Basel Convention, Annex VIII. This entry covers waste, substances and articles involving PCBs or other specified compounds. The code alone cannot establish the quantity of PCBs.',
    Y10: 'Basel Convention, Annex I. This category includes wastes containing or contaminated with polychlorinated biphenyls, polychlorinated terphenyls or polybrominated biphenyls. It is not specific to PCBs.',
    A1020: 'Basel Convention, Annex VIII. Waste containing antimony, beryllium, cadmium, lead, selenium, tellurium or their compounds as constituents or contaminants. Metal waste in massive form is excluded. This entry is broader than battery waste.',
    A1170: 'Basel Convention, Annex VIII. Unsorted waste batteries except mixtures of List B batteries alone. Also covers batteries outside List B made hazardous by Annex I constituents.',
    B1090: 'Basel Convention, Annex IX. Waste batteries meeting a specification, except batteries made with lead, cadmium or mercury.',
    A1160: 'Basel Convention, Annex VIII. Waste lead-acid batteries, whole or crushed. This comparison uses rows that report A1160 as the sole Basel code.',
    'HS 8549.11': 'Harmonized System, 2022 edition. Waste and scrap of lead-acid accumulators and spent lead-acid accumulators. Customs and Basel reporting can differ in scope.',
    BM: 'Black mass. Powder produced when batteries are mechanically crushed during pre-treatment. The drafts discuss when this material is considered waste.',
    OWB: 'Other waste batteries. These draft technical guidelines cover waste batteries other than waste lead-acid batteries.',
    WLAB: 'Waste lead-acid batteries. These draft technical guidelines address their environmentally sound management.',
    POPs: 'Persistent organic pollutants. The Stockholm Convention addresses chemicals that remain in the environment, accumulate in living organisms and can travel long distances.',
    PCB: 'Polychlorinated biphenyls. In waste descriptions the letters PCB may also refer to printed circuit boards. Check the original report.',
    PFAS: 'Per- and polyfluoroalkyl substances. This page covers selected substances and waste descriptions. It does not measure the entire group.',
    PFOS: 'Perfluorooctane sulfonic acid. Check the reported category for salts or related substances before comparing amounts.',
    PFOA: 'Perfluorooctanoic acid. Check the scope of the reported entry for salts and related compounds.',
    PFHxS: 'Perfluorohexane sulfonic acid. A reported waste weight includes other materials in the waste.',
};

// The Monitor assigns attachment IDs. Document symbols belong to the drafts.
export function libraryFileId(id) {
    return explain(id, 'Monitor file ID. Search the Document Library for this attachment. Use the original file when citing it.', { preferAbove: true });
}

const draftSymbols = {
    'UNEP/CHW/OEWG.15/INF/9/Rev.1': 'Other waste batteries',
    'UNEP/CHW/OEWG.15/INF/8/Rev.1': 'Waste lead-acid batteries',
    'UNEP/CHW/WB_SIWG.4/3': 'Other waste batteries',
    'UNEP/CHW/WB_SIWG.4/2': 'Waste lead-acid batteries',
};

export function draftSymbol(symbol) {
    if (!Object.hasOwn(draftSymbols, symbol)) return symbol;
    const note = symbol.includes('OEWG')
        ? 'July 2026 draft circulated after the 15th meeting of the Open-ended Working Group (OEWG).'
        : 'October 2026 working text prepared for the November meeting of the small intersessional working group (SIWG).';
    return explain(symbol, `${draftSymbols[symbol]}. ${note}`, { preferAbove: true });
}

// Only apply to display labels. Keep the underlying fields and CSV untouched.
export function baselEntry(code) {
    if (code === 'A1160') return explain(code, 'Basel Convention, Annex VIII. Waste lead-acid batteries, whole or crushed.');
    if (['A1020', 'A1170', 'B1090'].includes(code)) return explain(code);
    return code;
}

let nextId = 0;
let current;
const dismiss = () => current?.close();

export function explain(label, description = terms[label], { preferAbove = false, control = null } = {}) {
    if (!description) return control || document.createTextNode(label);
    const button = control || h('button','read-term',label);
    button.type = 'button';
    const tip = h('span','read-tip',description);
    tip.id = 'reading-aid-' + ++nextId;
    tip.hidden = true;
    tip.setAttribute('role','tooltip');
    button.setAttribute('aria-describedby',tip.id);
    if (!control) button.setAttribute('aria-expanded','false');
    const wrap = h('span',control ? 'read-control' : 'read-wrap',button,tip);
    let pinned = false, timer, listeners;

    function close(){
        clearTimeout(timer);
        listeners?.abort();
        pinned = false;
        if (current?.tip !== tip) return;
        current = null;
        tip.hidden = true;
        if (!control) button.setAttribute('aria-expanded','false');
    }
    function show(){
        clearTimeout(timer);
        if (current?.tip === tip) return;
        dismiss();
        current = {tip,close};
        tip.hidden = false;
        if (!control) button.setAttribute('aria-expanded','true');
        const rect = button.getBoundingClientRect();
        const w = tip.offsetWidth, ht = tip.offsetHeight;
        tip.style.left = Math.max(10,Math.min(rect.left,document.documentElement.clientWidth - w - 10))+'px';
        // For source identifiers leave the figure or extract below them visible.
        // The fixed header can occupy two lines on a small laptop.
        const topEdge = Math.max(0,document.getElementById('main-header')?.getBoundingClientRect().bottom || 0);
        const above = rect.top - topEdge >= ht + 12 && (preferAbove || rect.bottom + ht + 12 > innerHeight);
        tip.style.top = (above ? rect.top - ht - 6 : rect.bottom + 6)+'px';
        listeners = new AbortController();
        const opt = {capture:true,signal:listeners.signal};
        document.addEventListener('keydown', e=>{
            if (e.key === 'Escape') {e.stopPropagation(); close();}
        },opt);
        document.addEventListener('pointerdown', e=>{if (!wrap.contains(e.target)) close();},opt);
        document.addEventListener('scroll', e=>{
            if (e.target === tip) return;
            // Focusing a term can queue a scroll event before the tip is positioned.
            // Only dismiss when the trigger actually moves away from that position.
            const now = button.getBoundingClientRect();
            if (now.top !== rect.top || now.left !== rect.left) close();
        },opt);
        window.addEventListener('resize',close,opt);
        window.addEventListener('hashchange',close,opt);
    }
    // A new page can move a term under a stationary pointer. Wait for actual
    // mouse movement on the term before covering any of the newly loaded text.
    let awaitingMove = false;
    wrap.addEventListener('pointerenter', e=>{
        if (e.pointerType !== 'mouse') return;
        clearTimeout(timer);
        awaitingMove = current?.tip !== tip;
    });
    wrap.addEventListener('pointermove', e=>{
        if (awaitingMove && e.pointerType === 'mouse') {
            awaitingMove = false;
            show();
        }
    });
    wrap.addEventListener('pointerleave', ()=>{
        awaitingMove = false;
        if (!pinned && document.activeElement !== button) timer=setTimeout(close,220);
    });
    button.addEventListener('focus',()=>{if (!control || button.matches(':focus-visible')) show();});
    button.addEventListener('blur',close);
    // Chart buttons keep their original click/tap action and aria-pressed state.
    button.addEventListener('click',control ? close : ()=>{
        if (pinned) close();
        else {show(); pinned=true;}
    });
    return wrap;
}
