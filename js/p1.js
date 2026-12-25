/* Dashboard, POS, Inventory */
const medOf = id => Store.db.meds.find(m => m.id === id);
const stateBadge = s => ({ ok: '<span class="badge b-g">متوفر</span>', near: '<span class="badge b-o">قريب الانتهاء</span>', low: '<span class="badge b-o">منخفض</span>', out: '<span class="badge b-r">نفد</span>', expired: '<span class="badge b-r">منتهي</span>' }[s]);

/* ================= Dashboard ================= */
function chartSeries(range, metric) {
  const val = f => { const p = D.profit(f); return metric === 'profit' ? p.net : p.revenue; };
  const out = [];
  if (range === 'week' || range === 'month') {
    const n = range === 'week' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) { const d = dstr(-i); out.push([d.slice(5), val(x => x === d)]); }
  } else {
    const y = new Date().getFullYear();
    for (let m = 1; m <= 12; m++) { const pre = y + '-' + String(m).padStart(2, '0'); out.push([String(m), val(x => x.slice(0, 7) === pre)]); }
  }
  return out;
}
Pages.dashboard = {
  main(sub, arg, st) {
    const db = Store.db, inv = D.inv(), today = D.period('today'), pr = D.profit(today);
    const returns = db.sales.filter(s => s.returned && today(s.date)).reduce((a, s) => a + s.total, 0);
    const margin = pr.revenue ? (pr.net / pr.revenue * 100) : 0;
    const range = st.range || 'week', metric = st.metric || 'sales';
    const ser = chartSeries(range, metric), mx = Math.max(1, ...ser.map(s => Math.abs(s[1])));
    const total = Math.max(1, inv.total), pct = n => Math.round(n / total * 100);
    const donut = `conic-gradient(#10b981 0 ${pct(inv.ok - inv.near)}%, #3b82f6 0 ${pct(inv.ok - inv.near) + pct(inv.near)}%, #f59e0b 0 ${pct(inv.ok) + pct(inv.low)}%, #ef4444 0 100%)`;
    const h = new Date().getHours();
    return `<div style="margin:-22px -26px 0"><div class="hero"><div style="display:flex;align-items:center;gap:14px"><div class="stat sico c-g" style="width:56px;height:56px;border-radius:16px;display:grid;place-items:center;font-size:26px">▦</div><div><h1>${h < 12 ? '☀️ صباح الخير' : '🌙 مساء الخير'}</h1><span class="live">● LIVE</span> <span class="badge b-m">غير مرتبط</span></div></div><div style="display:flex;gap:8px"><button class="btn green" data-act="refresh">⟳</button><button class="btn" data-act="goSmart">❓</button></div></div></div>
    <div class="toolbar" style="margin-top:20px"><button class="btn blue" data-act="go" data-to="#/pos">🧾 بيع جديد</button><button class="btn green" data-act="go" data-to="#/inventory/add">➕ إضافة دواء</button><button class="btn purple" style="background:var(--purl);color:var(--pur)" data-act="go" data-to="#/reports">📊 التقارير</button><button class="btn amber" data-act="go" data-to="#/cash">💼 الصندوق</button><button class="btn" style="background:#e8f1ff;color:#3b82f6" data-act="phone">📱 ربط الهاتف</button><button class="btn blue" data-act="checkUpd">🔄 التحقق من التحديثات</button></div>
    <div class="grid g5" style="margin-bottom:16px">
      ${UI.stat('🏦', 'c-p', 'الرصيد المتوفر في الخزينة الرئيسية', cur(Store.box('main').balance), 'إجمالي المبالغ المرحلة')}
      ${UI.stat('🏦', 'c-p', 'الإيرادات اليومية', cur(pr.revenue), 'إجمالي المبيعات')}
      ${UI.stat('📈', 'c-g', 'صافي الأرباح', cur(pr.net), margin.toFixed(1) + '% هامش ربح')}
      ${UI.stat('🛍', 'c-o', 'عدد المبيعات', int(pr.count), 'عملية بيع ناجحة')}
      ${UI.stat('🧾', 'c-pk', 'متوسط الطلب', cur(pr.count ? pr.revenue / pr.count : 0), 'للفاتورة الواحدة')}</div>
    <div class="split" style="grid-template-columns:1fr 1.15fr;margin-bottom:16px">
      <div class="card"><div class="page-head"><h3 style="margin:0">🗂 حالة المخزون</h3><span class="badge b-b">الآن</span></div>
        <div class="grid g2">
          <div class="card stat row">${'<div class="sico c-b">💊</div>'}<div><div class="lbl">إجمالي الأدوية</div><b>${inv.total}</b></div></div>
          <div class="card stat row"><div class="sico c-g">☰</div><div><div class="lbl">الكمية الكلية</div><b>${int(inv.units)}</b></div></div>
          <div class="card stat row" style="background:var(--redl)"><div class="sico c-r">✖</div><div><div class="lbl">منتهية الصلاحية</div><b class="t-r">${inv.expired}</b></div></div>
          <div class="card stat row" style="background:var(--orgl)"><div class="sico c-o">⌛</div><div><div class="lbl">قريبة الانتهاء</div><b class="t-o">${inv.near}</b></div></div>
          <div class="card stat row" style="background:var(--orgl)"><div class="sico c-o">📋</div><div><div class="lbl">مخزون منخفض</div><b class="t-o">${inv.low}</b></div></div>
          <div class="card stat row" style="background:var(--redl)"><div class="sico c-r">🚫</div><div><div class="lbl">نفد المخزون</div><b class="t-r">${inv.out}</b></div></div>
        </div></div>
      <div class="card"><div class="page-head"><h3 style="margin:0">🏛 نظرة مالية</h3><span class="badge b-g">اليوم</span></div>
        ${[['📈', 'c-g', 'المبيعات', pr.revenue], ['↩', 'c-r', 'إجمالي المرتجعات', returns], ['📉', 'c-r', 'المصاريف', pr.exp]].map(r => `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0"><span style="display:flex;gap:12px;align-items:center"><span class="sico ${r[1]}" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center">${r[0]}</span>${r[2]}</span><b>${fmt(r[3])}</b></div>`).join('')}
        <hr style="border:0;border-top:1px solid var(--bd)"><div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px"><b style="font-size:16px">💼 صافي الربح</b><b class="t-g" style="font-size:18px">${fmt(pr.net)}</b></div></div></div>
    <div class="split" style="grid-template-columns:.8fr 1.2fr">
      <div class="card"><h3 style="margin:0">🟠 حالة المخزون الصحي</h3><div class="donut" style="background:${donut}"><b>${pct(inv.out + inv.expired + inv.low)}%</b></div>
        <div class="legend"><span><i style="background:#10b981"></i>متوفر (${inv.ok - inv.near})</span><span><i style="background:#3b82f6"></i>قريب (${inv.near})</span><span><i style="background:#f59e0b"></i>منخفض (${inv.low})</span><span><i style="background:#ef4444"></i>نفد/منتهي (${inv.out + inv.expired})</span></div></div>
      <div class="card"><div class="page-head"><h3 style="margin:0">📈 الأداء المالي</h3>
        <div class="tabs"><span class="chip ${range === 'week' ? 'on' : ''}" data-act="setSt" data-k="range" data-v="week">أسبوع</span><span class="chip ${range === 'month' ? 'on' : ''}" data-act="setSt" data-k="range" data-v="month">شهر</span><span class="chip ${range === 'year' ? 'on' : ''}" data-act="setSt" data-k="range" data-v="year">سنة</span>
        <span class="chip ${metric === 'sales' ? 'on' : ''}" data-act="setSt" data-k="metric" data-v="sales">المبيعات</span><span class="chip ${metric === 'profit' ? 'on' : ''}" data-act="setSt" data-k="metric" data-v="profit">الأرباح</span></div></div>
        <div class="bars">${ser.map(s => `<div title="${fmt(s[1])}"><i style="height:${Math.max(2, Math.abs(s[1]) / mx * 100)}%;${s[1] < 0 ? 'background:var(--red)' : ''}"></i><span>${s[0]}</span></div>`).join('')}</div></div></div>`;
  }
};
Actions.go = el => location.hash = el.dataset.to;
Actions.setSt = el => { App.state[el.dataset.k] = el.dataset.v; App.render(); };
Actions.refresh = () => { App.render(); UI.toast('تم تحديث البيانات'); };
Actions.phone = () => UI.modal({ title: '📱 ربط الهاتف', noSubmit: true, body: '<p>امسح رمز الاستجابة السريعة من تطبيق Olivia على هاتفك لربط الجهاز.</p><div class="empty"><div class="eico">▦</div>رمز الربط: OLV-' + Math.floor(100000 + Math.random() * 899999) + '</div>' });
Actions.checkUpd = () => UI.toast('أنت تستخدم أحدث إصدار (v1.0)');

