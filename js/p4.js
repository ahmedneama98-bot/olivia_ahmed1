/* Olivia extensions I: migration, users/roles, branches, alerts, alternatives, interactions, POS hooks */
const ING_AR = { paracetamol: 'باراسيتامول', amoxicillin: 'أموكسيسيلين', ibuprofen: 'إيبوبروفين', diclofenac: 'ديكلوفيناك', salbutamol: 'سالبيوتامول', bisoprolol: 'بيسوبرولول', metformin: 'ميتفورمين', atorvastatin: 'أتورفاستاتين', esomeprazole: 'إيسوميبرازول', cetirizine: 'سيتريزين', metronidazole: 'ميترونيدازول', ciprofloxacin: 'سيبروفلوكساسين', insulin: 'إنسولين', aspirin: 'أسبرين', omega3: 'أوميغا 3', vitaminc: 'فيتامين C', calcium: 'كالسيوم', dexpanthenol: 'ديكسبانثينول', povidone: 'بوفيدون يود', chloroxylenol: 'كلوروزيلينول', xylometazoline: 'زايلوميتازولين', amylmetacresol: 'أميل ميتاكريسول', azithromycin: 'أزيثروميسين', pantoprazole: 'بانتوبرازول', furosemide: 'فوروسيميد' };
const ING_GUESS = [[/panadol|cetal|adol|paracetamol/i, 'paracetamol'], [/augmentin|amoxil|hibiotic|amoxi/i, 'amoxicillin'], [/brufen|advil|ibuprofen/i, 'ibuprofen'], [/cataflam|voltaren|diclo/i, 'diclofenac'], [/ventolin/i, 'salbutamol'], [/concor/i, 'bisoprolol'], [/glucophage|metformin/i, 'metformin'], [/lipitor/i, 'atorvastatin'], [/nexium|nexiam/i, 'esomeprazole'], [/zyrtec|allergo|cetir/i, 'cetirizine'], [/flagyl/i, 'metronidazole'], [/cipro/i, 'ciprofloxacin'], [/lantus|novomix|insulin/i, 'insulin'], [/aspirin/i, 'aspirin'], [/zithromax/i, 'azithromycin'], [/controloc|pantoloc/i, 'pantoprazole'], [/lasix/i, 'furosemide'], [/calcium/i, 'calcium']];
const Ing = { of(m) { if (m.ingredient) return m.ingredient; const g = ING_GUESS.find(x => x[0].test(m.name)); return g ? g[1] : ''; }, label(k) { return ING_AR[k] || k || '—'; } };
const ymOf = s => s.slice(0, 7);
const nextMonth = ym => { let [y, m] = ym.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };

