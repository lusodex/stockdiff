"""Run a complete, read-only inventory comparison and publish an offline report."""
import argparse
from collections import Counter
from contextlib import closing
import csv
import hashlib
from http.client import HTTPException
from io import StringIO
import json
from pathlib import Path
import re
import shutil
import sqlite3
from time import perf_counter
from uuid import uuid4

from catalog import fetch_catalog, local_api
from inventory import compare

ROOT = Path(__file__).resolve().parent
SAMPLE = ROOT / "sample"
SCHEMA = """
CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY, created_utc TEXT DEFAULT CURRENT_TIMESTAMP,
    supplier_csv BLOB NOT NULL, catalog_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
    snapshot_id TEXT REFERENCES snapshots(id), line INTEGER, sku TEXT NOT NULL,
    status TEXT NOT NULL, issues TEXT NOT NULL, stock INTEGER, price_cents INTEGER,
    PRIMARY KEY (snapshot_id, line)
);
CREATE INDEX IF NOT EXISTS product_history ON results(sku);
"""


def canonical(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def save_snapshot(path, report, source):
    path.parent.mkdir(exist_ok=True, parents=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript(SCHEMA)
        key = report["id"]
        inserted = db.execute(
            """INSERT INTO snapshots(id, supplier_csv, catalog_json)
               VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING""",
            (key, source, canonical(report["catalog"])),
        ).rowcount
        # Identical inputs can have different classifications after a rule change.
        db.executemany(
            """INSERT INTO results VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(snapshot_id, line) DO UPDATE SET
                   status = excluded.status, issues = excluded.issues
               WHERE results.status IS NOT excluded.status OR results.issues IS NOT excluded.issues""",
            ((key, r["line"], r["sku"], r["status"], " | ".join(r["issues"]),
              r["stock"], r["price"]) for r in report["rows"]),
        )
        return bool(inserted)


def dollars(cents):
    return f"{cents // 100}.{cents % 100:02}"


def spreadsheet_text(value):
    # Prevent supplier text from being interpreted as a spreadsheet formula.
    if isinstance(value, str) and value.lstrip().startswith(("=", "-", "+", "@")):
        return "'" + value
    return value


def exports(report):
    store = {p["sku"]: p for p in report["catalog"]["items"]}
    files = {
        "changed": ("changes.csv", ["old_name", "old_stock", "new_stock", "old_price", "new_price", "sold_out"]),
        "new": ("new.csv", ["stock", "price"]),
        "flagged": ("errors.csv", ["quantity_received", "price_received", "reason"]),
    }
    for status, (filename, columns) in files.items():
        stream = StringIO(newline="")
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(["source_line", "sku", "name", *columns])
        for row in report["rows"]:
            if row["status"] != status:
                continue
            if status == "changed":
                old = store[row["sku"]]
                values = [old["name"], old["stock"], row["stock"], dollars(old["price"]),
                          dollars(row["price"]), "yes" if row.get("soldOut") else "no"]
            elif status == "new":
                values = [row["stock"], dollars(row["price"])]
            else:
                raw = row["raw"]
                values = [raw[i] if i < len(raw) else ""
                          for i in (report["indices"]["stock"], report["indices"]["price"])]
                if re.fullmatch(r"-[0-9]{1,12}", values[0]):
                    values[0] = int(values[0])
                values.append(" | ".join(row["issues"]))
            writer.writerow(map(spreadsheet_text, [row["line"], row["sku"], row["name"], *values]))
        yield filename, stream.getvalue().encode("utf-8")


def publish(out, report):
    template = (ROOT / "templates" / "report.html").read_text(encoding="utf-8")
    # The JSON script is inert. Escape '<' even in raw supplier text to prevent end tags.
    data = canonical(report).replace("<", r"\u003c")
    page = template.replace("{{REPORT}}", data).encode("utf-8")
    out.mkdir(parents=True, exist_ok=True)
    # Windows preserves a moved file's permissions. Inherit the report folder's
    # access rules instead of the owner-only rules of a private temp directory.
    stage = out / f".stockdiff-{uuid4().hex}"
    stage.mkdir()
    try:
        (stage / "index.html").write_bytes(page)
        (stage / "exports").mkdir()
        for filename, body in exports(report):
            (stage / "exports" / filename).write_bytes(body)
        if out.resolve() != ROOT:
            shutil.copytree(ROOT / "assets", stage / "assets")
        # Finish every read and render before replacing files. Publish the HTML last.
        for directory in ("assets", "exports"):
            (out / directory).mkdir(exist_ok=True)
            for path in (stage / directory).glob("*"):
                path.replace(out / directory / path.name)
        (stage / "index.html").replace(out / "index.html")
    finally:
        shutil.rmtree(stage)


def run(supplier, fixture, out, database, *, page_size=100, fail_page=None):
    source = supplier.read_bytes()
    with local_api(json.loads(fixture.read_bytes()), page_size, fail_page) as endpoint:
        catalog = fetch_catalog(endpoint)
    report = compare(source, catalog)
    fingerprint = hashlib.sha256(source).digest() + canonical(catalog).encode("utf-8")
    report.update(id=hashlib.sha256(fingerprint).hexdigest(), source=source.decode("utf-8"),
                  filename=supplier.name, sample=supplier.resolve() == SAMPLE / "supplier.csv"
                  and fixture.resolve() == SAMPLE / "catalog.json")
    inserted = save_snapshot(database, report, source)
    publish(out, report)
    return report, inserted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("supplier", nargs="?", type=Path, default=SAMPLE / "supplier.csv")
    parser.add_argument("--catalog", type=Path, default=SAMPLE / "catalog.json", help="local API fixture")
    parser.add_argument("--output", type=Path, default=ROOT / "output", help="offline report directory")
    parser.add_argument("--database", type=Path, default=ROOT / "stockdiff.sqlite3")
    parser.add_argument("--page-size", type=int, default=100)
    parser.add_argument("--fail-page", type=int, help="simulate an unavailable API page")
    args = parser.parse_args()
    started = perf_counter()
    try:
        report, inserted = run(args.supplier, args.catalog, args.output, args.database,
                               page_size=args.page_size, fail_page=args.fail_page)
    except (OSError, HTTPException, ValueError, KeyError, TypeError, sqlite3.Error, csv.Error) as exc:
        parser.exit(1, f"Stockdiff could not complete the comparison. {exc}\n")
    elapsed = perf_counter() - started
    counts = Counter(r["status"] for r in report["rows"])
    print(f"{len(report['rows']):,} rows | " + " | ".join(
        f"{counts[s]} {s}" for s in ("unchanged", "changed", "new", "flagged")
    ))
    print(f"Snapshot {report['id'][:12]} {'saved' if inserted else 'reused'} in {elapsed:.3f} s")
    print(args.output.resolve() / "index.html")


if __name__ == "__main__":
    main()
