import { h, link } from './reportTools.js';
import { mountLibrary } from './negotiationLibrary.js';
import { mountIssues } from './negotiationIssues.js';
import { mountParagraphs } from './negotiationParagraphs.js';
import './styles/negotiations.css';
import './styles/negotiationLibrary.css';
import { loadConsultations } from './consultationData.js';

const mounts = {library: mountLibrary, issues: mountIssues, paragraphs: mountParagraphs, redline: mountParagraphs};

export async function showConsultations(root, view, title, params, current, replace) {
    let data;
    try {
        data = await loadConsultations();
    } catch (error) {
        if (!current()) return;
        if (view !== 'library') throw error;
        const heading = h('h1', '', 'Document Library');
        heading.id = 'comparison-h';
        heading.tabIndex = -1;
        const retry = h('button', 'br-retry', 'Retry');
        retry.onclick = async () => {
            const loading = h('p', 'br-page', 'Loading attachments…');
            loading.setAttribute('role', 'status');
            root.replaceChildren(loading);
            await showConsultations(root, view, title, params, current, replace);
            if (current()) root.querySelector('#comparison-h')?.focus();
        };
        const alert = h('p', '', 'The consultation files could not be loaded. Try again to restore your filters.');
        alert.setAttribute('role', 'alert');
        root.replaceChildren(h('div', 'br-page', heading, alert, retry));
        return;
    }
    if (!current()) return;
    const heading = h('h1', '', title);
    heading.id = 'comparison-h';
    heading.tabIndex = -1;
    const body = h('div', 'ng-body');
    const guide = h('details', 'ng-guide',
        h('summary', '', 'Scope and sources'),
        h('p', '', 'OWB covers waste batteries other than waste lead-acid batteries. WLAB covers waste lead-acid batteries.'),
        h('p', '', 'The library covers 11 consultation rounds from 2023 to 2026. Examples are selected from the August 2026 round. Party and Observer follow the listing. Joint filing identifies the EU and its Member States together under Party. A missing example tells us nothing about support or opposition.'),
        h('p', '', 'The July drafts were circulated after the 15th meeting of the Open-ended Working Group (OEWG-15). October working texts were prepared for the November meeting of the small intersessional working group (SIWG). Pairs are reading aids and may share a passage.'),
        h('p', '', 'Paragraphs show text extracted from marked Word drafts with edits applied for reading. Numbers can overlap and brackets may be unmatched. Comment numbers are identifiers from the Word files. They may differ from the sequence shown in Word. Page links point to physical PDF pages. Check the original for formatting, deletions and footnotes.'),
        h('p', '', 'Redline computes differences between the extracted body texts. Alternative labels, footnotes and revision metadata are excluded. Four links to the same October alternative share a single comparison. Four extensive rewrites are shown as whole passages. In OWB 224 the opening phrases are compared together. A move may appear as a deletion and an insertion.'),
        link('Call for comments','https://www.basel.int/tabid/10611/Default.aspx'), ' · ',
        link('October meeting drafts','https://www.basel.int/tabid/10679/Default.aspx'), ' · ',
        link('Basel plastic waste entries','https://www.basel.int/Implementation/Plasticwaste/Amendments/Overview/tabid/8426/Default.aspx'));
    const descriptions = {
        issues: 'Read selected submissions alongside the draft paragraphs they discuss.',
        paragraphs: 'July and October 2026 drafts. Similar wording does not establish influence or adoption.',
        redline: 'Computed from July and October 2026 drafts. Changes do not establish authorship, influence or adoption.'
    };
    root.replaceChildren(h('div', 'br-page ng-page ng-view-' + view,
        h('div','ng-top', h('div','', heading,
            descriptions[view] && h('p','ng-deck', descriptions[view])), guide),
        body, h('footer', 'br-source',
            'Basel Convention Secretariat · ', link('OWB consultations',data.documents.find(x=>x.stream==='OWB').indexUrl),
            ' · ', link('WLAB consultations',data.documents.find(x=>x.stream==='WLAB').indexUrl),
            ' · Snapshot 17 December 2026. Drafts and submissions do not establish adopted rules or national positions.')));
    mounts[view](body, data, params, state => {
        if (current()) replace(new URLSearchParams({ reports: view, ...state }));
    });
}