/* ---------- migration / extra seed data ---------- */
function seedHistory(db) {
  let s = 12345; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const pool = db.meds.filter(m => m.cost > 0).slice(0, 45);
  const credit = { 5: 'نهله حلمي', 12: 'نهله حلمي', 20: 'COPPER', 33: 'نهله حلمي' };
  for (let d = 47; d >= 1; d--) {
    const items = [], cnt = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < cnt; j++) {
      const m = pool[Math.floor(rnd() * rnd() * pool.length)];
      if (items.find(i => i.id === m.id)) continue;
      items.push({ id: m.id, name: m.name, color: m.color, type: m.type, expiry: m.expiry, qty: 1 + Math.floor(rnd() * 3), price: m.price, cost: m.cost });
    }
    const sub = items.reduce((a, i) => a + i.qty * i.price, 0), disc = rnd() < 0.2 ? Math.round(sub * 0.05 / 250) * 250 : 0, total = sub - disc;
    const cost = items.reduce((a, i) => a + i.qty * i.cost, 0), isCredit = !!credit[d], hr = 9 + Math.floor(rnd() * 11);
    db.sales.push({
      id: 'sh' + d, no: 48 - d, date: dstr(-d), time: String(hr % 12 || 12).padStart(2, '0') + ':' + String(Math.floor(rnd() * 60)).padStart(2, '0') + (hr >= 12 ? ' PM' : ' AM'), items, subtotal: sub, discount: disc, total, cost,
      type: isCredit ? 'credit' : 'cash', customer: credit[d] || 'عميل نقدي', returned: false, paid: isCredit ? d === 33 : true, paidAmt: isCredit ? (d === 33 ? total : d === 12 ? Math.round(total / 2) : 0) : 0, cashier: d % 3 ? 'مدير النظام' : 'احمد', branch: 'br1'
    });
  }
  db.sales.sort((a, b) => b.no - a.no);
}
function Migrate(db) {
  db.settings = Object.assign({ nearDays: 30, minQty: 10, catalog: 0, branch: 'br1', pharmacy: 'صيدلية أوليفيا', loyaltyRate: 5000, pointValue: 250 }, db.settings);
  db.users = db.users || [{ id: 'u1', name: 'مدير النظام', username: 'admin', role: 'manager', pin: '1234' }, { id: 'u2', name: 'احمد', username: 'AHMED', role: 'cashier', pin: '1111' }, { id: 'u3', name: 'المحاسب', username: 'acc', role: 'accountant', pin: '2222' }];
  db.session = db.session || { userId: 'u1', locked: false };
  db.branches = db.branches || [{ id: 'br1', name: 'الفرع الرئيسي', phone: '07701234567' }, { id: 'br2', name: 'فرع النور', phone: '07709876543' }, { id: 'br3', name: 'فرع الحياة', phone: '' }];
  if (!db.branchStock) {
    db.branchStock = { br1: {}, br2: {}, br3: {} };
    db.meds.slice(1, 16).forEach((m, i) => { db.branchStock.br2[m.id] = 5 + (i * 7) % 30; if (i % 2) db.branchStock.br3[m.id] = 3 + (i * 5) % 20; });
  }
  db.pharmacies = db.pharmacies || [];
  const ph = (id, name, br) => { let p = db.pharmacies.find(x => x.id === id); if (!p) { p = { id, name, phone: '' }; db.pharmacies.push(p); } if (br) p.branchId = br; };
  ph('phb1', 'الفرع الرئيسي', 'br1');
  db.pharmacies.forEach(p => { if (p.id === 'ph2') p.branchId = 'br2'; if (p.id === 'ph3') p.branchId = 'br3'; });
  db.shifts = db.shifts || [
    { id: 'sh_a', userId: 'u1', userName: 'مدير النظام', branch: 'br1', openAt: dstr(-3) + ' 08:00 AM', closedAt: dstr(-3) + ' 04:00 PM', openCash: 100000, cashSales: 640000, creditSales: 45000, repay: 0, salesCount: 9, expected: 740000, counted: 740000, diff: 0 },
    { id: 'sh_b', userId: 'u2', userName: 'احمد', branch: 'br1', openAt: dstr(-2) + ' 04:00 PM', closedAt: dstr(-2) + ' 11:00 PM', openCash: 100000, cashSales: 415500, creditSales: 0, repay: 25000, salesCount: 7, expected: 540500, counted: 535500, diff: -5000 },
    { id: 'sh_c', userId: 'u1', userName: 'مدير النظام', branch: 'br1', openAt: dstr(-1) + ' 08:00 AM', closedAt: dstr(-1) + ' 04:00 PM', openCash: 100000, cashSales: 502000, creditSales: 90000, repay: 0, salesCount: 11, expected: 602000, counted: 604500, diff: 2500 },
    { id: 'sh0', userId: 'u1', userName: 'مدير النظام', branch: 'br1', openAt: dstr() + ' ' + tstr(), closedAt: '', openCash: 0 }];
  db.recurring = db.recurring || [['إيجار الصيدلية', 1500000, 1, 'main'], ['كهرباء ومولدة', 250000, 10, 'main'], ['إنترنت واشتراكات', 60000, 15, 'main'], ['رواتب الموظفين', 2100000, 28, 'main']].map((r, i) => ({ id: 'r' + i, title: r[0], amount: r[1], day: r[2], box: r[3], active: true, lastPosted: r[2] <= new Date().getDate() ? ymOf(dstr()) : ymOf(dstr(-31)) }));
  db.orders = db.orders || []; db.repayments = db.repayments || []; db.remLog = db.remLog || [];
  const PT = {
    pt1: { phone: '07700000001', chronic: [{ id: 'c1', drug: 'Lantus Pen', every: 30, last: dstr(-26), notes: 'قلم إنسولين' }], prescriptions: [{ id: 'rx1', date: dstr(-26), doctor: 'د. هدى كريم', items: 'Lantus Pen ×1', notes: 'متابعة السكري' }], points: 24, spent: 120000, creditLimit: 300000, allergies: '' },
    pt2: { chronic: [{ id: 'c2', drug: 'Glucophage 850mg', every: 30, last: dstr(-27), notes: 'قرص صباحاً ومساءً' }, { id: 'c3', drug: 'Concor 5mg', every: 30, last: dstr(-33), notes: 'قرص صباحاً' }], prescriptions: [{ id: 'rx2', date: dstr(-27), doctor: 'د. سامر العلي', items: 'Glucophage 850mg ×60 ، Concor 5mg ×30', notes: 'علاج مزمن - سكري وضغط' }, { id: 'rx3', date: dstr(-60), doctor: 'د. سامر العلي', items: 'Augmentin 1g ×14', notes: 'التهاب جيوب أنفية' }], points: 130, spent: 650000, creditLimit: 200000, allergies: 'البنسلين' }
  };
  db.patients.forEach(p => { const d = PT[p.id] || {}; const def = { phone: '', chronic: [], prescriptions: [], points: 0, spent: 0, creditLimit: 0, allergies: '' }; Object.keys(def).forEach(k => { if (p[k] === undefined || p[k] === '' && d[k]) p[k] = d[k] !== undefined ? d[k] : def[k]; }); });
  db.meds.forEach(m => { if (!m.ingredient) m.ingredient = Ing.of(m); });
  if (!db.ext) { if (!db.sales.length) seedHistory(db); db.ext = 1; }
  db.lastBackup = db.lastBackup || '';
  Ext.postRecurring(db);
}

