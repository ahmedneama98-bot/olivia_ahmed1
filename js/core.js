/* Olivia - core: store, ui helpers, router */
const DAY = 864e5;
const dstr = (off = 0) => { const d = new Date(Date.now() + off * DAY); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const tstr = () => { const d = new Date(); let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + ap; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = n => Number(n || 0).toLocaleString('en-US');
const cur = n => `<bdi>${fmt(n)} د.ع</bdi>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const $ = (s, r = document) => r.querySelector(s);

/* ---------- seed ---------- */
function seed() {
  const names = ['Panadol 500mg', 'Augmentin 1g', 'Brufen 400mg', 'Cataflam 50mg', 'Voltaren Gel', 'Amoxil 500mg', 'Ventolin Inhaler', 'Concor 5mg', 'Glucophage 850mg', 'Lipitor 20mg',
    'Nexium 40mg', 'Zyrtec 10mg', 'Flagyl 500mg', 'Cipro 500mg', 'Lantus Pen', 'Novomix 30', 'Aspirin 100mg', 'Omega-3 1000mg', 'Vitamin C 1000mg', 'Calcium D3',
    'Bepanthen Cream', 'Betadine Solution', 'Dettol Antiseptic', 'Otrivin Spray', 'Strepsils Lozenges', 'Cetal Syrup', 'Hibiotic 1g', 'Zithromax 500mg', 'Controloc 40mg', 'Lasix 40mg'];
  const types = ['حبوب', 'حبوب', 'حبوب', 'حبوب', 'كريم', 'حبوب', 'بخاخ', 'حبوب', 'حبوب', 'حبوب', 'حبوب', 'حبوب', 'حبوب', 'حبوب', 'حقن', 'حقن', 'حبوب', 'كبسول', 'حبوب', 'حبوب', 'كريم', 'محلول', 'محلول', 'بخاخ', 'أقراص مص', 'شراب', 'حبوب', 'حبوب', 'حبوب', 'حبوب'];
  const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#6366f1'];
  const ING = ['paracetamol', 'amoxicillin', 'ibuprofen', 'diclofenac', 'diclofenac', 'amoxicillin', 'salbutamol', 'bisoprolol', 'metformin', 'atorvastatin', 'esomeprazole', 'cetirizine', 'metronidazole', 'ciprofloxacin', 'insulin', 'insulin', 'aspirin', 'omega3', 'vitaminc', 'calcium', 'dexpanthenol', 'povidone', 'chloroxylenol', 'xylometazoline', 'amylmetacresol', 'paracetamol', 'amoxicillin', 'azithromycin', 'pantoprazole', 'furosemide'];
  const okQ = [0, 12, 15, 20, 14, 18, 25, 16];
  const meds = [];
  for (let i = 0; i < 54; i++) {
    const b = i % 30, v = i >= 30;
    const price = Math.round((1500 + ((b * 917) % 9000)) / 250) * 250;
    meds.push({
      id: 'm' + (i + 1), name: names[b] + (v ? ' (بديل)' : ''), type: types[b], color: colors[i % 8], ingredient: ING[b],
      barcode: '622' + String(1000000000 + i * 7919).slice(0, 10), qty: i === 0 ? 6 : i <= 7 ? okQ[i] : 1 + ((i * 5) % 9), min: 10,
      price, cost: Math.round(price * 0.78 / 50) * 50,
      expiry: i === 0 ? dstr(-20) : dstr(60 + i * 9),
      location: ['رف A1', 'رف B2', 'ثلاجة', 'رف C3'][i % 4], supplier: 's' + (i % 11 + 1), wasted: false
    });
  }
  // calibrate stock value (930,178.04) and waste value (8,700.00) to the reference screenshot
  const body = meds.slice(1, 53), raw = body.reduce((a, m) => a + m.qty * m.cost, 0), k = (930178.04 - 8700) * 0.96 / raw;
  body.forEach(m => { m.cost = Math.max(50, Math.round(m.cost * k / 50) * 50); m.price = Math.max(m.cost + 250, Math.round(m.cost * 1.28 / 250) * 250); });
  meds[0].cost = 1450; meds[0].price = 1750;
  const last = meds[53], rest = meds.slice(0, 53).reduce((a, m) => a + m.qty * m.cost, 0);
  last.qty = 1; last.cost = Math.round((930178.04 - rest) * 100) / 100; last.price = Math.round(last.cost * 1.2 / 250) * 250;
  [['Adol 500mg', 'paracetamol', 'حبوب'], ['Amoxicillin Teva 500mg', 'amoxicillin', 'كبسول'], ['Advil 400mg', 'ibuprofen', 'حبوب'], ['Allergo 10mg', 'cetirizine', 'حبوب'], ['Nexiam 20mg', 'esomeprazole', 'حبوب'], ['Pantoloc 40mg', 'pantoprazole', 'حبوب']].forEach((o, j) => {
    const price = 2500 + j * 500;
    meds.push({ id: 'm' + (55 + j), name: o[0], type: o[2], color: colors[j], ingredient: o[1], barcode: '622' + String(1000000000 + (60 + j) * 7919).slice(0, 10), qty: 0, min: 10, price, cost: Math.round(price * 0.78 / 50) * 50, expiry: dstr(200 + j * 11), location: 'رف A1', supplier: 's' + (j + 1), wasted: false });
  });  const sup = [['دار السلام', 7], ['mina pharmacy', 60], ['mirna', 5], ['ابن سينا', 9], ['التركيات', 0], ['الماسه', 4], ['تجهيزات الشارقه', 0], ['دكتور ايوب', 187], ['دهب الاسود', 50], ['سما كركوك', 13], ['فرج', 8], ['الشفاء للأدوية', 22], ['النور', 11]];
  const suppliers = sup.map((s, i) => ({ id: 's' + (i + 1), name: s[0], products: s[1], contact: '', phone: '' }));
  const inv = [[1, 1, '87675656', 475456, 0], [2, 4, '12354566', 1584000, 0], [3, 9, '908998', 187902, 187902], [4, 10, '509582', 405377, 0], [5, 6, '0440890', 118010, 118010],
    [6, 8, '132123', 2873914, 2873914], [7, 2, '88888', 336526, 0], [8, 3, '76869', 340000, 0], [9, 9, '45511', 99960, 0], [10, 10, '60231', 8000, 0], [11, 11, '30912', 258500, 0], [12, 1, '90210', 102942, 0], [13, 12, '11876', 0, 0]];
  const purchases = inv.map((r, i) => ({ id: 'p' + r[0], no: r[2], supplierId: 's' + r[1], employee: 'مدير النظام', total: r[3], paid: r[4], date: dstr(-3 - i * 4) }));
  purchases[0].supplierId = 's9'; purchases[11].supplierId = 's1'; purchases[0].no = '87675656';
  return {
    v: 1, meds, suppliers, purchases, expenses: [], sales: [], transfers: [],
    pharmacies: [{ id: 'ph1', name: 'صيدلية الشفاء', phone: '07701234567' }, { id: 'ph2', name: 'صيدلية النور', phone: '07709876543' }, { id: 'ph3', name: 'صيدلية الحياة', phone: '' }],
    boxes: [{ id: 'main', name: 'الخزينة الرئيسية', balance: 2902711.33 }, { id: 'sales', name: 'صندوق المبيعات', balance: -3221559 }],
    cashTx: [],
    patients: [{ id: 'pt1', name: 'COPPER', age: '', phone: '', notes: '', history: [] }, { id: 'pt2', name: 'نهله حلمي', age: 50, phone: '07801112233', notes: 'حساسية من البنسلين', history: [] }],
    employees: [
      { id: 'e1', name: 'احمد', username: 'AHMED', role: '', phone: '', salary: 600000, active: true, joined: '2026-07', paid: '', att: {} },
      { id: 'e2', name: 'مدير النظام', username: 'admin', role: 'المدير العام', phone: '0000000000', salary: 1500000, active: true, joined: '2026-07', paid: '', att: {} }],
    log: [{ id: uid(), op: 'تسجيل دخول', date: dstr(), time: tstr(), emp: 'مدير النظام', details: 'المستخدم: مدير', status: 'مكتمل' }],
    locations: ['رف A1', 'رف B2', 'ثلاجة', 'رف C3'],
    settings: { nearDays: 30, minQty: 10, catalog: 21616 },
    pos: { no: 48, cart: [], mode: 'val', disc: 0, patient: '', fast: false }
  };
}

const Store = {
  key: 'olivia_db_v3', db: null,
  load() { try { this.db = JSON.parse(localStorage.getItem(this.key)); } catch (e) { this.db = null; } if (!this.db || this.db.v !== 1) { this.db = seed(); } if (window.Migrate) Migrate(this.db); this.save(); },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.db)); } catch (e) { } },
  reset() { this.db = seed(); if (window.Migrate) Migrate(this.db); this.save(); },
  log(op, details, status = 'مكتمل') {
    this.db.log.unshift({ id: uid(), op, date: dstr(), time: tstr(), emp: window.Ext ? Ext.userName() : 'مدير النظام', details, status });
    if (this.db.log.length > 1000) this.db.log.length = 1000;
  },
  box(id) { return this.db.boxes.find(b => b.id === id); },
  cash(boxId, type, amount, note) {
    const b = this.box(boxId); if (!b) return;
    b.balance += (type === 'out' ? -amount : amount);
    this.db.cashTx.unshift({ id: uid(), date: dstr(), time: tstr(), box: b.name, boxId, type, amount, note });
  }
};

/* ---------- derived data ---------- */
const D = {
  remaining: p => Math.max(0, p.total - p.paid),
  supStats(id) {
    const ps = Store.db.purchases.filter(p => p.supplierId === id);
    return { count: ps.length, total: ps.reduce((a, p) => a + p.total, 0), rem: ps.reduce((a, p) => a + D.remaining(p), 0) };
  },
  supName: id => (Store.db.suppliers.find(s => s.id === id) || {}).name || '-',
  medState(m) {
    const near = Store.db.settings.nearDays;
    if (m.expiry < dstr()) return 'expired';
    if (m.qty <= 0) return 'out';
    if (m.qty <= (m.min || Store.db.settings.minQty)) return 'low';
    if (m.expiry <= dstr(near)) return 'near';
    return 'ok';
  },
  inv() {
    const db = Store.db, cat = typeof Cat !== 'undefined' ? Cat.unstocked() : (db.settings.catalog || 0), r = { total: db.meds.length + cat, ok: 0, low: 0, out: cat, expired: 0, near: 0, damaged: 0, units: 0, value: 0, waste: 0, expiredQty: 0 };
    db.meds.forEach(m => {
      const s = D.medState(m); if (s !== 'low') r[s]++;
      if (m.qty > 0 && m.qty <= (m.min || db.settings.minQty)) r.low++;
      if (m.wasted) r.damaged++;
      r.units += m.qty; r.value += m.qty * m.cost;
      if (s === 'expired') { r.waste += m.qty * m.cost; r.expiredQty += m.qty; }
      if (s === 'near') r.ok++;
    });
    return r;
  },  period(key) {
    const t = dstr();
    if (key === 'today') return d => d === t;
    if (key === 'week') return d => d >= dstr(-6) && d <= t;
    if (key === 'month') return d => d.slice(0, 7) === t.slice(0, 7);
    if (key === 'year') return d => d.slice(0, 4) === t.slice(0, 4);
    return () => true;
  },
  sales: (f = () => true) => Store.db.sales.filter(s => !s.returned && f(s.date)),
  profit(f = () => true) {
    const ss = D.sales(f);
    const gross = ss.reduce((a, s) => a + s.total - s.cost, 0);
    const exp = Store.db.expenses.filter(e => f(e.date)).reduce((a, e) => a + e.amount, 0);
    return { revenue: ss.reduce((a, s) => a + s.total, 0), gross, exp, net: gross - exp, count: ss.length, items: ss.reduce((a, s) => a + s.items.reduce((x, i) => x + i.qty, 0), 0) };
  }
};

/* ---------- ui helpers ---------- */
const UI = {
  toast(msg, kind = 'ok') { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600); },
  modal(o) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal ${o.wide ? 'wide' : ''}"><h3>${o.title}</h3><div>${o.body || ''}</div><div class="mfoot">${o.noSubmit ? '' : `<button class="btn primary" type="submit">${o.ok || 'حفظ'}</button>`}<button class="btn" type="button" data-close>${o.noSubmit ? 'إغلاق' : 'إلغاء'}</button></div></form>`;
    const close = () => bg.remove();
    bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      if (o.onSubmit && o.onSubmit(Object.fromEntries(new FormData(e.target))) === false) return;
      close();
    });
    document.body.appendChild(bg);
    const f = bg.querySelector('input:not([type=hidden]),select'); if (f) f.focus();
    return bg;
  },
  confirm(msg, cb, ok = 'تأكيد') { UI.modal({ title: 'تأكيد', body: `<p>${msg}</p>`, ok, onSubmit: () => { cb(); } }); },
  field(label, name, o = {}) {
    const v = o.value ?? '', req = o.required ? 'required' : '';
    let inp;
    if (o.options) inp = `<select class="sel" name="${name}" ${req}>${o.options.map(x => { const [val, txt] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(txt)}</option>`; }).join('')}</select>`;
    else if (o.area) inp = `<textarea class="inp" name="${name}" rows="3">${esc(v)}</textarea>`;
    else inp = `<input class="inp" name="${name}" type="${o.type || 'text'}" value="${esc(v)}" ${req} ${o.step ? `step="${o.step}"` : (o.type === 'number' ? 'step="any"' : '')} ${o.min !== undefined ? `min="${o.min}"` : ''} placeholder="${esc(o.ph || '')}">`;
    return `<div class="field"><label>${label}</label>${inp}</div>`;
  },
  stat(ico, cls, label, val, hint = '', extra = '') { return `<div class="card stat ${extra}"><div class="sico ${cls}">${ico}</div><div class="lbl">${label}</div><div class="val">${val}</div>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`; },
  search(key, ph, st) { return `<div class="search"><span>🔍</span><input id="q-${key}" data-model="${key}" value="${esc(st[key] || '')}" placeholder="${ph}"></div>`; },
  empty(ico, msg) { return `<div class="empty"><div class="eico">${ico}</div>${msg}</div>`; },
  table(heads, rows, emptyMsg = 'لا توجد بيانات') {
    if (!rows.length) return `<div class="tw">${UI.empty('📭', emptyMsg)}</div>`;
    return `<div class="tw"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  },
  side(o) {
    return `<aside class="side"><div class="side-head"><div class="ico">${o.icon}</div><div><h3>${o.title}</h3>${o.sub ? `<small>${o.sub}</small>` : ''}</div></div>
      <nav class="side-items">${(o.items || []).map(i => `<a href="#/${o.tab}/${i.id}" class="${i.id === o.cur ? 'active' : ''}"><span class="si">${i.ico}</span>${i.label}</a>`).join('')}</nav>
      ${o.extra || ''}<div class="side-foot">${o.footer || ''}${o.ver ? '<div class="side-ver">Olivia v1.0</div>' : ''}</div></aside>`;
  },
  csv(name, rows) {
    const blob = new Blob(['\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
};

/* ---------- app / router ---------- */
const Pages = {}, Actions = {};
const App = {
  state: {}, draft: {}, key: '',
  tabs: [
    ['dashboard', 'لوحة التحكم', '▦', '#5b5bd6', '#eceeff', '#cfd3ff'], ['pos', 'نقطة البيع', '🧾', '#2563eb', '#e7f0ff', '#bcd5fb'],
    ['inventory', 'المخزن', '🗄', '#0e8f69', '#e3f6ef', '#bde7d6'], ['catalog', 'دليل الأدوية', '💊', '#0e8f69', '#e3f6ef', '#bde7d6'], ['suppliers', 'الموردين', '🏢', '#d97706', '#fff4de', '#f8dca0'],
    ['purchases', 'المشتريات والنفقات', '🛒', '#2563eb', '#e7f0ff', '#bcd5fb'], ['transfers', 'المناقلات', '⇄', '#7c3aed', '#efe8ff', '#d9c8ff'],
    ['cash', 'الصندوق', '💼', '#0f766e', '#e0f5f3', '#b4e3de'], ['patients', 'المراجعين', '👥', '#0e8f69', '#e3f6ef', '#bde7d6'],
    ['reports', 'التقارير', '📊', '#ef4444', '#fdecec', '#f6c4c4'], ['smart', 'الخدمات الذكية', '✦', '#5b5bd6', '#eceeff', '#cfd3ff', true],
    ['help', 'الأسئلة والدعم', '❓', '#0f8f86', '#e0f5f3', '#b4e3de'], ['employees', 'الموظفين', '👤', '#ec4899', '#fde7f2', '#f8c5df'],
    ['log', 'سجل العمليات', '🕘', '#d97706', '#fff4de', '#f8dca0']
  ],
  route() { const h = location.hash.replace(/^#\/?/, '').split('/'); return { tab: Pages[h[0]] ? h[0] : 'dashboard', sub: h[1] || '', arg: h[2] || '' }; },
  header(r) {
    const t = this.tabs.find(x => x[0] === r.tab);
    const alerts = D.inv(); const n = (typeof Alerts!=='undefined'&&Alerts.count?Alerts.count():(alerts.low+alerts.expired+alerts.near)) + (window.Ext ? Ext.reminderCount() : 0); const vis = window.Ext ? Ext.visibleTabs() : this.tabs;
    return `<header class="topbar"><div class="brand"><div class="logo">OLIVIA<small>نظام إدارة الصيدليات المتكامل</small></div><div class="vsep"></div><div class="ptitle">${t[1]}</div></div>
      <div class="userpill"><div class="adminbtn" data-act="goDash">🛡<br>الإدارة</div><button class="bell" data-act="bell">🔔<b>+${n > 99 ? 99 : n}</b></button>
      <div class="tools"><span class="trial">⏱ نسخة تجريبية - متبقي 2 أيام و 23 ساعات</span><button data-act="settings" title="الإعدادات">⚙</button><button data-act="lang" title="اللغة">🌐</button><button data-act="dark" title="الوضع الليلي">🌙</button><button data-act="resetDb" title="إعادة ضبط البيانات">●</button><button data-act="logout" title="خروج">⎋</button><button data-act="logout" style="color:#ef4444">⏻</button></div>
      ${window.Ext ? Ext.userBox() : ''}</div></header>
      <nav class="nav">${vis.map(x => `<a href="#/${x[0]}" class="${x[0] === r.tab ? 'active' : ''}" style="--c:${x[3]};--cb:${x[4]};--cbd:${x[5]};--cb2:${x[5]}66"><span class="ni">${x[2]}</span>${x[6] ? '<span class="new">NEW</span>' : ''}${x[1]}</a>`).join('')}</nav>`;
  },
  render() {
    const r = this.route(), key = r.tab + '/' + r.sub + '/' + r.arg;
    if (key !== this.key) { this.state = {}; this.key = key; }
    const page = Pages[r.tab];
    const ae = document.activeElement, aid = ae && ae.id, sel = ae && ae.selectionStart;
    const side = page.side ? page.side(r.sub, r.arg, this.state) : '';
    const full = page.full ? page.full(r.sub, r.arg, this.state) : null;
    const main = full ? '' : page.main(r.sub, r.arg, this.state);
    $('#app').innerHTML = this.header(r) + (full ? full : `<div class="page">${side}<main class="main">${main}</main>${page.after ? page.after(r.sub, r.arg, this.state) : ''}</div>`) + (r.tab !== 'smart' && r.tab !== 'pos' ? '<button class="fab" data-act="goSmart">🤖 المساعد الذكي</button>' : '');
    if (aid) { const el = document.getElementById(aid); if (el) { el.focus(); try { if (sel != null) el.setSelectionRange(sel, sel); } catch (e) { } } }
    if (page.mounted) page.mounted(r.sub, r.arg, this.state);
  },
  start() {
    Store.load();
    if (!location.hash) location.hash = '#/dashboard';
    window.addEventListener('hashchange', () => { window.scrollTo(0, 0); this.render(); });
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]'); if (!el) return;
      if (el.tagName === 'A') e.preventDefault();
      const f = Actions[el.dataset.act]; if (f) f(el, e); else console.warn('missing action', el.dataset.act);
    });
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.model && el.tagName !== 'SELECT') { App.state[el.dataset.model] = el.value; App.render(); }
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.model && el.tagName === 'SELECT') { App.state[el.dataset.model] = el.value; App.render(); }
      else if (el.dataset.change) { const f = Actions[el.dataset.change]; if (f) f(el, e); }
    });
    document.addEventListener('keydown', e => {
      const el = e.target;
      if (e.key === 'Enter' && el.dataset && el.dataset.enter) { e.preventDefault(); Actions[el.dataset.enter](el, e); }
    });
    this.render();
  }
};
const save = () => { Store.save(); App.render(); };

