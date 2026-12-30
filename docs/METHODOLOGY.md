# Methodology

The Global Battery Trade Monitor is experimental. Coverage varies by year, economy and source. Check the linked reports and drafts before using an example in negotiations. A difference between reported weights does not establish illegal trade.

The Monitor uses UN Comtrade data and UNCTAD calculations alongside Basel and Stockholm Convention national reports. The battery guideline comparisons use Basel Convention consultation documents.

## 1. UN Comtrade data

- **Source.** UN Comtrade (the United Nations database of official international trade statistics), annual data by 6-digit code of the Harmonized System (HS) of the World Customs Organization (WCO), the nomenclature that customs use to classify goods. Data are used as reported (each economy’s own HS version), downloaded through the UN Comtrade API. The trade map shows the extraction date in its source notes.
- **Period.** 2016–2024. **2024 data are provisional**: fewer economies have reported, and figures may be revised.
- **Flows.** Exports (X) and imports (M) only. Re-exports and re-imports are not added separately (that would double-count them). Some economies include re-exports in their exports.
- **Units.** Values in current US dollars, not deflated. Weights are net weights in tonnes (kilograms divided by 1,000); on screen, t = tonnes, kt = thousand tonnes and Mt = million tonnes.
- **Rows used.** Totals only: no breakdown by second partner, customs procedure or mode of transport.

## 2. Products and HS definitions

| Product | HS 6-digit codes |
|---|---|
| Batteries (HS 8507, new or used) | 8507.10, 8507.20 (lead-acid), 8507.60 (lithium-ion), 8507.30/.40/.50/.80 (nickel-cadmium, nickel-iron, nickel-metal hydride, other) |
| Spent batteries, all chemistries | 8548.10 for economies reporting in HS 2017 or earlier; sum of 8549.11–8549.19 for economies reporting in HS 2022 |
| Spent batteries by code (2022–2024) | 8549.11, 8549.12, 8549.13, 8549.14, 8549.19 |

- **HS 8507 covers new and used batteries.** Chapter 85 Subheading Note 5 of the HS defines "spent" as unusable as such because of breakage, cutting-up, wear or other reasons, and not capable of being recharged. Used batteries that can still be used or recharged are therefore classified in 8507, together with new batteries, and cannot be separated from them.
- **Spent batteries include primary cells.** 8548.10 and 8549.11–8549.19 cover waste and scrap of primary cells and batteries as well as of accumulators.
- **8549.13 is not "lithium-ion".** Its official name is "Sorted by chemical type and not containing lead, cadmium or mercury". It includes lithium-ion batteries but also other chemistries. Only spent lead-acid batteries have their own code (8549.11).
- **HS versions.** Data are used in the version each economy reported. Codes 8507.50 and 8507.60 exist only from HS 2012; economies reporting in HS 2002 or HS 2007 record lithium-ion and nickel-metal hydride batteries in 8507.80 "Other accumulators". Code 8507.40 (nickel-iron) does not exist in HS 2022; such batteries are in 8507.80. The "other batteries" product sums all four codes, so its total is not affected. Economies that reported spent batteries in HS 2017 during 2022–2024 have no breakdown by 8549 subheading; the panels say so.
- No conversion between HS versions is made, and UN Comtrade’s back-converted data are not used.

## 3. How flows are chosen

Each direction is a separate flow: A → B and B → A are two arcs.

For a flow from exporter *i* to importer *j* in year *t*:

1. If *i* reported exports for year *t*, the flow is *i*’s own report (zero if it has no record for *j*). When *i*’s report has no record for *j* but *j* recorded imports from *i*, the flow is still zero in the reported view; such rows are flagged in the data ("importer only") so that the difference between the two reports can be shown.
2. Otherwise, if *j* reported imports for year *t*, the flow is *j*’s report of imports from *i*. **These flows are marked † (dagger)**: dashed on the map, hatched in the matrix, flagged in the CSV ("source_side = m"). The importer’s FOB value is used when every component has one; otherwise its CIF value.
3. If neither reported, there is no data ("no data", grey in the matrix).