/* ---------- roles / users / branches ---------- */
const ROLES = {
  manager: { label: 'مدير', tabs: '*', desc: 'كل الصلاحيات' },
  cashier: { label: 'كاشير', tabs: ['pos', 'inventory', 'patients', 'smart', 'help'], desc: 'البيع، الورديات، عرض المخزون وملفات المرضى', deny: /^(med(Add|Edit|Del|Dispose|Stock)|sup|pur|exp|cashOp|cashCsv|emp|logClear|tr(Exec|Cancel)|ph(Add|Del)|importJson|restore|resetDb|saleReturn|rec[A-Z]|order|user(Add|Edit|Del)|branchAdd|patDel|sysSave|creditPay)/ },
  pharmacist: { label: 'صيدلي', tabs: ['dashboard', 'pos', 'inventory', 'catalog', 'patients', 'reports', 'smart', 'help'], desc: 'البيع والمراجعين والبيانات الصحية والدوائية', deny: /^(sup|pur|exp|cashOp|emp|logClear|user(Add|Edit|Del)|resetDb|restore|branchAdd|sysSave)/ },
  accountant: { label: 'محاسب', tabs: ['dashboard', 'catalog', 'suppliers', 'purchases', 'cash', 'reports', 'patients', 'log', 'help'], desc: 'المشتريات، النفقات، الصندوق، التقارير والديون', deny: /^(pos(Add|Sell|Qty|Del|Clear|New|Preset|Mode|Disc|Fast|Patient|Redeem|Tier|Barcode)|med(Add|Edit|Del|Dispose|Stock)|emp|resetDb|saleReturn|user(Add|Edit|Del)|importJson|restore|branchAdd|shiftOpen)/ }
};
const Ext = {
  user() { const db = Store.db; return db.users.find(u => u.id === db.session.userId) || db.users[0]; },
  userName() { return Store.db && Store.db.session ? Ext.user().name : 'مدير النظام'; },
  branch() { const db = Store.db; return db.branches.find(b => b.id === db.settings.branch) || db.branches[0]; },
  visibleTabs() { const r = ROLES[Ext.user().role]; return r.tabs === '*' ? App.tabs : App.tabs.filter(t => r.tabs.includes(t[0])); },
  tabAllowed(tab) { return Ext.visibleTabs().some(t => t[0] === tab); },
  canAct(name) { const r = ROLES[Ext.user().role]; return !(r.deny && r.deny.test(name)); },
  userBox() {
    const u = Ext.user();
    return `<div class="userbox">${navigator.onLine ? '' : '<span class="offline-pill">📴 دون اتصال</span>'}<button class="brpill" data-act="branchSwitch" title="تبديل الفرع">🏪 ${esc(Ext.branch().name)}</button><div class="uinfo"><b>${esc(u.name)}</b><small>${ROLES[u.role].label}</small></div><div class="avatar-btn" data-act="userSwitch" title="تبديل المستخدم">${esc(u.name[0])}</div></div>`;
  },
  guard() { const r = App.route(); if (!Ext.tabAllowed(r.tab)) { location.hash = '#/' + Ext.visibleTabs()[0][0]; return true; } return false; },
  otherPharmacies() { const cur = Store.db.settings.branch; return Store.db.pharmacies.filter(p => p.branchId !== cur); },
  patientByName(n) { return Store.db.patients.find(p => p.name === n); },
  reminderCount() { return Chronic.due(3).length; },
  postRecurring(db) {
    const today = dstr(); let n = 0;
    (db.recurring || []).forEach(r => {
      if (!r.active) return;
      for (let g = 0; g < 24; g++) {
        const nm = nextMonth(r.lastPosted), due = nm + '-' + String(Math.min(r.day, 28)).padStart(2, '0');
        if (due > today) break;
        db.expenses.unshift({ id: uid(), title: r.title + ' (متكرر)', amount: r.amount, date: due, box: r.box, recurring: r.id });
        Store.cash(r.box, 'out', r.amount, 'نفقة متكررة: ' + r.title); Store.log('نفقة متكررة', `${r.title} - ${fmt(r.amount)} د.ع (${nm})`);
        r.lastPosted = nm; n++;
      }
    });
    return n;
  }
};
const Login = {
  render() {
    const db = Store.db, sel = App.draft.loginUser || db.users[0].id;
    $('#app').innerHTML = `<div class="login"><div class="login-card"><div class="logo big">OLIVIA<small>نظام إدارة الصيدليات المتكامل</small></div><h3>تسجيل الدخول</h3>
      <div class="login-users">${db.users.map(u => `<button class="luser ${u.id === sel ? 'on' : ''}" data-act="loginPick" data-id="${u.id}"><span class="avt">${esc(u.name[0])}</span><b>${esc(u.name)}</b><small>${ROLES[u.role].label}</small></button>`).join('')}</div>
      <input class="inp" id="loginPin" type="password" inputmode="numeric" placeholder="الرمز السري (PIN)" data-enter="loginGo" autocomplete="off"><button class="btn primary block" data-act="loginGo" style="margin-top:10px">دخول</button>
      <p class="login-hint">رموز تجريبية: مدير 1234 · كاشير 1111 · محاسب 2222 · صيدلي 3333</p></div></div>`;
    const i = $('#loginPin'); if (i) i.focus();
  }
};
const _render = App.render;
App.render = function () {
  const s = Store.db && Store.db.session;
  if (s && s.locked) return Login.render();
  if (Ext.guard()) return;
  return _render.call(this);
};
['online', 'offline'].forEach(ev => window.addEventListener(ev, () => App.render()));
Actions.loginPick = el => { App.draft.loginUser = el.dataset.id; App.render(); };
Actions.loginGo = () => {
  const db = Store.db, u = db.users.find(x => x.id === (App.draft.loginUser || db.users[0].id));
  if ($('#loginPin').value !== u.pin) { UI.toast('الرمز السري غير صحيح', 'err'); return; }
  db.session = { userId: u.id, locked: false }; Store.log('تسجيل دخول', 'المستخدم: ' + u.name); Store.save();
  location.hash = '#/' + Ext.visibleTabs()[0][0]; App.render();
};
Actions.logout = () => UI.confirm('هل تريد تسجيل الخروج؟', () => { Store.log('تسجيل خروج', 'المستخدم: ' + Ext.userName()); Store.db.session.locked = true; Store.save(); App.render(); });
Actions.userSwitch = () => {
  const db = Store.db;
  UI.modal({
    title: '👤 تبديل المستخدم', ok: 'تبديل', body: UI.field('المستخدم', 'u', { options: db.users.map(u => [u.id, `${u.name} — ${ROLES[u.role].label}`]), value: Ext.user().id }) + UI.field('الرمز السري (PIN)', 'pin', { type: 'password', required: 1 }) + '<small style="color:var(--mu)">رموز تجريبية: مدير 1234 · كاشير 1111 · محاسب 2222 · صيدلي 3333</small>',
    onSubmit: v => { const u = db.users.find(x => x.id === v.u); if (u.pin !== v.pin) { UI.toast('الرمز السري غير صحيح', 'err'); return false; } db.session = { userId: u.id, locked: false }; Store.log('تبديل مستخدم', u.name); Store.save(); UI.toast('مرحباً ' + u.name); location.hash = '#/' + Ext.visibleTabs()[0][0]; App.render(); }
  });
};
const Branch = {
  stock(brId, m) { return brId === Store.db.settings.branch ? m.qty : ((Store.db.branchStock[brId] || {})[m.id] || 0); },
  switchTo(id) {
    const db = Store.db, old = db.settings.branch; if (id === old) return;
    db.branchStock[old] = {}; db.meds.forEach(m => { if (m.qty) db.branchStock[old][m.id] = m.qty; });
    db.meds.forEach(m => { m.qty = (db.branchStock[id] || {})[m.id] || 0; }); db.branchStock[id] = {};
    db.settings.branch = id; db.pos.cart = []; Store.log('تبديل الفرع', Ext.branch().name); Store.save();
  }
};
Actions.branchSwitch = () => UI.modal({
  title: '🏪 تبديل الفرع', ok: 'تبديل', body: UI.field('الفرع', 'b', { options: Store.db.branches.map(b => [b.id, b.name]), value: Store.db.settings.branch }) + '<small style="color:var(--mu)">يتم عرض مخزون الفرع المختار؛ الصناديق المالية مشتركة. الفرع يرتبط بالمناقلات بين الفروع.</small>',
  onSubmit: v => { Branch.switchTo(v.b); UI.toast('الفرع الحالي: ' + Ext.branch().name); App.render(); }
});
Actions.branchAdd = () => UI.modal({
  title: 'فرع جديد', body: UI.field('اسم الفرع', 'name', { required: 1 }) + UI.field('الهاتف', 'phone'),
  onSubmit: v => { const id = 'br' + uid(); Store.db.branches.push({ id, name: v.name.trim(), phone: v.phone }); Store.db.branchStock[id] = {}; Store.db.pharmacies.push({ id: 'ph' + id, name: v.name.trim(), phone: v.phone, branchId: id }); Store.log('إضافة فرع', v.name); save(); }
});

