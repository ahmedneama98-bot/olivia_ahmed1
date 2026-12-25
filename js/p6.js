/* Olivia extensions III: المراجعين (Patient Management) — data layer, privacy, pages, POS link, allergy alerts */

/* ---------- data-access layer (Repo) ----------
   Every read/write of patient data goes through Repo. Today it is backed by localStorage (Store.db);
   to move to PostgreSQL later, re-implement these methods against an API (see docs/postgres-schema.sql). */
const GOVS = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'النجف', 'كربلاء', 'بابل', 'الأنبار', 'ديالى', 'صلاح الدين', 'واسط', 'ذي قار', 'ميسان', 'المثنى', 'القادسية'];
const HEALTH_KEYS = ['diseases', 'allergies', 'meds', 'dosages', 'pharmNotes'];
const normPhone = raw => {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00964')) d = '0' + d.slice(5); else if (d.startsWith('964')) d = '0' + d.slice(3);
  if (d.length === 10 && d[0] === '7') d = '0' + d;
  return d;
};
const phoneErr = raw => { const n = normPhone(raw); return /^0\d{9,10}$/.test(n) ? '' : 'رقم الموبايل غير صحيح (مثال: 07701234567)'; };
const PT_BASE = () => ({ name: '', phone: '', governorate: '', age: '', gender: '', diseases: '', allergies: '', meds: '', dosages: '', pharmNotes: '', notes: '', history: [], chronic: [], prescriptions: [], visits: [], points: 0, spent: 0, creditLimit: 0, createdAt: dstr(), lastVisit: '' });
const Repo = {
  driver: 'localStorage',
  patients: {
    all() { return Store.db.patients; },
    get(id) { return Store.db.patients.find(p => p.id === id); },
    findByPhone(ph, exceptId) { const n = normPhone(ph); if (!n) return null; return Store.db.patients.find(p => p.id !== exceptId && normPhone(p.phone) === n) || null; },
    search(q) {
      q = (q || '').trim().toLowerCase(); const d = q.replace(/\D/g, '');
      return Store.db.patients.filter(p => !q || p.name.toLowerCase().includes(q) || (d.length >= 3 && normPhone(p.phone).includes(d)));
    },
    create(data) { const p = Object.assign(PT_BASE(), data, { id: 'pt' + uid(), phone: normPhone(data.phone) }); p.notes = p.pharmNotes; Store.db.patients.unshift(p); Store.save(); return p; },
    update(id, patch) { const p = Repo.patients.get(id); if (!p) return null; Object.assign(p, patch); if (patch.phone !== undefined) p.phone = normPhone(patch.phone); if (patch.pharmNotes !== undefined) p.notes = patch.pharmNotes; Store.save(); return p; },
    remove(id) { Store.db.patients = Store.db.patients.filter(p => p.id !== id); Store.save(); }
  },
  visits: {
    list(id) { const p = Repo.patients.get(id); return p ? (p.visits || []) : []; },
    add(id, v) { const p = Repo.patients.get(id); if (!p) return; const rec = Object.assign({ id: uid(), date: dstr(), time: tstr(), type: 'visit' }, v); (p.visits = p.visits || []).unshift(rec); p.lastVisit = rec.date; Store.save(); return rec; }
  },
  sales: { forPatient(p) { return Store.db.sales.filter(s => s.patientId ? s.patientId === p.id : s.customer === p.name); } },
  audit(op, details, status) { Store.log(op, details, status); Store.save(); }
};

/* ---------- privacy / permissions ---------- */
const Priv = {
  health() { return ['manager', 'pharmacist'].includes(Ext.user().role); },
  del() { return ['manager', 'pharmacist'].includes(Ext.user().role); },
  denied(what) { Repo.audit('محاولة وصول مرفوضة', `${Ext.userName()}: ${what}`, 'مرفوض'); UI.toast('ليس لديك صلاحية: ' + what, 'err'); }
};

