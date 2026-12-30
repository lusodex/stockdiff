# Stockdiff

A daily inventory report for Summit Cycles, a fictional bike shop. Python checks a supplier CSV against a read-only catalog API, stores snapshots in SQLite and produces a report the owner can inspect offline.

[Watch the 38-second walkthrough](https://lusodex.github.io/stockdiff/portfolio/stockdiff-walkthrough.mp4) · [Read the case study](portfolio/case-study.md)

![Stockdiff showing a stockout, a price drop, a restock, a new product and a rejected price](portfolio/report.png)

## Try it

Clone or download this repository, then open the local `index.html` file in your browser. The sample report uses fictional data and runs offline.

1. Choose **Sold out**. Six products have gone from positive stock to zero. Open **Disc Brake Pads** to see SKU `0007` drop from 18 units to zero.
2. Choose **Flagged** and open **Sport Saddle**. The supplier listed SKU `0042` twice at different prices. Follow **Line 6** or **Line 18** to check the original values. Return to **Report** to keep your filter.
3. Use **Export CSV** to download a full group. **Source data** lets you search and download the [supplier CSV](sample/supplier.csv) and [store catalog](sample/catalog.json). Press `/` to search and `Esc` to close a menu or product.

| Result | Supplier rows | Output |
| --- | ---: | --- |
| Unchanged | 940 | Available in the report |
| Changed | 35 | [changes.csv](exports/changes.csv) with old and new values and the sold-out indicator |
| New | 10 | [new.csv](exports/new.csv) with the proposed products |
| Flagged | 15 | [errors.csv](exports/errors.csv) with source lines and reasons |

The 15 rejected rows comprise three conflicting pairs, five negative quantities and four missing prices. The six sold-out products are part of the 35 changes. Each of the 1,000 supplier rows belongs to exactly one group.

## Run the check

**Prerequisites.** Use Python 3.10 or later. Node.js 20 or later is optional for browser tests.

Run the importer from the repository root. It uses Python's standard library.

```sh
python stockdiff.py
```

On Windows you can also run `.\run.cmd` from PowerShell. It looks for the Windows Python launcher, the bundled Codex interpreter and then `python` on PATH. One command starts the temporary catalog API on loopback, fetches 10 pages, saves the comparison in `stockdiff.sqlite3` and writes `output/index.html`, `output/assets/` and `output/exports/`. The API shuts down automatically. Run the same command again to reuse the snapshot.

The checked-in demo is separate from your working output. To share a local report, keep its HTML, assets and exports together. **The HTML embeds the original supplier file and catalog.** Use only the sample report for public demos.

### Handover

- Pass another UTF-8 CSV as the first argument. The parser accepts an optional BOM, ignores case and punctuation in headings, and recognizes aliases in [inventory.py](inventory.py). Provide one column each for SKU, name, quantity and USD unit price. Use whole quantities and decimal prices with up to two fractional digits. To keep leading zeros in a spreadsheet, import the SKU column as text.
- Change the local catalog with `--catalog sample/catalog.json`. The fixture contains an ISO date in `as_of` and a list of `items`. Each product has a string `sku` and `name`, plus integer `stock` and `price` in cents. The date in the report comes from this fixture. [catalog.py](catalog.py) serves `GET /products?page=1` and checks page metadata, total count and SKU uniqueness. There are no store credentials or write operations.
- Set `--database` and `--output` for a different run history and report folder. Point a scheduled task at the same command for daily checks. Exit code 1 signals a failed import. To reproduce an outage, first run a successful import, then run `python stockdiff.py --fail-page 2`. The previous report and snapshots remain intact.
- Edit [the HTML template](templates/report.html) and [assets](assets/) to change branding, layout or filters. Run `python sample/generate.py` to reproduce the fictional inputs from [the generator](sample/generate.py). Run `python stockdiff.py --output .` with the sample inputs to refresh the checked-in HTML and exports.

### Comparison rules

Stockdiff trims surrounding whitespace and matches case-sensitive SKUs as strings. Prices use integer cents throughout. A changed name, quantity or price counts as a change. A missing catalog SKU is new. A catalog product absent from the supplier file is left alone.

The parser records the first physical line of each CSV record, including records with quoted newlines. It holds every occurrence of a repeated SKU for review, including identical repeats. Invalid fields and mismatched row widths also go to errors. An ambiguous header, malformed CSV or incomplete catalog stops publication. Formula-like text in exported CSV cells gets a leading apostrophe. The original input remains available for comparison.

A snapshot ID combines the supplier bytes and canonical catalog contents. One SQLite transaction stores the original inputs and all line results. The importer fetches and validates the entire API response before storing a snapshot or staging the report. A duplicate run can regenerate missing exports without duplicating the history.

### Supplier price review

Stockdiff flags zero supplier prices, including on new products. For a positive catalog price, it also flags supplier prices at least double or at most half that price. For example, a $20.00 item goes to review at $10.00 or less or $40.00 or more. A positive supplier price for a product with a zero catalog price counts as a regular change.

Review these rows under **Flagged** or in `errors.csv` with the source line, submitted price and reason. Stockdiff excludes the entire row from `changes.csv` and `new.csv`, even when stock also changed. Rerunning an older import refreshes its stored classifications and exports while keeping the same snapshot ID.

## Measured run

On 21 December 2026, an AMD Phenom II X4 965 desktop running Windows 10 build 19045, Python 3.12.14 and SQLite 3.53.1 processed the sample in **0.222 s** with a fresh database. Five consecutive repeats took 0.141, 0.141, 0.130, 0.136 and 0.136 seconds. The median repeat was **0.136 s**. All six runs left one snapshot and 1,000 result rows.

The CLI uses `time.perf_counter()` around input reading, the local HTTP server and requests, comparison, SQLite work and publication. It excludes interpreter startup and browser rendering. These measurements cover a local test service. A remote store's network latency would affect timing.

## Tests

```sh
python -m unittest discover -s tests -v
```

The 13 Python tests cover a tiny two-page import, invalid input, price review thresholds, duplicate quarantine, interrupted imports, deterministic reruns and the checked-in 1,000-row demo. To check the offline interface, install the optional browser test dependency with Node.js 20 or later.

```sh
npm ci
npm test
```

The five browser tests use installed Edge on Windows or Chrome elsewhere. Set `BROWSER_CHANNEL` to change browsers. They exercise downloads, keyboard search, pagination, filtering, source links, dialogs and layout between 320 and 1,440 pixels. Tested on Edge 159.0.4402.72.

[Asset credits](portfolio/artwork.md)
