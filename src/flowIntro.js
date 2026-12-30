import * as d3 from 'd3';
import { STATE } from './config.js';
import { DataLoader } from './dataLoader.js';
import { arcD, arcGeom, drawBase, makeDefs, isoOf, placeHeadGeom } from './baseMap.js';

// Illustrative pairs, not a ranking. Region-specific examples stay in the full edition.
const pairs = ['USA-KOR', 'USA-MEX', 'FRA-ESP'];
if (import.meta.env.MODE !== 'basel') pairs.push('JPN-KOR');
const names = {USA:'US', MEX:'Mexico', KOR:'Rep. of Korea', FRA:'France', ESP:'Spain', JPN:'Japan'};
const tonnes = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const productHash = '#p=SPENT_11&y=2024&m=weight&s=GLOBAL';
const key = d => d.e + '-' + d.i;
const largest = d => Math.max(d.xw, d.mw);

export const flowIntro = `
<div class="flow-intro">
  <div class="fi-wrap">
    <div class="fi-copy">
      <p class="fi-meta">Spent lead-acid batteries <span>HS 8549.11</span></p>
      <h2 class="fi-title">One flow, two reports</h2>
      <div class="fi-switch" role="group" aria-label="Select an example trade flow"></div>
      <div class="fi-data" aria-live="polite" aria-atomic="true">
        ${['Exports', 'Imports'].map(side => `<div class="fi-row">
          <div><span><b></b> · ${side}</span><strong>…</strong></div>
          <div class="fi-track"><i></i></div>
        </div>`).join('')}
        <p class="fi-gap"></p>
      </div>
      <div class="fi-foot">
        <span>Tonnes · 2024 provisional<br><span class="fi-source"></span></span>
      </div>
      <a class="fi-basel" href="#compare=2024">Compare this pair in Basel and UN Comtrade <span aria-hidden="true">→</span></a>
    </div>
    <div class="fi-graphic">
      <svg class="flatmap" aria-hidden="true" viewBox="0 0 800 394"></svg>
      <div class="fi-caption"><span>Selected flow</span><span title="Top 20 flows with weights on both sides, ranked by the larger weight">Other major flows</span>
        <a href="${productHash}&v=map">Open map <span aria-hidden="true">↗</span></a>
      </div>
    </div>
  </div>
</div>`;

// Fixed viewBox keeps the UN projection and its labels aligned as the panel resizes.
function makeMap(el, rows) {
    const svg = d3.select(el);
    const proj = d3.geoEqualEarth().fitExtent([[8, 12], [792, 390]], { type: 'Sphere' });
    const worldPoint = iso => proj(STATE.countryCoords[iso]);
    const bend = 1.15;
    makeDefs(svg, 'intro');
    const base = svg.append('g');
    const land = drawBase(base, d3.geoPath(proj), { p: 'intro' });
    const major = rows.slice().sort((a, b) => largest(b) - largest(a)).slice(0, 20);
    const background = svg.append('g').attr('class', 'fi-context');
    const paths = background.selectAll('path').data(major).join('path')
        .attr('d', d => arcD(worldPoint(d.e), worldPoint(d.i), bend));
    const ends = [...new Set(major.flatMap(d => [d.e, d.i]))];
    background.selectAll('circle').data(ends).join('circle')
        .attr('transform', iso => `translate(${worldPoint(iso)})`).attr('r', 2.6);
    const active = svg.append('g');
    return d => {
        // Neighbours would be almost a single dot on the world map. Magnify the
        // same base geometry, keeping the labels and symbols at screen scale.
        const [ax, ay] = worldPoint(d.e), [bx, by] = worldPoint(d.i);
        const close = Math.hypot(bx - ax, by - ay) < 100;
        const zoom = close ? Math.min(12, 310 / Math.abs(ax - bx), 152 / Math.abs(ay - by)) : 1;
        const view = close ? d3.zoomIdentity.translate(400, 197).scale(zoom)
            .translate(-(ax + bx) / 2, -(ay + by) / 2) : d3.zoomIdentity;
        const point = iso => view.apply(worldPoint(iso));
        base.attr('transform', view);
        base.selectAll('.economy-point').attr('r', 1.8 / zoom);
        el.parentElement.classList.toggle('fi-close', close);
        paths.attr('visibility', row => row === d ? 'hidden' : null);
        land.classed('fi-highlight', f => [d.e, d.i].includes(isoOf(f)));
        active.selectAll('*').remove();
        const a = point(d.e), b = point(d.i);
        active.append('path').attr('class', 'fi-route').attr('d', arcD(a, b, bend)).attr('pathLength', 1);
        const geom = arcGeom(a, b, bend);
        placeHeadGeom(active.append('path').attr('class', 'fi-arrow').node(), geom, 7, geom.L / 2);
        // Keep neighbouring labels on opposite sides of the two endpoints.
        for (const iso of [d.e, d.i]) {
            const [x, y] = point(iso);
            const other = point(iso === d.e ? d.i : d.e);
            const below = y > other[1];
            const g = active.append('g').attr('transform', `translate(${x},${y})`);
            g.append('circle').attr('r', 13).attr('class', 'fi-halo');
            g.append('circle').attr('r', 5).attr('class', 'fi-dot');
            g.append('text').attr('y', below ? 34 : -22).attr('text-anchor', 'middle')
                .text(STATE.countryNames[iso]);
        }
    };
}