/* ================= POS ================= */
function posTotals() {
  const p = Store.db.pos, sub = p.cart.reduce((a, c) => a + c.qty * c.price, 0);
  let disc = p.mode === 'pct' ? sub * (Number(p.disc) || 0) / 100 : (Number(p.disc) || 0);
  disc = Math.min(Math.max(disc, 0), sub);
  return { sub, disc, total: sub - disc };
}
Pages.pos = {
  full(sub, arg, st) {
    const db = Store.db, p = db.pos, t = posTotals(), q = (st.q || '').trim().toLowerCase();
    const res = q ? db.meds.filter(m => m.name.toLowerCase().includes(q) || m.barcode.includes(q)).slice(0, 8) : [];
    const cart = p.cart.map((c, i) => `<tr><td>${i + 1}</td><td><b>${esc(c.name)}</b></td><td><span style="display:inline-block;width:16px;height:16px;border-radius:50%;background:${c.color}"></span></td><td>${esc(c.type)}</td><td>${c.expiry}</td>
      <td><span class="qty"><button class="ibtn c-g" data-act="posQty" data-id="${c.id}" data-d="-1">−</button><input class="inp" type="number" min="1" value="${c.qty}" data-change="posQtySet" data-id="${c.id}"><button class="ibtn c-g" data-act="posQty" data-id="${c.id}" data-d="1">+</button></span></td>
      <td>${fmt(c.price)}</td><td><b>${fmt(c.qty * c.price)}</b></td><td><button class="ibtn c-r" data-act="posDel" data-id="${c.id}">🗑</button></td></tr>`).join('');
    const dis = p.cart.length ? '' : 'disabled';
    return `<div class="pos-bar"><div style="display:flex;gap:10px;align-items:center"><button class="pill" data-act="posNew">＋ فاتورة جديدة</button><span class="pill">${String(p.no).padStart(6, '0')} 🧾</span><span style="font-weight:700">#${String(p.no).padStart(6, '0')} ⌄</span></div><button class="btn" style="background:transparent;color:#fff;border-color:#fff" data-act="posLog">🧾 سجل المبيعات</button></div>
    <div class="pos-wrap"><div class="pos-search"><div class="bc"><span>▦</span><input id="bc" data-enter="posBarcode" placeholder="مسح الباركود..." autocomplete="off"></div>
      <div class="search"><span>🔍</span><input id="q-q" data-model="q" value="${esc(st.q || '')}" placeholder="ابحث عن اسم الصنف..." autocomplete="off"></div>
      <button class="btn dark" data-act="posAnalyze" style="background:var(--pur);border-color:var(--pur)">✦ تحليل ذكي</button><button class="btn dark" data-act="posDose">💊 حاسبة الجرعة</button>
      <button class="btn ${p.fast ? 'primary' : 'green'}" data-act="posFast">⚡ سريع</button><button class="btn" data-act="posPatient">👤 ${p.patient ? esc(p.patient) : 'مريض مسجل'}</button>
      ${res.length ? `<div class="dropdown">${res.map(m => `<div data-act="posAdd" data-id="${m.id}"><span><b>${esc(m.name)}</b> <small class="t-r">${stateBadge(D.medState(m)) ? '' : ''}</small></span><span>${m.qty} متوفر · ${fmt(m.price)} د.ع</span></div>`).join('')}</div>` : ''}</div>
    <div class="cartbox"><table><thead><tr><th>#</th><th>الدواء</th><th>اللون</th><th>النوع</th><th>تاريخ الانتهاء</th><th>الكمية</th><th>سعر بيع المفرد</th><th>الإجمالي</th><th>حذف</th></tr></thead><tbody>${cart}</tbody></table>${p.cart.length ? '' : '<div class="empty" style="padding-top:150px">السلة فارغة</div>'}</div>
    <div class="pos-foot"><div class="total-box">🧾 الإجمالي: ${fmt(t.total)} د.ع</div>
      <div class="disc-box"><b style="color:#d97706">خصم</b><button class="btn sm ${p.disc == 5 && p.mode === 'pct' ? 'on' : ''}" data-act="posPreset" data-v="5">5%</button><button class="btn sm ${p.disc == 10 && p.mode === 'pct' ? 'on' : ''}" data-act="posPreset" data-v="10">10%</button><button class="btn sm ${p.disc == 15 && p.mode === 'pct' ? 'on' : ''}" data-act="posPreset" data-v="15">15%</button><button class="btn sm" data-act="posPreset" data-v="0">0</button>
        <input class="inp" type="number" min="0" value="${p.disc || ''}" placeholder="القيمة" data-change="posDisc"><button class="btn sm ${p.mode === 'val' ? 'on' : ''}" data-act="posMode" data-v="val">د.ع</button><button class="btn sm ${p.mode === 'pct' ? 'on' : ''}" data-act="posMode" data-v="pct">%</button></div>
      <div style="flex:1"></div>
      <button class="btn" ${dis} data-act="posSell" data-kind="cash">⚡ بيع مباشر</button><button class="btn" ${dis} data-act="posSell" data-kind="print">🖨 بيع + طباعة</button><button class="btn" ${dis} data-act="posSell" data-kind="credit">💳 بيع بالأجل</button><button class="btn" ${dis} data-act="posClear">🧹 مسح</button></div></div>`;
  },
  mounted() { const b = $('#bc'); if (b && !document.querySelector('.modal-bg') && !(document.activeElement && document.activeElement.id === 'q-q')) b.focus(); }
};
Actions.posAdd = el => {
  const db = Store.db, p = db.pos, m = medOf(el.dataset.id); if (!m) return;
  if (D.medState(m) === 'expired') return UI.toast('الصنف منتهي الصلاحية ولا يمكن بيعه', 'err');
  const ex = p.cart.find(c => c.id === m.id), q = (ex ? ex.qty : 0) + 1;
  if (q > m.qty) return UI.toast('الكمية غير متوفرة في المخزن', 'err');
  if (ex) ex.qty = q; else p.cart.push({ id: m.id, name: m.name, color: m.color, type: m.type, expiry: m.expiry, qty: 1, price: m.price });
  App.state.q = ''; save();
};
Actions.posBarcode = el => {
  const v = el.value.trim(); if (!v) return;
  const m = Store.db.meds.find(x => x.barcode === v) || Store.db.meds.find(x => x.name.toLowerCase().includes(v.toLowerCase()));
  if (!m) return UI.toast('لم يتم العثور على الصنف', 'err');
  Actions.posAdd({ dataset: { id: m.id } });
};
Actions.posQty = el => { const c = Store.db.pos.cart.find(x => x.id === el.dataset.id), m = medOf(el.dataset.id); const q = c.qty + Number(el.dataset.d); if (q < 1) return; if (q > m.qty) return UI.toast('الكمية غير متوفرة', 'err'); c.qty = q; save(); };
Actions.posQtySet = el => { const c = Store.db.pos.cart.find(x => x.id === el.dataset.id), m = medOf(el.dataset.id); let q = Math.floor(Number(el.value)) || 1; if (q > m.qty) { q = m.qty; UI.toast('تم ضبط الكمية على المتوفر', 'err'); } c.qty = Math.max(1, q); save(); };
Actions.posDel = el => { const p = Store.db.pos; p.cart = p.cart.filter(c => c.id !== el.dataset.id); save(); };
Actions.posClear = () => { const p = Store.db.pos; p.cart = []; p.disc = 0; save(); };
Actions.posNew = () => { Actions.posClear(); UI.toast('فاتورة جديدة'); };
Actions.posPreset = el => { const p = Store.db.pos; p.mode = 'pct'; p.disc = Number(el.dataset.v); save(); };
Actions.posMode = el => { Store.db.pos.mode = el.dataset.v; save(); };
Actions.posDisc = el => { Store.db.pos.disc = Math.max(0, Number(el.value) || 0); save(); };
Actions.posFast = () => { const p = Store.db.pos; p.fast = !p.fast; save(); UI.toast(p.fast ? 'تم تفعيل البيع السريع (بدون تأكيد)' : 'تم إيقاف البيع السريع'); };
Actions.posPatient = () => UI.modal({
  title: 'ربط مريض مسجل', body: UI.field('المريض', 'patient', { options: [['', '— بدون —'], ...Store.db.patients.map(p => [p.name, p.name])], value: Store.db.pos.patient }),
  onSubmit: v => { Store.db.pos.patient = v.patient; save(); }
});
Actions.posAnalyze = () => {
  const c = Store.db.pos.cart;
  if (!c.length) return UI.toast('أضف أدوية إلى السلة أولاً', 'err');
  const notes = []; const names = c.map(x => x.name.toLowerCase());
  if (names.some(n => n.includes('aspirin')) && names.some(n => n.includes('brufen') || n.includes('cataflam'))) notes.push('⚠ تداخل: الأسبرين مع مضادات الالتهاب غير الستيرويدية يزيد خطر النزيف.');
  if (names.some(n => n.includes('augmentin')) && names.some(n => n.includes('amoxil'))) notes.push('⚠ تكرار: مضادان حيويان من نفس العائلة (بنسلينات).');
  const pt = Store.db.patients.find(p => p.name === Store.db.pos.patient); if (pt && pt.notes) notes.push('ℹ ملاحظة المريض: ' + pt.notes);
  UI.modal({ title: '✦ تحليل ذكي للسلة', noSubmit: true, body: `<p>تم تحليل ${c.length} صنف.</p>${notes.length ? notes.map(n => `<div class="note" style="margin-bottom:8px"><p>${esc(n)}</p></div>`).join('') : '<div class="note"><p>✅ لا توجد تداخلات دوائية معروفة.</p></div>'}` });
};
Actions.posDose = () => UI.modal({
  title: '💊 حاسبة الجرعة', ok: 'احسب', body: UI.field('وزن المريض (كغم)', 'w', { type: 'number', required: 1, value: 20 }) + UI.field('الجرعة (ملغم/كغم/يوم)', 'd', { type: 'number', required: 1, value: 15 }) + UI.field('عدد الجرعات يومياً', 'n', { type: 'number', required: 1, value: 3 }),
  onSubmit: v => { const total = v.w * v.d; UI.modal({ title: 'نتيجة الحساب', noSubmit: true, body: `<p>الجرعة اليومية: <b>${total.toFixed(1)} ملغم</b><br>كل جرعة: <b>${(total / v.n).toFixed(1)} ملغم</b></p>` }); return true; }
});
Actions.posSell = el => {
  const kind = el.dataset.kind, p = Store.db.pos; if (!p.cart.length) return;
  if (kind === 'credit') return UI.modal({ title: 'بيع بالأجل', ok: 'تأكيد البيع الآجل', body: UI.field('اسم العميل / المريض', 'customer', { required: 1, value: p.patient, ph: 'اسم العميل' }) , onSubmit: v => { completeSale('credit', v.customer); } });
  completeSale(kind, p.patient || 'عميل نقدي');
};
function completeSale(kind, customer) {
  const db = Store.db, p = db.pos, t = posTotals();
  const items = p.cart.map(c => ({ ...c }));
  const cost = items.reduce((a, i) => a + i.qty * ((medOf(i.id) || {}).cost || 0), 0);
  items.forEach(i => { const m = medOf(i.id); if (m) m.qty = Math.max(0, m.qty - i.qty); });
  const sale = { id: 's' + uid(), no: p.no, date: dstr(), time: tstr(), items, subtotal: t.sub, discount: t.disc, total: t.total, cost, type: kind === 'credit' ? 'credit' : 'cash', customer, returned: false, paid: kind !== 'credit' };
  db.sales.unshift(sale);
  if (kind !== 'credit') Store.cash('sales', 'in', t.total, 'فاتورة بيع #' + p.no);
  Store.log('عملية بيع', `فاتورة #${p.no} - ${fmt(t.total)} د.ع (${kind === 'credit' ? 'آجل' : 'نقدي'})`);
  p.no++; p.cart = []; p.disc = 0; save(); UI.toast('تمت عملية البيع بنجاح');
  if (kind === 'print') Actions.receipt({ dataset: { id: sale.id } });
}
Actions.receipt = el => {
  const s = Store.db.sales.find(x => x.id === el.dataset.id); if (!s) return;
  UI.modal({
    title: 'إيصال البيع #' + String(s.no).padStart(6, '0'), ok: '🖨 طباعة', onSubmit: () => { setTimeout(() => window.print(), 50); return false; },
    body: `<div class="receipt"><div style="text-align:center"><b>OLIVIA PHARMACY</b><br>${s.date} ${s.time}</div><hr>${s.items.map(i => `${esc(i.name)} × ${i.qty} = ${fmt(i.qty * i.price)}`).join('<br>')}<hr>المجموع: ${fmt(s.subtotal)}<br>الخصم: ${fmt(s.discount)}<br><b>الإجمالي: ${fmt(s.total)} د.ع</b></div>`
  });
};
Actions.posLog = () => {
  const rows = Store.db.sales.slice(0, 100).map(s => [`#${String(s.no).padStart(6, '0')}`, s.date + ' ' + s.time, esc(s.customer), fmt(s.total), s.returned ? '<span class="badge b-r">مرتجعة</span>' : s.type === 'credit' ? '<span class="badge b-o">آجل</span>' : '<span class="badge b-g">نقدي</span>',
    `<button class="btn sm" data-act="receipt" data-id="${s.id}">عرض</button> ${s.returned ? '' : `<button class="btn sm red" data-act="saleReturn" data-id="${s.id}">إرجاع</button>`}`]);
  UI.modal({ title: '🧾 سجل المبيعات', wide: true, noSubmit: true, body: UI.table(['الفاتورة', 'التاريخ', 'العميل', 'الإجمالي', 'النوع', 'إجراءات'], rows, 'لا توجد مبيعات بعد') });
};
Actions.saleReturn = el => {
  const s = Store.db.sales.find(x => x.id === el.dataset.id);
  UI.confirm(`إرجاع الفاتورة #${s.no} وإعادة الأصناف إلى المخزن؟`, () => {
    s.returned = true; s.items.forEach(i => { const m = medOf(i.id); if (m) m.qty += i.qty; });
    if (s.type === 'cash' || s.paid) Store.cash('sales', 'out', s.total, 'مرتجع فاتورة #' + s.no);
    Store.log('فاتورة مرتجعة', `فاتورة #${s.no} - ${fmt(s.total)} د.ع`); save(); UI.toast('تم إرجاع الفاتورة');
  });
};

