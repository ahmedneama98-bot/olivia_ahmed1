'use strict';
/* Node tests for the AI assistant backend + mobile sync + LAN gating. Run: node test/ai.test.js */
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
function mockOpenAI(script) {
  const calls = [];
  const f = async (url, init) => { const body = JSON.parse(init.body); calls.push({ url, headers: init.headers, body }); const r = script(calls.length, body); return { ok: r.status ? r.status < 400 : true, status: r.status || 200, json: async () => r.json }; };
  f.calls = calls; return f;
}
const toolCall = (name, args) => ({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'tc1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] });
const text = t => ({ choices: [{ message: { role: 'assistant', content: t } }] });
const toolOut = m => JSON.parse(m.calls[1].body.messages.find(x => x.role === 'tool').content);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'olv-ai-'));
  delete process.env.OLIVIA_OPENAI_KEY; delete process.env.OLIVIA_OPENAI_BASE;
  let mock = mockOpenAI(() => ({ json: text('x') }));
  const svc = create(dir, { fetch: (...a) => mock(...a) });
  const H = (m, t, p) => Promise.resolve(svc.handle(m, t, p));
  ok((await H('import', null, legacyDb())).ok, 'import');
  const A = (await H('login', null, { username: 'admin', password: 'Pass12345' })).token; ok(!!A, 'admin login');
  await H('users.add', A, { name: 'موظف', username: 'emp', role: 'employee', pw: 'Pass12345' });
  await H('users.add', A, { name: 'صيدلاني', username: 'ph', role: 'pharmacist', pw: 'Pass12345' });
  const login = async (u) => { const r = await H('login', null, { username: u, password: 'Pass12345' }); await H('changePassword', r.token, { old: 'Pass12345', next: 'Newpass2026x' }); return (await H('login', null, { username: u, password: 'Newpass2026x' })).token; };
  const E = await login('emp');

  let st = await H('ai.status', A); ok(st.ok && !st.hasKey && !st.ready, 'status no key');
  let r = await H('ai.chat', A, { message: 'شكد ربحنا اليوم؟' });
  ok(r.ok && r.mode === 'local' && /مفتاح OpenAI/.test(r.answer) && mock.calls.length === 0, 'no-key message and no network');

  ok((await H('ai.config', E, { key: 'sk-test-123456789012345678901234' })).error, 'employee cannot set key');
  st = await H('ai.config', A, { key: 'sk-test-123456789012345678901234', enabled: true });
  ok(st.ok && st.hasKey && st.source === 'store', 'admin sets key');
  ok(!JSON.stringify(st).includes('sk-test'), 'status never returns key');
  const snap = JSON.stringify((await H('get', A)).snapshot || {}); ok(!snap.includes('sk-test-1234'), 'snapshot has no key');
  ok(!fs.readFileSync(path.join(dir, 'ai-secret.bin')).toString('latin1').includes('sk-test'), 'key file is encrypted');
  ok(!fs.readFileSync(svc.file, 'utf8').includes('sk-test-1234'), 'vault has no key');

  mock = mockOpenAI(n => n === 1 ? { json: toolCall('stock_lookup', { query: 'panadol' }) } : { json: text('بانادول: 100 حبة') });
  r = await H('ai.chat', A, { message: 'شكد بانادول عدنا؟' });
  ok(r.ok && r.mode === 'openai' && r.answer.includes('100') && r.tools.includes('stock_lookup'), 'openai tool loop: ' + JSON.stringify(r));
  ok(mock.calls[0].headers.Authorization === 'Bearer sk-test-123456789012345678901234', 'key sent server-side only');
  const tj = toolOut(mock); ok(tj.items[0].qty === 100 && tj.items[0].unitCost === 1000, 'admin tool result real data incl. cost');
  ok(!mock.calls[0].body.messages.some(m => /مورد الشفاء/.test(m.content || '')), 'whole DB not sent');

  mock = mockOpenAI(n => n === 1 ? { json: toolCall('sales_summary', { period: 'week' }) } : { json: text('ok') });
  await H('ai.chat', A, { message: 'ربح الأسبوع' });
  const pj = toolOut(mock); ok(pj.revenue === 13000 && pj.grossProfit === 5000 && pj.invoices === 1, 'profit figures match DB: ' + JSON.stringify(pj));
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('sales_summary', { period: 'week' }) } : n === 2 ? { json: toolCall('stock_lookup', { query: 'panadol' }) } : { json: text('ok') });
  await H('ai.chat', E, { message: 'ربح الأسبوع' });
  const ej = mock.calls.at(-1).body.messages.filter(m => m.role === 'tool').map(m => m.content).join('');
  ok(ej.length > 10 && !/grossProfit|netProfit|unitCost|"cost"/.test(ej), 'employee tool results contain no profit/cost');
  for (const tool of ['supplier_debts', 'cash_and_debts', 'purchase_plan', 'debt_payoff_capital']) {
    mock = mockOpenAI(n => n === 1 ? { json: toolCall(tool, {}) } : { json: text('ok') });
    await H('ai.chat', E, { message: 'x' }); ok(toolOut(mock).error === 'denied', tool + ' denied for employee');
  }
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('supplier_debts', {}) } : { json: text('ok') });
  await H('ai.chat', A, { message: 'اكثر مورد ديون' }); const sd = toolOut(mock);
  ok(sd.total === 600000 && sd.suppliers[0].supplier === 'مورد الشفاء' && sd.suppliers[0].owed === 400000, 'supplier debts correct: ' + JSON.stringify(sd));
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('debt_payoff_capital', {}) } : { json: text('ok') });
  await H('ai.chat', A, { message: 'x' }); const dp = toolOut(mock); ok(dp.supplierDebts === 600000 && dp.shortfall === 599000, 'payoff capital correct: ' + JSON.stringify(dp));
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('unsold_items', { days: 60 }) } : { json: text('ok') });
  await H('ai.chat', A, { message: 'x' }); const us = toolOut(mock); ok(us.items.some(i => i.name === 'Dead Syrup') && !us.items.some(i => i.name === 'Panadol 500mg'), 'unsold items correct: ' + JSON.stringify(us));

  ok((await H('get', A)).snapshot.meds.find(m => m.id === 'm1').price === 2000, 'price baseline');
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('propose_action', { kind: 'price_change', medId: 'm1', newPrice: 2500, reason: 'test' }) } : { json: text('اقتراح') });
  r = await H('ai.chat', A, { message: 'غيّر سعر بانادول' });
  ok(r.actions && r.actions.length === 1 && r.actions[0].status === 'pending', 'action staged');
  ok((await H('get', A)).snapshot.meds.find(m => m.id === 'm1').price === 2000, 'price unchanged before approval');
  const id = r.actions[0].id;
  ok((await H('ai.decide', E, { id, approve: true })).error, "other user cannot approve someone else's action");
  const ap = await H('ai.decide', A, { id, approve: true }); ok(ap.ok && ap.action.status === 'approved', 'approved');
  ok((await H('get', A)).snapshot.meds.find(m => m.id === 'm1').price === 2500, 'price applied after approval');
  ok((await H('ai.decide', A, { id, approve: true })).error, 'no double execution');
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('propose_action', { kind: 'price_change', medId: 'm1', newPrice: 1, reason: 'x' }) } : { json: text('x') });
  r = await H('ai.chat', E, { message: 'غيّر' }); ok(!(r.actions || []).length, 'employee cannot stage price change');
  mock = mockOpenAI(n => n === 1 ? { json: toolCall('propose_action', { kind: 'purchase_list', lines: [{ medId: 'm2', qty: 20 }, { medId: 'nope', qty: 5 }], reason: 'نواقص' }) } : { json: text('x') });
  r = await H('ai.chat', A, { message: 'جهز قائمة شراء' }); ok(r.actions.length === 1 && r.actions[0].params.lines.length === 1, 'purchase list staged, invalid line dropped');
  const rj = await H('ai.decide', A, { id: r.actions[0].id, approve: false }); ok(rj.ok && rj.action.status === 'rejected', 'reject works');

  const hs = await H('ai.history', A); ok(hs.chats.length >= 5, 'history list'); const hc = await H('ai.history', A, { chatId: hs.chats[0].id }); ok(hc.chat.messages.length >= 2, 'history messages');
  ok(((await H('ai.history', E)).chats || []).every(c => !hs.chats.some(x => x.id === c.id)), 'chats are per-user');
  const lg = (await H('get', A)).snapshot.log; ok(lg.some(l => l.op === 'سؤال للمساعد الذكي') && lg.some(l => /تنفيذ إجراء اقترحه المساعد/.test(l.op)), 'assistant queries/actions audit-logged');
  mock = mockOpenAI(() => ({ status: 401, json: {} })); r = await H('ai.chat', A, { message: 'x' }); ok(/غير صالح/.test(r.error), '401 message');
  mock = mockOpenAI(() => ({ status: 429, json: {} })); r = await H('ai.chat', A, { message: 'x' }); ok(/حد الاستخدام/.test(r.error), '429 message');
  mock = async () => { throw new Error('offline'); }; mock.calls = []; r = await H('ai.chat', A, { message: 'x' }); ok(/تعذر الاتصال/.test(r.error), 'network failure message');
  ok((await H('sales.sync', A, { sales: [] })).ok, 'pharmacy app still works when AI fails');
  await H('ai.config', A, { enabled: false }); mock = mockOpenAI(() => ({ json: text('x') })); r = await H('ai.chat', A, { message: 'شكد ربحنا اليوم؟' });
  ok(r.mode === 'local' && /معطّل/.test(r.answer) && mock.calls.length === 0, 'disabled switch stops OpenAI calls');
  await H('ai.config', A, { enabled: true, clearKey: true }); ok(!(await H('ai.status', A)).hasKey, 'key cleared');

  const sale = { id: 'mob-0001-abcd', items: [{ id: 'm1', qty: 3, price: 1 }], type: 'cash', at: Date.now() };
  let s1 = await H('sales.sync', E, { sales: [sale] }); ok(s1.ok && s1.results[0].status === 'ok', 'sync ok: ' + JSON.stringify(s1));
  let s2 = await H('sales.sync', E, { sales: [sale, { id: 'mob-0002-abcd', items: [{ id: 'm1', qty: 1 }], type: 'cash' }] });
  ok(s2.results[0].status === 'dup' && s2.results[1].status === 'ok' && s2.results[0].no === s1.results[0].no, 'retry is dup, not duplicated');
  const adm = (await H('get', A)).snapshot, ms = adm.sales.filter(x => x.source === 'mobile');
  ok(ms.length === 2 && ms.reduce((a, x) => a + x.total, 0) === 4 * 2500, 'price computed by server (ignores client price): ' + ms.map(x => x.total));
  ok(adm.meds.find(m => m.id === 'm1').qty === 96, 'stock deducted once');
  ok(!/"cost"|"buyPrice"|"bonus/.test(JSON.stringify(s2.snapshot)), 'employee snapshot has no cost fields');
  ok(!s1.snapshot.purchases.length && !s1.snapshot.suppliers.length, 'employee snapshot has no finance data');
  const bad = await H('sales.sync', E, { sales: [{ id: '!!', items: [{ id: 'm1', qty: 1 }] }, { id: 'mob-0003-abcd', items: [{ id: 'm1', qty: -5 }] }, { id: 'mob-0004-abcd', items: [{ id: 'nope', qty: 1 }] }, { id: 'mob-0005-abcd', items: [{ id: 'm1', qty: 1 }], discount: 500 }] });
  ok(bad.results.every(x => x.status === 'rejected'), 'bad id/qty/unknown/unauthorised discount rejected: ' + JSON.stringify(bad.results));
  ok((await H('sales.sync', null, { sales: [sale] })).error, 'no token rejected');

  ok((await H('lan.get', E)).error && (await H('lan.set', E, { enabled: true })).error, 'employee cannot use lan.*');
  const lan = await H('lan.get', A); ok(lan.ok === true || lan.available !== undefined, 'lan.get for admin');
  const port = 18700 + Math.floor(Math.random() * 500), srv = await serve(svc, { port, host: '127.0.0.1', origins: ['*'] });
  const post = (p, body) => new Promise(res => { const q = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { 'Content-Type': 'application/json' } }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res({ s: r.statusCode, j: JSON.parse(b || '{}') })); }); q.end(JSON.stringify(body)); });
  const lg2 = await post('/api/login', { payload: { username: 'emp', password: 'Newpass2026x' } }); ok(lg2.j.token, 'HTTP login');
  ok((await post('/api/get', {})).j.error, 'HTTP get without token refused');
  const g = await post('/api/get', { token: lg2.j.token }); ok(g.j.snapshot && !/"cost"/.test(JSON.stringify(g.j.snapshot)), 'HTTP snapshot filtered for employee');
  ok((await post('/api/lan.set', { token: lg2.j.token, payload: { enabled: true } })).j.error, 'HTTP lan.set refused for employee');
  ok(!['import', 'commit', 'ai.config', 'users.add', 'lan.set', 'whatsapp.send', 'fin.op'].some(m => REMOTE_OK.has(m)), 'remote allowlist excludes admin/import/commit methods');
  srv.close();

  console.log(`passed ${pass}, failed ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
