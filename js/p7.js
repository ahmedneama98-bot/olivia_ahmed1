/* Olivia extensions IV: Master Medicines Catalog (دليل الأدوية)
   Catalog (what exists on the market) is kept separate from stock (db.meds = what the pharmacy actually holds).
   A catalog record never carries stock; a med (stock) record is only created when quantity is received on a purchase.
   Barcodes are never generated here: they come from a scan, an import, or manual entry. */

const FORMS = [['Tablet', 'Tablet — أقراص'], ['Capsule', 'Capsule — كبسول'], ['Syrup', 'Syrup — شراب'], ['Injection', 'Injection — حقن'], ['Cream', 'Cream — كريم'], ['Drops', 'Drops — قطرة'], ['Spray', 'Spray — بخاخ'], ['Solution', 'Solution — محلول'], ['Ointment', 'Ointment — مرهم'], ['Gel', 'Gel — جل'], ['Suppository', 'Suppository — تحاميل'], ['Sachet', 'Sachet — أكياس'], ['Lozenge', 'Lozenge — أقراص مص'], ['Other', 'Other — أخرى']];
const FORM_TYPE = { Tablet: 'حبوب', Capsule: 'كبسول', Syrup: 'شراب', Injection: 'حقن', Cream: 'كريم', Drops: 'محلول', Spray: 'بخاخ', Solution: 'محلول', Ointment: 'كريم', Gel: 'كريم', Suppository: 'تحاميل', Sachet: 'أكياس', Lozenge: 'أقراص مص', Other: 'أخرى' };
const TYPE_FORM = { 'حبوب': 'Tablet', 'كبسول': 'Capsule', 'شراب': 'Syrup', 'حقن': 'Injection', 'كريم': 'Cream', 'بخاخ': 'Spray', 'محلول': 'Solution', 'أقراص مص': 'Lozenge', 'تحاميل': 'Suppository', 'أكياس': 'Sachet' };
const formKey = s => { s = String(s || '').trim().toLowerCase(); if (!s) return ''; const f = FORMS.find(x => x[0].toLowerCase() === s || x[1].toLowerCase().includes(s) || s.includes(x[0].toLowerCase())); return f ? f[0] : (TYPE_FORM[s] || ''); };

const cn = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const Perm = {
  edit() { return Ext.user().role !== 'cashier'; },
  denied(w) { Repo.audit('محاولة وصول مرفوضة', `${Ext.userName()}: ${w}`, 'مرفوض'); UI.toast('ليس لديك صلاحية: ' + w, 'err'); return false; }
};

