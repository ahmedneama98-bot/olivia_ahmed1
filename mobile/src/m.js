/* Olivia Mobile shell: reuses Store / D / Cat / Supa from the desktop js modules; only the presentation is mobile-specific. */
(function () {
  Store.load();
  const app = document.getElementById('m-app');
  /* Desktop sale functions (Actions.posAdd/posQty/posDel/posSell -> completeSale) are reused as-is; only their UI hooks are redirected to the mobile shell. */
  App.render = () => { };
  UI.toast = m => toast(m);
  const S = { q: '', f: 'all', sale: null, scan: false };
  const TABS = [['home', '🏠', 'الرئيسية'], ['sales', '🧾', 'المبيعات'], ['inventory', '📦', 'المخزن'], ['drugs', '💊', 'الأدوية'], ['more', '☰', 'المزيد']];
  const MENU = [['pos', '➕', 'فاتورة بيع'], ['purchases', '🛒', 'المشتريات والدفعات'], ['suppliers', '🏭', 'الموردين'], ['patients', '👥', 'المراجعين'], ['reports', '📊', 'التقارير'], ['smart', '✨', 'الخدمات الذكية'], ['employees', '🧑‍⚕️', 'الموظفين'], ['audit', '🛡', 'سجل العمليات'], ['sync', '☁', 'المزامنة والإعدادات']];
  const TITLES = Object.fromEntries(TABS.concat(MENU).map(x => [x[0], x[2]]));
  const route = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/')[0];
  const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; app.appendChild(t); setTimeout(() => t.remove(), 2600); };
  const pill = s => ({ ok: ['p-ok', 'متوفر'], low: ['p-low', 'منخفض'], near: ['p-near', 'قريب الانتهاء'], expired: ['p-exp', 'منتهي'], out: ['p-out', 'نافد'] }[s]);
  const pl = s => { const p = pill(s); return `<span class="pill ${p[0]}">${p[1]}</span>`; };
  const empty = t => `<div class="empty">${t || 'لا توجد بيانات'}</div>`;
  const spark = (vals, col) => { const m = Math.max(1, ...vals), w = 100 / Math.max(1, vals.length - 1); return `<svg viewBox="0 0 100 22" preserveAspectRatio="none"><polyline fill="none" stroke="${col}" stroke-width="2" points="${vals.map((v, i) => (i * w).toFixed(1) + ',' + (20 - v / m * 18).toFixed(1)).join(' ')}"/></svg>`; };
  const last7 = fn => [6, 5, 4, 3, 2, 1, 0].map(o => fn(dstr(-o)));
  const dayTotal = d => D.sales(x => x === d).reduce((a, s) => a + s.total, 0);

  const alerts = () => { const out = { expired: [], near: [], low: [], out: [] }; Store.db.meds.forEach(m => { const s = D.medState(m); if (out[s]) out[s].push(m); }); return out; };

  const V = {};
  V.home = () => {
    const db = Store.db, main = Store.box('main'), td = D.profit(D.period('today')), al = alerts(), nal = al.expired.length + al.near.length + al.low.length + al.out.length;
    const h = new Date().getHours();
    return `<div class="banner"><h2>${h < 12 ? 'صباح الخير' : 'مساء الخير'} 👋</h2><p>ملخص صيدليتك اليوم — ${dstr()}</p><p style="margin-top:10px"><a class="btn" href="#/pos">➕ فاتورة بيع جديدة</a></p></div>
    <div class="kpis">
      <div class="kpi k1"><small>الرصيد في الخزينة</small><b>${cur(main ? main.balance : 0)}</b>${spark(last7(dayTotal), '#0f9d8a')}</div>
      <div class="kpi k2"><small>مبيعات اليوم</small><b>${cur(td.revenue)}</b>${spark(last7(dayTotal), '#3b82f6')}</div>
      <div class="kpi k3"><small>عدد فواتير اليوم</small><b>${int(td.count)}</b>${spark(last7(d => D.sales(x => x === d).length), '#f5a524')}</div>
      <div class="kpi k4"><small>تنبيهات المخزن</small><b>${int(nal)}</b>${spark([al.expired.length, al.near.length, al.low.length, al.out.length], '#e5484d')}</div>
    </div>
    <div class="card"><h3>⚠ تنبيهات مهمة</h3>
      <div class="row"><div class="g"><b>منتهية الصلاحية</b></div><div class="e">${al.expired.length}</div><a href="#/inventory?f=expired" class="btn sec" data-f="expired">عرض</a></div>
      <div class="row"><div class="g"><b>قريبة الانتهاء</b></div><div class="e">${al.near.length}</div><a href="#/inventory?f=near" class="btn sec" data-f="near">عرض</a></div>
      <div class="row"><div class="g"><b>نقص في المخزون</b></div><div class="e">${al.low.length + al.out.length}</div><a href="#/inventory?f=low" class="btn sec" data-f="low">عرض</a></div></div>
    <div class="card"><h3>آخر الفواتير</h3>${db.sales.slice(0, 4).map(saleRow).join('') || empty()}</div>`;
  };

  const saleRow = s => `<div class="row" data-sale="${esc(s.id)}"><div class="g"><b>فاتورة #${esc(s.no)}${s.returned ? ' (مرتجع)' : ''}</b><small>${esc(s.date)} ${esc(s.time || '')} · ${s.type === 'credit' ? 'آجل' : 'نقدي'}</small></div><div class="e">${cur(s.total)}</div></div>`;
  V.sales = () => {
    const q = S.q.trim(), list = Store.db.sales.filter(s => !q || String(s.no).includes(q) || (s.customer || '').includes(q) || s.date.includes(q)).slice(0, 80);
    return `<div class="search"><input id="q" placeholder="بحث برقم الفاتورة أو التاريخ" value="${esc(S.q)}"></div>${list.length ? `<div class="card">${list.map(saleRow).join('')}</div>` : empty('لا توجد فواتير')}`;
  };

  const FILT = [['all', 'الكل'], ['low', 'منخفض'], ['near', 'قريب الانتهاء'], ['expired', 'منتهي'], ['out', 'نافد']];
  const chips = () => `<div class="chips">${FILT.map(f => `<button class="chip ${S.f === f[0] ? 'on' : ''}" data-f="${f[0]}">${f[1]}</button>`).join('')}</div>`;
  V.inventory = () => {
    const q = S.q.trim().toLowerCase(), list = Store.db.meds.filter(m => (S.f === 'all' || D.medState(m) === S.f) && (!q || m.name.toLowerCase().includes(q) || (m.barcode || '') === q));
    return `<div class="search"><input id="q" placeholder="بحث في المخزن" value="${esc(S.q)}"></div>${chips()}${list.length ? `<div class="card">${list.slice(0, 120).map(m => `<div class="row"><div class="g"><b>${esc(m.name)}</b><small>الكمية ${int(m.qty)} · ينتهي ${esc(m.expiry)}</small></div>${pl(D.medState(m))}</div>`).join('')}</div>` : empty('لا توجد أصناف')}`;
  };

  V.drugs = () => {
    const q = S.q.trim(); let rows = [];
    if (q.length >= 2) { const lq = q.toLowerCase(); rows = Store.db.meds.filter(m => m.name.toLowerCase().includes(lq) || m.barcode === q).slice(0, 15).map(m => ({ n: m.name, ing: m.ingredient, p: m.price, bc: m.barcode, st: m.qty + ' في المخزن' })); if (window.Cat) rows = rows.concat(Cat.search(q).slice(0, 40).map(c => ({ n: c.brand, ing: c.ingredient, p: c.refPrice, bc: c.barcode, st: [c.form, c.strength].filter(Boolean).join(' ') }))); }
    return `<div class="search"><input id="q" placeholder="ابحث بالاسم أو الباركود أو المادة الفعالة" value="${esc(S.q)}"><button class="btn" id="scan">📷</button></div>${q.length < 2 ? empty(`اكتب حرفين على الأقل للبحث في دليل الأدوية (${int(Store.db.meds.length + (window.Cat ? Cat.all().length : 0))} صنف)`) : rows.length ? `<div class="card">${rows.map(r => `<div class="row"><div class="g"><b>${esc(r.n)}</b><small>${esc(r.ing || 'بدون مادة فعالة مسجلة')} · ${esc(r.st)}</small></div><div class="e">${r.p ? cur(r.p) : ''}</div></div>`).join('')}</div>` : empty('لا توجد نتائج')}`;
  };

  V.pos = () => {
    const p = Store.db.pos, q = S.q.trim().toLowerCase(), t = p.cart.reduce((a, c) => a + c.qty * c.price, 0);
    const res = q.length >= 2 ? Store.db.meds.filter(m => D.medState(m) !== 'expired' && m.qty > 0 && (m.name.toLowerCase().includes(q) || m.barcode === S.q.trim())).slice(0, 12) : [];
    return `${Shift.current() ? '' : '<div class="warn">لا توجد وردية مفتوحة — افتح وردية من النظام (سطح المكتب) قبل البيع.</div>'}
    <div class="search"><input id="q" placeholder="ابحث عن صنف أو امسح الباركود" value="${esc(S.q)}"><button class="btn" id="scan">📷</button></div>
    ${res.length ? `<div class="card">${res.map(m => `<div class="row"><div class="g"><b>${esc(m.name)}</b><small>متوفر ${m.qty}</small></div><div class="e">${fmt(m.price)}</div><button class="btn sec" data-padd="${esc(m.id)}">＋</button></div>`).join('')}</div>` : ''}
    <div class="card"><h3>السلة${p.cart.length ? ' (' + p.cart.length + ')' : ''}</h3>${p.cart.map(c => `<div class="row"><div class="g"><b>${esc(c.name)}</b><small>${fmt(c.price)} × ${c.qty}</small></div><button class="btn sec" data-pq="${esc(c.id)}" data-d="-1">−</button><b>${c.qty}</b><button class="btn sec" data-pq="${esc(c.id)}" data-d="1">＋</button><button class="btn sec" data-pdel="${esc(c.id)}">🗑</button></div>`).join('') || empty('السلة فارغة')}
    ${p.cart.length ? `<dl><div><dt>الإجمالي</dt><dd>${cur(t)}</dd></div></dl><p><button class="btn" id="psell" style="width:100%">بيع نقدي</button></p>` : ''}</div>`;
  };
  function sellConfirm() {
    const p = Store.db.pos; if (!p.cart.length) return;
    if (!(window.Link && Link.linked()) && !Shift.current()) return toast('لا توجد وردية مفتوحة — افتح وردية من النظام أولاً');
    const w = Ix.check(), tot = p.cart.reduce((a, c) => a + c.qty * c.price, 0);
    const d = document.createElement('div'); d.className = 'sheet';
    d.innerHTML = `<div><h3>تأكيد البيع النقدي</h3>${w.length ? Ix.html(w) : ''}<dl><div><dt>عدد الأصناف</dt><dd>${p.cart.length}</dd></div><div><dt>الإجمالي</dt><dd>${cur(tot)}</dd></div></dl><p><button class="btn" id="ok">${w.length ? 'متابعة رغم التحذير' : 'تأكيد البيع'}</button> <button class="btn sec" id="no">إلغاء</button></p></div>`;
    d.onclick = e => {
      if (e.target === d || e.target.id === 'no') d.remove();
      if (e.target.id === 'ok') {
        d.remove(); App.draft.ack = Ix.sig(w); const n = Store.db.sales.length;
        if (window.Link && Link.linked()) { Link.queueSale(p.cart.map(c => ({ id: c.id, qty: c.qty }))); p.cart = []; Store.save(); App.draft.ack = ''; toast(navigator.onLine ? 'تم إرسال الفاتورة للنظام' : 'حُفظت الفاتورة وستُرسل عند عودة الاتصال'); location.hash = '#/sales'; render(); return; }
        Actions.posSell({ dataset: { kind: 'cash' } }); App.draft.ack = '';
        if (Store.db.sales.length === n) toast('لم تتم العملية'); else { toast('تم البيع — فاتورة #' + Store.db.sales[0].no); location.hash = '#/sales'; render(); }
      }
    };
    app.appendChild(d);
  }

  V.more = () => `<div class="menu">${MENU.map(m => `<a href="#/${m[0]}"><i>${m[1]}</i>${m[2]}</a>`).join('')}</div><p class="empty">Olivia Mobile · البيانات من نفس قاعدة النظام</p>`;
  V.purchases = () => `<div class="card">${Store.db.purchases.map(p => `<div class="row"><div class="g"><b>فاتورة #${esc(p.no)} — ${esc(D.supName(p.supplierId))}</b><small>${esc(p.date)} · مدفوع ${fmt(p.paid)}</small></div><div class="e">${cur(p.total)}<br><small style="color:var(--red)">متبقي ${fmt(D.remaining(p))}</small></div></div>`).join('') || empty()}</div>`;
  V.suppliers = () => `<div class="card">${Store.db.suppliers.map(s => { const t = D.supStats(s.id); return `<div class="row"><div class="g"><b>${esc(s.name)}</b><small>${t.count} فاتورة · ${esc(s.phone || '')}</small></div><div class="e">${cur(t.rem)}</div></div>`; }).join('') || empty()}</div>`;
  V.patients = () => `<div class="card">${Store.db.patients.map(p => `<div class="row"><div class="g"><b>${esc(p.name)}</b><small>${esc(p.phone || '')} ${esc(p.notes || '')}</small></div></div>`).join('') || empty()}</div>`;
  V.reports = () => ['today', 'week', 'month', 'year'].map((k, i) => { const p = D.profit(D.period(k)); return `<div class="card"><h3>${['اليوم', 'آخر 7 أيام', 'هذا الشهر', 'هذه السنة'][i]}</h3><dl><div><dt>المبيعات</dt><dd>${cur(p.revenue)}</dd></div><div><dt>عدد الفواتير</dt><dd>${int(p.count)}</dd></div><div><dt>الربح الإجمالي</dt><dd>${cur(p.gross)}</dd></div><div><dt>المصروفات</dt><dd>${cur(p.exp)}</dd></div><div><dt>صافي الربح</dt><dd>${cur(p.net)}</dd></div></dl></div>`; }).join('');
  V.smart = () => {
    const f = D.period('month'), use = {}; D.sales(f).forEach(s => s.items.forEach(i => use[i.id] = (use[i.id] || 0) + i.qty));
    const rows = Store.db.meds.filter(m => use[m.id] && m.qty > 0).map(m => ({ m, days: Math.floor(m.qty / (use[m.id] / 30)) })).filter(x => x.days <= 14).sort((a, b) => a.days - b.days).slice(0, 40);
    return `<div class="warn">توقع النقص يعتمد على معدل بيع آخر 30 يوماً (أصناف ستنفد خلال 14 يوماً).</div><div class="card">${rows.map(x => `<div class="row"><div class="g"><b>${esc(x.m.name)}</b><small>الكمية ${x.m.qty}</small></div><div class="e">${x.days} يوم</div></div>`).join('') || empty('لا توجد أصناف مهددة بالنقص')}</div>`;
  };
  V.employees = () => `<div class="card">${Store.db.employees.map(e => `<div class="row"><div class="g"><b>${esc(e.name)}</b><small>${esc(e.role || 'موظف')}</small></div><span class="pill ${e.active ? 'p-ok' : 'p-out'}">${e.active ? 'نشط' : 'موقوف'}</span></div>`).join('') || empty()}</div>`;
  V.audit = () => `<div class="card">${Store.db.log.slice(0, 100).map(l => `<div class="row"><div class="g"><b>${esc(l.op)}</b><small>${esc(l.details || '')}</small></div><div class="e"><small>${esc(l.date)}<br>${esc(l.emp || '')}</small></div></div>`).join('') || empty()}</div>`;
  V.sync = () => { const c = Store.db.settings.supa || {}; return (window.Link ? Link.ui(esc) : '') + `<div class="card"><h3>☁ الربط مع Supabase</h3><label class="field"><span>Project URL</span><input id="su" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></label><label class="field"><span>anon key</span><input id="sk" value="${esc(c.key || '')}"></label><label><input type="checkbox" id="son" ${c.on ? 'checked' : ''}> تفعيل</label><p><button class="btn" id="ssave">حفظ</button> <button class="btn sec" id="spull">⬇ سحب</button> <button class="btn sec" id="spush">⬆ رفع</button></p><small>${c.lastPull ? 'آخر سحب: ' + esc(c.lastPull.slice(0, 16).replace('T', ' ')) : 'لم يتم السحب بعد'}</small></div>`; };

  function render() {
    const r = V[route()] ? route() : 'home', tab = TABS.some(t => t[0] === r) ? r : 'more';
    app.innerHTML = `<div class="m-top"><h1>${TITLES[r] || 'Olivia'}</h1><button class="ib" id="scan2" title="مسح باركود">📷</button></div><div class="m-main" id="mm">${V[r]()}</div><nav class="m-tabs">${TABS.map(t => `<a href="#/${t[0]}" class="${t[0] === tab ? 'on' : ''}"><i>${t[1]}</i>${t[2]}</a>`).join('')}</nav>`;
    const q = document.getElementById('q'); if (q) q.oninput = () => { S.q = q.value; clearTimeout(S.t); S.t = setTimeout(() => { const pos = q.selectionStart; soft(); const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 200); };
    bind();
  }
  function soft() { const mm = document.getElementById('mm'), r = route(); if (mm && V[r]) { mm.innerHTML = V[r](); bind(); const q = document.getElementById('q'); if (q) q.oninput = () => { S.q = q.value; clearTimeout(S.t); S.t = setTimeout(() => { const p = q.selectionStart; soft(); const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 200); }; } }
  function bind() {
    app.querySelectorAll('[data-f]').forEach(b => b.onclick = e => { S.f = b.dataset.f; if (b.tagName === 'A') { e.preventDefault(); location.hash = '#/inventory'; } else soft(); });
    app.querySelectorAll('[data-sale]').forEach(b => b.onclick = () => saleSheet(b.dataset.sale));
    app.querySelectorAll('[data-padd]').forEach(b => b.onclick = () => { Actions.posAdd({ dataset: { id: b.dataset.padd } }); S.q = ''; render(); });
    app.querySelectorAll('[data-pq]').forEach(b => b.onclick = () => { Actions.posQty({ dataset: { id: b.dataset.pq, d: b.dataset.d } }); render(); });
    app.querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => { Actions.posDel({ dataset: { id: b.dataset.pdel } }); render(); });
    const ps = document.getElementById('psell'); if (ps) ps.onclick = sellConfirm;
    ['scan', 'scan2'].forEach(id => { const b = document.getElementById(id); if (b) b.onclick = scan; });
    const g = id => document.getElementById(id);
    if (window.Link) Link.bind(g, toast, render);
    if (g('ssave')) g('ssave').onclick = () => { const c = Store.db.settings.supa = Store.db.settings.supa || {}; c.url = g('su').value.trim(); c.key = g('sk').value.trim(); c.on = g('son').checked; Store.save(); toast('تم الحفظ'); };
    if (g('spull')) g('spull').onclick = async () => { try { const r = await Supa.pull(); toast(`تم السحب: ${r.added} جديد، ${r.updated} محدّث`); render(); } catch (e) { toast('فشل: ' + e.message); } };
    if (g('spush')) g('spush').onclick = async () => { try { toast('تم رفع ' + await Supa.push() + ' سجل'); } catch (e) { toast('فشل: ' + e.message); } };
  }
  function saleSheet(id) {
    const s = Store.db.sales.find(x => x.id === id); if (!s) return;
    const d = document.createElement('div'); d.className = 'sheet'; d.innerHTML = `<div><h3>فاتورة #${esc(s.no)}</h3><dl><div><dt>التاريخ</dt><dd>${esc(s.date)} ${esc(s.time || '')}</dd></div><div><dt>النوع</dt><dd>${s.type === 'credit' ? 'آجل' : 'نقدي'}</dd></div><div><dt>الخصم</dt><dd>${fmt(s.discount)}</dd></div><div><dt>الإجمالي</dt><dd>${cur(s.total)}</dd></div></dl>${s.items.map(i => `<div class="row"><div class="g"><b>${esc(i.name)}</b><small>${i.qty} × ${fmt(i.price)}</small></div><div class="e">${fmt(i.qty * i.price)}</div></div>`).join('')}<p><button class="btn" id="cl">إغلاق</button></p></div>`;
    d.onclick = e => { if (e.target === d || e.target.id === 'cl') d.remove(); }; app.appendChild(d);
  }
  function found(code) {
    const c = String(code).trim(); if (!c) return;
    const m = Store.db.meds.find(x => x.barcode === c), k = !m && window.Cat && Cat.search(c)[0];
    if (route() === 'pos') { if (!m) return toast('لم يتم العثور على الصنف'); Actions.posAdd({ dataset: { id: m.id } }); S.q = ''; return render(); }
    S.q = c; location.hash = '#/drugs'; render(); toast(m ? m.name + ' — ' + m.qty + ' في المخزن' : k ? k.brand : 'لم يتم العثور على الصنف');
  }
  async function scan() {
    const d = document.createElement('div'); d.className = 'scan'; d.innerHTML = '<video autoplay playsinline muted></video><div class="bar"><input id="mc" inputmode="numeric" placeholder="أو أدخل الباركود يدوياً"><button class="btn" id="mo">بحث</button><button class="btn sec" id="mx">إغلاق</button></div>'; app.appendChild(d);
    let stream, alive = true; const stop = () => { alive = false; if (stream) stream.getTracks().forEach(t => t.stop()); d.remove(); };
    d.querySelector('#mx').onclick = stop; d.querySelector('#mo').onclick = () => { const v = d.querySelector('#mc').value; stop(); found(v); };
    const cap = window.Capacitor, mlk = cap && cap.Plugins && cap.Plugins.BarcodeScanner;
    if (mlk) { try { stop(); const r = await mlk.scan(); if (r && r.barcodes && r.barcodes[0]) found(r.barcodes[0].rawValue); } catch (e) { toast('تعذر المسح'); } return; }
    if (!window.BarcodeDetector || !navigator.mediaDevices) { toast('المسح بالكاميرا غير مدعوم هنا — أدخل الباركود يدوياً'); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = d.querySelector('video'); v.srcObject = stream;
      const det = new BarcodeDetector(); (async function loop() { if (!alive) return; try { const b = await det.detect(v); if (b[0]) { stop(); return found(b[0].rawValue); } } catch (e) { } setTimeout(loop, 300); })();
    } catch (e) { toast('لا يمكن الوصول للكاميرا — أدخل الباركود يدوياً'); }
  }
  window.addEventListener('hashchange', render); render();
})();
