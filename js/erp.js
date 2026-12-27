/* Olivia Smart ERP - phases 5-10 shared logic (browser + Electron service). Pure functions over the db object.
   Every figure is computed from real records; nothing here invents data and nothing here executes a business action
   except the explicit *Op helpers that the service calls after checking permissions. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stock.js'), require('./calc.js')); else root.Erp = factory(root.Stock, root.Calc);
})(typeof self !== 'undefined' ? self : this, function (Stock, Calc) {
  const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
  const r2 = n => Math.round((num(n) + Number.EPSILON) * 100) / 100;
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const todayStr = () => Stock.todayStr();
  const shift = (d, n) => Stock.shift(d, n);
  const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  const settings = db => db.settings || {};

  /* ---------- periods ---------- */
  const PERIODS = { today: 1, week: 7, month: 30, '3m': 90, '6m': 180, year: 365 };
  function range(kind, today, custom) {
    today = today || todayStr();
    if (kind === 'custom' && custom && custom.from && custom.to) { const f = custom.from <= custom.to ? custom.from : custom.to, t = custom.from <= custom.to ? custom.to : custom.from; const n = dayDiff(f, t) + 1; return { from: f, to: t, days: n, prev: { from: shift(f, -n), to: shift(f, -1) } }; }
    const n = PERIODS[kind] || 1;
    return { from: shift(today, -n + 1), to: today, days: n, prev: { from: shift(today, -2 * n + 1), to: shift(today, -n) } };
  }
  const inR = (d, r) => !!d && d >= r.from && d <= r.to;

  /* ---------- sales lines with TRUE profit (discount already in sale.total; bonus inside med.cost = effective cost) ---------- */
  function saleLines(db, r) {
    const meds = new Map((db.meds || []).map(m => [m.id, m])), out = [];
    for (const s of db.sales || []) {
      if (s.returned || !inR(s.date, r)) continue;
      const items = s.items || [], gross = items.reduce((a, i) => a + num(i.qty) * num(i.price), 0), f = gross > 0 ? num(s.total) / gross : 1;
      const base = items.reduce((a, i) => a + num(i.qty) * num((meds.get(i.id) || {}).cost), 0);
      for (const i of items) {
        const m = meds.get(i.id) || {}, rawCost = num(i.qty) * num(m.cost);
        const cost = s.cost !== undefined && base > 0 ? num(s.cost) * rawCost / base : rawCost;
        out.push({ saleId: s.id, date: s.date, medId: i.id, name: i.name || m.name || i.id, qty: num(i.qty), revenue: r2(num(i.qty) * num(i.price) * f), cost: r2(cost), by: s.cashier || s.by || '' });
      }
    }
    return out;
  }
  function pnl(db, r) {
    const sales = (db.sales || []).filter(s => inR(s.date, r)), live = sales.filter(s => !s.returned), ret = sales.filter(s => s.returned);
    const lines = saleLines(db, r), revenue = r2(live.reduce((a, s) => a + num(s.total), 0)), cogs = r2(lines.reduce((a, l) => a + l.cost, 0));
    const expenses = r2((db.expenses || []).filter(e => inR(e.date, r)).reduce((a, e) => a + num(e.amount), 0));
    const otherIncome = r2((db.finTx || []).filter(t => t.kind === 'income' && inR(t.date, r)).reduce((a, t) => a + num(t.amount), 0));
    const gross = r2(revenue - cogs);
    return { revenue, count: live.length, discounts: r2(live.reduce((a, s) => a + num(s.discount), 0)), returns: r2(ret.reduce((a, s) => a + num(s.total), 0)), returnsCount: ret.length, cogs, grossProfit: gross, expenses, otherIncome, netProfit: r2(gross - expenses + otherIncome), margin: revenue > 0 ? r2(gross / revenue * 100) : 0 };
  }

  /* ---------- Phase 5: finance ---------- */
  const remOf = p => Calc.remOf(p);
  function financeSummary(db, today) {
    today = today || todayStr();
    const meds = db.meds || [], stockCost = r2(meds.reduce((a, m) => a + num(m.qty) * num(m.cost), 0)), stockSale = r2(meds.reduce((a, m) => a + num(m.qty) * num(m.price), 0));
    const boxes = (db.boxes || []).map(b => ({ id: b.id, name: b.name, balance: r2(b.balance) })), accounts = (db.accounts || []).map(a => ({ id: a.id, name: a.name, type: a.type, balance: r2(a.balance) }));
    const supDebt = r2((db.purchases || []).reduce((a, p) => a + remOf(p), 0)), supCredit = r2((db.suppliers || []).reduce((a, s) => a + num(s.credit), 0));
    const custDebt = r2((db.sales || []).filter(s => !s.returned && s.type === 'credit').reduce((a, s) => a + num(s.remaining), 0));
    const cap = (db.finTx || []).filter(t => t.kind === 'capital-in' || t.kind === 'capital-out');
    const capital = r2(cap.reduce((a, t) => a + (t.kind === 'capital-in' ? 1 : -1) * num(t.amount), 0));
    const t = pnl(db, range('today', today)), m = pnl(db, range('month', today)), y = pnl(db, range('year', today));
    return { stock: { cost: stockCost, expectedSale: stockSale, expectedMargin: r2(stockSale - stockCost) }, cash: { boxes, total: r2(boxes.reduce((a, b) => a + b.balance, 0)) }, accounts: { list: accounts, total: r2(accounts.reduce((a, b) => a + b.balance, 0)) }, supplierDebts: supDebt, supplierCredit: supCredit, customerDebts: custDebt, capital, today: t, month: m, year: y };
  }
  const findBox = (db, id) => (db.boxes || []).find(b => b.id === id), findAcct = (db, id) => (db.accounts || []).find(a => a.id === id);
  /* money movement: each one writes its own finTx (+ a cashTx row when a cash box moves) so every number is traceable */
  function finOp(db, r, who, ctx) {
    const kind = r.kind, amount = r2(r.amount);
    if (kind === 'account-add') {
      const name = String(r.name || '').trim(); if (!name) return { error: 'اسم الحساب مطلوب' };
      if (!['bank', 'wallet'].includes(r.type)) return { error: 'نوع الحساب غير صالح' };
      if ((db.accounts || []).some(a => norm(a.name) === norm(name))) return { error: 'الحساب موجود مسبقاً' };
      const a = { id: 'ac' + ctx.uid(), name, type: r.type, balance: 0, createdBy: who, date: ctx.date }; (db.accounts = db.accounts || []).push(a);
      const open = r2(r.opening); if (open > 0) return finOp(db, { kind: 'capital-in', accountId: a.id, amount: open, note: 'رصيد افتتاحي' }, who, ctx);
      return { ok: true, account: a };
    }
    if (!['capital-in', 'capital-out', 'income', 'deposit', 'withdraw'].includes(kind)) return { error: 'نوع الحركة غير صالح' };
    if (!(amount > 0)) return { error: 'المبلغ غير صحيح' };
    const box = r.boxId ? findBox(db, r.boxId) : null, acct = r.accountId ? findAcct(db, r.accountId) : null;
    if (r.boxId && !box) return { error: 'الصندوق غير موجود' }; if (r.accountId && !acct) return { error: 'الحساب غير موجود' };
    if (!box && !acct) return { error: 'حدد صندوقاً أو حساباً' };
    if (['deposit', 'withdraw'].includes(kind) && !(box && acct)) return { error: 'حدد الصندوق والحساب' };
    const note = String(r.note || '').slice(0, 200), inflow = ['capital-in', 'income'].includes(kind);
    const out = (b, a) => { if (b && num(b.balance) < a) return 'رصيد الصندوق غير كافٍ'; if (!b && a && 0) return ''; return ''; };
    const dec = kind === 'capital-out' ? amount : kind === 'deposit' ? amount : 0;
    if ((kind === 'capital-out' || kind === 'deposit') && box && num(box.balance) < amount) return { error: 'رصيد الصندوق غير كافٍ' };
    if ((kind === 'capital-out' || kind === 'withdraw') && acct && !box && num(acct.balance) < amount) return { error: 'رصيد الحساب غير كافٍ' };
    if (kind === 'withdraw' && num(acct.balance) < amount) return { error: 'رصيد الحساب غير كافٍ' };
    const cash = (b, type, label) => { b.balance = r2(num(b.balance) + (type === 'in' ? amount : -amount)); (db.cashTx = db.cashTx || []).unshift({ id: ctx.uid(), date: ctx.date, time: ctx.time, box: b.name, boxId: b.id, type, amount, note: label + (note ? ' - ' + note : ''), by: who }); };
    const LBL = { 'capital-in': 'رأس مال (إيداع)', 'capital-out': 'رأس مال (سحب)', income: 'إيراد آخر' + (r.category ? ': ' + r.category : ''), deposit: 'إيداع في حساب', withdraw: 'سحب من حساب' };
    if (kind === 'deposit') { cash(box, 'out', LBL[kind]); acct.balance = r2(num(acct.balance) + amount); }
    else if (kind === 'withdraw') { acct.balance = r2(num(acct.balance) - amount); cash(box, 'in', LBL[kind]); }
    else if (box) cash(box, inflow ? 'in' : 'out', LBL[kind]);
    else acct.balance = r2(num(acct.balance) + (inflow ? amount : -amount));
    const tx = { id: 'ft' + ctx.uid(), kind, amount, boxId: box ? box.id : '', accountId: acct ? acct.id : '', category: String(r.category || '').slice(0, 60), note, by: who, date: ctx.date, time: ctx.time };
    (db.finTx = db.finTx || []).unshift(tx);
    (db.log = db.log || []).unshift({ id: ctx.uid(), op: 'حركة مالية', date: ctx.date, time: ctx.time, emp: who, details: LBL[kind] + ' · ' + amount + ' د.ع' + (note ? ' · ' + note : ''), status: 'مكتمل' });
    return { ok: true, tx };
  }
  const keyOf = (d, t) => String(d || '') + ' ' + String(t || '');
  function shiftTotals(db, sh, nowKey) {
    const all = db.cashTx || [], cut = sh.cutId ? all.findIndex(t => t.id === sh.cutId) : -1;
    const tx = (cut >= 0 ? all.slice(0, cut) : sh.cutId ? [] : all.filter(t => keyOf(t.date, t.time) >= keyOf(sh.date, sh.time))).filter(t => t.boxId === sh.boxId);
    const sum = f => r2(tx.filter(f).reduce((a, t) => a + num(t.amount), 0));
    const salesIn = sum(t => t.type === 'in' && /بيع|فاتورة|مبيعات|sale/i.test(t.note || '')), supOut = sum(t => t.type === 'out' && /مورد/.test(t.note || '')), expOut = sum(t => t.type === 'out' && /نفقه|نفقة|مصروف|راتب/.test(t.note || ''));
    const ins = sum(t => t.type === 'in'), outs = sum(t => t.type === 'out');
    return { cashSales: salesIn, otherReceipts: r2(ins - salesIn), supplierPayments: supOut, expenses: expOut, otherOut: r2(outs - supOut - expOut), in: ins, out: outs, expected: r2(num(sh.opening) + ins - outs) };
  }
  function shiftOpen(db, r, who, ctx) {
    const box = findBox(db, r.boxId); if (!box) return { error: 'الصندوق غير موجود' };
    if ((db.shifts || []).some(s => s.boxId === box.id && s.status === 'open')) return { error: 'يوجد وردية مفتوحة لهذا الصندوق' };
    const sh = { id: 'sh' + ctx.uid(), boxId: box.id, box: box.name, status: 'open', cutId: ((db.cashTx || [])[0] || {}).id || '', opening: r2(box.balance), openedBy: who, date: ctx.date, time: ctx.time };
    (db.shifts = db.shifts || []).unshift(sh); return { ok: true, shift: sh };
  }
  function shiftClose(db, r, who, ctx) {
    const sh = (db.shifts || []).find(s => s.id === r.id); if (!sh) return { error: 'الوردية غير موجودة' };
    if (sh.status !== 'open') return { error: 'الوردية مغلقة مسبقاً' };
    const counted = Number(r.counted); if (!Number.isFinite(counted) || counted < 0) return { error: 'المبلغ المعدود غير صحيح' };
    const t = shiftTotals(db, sh), diff = r2(counted - t.expected);
    Object.assign(sh, { status: 'closed', closedBy: who, closedDate: ctx.date, closedTime: ctx.time, counted: r2(counted), diff, totals: t, expected: t.expected, note: String(r.note || '').slice(0, 200) });
    (db.log = db.log || []).unshift({ id: ctx.uid(), op: 'إغلاق وردية', date: ctx.date, time: ctx.time, emp: who, details: `${sh.box} · متوقع ${t.expected} · معدود ${sh.counted} · فرق ${diff}`, status: diff === 0 ? 'مكتمل' : 'تنبيه' });
    return { ok: true, shift: sh };
  }

  /* ---------- Phase 6: analytics ---------- */
  function analytics(db, kind, today, custom) {
    const r = range(kind, today, custom), cur = saleLines(db, r), prev = saleLines(db, r.prev), by = new Map();
    const add = (l, k) => { const o = by.get(l.medId) || { medId: l.medId, name: l.name, qty: 0, revenue: 0, cost: 0, profit: 0, pQty: 0, pProfit: 0 }; if (k === 'c') { o.qty += l.qty; o.revenue += l.revenue; o.cost += l.cost; o.profit += l.revenue - l.cost; } else { o.pQty += l.qty; o.pProfit += l.revenue - l.cost; } by.set(l.medId, o); };
    cur.forEach(l => add(l, 'c')); prev.forEach(l => add(l, 'p'));
    const rows = [...by.values()].map(o => ({ ...o, revenue: r2(o.revenue), cost: r2(o.cost), profit: r2(o.profit), pProfit: r2(o.pProfit), margin: o.revenue > 0 ? r2(o.profit / o.revenue * 100) : 0, trend: o.pQty === 0 ? (o.qty > 0 ? 'new' : 'flat') : o.qty > o.pQty * 1.2 ? 'up' : o.qty < o.pQty * 0.8 ? 'down' : 'flat' }));
    const sold = rows.filter(x => x.qty > 0), top = (f, n = 10) => sold.slice().sort(f).slice(0, n);
    return {
      range: r, totals: pnl(db, r), prevTotals: pnl(db, r.prev), rows: sold,
      mostProfitable: top((a, b) => b.profit - a.profit), leastProfitable: top((a, b) => a.profit - b.profit), highVolume: top((a, b) => b.qty - a.qty),
      lossMaking: sold.filter(x => x.profit < 0).sort((a, b) => a.profit - b.profit), highMargin: sold.filter(x => x.revenue > 0).sort((a, b) => b.margin - a.margin).slice(0, 10),
      rising: sold.filter(x => x.trend === 'up' || x.trend === 'new').sort((a, b) => (b.qty - b.pQty) - (a.qty - a.pQty)).slice(0, 10), falling: rows.filter(x => x.pQty > 0 && x.qty < x.pQty * 0.8).sort((a, b) => (a.qty - a.pQty) - (b.qty - b.pQty)).slice(0, 10),
      dead: Stock.deadStock(db, today, settings(db).deadDays)
    };
  }
  function series(db, gran, from, to) {
    const out = new Map(), key = d => gran === 'month' ? d.slice(0, 7) : gran === 'week' ? shift(d, -((new Date(d + 'T00:00:00').getDay() + 1) % 7)) : d;
    for (const s of db.sales || []) { if (s.returned || s.date < from || s.date > to) continue; const k = key(s.date), o = out.get(k) || { label: k, revenue: 0, count: 0 }; o.revenue += num(s.total); o.count++; out.set(k, o); }
    for (const l of saleLines(db, { from, to })) { const k = key(l.date), o = out.get(k); if (o) o.cost = (o.cost || 0) + l.cost; }
    return [...out.values()].sort((a, b) => a.label.localeCompare(b.label)).map(o => ({ label: o.label, revenue: r2(o.revenue), count: o.count, profit: r2(o.revenue - (o.cost || 0)) }));
  }

  /* ---------- supplier price comparison / rating / split ---------- */
  const prodKey = i => String(i.catId || i.id || norm(i.name) || '');
  function priceHistory(db) {
    const sup = new Map((db.suppliers || []).map(s => [s.id, s.name])), rows = [];
    for (const p of db.purchases || []) for (const i of p.items || []) {
      const key = prodKey(i); if (!key) continue;
      const eff = num(i.effCost) || (num(i.received || i.qty) > 0 ? num(i.total || num(i.qty) * num(i.cost)) / num(i.received || i.qty) : num(i.cost));
      if (!(eff > 0)) continue;
      rows.push({ key, name: i.name || key, supplierId: p.supplierId, supplier: sup.get(p.supplierId) || p.supplierId, date: p.date || '', effCost: r2(eff), cost: num(i.cost), bonusQty: num(i.bonusQty), qty: num(i.qty), purchaseNo: p.no || '' });
    }
    return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  function compare(db, key, hist) {
    hist = hist || priceHistory(db); const rows = hist.filter(h => h.key === key), by = new Map();
    for (const h of rows) { const o = by.get(h.supplierId) || { supplierId: h.supplierId, supplier: h.supplier, last: h.effCost, lastDate: h.date, min: h.effCost, sum: 0, n: 0 }; o.sum += h.effCost; o.n++; o.min = Math.min(o.min, h.effCost); by.set(h.supplierId, o); }
    const list = [...by.values()].map(o => ({ supplierId: o.supplierId, supplier: o.supplier, last: o.last, lastDate: o.lastDate, min: o.min, avg: r2(o.sum / o.n), n: o.n })).sort((a, b) => a.last - b.last);
    return { key, name: rows[0] ? rows[0].name : key, suppliers: list, cheapest: list[0] || null, history: rows };
  }
  /* non-blocking alert while entering a purchase: is another supplier cheaper (effective cost, bonus included)? */
  function cheaper(db, key, supplierId, effCost, hist) {
    const c = compare(db, key, hist), best = c.suppliers.find(s => s.supplierId !== supplierId);
    if (!best || !(best.last < num(effCost) - 0.005)) return { alert: false };
    return { alert: true, cheapest: best, current: r2(effCost), diff: r2(num(effCost) - best.last), pct: r2((num(effCost) - best.last) / num(effCost) * 100) };
  }
  const FACTORS = { delivery: 'سرعة التوصيل', availability: 'توفر الأصناف', punctuality: 'الالتزام بالمواعيد', shortage: 'قلة النواقص', returnPolicy: 'سياسة الإرجاع', dealing: 'حسن التعامل' };
  const W = { price: 30, delivery: 15, availability: 15, punctuality: 10, shortage: 10, returnPolicy: 10, dealing: 10 };
  function ratings(db) {
    const hist = priceHistory(db), keys = [...new Set(hist.map(h => h.key))], score = new Map();
    for (const k of keys) { const c = compare(db, k, hist); if (c.suppliers.length < 2) continue; for (const s of c.suppliers) { const o = score.get(s.supplierId) || { sum: 0, n: 0 }; o.sum += c.cheapest.last / s.last; o.n++; score.set(s.supplierId, o); } }
    return (db.suppliers || []).map(s => {
      const man = (db.supRatings || {})[s.id] || {}, p = score.get(s.id), price = p ? r2(p.sum / p.n * 5) : null, parts = { price };
      Object.keys(FACTORS).forEach(f => { parts[f] = man[f] ? num(man[f]) : null; });
      let w = 0, t = 0; Object.keys(W).forEach(f => { if (parts[f] !== null && parts[f] !== undefined) { w += W[f]; t += W[f] * parts[f]; } });
      return { supplierId: s.id, supplier: s.name, parts, overall: w ? r2(t / w) : null, coverage: r2(w), complete: w === 100, deliveryFee: num(man.deliveryFee), comparedItems: p ? p.n : 0 };
    }).sort((a, b) => (b.overall || 0) - (a.overall || 0));
  }
  function rateOp(db, r, who, ctx) {
    const s = (db.suppliers || []).find(x => x.id === r.supplierId); if (!s) return { error: 'المورد غير موجود' };
    const cur = (db.supRatings = db.supRatings || {})[s.id] = (db.supRatings[s.id] || {});
    Object.keys(FACTORS).forEach(f => { if (r[f] !== undefined && r[f] !== '') { const v = Number(r[f]); if (!(v >= 1 && v <= 5)) return; cur[f] = v; } });
    if (r.deliveryFee !== undefined) cur.deliveryFee = Math.max(0, num(r.deliveryFee));
    cur.by = who; cur.date = ctx.date; return { ok: true };
  }
  /* recommendation only: cheapest effective cost per line, then drop suppliers whose delivery fee outweighs the saving */
  function splitPurchase(db, lines, hist) {
    hist = hist || priceHistory(db); const fees = {}; (db.suppliers || []).forEach(s => { fees[s.id] = num(((db.supRatings || {})[s.id] || {}).deliveryFee); });
    const opts = lines.map(l => ({ l, c: compare(db, l.key, hist).suppliers })), usable = opts.filter(o => o.c.length);
    let allowed = new Set(usable.flatMap(o => o.c.map(s => s.supplierId)));
    const price = (o, set) => o.c.filter(s => set.has(s.supplierId)).sort((a, b) => a.last - b.last)[0];
    const total = set => { let t = 0, used = new Set(); for (const o of usable) { const b = price(o, set); if (!b) return Infinity; t += b.last * num(o.l.qty); used.add(b.supplierId); } return r2(t + [...used].reduce((a, id) => a + (fees[id] || 0), 0)); };
    let best = total(allowed);
    for (let go = true; go && allowed.size > 1;) { go = false; for (const id of [...allowed]) { const s2 = new Set(allowed); s2.delete(id); const t = total(s2); if (t < best - 0.005) { best = t; allowed = s2; go = true; break; } } }
    const plan = {}, missing = lines.filter(l => !usable.some(o => o.l === l));
    for (const o of usable) { const b = price(o, allowed); (plan[b.supplierId] = plan[b.supplierId] || { supplierId: b.supplierId, supplier: b.supplier, fee: fees[b.supplierId] || 0, items: [], subtotal: 0 }); const x = { key: o.l.key, name: o.l.name || compare(db, o.l.key, hist).name, qty: num(o.l.qty), unitCost: b.last, total: r2(b.last * num(o.l.qty)) }; plan[b.supplierId].items.push(x); plan[b.supplierId].subtotal = r2(plan[b.supplierId].subtotal + x.total); }
    const list = Object.values(plan), singles = [...new Set(usable.flatMap(o => o.c.map(s => s.supplierId)))].map(id => ({ id, t: total(new Set([id])) })).filter(x => Number.isFinite(x.t)).sort((a, b) => a.t - b.t)[0];
    return { suppliers: list, total: list.length ? best : 0, feesTotal: r2(list.reduce((a, s) => a + s.fee, 0)), missing: missing.map(l => l.name || l.key), singleSupplierBest: singles || null, note: 'توصية فقط — لا يتم أي شراء تلقائياً' };
  }

  /* ---------- Phase 7: smart purchasing (recommendation only) ---------- */
  function purchasePlan(db, today) {
    const fc = Stock.forecast(db, today), hist = priceHistory(db), meds = new Map((db.meds || []).map(m => [m.id, m]));
    const need = fc.filter(r => r.suggest > 0 || r.status !== 'ok'), lines = [];
    const rows = need.map(r => { const m = meds.get(r.medId) || {}, key = String(m.catalogId || m.id), c = compare(db, key, hist), b = c.cheapest; const q = Math.max(1, r.suggest); if (b) lines.push({ key, name: r.name, qty: q }); return { medId: r.medId, name: r.name, qty: r.qty, daysLeft: r.daysLeft, status: r.status, suggest: q, supplierId: b ? b.supplierId : (m.supplier || ''), supplier: b ? b.supplier : '', unitCost: b ? b.last : num(m.cost), total: r2(q * (b ? b.last : num(m.cost))), basis: b ? 'أرخص مورد (مع البونص)' : 'آخر تكلفة معروفة' }; });
    return { rows, split: lines.length ? splitPurchase(db, lines, hist) : null, total: r2(rows.reduce((a, x) => a + x.total, 0)), note: 'توصية فقط — يعتمدها المدير ولا تُنفّذ تلقائياً' };
  }

  /* ---------- Phase 8: anomalies + approval workflow ---------- */
  function anomalies(db, today, days) {
    today = today || todayStr(); const from = shift(today, -((days || 30) - 1)), s = settings(db), lim = num(s.discountLimitPct) || 10, bigQty = num(s.bigQty) || 50, out = [];
    const add = (type, severity, text, o) => out.push({ type, severity, text, ...o });
    const sales = (db.sales || []).filter(x => x.date >= from && x.date <= today);
    const rets = {}; sales.filter(x => x.returned).forEach(x => { const k = (x.returnedBy || x.cashier || '') + '|' + x.date; (rets[k] = rets[k] || []).push(x); });
    for (const [k, v] of Object.entries(rets)) if (v.length >= (num(s.cancelAlert) || 2)) add('cancel', v.length >= 3 ? 'high' : 'medium', `${v.length} فواتير ملغاة/مرتجعة من ${k.split('|')[0]} بتاريخ ${k.split('|')[1]}`, { user: k.split('|')[0], date: k.split('|')[1], ref: v.map(x => x.no || x.id).join('،') });
    const byUser = {}; sales.filter(x => x.returned).forEach(x => { const u = x.returnedBy || x.cashier || ''; byUser[u] = (byUser[u] || 0) + 1; });
    for (const [u, n] of Object.entries(byUser)) if (n >= 3) add('repeated-returns', 'high', `مرتجعات متكررة (${n}) للمستخدم ${u} خلال ${days || 30} يوماً`, { user: u });
    for (const x of sales) {
      const gross = num(x.subtotal) || num(x.total) + num(x.discount), pct = gross > 0 ? num(x.discount) / gross * 100 : 0;
      if (num(x.discount) > 0 && pct > lim) add('big-discount', pct > lim * 2 ? 'high' : 'medium', `خصم ${r2(pct)}% على الفاتورة ${x.no || x.id} (الحد ${lim}%)`, { user: x.cashier, date: x.date, ref: x.no || x.id });
      for (const i of x.items || []) if (num(i.qty) >= bigQty) add('unusual-qty', 'medium', `كمية كبيرة (${i.qty}) في الفاتورة ${x.no || x.id}`, { user: x.cashier, date: x.date, ref: x.no || x.id });
    }
    for (const t of db.auditTrail || []) if (t.kind === 'price' && t.date >= from) { const ch = num(t.old) > 0 ? Math.abs(num(t.new) - num(t.old)) / num(t.old) * 100 : 100; add('price-edit', ch > 20 ? 'high' : 'low', `تعديل سعر ${t.name}: ${t.old} ← ${t.new} (${r2(ch)}%)`, { user: t.by, date: t.date, ref: t.medId }); }
    for (const m of db.stockMoves || []) if (m.date >= from && ['manual', 'dispose', 'adjust'].includes(m.type)) add('stock-edit', m.type === 'manual' ? 'high' : 'medium', `تعديل مخزون ${m.name}: ${m.before} ← ${m.after} (${m.type})`, { user: m.by, date: m.date, ref: m.medId });
    for (const sh of db.shifts || []) if (sh.status === 'closed' && sh.diff && sh.closedDate >= from) add('cash-diff', Math.abs(sh.diff) > 5000 ? 'high' : 'medium', `فرق صندوق ${sh.box}: ${sh.diff > 0 ? 'زيادة' : 'عجز'} ${Math.abs(sh.diff)}`, { user: sh.closedBy, date: sh.closedDate, ref: sh.id });
    const un = {}; for (const l of db.log || []) if (l.date >= from && (l.status === 'مرفوض' || /غير مصرح/.test(l.op || ''))) { const k = l.emp || 'غير معروف'; un[k] = (un[k] || 0) + 1; }
    for (const [u, n] of Object.entries(un)) add('unauthorized', n >= 5 ? 'high' : 'medium', `${n} محاولة وصول/عملية مرفوضة من ${u}`, { user: u });
    const rank = { high: 0, medium: 1, low: 2 }; return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
  }
  /* an approver grants a single-use permission for an operation the requester cannot do alone */
  function requestOp(db, r, ctx) {
    const ex = (db.approvals || []).find(a => a.opType === r.opType && a.by === r.by && a.ref === r.ref && a.status === 'pending');
    if (ex) { if (r.amount !== undefined) ex.amount = Math.max(num(ex.amount), num(r.amount)); return ex; }
    const a = { id: 'ap' + ctx.uid(), type: 'op', opType: r.opType, ref: r.ref, label: r.label, amount: r.amount, reason: r.reason || '', by: r.by, date: ctx.date, time: ctx.time, status: 'pending' };
    (db.approvals = db.approvals || []).unshift(a); return a;
  }
  const grantFor = (db, opType, by, ref, amount) => (db.approvals || []).find(a => a.type === 'op' && a.opType === opType && a.by === by && a.ref === ref && a.status === 'approved' && !a.used && (amount === undefined || num(a.amount) >= num(amount) - 0.001));
  function decideOp(db, r, who, ctx) {
    const a = (db.approvals || []).find(x => x.id === r.id && x.type === 'op'); if (!a) return { error: 'الطلب غير موجود' };
    if (a.status !== 'pending') return { error: 'تم البتّ في الطلب مسبقاً' };
    if (a.by === who) return { error: 'لا يمكن اعتماد طلبك بنفسك' };
    Object.assign(a, { status: r.approve ? 'approved' : 'rejected', decidedBy: who, decidedDate: ctx.date, decidedTime: ctx.time, note: String(r.note || '').slice(0, 200) });
    (db.log = db.log || []).unshift({ id: ctx.uid(), op: r.approve ? 'اعتماد عملية' : 'رفض عملية', date: ctx.date, time: ctx.time, emp: who, details: `${a.label} (${a.by})`, status: 'مكتمل' });
    return { ok: true, request: a };
  }

  /* ---------- Phase 9: AI manager grounded in real queries ---------- */
  const IQD = n => Number(r2(n)).toLocaleString('en-US') + ' د.ع';
  function periodOf(q) { return /اليوم|هسه|الحين/.test(q) ? 'today' : /امس|البارحه|مبارح/.test(q) ? 'yesterday' : /اسبوع|الاسبوع/.test(q) ? 'week' : /سنه|السنه|عام/.test(q) ? 'year' : /شهر|الشهر/.test(q) ? 'month' : 'today'; }
  const PNAME = { today: 'اليوم', yesterday: 'أمس', week: 'آخر 7 أيام', month: 'آخر 30 يوماً', year: 'آخر سنة' };
  function rangeOf(p, today) { return p === 'yesterday' ? { from: shift(today, -1), to: shift(today, -1), days: 1, prev: { from: shift(today, -2), to: shift(today, -2) } } : range(p, today); }
  function ask(db, question, P, today) {
    today = today || todayStr(); P = P || []; const q = norm(question), has = k => P.includes(k), fin = has('finance.view'), cost = has('cost.view');
    const deny = need => ({ ok: true, intent: 'denied', answer: 'هذه المعلومة تحتاج صلاحية ' + need + ' وليست متاحة لحسابك.' });
    const per = periodOf(q), r = rangeOf(per, today), pn = PNAME[per];
    const has2 = re => re.test(q);
    if (has2(/ليش|لماذا|ليه|شلون|سبب/) && has2(/نزل|انخفض|قل|تراجع|هبط|ضعف/) && has2(/ربح|مبيعات/)) {
      if (!cost || !fin) return deny('عرض الأرباح والتكاليف');
      const a = pnl(db, r), b = pnl(db, r.prev), d = (x, y) => r2(x - y), why = [];
      if (d(a.revenue, b.revenue) < 0) why.push(`المبيعات أقل بـ ${IQD(b.revenue - a.revenue)}`);
      if (a.margin < b.margin) why.push(`هامش الربح نزل من ${b.margin}% إلى ${a.margin}%`);
      if (a.discounts > b.discounts) why.push(`الخصومات زادت ${IQD(a.discounts - b.discounts)}`);
      if (a.returns > b.returns) why.push(`المرتجعات زادت ${IQD(a.returns - b.returns)}`);
      if (a.expenses > b.expenses) why.push(`المصروفات زادت ${IQD(a.expenses - b.expenses)}`);
      const an = analytics(db, per === 'yesterday' ? 'today' : per, today), fall = an.falling.slice(0, 3).map(x => x.name);
      if (fall.length) why.push('أصناف تراجعت مبيعاتها: ' + fall.join('، '));
      const dn = a.netProfit < b.netProfit;
      return { ok: true, intent: 'profit-why', data: { current: a, previous: b }, answer: dn ? `صافي الربح ${pn} ${IQD(a.netProfit)} مقابل ${IQD(b.netProfit)} للفترة السابقة. الأسباب من البيانات: ${why.length ? why.join('؛ ') : 'لا يوجد سبب واضح في الأرقام المسجلة'}.` : `الربح لم ينخفض: ${IQD(a.netProfit)} ${pn} مقابل ${IQD(b.netProfit)} للفترة السابقة.` };
    }
    if (has2(/افضل|احسن|ارخص/) && has2(/مورد/)) {
      if (!fin) return deny('الأقسام المالية'); const rt = ratings(db).filter(x => x.overall !== null);
      if (!rt.length) return { ok: true, intent: 'supplier-best', answer: 'لا توجد بيانات كافية لتقييم الموردين (سجّل فواتير شراء من أكثر من مورد أو أدخل تقييماً).' };
      const b = rt[0]; return { ok: true, intent: 'supplier-best', data: rt.slice(0, 5), answer: `أفضل مورد حسب التقييم: ${b.supplier} (${b.overall}/5)${b.comparedItems ? ` — أرخص في ${b.comparedItems} صنف مقارَن` : ''}${b.complete ? '' : ' — التقييم جزئي (عوامل ناقصة)'}.` };
    }
    if (has2(/نشتري|اشتري|شراء|نطلب|اطلب/)) {
      if (!fin) return deny('الأقسام المالية'); const pl = purchasePlan(db, today);
      if (!pl.rows.length) return { ok: true, intent: 'buy', answer: 'لا توجد أصناف تحتاج شراء الآن حسب مبيعاتك الفعلية.' };
      return { ok: true, intent: 'buy', data: pl, answer: `يُقترح شراء ${pl.rows.length} صنف بتكلفة تقديرية ${IQD(pl.total)}: ` + pl.rows.slice(0, 5).map(x => `${x.name} (${x.suggest}${x.supplier ? ' من ' + x.supplier : ''})`).join('، ') + '. توصية فقط تحتاج اعتمادك.' };
    }
    if (has2(/ربح|ارباح|صافي|مكسب/)) {
      if (!cost || !fin) return deny('عرض الأرباح والتكاليف'); const a = pnl(db, r);
      return { ok: true, intent: 'profit', period: per, data: a, answer: `صافي الربح ${pn}: ${IQD(a.netProfit)} (إجمالي الربح ${IQD(a.grossProfit)} − مصروفات ${IQD(a.expenses)} + إيرادات أخرى ${IQD(a.otherIncome)}) من ${a.count} فاتورة، المبيعات ${IQD(a.revenue)}.` };
    }
    if (has2(/مبيعات|بعنا|بيع|وارد/) && !has2(/اكثر|اقل/)) { const a = pnl(db, r); return { ok: true, intent: 'sales', period: per, data: { revenue: a.revenue, count: a.count, returns: a.returns }, answer: `مبيعات ${pn}: ${IQD(a.revenue)} من ${a.count} فاتورة${a.returnsCount ? `، مرتجعات ${IQD(a.returns)}` : ''}.` }; }
    if (has2(/اكثر|الاكثر|ينباع|اعلي/)) { const a = analytics(db, per === 'yesterday' ? 'today' : per, today), top = a.highVolume.slice(0, 5); return { ok: true, intent: 'top-sellers', data: top.map(x => ({ name: x.name, qty: x.qty })), answer: top.length ? `الأكثر مبيعاً ${pn}: ` + top.map(x => `${x.name} (${x.qty})`).join('، ') : 'لا توجد مبيعات في هذه الفترة.' }; }
    if (has2(/صلاحيه|منتهي|ينتهي|انتهاء|قريب/)) { const rc = Stock.rescue(db, today); return { ok: true, intent: 'expiry', data: { near: rc.near.length, expired: rc.expired.length }, answer: `دفعات قريبة الانتهاء: ${rc.near.length}، منتهية: ${rc.expired.length}.` + (rc.near.length ? ' الأقرب: ' + rc.near.slice(0, 3).map(x => `${x.name} (${x.expiry})`).join('، ') : '') }; }
    if (has2(/نواقص|ناقص|خلص|نفد|نفاد|قارب/)) { const fc = Stock.forecast(db, today).filter(x => x.status !== 'ok'), low = (db.meds || []).filter(m => num(m.qty) <= num(m.min) && num(m.qty) >= 0 && !m.wasted); return { ok: true, intent: 'shortage', data: { atRisk: fc.length, belowMin: low.length }, answer: `أصناف مهددة بالنفاد حسب المبيعات: ${fc.length}${fc.length ? ' (' + fc.slice(0, 4).map(x => x.name).join('، ') + ')' : ''}؛ وتحت الحد الأدنى: ${low.length}.` }; }
    if (has2(/دين|ديون|مدين|اجل|مستحق/)) { if (!fin) return deny('الأقسام المالية'); const f = financeSummary(db, today); return { ok: true, intent: 'debts', data: { suppliers: f.supplierDebts, customers: f.customerDebts }, answer: `ديون الموردين علينا: ${IQD(f.supplierDebts)}؛ ديون الزبائن لنا: ${IQD(f.customerDebts)}.` }; }
    if (has2(/صندوق|كاش|نقد|سيوله|خزينه|حساب/)) { if (!fin) return deny('الأقسام المالية'); const f = financeSummary(db, today); return { ok: true, intent: 'cash', data: f.cash, answer: `رصيد الصناديق النقدية ${IQD(f.cash.total)}` + (f.accounts.list.length ? `، والحسابات (بنك/محفظة) ${IQD(f.accounts.total)}` : '') + '.' }; }
    if (has2(/راكد|ميت|ما ينباع|مايتحرك/)) { const d = Stock.deadStock(db, today); return { ok: true, intent: 'dead', data: { count: d.length }, answer: `أصناف راكدة (بلا بيع منذ ${num(settings(db).deadDays) || 90} يوماً): ${d.length}` + (cost && d.length ? `، قيمتها ${IQD(d.reduce((a, x) => a + num(x.qty) * num(x.cost), 0))}` : '') + '.' }; }
    if (has2(/قيمه/) && has2(/مخزون|بضاعه/) || has2(/راس المال/)) { if (!cost) return deny('رؤية التكلفة'); const f = financeSummary(db, today); return { ok: true, intent: 'stock-value', data: f.stock, answer: `قيمة المخزون بالتكلفة ${IQD(f.stock.cost)} وبسعر البيع المتوقع ${IQD(f.stock.expectedSale)}.` }; }
    if (has2(/تنبيه|شذوذ|مشبوه|احتيال|مراقبه|خطر/)) { if (!fin) return deny('الأقسام المالية'); const a = anomalies(db, today); return { ok: true, intent: 'alerts', data: a.slice(0, 10), answer: a.length ? `يوجد ${a.length} تنبيه: ` + a.slice(0, 4).map(x => x.text).join('؛ ') : 'لا توجد تنبيهات شذوذ في آخر 30 يوماً.' }; }
    return { ok: true, intent: 'unknown', answer: 'لم أفهم السؤال. أجيب فقط من بيانات النظام، جرّب: «شكد ربحنا اليوم؟»، «شنو نشتري باجر؟»، «أفضل مورد؟»، «ليش الربح نزل؟»، «شكد بعنا هالأسبوع؟»، «الأدوية القريبة من الانتهاء؟»، «النواقص؟»، «الديون؟».' };
  }
  function dailyReport(db, P, today) {
    today = today || todayStr(); P = P || []; const fin = P.includes('finance.view'), cost = P.includes('cost.view'), items = [];
    const t = pnl(db, range('today', today)), y = pnl(db, rangeOf('yesterday', today)), rc = Stock.rescue(db, today), fc = Stock.forecast(db, today).filter(x => x.status !== 'ok'), an = analytics(db, 'today', today);
    items.push({ n: 1, title: 'مبيعات اليوم', text: `${IQD(t.revenue)} من ${t.count} فاتورة (أمس ${IQD(y.revenue)})` });
    items.push({ n: 2, title: 'صافي الربح', text: cost && fin ? `${IQD(t.netProfit)} (إجمالي ${IQD(t.grossProfit)})` : 'يحتاج صلاحية الأرباح' });
    items.push({ n: 3, title: 'المصروفات', text: fin ? IQD(t.expenses) : 'يحتاج صلاحية مالية' });
    const f = fin ? financeSummary(db, today) : null;
    items.push({ n: 4, title: 'النقد والحسابات', text: f ? `صناديق ${IQD(f.cash.total)}${f.accounts.list.length ? ' · حسابات ' + IQD(f.accounts.total) : ''}` : 'يحتاج صلاحية مالية' });
    items.push({ n: 5, title: 'الأكثر مبيعاً', text: an.highVolume.length ? an.highVolume.slice(0, 3).map(x => `${x.name} (${x.qty})`).join('، ') : 'لا مبيعات اليوم' });
    items.push({ n: 6, title: 'النواقص', text: fc.length ? `${fc.length} صنف مهدد: ` + fc.slice(0, 3).map(x => x.name).join('، ') : 'لا نواقص متوقعة' });
    items.push({ n: 7, title: 'الصلاحية', text: `قريبة: ${rc.near.length} · منتهية: ${rc.expired.length}` });
    items.push({ n: 8, title: 'الديون', text: f ? `موردون ${IQD(f.supplierDebts)} · زبائن ${IQD(f.customerDebts)}` : 'يحتاج صلاحية مالية' });
    const al = fin ? anomalies(db, today, 7) : null;
    items.push({ n: 9, title: 'تنبيهات الأمان', text: al ? (al.length ? `${al.length} تنبيه (أعلاها: ${al[0].text})` : 'لا تنبيهات') : 'يحتاج صلاحية مالية' });
    const pl = fin ? purchasePlan(db, today) : null;
    items.push({ n: 10, title: 'توصيات الشراء', text: pl ? (pl.rows.length ? `${pl.rows.length} صنف بتكلفة تقديرية ${IQD(pl.total)} (توصية فقط)` : 'لا حاجة للشراء') : 'يحتاج صلاحية مالية' });
    return { date: today, items, text: `تقرير OLIVIA اليومي ${today}\n` + items.map(i => `${i.n}. ${i.title}: ${i.text}`).join('\n') };
  }

  /* ---------- Phase 10: notifications, smart search, branches ---------- */
  function notifications(db, P, today) {
    today = today || todayStr(); P = P || []; const out = [], add = (id, sev, title, text, link) => out.push({ id, sev, title, text, link, date: today });
    const rc = Stock.rescue(db, today), fc = Stock.forecast(db, today).filter(x => x.status !== 'ok');
    if (rc.expired.length) add('exp-x', 'high', 'أدوية منتهية', `${rc.expired.length} دفعة منتهية الصلاحية`, '#/inventory/batches');
    if (rc.near.length) add('exp-n', 'medium', 'قريبة الانتهاء', `${rc.near.length} دفعة قريبة الانتهاء`, '#/inventory/batches');
    if (fc.length) add('stock', 'medium', 'نواقص متوقعة', `${fc.length} صنف مهدد بالنفاد`, '#/inventory/forecast');
    if (P.includes('stock.approve') || P.includes('users.admin')) { const n = (db.approvals || []).filter(a => a.status === 'pending').length + (db.stocktakes || []).filter(s => s.status === 'pending').length; if (n) add('apv', 'high', 'طلبات بانتظار الاعتماد', `${n} طلب`, '#/inventory/stocktake'); }
    if (P.includes('finance.view')) { const an = anomalies(db, today, 7).filter(x => x.severity === 'high'); if (an.length) add('anom', 'high', 'تنبيهات أمان', `${an.length} تنبيه عالي الخطورة`, '#/erp/security'); const sd = (db.purchases || []).filter(p => remOf(p) > 0).length; if (sd) add('debt', 'low', 'مستحقات موردين', `${sd} فاتورة غير مسددة`, '#/suppliers'); }
    return out;
  }
  const FIELDS = ['name', 'ingredient', 'barcode', 'manufacturer', 'company', 'category', 'type', 'strength', 'form', 'pack'];
  function search(db, query, limit) {
    const q = norm(query); if (!q) return []; const toks = q.split(' ').filter(Boolean), res = [];
    for (const m of db.meds || []) {
      let score = 0; const hay = FIELDS.map(f => norm(m[f])), all = hay.join(' ');
      if (norm(m.barcode) === q) score += 100;
      for (const t of toks) { if (!all.includes(t)) { score = -1; break; } hay.forEach((h, i) => { if (h.startsWith(t)) score += i === 0 ? 10 : 6; else if (h.includes(t)) score += i === 0 ? 5 : 3; }); }
      if (score > 0) res.push({ medId: m.id, name: m.name, barcode: m.barcode, qty: num(m.qty), price: num(m.price), score });
    }
    return res.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit || 30);
  }
  /* camera/OCR candidates: never auto-pick unless exactly one strong match; otherwise ask the user to confirm */
  function recognize(db, texts) {
    const seen = new Map(); for (const t of texts || []) for (const r of search(db, t, 5)) { const o = seen.get(r.medId); if (!o || r.score > o.score) seen.set(r.medId, r); }
    const list = [...seen.values()].sort((a, b) => b.score - a.score), top = list[0];
    return { candidates: list.slice(0, 5), confident: !!top && top.score >= 100 || (!!top && list.length === 1 && top.score >= 15), needsConfirm: !(!!top && (top.score >= 100 || (list.length === 1 && top.score >= 15))) };
  }
  function branchReport(db, today, kind) {
    const r = range(kind || 'month', today), by = new Map((db.branches && db.branches.length ? db.branches : [{ id: 'main', name: 'الفرع الرئيسي' }]).map(b => [b.id, { id: b.id, name: b.name, revenue: 0, count: 0, cashIn: 0 }]));
    for (const s of db.sales || []) { if (s.returned || !inR(s.date, r)) continue; const o = by.get(s.branchId || 'main') || by.get('main'); if (o) { o.revenue = r2(o.revenue + num(s.total)); o.count++; } }
    return { range: r, branches: [...by.values()], enabled: !!settings(db).multiBranch };
  }

  return { range, saleLines, pnl, financeSummary, finOp, shiftOpen, shiftClose, shiftTotals, analytics, series, priceHistory, compare, cheaper, ratings, rateOp, splitPurchase, purchasePlan, anomalies, requestOp, grantFor, decideOp, ask, dailyReport, notifications, search, recognize, branchReport, norm, FACTORS, remOf };
});
