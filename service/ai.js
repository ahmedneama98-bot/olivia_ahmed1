'use strict';
/* OLIVIA AI assistant backend: OpenAI function-calling over real, permission-scoped database queries.
   - The model never sees the database; it can only call the tools below, each of which runs here with the asking user's permissions
     and returns a small, capped result.
   - Tools are read-only. The single write-capable tool (propose_action) only STAGES a proposal; it is executed by ai.approve when the
     user explicitly confirms, and only if that user holds the required permission.
   - The API key is never sent to clients; it comes from OLIVIA_OPENAI_KEY or the encrypted local store (see olivia-service.js). */
const Erp = require('../js/erp.js');
const Stock = require('../js/stock.js');
const Calc = require('../js/calc.js');
const X = require('./extras.js');

const num = n => Number.isFinite(Number(n)) ? Number(n) : 0;
const r2 = n => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const CAP = 25;
const PERIODS = ['today', 'yesterday', 'week', 'month', '3m', '6m', 'year'];
const today = () => Stock.todayStr();
const rangeOf = p => p === 'yesterday' ? { from: Stock.shift(today(), -1), to: Stock.shift(today(), -1), days: 1, prev: { from: Stock.shift(today(), -2), to: Stock.shift(today(), -2) } } : Erp.range(PERIODS.includes(p) ? p : 'month', today());
const perP = { type: 'string', enum: PERIODS, description: 'الفترة: today أو yesterday أو week (7 أيام) أو month (30 يوماً) أو 3m أو 6m أو year' };
const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } } });

const TOOLS = [
  fn('stock_lookup', 'البحث عن دواء/منتج بالاسم أو الاسم العلمي أو الباركود وإرجاع الكمية وسعر البيع وأقرب تاريخ انتهاء.', { query: { type: 'string' } }, ['query']),
  fn('sales_summary', 'ملخص المبيعات والأرباح لفترة (الربح يحتاج صلاحية).', { period: perP }, ['period']),
  fn('compare_periods', 'مقارنة الفترة الحالية بالفترة السابقة لها بنفس الطول (مبيعات، ربح، مصروفات).', { period: perP }, ['period']),
  fn('top_products', 'أفضل المنتجات حسب الكمية أو الربح لفترة.', { period: perP, by: { type: 'string', enum: ['qty', 'profit'] }, limit: { type: 'integer' } }, ['period', 'by']),
  fn('supplier_debts', 'الموردون المدينون لهم (المتبقي علينا) مرتبين تنازلياً، مع المجموع. يحتاج صلاحية مالية.', { limit: { type: 'integer' } }),
  fn('unsold_items', 'أصناف في المخزون لم تُبَع خلال عدد أيام (راكدة).', { days: { type: 'integer' } }, ['days']),
  fn('expiring', 'الدفعات القريبة من الانتهاء أو المنتهية خلال عدد أيام.', { days: { type: 'integer' } }, ['days']),
  fn('shortages', 'النواقص: أصناف تحت الحد الأدنى أو مهددة بالنفاد حسب المبيعات الفعلية.'),
  fn('cash_and_debts', 'أرصدة الصناديق والحسابات وديون الموردين والزبائن ورأس المال المخزني. يحتاج صلاحية مالية.'),
  fn('debt_payoff_capital', 'رأس المال/السيولة اللازمة لسداد ديون الموردين مقارنة بالنقد المتوفر. يحتاج صلاحية مالية.'),
  fn('liquidity_forecast', 'توقع السيولة بعد 7 و15 و30 يوماً من متوسط النقد الفعلي (توقع وليس حقيقة). يحتاج صلاحية مالية.'),
  fn('debt_plan', 'خطة مقترحة لسداد ديون الموردين دون المساس برأس المال التشغيلي (توصية فقط). يحتاج صلاحية مالية.'),
  fn('medical_interactions', 'تداخلات دوائية بين مواد فعالة من مرجع مستورد مع ذكر المصدر وتاريخ التحديث.', { ingredients: { type: 'array', items: { type: 'string' } } }, ['ingredients']),
  fn('purchase_plan', 'قائمة شراء مقترحة للنواقص مع أرخص مورد. توصية فقط. يحتاج صلاحية مالية.'),
  fn('sold_together', 'أزواج المنتجات التي تُباع معاً في نفس الفاتورة (بدون أي بيانات مرضى).', { limit: { type: 'integer' } }),
  fn('propose_action', 'اقتراح إجراء للتنفيذ بعد موافقة المستخدم الصريحة (لا يُنفَّذ تلقائياً). الأنواع: price_change (medId,newPrice) أو purchase_list (lines:[{medId,qty}]).', {
    kind: { type: 'string', enum: ['price_change', 'purchase_list'] }, reason: { type: 'string' },
    medId: { type: 'string' }, newPrice: { type: 'number' }, lines: { type: 'array', items: { type: 'object', properties: { medId: { type: 'string' }, qty: { type: 'number' } }, required: ['medId', 'qty'] } }
  }, ['kind', 'reason'])
];

