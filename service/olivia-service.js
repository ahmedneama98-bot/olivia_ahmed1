'use strict';
/* OLIVIA data service: owns the database, authenticates users, enforces permissions and audits every change.
   Transport-agnostic: Electron IPC (main.js) and an optional HTTP/LAN transport (service/http.js) both call handle(). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Calc = require('../js/calc.js');
const Stock = require('../js/stock.js');
const Erp = require('../js/erp.js');

const PERMS = ['cost.view', 'finance.view', 'sale.discount', 'sale.cancel', 'users.admin', 'inventory.edit', 'supplier.settle', 'stock.count', 'stock.approve', 'finance.manage', 'ops.approve'];
const ROLE_PERMS = {
  manager: PERMS.slice(),
  accountant: ['cost.view', 'finance.view', 'finance.manage'],
  pharmacist: ['sale.discount', 'sale.cancel', 'inventory.edit', 'stock.count'],
  cashier: [], employee: []
};
const GRANTABLE = ['sale.discount', 'sale.cancel'];
const SERVER_OWNED = ['users', 'session', 'authState', 'supPayments', 'stocktakes', 'approvals', 'stockMoves', 'accounts', 'finTx', 'shifts', 'supRatings', 'auditTrail'];
const HIDDEN_COST = ['cost', 'buyPrice', 'bonus', 'bonusQty', 'bonusPct', 'unitCost'];
const IDLE_MS = 8 * 3600 * 1000;
const clone = o => JSON.parse(JSON.stringify(o));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = b => crypto.createHash('sha256').update(b).digest();
const timing = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* legacy format written by the browser build of auth.js (salted, iterated SHA-256) */
function legacyHash(pw, salt, iter) {
  let h = sha(Buffer.from(salt + ':' + pw));
  const s = Buffer.alloc(16); Buffer.from(salt).copy(s, 0, 0, 16);
  for (let i = 0; i < iter; i++) h = sha(Buffer.concat([h, s]));
  return h.toString('hex');
}
function setPassword(u, pw, must) {
  u.salt = crypto.randomBytes(16).toString('hex'); u.algo = 'scrypt';
  u.hash = crypto.scryptSync(pw, u.salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex');
  delete u.iter; delete u.pin; u.mustChange = !!must; u.pwAt = new Date().toISOString();
}
function checkPassword(u, pw) {
  if (!u || !u.hash || !u.salt) return false;
  if (u.algo === 'scrypt') return timing(crypto.scryptSync(pw, u.salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex'), u.hash);
  return timing(legacyHash(pw, u.salt, u.iter || 3000), u.hash);
}
function policy(pw, u) {
  if (!pw || pw.length < 8) return 'كلمة المرور يجب ألا تقل عن 8 أحرف';
  if (!/[A-Za-z\u0600-\u06FF]/.test(pw) || !/\d/.test(pw)) return 'يجب أن تحتوي على أحرف وأرقام';
  if (['12345678', '123123', 'password', 'admin123', '123123123'].includes(pw.toLowerCase()) || (u && pw.toLowerCase() === String(u.username || '').toLowerCase())) return 'كلمة مرور ضعيفة جداً';
  return '';
}
const permsOf = u => !u || u.active === false ? [] : [...new Set([...(ROLE_PERMS[u.role] || []), ...(u.perms || []).filter(p => GRANTABLE.includes(p))])];

function create(dir, opts) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'olivia-vault.json');
  const sessions = new Map();
  const fails = new Map();
  let db = null;

  const load = () => {
    for (const f of [file, file + '.bak']) {
      try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (d && d.v === 1) return d; } catch (e) { }
    }
    return null;
  };
  const persist = () => {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch (e) { }
    fs.renameSync(tmp, file);
  };
  db = load(); if (db) Stock.syncAll(db);

  const stamp = () => ({ date: new Date().toISOString().slice(0, 10), time: new Date().toTimeString().slice(0, 8) });
  const audit = (op, details, who, status = 'مكتمل') => {
    db.log = db.log || []; db.log.unshift({ id: 'sv' + crypto.randomBytes(5).toString('hex'), op, ...stamp(), emp: who || 'النظام', details, status });
    if (db.log.length > 1000) db.log.length = 1000;
  };

  /* ---------- snapshots: what a given user is allowed to see ---------- */
  function snapshot(user) {
    const P = permsOf(user), has = p => P.includes(p);
    const s = clone(db);
    if (user.mustChange) {
      Object.keys(s).forEach(k => { if (['v', 'users', 'session'].includes(k)) return; s[k] = Array.isArray(s[k]) ? [] : (k === 'pos' ? s[k] : {}); });
    }
    delete s.authState;
    s.users = db.users.filter(u => !user.mustChange || u.id === user.id).map(u => has('users.admin')
      ? { id: u.id, name: u.name, username: u.username, role: u.role, active: u.active !== false, perms: u.perms || [], mustChange: !!u.mustChange }
      : { id: u.id, name: u.name, role: u.role, active: u.active !== false });
    s.session = { userId: user.id, locked: false, perms: P, mustChange: !!user.mustChange, at: new Date().toISOString() };
    if (!has('cost.view')) {
      (s.meds || []).forEach(m => { HIDDEN_COST.forEach(k => delete m[k]); (m.batches || []).forEach(b => HIDDEN_COST.forEach(k => delete b[k])); });
      (s.sales || []).forEach(x => { delete x.cost; });
    }
    if (!has('stock.count') && !has('stock.approve')) s.stocktakes = [];
    if (!has('inventory.edit') && !has('stock.approve')) { s.approvals = []; s.stockMoves = []; }
    else if (!has('stock.approve')) s.approvals = (s.approvals || []).filter(a => a.by === user.name);
    if (!has('cost.view')) (s.stocktakes || []).forEach(st => { (st.lines || []).forEach(l => { delete l.unitCost; }); if (st.summary) { delete st.summary.shortageValue; delete st.summary.surplusValue; delete st.summary.netValue; } });
    if (!has('finance.view')) {
      ['purchases', 'suppliers', 'expenses', 'transfers', 'cashTx', 'employees', 'log', 'supPayments'].forEach(k => { if (k in s) s[k] = []; });
      ['accounts', 'finTx', 'shifts', 'supRatings', 'auditTrail'].forEach(k => { if (k in s) s[k] = Array.isArray(s[k]) ? [] : {}; });
      (s.boxes || []).forEach(b => { b.balance = 0; });
      (s.meds || []).forEach(m => { delete m.supplier; });
    }
    return s;
  }

  /* ---------- commit: validate + merge a client-side change set atomically ---------- */
  function commit(user, c) {
    const P = permsOf(user), has = p => P.includes(p), who = user.name;
    const rej = [];
    const out = clone(db);
    const bad = (what, why) => rej.push({ what, why });
    const nowD = new Date(), ctxE = { uid: () => crypto.randomBytes(6).toString('hex'), date: nowD.toISOString().slice(0, 10), time: nowD.toTimeString().slice(0, 8) }, reqs = [], used = [];
    /* approval workflow: approvers pass; everyone else needs a single-use grant from an approver, otherwise a request is queued */
    const needOp = (opType, ref, label, amount, reason) => {
      if (has('ops.approve')) return true;
      const g = Erp.grantFor(db, opType, who, ref, amount); if (g) { used.push(g.id); return true; }
      reqs.push({ opType, ref, label, amount, reason, by: who }); return false;
    };
    const money = n => Number.isFinite(Number(n)) ? Number(n) : 0, num2 = n => Math.round(money(n) * 100);

    /* meds */
    if (Array.isArray(c.meds)) {
      const sMap = new Map((out.meds || []).map(m => [m.id, m])), cIds = new Set(c.meds.map(m => m.id));
      const result = [];
      for (const cm of c.meds) {
        const sm = sMap.get(cm.id);
        if (!sm) {
          if (!has('inventory.edit')) { bad('meds', 'إضافة صنف غير مسموحة'); continue; }
          const n = clone(cm); if (!has('cost.view')) HIDDEN_COST.forEach(k => delete n[k]);
          if (!has('finance.view')) delete n.supplier;
          result.push(n); continue;
        }
        const n = clone(cm);
        const tampered = [...(has('cost.view') ? [] : HIDDEN_COST), ...(has('finance.view') ? [] : ['supplier'])].filter(k => k in n);
        if (tampered.length) { bad('meds', 'حقول مخفية غير مسموحة (' + tampered.join('،') + ')'); result.push(sm); continue; }
        const keep = [...(has('cost.view') ? [] : HIDDEN_COST), ...(has('finance.view') ? [] : ['supplier'])];
        keep.forEach(k => { if (k in sm) n[k] = sm[k]; else delete n[k]; });
        if (!has('cost.view')) (n.batches || []).forEach((b, i) => { const sb = (sm.batches || [])[i] || {}; HIDDEN_COST.forEach(k => { if (k in sb) b[k] = sb[k]; else delete b[k]; }); });
        if (money(n.price) !== money(sm.price)) {
          const ch = money(sm.price) > 0 ? Math.abs(money(n.price) - money(sm.price)) / money(sm.price) * 100 : 100, plim = money((out.settings || {}).priceChangeLimitPct) || 20;
          if (ch > plim + 0.001 && !needOp('price', sm.id + ':' + money(n.price), 'تعديل سعر ' + sm.name + ': ' + sm.price + ' ← ' + n.price, money(n.price), 'price')) { bad('meds', 'تغيير السعر يتجاوز ' + plim + '% ويحتاج اعتماد المدير (تم إرسال الطلب)'); result.push(sm); continue; }
          (out.auditTrail = out.auditTrail || []).unshift({ id: ctxE.uid(), kind: 'price', medId: sm.id, name: sm.name, old: sm.price, new: money(n.price), by: who, date: ctxE.date, time: ctxE.time });
        }
        const diff = Object.keys({ ...sm, ...n }).filter(k => !['qty', 'batches'].includes(k) && !eq(sm[k], n[k]));
        if (diff.length && !has('inventory.edit')) { bad('meds', 'تعديل بيانات الصنف (' + diff.join('،') + ') غير مسموح'); result.push(sm); continue; }
        if (!has('inventory.edit') && (sm.batches || []).length !== (n.batches || []).length) { bad('meds', 'تعديل الدفعات غير مسموح'); result.push(sm); continue; }
        result.push(n);
      }
      for (const sm of out.meds || []) if (!cIds.has(sm.id)) { if (has('inventory.edit')) continue; bad('meds', 'حذف صنف غير مسموح'); result.push(sm); }
      out.meds = result;
    }

    /* sales: immutable once written, except the "returned" flag (needs sale.cancel); discount needs sale.discount */
    if (Array.isArray(c.sales)) {
      const sMap = new Map((out.sales || []).map(x => [x.id, x])), added = [];
      for (const cs of c.sales) {
        const ss = sMap.get(cs.id);
        if (ss) {
          if (!!ss.returned !== !!cs.returned) { if (!has('sale.cancel')) bad('sales', 'إلغاء/إرجاع الفاتورة غير مسموح'); else if (!needOp('cancel', ss.id, 'إلغاء/إرجاع فاتورة ' + (ss.no || ss.id), undefined, 'cancel')) bad('sales', 'إلغاء الفاتورة يحتاج اعتماد المدير (تم إرسال الطلب)'); else { ss.returned = !!cs.returned; ss.returnedBy = who; } }
          continue;
        }
        if (money(cs.discount) > 0 && !has('sale.discount')) { bad('sales', 'منح خصم غير مسموح'); continue; }
        if (money(cs.discount) > 0) { const gross = money(cs.subtotal) || money(cs.total) + money(cs.discount), pct = gross > 0 ? money(cs.discount) / gross * 100 : 100, lim = money((out.settings || {}).discountLimitPct) || 10; if (pct > lim + 0.001 && !needOp('discount', 'discount', 'خصم ' + Math.round(pct * 100) / 100 + '% (الحد ' + lim + '%)', pct, 'discount')) { bad('sales', 'الخصم يتجاوز الحد المسموح ويحتاج اعتماد المدير (تم إرسال الطلب)'); continue; } }
        const n = clone(cs); n.cashier = who;
        if (n.type === 'credit') { n.paid = false; n.paidAmount = 0; n.remaining = money(n.total); }
        else { n.paidAmount = money(n.total); n.remaining = 0; }
        n.cost = (n.items || []).reduce((a, i) => a + money(i.qty) * money(((out.meds || []).find(m => m.id === i.id) || {}).cost), 0);
        added.push(n);
      }
      out.sales = [...added, ...(out.sales || [])];
    }

    /* cash: append-only ledger, balances are computed here and never taken from the client */
    if (Array.isArray(c.cashTx)) {
      const seen = new Set((out.cashTx || []).map(t => t.id)), fresh = c.cashTx.filter(t => !seen.has(t.id));
      const add = [];
      for (const t of fresh.reverse()) {
        const box = (out.boxes || []).find(b => b.id === t.boxId), a = money(t.amount);
        if (!box || !(a > 0) || !['in', 'out'].includes(t.type)) { bad('cashTx', 'حركة صندوق غير صالحة'); continue; }
        if (!has('finance.view')) {
          const okSale = t.boxId === 'sales' && (t.type === 'in' || (t.type === 'out' && /مرتجع/.test(t.note || '') && has('sale.cancel')));
          if (!okSale) { bad('cashTx', 'حركة صندوق غير مسموحة'); continue; }
        }
        box.balance = money(box.balance) + (t.type === 'out' ? -a : a);
        add.unshift({ ...t, amount: a, by: who });
      }
      out.cashTx = [...add, ...(out.cashTx || [])];
    }
    if (Array.isArray(c.boxes) && has('finance.view')) {
      const sIds = new Set((out.boxes || []).map(b => b.id));
      c.boxes.forEach(b => { if (!sIds.has(b.id)) out.boxes.push({ ...b, balance: 0 }); else { const sb = out.boxes.find(x => x.id === b.id); if (b.name) sb.name = b.name; } });
    }

    /* finance collections: finance.view only */
    for (const k of ['purchases', 'suppliers', 'expenses', 'transfers', 'employees', 'pharmacies']) {
      if (!Array.isArray(c[k])) continue;
      if (has('finance.view')) {
        out[k] = c[k];
        if (k === 'suppliers') {
          const sm = new Map((db.suppliers || []).map(x => [x.id, x]));
          out.suppliers = c.suppliers.map(x => { const o = sm.get(x.id), n = { ...x }; if (o && o.credit !== undefined) n.credit = o.credit; else delete n.credit; return n; });
        }
        if (k === 'purchases') {
          const known = new Map((db.purchases || []).map(p => [p.id, p])), types = Calc.payTypes(out.settings).map(x => x[0]);
          out.purchases = c.purchases.map(p => {
            const old = known.get(p.id);
            if (old) { if (num2(p.paid) !== num2(old.paid)) bad('purchases', 'تعديل المبلغ المسدد يتم عبر التسديد فقط'); return { ...p, paid: old.paid, remaining: old.remaining }; }
            if (p.payType && !types.includes(p.payType)) bad('purchases', 'طريقة الدفع غير مفعّلة');
            if (!Array.isArray(p.items)) return p;
            const items = p.items.map(it => { const x = Calc.line(it); return { ...it, qty: x.qty, cost: x.cost, bonusQty: x.bonusQty, received: x.received, total: x.total, effCost: x.effCost }; });
            const total = Calc.r2(items.reduce((a, i) => a + i.total, 0)), pay = Calc.payment(total, p.payType, p.paid);
            return { ...p, items, total, ...pay, by: who };
          });
        }
      }
      else if (k === 'pharmacies') { if (!eq(c[k], out[k])) bad(k, 'تعديل غير مسموح'); }
      else if (c[k].length) bad(k, 'تعديل غير مسموح');
    }

    for (const k of ['patients', 'locations']) if (c[k] !== undefined) out[k] = c[k];

    /* stock quantity gate: a quantity may only move through sales, returns, purchases or transfers in this change set;
       anything else is a manual edit and needs stock.approve (others must use stock.adjust / stocktake approval) */
    {
      const exp = {}, add = (id, d) => { exp[id] = (exp[id] || 0) + d; }, qn = i => money(i.qty);
      const oldSales = new Map((db.sales || []).map(s => [s.id, s]));
      for (const s of out.sales || []) {
        const o = oldSales.get(s.id);
        if (!o) { if (!s.returned) (s.items || []).forEach(i => add(i.id, -qn(i))); }
        else if (!!o.returned !== !!s.returned) (s.items || []).forEach(i => add(i.id, (s.returned ? 1 : -1) * qn(i)));
      }
      const medByCat = new Map((out.meds || []).filter(m => m.catalogId).map(m => [m.catalogId, m.id]));
      const recv = list => { const r = {}; (list || []).forEach(p => (p.items || []).forEach(i => { const id = medByCat.get(i.catId); if (id) r[id] = (r[id] || 0) + money(i.received !== undefined ? i.received : i.qty); })); return r; };
      const ro = recv(db.purchases), rn = recv(out.purchases);
      for (const id of new Set([...Object.keys(ro), ...Object.keys(rn)])) add(id, (rn[id] || 0) - (ro[id] || 0));
      const oldTr = new Map((db.transfers || []).map(t => [t.id, t])), newTr = new Map((out.transfers || []).map(t => [t.id, t]));
      const trD = t => (t.items || []).forEach(i => add(i.id, (t.dir === 'out' ? -1 : 1) * qn(i) * (t.__rev ? -1 : 1)));
      for (const [id, t] of newTr) if (!oldTr.has(id)) trD(t);
      for (const [id, t] of oldTr) if (!newTr.has(id)) trD({ ...t, __rev: true });
      const oldMeds = new Map((db.meds || []).map(m => [m.id, m])), ctxS = { uid: () => crypto.randomBytes(6).toString('hex'), date: new Date().toISOString().slice(0, 10), time: new Date().toTimeString().slice(0, 8) };
      for (const m of out.meds || []) {
        const o = oldMeds.get(m.id), before = o ? money(o.qty) : 0, after = money(m.qty);
        const expected = Math.max(0, before + (exp[m.id] || 0));
        if (after !== expected) {
          if (!has('stock.approve')) { bad('meds', 'تعديل الكمية يحتاج موافقة (' + (m.name || m.id) + ') - استخدم طلب تعديل المخزون أو الجرد'); continue; }
          Stock.record(out, m, before, after, 'manual', who, ctxS, '', 'تعديل مباشر من المدير');
        }
        const known = new Map(((o && o.batches) || []).map(b => [b.id, b.left]));
        (m.batches || []).forEach(b => { if (b.id && known.has(b.id)) b.left = known.get(b.id); else if (b.left === undefined || money(b.left) > money(b.qty)) b.left = money(b.qty); });
      }
      /* FEFO stamp for new sales, then reconcile batches to the quantities */
      const oldIds = new Set((db.sales || []).map(s => s.id)), taken = new Map();
      (out.sales || []).filter(s => !oldIds.has(s.id) && !s.returned).forEach(s => (s.items || []).forEach(i => { const m = oldMeds.get(i.id); if (m) i.fefo = Stock.fefo(m, i.qty, taken).allocations; }));
      Stock.syncAll(out);
    }

    /* audit log: append-only, stamped with the authenticated user */
    if (Array.isArray(c.log)) {
      const seen = new Set((out.log || []).map(l => l.id)), fresh = c.log.filter(l => !seen.has(l.id)).map(l => ({ ...l, emp: who, by: user.id }));
      out.log = [...fresh, ...(out.log || [])].slice(0, 1000);
    }

    /* pos counter only moves forward; settings only by admins */
    if (c.pos) out.pos = { ...c.pos, no: Math.max(money(c.pos.no), money((db.pos || {}).no)) };
    if (c.settings && (has('users.admin') || has('finance.view'))) out.settings = { ...out.settings, ...c.settings, authV: (out.settings || {}).authV, authAt: (out.settings || {}).authAt };
    if (has('users.admin')) for (const k of Object.keys(c)) if (!(k in out) && !SERVER_OWNED.includes(k)) out[k] = c[k];

    if (rej.length) {
      reqs.forEach(r => Erp.requestOp(db, r, ctxE));
      audit('محاولة غير مصرح بها (الخادم)', rej.map(r => r.why).join(' | '), who, 'مرفوض'); persist();
      return { ok: false, rejected: rej, snapshot: snapshot(user) };
    }
    used.forEach(id => { const g = (out.approvals || []).find(a => a.id === id); if (g) { g.used = true; g.usedAt = ctxE.date + ' ' + ctxE.time; } });
    db = out; persist();
    return { ok: true, rejected: [] };
  }

  /* stock operations: permission check, run on a copy, persist atomically, return a fresh snapshot (never raw cost data) */
  function stockOp(t, v, perm, label, fn) {
    const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
    const P = permsOf(u); if (!P.includes(perm)) return deny(u, label);
    const work = clone(db), now = new Date(), ctx = { uid: () => crypto.randomBytes(6).toString('hex'), date: now.toISOString().slice(0, 10), time: now.toTimeString().slice(0, 8) };
    const r = fn(work, v || {}, u, P, ctx);
    if (r.error) { audit(label + ' مرفوض', r.error, u.name, 'مرفوض'); persist(); return { error: r.error }; }
    db = work; persist();
    return { ok: true, pending: !!r.pending, id: (r.stocktake || r.request || {}).id, snapshot: snapshot(u) };
  }

  /* ---------- sessions ---------- */
  const newToken = u => { const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, { id: u.id, exp: Date.now() + IDLE_MS }); return t; };
  const authed = t => {
    const s = sessions.get(t); if (!s || s.exp < Date.now()) { sessions.delete(t); return null; }
    const u = db && db.users.find(x => x.id === s.id); if (!u || u.active === false) { sessions.delete(t); return null; }
    s.exp = Date.now() + IDLE_MS; return u;
  };
  const lastManager = id => !db.users.some(x => x.role === 'manager' && x.active !== false && x.id !== id);
  function deny(u, what) { audit('محاولة غير مصرح بها (الخادم)', what, u.name, 'مرفوض'); persist(); return { error: 'ليس لديك صلاحية: ' + what }; }
  function admin(t, v, fn) {
    const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
    if (!permsOf(u).includes('users.admin')) return deny(u, 'إدارة المستخدمين');
    const x = db.users.find(y => y.id === (v || {}).id); if (!x) return { error: 'المستخدم غير موجود' };
    const r = fn(u, x); if (r && r.error) return r;
    persist(); return { ok: true, snapshot: snapshot(u) };
  }

  const M = {
    status: () => ({ initialized: !!db }),

    'stock.adjust': (t, v) => stockOp(t, v, 'inventory.edit', 'تعديل المخزون', (w, v, u, P, ctx) => Stock.adjust(w, v, u.name, ctx, P.includes('stock.approve'))),
    'stock.decide': (t, v) => stockOp(t, v, 'stock.approve', 'اعتماد تعديل المخزون', (w, v, u, P, ctx) => Stock.decide(w, v, u.name, ctx)),
    'stocktake.start': (t, v) => stockOp(t, v, 'stock.count', 'بدء الجرد', (w, v, u, P, ctx) => Stock.stStart(w, v, u.name, ctx)),
    'stocktake.count': (t, v) => stockOp(t, v, 'stock.count', 'عد الجرد', (w, v, u, P, ctx) => Stock.stCount(w, v, u.name, ctx)),
    'stocktake.submit': (t, v) => stockOp(t, v, 'stock.count', 'تقديم الجرد', (w, v, u, P, ctx) => Stock.stSubmit(w, v, u.name, ctx)),
    'stocktake.decide': (t, v) => stockOp(t, v, 'stock.approve', 'اعتماد الجرد', (w, v, u, P, ctx) => Stock.stDecide(w, v, u.name, ctx)),

    'fin.op': (t, v) => stockOp(t, v, 'finance.manage', 'العمليات المالية', (w, v, u, P, ctx) => Erp.finOp(w, v, u.name, ctx)),
    'shift.open': (t, v) => stockOp(t, v, 'finance.manage', 'فتح وردية', (w, v, u, P, ctx) => Erp.shiftOpen(w, v, u.name, ctx)),
    'shift.close': (t, v) => stockOp(t, v, 'finance.manage', 'إغلاق وردية', (w, v, u, P, ctx) => Erp.shiftClose(w, v, u.name, ctx)),
    'supplier.rate': (t, v) => stockOp(t, v, 'finance.manage', 'تقييم مورد', (w, v, u, P, ctx) => Erp.rateOp(w, v, u.name, ctx)),
    'ops.decide': (t, v) => stockOp(t, v, 'ops.approve', 'اعتماد عملية', (w, v, u, P, ctx) => Erp.decideOp(w, v, u.name, ctx)),
    'erp.query': (t, v = {}) => {
      const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
      const P = permsOf(u), need = (p) => P.includes(p), today = undefined, db2 = db;
      switch (v.what) {
        case 'finance': return need('finance.view') ? { ok: true, data: Erp.financeSummary(db2, today) } : deny(u, 'عرض المالية');
        case 'analytics': return need('finance.view') && need('cost.view') ? { ok: true, data: Erp.analytics(db2, v.period || 'month', today, v.custom) } : deny(u, 'تحليلات المبيعات');
        case 'series': return need('finance.view') && need('cost.view') ? { ok: true, data: Erp.series(db2, v.gran || 'day', v.from, v.to) } : deny(u, 'تحليلات المبيعات');
        case 'prices': return need('finance.view') ? { ok: true, data: v.key ? Erp.compare(db2, v.key) : Erp.priceHistory(db2) } : deny(u, 'مقارنة الأسعار');
        case 'cheaper': return need('finance.view') ? { ok: true, data: Erp.cheaper(db2, v.key, v.supplierId, v.effCost) } : deny(u, 'مقارنة الأسعار');
        case 'ratings': return need('finance.view') ? { ok: true, data: Erp.ratings(db2) } : deny(u, 'تقييم الموردين');
        case 'split': return need('finance.view') ? { ok: true, data: Erp.splitPurchase(db2, v.lines || []) } : deny(u, 'توزيع المشتريات');
        case 'plan': return need('finance.view') ? { ok: true, data: Erp.purchasePlan(db2, today) } : deny(u, 'خطة الشراء');
        case 'anomalies': return need('finance.view') ? { ok: true, data: Erp.anomalies(db2, today, v.days) } : deny(u, 'تنبيهات الأمان');
        case 'branches': return need('finance.view') ? { ok: true, data: Erp.branchReport(db2, today, v.period) } : deny(u, 'تقارير الفروع');
        case 'ask': return { ok: true, data: Erp.ask(db2, String(v.q || '').slice(0, 300), P, today) };
        case 'report': return { ok: true, data: Erp.dailyReport(db2, P, today) };
        case 'notifications': return { ok: true, data: Erp.notifications(db2, P, today) };
        case 'search': return { ok: true, data: Erp.search(snapshot(u), v.q, v.limit) };
        case 'recognize': return { ok: true, data: Erp.recognize(snapshot(u), v.texts) };
        default: return { error: 'استعلام غير معروف' };
      }
    },
    /* WhatsApp: official Cloud API only, admin-triggered, never automatic; token comes from the environment, never from the data */
    'whatsapp.send': async (t) => {
      const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
      if (!permsOf(u).includes('users.admin')) return deny(u, 'إرسال واتساب');
      const wa = (db.settings || {}).whatsapp || {}, token = process.env.OLIVIA_WA_TOKEN, doFetch = (opts && opts.fetch) || (typeof fetch === 'function' ? fetch : null);
      if (!wa.enabled) return { error: 'واتساب غير مفعّل' };
      if (!token) return { error: 'لم يُضبط OLIVIA_WA_TOKEN على هذا الجهاز' };
      if (!wa.to || !wa.phoneId) return { error: 'أكمل رقم المستلم و Phone number ID' };
      if (!doFetch) return { error: 'الشبكة غير متاحة' };
      const rep = Erp.dailyReport(db, permsOf(u));
      try {
        const r = await doFetch('https://graph.facebook.com/v19.0/' + encodeURIComponent(wa.phoneId) + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to: wa.to, type: 'text', text: { body: rep.text } }) });
        audit('إرسال تقرير واتساب', r.ok ? 'تم' : 'فشل ' + r.status, u.name, r.ok ? 'مكتمل' : 'فشل'); persist();
        return r.ok ? { ok: true } : { error: 'رفض واتساب الطلب (' + r.status + ')' };
      } catch (e) { return { error: 'تعذر الاتصال بواتساب' }; }
    },
    'suppliers.settle': (t, v = {}) => {
      const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
      if (!permsOf(u).includes('supplier.settle')) return deny(u, 'تسديد الموردين');
      const work = clone(db), now = new Date(), ctx = { uid: () => crypto.randomBytes(6).toString('hex'), date: now.toISOString().slice(0, 10), time: now.toTimeString().slice(0, 8) };
      const r = Calc.settle(work, v, u.name, ctx);
      if (r.error) { audit('تسديد مورد مرفوض', r.error, u.name, 'مرفوض'); persist(); return { error: r.error }; }
      db = work; persist(); return { ok: true, payment: r.payment, snapshot: snapshot(u) };
    },

    import: (_t, legacy) => {
      if (db) return { error: 'قاعدة البيانات موجودة مسبقاً' };
      if (!legacy || legacy.v !== 1 || !Array.isArray(legacy.users) || !legacy.users.length) return { error: 'بيانات غير صالحة' };
      fs.writeFileSync(path.join(dir, 'legacy-import-backup.json'), JSON.stringify(legacy));
      db = clone(legacy); delete db.session; Stock.syncAll(db);
      db.users.forEach(u => { delete u.pin; if (!u.hash) { setPassword(u, crypto.randomBytes(12).toString('hex') + 'a1', true); u.active = false; } });
      db.authState = { fails: {} };
      audit('استيراد البيانات إلى خدمة OLIVIA', 'ترحيل قاعدة البيانات المحلية إلى الخدمة المحمية', 'النظام');
      persist(); return { ok: true };
    },

    login: (_t, { username, password } = {}) => {
      if (!db) return { error: 'لم تتم تهيئة قاعدة البيانات' };
      const key = String(username || '').trim().toLowerCase(), f = fails.get(key) || { n: 0, until: 0 };
      if (f.until > Date.now()) return { error: 'الحساب مقفل مؤقتاً، حاول بعد ' + Math.ceil((f.until - Date.now()) / 1000) + ' ثانية' };
      const u = db.users.find(x => String(x.username || '').toLowerCase() === key);
      if (!u || u.active === false || !checkPassword(u, String(password || ''))) {
        f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } fails.set(key, f);
        audit('فشل تسجيل الدخول', 'المستخدم: ' + key, 'النظام', 'مرفوض'); persist();
        return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
      }
      fails.delete(key);
      if (u.algo !== 'scrypt') setPassword(u, String(password), u.mustChange);
      audit('تسجيل دخول', 'المستخدم: ' + u.name, u.name); persist();
      return { token: newToken(u), mustChange: !!u.mustChange, snapshot: snapshot(u) };
    },
    logout: t => { const u = authed(t); if (u) { audit('تسجيل خروج', 'المستخدم: ' + u.name, u.name); persist(); } sessions.delete(t); return { ok: true }; },
    me: t => { const u = authed(t); return u ? { snapshot: snapshot(u), mustChange: !!u.mustChange } : { error: 'انتهت الجلسة' }; },
    changePassword: (t, { old, next } = {}) => {
      const u = authed(t); if (!u) return { error: 'انتهت الجلسة' };
      if (!checkPassword(u, String(old || ''))) return { error: 'كلمة المرور الحالية غير صحيحة' };
      if (old === next) return { error: 'اختر كلمة مرور مختلفة عن الحالية' };
      const p = policy(next, u); if (p) return { error: p };
      setPassword(u, next, false); audit('تغيير كلمة المرور', 'المستخدم: ' + u.name, u.name); persist();
      return { ok: true, snapshot: snapshot(u) };
    },
    get: t => { const u = authed(t); return u ? (u.mustChange ? { error: 'يجب تغيير كلمة المرور أولاً' } : { snapshot: snapshot(u) }) : { error: 'انتهت الجلسة' }; },
    commit: (t, client) => {
      const u = authed(t); if (!u) return { error: 'انتهت الجلسة' };
      if (u.mustChange) return { error: 'يجب تغيير كلمة المرور أولاً' };
      return commit(u, client || {});
    },

    'users.add': (t, v = {}) => {
      const u = authed(t); if (!u || u.mustChange) return { error: 'انتهت الجلسة' };
      if (!permsOf(u).includes('users.admin')) return deny(u, 'إدارة المستخدمين');
      const un = String(v.username || '').trim().toLowerCase();
      if (!un || !v.name) return { error: 'بيانات ناقصة' };
      if (!ROLE_PERMS[v.role]) return { error: 'دور غير معروف' };
      if (db.users.some(x => String(x.username).toLowerCase() === un)) return { error: 'اسم المستخدم مستخدم مسبقاً' };
      const p = policy(v.pw, { username: un }); if (p) return { error: p };
      const n = { id: 'u' + crypto.randomBytes(4).toString('hex'), name: String(v.name).trim(), username: un, role: v.role, active: true };
      setPassword(n, v.pw, true); db.users.push(n); audit('مستخدم جديد', n.name + ' (' + n.role + ')', u.name); persist();
      return { ok: true, snapshot: snapshot(u) };
    },
    'users.reset': (t, v = {}) => admin(t, v, (u, x) => {
      const p = policy(v.pw, x); if (p) return { error: p };
      setPassword(x, v.pw, true); fails.delete(String(x.username).toLowerCase()); audit('إعادة تعيين كلمة مرور', x.name, u.name);
    }),
    'users.toggle': (t, v) => admin(t, v, (u, x) => {
      if (x.active !== false && (x.id === u.id || (x.role === 'manager' && lastManager(x.id)))) return { error: 'لا يمكن تعطيل المستخدم الحالي أو آخر مدير' };
      x.active = x.active === false; if (x.active === false) for (const [k, s] of sessions) if (s.id === x.id) sessions.delete(k);
      audit(x.active ? 'تفعيل مستخدم' : 'تعطيل مستخدم', x.name, u.name);
    }),
    'users.delete': (t, v) => admin(t, v, (u, x) => {
      if (x.id === u.id || (x.role === 'manager' && lastManager(x.id))) return { error: 'لا يمكن حذف المستخدم الحالي أو آخر مدير' };
      db.users = db.users.filter(y => y.id !== x.id); for (const [k, s] of sessions) if (s.id === x.id) sessions.delete(k);
      audit('حذف مستخدم', x.name, u.name);
    }),
    'users.perms': (t, v = {}) => admin(t, v, (u, x) => {
      if (!ROLE_PERMS[v.role]) return { error: 'دور غير معروف' };
      if (x.role === 'manager' && v.role !== 'manager' && lastManager(x.id)) return { error: 'لا يمكن تغيير دور آخر مدير' };
      x.role = v.role; x.perms = (v.perms || []).filter(p => GRANTABLE.includes(p)); audit('تعديل صلاحيات', x.name, u.name);
    })
  };

  return {
    handle(method, token, payload) {
      const f = Object.prototype.hasOwnProperty.call(M, method) && M[method]; if (!f) return { error: 'طلب غير معروف' };
      try { return f(token, payload); } catch (e) { return { error: 'خطأ في الخدمة: ' + e.message }; }
    },
    file
  };
}
module.exports = { create, ROLE_PERMS, PERMS };