/* ---------- migration (schema 4): additive, keeps all existing data ---------- */
const _Mig4 = Migrate;
Migrate = function (db) {
  _Mig4(db);
  if (!db.users.some(u => u.role === 'pharmacist')) db.users.push({ id: 'u4', name: 'الصيدلي', username: 'pharm', role: 'pharmacist', pin: '3333' });
  const fresh = !db.schema;
  if (fresh && db.patients.length <= 2) {
    [['علي حسين', '07711223344', 'بغداد', 35, 'male', 'ضغط الدم', 'الأسبرين', 'Concor 5mg', 'قرص صباحاً'], ['زينب كاظم', '07722334455', 'البصرة', 28, 'female', '', 'البنسلين', '', ''], ['مصطفى جاسم', '07733445566', 'النجف', 62, 'male', 'سكري، ضغط الدم', '', 'Glucophage 850mg', 'قرص صباحاً ومساءً'], ['سارة محمود', '07744556677', 'أربيل', 41, 'female', '', '', '', ''], ['حيدر عباس', '07755667788', 'كربلاء', 19, 'male', 'ربو', '', 'Ventolin', 'عند اللزوم']]
      .forEach((r, i) => db.patients.push(Object.assign(PT_BASE(), { id: 'pt' + (10 + i), name: r[0], phone: r[1], governorate: r[2], age: r[3], gender: r[4], diseases: r[5], allergies: r[6], meds: r[7], dosages: r[8], createdAt: dstr(-40 + i * 6) })));
  }
  db.patients.forEach((p, i) => {
    const base = PT_BASE(); Object.keys(base).forEach(k => { if (p[k] === undefined) p[k] = base[k]; });
    if (!p.createdAt || (p.createdAt === dstr() && fresh && i < 2)) p.createdAt = i === 0 ? dstr(-120) : dstr(-95);
    if (!p.pharmNotes && p.notes) p.pharmNotes = p.notes;
    if (!p.governorate && i < 2) p.governorate = i === 0 ? 'بغداد' : 'النجف';
    if (!p.visits.length) {
      db.sales.filter(s => s.patientId ? s.patientId === p.id : s.customer === p.name).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).forEach(s => p.visits.push({ id: 'v' + s.id, date: s.date, time: s.time || '', type: 'purchase', ref: s.no, saleId: s.id, total: s.total }));
      if (p.visits.length) p.lastVisit = p.visits[0].date;
    }
  });
  db.schema = 4;
};
window.Migrate = Migrate;

/* ---------- allergy check against ACTIVE INGREDIENT ---------- */
const nz = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const Allergy = {
  keys(m) { const g = Ing.of(m), cc = m.catalogId && typeof Cat !== 'undefined' ? Cat.get(m.catalogId) : null, ex = (cc && cc.ingAll || []).filter(x => x !== g); return [g, ING_AR[g], ...(ALLERGY[g] || []), ...ex, ...ex.map(x => ING_AR[x]), ...ex.flatMap(x => ALLERGY[x] || []), m.name].filter(Boolean).map(nz).filter(k => k.length >= 3); },
  hits(pt, m) { const al = nz(pt && pt.allergies); if (!al.trim()) return false; return Allergy.keys(m).some(k => al.includes(k)) || al.split(/[,،;\n/]+/).map(x => x.trim()).filter(x => x.length >= 3).some(x => nz(m.name).includes(x) || (Ing.of(m) && nz(ING_AR[Ing.of(m)] || '').includes(x))); },
  known(m) { if (Ing.of(m)) return true; const cc = m.catalogId && typeof Cat !== 'undefined' ? Cat.get(m.catalogId) : null; return !!(cc && (cc.ingredient || cc.generic)); },
  alerts(pt, ms) {
    if (!pt) return []; const out = [], h = Priv.health(), hasAl = !!nz(pt.allergies).trim();
    ms.forEach(m => {
      if (!Allergy.hits(pt, m)) { if (hasAl && !Allergy.known(m)) out.push({ lv: 'mod', kind: 'حساسية المريض', text: `لا توجد مادة فعالة مسجلة — تحقق يدويا: ${m.name}` + (h ? ` (حساسية ${pt.name}: ${pt.allergies})` : '') }); return; }
      const alts = Alt.of(m).filter(x => !Allergy.hits(pt, x)).slice(0, 3).map(x => x.name);
      const tail = alts.length ? ` — بدائل بمادة فعالة مختلفة: ${alts.join('، ')}` : '';
      out.push({ lv: 'high', kind: 'حساسية المريض', text: h ? `${pt.name}: حساسية مسجلة (${pt.allergies}) تتعارض مع المادة الفعالة ${Ing.label(Ing.of(m))} في ${m.name}${tail}` : `تنبيه حساسية: لدى المراجع حساسية مسجلة تخص ${m.name}. لا تصرف الدواء قبل مراجعة الصيدلي.` });
    });
    return out;
  }
};
const _origPBN = Ext.patientByName;
Ext.patientByName = function (n) { const p = Store.db.pos; if (p && p.patientId && n === p.patient) { const x = Repo.patients.get(p.patientId); if (x && x.name === n) return x; } return _origPBN.call(this, n); };

