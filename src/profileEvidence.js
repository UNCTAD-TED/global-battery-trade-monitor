import './styles/profileEvidence.css';

const questions = {
    Q3b: 'Exports for final disposal',
    Q3c: 'Exports for recovery',
    Q3d: 'Imports for final disposal',
    Q3e: 'Imports for recovery',
    Q3f: 'Transit',
};
const topics = {
    regulation: 'National measures', trade: 'Customs trends', partners: 'Trading partners',
    comparison: 'Report comparison', classification: 'Waste classification',
    reporting: 'Report coverage', recovery: 'Recovery', agreements: 'Agreements',
    gaps: 'Evidence gaps', implications: 'Questions for review',
};
const modes = { controls: 'Reported restrictions', weights: 'Weight checks', notes: 'Research notes' };
const basis = {world: 'World total', partner_reference: 'Partner-based reference', unresolved: 'Incomplete weight', monthly_only: 'Monthly records only'};
const reasons = {
    annual_code_without_monthly: 'An annual code has no monthly records',
    annual_not_positive_world: 'A code lacks a positive World weight',
    hs_revision_mismatch: 'HS revisions differ',
    monthly_only_code: 'A monthly code is absent from the annual data',
    months_lt_12: 'A code has fewer than 12 months',
    unknown_monthly_weight: 'Some monthly weights are unknown',
    partner_exceeds_world: 'Partner weight exceeds the World figure',
};
const valid = (dict, val, fallback) => Object.hasOwn(dict,val) ? val : fallback;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const answerCell = cell => Array.isArray(cell) && ['Yes','No'].includes(cell[0]) ? cell : null;

// The overview and the detailed checks must agree. Reject an inconsistent direction
// without losing the other direction or the rest of the country profile.
function validWeight(r) {
    if (!record(r) || !Object.hasOwn(basis,r.annual_basis) || !Array.isArray(r.codes) || !r.codes.length) return false;
    const codes = new Set();
    let total = 0;
    for (const c of r.codes) {
        if (!record(c) || !c.hs_code || codes.has(c.hs_code)) return false;
        codes.add(c.hs_code);
        const known = +c.monthly_months - +c.monthly_unknown_months;
        if (!Number.isInteger(known) || known < 0 || known > 12) return false;
        if (c.status==='world_positive' || c.status==='recovered_partner_sum') {
            if (!Number.isFinite(c.final_kg) || c.final_kg<=0) return false;
            total += c.final_kg;
        } else if (c.final_kg!=null || !['monthly_only_code','missing_weight_with_value','zero_weight_with_value'].includes(c.status)) return false;
    }
    const annual=r.codes.filter(c=>c.status!=='monthly_only_code');
    const expected=!annual.length?'monthly_only':annual.some(c=>c.final_kg==null)?'unresolved':
        annual.some(c=>c.status==='recovered_partner_sum')?'partner_reference':'world';
    if (expected!==r.annual_basis) return false;
    if ((r.annual_t!=null)!==(expected==='world') || (r.reference_t!=null)!==(expected==='partner_reference')) return false;
    const amount = r.annual_t ?? r.reference_t ?? r.partial_subtotal_t ?? 0;
    if (!Number.isFinite(amount) || Math.abs(total/1000-amount)>1e-7) return false;
    if (r.comparison==='eligible') {
        return expected==='world' && Number.isFinite(r.monthly_sum_t) && r.monthly_sum_t>=0 &&
            Number.isFinite(r.difference_pct) && r.codes.every(c=>+c.monthly_months===12 && +c.monthly_unknown_months===0) &&
            Math.abs(100*(r.monthly_sum_t-amount)/amount-r.difference_pct)<1e-6;
    }
    return r.comparison==='withheld' && typeof r.reason==='string';
}

