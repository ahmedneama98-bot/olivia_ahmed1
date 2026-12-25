/* Olivia extensions II: pages, shifts, printing, export, debts, patients, system */
const wrapMain = (tab, subs) => {
  const pg = Pages[tab], om = pg.main;
  pg.main = function (sub, arg, st) { const f = subs[sub]; return f ? f.call(pg, sub, arg, st) : om.call(pg, sub, arg, st); };
};
const head = (t, extra = '') => `<div class="page-head"><h2>${t}</h2><div class="exportbar">${extra}</div></div>`;
const xbar = n => `<button class="btn sm" data-act="exportCsv" data-name="${n}">⬇ CSV</button><button class="btn sm" data-act="exportXlsx" data-name="${n}">⬇ Excel</button><button class="btn sm" data-act="exportPdf" data-name="${n}">🖨 PDF</button>`;
const sideLink = (tab, links) => { const o = Pages[tab].side; Pages[tab].side = function (...a) { const h = o.apply(this, a); return h.replace('<div class="side-foot">', `<nav class="side-items">${links.map(l => `<a href="#/${tab}/${l[0]}" class="${a[0] === l[0] ? 'active' : ''}"><span class="si">${l[2]}</span>${l[1]}</a>`).join('')}</nav><div class="side-foot">`); }; };

/* ---------- Code39 barcode / printing ---------- */
const C39 = { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn', '*': 'nwnnwnwnn' };
const Code39 = {
  svg(text, h = 40) {
    const seq = ('*' + String(text).replace(/[^0-9]/g, '') + '*').split(''); let x = 0, bars = '';
    seq.forEach(ch => { C39[ch].split('').forEach((w, i) => { const wd = w === 'w' ? 3 : 1; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${wd}" height="${h}"/>`; x += wd; }); x += 1; });
    return `<svg class="bc" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} ${h}" preserveAspectRatio="none" width="${Math.min(x, 200)}" height="${h}" fill="#000">${bars}</svg>`;
  }
};
const Print = {
  run(html, cls) {
    let a = document.getElementById('printArea'); if (!a) { a = document.createElement('div'); a.id = 'printArea'; document.body.appendChild(a); }
    let st = document.getElementById('pageRule'); if (!st) { st = document.createElement('style'); st.id = 'pageRule'; document.head.appendChild(st); }
    st.textContent = cls === 'p80' ? '@page{size:80mm auto;margin:0}' : cls === 'plabel' ? '@page{size:50mm 30mm;margin:0}' : '@page{size:A4;margin:12mm}';
    a.innerHTML = html; document.body.classList.add('printing', cls);
    const done = () => { document.body.classList.remove('printing', 'p80', 'plabel', 'pa4'); };
    window.addEventListener('afterprint', done, { once: true });
    setTimeout(() => { try { window.print(); } catch (e) { } setTimeout(done, 500); }, 60);
  }
};
const receipt80 = s => {
  const ph = Store.db.settings.pharmacy || 'صيدلية أوليفيا', br = (Store.db.branches.find(b => b.id === s.branch) || {}).name || '';
  return `<div class="receipt80"><div class="rc"><b style="font-size:16px">OLIVIA</b><br>${esc(ph)}${br ? '<br>' + esc(br) : ''}<br>${s.date} ${s.time}</div><div class="rl"></div>
    <div>فاتورة رقم: <b>#${String(s.no).padStart(6, '0')}</b></div><div>الكاشير: ${esc(s.cashier || '-')}</div><div>العميل: ${esc(s.customer || '-')}</div><div class="rl"></div>
    <table>${s.items.map(i => `<tr><td colspan="3">${esc(i.name)}</td></tr><tr><td>${i.qty} ×</td><td>${fmt(i.price)}</td><td class="n">${fmt(i.qty * i.price)}</td></tr>`).join('')}</table><div class="rl"></div>
    <table><tr><td>المجموع</td><td class="n">${fmt(s.subtotal)}</td></tr>${s.discount ? `<tr><td>الخصم</td><td class="n">- ${fmt(s.discount)}</td></tr>` : ''}<tr class="tot"><td>الإجمالي</td><td class="n">${fmt(s.total)} د.ع</td></tr>${s.type === 'credit' ? `<tr><td>طريقة الدفع</td><td class="n">آجل</td></tr>` : ''}</table>
    ${s.points ? `<div class="rc">نقاط مكتسبة: ${s.points}</div>` : ''}<div class="rl"></div><div class="rc">${Code39.svg(String(s.no).padStart(8, '0'), 36)}<br>شكراً لزيارتكم — نتمنى لكم الشفاء العاجل</div></div>`;
};
Actions.receipt = el => {
  const s = Store.db.sales.find(x => x.id === el.dataset.id); if (!s) return;
  UI.modal({ title: 'إيصال البيع #' + String(s.no).padStart(6, '0'), ok: '🖨 طباعة (80mm)', onSubmit: () => { Print.run(receipt80(s), 'p80'); return false; }, body: `<div class="receipt-prev">${receipt80(s)}</div>` });
};
const labelHtml = (m, n) => Array.from({ length: n }, () => `<div class="plabel-i"><b>${esc(m.name)}</b><div>${Code39.svg(m.barcode, 30)}</div><small>${esc(m.barcode)} · ${fmt(m.price)} د.ع</small></div>`).join('');
Actions.printBarcode = () => Actions.labelPrint({ dataset: { id: Store.db.meds[0].id } });
Actions.labelPrint = el => {
  const meds = Store.db.meds;
  UI.modal({
    title: '▦ طباعة ملصق الباركود', ok: '🖨 طباعة', body: UI.field('الصنف', 'id', { options: meds.map(m => [m.id, m.name + ' — ' + m.barcode]), value: el.dataset.id }) + UI.field('عدد الملصقات', 'n', { type: 'number', value: 4, min: 1 }) + '<div class="note"><p>مقاس الملصق 50×30 مم · باركود Code39</p></div><div id="lblPrev" class="lblprev">' + labelHtml(medOf(el.dataset.id) || meds[0], 2) + '</div>',
    onSubmit: v => { const m = medOf(v.id); if (!m) return false; Print.run(labelHtml(m, Math.min(Math.max(Number(v.n) || 1, 1), 200)), 'plabel'); Store.log('طباعة باركود', m.name); return false; }
  });
};

/* ---------- Export ---------- */
const Export = {
  collect(root) {
    const rows = [], t = root.querySelector('h2'); if (t) rows.push([t.textContent.trim()]), rows.push([]);
    const st = [...root.querySelectorAll('.stat')].map(s => [s.querySelector('.lbl') && s.querySelector('.lbl').textContent.trim(), s.querySelector('.val') && s.querySelector('.val').textContent.trim()]).filter(r => r[0]);
    if (st.length) { st.forEach(r => rows.push(r)); rows.push([]); }
    root.querySelectorAll('table').forEach(tb => { const ttl = tb.closest('.card') && tb.closest('.card').querySelector('b,h3'); if (ttl) rows.push([ttl.textContent.trim()]); tb.querySelectorAll('tr').forEach(tr => rows.push([...tr.children].map(c => c.textContent.trim().replace(/\s+/g, ' ')))); rows.push([]); });
    return rows;
  },
  crc(buf) { let c, crc = 0xFFFFFFFF; if (!Export.T) { Export.T = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; Export.T[n] = c >>> 0; } } for (let i = 0; i < buf.length; i++) crc = Export.T[(crc ^ buf[i]) & 255] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0; },
  zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    files.forEach(([name, text]) => {
      const nb = enc.encode(name), d = enc.encode(text), cr = Export.crc(d);
      const lh = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(cr), ...u32(d.length), ...u32(d.length), ...u16(nb.length), 0, 0]);
      parts.push(lh, nb, d);
      cen.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(cr), ...u32(d.length), ...u32(d.length), ...u16(nb.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), nb);
      off += lh.length + nb.length + d.length;
    });
    let cs = 0; cen.forEach(c => cs += c.length);
    return new Blob([...parts, ...cen, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), 0, 0])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
  xlsx(rows) {
    const col = i => String.fromCharCode(65 + i), x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    const sd = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => { const raw = String(c).replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(raw) && !/^0\d/.test(raw) ? `<c r="${col(ci)}${ri + 1}"><v>${raw}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${x(c)}</t></is></c>`; }).join('')}</row>`).join('');
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return Export.zip([
      ['[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', H + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetData>${sd}</sheetData></worksheet>`]
    ]);
  },
  dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 800); }
};
const mainEl = () => document.querySelector('.main');
Actions.exportCsv = el => { Export.rows = Export.collect(mainEl()); UI.csv((el.dataset.name || 'report') + '.csv', Export.rows); Store.log('تصدير', 'CSV: ' + el.dataset.name); UI.toast('تم تصدير ملف CSV'); };
Actions.exportXlsx = el => { Export.rows = Export.collect(mainEl()); Export.dl(Export.xlsx(Export.rows), (el.dataset.name || 'report') + '.xlsx'); Store.log('تصدير', 'Excel: ' + el.dataset.name); UI.toast('تم تصدير ملف Excel'); };
Actions.exportPdf = el => {
  const c = mainEl().cloneNode(true); c.querySelectorAll('.exportbar,.toolbar,button,.search,input,select').forEach(n => n.remove());
  Print.run(`<div class="pa4doc"><h1>OLIVIA — ${esc(Store.db.settings.pharmacy)}</h1><small>${dstr()} ${tstr()}</small>${c.innerHTML}</div>`, 'pa4'); UI.toast('اختر "حفظ كـ PDF" من نافذة الطباعة');
};
const _repMain = Pages.reports.main;
Pages.reports.main = function (sub, arg, st) { const h = _repMain.call(this, sub, arg, st); return h.replace('<div class="page-head"><h2>', `<div class="page-head"><h2 data-x>`).replace(/<\/h2>(<\/div>)/, `</h2><div class="exportbar">${xbar('report-' + (sub || 'overview'))}</div>$1`); };

