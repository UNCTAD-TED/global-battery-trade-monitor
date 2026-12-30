import { h } from './reportTools.js';
import './styles/pageGuide.css';

// Use the current view at the time the reader opens the guide. Filtering and
// moving between drafts can update the URL without a navigation event.
const guides = {
    profile: ['Country profile',
        'Select the country name to switch economy or party. Choose a year or select a bar. Exports rise above the line and imports extend below it. Both are positive amounts.',
        'Basel weights refer to waste codes. Customs totals refer to the selected trade product. Their coverage can differ. Choose a Basel weight to check its records.',
        'Compare a route always covers spent lead-acid batteries in 2022–2024. Choose a direction and partner. The four reports may overlap. Do not add them.',
        'A dash means no qualifying figure is available. A zero in the extract cannot establish that no trade took place. Consultation dates and Stockholm cycles are independent of the selected year.'],
    home: ['Global Battery Trade Monitor',
        'Search by country name or code to open its profile across data sources.',
        'Choose a task to open it. To switch tasks later, use All tasks or the menu on a phone. Within a section, use Browse to see related pages.',
        'On a wide screen, hover over a task or use Tab to see a preview. Press the right arrow to enter it and the left arrow to return.',
        'In the trade example, choose a route to compare the exporter and importer reports in UN Comtrade.',
        'Open More tools and trade questions for shortcuts, economy search and trade questions. “2 reports” compares UN Comtrade records. “4 reports” adds the two Basel national reports.'],
    compare: ['One route, four annual reports',
        'Search by economy or enter a route such as CAN-KOR. If it is missing, try Any report. Largest gap ranks differences between systems for the same reporter.',
        'Read across to compare one economy’s Basel and UN Comtrade figures. Read down to compare the two economies in one system. The four bars share a scale in tonnes for this route.',
        'Select a weight to inspect the Basel entries or open UN Comtrade pair history. A missing weight leaves the difference unavailable. It does not mean zero trade.',
        'Differences are arithmetic comparisons of annual figures. The classifications differ, and equal annual weights do not identify a shipment.'],
    national: ['National reports',
        'Type a name or three-letter country code and choose a party. Use the column headings to sort the list. The year is the reporting year, even if the report was submitted later.',
        'The chart counts report rows for all waste types. Exports extend up and imports down on the same scale. A row may cover several shipments. The bars do not measure money or weight.',
        'Choose a year, then select Exports or Imports to see rows flagged by a battery code or keyword. Zero matches do not rule out trade. A missing date or link does not establish whether a report was submitted.',
        'Select a record to check the description and source. Use the country-by-year matrix for reporting status, the preparation guide and CSV downloads.'],
    coverage: ['Reporting coverage',
        'Choose a year. Read across a country’s row to track reporting over time or down a column to compare countries. Hover or tap a label for help.',
        'Select a cell or use the arrow keys, then open the original report. The panel names the export and import tables for that year: 4 and 5 from 2016, 6 and 7 up to 2015. A check mark means at least one record has a single matching battery code, a positive weight and one foreign partner.',
        'To prepare a later report, choose a year under Preparing for. It changes only the guidance and its links, not the figures.',
        'The current roster is used for every year. The counts measure available evidence and cannot establish compliance or zero trade.'],
    codes: ['Battery waste codes',
        'Choose a battery type. Exports show what the sending party reported. Imports show what the receiving party reported. Both can describe the same movement.',
        'Select a bar or use the year arrows. Change the chart to compare reporting parties, tonnes or rows. Routes always rank by reported tonnes, even when the chart shows counts.',
        'Open a route to read the original entries. Totals include only rows with the selected code alone, a positive weight and one identified foreign partner. Missing totals cannot establish zero trade.',
        'A1170 and B1090 cover several battery types and have no direct customs match here.'],
    records: ['Waste descriptions',
        'Choose a year and reporting party. Select a bar to see matching rows. Codes & checks includes Basel codes and records that need review. A row can match several tags.',
        'Search within the selected tag. Bar counts show the scope before the text search. More filters narrows the partner or direction. From a route, open Filters or use Clear pair.',
        'Choose a row to read its original wording and open the national report. Weight covers the whole row. Zero matches do not establish that no report was submitted or that no waste moved.'],
    classification: ['Battery classification',
        'Choose a national code from the matching rows. Adjust the year, search tag, reporter or direction to change which codes are available.',
        'Select a band or a Basel entry to preview a record and filter the table. Select it again to clear. Width shows the number of report rows.',
        'The all-waste count includes other descriptions, all reporters and both directions for that year. Co-occurrence does not establish equivalent legal meanings.'],
    facilities: ['Recovery facilities',
        'Choose a year and recovery operation. Select a country on the map or in the ranking to preview its first matching Table 3 entry. Jump to the directory for all matches.',
        'The directory and CSV follow your country selection. The map, ranking and summary cover all matching parties.',
        'Check what each entry covers. Storage and groups of sites can appear here. Capacity periods vary, and a field may contain text alone.'],
    transit: ['Transit countries',
        'Select a count to see the rows behind it. Several countries is a subset of fully coded rows. Select the same filter again to remove it.',
        'Choose a country on the map or in the ranking. Open a row to see the original transit field. The summary still counts all rows within the year, product and reporting filters.',
        'One movement may appear in reports from both partners. Country mentions cannot establish a route, stop order or transit tonnage.'],
    library: ['Document Library',
        'Search file details, issue tags and selected excerpts. Use Filters on smaller screens. Full files are not searched.',
        'Choose an attachment to read the source or check the draft. Export CSV covers every matching attachment.',
        'Issue tags and summaries come from the Monitor. An untagged file may still discuss the topic.'],
    issues: ['Issue Explorer',
        'Choose an issue and read the question. If there are no submission examples, start with Draft paragraphs.',
        'Under Selected submissions, check the proposal and its source using Original file. Read the paragraph numbers on the Compare link before opening the July and October texts.',
        'The examples are selective. An absent submission tells you nothing about support or opposition.'],
    paragraphs: ['Paragraph Comparison',
        'Choose a paragraph pair. Read the July text first, then the October version. Check alternative pairings where available.',
        'Open the source for footnotes and formatting. Use View redline to locate wording differences.',
        'A similar phrase in a submission and a draft does not establish who proposed the change.'],
    redline: ['Interactive Redline',
        'Choose a pair. For word changes, use Inline to read both drafts together and the arrows to move between changes. Extensive rewrites appear as whole passages without these controls.',
        'Strikethrough marks the July wording and underlining marks the October wording. A phrase moved within the paragraph can appear in both forms. Alt. marks an alternative text.',
        'Open the originals before quoting. The comparison is computed from extracts and excludes footnotes and Word revision history.'],
    pops: ['POPs reporting coverage',
        'Select a cycle or substance using the bars. Choose a party on the map or in the list to open its table and report links.',
        'Year and substance filter the quantity counts. Choosing a party changes only the table. Basel uses the selected year, or 2024 for All years.'],
    pcb: ['PCB destruction and trade',
        'In Part B, Show this example sets the filters to cycle 6, 2024 and Maldives. When Showing example appears, compare the export with the possible Belgian import record. Check both report links.',
        'Read Part C separately. Its annual totals can overlap Part B and do not identify a partner. PCB means polychlorinated biphenyls. Check units and periods before comparing.'],
    pfas: ['PFAS trade and waste',
        'Choose a cycle and chemical group. In the New Zealand example, select “Filter to this export” to open its Stockholm record.',
        'The example and comparisons stay fixed on cycle 6. Compare descriptions before weights. Waste and mixtures can contain other substances.'],
    management: ['POPs management',
        'Choose a cycle and question. Select an answer bar to filter the map and list. Select a party to read its answers and open the original report.',
        'A missing answer is different from “No”. Basel facility records use their own year filter. Read the original wording before interpreting a keyword.'],
    circular: ['POPs in the circular economy',
        'Choose Show the case to see Spain’s three import records. Select a row ID to read the Basel entry, or use the bars to explore other waste streams and terms.',
        'A term in a description cannot establish the presence or quantity of a pollutant. Stockholm cycle 6 has separate filters. Check units and possible overlap before comparing amounts.'],
    sources: ['Battery exports', 'Choose a battery type and switch between value and weight.', 'Read the leading exporters alongside their shares. A country of export may differ from the place of manufacture.'],
    spent: ['Spent battery trade', 'Select a battery group and follow the largest trade flows.', 'Each route uses the exporter’s weight where available in the annual series. A dashed line uses the importer’s figure. The importer may differ from the final recovery location. A kilotonne (kt) is 1,000 tonnes. Mt means million tonnes.'],
    reports: ['Comparing two reports', 'Choose a product and measure. Read the exporter’s figure alongside the importer’s for the same direction of trade.', 'The routes are ranked by the larger available figure. The gap is measured against exports. A ratio of ×2 means imports are twice the exports. Do not add the two sides.',
        'Check for missing figures. No HS split means an earlier Harmonized System grouped spent batteries together. No annual data means there is no report for that direction and year in UN Comtrade.'],
    blind: ['Limits of trade statistics', 'The Harmonized System (HS) classifies traded goods. The 2022 version distinguishes five groups of spent batteries. Use the map to check which version each economy used.', 'Check the notes and sources before interpreting gaps as zero trade.'],
    jai: ['Regional trade', 'Read the exporting and importing economies for each flow in the regional comparison.', 'Use the labels to check the product and direction before comparing values.'],
    story: ['Story', 'Move through the chapters and read each figure with its source notes.', 'Follow a link to the trade explorer to inspect the underlying flows.'],
    economy: ['Economy details', 'Check the year, product and direction. The source under each total tells you whose figures you are reading. Partner figures may differ from the economy’s own report.', 'Partners ranks up to five economies in each direction. The Herfindahl–Hirschman index (HHI) measures concentration across all named partners with positive figures. A higher index means more concentrated trade.', 'Select Two reports to compare the same flow from both sides. Notes explains weight checks. Over time covers the broader battery groups. HS means Harmonized System. CSV downloads the data as comma-separated values.'],
    history: ['Pair history', 'Read the first direction from exporter to importer. Scroll down for the reverse direction. Each row compares the two reports for one year. A raised p means provisional.', 'No annual data means the economy did not report that direction that year. No record means the annual data omit this pair. No weight means a value is available without a weight. No HS split means the earlier Harmonized System has no separate figure for this product.', 'The chart shows positive reports on the same scale in both directions. Compare the figures in the table when points overlap. Use CSV to download the history in both directions.'],
    map: ['Trade map', 'Choose a product, year and measure. Select an economy to see its partners. Use the arrow beside a flow to compare both reports over time.', 'Lines connect partners without tracing shipping routes. A dagger (†) marks an importer report used because the exporter did not report that year. The map share is based on selected flows.', 'A raised p marks provisional data. Weights are in tonnes (t), thousands of tonnes (kt) or millions of tonnes (Mt).'],
    table: ['Trade table', 'Choose a product, year and measure. The table lists the same top flows as the map. Select a heading to sort these rows, or a row to see its history.', 'Select All columns to see both reports, the original weight basis and any estimate intervals. For all selected pairs, open Menu in the trade controls and choose Flows in this view under Download CSV.', 'No annual data means the economy has no data for this direction and year. No record means a particular pair is absent. No weight means a value is present without a weight. No HS split means the earlier Harmonized System groups spent batteries together. Differences between reports alone cannot establish their cause.'],
    gap: ['Two reports', 'Select Flow size to rank by the larger report. Gap size ranks the absolute difference for pairs with two positive reports. Select a row to review both partners by year.', 'The dots show positive reports. Equal distances on the log scale represent equal ratios. The gap is imports minus exports. A missing dot can mean zero or no figure.', 'A dagger (†) means no annual export data were available. The reported map uses the import figure instead. If annual export data omit the pair, the map assigns zero.'],
    matrix: ['Trade matrix', 'Choose a product, year and measure. Follow the row and column labels to locate a pair of economies.', 'Check the direction and unit before comparing cells.']
};

export function initGuide(getKey) {
    const button = document.getElementById('page-guide-button');
    const dialog = h('dialog', 'page-guide');
    dialog.setAttribute('aria-labelledby', 'page-guide-title');
    const title = h('h2');
    title.id = 'page-guide-title';
    const close = h('button','btn-line','Close');
    close.type = 'button';
    close.autofocus = true;
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
    const steps = h('ol');
    dialog.append(h('section', '', h('div', '', h('span', '', 'How to use this page'), close), title, steps));
    document.body.append(dialog);
    button.addEventListener('click', () => {
        const [name, ...items] = guides[getKey()] || guides.home;
        title.textContent = name;
        steps.replaceChildren(...items.map(item => h('li', '', item)));
        dialog.showModal();
    });
    window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); });
}