/* allergy class aliases for generics added by the catalog enrichment (merged, never overwriting) */
(function () {
  const add = (cls, gens) => gens.split(',').forEach(g => { g = g.trim(); ALLERGY[g] = Array.from(new Set((ALLERGY[g] || []).concat(cls))); });
  const PEN = ['penicillin', 'بنسلين', 'البنسلين'], CEF = ['cephalosporin', 'سيفالوسبورين', 'سيفالوسبورينات'], SUL = ['sulfa', 'sulfonamide', 'سلفا', 'سلفونامايد'], NS = ['nsaid', 'مضادات الالتهاب'], MAC = ['macrolide', 'ماكروليد'], QUI = ['quinolone', 'كينولون'];
  add(PEN, 'amoxicillin,ampicillin,cloxacillin,flucloxacillin,dicloxacillin,penicillin,piperacillin,oxacillin,clavulanic acid');
  add(CEF, 'cefixime,ceftriaxone,cefotaxime,ceftazidime,cefepime,cefuroxime,cefaclor,cefadroxil,cefalexin,cefazolin,cefdinir,cefpodoxime,cefoperazone,cefprozil,cefditoren');
  add(SUL, 'sulfamethoxazole,sulfasalazine,sulfadiazine,cotrimoxazole');
  add(NS, 'naproxen,ketoprofen,ketorolac,piroxicam,meloxicam,etoricoxib,celecoxib,indomethacin,mefenamic acid,nimesulide,aceclofenac,lornoxicam,tenoxicam,dexketoprofen,flurbiprofen');
  add(MAC, 'clarithromycin,erythromycin,roxithromycin,spiramycin');
  add(QUI, 'levofloxacin,ofloxacin,moxifloxacin,norfloxacin,gatifloxacin');
})();
const Cat = {
  /* PDF-imported drugs live in js/catalog-seed.js (read-only reference list, not in localStorage); a record is copied into db.catalog only when edited, and deleted ones are listed in settings.hiddenSeed */
  seed: [], seedId: new Map(), seedBc: new Map(), seedKey: null,
  init(db) {
    const own = new Set(db.catalog.map(c => c.id)), hid = new Set(db.settings.hiddenSeed || []), ownBc = new Set(db.catalog.map(c => c.barcode).filter(Boolean)), raw = typeof CAT_PDF !== 'undefined' ? CAT_PDF : [];
    Cat.seed = []; Cat.seedId = new Map(); Cat.seedBc = new Map(); Cat.seedKey = null;
    raw.forEach((r, i) => {
      const id = 's' + (i + 1); if (own.has(id) || hid.has(id) || (r[1] && ownBc.has(r[1]))) return;
      const c = Object.assign(Cat.blank(), { id, brand: r[0], barcode: r[1] || '', ingredient: r[2] || '', generic: r[2] || '', form: r[3] || '', strength: r[4] || '', refCost: r[5] || 0, refPrice: r[6] || 0, source: 'pdf', createdAt: '2026-12-25' }); if (r[9]) c.ingSrc = r[9]; if (r[10]) c.ingAll = [r[2]].concat(String(r[10]).split('|')); c._seed = 1; c._q = cn(c.brand + ' ' + c.ingredient);
      Cat.seed.push(c); Cat.seedId.set(id, c); if (c.barcode && !Cat.seedBc.has(c.barcode)) Cat.seedBc.set(c.barcode, c);
    });
  },
  own(c) {
    if (!c._seed) return c; delete c._seed; delete c._q; Cat.seed.splice(Cat.seed.indexOf(c), 1); Cat.seedId.delete(c.id); if (Cat.seedBc.get(c.barcode) === c) Cat.seedBc.delete(c.barcode); Cat.seedKey = null; Store.db.catalog.push(c); return c;
  },
  all() { return Store.db.catalog.length ? Store.db.catalog.concat(Cat.seed) : Cat.seed; },
  get(id) { return Store.db.catalog.find(c => c.id === id) || Cat.seedId.get(id); },
  byBarcode(b) { b = String(b || '').trim(); return b ? (Store.db.catalog.find(c => c.barcode === b) || Cat.seedBc.get(b) || null) : null; },
  unstocked() { const ids = new Set(), bcs = new Set(); Store.db.meds.forEach(m => { if (m.catalogId) ids.add(m.catalogId); if (m.barcode) bcs.add(m.barcode); }); return Cat.all().filter(c => !ids.has(c.id) && !(c.barcode && bcs.has(c.barcode))).length; },
  key(c) { return [cn(c.brand), cn(c.strength), c.form, cn(c.company), c.packCount, cn(c.packSize)].join('|'); },
  dupOf(d, exceptId) {
    const hit = Store.db.catalog.find(c => c.id !== exceptId && ((d.barcode && c.barcode === d.barcode) || (Cat.key(c) === Cat.key(d) && !(d.barcode && c.barcode)))); if (hit) return hit;
    if (d.barcode) { const s = Cat.seedBc.get(d.barcode); if (s && s.id !== exceptId) return s; }
    if (!Cat.seedKey) { Cat.seedKey = new Map(); Cat.seed.forEach(c => { const k = Cat.key(c); (Cat.seedKey.get(k) || Cat.seedKey.set(k, []).get(k)).push(c); }); }
    return (Cat.seedKey.get(Cat.key(d)) || []).find(c => c.id !== exceptId && !(d.barcode && c.barcode)) || null;
  },
  medFor(c) { return Store.db.meds.find(m => m.catalogId === c.id) || (c.barcode ? Store.db.meds.find(m => m.barcode === c.barcode) : null) || null; },
  stock(c) { const m = Cat.medFor(c); return m ? m.qty : 0; },
  issues(c) {
    const o = []; if (!c.barcode) o.push('بدون باركود'); else if (c.barcodeUnverified) o.push('باركود غير موثّق');
    if (!c.generic && !c.ingredient) o.push('بدون اسم علمي'); else if (c.ingSrc === 'b' || c.ingSrc === 'f') o.push('مادة فعالة مستنتجة — تحتاج مراجعة'); if (!c.form) o.push('بدون نوع صيدلاني'); if (!c.strength) o.push('بدون تركيز'); return o;
  },
  blank() { return { id: '', brand: '', generic: '', ingredient: '', strength: '', form: '', company: '', country: '', packCount: '', packSize: '', barcode: '', category: '', info: '', image: '', barcodeUnverified: false, source: 'manual', createdAt: dstr() }; },
  clean(d) {
    const o = {}; ['brand', 'generic', 'ingredient', 'strength', 'company', 'country', 'packSize', 'barcode', 'category', 'info', 'image'].forEach(k => { if (d[k] !== undefined) o[k] = String(d[k] ?? '').trim(); });
    if (d.form !== undefined) o.form = formKey(d.form); if (d.packCount !== undefined) o.packCount = d.packCount === '' || d.packCount == null ? '' : Number(d.packCount) || '';
    if (o.ingredient) o.ingredient = o.ingredient.toLowerCase(); return o;
  },
  badBarcode(b) { return b && !/^[0-9A-Za-z\-]{6,20}$/.test(b) ? 'الباركود يجب أن يكون 6–20 حرفاً/رقماً' : ''; },
  save(d, id) {
    const o = Cat.clean(d); const old = id ? Cat.get(id) : null;
    if (!o.brand) return { err: 'الاسم التجاري مطلوب' };
    const bad = Cat.badBarcode(o.barcode); if (bad) return { err: bad };
    const probe = Object.assign({}, old || Cat.blank(), o), dup = Cat.dupOf(probe, id);
    if (dup) return { err: `الدواء مسجل مسبقاً: ${dup.brand} ${dup.strength || ''} (${dup.barcode || 'بدون باركود'})`, dup };
    if (old) Cat.own(old); const m0 = old && Cat.medFor(old);
    if (o.barcode) { const mm = Store.db.meds.find(m => m.barcode === o.barcode && (!m0 || m.id !== m0.id) && m.catalogId !== id); if (mm && (!old || mm.catalogId !== id)) { const cc = Store.db.catalog.find(c => c.id === mm.catalogId); if (!cc || cc.id !== id) return { err: 'الباركود مستخدم لصنف في المخزن: ' + mm.name }; } }
    const ingChanged = old && o.ingredient !== undefined && o.ingredient !== (old.ingredient || '');
    let c; if (old) { c = Object.assign(old, o); if (ingChanged) { c.ingSrc = o.ingredient ? 'u' : ''; delete c.ingAll; } if (o.barcode !== undefined && o.barcode !== old.barcode) c.barcodeUnverified = false; } else { c = Object.assign(Cat.blank(), o, { id: 'c' + uid() }); Store.db.catalog.unshift(c); }
    if (o.barcode) c.barcodeUnverified = false;
    const m = Cat.medFor(c); if (m) { m.catalogId = c.id; if (c.barcode) m.barcode = c.barcode; if (c.ingredient) m.ingredient = c.ingredient; }
    Store.save(); return { c };
  },
  setIng(id, ing, confirmOnly) {
    const c = Cat.get(id); if (!c) return null; ing = String(ing || '').trim().toLowerCase(); const was = c.ingredient || '', src = c.ingSrc || '';
    if (!confirmOnly && !ing) return { err: 'اكتب المادة الفعالة أو اترك الحقل واضغط إلغاء' };
    Cat.own(c); if (!confirmOnly) { if (ing !== was) delete c.ingAll; c.ingredient = ing; c.generic = ing; }
    c.ingSrc = 'u'; const m = Cat.medFor(c); if (m && c.ingredient) m.ingredient = c.ingredient; Store.save(); return { c, was, src };
  },
  fromMed(m) {
    const ex = Cat.get(m.catalogId) || Cat.byBarcode(m.barcode); if (ex) { m.catalogId = ex.id; return ex; }
    const c = Object.assign(Cat.blank(), { id: 'c' + uid(), brand: m.name, ingredient: m.ingredient || '', generic: ING_AR[m.ingredient] ? m.ingredient : (m.ingredient || ''), form: TYPE_FORM[m.type] || '', barcode: m.barcode || '', barcodeUnverified: /^622\d{10}$/.test(m.barcode || ''), source: 'inventory' });
    Store.db.catalog.push(c); m.catalogId = c.id; return c;
  },
  /* one-time: items that had stock in the PDF inventory report become stock records (no purchase/cash entry is created) */
  importPdf(db) {
    if (db.settings.pdfImported || typeof CAT_PDF === 'undefined') return; db.settings.pdfImported = 1;
    CAT_PDF.forEach((r, i) => {
      if (!(r[7] > 0)) return; const c = Cat.seedId.get('s' + (i + 1)); if (!c) return;
      const ex = db.meds.find(m => m.barcode && m.barcode === c.barcode); if (ex) { Cat.own(c); ex.catalogId = c.id; return; }
      Cat.own(c); const mm = /^(\d{1,2})\/(\d{4})$/.exec(r[8] || ''), exp = mm ? mm[2] + '-' + mm[1].padStart(2, '0') + '-' + String(new Date(+mm[2], +mm[1], 0).getDate()).padStart(2, '0') : '';
      db.meds.push({ id: 'm' + uid(), wasted: false, name: c.brand + (c.strength ? ' ' + c.strength : ''), barcode: c.barcode, catalogId: c.id, type: FORM_TYPE[c.form] || 'حبوب', color: '#10b981', ingredient: c.ingredient, qty: r[7], min: db.settings.minQty || 10, price: r[6] || 0, cost: r[5] || 0, expiry: exp || dstr(730), expiryUnknown: !exp, location: db.locations[0] || '', supplier: '', batches: [{ lot: '', expiry: exp || '', qty: r[7], cost: r[5] || 0, date: dstr(), purchaseId: 'pdf' }] });
    });
  },
  search(q) {
    q = cn(q); const d = q.replace(/\D/g, ''), all = Cat.all(); if (!q) return all;
    return all.filter(c => c._q !== undefined ? c._q.includes(q) || (d.length >= 4 && c.barcode.includes(d)) : (cn(c.brand).includes(q) || cn(c.generic).includes(q) || cn(c.ingredient).includes(q) || cn(c.company).includes(q) || (d.length >= 4 && (c.barcode || '').includes(d))));
  }
};

