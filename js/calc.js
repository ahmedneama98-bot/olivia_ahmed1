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
  return { line, payment, r2 };
});