const lim = (v, d = 10) => Math.max(1, Math.min(CAP, Math.floor(num(v)) || d));
const NA = (what) => ({ available: false, note: 'البيانات غير متوفرة: ' + what });

function execTool(name, a, db, P, ctx) {
  a = a || {}; const has = k => P.includes(k), fin = has('finance.view'), cost = has('cost.view');
  const need = (ok, what) => ok ? null : { error: 'denied', note: 'هذه المعلومة تحتاج صلاحية ' + what + ' وليست متاحة لحساب هذا المستخدم.' };
  const meds = db.meds || [];
  switch (name) {
    case 'stock_lookup': {
      const rows = Erp.search(db, String(a.query || '').slice(0, 80), 8); if (!rows.length) return { found: 0, note: 'لا يوجد صنف مطابق في النظام' };
      const byId = new Map(meds.map(m => [m.id, m]));
      return { found: rows.length, items: rows.map(r => { const m = byId.get(r.medId) || {}; const ex = (m.batches || []).filter(b => num(b.qty) > 0 && b.expiry).map(b => b.expiry).sort()[0]; const o = { name: m.name, generic: m.ingredient || m.generic || '', strength: m.strength || '', form: m.form || m.type || '', barcode: m.barcode || '', qty: num(m.qty), salePrice: num(m.price), nearestExpiry: ex || null }; if (cost) o.unitCost = num(m.cost); return o; }) };
    }
    case 'sales_summary': case 'compare_periods': {
      const r = rangeOf(a.period), cur = Erp.pnl(db, r), show = o => { const x = { from: undefined, revenue: o.revenue, invoices: o.count, discounts: o.discounts, returns: o.returns }; if (cost && fin) { x.netProfit = o.netProfit; x.grossProfit = o.grossProfit; x.expenses = o.expenses; } delete x.from; return x; };
      if (name === 'sales_summary') return { period: a.period, range: { from: r.from, to: r.to }, ...show(cur), profitVisible: cost && fin };
      const prev = Erp.pnl(db, r.prev), d = (x, y) => r2(x - y);
      return { period: a.period, current: show(cur), previous: show(prev), change: { revenue: d(cur.revenue, prev.revenue), ...(cost && fin ? { netProfit: d(cur.netProfit, prev.netProfit) } : {}) }, ranges: { current: [r.from, r.to], previous: [r.prev.from, r.prev.to] } };
    }
    case 'top_products': {
      if (a.by === 'profit') { const d = need(cost && fin, 'عرض الأرباح'); if (d) return d; }
      const an = Erp.analytics(db, a.period === 'yesterday' ? 'today' : (PERIODS.includes(a.period) ? a.period : 'month'), today()), n = lim(a.limit);
      const rows = (a.by === 'profit' ? an.mostProfitable : an.highVolume).slice(0, n); return { period: a.period, by: a.by, items: rows.map(x => ({ name: x.name, qty: x.qty, revenue: x.revenue, ...(cost && fin ? { profit: x.profit } : {}) })) };
    }
    case 'supplier_debts': {
      const d = need(fin, 'الأقسام المالية'); if (d) return d; const sup = new Map((db.suppliers || []).map(s => [s.id, s.name])), by = new Map();
      for (const p of db.purchases || []) { const rem = Calc.remOf(p); if (rem > 0) { const k = p.supplierId || p.supplier || '?'; by.set(k, (by.get(k) || 0) + rem); } }
      const rows = [...by].map(([k, v]) => ({ supplier: sup.get(k) || (typeof k === 'string' && !sup.has(k) ? k : '؟'), owed: r2(v) })).sort((x, y) => y.owed - x.owed);
      return { total: r2(rows.reduce((s, x) => s + x.owed, 0)), suppliers: rows.slice(0, lim(a.limit)), count: rows.length };
    }
    case 'unsold_items': {
      const days = Math.max(1, Math.min(730, Math.floor(num(a.days)) || 60)), rows = Stock.deadStock(db, today(), days);
      return { days, count: rows.length, items: rows.slice(0, CAP).map(x => ({ name: x.name, qty: x.qty, lastSale: x.lastSale || 'لم يُبَع', ...(cost ? { stockCost: r2(num(x.qty) * num(x.cost)) } : {}) })), ...(cost ? { totalStockCost: r2(rows.reduce((s, x) => s + num(x.qty) * num(x.cost), 0)) } : {}) };
    }
    case 'expiring': {
      const days = Math.max(1, Math.min(365, Math.floor(num(a.days)) || 30)), rep = Stock.expiryReport(db, today()), rows = rep.rows.filter(r => r.days !== null && r.days <= days);
      return { days, count: rows.length, items: rows.sort((x, y) => x.days - y.days).slice(0, CAP).map(r => ({ name: r.name, batch: r.lot || '', qty: r.left, expiry: r.expiry, daysLeft: r.days })) };
    }
    case 'shortages': {
      const fc = Stock.forecast(db, today()).filter(x => x.status !== 'ok'), low = meds.filter(m => num(m.qty) <= num(m.min) && !m.wasted);
      return { atRiskBySales: fc.length, belowMinimum: low.length, atRisk: fc.slice(0, CAP).map(x => ({ name: x.name, qty: x.qty, daysLeft: x.daysLeft, status: x.status })), belowMin: low.slice(0, CAP).map(m => ({ name: m.name, qty: num(m.qty), min: num(m.min) })) };
    }
    case 'cash_and_debts': {
      const d = need(fin, 'الأقسام المالية'); if (d) return d; const f = Erp.financeSummary(db, today());
      return { cashBoxes: f.cash, accounts: f.accounts, supplierDebts: f.supplierDebts, customerDebts: f.customerDebts, ...(cost ? { stock: f.stock } : {}) };
    }
    case 'debt_payoff_capital': {
      const d = need(fin, 'الأقسام المالية'); if (d) return d; const f = Erp.financeSummary(db, today()), liquid = r2(num(f.cash.total) + num(f.accounts.total));
      return { supplierDebts: f.supplierDebts, availableLiquidity: liquid, shortfall: r2(Math.max(0, num(f.supplierDebts) - liquid)), surplusAfterPaying: r2(Math.max(0, liquid - num(f.supplierDebts))), note: 'سداد الدين لا يُحتسب مصروفاً؛ هو تخفيض للسيولة والالتزامات.' };
    }
    case 'liquidity_forecast': { const d = need(fin, 'الأقسام المالية'); if (d) return d; return { ...X.liquidity(db, today()), kind: 'forecast' }; }
    case 'debt_plan': { const d = need(fin, 'الأقسام المالية'); if (d) return d; return X.debtPlan(db, today()); }
    case 'medical_interactions': return X.medCheck(db, Array.isArray(a.ingredients) ? a.ingredients.slice(0, 20) : []);
    case 'purchase_plan': {
      const d = need(fin, 'الأقسام المالية'); if (d) return d; const pl = Erp.purchasePlan(db, today());
      return { count: pl.rows.length, estimatedTotal: pl.total, items: pl.rows.slice(0, CAP).map(x => ({ medId: x.medId, name: x.name, suggestedQty: x.suggest, supplier: x.supplier || null })), kind: 'recommendation' };
    }
    case 'sold_together': {
      const pairs = new Map(); for (const s of (db.sales || []).slice(-2000)) { if (s.returned) continue; const ids = [...new Set((s.items || []).map(i => i.name || i.id))].slice(0, 12); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = [ids[i], ids[j]].sort().join(' + '); pairs.set(k, (pairs.get(k) || 0) + 1); } }
      const rows = [...pairs].filter(x => x[1] >= 2).sort((x, y) => y[1] - x[1]).slice(0, lim(a.limit)); return rows.length ? { pairs: rows.map(([k, n]) => ({ items: k, invoices: n })) } : NA('لا توجد أزواج متكررة كافية');
    }
    case 'propose_action': return ctx.propose(a);
    default: return { error: 'unknown_tool' };
  }
}