Whether an economy reported in a year is decided from its total trade (all products) for that year and flow. Weights come from the same record as the value; a missing weight is not filled from the other side. Records of trade with oneself (re-imports) are dropped.

Both sides’ reports are kept for every pair, so the exporter’s and importer’s figures can be compared (economy panel, pair history, CSV). Exports are valued FOB (free on board: the value at the exporter’s border) and imports usually CIF (cost, insurance and freight: the value at the importer’s border), so values differ somewhat; weights do not depend on valuation. Larger gaps can come from classification, timing, transit or confidential data, and these statistics do not show which.

## 4. World totals

In Trade flows, world export (import) values are the sum of the reporting economies’ own reports to (from) the World. Flows marked † are not added. Where an economy did not report a direction for the year, the economy panel labels the sum of partner figures **Partners’ reports**. If the economy reported but has no positive partner entries, the ranking may also show the partners’ figures. The panel keeps the economy’s own total separate. **No HS split** means the reporting classification groups spent batteries together and provides no separate figure for the selected code.

## 5. Weights

- **Reported weights only (reported view).** In the reported view no weight is estimated by UNCTAD; see section 11 for the optional estimated view. Weights that UN Comtrade itself estimated are kept and flagged (share shown in the country panel).
- **Trade flows sums economy weights from partner rows.** The World row of an economy often has no weight even when its partner rows do (for example, several large exporters of lead-acid batteries in 2024). Economy weight totals are therefore the sum of the weights on partner rows; the share of value without weight is recorded.
- **Weight checks.** For each economy, product, flow and year, the weight is flagged when:
  1. partner rows worth at least USD 100,000 and at least 10% of the value have no weight; or
  2. the partner rows’ weight exceeds the World row’s weight by at least 20% and 100 tonnes; or
  3. the value per tonne is more than 8 times, or less than one eighth of, the median across economies for that product, flow and year.

  Flagged weights are hatched on the map, left out of weight rankings, and left out of world weight totals (the number left out is shown). Values per tonne are used only for this check and are not shown.

**Reading economy totals.** A missing net weight is blank in the economy CSV. If some partner records with positive values lack weight, the available weights can give only a subtotal. The coverage fields distinguish an unavailable weight from weights reported as zero at the precision of the data. Trade flows retains a conventional zero for an annual return with no corresponding product entry. Country profile marks that absence with a dash. Neither establishes that no trade occurred.

**Named routes.** The economy series can include records omitted from the foreign routes shown on the map, including unallocated partners and trade recorded with the reporting economy itself. A note identifies own totals above the sum of weights on named foreign routes, allowing half a kilogram of rounding per numeric weight and for the total. The note does not establish why a particular difference arose. In the economy CSV, the estimate share refers to the fraction of partner trade value whose weight UN Comtrade estimated. A small positive fraction can round to zero at three decimals. The inclusion flag preserves that distinction.

**Classification and coverage.** Economy CSV files include only years in the selected product series. The five spent-battery subheadings are available from 2022. Lithium-ion batteries have a separate code from HS 2012. Where a reporter still uses an earlier classification, its own figures for a separate code are left blank. Figures reported by a partner with that code can still be shown and are labelled separately.

### 5.1 Country profile

**All spent batteries, net weight.** Country profile checks UN Comtrade weights for each reporting economy, year, direction and HS code from 2016 to 2024. The 2024 figures are provisional. The HS classification changed in 2022. Trade flows uses the partner sums described above, so the views can differ.

- A positive weight reported for the World takes priority for each code.
- If that weight is missing or zero, a sum of the economy’s own records for named foreign partners can provide a reference. This may be incomplete. It differs from a mirror figure reported by trading partners, labelled **Partners’ reports** in the overview.
- If a code in the annual basket remains unresolved, the profile withholds the total. A subtotal of known weights cannot establish the missing amount.

**Monthly check.** The difference is (sum of monthly weights − annual weight) / annual weight × 100. The percentage requires matching codes and HS revisions, positive World weights and twelve known monthly weights per code. A partner sum flagged for exceeding the World figure also prevents the comparison. A difference alone does not explain its cause.

