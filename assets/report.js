'use strict';

const $ = selector => document.querySelector(selector);
const data = JSON.parse($('#snapshot').textContent);
const { catalog, rows, indices } = data;
const store = new Map(catalog.items.map(p => [p.sku, p]));
const byLine = new Map(rows.map(row => [row.line, row]));
const fmt = n => n.toLocaleString('en-US');
const money = n => n == null ? '—' : '$' + (n / 100).toFixed(2);
const text = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[ch]);
const day = new Date(catalog.as_of + 'T00:00:00Z').toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const dialog = $('dialog');
const search = $('#query');
const pageSize = 10;
const statuses = {
  all: ['Total rows', 'rows'],
  changed: ['Changed', 'compare'],
  new: ['New items', 'plus'],
  flagged: ['Flagged', 'flag'],
  unchanged: ['Unchanged', 'equal'],
};
const changes = {
  sold: 'Sold out', restocked: 'Back in stock', stock: 'Stock changed',
  price: 'Price changed', up: 'Price increased', down: 'Price decreased',
};
const counts = {all: rows.length, changed: 0, new: 0, flagged: 0, unchanged: 0};
for (const r of rows) counts[r.status]++;

function changeMatches(row, kind) {
  if (!kind) return true;
  if (row.status !== 'changed') return false;
  const old = store.get(row.sku);
  switch (kind) {
    case 'sold': return row.soldOut;
    case 'restocked': return !old.stock && row.stock > 0;
    case 'stock': return old.stock !== row.stock;
    case 'price': return old.price !== row.price;
    case 'up': return old.price < row.price;
    case 'down': return old.price > row.price;
  }
}

// Each view keeps its own search, filters and position while inspecting source lines.
const initial = () => ({status: 'all', change: '', query: '', sort: '', asc: true, page: 1, line: null});
const views = {report: initial(), supplier: initial(), catalog: initial()};
let view, state;
const isReport = () => view === 'report';
const isSupplier = () => view === 'supplier';

$('#date').innerHTML = icon('calendar') + day;
$('#filename').innerHTML = icon('file') + text(data.filename);
$('#sold-count').textContent = rows.filter(r => r.soldOut).length;
$('#demo-label').textContent = data.sample ? 'Sample data' : 'Local report';