/* ---------- shifts ---------- */
const Shift = {
  current() { const db = Store.db, u = Ext.user(); return db.shifts.find(s => !s.closedAt && s.userId === u.id && s.branch === db.settings.branch) || null; },
  stats(sh) {
    const ss = Store.db.sales.filter(s => s.shiftId === sh.id && !s.returned), cash = ss.filter(s => s.type === 'cash').reduce((a, s) => a + s.total, 0), cr = ss.filter(s => s.type === 'credit').reduce((a, s) => a + s.total, 0);
    const rp = Store.db.repayments.filter(r => r.shiftId === sh.id).reduce((a, r) => a + r.amount, 0);
    return { cash, cr, rp, n: ss.length, expected: sh.openCash + cash + rp };
  },
  openModal(after) {
    if (Shift.current()) return after && after();
    UI.modal({ title: '⏱ فتح وردية جديدة', ok: 'فتح الوردية', body: `<div class="note"><p>الكاشير: <b>${esc(Ext.userName())}</b> · الفرع: ${esc(Ext.branch().name)}</p></div>` + UI.field('النقد الافتتاحي في الدرج (د.ع)', 'cash', { type: 'number', value: 100000, min: 0, required: 1 }), onSubmit: v => { Store.db.shifts.unshift({ id: 'sh' + uid(), userId: Ext.user().id, userName: Ext.userName(), branch: Store.db.settings.branch, openAt: dstr() + ' ' + tstr(), closedAt: '', openCash: Number(v.cash) || 0 }); Store.log('فتح وردية', Ext.userName()); save(); UI.toast('تم فتح الوردية'); if (after) setTimeout(after, 50); } });
  }
};
Actions.shiftOpen = () => Shift.openModal();
Actions.shiftClose = () => {
  const sh = Shift.current(); if (!sh) return; const s = Shift.stats(sh);
  UI.modal({
    title: '⏹ إغلاق الوردية', ok: 'إغلاق وتسجيل الجرد', body: `<div class="grid g2"><div class="note"><p>نقد افتتاحي<br><b>${fmt(sh.openCash)}</b></p></div><div class="note"><p>مبيعات نقدية (${s.n})<br><b>${fmt(s.cash)}</b></p></div><div class="note"><p>تسديدات ديون<br><b>${fmt(s.rp)}</b></p></div><div class="note"><p>المتوقع في الدرج<br><b>${fmt(s.expected)}</b></p></div></div>` + UI.field('النقد الفعلي بعد الجرد (د.ع)', 'counted', { type: 'number', value: s.expected, required: 1, min: 0 }),
    onSubmit: v => { const c = Number(v.counted) || 0; Object.assign(sh, { closedAt: dstr() + ' ' + tstr(), cashSales: s.cash, creditSales: s.cr, repay: s.rp, salesCount: s.n, expected: s.expected, counted: c, diff: c - s.expected }); Store.log('إغلاق وردية', `${sh.userName} — ${c - s.expected === 0 ? 'مطابق' : (c - s.expected > 0 ? 'زيادة ' : 'عجز ') + fmt(Math.abs(c - s.expected))}`); save(); UI.toast('تم إغلاق الوردية'); }
  });
};
Actions.shiftPrint = el => { const sh = Store.db.shifts.find(x => x.id === el.dataset.id); Print.run(`<div class="receipt80"><div class="rc"><b>تقرير وردية</b><br>${esc(sh.userName)}</div><div class="rl"></div><div>فتح: ${sh.openAt}</div><div>إغلاق: ${sh.closedAt}</div><table><tr><td>افتتاحي</td><td class="n">${fmt(sh.openCash)}</td></tr><tr><td>مبيعات نقدية</td><td class="n">${fmt(sh.cashSales)}</td></tr><tr><td>تسديدات</td><td class="n">${fmt(sh.repay)}</td></tr><tr><td>المتوقع</td><td class="n">${fmt(sh.expected)}</td></tr><tr><td>الفعلي</td><td class="n">${fmt(sh.counted)}</td></tr><tr class="tot"><td>${sh.diff < 0 ? 'عجز' : sh.diff > 0 ? 'زيادة' : 'مطابق'}</td><td class="n">${fmt(sh.diff)}</td></tr></table></div>`, 'p80'); };
wrapMain('cash', {
  shifts() {
    const db = Store.db, cur = Shift.current(), closed = db.shifts.filter(s => s.closedAt), short = closed.filter(s => s.diff < 0).reduce((a, s) => a + s.diff, 0), over = closed.filter(s => s.diff > 0).reduce((a, s) => a + s.diff, 0);
    let live = '';
    if (cur) { const s = Shift.stats(cur); live = `<div class="card" style="margin-bottom:14px;border-right:4px solid var(--g)"><b>الوردية الحالية — ${esc(cur.userName)}</b><p>فُتحت: ${cur.openAt} · نقد افتتاحي ${fmt(cur.openCash)} · مبيعات نقدية ${fmt(s.cash)} (${s.n} فاتورة) · المتوقع في الدرج <b>${fmt(s.expected)}</b></p><button class="btn red" data-act="shiftClose">⏹ إغلاق الوردية</button></div>`; }
    else live = `<div class="card" style="margin-bottom:14px"><b>لا توجد وردية مفتوحة لهذا المستخدم</b><p>افتح وردية لتسجيل المبيعات.</p><button class="btn primary" data-act="shiftOpen">⏱ فتح وردية</button></div>`;
    return head('الورديات وجرد الدرج', xbar('shifts')) + live + `<div class="grid g3" style="margin-bottom:14px">${UI.stat('⏱', 'g', 'ورديات مغلقة', int(closed.length))}${UI.stat('⬇', 'r', 'إجمالي العجز', fmt(short))}${UI.stat('⬆', 'b', 'إجمالي الزيادة', fmt(over))}</div><div class="card"><b>سجل الورديات</b>` +
      UI.table(['الموظف', 'الفتح', 'الإغلاق', 'افتتاحي', 'مبيعات نقدية', 'المتوقع', 'الفعلي', 'الفرق', ''], db.shifts.filter(s => s.closedAt).map(s => [esc(s.userName), s.openAt, s.closedAt, fmt(s.openCash), fmt(s.cashSales), fmt(s.expected), fmt(s.counted), `<span class="${s.diff < 0 ? 't-r' : s.diff > 0 ? 't-o' : 't-g'}">${s.diff === 0 ? 'مطابق' : (s.diff < 0 ? 'عجز ' : 'زيادة ') + fmt(Math.abs(s.diff))}</span>`, `<button class="btn sm" data-act="shiftPrint" data-id="${s.id}">🖨</button>`]), 'لا توجد ورديات مغلقة') + '</div>';
  }
});