**Basel controls.** National reports for 2016–2025 provide answers to questions 3b–3f on exports and imports for final disposal or recovery and on transit. The 2025 series is incomplete. A missing response does not mean “No”. Answers describe what a party reported for the year. Consult the original report and applicable national rules before drawing conclusions about a particular shipment.

## 6. What these statistics cannot see

- Used batteries that can still be used or recharged are recorded with batteries (HS 8507), not as spent batteries.
- Batteries inside e-waste (HS 8549.21, 8549.31, 8549.91) are recorded together with other components and cannot be separated.
- Spent lithium-ion batteries have no HS code of their own.
- Batteries built into vehicles and equipment are normally classified with the vehicle or equipment.
- Black mass (shredded and sorted lithium-ion battery material) is classified differently by different economies; no figures are shown.
- Customs statistics record only what is declared, under the code that was declared.

## 7. Country codes and territories

- UN Comtrade codes follow customs territories and differ from UN M49 in some cases, for example: USA (842) includes Puerto Rico and the US Virgin Islands; France (251) includes Monaco and the overseas departments; Norway (579) includes Svalbard and Jan Mayen; Switzerland (757) includes Liechtenstein; India is 699. Codes are matched to the UNCTADstat economy list through ISO3 codes, never through names.
- Territories listed separately by UNCTADstat but included in another economy’s customs territory (for example Puerto Rico, the French overseas departments, Mayotte) show no data of their own.
- UN Comtrade code 490 "Other Asia, nes" is shown as **China, Taiwan Province of**, the UNCTADstat name.
- Partners that are not economies (Areas nes, Bunkers, Free zones, Special categories, "Other Europe nes" and similar) are not drawn. They are counted as "unallocated" in the reporting economy’s totals.
- Economy names follow the UNCTADstat economy list; flow categories follow the UNCTAD development status classification (developed 1500, developing 1400).

## 8. Known limitations

- Reporting status is decided from total trade. If an economy’s product-level figure is confidential, the flow can appear as zero.
- Fewer economies reported for 2024 than for earlier years.
- Exporters’ and importers’ reports can differ widely for spent batteries, including the HS 8549 subheading used for the same trade. The choice of rule (section 3) changes what is shown.
- Weights are missing or unreliable for some economies (section 5).
- The texts of the question pages (and of the story in the full edition) are computed from the UN Comtrade data of this tool when the page runs (UNCTAD calculations). Text quoted from the SMEP project reports (IS, BVC) and notes on the HS codes (WCO) are shown apart, with their source; figures in that text come from the reports and are not recomputed.

## 9. Matrix (full edition)

- Rows are exporters, columns importers. Cells are shaded on a log scale.
- White: no trade recorded (the exporter reported for the year). Grey: no data (neither side reported). Hatched: the importer’s report was used (†). White with hatching: the exporter did not report and the importer recorded no imports from it.
- Group cells (EU27 = UNCTADstat group 3412, Rest of world) are hatched when importer-reported flows are at least 10% of the cell. Trade within a group is not shown and is not in the totals.

## 10. Map disclaimer

The boundaries and names shown and the designations used on this map do not imply official endorsement or acceptance by the United Nations. Dotted and dashed boundary lines represent approximate borders for which the final status has not yet been determined.

## 11. Experimental estimates (optional view)

The dashboard shows reported figures by default. An optional estimated view adds **experimental estimates**: the exporter’s value for flows that the exporter did not report, and weights where they are missing or implausible. **Reported figures are never changed.** Estimates are marked as estimated and always come with a range. They are a research product, not official statistics, and may change. Details and test results: see the technical notes on value and weight estimates (available on request).

**Approach.** The estimates use mirror statistics: the two economies’ reports of the same trade flow, in the year concerned and in other years.

**What is estimated (values).** The estimate is the value the exporter would most likely have recorded (FOB).