/* starter reference entries: names/ingredients/forms only; NO barcodes or images are invented (flagged for review) */
const CAT_SEED = [['Panadol', 'Paracetamol', 'paracetamol', '500mg', 'Tablet', 'مسكن وخافض حرارة'], ['Brufen', 'Ibuprofen', 'ibuprofen', '400mg', 'Tablet', 'مضاد التهاب لاستيرويدي'], ['Voltaren', 'Diclofenac', 'diclofenac', '50mg', 'Tablet', 'مضاد التهاب لاستيرويدي'], ['Augmentin', 'Amoxicillin/Clavulanic acid', 'amoxicillin', '1g', 'Tablet', 'مضاد حيوي'], ['Amoxil', 'Amoxicillin', 'amoxicillin', '500mg', 'Capsule', 'مضاد حيوي'], ['Glucophage', 'Metformin', 'metformin', '850mg', 'Tablet', 'خافض سكر'], ['Concor', 'Bisoprolol', 'bisoprolol', '5mg', 'Tablet', 'حاصر بيتا'], ['Ventolin', 'Salbutamol', 'salbutamol', '100mcg', 'Spray', 'موسع قصبات'], ['Nexium', 'Esomeprazole', 'esomeprazole', '40mg', 'Tablet', 'مثبط مضخة البروتون'], ['Lipitor', 'Atorvastatin', 'atorvastatin', '20mg', 'Tablet', 'خافض دهون'], ['Norvasc', 'Amlodipine', 'amlodipine', '5mg', 'Tablet', 'خافض ضغط'], ['Zyrtec', 'Cetirizine', 'cetirizine', '10mg', 'Tablet', 'مضاد هستامين'], ['Flagyl', 'Metronidazole', 'metronidazole', '500mg', 'Tablet', 'مضاد حيوي'], ['Zithromax', 'Azithromycin', 'azithromycin', '500mg', 'Tablet', 'مضاد حيوي'], ['Aspirin Protect', 'Acetylsalicylic acid', 'aspirin', '100mg', 'Tablet', 'مضاد تخثر'], ['Lasix', 'Furosemide', 'furosemide', '40mg', 'Tablet', 'مدر بول'], ['Zantac', 'Ranitidine', 'ranitidine', '150mg', 'Tablet', 'مضاد حموضة'], ['Cataflam', 'Diclofenac potassium', 'diclofenac', '50mg', 'Tablet', 'مضاد التهاب لاستيرويدي'], ['Ciprobay', 'Ciprofloxacin', 'ciprofloxacin', '500mg', 'Tablet', 'مضاد حيوي'], ['Insulin Glargine', 'Insulin glargine', 'insulin', '100IU/ml', 'Injection', 'أنسولين']];

const _Mig5 = Migrate;
Migrate = function (db) {
  _Mig5(db);
  if (!db.catalog) {
    db.catalog = [];
    db.meds.forEach(m => { const c = Object.assign(Cat.blank(), { id: 'c' + uid(), brand: m.name, ingredient: m.ingredient || '', generic: m.ingredient || '', form: TYPE_FORM[m.type] || '', barcode: m.barcode || '', barcodeUnverified: /^622\d{10}$/.test(m.barcode || ''), source: 'inventory' }); db.catalog.push(c); m.catalogId = c.id; });
    CAT_SEED.forEach(r => { if (db.catalog.some(c => cn(c.brand).includes(cn(r[0])))) return; db.catalog.push(Object.assign(Cat.blank(), { id: 'c' + uid(), brand: r[0], generic: r[1], ingredient: r[2], strength: r[3], form: r[4], category: r[5], source: 'seed' })); });
  }
  db.meds.forEach(m => { if (!m.catalogId) { const c = db.catalog.find(x => x.barcode && x.barcode === m.barcode); if (c) m.catalogId = c.id; } });
  Cat.init(db); Cat.importPdf(db);
  db.schema = Math.max(db.schema || 0, 6);
};
window.Migrate = Migrate;

/* ---------- guards: no duplicate barcodes in inventory, never invent barcodes, no selling beyond stock ---------- */
const _saveMed = saveMed;
saveMed = function (v, id) {
  const db = Store.db, bc = (v.barcode || '').trim();
  if (bc) { const ex = db.meds.find(m => m.barcode === bc && m.id !== id); if (ex) { UI.toast('الباركود مسجل للصنف: ' + ex.name, 'err'); return false; } const bad = Cat.badBarcode(bc); if (bad) { UI.toast(bad, 'err'); return false; } }
  const n = db.meds.length, r = _saveMed(v, id), m = id ? medOf(id) : (db.meds.length > n ? db.meds[0] : null);
  if (m) { if (!bc) m.barcode = ''; const c = Cat.fromMed(m); if (bc) { c.barcode = bc; c.barcodeUnverified = false; } Store.save(); }
  return r;
};
const _cs7 = completeSale;
completeSale = function (kind, customer) {
  const bad = Store.db.pos.cart.map(c => ({ c, m: medOf(c.id) })).find(x => !x.m || x.m.qty < x.c.qty);
  if (bad) return UI.toast('لا يمكن البيع: رصيد غير كافٍ للصنف ' + (bad.m ? bad.m.name : ''), 'err');
  return _cs7.apply(this, arguments);
};

/* ---------- images (resized client-side, stored on the record they were uploaded for) ---------- */
Actions.catImg = el => {
  const f = el.files && el.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 360 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); const url = cv.toDataURL('image/jpeg', .82), form = el.closest('form'); form.querySelector('[name=image]').value = url; form.querySelector('.cat-prev').innerHTML = `<img src="${url}">`; }; im.src = rd.result; };
  rd.readAsDataURL(f);
};
Actions.catImgClear = el => { const form = el.closest('form'); form.querySelector('[name=image]').value = ''; form.querySelector('.cat-prev').innerHTML = '<span>لا توجد صورة</span>'; };

