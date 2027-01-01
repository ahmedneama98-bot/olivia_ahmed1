'use strict';
/* OLIVIA AI extras (server-side, read-only over the real DB): liquidity forecast, debt repayment plan, customer analytics (privacy-masked),
   and a medical reference store with an import mechanism. No clinical data is bundled: the store stays empty until an admin imports a dataset
   that carries its own source + update date. */
const num = v => Number.isFinite(Number(v)) ? Number(v) : 0, r2 = v => Math.round(num(v) * 100) / 100;
const dayStr = (d) => new Date(d).toISOString().slice(0, 10);
const ago = (n, from) => { const d = new Date((from || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return dayStr(d); };
const remOf = p => Math.max(0, num(p.total) - num(p.paid));
const DISCLAIMER = 'هذه المعلومات مساندة ولا تغني عن قرار الصيدلي أو الطبيب المختص.';

/* Cash flow is built only from cash that actually moved: cash sales (not credit), expenses. A supplier payment is a settlement of a liability that was
   already booked when the goods were bought, so it is never added to the expense run-rate (no double counting). */
function liquidity(db, today) {
  today = today || new Date().toISOString().slice(0, 10);
  const WIN = 30, from = ago(WIN - 1, today), live = (db.sales || []).filter(s => !s.returned && s.date >= from && s.date <= today);
  const cashIn = r2(live.filter(s => s.type !== 'credit').reduce((a, s) => a + num(s.total), 0)), exp = r2((db.expenses || []).filter(e => e.date >= from && e.date <= today).reduce((a, e) => a + num(e.amount), 0));
  const firstDay = live.reduce((m, s) => s.date < m ? s.date : m, today), daysObs = Math.max(1, Math.min(WIN, Math.round((new Date(today) - new Date(firstDay)) / 864e5) + 1));
  const inDay = r2(cashIn / daysObs), outDay = r2(exp / daysObs);
  const cash = r2((db.boxes || []).reduce((a, b) => a + num(b.balance), 0)), bank = r2((db.accounts || []).reduce((a, b) => a + num(b.balance), 0));
  const supDebt = r2((db.purchases || []).reduce((a, p) => a + remOf(p), 0)), custDebt = r2(live.length ? (db.sales || []).filter(s => !s.returned && s.type === 'credit').reduce((a, s) => a + num(s.remaining), 0) : 0);
  const horizons = [7, 15, 30].map(h => ({ days: h, expectedIn: r2(inDay * h), expectedOut: r2(outDay * h), projected: r2(cash + bank + inDay * h - outDay * h) }));
  return { basis: { windowDays: daysObs, salesDays: live.length ? daysObs : 0, note: 'تقدير من متوسط النقد الفعلي آخر ' + daysObs + ' يوماً — توقع وليس حقيقة' }, cash, bank, available: r2(cash + bank), supplierDebts: supDebt, customerDebts: custDebt, dailyCashIn: inDay, dailyExpenses: outDay, horizons, enoughData: live.length >= 5 };
}

/* Repayment plan: keep a working-capital reserve (30 days of average expenses, and 7 days of expected purchasing need) and only propose paying from what is above it.
   Recommendation only — nothing is paid. */
function debtPlan(db, today, reserveDays) {
  const L = liquidity(db, today), days = reserveDays || 14, reserve = r2(L.dailyExpenses * days);
  const free = Math.max(0, r2(L.available - reserve));
  const by = new Map();
  (db.purchases || []).forEach(p => { const r = remOf(p); if (r > 0) { const s = by.get(p.supplierId) || { supplierId: p.supplierId, supplier: p.supplier || ((db.suppliers || []).find(x => x.id === p.supplierId) || {}).name || '—', remaining: 0, oldest: p.date }; s.remaining = r2(s.remaining + r); if (p.date < s.oldest) s.oldest = p.date; by.set(p.supplierId, s); } });
  let left = free; const list = [...by.values()].sort((a, b) => a.oldest < b.oldest ? -1 : 1).map(s => { const pay = Math.min(s.remaining, left); left = r2(left - pay); return { ...s, suggestedNow: r2(pay), stillOwed: r2(s.remaining - pay) }; });
  const total = r2(list.reduce((a, s) => a + s.remaining, 0));
  return { recommendation: true, reserve, reserveDays: days, available: L.available, freeToPay: free, totalDebt: total, coverage: total ? r2(Math.min(100, free / total * 100)) : 100, suppliers: list, note: 'الأقدم أولاً، بعد الإبقاء على سيولة تشغيل ' + days + ' يوماً من المصروفات. تسديد الدين لا يُحتسب مصروفاً. توصية فقط.' };
}

/* Customer analytics. Names are masked unless the caller may see patient data (users.admin). Baskets are anonymous pairs. */
const mask = n => { n = String(n || '').trim(); return n.length <= 1 ? '*' : n[0] + '*'.repeat(Math.min(5, n.length - 1)); };
function customers(db, canNames, today) {
  today = today || new Date().toISOString().slice(0, 10);
  const live = (db.sales || []).filter(s => !s.returned), by = new Map();
  live.forEach(s => { const n = String(s.customer || '').trim(); if (!n || n === 'عميل نقدي') return; const c = by.get(n) || { name: n, count: 0, total: 0, last: '' }; c.count++; c.total = r2(c.total + num(s.total)); if (s.date > c.last) c.last = s.date; by.set(n, c); });
  const show = c => ({ customer: canNames ? c.name : mask(c.name), visits: c.count, total: c.total, lastVisit: c.last, daysSince: Math.round((new Date(today) - new Date(c.last)) / 864e5) });
  const all = [...by.values()], hours = Array(24).fill(0);
  live.forEach(s => { const h = parseInt(String(s.time || '').slice(0, 2), 10); if (h >= 0 && h < 24) hours[h] += 1; });
  const pair = new Map(); live.forEach(s => { const ids = [...new Set((s.items || []).map(i => i.name || i.id))].sort().slice(0, 12); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = ids[i] + '||' + ids[j]; pair.set(k, (pair.get(k) || 0) + 1); } });
  return {
    privacy: canNames ? 'الأسماء ظاهرة لصلاحية المدير' : 'الأسماء مخفية جزئياً حماية لخصوصية المراجعين',
    namedCustomers: all.length, top: all.sort((a, b) => b.total - a.total).slice(0, 10).map(show),
    lapsed: all.filter(c => Math.round((new Date(today) - new Date(c.last)) / 864e5) > 60 && c.count >= 2).sort((a, b) => b.total - a.total).slice(0, 15).map(show),
    peakHours: hours.map((n, h) => ({ hour: h, invoices: n })).filter(x => x.invoices).sort((a, b) => b.invoices - a.invoices).slice(0, 5),
    soldTogether: [...pair.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => { const [a, b] = k.split('||'); return { a, b, times: n }; }),
    note: live.length < 10 ? 'بيانات المبيعات قليلة — النتائج مؤشرات أولية فقط' : ''
  };
}

/* Medical reference (interactions / contraindications). Rows: {a, b, level:'high'|'moderate'|'low', text}. Needs a licensed/trusted dataset with source + updated date. */
function medImport(db, v, who, date) {
  const rows = Array.isArray(v.rows) ? v.rows : [], source = String(v.source || '').trim().slice(0, 200), updated = String(v.updated || '').slice(0, 10);
  if (!source || !/^\d{4}-\d{2}-\d{2}$/.test(updated)) return { error: 'يلزم ذكر مصدر البيانات وتاريخ تحديثها (YYYY-MM-DD)' };
  if (!rows.length || rows.length > 50000) return { error: 'لا توجد صفوف صالحة' };
  const norm = s => String(s || '').trim().toLowerCase(), seen = new Set(), out = []; let skipped = 0;
  for (const r of rows) {
    const a = norm(r.a), b = norm(r.b), level = ['high', 'moderate', 'low'].includes(r.level) ? r.level : '', text = String(r.text || '').trim().slice(0, 500);
    const k = [a, b].sort().join('|');
    if (!a || !b || a === b || !level || !text || seen.has(k)) { skipped++; continue; } seen.add(k); out.push({ a, b, level, text });
  }
  db.medRef = { source, updated, importedBy: who, importedAt: date, count: out.length, rows: out };
  return { ok: true, imported: out.length, skipped, source, updated };
}
function medCheck(db, ings) {
  const ref = db.medRef, list = [...new Set((ings || []).map(s => String(s || '').trim().toLowerCase()).filter(Boolean))];
  if (!ref || !ref.rows || !ref.rows.length) return { available: false, disclaimer: DISCLAIMER, note: 'لا توجد قاعدة بيانات تداخلات معتمدة مستوردة. يلزم استيراد مجموعة بيانات من مصدر موثوق/مرخّص (تبويب الإشعارات ← مرجع الأدوية).', interactions: [] };
  const hit = ref.rows.filter(r => list.includes(r.a) && list.includes(r.b));
  return { available: true, source: ref.source, updated: ref.updated, disclaimer: DISCLAIMER, interactions: hit };
}
/* Alternatives: same active ingredient + strength + form among items in stock (derived from the pharmacy's own catalogue, not clinical advice). */
function alternatives(db, id) {
  const m = (db.meds || []).find(x => x.id === id); if (!m) return { error: 'الصنف غير موجود' };
  const n = s => String(s || '').trim().toLowerCase(), ing = n(m.ingredient || m.generic || m.sci);
  if (!ing) return { available: false, note: 'المادة الفعالة غير مسجلة لهذا الصنف', items: [] };
  const items = (db.meds || []).filter(x => x.id !== m.id && n(x.ingredient || x.generic || x.sci) === ing && num(x.qty) > 0).slice(0, 15).map(x => ({ id: x.id, name: x.name, strength: x.strength || '', form: x.form || '', qty: x.qty, price: x.price, sameStrength: n(x.strength) === n(m.strength), sameForm: n(x.form) === n(m.form) }));
  return { available: true, ingredient: ing, items, disclaimer: DISCLAIMER };
}
module.exports = { liquidity, debtPlan, customers, medImport, medCheck, alternatives, DISCLAIMER };