- **The exporter reported:** its own figure is used; nothing is estimated.
- **Only the importer reported** (flows marked †): the importer’s figure is adjusted in up to three steps.
  *Step 1, CIF to FOB:* if the importer gives a FOB value, it is used; otherwise its CIF value is divided by the median ratio of CIF to FOB values in import records that show both (currently 1.042).
  *Step 2, the pair’s usual difference:* for the same pair and HS code, the two economies’ reports in other years are compared, and the usual ratio of the exporter’s figure to the importer’s figure is applied. Nearby years count more (the weight falls by about 40% for each year of distance), the ratio is pulled towards 1 when there are few years, and extreme ratios are capped at a factor of 20.
  *Step 3, the exporter’s own reports:* if the exporter reported this flow in the year before (or, for years before 2024, in the year after), 30% of the estimate comes from that figure, moved in line with world exports of the product. This part can raise the estimate by at most 60% or lower it by at most 20%.
  *Step 4, the year’s average difference:* all estimates for a year are multiplied by one factor per product family. The factor is set so that, for the pairs where both economies reported that year (each estimated as if the exporter had not reported), the estimates add up to what the exporters actually reported. For 2024 it lowers the estimates by about 7% (spent batteries by about 27%); for 2016–2022 it raises them by 4% to 9%.
  If the pair has no year in which both reported, steps 2 and 3 are skipped.
- **Neither reported:** if the same pair traded in nearby years, the value is interpolated between the nearest earlier and later year (at most two years away on each side), following the change in world exports of the product. At the end of the series (no later year), the last value is carried forward by one year only, following world exports. Otherwise there is no estimate. Such flows appear only in the estimated view. They are based only on reported figures for the neighbouring years, never on other estimates.
- **Classification:** estimates keep the HS code used by the importer. No conversion between HS versions is made.

**Ranges.** Each estimate has a 90% range, taken from the errors of the test described below for similar flows (same product family, similar size, similar pair history). For exporters with no history with the partner, the ranges come from a test in which whole exporters were hidden. Where exporters often record nothing for such flows (mostly small flows), the lower end of the range is zero. The range is for the exporter’s value: it can lie below or above the importer’s figure. Ranges for an economy’s total come from the same test applied to whole-year totals of a similar size and pair history. The range of a world total treats the errors of different economies as independent.

**How well it works.** Exporter reports that exist were hidden (all exports of one exporter in one year at a time) and estimated from the importers’ reports. The flows that are actually estimated differ from the tested ones: most are 2024 flows, for which only earlier years can be used. The test results were therefore re-weighted to match them (year 2024 or not, pair history, size):

- the error weighted by value was 37% of the value, against 48% when the importer’s figure is used as reported;
- the estimates added up to 93% of the exporters’ own values (importer’s figures as reported: 92%);
- for 2024 alone, the estimated totals of the exporters were between 2% too low and 5% too high, depending on how the test was split at random (without step 4: 7% to 12% too high; importer’s figures as reported: 2% too high);
- 93% of the exporters’ values fell inside the 90% range (94% for exporters treated as never reporting); for economies’ totals, 89%.

On all tested flows (mostly regular reporters, 2016–2023), the error weighted by value was 26%, against 39% for the importer’s figure as reported. Simpler rules (the importer’s figure as reported, or converted to FOB) and statistical models with fixed country and product effects were less accurate. A regression of the importer’s value on the exporter’s value, as used in some mirror-statistics work, is designed for the opposite direction; reversed, it greatly overstates large flows.

**Totals in the estimated view.** World exports add, to the reporters’ own totals, the estimated exports of the economies that did not report. World imports add the imports of non-reporting economies, taken from their partners’ export reports and from estimates. World weight totals with estimates are the sum of the economies’ totals with estimated weights.

**Limits.**