/* ---------- forms / dialogs ---------- */
const catForm = (c, lockBarcode) => `<div class="cat-form"><div class="cat-imgbox"><div class="cat-prev">${c.image ? `<img src="${esc(c.image)}">` : '<span>لا توجد صورة</span>'}</div><input type="hidden" name="image" value="${esc(c.image || '')}"><label class="btn sm">📷 رفع صورة العبوة الأصلية<input type="file" accept="image/*" data-change="catImg" hidden></label><button type="button" class="btn sm red" data-act="catImgClear">إزالة</button><small>ارفع صورة هذا الدواء نفسه فقط (نفس التركيز والشركة والعبوة).</small></div><div>
  <div class="frow">${UI.field('الاسم التجاري', 'brand', { required: 1, value: c.brand })}${UI.field('الاسم العلمي', 'generic', { value: c.generic })}</div>
  <div class="frow">${UI.field('المادة الفعالة', 'ingredient', { value: c.ingredient, ph: 'paracetamol' })}${UI.field('التركيز', 'strength', { value: c.strength, ph: '500mg' })}</div>
  <div class="frow">${UI.field('النوع الصيدلاني', 'form', { options: [['', '—'], ...FORMS.map(f => [f[0], f[1]])], value: c.form })}${UI.field('الباركود الأصلي', 'barcode', { value: c.barcode, ph: 'امسح أو اكتب' })}</div>
  <div class="frow">${UI.field('الشركة المصنعة', 'company', { value: c.company })}${UI.field('بلد المنشأ', 'country', { value: c.country })}</div>
  <div class="frow">${UI.field('عدد الحبات في العبوة', 'packCount', { type: 'number', min: 0, value: c.packCount })}${UI.field('حجم العبوة', 'packSize', { value: c.packSize, ph: '120ml' })}</div>
  ${UI.field('التصنيف الدوائي', 'category', { value: c.category })}${UI.field('معلومات أخرى', 'info', { area: 1, value: c.info })}</div></div>`;
const catModal = (c, cb) => UI.modal({
  title: c.id ? 'تعديل دواء في الكتالوج' : 'إضافة دواء جديد إلى الكتالوج', wide: true, body: catForm(c), onSubmit: v => {
    const r = Cat.save(v, c.id || null); if (r.err) { UI.toast(r.err, 'err'); return false; }
    Repo.audit(c.id ? 'تعديل دواء بالكتالوج' : 'إضافة دواء للكتالوج', r.c.brand + (r.c.barcode ? ' ' + r.c.barcode : '')); UI.toast('تم الحفظ' + (c.id ? '' : ' — الرصيد 0 حتى تسجيل كمية فعلية')); if (cb) cb(r.c); else App.render();
  }
});
const thumb = c => c.image ? `<img class="cimg" data-ikey="${esc(c.id)}" data-fb="${esc(c.image)}" src="${esc(c.image)}" alt="">` : `<div class="cimg ph" data-ikey="${esc(c.id)}">💊</div>`;
const catCard = c => { const m = Cat.medFor(c), iss = Cat.issues(c); return `<div class="cat-card">${c.image ? `<img class="cimg big" data-ikey="${esc(c.id)}" data-big="1" data-fb="${esc(c.image)}" src="${esc(c.image)}">` : `<div class="cimg big ph" data-ikey="${esc(c.id)}" data-big="1">💊<small>لا توجد صورة</small></div>`}<div class="cat-info"><h3>${esc(c.brand)} ${esc(c.strength)}</h3><div class="kv"><span>الاسم العلمي</span><b>${esc(c.generic || c.ingredient || '—')}</b></div><div class="kv"><span>النوع / التركيز</span><b>${esc(c.form || '—')} · ${esc(c.strength || '—')}</b></div><div class="kv"><span>الشركة / البلد</span><b>${esc(c.company || '—')} ${c.country ? '· ' + esc(c.country) : ''}</b></div><div class="kv"><span>العبوة</span><b>${c.packCount ? c.packCount + ' حبة' : '—'} ${c.packSize ? '· ' + esc(c.packSize) : ''}</b></div><div class="kv"><span>الباركود</span><b dir="ltr">${esc(c.barcode || '—')}</b></div>${c.refPrice ? `<div class="kv"><span>سعر مرجعي (شراء / بيع)</span><b>${fmt(c.refCost)} / ${fmt(c.refPrice)}</b></div>` : ''}<div class="kv"><span>الرصيد الحالي</span><b class="${m && m.qty > 0 ? 't-g' : 't-r'}">${m ? m.qty : 0}</b></div>${m ? `<div class="kv"><span>سعر الشراء / البيع</span><b>${fmt(m.cost)} / ${fmt(m.price)}</b></div>` : ''}${iss.length ? `<div>${iss.map(i => `<span class="badge b-o">${i}</span>`).join(' ')}</div>` : ''}</div></div>`; };