Actions.goDash = () => location.hash = '#/dashboard';
Actions.goSmart = () => location.hash = '#/smart';
Actions.bell = () => {
  const i = D.inv();
  UI.modal({ title: '🔔 التنبيهات', noSubmit: true, body: `<div class="grid"><div class="note"><div><b>منتهية الصلاحية</b><p>${i.expired} صنف بحاجة للسحب من المخزن</p></div></div><div class="note"><div><b>نفاد المخزون</b><p>${i.out} صنف بحاجة لإعادة الطلب</p></div></div><div class="note"><div><b>مخزون منخفض</b><p>${i.low} صنف أقل من الحد الأدنى</p></div></div><div class="note"><div><b>قريبة الانتهاء</b><p>${i.near} صنف خلال ${Store.db.settings.nearDays} يوم</p></div></div></div>` });
};
Actions.settings = () => location.hash = '#/inventory/settings';
Actions.lang = () => UI.toast('الواجهة العربية (RTL) هي اللغة الحالية');
Actions.dark = () => { document.body.classList.toggle('dark'); localStorage.setItem('olivia_dark', document.body.classList.contains('dark') ? 1 : 0); };
Actions.logout = () => UI.confirm('هل تريد تسجيل الخروج؟ (نسخة تجريبية - سيتم تسجيل دخول جديد)', () => { Store.log('تسجيل خروج', 'المستخدم: مدير'); Store.log('تسجيل دخول', 'المستخدم: مدير'); save(); UI.toast('تم تسجيل الخروج والدخول من جديد'); });
Actions.resetDb = () => UI.confirm('إعادة ضبط جميع البيانات إلى البيانات التجريبية الأصلية؟', () => { Store.reset(); location.hash = '#/dashboard'; App.render(); UI.toast('تمت إعادة ضبط البيانات'); }, 'إعادة ضبط');
if (localStorage.getItem('olivia_dark') === '1') document.addEventListener('DOMContentLoaded', () => document.body.classList.add('dark'));
