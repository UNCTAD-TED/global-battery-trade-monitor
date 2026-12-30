# Global Battery Trade Monitor (prototype)

This UNCTAD dashboard covers trade in batteries (HS 8507) and spent batteries (HS 8549.1, previously 8548.10), Basel Convention reporting and battery guidelines, and Stockholm Convention reports on persistent organic pollutants.

**Site:** https://unctad-ted.github.io/global-battery-trade-monitor/ (the edition prepared for the Basel Convention meeting).

- **Trade flows** compares exporters’ and importers’ reports to UN Comtrade for 2016–2024. Figures for 2024 are provisional. CSV downloads are available where indicated.
- **Country profile** checks annual and monthly net weights for all spent batteries. A reported World weight takes priority for each code. Trade flows sums partner weights, so the views can differ. See section 5.1 of [Methodology](docs/METHODOLOGY.md).
- **Basel and Stockholm reports** provide national reporting records. Basel reporting for 2025 is incomplete. Missing records cannot establish zero trade or non-compliance. Reported controls and draft text do not determine the legal status of a shipment.

## Run it locally (Node 20+)

```
npm install
npm run dev:basel      # the Basel edition, http://localhost:5173
npm run dev            # the full edition
npm run build:basel    # writes dist-basel/ (what is published)
```

The site reads a fixed snapshot in `public/data/`. The annotations in `src/summaryCoverage.json` belong to that snapshot. Keep them together when deploying. If you replace the summary or flow data, regenerate and validate the annotations against the same reporting sides before building. See [Methodology, section 5](docs/METHODOLOGY.md#5-weights) for the coverage rules.

## Publishing

Every push to `main` builds the Basel edition and publishes it to GitHub Pages (`.github/workflows/deploy-pages.yml`).

## Source and disclaimer

Sources include UN Comtrade, Basel Convention national reports and battery guidelines consultation documents, and Stockholm Convention national reports. Trade figures are UNCTAD calculations.

The boundaries and names shown and the designations used on the maps do not imply official endorsement or acceptance by the United Nations. Dotted and dashed boundary lines represent approximate borders for which the final status has not yet been determined.