/* ================= Inventory ================= */
const INV_ITEMS = [{ id: 'overview', label: 'نظرة عامة', ico: '📊' }, { id: 'list', label: 'قائمة المخزن', ico: '🗄' }, { id: 'add', label: 'إضافة صنف جديد', ico: '➕' }, { id: 'waste', label: 'الهدر والخسائر', ico: '⚠' },
  { id: 'monitor', label: 'مراقبة الأدوية', ico: '📈' }, { id: 'locations', label: 'مواقع الخزن', ico: '📍' }, { id: 'io', label: 'استيراد وتصدير', ico: '⇅' }, { id: 'settings', label: 'إعدادات المخزن', ico: '⚙' }, { id: 'alerts', label: 'التنبيهات الذكية', ico: '🔔' }, { id: 'branches', label: 'مخزون الفروع', ico: '🏬' }];
function medForm(m = {}) {
  const db = Store.db;
  return `<div class="frow">${UI.field('اسم الدواء', 'name', { value: m.name, required: 1 })}${UI.field('الباركود', 'barcode', { value: m.barcode || '' })}</div>
  <div class="frow">${UI.field('النوع', 'type', { value: m.type || 'حبوب', options: ['حبوب', 'كبسول', 'شراب', 'حقن', 'كريم', 'بخاخ', 'محلول', 'أقراص مص'] })}${UI.field('اللون', 'color', { type: 'color', value: m.color || '#10b981' })}</div>
  <div class="frow">${UI.field('المادة الفعالة', 'ingredient', { value: m.ingredient || '', ph: 'paracetamol' })}<div></div></div>
  <div class="frow">${UI.field('الكمية', 'qty', { type: 'number', value: m.qty ?? 0, min: 0, required: 1 })}${UI.field('الحد الأدنى', 'min', { type: 'number', value: m.min ?? db.settings.minQty, min: 0 })}</div>
  <div class="frow">${UI.field('سعر البيع', 'price', { type: 'number', value: m.price ?? '', required: 1, min: 0 })}${UI.field('سعر الشراء (التكلفة)', 'cost', { type: 'number', value: m.cost ?? '', required: 1, min: 0 })}</div>
  <div class="frow">${UI.field('تاريخ الانتهاء', 'expiry', { type: 'date', value: m.expiry || dstr(365), required: 1 })}${UI.field('موقع الخزن', 'location', { value: m.location || db.locations[0], options: db.locations })}</div>
  ${UI.field('المورد', 'supplier', { value: m.supplier || db.suppliers[0].id, options: db.suppliers.map(s => [s.id, s.name]) })}`;
}
function saveMed(v, id) {
  const db = Store.db, d = { name: v.name.trim(), barcode: v.barcode.trim() || '622' + Math.floor(1e9 + Math.random() * 9e9), type: v.type, color: v.color, qty: Number(v.qty), min: Number(v.min), price: Number(v.price), cost: Number(v.cost), expiry: v.expiry, location: v.location, supplier: v.supplier, ingredient: (v.ingredient || '').trim().toLowerCase() };
  if (id) { Object.assign(medOf(id), d); Store.log('تعديل صنف', d.name); } else { db.meds.unshift({ id: 'm' + uid(), wasted: false, ...d }); Store.log('إضافة صنف', d.name); }
  save(); UI.toast('تم حفظ الصنف'); return true;
}
Pages.inventory = {
  side(sub) {
    return UI.side({ tab: 'inventory', icon: '🗄', title: 'المخزن', items: INV_ITEMS, cur: sub || 'overview', ver: 1, footer: '<button class="btn purple block" data-act="printBarcode">🖨 طباعة الباركود</button>' });
  },
  main(sub, arg, st) {
    sub = sub || 'overview'; const db = Store.db, i = D.inv();
    const title = INV_ITEMS.find(x => x.id === sub).label;
    const head = `<div class="page-head"><h2>☰ ${title}</h2><button class="btn" data-act="refresh">⟳</button></div>`;
    if (sub === 'overview') {
      const tot = Math.max(1, i.total), w = n => (n / tot * 100).toFixed(2) + '%';
      return head + `<div class="card"><div class="page-head" style="align-items:flex-start"><div style="display:flex;gap:12px;align-items:center"><div class="sico c-g" style="width:52px;height:52px;border-radius:14px;display:grid;place-items:center;font-size:22px;background:var(--g);color:#fff">🗄</div><div><h2 style="margin:0">نظرة عامة على المخزن</h2><small style="color:var(--mu)">ملخص حالة المخزون والأدوية</small></div></div>
        <div class="search" style="max-width:280px"><input id="q-iq" data-enter="invQuick" placeholder="بحث سريع..."><span>🔍</span></div></div>
        <div class="grid g4" style="margin-bottom:12px">
          ${UI.stat('📦', 'c-b', 'إجمالي الأصناف', int(i.total), `معروض ${db.meds.length} بعد الفلترة`, 'row')}${UI.stat('✔', 'c-g', 'أصناف متوفرة', `<span class="t-g">${i.ok}</span>`, 'مخزون كافٍ', 'row')}
          ${UI.stat('📉', 'c-o', 'مخزون منخفض', `<span class="t-o">${i.low}</span>`, 'أقل من الحد الأدنى', 'row')}${UI.stat('🚫', 'c-r', 'نفاد المخزون', `<span class="t-r">${int(i.out)}</span>`, 'بحاجة لإعادة طلب', 'row')}</div>
        <div class="grid inv-row2" style="margin-bottom:12px">
          ${UI.stat('⛔', 'c-r', 'منتهية الصلاحية', `<span class="t-r">${i.expired}</span>`, 'بحاجة للسحب', 'row')}${UI.stat('⌛', 'c-o', 'قريبة الانتهاء', `<span class="t-o">${i.near}</span>`, 'خلال ' + db.settings.nearDays + ' يوم', 'row')}
          ${UI.stat('🖼', 'c-p', 'أصناف تالفة', `<span class="t-p">${i.damaged}</span>`, 'خارج البيع', 'row')}${UI.stat('👛', 'c-g', 'قيمة المخزون', `<span class="t-g">${fmt(i.value)}</span>`, 'حسب فواتير الشراء', 'row')}</div>
        <div class="card" style="margin-bottom:12px"><div class="page-head"><b>〰 صحة المخزون</b><span class="badge b-g">${(i.ok / tot * 100).toFixed(1)}% متوفر</span></div>
          <div class="progress"><i style="background:#10b981;width:${w(i.ok - i.near)}"></i><i style="background:#3b82f6;width:${w(i.near)}"></i><i style="background:#f59e0b;width:${w(i.low)}"></i><i style="background:#ef4444;width:${w(i.out)}"></i><i style="background:#991b1b;width:${w(i.expired)}"></i></div>
          <div class="legend"><span><i style="background:#10b981"></i>متوفر (${i.ok - i.near})</span><span><i style="background:#f59e0b"></i>منخفض (${i.low})</span><span><i style="background:#ef4444"></i>نفاد (${i.out})</span><span><i style="background:#991b1b"></i>منتهي الصلاحية (${i.expired})</span></div></div>
        <div class="card" style="background:var(--redl);border-color:#f6c4c4;display:flex;justify-content:space-between;align-items:center"><div style="display:flex;gap:12px;align-items:center"><div class="sico c-r" style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center">⚠</div><div><b>إجمالي قيمة الهدر</b><br><small style="color:var(--mu)">${i.expiredQty} تالف · ${i.expired} منتهي الصلاحية</small></div></div><b class="t-r" style="font-size:22px">${fmt(i.waste)}</b></div></div>`;
    }
    if (sub === 'list') {
      const q = (st.q ?? App.draft.invq ?? '').toLowerCase(), f = st.f || 'all';
      let ms = db.meds.filter(m => (m.name.toLowerCase().includes(q) || m.barcode.includes(q)) && (f === 'all' || D.medState(m) === f));
      const rows = ms.slice(0, 200).map(m => [`<b>${esc(m.name)}</b><br><small style="color:var(--mu)">${esc(D.supName(m.supplier))}</small>`, m.barcode, esc(m.type), `<b>${m.qty}</b>`, fmt(m.price), fmt(m.cost), m.expiry, esc(m.location), stateBadge(D.medState(m)),
        `<button class="ibtn c-b" title="بدائل" data-act="medAlt" data-id="${m.id}">⇄</button><button class="ibtn c-p" title="طباعة ملصق باركود" data-act="labelPrint" data-id="${m.id}">▦</button><button class="ibtn c-g" title="إضافة كمية" data-act="medStock" data-id="${m.id}">＋</button><button class="ibtn c-o" data-act="medEdit" data-id="${m.id}">✎</button><button class="ibtn c-r" data-act="medDel" data-id="${m.id}">🗑</button>`]);
      return head + `<div class="toolbar">${UI.search('q', 'ابحث بالاسم أو الباركود...', { q: st.q ?? App.draft.invq ?? '' })}<select class="sel" style="width:170px" data-model="f">${[['all', 'كل الحالات'], ['ok', 'متوفر'], ['near', 'قريب الانتهاء'], ['low', 'منخفض'], ['out', 'نفد'], ['expired', 'منتهي']].map(o => `<option value="${o[0]}" ${f === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><button class="btn primary" data-act="medAdd">＋ إضافة صنف</button></div>
        ${UI.table(['الدواء', 'الباركود', 'النوع', 'الكمية', 'سعر البيع', 'التكلفة', 'الانتهاء', 'الموقع', 'الحالة', 'إجراءات'], rows, 'لا توجد أصناف مطابقة')}<p style="color:var(--mu)">عدد النتائج: ${ms.length}</p>`;
    }
    if (sub === 'add') return head + `<div class="card" style="max-width:640px"><form id="addMedForm" data-act="none">${medForm()}<button class="btn primary" type="submit">حفظ الصنف</button></form></div>`;
    if (sub === 'waste') {
      const ex = db.meds.filter(m => D.medState(m) === 'expired' || m.wasted);
      const rows = ex.map(m => [`<b>${esc(m.name)}</b>`, m.expiry, m.qty, fmt(m.qty * m.cost), m.wasted ? '<span class="badge b-m">تم الإتلاف</span>' : '<span class="badge b-r">منتهي</span>', m.qty ? `<button class="btn sm red" data-act="medDispose" data-id="${m.id}">إتلاف / سحب</button>` : '']);
      return head + `<div class="card" style="background:var(--redl);margin-bottom:14px;display:flex;justify-content:space-between"><b>إجمالي قيمة الهدر الحالي</b><b class="t-r">${fmt(i.waste)} د.ع</b></div>` + UI.table(['الدواء', 'تاريخ الانتهاء', 'الكمية', 'القيمة', 'الحالة', 'إجراء'], rows, 'لا توجد أصناف منتهية 🎉') + `<h3>سجل الإتلاف</h3>` + UI.table(['التاريخ', 'الصنف', 'الكمية', 'القيمة'], (db.wasteLog || []).map(w => [w.date, esc(w.name), w.qty, fmt(w.value)]), 'لا يوجد سجل إتلاف');
    }
    if (sub === 'monitor') {
      const ms = db.meds.filter(m => D.medState(m) !== 'ok');
      return head + UI.table(['الدواء', 'الكمية', 'الحد الأدنى', 'الانتهاء', 'الحالة', 'اقتراح'], ms.map(m => [`<b>${esc(m.name)}</b>`, m.qty, m.min, m.expiry, stateBadge(D.medState(m)), ['out', 'low'].includes(D.medState(m)) ? `<button class="btn sm green" data-act="medStock" data-id="${m.id}">إعادة طلب</button>` : '—']), 'كل الأدوية بحالة جيدة');
    }
    if (sub === 'locations') {
      return head + `<div class="toolbar"><button class="btn primary" data-act="locAdd">＋ موقع جديد</button></div><div class="grid g4">${db.locations.map((l, ix) => `<div class="card"><b>📍 ${esc(l)}</b><p style="color:var(--mu)">${db.meds.filter(m => m.location === l).length} صنف</p><button class="btn sm red" data-act="locDel" data-i="${ix}">حذف</button></div>`).join('')}</div>`;
    }
    if (sub === 'io') {
      return head + `<div class="grid g2"><div class="card"><h3>⬇ تصدير</h3><p style="color:var(--mu)">تصدير قائمة المخزن بصيغة CSV أو نسخة احتياطية كاملة JSON.</p><button class="btn primary" data-act="exportCsv">تصدير CSV</button> <button class="btn" data-act="exportJson">نسخة احتياطية JSON</button></div>
        <div class="card"><h3>⬆ استيراد</h3><p style="color:var(--mu)">استيراد نسخة احتياطية (ملف JSON تم تصديره من هذا النظام).</p><input type="file" accept=".json" class="inp" data-change="importJson"></div></div>`;
    }
    if (sub === 'settings') {
      return head + `<div class="card" style="max-width:520px"><form id="invSettings"><div class="field"><label>عدد أيام تنبيه قرب الانتهاء</label><input class="inp" type="number" name="nearDays" min="1" value="${db.settings.nearDays}"></div><div class="field"><label>الحد الأدنى الافتراضي للكمية</label><input class="inp" type="number" name="minQty" min="0" value="${db.settings.minQty}"></div><button class="btn primary" type="submit">حفظ الإعدادات</button></form></div>`;
    }
    return head;
  }
};
document.addEventListener('submit', e => {
  if (e.target.id === 'addMedForm') { e.preventDefault(); saveMed(Object.fromEntries(new FormData(e.target))); location.hash = '#/inventory/list'; }
  if (e.target.id === 'invSettings') { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); Object.assign(Store.db.settings, { nearDays: Number(v.nearDays), minQty: Number(v.minQty) }); Store.log('تعديل إعدادات المخزن', ''); save(); UI.toast('تم حفظ الإعدادات'); }
});
Actions.none = () => { };
Actions.invQuick = el => { App.draft.invq = el.value; location.hash = '#/inventory/list'; };
Actions.printBarcode = () => UI.modal({ title: '🖨 طباعة الباركود', ok: 'طباعة', body: UI.field('الصنف', 'id', { options: Store.db.meds.slice(0, 80).map(m => [m.id, m.name]) }), onSubmit: v => { const m = medOf(v.id); UI.modal({ title: 'ملصق الباركود', ok: '🖨 طباعة', onSubmit: () => { setTimeout(() => window.print(), 50); return false; }, body: `<div class="receipt" style="text-align:center"><b>${esc(m.name)}</b><div style="font-size:34px;letter-spacing:3px">❘❙❘❘❙❘❙❙❘❙❘❘❙</div>${m.barcode}<br>${fmt(m.price)} د.ع</div>` }); } });
Actions.medAdd = () => UI.modal({ title: 'إضافة صنف جديد', body: medForm(), onSubmit: v => saveMed(v) });
Actions.medEdit = el => UI.modal({ title: 'تعديل الصنف', body: medForm(medOf(el.dataset.id)), onSubmit: v => saveMed(v, el.dataset.id) });
Actions.medDel = el => { const m = medOf(el.dataset.id); UI.confirm(`حذف الصنف "${esc(m.name)}"؟`, () => { Store.db.meds = Store.db.meds.filter(x => x.id !== m.id); Store.log('حذف صنف', m.name); save(); UI.toast('تم الحذف'); }, 'حذف'); };
Actions.medStock = el => { const m = medOf(el.dataset.id); UI.modal({ title: 'إضافة كمية - ' + esc(m.name), body: UI.field('الكمية المضافة', 'q', { type: 'number', min: 1, required: 1, value: 10 }), onSubmit: v => { m.qty += Number(v.q); Store.log('إضافة كمية', `${m.name} +${v.q}`); save(); UI.toast('تمت إضافة الكمية'); } }); };
Actions.medDispose = el => { const m = medOf(el.dataset.id); UI.confirm(`إتلاف ${m.qty} وحدة من ${esc(m.name)}؟`, () => { const db = Store.db; (db.wasteLog = db.wasteLog || []).unshift({ date: dstr(), name: m.name, qty: m.qty, value: m.qty * m.cost }); m.qty = 0; m.wasted = true; Store.log('إتلاف أدوية', m.name); save(); UI.toast('تم الإتلاف'); }, 'إتلاف'); };
Actions.locAdd = () => UI.modal({ title: 'موقع خزن جديد', body: UI.field('اسم الموقع', 'n', { required: 1 }), onSubmit: v => { Store.db.locations.push(v.n.trim()); save(); } });
Actions.locDel = el => { Store.db.locations.splice(Number(el.dataset.i), 1); save(); };
Actions.exportCsv = () => UI.csv('inventory.csv', [['الاسم', 'الباركود', 'النوع', 'الكمية', 'سعر البيع', 'التكلفة', 'الانتهاء', 'الموقع'], ...Store.db.meds.map(m => [m.name, m.barcode, m.type, m.qty, m.price, m.cost, m.expiry, m.location])]);
Actions.exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Store.db)], { type: 'application/json' })); a.download = 'olivia-backup.json'; a.click(); };
Actions.importJson = el => { const f = el.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (d.v !== 1 || !d.meds) throw 0; Store.db = d; save(); UI.toast('تم الاستيراد بنجاح'); } catch (e) { UI.toast('ملف غير صالح', 'err'); } }; r.readAsText(f); };
