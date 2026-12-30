"""Build the two fictional inputs. No randomness, network access or date arithmetic."""
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

# SKU, product, store units, store cents, supplier units, supplier cents.
# None on the store side means this product is new to the shop.
FEATURED = [
    ("0007", "Disc Brake Pads", 18, 2450, 0, 2450),
    ("0142", "Trail Tire 29 × 2.4", 32, 6499, 32, 5999),
    ("0285", "11-Speed Cassette", 8, 8990, 24, 8990),
    ("0519", "Alloy Flat Pedals", None, None, 16, 4995),
    ("0042", "Sport Saddle", 12, 5499, 12, 5999),
    ("0108", "12-Speed Chain", 24, 3499, 15, 3899),
    ("0364", "Summit Trail Helmet", 0, 9500, 9, 9500),
    ("0612", "Disc Rotor 160 mm", 14, 3299, 14, 3299),
    ("0076", "Lock-On Grips", 22, 1800, 0, 1800),
    ("0230", "Rear Derailleur", 16, 12450, 16, 12950),
    ("0842", "Pocket Mini Pump", 5, 2500, -3, 2500),
    ("1043", "Canvas Saddle Bag", None, None, 20, 4100),
    ("0330", "Compact Drop Bars", 13, 6495, 10, 6495),
    ("0736", "Flow Bottle 650 ml", 18, 1299, 18, None),
    ("0011", "LED Rear Light", 9, 1995, 0, 1995),
    ("0490", "Trail Crankset", 3, 14700, 3, 14700),
    ("0042", "Sport Saddle", 12, 5499, 12, 6499),
]

# Each family has four variants for each of sixteen model lines.
FAMILIES = [
    ("Brake Pads", "Resin|Metallic|Ceramic|Organic", 1250),
    ("Tire", "700 × 25|700 × 28|27.5 × 2.3|29 × 2.2", 3899),
    ("Cassette", "9-Speed|10-Speed|11-Speed|12-Speed", 4350),
    ("Flat Pedals", "S|M|L|XL", 3795),
    ("Saddle", "135 mm|143 mm|150 mm|155 mm", 4500),
    ("Chain", "8-Speed|9-Speed|10-Speed|11-Speed", 1800),
    ("Helmet", "S|M|L|XL", 7999),
    ("Disc Rotor", "140 mm|160 mm|180 mm|203 mm", 2650),
    ("Grips", "90 mm|110 mm|125 mm|130 mm", 1599),
    ("Derailleur", "9-Speed|10-Speed|11-Speed|12-Speed", 8500),
    ("Mini Pump", "XS|S|M|L", 2399),
    ("Saddle Bag", "0.4 L|0.7 L|1 L|1.5 L", 2800),
    ("Drop Bars", "38 cm|40 cm|42 cm|44 cm", 4200),
    ("Bottle", "500 ml|600 ml|750 ml|900 ml", 850),
    ("Rear Light", "30 lm|50 lm|80 lm|100 lm", 1899),
    ("Crankset", "165 mm|170 mm|172.5 mm|175 mm", 10900),
]
MODELS = "Ridge Drift Summit Peak Coast Pace Scout Range Pine Terra Cove Axis Mesa Dune Alto Slate".split()


def products():
    yield from FEATURED
    for i in range(981):
        family, variants, base = FAMILIES[i % 16]
        model = MODELS[i // 64]
        name = f"{model} {family} {variants.split('|')[i // 16 % 4]}"
        sku = f"{1200 + (i * 1237) % 8501:04d}"
        units = 1 + i * 17 % 73
        price = base + (i * 7 % 31) * 100
        stock, cents = units, price
        if i in (6, 49):
            yield sku, name, units, price, stock, cents + 1000
        elif i in (4, 22, 35, 58):
            stock = -(i % 5 + 1)
        elif i in (8, 32, 55):
            cents = None
        elif i in (3, 14, 19, 25, 31, 40, 45, 57):
            units = price = None
        elif i in (5, 11, 23):
            stock = 0
        elif i < 37:
            if i % 3:
                stock += 8 if i % 2 or units == 1 else -1
            else:
                cents += 300 if i % 2 else -200
        yield sku, name, units, price, stock, cents


def generate():
    catalog = {}
    with (HERE / "supplier.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(("Product Code", "ITEM_NAME", "Qty Available", "Unit Price (USD)"))
        for sku, name, units, price, stock, cents in products():
            if units is not None:
                catalog[sku] = dict(sku=sku, name=name, stock=units, price=price)
            writer.writerow((sku, name, stock, "" if cents is None else f"{cents//100}.{cents%100:02}"))
    snapshot = dict(as_of="2026-12-21", items=sorted(catalog.values(), key=lambda p: p["sku"]))
    (HERE / "catalog.json").write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )


if __name__ == "__main__":
    generate()