const SYSTEM = `أنت «مساعد OLIVIA الذكي» لصيدلية. تتكلم العربية الفصحى المبسطة ولهجة عراقية ودودة حسب لغة المستخدم، وبإيجاز.
قواعد صارمة:
- لا تذكر أي رقم أو اسم إلا إذا جاء من نتيجة أداة. لا تخمّن ولا تخترع. إن لم تتوفر البيانات قل: «البيانات غير متوفرة».
- ميّز دائماً بين: «حقيقة» (من قاعدة البيانات)، «توقّع» (تقدير من البيانات)، «اقتراح» (توصية منك).
- إن رجعت الأداة بخطأ denied فأخبر المستخدم أن صلاحيته لا تسمح، ولا تحاول التفاف.
- لا تنفّذ أي شراء أو دفع أو تغيير سعر أو أمر مورد بنفسك. استخدم propose_action فقط، وأخبر المستخدم أن التنفيذ بعد موافقته.
- لا تعرض بيانات مرضى. لا تعطِ نصيحة علاجية أو جرعات؛ القرار الدوائي للصيدلي المختص.
- اعرض الجداول بصيغة Markdown والمبالغ بالدينار العراقي.`;

/* calls OpenAI-compatible chat completions with tool loop */
async function chatLoop({ doFetch, key, base, model, history, message, db, P, ctx }) {
  const messages = [{ role: 'system', content: SYSTEM + '\nتاريخ اليوم: ' + today() }, ...history.slice(-12).map(m => ({ role: m.role, content: m.content })), { role: 'user', content: message }];
  const used = [];
  for (let round = 0; round < 5; round++) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null, to = ac ? setTimeout(() => ac.abort(), 60000) : null;
    let res;
    try { res = await doFetch(base.replace(/\/$/, '') + '/chat/completions', { method: 'POST', signal: ac ? ac.signal : undefined, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: 'auto', temperature: 0.2 }) }); }
    catch (e) { return { error: 'تعذر الاتصال بخدمة OpenAI (تحقق من الإنترنت). باقي النظام يعمل بشكل طبيعي.' }; }
    finally { if (to) clearTimeout(to); }
    if (!res.ok) return { error: res.status === 401 ? 'مفتاح OpenAI غير صالح.' : res.status === 429 ? 'تجاوزت حد الاستخدام أو الرصيد في OpenAI.' : 'رفضت خدمة OpenAI الطلب (' + res.status + ').' };
    let j; try { j = await res.json(); } catch (e) { return { error: 'رد غير مفهوم من OpenAI.' }; }
    const msg = j && j.choices && j.choices[0] && j.choices[0].message; if (!msg) return { error: 'رد فارغ من OpenAI.' };
    if (!msg.tool_calls || !msg.tool_calls.length) return { answer: String(msg.content || '').trim() || 'لا يوجد رد.', tools: used };
    messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
    for (const tc of msg.tool_calls.slice(0, 6)) {
      let args = {}; try { args = JSON.parse((tc.function && tc.function.arguments) || '{}'); } catch (e) { }
      const nm = tc.function && tc.function.name; used.push(nm);
      let out; try { out = execTool(nm, args, db, P, ctx); } catch (e) { out = { error: 'tool_failed' }; }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out).slice(0, 6000) });
    }
  }
  return { error: 'استغرق السؤال خطوات أكثر من المسموح؛ أعد صياغته بشكل أبسط.' };
}

module.exports = { TOOLS, execTool, chatLoop, SYSTEM };
