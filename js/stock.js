/* Olivia ERP - Phase 4: shared stock logic (browser + Electron service).
   Batches (lots) hold the per-expiry quantity `left`; med.qty stays the source of truth for totals and
   batches are reconciled to it (FEFO consumption). Reports are computed only from real db content. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Stock = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 86400000;
  const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
  const r2 = n => Math.round(num(n) * 100) / 100;
  const rid = () => Math.random().toString(36).slice(2, 10);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayStr = () => iso(new Date());
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / DAY);
  const EXP_KEY = e => e || '9999-12-31';

  const LEVELS_DEFAULT = [30, 60, 90];
  function levels(settings) {
    const l = ((settings || {}).expiryLevels || []).map(num).filter(x => x > 0).sort((a, b) => a - b);
    return l.length ? [...new Set(l)] : LEVELS_DEFAULT.slice();
  }

  /* make every batch carry id + remaining quantity, then reconcile sum(left) to med.qty (FEFO) */
  function sync(m, today) {
    today = today || todayStr();
    const bs = m.batches = m.batches || [];
    bs.forEach(b => { if (!b.id) b.id = 'b' + rid(); if (b.left === undefined || b.left === null) b.left = num(b.qty); b.left = Math.max(0, num(b.left)); });
    const qty = Math.max(0, num(m.qty));
    let total = bs.reduce((a, b) => a + b.left, 0);
    if (total > qty) {
      let over = total - qty;
      const order = bs.filter(b => b.left > 0).sort((a, b) => ((EXP_KEY(a.expiry) < today) - (EXP_KEY(b.expiry) < today)) || EXP_KEY(a.expiry).localeCompare(EXP_KEY(b.expiry)));
      for (const b of order) { const t = Math.min(b.left, over); b.left -= t; over -= t; if (over <= 0) break; }
    } else if (total < qty) {
      let ub = bs.find(b => b.unbatched);
      if (!ub) { ub = { id: 'ub' + rid(), lot: '', expiry: m.expiry || '', qty: 0, left: 0, cost: m.cost, unbatched: true, date: today }; bs.push(ub); }
      ub.left += qty - total; ub.qty = Math.max(num(ub.qty), ub.left);
    }
    return m;
  }
  const syncAll = (db, today) => { (db.meds || []).forEach(m => sync(m, today)); return db; };

  /* FEFO allocation: non-expired first, earliest expiry first. `taken` lets a caller allocate several lines in sequence. */
  function fefo(m, qty, taken, today) {
    today = today || todayStr(); taken = taken || new Map();
    const out = []; let need = num(qty);
    const order = (m.batches || []).filter(b => num(b.left) > 0)
      .sort((a, b) => ((EXP_KEY(a.expiry) < today) - (EXP_KEY(b.expiry) < today)) || EXP_KEY(a.expiry).localeCompare(EXP_KEY(b.expiry)));
    for (const b of order) {
      if (need <= 0) break;
      const free = num(b.left) - (taken.get(b.id) || 0); if (free <= 0) continue;
      const t = Math.min(free, need); taken.set(b.id, (taken.get(b.id) || 0) + t); need -= t;
      out.push({ batchId: b.id, lot: b.lot || '', expiry: b.expiry || '', qty: t });
    }
    return { allocations: out, short: need > 0 ? need : 0 };
  }

  function expiryLevel(expiry, lv, today) {
    if (!expiry) return { level: 'none', days: null };
    const d = daysBetween(today || todayStr(), expiry);
    if (d < 0) return { level: 'expired', days: d };
    for (const x of lv) if (d <= x) return { level: 'd' + x, days: d, within: x };
    return { level: 'ok', days: d };
  }

  /* every batch with stock, with its alert level (configurable thresholds + expired) */
  function expiryReport(db, today) {
    today = today || todayStr(); const lv = levels(db.settings), rows = [];
    for (const m of db.meds || []) for (const b of m.batches || []) {
      if (!(num(b.left !== undefined ? b.left : b.qty) > 0)) continue;
      const e = expiryLevel(b.expiry, lv, today);
      rows.push({ medId: m.id, name: m.name, barcode: m.barcode, batchId: b.id, lot: b.lot || '', expiry: b.expiry || '', left: num(b.left !== undefined ? b.left : b.qty), supplierId: b.supplierId || '', cost: b.cost, bonusQty: b.bonusQty || 0, level: e.level, days: e.days });
    }
    rows.sort((a, b) => EXP_KEY(a.expiry).localeCompare(EXP_KEY(b.expiry)));
    const count = { expired: 0 }; lv.forEach(x => count['d' + x] = 0);
    rows.forEach(r => { if (r.level in count) count[r.level]++; });
    return { levels: lv, rows, count };
  }

  /* rescue plan: sell-first list for near-expiry, return-to-supplier list (within returnWindowDays), disposal list (expired) */
  function rescue(db, today) {
    today = today || todayStr();
    const rep = expiryReport(db, today), top = rep.levels[rep.levels.length - 1], win = num((db.settings || {}).returnWindowDays) || rep.levels[0];
    const near = rep.rows.filter(r => r.level !== 'expired' && r.days !== null && r.days <= top);
    const expired = rep.rows.filter(r => r.level === 'expired');
    const returnable = rep.rows.filter(r => r.supplierId && r.days !== null && r.days <= win);
    const bySupplier = {};
    returnable.forEach(r => { (bySupplier[r.supplierId] = bySupplier[r.supplierId] || []).push(r); });
    return { near, expired, returns: bySupplier };
  }

  const soldIn = (db, from, to) => {
    const map = {};
    for (const s of db.sales || []) { if (s.returned || !s.date || s.date < from || s.date > to) continue; for (const i of s.items || []) map[i.id] = (map[i.id] || 0) + num(i.qty); }
    return map;
  };
  const lastSold = db => {
    const map = {};
    for (const s of db.sales || []) { if (s.returned || !s.date) continue; for (const i of s.items || []) if (!map[i.id] || map[i.id] < s.date) map[i.id] = s.date; }
    return map;
  };
  const shift = (today, n) => iso(new Date(new Date(today + 'T00:00:00').getTime() + n * DAY));

  function deadStock(db, today, days) {
    today = today || todayStr(); days = days || num((db.settings || {}).deadDays) || 90;
    const last = lastSold(db), from = shift(today, -days);
    return (db.meds || []).filter(m => num(m.qty) > 0 && (!last[m.id] || last[m.id] < from))
      .map(m => ({ medId: m.id, name: m.name, qty: num(m.qty), lastSale: last[m.id] || '', daysSince: last[m.id] ? daysBetween(last[m.id], today) : null, cost: m.cost }))
      .sort((a, b) => (b.daysSince === null) - (a.daysSince === null) || (b.daysSince || 0) - (a.daysSince || 0));
  }

  /* stock-out forecast from real sales only (no history => no forecast) */
  function forecast(db, today, win, cover) {
    today = today || todayStr(); win = win || num((db.settings || {}).forecastDays) || 30; cover = cover || num((db.settings || {}).coverDays) || 14;
    const sold = soldIn(db, shift(today, -win + 1), today), rows = [];
    for (const m of db.meds || []) {
      const s = sold[m.id]; if (!s) continue;
      const avg = s / win, left = num(m.qty), daysLeft = avg > 0 ? left / avg : null;
      const suggest = Math.max(0, Math.ceil(avg * cover - left));
      rows.push({ medId: m.id, name: m.name, qty: left, sold: s, avgDaily: r2(avg), daysLeft: daysLeft === null ? null : r2(daysLeft), stockoutDate: daysLeft === null ? '' : shift(today, Math.floor(daysLeft)), suggest, cost: m.cost, status: left <= 0 ? 'out' : daysLeft <= 7 ? 'risk' : 'ok' });
    }
    return rows.sort((a, b) => (a.daysLeft === null) - (b.daysLeft === null) || a.daysLeft - b.daysLeft);
  }

  /* ---------- stock adjustments with approval ---------- */
  const move = (db, m, before, after, type, who, ctx, ref, reason) => {
    (db.stockMoves = db.stockMoves || []).unshift({ id: 'sm' + ctx.uid(), medId: m.id, name: m.name, type, before, after, delta: after - before, by: who, date: ctx.date, time: ctx.time, ref: ref || '', reason: reason || '' });
    if (db.stockMoves.length > 5000) db.stockMoves.length = 5000;
  };
  const logOp = (db, op, details, who, ctx, status) => (db.log = db.log || []).unshift({ id: ctx.uid(), op, date: ctx.date, time: ctx.time, emp: who, details, status: status || 'مكتمل' });

  function applyDelta(db, m, delta, type, who, ctx, ref, reason) {
    const before = num(m.qty), after = Math.max(0, before + delta);
    m.qty = after; if (type === 'dispose' && after === 0) m.wasted = true;
    sync(m, ctx.date); move(db, m, before, after, type, who, ctx, ref, reason);
    return { before, after };
  }

  /* request (pharmacist) or apply immediately (canApprove) */
  function adjust(db, r, who, ctx, canApprove) {
    const m = (db.meds || []).find(x => x.id === r.medId); if (!m) return { error: 'الصنف غير موجود' };
    let delta = Math.trunc(num(r.delta)); const kind = r.kind === 'dispose' ? 'dispose' : 'adjust';
    if (kind === 'dispose') delta = -Math.floor(num(m.qty));
    if (!delta) return { error: 'الكمية غير صالحة' };
    const reason = String(r.reason || '').trim().slice(0, 200); if (!reason) return { error: 'السبب مطلوب' };
    if (num(m.qty) + delta < 0) return { error: 'الكمية أكبر من المتوفر' };
    const req = { id: 'ap' + ctx.uid(), type: 'stock-adjust', kind, medId: m.id, name: m.name, delta, reason, by: who, date: ctx.date, time: ctx.time, status: 'pending' };
    if (!canApprove) { (db.approvals = db.approvals || []).unshift(req); logOp(db, 'طلب تعديل مخزون', `${m.name} ${delta > 0 ? '+' : ''}${delta} - ${reason}`, who, ctx, 'بانتظار الموافقة'); return { ok: true, pending: true, request: req }; }
    return { ok: true, applied: finish(db, req, m, who, ctx, who) };
  }
  function finish(db, req, m, who, ctx, approver) {
    if (req.kind === 'dispose') (db.wasteLog = db.wasteLog || []).unshift({ date: ctx.date, name: m.name, qty: -req.delta, value: r2(-req.delta * num(m.cost)) });
    const res = applyDelta(db, m, req.delta, req.kind, req.by || who, ctx, req.id, req.reason);
    req.status = 'approved'; req.decidedBy = approver; req.decidedAt = ctx.date + ' ' + ctx.time; req.before = res.before; req.after = res.after;
    if (!(db.approvals || []).some(a => a.id === req.id)) (db.approvals = db.approvals || []).unshift(req);
    logOp(db, 'تعديل مخزون', `${m.name} ${req.delta > 0 ? '+' : ''}${req.delta} (${res.before}→${res.after}) - ${req.reason} - طلب: ${req.by} / موافقة: ${approver}`, approver, ctx);
    return res;
  }
  function decide(db, r, who, ctx) {
    const a = (db.approvals || []).find(x => x.id === r.id); if (!a) return { error: 'الطلب غير موجود' };
    if (a.status !== 'pending') return { error: 'تم البت في الطلب مسبقاً' };
    if (r.approve === false) { a.status = 'rejected'; a.decidedBy = who; a.decidedAt = ctx.date + ' ' + ctx.time; a.note = String(r.note || '').slice(0, 200); logOp(db, 'رفض تعديل مخزون', `${a.name} ${a.delta} - ${a.note}`, who, ctx, 'مرفوض'); return { ok: true, request: a }; }
    const m = (db.meds || []).find(x => x.id === a.medId); if (!m) return { error: 'الصنف غير موجود' };
    if (num(m.qty) + a.delta < 0) return { error: 'الكمية الحالية لا تسمح بالتعديل' };
    finish(db, a, m, a.by, ctx, who); return { ok: true, request: a };
  }

  /* ---------- stocktake ---------- */
  const stLine = (m, withCost) => ({ medId: m.id, name: m.name, barcode: m.barcode || '', system: num(m.qty), counted: null, unitCost: withCost ? num(m.cost) : 0 });
  function stStart(db, r, who, ctx) {
    const type = ['full', 'partial', 'barcode'].includes(r.type) ? r.type : null; if (!type) return { error: 'نوع الجرد غير صالح' };
    let meds = db.meds || [];
    if (type === 'barcode') meds = [];
    if (type === 'partial') {
      const ids = new Set(r.medIds || []);
      meds = meds.filter(m => (ids.size ? ids.has(m.id) : true) && (!r.location || m.location === r.location) && (!r.medType || m.type === r.medType));
      if (!ids.size && !r.location && !r.medType) return { error: 'حدد أصنافاً أو موقعاً أو نوعاً للجرد الجزئي' };
      if (!meds.length) return { error: 'لا توجد أصناف مطابقة' };
    }
    const no = (db.stocktakes || []).length + 1;
    const st = { id: 'st' + ctx.uid(), no, type, status: 'counting', createdBy: who, createdAt: ctx.date + ' ' + ctx.time, note: String(r.note || '').slice(0, 200), lines: meds.map(m => stLine(m, true)) };
    (db.stocktakes = db.stocktakes || []).unshift(st); logOp(db, 'بدء جرد', `#${no} ${type}`, who, ctx);
    return { ok: true, stocktake: st };
  }
  function stCount(db, r, who, ctx) {
    const st = (db.stocktakes || []).find(x => x.id === r.id); if (!st) return { error: 'الجرد غير موجود' };
    if (st.status !== 'counting') return { error: 'الجرد مغلق للعد' };
    const m = r.medId ? (db.meds || []).find(x => x.id === r.medId) : (db.meds || []).find(x => x.barcode && x.barcode === String(r.barcode || '').trim());
    if (!m) return { error: 'الصنف غير موجود' };
    const c = Number(r.counted); if (!Number.isFinite(c) || c < 0 || Math.floor(c) !== c) return { error: 'الكمية المعدودة غير صالحة' };
    let l = st.lines.find(x => x.medId === m.id);
    if (!l) { if (st.type === 'full' || st.type === 'partial') return { error: 'الصنف ليس ضمن هذا الجرد' }; l = stLine(m, true); st.lines.push(l); }
    l.counted = c; l.countedBy = who; l.countedAt = ctx.date + ' ' + ctx.time;
    return { ok: true, line: l, stocktake: st };
  }
  const stSummary = st => {
    const s = { counted: 0, uncounted: 0, shortageQty: 0, shortageValue: 0, surplusQty: 0, surplusValue: 0, matched: 0 };
    for (const l of st.lines) {
      if (l.counted === null || l.counted === undefined) { s.uncounted++; continue; }
      s.counted++; const d = l.counted - l.system;
      if (d < 0) { s.shortageQty += -d; s.shortageValue += -d * num(l.unitCost); } else if (d > 0) { s.surplusQty += d; s.surplusValue += d * num(l.unitCost); } else s.matched++;
    }
    s.shortageValue = r2(s.shortageValue); s.surplusValue = r2(s.surplusValue); s.netValue = r2(s.surplusValue - s.shortageValue);
    return s;
  };
  function stSubmit(db, r, who, ctx) {
    const st = (db.stocktakes || []).find(x => x.id === r.id); if (!st) return { error: 'الجرد غير موجود' };
    if (st.status !== 'counting') return { error: 'تم تقديم الجرد مسبقاً' };
    if (!st.lines.some(l => l.counted !== null && l.counted !== undefined)) return { error: 'لم يتم عد أي صنف' };
    st.status = 'pending'; st.submittedBy = who; st.submittedAt = ctx.date + ' ' + ctx.time; st.summary = stSummary(st);
    logOp(db, 'تقديم جرد للموافقة', `#${st.no}`, who, ctx, 'بانتظار الموافقة'); return { ok: true, stocktake: st };
  }
  /* adjustments are applied relative to the system qty at count time, so sales made meanwhile are not lost */
  function stDecide(db, r, who, ctx) {
    const st = (db.stocktakes || []).find(x => x.id === r.id); if (!st) return { error: 'الجرد غير موجود' };
    if (st.status !== 'pending') return { error: 'الجرد ليس بانتظار الموافقة' };
    if (r.approve === false) { st.status = 'rejected'; st.decidedBy = who; st.decidedAt = ctx.date + ' ' + ctx.time; st.note2 = String(r.note || '').slice(0, 200); logOp(db, 'رفض جرد', `#${st.no}`, who, ctx, 'مرفوض'); return { ok: true, stocktake: st }; }
    let n = 0;
    for (const l of st.lines) {
      if (l.counted === null || l.counted === undefined) continue;
      const m = (db.meds || []).find(x => x.id === l.medId); if (!m) continue;
      const d = l.counted - l.system; l.applied = false; if (!d) continue;
      const res = applyDelta(db, m, d, 'stocktake', who, ctx, st.id, 'جرد #' + st.no); l.applied = true; l.before = res.before; l.after = res.after; n++;
    }
    st.status = 'approved'; st.decidedBy = who; st.decidedAt = ctx.date + ' ' + ctx.time; st.adjusted = n; st.summary = stSummary(st);
    logOp(db, 'اعتماد جرد', `#${st.no} - تعديل ${n} صنف - عجز ${st.summary.shortageQty} / زيادة ${st.summary.surplusQty}`, who, ctx);
    return { ok: true, stocktake: st };
  }

  return { sync, syncAll, fefo, levels, expiryLevel, expiryReport, rescue, deadStock, forecast, adjust, decide, stStart, stCount, stSubmit, stDecide, stSummary, applyDelta, record: move, shift, todayStr, LEVELS_DEFAULT };
});