- An estimate is the value the exporter would probably have recorded, not a "true" value. Differences between the two reports can come from classification, timing, transit and re-exports, valuation or confidential data; these statistics do not show which.
- For re-export and collection hubs (for example the United Arab Emirates), the exporter’s value can differ a lot from the importer’s, in either direction; the estimate follows the exporter’s usual recording.
- An estimate can be several times the importer’s figure when, in other years, the exporter usually recorded much more than the importer.
- **2024.** The 2024 data are provisional. In 2023 and 2024 the exporters’ figures fell relative to the importers’ figures for the same pairs; why is not known. Step 4 corrects the average, but estimates for pairs whose importer figure rose sharply in 2024 are probably still too high: in the test, when the importer’s figure more than tripled, the exporter’s figure rose much less. The ranges are calibrated over all years, not for 2024 alone.
- When the difference between the two reports changes suddenly, the estimate can be far off; one unusual year in the pair’s history can move it (for example, United States to Mexico, lithium-ion, 2024: the importer’s figure rose about fivefold while the exporter’s figure doubled).
- The upper end of a range is cut at 1,000 times the estimate. This affects only a few flows below USD 10,000, for which the test errors are larger still.
- For economies that never report, there is no pair history, and the estimate is the importer’s figure converted to FOB; it is no more accurate than the importer’s figure itself.
- For 8549.14 and 8549.19 (codes that exist only since 2022, so pair histories are short), the estimates were less accurate in the test than for other codes.

**Estimated weights.** Many weights in UN Comtrade are not reported by the economies: UN Comtrade estimated about a quarter to two fifths of the tonnage itself, some records have no weight, and a few reported weights are implausible. In the estimated view, each record without a usable weight gets an estimate: its value divided by an expected value per tonne. The expected value per tonne comes from a statistical model of all reported weights. It takes into account the product, year and flow, the exporting and importing economy, the reporter’s usual practice, the same pair of economies in other years, and the partner’s reports. Reported weights are kept. A reported weight is replaced only when it is implausible against two independent references (the model and the partner’s report of the same flow, or the partner’s report and the values per tonne of all other reporters), and only if the two reports do not agree on the weight itself. UN Comtrade’s own estimates are kept unless they fail the same check. In addition, **some UN Comtrade estimates are replaced by rule**: when one differs by a factor of two or more, in the same direction, from both the partner’s report and the reporter’s own reported weights in neighbouring years, it is replaced using the partner’s report, but only if the result is itself plausible, that is, close to the usual value per tonne of the product (for example, the United States’ 2024 imports of lithium-ion batteries from China: UN Comtrade’s estimate of 326,000 tonnes is replaced by about 924,000 tonnes, the weight China reported). This rule is a judgement; it could not be tested on hidden data. Each estimate has a 90% range. The method was tested by hiding reported weights (all weights of one economy, flow and year at a time) and predicting them: 90% of the hidden weights fell within their 90% range, and the typical error was a factor of 1.5 (1.1 for flows above USD 10 million). Each weight is marked: reported; UN Comtrade’s own estimate; taken from the quantity field; model estimate; or reported weight replaced after a quality check. The exporter’s and the importer’s tonnages still differ, mostly because their values differ: the two reports often cover different amounts of trade. A reporter’s weights that are wrong in the same way for several years are checked as a series, but some can still remain as reported, so a series can occasionally jump between years where the weight was kept and years where it was replaced. The ranges cover 90% of the hidden weights when they are counted one by one; weighted by tonnes, coverage is lower for some groups (see the technical notes, available on request).

## 12. One route, four annual reports

The four annual weights for spent lead-acid batteries can overlap. **Do not add them.** We compare tonnes for the same year, exporter and importer in 2022–2024. Equal weights cannot identify a shipment. Product scope, partner attribution, periods and coverage may differ. A discrepancy alone cannot establish illegal trade.

