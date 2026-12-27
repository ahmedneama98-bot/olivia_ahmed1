/* Phase 4 - inventory: batches/expiry (FEFO), rescue + return lists, dead stock, forecast, smart stocktake, approval-gated stock edits.
   Additive: new inventory sub-pages + overrides of medStock/medDispose. All logic lives in js/stock.js (shared with the service). */
(() => {
  const api = () => typeof Auth !== 'undefined' && Auth.apiMode;
  const can = k => typeof Auth === 'undefined' || Auth.can(k);
  const cv = () => can('cost.view');
  let cur = null; // open stocktake id

  const ctx = () => ({ uid, date: dstr(), time: tstr() });
  async function op(method, p) {
    let r;
    if (api()) r = await Auth.call(method, p);
    else {
      const db = Store.db, who = Ext.userName(), c = ctx(), A = can('stock.approve');
      const f = { 'stock.adjust': () => Stock.adjust(db, p, who, c, A), 'stock.decide': () => Stock.decide(db, p, who, c), 'stocktake.start': () => Stock.stStart(db, p, who, c), 'stocktake.count': () => Stock.stCount(db, p, who, c), 'stocktake.submit': () => Stock.stSubmit(db, p, who, c), 'stocktake.decide': () => Stock.stDecide(db, p, who, c) }[method];
      r = f(); if (!r.error) { r.id = (r.stocktake || r.request || {}).id; Store.save(); }
    }
    if (r && r.error) UI.toast(r.error, 'err'); else App.render();
    return r;
  }

  if (typeof INV_ITEMS !== 'undefined') INV_ITEMS.push(
    { id: 'batches', label: 'الدفعات والصلاحية', ico: '🧪' },
    { id: 'stocktake', label: 'الجرد الذكي', ico: '📋' },
    { id: 'forecast', label: 'التوقع والراكد', ico: '🔮' });

  const _save = Store.save;
  Store.save = function () { if (!api()) Stock.syncAll(Store.db); return _save.apply(this, arguments); };

  const LV = { expired: ['منتهي', 'b-r'], d30: ['', 'b-r'], d60: ['', 'b-m'], d90: ['', 'b-g'] };
  const lvBadge = (r, lv) => {
    if (r.level === 'expired') return '<span class="badge b-r">منتهي</span>';
    if (r.level === 'ok' || r.level === 'none') return '<span class="badge b-g">سليم</span>';
    const i = lv.indexOf(Number(r.level.slice(1)));
    return `<span class="badge ${i === 0 ? 'b-r' : 'b-m'}">خلال ${r.level.slice(1)} يوم</span>`;
  };
  const sname = id => (id && D.supName) ? D.supName(id) : '';

  function batchesPage(head) {
    const db = Store.db, rep = Stock.expiryReport(db), resc = Stock.rescue(db), lv = rep.levels, money = cv();
    const cards = `<div class="stats">${UI.stat('•', 'c-r', 'منتهية', rep.count.expired)}${lv.map(x => UI.stat('•', 'c-o', 'خلال ' + x + ' يوم', rep.count['d' + x])).join('')}</div>`;
    const cols = ['الدواء', 'الدفعة', 'الانتهاء', 'المتبقي', 'المورد'].concat(money ? ['التكلفة', 'بونص'] : []).concat(['الحالة']);
    const rows = rep.rows.slice(0, 400).map(r => [`<b>${esc(r.name)}</b>`, esc(r.lot || '—'), esc(r.expiry || '—'), r.left, esc(sname(r.supplierId)) || '—'].concat(money ? [fmt(r.cost || 0), r.bonusQty || 0] : []).concat([lvBadge(r, lv)]));
    const val = rs => money ? ' — القيمة: <b>' + fmt(rs.reduce((a, r) => a + r.left * (r.cost || 0), 0)) + ' د.ع</b>' : '';
    const retHtml = Object.keys(resc.returns).map(sid => `<div class="card" style="margin-top:10px"><h4>إرجاع إلى ${esc(sname(sid) || sid)} (${resc.returns[sid].length} دفعة)${val(resc.returns[sid])}</h4>${UI.table(['الدواء', 'الدفعة', 'الانتهاء', 'الكمية'], resc.returns[sid].map(r => [esc(r.name), esc(r.lot || '—'), esc(r.expiry), r.left]))}</div>`).join('') || '<p class="muted">لا توجد دفعات ضمن مدة الإرجاع.</p>';
    return head + cards +
      `<div class="card"><h4>الدفعات حسب الأقدم انتهاءً (FEFO — تُصرف الأقدم أولاً)</h4>${rep.rows.length ? UI.table(cols, rows) : '<p class="muted">لا توجد دفعات.</p>'}</div>` +
      `<div class="card" style="margin-top:12px"><h4>🛟 قائمة الإنقاذ — بيع أولاً (قريبة الانتهاء)${val(resc.near)}</h4>${resc.near.length ? UI.table(['الدواء', 'الدفعة', 'الانتهاء', 'الكمية', 'الأيام'], resc.near.map(r => [esc(r.name), esc(r.lot || '—'), esc(r.expiry), r.left, r.days])) : '<p class="muted">لا شيء.</p>'}</div>` +
      `<h4 style="margin:14px 0 4px">↩ قائمة الإرجاع للموردين</h4>${retHtml}` +
      `<div class="card" style="margin-top:12px"><h4>🗑 منتهية — للإتلاف${val(resc.expired)}</h4>${resc.expired.length ? UI.table(['الدواء', 'الدفعة', 'الانتهاء', 'الكمية'], resc.expired.map(r => [esc(r.name), esc(r.lot || '—'), esc(r.expiry), r.left])) : '<p class="muted">لا شيء.</p>'}</div>`;
  }

  function forecastPage(head) {
    const db = Store.db, dead = Stock.deadStock(db), fc = Stock.forecast(db), money = cv(), s = db.settings || {};
    const ST = { out: '<span class="badge b-r">نفد</span>', risk: '<span class="badge b-m">خطر النفاد</span>', ok: '<span class="badge b-g">كافٍ</span>' };
    return head + `<div class="card"><h4>🔮 توقع النفاد والشراء المقترح (من المبيعات الفعلية آخر ${s.forecastDays || 30} يوماً، تغطية ${s.coverDays || 14} يوماً)</h4>` +
      (fc.length ? UI.table(['الدواء', 'الكمية', 'يومياً', 'يكفي (يوم)', 'تاريخ النفاد', 'مقترح الشراء', 'الحالة'], fc.slice(0, 300).map(r => [`<b>${esc(r.name)}</b>`, r.qty, r.avgDaily, r.daysLeft === null ? '—' : r.daysLeft, esc(r.stockoutDate || '—'), r.suggest, ST[r.status]])) : '<p class="muted">لا توجد مبيعات كافية للتوقع.</p>') +
      `<p class="muted">اقتراح فقط — لا يتم أي شراء تلقائياً.</p></div>` +
      `<div class="card" style="margin-top:12px"><h4>💤 مخزون راكد (بلا مبيعات منذ ${s.deadDays || 90} يوماً)${money ? ' — قيمة محتجزة: <b>' + fmt(dead.reduce((a, r) => a + r.qty * (r.cost || 0), 0)) + ' د.ع</b>' : ''}</h4>` +
      (dead.length ? UI.table(['الدواء', 'الكمية', 'آخر بيع', 'منذ (يوم)'].concat(money ? ['القيمة'] : []), dead.slice(0, 300).map(r => [`<b>${esc(r.name)}</b>`, r.qty, esc(r.lastSale || 'لا يوجد'), r.daysSince === null ? '—' : r.daysSince].concat(money ? [fmt(r.qty * (r.cost || 0))] : []))) : '<p class="muted">لا يوجد مخزون راكد.</p>') + '</div>';
  }

  const SSTAT = { counting: 'قيد العد', pending: 'بانتظار الاعتماد', approved: 'معتمد', rejected: 'مرفوض' };
  function stocktakePage(head) {
    const db = Store.db, list = db.stocktakes || [], canC = can('stock.count'), canA = can('stock.approve'), money = cv();
    if (!canC && !canA) return head + '<div class="card"><p>ليست لديك صلاحية الجرد.</p></div>';
    const open = list.find(x => x.id === cur);
    const apv = (db.approvals || []).filter(a => a.status === 'pending' && a.type !== 'op');
    let h = head;
    if (apv.length) h += `<div class="card"><h4>⏳ طلبات تعديل مخزون بانتظار الاعتماد (${apv.length})</h4>${UI.table(['الدواء', 'التغيير', 'النوع', 'السبب', 'بواسطة', 'التاريخ'].concat(canA ? [''] : []), apv.map(a => [esc(a.name), a.delta, a.kind === 'dispose' ? 'إتلاف' : 'تعديل', esc(a.reason), esc(a.by), esc(a.date)].concat(canA ? [`<button class="btn sm green" data-act="apvDecide" data-id="${a.id}" data-ok="1">اعتماد</button> <button class="btn sm red" data-act="apvDecide" data-id="${a.id}" data-ok="0">رفض</button>`] : [])))}</div>`;
    if (open) {
      const sm = open.summary || Stock.stSummary(open), editable = open.status === 'counting';
      h += `<div class="card" style="margin-top:12px"><div class="toolbar"><h4>جرد ${esc(open.id)} — ${{ full: 'شامل', partial: 'جزئي', barcode: 'بالباركود' }[open.type]} (${SSTAT[open.status]}) — ${esc(open.by || '')} ${esc(open.date || '')} ${esc(open.time || '')}</h4><button class="btn" data-act="stkClose">إغلاق</button></div>`;
      if (editable && open.type === 'barcode') h += `<div class="toolbar"><input class="inp" id="stkBc" placeholder="امسح الباركود"><input class="inp" id="stkBcQ" type="number" min="0" placeholder="الكمية الفعلية" style="width:130px"><button class="btn green" data-act="stkScan" data-id="${open.id}">إضافة</button></div>`;
      const cols = ['الدواء', 'الباركود', 'النظام', 'الفعلي', 'الفرق'].concat(money ? ['قيمة الفرق'] : []).concat(editable ? [''] : []);
      h += UI.table(cols, (open.lines || []).slice(0, 500).map(l => { const d = l.counted === null || l.counted === undefined ? null : l.counted - l.system; return [`<b>${esc(l.name)}</b>`, esc(l.barcode || ''), l.system, editable ? `<input class="inp" type="number" min="0" style="width:90px" data-stk="${l.medId}" value="${l.counted ?? ''}">` : (l.counted ?? '—'), d === null ? '—' : `<span class="${d < 0 ? 't-r' : d > 0 ? 't-g' : ''}">${d}</span>`].concat(money ? [d === null ? '—' : fmt(d * (l.unitCost || 0))] : []).concat(editable ? [`<button class="btn sm" data-act="stkCount" data-id="${open.id}" data-med="${l.medId}">حفظ</button>`] : []); }));
      h += `<div class="stats" style="margin-top:10px">${UI.stat('•', 'c-g', 'مطابق', sm.matched)}${UI.stat('•', 'c-o', 'غير معدود', sm.uncounted)}${UI.stat('•', 'c-r', 'نقص (قطع)', sm.shortageQty)}${UI.stat('•', 'c-b', 'زيادة (قطع)', sm.surplusQty)}${money && sm.netValue !== undefined ? UI.stat('•', 'c-p', 'صافي القيمة', fmt(sm.netValue)) : ''}</div>`;
      if (editable) h += `<button class="btn green" data-act="stkSubmit" data-id="${open.id}">📨 إرسال للاعتماد</button>`;
      if (open.status === 'pending' && canA) h += `<button class="btn green" data-act="stkDecide" data-id="${open.id}" data-ok="1">✅ اعتماد وتطبيق التسوية</button> <button class="btn red" data-act="stkDecide" data-id="${open.id}" data-ok="0">رفض</button>`;
      if (open.status === 'pending' && !canA) h += '<p class="muted">بانتظار اعتماد المدير — لن يتغير المخزون قبل الاعتماد.</p>';
      h += '</div>';
    }
    if (canC) h += `<div class="card" style="margin-top:12px"><h4>بدء جرد جديد</h4><div class="toolbar"><button class="btn green" data-act="stkStart" data-type="full">جرد شامل</button><button class="btn" data-act="stkStart" data-type="partial">جرد جزئي</button><button class="btn" data-act="stkStart" data-type="barcode">جرد بالباركود</button></div></div>`;
    h += `<div class="card" style="margin-top:12px"><h4>سجل الجرد</h4>${list.length ? UI.table(['الرقم', 'النوع', 'الحالة', 'بواسطة', 'التاريخ', ''], list.slice(0, 50).map(x => [esc(x.id), { full: 'شامل', partial: 'جزئي', barcode: 'باركود' }[x.type], SSTAT[x.status], esc(x.by || ''), esc(x.date || ''), `<button class="btn sm" data-act="stkOpen" data-id="${x.id}">فتح</button>`])) : '<p class="muted">لا توجد عمليات جرد.</p>'}</div>`;
    return h;
  }

  function settingsCard() {
    const s = Store.db.settings || {};
    return `<div class="card" style="max-width:520px;margin-top:14px"><h4>إعدادات الصلاحية والمخزون الذكي</h4>
<label>تنبيهات الصلاحية (أيام، مفصولة بفاصلة)<input class="inp" id="st-lv" value="${esc(Stock.levels(s).join(','))}"></label>
<label>مدة الإرجاع للمورد (يوم)<input class="inp" id="st-ret" type="number" min="1" value="${esc(s.returnWindowDays || '')}" placeholder="افتراضي: أول مستوى"></label>
<label>مخزون راكد بعد (يوم)<input class="inp" id="st-dead" type="number" min="1" value="${esc(s.deadDays || 90)}"></label>
<label>نافذة حساب المبيعات للتوقع (يوم)<input class="inp" id="st-fd" type="number" min="1" value="${esc(s.forecastDays || 30)}"></label>
<label>أيام التغطية المطلوبة<input class="inp" id="st-cd" type="number" min="1" value="${esc(s.coverDays || 14)}"></label>
<button class="btn green" data-act="stkSettings">💾 حفظ</button></div>`;
  }

  const inv = Pages.inventory, om = inv.main;
  inv.main = function (sub, arg, st) {
    sub = sub || 'overview';
    if (!['batches', 'stocktake', 'forecast'].includes(sub)) {
      const h = om.call(this, sub, arg, st);
      return sub === 'settings' ? h + settingsCard() : h;
    }
    const title = INV_ITEMS.find(x => x.id === sub).label;
    const head = `<div class="page-head"><h2>☰ ${title}</h2><button class="btn" data-act="refresh">⟳</button></div>`;
    return sub === 'batches' ? batchesPage(head) : sub === 'forecast' ? forecastPage(head) : stocktakePage(head);
  };

  Actions.stkSettings = () => {
    const v = id => document.getElementById(id).value, lv = v('st-lv').split(/[,،\s]+/).map(Number).filter(n => n > 0).sort((a, b) => a - b);
    if (!lv.length) { UI.toast('أدخل مستوى واحداً على الأقل', 'err'); return; }
    const s = Store.db.settings = Store.db.settings || {};
    s.expiryLevels = lv; s.returnWindowDays = Number(v('st-ret')) || 0; s.deadDays = Number(v('st-dead')) || 90; s.forecastDays = Number(v('st-fd')) || 30; s.coverDays = Number(v('st-cd')) || 14;
    Store.log('تعديل إعدادات الصلاحية', 'إعدادات'); save(); UI.toast('تم الحفظ');
  };

  Actions.stkOpen = el => { cur = el.dataset.id; App.render(); };
  Actions.stkClose = () => { cur = null; App.render(); };
  Actions.stkStart = el => {
    const type = el.dataset.type;
    const go = async v => { const r = await op('stocktake.start', Object.assign({ type }, v || {})); if (r && !r.error) { cur = r.id; App.render(); } return true; };
    if (type !== 'partial') { go(); return; }
    UI.modal({ title: 'جرد جزئي', ok: 'بدء', body: UI.field('موقع الخزن', 'location', { options: [['', '— الكل —']].concat((Store.db.locations || []).map(x => [x, x])) }) + UI.field('نوع الدواء', 'medType', { value: '' }), onSubmit: v => go({ location: v.location, medType: v.medType }) });
  };
  Actions.stkCount = async el => {
    const inp = document.querySelector(`[data-stk="${el.dataset.med}"]`);
    if (!inp || inp.value === '') { UI.toast('أدخل الكمية الفعلية', 'err'); return; }
    await op('stocktake.count', { id: el.dataset.id, medId: el.dataset.med, counted: Number(inp.value) });
  };
  Actions.stkScan = async el => {
    const bc = document.getElementById('stkBc'), q = document.getElementById('stkBcQ');
    if (!bc.value.trim() || q.value === '') { UI.toast('أدخل الباركود والكمية', 'err'); return; }
    await op('stocktake.count', { id: el.dataset.id, barcode: bc.value.trim(), counted: Number(q.value) });
  };
  Actions.stkSubmit = el => UI.confirm('إرسال الجرد للاعتماد؟ لا يمكن تعديل العدّ بعد الإرسال.', () => op('stocktake.submit', { id: el.dataset.id }));
  Actions.stkDecide = el => {
    const ok = el.dataset.ok === '1';
    UI.confirm(ok ? 'اعتماد الجرد وتعديل كميات المخزون حسب العد؟' : 'رفض الجرد دون أي تعديل؟', () => op('stocktake.decide', { id: el.dataset.id, approve: ok }));
  };
  Actions.apvDecide = el => {
    const ok = el.dataset.ok === '1';
    UI.confirm(ok ? 'اعتماد تعديل المخزون؟' : 'رفض الطلب؟', () => op('stock.decide', { id: el.dataset.id, approve: ok }));
  };

  /* stock edits now require a reason and (for non-approvers) an approval */
  const medOf2 = id => Store.db.meds.find(m => m.id === id);
  const note = () => can('stock.approve') ? '' : '<p class="muted">سيُرسل الطلب للمدير ولا يتغير المخزون قبل الاعتماد.</p>';
  Actions.medStock = el => {
    const m = medOf2(el.dataset.id);
    UI.modal({ title: 'تعديل كمية - ' + esc(m.name), body: UI.field('التغيير (+ إضافة / − نقص)', 'q', { type: 'number', required: 1, value: 10 }) + UI.field('السبب', 'reason', { required: 1 }) + note(), onSubmit: v => { op('stock.adjust', { medId: m.id, delta: Number(v.q), reason: v.reason }).then(r => { if (r && r.pending) UI.toast('أُرسل الطلب للاعتماد'); }); return true; } });
  };
  Actions.medDispose = el => {
    const m = medOf2(el.dataset.id);
    UI.modal({ title: 'إتلاف - ' + esc(m.name), body: `<p>سيتم إتلاف ${m.qty} قطعة.</p>` + UI.field('السبب', 'reason', { required: 1, value: 'منتهي الصلاحية' }) + note(), onSubmit: v => { op('stock.adjust', { medId: m.id, kind: 'dispose', reason: v.reason }).then(r => { if (r && r.pending) UI.toast('أُرسل الطلب للاعتماد'); }); return true; } });
  };
})();