/* ---------- catalog page ---------- */
const PAGE = 50;
Pages.catalog = {
  side(sub) { return UI.side({ tab: 'catalog', icon: '💊', title: 'دليل الأدوية', sub: 'قاعدة الأدوية الرئيسية', cur: sub || '', items: [{ id: '', ico: '📚', label: 'الكتالوج' }, { id: 'import', ico: '⬆', label: 'استيراد Excel / CSV' }, ...(window.Img && Img.can() ? [{ id: 'images', ico: '🖼', label: 'صور الأدوية' }] : [])], extra: `<div style="padding:4px 12px"><button class="btn primary block" data-act="catAdd">＋ دواء جديد</button></div>` }); },
  main(sub, arg, st) {
    if (sub === 'import') return catImportPage();
    if (sub === 'images') return window.Img && Img.can() ? Pages.images.main() : UI.empty('🔒', 'غير مصرح لك بإدارة صور الأدوية');
    const all = Cat.all(), f = st.cf || 'all', q = st.cq || '';
    const stIds = new Set(), stBc = new Set(); Store.db.meds.forEach(m => { if (m.qty > 0) { if (m.catalogId) stIds.add(m.catalogId); if (m.barcode) stBc.add(m.barcode); } });
    const hasImg = c => !!c.image, st0 = c => !(stIds.has(c.id) || (c.barcode && stBc.has(c.barcode)));
    const noIng = c => !(c.ingredient || c.generic), inferred = c => c.ingSrc === 'b' || c.ingSrc === 'f';
    const flt = { inferred, noing: noIng, all: () => true, zero: st0, stock: c => !st0(c), img: hasImg, noimg: c => !hasImg(c), review: c => Cat.issues(c).length > 0 };
    const list = Cat.search(q).filter(flt[f] || flt.all), pages = Math.max(1, Math.ceil(list.length / PAGE)), pg = Math.min(Number(st.cpg) || 0, pages - 1), rows = list.slice(pg * PAGE, pg * PAGE + PAGE);
    const chip = (k, l, n) => `<span class="chip ${f === k ? 'on' : ''}" data-act="catFilter" data-v="${k}">${l} (${int(n)})</span>`;
    return `<div class="page-head"><div><h2>دليل الأدوية الرئيسي</h2><small>الكتالوج منفصل عن المخزون: وجود الدواء هنا لا يعني توفره للبيع</small></div><div><button class="btn" data-act="catCsv">⬇ CSV</button> <a class="btn" href="#/catalog/import">⬆ استيراد</a> <button class="btn primary" data-act="catAdd">＋ دواء جديد</button></div></div>
    <div class="grid g3" style="margin-bottom:14px">${UI.stat('💊', 'c-g', 'إجمالي الأدوية المسجلة', int(all.length))}${UI.stat('📦', 'c-r', 'رصيد صفر', int(all.filter(st0).length))}${UI.stat('✅', 'c-g', 'متوفرة فعلياً', int(all.filter(c => !st0(c)).length))}${UI.stat('🖼', 'c-b', 'تحتوي على صور', int(all.filter(hasImg).length))}${UI.stat('🚫', 'c-o', 'بدون صور', int(all.filter(c => !hasImg(c)).length))}${UI.stat('🔎', 'c-o', 'تحتاج مراجعة', int(all.filter(flt.review).length))}</div>
    <div class="card" style="margin-bottom:12px"><div class="toolbar"><div class="bc" style="flex:1"><span>▦</span><input id="scan" data-enter="catScan" placeholder="امسح الباركود بقارئ USB ثم Enter..." autocomplete="off"></div></div><div class="toolbar" style="margin-top:8px">${UI.search('cq', 'بحث بالاسم التجاري أو العلمي أو الشركة أو الباركود...', st)}</div><div class="toolbar">${chip('all', 'الكل', all.length)}${chip('zero', 'رصيد صفر', all.filter(st0).length)}${chip('stock', 'متوفر', all.filter(c => !st0(c)).length)}${chip('img', 'بصور', all.filter(hasImg).length)}${chip('noimg', 'بدون صور', all.filter(c => !hasImg(c)).length)}${chip('review', 'تحتاج مراجعة', all.filter(flt.review).length)}${chip('inferred', 'مادة فعالة مستنتجة', all.filter(inferred).length)}${chip('noing', 'بدون مادة فعالة', all.filter(noIng).length)}</div>${f === 'inferred' || f === 'noing' ? `<div class="note"><p>${f === 'inferred' ? 'هذه المواد الفعالة مستنتجة من الاسم التجاري وليست مؤكدة. اضغط ✔ للتأكيد أو ✎ للتصحيح.' : 'لا توجد مادة فعالة لهذه الأدوية، ولن تعمل عليها فحوصات الحساسية. أدخلها عبر ✎ عند معرفتها.'} يُحفظ تعديلك كبيانات مستخدم فوق الدليل المرجعي ويُسجَّل في سجل التدقيق.</p></div>` : ''}</div>
    ${UI.table(['الصورة', 'الاسم التجاري', 'الاسم العلمي', 'التركيز', 'النوع', 'الشركة / البلد', 'العبوة', 'الباركود', 'الرصيد', 'إجراءات'], rows.map(c => { const s = Cat.stock(c), iss = Cat.issues(c); return [thumb(c), `<b>${esc(c.brand)}</b>${iss.length ? `<br><span class="badge b-o" title="${esc(iss.join('، '))}">يحتاج مراجعة</span>` : ''}`, esc(c.generic || c.ingredient || '—'), esc(c.strength || '—'), esc(c.form || '—'), esc(c.company || '—') + (c.country ? '<br><small>' + esc(c.country) + '</small>' : ''), (c.packCount ? c.packCount + ' حبة' : '') + (c.packSize ? ' ' + esc(c.packSize) : '') || '—', `<span dir="ltr">${esc(c.barcode || '—')}</span>`, s > 0 ? `<span class="badge b-g">${s}</span>` : '<span class="badge b-r">0</span>', `<div class="pt-actions">${f === 'inferred' || f === 'noing' ? `${f === 'inferred' ? `<button class="ibtn" data-act="catIngOk" data-id="${c.id}" title="تأكيد المادة الفعالة">✔</button>` : ''}<button class="ibtn" data-act="catIng" data-id="${c.id}" title="إدخال/تصحيح المادة الفعالة">✎</button>` : ''}<button class="ibtn" data-act="imgManage" data-id="${c.id}" title="صورة الدواء">🖼</button><button class="ibtn" data-act="catView" data-id="${c.id}" title="عرض">${PI.eye}</button><button class="ibtn" data-act="catEdit" data-id="${c.id}" title="تعديل">${PI.edit}</button><button class="ibtn red" data-act="catDel" data-id="${c.id}" title="حذف">${PI.trash}</button></div>`]; }), 'لا توجد أدوية مطابقة')}
    ${pages > 1 ? `<div class="toolbar" style="justify-content:center;margin-top:10px"><button class="btn sm" data-act="catPage" data-d="-1" ${pg <= 0 ? 'disabled' : ''}>السابق</button><span>صفحة ${pg + 1} من ${pages} · ${int(list.length)} دواء</span><button class="btn sm" data-act="catPage" data-d="1" ${pg >= pages - 1 ? 'disabled' : ''}>التالي</button></div>` : ''}`;
  },
  mounted() { const s = document.getElementById('scan'); if (s && !document.querySelector('.modal-bg') && !App.state.cq) s.focus(); }
};
Actions.catFilter = el => { App.state.cf = el.dataset.v; App.state.cpg = 0; App.render(); };
Actions.catPage = el => { App.state.cpg = (Number(App.state.cpg) || 0) + Number(el.dataset.d); App.render(); };
Actions.catAdd = () => Perm.edit() ? catModal(Cat.blank()) : Perm.denied('إضافة دواء للكتالوج');
Actions.catEdit = el => Perm.edit() ? catModal(Cat.get(el.dataset.id)) : Perm.denied('تعديل الكتالوج');
Actions.catIng = el => {
  if (!Perm.edit()) return Perm.denied('تعديل المادة الفعالة'); const c = Cat.get(el.dataset.id); if (!c) return;
  UI.modal({ title: 'المادة الفعالة — ' + c.brand, body: `<div class="note"><p>${esc(c.brand)} ${esc(c.strength || '')} ${esc(c.form || '')}${c.ingSrc === 'b' || c.ingSrc === 'f' ? '<br>المستنتج حالياً: <b>' + esc(c.ingredient) + '</b>' : ''}</p></div>${UI.field('المادة الفعالة (بالإنجليزية، مثال: paracetamol)', 'ingredient', { value: c.ingredient || '', ph: 'paracetamol' })}`, onSubmit: v => {
    const r = Cat.setIng(c.id, v.ingredient); if (r.err) { UI.toast(r.err, 'err'); return false; }
    Repo.audit('مراجعة المادة الفعالة', `${r.c.brand}: ${r.was || '—'} → ${r.c.ingredient}`); UI.toast('تم حفظ المادة الفعالة'); App.render();
  } });
};
Actions.catIngOk = el => {
  if (!Perm.edit()) return Perm.denied('تأكيد المادة الفعالة'); const r = Cat.setIng(el.dataset.id, '', true); if (!r || r.err) return;
  Repo.audit('تأكيد المادة الفعالة', `${r.c.brand}: ${r.c.ingredient}`); UI.toast('تم التأكيد'); App.render();
};
Actions.catView = el => { const c = Cat.get(el.dataset.id); UI.modal({ title: 'بطاقة الدواء', noSubmit: true, body: catCard(c) }); };
Actions.catDel = el => {
  if (!Perm.edit()) return Perm.denied('حذف دواء من الكتالوج'); const c = Cat.get(el.dataset.id);
  if (Cat.medFor(c)) return UI.toast('لا يمكن حذف دواء مرتبط بسجل مخزون موجود', 'err');
  UI.confirm(`حذف <b>${esc(c.brand)}</b> من الكتالوج؟`, () => { if (c._seed) { (Store.db.settings.hiddenSeed = Store.db.settings.hiddenSeed || []).push(c.id); Cat.seed.splice(Cat.seed.indexOf(c), 1); Cat.seedId.delete(c.id); Cat.seedBc.delete(c.barcode); Cat.seedKey = null; } else Store.db.catalog = Store.db.catalog.filter(x => x.id !== c.id); Repo.audit('حذف دواء من الكتالوج', c.brand); App.render(); }, 'حذف');
};
Actions.catScan = el => {
  const v = el.value.trim(); el.value = ''; if (!v) return; const c = Cat.byBarcode(v);
  if (c) return Actions.catView({ dataset: { id: c.id } });
  if (!Perm.edit()) return UI.toast('الدواء غير موجود في الكتالوج', 'err');
  UI.toast('باركود جديد — أدخل بيانات الدواء'); catModal(Object.assign(Cat.blank(), { barcode: v }));
};
Actions.catCsv = () => UI.csv('catalog.csv', [CAT_COLS.map(c => c[1]), ...Cat.all().map(c => CAT_COLS.map(x => x[0] === 'image' ? (String(c.image).startsWith('data:') ? '' : c.image) : c[x[0]] ?? ''))]);
const CAT_COLS = [['brand', 'Brand'], ['generic', 'Generic'], ['ingredient', 'Active Ingredient'], ['strength', 'Strength'], ['form', 'Form'], ['company', 'Company'], ['country', 'Country'], ['packCount', 'Pack Count'], ['packSize', 'Pack Size'], ['barcode', 'Barcode'], ['category', 'Category'], ['info', 'Info'], ['image', 'Image URL']];