- **Basel Convention.** The exporter reports in Table 4 and the importer in Table 5. Only a single A1160 code after trimming and case normalization, a positive amount and a distinct identifiable partner qualify. We sum qualifying rows separately for each side. We retain and flag rows with the same fields except the section number, missing waste descriptions and descriptions reading “Waste acid”. Report links open the economy’s annual submission where available, even when no weight matches. Monaco appears separately in Basel data and has no separate entry in the Monitor’s UN Comtrade economy list.
- **UN Comtrade.** The comparison uses export and import net weights for HS 8549.11 separately. It excludes the Monitor’s experimental estimates. The data identify UN Comtrade’s own estimates only for the side used by the map. A weight without an estimate marker may still be estimated. The CSV uses x for an identified export estimate and m for an identified import estimate. Data for 2024 are provisional. The comparison page and CSV give both extraction dates.
- **Coverage.** “All four reports” shows routes with a positive weight in every report. “Both systems” requires at least one positive weight per system. “Any report” requires at least one positive weight overall. An absent match can reflect a missing report, missing weight, an excluded record or a classification difference. Blank CSV cells do not imply zero trade.
- **Reading the chart.** Routes are ordered by the larger UN Comtrade weight, followed by Basel-only routes ordered by their larger weight. The four bars share a linear scale starting at zero within the selected route. The scale changes between routes. A prompt to check the scale appears when the largest positive weight is at least 100 times the smallest. This exploratory threshold identifies figures for review. All original weights are retained. The CSV includes every route matching the current year, scope and economy filter. These figures do not change the map or world totals.

## 13. Basel Convention national reports

The reporting pages use a 16 December 2026 snapshot of the Secretariat’s public reporting dashboard. The country list, submission dates, status register, published annual reports and two directional waste tables have different coverage. These records are separate from the UN Comtrade map and world totals.

- **Reporting coverage.** The 190 entries on the snapshot roster are shown for each year from 2001 to 2025. This roster is unsuitable for measuring historical compliance. A submission date, the presence of any waste rows, a standalone battery code and a usable weight with an identifiable partner are separate checks. The matrix shows the most detailed available evidence. The 2025 submission list has 18 dates and the annual report list has 19 links. Costa Rica appears in the latter. A missing submission date alone cannot establish failure to report. Table status codes are reproduced as supplied. UN Comtrade reporting and HS revision refer to the economy’s general annual data. Coverage CSVs include all 25 years for the parties matching the active filters.
- **Reporting periods.** The earlier format, available through 2015, uses export and import tables 6 and 7. From 2016 these are tables 4 and 5. We use a common export and import direction throughout. The 2025 extract is partial. Changes in reporting coverage, aggregation and format affect year-to-year comparisons. Row counts alone cannot measure shipments or volumes.
- **Waste codes.** We select one standalone A1160, A1170 or B1090 entry after trimming spaces and normalising case. A1170 and B1090 cover different groups of batteries and are kept separate from HS classifications. A row needs an unambiguous positive numeric amount in tonnes and one recognised foreign partner to enter the series. No unit conversion is inferred from free text. Totals are sums of eligible rows for one direction and code. A blank total means no eligible weight. The two directions may describe overlapping movements.
- **Review flags.** We retain possible repeats, missing descriptions and entries labelled “Waste acid”. The waste code view additionally flags individual rows of at least 100,000 tonnes for a unit check. This threshold and the four-report ratio are exploratory checks chosen for this Monitor. Neither is a Convention standard. Review the source report before drawing conclusions.
- **Waste descriptions.** A multilingual keyword search of waste descriptions and battery code fields produced 17,728 candidate rows. Search within this set using the supplied tags, descriptions or codes. The tags can overlap and miss relevant records. Terms can describe mixtures or equipment. A mention of lithium or black mass cannot establish the chemistry or the weight attributable to batteries. We show the amount as entered and display the usable numeric weight separately. The eligibility field in this view only tests weight and partner. Summation by code additionally requires an exact standalone match.
- **Traceability.** The record key uses a common export or import table number (4 or 5), the year and the row position in this snapshot. Positions may change on refresh. Original report links are provided where available. Downloads include the extraction date. Text fields that could execute as spreadsheet formulas are escaped.

## 14. Classification, recovery facilities and transit countries

