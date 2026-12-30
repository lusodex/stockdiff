"""A loopback-only, read-only store and the HTTP client used by the importer."""
from contextlib import contextmanager
from datetime import date
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from math import ceil
from threading import Thread
from urllib.parse import parse_qs, urlsplit
from urllib.request import ProxyHandler, build_opener

from inventory import MAX_VALUE


@contextmanager
def local_api(fixture, page_size=100, fail_page=None):
    items = fixture["items"]
    if not isinstance(items, list) or page_size < 1:
        raise ValueError("Expected a list of catalog items and positive page size")
    as_of = fixture["as_of"]
    pages = max(1, ceil(len(items) / page_size))

    class CatalogHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlsplit(self.path)
            try:
                page = int(parse_qs(url.query)["page"][0])
            except (KeyError, ValueError):
                return self.send_error(400)
            if url.path != "/products" or not 1 <= page <= pages:
                return self.send_error(404)
            if page == fail_page:
                return self.send_error(503, "Simulated outage")
            start = (page - 1) * page_size
            body = json.dumps(dict(
                page=page, pages=pages, total=len(items), as_of=as_of,
                items=items[start:start + page_size],
            )).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), CatalogHandler) as api:
        worker = Thread(target=api.serve_forever, args=(0.01,), daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{api.server_port}/products"
        finally:
            api.shutdown()
            worker.join()


def fetch_catalog(endpoint):
    client = build_opener(ProxyHandler({}))
    records = {}
    page = 1
    while True:
        try:
            with client.open(f"{endpoint}?page={page}", timeout=5) as response:
                batch = json.load(response)
        except OSError as exc:
            raise ValueError(f"Catalog page {page} unavailable ({exc})") from exc
        if page == 1:
            pages, total, as_of = batch["pages"], batch["total"], batch["as_of"]
            if (type(total) is not int or type(pages) is not int or total < 0
                    or not 1 <= pages <= max(1, total) or (not total and pages != 1)):
                raise ValueError("Invalid catalog size")
            if date.fromisoformat(as_of).isoformat() != as_of:
                raise ValueError("Catalog date must be YYYY-MM-DD")
        if (batch["page"], batch["pages"], batch["total"], batch["as_of"]) != (page, pages, total, as_of):
            raise ValueError(f"Inconsistent catalog metadata on page {page}")
        if not isinstance(batch["items"], list) or (total and not batch["items"]):
            raise ValueError(f"Missing products on page {page}")
        for item in batch["items"]:
            sku = item["sku"]
            if not all(isinstance(item[k], str) and item[k].strip() for k in ("sku", "name")):
                raise ValueError(f"Invalid product on page {page}. SKUs must be strings.")
            if sku != sku.strip() or sku in records:
                raise ValueError(f"Invalid or duplicate catalog SKU {sku!r}")
            if not all(type(item[k]) is int and 0 <= item[k] <= MAX_VALUE for k in ("stock", "price")):
                raise ValueError(f"Invalid catalog stock or price for {sku}")
            records[sku] = item
        if page == pages:
            break
        page += 1
    if len(records) != total:
        raise ValueError(f"Incomplete catalog, received {len(records)} of {total} products")
    return dict(as_of=as_of, items=[records[sku] for sku in sorted(records)])