/* ---------- smart alerts + purchase-order suggestions ---------- */
const Alerts = {
  list() {
    const db = Store.db, r = { expired: [], near: [], out: [], low: [] };
    db.meds.forEach(m => { if (m.wasted) return; const s = D.medState(m); if (s === 'ok') return; if (s === 'expired' && m.qty <= 0) return; r[s].push(m); });
    return r;
  },
  count() { const l = Alerts.list(); return l.expired.length + l.near.length + l.out.length + l.low.length; },
  suggest(m) { const mn = m.min || Store.db.settings.minQty; return Math.max(mn * 3 - m.qty, mn); },
  orders() {
    const l = Alerts.list(), by = {};
    [...l.out, ...l.low].forEach(m => { const g = by[m.supplier] = by[m.supplier] || { supplierId: m.supplier, items: [], total: 0 }; const q = Alerts.suggest(m); g.items.push({ id: m.id, name: m.name, qty: q, cost: m.cost, total: q * m.cost }); g.total += q * m.cost; });
    return Object.values(by).sort((a, b) => b.total - a.total);
  }
};
Actions.bell = () => {
  const l = Alerts.list(), rem = Chronic.due(3), li = (arr, f) => arr.slice(0, 4).map(f).join('') + (arr.length > 4 ? `<small style="color:var(--mu)">+ ${arr.length - 4} أخرى</small>` : '');
  const box = (t, c, arr, f) => `<div class="note" style="border-right:4px solid ${c}"><div><b>${t} (${arr.length})</b>${arr.length ? li(arr, f) : '<p>لا توجد</p>'}</div></div>`;
  UI.modal({
    title: '🔔 التنبيهات الذكية', noSubmit: true, wide: true, body: `<div class="grid g2">${box('منتهية الصلاحية', '#991b1b', l.expired, m => `<p>${esc(m.name)} — ${m.expiry}</p>`)}${box('قريبة الانتهاء', '#f59e0b', l.near, m => `<p>${esc(m.name)} — ${m.expiry}</p>`)}${box('نفد المخزون', '#ef4444', l.out, m => `<p>${esc(m.name)}</p>`)}${box('مخزون منخفض', '#f59e0b', l.low, m => `<p>${esc(m.name)} — ${m.qty} متبقي</p>`)}${box('تجديد علاج مزمن', '#7c3aed', rem, r => `<p>${esc(r.patient.name)}: ${esc(r.c.drug)} (${r.days < 0 ? 'متأخر ' + (-r.days) : 'بعد ' + r.days} يوم)</p>`)}</div>
    <div style="margin-top:12px;display:flex;gap:8px"><a class="btn primary" href="#/inventory/alerts" data-close>📋 فتح التنبيهات واقتراحات الشراء (${Alerts.orders().length} مورد)</a><a class="btn" href="#/patients/reminders" data-close>💊 تذكيرات العلاج</a></div>`
  });
};
Actions.settings = () => location.hash = '#/help/system';

