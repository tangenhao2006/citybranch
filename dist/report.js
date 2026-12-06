'use strict';

// Exportable reports for the A/B/C comparison and Future events.
// html() builds a self-contained printable page (Print → Save as PDF); csv() builds a spreadsheet file.
const CityReport = (() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/gu, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Spreadsheet apps run cells that start with = + - @ as formulas. Numbers and signed deltas stay as they are.
  function csvCell(value) {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (/^[=+\-@\t\r]/u.test(text) && !/^[+-]?\d[\d.,]*(\s.*)?$/u.test(text)) text = "'" + text;
    return /[",\r\n]/u.test(text) ? '"' + text.replace(/"/gu, '""') + '"' : text;
  }
  // A byte-order mark lets Excel open non-Latin text (Chinese, Russian, Arabic) correctly.
  const csv = rows => '﻿' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';

  // The plan to recommend: fewest people left behind, then the earliest finish. A wins ties.
  // plans: [{remaining, finish}] where finish is minutes or seconds, or null when unfinished.
  function recommend(plans) {
    const key = plan => [plan.remaining ?? 0, plan.finish ?? Infinity];
    let best = 0;
    plans.forEach((plan, i) => {
      const [r, f] = key(plan), [br, bf] = key(plans[best]);
      if (r < br || (r === br && f < bf)) best = i;
    });
    const a = plans[0], b = plans[best];
    const margin = best && a.finish !== null && b.finish !== null && (a.remaining ?? 0) === (b.remaining ?? 0) ? a.finish - b.finish : null;
    return {index: best, better: best > 0, margin};
  }

  function block(section) {
    const heading = section.title ? '<h2>' + escape(section.title) + '</h2>' : '';
    if (section.table) {
      const {head, rows} = section.table;
      return '<section>' + heading + '<table><thead><tr>' + head.map(cell => '<th scope="col">' + escape(cell) + '</th>').join('') +
        '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map((cell, i) => i ? '<td>' + escape(cell) + '</td>' : '<th scope="row">' + escape(cell) + '</th>').join('') + '</tr>').join('') +
        '</tbody></table></section>';
    }
    if (section.pairs) {
      return '<section>' + heading + '<dl>' + section.pairs.map(([key, value]) =>
        '<div><dt>' + escape(key) + '</dt><dd>' + escape(value) + '</dd></div>').join('') + '</dl></section>';
    }
    if (section.items) {
      return '<section>' + heading + '<ul>' + section.items.map(item => '<li>' +
        (item && typeof item === 'object' ? (item.href && /^https?:/u.test(item.href) ?
          '<a href="' + escape(item.href) + '">' + escape(item.text) + '</a>' : escape(item.text)) : escape(item)) +
        '</li>').join('') + '</ul></section>';
    }
    if (section.images) {
      return '<section>' + heading + '<div class="images">' + section.images.filter(image => /^data:image\/(png|jpeg);base64,/u.test(image.src)).map(image =>
        '<figure><img src="' + escape(image.src) + '" alt="' + escape(image.caption) + '"><figcaption>' + escape(image.caption) + '</figcaption></figure>').join('') +
        '</div></section>';
    }
    return '';
  }

  const style = `
*{box-sizing:border-box}body{margin:0;background:#eef2f6;color:#14202c;font:14px/1.5 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
main{max-width:900px;margin:24px auto;background:#fff;padding:32px 40px;border-radius:8px;box-shadow:0 2px 12px #0002}
header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:2px solid #14202c;padding-bottom:12px}
h1{font-size:22px;margin:0 0 4px}.venue,.generated{color:#4a5a6a;margin:0}
.toolbar button{font:inherit;padding:8px 14px;border-radius:6px;border:1px solid #14202c;background:#14202c;color:#fff;cursor:pointer}
.conclusion{margin:20px 0;padding:16px 20px;border-radius:8px;background:#e8f4ee;border-inline-start:6px solid #1f8a5b}
.conclusion .kicker{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#1f6a48;margin:0}
.conclusion strong{display:block;font-size:18px;margin:4px 0}.conclusion p{margin:4px 0}
h2{font-size:16px;margin:24px 0 8px}table{width:100%;border-collapse:collapse}
th,td{border:1px solid #cfd8e0;padding:6px 8px;text-align:start;vertical-align:top}thead th{background:#f2f5f8}
td{font-variant-numeric:tabular-nums}dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 16px;margin:0}
dl div{border-bottom:1px solid #e3e8ee;padding:4px 0}dt{color:#4a5a6a;font-size:12px}dd{margin:0}
ul{margin:0;padding-inline-start:20px}a{color:#1d5fa8;word-break:break-all}
.images{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}figure{margin:0}
img{width:100%;border-radius:6px;border:1px solid #cfd8e0}figcaption{font-size:12px;color:#4a5a6a}
footer{margin-top:24px;padding-top:8px;border-top:1px solid #cfd8e0;color:#4a5a6a;font-size:12px}
@media print{body{background:#fff}main{margin:0;box-shadow:none;padding:0;max-width:none}.toolbar{display:none}section,figure,tr{break-inside:avoid}}
`;

  // report: {lang, dir, title, venue, generated, printLabel, conclusion:{kicker, headline, lines}, sections, footer}
  function html(report) {
    const c = report.conclusion;
    return '<!DOCTYPE html>\n<html lang="' + escape(report.lang) + '" dir="' + (report.dir === 'rtl' ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escape(report.title) + '</title><style>' + style + '</style></head><body><main>' +
      '<header><div><h1>' + escape(report.title) + '</h1><p class="venue">' + escape(report.venue) + '</p><p class="generated">' + escape(report.generated) + '</p></div>' +
      '<div class="toolbar"><button type="button" onclick="print()">' + escape(report.printLabel) + '</button></div></header>' +
      (c ? '<section class="conclusion"><p class="kicker">' + escape(c.kicker) + '</p><strong>' + escape(c.headline) + '</strong>' +
        (c.lines || []).filter(Boolean).map(line => '<p>' + escape(line) + '</p>').join('') + '</section>' : '') +
      (report.sections || []).map(block).join('') +
      (report.footer ? '<footer>' + escape(report.footer) + '</footer>' : '') +
      '</main></body></html>\n';
  }

  // citybranch-report-london-2026-12-06-1430
  function fileName(prefix, parts, date = new Date()) {
    const pad = value => String(value).padStart(2, '0');
    const stamp = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + '-' + pad(date.getHours()) + pad(date.getMinutes());
    return [prefix, ...parts, stamp].map(part => String(part).toLowerCase().replace(/[^a-z0-9-]+/gu, '-').replace(/^-+|-+$/gu, '')).filter(Boolean).join('-');
  }

  function download(text, name, type) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const link = document.createElement('a');
    link.href = url; link.download = name; link.hidden = true;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // Opens the report in a new tab. If pop-ups are blocked, saves it as an HTML file instead and returns false.
  function open(page, name) {
    const url = URL.createObjectURL(new Blob([page], {type: 'text/html;charset=utf-8'}));
    const view = window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 600000);
    if (view) return true;
    download(page, name + '.html', 'text/html;charset=utf-8');
    return false;
  }

  // A PNG of a canvas, or null when the browser refuses (for example a lost WebGL context).
  function snapshot(canvas) {
    try {
      if (!canvas?.width || !canvas?.height) return null;
      const src = canvas.toDataURL('image/png');
      return src.length > 2000 ? src : null;
    } catch { return null; }
  }

  return {csv, csvCell, recommend, html, fileName, download, open, snapshot, escape};
})();
if (typeof module !== 'undefined') module.exports = CityReport;
