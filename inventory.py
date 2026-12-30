"""Supplier validation and SKU reconciliation. Money is always integer cents."""
from collections import defaultdict
import csv
from io import StringIO
import re


COLUMNS = {
    "sku": {"sku", "productcode", "itemcode", "productsku"},
    "name": {"name", "product", "itemname", "productname", "description"},
    "stock": {"stock", "qty", "quantity", "qtyavailable", "onhand", "units", "stockquantity"},
    "price": {"price", "unitprice", "priceusd", "unitpriceusd"},
}
MAX_VALUE = 999_999_999_999
PRICE_REVIEW_FACTOR = 2


def column_indices(header):
    keys = [re.sub("[^a-z0-9]", "", label.casefold()) for label in header]
    indices = {}
    for field, aliases in COLUMNS.items():
        matches = [i for i, key in enumerate(keys) if key in aliases]
        if len(matches) != 1:
            raise ValueError(f"Expected one {field} column, found {len(matches)}")
        indices[field] = matches[0]
    return indices


def parse_number(text, field, issues):
    if not text:
        issues.append(f"Missing {field}")
        return None
    pattern = r"(-?)([0-9]+)(?:\.([0-9]{1,2}))?" if field == "price" else r"(-?)([0-9]+)"
    match = re.fullmatch(pattern, text)
    if not match or len(match[2]) > 12:
        issues.append(f"Invalid {field}")
        return None
    value = int(match[2])
    if field == "price":
        value = value * 100 + int((match[3] or "").ljust(2, "0"))
    if value > MAX_VALUE:
        issues.append(f"Invalid {field}")
        return None
    if match[1]:
        issues.append(f"Negative {field}")
        return -value
    return value


def read_supplier(source: bytes):
    reader = csv.reader(StringIO(source.decode("utf-8-sig"), newline=""), strict=True)
    header = next(reader, [])
    indices = column_indices(header)
    rows = []
    by_sku = defaultdict(list)
    while True:
        # line_num counts physical lines, including quoted newlines and empty records.
        line = reader.line_num + 1
        raw = next(reader, None)
        if raw is None:
            break
        if not raw:
            continue
        issues = []
        if len(raw) != len(header):
            issues.append("Wrong column count")
        fields = {key: raw[i].strip() if i < len(raw) else "" for key, i in indices.items()}
        for key in ("sku", "name"):
            if not fields[key]:
                issues.append("Missing " + ("SKU" if key == "sku" else "product name"))
        row = dict(line=line, raw=raw, sku=fields["sku"], name=fields["name"], issues=issues,
                   stock=parse_number(fields["stock"], "quantity", issues),
                   price=parse_number(fields["price"], "price", issues))
        rows.append(row)
        if row["sku"]:
            by_sku[row["sku"]].append(row)
    if not rows:
        raise ValueError("Supplier CSV has no product rows")

    # Inspect the entire file before releasing even the first occurrence of a SKU.
    for group in by_sku.values():
        if len(group) < 2:
            continue
        differs = any(row["raw"] != group[0]["raw"] for row in group[1:])
        reason = "Conflicting duplicate" if differs else "Duplicate SKU"
        for row in group:
            other = group[0] if row is not group[0] else group[1]
            row["issues"].insert(0, f"{reason} on line {other['line']}")
            row["related"] = other["line"]
    return header, indices, rows


def compare(source, catalog):
    header, indices, rows = read_supplier(source)
    store = {item["sku"]: item for item in catalog["items"]}
    for row in rows:
        old = store.get(row["sku"])
        if not row["issues"]:
            price = row["price"]
            if price == 0:
                row["issues"].append("Zero price")
            elif old and old["price"] > 0:
                if price >= old["price"] * PRICE_REVIEW_FACTOR:
                    row["issues"].append("Price increase to at least twice the catalog price")
                elif price * PRICE_REVIEW_FACTOR <= old["price"]:
                    row["issues"].append("Price decrease to half the catalog price or less")

        if row["issues"]:
            row["status"] = "flagged"
        elif old is None:
            row["status"] = "new"
        elif any(row[key] != old[key] for key in ("name", "stock", "price")):
            row["status"] = "changed"
            if old["stock"] > 0 and row["stock"] == 0:
                row["soldOut"] = True
        else:
            row["status"] = "unchanged"
    return dict(header=header, indices=indices, rows=rows, catalog=catalog)
