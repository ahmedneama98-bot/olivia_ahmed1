/* Suppliers, Purchases & expenses, Transfers, Cash box */

/* ================= Suppliers ================= */
function supForm(s = {}) {
  return UI.field('اسم المورد', 'name', { value: s.name, required: 1 }) + `<div class="frow">${UI.field('جهة الاتصال', 'contact', { value: s.contact || '' })}${UI.field('الهاتف', 'phone', { value: s.phone || '' })}</div>` + UI.field('عدد المنتجات', 'products', { type: 'number', value: s.products ?? 0, min: 0 });
}
Pages.suppliers = {
  side() { return UI.side({ tab: 'suppliers', icon: '🚚', title: 'الموردين', sub: 'إدارة الموردين', items: [{ id: 'list', label: 'قائمة الموردين', ico: '📋' }], cur: 'list', footer: '<button class="btn dark block" data-act="supAdd">👤＋ إضافة مورد جديد</button>' }); },
  main(sub, arg, st) {
    const db = Store.db, q = (st.q || '').toLowerCase(), sort = st.sort || 'name', dir = st.dir === 'desc' ? -1 : 1;
    const all = db.suppliers.map(s => ({ ...s, ...D.supStats(s.id) }));
    const tot = all.reduce((a, s) => a + s.total, 0), rem = all.reduce((a, s) => a + s.rem, 0), cnt = all.reduce((a, s) => a + s.count, 0);
    const key = { name: s => s.name, total: s => s.total, rem: s => s.rem, count: s => s.count }[sort];
    const list = all.filter(s => s.name.toLowerCase().includes(q)).sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * dir);
    const chip = (k, l) => `<span class="chip ${sort === k ? 'on' : ''}" data-act="supSort" data-k="${k}">${l} ${sort === k ? (dir === 1 ? '↑' : '↓') : ''}</span>`;
    const rows = list.map((s, i) => [`<span class="avt">${esc(s.name[0].toUpperCase())}</span> <b>${esc(s.name)}</b><br><small style="color:var(--mu)">${s.products} منتج</small>`, s.contact || s.phone || '-', `<span class="badge b-b">${s.count}</span>`, cur(s.total), s.rem > 0 ? `<span class="badge b-r">${cur(s.rem)}</span>` : '<span class="badge b-g">مسدد</span>',
      `<button class="ibtn c-b" data-act="supView" data-id="${s.id}">👁</button><button class="ibtn c-g" data-act="supEdit" data-id="${s.id}">✎</button>${s.rem > 0 ? `<button class="ibtn c-o" title="تسديد" data-act="supPay" data-id="${s.id}">💳</button>` : ''}<button class="ibtn c-r" data-act="supDel" data-id="${s.id}">🗑</button>`]);
    return `<div class="page-head"><div style="display:flex;gap:12px;align-items:center"><div class="sico c-g" style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--g);color:#fff">🚚</div><div><h2>الموردين</h2><small>${db.suppliers.length} مورد</small></div></div><button class="btn dark" data-act="supAdd">＋ إضافة مورد</button></div>
    <div class="grid g4" style="margin-bottom:16px">${UI.stat('👥', 'c-b', 'إجمالي الموردين', `<span class="t-b">${db.suppliers.length}</span>`, '', 'row')}${UI.stat('🛍', 'c-b', 'إجمالي المشتريات', `<span class="t-b">${cur(tot)}</span>`, '', 'row')}${UI.stat('👛', 'c-r', 'الرصيد المتبقي', `<span class="t-r">${cur(rem)}</span>`, '', 'row')}${UI.stat('🧾', 'c-o', 'عدد الفواتير', `<span class="t-o">${cnt}</span>`, '', 'row')}</div>
    <div class="card"><div class="toolbar">${UI.search('q', 'ابحث باسم المورد...', st)}${chip('name', 'الاسم')}${chip('total', 'المشتريات')}${chip('rem', 'المتبقي')}${chip('count', 'الفواتير')}</div>
    ${UI.table(['المورد', 'جهة الاتصال', 'الفواتير', 'إجمالي المشتريات', 'الرصيد المتبقي', 'الإجراءات'], rows, 'لا يوجد موردون')}</div>`;
  }
};
Actions.supSort = el => { const s = App.state; if (s.sort === el.dataset.k) s.dir = s.dir === 'desc' ? 'asc' : 'desc'; else { s.sort = el.dataset.k; s.dir = 'asc'; } App.render(); };
Actions.supAdd = () => UI.modal({ title: 'إضافة مورد جديد', body: supForm(), onSubmit: v => { Store.db.suppliers.unshift({ id: 's' + uid(), name: v.name.trim(), contact: v.contact, phone: v.phone, products: Number(v.products) }); Store.log('إضافة مورد', v.name); save(); UI.toast('تمت إضافة المورد'); } });
Actions.supEdit = el => { const s = Store.db.suppliers.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل المورد', body: supForm(s), onSubmit: v => { Object.assign(s, { name: v.name.trim(), contact: v.contact, phone: v.phone, products: Number(v.products) }); Store.log('تعديل مورد', s.name); save(); } }); };
Actions.supDel = el => {
  const s = Store.db.suppliers.find(x => x.id === el.dataset.id);
  if (Store.db.purchases.some(p => p.supplierId === s.id)) return UI.toast('لا يمكن حذف مورد لديه فواتير', 'err');
  UI.confirm(`حذف المورد "${esc(s.name)}"؟`, () => { Store.db.suppliers = Store.db.suppliers.filter(x => x.id !== s.id); Store.log('حذف مورد', s.name); save(); }, 'حذف');
};
Actions.supView = el => {
  const s = Store.db.suppliers.find(x => x.id === el.dataset.id), st = D.supStats(s.id);
  UI.modal({ title: '🚚 ' + esc(s.name), wide: true, noSubmit: true, body: `<div class="grid g3" style="margin-bottom:14px">${UI.stat('🧾', 'c-b', 'الفواتير', st.count)}${UI.stat('🛍', 'c-g', 'إجمالي المشتريات', cur(st.total))}${UI.stat('👛', 'c-r', 'المتبقي', cur(st.rem))}</div>` + UI.table(['رقم الفاتورة', 'التاريخ', 'المبلغ', 'المسدد', 'المتبقي'], Store.db.purchases.filter(p => p.supplierId === s.id).map(p => [p.no, p.date, fmt(p.total), fmt(p.paid), fmt(D.remaining(p))]), 'لا توجد فواتير') });
};
function payModal(title, maxAmount, onPay) {
  UI.modal({
    title, ok: 'تسديد', body: `<p>المبلغ المتبقي: <b class="t-r">${fmt(maxAmount)} د.ع</b></p>` + UI.field('مبلغ التسديد', 'amount', { type: 'number', value: maxAmount, min: 0.01, required: 1 }) + UI.field('الدفع من', 'box', { options: Store.db.boxes.map(b => [b.id, b.name]) }),
    onSubmit: v => { const a = Number(v.amount); if (!(a > 0) || a > maxAmount + 0.001) { UI.toast('المبلغ غير صحيح', 'err'); return false; } onPay(a, v.box); }
  });
}
Actions.supPay = el => {
  const sid = el.dataset.id, st = D.supStats(sid);
  payModal('تسديد دفعة للمورد ' + esc(D.supName(sid)), st.rem, (a, box) => {
    let left = a;
    Store.db.purchases.filter(p => p.supplierId === sid && D.remaining(p) > 0).sort((x, y) => x.date.localeCompare(y.date)).forEach(p => { const x = Math.min(left, D.remaining(p)); p.paid += x; left -= x; });
    Store.cash(box, 'out', a, 'تسديد للمورد ' + D.supName(sid)); Store.log('تسديد مورد', `${D.supName(sid)} - ${fmt(a)} د.ع`); save(); UI.toast('تم التسديد');
  });
};

/* ================= Purchases & expenses ================= */
function purForm(p = {}) {
  return UI.field('المورد', 'supplierId', { options: Store.db.suppliers.map(s => [s.id, s.name]), value: p.supplierId }) + `<div class="frow">${UI.field('رقم الفاتورة', 'no', { value: p.no || String(Math.floor(1e5 + Math.random() * 9e5)), required: 1 })}${UI.field('التاريخ', 'date', { type: 'date', value: p.date || dstr() })}</div><div class="frow">${UI.field('مبلغ الفاتورة', 'total', { type: 'number', value: p.total ?? '', required: 1, min: 0 })}${UI.field('المبلغ المسدد', 'paid', { type: 'number', value: p.paid ?? 0, min: 0 })}</div>`;
}
Pages.purchases = {
  side(sub) { return UI.side({ tab: 'purchases', icon: '🧾', title: 'الفواتير', sub: 'إدارة السجلات والمالية', items: [{ id: 'invoices', label: 'المشتريات', ico: '🗃' }, { id: 'expenses', label: 'النفقات التشغيلية', ico: '🧾' }, { id: 'recurring', label: 'نفقات متكررة', ico: '🔁' }, { id: 'orders', label: 'أوامر الشراء', ico: '📋' }], cur: sub || 'invoices', footer: '<button class="btn primary block" data-act="purAdd">🛒 فاتورة جديدة</button><button class="btn orange block" data-act="expAdd">🧾 نفقة جديدة</button>' }); },
  main(sub, arg, st) {
    const db = Store.db;
    if (sub === 'expenses') {
      return `<div class="page-head"><h2>النفقات التشغيلية</h2><button class="btn orange" data-act="expAdd">＋ نفقة جديدة</button></div><div class="card" style="margin-bottom:14px">${UI.stat('📉', 'c-r', 'إجمالي النفقات', cur(db.expenses.reduce((a, e) => a + e.amount, 0)), '', 'row')}</div>` +
        UI.table(['#', 'البيان', 'التاريخ', 'المبلغ', 'مدفوعة من', 'إجراء'], db.expenses.map((e, i) => [i + 1, esc(e.title), e.date, fmt(e.amount), esc((Store.box(e.box) || {}).name || '-'), `<button class="ibtn c-r" data-act="expDel" data-id="${e.id}">🗑</button>`]), 'لا توجد نفقات مسجلة');
    }
    const f = st.f || 'all', q = (st.q || '').toLowerCase();
    const isCredit = p => D.remaining(p) > 0, cntAll = db.purchases.length, cntPaid = db.purchases.filter(p => !isCredit(p)).length, cntCred = cntAll - cntPaid;
    const list = db.purchases.filter(p => (f === 'all' || (f === 'paid' ? !isCredit(p) : isCredit(p))) && (!q || p.no.includes(q) || D.supName(p.supplierId).toLowerCase().includes(q)));
    const rows = list.map((p, i) => [i + 1, `<b class="t-g">${esc(p.no)}</b>`, esc(D.supName(p.supplierId)), p.employee, isCredit(p) ? '<span class="badge b-o">آجلة</span>' : '<span class="badge b-g">مسددة</span>', cur(p.total), `<span class="t-g">${cur(p.paid)}</span>`, `<span class="${isCredit(p) ? 't-o' : ''}">${cur(D.remaining(p))}</span>`,
      `<button class="btn sm blue" data-act="purView" data-id="${p.id}">👁 عرض</button> <button class="btn sm amber" data-act="purEdit" data-id="${p.id}">✎ تعديل</button> <button class="btn sm red" data-act="purDel" data-id="${p.id}">🗑 حذف</button>${isCredit(p) ? ` <button class="btn sm green" data-act="purPay" data-id="${p.id}">💵 تسديد</button>` : ''}`]);
    return `<div class="page-head"><h2>المشتريات</h2></div><div class="card"><div class="toolbar"><button class="btn green" data-act="setSt" data-k="f" data-v="pending">📋 الفواتير المعلقة</button><button class="btn primary" style="background:#6bc9ae;border-color:#6bc9ae" data-act="refresh">⟳ تحديث</button>
      <span class="chip ${f === 'credit' ? 'on' : ''}" data-act="setSt" data-k="f" data-v="credit">آجلة (${cntCred})</span><span class="chip ${f === 'paid' ? 'on' : ''}" data-act="setSt" data-k="f" data-v="paid">مسددة (${cntPaid})</span><span class="chip ${f === 'all' ? 'on' : ''}" data-act="setSt" data-k="f" data-v="all">الكل (${cntAll})</span>${UI.search('q', 'البحث في فواتير الإدخال (رقم الفاتورة، المورد، باركود...)', st)}</div>
      ${UI.table(['#', 'رقم الفاتورة', 'المورد', 'الموظف', 'نوع الفاتورة', 'مبلغ الفاتورة', 'المبلغ المسدد', 'المبلغ المتبقي', 'الإجراءات'], rows, 'لا توجد فواتير')}</div>`;
  }
};
Actions.purAdd = () => UI.modal({ title: '🛒 فاتورة شراء جديدة', body: purForm(), onSubmit: v => { Store.db.purchases.unshift({ id: 'p' + uid(), no: v.no, supplierId: v.supplierId, employee: 'مدير النظام', total: Number(v.total), paid: Math.min(Number(v.paid) || 0, Number(v.total)), date: v.date }); Store.log('فاتورة شراء', `${v.no} - ${fmt(v.total)} د.ع`); save(); UI.toast('تمت إضافة الفاتورة'); } });
Actions.purEdit = el => { const p = Store.db.purchases.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل الفاتورة', body: purForm(p), onSubmit: v => { Object.assign(p, { no: v.no, supplierId: v.supplierId, date: v.date, total: Number(v.total), paid: Math.min(Number(v.paid) || 0, Number(v.total)) }); Store.log('تعديل فاتورة شراء', p.no); save(); } }); };
Actions.purDel = el => { const p = Store.db.purchases.find(x => x.id === el.dataset.id); UI.confirm(`حذف الفاتورة ${esc(p.no)}؟`, () => { Store.db.purchases = Store.db.purchases.filter(x => x.id !== p.id); Store.log('حذف فاتورة شراء', p.no); save(); }, 'حذف'); };
Actions.purView = el => { const p = Store.db.purchases.find(x => x.id === el.dataset.id); UI.modal({ title: 'فاتورة ' + esc(p.no), noSubmit: true, body: `<p>المورد: <b>${esc(D.supName(p.supplierId))}</b><br>التاريخ: ${p.date}<br>الموظف: ${p.employee}</p><div class="grid g3">${UI.stat('🧾', 'c-b', 'المبلغ', cur(p.total))}${UI.stat('✔', 'c-g', 'المسدد', cur(p.paid))}${UI.stat('⌛', 'c-o', 'المتبقي', cur(D.remaining(p)))}</div>` }); };
Actions.purPay = el => { const p = Store.db.purchases.find(x => x.id === el.dataset.id); payModal('تسديد الفاتورة ' + esc(p.no), D.remaining(p), (a, box) => { p.paid += a; Store.cash(box, 'out', a, 'تسديد فاتورة ' + p.no); Store.log('تسديد فاتورة', `${p.no} - ${fmt(a)} د.ع`); save(); UI.toast('تم التسديد'); }); };
Actions.expAdd = () => UI.modal({
  title: '🧾 نفقة جديدة', body: UI.field('البيان', 'title', { required: 1, ph: 'مثال: إيجار، كهرباء، رواتب' }) + `<div class="frow">${UI.field('المبلغ', 'amount', { type: 'number', required: 1, min: 0.01 })}${UI.field('التاريخ', 'date', { type: 'date', value: dstr() })}</div>` + UI.field('الدفع من', 'box', { options: Store.db.boxes.map(b => [b.id, b.name]) }),
  onSubmit: v => { Store.db.expenses.unshift({ id: uid(), title: v.title, amount: Number(v.amount), date: v.date, box: v.box }); Store.cash(v.box, 'out', Number(v.amount), 'نفقة: ' + v.title); Store.log('نفقة تشغيلية', `${v.title} - ${fmt(v.amount)} د.ع`); save(); UI.toast('تم تسجيل النفقة'); }
});
Actions.expDel = el => UI.confirm('حذف النفقة (لن يتم رد المبلغ للصندوق)؟', () => { Store.db.expenses = Store.db.expenses.filter(e => e.id !== el.dataset.id); save(); }, 'حذف');

/* ================= Transfers ================= */
const trDraft = () => (App.draft.tr = App.draft.tr || { dir: 'out', ph: '', cart: [], pricing: 'buy', type: 'paid', notes: '' });
Pages.transfers = {
  side(sub) {
    const t = Store.db.transfers, c = s => t.filter(x => x.status === s).length;
    return UI.side({
      tab: 'transfers', icon: '🔄', title: 'المناقلات', sub: 'إدارة مناقلات الصيدليات', items: [{ id: 'new', label: 'طلب مناقلة', ico: '⇄' }, { id: 'pharmacies', label: 'الصيدليات', ico: '🏪' }, { id: 'history', label: 'السجل', ico: '🕘' }], cur: sub || 'new',
      extra: `<div class="card" style="margin-top:10px;padding:10px"><small style="color:var(--mu)">📊 الإحصائيات</small><div style="display:flex;justify-content:space-around;margin-top:8px;text-align:center"><div><b>${t.length}</b><br><small>الكل</small></div><div><b class="t-o">0</b><br><small>معلقة</small></div><div><b class="t-g">${c('مقبولة')}</b><br><small>مقبولة</small></div><div><b class="t-r">${c('مرفوضة')}</b><br><small>مرفوضة</small></div></div></div>`,
      footer: '<button class="btn green block" data-act="refresh">⟳ تحديث البيانات</button>'
    });
  },
  main(sub, arg, st) {
    const db = Store.db, d = trDraft();
    if (sub === 'pharmacies') return `<div class="page-head"><h2>الصيدليات</h2><button class="btn primary" data-act="phAdd">＋ صيدلية جديدة</button></div><div class="grid g3">${Ext.otherPharmacies().map(p => `<div class="card"><b>🏪 ${esc(p.name)}</b>${p.branchId ? '<span class="badge b-g">فرع</span>' : ''}<p style="color:var(--mu)">${esc(p.phone || '-')}</p><p>${db.transfers.filter(t => t.phId === p.id).length} مناقلة</p><button class="btn sm red" data-act="phDel" data-id="${p.id}">حذف</button></div>`).join('')}</div>`;
    if (sub === 'history') {
      return `<div class="page-head"><h2>سجل المناقلات</h2></div>` + UI.table(['#', 'التاريخ', 'الاتجاه', 'الصيدلية', 'الأصناف', 'الإجمالي', 'النوع', 'الحالة', 'إجراء'], db.transfers.map((t, i) => [i + 1, t.date, t.dir === 'out' ? 'صادرة ⬆' : 'واردة ⬇', esc(t.phName), t.items.length, fmt(t.total), t.type, t.status === 'مقبولة' ? '<span class="badge b-g">مقبولة</span>' : '<span class="badge b-r">مرفوضة</span>', t.status === 'مقبولة' ? `<button class="btn sm red" data-act="trCancel" data-id="${t.id}">إلغاء المناقلة</button>` : '']), 'لا توجد مناقلات');
    }
    const q = (st.q || '').toLowerCase(), res = q ? db.meds.filter(m => m.name.toLowerCase().includes(q) || m.barcode.includes(q)).slice(0, 10) : [];
    const total = d.cart.reduce((a, c) => a + c.qty * c.price, 0), units = d.cart.reduce((a, c) => a + c.qty, 0);
    return `<div class="split" style="grid-template-columns:1fr 1.15fr;align-items:start">
      <div class="card" style="padding:0;overflow:hidden"><div style="background:#e9ebff;padding:16px;display:flex;align-items:center;gap:12px"><div class="sico c-b" style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center">🛒</div><div><b style="color:#4338ca;font-size:20px">سلة المناقلة</b><br><small style="color:#6366f1">${d.cart.length} أصناف · ${units} وحدة</small></div></div>
        <table><thead><tr><th>#</th><th>اسم الدواء</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th></th></tr></thead><tbody>${d.cart.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.name)}</td><td><input class="inp" style="width:70px" type="number" min="1" value="${c.qty}" data-change="trQty" data-id="${c.id}"></td><td>${fmt(c.price)}</td><td>${fmt(c.qty * c.price)}</td><td><button class="ibtn c-r" data-act="trDel" data-id="${c.id}">✖</button></td></tr>`).join('')}</tbody></table>
        ${d.cart.length ? `<div style="padding:10px 16px"><b>الإجمالي: ${fmt(total)} د.ع</b></div>` : `<div class="empty" style="min-height:260px"><div class="eico">🛒</div>أضف أدوية من لوحة البحث</div>`}
        <div style="padding:16px;border-top:1px solid var(--bd)"><div style="display:flex;justify-content:space-between"><div><small>التسعير:</small><div class="tabs"><span class="chip ${d.pricing === 'buy' ? 'on' : ''}" data-act="trSet" data-k="pricing" data-v="buy">شراء</span><span class="chip ${d.pricing === 'sell' ? 'on' : ''}" data-act="trSet" data-k="pricing" data-v="sell">بيع</span></div></div>
        <div><small>النوع:</small><div class="tabs">${[['paid', 'مدفوعة'], ['credit', 'آجلة'], ['free', 'مجانية']].map(o => `<span class="chip ${d.type === o[0] ? 'on' : ''}" data-act="trSet" data-k="type" data-v="${o[0]}">${o[1]}</span>`).join('')}</div></div></div>
        <input class="inp" id="trNotes" style="margin:12px 0" placeholder="ملاحظات (اختياري)" value="${esc(d.notes)}" data-change="trNotes"><button class="btn block" style="background:${d.cart.length && d.ph ? 'var(--g)' : '#aab4bb'};color:#fff" ${d.cart.length && d.ph ? '' : 'disabled'} data-act="trExec">➤ تنفيذ المناقلة</button></div></div>
      <div class="grid"><div class="card"><b>اتجاه المناقلة:</b><div class="grid g2" style="margin-top:10px"><button class="btn ${d.dir === 'out' ? 'blue' : ''}" data-act="trSet" data-k="dir" data-v="out">${d.dir === 'out' ? '✓ ' : ''}صادرة (إلى صيدلية أخرى)</button><button class="btn ${d.dir === 'in' ? 'blue' : ''}" data-act="trSet" data-k="dir" data-v="in">${d.dir === 'in' ? '✓ ' : '⬇ '}واردة (من صيدلية أخرى)</button></div></div>
        <div class="card"><select class="sel" data-change="trPh"><option value="">🏪 اختر الصيدلية</option>${Ext.otherPharmacies().map(p => `<option value="${p.id}" ${d.ph === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        <div class="card toolbar" style="margin:0"><div class="pos-search" style="flex:1;padding:0;border:0"><div class="bc" style="border-color:#4f5bd5"><span>▦</span><input id="trbc" data-enter="trBarcode" placeholder="مسح / إدخال الباركود..."></div></div>${UI.search('q', 'بحث بالاسم...', st)}</div>
        <div class="card" style="padding:0"><div style="padding:14px;border-bottom:1px solid var(--bd)"><b>📋 نتائج البحث</b></div>${res.length ? res.map(m => `<div style="padding:10px 16px;display:flex;justify-content:space-between;border-bottom:1px solid var(--bd);cursor:pointer" data-act="trAdd" data-id="${m.id}"><span><b>${esc(m.name)}</b></span><span>متوفر: ${m.qty} · ${fmt(d.pricing === 'buy' ? m.cost : m.price)} د.ع ＋</span></div>`).join('') : `<div class="empty" style="min-height:260px"><div class="eico">🗄</div>امسح الباركود أو ابحث بالاسم</div>`}</div></div></div>`;
  }
};
Actions.trSet = el => { trDraft()[el.dataset.k] = el.dataset.v; App.render(); };
Actions.trPh = el => { trDraft().ph = el.value; App.render(); };
Actions.trNotes = el => { trDraft().notes = el.value; };
Actions.trAdd = el => {
  const d = trDraft(), m = medOf(el.dataset.id), ex = d.cart.find(c => c.id === m.id), q = (ex ? ex.qty : 0) + 1;
  if (d.dir === 'out' && q > m.qty) return UI.toast('الكمية غير متوفرة', 'err');
  if (ex) ex.qty = q; else d.cart.push({ id: m.id, name: m.name, qty: 1, price: d.pricing === 'buy' ? m.cost : m.price });
  App.state.q = ''; App.render();
};
Actions.trBarcode = el => { const m = Store.db.meds.find(x => x.barcode === el.value.trim()); if (!m) return UI.toast('لم يتم العثور على الصنف', 'err'); Actions.trAdd({ dataset: { id: m.id } }); };
Actions.trQty = el => { const d = trDraft(), c = d.cart.find(x => x.id === el.dataset.id), m = medOf(c.id); let q = Math.max(1, Math.floor(Number(el.value)) || 1); if (d.dir === 'out' && q > m.qty) { q = m.qty; UI.toast('تم ضبط الكمية على المتوفر', 'err'); } c.qty = q; App.render(); };
Actions.trDel = el => { const d = trDraft(); d.cart = d.cart.filter(c => c.id !== el.dataset.id); App.render(); };
Actions.trExec = () => {
  const d = trDraft(), db = Store.db, ph = db.pharmacies.find(p => p.id === d.ph); if (!ph || !d.cart.length) return;
  const items = d.cart.map(c => ({ ...c })), total = d.type === 'free' ? 0 : items.reduce((a, c) => a + c.qty * c.price, 0);
  items.forEach(c => { const m = medOf(c.id); if (m) m.qty = Math.max(0, m.qty + (d.dir === 'out' ? -c.qty : c.qty)); });
  db.transfers.unshift({ id: 't' + uid(), date: dstr(), dir: d.dir, phId: ph.id, phName: ph.name, items, total, type: { paid: 'مدفوعة', credit: 'آجلة', free: 'مجانية' }[d.type], status: 'مقبولة', notes: d.notes, paidCash: d.type === 'paid' });
  if (d.type === 'paid' && total) Store.cash('main', d.dir === 'out' ? 'in' : 'out', total, 'مناقلة ' + (d.dir === 'out' ? 'صادرة إلى ' : 'واردة من ') + ph.name);
  Store.log('مناقلة', `${d.dir === 'out' ? 'صادرة إلى' : 'واردة من'} ${ph.name} - ${fmt(total)} د.ع`);
  App.draft.tr = null; save(); UI.toast('تم تنفيذ المناقلة'); location.hash = '#/transfers/history';
};
Actions.trCancel = el => UI.confirm('إلغاء المناقلة وعكس الكميات؟', () => {
  const t = Store.db.transfers.find(x => x.id === el.dataset.id); t.status = 'مرفوضة';
  t.items.forEach(c => { const m = medOf(c.id); if (m) m.qty = Math.max(0, m.qty + (t.dir === 'out' ? c.qty : -c.qty)); });
  if (t.paidCash && t.total) Store.cash('main', t.dir === 'out' ? 'out' : 'in', t.total, 'إلغاء مناقلة');
  Store.log('إلغاء مناقلة', t.phName); save();
}, 'إلغاء المناقلة');
Actions.phAdd = () => UI.modal({ title: 'صيدلية جديدة', body: UI.field('الاسم', 'name', { required: 1 }) + UI.field('الهاتف', 'phone'), onSubmit: v => { Store.db.pharmacies.push({ id: 'ph' + uid(), name: v.name, phone: v.phone }); save(); } });
Actions.phDel = el => { Store.db.pharmacies = Store.db.pharmacies.filter(p => p.id !== el.dataset.id); if (App.draft.tr && App.draft.tr.ph === el.dataset.id) App.draft.tr.ph = ''; save(); };

/* ================= Cash box ================= */
Pages.cash = {
  side(sub) { return UI.side({ tab: 'cash', icon: '🏛', title: 'الصندوق', items: [{ id: 'overview', label: 'نظرة عامة', ico: '🏛' }, { id: 'sales', label: 'سجلات المبيعات', ico: '🧾' }, { id: 'reports', label: 'التقارير', ico: '📊' }, { id: 'shifts', label: 'الورديات', ico: '⏱' }], cur: sub || 'overview', footer: '<button class="btn green block" data-act="refresh">⟳ تحديث</button>' }); },
  main(sub) {
    const db = Store.db, total = Store.box('sales').balance;
    if (sub === 'sales') return `<div class="page-head"><h2>سجلات المبيعات</h2></div>` + UI.table(['الفاتورة', 'التاريخ', 'العميل', 'الإجمالي', 'النوع', 'إجراءات'], db.sales.map(s => [`#${String(s.no).padStart(6, '0')}`, s.date + ' ' + s.time, esc(s.customer), fmt(s.total), s.returned ? '<span class="badge b-r">مرتجعة</span>' : s.type === 'credit' ? '<span class="badge b-o">آجل</span>' : '<span class="badge b-g">نقدي</span>', `<button class="btn sm" data-act="receipt" data-id="${s.id}">عرض</button> ${s.returned ? '' : `<button class="btn sm red" data-act="saleReturn" data-id="${s.id}">إرجاع</button>`}`]), 'لا توجد مبيعات بعد');
    if (sub === 'reports') return `<div class="page-head"><h2>تقارير الصندوق</h2><button class="btn green" data-act="cashCsv">⬇ تصدير CSV</button></div>` + UI.table(['التاريخ', 'الوقت', 'الصندوق', 'النوع', 'المبلغ', 'البيان'], db.cashTx.map(t => [t.date, t.time, esc(t.box), t.type === 'in' ? '<span class="badge b-g">إيداع</span>' : '<span class="badge b-o">سحب</span>', fmt(t.amount), esc(t.note || '')]), 'لا توجد حركات بعد');
    return `<div class="page-head"><h2>نظرة عامة</h2></div><div class="banner"><div>إجمالي السيولة النقدية</div><div class="num">${total < 0 ? '-' : ''}${fmt(Math.abs(total))} د.ع</div></div>
    <div class="section-title">إجراءات سريعة</div><div class="grid g3"><div class="qa" data-act="cashOp" data-t="transfer"><div class="sico c-b">💳</div>ترحيل</div><div class="qa" data-act="cashOp" data-t="out"><div class="sico c-o">⊖</div>سحب</div><div class="qa" data-act="cashOp" data-t="in"><div class="sico c-g">⊕</div>إيداع</div></div>
    <div class="section-title">الصناديق النشطة</div><div class="grid g2">${db.boxes.map(b => `<div class="card" style="min-height:200px;display:flex;flex-direction:column;justify-content:space-between"><b>💼 ${esc(b.name)}</b><b style="font-size:20px;direction:ltr;text-align:right">${b.balance < 0 ? '-' : ''}${fmt(Math.abs(b.balance))} د.ع</b></div>`).join('')}</div>`;
  }
};
Actions.cashOp = el => {
  const t = el.dataset.t, boxes = Store.db.boxes.map(b => [b.id, b.name]);
  UI.modal({
    title: { in: '⊕ إيداع', out: '⊖ سحب', transfer: '💳 ترحيل بين الصناديق' }[t], body: (t === 'transfer' ? UI.field('من', 'from', { options: boxes, value: 'sales' }) + UI.field('إلى', 'to', { options: boxes, value: 'main' }) : UI.field('الصندوق', 'box', { options: boxes })) + UI.field('المبلغ', 'amount', { type: 'number', min: 0.01, required: 1 }) + UI.field('ملاحظة', 'note'),
    onSubmit: v => {
      const a = Number(v.amount);
      if (t === 'transfer') { if (v.from === v.to) { UI.toast('اختر صندوقين مختلفين', 'err'); return false; } Store.cash(v.from, 'out', a, 'ترحيل إلى ' + Store.box(v.to).name); Store.cash(v.to, 'in', a, 'ترحيل من ' + Store.box(v.from).name); Store.log('ترحيل نقدي', `${fmt(a)} د.ع`); }
      else { if (t === 'out' && Store.box(v.box).balance < a && !confirm('الرصيد غير كافٍ، هل تريد المتابعة؟')) return false; Store.cash(v.box, t, a, v.note || (t === 'in' ? 'إيداع' : 'سحب')); Store.log(t === 'in' ? 'إيداع نقدي' : 'سحب نقدي', `${fmt(a)} د.ع`); }
      save(); UI.toast('تمت العملية');
    }
  });
};
Actions.cashCsv = () => UI.csv('cash.csv', [['التاريخ', 'الوقت', 'الصندوق', 'النوع', 'المبلغ', 'البيان'], ...Store.db.cashTx.map(t => [t.date, t.time, t.box, t.type, t.amount, t.note])]);
