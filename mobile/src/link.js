/* Link: connects the mobile app to the OLIVIA desktop service over the LAN (HTTP, port 8787).
   Same accounts/permissions (token session), per-user filtered snapshots, sales queued offline and synced idempotently (sale id = dedupe key).
   Only the token is stored (never the password). Without a link the app keeps working exactly as before on its local data. */
(() => {
  const K = 'olivia_link';
  const load = () => { try { return Object.assign({ url: '', user: '', token: '', queue: [], rejected: [], lastSync: '', perms: [] }, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) { return { url: '', user: '', token: '', queue: [], rejected: [], lastSync: '', perms: [] }; } };
  let st = load(), busy = false, timer = null;
  const save = () => localStorage.setItem(K, JSON.stringify(st));
  const norm = u => { u = String(u || '').trim().replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u; return u; };

  async function call(method, payload, token) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(st.url + '/api/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token === undefined ? st.token : token, payload: payload || {} }), signal: c.signal });
      if (r.status === 429) return { error: 'محاولات كثيرة، انتظر قليلاً', net: false };
      return await r.json();
    } catch (e) { return { error: 'تعذر الاتصال بالنظام', net: true }; } finally { clearTimeout(t); }
  }
  function applySnap(r) {
    if (!r || !r.snapshot) return false;
    st.perms = (r.snapshot.session && r.snapshot.session.perms) || []; save();
    const keepSupa = Store.db && Store.db.settings && Store.db.settings.supa;
    Store.db = r.snapshot; if (keepSupa) { Store.db.settings = Store.db.settings || {}; Store.db.settings.supa = keepSupa; }
    Store.save(); return true;
  }
  const Link = {
    linked: () => !!st.token, state: () => st, pending: () => st.queue.length, can: p => !st.token || st.perms.includes(p),
    async login(url, username, password, newPass) {
      const u = norm(url); if (!u) return { error: 'أدخل عنوان النظام' };
      if (!localStorage.getItem('olivia_db_v3_prelink') && localStorage.getItem('olivia_db_v3')) localStorage.setItem('olivia_db_v3_prelink', localStorage.getItem('olivia_db_v3'));
      st.url = u; let r = await call('login', { username, password }, '');
      if (r.error) return r;
      if (r.mustChange) {
        if (!newPass) return { mustChange: true };
        const c = await call('changePassword', { old: password, next: newPass }, r.token); if (c.error) return c;
        r = await call('login', { username, password: newPass }, ''); if (r.error) return r;
      }
      st.token = r.token; st.user = username; save(); applySnap(r); Link.start(); return { ok: true };
    },
    async logout() { if (st.token) call('logout'); st.token = ''; st.perms = []; save(); clearInterval(timer); },
    async pull() { if (!st.token || st.queue.length) return { skipped: true }; const r = await call('get'); if (r.error) { if (!r.net) { st.token = ''; save(); } return r; } applySnap(r); st.lastSync = new Date().toISOString(); save(); return { ok: true }; },
    queueSale(items, opts = {}) {
      const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      st.queue.push({ id, items: items.map(i => ({ id: i.id, qty: i.qty })), discount: opts.discount || 0, type: opts.type === 'credit' ? 'credit' : 'cash', at: new Date().toISOString() }); save();
      items.forEach(i => { const m = Store.db.meds.find(x => x.id === i.id); if (m) m.qty = Math.max(0, (m.qty || 0) - i.qty); }); Store.save();
      Link.sync(); return id;
    },
    async sync() {
      if (!st.token || busy) return { skipped: true }; busy = true;
      try {
        if (st.queue.length) {
          const batch = st.queue.slice(0, 50), r = await call('sales.sync', { sales: batch });
          if (r.error) { if (!r.net && /الجلسة/.test(r.error)) { st.token = ''; save(); } return r; }
          (r.results || []).forEach(x => {
            const i = st.queue.findIndex(q => q.id === x.id); if (i < 0) return;
            if (x.status === 'rejected') st.rejected.push({ id: x.id, reason: x.reason, at: new Date().toISOString(), items: st.queue[i].items });
            st.queue.splice(i, 1);
          });
          st.rejected = st.rejected.slice(-50); save();
          if (r.snapshot && !st.queue.length) applySnap(r);
        } else await Link.pull();
        st.lastSync = new Date().toISOString(); save(); return { ok: true };
      } finally { busy = false; if (window.Link && Link.onchange) Link.onchange(); }
    },
    clearRejected() { st.rejected = []; save(); },
    start() { clearInterval(timer); if (st.token) timer = setInterval(() => Link.sync(), 20000); },
    async ai(message, chatId) { return call('ai.chat', { message, chatId }); }
  };
    Link.ui = esc => {
      const L = st, lk = !!st.token;
      return `<div class="card"><h3>📱 الربط بنظام الصيدلية (الشبكة المحلية)</h3>` + (lk
        ? `<p>متصل كـ <b>${esc(L.user)}</b> — ${esc(L.url)}</p><p>فواتير بانتظار الإرسال: <b>${L.queue.length}</b>${L.lastSync ? ' · آخر مزامنة ' + esc(L.lastSync.slice(0, 16).replace('T', ' ')) : ''}</p>` +
          (L.rejected.length ? `<div class="empty">مرفوضة من النظام:${L.rejected.map(r => '<br>' + esc(r.reason)).join('')}<br><button class="btn sec" id="lclr">إخفاء</button></div>` : '') +
          `<p><button class="btn" id="lsync">مزامنة الآن</button> <button class="btn sec" id="lout">فصل الربط</button></p>`
        : `<label class="field"><span>عنوان النظام (يظهر في برنامج سطح المكتب ← الإشعارات)</span><input id="lurl" dir="ltr" value="${esc(L.url)}" placeholder="http://192.168.1.10:8787"></label><label class="field"><span>اسم المستخدم</span><input id="lusr" dir="ltr" value="${esc(L.user)}"></label><label class="field"><span>كلمة المرور</span><input id="lpw" type="password"></label><label class="field" id="lnpw" style="display:none"><span>كلمة مرور جديدة (مطلوبة عند أول دخول)</span><input id="lnp" type="password"></label><p><button class="btn" id="llogin">ربط</button></p><small>يجب تفعيل الوصول عبر الشبكة من برنامج سطح المكتب. بياناتك المحلية تُنسخ احتياطياً قبل الربط.</small>`) + `</div>`;
    };
    Link.bind = (g, toast, render) => {
      if (g('llogin')) g('llogin').onclick = async () => { const r = await Link.login(g('lurl').value, g('lusr').value.trim(), g('lpw').value, g('lnp').value); if (r.mustChange) { g('lnpw').style.display = ''; return toast('أدخل كلمة مرور جديدة ثم اضغط ربط'); } if (r.error) return toast(r.error); toast('تم الربط'); render(); };
      if (g('lsync')) g('lsync').onclick = async () => { const r = await Link.sync(); toast(r && r.error ? r.error : 'تمت المزامنة'); render(); };
      if (g('lout')) g('lout').onclick = async () => { await Link.logout(); render(); };
      if (g('lclr')) g('lclr').onclick = () => { Link.clearRejected(); render(); };
    };
  window.addEventListener('online', () => Link.sync());
  window.Link = Link; Link.start();
})();