/* ---------- drug alternatives ---------- */
const Alt = {
  of(m) { const ing = Ing.of(m); if (!ing) return []; return Store.db.meds.filter(x => x.id !== m.id && Ing.of(x) === ing && x.qty > 0 && !x.wasted && D.medState(x) !== 'expired').sort((a, b) => a.price - b.price); },
  modal(m, fromPos) {
    const alts = Alt.of(m);
    UI.modal({
      title: `⇄ بدائل ${esc(m.name)}`, noSubmit: true, wide: true,
      body: `<div class="note" style="margin-bottom:10px"><p>${D.medState(m) === 'out' ? '🚫 الصنف غير متوفر في المخزن.' : ''} المادة الفعالة: <b>${esc(Ing.label(Ing.of(m)))}</b> <small>(${esc(Ing.of(m) || 'غير محددة')})</small></p></div>` +
        UI.table(['البديل', 'المتوفر', 'السعر', 'فرق السعر', 'الانتهاء', ''], alts.map(a => [`<b>${esc(a.name)}</b>`, a.qty, fmt(a.price), `<span class="${a.price <= m.price ? 't-g' : 't-o'}">${a.price - m.price > 0 ? '+' : ''}${fmt(a.price - m.price)}</span>`, a.expiry, `<button class="btn sm green" data-act="altAdd" data-id="${a.id}">＋ للسلة</button>`]), 'لا توجد بدائل متوفرة بنفس المادة الفعالة')
    });
  }
};
Actions.medAlt = el => Alt.modal(medOf(el.dataset.id));
Actions.altAdd = el => { const bg = el.closest('.modal-bg'); if (bg) bg.remove(); Actions.posAdd({ dataset: { id: el.dataset.id } }); UI.toast('تمت إضافة البديل إلى السلة'); };

