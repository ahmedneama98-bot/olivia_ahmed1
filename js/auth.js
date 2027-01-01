/* Olivia ERP - Phase 1: accounts, hashed passwords, forced password change, permissions.
   Loaded LAST so it can wrap every Action. Additive: old data is migrated once (db.settings.authV).
   NOTE: the app is offline-first (localStorage). Permissions are enforced in the data/action layer (every Action is
   gated, routes are guarded, cost columns are stripped), not only by hiding buttons. A user with DevTools access to the
   same browser profile can still read localStorage; true server-side enforcement needs a real API (see docs/erp-plan.md). */
const Auth = (() => {
  const PERMS = {
    'cost.view': 'رؤية سعر الشراء والبونص والربح',
    'finance.view': 'الأقسام المالية والتقارير',
    'sale.discount': 'منح خصم على الفاتورة',
    'sale.cancel': 'إلغاء / إرجاع فاتورة',
    'users.admin': 'إدارة المستخدمين والصلاحيات',
    'supplier.settle': 'تسديد مستحقات الموردين',
    'stock.count': 'إجراء الجرد وطلب تعديل المخزون',
    'stock.approve': 'اعتماد الجرد وتعديلات المخزون',
    'finance.manage': 'إدارة المالية والصندوق والحسابات',
    'ops.approve': 'اعتماد الخصومات وإلغاء الفواتير وتغيير الأسعار'
  };
  const ROLE_PERMS = {
    manager: Object.keys(PERMS),
    accountant: ['cost.view', 'finance.view', 'finance.manage'],
    pharmacist: ['sale.discount', 'sale.cancel', 'stock.count'],
    cashier: [], employee: []
  };
  const GRANTABLE = ['sale.discount', 'sale.cancel'];
  const RULES = [
    [/^(userAdd|userDel|userPw|userOff|userPerm|userRole)/, 'users.admin'],
    [/^posDisc/, 'sale.discount'],
    [/^(supPay|supSettle|purPay)/, 'supplier.settle'],
    [/^(stkStart|stkCount|stkSubmit)/, 'stock.count'],
    [/^(stkDecide|apvDecide)/, 'stock.approve'],
    [/^(erpFin|erpAcct|erpShift|erpRate)/, 'finance.manage'],
    [/^erpOpDecide/, 'ops.approve'],
    [/^erpWa|^erpLan|^aiCfg|^aiKey|^erpBackup|^erpRestore|^erpMedImport/, 'users.admin'],
    [/^saleReturn|^saleCancel|^invoiceCancel/, 'sale.cancel'],
    [/^(export|exportCsv|exportXlsx|exportPdf|trPricing)/, 'cost.view'],
    [/^(resetDb|restore|importJson)/, 'users.admin']
  ];
  const OPEN = /^(authLogin|authChange|authLogout|loginPick)$/;
  const COSTCOL = /^(التكلفة|سعر الشراء|الربح|تكلفة.*|هامش.*|ربح.*|البونص|الربح الصافي)$/;

  /* ---- SHA-256 (sync) + salted iterated hash ---- */
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256(bytes) {
    const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n);
    m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8 >>> 0); dv.setUint32(n - 8, Math.floor(l * 8 / 4294967296));
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    const out = new Uint8Array(32); const ov = new DataView(out.buffer); H.forEach((x, i) => ov.setUint32(i * 4, x)); return out;
  }
  const enc = s => new TextEncoder().encode(s), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const ITER = 3000;
  function hashPw(pw, salt, iter = ITER) {
    let h = sha256(enc(salt + ':' + pw));
    for (let i = 0; i < iter; i++) { const x = new Uint8Array(h.length + 16); x.set(h); x.set(enc(salt).slice(0, 16), h.length); h = sha256(x); }
    return hex(h);
  }
  const newSalt = () => { const a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256); return hex(a); };
  function setPw(u, pw, must) { u.salt = newSalt(); u.iter = ITER; u.hash = hashPw(pw, u.salt, ITER); delete u.pin; u.mustChange = !!must; u.pwAt = new Date().toISOString(); }
  const same = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
  const check = (u, pw) => !!(u && u.hash && same(hashPw(pw, u.salt, u.iter || ITER), u.hash));
  const policy = (pw, u) => {
    if (!pw || pw.length < 8) return 'كلمة المرور يجب ألا تقل عن 8 أحرف';
    if (!/[A-Za-z\u0600-\u06FF]/.test(pw) || !/\d/.test(pw)) return 'يجب أن تحتوي على أحرف وأرقام';
    if (['12345678', '123123', 'password', 'admin123', '123123123'].includes(pw.toLowerCase()) || (u && pw.toLowerCase() === String(u.username || '').toLowerCase())) return 'كلمة مرور ضعيفة جداً';
    return '';
  };

  /* ---- permissions ---- */
  /* Service mode (Electron IPC, or HTTP via localStorage.olivia_api_url): the data service owns the DB and the real
     permission checks; this renderer only holds a filtered snapshot. Without a service the legacy local mode is used. */
  const NET = (() => {
    if (window.OliviaIPC) return (m, t, p) => window.OliviaIPC.call(m, t, p);
    let url = ''; try { url = localStorage.getItem('olivia_api_url') || ''; } catch (e) { }
    if (url) return (m, t, p) => fetch(url.replace(/\/$/, '') + '/api/' + m, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t, payload: p }) }).then(r => r.json()).catch(() => ({ error: 'تعذّر الاتصال بخدمة OLIVIA' }));
    return null;
  })();
  const apiMode = !!NET;
  let token = null, booting = apiMode; try { token = sessionStorage.getItem('olivia_tok'); } catch (e) { }
  const SKEL = () => ({ v: 1, users: [], session: { locked: true }, settings: {}, catalog: [], meds: [], sales: [], log: [], boxes: [], cashTx: [], purchases: [], suppliers: [], expenses: [], transfers: [], patients: [], employees: [], pharmacies: [], locations: [], pos: { no: 1, cart: [], mode: 'val', disc: 0, patient: '', fast: false } });
  const fill = s => { const d = SKEL(); Object.keys(d).forEach(k => { if (s[k] === undefined) s[k] = d[k]; }); return s; };
  const cur = () => {
    const db = Store.db; if (!(db && db.session && !db.session.locked)) return null;
    const u = db.users.find(x => x.id === db.session.userId) || null;
    return u && apiMode ? Object.assign({}, u, { mustChange: !!db.session.mustChange }) : u;
  };
  const can = (key, u = cur()) => !!u && u.active !== false && (apiMode ? ((Store.db.session.perms || []).includes(key)) : ((ROLE_PERMS[u.role] || []).includes(key) || (u.perms || []).includes(key)));
  function gate(act) {
    const db = Store.db; if (!db || !db.session) return '';
    const u = cur();
    if (!u) return OPEN.test(act) ? '' : 'سجّل الدخول أولاً';
    if (u.mustChange && !OPEN.test(act)) return 'يجب تغيير كلمة المرور أولاً';
    for (const [re, p] of RULES) if (re.test(act) && !can(p, u)) return 'ليس لديك صلاحية: ' + PERMS[p];
    return '';
  }
  function wrapAll() {
    Object.keys(Actions).forEach(k => {
      const f = Actions[k]; if (typeof f !== 'function' || f.__auth) return;
      const w = function (...a) { const g = gate(k); if (g) { UI.toast(g, 'err'); try { Store.log('محاولة غير مصرح بها', k + ' — ' + g, 'مرفوض'); Store.save(); } catch (e) { } return; } return f.apply(this, a); };
      w.__auth = 1; Actions[k] = w;
    });
  }

  /* ---- migration (once) ---- */
  function migrate(db) {
    db.users = db.users || []; db.session = db.session || { userId: '', locked: true };
    db.authState = db.authState || { fails: {} };
    if (!db.settings.authV) {
      try { if (!localStorage.getItem('olivia_backup_pre_auth')) localStorage.setItem('olivia_backup_pre_auth', JSON.stringify({ users: db.users, session: db.session })); } catch (e) { }
      let admin = db.users.find(u => u.username === 'admin' && u.role === 'manager') || db.users.find(u => u.role === 'manager');
      if (!admin) { admin = { id: 'u1', name: 'مدير النظام', username: 'admin', role: 'manager' }; db.users.unshift(admin); }
      admin.username = 'admin'; setPw(admin, '123123', true); admin.active = true;
      db.users.forEach(u => {
        if (u === admin) return;
        if (u.pin && !u.hash) { const demo = ['u2', 'u3', 'u4'].includes(u.id) && ['1111', '2222', '3333'].includes(u.pin); setPw(u, u.pin + '#' + newSalt(), true); if (demo) u.active = false; }
        u.username = u.username || u.name;
      });
      db.settings.authV = 1; db.settings.authAt = new Date().toISOString();
      try { db.log = db.log || []; db.log.unshift({ id: 'al' + Date.now(), date: new Date().toISOString().slice(0, 10), time: new Date().toTimeString().slice(0, 8), user: 'النظام', op: 'ترقية الحسابات', details: 'تشفير كلمات المرور وإلغاء رموز PIN التجريبية', status: 'مكتمل' }); } catch (e) { }
    }
    ROLES.employee = ROLES.employee || Object.assign({}, ROLES.cashier, { label: 'موظف', desc: 'يرى الاسم والصورة والباركود والكمية وسعر البيع فقط' });
    if (ROLES.pharmacist && Array.isArray(ROLES.pharmacist.tabs)) ROLES.pharmacist.tabs = ROLES.pharmacist.tabs.filter(t => !['dashboard', 'reports'].includes(t));
    db.users.forEach(u => { if (u.hash === undefined && u.pin) setPw(u, u.pin + '#' + newSalt(), true); });
  }
  const _Mig = Migrate; Migrate = function (db) { _Mig(db); migrate(db); };
  const _load = Store.load, _save = Store.save;
  Store.load = function () {
    if (apiMode) { this.db = SKEL(); boot(); return; }
    _load.call(this); migrate(this.db);
    const s = this.db.session; let ok = false; try { ok = sessionStorage.getItem('olivia_auth') === s.userId && s.userId; } catch (e) { }
    s.locked = !ok; this.save();
  };

  /* ---- service mode: bootstrap, snapshot adoption and debounced commits ---- */
  const adopt = r => {
    Store.db = fill(r.snapshot);
    if (!r.mustChange && can('users.admin')) { try { Migrate(Store.db); } catch (e) { } }
  };
  const drop = () => { token = null; try { sessionStorage.removeItem('olivia_tok'); } catch (e) { } Store.db = SKEL(); };
  async function boot() {
    try {
      const st = await NET('status');
      if (st.error) throw new Error(st.error);
      if (!st.initialized) {
        let legacy = null; try { legacy = JSON.parse(localStorage.getItem(Store.key)); } catch (e) { }
        if (!legacy || legacy.v !== 1) legacy = seed();
        const keep = Store.db; Store.db = legacy; try { Migrate(legacy); } finally { Store.db = keep; }
        const r = await NET('import', null, legacy); if (r.error) throw new Error(r.error);
        try { localStorage.removeItem(Store.key); localStorage.removeItem('olivia_backup_pre_auth'); } catch (e) { }
      }
      if (token) { const r = await NET('me', token); if (r.snapshot) adopt(r); else drop(); }
    } catch (e) { drop(); UI && UI.toast && UI.toast(String(e.message || e), 'err'); }
    booting = false; App.render();
  }
  let sending = false, dirty = false;
  Store.save = function () {
    if (!apiMode) return _save.call(this);
    const s = this.db && this.db.session; if (!token || !s || s.locked || s.mustChange) return;
    dirty = true; if (!sending) flush();
  };
  async function flush() {
    sending = true;
    while (dirty) {
      dirty = false;
      const r = await NET('commit', token, Store.db);
      if (r.error) { if (/انتهت/.test(r.error)) { drop(); App.render(); break; } UI.toast(r.error, 'err'); }
      else if (!r.ok) { dirty = false; Store.db = fill(r.snapshot); UI.toast('رفضت الخدمة التغيير: ' + r.rejected.map(x => x.why).join('، '), 'err'); App.render(); }
    }
    sending = false;
  }

  /* service call that returns a fresh snapshot (pending local changes are committed first) */
  async function call(method, payload) {
    if (!apiMode) return { error: 'الخدمة غير مفعّلة' };
    while (sending) await new Promise(r => setTimeout(r, 30));
    if (dirty) await flush();
    const r = await NET(method, token, payload);
    if (r && r.snapshot) { Store.db = fill(r.snapshot); if (can('users.admin')) { try { Migrate(Store.db); } catch (e) { } } }
    return r;
  }

  /* ---- screens ---- */
  const css = '<style>.au{min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#eafaf3,#fff 60%,#fbf6e6);padding:16px}.au-c{width:min(400px,100%);background:#fff;border-radius:22px;box-shadow:0 12px 40px rgba(14,143,105,.18);padding:30px 26px;text-align:center}.au-c h3{margin:8px 0 14px;color:#0e8f69}.au-c .inp{width:100%;margin:6px 0;box-sizing:border-box}.au-c small{display:block;color:#7a8a85;margin-top:10px;line-height:1.8}</style>';
  const shell = (title, body) => $('#app').innerHTML = css + `<div class="au" dir="rtl"><div class="au-c"><div class="logo big">OLIVIA<small>نظام إدارة الصيدليات المتكامل</small></div><h3>${title}</h3>${body}</div></div>`;
  Login.render = () => {
    shell('تسجيل الدخول', `<input class="inp" id="auUser" placeholder="اسم المستخدم" autocomplete="username" data-enter="authLogin"><input class="inp" id="auPw" type="password" placeholder="كلمة المرور" autocomplete="current-password" data-enter="authLogin"><button class="btn primary block" data-act="authLogin" style="margin-top:10px">دخول</button><small>الحسابات محمية بكلمات مرور مشفّرة. بعد 5 محاولات خاطئة يُقفل الحساب دقيقة.</small>`);
    const i = $('#auUser'); if (i) i.focus();
  };
  const changeScreen = u => shell('تغيير كلمة المرور', `<small style="margin:0 0 8px">مرحباً ${esc(u.name)} — يجب تعيين كلمة مرور جديدة قبل المتابعة (8 أحرف على الأقل، حروف وأرقام).</small><input class="inp" id="auOld" type="password" placeholder="كلمة المرور الحالية" autocomplete="current-password"><input class="inp" id="auNew" type="password" placeholder="كلمة المرور الجديدة" autocomplete="new-password"><input class="inp" id="auNew2" type="password" placeholder="تأكيد كلمة المرور الجديدة" autocomplete="new-password" data-enter="authChange"><button class="btn primary block" data-act="authChange" style="margin-top:10px">حفظ ومتابعة</button><button class="btn block" data-act="authLogout" style="margin-top:8px">خروج</button>`);
  const open = u => { const db = Store.db; db.session = { userId: u.id, locked: false, at: new Date().toISOString() }; try { sessionStorage.setItem('olivia_auth', u.id); } catch (e) { } };

  Actions.authLogin = () => {
    const db = Store.db, name = ($('#auUser').value || '').trim(), pw = $('#auPw').value || '', key = name.toLowerCase();
    const st = db.authState.fails[key] || (db.authState.fails[key] = { n: 0, until: 0 });
    if (st.until > Date.now()) return UI.toast('الحساب مقفل مؤقتاً، حاول بعد ' + Math.ceil((st.until - Date.now()) / 1000) + ' ثانية', 'err');
    const u = db.users.find(x => String(x.username || '').toLowerCase() === key);
    if (!u || u.active === false || !check(u, pw)) {
      st.n++; if (st.n >= 5) { st.until = Date.now() + 60000; st.n = 0; }
      Store.log('فشل تسجيل الدخول', 'المستخدم: ' + name, 'مرفوض'); Store.save(); return UI.toast('اسم المستخدم أو كلمة المرور غير صحيحة', 'err');
    }
    delete db.authState.fails[key]; open(u); Store.log('تسجيل دخول', 'المستخدم: ' + u.name); Store.save();
    if (!u.mustChange) { location.hash = '#/' + Ext.visibleTabs()[0][0]; }
    App.render();
  };
  Actions.authChange = () => {
    const u = cur(); if (!u) return;
    const o = $('#auOld').value, n = $('#auNew').value, n2 = $('#auNew2').value;
    if (!check(u, o)) return UI.toast('كلمة المرور الحالية غير صحيحة', 'err');
    if (n !== n2) return UI.toast('تأكيد كلمة المرور غير مطابق', 'err');
    if (n === o) return UI.toast('اختر كلمة مرور مختلفة عن الحالية', 'err');
    const p = policy(n, u); if (p) return UI.toast(p, 'err');
    setPw(u, n, false); Store.log('تغيير كلمة المرور', 'المستخدم: ' + u.name); Store.save(); UI.toast('تم تغيير كلمة المرور');
    location.hash = '#/' + Ext.visibleTabs()[0][0]; App.render();
  };
  const lock = () => { const s = Store.db.session; Store.log('تسجيل خروج', 'المستخدم: ' + Ext.userName()); s.locked = true; try { sessionStorage.removeItem('olivia_auth'); } catch (e) { } Store.save(); App.render(); };
  Actions.authLogout = lock;
  Actions.logout = () => UI.confirm('هل تريد تسجيل الخروج؟', lock);
  Actions.userSwitch = Actions.logout;

  /* ---- render gate + cost-column stripping ---- */
  const _r = App.render;
  App.render = function () {
    if (booting) return shell('جارٍ التحميل…', '');
    const db = Store.db; if (db && db.session) {
      const u = cur(); if (!u) return Login.render();
      if (u.mustChange) return changeScreen(u);
    }
    const r = _r.apply(this, arguments); strip(); return r;
  };
  function strip() {
    if (can('cost.view')) return;
    document.querySelectorAll('#app .stat').forEach(c => { const l = c.querySelector('.lbl'); if (l && /قيمة المخزون|قيمة الهدر|الأرباح|ربح|التكلفة|الخسائر|الديون|المستحقات/.test(l.textContent)) c.remove(); });
    document.querySelectorAll('#app table').forEach(t => {
      const ths = [...t.querySelectorAll('thead th')]; const idx = []; ths.forEach((th, i) => { if (COSTCOL.test(th.textContent.trim())) idx.push(i); });
      idx.reverse().forEach(i => t.querySelectorAll('tr').forEach(tr => { const c = tr.children[i]; if (c) c.remove(); }));
    });
  }

  /* ---- users admin page ---- */
  const U_OK = (db, id) => db.users.filter(x => x.role === 'manager' && x.active !== false && x.id !== id).length > 0;
  function usersPage() {
    const db = Store.db, me = cur();
    const rows = db.users.map(u => [esc(u.name), `<bdi dir="ltr">${esc(u.username || '')}</bdi>`, (ROLES[u.role] || { label: u.role }).label,
      (u.perms || []).map(p => `<span class="badge b-b">${PERMS[p]}</span>`).join(' ') || '-',
      (u.active === false ? '<span class="badge b-r">معطّل</span>' : '<span class="badge b-g">فعّال</span>') + (u.mustChange ? ' <span class="badge b-y">يلزم تغيير كلمة المرور</span>' : '') + (me && u.id === me.id ? ' <span class="badge b-g">الحالي</span>' : ''),
      `<button class="btn sm" data-act="userPw" data-id="${u.id}">🔑 إعادة تعيين</button> <button class="btn sm" data-act="userPerm" data-id="${u.id}">🛡 صلاحيات</button> <button class="btn sm" data-act="userOff" data-id="${u.id}">${u.active === false ? 'تفعيل' : 'تعطيل'}</button> <button class="btn sm red" data-act="userDel" data-id="${u.id}">🗑</button>`]);
    return `<div class="page-head"><h2>المستخدمون والصلاحيات</h2><div class="exportbar"><button class="btn sm primary" data-act="userAdd">＋ مستخدم</button></div></div>
      <div class="grid g3" style="margin-bottom:14px">${Object.entries(ROLES).map(([k, r]) => `<div class="card"><b>${r.label}</b><p>${r.desc}</p><small>${k === 'manager' ? 'كل الصلاحيات' : (ROLE_PERMS[k] || []).map(p => PERMS[p]).join('، ') || 'بدون صلاحيات مالية أو إدارية'}</small></div>`).join('')}</div>
      <div class="card">${UI.table(['الاسم', 'اسم المستخدم', 'الدور', 'صلاحيات إضافية', 'الحالة', ''], rows)}</div>`;
  }
  const pg = Pages.employees, om = pg.main;
  pg.main = function (sub, a, s) { return sub === 'users' ? usersPage() : om.call(this, sub, a, s); };

  const tmpPw = () => { const c = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789', a = new Uint8Array(10); crypto.getRandomValues(a); return [...a].map(x => c[x % c.length]).join('') + '7'; };
  Actions.userAdd = () => UI.modal({
    title: 'مستخدم جديد', body: UI.field('الاسم', 'name', { required: 1 }) + UI.field('اسم المستخدم (إنجليزي)', 'username', { required: 1 }) + UI.field('الدور', 'role', { options: Object.entries(ROLES).map(([k, r]) => [k, r.label]), value: 'employee' }) + UI.field('كلمة مرور مؤقتة (8+ أحرف وأرقام)', 'pw', { required: 1, value: tmpPw() }) + '<small style="color:var(--mu)">سيُطلب من المستخدم تغييرها عند أول دخول.</small>',
    onSubmit: v => {
      const db = Store.db, un = v.username.trim().toLowerCase();
      if (db.users.some(x => String(x.username).toLowerCase() === un)) { UI.toast('اسم المستخدم مستخدم مسبقاً', 'err'); return false; }
      const p = policy(v.pw, { username: un }); if (p) { UI.toast(p, 'err'); return false; }
      const u = { id: 'u' + uid(), name: v.name.trim(), username: un, role: v.role, active: true }; setPw(u, v.pw, true); db.users.push(u);
      Store.log('مستخدم جديد', u.name + ' (' + u.role + ')'); Store.save(); App.render(); UI.toast('تم إنشاء الحساب');
    }
  });
  Actions.userPw = el => {
    const u = Store.db.users.find(x => x.id === el.dataset.id); if (!u) return;
    UI.modal({ title: 'إعادة تعيين كلمة مرور ' + esc(u.name), body: UI.field('كلمة مرور مؤقتة', 'pw', { required: 1, value: tmpPw() }) + '<small style="color:var(--mu)">سلّمها للمستخدم؛ سيُجبر على تغييرها عند الدخول.</small>', onSubmit: v => { const p = policy(v.pw, u); if (p) { UI.toast(p, 'err'); return false; } setPw(u, v.pw, true); Store.log('إعادة تعيين كلمة مرور', u.name); Store.save(); App.render(); } });
  };
  Actions.userOff = el => {
    const db = Store.db, u = db.users.find(x => x.id === el.dataset.id); if (!u) return;
    if (u.active !== false && (u.id === db.session.userId || (u.role === 'manager' && !U_OK(db, u.id)))) return UI.toast('لا يمكن تعطيل المستخدم الحالي أو آخر مدير', 'err');
    u.active = u.active === false; Store.log(u.active ? 'تفعيل مستخدم' : 'تعطيل مستخدم', u.name); Store.save(); App.render();
  };
  Actions.userDel = el => {
    const db = Store.db, u = db.users.find(x => x.id === el.dataset.id); if (!u) return;
    if (u.id === db.session.userId || (u.role === 'manager' && !U_OK(db, u.id))) return UI.toast('لا يمكن حذف المستخدم الحالي أو آخر مدير', 'err');
    UI.confirm('حذف المستخدم ' + esc(u.name) + '؟', () => { db.users = db.users.filter(x => x.id !== u.id); Store.log('حذف مستخدم', u.name); Store.save(); App.render(); });
  };
  Actions.userPerm = el => {
    const db = Store.db, u = db.users.find(x => x.id === el.dataset.id); if (!u) return;
    UI.modal({ title: 'صلاحيات ' + esc(u.name), body: UI.field('الدور', 'role', { options: Object.entries(ROLES).map(([k, r]) => [k, r.label]), value: u.role }) + GRANTABLE.map(p => UI.field(PERMS[p], p, { options: [['0', 'لا'], ['1', 'نعم']], value: (u.perms || []).includes(p) ? '1' : '0' })).join(''),
      onSubmit: v => { if (u.role === 'manager' && v.role !== 'manager' && !U_OK(db, u.id)) { UI.toast('لا يمكن تغيير دور آخر مدير', 'err'); return false; } u.role = v.role; u.perms = GRANTABLE.filter(p => v[p] === '1'); Store.log('تعديل صلاحيات', u.name); Store.save(); App.render(); } });
  };

  if (apiMode) {
    const go = () => { location.hash = '#/' + Ext.visibleTabs()[0][0]; };
    const call = async (m, p) => { const r = await NET(m, token, p); if (r.error) { UI.toast(r.error, 'err'); if (/انتهت/.test(r.error)) { drop(); } } else if (r.snapshot) Store.db = fill(r.snapshot); App.render(); return r; };
    Actions.authLogin = async () => {
      const r = await NET('login', null, { username: ($('#auUser').value || '').trim(), password: $('#auPw').value || '' });
      if (r.error) return UI.toast(r.error, 'err');
      token = r.token; try { sessionStorage.setItem('olivia_tok', token); } catch (e) { }
      adopt(r); if (!r.mustChange) go(); App.render();
    };
    Actions.authChange = async () => {
      const o = $('#auOld').value, n = $('#auNew').value, n2 = $('#auNew2').value;
      if (n !== n2) return UI.toast('تأكيد كلمة المرور غير مطابق', 'err');
      const p = policy(n, cur()); if (p) return UI.toast(p, 'err');
      const r = await NET('changePassword', token, { old: o, next: n });
      if (r.error) return UI.toast(r.error, 'err');
      adopt({ snapshot: r.snapshot, mustChange: false }); UI.toast('تم تغيير كلمة المرور'); go(); App.render();
    };
    const out = async () => { try { await NET('logout', token); } catch (e) { } drop(); App.render(); };
    Actions.authLogout = out;
    Actions.logout = () => UI.confirm('هل تريد تسجيل الخروج؟', out);
    Actions.userSwitch = Actions.logout;
    Actions.userAdd = () => UI.modal({
      title: 'مستخدم جديد', body: UI.field('الاسم', 'name', { required: 1 }) + UI.field('اسم المستخدم (إنجليزي)', 'username', { required: 1 }) + UI.field('الدور', 'role', { options: Object.entries(ROLES).map(([k, r]) => [k, r.label]), value: 'employee' }) + UI.field('كلمة مرور مؤقتة (8+ أحرف وأرقام)', 'pw', { required: 1, value: tmpPw() }) + '<small style="color:var(--mu)">سيُطلب من المستخدم تغييرها عند أول دخول.</small>',
      onSubmit: v => { const p = policy(v.pw, { username: v.username }); if (p) { UI.toast(p, 'err'); return false; } call('users.add', { name: v.name, username: v.username, role: v.role, pw: v.pw }).then(r => r.ok && UI.toast('تم إنشاء الحساب')); }
    });
    Actions.userPw = el => {
      const u = Store.db.users.find(x => x.id === el.dataset.id); if (!u) return;
      UI.modal({ title: 'إعادة تعيين كلمة مرور ' + esc(u.name), body: UI.field('كلمة مرور مؤقتة', 'pw', { required: 1, value: tmpPw() }), onSubmit: v => { const p = policy(v.pw, u); if (p) { UI.toast(p, 'err'); return false; } call('users.reset', { id: u.id, pw: v.pw }); } });
    };
    Actions.userOff = el => { call('users.toggle', { id: el.dataset.id }); };
    Actions.userDel = el => { const u = Store.db.users.find(x => x.id === el.dataset.id); if (u) UI.confirm('حذف المستخدم ' + esc(u.name) + '؟', () => call('users.delete', { id: u.id })); };
    Actions.userPerm = el => {
      const u = Store.db.users.find(x => x.id === el.dataset.id); if (!u) return;
      UI.modal({ title: 'صلاحيات ' + esc(u.name), body: UI.field('الدور', 'role', { options: Object.entries(ROLES).map(([k, r]) => [k, r.label]), value: u.role }) + GRANTABLE.map(p => UI.field(PERMS[p], p, { options: [['0', 'لا'], ['1', 'نعم']], value: (u.perms || []).includes(p) ? '1' : '0' })).join(''),
        onSubmit: v => { call('users.perms', { id: u.id, role: v.role, perms: GRANTABLE.filter(p => v[p] === '1') }); } });
    };
  }

  wrapAll();
  return { hashPw, check, setPw, can, gate, policy, PERMS, ROLE_PERMS, cur, wrapAll, migrate, usersPage, apiMode, call };
})();
