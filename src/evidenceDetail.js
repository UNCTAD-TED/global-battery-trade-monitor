// Record detail for the waste-description browser. The original description comes first,
// with the original report link beside the section and Monitor ID. The caller owns empty
// states, layout and the selected record.
import { h, link, fmt } from './reportTools.js';
import { baselEntry, explain } from './readingAid.js';
import './styles/evidenceDetail.css';

const EXACT = ['A1160', 'A1170', 'B1090'];
const sideName = (s) => (s === 'X' ? 'Export' : s === 'M' ? 'Import' : '');

// Tables 6 and 7 hold exports and imports through 2015, Tables 4 and 5 from 2016.
const tableNo = (r) => (r.side === 'X' ? (r.year <= 2015 ? 6 : 4) : r.side === 'M' ? (r.year <= 2015 ? 7 : 5) : null);

const reasons = (r) => {
  const o = [];
  if (!r.ok) o.push('Not eligible. The weight is missing or not positive, or the partner is missing or not distinct from the reporter.');
  if (r.tonnes == null) o.push('The amount is blank, non-positive or cannot be read as a number in tonnes.');
  else if (r.tonnes <= 0) o.push('The weight is zero or negative. It is shown as reported and is not treated as a true zero.');
  if (!r.partner) o.push('No valid partner country.');
  if (r.repeat) o.push('Repeated row. All fields match another row except the section number.');
  if (r.tags.includes('acid_only')) o.push('Acid-only text. The description may refer to acid rather than batteries.');
  if (!String(r.text || '').trim()) o.push('The description text is missing.');
  if (r.tags.includes('code_review')) o.push('The code contains a target code but is not a standalone code.');
  if (!EXACT.includes(r.code) && r.tags.includes('battery_text')) o.push('The description mentions batteries without a standalone A1160, A1170 or B1090 entry.');
  if (r.code && r.rawCode && r.rawCode !== r.code) o.push(`The original code reads "${r.rawCode}".`);
  return o;
};

const dl = (cls, pairs) => h('dl', cls, pairs.filter((p) => p[1] !== '' && p[1] != null).map(([k, v]) => h('div', 'bev-row', h('dt', '', k), h('dd', '', v))));