export async function loadEvidence(iso) {
    if (!iso) return null;
    try {
        const r = await fetch('data/research/' + encodeURIComponent(iso) + '.json');
        if (!r.ok) return null;
        const d = await r.json();
        if (d.iso !== iso || ![d.weights,d.answers,d.topics].every(record)) return null;
        for (const pair of Object.values(d.weights)) {
            if (!record(pair)) return null;
            for (const f of ['X','M']) {
                if (Object.hasOwn(pair,f) && !validWeight(pair[f])) pair[f]={invalid:true};
            }
        }
        return d;
    } catch { return null; }
}
export function evidenceView(host, data, q, {esc,fmt,original,setYear,save,name,iso}) {
    const observationsOnly=data?.edition==='observations';
    const available=observationsOnly ? {controls:modes.controls, weights:modes.weights} : modes;
    let view = valid(available, q.get('analysis'), !observationsOnly && Object.hasOwn(topics,q.get('topic'))?'notes':'controls');
    let field = valid(questions, q.get('control'), 'Q3b');
    let topic = valid(topics, q.get('topic'), 'regulation');
    let year;
    let linked = q.has('analysis') || q.has('control') || q.has('topic');
    const yn = (y,k) => answerCell(data.answers[y]?.[k])?.[0];
    const active = (v) => 'aria-pressed="'+v+'"';
    const opts = (dict,v) => Object.entries(dict).map(([k,t]) =>
        `<option value="${k}" ${v===k?'selected':''}>${t}</option>`).join('');
    const num = t => Number.isFinite(t) ? fmt(t)+' t' : '–';
    function controls() {
        const years = Array.from({length:10}, (_,n)=>2016+n);
        const row = data.answers[year], cell = answerCell(row?.[field]);
        const message = year<2016 ? 'This question series starts in 2016.' :
            !Object.keys(data.answers).length ? 'No answers to these five questions were retrieved for this economy.' :
            'No answer to this question in the extract for '+year+'.';
        const table = Object.entries(questions).map(([k,t]) =>
            `<tr><th scope="row">${t}</th>${years.map(y=>{
                const v=yn(y,k);
                const tip=`${y} · ${t} · ${v||'No answer in extract'}`;
                return `<td><button data-question="${k}" data-survey="${y}" class="answer-${v||'none'}" ${active(y===year && field===k)}
                 tabindex="${y===Math.max(2016,year) && field===k?0:-1}" title="${tip}" aria-label="${tip}">${v||'–'}</button></td>`;
            }).join('')}</tr>`).join('');
        const answer = cell ? `<p class="ev-reply"><strong>${cell[0]}</strong> · ${cell[0]==='Yes'?'Restriction reported':'No restriction reported'}</p>
           <div class="ev-verbatim" tabindex="0">${esc(cell[1] || 'No explanatory text in the extract.')}</div>
           <p class="muted">Survey ${year} · ${row.date?'Filed '+esc(row.date)+' (day/month/year)':'Filing date unavailable'} · Record ${esc(cell[2])}</p>
           ${original('Open national report',row.url)}` :
           `<p>${message}</p>${iso==='CIV' && year===2021?'<p>The country tool repeats all 25 entries from 2020. There is no independent 2021 answer here.</p>':''}`;
        return `<div class="ev-grid"><div><h3>Did the party report a restriction?</h3>
           <p class="muted">Basel national reports · Select a cell to read the answer. <span class="ev-swipe" hidden>Swipe for more years.</span><span class="ev-key" id="ev-key-help"> Use the arrow keys to move and Enter to select.</span></p>
           <div class="ev-scroll" tabindex="-1" aria-label="Questionnaire responses by survey year">
           <table class="ev-table" aria-describedby="ev-key-help"><thead><tr><th scope="col">Operation</th>${years.map(y=>`<th scope="col" class="${year===y?'ev-selected':''}">${y}${y===2025?'*':''}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div>
           <button class="ev-jump" data-jump="answer">Read selected answer ↓</button>
           <p class="muted">– No answer in this extract &nbsp; · &nbsp; * 2025 is incomplete</p>
           <p class="muted">Answers cover waste generally. “Yes” may describe a partial restriction. Each rule’s scope and legal effect need separate verification.</p>
           </div><div class="ev-right" tabindex="-1" aria-live="polite">
           <small>${year} · Basel questionnaire · ${field}</small><h3>${questions[field]}</h3>${answer}<button class="ev-jump" data-jump="matrix">↑ Back to questions</button></div></div>`;
    }
    function weights() {
        const pair=data.weights[year];
        const direction = f => {
            const r=pair?.[f];
            const title=f==='X'?'Exports':'Imports';
            if(!r) return `<div><h3>${title}</h3><p>No annual or monthly reporter records here for ${year}.</p></div>`;
            if(r.invalid) return `<div><h3>${title}</h3><p class="ev-warn" role="alert">Weight checks unavailable. The data for this direction are incomplete or inconsistent.</p></div>`;
            const ok=r.comparison==='eligible';
            const issue=(r.reason||'').split(';').map(k=>reasons[k]||esc(k)).join('. ');
            const pct=r.difference_pct;
            const change = pct!==0 && Math.abs(pct)<0.1
                ? 'less than 0.1% '+(pct>0?'higher':'lower')+' than annual weight'
                : 'difference '+(pct>0?'+':'')+fmt(Math.round(pct*10)/10)+'%';
            const answer = ok ? `<p>Monthly sum <b>${num(r.monthly_sum_t)}</b> · ${change}</p>
                 ${Math.abs(r.difference_pct)>10?'<p class="ev-warn">Difference above 10% · check both series.</p>':''}` :
                 `<p class="ev-warn">Comparison withheld</p><small>${issue}.</small>`;
            const codeRows=r.codes.map(c=>{
                const fallback=c.status==='recovered_partner_sum';
                const source=fallback?'Partners':c.status==='world_positive'?'World':c.status==='monthly_only_code'?'Monthly only':'Unknown';
                const rev=c.classification || c.monthly_revisions || '';
                const editions={H2:'2002',H3:'2007',H4:'2012',H5:'2017',H6:'2022'};
                const vintage = editions[rev]?'HS '+editions[rev]:rev;
                return `<tr><th scope="row">${esc(c.hs_code)}<small>${esc(vintage)}</small></th>
                <td>${source}${fallback && +c.partners_unknown_weight?'<small>Incomplete</small>':''}</td>
                <td>${c.final_kg==null?'–':fmt(c.final_kg/1000)}</td><td>${c.monthly_months-c.monthly_unknown_months}/12</td></tr>`;
            }).join('');
            const caption=r.annual_basis==='partner_reference'?'Reference uses partner weights for codes without a positive World figure. The weight may be incomplete.' +
                (r.fallback_excluded_t>0?' Excluded from the reference: '+num(r.fallback_excluded_t)+' outside the named foreign partner list.':''):
              r.annual_basis==='unresolved'?'Annual total unavailable. '+(r.partial_subtotal_t!=null?'Known subtotal '+num(r.partial_subtotal_t)+'. ':'')+(r.unresolved_hs?'Missing weight for '+esc(String(r.unresolved_hs).replaceAll('|',', '))+'.':'A code lacks a usable weight.'):'';
            return `<div><h3>${title} · ${basis[r.annual_basis]}</h3>
               <strong class="ev-num">${num(r.annual_t??r.reference_t)}</strong>
               ${caption?'<p>'+caption+'</p>':''}${answer}
               <table class="ev-detail"><thead><tr><th>HS code</th><th>Basis</th><th>Tonnes</th><th>Months¹</th></tr></thead><tbody>${codeRows}</tbody></table>
               ${String(r.flags||'').includes('weight_estimated')?'<small>Source data include an estimate.</small>':''}</div>`;
        };
        const yrs=Array.from({length:9},(_,i)=>2024-i);
        if (!yrs.includes(year)) yrs.unshift(year);
        return `<div class="ev-weight-year"><label for="ev-weight-year">Profile year</label>
            <select id="ev-weight-year">${yrs.map(y=>`<option value="${y}" ${y===year?'selected':''}>${y}</option>`).join('')}</select></div>
            <p class="source">UN Comtrade · ${year}${year===2024?' (provisional)':''} · All spent batteries · Net weight from the reporting economy</p>
            ${year<2016||year>2024?'<p>Annual and monthly weights cover 2016–2024. Choose a year in that range.</p>':
              '<div class="ev-grid ev-weights">'+direction('X')+direction('M')+'</div><p class="muted">¹ Months with known weight per code. Only the reporting economy’s records are checked here. The overview may also show mirror reports from partners. A percentage requires a positive World weight and 12 known months for every matching code and HS revision. Difference = (monthly sum − annual weight) / annual weight × 100.</p>'}
            <p class="muted">HS is the Harmonized System. The older 854810 category changes to separate 8549 codes under HS 2022. The check is independent of the trade product selector.</p>`;
    }
    function notes(){
        if(!Object.keys(data.topics).length && !data.stage) return '<p>No research profile is available for this economy in the 204-economy review.</p>';
        const t=data.topics[topic];
        const selector=`<label>Topic <select id="ev-topic">${opts(topics,topic)}</select></label>`;
        if(!t || !Array.isArray(t.refs) || !Array.isArray(t.hold)) return selector+'<p role="alert">This research note is unavailable. Choose another topic.</p>';
        const statuses={limited:'Limited evidence',observed:'Documented in research',not_applicable:'Outside scope',unavailable:'Evidence unavailable'};
        const finding=t.hold.length && !t.substitute ? null : t.finding;
        const refs=t.refs.map(k=>{
            const s=data.sources?.[k];
            if(!s) return '<li>Source record unavailable.</li>';
            return `<li><b>${esc(k)}</b> · ${original(s.publisher,s.url)||esc(s.publisher)}
              <small>${esc(s.locator)}${s.date?' · Accessed '+esc(s.date):''}</small></li>`;
        }).join('');
        return `<div class="ev-grid"><div>${selector}
          <p class="muted">${!finding?'Research period · '+esc(t.period)+' · Review pending':t.substitute?esc(t.substitute)+' · '+esc(t.period):'Research period · '+esc(t.period)+' · '+(Object.hasOwn(statuses,t.status)?statuses[t.status]:'Status unavailable')}</p>
          ${t.substitute?'<small>Updated evidence replaces a research finding held for review.</small>':''}
          ${t.separateTreatyEvidence?'<p class="ev-warn">Treaty status and government answers about implementation are separate records. They may differ. The restriction grid covers only questions 3b–3f.</p>':''}
          ${finding?`<p>${esc(finding)}</p>`:`<p class="ev-warn">${topic==='regulation'?'National measures under review. Only source links are available.':'Finding held for review · '+esc(t.hold.join(', '))}</p>`}
          ${iso==='RUS'&&topic==='classification'?'<p>'+esc(data.sensitivity)+'</p>':''}
          ${t.refs.length||t.attempts?`<details><summary>Sources (${t.refs.length})</summary><ul>${refs}</ul>${t.attempts?'<small>Excluded '+t.attempts+' attempted source checks.</small>':''}</details>`:''}</div>
          <div class="ev-right"><h3>Limits of the evidence</h3><p>${esc(t.limit||'This assessment requires further verification.')}</p>
          ${t.step?'<h3>What to verify</h3><p>'+esc(t.step)+'</p>':''}

          <small>Historical analysis across years. Verify the applicable law and dates in the original instruments before drawing conclusions.</small></div></div>`;
    }
    let lastWidth;
    function alignColumns(scroll) {
        lastWidth=scroll.clientWidth;
        host.querySelector('.ev-swipe').hidden=scroll.scrollWidth<=lastWidth+1;
        const cell=scroll.querySelector('[tabindex="0"]');
        if (cell) scroll.scrollLeft=cell.closest('td').offsetLeft+cell.offsetWidth-lastWidth;
    }
    const resize=new ResizeObserver(()=>{
        const scroll=host.querySelector('.ev-scroll');
        if (scroll && scroll.clientWidth!==lastWidth) alignColumns(scroll);
    });
    resize.observe(host);
    function render(y) {
        year=y;
        if(!data){host.innerHTML='<h2>Country evidence</h2><p role="alert">Research data could not be loaded. Reload to try again.</p>';return;}
        host.innerHTML=`<div class="line"><h2>Country evidence</h2><small>${name(iso)} · ${observationsOnly?'Basel and UN Comtrade':data.stage==='INTERNAL_QC'?'Corrections under internal QC':'Internal review'}</small></div>
         <div class="ev-tabs" role="group" aria-label="Evidence view">${Object.entries(available).map(([k,t])=>
            `<button data-mode="${k}" ${active(view===k)}>${t}</button>`).join('')}</div>
         ${view==='controls'?controls():view==='weights'?weights():notes()}`;
        const scroll=host.querySelector('.ev-scroll');
        if(scroll) alignColumns(scroll);
    }
    function moveTo(cell) {
        if (!cell) return;
        const first=host.querySelector('.ev-table [tabindex="0"]');
        if (first) first.tabIndex=-1;
        cell.tabIndex=0;
        cell.focus({preventScroll:true});
        cell.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
    host.addEventListener('keydown',e=>{
        if(!e.target.dataset.question || e.ctrlKey || e.altKey || e.metaKey)return;
        const row=e.target.closest('tr'), td=e.target.closest('td');
        const target={
            ArrowUp:row.previousElementSibling?.cells[td.cellIndex],
            ArrowDown:row.nextElementSibling?.cells[td.cellIndex],
            ArrowLeft:td.previousElementSibling,
            ArrowRight:td.nextElementSibling,
            Home:row.cells[1],End:row.lastElementChild
        };
        if(!Object.hasOwn(target,e.key))return;
        e.preventDefault();
        moveTo(target[e.key]?.querySelector('button'));
    });
    host.addEventListener('click', e=>{
        const btn=e.target.closest('button');
        if(!btn)return;
        if(btn.dataset.jump==='answer'){
            const reply=host.querySelector('.ev-right');
            reply.focus({preventScroll:true});
            reply.scrollIntoView({block:'start'});
        } else if(btn.dataset.jump==='matrix'){
            moveTo(host.querySelector('.ev-table [aria-pressed="true"]') || host.querySelector('.ev-table [tabindex="0"]'));
        } else if(btn.dataset.mode){
            linked=true;
            view=btn.dataset.mode;
            render(year);
            save();
            host.querySelector('[data-mode="'+view+'"]').focus({preventScroll:true});
        } else if(btn.dataset.question) {
            linked=true;
            field=btn.dataset.question;
            const y=Number(btn.dataset.survey);
            const pos=host.getBoundingClientRect().top;
            const left=host.querySelector('.ev-scroll').scrollLeft;
            setYear(y);
            host.querySelector('.ev-scroll').scrollLeft=left;
            host.querySelector('.ev-table [aria-pressed="true"]').focus({preventScroll:true});
            document.getElementById('pages').scrollTop+=host.getBoundingClientRect().top-pos;
        }
    });
    host.addEventListener('change',e=>{
        if(e.target.id==='ev-weight-year'){
            linked=true;
            const pos=host.getBoundingClientRect().top;
            setYear(+e.target.value);
            host.querySelector('#ev-weight-year').focus({preventScroll:true});
            document.getElementById('pages').scrollTop+=host.getBoundingClientRect().top-pos;
            return;
        }
        if(e.target.id!=='ev-topic')return;
        linked=true;
        topic=valid(topics,e.target.value,'regulation');
        render(year); save();
        host.querySelector('#ev-topic').focus({preventScroll:true});
    });
    return {render, disconnect(){resize.disconnect();}, show(k){linked=true;view=valid(available,k,view);render(year);save();},
        exit(){linked=false;save();},
        write(params){
            if(!linked)return;
            params.set('analysis',view);
            if(field!=='Q3b')params.set('control',field);
            if(!observationsOnly && topic!=='regulation')params.set('topic',topic);
        }};
}
