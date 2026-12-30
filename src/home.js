import { profileSearch } from './profileSearch.js';
import { homeIcon } from './homeIcons.js';
import { flowIntro } from './flowIntro.js';
import './styles/home.css';

// One row per task. `url` values are the entry points of the four work areas.
const map = '#p=SPENT_ALL&y=2024&m=weight&v=map&s=GLOBAL';
const tasks = [
    {
        key: 'trade', icon: 'trade', source: 'UN Comtrade', title: 'Trace battery trade', url: map,
        example: 'Battery exports and imports by economy',
        links: [['Spent lead-acid · 2 reports', '#p=SPENT_11&y=2024&m=weight&v=gap&s=GLOBAL', 'Compare exporter and importer reports for spent lead-acid batteries in UN Comtrade', 'Exports and imports · 2022–2024'], ['Trade table', '#p=SPENT_ALL&y=2024&m=weight&v=table&s=GLOBAL']]
    },
    {
        key: 'basel', icon: 'basel', source: 'Basel Convention', title: 'Check national reports', url: '#reports=national',
        example: 'Waste reports by country and year',
        links: [['Spent lead-acid · 4 reports', '#compare=2024', 'Compare Basel and UN Comtrade reports for spent lead-acid batteries', 'Basel and UN Comtrade · 2022–2024'], ['Waste codes', '#reports=codes']]
    },
    {
        key: 'guidelines', icon: 'drafts', source: 'Basel Convention', title: 'Compare battery guidelines', url: '#reports=issues',
        example: 'Black mass and other draft revisions · July and October 2026',
        links: [['Black mass revisions', '#reports=redline&pair=owb-224&mode=split'], ['Document library', '#reports=library']]
    },
    {
        key: 'pops', icon: 'pops', source: 'Stockholm Convention', title: 'Explore persistent organic pollutants', url: '#reports=pops',
        example: 'Submissions across six reporting cycles',
        links: [['PCB destruction and trade', '#reports=pcb'], ['PFAS trade and waste', '#reports=pfas']]
    }
];
const groupNames = { trade: 'Trade flows', basel: 'National reports', guidelines: 'Battery guidelines', pops: 'POPs and waste' };
const arrow = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';

// Preview panels: trade holds the existing flow example. The others are filled by initHomePreviews.
export const homeIntro = `
    <div class="hm-hero">
        <div class="hm-inner">
            <div class="hm-heading"><h1 class="pg-h1" id="home-h" tabindex="-1">Global Battery Trade Monitor</h1>
            <p class="hm-status">Experimental <span>·</span> <button type="button" data-act="methodology">Data and limitations</button></p></div>
            ${profileSearch('home-profile')}
        </div>
    </div>
    <div class="hm-sections hm-inner">
        <nav class="hm-tasks" aria-label="Data and documents">
            ${tasks.map(({key, icon, source, title, url, example}) => `
            <section class="hm-section${key === 'trade' ? ' is-active' : ''}" data-task="${key}">
                <a href="${url}" aria-labelledby="task-${key}" aria-describedby="scope-${key}" class="hm-main ${icon === 'drafts' ? 'br-consultations' : ''}">
                    ${homeIcon(icon)}
                    <span class="hm-text">
                        <span class="hm-source">${source}</span>
                        <h2 id="task-${key}">${title}</h2>
                        <span class="hm-example" id="scope-${key}">${example}</span>
                    </span>
                    ${arrow}
                </a>
            </section>`).join('')}
        </nav>
        <div class="hm-previews">
            <p class="hm-key-hint">Use → to enter the preview and ← to return.</p>
            <section data-preview="trade" aria-label="Trade example">${flowIntro}</section>
            ${tasks.slice(1).map(({key}) => `<section data-preview="${key}" aria-label="${groupNames[key]} preview" hidden></section>`).join('')}
        </div>
    </div>`;

// Secondary deep links from the previous entry page, grouped by topic.
export const homeTools = `
    <div class="hm-tools">
        <h2 class="home-section">More tools</h2>
        <div class="hm-tool-groups">
            ${tasks.map(({key, links}) => `
            <div class="hm-tool-group">
                <h3>${groupNames[key]}</h3>
                <ul>${links.map(([label, href, tip, scope]) => `<li><a href="${href}"${tip ? ` title="${tip}"` : ''}>${label}</a>${scope ? `<span>${scope}</span>` : ''}</li>`).join('')}</ul>
            </div>`).join('')}
        </div>
    </div>`;
