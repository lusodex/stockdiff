const { test, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright-core");

const root = resolve(__dirname, "..");
let browser, page, errors;
const select = s => page.locator(s);
const click = s => select(s).click();
const content = s => select(s).textContent();
const visible = s => select(s).waitFor({state:"visible"});
const first = "tbody tr:first-child ";
const product = first + "button";

before(async () => {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : "chrome")
  });
});
after(async () => browser?.close());
beforeEach(async () => {
  errors = [];
  page = await browser.newPage({offline: true, viewport: {width: 1280, height: 800}});
  page.setDefaultTimeout(4000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(pathToFileURL(resolve(root, "index.html")).href);
  await visible(product);
  await page.evaluate(() => document.fonts.ready);
});
afterEach(async () => {
  await page.close();
  assert.deepEqual(errors, []);
});

test("report loads offline, filters sold-out products and shows both quantities", async () => {
  assert.deepEqual(await select(".metrics strong").allTextContents(), ["1,000", "35", "10", "15", "940"]);
  await click('[data-action="sold"]');
  assert.equal(await select("tbody tr").count(), 6);
  assert.equal(await content(first + ".sku"), "0007");
  assert.match(await content(first + ".stock"), /18 to\s+0/);
  await click(product);
  assert.match(await content("dialog"), /Disc Brake Pads/);
  assert.match(await content("dialog"), /0007,Disc Brake Pads,0,24.50/);
  await page.keyboard.press("Escape");
  assert.equal(await select("dialog").isVisible(), false);
  await click(".metrics .all");
  assert.match(await content("#range"), /of 1,000/);
});

test("both duplicate prices lead to their physical CSV lines and back to the filter", async () => {
  await click(".metrics .flagged");
  assert.match(await content("#range"), /of 15/);
  await click(product);
  assert.match(await content("dialog"), /Excluded from updates/);
  assert.deepEqual(await select("dialog code").allTextContents(),
    ["0042,Sport Saddle,12,59.99", "0042,Sport Saddle,12,64.99"]);
  await click('[data-jump="18"]');
  await visible(".highlight");
  assert.equal(await select("#applied").isVisible(), false);
  assert.equal(await content(".highlight .price"), "64.99");
  assert.match(await content(".highlight .status"), /line 6/);
  await click('nav a[href="#report"]');
  await visible(".metrics");
  assert.match(await content("#range"), /of 15/);
  await click(first + "a");
  await visible(".highlight");
  assert.equal(await content(".highlight .price"), "59.99");
});

test("keyboard search, empty results, sorting, paging and price filter", async () => {
  await page.keyboard.press("/");
  await page.keyboard.type("0007");
  assert.equal(await select("tbody tr").count(), 1);
  await select("#query").fill("absent product");
  await visible("#empty");
  await click("#empty button");
  await click("th.line button");
  await click("th.line button");
  assert.equal(await content(first + ".line"), "Line 1001");
  await click('[aria-label="Next page"]');
  assert.equal(await content(first + ".line"), "Line 991");
  await click("#filter");
  await click('[data-change="down"]');
  assert.ok(await select("tbody tr").count());
  assert.equal(await select("tbody .price .delta").count(), await select("tbody tr").count());
  await click("#applied button");
  assert.match(await content("#range"), /of 1,000/);
});

async function download(selector) {
  const [file] = await Promise.all([page.waitForEvent("download"), click(selector)]);
  assert.equal(await file.failure(), null);
  return readFileSync(await file.path());
}

test("all three exports and both sources download from local disk", async () => {
  for (const file of ["changes.csv", "new.csv", "errors.csv"]) {
    await click("#download");
    const bytes = await download('#exports a[href="exports/' + file + '"]');
    assert.deepEqual(bytes, readFileSync(resolve(root, "exports", file)));
  }
  await click('nav a[href="#supplier"]');
  await visible("#file-tabs");
  assert.deepEqual(await download("#download"), readFileSync(resolve(root,"sample/supplier.csv")));
  await click('#file-tabs a[href="#catalog"]');
  await visible("body[data-view=catalog]");
  assert.deepEqual(JSON.parse(await download("#download")), JSON.parse(readFileSync(resolve(root,"sample/catalog.json"))));
  await select("#query").fill("0007");
  assert.equal(await content(first + ".stock"), "18");
});

test("narrow screens keep report, drawers, filters, and sources within bounds", async () => {
  async function fits() {
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > innerWidth ||
      [...document.querySelectorAll("dialog[open], tr, .pop:not([hidden]), .metrics button")].some(el =>
        el.getBoundingClientRect().right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
    );
    assert.equal(overflow, false, JSON.stringify(page.viewportSize()));
  }
  for (const width of [320, 360, 390, 600, 768, 820, 1024, 1440]) {
    await page.setViewportSize({width, height: 800});
    await fits();
  }
  await page.setViewportSize({width: 360, height: 780});
  await click("#filter");
  await fits();
  await click('#filters [data-status="flagged"]');
  await click(product);
  await fits();
  await click('[data-jump="6"]');
  await visible(".highlight");
  await fits();
  await click('[data-action="details"]');
  await fits();
});