export function initFlowIntro(home, onReplace) {
    const intro = home.querySelector('.flow-intro');
    const buttons = intro.querySelector('.fi-switch');
    const reports = intro.querySelectorAll('.fi-row');
    const gap = intro.querySelector('.fi-gap');
    let selected, examples, draw;

    function select(pair) {
        selected = pair;
        if (!examples) return;
        const d = examples.find(row => key(row) === pair) || examples[0];
        for (const button of buttons.children) {
            button.setAttribute('aria-pressed', button.dataset.pair === key(d));
        }
        reports.forEach((row, i) => {
            const value = i ? d.mw : d.xw;
            row.querySelector('b').textContent = STATE.countryNames[i ? d.i : d.e];
            row.querySelector('strong').textContent = tonnes.format(value) + ' t';
            row.querySelector('i').style.width = (100 * value / largest(d)) + '%';
        });
        const delta = d.mw / d.xw - 1;
        intro.querySelector('.fi-gap').textContent =
            `Import weight was ${Math.abs(delta * 100).toFixed(1)}% ${delta < 0 ? 'lower' : 'higher'} than export weight.`;
        intro.querySelector('.fi-source').textContent = d.wb === 'comtrade_estimate'
            ? `UN Comtrade estimated the ${d.src === 'x' ? 'export' : 'import'} weight.`
            : 'UN Comtrade';
        intro.querySelector('.fi-caption a').href = productHash + '&v=map&c=' + d.e;
        intro.querySelector('.fi-basel').href = '#compare=2024&pair=' + key(d);
        draw(d);
    }

    // The map itself opens the same map as the caption link.
    const mapLink = intro.querySelector('.fi-caption a');
    intro.querySelector('svg').addEventListener('click', () => { location.hash = mapLink.getAttribute('href'); });

    const loadExample = () => DataLoader.loadFlows('SPENT_11', 2024).then(flows => {
        const rows = flows.filter(d => d.src !== 'e' && d.xw > 0 && d.mw > 0 &&
            STATE.countryCoords[d.e] && STATE.countryCoords[d.i]);
        const available = pairs.map(pair => rows.find(d => key(d) === pair)).filter(Boolean);
        if (!available.length) throw new Error('No paired reports');
        intro.classList.remove('fi-empty');
        intro.querySelector('.fi-title').textContent = 'One flow, two reports';
        intro.querySelector('.fi-basel').hidden = false;
        intro.querySelector('.fi-data').replaceChildren(...reports, gap);
        buttons.replaceChildren();
        draw = makeMap(intro.querySelector('svg'), rows);
        for (const d of available) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.pair = key(d);
            button.textContent = names[d.e] + ' → ' + names[d.i];
            button.title = STATE.countryNames[d.e] + ' to ' + STATE.countryNames[d.i];
            button.setAttribute('aria-label', button.title);
            button.addEventListener('click', () => {
                select(key(d));
                history.replaceState(history.state, '', '#home&flow=' + key(d));
                onReplace();
            });
            buttons.append(button);
        }
        examples = available;
        select(selected);
    }).catch(() => {
        intro.classList.add('fi-empty');
        intro.querySelector('.fi-title').textContent = 'Batteries in global trade';
        intro.querySelector('.fi-basel').hidden = true;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Retry';
        retry.onclick = async () => {
            retry.disabled = true;
            await loadExample();
            if (document.activeElement===document.body)
                intro.querySelector('.fi-data button, .fi-switch [aria-pressed="true"]')?.focus();
        };
        intro.querySelector('.fi-data').replaceChildren('The trade example could not be loaded. ',retry);
    });
    loadExample();
    return { select };
}