/* ---------- drug interaction check ---------- */
const IX = [
  ['aspirin', 'ibuprofen', 'high', 'الأسبرين مع إيبوبروفين: يزيد خطر النزيف والتقرحات الهضمية ويقلل التأثير الواقي للقلب'],
  ['aspirin', 'diclofenac', 'high', 'الأسبرين مع ديكلوفيناك: خطر نزيف معدي معوي'],
  ['ibuprofen', 'diclofenac', 'high', 'ازدواج مضادات الالتهاب غير الستيرويدية: لا يُنصح بالجمع'],
  ['ciprofloxacin', 'calcium', 'mod', 'الكالسيوم يقلل امتصاص السيبروفلوكساسين: يُفصل بينهما ساعتين على الأقل'],
  ['ciprofloxacin', 'metformin', 'mod', 'قد يسبب اضطراباً في سكر الدم: مراقبة السكر'],
  ['bisoprolol', 'salbutamol', 'mod', 'تضاد التأثير بين حاصرات بيتا وناهضات بيتا (قد يقلل فاعلية الفنتولين)'],
  ['bisoprolol', 'insulin', 'mod', 'قد يخفي أعراض انخفاض السكر عند مرضى الإنسولين'],
  ['furosemide', 'ibuprofen', 'mod', 'مضادات الالتهاب تقلل تأثير مدر البول وقد تؤذي الكلى'],
  ['furosemide', 'diclofenac', 'mod', 'مضادات الالتهاب تقلل تأثير مدر البول وقد تؤذي الكلى'],
  ['atorvastatin', 'azithromycin', 'mod', 'قد يزيد خطر آلام واعتلال العضلات']
];
const ALLERGY = { amoxicillin: ['penicillin', 'بنسلين', 'البنسلين', 'amoxicillin', 'اموكسيسيلين', 'أموكسيسيلين'], aspirin: ['aspirin', 'اسبرين', 'الاسبرين', 'الأسبرين', 'nsaid'], ibuprofen: ['ibuprofen', 'nsaid', 'ايبوبروفين', 'مضادات الالتهاب'], diclofenac: ['diclofenac', 'nsaid', 'ديكلوفيناك', 'مضادات الالتهاب'], ciprofloxacin: ['quinolone', 'كينولون'], metronidazole: ['metronidazole', 'ميترونيدازول'], azithromycin: ['macrolide', 'ماكروليد', 'azithromycin'] };
const Ix = {
  check() {
    const db = Store.db, ms = db.pos.cart.map(c => medOf(c.id)).filter(Boolean), out = [], ings = ms.map(m => Ing.of(m));
    for (const [a, b, lv, txt] of IX) if (ings.includes(a) && ings.includes(b)) out.push({ lv, kind: 'تداخل دوائي', text: txt });
    const seen = {}; ms.forEach(m => { const g = Ing.of(m); if (g && g !== 'insulin') (seen[g] = seen[g] || []).push(m.name); });
    Object.entries(seen).forEach(([g, n]) => { if (n.length > 1) out.push({ lv: 'mod', kind: 'تكرار علاجي', text: `${n.join(' + ')} تحتويان على نفس المادة الفعالة (${Ing.label(g)})` }); });
    out.push(...Allergy.alerts(Ext.patientByName(db.pos.patient), ms));
    return out;
  },
  sig(w) { return db0().pos.cart.map(c => c.id).sort().join(',') + '|' + (db0().pos.patient || '') + '|' + w.length; },
  html(w) { return w.map(x => `<div class="note ix-${x.lv}"><p><b>${x.lv === 'high' ? '⛔ خطورة عالية' : '⚠ تنبيه'} · ${x.kind}</b><br>${esc(x.text)}</p></div>`).join(''); }
};
const db0 = () => Store.db;
const _posAdd = Actions.posAdd;
Actions.posAdd = el => {
  const m = medOf(el.dataset.id);
  if (m && D.medState(m) !== 'expired' && m.qty <= 0) return Alt.modal(m, true);
  const before = Store.db.pos.cart.length, was = Store.db.pos.cart.reduce((a, c) => a + c.qty, 0);
  _posAdd(el);
  const now = Store.db.pos.cart.reduce((a, c) => a + c.qty, 0);
  if (now > was) { const w = Ix.check(); if (w.length && App.draft.ack !== Ix.sig(w)) { App.draft.ack = Ix.sig(w); UI.modal({ title: '⚠ تحذير تداخل دوائي', noSubmit: true, body: Ix.html(w) + `<div style="display:flex;gap:8px;margin-top:10px"><button class="btn red" type="button" data-act="ixRemove" data-id="${m.id}">إزالة الصنف المضاف</button></div>` }); } }
};
Actions.ixRemove = el => { const bg = el.closest('.modal-bg'); if (bg) bg.remove(); const p = Store.db.pos; p.cart = p.cart.filter(c => c.id !== el.dataset.id); App.draft.ack = ''; save(); };
const _posSell = Actions.posSell;
Actions.posSell = el => {
  if (!Shift.current()) return Shift.openModal(() => Actions.posSell(el));
  const w = Ix.check();
  if (w.length && App.draft.ack !== Ix.sig(w)) return UI.modal({ title: '⚠ تحذير قبل إتمام البيع', ok: 'متابعة البيع رغم التحذير', body: Ix.html(w), onSubmit: () => { App.draft.ack = Ix.sig(w); _posSell(el); } });
  _posSell(el);
};
const _posAnalyze = Actions.posAnalyze;
Actions.posAnalyze = () => {
  const c = Store.db.pos.cart; if (!c.length) return UI.toast('أضف أدوية إلى السلة أولاً', 'err');
  const w = Ix.check(); UI.modal({ title: '✦ تحليل ذكي للسلة', noSubmit: true, body: `<p>تم تحليل ${c.length} صنف.</p>${w.length ? Ix.html(w) : '<div class="note"><p>✅ لا توجد تداخلات دوائية أو حساسية معروفة.</p></div>'}` });
};