- **Classification.** The diagram counts co-occurrences of national and Basel codes in the same export or import row. It includes rows with missing weights or partners. Six-digit national codes are grouped across spacing variations, preserving a trailing star. Other strings retain their punctuation. Identical strings can have different meanings across jurisdictions. The context count for a national code covers all waste rows for that year across all reporters and both directions, including rows outside the battery search. In 2024, 9 of the 335 rows with 19 12 11* mention black mass. Four of those nine report A1020 and five leave the Basel code blank. This observation supplies no automatic conversion to a Basel or HS code.
- **Recovery facilities.** A multilingual search of Table 3 facility names and descriptions covers terms for batteries, accumulators and black mass, ULAB and WLAB, and A1160, A1170 and B1090. The screen excludes generic mentions of accumulation alone. It yields 2,058 candidate entries across the snapshot, including 145 in 34 reporting parties in 2024. Coverage depends on the languages, names and descriptions supplied. Entries may refer to storage, several wastes, or groups of sites. Matching labels within one country and year are flagged and retained. Labels are shortened and some contact information is suppressed. Country dots count rows. Neither operating status nor a link to a specific trade flow can be inferred.
- **Capacity.** The reporting form requests annual capacity in metric tonnes. The filter distinguishes explicit annual and monthly wording, positive numbers alone, zero, other text and missing or unavailable information. Nonblank fields include explicit zero and unavailable markers. Values are preserved without annualisation or summation. Operation filters split entries on pipes, semicolons, commas and the word “and”. They recognise spaces between R and its number. The CSV retains the original field. A single entry may appear under several operations.
- **Transit.** The default selection uses the three standalone codes and the same weight and partner checks as the waste code series. A text search broadens the code scope while retaining these checks. Blank fields and missing-value markers give no evidence about direct shipment. All pipe-separated tokens must be recognised two-letter country codes for the row to appear on the map. Other nonblank fields remain available for review. The original field is preserved. The map counts each country once per row regardless of order or repeats. A row can name several countries and reports can overlap. The map supplies no evidence of route sequence or tonnage by transit country.

## 15. Stockholm Convention reporting and POPs

**Coverage.** The Stockholm Convention Article 15 submission register covers 187 parties. Its six cycles have 45, 95, 93, 90, 95 and 119 submissions as of 17 December 2026. Cycles 1 and 2 show dates and original documents. For cycle 1 the primary CSV link opens Part B, with additional columns for A and C. One cycle 2 record is labelled Congo in the register and Democratic Republic of the Congo in the archive. Its document appears separately for review.

**Reading the original reports.** Access checks opened the 135 cycle 1 parts and 95 cycle 2 documents. For cycles 3–6 they reached the report navigation for 397 submissions, and for Basel they reached all 154 party-years used in the POPs evidence. These checks establish access at extraction. They do not verify every response or attachment. The Basel reporting snapshot is dated 16 December 2026. Coverage for Basel 2025 and Stockholm 2026 remains partial.

**Counting records.** A data year refers to the activity reported. The cycle refers to a reporting exercise that may include many years. Repeated years across cycles may contain revisions. Annual rows require a single year and a positive numeric amount. Part B excludes production periods and pooled chemical categories from annual counts. Bilateral rows also require a single identified foreign partner and exclude the EU as an aggregate. Parties with annual data are the union of Part B disposal and trade reporters and Part C PCB reporters. Cycle 6 has 60 and 74 respectively, with 80 distinct parties. Leave gaps as unknown. Maps use representative country positions. Parties without a country point remain selectable separately.

### 15.1 PCB destruction and trade

In Stockholm Convention cycle 6, the three series for polychlorinated biphenyls (PCBs) can overlap. Read them separately.

- **Part B trade** records weights in kilograms (kg).
- **Part B disposal** records weights in tonnes (t).
- **Part C** records destruction and trade for destruction in tonnes by equipment, liquids or other waste. It does not identify partners.

**Basel reports** give the waste weight. A code or similar weight cannot confirm chemical content or identify a shipment. The comparison checks the same year and trade direction between two countries for A3180 or, separately, Y10 without A3180. Both partners may report the same movement.

### 15.2 PFAS trade and waste

The explorer separates production periods for per- and polyfluoroalkyl substances (PFAS) from trade and disposal. The fixed Stockholm Convention cycle 6 comparisons cover seven final-disposal exports and twelve PFOS imports for use. Basel matches use the substance named in a description or a broader PFAS term, with the original wording retained. The New Zealand example adds only the three displayed exporter waste rows. UN Comtrade candidate codes under HS 2022 are 290431–290436 and 382487. The two API links show the reporter and partner queries. Missing weights, estimates and differences in product scope limit comparison. No pure substance mass is inferred from waste or mixture weights.

