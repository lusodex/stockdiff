const paths = {
  report: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16v-4m4 4V7m4 9v-6"/>',
  database: '<ellipse cx="12" cy="5" rx="8.3" ry="3"/><path d="M3.7 5v14c0 4 16.6 4 16.6 0V5M3.7 12c0 4 16.6 4 16.6 0"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.7 2.7 0 1 1 4.4 2.1C12.3 12 12 12.3 12 13.4m0 3h.01"/>',
  calendar: '<rect width="18" height="17" x="3" y="4.5" rx="2"/><path d="M7.5 2v5m9-5v5M3 10h18"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm0 0v6h6M8 12h8m-8 4h8m-5-4v7"/>',
  compare: '<path d="M3 8h18l-4-4M21 16H3l4 4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  history: '<path d="M3 4v5h5M3.7 8a9 9 0 1 1-.3 7M12 7v5l3.5 2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3.5 15v4a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  sliders: '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  rows: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  plus: '<circle cx="12" cy="12" r="9.5"/><path d="M7.7 12h8.6M12 7.7v8.6"/>',
  equal: '<circle cx="12" cy="12" r="9.5"/><path d="M8 10h8m-8 4h8"/>',
  flag: '<path d="M10.25 4a2 2 0 0 1 3.5 0l8.1 14a2 2 0 0 1-1.75 3H3.9a2 2 0 0 1-1.75-3zM12 9v4.5m0 3.5v.1"/>',
  minus: '<circle cx="12" cy="12" r="9.5"/><path d="M8 12h8"/>',
  'package-x': '<path d="m21 12 0-5-9-5-9 5v10l9 5V12M3 7l9 5 9-5M7.5 4.5l9 5m-1 6.5 5.5 5.5m0-5.5-5.5 5.5"/>',
  lock: '<rect width="16" height="12" x="4" y="10" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  sort: '<path d="m8 4-4 4m4-4v16m8-16v16l4-4"/>',
  ascending: '<path d="M12 20V4l-6 6m6-6 6 6"/>',
  descending: '<path d="M12 4v16l-6-6m6 6 6-6"/>',
  link: '<path d="M6 18 18 6M7 6h11v11"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
};

function icon(key) {
  return '<svg class="icon i-' + key + '" aria-hidden="true" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    paths[key] + '</svg>';
}

document.querySelectorAll('[data-icon]').forEach(el => {
  el.outerHTML = icon(el.dataset.icon);
});

// Repeated contour lines and a dashed trail for the shop's route map.
function contours() {
  const lines = [];
  for (let i = -24; i < 30; i++) {
    const offset = i * 10;
    const shift = 30 * Math.sin(i / 6);
    lines.push('<path d="M-80 220 C 120 40 205 370 345 194 ' +
      'S 450 ' + (25 + shift) + ' 610 46 S 748 -155 1050 8" ' +
      'transform="translate(' + (offset * .56) + ' ' + offset + ')" ' +
      'opacity="' + (i % 5 ? .14 : .28) + '"/>');
  }
  return '<g stroke="#abee97" stroke-width="1" fill="none">' + lines.join('') +
    '<path stroke="#caf892" stroke-dasharray="4 6" stroke-width="1.7" opacity=".58" d="M150 218C260 112 311 210 410 102S520 101 560 22Q620 -48 688 -15"/>' +
    '<circle cx="410" cy="102" r="6" fill="#1e4030" stroke-width="1.8"/><circle cx="410" cy="102" r="2" fill="#ccfc9d"/></g>';
}
document.querySelector('.terrain').innerHTML = contours();