/* ---------- POS: totals with loyalty redeem, sale completion, loyalty/limits ---------- */
posTotals = function () {
  const db = Store.db, p = db.pos, sub = p.cart.reduce((a, c) => a + c.qty * c.price, 0);
  let disc = p.mode === 'pct' ? sub * (Number(p.disc) || 0) / 100 : (Number(p.disc) || 0);
  const rv = (p.redeem || 0) * db.settings.pointValue;
  disc = Math.min(Math.max(disc + rv, 0), sub);
  return { sub, disc, total: sub - disc, redeemValue: rv };
};
const Loyalty = {
  tier(pt) { const s = pt.spent || 0; return s >= 2000000 ? { n: 'ذهبي', pct: 10, c: '#d97706' } : s >= 500000 ? { n: 'فضي', pct: 5, c: '#64748b' } : { n: 'برونزي', pct: 0, c: '#b45309' }; }
};
completeSale = function (kind, customer) {
  const db = Store.db, p = db.pos, t = posTotals(), pt = Ext.patientByName(customer);
  if (kind === 'credit' && pt && pt.creditLimit > 0 && Debt.balance(customer) + t.total > pt.creditLimit) { UI.toast(`تجاوز الحد الائتماني للعميل (${fmt(pt.creditLimit)} د.ع). الرصيد الحالي ${fmt(Debt.balance(customer))}`, 'err'); return; }
  const items = p.cart.map(c => ({ ...c, cost: (medOf(c.id) || {}).cost || 0 }));
  const cost = items.reduce((a, i) => a + i.qty * i.cost, 0);
  items.forEach(i => { const m = medOf(i.id); if (m) m.qty = Math.max(0, m.qty - i.qty); });
  const sh = Shift.current(), u = Ext.user(), pts = pt ? Math.floor(t.total / db.settings.loyaltyRate) : 0;
  const sale = { id: 's' + uid(), no: p.no, date: dstr(), time: tstr(), items, subtotal: t.sub, discount: t.disc, total: t.total, cost, type: kind === 'credit' ? 'credit' : 'cash', customer, returned: false, paid: kind !== 'credit', paidAmt: 0, cashier: u.name, userId: u.id, shiftId: sh && sh.id, branch: db.settings.branch, patientId: pt && pt.id, points: pts, redeemed: p.redeem || 0 };
  db.sales.unshift(sale);
  if (pt) { pt.points = Math.max(0, (pt.points || 0) - (p.redeem || 0)) + pts; pt.spent = (pt.spent || 0) + t.total; }
  if (kind !== 'credit') Store.cash('sales', 'in', t.total, 'فاتورة بيع #' + p.no);
  Store.log('عملية بيع', `فاتورة #${p.no} - ${fmt(t.total)} د.ع (${kind === 'credit' ? 'آجل' : 'نقدي'})`);
  p.no++; p.cart = []; p.disc = 0; p.redeem = 0; App.draft.ack = ''; save(); UI.toast('تمت عملية البيع بنجاح' + (pts ? ` · +${pts} نقطة ولاء` : ''));
  if (kind === 'print') Actions.receipt({ dataset: { id: sale.id } });
};
const _posClear = Actions.posClear;
Actions.posClear = () => { Store.db.pos.redeem = 0; App.draft.ack = ''; _posClear(); };
Actions.posRedeem = () => {
  const db = Store.db, p = db.pos, pt = Ext.patientByName(p.patient);
  if (!pt) return UI.toast('اربط مريضاً مسجلاً أولاً', 'err');
  if (p.redeem) { p.redeem = 0; return save(); }
  const t = posTotals(), room = Math.max(0, t.sub - t.disc), pts = Math.min(pt.points || 0, Math.floor(room / db.settings.pointValue));
  if (pts <= 0) return UI.toast('لا توجد نقاط كافية أو السلة فارغة', 'err');
  p.redeem = pts; save(); UI.toast(`تم استبدال ${pts} نقطة بخصم ${fmt(pts * db.settings.pointValue)} د.ع`);
};
Actions.posTier = el => { const p = Store.db.pos; p.mode = 'pct'; p.disc = Number(el.dataset.v); save(); };
const _posFull = Pages.pos.full;
Pages.pos.full = function (sub, arg, st) {
  let h = _posFull.call(this, sub, arg, st); const db = Store.db, p = db.pos, pt = Ext.patientByName(p.patient), w = Ix.check(), sh = Shift.current(), parts = [];
  if (pt) { const tr = Loyalty.tier(pt); parts.push(`<span>👤 <b>${esc(pt.name)}</b></span><span style="color:${tr.c}">🏅 ${tr.n}</span><span>🎁 ${pt.points || 0} نقطة (${fmt((pt.points || 0) * db.settings.pointValue)} د.ع)</span>${pt.allergies ? `<span class="t-r">⚠ ${Priv.health() ? 'حساسية: ' + esc(pt.allergies) : 'لديه حساسية مسجلة'}</span>` : ''}${Debt.balance(pt.name) ? `<span class="t-o">💳 دين: ${fmt(Debt.balance(pt.name))}</span>` : ''}<button class="btn sm ${p.redeem ? 'on' : ''}" data-act="posRedeem">${p.redeem ? `إلغاء استبدال ${p.redeem} نقطة` : '🎁 استبدال النقاط'}</button>${tr.pct ? `<button class="btn sm" data-act="posTier" data-v="${tr.pct}">خصم الفئة ${tr.pct}%</button>` : ''}`); }
  parts.push(sh ? `<span class="t-g">⏱ وردية مفتوحة: ${esc(sh.userName)}</span>` : '<span class="t-r">⏱ لا توجد وردية مفتوحة — سيُطلب فتحها عند البيع</span>');
  const bar = `<div class="pos-info">${parts.join('')}</div>${w.length ? `<div class="pos-warn">${Ix.html(w)}</div>` : ''}`;
  return h.replace('<div class="cartbox">', bar + '<div class="cartbox">');
};
const _saleReturn = Actions.saleReturn;
Actions.saleReturn = el => {
  const s = Store.db.sales.find(x => x.id === el.dataset.id), pt = s && Ext.patientByName(s.customer);
  _saleReturn(el); if (s && s.returned && pt && s.points) { pt.points = Math.max(0, (pt.points || 0) - s.points); pt.spent = Math.max(0, (pt.spent || 0) - s.total); save(); }
};