function showView() {
  const [, target, line] = location.hash.match(/^#(report|supplier|catalog)(?:-(\d+))?$/) || [];
  if (location.hash === '#results') {
    $('#results').focus();
    if (view) return;
  }
  view = target || 'report';
  state = views[view];
  if (dialog.open) dialog.close();
  closeMenus();
  if (isSupplier() && line && byLine.has(+line)) {
    const page = Math.floor(rows.indexOf(byLine.get(+line)) / pageSize) + 1;
    Object.assign(state, initial(), {line: +line, page});
  } else if (state.line) {
    Object.assign(state, initial());
  }
  document.body.dataset.view = view;
  const title = isReport() ? 'Inventory report' : 'Source data';
  $('#page-title').textContent = title;
  document.title = title + ' · Stockdiff';
  document.querySelectorAll('nav a, #file-tabs a').forEach(a => {
    const active = a.dataset.view === (isReport() ? 'report' : 'source') || a.hash === '#' + view;
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('.metrics').hidden = !isReport();
  $('.tools').hidden = !isReport();
  $('#file-tabs').hidden = isReport();
  $('.complete').hidden = !isReport();
  $('#download span').textContent = isReport() ? 'Export CSV' : isSupplier() ? 'Download CSV' : 'Download JSON';
  $('#download .i-down').style.display = isReport() ? '' : 'none';
  search.value = state.query;
  render();
  if (state.line) {
    $('.highlight')?.scrollIntoView({block: 'center'});
    $('.highlight button')?.focus({preventScroll: true});
  } else if (location.hash !== '#results') window.scrollTo(0, 0);
}

function controls() {
  for (const key in statuses) {
    const el = $('.metrics .' + key);
    el.setAttribute('aria-pressed', key === state.status && !state.change);
  }
  $('[data-action="sold"]').setAttribute('aria-pressed', state.change === 'sold');
  const options = (items, field) => Object.entries(items).map(([key, label]) => {
    const selected = state[field] === key && (field !== 'status' || !state.change);
    return `<button data-${field}="${key}" aria-pressed="${selected}">
      ${key === 'all' ? 'All rows' : field === 'status' ? label[0] : label} ${selected ? icon('check') : ''}
    </button>`;
  }).join('');
  $('#filters').innerHTML = `<div class="menu-label">Row status</div>${options(statuses, 'status')}
    <div class="menu-label">Change type</div>${options(changes, 'change')}`;
  const label = changes[state.change] || (state.status !== 'all' && statuses[state.status][0]);
  $('#applied').hidden = !label;
  if (label) $('#applied').innerHTML = `<button data-action="clear">${label} ${icon('close')}</button>`;
}

$('.metrics').innerHTML = Object.entries(statuses).map(([key, [label, symbol]]) => `
  <button data-status="${key}" class="${key}">
    <span>${icon(symbol)}${label}</span>
    <strong>${fmt(counts[key])}</strong>
  </button>`).join('');
$('#exports').innerHTML = '<div class="menu-label">Download full CSV files</div>' +
  [['changes', 'changed'], ['new', 'new'], ['errors', 'flagged']].map(([name, key]) =>
    `<a href="exports/${name}.csv" download>${icon('file')}${name}.csv <small>${counts[key]} rows</small></a>`
  ).join('');

const photos = ['brake pads', 'tire', 'cassette', 'pedals', 'saddle', 'chain', 'helmet', 'rotor',
  'grips', 'derailleur', 'pump', 'saddle bag', 'drop bars', 'bottle', 'rear light', 'crankset'];
function photo(name) {
  const family = name.toLowerCase();
  const index = family.includes('saddle bag') ? 11 : photos.findIndex(type => family.includes(type));
  const pos = `${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 100 / 3}%`;
  const image = index >= 0 ? `<span style="background-position:${pos}"></span>` : icon('cube');
  return `<span class="photo" aria-hidden="true">${image}</span>`;
}

function badge(row) {
  const key = row.soldOut ? 'sold' : row.status;
  const labels = {new: 'New', sold: 'Sold out'};
  const label = labels[key] || statuses[key][0];
  return `<span class="badge ${key}">${key === 'flagged' ? icon('flag') : ''}${label}</span>`;
}

const reportColumns = {name: 'Product', sku: 'SKU', status: 'Status', stock: 'Stock', price: 'Price', line: 'Source'};
function tableHead() {
  const cols = isReport() ? reportColumns : isSupplier()
    ? {line: 'Line', sku: 'SKU', name: 'Product', stock: 'Quantity', price: 'Unit price', status: 'Validation'}
    : {sku: 'SKU', name: 'Product', stock: 'Stock', price: 'Price'};
  $('thead').innerHTML = '<tr>' + Object.entries(cols).map(([key, label]) => {
    const sort = state.sort === key ? state.asc ? 'ascending' : 'descending' : 'none';
    return `<th class="${key}" scope="col" aria-sort="${sort}"><button data-sort="${key}">
      ${label} ${icon(sort === 'none' ? 'sort' : sort)}</button></th>`;
  }).join('') + '<th class="end" aria-label="Details"></th></tr>';
}

function comparison(row, key) {
  const prev = store.get(row.sku)?.[key];
  const format = value => key === 'price' ? money(value) : value == null ? '—' : fmt(value);
  const curr = row[key];
  if (row.status === 'flagged') {
    const value = curr == null ? text(row.raw[indices[key]]) || 'Missing' : format(curr);
    return `<span class="${curr == null || curr < 0 ? 'reason' : 'invalid'}">${value}</span>`;
  }
  if (prev === curr || row.status === 'new') return format(curr);
  const color = key === 'stock' ? curr > prev ? 'increase' : 'decrease' : '';
  return `<span class="delta"><span>${format(prev)}</span>${icon('arrow')}<span class="sr"> to </span>
    <strong class="${color}">${format(curr)}</strong></span>`;
}

function tableRow(row) {
  const ref = view === 'catalog' ? `data-sku="${text(row.sku)}"` : `data-line="${row.line}"`;
  const sku = `<td class="sku">${text(row.sku) || '—'}</td>`;
  const name = `<td class="name"><button ${ref}>${photo(row.name)}<span>${text(row.name) || 'Unnamed product'}</span></button></td>`;
  const arrow = `<td class="end">${icon('right')}</td>`;
  if (isReport()) {
    return `<tr>${name}${sku}<td class="status">${badge(row)}</td>
      <td class="stock" data-label="Stock">${comparison(row,'stock')}</td>
      <td class="price" data-label="Price">${comparison(row,'price')}</td>
      <td class="line"><a href="#supplier-${row.line}">Line ${row.line}${icon('link')}</a></td>${arrow}</tr>`;
  }
  if (isSupplier()) {
    const reason = row.issues.length ? `<span class="reason">${text(row.issues.join(' · '))}</span>` : 'Valid';
    return `<tr class="${row.line === state.line ? 'highlight' : ''}">
      <td class="line">Line ${row.line}</td>${sku}${name}
      <td class="stock" data-label="Quantity">${text(row.raw[indices.stock]) || '—'}</td>
      <td class="price" data-label="Unit price">${text(row.raw[indices.price]) || '—'}</td>
      <td class="status">${reason}</td>${arrow}</tr>`;
  }
  return `<tr>${sku}${name}<td class="stock" data-label="Stock">${fmt(row.stock)}</td>
    <td class="price" data-label="Price">${money(row.price)}</td>${arrow}</tr>`;
}

function filteredRows() {
  const needle = state.query.toLowerCase().trim();
  const records = (view === 'catalog' ? catalog.items : rows).filter(r =>
    (state.status === 'all' || r.status === state.status) && changeMatches(r, state.change) &&
    (!needle || r.sku.toLowerCase().includes(needle) || r.name.toLowerCase().includes(needle))
  );
  if (state.sort) {
    const key = state.sort;
    const value = r => {
      if (key !== 'status') return r[key];
      if (isSupplier()) return r.issues[0] || 'Valid';
      return r.soldOut ? 'sold' : r.status;
    };
    records.sort((a, b) => {
      const x = value(a), y = value(b);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (state.asc ? 1 : -1) * (typeof x === 'string' ? x.localeCompare(y) : x - y);
    });
  }
  return records;
}

function pagination(total, offset) {
  const page = state.page, last = Math.ceil(total / pageSize);
  $('#range').textContent = total ? `${fmt(offset + 1)}–${fmt(Math.min(offset + pageSize, total))} of ${fmt(total)} rows` : '0 rows';
  const nearby = [1, page - 1, page, page + 1, last];
  if (page < 3) nearby.push(2, 3);
  if (page > last - 2) nearby.push(last - 2, last - 1);
  let buttons = `<button aria-label="Previous page" data-page="${page-1}" ${page === 1 ? 'disabled' : ''}>${icon('left')}</button>`;
  let prev = 0;
  for (const n of [...new Set(nearby)].sort((a,b) => a-b)) {
    if (n < 1 || n > last) continue;
    if (n - prev > 1) buttons += '<span>…</span>';
    buttons += `<button data-page="${n}" ${page === n ? 'aria-current="page"' : ''}>${n}</button>`;
    prev = n;
  }
  buttons += `<button aria-label="Next page" data-page="${page+1}" ${page >= last ? 'disabled' : ''}>${icon('right')}</button>`;
  $('#pages').innerHTML = last > 1 ? buttons : '';
}

function render() {
  if (isReport()) controls();
  else $('#applied').hidden = true;
  const records = filteredRows();
  const offset = (state.page - 1) * pageSize;
  tableHead();
  $('tbody').innerHTML = records.slice(offset, offset + pageSize).map(tableRow).join('');
  $('#empty').hidden = Boolean(records.length);
  $('.table-wrap').hidden = !records.length;
  pagination(records.length, offset);
}

function showDialog(title, content, side = false) {
  dialog.className = side ? 'drawer' : '';
  dialog.innerHTML = `<div class="dialog-head"><h2 id="modal-title">${text(title)}</h2>
    <button aria-label="Close" data-action="close">${icon('close')}</button></div>${content}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}

function sourceBlock(row) {
  const line = row.line;
  const original = data.source.split(/\r\n|\n|\r/).slice(line - 1);
  const i = rows.indexOf(row);
  const next = rows[i + 1]?.line;
  const record = original.slice(0, next ? next - line : undefined).join('\n').trimEnd();
  return `<div class="snippet">
    <a href="#supplier-${line}" data-jump="${line}">${icon('file')}${text(data.filename)} · Line ${line} ${icon('link')}</a>
    <code>${text(record)}</code></div>`;
}

function productDetail(row) {
  const old = store.get(row.sku);
  const product = `<div class="product">${photo(row.name)}
    <div><small>SKU ${text(row.sku) || '—'}</small><h3>${text(row.name) || 'Unnamed product'}</h3></div></div>`;
  if (view === 'catalog') {
    return showDialog('Catalog product', product + `<dl>
      <dt>Stock</dt><dd>${fmt(row.stock)} units</dd><dt>Price</dt><dd>${money(row.price)}</dd>
      <dt>Catalog date</dt><dd>${day}</dd></dl>`, true);
  }
  const message = row.issues.length ? `<div class="warning">
    <strong>${icon('flag')}Excluded from updates</strong>
    <p>${text(row.issues.join(' · '))}. ${row.related ?
      'Every row with this SKU is held for review.' : 'Check the original file with the supplier.'}</p></div>` : '';
  const fields = [['Product', 'name', text], ['Stock', 'stock', fmt], ['Price', 'price', money]];
  const comparison = fields.map(([label, key, format]) => {
    if (key === 'name' && old?.name === row.name) return '';
    const before = old ? format(old[key]) : '—';
    const after = row[key] == null ? text(row.raw[indices[key]]) || 'Missing' : format(row[key]);
    return `<div><span>${label}</span><span>${before}</span><b>${after}</b></div>`;
  }).join('');
  showDialog('Product details', `${product}${badge(row)}${message}
    <div class="comparison"><div><span></span><span>Store</span><span>Supplier</span></div>${comparison}</div>
    <h4>Source ${row.related ? 'lines' : 'line'}</h4>
    ${sourceBlock(row)}${row.related ? sourceBlock(byLine.get(row.related)) : ''}
    <button data-action="source" class="outline">${icon('download')}Download supplier CSV</button>`, true);
}

function runDetails() {
  showDialog('Run details', `<p>Stockdiff matched the supplier file against the store catalog by SKU. The catalog is read-only.</p>
    <dl>
      <dt>Catalog date</dt><dd>${day}</dd>
      <dt>Supplier</dt><dd>${text(data.filename)}</dd>
      <dt>Rows checked</dt><dd>${fmt(rows.length)}</dd>
      <dt>Store catalog</dt><dd>${fmt(store.size)} products</dd>
      <dt>Updates</dt><dd>${fmt(counts.changed)} changed · ${fmt(counts.new)} new</dd>
      <dt>Excluded</dt><dd>${fmt(counts.flagged)} flagged</dd>
      <dt>Snapshot ID</dt><dd class="sku">${data.id.slice(0,12)}</dd>
    </dl><a class="outline" data-action="files" href="#supplier">${icon('database')}Inspect source data</a>`);
}

function guide() {
  showDialog('How it works', `<p>${data.sample ? 'Summit Cycles is a fictional bike shop. ' : ''}
    Stockdiff compares a supplier CSV with a read-only store catalog. No stock or price is written to the store.</p>
    <h4>Read the comparison</h4>
    <p>Values run from the store to the supplier. Sold out means the store has stock and the supplier now lists zero. These rows count as changed.</p>
    <h4>Investigate a row</h4>
    <p>Choose a total to filter the report. Open any product for a side-by-side comparison, or follow a line number to the original data.</p>
    <h4>Export the results</h4>
    <p>Changes and new items have separate CSV files. Invalid values and every occurrence of a duplicate SKU go to errors.csv with their line numbers. Exports include all rows in each group, regardless of filters.</p>`);
}

function downloadSource(supplier) {
  const body = supplier ? data.source : JSON.stringify(catalog, null, 2) + '\n';
  const link = document.createElement('a');
  const blob = new Blob([body], {type: supplier ? 'text/csv;charset=utf-8' : 'application/json'});
  link.href = URL.createObjectURL(blob);
  link.download = supplier ? data.filename : 'catalog.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function update(patch) {
  Object.assign(state, {page: 1, line: null}, patch);
  if (state.query !== search.value) search.value = state.query;
  render();
}

function closeMenus(restore = false) {
  for (const el of document.querySelectorAll('[aria-expanded="true"]')) {
    $('#' + el.getAttribute('aria-controls')).hidden = true;
    el.setAttribute('aria-expanded', false);
    if (restore) el.focus();
  }
}

function toggleMenu(button) {
  const menu = $('#' + button.getAttribute('aria-controls'));
  const open = menu.hidden;
  closeMenus();
  if (open) {
    menu.hidden = false;
    button.setAttribute('aria-expanded', true);
  }
}

document.addEventListener('click', event => {
  const hit = event.target.closest('a, button');
  const product = event.target.closest('tbody tr')?.querySelector('.name button');
  if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }
  if (hit?.id === 'download' && !isReport()) return downloadSource(isSupplier());
  if (hit?.hasAttribute('aria-controls')) return toggleMenu(hit);
  closeMenus(Boolean(hit?.closest('#filters')));
  if (hit?.tagName === 'A') {
    if (hit.dataset.jump && location.hash === hit.hash) showView();
    if (hit.dataset.action === 'files') dialog.close();
    return;
  }
  if (product) {
    return productDetail(product.dataset.line ? byLine.get(+product.dataset.line) : store.get(product.dataset.sku));
  }
  if (!hit) return;
  const {action, status, change, page, sort} = hit.dataset;
  if (status) update({status, change: ''});
  if (change) update({status: 'all', change});
  if (sort) {
    update({sort, asc: sort === state.sort ? !state.asc : true});
    $('th.' + sort + ' button').focus();
  }
  if (page) {
    update({page: +page});
    $('#results').scrollIntoView({block: 'start'});
    $('#results').focus({preventScroll: true});
  }
  switch (action) {
    case 'details': runDetails(); break;
    case 'guide': guide(); break;
    case 'close': dialog.close(); break;
    case 'source': downloadSource(true); break;
    case 'clear': update({status: 'all', change: ''}); break;
    case 'reset': update(initial()); search.focus(); break;
    case 'sold': update({status: 'all', change: state.change === 'sold' ? '' : 'sold'}); break;
  }
});
search.addEventListener('input', () => update({query: search.value}));
document.addEventListener('keydown', event => {
  if (dialog.open) return;
  if (event.key === 'Escape') closeMenus(true);
  if (event.key === '/' && event.target !== search && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    closeMenus();
    search.focus();
  }
});
document.addEventListener('focusin', e => {
  const open = $('[aria-expanded="true"]');
  if (open && !open.parentElement.contains(e.target)) closeMenus();
});
window.addEventListener('hashchange', showView);
showView();
