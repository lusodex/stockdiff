# Stockdiff · Daily inventory checks

**A self-directed Python automation project for Summit Cycles, a fictional online bike shop.**

[Try the report](../index.html) · [Watch the 38-second demo](stockdiff-walkthrough.mp4) · [Read the captions](stockdiff-walkthrough.vtt)

![Five products in the Stockdiff report, including a brake pad that sold out](cover.png)

## The shop's problem

The supplier sends a fresh price and stock list every morning. One product can disappear from stock while another appears twice at different prices. The owner needs a short list of safe updates and enough evidence to ask the supplier about mistakes.

## What I built

I wrote a Python importer that reads the supplier CSV and fetches 987 products from a paginated local store API. It matches product codes as text, compares prices in cents and records each distinct pair of inputs in SQLite. The shop can review the results in a browser without installing anything. Only the report and local database change.

The sample has **1,000 supplier rows**. Stockdiff sets aside 940 unchanged rows and splits the rest into [35 changes](../exports/changes.csv), [10 new products](../exports/new.csv) and [15 rows for review](../exports/errors.csv).

### Find what sold out

Choose **Sold out** to narrow the report to six products. The first item is a set of disc brake pads. The store carries 18 units of SKU `0007`. The supplier now lists zero.

![Six sold-out items with the store and supplier quantities](sold-out.png)

### Resolve a conflicting price

Choose **Flagged** and open **Sport Saddle**. The [supplier file](../sample/supplier.csv) lists SKU `0042` at $59.99 on line 6 and $64.99 on line 18. Stockdiff keeps both rows out of the changes file. The reviewer can jump to either source line or send the supplier the relevant lines from the errors file.

![Both conflicting prices and direct links to the original CSV lines](conflict.png)

## How I checked it

I interrupted the second API page and verified the previous report and database were unchanged. Repeating the import produced identical HTML and CSV files and kept one snapshot. On an AMD Phenom II X4 965 running Windows 10, the median of five local repeat runs was **0.136 seconds**. The [measurement notes](../README.md#measured-run) describe exactly what was timed.

## Portfolio listing

**Stockdiff – Inventory reports with Python**

Python · Automation · REST API integration · SQLite · Data cleaning

I built a daily stock check for a fictional online bike shop. A Python script compares a supplier CSV with the store's sample API. Try the report to find six sold-out products, investigate conflicting prices and download clean changes, new items and errors separately. The demo works offline and never writes to a store.

[Cover 1000 × 750](cover.png) · [Wide cover 1280 × 769](cover-wide.png) · [Desktop report](report.png) · [Phone view](mobile.png) · [Artwork notes](artwork.md)