### 15.3 POPs management

The 14 indicators preserve the underlying answers. A blank field may reflect a questionnaire change. Substance mentions count entries, not contaminated sites. Keyword screening found 99 Basel disposal and recovery entries for further review. Capacity may cover other wastes and PCB may refer to printed circuit boards. A match alone cannot establish contamination, technology performance or compliance.

### 15.4 POPs in the circular economy

The circular economy screen uses terms in waste descriptions and includes automotive plastic context such as code 16 01 19. Codes can be combined. Streams overlap and the search does not capture every language, synonym or negation. The display and its CSV keep three firefighting foam records under Other (T4_2024:7391, T4_2024:7393 and T4_2025:153). The automated screen had matched the final letter of “rinse” and the following word “waste” as an electronics term. The descriptions and reported quantities are unchanged. Screened entries provide no confirmation of contamination, technology performance or compliance.

## 15a. Basel battery consultations

The Document Library covers 11 rounds listed by the Basel Convention Secretariat for the technical guidelines on waste lead-acid batteries (WLAB) and other waste batteries (OWB). The 17 December 2026 snapshot has 124 listing rows and 126 attachments, including 121 distinct files by SHA-256. Each listing retains its role and label. One joint filing is one submission. UNCTAD’s own filing is identified as an observer submission. Language is taken from the listing. The March 2023 date is inferred from the attachments.

### 15a.1 Issue Explorer

The explorer links ten topics to selected August 2026 submissions or draft passages. Summaries and stated reasons are editorial readings. Excerpts preserve the source wording with spacing normalised. The same editorial request may touch several paragraphs. A source-only link allows readers to check an uncertain edition or scope. Absence of an example carries no implication about support, opposition or participation.

### 15a.2 Paragraph Comparison

The comparison pairs July 2026 drafts of the Open-ended Working Group (OEWG) with October working texts prepared for the November meeting of the small intersessional working group. Twenty paragraph pairings and one table excerpt show selected text after applying tracked changes for reading. A single alternative can cover several July paragraphs. Changes in wording, brackets and numbering do not establish authorship, adoption, legal obligations or the classification of a shipment. Consult the linked originals for revision marks and full context.

### 15a.3 Interactive Redline

The markings compare selected extracts from the July and October 2026 drafts. Differences can reflect spelling, punctuation, extraction errors or reordered passages. They cannot establish who made a change, when, why or with what outcome. Check the originals for numbering, annotations and surrounding text even where the wording matches.

**Scope.** The 21 pairings yield 18 distinct comparisons. One October alternative covers July paragraphs 262–266. It combines the text of 262, 264, 265 and 266 because paragraph 263 has no substantive body. The comparison excludes the alternative heading and shows footnotes separately.

**Other waste batteries (OWB).** Four extensive rewrites appear in parallel without word alignment (211, alternative 248, 265 and the combined alternative). The other 14 comparisons align words. The opening of paragraph 224 is compared as a unit because “waste” occurs in two different contexts.

**Editorial marks.** The comparison excludes the editorial Y48 omission marker. Bracket indicators describe the extracted body. In OWB 11 the October Word file marks the opening bracket for deletion but retains the closing one. The view flags the opening bracket separately and excludes it from the difference count.

## 16. How to cite

UNCTAD (2026). Global Battery Trade Monitor (v1, prototype).

Identify the view, selection and date accessed. Include the relevant table, page or paragraph.

- **Trade flows.** Cite UN Comtrade and UNCTAD calculations.
- **National reports and consultations.** Cite the original report, submission or draft by title and date.
- **POPs.** Cite the Stockholm Convention national reports by cycle, the Basel Convention national reports by year and UN Comtrade where applicable. Include the snapshot dates and filters.
- **Four annual reports.** Cite UN Comtrade, UNCTAD calculations and the Basel Convention national reports (Tables 4 and 5). Include both extraction dates shown below the chart.