/* ---------- import (CSV / XLSX, update-friendly, de-duplicating) ---------- */
const ALIASES = { brand: ['brand', 'name', 'trade name', 'tradename', 'الاسم التجاري', 'اسم الدواء', 'الاسم'], generic: ['generic', 'scientific name', 'generic name', 'الاسم العلمي'], ingredient: ['active ingredient', 'ingredient', 'المادة الفعالة'], strength: ['strength', 'التركيز'], form: ['form', 'dosage form', 'النوع', 'الشكل الصيدلاني', 'النوع الصيدلاني'], company: ['company', 'manufacturer', 'الشركة', 'الشركة المصنعة'], country: ['country', 'origin', 'بلد المنشأ'], packCount: ['pack count', 'units per pack', 'count', 'عدد الحبات', 'عدد الحبات في العبوة'], packSize: ['pack size', 'size', 'volume', 'حجم العبوة'], barcode: ['barcode', 'ean', 'gtin', 'الباركود'], category: ['category', 'class', 'التصنيف', 'التصنيف الدوائي'], info: ['info', 'notes', 'description', 'معلومات'], image: ['image', 'image url', 'الصورة', 'رابط الصورة'] };
const parseCsv = text => {
  text = text.replace(/^\ufeff/, ''); const first = text.split(/\r?\n/)[0], dl = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === dl) { r.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(f); f = ''; if (r.some(x => x.trim())) rows.push(r); r = []; } else f += ch; }
  r.push(f); if (r.some(x => x.trim())) rows.push(r); return rows;
};
async function parseXlsx(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf); let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('ملف XLSX غير صالح');
  let n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true); const files = {}, dec = new TextDecoder();
  for (let i = 0; i < n; i++) { const m = dv.getUint16(off + 10, true), cs = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true), name = dec.decode(u8.subarray(off + 46, off + 46 + nl)).replace(/\\\\/g, '/'); files[name.replace(/\\/g, '/')] = { m, cs, lo }; off += 46 + nl + el + cl; }
  const get = async name => { const f = files[name]; if (!f) return null; const ln = dv.getUint16(f.lo + 26, true), le = dv.getUint16(f.lo + 28, true), s = f.lo + 30 + ln + le, data = u8.subarray(s, s + f.cs); if (f.m === 0) return dec.decode(data); const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close(); return dec.decode(await new Response(ds.readable).arrayBuffer()); };
  const dp = new DOMParser(), shared = [], ss = await get('xl/sharedStrings.xml');
  if (ss) dp.parseFromString(ss, 'application/xml').querySelectorAll('si').forEach(si => shared.push([...si.querySelectorAll('t')].map(t => t.textContent).join('')));
  const sn = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]; if (!sn) throw new Error('لا توجد ورقة بيانات');
  const doc = dp.parseFromString(await get(sn), 'application/xml'), rows = [];
  doc.querySelectorAll('row').forEach(row => { const r = []; row.querySelectorAll('c').forEach(c => { const ref = c.getAttribute('r') || '', col = ref.replace(/\d/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), v = c.querySelector('v'); r[col] = t === 's' ? shared[Number(v.textContent)] : t === 'inlineStr' ? [...c.querySelectorAll('t')].map(x => x.textContent).join('') : (v ? v.textContent : ''); }); rows.push(Array.from(r, x => x ?? '')); });
  return rows.filter(r => r.some(x => String(x).trim()));
}
const mapRows = rows => {
  const hdr = rows[0].map(h => cn(h)), idx = {}; Object.entries(ALIASES).forEach(([k, al]) => { const i = hdr.findIndex(h => al.some(a => cn(a) === h)); if (i >= 0) idx[k] = i; });
  return { idx, items: rows.slice(1).map(r => { const o = {}; Object.entries(idx).forEach(([k, i]) => o[k] = String(r[i] ?? '').trim()); return o; }).filter(o => o.brand) };
};
const catImportPage = () => `<div class="page-head"><h2>استيراد الأدوية</h2></div><div class="card"><p>ارفع ملف <b>Excel (.xlsx)</b> أو <b>CSV</b>. تُطابَق الأعمدة تلقائياً بأسماء عربية أو إنجليزية (Brand, Generic, Active Ingredient, Strength, Form, Company, Country, Pack Count, Pack Size, Barcode, Category, Info, Image URL).</p>
  <ul><li>لا تُنشأ سجلات مكررة: التطابق بالباركود أو بالاسم+التركيز+النوع+الشركة+العبوة.</li><li>السجل الموجود يُكمَّل بالحقول الفارغة فقط ولا تُستبدل بياناته الحالية.</li><li>الأدوية الجديدة تُسجَّل برصيد 0 ولا يُخترع لها باركود أو صورة.</li></ul>
  <div class="toolbar"><label class="btn primary">📂 اختيار ملف<input type="file" accept=".csv,.xlsx,.txt" data-change="catImportFile" hidden></label><button class="btn" data-act="catTemplate">⬇ تحميل قالب CSV</button></div></div>`;
