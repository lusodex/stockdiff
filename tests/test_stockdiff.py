"""End-to-end checks use a real loopback API, temporary SQLite and real files."""
import csv
from io import StringIO
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from inventory import compare
from stockdiff import ROOT, SAMPLE, exports, run

STORE = {"as_of": "2026-12-21", "items": [
    dict(sku="0007", name="Pads", price=1299, stock=18),
    dict(sku="7", name="Pump", price=5630, stock=6),
    dict(sku="0021", name="Grip", price=950, stock=0),
]}
TINY = b"""SKU,Name,Stock,Price
0007,Pads,0,12.99
7,Pump,6,56.30
0042,Saddle,9,32.00
0021,Grip,0,9.5
7,Pump,6,53.00
"""


def csv_rows(data):
    return list(csv.DictReader(StringIO(data.decode("utf-8"))))


class ReconciliationTests(unittest.TestCase):
    def test_supplier_price_flags_reach_only_the_errors_export(self):
        catalog = {"items": [dict(sku="A", name="Pads", stock=4, price=2000)]}
        for sku, price, reason in (("A", "0.00", "Zero price"),
                                   ("B", "0", "Zero price"),
                                   ("A", "2000.00", "Price increase"),
                                   ("A", "0.20", "Price decrease")):
            with self.subTest(sku=sku, price=price):
                source = f"SKU,Name,Stock,Price\n\n{sku},Pads,4,{price}\n"
                report = compare(source.encode(), catalog)
                self.assertEqual(report["rows"][0]["status"], "flagged")
                files = dict(exports(report))
                self.assertEqual(csv_rows(files["changes.csv"]), [])
                self.assertEqual(csv_rows(files["new.csv"]), [])
                [error] = csv_rows(files["errors.csv"])
                self.assertEqual((error["source_line"], error["price_received"]), ("3", price))
                self.assertIn(reason, error["reason"])

    def test_price_review_boundaries_and_zero_catalog_price(self):
        for cents, price, status in ((2000, "9.99", "flagged"),
                                     (2000, "10.00", "flagged"),
                                     (2000, "10.01", "changed"),
                                     (2000, "39.99", "changed"),
                                     (2000, "40.00", "flagged"),
                                     (2000, "40.01", "flagged"),
                                     (0, "0.00", "flagged"),
                                     (0, "1.00", "changed")):
            with self.subTest(cents=cents, price=price):
                catalog = {"items": [dict(sku="A", name="Pads", stock=4, price=cents)]}
                source = f"SKU,Name,Stock,Price\nA,Pads,0,{price}\n"
                [row] = compare(source.encode(), catalog)["rows"]
                self.assertEqual(row["status"], status)
                self.assertEqual(bool(row.get("soldOut")), status == "changed")

    def test_string_skus_and_both_sides_of_conflict(self):
        report = compare(TINY, STORE)
        rows = report["rows"]
        self.assertEqual([r["status"] for r in rows],
                         ["changed", "flagged", "new", "unchanged", "flagged"])
        files = dict(exports(report))
        changes = csv_rows(files["changes.csv"])
        self.assertEqual(len(changes), 1)
        self.assertEqual(changes[0], dict(source_line="2", sku="0007", name="Pads", old_name="Pads",
                                          old_stock="18", new_stock="0", old_price="12.99",
                                          new_price="12.99", sold_out="yes"))
        self.assertEqual([r["reason"] for r in csv_rows(files["errors.csv"])],
                         ["Conflicting duplicate on line 6", "Conflicting duplicate on line 3"])
        self.assertEqual(csv_rows(files["new.csv"])[0]["sku"], "0042")

    def test_normalization_and_physical_line_numbers(self):
        report = compare(('\ufeffUnit Price (USD), PRODuct_Code,Quantity,Item NAME\r\n'
                          '1.2,0008,22,"Front,\r\nwheel"\r\n\r\n,0009,1,Tube\r\n').encode(), STORE)
        first, last = report["rows"]
        self.assertEqual((first["sku"], first["name"], first["price"]), ("0008", "Front,\r\nwheel", 120))
        self.assertEqual((last["line"], last["issues"]), (5, ["Missing price"]))

    def test_invalid_numbers_duplicates_and_formula_cells(self):
        report = compare(b"""SKU,Name,Stock,Price
a,Link,2.0,3
b,Caps,3,1.005
c,Chain,4,-1
d,Cage,-3,
e,Helm,0,0
e,Helm,0,0
,No code,0,1
f,=6+3,1,9
g,Wrap,4
h,Axle,5,NaN
""", STORE)
        rows = report["rows"]
        self.assertEqual([r["status"] for r in rows].count("flagged"), 9)
        self.assertEqual(rows[3]["issues"], ["Negative quantity", "Missing price"])
        self.assertEqual(rows[4]["issues"], ["Duplicate SKU on line 7"])
        self.assertIn("Wrong column count", rows[8]["issues"])
        self.assertEqual(csv_rows(dict(exports(report))["new.csv"])[0]["name"], "'=6+3")

    def test_reject_missing_ambiguous_and_empty_headers(self):
        for csv_data in (b"SKU,Name,Price\n", b"SKU,Name,Price,Stock,Quantity\n", b"",
                         b"SKU,Name,Price,Stock\n"):
            with self.subTest(csv_data=csv_data), self.assertRaises(ValueError):
                compare(csv_data, STORE)


class ImportTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.supplier = self.folder / "supplier.csv"
        self.supplier.write_bytes(TINY)
        self.fixture = self.folder / "catalog.json"
        self.fixture.write_text(json.dumps(STORE), encoding="utf-8")
        self.db = self.folder / "runs.sqlite3"
        self.out = self.folder / "published"

    def execute(self, **opts):
        return run(self.supplier, self.fixture, self.out, self.db, page_size=2, **opts)

    def files(self):
        return {p.relative_to(self.out): p.read_bytes() for p in self.out.rglob("*") if p.is_file()}

    def query(self, sql):
        db = sqlite3.connect(self.db)
        self.addCleanup(db.close)
        return db.execute(sql).fetchall()

    def test_repeat_import_is_byte_identical_and_retains_one_complete_snapshot(self):
        original, saved = self.execute()
        files = self.files()
        again, inserted = self.execute()
        self.assertTrue(saved)
        self.assertFalse(inserted)
        self.assertEqual(original, again)
        self.assertEqual(files, self.files())
        [(csv_data, catalog)] = self.query("SELECT supplier_csv, catalog_json FROM snapshots")
        self.assertEqual(csv_data, TINY)
        self.assertEqual(json.loads(catalog)["items"], sorted(STORE["items"], key=lambda p: p["sku"]))
        self.assertEqual(self.query("SELECT COUNT(*) FROM results"), [(5,)])
        self.assertEqual(self.query("SELECT sku FROM results WHERE line=2"), [("0007",)])

    def test_reused_snapshot_refreshes_legacy_price_classification(self):
        self.supplier.write_bytes(b"SKU,Name,Stock,Price\n0007,Pads,18,0.00\n")
        self.execute()
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE results SET status='changed', issues=''")
        db.close()
        report, inserted = self.execute()
        self.assertFalse(inserted)
        self.assertEqual(self.query("SELECT status, issues FROM results"), [("flagged", "Zero price")])
        self.assertEqual(report["rows"][0]["status"], "flagged")

    def test_new_source_or_catalog_produces_new_snapshot(self):
        self.execute()
        self.supplier.write_bytes(TINY.replace(b"0,12.99", b"1,12.99"))
        self.execute()
        self.fixture.write_text(json.dumps(STORE).replace('"stock": 18', '"stock": 11'), encoding="utf-8")
        self.execute()
        self.assertEqual(self.query("SELECT COUNT(*) FROM snapshots"), [(3,)])
        self.assertEqual(self.query("SELECT COUNT(*) FROM results"), [(15,)])

    def test_http_503_on_second_page_does_not_touch_previous_output_or_db(self):
        self.execute()
        files = self.files()
        self.supplier.write_bytes(TINY.replace(b"Pads", b"New pads"))
        with self.assertRaisesRegex(ValueError, "page 2.*503"):
            self.execute(fail_page=2)
        self.assertEqual(files, self.files())
        self.assertEqual(self.query("SELECT supplier_csv FROM snapshots"), [(TINY,)])
        self.assertTrue(self.execute()[1])

    def test_bad_or_duplicate_catalog_entries_abort_publication(self):
        for item in (STORE["items"][0], dict(STORE["items"][0], sku=7),
                     dict(STORE["items"][0], sku="1234", price=1.3)):
            fixture = dict(STORE, items=[*STORE["items"], item])
            self.fixture.write_text(json.dumps(fixture), encoding="utf-8")
            with self.assertRaises(ValueError):
                self.execute()
            self.assertFalse(self.out.exists())
            self.assertFalse(self.db.exists())

    def test_supplier_values_cannot_end_the_embedded_json_block(self):
        self.supplier.write_bytes(TINY.replace(b"Saddle", b"</script><img src=x>"))
        self.execute()
        html = (self.out / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("</script><img", html)
        self.assertIn(r"\u003c/script>", html)

    def test_portfolio_report_and_downloads_are_current(self):
        report, _ = run(SAMPLE / "supplier.csv", SAMPLE / "catalog.json", self.out, self.db)
        self.assertEqual(len(report["rows"]), 1000)
        self.assertEqual(len(report["catalog"]["items"]), 987)
        self.assertEqual(self.query("SELECT status, COUNT(*) FROM results GROUP BY status ORDER BY status"),
                         [("changed", 35), ("flagged", 15), ("new", 10), ("unchanged", 940)])
        files = self.files()
        for relative_path, body in files.items():
            self.assertTrue(body == (ROOT / relative_path).read_bytes(), f"Stale file {relative_path}")
        changes, new, errors = [csv_rows(files[Path("exports") / (name + ".csv")])
                                for name in ("changes", "new", "errors")]
        self.assertEqual((len(changes), len(new), len(errors)), (35, 10, 15))
        self.assertEqual(sum(r["sold_out"] == "yes" for r in changes), 6)
        self.assertEqual(len({e["sku"] for e in errors if "duplicate" in e["reason"]}), 3)
        self.assertEqual(sum(e["reason"] == "Negative quantity" for e in errors), 5)
        self.assertEqual(sum(e["reason"] == "Missing price" for e in errors), 4)
        self.assertFalse({e["sku"] for e in errors} & {r["sku"] for r in changes + new})


if __name__ == "__main__":
    unittest.main()
