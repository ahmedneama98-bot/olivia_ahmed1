/* Phase 3 - suppliers: detail view, admin-only settlement, receipt, financial log, payment types.
   Additive: overrides supView / supPay / purPay only. Settlement itself is Calc.settle (shared with the service). */
(() => {
  const api = () => typeof Auth !== 'undefined' && Auth.apiMode;
  const sup = id => Store.db.suppliers.find(x => x.id === id);
  const pays = id => (Store.db.supPayments || []).filter(p => p.supplierId === id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const canSettle = () => typeof Auth === 'undefined' || Auth.can('supplier.settle');
  const MODES = { full: 'تسديد كامل', partial: 'تسديد جزئي', advance: 'دفعة جديدة (مقدّمة)' };

  async function doSettle(req) {
    if (api()) return Auth.call('suppliers.settle', req);
    const db = Store.db, now = new Date();
    const r = Calc.settle(db, req, Ext.userName(), { uid, date: dstr(), time: tstr() });
    if (r.error) return r;
    Store.save(); return { ok: true, payment: r.payment };
  }

  function receipt(pay) {
    const s = Store.db.settings || {};
    const rows = (pay.allocations || []).map(a => `<tr><td>${esc(a.no)}</td><td>${fmt(a.amount)}</td></tr>`).join('');
    UI.modal({
      title: '🧾 سند تسديد ' + esc(pay.id), wide: false, noSubmit: true,
      body: `<div class="receipt" dir="rtl"><h3 style="text-align:center">${esc(s.name || 'OLIVIA')}</h3><p style="text-align:center">سند صرف لمورد</p>
<p>المورد: <b>${esc(pay.supplier)}</b></p><p>التاريخ: ${esc(pay.date)} ${esc(pay.time)}</p><p>النوع: ${esc(pay.label)}</p><p>من: ${esc(pay.box)}</p>
<p>المبلغ: <b>${fmt(pay.amount)} د.ع</b></p>${rows ? `<table class="tbl"><thead><tr><th>الفاتورة</th><th>المبلغ</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
<p>الرصيد قبل: ${fmt(pay.balanceBefore)} | بعد: ${fmt(pay.balanceAfter)}</p>${pay.note ? `<p>ملاحظة: ${esc(pay.note)}</p>` : ''}<p>المستخدم: ${esc(pay.by)}</p></div>
<button class="btn green block" onclick="window.print()">🖨 طباعة</button>`
    });
  }
  Actions.supReceipt = el => { const p = (Store.db.supPayments || []).find(x => x.id === el.dataset.id); if (p) receipt(p); };

  function settleModal(sid, invoiceId) {
    if (!canSettle()) { UI.toast('ليست لديك صلاحية التسديد', 'err'); return; }
    const s = sup(sid), st = D.supStats(sid);
    const open = Store.db.purchases.filter(p => p.supplierId === sid && D.remaining(p) > 0);
    UI.modal({
      title: 'تسديد للمورد ' + esc(s.name), ok: 'تسديد',
      body: `<p>المتبقي: <b class="t-r">${fmt(st.rem)} د.ع</b></p>` +
        UI.field('نوع التسديد', 'mode', { options: Object.entries(MODES), value: invoiceId ? 'partial' : 'full' }) +
        UI.field('المبلغ (للكامل يُحتسب تلقائياً)', 'amount', { type: 'number', value: invoiceId ? D.remaining(open.find(p => p.id === invoiceId) || { total: 0, paid: 0 }) : st.rem, min: 0 }) +
        UI.field('الدفع من', 'box', { options: Store.db.boxes.map(b => [b.id, b.name]) }) +
        UI.field('الفاتورة (اختياري)', 'invoice', { options: [['', 'الأقدم أولاً'], ...open.map(p => [p.id, p.no + ' - متبقي ' + fmt(D.remaining(p))])], value: invoiceId || '' }) +
        UI.field('ملاحظة', 'note', {}),
      onSubmit: v => {
        doSettle({ supplierId: sid, mode: v.mode, amount: Number(v.amount), boxId: v.box, invoiceId: v.invoice || undefined, note: v.note || '' }).then(r => {
          if (r && r.error) { UI.toast(r.error, 'err'); return; }
          UI.toast('تم التسديد'); App.render(); if (r.payment) receipt(r.payment);
        });
      }
    });
  }
  Actions.supPay = el => settleModal(el.dataset.id);
  Actions.purPay = el => { const p = Store.db.purchases.find(x => x.id === el.dataset.id); if (p) settleModal(p.supplierId, p.id); };

  Actions.supView = el => {
    const s = sup(el.dataset.id), st = D.supStats(s.id), db = Store.db;
    const inv = db.purchases.filter(p => p.supplierId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const last = inv[0], ps = pays(s.id), fin = canSettle();
    const status = st.rem > 0 ? '<span class="badge red">عليه مستحقات</span>' : '<span class="badge green">مسدّد</span>';
    const cash = (db.cashTx || []).filter(c => (c.note || '').includes('للمورد ' + s.name)).slice(0, 20);
    UI.modal({
      title: '🚚 ' + esc(s.name), wide: true, noSubmit: true,
      body: `<div class="grid g3" style="margin-bottom:14px">${UI.stat('🧾', 'c-b', 'الفواتير', st.count)}${UI.stat('🛒', 'c-g', 'إجمالي المشتريات', fmt(st.total))}${UI.stat('💳', 'c-r', 'المتبقي', fmt(st.rem))}${UI.stat('✅', 'c-g', 'المسدد', fmt(st.total - st.rem))}${UI.stat('➕', 'c-b', 'رصيد مقدّم', fmt(s.credit || 0))}${UI.stat('📅', 'c-b', 'آخر شراء', last ? esc(last.date) : '—')}</div>
<p>الحالة: ${status} ${fin && st.rem > 0 ? `<button class="btn green sm" data-act="supPay" data-id="${s.id}">💵 تسديد</button>` : ''} ${fin ? `<button class="btn sm" data-act="supPay" data-id="${s.id}">➕ دفعة جديدة</button>` : ''}</p>
<h4>الفواتير</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الإجمالي</th><th>المسدد</th><th>المتبقي</th><th>الدفع</th></tr></thead><tbody>${inv.map(p => `<tr><td>${esc(p.no)}</td><td>${esc(p.date)}</td><td>${fmt(p.total)}</td><td>${fmt(p.paid)}</td><td>${fmt(D.remaining(p))}</td><td>${esc(p.payType || '')}</td></tr>`).join('') || '<tr><td colspan="6">لا فواتير</td></tr>'}</tbody></table></div>
<h4>سجل التسديدات (السجل المالي)</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>من</th><th>المستخدم</th><th></th></tr></thead><tbody>${ps.map(p => `<tr><td>${esc(p.date)} ${esc(p.time)}</td><td>${esc(p.label)}</td><td>${fmt(p.amount)}</td><td>${esc(p.box)}</td><td>${esc(p.by)}</td><td><button class="ibtn" data-act="supReceipt" data-id="${p.id}">🖨</button></td></tr>`).join('') || '<tr><td colspan="6">لا تسديدات</td></tr>'}</tbody></table></div>
${cash.length ? '<h4>حركات الخزنة المرتبطة</h4><ul>' + cash.map(c => `<li>${esc(c.date || '')} ${esc(c.time || '')} - ${fmt(c.amount)} د.ع ${c.by ? '- ' + esc(c.by) : ''}</li>`).join('') + '</ul>' : ''}`
    });
  };

  /* payment types settings card (appended to the inventory settings page) */
  const inv = Pages.inventory, om = inv.main;
  inv.main = function (sub, arg, st) {
    const h = om.call(this, sub, arg, st);
    if ((sub || 'overview') !== 'settings') return h;
    const pt = (Store.db.settings && Store.db.settings.payTypes) || {};
    const defs = Calc.PAY_DEFAULT;
    const row = k => { const c = pt[k] || { label: defs[k], on: true }; return `<div class="toolbar"><label><input type="checkbox" data-pt-on="${k}" ${c.on === false ? '' : 'checked'} ${k === 'cash' ? 'disabled' : ''}> ${k === 'cash' ? 'نقداً' : k === 'credit' ? 'آجل' : 'جزئي'}</label><input class="inp" data-pt-label="${k}" value="${esc(c.label)}"></div>`; };
    return h + `<div class="card" style="max-width:520px;margin-top:14px"><h4>طرق دفع المشتريات</h4>${['cash', 'credit', 'partial'].map(row).join('')}<button class="btn green" data-act="payTypesSave">💾 حفظ</button></div>`;
  };
  Actions.payTypesSave = () => {
    const o = {};
    ['cash', 'credit', 'partial'].forEach(k => { const l = document.querySelector(`[data-pt-label=${k}]`), on = document.querySelector(`[data-pt-on=${k}]`); o[k] = { label: (l && l.value.trim()) || Calc.PAY_DEFAULT[k], on: k === 'cash' ? true : !!(on && on.checked) }; });
    Store.db.settings = Store.db.settings || {}; Store.db.settings.payTypes = o; Store.log('تعديل طرق الدفع', 'إعدادات'); save(); UI.toast('تم الحفظ');
  };
})();