export function renderEvidenceDetail({ detail, r, st, nm, data, tags, mark, weight, sync, back }) {
  const w = weight(r);
  const why = reasons(r);
  const table = tableNo(r);
  const tableLabel = table ? `Table ${table}` : '';
  const tagName = (tag) => tags.find(([key]) => key === tag)?.[1] || (tag === 'acid_only' ? 'Acid only' : tag.replaceAll('_', ' '));

  const source = r.url
    ? link('Open original report ↗', r.url, 'bev-source')
    : h('span', 'bev-nolink', 'No link to the original report for this record.');

  const backBtn = h('button', 'bev-btn bev-back', '← Back to results');
  backBtn.type = 'button';
  backBtn.addEventListener('click', () => back());

  // related links
  const links = [];
  links.push(h('li', '', link('National report summary', `#reports=national&year=${r.year}&iso=${r.iso}`)));
  if (r.iso) links.push(h('li', '', link('Reporting coverage for this party and year', `#reports=coverage&year=${r.year}&iso=${r.iso}`)));
  if (r.code === 'A1160' && r.ok && r.year >= 2022 && r.year <= 2024 && r.e && r.i) links.push(h('li', '', link(`Compare ${r.e} to ${r.i} in ${r.year}`, `#compare=${r.year}&pair=${r.e}-${r.i}`)));
  if (r.natKey) {
    const q = new URLSearchParams({ reports: 'classification', year: r.year, iso: r.iso, tag: 'all', national: r.natKey });
    links.push(h('li', '', link('Explore this national code', '#' + q)));
  }
  if (r.ok) {
    const q = new URLSearchParams({ reports: 'transit', year: r.year, tag: 'all', pair: r.e + '-' + r.i, id: r.id });
    links.push(h('li', '', link('View transit countries for this record', '#' + q)));
  }

  const copy = h('button', 'bev-btn bev-copy', 'Copy link to this record');
  copy.type = 'button';
  const done = h('span', 'bev-copied');
  done.setAttribute('role', 'status');
  copy.addEventListener('click', () => {
    const ok = () => (done.textContent = 'Link copied.');
    const no = () => (done.textContent = 'Copy failed. Use the address bar.');
    sync();
    if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(ok, no);
    else no();
  });

  // visible reason when the row is outside battery code totals
  const inTotal = r.ok && EXACT.includes(r.code);
  let excl = '';
  if (!inTotal) {
    if (!r.ok) excl = 'Excluded: the weight is not usable or the partner is missing or not distinct from the reporter.';
    else if (!r.code) excl = 'Excluded: no standalone A1160, A1170 or B1090 code is reported.';
    else excl = `Excluded: code ${r.code} is not A1160, A1170 or B1090.`;
  }

  const hasText = !!String(r.text || '').trim();

  detail.replaceChildren(...[
    backBtn,
    h('h2', 'bev-title', `${nm(r.iso)} ${r.side === 'X' ? 'exports to' : 'imports from'} ${nm(r.partner) || 'no valid partner'}`),
    h('p', 'bev-sub',
      h('span', 'bev-ref', `${r.year}${r.year === 2025 ? ' (partial year)' : ''} · ${sideName(r.side)} report${tableLabel ? ' · ' + tableLabel : ''}`),
      h('span', 'bev-ref', 'Record ',
        explain(r.id, 'Internal record ID. T4 marks exports and T5 imports, followed by the year. The row number after the colon can change when the extract is refreshed.' + (r.year <= 2015 ? ' The original report uses Table ' + table + '.' : ''), { preferAbove: true }),
        r.section && [' · ', explain(`Section ${r.section}`, 'Section number from the Basel reporting data. Use it together with the year, reporting party and trade direction to check the record.', { preferAbove: true })]),
      source),
    h('div', 'bev-textbox', h('h3', '', 'Original description'),
      h('p', 'bev-text' + (hasText ? '' : ' is-absent'), mark(hasText ? r.text : 'No description text in this row.', st.q))),
    r.year <= 2015 ? h('p', 'bev-legacy', 'This year uses the earlier reporting format (Tables 6 and 7), so section numbering differs from 2016 onwards.') : null,
    h('div', 'bev-weight' + (w.miss ? ' is-missing' : ''),
      h('span', 'bev-lbl', explain('Weight for the whole row', 'Values use a decimal point and a comma for thousands. The weight in tonnes covers everything described in the row.')),
      h('span', 'bev-wval', w.t),
      r.amount ? h('span', 'bev-orig', `As entered · ${r.amount}`) : null),
    h('p', 'bev-total',
      explain('In battery code totals', 'The waste code series counts a row only if it reports A1160, A1170 or B1090 alone, with a positive weight in tonnes and one identified foreign partner.'),
      inTotal ? ` · Yes (${r.code})` : ' · No',
      excl ? h('span', 'bev-excl', excl) : null),
    why.length ? h('div', 'bev-why', h('h3', '', 'Reasons to review'), h('ul', '', why.map((x) => h('li', '', x)))) : null,
    h('div', 'bev-fields', h('h3', '', 'Codes'), dl('bev-dl', [
      ['Basel entry as reported', baselEntry(r.rawCode) || 'Blank'],
      ['National code', r.national],
      ['Partner as reported', r.rawPartner],
      [explain('Usable weight and partner', 'A positive numeric weight in tonnes and one identified partner other than the reporting party. This check is independent of the waste code.'), r.ok ? 'Yes' : 'No'],
    ])),
    h('details', 'bev-moredetails', h('summary', '', 'More record fields'), dl('bev-more-dl', [
      ['Exporter', nm(r.e)],
      ['Importer', nm(r.i)],
      ['Search tags', r.tags.map(tagName).join(', ') || 'None'],
      ['Waste categories (Y)', r.y],
      ['Hazard characteristics (H)', r.hazard],
      ['Transit', r.transit],
      ['Recovery (R)', r.recovery],
      ['Disposal (D)', r.disposal],
      ['Section', r.section],
      ['Source table', tableLabel],
      ['Source report', data && data.extracted ? `Extract ${data.extracted}` : ''],
    ])),
    h('div', 'bev-links', h('h3', '', 'Related views'),
      h('ul', '', links), h('div', 'bev-share', copy, done)),
  ].filter(Boolean));
}