Actions.catTemplate = () => UI.csv('catalog-template.csv', [CAT_COLS.map(c => c[1])]);
Actions.catImportFile = async el => {
  if (!Perm.edit()) return Perm.denied('استيراد الأدوية'); const f = el.files[0]; if (!f) return;
  try { const rows = /\.xlsx$/i.test(f.name) ? await parseXlsx(await f.arrayBuffer()) : parseCsv(await f.text()); if (rows.length < 2) throw new Error('الملف فارغ'); const m = mapRows(rows); if (m.idx.brand === undefined) throw new Error('لم يتم العثور على عمود الاسم التجاري'); App.draft.imp = m.items;
    UI.modal({ title: 'تأكيد الاستيراد', ok: 'استيراد الآن', body: `<p>تم التعرف على <b>${m.items.length}</b> دواء و<b>${Object.keys(m.idx).length}</b> عموداً: ${Object.keys(m.idx).join('، ')}</p>`, onSubmit: () => { const r = catImport(App.draft.imp); App.draft.imp = null; UI.modal({ title: 'نتيجة الاستيراد', noSubmit: true, body: `<p>جديد: <b>${r.add}</b><br>مُحدَّث (إكمال حقول فارغة): <b>${r.upd}</b><br>متجاهَل (مكرر/غير صالح): <b>${r.skip}</b></p>${r.errs.length ? '<small>' + r.errs.slice(0, 8).map(esc).join('<br>') + '</small>' : ''}` }); } });
  } catch (e) { UI.toast('تعذر قراءة الملف: ' + e.message, 'err'); }
  el.value = '';
};
function catImport(items) {
  let add = 0, upd = 0, skip = 0; const errs = [];
  items.forEach((it, i) => {
    const d = Cat.clean(it); if (Cat.badBarcode(d.barcode)) { errs.push(`سطر ${i + 2}: باركود غير صالح (${d.barcode}) — تم تجاهل الباركود`); d.barcode = ''; }
    if (d.image && !/^https?:\/\//.test(d.image)) d.image = '';
    const dup = Cat.dupOf(Object.assign(Cat.blank(), d), null);
    if (dup) { let ch = false; Object.entries(d).forEach(([k, v]) => { if (v !== '' && !dup[k]) { dup[k] = v; ch = true; } }); if (d.barcode && dup.barcode === d.barcode) dup.barcodeUnverified = false; ch ? upd++ : skip++; }
    else { const c = Object.assign(Cat.blank(), d, { id: 'c' + uid(), source: 'import' }); Store.db.catalog.push(c); add++; }
  });
  Repo.audit('استيراد أدوية', `جديد ${add} · محدّث ${upd} · متجاهل ${skip}`); return { add, upd, skip, errs };
}

/* ---------- purchases: receive stock by barcode ---------- */
const Rcv = {
  d() { return App.draft.rcv = App.draft.rcv || { supplierId: '', no: '', date: dstr(), paid: '', lines: [], cur: '' }; },
  sync() { const d = Rcv.d(), g = n => { const e = document.querySelector('#rcv-head [name=' + n + ']'); return e ? e.value : undefined; }; ['supplierId', 'no', 'date', 'paid', 'payType'].forEach(k => { const v = g(k); if (v !== undefined) d[k] = v; }); },
  setCur(c) { Rcv.sync(); Rcv.d().cur = c.id; App.render(); setTimeout(() => { const q = document.querySelector('#rcv-item [name=qty]'); if (q) q.focus(); }, 50); },
  apply(l, p) {
    const db = Store.db, c = Cat.get(l.catId); let m = Cat.medFor(c);
    if (!m) { m = { id: 'm' + uid(), wasted: false, name: c.brand + (c.strength ? ' ' + c.strength : ''), barcode: c.barcode || '', catalogId: c.id, type: FORM_TYPE[c.form] || 'حبوب', color: '#10b981', ingredient: c.ingredient || '', qty: 0, min: db.settings.minQty, price: 0, cost: 0, expiry: l.expiry || dstr(730), expiryUnknown: !l.expiry, location: db.locations[0], supplier: p.supplierId }; db.meds.unshift(m); }
    const k = Calc.line(l), eff = k.effCost;
    m.catalogId = c.id; const had = m.qty; m.qty += k.received; m.cost = eff; if (l.price > 0) m.price = l.price; m.supplier = p.supplierId;
    if (l.expiry) { m.expiry = had > 0 && m.expiry && m.expiry < l.expiry && !m.expiryUnknown ? m.expiry : l.expiry; m.expiryUnknown = false; }
    if (l.lot) m.lot = l.lot; (m.batches = m.batches || []).push({ lot: l.lot || '', expiry: l.expiry || '', qty: k.received, cost: eff, bonusQty: k.bonusQty, supplierId: p.supplierId, date: p.date, purchaseId: p.id });
  }
};
Actions.rcvScan = el => {
  if (!Perm.edit()) return Perm.denied('استلام بضاعة'); const v = el.value.trim(); el.value = ''; if (!v) return; Rcv.sync();
  if (/^[0-9A-Za-z\-]{6,20}$/.test(v) && /\d{6,}/.test(v)) {
    let c = Cat.byBarcode(v); if (!c) { const m = Store.db.meds.find(x => x.barcode === v); if (m) { c = Cat.fromMed(m); Store.save(); } }
    if (c) return Rcv.setCur(c);
    UI.toast('الدواء غير موجود في الكتالوج — أضفه الآن'); return catModal(Object.assign(Cat.blank(), { barcode: v }), c2 => Rcv.setCur(c2));
  }
  const r = Cat.search(v); if (!r.length) return UI.toast('لا توجد نتائج', 'err'); if (r.length === 1) return Rcv.setCur(r[0]);
  UI.modal({ title: 'اختر الدواء', noSubmit: true, body: r.slice(0, 12).map(c => `<div class="note" style="display:flex;gap:10px;align-items:center;cursor:pointer" data-act="rcvPick" data-id="${c.id}">${thumb(c)}<div><b>${esc(c.brand)} ${esc(c.strength)}</b><br><small>${esc(c.generic || '')} · ${esc(c.form || '')} · ${esc(c.company || '')} · ${esc(c.barcode || 'بدون باركود')}</small></div></div>`).join('') });
};
Actions.rcvPick = el => { const bg = el.closest('.modal-bg'); if (bg) bg.remove(); Rcv.setCur(Cat.get(el.dataset.id)); };
Actions.rcvAdd = () => {
  if (!Perm.edit()) return Perm.denied('استلام بضاعة'); const d = Rcv.d(), c = Cat.get(d.cur), g = n => document.querySelector('#rcv-item [name=' + n + ']').value;
  const qty = Math.floor(Number(g('qty'))), cost = Number(g('cost')), price = Number(g('price'));
  if (!(qty > 0)) return UI.toast('أدخل كمية صحيحة', 'err'); if (!(cost >= 0) || g('cost') === '') return UI.toast('أدخل سعر الشراء', 'err'); if (g('price') !== '' && !(price >= 0)) return UI.toast('سعر البيع غير صحيح', 'err');
  const bq = Math.max(0, Math.floor(Number(g('bonusQty')) || 0)), bp = Math.max(0, Number(g('bonusPct')) || 0);
  const l = { catId: c.id, qty, cost, bonusQty: bq, bonusPct: bp, price: g('price') === '' ? 0 : price, expiry: g('expiry'), lot: g('lot').trim() }; Rcv.sync();
  const ex = d.lines.find(x => x.catId === l.catId && x.lot === l.lot && x.expiry === l.expiry && x.cost === l.cost && x.price === l.price && (x.bonusQty || 0) === bq && (x.bonusPct || 0) === bp); if (ex) ex.qty += qty; else d.lines.push(l); d.cur = ''; App.render(); setTimeout(() => { const s = document.getElementById('scan'); if (s) s.focus(); }, 50);
};
Actions.rcvDel = el => { Rcv.sync(); Rcv.d().lines.splice(Number(el.dataset.i), 1); App.render(); };
Actions.rcvCancel = () => { Rcv.sync(); Rcv.d().cur = ''; App.render(); };
Actions.rcvClear = () => { App.draft.rcv = null; App.render(); };
Actions.rcvSave = () => {
  if (!Perm.edit()) return Perm.denied('استلام بضاعة'); Rcv.sync(); const d = Rcv.d(), db = Store.db;
  if (!d.lines.length) return UI.toast('أضف أصنافاً للفاتورة', 'err'); if (!d.no.trim()) return UI.toast('رقم الفاتورة مطلوب', 'err'); if (!d.supplierId) return UI.toast('اختر المورد', 'err');
  const total = Calc.r2(d.lines.reduce((a, l) => a + Calc.line(l).total, 0)), pt = d.payType || (d.paid !== '' && d.paid !== undefined ? 'partial' : 'cash'), pay = Calc.payment(total, pt, d.paid), paid = pay.paid;
  const p = { id: 'p' + uid(), no: d.no.trim(), supplierId: d.supplierId, employee: Ext.userName(), total, paid, payType: pay.payType, remaining: pay.remaining, date: d.date, items: d.lines.map(l => { const c = Cat.get(l.catId), k = Calc.line(l); return { ...l, bonusQty: k.bonusQty, received: k.received, effCost: k.effCost, total: k.total, name: c.brand + (c.strength ? ' ' + c.strength : ''), barcode: c.barcode }; }) };
  db.purchases.unshift(p); d.lines.forEach(l => Rcv.apply(l, p)); Repo.audit('فاتورة شراء (استلام مخزون)', `${p.no} · ${p.items.length} صنف · ${fmt(total)} د.ع`); App.draft.rcv = null; Store.save(); UI.toast('تم حفظ الفاتورة وإضافة الكميات للمخزون'); location.hash = '#/purchases'; App.render();
};
const _purMain = Pages.purchases.main, _purMounted = Pages.purchases.mounted;
Pages.purchases.main = function (sub, arg, st) {
  if (sub !== 'receive') return _purMain.call(this, sub, arg, st);
  const d = Rcv.d(), db = Store.db, c = d.cur && Cat.get(d.cur), m = c && Cat.medFor(c),   total = d.lines.reduce((a, l) => a + Calc.line(l).total, 0);
  return `<div class="page-head"><div><h2>استلام بضاعة بالباركود</h2><small>امسح باركود العبوة بقارئ USB — يُضاف الدواء إلى المخزون الفعلي وإلى فاتورة الشراء</small></div></div>
  <div class="card" style="margin-bottom:12px"><div class="bc"><span>▦</span><input id="scan" data-enter="rcvScan" placeholder="امسح الباركود أو اكتب اسم الدواء ثم Enter..." autocomplete="off"></div></div>
  ${c ? `<div class="card" id="rcv-item" style="margin-bottom:12px">${catCard(c)}<div class="frow3" style="margin-top:10px">${UI.field('الكمية', 'qty', { type: 'number', min: 1, value: 1 })}${UI.field('سعر الشراء', 'cost', { type: 'number', min: 0, value: m ? m.cost : '' })}${UI.field('سعر البيع', 'price', { type: 'number', min: 0, value: m ? m.price : '' })}</div><div class="frow">${UI.field('تاريخ الانتهاء (إن وُجد)', 'expiry', { type: 'date' })}${UI.field('رقم التشغيلة (إن وُجد)', 'lot')}</div><div class="frow">${UI.field('بونص (قطع مجانية)', 'bonusQty', { type: 'number', min: 0, value: 0 })}${UI.field('بونص (% من الكمية)', 'bonusPct', { type: 'number', min: 0, value: 0 })}</div><div class="note">تكلفة الوحدة الفعلية = إجمالي التكلفة ÷ (الكمية + قطع البونص) — الكمية المجانية تُضاف للمخزون.</div><div class="toolbar"><button class="btn primary" data-act="rcvAdd">＋ إضافة للفاتورة</button><button class="btn" data-act="rcvCancel">إلغاء</button></div></div>` : ''}
  <div class="card" id="rcv-head"><div class="frow3">${UI.field('المورد', 'supplierId', { options: db.suppliers.map(s => [s.id, s.name]), value: d.supplierId || (db.suppliers[0] || {}).id || '' })}${UI.field('رقم الفاتورة', 'no', { value: d.no, required: 1 })}${UI.field('التاريخ', 'date', { type: 'date', value: d.date })}</div>
  ${UI.table(['الدواء', 'الباركود', 'الكمية', 'بونص', 'سعر الشراء', 'التكلفة الفعلية', 'سعر البيع', 'الانتهاء', 'التشغيلة', 'الإجمالي', ''], d.lines.map((l, i) => { const x = Cat.get(l.catId), k = Calc.line(l); return [`<b>${esc(x.brand)} ${esc(x.strength)}</b>`, esc(x.barcode || '—'), l.qty, k.bonusQty || '—', fmt(l.cost), fmt(k.effCost), l.price ? fmt(l.price) : '—', l.expiry || '—', esc(l.lot || '—'), fmt(k.total), `<button class="ibtn red" data-act="rcvDel" data-i="${i}">${PI.trash}</button>`]; }), 'لم تُضف أصناف بعد')}
    <div class="toolbar" style="margin-top:10px"><b>الإجمالي: ${fmt(total)} د.ع</b>${UI.field('طريقة الدفع', 'payType', { options: Calc.payTypes(Store.db.settings), value: d.payType || 'cash' })}${UI.field('المبلغ المسدد (للجزئي)', 'paid', { type: 'number', min: 0, value: d.paid })}<button class="btn primary" data-act="rcvSave">💾 حفظ الفاتورة وإدخال المخزون</button><button class="btn" data-act="rcvClear">تفريغ</button></div></div>`;
};
Pages.purchases.mounted = function (sub, arg, st) { if (_purMounted) _purMounted.call(this, sub, arg, st); if (sub === 'receive' && !document.querySelector('.modal-bg')) { const s = document.getElementById('scan'); if (s && !Rcv.d().cur) s.focus(); } };
sideLink('purchases', [['receive', 'استلام بضاعة (باركود)', '▦']]);
const _purDel = Actions.purDel;
Actions.purDel = el => {
  const p = Store.db.purchases.find(x => x.id === el.dataset.id); if (!p || !p.items) return _purDel(el);
  UI.confirm(`حذف الفاتورة ${esc(p.no)}؟ سيتم خصم الكميات المستلمة بها من المخزون.`, () => { p.items.forEach(l => { const c = Cat.get(l.catId), m = c && Cat.medFor(c); if (m) { m.qty = Math.max(0, m.qty - (l.received || l.qty)); m.batches = (m.batches || []).filter(b => b.purchaseId !== p.id); } }); Store.db.purchases = Store.db.purchases.filter(x => x.id !== p.id); Repo.audit('حذف فاتورة شراء', p.no); App.render(); }, 'حذف');
};
