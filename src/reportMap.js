import * as d3 from 'd3';
import { STATE, MAP_DISCLAIMER } from './config.js';
import { drawBase, makeDefs, isoOf } from './baseMap.js';
import { h } from './reportTools.js';
import './styles/reportMap.css';

let serial = 0;
const W = 800, H = 405;
const projection = d3.geoEqualEarth().fitExtent([[12, 14], [W-12, H-14]], { type:'Sphere' });
const palette = { site:'--un-blue-dark', export:'--rep-x', import:'--un-blue', transit:'--un-yellow' };

// Use the Monitor's UN geography. Positions are representative country points.
// No lines are drawn between transit mentions, whose order is unknown.
export function renderReportMap(container, {markers, selected, onSelect, overview = false, partyMap = false}) {
    const interactive = typeof onSelect === 'function';
    const byIso = new Map(markers.map(m => [m.iso,m]));
    const dots = [...byIso.values()].filter(m => STATE.countryCoords[m.iso])
        .map(m => ({ ...m, point:projection(STATE.countryCoords[m.iso]) }))
        .sort((a,b) => b.count-a.count);
    const sites = markers.some(m => m.role === 'site');
    const chart = h('div', 'br-mapsurface');
    const controls = h('div', 'br-maptools');
    const tip = h('div', 'br-maptip');
    tip.hidden = true;
    const disclaimer = h('details', 'br-disclaimer', h('summary', '', 'Map information'), h('p', '', MAP_DISCLAIMER));
    container.replaceChildren(chart, disclaimer);
    const svg = d3.select(chart).append('svg').attr('viewBox', '0 0 800 405')
        .attr('class','flatmap br-map').attr('role','group')
        .attr('aria-label', sites ? 'Candidate entries by reporting country' : overview ? 'Transit countries by number of reporting rows' : 'Countries named on the selected report row');
    chart.append(controls, tip);
    const p = 'br-map-' + (++serial);
    makeDefs(svg, p);
    const base = svg.append('g');
    const land = drawBase(base, d3.geoPath(projection), { p });
    land.filter(f => byIso.has(isoOf(f))).attr('fill', f => {
        const m = byIso.get(isoOf(f));
        return m.role === 'site' || overview ? 'var(--un-blue-lightest)' : 'var(' + palette[m.role] + ')';
    });
    const maxCount = Math.max(1, ...dots.map(d => d.count));
    const radius = d => partyMap ? (maxCount===1 ? 4.5 : Math.max(3.2,14*Math.sqrt(d.count/maxCount))) : sites || overview ? 20 * Math.sqrt(d.count / maxCount) : 7;
    const dot = svg.append('g').selectAll('g').data(dots).join('g').attr('data-iso',d => d.iso)
        .attr('class',d => 'br-marker br-' + d.role + (d.iso === selected ? ' is-active' : ''))
        .attr('aria-label',d => d.label).attr('role',d => interactive && ['site','transit'].includes(d.role) ? 'button' : 'img');
    dot.append('circle').attr('r', d => Math.max(12,radius(d)+2)).attr('fill','transparent');
    dot.append('circle').attr('class','br-symbol').attr('r',radius)
        .attr('fill',d => 'var(' + palette[d.role] + ')');
    if (!sites && !overview) {
        dot.append('text').attr('text-anchor','middle').attr('y',-13).text(d=>d.iso);
    }
    const display = (m,show) => {
        tip.hidden = !show;
        if (show) tip.textContent = m.label;
    };
    dot.on('mouseenter focus',(_,m) => display(m,true)).on('mouseleave blur',() => display(null,false));
    if (interactive) {
        dot.filter(d=>d.role === 'site' || d.role === 'transit').attr('tabindex',0).attr('aria-pressed', d=>String(d.iso === selected))
            .on('click',(_,m) => onSelect(m.iso))
            .on('keydown',(e,m) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(m.iso); }
            });
        land.filter(f => ['site','transit'].includes(byIso.get(isoOf(f))?.role)).style('cursor','pointer')
            .on('click',(_,f)=>onSelect(isoOf(f)));
    }
    const zoom = d3.zoom().extent([[0,0],[W,H]]).scaleExtent([1,14])
        .translateExtent([[0,0],[W,H]]).filter(e=>e.type !== 'wheel' && !e.button)
        .on('zoom', ({transform:t}) => {
            base.attr('transform',t);
            base.selectAll('.economy-point').attr('r',1.8/t.k);
            dot.attr('transform',d => 'translate(' + t.apply(d.point) + ')');
        });
    svg.call(zoom).on('dblclick.zoom',null);
    function fit(points,max) {
        const [x1,x2] = d3.extent(points,d=>d.point[0]);
        const [y1,y2] = d3.extent(points,d=>d.point[1]);
        const k = Math.max(1,Math.min(max,(W-115)/(x2-x1),(H-108)/(y2-y1)));
        const offset = (size,mid) => Math.min(0,Math.max(size*(1-k),size/2-k*mid));
        return d3.zoomIdentity.translate(offset(W,(x1+x2)/2),offset(H,(y1+y2)/2)).scale(k);
    }
    const target = dots.find(d => d.iso === selected);
    const start = (sites || overview) && target ? fit([target],3.5) : !sites && !overview && dots.length ? fit(dots,7) : d3.zoomIdentity;
    svg.call(zoom.transform,start);
    for (const [txt,label,fn] of [
        ['+', 'Zoom in', () => svg.call(zoom.scaleBy,1.7)],
        ['−', 'Zoom out', () => svg.call(zoom.scaleBy,1/1.7)],
        ['World','Show world', () => svg.call(zoom.transform,d3.zoomIdentity)],
    ]) {
        const b = h('button','',txt);
        b.type='button';
        b.setAttribute('aria-label',label);
        b.onclick=fn;
        controls.append(b);
    }
    const omitted = markers.filter(m => !STATE.countryCoords[m.iso]);
    if (omitted.length) container.append(h('small','', 'No country point available for ' + omitted.map(m=>m.iso).join(', ')));
}
