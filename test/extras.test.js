'use strict';
/* Node tests for liquidity/debt plan/customers/medical reference/backups. Run: node test/extras.test.js */
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), http = require('http');
const { create } = require('../service/olivia-service');
const { serve, REMOTE_OK } = require('../service/http');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const sha = b => crypto.createHash('sha256').update(b).digest();
function legacyHash(pw, salt, iter) { let h = sha(Buffer.from(salt + ':' + pw)); const s = Buffer.alloc(16); Buffer.from(salt).copy(s, 0, 0, 16); for (let i = 0; i < iter; i++) h = sha(Buffer.concat([h, s])); return h.toString('hex'); }
const day = d => { const x = new Date(); x.setDate(x.getDate() - d); return x.toISOString().slice(0, 10); };
const lu = (id, name, username, role, pw) => ({ id, name, username, role, active: true, salt: 'salt' + id + 'abcdefghijkl', iter: 100, hash: legacyHash(pw, 'salt' + id + 'abcdefghijkl', 100) });

function legacyDb() {
  return {
    v: 1, users: [lu('u1', 'المدير', 'admin', 'manager', 'Pass12345')], session: {}, pos: { no: 10, cart: [] }, boxes: [{ id: 'main', name: 'الرئيسي', balance: 1000 }, { id: 'sales', name: 'المبيعات', balance: 0 }],
    meds: [
      { id: 'm1', name: 'Panadol 500mg', ingredient: 'paracetamol', barcode: '111', qty: 100, min: 10, price: 2000, cost: 1000, batches: [{ id: 'b1', qty: 100, left: 100, expiry: day(-20), cost: 1000 }] },
      { id: 'm2', name: 'Augmentin 1g', ingredient: 'amoxicillin', barcode: '222', qty: 4, min: 10, price: 9000, cost: 6000, batches: [{ id: 'b2', qty: 4, left: 4, expiry: day(-400), cost: 6000 }] },
      { id: 'm3', name: 'Dead Syrup', ingredient: 'x', barcode: '333', qty: 5, min: 1, price: 3000, cost: 2000, batches: [{ id: 'b3', qty: 5, left: 5, expiry: day(-300), cost: 2000 }] }
    ],
    sales: [{ id: 's1', no: 1, date: day(1), time: '10:00:00', items: [{ id: 'm1', name: 'Panadol 500mg', qty: 2, price: 2000 }, { id: 'm2', name: 'Augmentin 1g', qty: 1, price: 9000 }], total: 13000, cost: 8000, discount: 0, type: 'cash', paid: 13000, cashier: 'المدير' }],
    suppliers: [{ id: 's1', name: 'مورد الشفاء' }, { id: 's2', name: 'مورد النور' }],
    purchases: [{ id: 'p1', supplierId: 's1', total: 500000, paid: 100000, date: day(5), items: [] }, { id: 'p2', supplierId: 's2', total: 200000, paid: 0, date: day(3), items: [] }],
    expenses: [], cashTx: [], log: [], settings: {}
  };
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'olv-x-'));
  const svc = create(dir, {}), H = (m, t, p) => Promise.resolve(svc.handle(m, t, p));
  ok((await H('import', null, legacyDb())).ok, 'import');
  const A = (await H('login', null, { username: 'admin', password: 'Pass12345' })).token;
  await H('users.add', A, { name: 'emp', username: 'emp', role: 'employee', pw: 'Pass12345' });
  const r0 = await H('login', null, { username: 'emp', password: 'Pass12345' }); await H('changePassword', r0.token, { old: 'Pass12345', next: 'Newpass2026x' });
  const E = (await H('login', null, { username: 'emp', password: 'Newpass2026x' })).token;
  const Q = (t, what, v) => H('erp.query', t, Object.assign({ what }, v));
  // liquidity
  const L = (await Q(A, 'liquidity')).data; ok(L && L.available === 1000 + 0 || L.available >= 0, 'liquidity available'); ok(L.horizons.length === 3 && L.horizons.map(h => h.days).join() === '7,15,30', 'horizons 7/15/30');
  ok(L.supplierDebts === 600000, 'supplier debts from purchases = ' + L.supplierDebts);
  ok(L.horizons[0].projected === Math.round((L.available + L.dailyCashIn * 7 - L.dailyExpenses * 7) * 100) / 100, 'projection arithmetic');
  // debt plan never exceeds free cash and is recommendation only
  const D = (await Q(A, 'debtplan')).data; ok(D.recommendation === true && D.totalDebt === 600000, 'debt total');
  ok(D.suppliers.reduce((a, s) => a + s.suggestedNow, 0) <= D.freeToPay + 0.01, 'plan within free cash'); ok(D.freeToPay <= D.available, 'free <= available');
  ok(D.suppliers[0].supplierId === 's1', 'oldest debt first');
  const before = (await H('get', A)).snapshot.purchases.map(p => p.paid).join(); await Q(A, 'debtplan'); ok((await H('get', A)).snapshot.purchases.map(p => p.paid).join() === before, 'plan paid nothing');
  // permissions
  ok((await Q(E, 'liquidity')).error && (await Q(E, 'debtplan')).error, 'employee denied finance forecasts');
  ok((await Q(E, 'backups')).error && (await Q(E, 'logins')).error, 'employee denied backups/logins');
  ok((await H('med.import', E, { source: 'x', updated: '2026-01-01', rows: [{ a: 'a', b: 'b', level: 'high', text: 't' }] })).error, 'employee cannot import medical data');
  ok((await H('backup.create', E)).error && (await H('backup.restore', E, { file: 'olivia-backup-x.json' })).error, 'employee cannot backup/restore');
  // customers privacy
  const svs = (await H('get', A)).snapshot; 
  const C1 = (await Q(A, 'customers')).data, C2 = (await Q(E, 'customers')).data; ok(C1.privacy && C2.privacy && C1.privacy !== C2.privacy, 'privacy note differs');
  ok(!JSON.stringify(C2).match(/"customer":"[^*"]{3,}"/), 'employee sees masked customer names');
  // medical: empty until imported; source + date + disclaimer
  let M0 = (await Q(A, 'medcheck', { ingredients: ['warfarin', 'ibuprofen'] })).data; ok(M0.available === false && M0.interactions.length === 0 && M0.disclaimer, 'no data -> not available, nothing invented');
  ok((await H('med.import', A, { source: '', updated: '2026-01-01', rows: [{ a: 'a', b: 'b', level: 'high', text: 't' }] })).error, 'source required');
  ok((await H('med.import', A, { source: 'S', updated: 'bad', rows: [] })).error, 'date required');
  const imp = await H('med.import', A, { source: 'Test dataset', updated: '2026-01-05', rows: [{ a: 'Warfarin', b: 'Ibuprofen', level: 'high', text: 'risk' }, { a: 'ibuprofen', b: 'warfarin', level: 'high', text: 'dup' }, { a: 'x', b: 'x', level: 'high', text: 'self' }, { a: 'p', b: 'q', level: 'bad', text: 't' }] });
  ok(imp.ok && imp.imported === 1 && imp.skipped === 3, 'import dedupes/skips: ' + JSON.stringify(imp));
  M0 = (await Q(E, 'medcheck', { ingredients: ['warfarin', 'ibuprofen'] })).data; ok(M0.available && M0.interactions.length === 1 && M0.source === 'Test dataset' && M0.updated === '2026-01-05' && M0.disclaimer, 'check returns source/date/disclaimer');
  ok((await Q(A, 'medcheck', { ingredients: ['warfarin'] })).data.interactions.length === 0, 'no pair no hit');
  const alt = (await Q(A, 'alternatives', { id: 'm1' })).data; ok(alt.available !== undefined && alt.disclaimer !== undefined || alt.note, 'alternatives structure');
  // backups
  const b = await H('backup.create', A); ok(b.ok && /^olivia-backup-/.test(b.file), 'backup created');
  ok((await Q(A, 'backups')).data.some(x => x.file === b.file), 'backup listed');
  await H('commit', A, (await H('get', A)).snapshot);
  const beforeN = (await H('get', A)).snapshot.sales.length;
  svc.tick(); ok(fs.readdirSync(path.join(dir, 'backups')).some(f => /-auto\.json$/.test(f)), 'auto backup');
  ok(fs.readdirSync(path.join(dir, 'reports')).some(f => /^daily-/.test(f)) && fs.readdirSync(path.join(dir, 'reports')).some(f => /^monthly-/.test(f)), 'daily+monthly reports written');
  ok((await Q(A, 'reports')).data.length >= 2, 'reports listed');
  ok((await H('backup.restore', A, { file: '../x.json' })).error, 'restore rejects path traversal');
  const snap0 = (await H('get', A)).snapshot; const Rv = await H('backup.restore', A, { file: b.file }); ok(Rv.ok && Rv.snapshot.sales.length === beforeN, 'restore works');
  ok((await H('login', null, { username: 'admin', password: 'Pass12345' })).token, 'accounts preserved after restore');
  ok((await Q(A, 'logins')).data.length > 0, 'login registry');
  console.log(`extras tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();