/* ---------- inventory: alerts + branches ---------- */
const orderTotal = o => o.items.reduce((a, i) => a + i.qty * i.cost, 0);
Actions.orderCreate = el => {
  const g = Alerts.orders().find(x => x.supplierId === el.dataset.sup); if (!g) return;
  Store.db.orders.unshift({ id: 'o' + uid(), no: 'PO-' + String(Store.db.orders.length + 1).padStart(4, '0'), supplierId: g.supplierId, date: dstr(), items: g.items.map(i => ({ ...i })), status: 'مسودة' });
  Store.log('أمر شراء', D.supName(g.supplierId)); save(); UI.toast('تم إنشاء أمر الشراء'); location.hash = '#/purchases/orders';
};
Actions.orderPrint = el => { const o = Store.db.orders.find(x => x.id === el.dataset.id); Print.run(`<div class="pa4doc"><h1>أمر شراء ${o.no}</h1><p>المورد: ${esc(D.supName(o.supplierId))} · التاريخ: ${o.date}</p>${UI.table(['الصنف', 'الكمية', 'التكلفة', 'الإجمالي'], o.items.map(i => [esc(i.name), i.qty, fmt(i.cost), fmt(i.qty * i.cost)]))}<h3>الإجمالي: ${fmt(orderTotal(o))} د.ع</h3></div>`, 'pa4'); };
Actions.orderReceive = el => UI.confirm('تحويل أمر الشراء إلى فاتورة شراء آجلة وإضافة الكميات للمخزن؟', () => {
  const db = Store.db, o = db.orders.find(x => x.id === el.dataset.id); if (o.status === 'مستلم') return;
  o.items.forEach(i => { const m = medOf(i.id); if (m) m.qty += i.qty; });
  db.purchases.unshift({ id: 'p' + uid(), no: o.no, supplierId: o.supplierId, employee: Ext.userName(), total: orderTotal(o), paid: 0, date: dstr() }); o.status = 'مستلم'; Store.log('استلام أمر شراء', o.no); save(); UI.toast('تم تحويل الأمر إلى فاتورة');
}, 'استلام');
Actions.orderDel = el => { Store.db.orders = Store.db.orders.filter(o => o.id !== el.dataset.id); save(); };
wrapMain('inventory', {
  alerts() {
    const l = Alerts.list(), os = Alerts.orders(), S = (t, arr, cls) => `<div class="card" style="margin-bottom:14px"><b>${t} (${arr.length})</b>` + UI.table(['الدواء', 'المورد', 'الكمية', 'الانتهاء', 'بدائل'], arr.slice(0, 30).map(m => [esc(m.name), esc(D.supName(m.supplier)), m.qty, m.expiry, `<button class="btn sm" data-act="medAlt" data-id="${m.id}">⇄ ${Alt.of(m).length}</button>`]), 'لا توجد') + '</div>';
    return head('التنبيهات الذكية', xbar('alerts')) + `<div class="grid g4" style="margin-bottom:14px">${UI.stat('⛔', 'r', 'منتهية', int(l.expired.length))}${UI.stat('⏳', 'o', 'قريبة الانتهاء', int(l.near.length))}${UI.stat('📉', 'o', 'منخفضة', int(l.low.length))}${UI.stat('🚫', 'r', 'نفدت', int(l.out.length))}</div>
    <div class="section-title">🛒 اقتراحات أوامر الشراء حسب المورد</div>` + (os.length ? os.map(g => `<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(D.supName(g.supplierId))} — ${g.items.length} صنف · ${fmt(g.total)} د.ع</b><button class="btn sm primary" data-act="orderCreate" data-sup="${g.supplierId}">إنشاء أمر شراء</button></div>${UI.table(['الصنف', 'الكمية المقترحة', 'التكلفة', 'الإجمالي'], g.items.slice(0, 8).map(i => [esc(i.name), i.qty, fmt(i.cost), fmt(i.total)]))}${g.items.length > 8 ? `<small>+ ${g.items.length - 8} أصناف أخرى</small>` : ''}</div>`).join('') : UI.empty('✅', 'لا توجد اقتراحات')) +
      S('منتهية الصلاحية', l.expired) + S('قريبة الانتهاء', l.near) + S('نفدت من المخزون', l.out) + S('مخزون منخفض', l.low);
  },
  branches() {
    const db = Store.db, meds = db.meds.filter(m => db.branches.some(b => Branch.stock(b.id, m))).slice(0, 80);
    return head('مخزون الفروع', xbar('branches') + '<button class="btn sm primary" data-act="branchAdd">＋ فرع</button>') + `<div class="grid g3" style="margin-bottom:14px">${db.branches.map(b => UI.stat('🏪', b.id === db.settings.branch ? 'g' : 'b', b.name + (b.id === db.settings.branch ? ' (الحالي)' : ''), int(db.meds.reduce((a, m) => a + Branch.stock(b.id, m), 0)), 'وحدة')).join('')}</div><div class="card">` +
      UI.table(['الدواء', ...db.branches.map(b => esc(b.name)), 'الإجمالي'], meds.map(m => [esc(m.name), ...db.branches.map(b => Branch.stock(b.id, m)), db.branches.reduce((a, b) => a + Branch.stock(b.id, m), 0)]), 'لا توجد بيانات') + '</div>';
  }
});