/* ---------- icons ---------- */
const ic = (path, c = '') => `<svg class="pi ${c}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const PI = {
  eye: ic('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  edit: ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>'),
  trash: ic('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
  print: ic('<path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  phone: ic('<path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z"/>'),
  lock: ic('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>'),
  heart: ic('<path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z"/>'),
  note: ic('<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>'),
  pill: ic('<path d="M10.5 20.5a5 5 0 01-7-7l10-10a5 5 0 017 7z"/><path d="M8.5 8.5l7 7"/>'),
  users: ic('<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8"/>'),
  clock: ic('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  alert: ic('<path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
  user: ic('<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>')
};

/* ---------- forms ---------- */
const ptForm = (p = {}, health) => `<div class="frow">${UI.field('الاسم الكامل', 'name', { required: 1, value: p.name })}${UI.field('رقم الموبايل', 'phone', { required: 1, value: p.phone, ph: '07XXXXXXXXX' })}</div>
  <div class="frow3">${UI.field('المحافظة', 'governorate', { options: GOVS, value: p.governorate || 'بغداد' })}${UI.field('العمر (اختياري)', 'age', { type: 'number', min: 0, value: p.age })}${UI.field('الجنس (اختياري)', 'gender', { options: [['', '—'], ['male', 'ذكر'], ['female', 'أنثى']], value: p.gender })}</div>` +
  (health ? `<details class="pt-more" ${p.id ? 'open' : ''}><summary>${PI.heart} معلومات صحية ودوائية (اختيارية)</summary>${UI.field('الأمراض المزمنة', 'diseases', { value: p.diseases, ph: 'سكري، ضغط...' })}${UI.field('الحساسية الدوائية', 'allergies', { value: p.allergies, ph: 'البنسلين، الأسبرين...' })}<div class="frow">${UI.field('الأدوية الحالية', 'meds', { value: p.meds })}${UI.field('الجرعات', 'dosages', { value: p.dosages })}</div>${UI.field('ملاحظات الصيدلي', 'pharmNotes', { area: 1, value: p.pharmNotes })}</details>` : '');
const readForm = v => {
  const d = { name: (v.name || '').trim(), phone: v.phone, governorate: v.governorate, age: v.age === '' ? '' : v.age, gender: v.gender };
  HEALTH_KEYS.forEach(k => { if (v[k] !== undefined) d[k] = v[k].trim(); });
  return d;
};
const fmtAge = p => p.age !== '' && p.age != null ? p.age + ' سنة' : '—';
const genderAr = g => g === 'male' ? 'ذكر' : g === 'female' ? 'أنثى' : '—';

/* ---------- add / duplicate / edit / delete ---------- */
const PtUI = {
  addModal(cb) {
    UI.modal({
      title: 'إضافة مراجع جديد', body: ptForm({}, Priv.health()), onSubmit: v => {
        const d = readForm(v), bad = phoneErr(d.phone); if (!d.name) { UI.toast('الاسم مطلوب', 'err'); return false; }
        if (bad) { UI.toast(bad, 'err'); return false; }
        const dup = Repo.patients.findByPhone(d.phone);
        if (dup) { App.draft.dup = { id: dup.id, data: d, cb }; setTimeout(PtUI.dupModal, 0); return true; }
        const p = Repo.patients.create(d); Repo.audit('إضافة مراجع', p.name); UI.toast('تمت إضافة المراجع');
        if (cb) cb(p); else location.hash = '#/patients/' + p.id; App.render();
      }
    });
  },
  dupModal() {
    const dd = App.draft.dup, ex = Repo.patients.get(dd.id);
    UI.modal({
      title: PI.alert + ' رقم الهاتف مسجل مسبقاً', noSubmit: true,
      body: `<div class="note"><p>الرقم <b>${esc(normPhone(dd.data.phone))}</b> مسجل باسم <b>${esc(ex.name)}</b>${ex.lastVisit ? ' (آخر زيارة ' + ex.lastVisit + ')' : ''}.<br>لا يمكن تسجيل مراجعَين بنفس الرقم.</p></div><div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button type="button" class="btn primary" data-act="ptDupOpen">${PI.eye} فتح الملف الموجود</button><button type="button" class="btn amber" data-act="ptDupUpdate">${PI.edit} تحديث بيانات الموجود بما أُدخل</button></div>`
    });
  }
};
Actions.patAdd = () => PtUI.addModal();
Actions.ptDupOpen = el => { const dd = App.draft.dup, bg = el.closest('.modal-bg'); if (bg) bg.remove(); const p = Repo.patients.get(dd.id); if (dd.cb) dd.cb(p); else location.hash = '#/patients/' + p.id; App.render(); };
Actions.ptDupUpdate = el => {
  const dd = App.draft.dup, bg = el.closest('.modal-bg'); if (bg) bg.remove();
  const patch = {}; Object.entries(dd.data).forEach(([k, v]) => { if (v !== '' && v != null) patch[k] = v; });
  if (patch.phone) delete patch.phone;
  delete patch.name;
  const p = Repo.patients.update(dd.id, patch); Repo.audit('تحديث مراجع موجود (رقم مكرر)', p.name); UI.toast('تم تحديث بيانات المراجع الموجود');
  if (dd.cb) dd.cb(p); else location.hash = '#/patients/' + p.id; App.render();
};
Actions.patEdit = el => {
  const p = Repo.patients.get(el.dataset.id), h = Priv.health();
  UI.modal({
    title: 'تعديل بيانات المراجع', body: ptForm(p, h), onSubmit: v => {
      const d = readForm(v), bad = phoneErr(d.phone); if (!d.name) { UI.toast('الاسم مطلوب', 'err'); return false; }
      if (bad) { UI.toast(bad, 'err'); return false; }
      const dup = Repo.patients.findByPhone(d.phone, p.id); if (dup) { UI.toast('الرقم مسجل مسبقاً للمراجع: ' + dup.name, 'err'); return false; }
      const hc = h && HEALTH_KEYS.some(k => (p[k] || '') !== (d[k] || ''));
      Repo.patients.update(p.id, d); Repo.audit(hc ? 'تعديل بيانات صحية لمراجع' : 'تعديل مراجع', p.name); save(); UI.toast('تم حفظ التعديلات');
    }
  });
};
Actions.patDel = el => {
  if (!Priv.del()) return Priv.denied('حذف مراجع');
  const p = Repo.patients.get(el.dataset.id), n = Repo.sales.forPatient(p).length;
  UI.confirm(`هل تريد حذف ملف المراجع <b>${esc(p.name)}</b>؟${n ? `<br><small>له ${n} فاتورة ستبقى محفوظة في سجل المبيعات.</small>` : ''}`, () => { Repo.patients.remove(p.id); Repo.audit('حذف مراجع', p.name); location.hash = '#/patients'; App.render(); UI.toast('تم حذف المراجع'); }, 'حذف');
};
Actions.ptHealth = el => {
  if (!Priv.health()) return Priv.denied('تعديل البيانات الصحية');
  const p = Repo.patients.get(el.dataset.id);
  UI.modal({
    title: 'المعلومات الصحية والدوائية — ' + esc(p.name), body: UI.field('الأمراض المزمنة', 'diseases', { value: p.diseases }) + UI.field('الحساسية الدوائية', 'allergies', { value: p.allergies, ph: 'البنسلين، الأسبرين...' }) + `<div class="frow">${UI.field('الأدوية الحالية', 'meds', { value: p.meds })}${UI.field('الجرعات', 'dosages', { value: p.dosages })}</div>` + UI.field('ملاحظات الصيدلي', 'pharmNotes', { area: 1, value: p.pharmNotes }),
    onSubmit: v => { const d = {}; HEALTH_KEYS.forEach(k => d[k] = (v[k] || '').trim()); Repo.patients.update(p.id, d); Repo.audit('تعديل بيانات صحية لمراجع', p.name); save(); }
  });
};
Actions.ptVisit = el => {
  const p = Repo.patients.get(el.dataset.id);
  UI.modal({ title: 'تسجيل زيارة — ' + esc(p.name), body: UI.field('سبب الزيارة / ملاحظة', 'note', { area: 1, ph: 'استشارة، قياس ضغط...' }), onSubmit: v => { Repo.visits.add(p.id, { type: 'visit', note: v.note }); Repo.audit('تسجيل زيارة', p.name); save(); } });
};
Actions.ptPrint = el => {
  const p = Repo.patients.get(el.dataset.id), h = Priv.health(), sales = Repo.sales.forPatient(p);
  const tb = (heads, rows) => `<table style="width:100%;border-collapse:collapse;margin:6px 0 14px" border="1" cellpadding="5"><tr>${heads.map(x => `<th style="background:#eee">${x}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${heads.length}">—</td></tr>`}</table>`;
  const items = []; sales.forEach(s => (s.items || []).forEach(i => items.push([s.date, '#' + s.no, esc(i.name), i.qty, fmt(i.price)])));
  Print.run(`<div class="pa4doc" dir="rtl"><h1 style="margin:0">${esc(Store.db.settings.pharmacy)}</h1><h2>ملف المراجع: ${esc(p.name)}</h2>
    <p>الهاتف: ${esc(p.phone || '—')} · المحافظة: ${esc(p.governorate || '—')} · العمر: ${fmtAge(p)} · الجنس: ${genderAr(p.gender)}<br>تاريخ التسجيل: ${p.createdAt} · آخر زيارة: ${p.lastVisit || '—'}</p>
    ${h ? `<h3>المعلومات الصحية والدوائية</h3><p>الأمراض المزمنة: ${esc(p.diseases || '—')}<br>الحساسية الدوائية: <b>${esc(p.allergies || '—')}</b><br>الأدوية الحالية: ${esc(p.meds || '—')} · الجرعات: ${esc(p.dosages || '—')}<br>ملاحظات الصيدلي: ${esc(p.pharmNotes || '—')}</p>
    <h3>الوصفات الطبية</h3>${tb(['التاريخ', 'الطبيب', 'الأدوية'], (p.prescriptions || []).map(r => [r.date, esc(r.doctor || '—'), esc(r.items)]))}
    <h3>الأدوية المشتراة</h3>${tb(['التاريخ', 'الفاتورة', 'الدواء', 'الكمية', 'السعر'], items)}` : '<p><i>المعلومات الصحية غير مشمولة (صلاحيات المستخدم).</i></p>'}
    <h3>سجل الزيارات</h3>${tb(['التاريخ', 'النوع', 'تفاصيل'], (p.visits || []).map(v => [v.date, v.type === 'purchase' ? 'شراء' : 'زيارة', v.type === 'purchase' ? 'فاتورة #' + v.ref + ' — ' + fmt(v.total) : esc(v.note || '')]))}
    <p style="font-size:11px;color:#555">طُبعت بتاريخ ${dstr()} ${tstr()} بواسطة ${esc(Ext.userName())}</p></div>`, 'pa4');
  Repo.audit('طباعة ملف مراجع', p.name + (h ? ' (مع بيانات صحية)' : ''));
};

/* ---------- pages ---------- */
const _oldPatMain = Pages.patients.main;
Pages.patients.side = function (sub) {
  return UI.side({
    tab: 'patients', icon: '🩺', title: 'المراجعين', sub: 'إدارة ملفات المراجعين', cur: '', items: [{ id: '', ico: PI.users, label: 'قائمة المراجعين' }],
    extra: `<div style="padding:4px 12px 10px"><button class="btn primary block" data-act="patAdd">${PI.plus} إضافة مراجع</button></div>`
  });
};
sideLink('patients', [['debts', 'الديون والآجل', '💳'], ['reminders', 'تذكيرات العلاج المزمن', '🔔']]);
const lockedCard = msg => `<div class="card hlock">${PI.lock}<div><b>${msg}</b><p>المعلومات الصحية والدوائية متاحة للمدير والصيدلي فقط.</p></div></div>`;
Pages.patients.main = function (sub, arg, st) {
  if (sub === 'debts') return _oldPatMain.call(this, sub, arg, st);
  if (sub === 'reminders') return Priv.health() ? _oldPatMain.call(this, sub, arg, st) : `<div class="page-head"><h2>تذكيرات العلاج المزمن</h2></div>` + lockedCard('هذه الصفحة تحتوي بيانات علاجية');
  const p = sub && Repo.patients.get(sub);
  if (p) return ptProfile(p, st);
  App.draft.ptSeen = null;
  const list = Repo.patients.search(st.pq), all = Repo.patients.all(), month = dstr().slice(0, 7);
  return `<div class="page-head"><div><h2>المراجعين</h2><small>${int(all.length)} مراجع مسجل</small></div><div><button class="btn" data-act="ptCsv">⬇ CSV</button> <button class="btn primary" data-act="patAdd">${PI.plus} إضافة مراجع</button></div></div>
  <div class="grid g3" style="margin-bottom:14px">${UI.stat('👥', 'g', 'إجمالي المراجعين', int(all.length))}${UI.stat('✨', 'b', 'جدد هذا الشهر', int(all.filter(x => (x.createdAt || '').startsWith(month)).length))}${UI.stat('🕘', 'o', 'زاروا خلال 30 يوماً', int(all.filter(x => x.lastVisit && x.lastVisit >= dstr(-30)).length))}</div>
  <div class="card" style="margin-bottom:12px">${UI.search('pq', 'بحث بالاسم أو رقم الهاتف...', st)}</div>
  ${UI.table(['الاسم', 'الهاتف', 'المحافظة', 'تاريخ التسجيل', 'آخر زيارة', 'إجراءات'], list.map(x => [`<a class="pt-name" href="#/patients/${x.id}"><span class="avt round">${esc(x.name[0])}</span><b>${esc(x.name)}</b></a>`, `<span dir="ltr">${esc(x.phone || '—')}</span>`, esc(x.governorate || '—'), x.createdAt || '—', x.lastVisit || '<span class="badge b-m">لا توجد</span>', `<div class="pt-actions"><a class="ibtn" href="#/patients/${x.id}" title="عرض الملف">${PI.eye}</a><button class="ibtn" data-act="patEdit" data-id="${x.id}" title="تعديل">${PI.edit}</button>${Priv.del() ? `<button class="ibtn red" data-act="patDel" data-id="${x.id}" title="حذف">${PI.trash}</button>` : ''}</div>`]), 'لا يوجد مراجعون مطابقون')}`;
};
Actions.ptCsv = () => { Repo.audit('تصدير قائمة المراجعين', 'CSV (بيانات أساسية)'); UI.csv('patients.csv', [['الاسم', 'الهاتف', 'المحافظة', 'تاريخ التسجيل', 'آخر زيارة'], ...Repo.patients.all().map(x => [x.name, x.phone, x.governorate, x.createdAt, x.lastVisit])]); };

function ptProfile(p, st) {
  const h = Priv.health(), sales = Repo.sales.forPatient(p), tr = Loyalty.tier(p), bal = Debt.balance(p.name), visits = (p.visits || []).slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  if (h && App.draft.ptSeen !== p.id) { App.draft.ptSeen = p.id; Repo.audit('اطلاع على بيانات صحية', p.name); }
  const drugs = []; sales.forEach(s => (s.items || []).forEach(i => drugs.push([s.date, `#${s.no}`, esc(i.name), i.qty, fmt(i.price), fmt(i.qty * i.price)])));
  const ch = (p.chronic || []).map(c => Chronic.all().find(x => x.c.id === c.id)).filter(Boolean);
  const card = (ico, title, body, act = '') => `<div class="card pt-card"><div class="pt-card-h"><b>${ico} ${title}</b><span>${act}</span></div>${body}</div>`;
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v || '—'}</b></div>`;
  const al = (p.allergies || '').trim();
  return `<div class="page-head"><div class="pt-hero"><span class="avt round big">${esc(p.name[0])}</span><div><h2>${esc(p.name)}</h2><small><span dir="ltr">${esc(p.phone || '')}</span> · ${esc(p.governorate || '')}</small>${h && al ? `<div><span class="badge b-r">${PI.alert} حساسية: ${esc(al)}</span></div>` : !h && al ? `<div><span class="badge b-r">${PI.alert} لديه حساسية مسجلة</span></div>` : ''}</div></div>
    <div class="pt-actions"><a class="btn sm" href="#/patients">رجوع</a><button class="btn sm amber" data-act="patEdit" data-id="${p.id}">${PI.edit} تعديل</button><button class="btn sm" data-act="ptPrint" data-id="${p.id}">${PI.print} طباعة الملف</button>${Priv.del() ? `<button class="btn sm red" data-act="patDel" data-id="${p.id}">${PI.trash} حذف</button>` : ''}</div></div>
  <div class="grid g3" style="margin-bottom:14px">${UI.stat('🏅', 'g', 'فئة الولاء', `<span style="color:${tr.c}">${tr.n}</span>`, `${int(p.points || 0)} نقطة`)}${UI.stat('🧾', 'b', 'عدد الفواتير', int(sales.length), 'آخر زيارة: ' + (p.lastVisit || '—'))}${UI.stat('💳', 'o', 'الدين المستحق', fmt(bal), p.creditLimit ? 'الحد ' + fmt(p.creditLimit) : '')}</div>
  <div class="grid g2">
  ${card(PI.user, 'المعلومات الشخصية', kv('الاسم الكامل', esc(p.name)) + kv('الموبايل', `<span dir="ltr">${esc(p.phone || '')}</span>`) + kv('المحافظة', esc(p.governorate || '')) + kv('العمر', fmtAge(p)) + kv('الجنس', genderAr(p.gender)) + kv('تاريخ التسجيل', p.createdAt) + kv('آخر زيارة', p.lastVisit))}
  ${h ? card(PI.heart, 'المعلومات الصحية والدوائية', kv('الأمراض المزمنة', esc(p.diseases)) + kv('الحساسية الدوائية', al ? `<span class="t-r">${esc(al)}</span>` : '') + kv('الأدوية الحالية', esc(p.meds)) + kv('الجرعات', esc(p.dosages)), `<button class="ibtn" data-act="ptHealth" data-id="${p.id}" title="تعديل">${PI.edit}</button>`) : lockedCard('المعلومات الصحية مخفية')}
  </div>
  ${h ? card(PI.note, 'ملاحظات الصيدلي', `<p class="pnotes">${esc(p.pharmNotes || 'لا توجد ملاحظات')}</p>`, `<button class="ibtn" data-act="ptHealth" data-id="${p.id}" title="تعديل">${PI.edit}</button>`) : ''}
  ${h ? card(PI.pill, 'الأدوية المشتراة من الصيدلية', UI.table(['التاريخ', 'الفاتورة', 'الدواء', 'الكمية', 'السعر', 'الإجمالي'], drugs.slice(0, 60), 'لا توجد مشتريات مرتبطة بهذا المراجع')) : ''}
  ${card(PI.clock, 'سجل الزيارات السابقة', UI.table(['التاريخ', 'الوقت', 'النوع', 'التفاصيل'], visits.map(v => [v.date, v.time || '', v.type === 'purchase' ? '<span class="badge b-g">شراء</span>' : '<span class="badge b-b">زيارة</span>', v.type === 'purchase' ? `فاتورة #${v.ref} — ${fmt(v.total)} د.ع` : esc(v.note || '—')]), 'لا توجد زيارات مسجلة'), `<button class="btn sm primary" data-act="ptVisit" data-id="${p.id}">${PI.plus} تسجيل زيارة</button>`)}
  ${h ? card(PI.note, 'الوصفات الطبية المسجلة', UI.table(['التاريخ', 'الطبيب', 'الأدوية', 'ملاحظات'], (p.prescriptions || []).map(r => [r.date, esc(r.doctor || '—'), esc(r.items), esc(r.notes || '')]), 'لا توجد وصفات'), `<button class="btn sm primary" data-act="rxAdd" data-p="${p.id}">${PI.plus} وصفة</button>`) : ''}
  ${h ? card(PI.heart, 'العلاجات المزمنة وتذكير التجديد', UI.table(['الدواء', 'كل (يوم)', 'آخر صرف', 'التجديد', 'تذكير', ''], ch.map(x => [esc(x.c.drug), x.c.every, x.c.last, x.next + (x.days < 0 ? ' <span class="badge b-r">متأخر</span>' : x.days <= 3 ? ' <span class="badge b-o">قريب</span>' : ''), `<a class="btn sm green" target="_blank" rel="noopener" href="${waLink(p.phone, 'حان موعد تجديد علاجكم ' + x.c.drug)}">WhatsApp</a> <a class="btn sm" href="${smsLink(p.phone, 'حان موعد تجديد علاجكم ' + x.c.drug)}">SMS</a>`, `<button class="btn sm primary" data-act="chronicRenew" data-p="${p.id}" data-id="${x.c.id}">تم التجديد</button> <button class="btn sm red" data-act="chronicDel" data-p="${p.id}" data-id="${x.c.id}">${PI.trash}</button>`]), 'لا توجد علاجات مزمنة'), `<button class="btn sm primary" data-act="chronicAdd" data-p="${p.id}">${PI.plus}</button>`) : ''}
  <div style="margin-top:10px"><button class="btn sm" data-act="ptPoints" data-p="${p.id}">تعديل النقاط</button> <a class="btn sm" href="#/patients/debts/${encodeURIComponent(p.name)}">كشف الحساب</a></div>`;
}
window.addEventListener('hashchange', () => { if (!/#\/patients\/pt/.test(location.hash)) App.draft.ptSeen = null; });
['rxAdd', 'chronicAdd', 'chronicDel', 'chronicRenew', 'ptAllergy'].forEach(k => { const f = Actions[k]; Actions[k] = function (...a) { if (!Priv.health()) return Priv.denied('البيانات الصحية'); return f.apply(this, a); }; });

/* ---------- POS: attach patient to sale, allergy alert, visit tracking ---------- */
Actions.posPatient = () => {
  const db = Store.db, cur = Repo.patients.get(db.pos.patientId) || Ext.patientByName(db.pos.patient), lab = p => `${p.name} — ${p.phone || 'بدون هاتف'}`;
  UI.modal({
    title: 'ربط مراجع بالفاتورة', ok: 'ربط', body: `<div class="field"><label>بحث بالاسم أو رقم الهاتف</label><input class="inp" name="who" list="ptlist" autocomplete="off" value="${esc(cur ? lab(cur) : '')}" placeholder="اكتب الاسم أو الهاتف..."><datalist id="ptlist">${db.patients.map(p => `<option value="${esc(lab(p))}">`).join('')}</datalist></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm primary" data-act="posPtNew">${PI.plus} مراجع جديد سريع</button>${cur ? '<button type="button" class="btn sm red" data-act="posPtNone">إلغاء الربط</button>' : ''}</div>`,
    onSubmit: v => {
      const t = (v.who || '').trim(); if (!t) { PosPt.link(null); return; }
      const d = t.replace(/\D/g, ''), q = t.toLowerCase();
      const p = db.patients.find(x => lab(x) === t) || (d.length >= 7 && Repo.patients.findByPhone(d)) || db.patients.find(x => x.name.toLowerCase() === q) || db.patients.find(x => x.name.toLowerCase().includes(q));
      if (!p) { UI.toast('لم يتم العثور على مراجع — استخدم "مراجع جديد سريع"', 'err'); return false; }
      PosPt.link(p);
    }
  });
};
const PosPt = {
  link(p) {
    const pos = Store.db.pos; pos.patient = p ? p.name : ''; pos.patientId = p ? p.id : ''; pos.redeem = 0; App.draft.ack = '';
    if (p) Repo.audit('ربط مراجع بفاتورة', p.name); Store.save(); App.render();
    const w = p ? Ix.check().filter(x => x.kind === 'حساسية المريض') : [];
    if (w.length) { App.draft.ack = Ix.sig(Ix.check()); UI.modal({ title: PI.alert + ' تنبيه حساسية دوائية', noSubmit: true, body: Ix.html(w) }); }
  }
};
Actions.posPtNew = el => { const bg = el.closest('.modal-bg'); if (bg) bg.remove(); PtUI.addModal(p => PosPt.link(p)); };
Actions.posPtNone = el => { const bg = el.closest('.modal-bg'); if (bg) bg.remove(); PosPt.link(null); };
const _cs6 = completeSale;
completeSale = function (kind, customer) {
  const db = Store.db, top = db.sales[0]; _cs6.apply(this, arguments);
  const s = db.sales[0];
  if (s && s !== top && s.patientId && Repo.patients.get(s.patientId)) { Repo.visits.add(s.patientId, { type: 'purchase', ref: s.no, saleId: s.id, total: s.total }); App.render(); }
};