/* ---------- transfers between branches ---------- */
const _trExec = Actions.trExec;
Actions.trExec = () => {
  const db = Store.db, d = trDraft(), ph = db.pharmacies.find(p => p.id === d.ph), bs = ph && ph.branchId ? (db.branchStock[ph.branchId] = db.branchStock[ph.branchId] || {}) : null;
  if (bs && d.dir === 'in') { const bad = d.cart.find(c => c.qty > (bs[c.id] || 0)); if (bad) return UI.toast(`الكمية غير متوفرة في ${ph.name}: ${bad.name} (المتاح ${bs[bad.id] || 0})`, 'err'); }
  const cart = d.cart.map(c => ({ ...c })), n = db.transfers.length;
  _trExec();
  if (bs && db.transfers.length > n) { cart.forEach(c => { bs[c.id] = Math.max(0, (bs[c.id] || 0) + (d.dir === 'out' ? c.qty : -c.qty)); }); db.transfers[0].fromBranch = db.settings.branch; db.transfers[0].toBranch = ph.branchId; Store.save(); }
};
Actions.trCancel = el => UI.confirm('إلغاء المناقلة وعكس الكميات؟', () => {
  const db = Store.db, t = db.transfers.find(x => x.id === el.dataset.id), ph = db.pharmacies.find(p => p.id === t.phId);
  if (ph && ph.branchId && t.fromBranch && t.fromBranch !== db.settings.branch) return UI.toast('بدّل إلى الفرع الذي أنشأ المناقلة لإلغائها', 'err');
  t.status = 'مرفوضة';
  t.items.forEach(c => { const m = medOf(c.id); if (m) m.qty = Math.max(0, m.qty + (t.dir === 'out' ? c.qty : -c.qty)); if (ph && ph.branchId) { const bs = (db.branchStock[ph.branchId] = db.branchStock[ph.branchId] || {}); bs[c.id] = Math.max(0, (bs[c.id] || 0) + (t.dir === 'out' ? -c.qty : c.qty)); } });
  if (t.paidCash && t.total) Store.cash('main', t.dir === 'out' ? 'out' : 'in', t.total, 'إلغاء مناقلة');
  Store.log('إلغاء مناقلة', t.phName); save();
}, 'إلغاء المناقلة');

/* ---------- debts helper (UI in p5) ---------- */
D.owed = s => s.paid ? 0 : Math.max(0, s.total - (s.paidAmt || 0));
const Debt = {
  sales(name) { return Store.db.sales.filter(s => s.type === 'credit' && !s.returned && s.customer === name); },
  balance(name) { return Debt.sales(name).reduce((a, s) => a + D.owed(s), 0); },
  customers() {
    const db = Store.db, map = {};
    db.sales.filter(s => s.type === 'credit' && !s.returned).forEach(s => { const c = map[s.customer] = map[s.customer] || { name: s.customer, balance: 0, oldest: '' }; const o = D.owed(s); c.balance += o; if (o > 0 && (!c.oldest || s.date < c.oldest)) c.oldest = s.date; });
    db.patients.forEach(p => { if (!map[p.name]) map[p.name] = { name: p.name, balance: 0, oldest: '' }; });
    return Object.values(map).map(c => { const p = Ext.patientByName(c.name); return { ...c, patient: p, limit: p ? p.creditLimit || 0 : 0, phone: p ? p.phone : '' }; }).sort((a, b) => b.balance - a.balance);
  }
};

/* ---------- chronic treatments ---------- */
const Chronic = {
  all() { const out = []; Store.db.patients.forEach(p => (p.chronic || []).forEach(c => { const next = new Date(new Date(c.last + 'T00:00:00').getTime() + c.every * DAY), nd = next.getFullYear() + '-' + String(next.getMonth() + 1).padStart(2, '0') + '-' + String(next.getDate()).padStart(2, '0'); out.push({ patient: p, c, next: nd, days: Math.round((new Date(nd + 'T00:00:00') - new Date(dstr() + 'T00:00:00')) / DAY) }); })); return out.sort((a, b) => a.days - b.days); },
  due(n) { return Chronic.all().filter(x => x.days <= n); }
};

window.Ext = Ext; window.Migrate = Migrate;