/* ---------- purchases: recurring + orders ---------- */
const recForm = r => UI.field('البند', 'title', { required: 1, value: r && r.title }) + UI.field('المبلغ (د.ع)', 'amount', { type: 'number', required: 1, min: 1, value: r && r.amount }) + UI.field('يوم الشهر (1-28)', 'day', { type: 'number', min: 1, value: r ? r.day : 1, required: 1 }) + UI.field('الصندوق', 'box', { options: [['main', 'الصندوق الرئيسي'], ['sales', 'صندوق المبيعات']], value: r ? r.box : 'main' });
Actions.recAdd = () => UI.modal({ title: 'نفقة متكررة جديدة', body: recForm(), onSubmit: v => { const d = Math.min(28, Math.max(1, Number(v.day))); Store.db.recurring.push({ id: 'r' + uid(), title: v.title, amount: Number(v.amount), day: d, box: v.box, active: true, lastPosted: ymOf(dstr()) }); Store.log('نفقة متكررة جديدة', v.title); save(); UI.toast('تمت الإضافة — تُرحَّل من الشهر القادم'); } });
Actions.recEdit = el => { const r = Store.db.recurring.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل', body: recForm(r), onSubmit: v => { Object.assign(r, { title: v.title, amount: Number(v.amount), day: Math.min(28, Math.max(1, Number(v.day))), box: v.box }); save(); } }); };
Actions.recToggle = el => { const r = Store.db.recurring.find(x => x.id === el.dataset.id); r.active = !r.active; save(); };
Actions.recDel = el => UI.confirm('حذف النفقة المتكررة؟', () => { Store.db.recurring = Store.db.recurring.filter(x => x.id !== el.dataset.id); save(); });
Actions.recNow = el => { const r = Store.db.recurring.find(x => x.id === el.dataset.id); Store.db.expenses.unshift({ id: uid(), title: r.title + ' (متكرر)', amount: r.amount, date: dstr(), box: r.box, recurring: r.id }); Store.cash(r.box, 'out', r.amount, 'نفقة متكررة: ' + r.title); Store.log('نفقة متكررة', `${r.title} - ${fmt(r.amount)} د.ع`); r.lastPosted = ymOf(dstr()); save(); UI.toast('تم الترحيل الآن'); };
wrapMain('purchases', {
  recurring() {
    const rs = Store.db.recurring, tot = rs.filter(r => r.active).reduce((a, r) => a + r.amount, 0);
    return head('النفقات المتكررة', `<button class="btn sm primary" data-act="recAdd">＋ بند جديد</button>`) + `<div class="note" style="margin-bottom:12px"><p>تُرحَّل البنود تلقائياً كل شهر في يوم الاستحقاق (عند فتح البرنامج) وتُخصم من الصندوق وتظهر في النفقات وسجل العمليات.</p></div><div class="grid g3" style="margin-bottom:14px">${UI.stat('🔁', 'g', 'بنود فعالة', int(rs.filter(r => r.active).length))}${UI.stat('💸', 'r', 'إجمالي شهري', fmt(tot))}</div><div class="card">` +
      UI.table(['البند', 'المبلغ', 'يوم الاستحقاق', 'الصندوق', 'آخر ترحيل', 'الحالة', 'إجراء'], rs.map(r => [`<b>${esc(r.title)}</b>`, fmt(r.amount), r.day, r.box === 'main' ? 'الرئيسي' : 'المبيعات', r.lastPosted, r.active ? '<span class="badge b-g">فعال</span>' : '<span class="badge b-r">متوقف</span>', `<button class="btn sm" data-act="recNow" data-id="${r.id}">ترحيل الآن</button> <button class="btn sm" data-act="recToggle" data-id="${r.id}">${r.active ? 'إيقاف' : 'تفعيل'}</button> <button class="btn sm amber" data-act="recEdit" data-id="${r.id}">✎</button> <button class="btn sm red" data-act="recDel" data-id="${r.id}">🗑</button>`]), 'لا توجد بنود') + '</div>';
  },
  orders() {
    const os = Store.db.orders;
    return head('أوامر الشراء', `<a class="btn sm primary" href="#/inventory/alerts">اقتراحات تلقائية</a>`) + `<div class="card">` + UI.table(['الرقم', 'المورد', 'التاريخ', 'الأصناف', 'الإجمالي', 'الحالة', 'إجراء'], os.map(o => [o.no, esc(D.supName(o.supplierId)), o.date, o.items.length, fmt(orderTotal(o)), o.status === 'مستلم' ? '<span class="badge b-g">مستلم</span>' : '<span class="badge b-o">مسودة</span>', `<button class="btn sm" data-act="orderPrint" data-id="${o.id}">🖨</button> ${o.status === 'مستلم' ? '' : `<button class="btn sm green" data-act="orderReceive" data-id="${o.id}">استلام</button>`} <button class="btn sm red" data-act="orderDel" data-id="${o.id}">🗑</button>`]), 'لا توجد أوامر — أنشئ أمراً من صفحة التنبيهات') + '</div>';
  }
});

/* ---------- reports: profit ---------- */
wrapMain('reports', {
  profit(sub, arg, st) {
    const db = Store.db, pk = st.period || 'month', f = D.period(pk), ss = D.sales(f), map = {};
    ss.forEach(s => s.items.forEach(i => { const r = map[i.id] = map[i.id] || { id: i.id, name: i.name, qty: 0, rev: 0, cost: 0 }; const line = i.qty * i.price - (s.discount && s.subtotal ? s.discount * (i.qty * i.price) / s.subtotal : 0); r.qty += i.qty; r.rev += line; r.cost += i.qty * (i.cost !== undefined ? i.cost : (medOf(i.id) || {}).cost || 0); }));
    const rows = Object.values(map).map(r => ({ ...r, p: r.rev - r.cost, mg: r.rev ? (r.rev - r.cost) / r.rev * 100 : 0 })), byP = [...rows].sort((a, b) => b.p - a.p), byQ = [...rows].sort((a, b) => b.qty - a.qty);
    const slow = db.meds.filter(m => m.qty > 0 && !m.wasted).map(m => ({ m, sold: (map[m.id] || {}).qty || 0, val: m.qty * m.cost })).filter(x => x.sold <= 1).sort((a, b) => b.val - a.val).slice(0, 15);
    const bar = `<div class="toolbar">${PERIODS.filter(p => p[0] !== 'custom').map(p => `<span class="chip ${pk === p[0] ? 'on' : ''}" data-act="setSt" data-k="period" data-v="${p[0]}">${p[1]}</span>`).join('')}</div>`, T = rs => rs.reduce((a, r) => a + r.p, 0);
    return head('الأرباح والأصناف', xbar('profit-report')) + bar + `<div class="grid g3" style="margin-bottom:14px">${UI.stat('💰', 'g', 'إجمالي الربح', fmt(T(rows)))}${UI.stat('🧾', 'b', 'أصناف مباعة', int(rows.length))}${UI.stat('🐌', 'o', 'أصناف راكدة', int(slow.length))}</div>
    <div class="card" style="margin-bottom:14px"><b>ربح كل صنف</b>${UI.table(['الصنف', 'الكمية', 'الإيراد', 'التكلفة', 'الربح', 'الهامش'], byP.slice(0, 40).map(r => [esc(r.name), r.qty, fmt(r.rev), fmt(r.cost), `<span class="${r.p < 0 ? 't-r' : 't-g'}">${fmt(r.p)}</span>`, r.mg.toFixed(1) + '%']), 'لا توجد مبيعات في الفترة')}</div>
    <div class="grid g2"><div class="card"><b>🏆 الأكثر مبيعاً</b>${UI.table(['الصنف', 'الكمية', 'الربح'], byQ.slice(0, 10).map(r => [esc(r.name), r.qty, fmt(r.p)]), 'لا توجد بيانات')}</div><div class="card"><b>🐌 الأصناف الراكدة</b>${UI.table(['الصنف', 'المخزون', 'المباع', 'قيمة راكدة'], slow.map(x => [esc(x.m.name), x.m.qty, x.sold, fmt(x.val)]), 'لا توجد أصناف راكدة')}</div></div>`;
  }
});

/* ---------- patients: debts, reminders, profile extras ---------- */
const waLink = (ph, msg) => 'https://wa.me/' + String(ph || '').replace(/^0/, '964').replace(/\D/g, '') + '?text=' + encodeURIComponent(msg);
const smsLink = (ph, msg) => 'sms:' + (ph || '') + '?body=' + encodeURIComponent(msg);
sideLink('patients', [['debts', 'الديون والآجل', '💳'], ['reminders', 'تذكيرات العلاج المزمن', '🔔']]);
Actions.debtPay = el => {
  const name = el.dataset.name, bal = Debt.balance(name); if (bal <= 0) return UI.toast('لا يوجد دين', 'err');
  UI.modal({ title: 'تسديد دين — ' + esc(name), ok: 'تسديد', body: `<div class="note"><p>الرصيد المستحق: <b>${fmt(bal)}</b></p></div>` + UI.field('المبلغ', 'amount', { type: 'number', value: bal, min: 1, required: 1 }), onSubmit: v => {
    let a = Number(v.amount); if (!(a > 0) || a > bal + 0.001) { UI.toast('المبلغ غير صحيح', 'err'); return false; }
    const paid = a, sh = Shift.current(); Debt.sales(name).filter(s => D.owed(s) > 0).sort((x, y) => x.date.localeCompare(y.date)).forEach(s => { const o = D.owed(s), t = Math.min(o, a); s.paidAmt = (s.paidAmt || 0) + t; if (D.owed(s) <= 0.001) s.paid = true; a -= t; });
    Store.db.repayments.unshift({ id: uid(), customer: name, amount: paid, date: dstr(), time: tstr(), shiftId: sh && sh.id }); Store.cash('sales', 'in', paid, 'تسديد دين ' + name); Store.log('تسديد دين', `${name} - ${fmt(paid)} د.ع`); save(); UI.toast('تم التسديد');
  } });
};
Actions.creditPay = el => { const s = Store.db.sales.find(x => x.id === el.dataset.id); Actions.debtPay({ dataset: { name: s.customer } }); };
Actions.debtLimit = el => { const p = Ext.patientByName(el.dataset.name); if (!p) return UI.toast('الحد الائتماني متاح للمرضى المسجلين فقط', 'err'); UI.modal({ title: 'الحد الائتماني — ' + esc(p.name), body: UI.field('الحد (د.ع) — 0 = غير محدود', 'l', { type: 'number', value: p.creditLimit || 0, min: 0 }), onSubmit: v => { p.creditLimit = Number(v.l) || 0; Store.log('حد ائتماني', `${p.name}: ${fmt(p.creditLimit)}`); save(); } }); };
Actions.debtRemind = el => {
  const name = el.dataset.name, p = Ext.patientByName(name), bal = Debt.balance(name), msg = `السلام عليكم ${name}، نذكّركم بوجود مبلغ مستحق ${fmt(bal)} د.ع لدى ${Store.db.settings.pharmacy}. شكراً لتعاونكم.`;
  Store.db.remLog.unshift({ id: uid(), kind: 'دين', who: name, date: dstr() }); Store.log('تذكير دين', name);
  UI.modal({ title: 'تذكير بالدين — ' + esc(name), noSubmit: true, body: `<div class="note"><p>${esc(msg)}</p></div><div style="display:flex;gap:8px;margin-top:10px"><a class="btn green" target="_blank" rel="noopener" href="${waLink(p && p.phone, msg)}">WhatsApp</a><a class="btn" href="${smsLink(p && p.phone, msg)}">SMS</a></div><small style="color:var(--mu)">روابط جاهزة (Stub) — تُفتح في تطبيق المراسلة${p && p.phone ? '' : ' · لا يوجد رقم هاتف مسجل'}</small>` });
};
Actions.debtPrint = el => { const name = el.dataset.name; Print.run(`<div class="pa4doc"><h1>كشف حساب — ${esc(name)}</h1>${document.querySelector('.stmt') ? document.querySelector('.stmt').innerHTML : ''}</div>`, 'pa4'); };
const statement = name => {
  const ev = [];
  Debt.sales(name).forEach(s => ev.push({ d: s.date, t: 'فاتورة آجلة #' + s.no, debit: s.total, credit: 0 }));
  Store.db.repayments.filter(r => r.customer === name).forEach(r => ev.push({ d: r.date, t: 'تسديد', debit: 0, credit: r.amount }));
  const legacy = Debt.sales(name).filter(s => s.paid && !(s.paidAmt)).reduce((a, s) => a + s.total, 0), rp = Store.db.repayments.filter(r => r.customer === name).reduce((a, r) => a + r.amount, 0);
  const pre = Debt.sales(name).reduce((a, s) => a + (s.paidAmt || (s.paid ? s.total : 0)), 0) - rp; if (pre > 0) ev.push({ d: '—', t: 'تسديدات سابقة', debit: 0, credit: pre });
  ev.sort((a, b) => a.d.localeCompare(b.d)); let bal = 0; return ev.map(e => { bal += e.debit - e.credit; return [e.d, e.t, e.debit ? fmt(e.debit) : '', e.credit ? fmt(e.credit) : '', fmt(bal)]; });
};
wrapMain('patients', {
  debts(sub, arg, st) {
    if (arg) { const name = decodeURIComponent(arg), p = Ext.patientByName(name), bal = Debt.balance(name);
      return head('كشف حساب: ' + esc(name), xbar('statement-' + name) + `<a class="btn sm" href="#/patients/debts">رجوع</a>`) + `<div class="grid g3" style="margin-bottom:14px">${UI.stat('💳', 'o', 'الرصيد المستحق', fmt(bal))}${UI.stat('🛡', 'b', 'الحد الائتماني', p && p.creditLimit ? fmt(p.creditLimit) : 'غير محدد')}${UI.stat('📞', 'g', 'الهاتف', esc((p && p.phone) || '—'))}</div><div style="margin-bottom:10px"><button class="btn primary" data-act="debtPay" data-name="${esc(name)}">تسديد</button> <button class="btn" data-act="debtLimit" data-name="${esc(name)}">حد ائتماني</button> <button class="btn amber" data-act="debtRemind" data-name="${esc(name)}">🔔 تذكير</button> <button class="btn" data-act="debtPrint" data-name="${esc(name)}">🖨 طباعة</button></div><div class="card stmt">` + UI.table(['التاريخ', 'البيان', 'مدين', 'دائن', 'الرصيد'], statement(name), 'لا توجد حركات') + '</div>'; }
    const q = (st.dq || '').toLowerCase(), cs = Debt.customers().filter(c => (c.balance > 0 || st.all) && c.name.toLowerCase().includes(q)), tot = Debt.customers().reduce((a, c) => a + c.balance, 0);
    return head('الديون والآجل', xbar('debts')) + `<div class="grid g3" style="margin-bottom:14px">${UI.stat('💳', 'o', 'إجمالي الديون', fmt(tot))}${UI.stat('👥', 'b', 'عملاء مدينون', int(Debt.customers().filter(c => c.balance > 0).length))}${UI.stat('✅', 'g', 'تسديدات مسجلة', int(Store.db.repayments.length))}</div><div class="card" style="margin-bottom:12px">${UI.search('dq', 'بحث عن عميل...', st)}<label style="margin-right:10px"><input type="checkbox" data-act="setSt" data-k="all" data-v="${st.all ? '' : '1'}" ${st.all ? 'checked' : ''}> عرض الجميع</label></div><div class="card">` +
      UI.table(['العميل', 'الدين', 'الحد الائتماني', 'أقدم استحقاق', 'إجراء'], cs.map(c => [`<b>${esc(c.name)}</b>`, `<span class="${c.balance > 0 ? 't-o' : ''}">${fmt(c.balance)}</span>${c.limit && c.balance > c.limit ? ' <span class="badge b-r">تجاوز</span>' : ''}`, c.limit ? fmt(c.limit) : '—', c.oldest || '—', `<a class="btn sm" href="#/patients/debts/${encodeURIComponent(c.name)}">كشف حساب</a> <button class="btn sm green" data-act="debtPay" data-name="${esc(c.name)}">تسديد</button> <button class="btn sm amber" data-act="debtRemind" data-name="${esc(c.name)}">تذكير</button>`]), 'لا توجد ديون') + '</div>';
  },
  reminders() {
    const all = Chronic.all();
    return head('تذكيرات العلاج المزمن', xbar('chronic-reminders')) + `<div class="card">` + UI.table(['المريض', 'الدواء', 'آخر صرف', 'موعد التجديد', 'الحالة', 'إرسال'], all.map(x => { const msg = `مرحباً ${x.patient.name}، حان موعد تجديد علاجكم ${x.c.drug} من ${Store.db.settings.pharmacy}.`; return [`<a href="#/patients/${x.patient.id}">${esc(x.patient.name)}</a>`, esc(x.c.drug), x.c.last, x.next, x.days < 0 ? `<span class="badge b-r">متأخر ${-x.days} يوم</span>` : x.days <= 3 ? `<span class="badge b-o">بعد ${x.days} يوم</span>` : `<span class="badge b-g">بعد ${x.days} يوم</span>`, `<a class="btn sm green" target="_blank" rel="noopener" href="${waLink(x.patient.phone, msg)}">WhatsApp</a> <a class="btn sm" href="${smsLink(x.patient.phone, msg)}">SMS</a> <button class="btn sm primary" data-act="chronicRenew" data-p="${x.patient.id}" data-id="${x.c.id}">تم التجديد</button>`]; }), 'لا توجد علاجات مزمنة مسجلة') + '</div>';
  }
});
Actions.chronicRenew = el => { const p = Store.db.patients.find(x => x.id === el.dataset.p), c = p.chronic.find(x => x.id === el.dataset.id); c.last = dstr(); Store.log('تجديد علاج مزمن', `${p.name}: ${c.drug}`); save(); UI.toast('تم تسجيل التجديد'); };
Actions.chronicAdd = el => UI.modal({ title: 'علاج مزمن', body: UI.field('الدواء', 'drug', { required: 1 }) + UI.field('التكرار (أيام)', 'every', { type: 'number', value: 30, min: 1, required: 1 }) + UI.field('آخر صرف', 'last', { type: 'date', value: dstr(), required: 1 }) + UI.field('ملاحظات', 'notes'), onSubmit: v => { const p = Store.db.patients.find(x => x.id === el.dataset.p); (p.chronic = p.chronic || []).push({ id: uid(), drug: v.drug, every: Number(v.every), last: v.last, notes: v.notes }); save(); } });
Actions.chronicDel = el => { const p = Store.db.patients.find(x => x.id === el.dataset.p); p.chronic = p.chronic.filter(c => c.id !== el.dataset.id); save(); };
Actions.rxAdd = el => UI.modal({ title: 'وصفة طبية جديدة', body: UI.field('الطبيب', 'doctor') + UI.field('الأدوية', 'items', { required: 1 }) + UI.field('التاريخ', 'date', { type: 'date', value: dstr() }) + UI.field('ملاحظات', 'notes', { area: 1 }), onSubmit: v => { const p = Store.db.patients.find(x => x.id === el.dataset.p); (p.prescriptions = p.prescriptions || []).unshift({ id: uid(), date: v.date, doctor: v.doctor, items: v.items, notes: v.notes }); Store.log('وصفة طبية', p.name); save(); } });
Actions.ptAllergy = el => { const p = Store.db.patients.find(x => x.id === el.dataset.p); UI.modal({ title: 'الحساسية', body: UI.field('الحساسية (مفصولة بفواصل)', 'a', { value: p.allergies, ph: 'البنسلين، الأسبرين' }), onSubmit: v => { p.allergies = v.a.trim(); save(); } }); };
Actions.ptPoints = el => { const p = Store.db.patients.find(x => x.id === el.dataset.p); UI.modal({ title: 'نقاط الولاء', body: UI.field('الرصيد الحالي', 'pts', { type: 'number', value: p.points || 0, min: 0 }), onSubmit: v => { p.points = Math.max(0, Math.floor(Number(v.pts) || 0)); save(); } }); };
const _patMain = Pages.patients.main;
Pages.patients.main = function (sub, arg, st) {
  const h = _patMain.call(this, sub, arg, st), p = Store.db.patients.find(x => x.id === sub); if (!p) return h;
  const tr = Loyalty.tier(p), bal = Debt.balance(p.name), ch = (p.chronic || []).map(c => Chronic.all().find(x => x.c.id === c.id)).filter(Boolean);
  const extra = `<div class="grid g3" style="margin-top:14px">${UI.stat('🏅', 'g', 'فئة الولاء', `<span style="color:${tr.c}">${tr.n}</span>`, tr.pct ? 'خصم ' + tr.pct + '%' : 'بدون خصم')}${UI.stat('🎁', 'b', 'نقاط الولاء', int(p.points || 0), `= ${fmt((p.points || 0) * Store.db.settings.pointValue)} د.ع`)}${UI.stat('💳', 'o', 'الدين', fmt(bal), p.creditLimit ? 'الحد ' + fmt(p.creditLimit) : '')}</div>
  <div class="card" style="margin-top:14px;border-right:4px solid ${p.allergies ? '#ef4444' : 'var(--bd)'}"><div style="display:flex;justify-content:space-between"><b>⚠ الحساسية</b><button class="btn sm" data-act="ptAllergy" data-p="${p.id}">✎</button></div><p>${esc(p.allergies || 'لا توجد حساسية مسجلة')}</p></div>
  <div class="card" style="margin-top:14px"><div style="display:flex;justify-content:space-between"><b>💊 العلاجات المزمنة</b><button class="btn sm primary" data-act="chronicAdd" data-p="${p.id}">＋</button></div>${UI.table(['الدواء', 'كل (يوم)', 'آخر صرف', 'التجديد', 'تذكير', ''], ch.map(x => [esc(x.c.drug), x.c.every, x.c.last, x.next + (x.days < 0 ? ' <span class="badge b-r">متأخر</span>' : x.days <= 3 ? ' <span class="badge b-o">قريب</span>' : ''), `<a class="btn sm green" target="_blank" rel="noopener" href="${waLink(p.phone, 'حان موعد تجديد علاجكم ' + x.c.drug)}">WhatsApp</a> <a class="btn sm" href="${smsLink(p.phone, 'حان موعد تجديد علاجكم ' + x.c.drug)}">SMS</a>`, `<button class="btn sm primary" data-act="chronicRenew" data-p="${p.id}" data-id="${x.c.id}">تم التجديد</button> <button class="btn sm red" data-act="chronicDel" data-p="${p.id}" data-id="${x.c.id}">🗑</button>`]), 'لا توجد علاجات مزمنة')}</div>
  <div class="card" style="margin-top:14px"><div style="display:flex;justify-content:space-between"><b>📝 سجل الوصفات</b><button class="btn sm primary" data-act="rxAdd" data-p="${p.id}">＋ وصفة</button></div>${UI.table(['التاريخ', 'الطبيب', 'الأدوية', 'ملاحظات'], (p.prescriptions || []).map(r => [r.date, esc(r.doctor || '—'), esc(r.items), esc(r.notes || '')]), 'لا توجد وصفات')}</div>
  <div style="margin-top:10px"><button class="btn sm" data-act="ptPoints" data-p="${p.id}">تعديل النقاط</button> <a class="btn sm" href="#/patients/debts/${encodeURIComponent(p.name)}">كشف الحساب</a></div>`;
  return h + extra;
};
const patForm2 = p => UI.field('الاسم', 'name', { required: 1, value: p && p.name }) + UI.field('العمر', 'age', { type: 'number', value: p && p.age }) + UI.field('الهاتف', 'phone', { value: p && p.phone }) + UI.field('الحساسية', 'allergies', { value: p && p.allergies, ph: 'مثال: البنسلين' }) + UI.field('الحد الائتماني (د.ع)', 'creditLimit', { type: 'number', min: 0, value: p ? p.creditLimit || 0 : 0 }) + UI.field('ملاحظات', 'notes', { area: 1, value: p && p.notes });
Actions.patAdd = () => UI.modal({ title: 'إضافة مريض', body: patForm2(), onSubmit: v => { const id = 'pt' + uid(); Store.db.patients.unshift({ id, name: v.name.trim(), age: v.age, phone: v.phone, notes: v.notes, history: [], allergies: v.allergies, creditLimit: Number(v.creditLimit) || 0, chronic: [], prescriptions: [], points: 0, spent: 0 }); Store.log('إضافة مريض', v.name); save(); location.hash = '#/patients/' + id; } });
Actions.patEdit = el => { const p = Store.db.patients.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل المريض', body: patForm2(p), onSubmit: v => { Object.assign(p, { name: v.name.trim(), age: v.age, phone: v.phone, notes: v.notes, allergies: v.allergies, creditLimit: Number(v.creditLimit) || 0 }); Store.log('تعديل مريض', p.name); save(); } }); };

/* ---------- employees: users ---------- */
Actions.userAdd = () => UI.modal({ title: 'مستخدم جديد', body: UI.field('الاسم', 'name', { required: 1 }) + UI.field('الصلاحية', 'role', { options: Object.entries(ROLES).map(([k, r]) => [k, r.label]) }) + UI.field('PIN (4 أرقام)', 'pin', { required: 1 }), onSubmit: v => { if (!/^\d{4}$/.test(v.pin)) { UI.toast('الرمز يجب أن يكون 4 أرقام', 'err'); return false; } Store.db.users.push({ id: 'u' + uid(), name: v.name, username: v.name, role: v.role, pin: v.pin }); Store.log('مستخدم جديد', v.name); save(); } });
Actions.userDel = el => { const db = Store.db; if (el.dataset.id === db.session.userId) return UI.toast('لا يمكن حذف المستخدم الحالي', 'err'); db.users = db.users.filter(u => u.id !== el.dataset.id); save(); };
wrapMain('employees', {
  users() {
    const us = Store.db.users;
    return head('المستخدمون والصلاحيات', `<button class="btn sm primary" data-act="userAdd">＋ مستخدم</button>`) + `<div class="grid g3" style="margin-bottom:14px">${Object.entries(ROLES).map(([k, r]) => `<div class="card"><b>${r.label}</b><p>${r.desc}</p><small>${r.tabs === '*' ? 'كل الأقسام' : r.tabs.length + ' أقسام'}</small></div>`).join('')}</div><div class="card">` + UI.table(['المستخدم', 'الصلاحية', 'الحالة', ''], us.map(u => [esc(u.name), ROLES[u.role].label, u.id === Store.db.session.userId ? '<span class="badge b-g">الحالي</span>' : '', `<button class="btn sm red" data-act="userDel" data-id="${u.id}">🗑</button>`])) + '</div>';
  }
});

/* ---------- system page ---------- */
Actions.backup = () => { const db = Store.db; db.lastBackup = dstr() + ' ' + tstr(); Store.save(); Export.dl(new Blob([JSON.stringify(db)], { type: 'application/json' }), 'olivia-backup-' + dstr() + '.json'); Store.log('نسخ احتياطي', 'تصدير JSON'); UI.toast('تم تنزيل النسخة الاحتياطية'); };
Actions.restore = el => {
  const f = el.files[0]; if (!f) return; const r = new FileReader();
  r.onload = () => { try { const d = JSON.parse(r.result); if (!d.meds || !d.sales) throw 0; Store.db = d; Migrate(d); Store.save(); Store.log('استعادة نسخة', f.name); location.hash = '#/dashboard'; App.render(); UI.toast('تمت استعادة النسخة الاحتياطية'); } catch (e) { UI.toast('ملف النسخة غير صالح', 'err'); } }; r.readAsText(f);
};
Actions.darkToggle = () => { Actions.dark(); App.render(); };
Actions.sysSave = el => { Store.db.settings.pharmacy = document.getElementById('sysName').value.trim() || 'صيدلية أوليفيا'; Store.db.settings.loyaltyRate = Number(document.getElementById('sysLoy').value) || 5000; Store.save(); UI.toast('تم الحفظ'); };
Actions.swClear = async () => { if (window.caches) (await caches.keys()).forEach(k => caches.delete(k)); UI.toast('تم مسح الكاش'); };
wrapMain('help', {
  system() {
    const db = Store.db, dk = document.body.classList.contains('dark'), sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    return head('إعدادات النظام') + `<div class="grid g2"><div class="card"><b>💾 النسخ الاحتياطي والاستعادة</b><p>آخر نسخة: ${db.lastBackup || 'لا يوجد'}</p><button class="btn primary" data-act="backup">⬇ تصدير نسخة (JSON)</button> <label class="btn">⬆ استعادة من ملف<input type="file" accept=".json,application/json" data-change="restore" hidden></label></div>
    <div class="card"><b>🌙 المظهر</b><p>الوضع الليلي: ${dk ? 'مفعّل' : 'متوقف'}</p><button class="btn" data-act="darkToggle">تبديل الوضع الليلي</button></div>
    <div class="card"><b>📶 العمل دون اتصال (PWA)</b><p>${navigator.onLine ? '🟢 متصل' : '📴 دون اتصال'} · خدمة الخلفية: ${sw ? 'تعمل (التطبيق متاح دون إنترنت)' : 'غير مفعلة (تتطلب http/https)'}</p><button class="btn" data-act="swClear">مسح الكاش</button></div>
    <div class="card"><b>⚙ الصيدلية</b><div class="field"><label>اسم الصيدلية</label><input class="inp" id="sysName" value="${esc(db.settings.pharmacy)}"></div><div class="field"><label>د.ع لكل نقطة ولاء مكتسبة</label><input class="inp" id="sysLoy" type="number" value="${db.settings.loyaltyRate}"></div><div class="field"><label>شكل لوحة التحكم</label><select class="inp" data-change="dashStyle"><option value="new"${(db.settings.dashStyle || 'new') === 'new' ? ' selected' : ''}>الجديد</option><option value="classic"${db.settings.dashStyle === 'classic' ? ' selected' : ''}>الكلاسيكي</option></select></div><div class="field"><label>تصميم الواجهات</label><select class="inp" data-change="uiStyle"><option value="new"${(db.settings.uiStyle || 'new') === 'new' ? ' selected' : ''}>التصميم الجديد</option><option value="classic"${db.settings.uiStyle === 'classic' ? ' selected' : ''}>الكلاسيكي</option></select></div><button class="btn primary" data-act="sysSave">حفظ</button> <a class="btn" href="#/inventory/settings">إعدادات المخزون</a></div>
    <div class="card"><b>🏪 الفروع</b>${UI.table(['الفرع', 'الهاتف', ''], db.branches.map(b => [esc(b.name) + (b.id === db.settings.branch ? ' ✔' : ''), esc(b.phone || '—'), '']))}<button class="btn primary" data-act="branchAdd" style="margin-top:8px">＋ فرع</button> <button class="btn" data-act="branchSwitch">تبديل الفرع</button></div>
    <div class="card"><b>⚠ إعادة الضبط</b><p>حذف كل البيانات والعودة للبيانات التجريبية.</p><button class="btn red" data-act="resetDb">إعادة ضبط</button></div></div>`;
  }
});

/* ---------- role enforcement on actions ---------- */
Object.keys(Actions).forEach(k => { const f = Actions[k]; Actions[k] = function (...a) { if (Store.db && Store.db.session && !Ext.canAct(k)) return UI.toast('ليس لديك صلاحية لهذا الإجراء', 'err'); return f.apply(this, a); }; });

/* ---------- start-up: post recurring, register SW ---------- */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
