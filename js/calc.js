/* Olivia ERP - Phase 2: shared purchase math (browser + Electron service use the same code).
   effective unit cost = total cost / total received pieces (paid pieces + bonus pieces). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  /* bonusPct (percent of ordered qty, rounded to whole pieces) is added to bonusQty (free pieces) */
  function line(l) {
    const qty = Math.max(0, Math.floor(num(l.qty))), cost = Math.max(0, num(l.cost));
    const bonusQty = Math.max(0, Math.floor(num(l.bonusQty))) + Math.round(qty * Math.max(0, num(l.bonusPct)) / 100);
    const received = qty + bonusQty, total = r2(qty * cost);
    return { qty, cost, bonusQty, received, total, effCost: received > 0 ? r2(total / received) : 0 };
  }
  /* payType: cash (fully paid) | credit (nothing paid) | partial (paid amount clamped to [0,total]) */
  function payment(total, payType, paid) {
    total = r2(num(total));
    const p = payType === 'credit' ? 0 : payType === 'partial' ? Math.min(Math.max(num(paid), 0), total) : total;
    return { payType: ['cash', 'credit', 'partial'].includes(payType) ? payType : 'cash', paid: r2(p), remaining: r2(total - p) };
  }
  /* payment types are configurable (labels / enabled) in settings.payTypes; ids stay cash|credit|partial */
  const PAY_DEFAULT = { cash: 'نقداً', credit: 'آجل', partial: 'جزئي' };
  function payTypes(settings) {
    const c = (settings && settings.payTypes) || {}, out = [];
    Object.keys(PAY_DEFAULT).forEach(id => { const x = c[id] || {}; if (x.on !== false) out.push([id, String(x.label || PAY_DEFAULT[id])]); });
    return out.length ? out : [['cash', PAY_DEFAULT.cash]];
  }
  const remOf = p => r2(Math.max(0, num(p.total) - num(p.paid)));
  /* supplier settlement: mode full | partial | advance (new payment on account). Mutates db; the Electron service is the
     authority, the browser build runs the same function locally. Returns {error} or {ok, payment}. */
  function settle(db, r, who, ctx) {
    const sup = (db.suppliers || []).find(s => s.id === r.supplierId); if (!sup) return { error: 'المورد غير موجود' };
    if (!['full', 'partial', 'advance'].includes(r.mode)) return { error: 'نوع التسديد غير صالح' };
    const box = (db.boxes || []).find(b => b.id === r.boxId); if (!box) return { error: 'الصندوق غير موجود' };
    let open = (db.purchases || []).filter(p => p.supplierId === sup.id && remOf(p) > 0);
    if (r.invoiceId) open = open.filter(p => p.id === r.invoiceId);
    open.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const totalRem = r2(open.reduce((a, p) => a + remOf(p), 0));
    const amount = r.mode === 'full' ? totalRem : r2(num(r.amount));
    if (!(amount > 0)) return { error: r.mode === 'full' ? 'لا توجد مبالغ متبقية' : 'المبلغ غير صحيح' };
    if (r.mode !== 'advance' && amount > totalRem + 0.001) return { error: 'المبلغ أكبر من المتبقي' };
    const allocations = []; let left = amount;
    if (r.mode !== 'advance') open.forEach(p => { const x = r2(Math.min(left, remOf(p))); if (x > 0) { p.paid = r2(num(p.paid) + x); p.remaining = remOf(p); allocations.push({ purchaseId: p.id, no: p.no, amount: x }); left = r2(left - x); } });
    const before = r2((db.purchases || []).filter(p => p.supplierId === sup.id).reduce((a, p) => a + remOf(p), 0) + allocations.reduce((a, x) => a + x.amount, 0));
    if (r.mode === 'advance') sup.credit = r2(num(sup.credit) + amount);
    const after = r2(before - allocations.reduce((a, x) => a + x.amount, 0));
    box.balance = r2(num(box.balance) - amount);
    const label = { full: 'تسديد كامل', partial: 'تسديد جزئي', advance: 'دفعة جديدة (مقدّمة)' }[r.mode];
    (db.cashTx = db.cashTx || []).unshift({ id: ctx.uid(), date: ctx.date, time: ctx.time, box: box.name, boxId: box.id, type: 'out', amount, note: label + ' للمورد ' + sup.name, by: who });
    const payment = { id: 'sp' + ctx.uid(), supplierId: sup.id, supplier: sup.name, date: ctx.date, time: ctx.time, mode: r.mode, label, amount, boxId: box.id, box: box.name, allocations, balanceBefore: before, balanceAfter: after, note: String(r.note || '').slice(0, 200), by: who };
    (db.supPayments = db.supPayments || []).unshift(payment);
    (db.log = db.log || []).unshift({ id: ctx.uid(), op: 'تسديد مورد', date: ctx.date, time: ctx.time, emp: who, details: `${label} · ${sup.name} · ${amount} د.ع · قبل ${before} · بعد ${after}`, status: 'مكتمل' });
    return { ok: true, payment };
  }
  return { line, payment, r2, payTypes, settle, remOf, PAY_DEFAULT };
});
