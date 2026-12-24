/* Patients, Reports, Smart services, Help, Employees, Operations log */

/* ================= Patients ================= */
function patForm(p = {}) {
  return UI.field('الاسم', 'name', { value: p.name, required: 1 }) + `<div class="frow">${UI.field('العمر', 'age', { type: 'number', value: p.age, min: 0 })}${UI.field('الهاتف', 'phone', { value: p.phone || '' })}</div>` + UI.field('ملاحظات / حساسية', 'notes', { area: 1, value: p.notes || '' });
}
Pages.patients = {
  side(sub, arg, st) {
    const q = (st.pq || '').toLowerCase(), list = Store.db.patients.filter(p => p.name.toLowerCase().includes(q));
    return UI.side({
      tab: 'patients', icon: '🩺', title: 'سجلات المرضى', sub: 'إدارة ملفات المرضى', items: [],
      extra: `<div style="padding:0 12px"><button class="btn primary block" data-act="patAdd">＋ إضافة مريض</button><div style="margin:10px 0">${UI.search('pq', 'بحث عن مريض...', st)}</div>` +
        (list.length ? list.map(p => `<a class="pat-item ${arg === p.id || sub === p.id ? 'active' : ''}" href="#/patients/${p.id}" style="display:flex;gap:10px;align-items:center;padding:10px;border-radius:10px;text-decoration:none;color:inherit;${sub === p.id ? 'background:var(--gl)' : ''}"><span class="avt">${esc(p.name[0])}</span><span><b>${esc(p.name)}</b><br><small style="color:var(--mu)">${p.age ? p.age + ' سنة' : 'بدون عمر'}</small></span></a>`).join('') : '<div class="empty">لا يوجد مرضى</div>') + '</div>'
    });
  },
  main(sub) {
    const p = Store.db.patients.find(x => x.id === sub);
    if (!p) return `<div class="empty" style="min-height:70vh"><div class="eico">👤</div><h3>عرض الملف الشخصي</h3>اختر مريضاً من القائمة لعرض ملفه</div>`;
    const sales = Store.db.sales.filter(s => s.patient === p.id || s.customer === p.name);
    return `<div class="page-head"><div style="display:flex;gap:12px;align-items:center"><span class="avt" style="width:56px;height:56px;font-size:24px">${esc(p.name[0])}</span><div><h2>${esc(p.name)}</h2><small>${p.age ? p.age + ' سنة' : ''} ${esc(p.phone || '')}</small></div></div><div><button class="btn amber" data-act="patEdit" data-id="${p.id}">✎ تعديل</button> <button class="btn red" data-act="patDel" data-id="${p.id}">🗑 حذف</button></div></div>
    <div class="card" style="margin-bottom:14px"><b>ملاحظات طبية</b><p>${esc(p.notes || 'لا توجد ملاحظات')}</p></div>
    <div class="card"><div style="display:flex;justify-content:space-between"><b>السجل العلاجي</b><button class="btn sm primary" data-act="patRec" data-id="${p.id}">＋ إضافة سجل</button></div>
    ${UI.table(['التاريخ', 'التشخيص / الدواء'], (p.history || []).map(h => [h.date, esc(h.text)]), 'لا توجد سجلات')}</div>
    <div class="card" style="margin-top:14px"><b>مشتريات المريض</b>${UI.table(['الفاتورة', 'التاريخ', 'الإجمالي'], sales.map(s => [s.no, s.date, fmt(s.total)]), 'لا توجد مشتريات')}</div>`;
  }
};
Actions.patAdd = () => UI.modal({ title: 'إضافة مريض', body: patForm(), onSubmit: v => { const id = 'pt' + uid(); Store.db.patients.unshift({ id, name: v.name.trim(), age: v.age, phone: v.phone, notes: v.notes, history: [] }); Store.log('إضافة مريض', v.name); save(); location.hash = '#/patients/' + id; } });
Actions.patEdit = el => { const p = Store.db.patients.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل المريض', body: patForm(p), onSubmit: v => { Object.assign(p, { name: v.name.trim(), age: v.age, phone: v.phone, notes: v.notes }); Store.log('تعديل مريض', p.name); save(); } }); };
Actions.patDel = el => { const p = Store.db.patients.find(x => x.id === el.dataset.id); UI.confirm(`حذف ملف ${esc(p.name)}؟`, () => { Store.db.patients = Store.db.patients.filter(x => x.id !== p.id); Store.log('حذف مريض', p.name); location.hash = '#/patients'; save(); }, 'حذف'); };
Actions.patRec = el => { const p = Store.db.patients.find(x => x.id === el.dataset.id); UI.modal({ title: 'سجل علاجي جديد', body: UI.field('التشخيص / الدواء', 'text', { area: 1, required: 1 }), onSubmit: v => { p.history.unshift({ date: dstr(), text: v.text }); Store.log('سجل علاجي', p.name); save(); } }); };

/* ================= Reports ================= */
const PERIODS = [['today', 'اليوم'], ['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['year', 'هذا العام'], ['all', 'كل الوقت'], ['custom', 'مخصص']];
Pages.reports = {
  side(sub) {
    return UI.side({ tab: 'reports', icon: '📊', title: 'مركز التقارير', sub: 'التقارير والتحليلات', items: [{ id: 'overview', label: 'نظرة عامة', ico: '📊' }, { id: 'inventory', label: 'تقارير المخزون', ico: '📦' }, { id: 'financial', label: 'التقارير المالية', ico: '💰' }, { id: 'profit', label: 'الأرباح والأصناف', ico: '🏆' }, { id: 'credit', label: 'تقارير الآجل', ico: '🕘' }, { id: 'staff', label: 'الموظفون والنظام', ico: '👥' }], cur: sub || 'overview' });
  },
  main(sub, arg, st) {
    const db = Store.db, pk = st.period || 'today';
    let f = D.period(pk);
    if (pk === 'custom') { const a = st.from || '0000', b = st.to || '9999'; f = d => d >= a && d <= b; }
    const pr = D.profit(f);
    const bar = `<div class="toolbar">${PERIODS.map(p => `<span class="chip ${pk === p[0] ? 'on' : ''}" data-act="setSt" data-k="period" data-v="${p[0]}">${p[1]}</span>`).join('')}${pk === 'custom' ? `<input class="inp" type="date" data-model="from" value="${st.from || ''}" style="width:auto"><input class="inp" type="date" data-model="to" value="${st.to || ''}" style="width:auto">` : ''}</div>`;
    if (!sub || sub === 'overview') {
      const credit = db.sales.filter(s => s.type === 'credit' && !s.returned).reduce((a, s) => a + D.owed(s), 0);
      return `<div class="page-head"><h2>مركز التقارير</h2></div>${bar}
      <div class="grid g3" style="margin:14px 0">${UI.stat('💵', 'c-g', 'سيولة المبيعات', cur(Store.box('sales').balance))}${UI.stat('📈', 'c-b', 'إيرادات الفترة', cur(pr.revenue))}${UI.stat('📉', 'c-r', 'المصاريف التشغيلية', cur(pr.exp))}${UI.stat('🔄', 'c-o', 'المبالغ المدورة', cur(credit))}${UI.stat('🧾', 'c-p', 'عدد العمليات', pr.count)}${UI.stat('📦', 'c-t', 'أصناف مباعة', pr.items)}</div>
      <div class="note">ℹ️ طريقة احتساب الربح: الربح = إيرادات المبيعات − تكلفة الأصناف المباعة − المصاريف التشغيلية. صافي الربح للفترة: <b>${fmt(pr.net)} د.ع</b></div>
      <div class="note">💡 المبالغ المدورة هي مبيعات آجلة لم تُسدد بعد، وتُضاف للسيولة عند التسديد.</div>
      <div class="section-title">وصول سريع</div><div class="grid g3"><a class="qa" href="#/cash/reports"><div class="sico c-b">💳</div>كشف الحركات المالية</a><a class="qa" href="#/reports/financial"><div class="sico c-g">📈</div>الأرباح والخسائر</a><a class="qa" href="#/log"><div class="sico c-p">📜</div>سجل العمليات</a></div>`;
    }
    if (sub === 'inventory') {
      const i = D.inv();
      return `<div class="page-head"><h2>تقارير المخزون</h2><button class="btn green" data-act="exportCsv">⬇ تصدير CSV</button></div><div class="grid g4" style="margin-bottom:14px">${UI.stat('💊', 'c-b', 'عدد الأصناف', i.total)}${UI.stat('📦', 'c-g', 'إجمالي الوحدات', int(i.units))}${UI.stat('💰', 'c-o', 'قيمة المخزون', cur(i.value))}${UI.stat('⚠', 'c-r', 'منتهية/ناقصة', i.expired + i.low + i.out)}</div>` +
        UI.table(['الصنف', 'الكمية', 'الحالة', 'الصلاحية'], db.meds.filter(m => D.medState(m) !== 'ok').slice(0, 40).map(m => [esc(m.name), m.qty, { expired: '<span class="badge b-r">منتهي</span>', out: '<span class="badge b-r">نافد</span>', low: '<span class="badge b-o">منخفض</span>', near: '<span class="badge b-o">قريب الانتهاء</span>' }[D.medState(m)], m.expiry]), 'المخزون سليم');
    }
    if (sub === 'financial') {
      return `<div class="page-head"><h2>التقارير المالية</h2></div>${bar}<div class="grid g4" style="margin:14px 0">${UI.stat('💵', 'c-b', 'الإيرادات', cur(pr.revenue))}${UI.stat('📈', 'c-g', 'الربح الإجمالي', cur(pr.gross))}${UI.stat('📉', 'c-r', 'المصاريف', cur(pr.exp))}${UI.stat('🏆', 'c-t', 'صافي الربح', cur(pr.net))}</div>` +
        UI.table(['الفاتورة', 'التاريخ', 'الإجمالي', 'التكلفة', 'الربح'], D.sales(f).map(s => [s.no, s.date, fmt(s.total), fmt(s.cost), fmt(s.total - s.cost)]), 'لا توجد مبيعات في الفترة');
    }
    if (sub === 'credit') {
      const rows = db.sales.filter(s => s.type === 'credit' && !s.returned);
      return `<div class="page-head"><h2>تقارير الآجل</h2></div>` + UI.table(['الفاتورة', 'العميل', 'التاريخ', 'المبلغ', 'الحالة', 'إجراء'], rows.map(s => [s.no, esc(s.customer), s.date, fmt(s.total), s.paid ? '<span class="badge b-g">مسدد</span>' : '<span class="badge b-o">غير مسدد</span>', s.paid ? '' : `<button class="btn sm green" data-act="creditPay" data-id="${s.id}">💵 تسديد</button>`]), 'لا توجد مبيعات آجلة');
    }
    return `<div class="page-head"><h2>الموظفون والنظام</h2></div>` + UI.table(['الموظف', 'العمليات المسجلة'], db.employees.map(e => [esc(e.name), db.log.filter(l => l.emp === e.name).length]), '') + `<div class="card" style="margin-top:14px">إجمالي سجل العمليات: <b>${db.log.length}</b></div>`;
  }
};
Actions.creditPay = el => { const s = Store.db.sales.find(x => x.id === el.dataset.id); s.paid = true; Store.cash('sales', 'in', s.total, 'تسديد آجل ' + s.no); Store.log('تسديد آجل', `${s.customer} - ${fmt(s.total)} د.ع`); save(); UI.toast('تم التسديد'); };

/* ================= Smart services ================= */
const SMART_TOOLS = [['demand', '📈', 'التنبؤ بالطلب', 'توقع الأصناف المطلوبة بناءً على المبيعات'], ['debt', '⏳', 'تحليل عمر الديون', 'تصنيف ديون الموردين حسب المدة'], ['sched', '📅', 'جدولة الدفعات الذكية', 'اقتراح جدول تسديد للفواتير الآجلة'], ['opt', '🎯', 'تحسين المخزون', 'اقتراح كميات إعادة الطلب']];
function smartResult(id) {
  const db = Store.db;
  if (id === 'demand') { const cnt = {}; db.sales.forEach(s => s.items.forEach(i => cnt[i.name] = (cnt[i.name] || 0) + i.qty)); const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8); return top.length ? UI.table(['الصنف', 'الكمية المباعة'], top.map(t => [esc(t[0]), t[1]])) : UI.empty('📈', 'لا توجد مبيعات كافية للتنبؤ بعد'); }
  if (id === 'debt') { const now = Date.now(), b = [0, 0, 0, 0]; db.purchases.forEach(p => { const r = D.remaining(p); if (!r) return; const d = (now - new Date(p.date)) / 864e5; b[d <= 30 ? 0 : d <= 60 ? 1 : d <= 90 ? 2 : 3] += r; }); return UI.table(['المدة', 'المبلغ'], [['0-30 يوم', fmt(b[0])], ['31-60 يوم', fmt(b[1])], ['61-90 يوم', fmt(b[2])], ['أكثر من 90 يوم', fmt(b[3])]]); }
  if (id === 'sched') { const ps = db.purchases.filter(p => D.remaining(p) > 0).sort((a, b) => a.date.localeCompare(b.date)); return UI.table(['الفاتورة', 'المورد', 'المتبقي', 'مقترح (4 دفعات)'], ps.map(p => [p.no, esc(D.supName(p.supplierId)), fmt(D.remaining(p)), fmt(D.remaining(p) / 4)])); }
  const low = db.meds.filter(m => m.qty <= (m.min || 10)); return UI.table(['الصنف', 'المتوفر', 'مقترح الطلب'], low.slice(0, 15).map(m => [esc(m.name), m.qty, Math.max(20, (m.min || 10) * 3) - m.qty]), 'لا توجد أصناف تحتاج إعادة طلب');
}
const chatReply = t => {
  const db = Store.db, debt = db.purchases.reduce((a, p) => a + D.remaining(p), 0);
  if (/دين|ديون/.test(t)) return `إجمالي ديون الموردين: ${fmt(debt)} د.ع على ${db.purchases.filter(p => D.remaining(p) > 0).length} فاتورة.`;
  if (/طلب|الأكثر/.test(t)) { const c = {}; db.sales.forEach(s => s.items.forEach(i => c[i.name] = (c[i.name] || 0) + i.qty)); const top = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); return top.length ? 'الأكثر طلباً: ' + top.join('، ') : 'لا توجد مبيعات بعد.'; }
  if (/حالة|نظام/.test(t)) { const i = D.inv(); return `النظام يعمل بشكل سليم. ${i.total} صنف، ${i.low} منخفض، ${i.expired} منتهي، ${db.sales.length} عملية بيع.`; }
  return 'يمكنني مساعدتك في: ملخص الديون، الأصناف الأكثر طلباً، وحالة النظام.';
};
Pages.smart = {
  side(sub) {
    return UI.side({ tab: 'smart', icon: '✨', title: 'الخدمات الذكية', sub: 'أدوات التحليل', items: [{ id: 'overview', label: 'لوحة الخدمات', ico: '🧠' }, ...SMART_TOOLS.map(t => ({ id: t[0], label: t[2], ico: t[1] })), { id: 'soon1', label: 'التقارير التنبؤية (قريباً)', ico: '🔒' }, { id: 'soon2', label: 'تنبيهات الأسعار (قريباً)', ico: '🔒' }], cur: sub || 'overview' });
  },
  main(sub) {
    const db = Store.db, debt = db.purchases.reduce((a, p) => a + D.remaining(p), 0), t = SMART_TOOLS.find(x => x[0] === sub);
    if (t) return `<div class="page-head"><h2>${t[1]} ${t[2]}</h2></div><div class="card">${smartResult(sub)}</div>`;
    if (sub && sub.startsWith('soon')) return UI.empty('🔒', 'هذه الخدمة قادمة قريباً');
    return `<div class="page-head"><h2>لوحة الخدمات الذكية</h2></div><div class="grid g3" style="margin-bottom:14px">${UI.stat('💳', 'c-r', 'إجمالي الديون', cur(debt))}${UI.stat('📦', 'c-g', 'أصناف تحتاج طلب', db.meds.filter(m => m.qty <= (m.min || 10)).length)}${UI.stat('🧾', 'c-b', 'عمليات البيع', db.sales.length)}</div>
    <div class="grid g2">${SMART_TOOLS.map(x => `<a class="card qa" href="#/smart/${x[0]}"><div class="sico c-g">${x[1]}</div><div><b>${x[2]}</b><br><small style="color:var(--mu)">${x[3]}</small></div></a>`).join('')}</div>`;
  },
  after() {
    const msgs = App.draft.chat = App.draft.chat || [{ r: 'bot', t: 'مرحباً! أنا المساعد الذكي لنظام أوليفيا. كيف أساعدك؟' }];
    return `<aside class="chat"><div class="chat-head">🤖 <b>المساعد الذكي</b></div>    <div class="chat-msgs" id="chatBody">${msgs.map(m => `<div class="msg ${m.r === 'user' ? 'me' : 'bot'}">${esc(m.t)}</div>`).join('')}</div>
        <div class="chat-foot"><div class="chat-chips">${['ملخص الديون', 'الأصناف الأكثر طلباً', 'حالة النظام'].map(c => `<button type="button" data-act="chatSend" data-t="${c}">${c}</button>`).join('')}</div>
        <div style="display:flex;gap:6px"><input class="inp" id="chatIn" data-enter="chatEnter" placeholder="اكتب رسالتك..."><button class="btn primary" data-act="chatEnter">➤</button></div></div></aside>`;
  },
  mounted() { const b = $('#chatBody'); if (b) b.scrollTop = b.scrollHeight; }
};
Actions.chatSend = el => { const m = App.draft.chat = App.draft.chat || []; m.push({ r: 'user', t: el.dataset.t }, { r: 'bot', t: chatReply(el.dataset.t) }); App.render(); };
Actions.chatEnter = () => { const i = $('#chatIn'), t = (i.value || '').trim(); if (t) Actions.chatSend({ dataset: { t } }); };

/* ================= Help ================= */
const HELP = {
  sales: ['المبيعات ونقطة البيع', [['كيف أضيف خصماً على الفاتورة؟', 'من شاشة نقطة البيع اختر نسبة الخصم السريعة أو أدخل قيمة الخصم يدوياً (قيمة أو نسبة).'], ['كيف أعلّق فاتورة؟', 'اضغط على "فاتورة جديدة" وسيتم حفظ السلة الحالية تلقائياً في هذا الجهاز.'], ['لم يتم العثور على الباركود', 'تأكد من إضافة الصنف في المخزون بنفس الباركود أو ابحث بالاسم.'], ['كيف أغيّر الكمية؟', 'استخدم أزرار + و − أو اكتب الكمية مباشرة في خانة الكمية.'], ['ما هي أنواع الأدوية وألوانها؟', 'كل نوع دواء له لون مميز في الجدول (أقراص، شراب، حقن، كريم...).'], ['كيف أُرجع فاتورة؟', 'من سجلات المبيعات اضغط "إرجاع" وسيُعاد المخزون تلقائياً.']]],
  inv: ['المخزن والمخزون', [['كيف أضيف صنفاً جديداً؟', 'من المخزون ← إضافة صنف جديد وأدخل البيانات.'], ['كيف أتابع الأصناف المنتهية؟', 'من قسم المراقبة تظهر الأصناف المنتهية والقريبة من الانتهاء.']]],
  cash: ['الصندوق والمالية', [['كيف أودع أو أسحب نقداً؟', 'من الصندوق ← إجراءات سريعة (إيداع / سحب / ترحيل).']]],
  rep: ['التقارير والإحصائيات', [['كيف أحسب الأرباح؟', 'من مركز التقارير ← التقارير المالية واختر الفترة.']]],
  sup: ['الموردين والجهات الخارجية', [['كيف أسدد مورداً؟', 'من قائمة الموردين اضغط زر التسديد واختر المبلغ والصندوق.']]],
  set: ['إعدادات النظام', [['كيف أغيّر الوضع الليلي؟', 'من أيقونة الوضع في الشريط العلوي.'], ['كيف أعيد ضبط البيانات؟', 'اضغط زر إعادة الضبط في الشريط العلوي لاستعادة البيانات التجريبية.']]],
  keys: ['اختصارات لوحة المفاتيح', [['اختصارات نقطة البيع', 'Enter بعد إدخال الباركود لإضافة الصنف إلى السلة.']]],
  trouble: ['حل المشاكل الشائعة', [['البيانات لا تُحفظ', 'تأكد من تفعيل التخزين المحلي (localStorage) في المتصفح.']]],
  tips: ['نصائح للاستخدام الأمثل', [['نسخ احتياطي', 'صدّر المخزون بصيغة JSON بشكل دوري من شاشة المخزون.']]],
  net: ['الشبكة وربط الأجهزة', [['هل يعمل النظام بدون إنترنت؟', 'نعم، يعمل بالكامل محلياً ويحفظ البيانات في المتصفح.']]]
};
Pages.help = {
  side(sub) { return UI.side({ tab: 'help', icon: '❓', title: 'مركز المساعدة', sub: 'دليل سريع', items: [...Object.entries(HELP).map(([k, v]) => ({ id: k, label: v[0], ico: '📘' })), { id: 'system', label: 'إعدادات النظام والنسخ الاحتياطي', ico: '⚙' }], cur: sub || 'sales' }); },
  main(sub, arg, st) {
    const key = HELP[sub] ? sub : 'sales', q = (st.q || '').toLowerCase();
    const items = q ? Object.values(HELP).flatMap(h => h[1]).filter(f => (f[0] + f[1]).toLowerCase().includes(q)) : HELP[key][1];
    return `<div class="page-head"><h2>تصفح المواضيع</h2></div><div class="card" style="margin-bottom:14px">${UI.search('q', 'ابحث في المساعدة...', st)}</div><div class="grid g2">${items.map((f, i) => `<div class="card faq"><b>${esc(f[0])}</b><div class="faq-a" style="${st['o' + i] ? '' : 'display:none'};margin:8px 0">${esc(f[1])}</div><button class="btn sm green" data-act="faqToggle" data-i="${i}">${st['o' + i] ? 'إخفاء' : 'عرض التفاصيل'}</button></div>`).join('') || UI.empty('🔎', 'لا توجد نتائج')}</div>`;
  }
};
Actions.faqToggle = el => { const k = 'o' + el.dataset.i; App.state[k] = !App.state[k]; App.render(); };

/* ================= Employees ================= */
function empForm(e = {}) {
  return `<div class="frow">${UI.field('الاسم', 'name', { value: e.name, required: 1 })}${UI.field('اسم المستخدم', 'username', { value: e.username || '', required: 1 })}</div><div class="frow">${UI.field('المنصب', 'role', { value: e.role || '' })}${UI.field('الهاتف', 'phone', { value: e.phone || '' })}</div>${UI.field('الراتب', 'salary', { type: 'number', value: e.salary ?? 0, min: 0 })}${UI.field('الحالة', 'active', { options: [['1', 'نشط'], ['0', 'غير نشط']], value: e.active === false ? '0' : '1' })}`;
}
Pages.employees = {
  side(sub) { return UI.side({ tab: 'employees', icon: '👥', title: 'إدارة الموظفين', sub: 'الموظفون والرواتب', items: [{ id: 'overview', label: 'نظرة عامة', ico: '📊' }, { id: 'list', label: 'قائمة الموظفين', ico: '👥' }, { id: 'salaries', label: 'الرواتب', ico: '💰' }, { id: 'reports', label: 'التقارير', ico: '📈' }, { id: 'attendance', label: 'سجل الحضور', ico: '🗓' }, { id: 'users', label: 'المستخدمون والصلاحيات', ico: '🔐' }], cur: sub || 'overview', footer: '<button class="btn primary block" data-act="empAdd">＋ موظف جديد</button>' }); },
  main(sub) {
    const db = Store.db, es = db.employees, act = es.filter(e => e.active).length;
    if (sub === 'list') return `<div class="page-head"><h2>قائمة الموظفين</h2><button class="btn primary" data-act="empAdd">＋ موظف جديد</button></div>` + UI.table(['الاسم', 'المستخدم', 'المنصب', 'الهاتف', 'الراتب', 'الحالة', 'إجراءات'], es.map(e => [`<b>${esc(e.name)}</b>`, esc(e.username), esc(e.role || '-'), esc(e.phone || '-'), fmt(e.salary), e.active ? '<span class="badge b-g">نشط</span>' : '<span class="badge b-r">غير نشط</span>', `<button class="ibtn c-g" data-act="empEdit" data-id="${e.id}">✎</button><button class="ibtn c-r" data-act="empDel" data-id="${e.id}">🗑</button>`]));
    if (sub === 'salaries') return `<div class="page-head"><h2>الرواتب</h2></div>` + UI.table(['الموظف', 'الراتب', 'آخر صرف', 'إجراء'], es.map(e => [esc(e.name), fmt(e.salary), e.paid || '-', `<button class="btn sm green" data-act="empPay" data-id="${e.id}">صرف الراتب</button>`]));
    if (sub === 'reports') return `<div class="page-head"><h2>تقارير الموظفين</h2></div>` + UI.table(['الموظف', 'عدد العمليات', 'الراتب'], es.map(e => [esc(e.name), db.log.filter(l => l.emp === e.name).length, fmt(e.salary)]));
    if (sub === 'attendance') { const t = dstr(); return `<div class="page-head"><h2>سجل الحضور</h2><small>${t}</small></div>` + UI.table(['الموظف', 'اليوم', 'حضور', 'عدد أيام الحضور'], es.map(e => [esc(e.name), e.att[t] ? '<span class="badge b-g">حاضر</span>' : '<span class="badge b-o">لم يسجل</span>', `<button class="btn sm ${e.att[t] ? 'red' : 'green'}" data-act="empAtt" data-id="${e.id}">${e.att[t] ? 'إلغاء' : 'تسجيل حضور'}</button>`, Object.keys(e.att).length])); }
    const roles = {}; es.forEach(e => { const r = e.role || 'بدون منصب'; roles[r] = (roles[r] || 0) + 1; });
    return `<div class="page-head"><h2>إدارة الموظفين</h2></div><div class="grid g4" style="margin-bottom:14px">${UI.stat('👥', 'c-b', 'إجمالي الموظفين', es.length)}${UI.stat('✅', 'c-g', 'الموظفين النشطين', act, es.length ? Math.round(act / es.length * 100) + '%' : '')}${UI.stat('⛔', 'c-r', 'غير نشطين', es.length - act)}${UI.stat('🏷', 'c-p', 'المناصب', Object.keys(roles).length)}</div>
    <div class="grid g2"><div class="card"><b>توزيع المناصب</b>${Object.entries(roles).map(([r, n]) => `<div style="display:flex;justify-content:space-between;padding:8px 0"><span>${esc(r)}</span><span class="badge b-b">${n}</span></div>`).join('')}</div>
    <div class="card"><b>إجراءات سريعة</b><div class="grid g2" style="margin-top:10px"><button class="btn primary" data-act="empAdd">＋ إضافة موظف</button><a class="btn" href="#/employees/salaries">💰 الرواتب</a><a class="btn" href="#/employees/reports">📈 لوحة الأداء</a><a class="btn" href="#/employees/list">👥 قائمة الموظفين</a><a class="btn" href="#/employees/attendance">🗓 سجل الحضور</a></div></div></div>
    <div class="card" style="margin-top:14px"><b>أحدث الموظفين المضافين</b>${es.slice(0, 5).map(e => `<div style="display:flex;gap:10px;align-items:center;padding:8px 0"><span class="avt">${esc(e.name[0])}</span><span><b>${esc(e.name)}</b><br><small style="color:var(--mu)">${esc(e.role || 'بدون منصب')}</small></span></div>`).join('')}</div>`;
  }
};
Actions.empAdd = () => UI.modal({ title: 'موظف جديد', body: empForm(), onSubmit: v => { Store.db.employees.unshift({ id: 'e' + uid(), name: v.name.trim(), username: v.username, role: v.role, phone: v.phone, salary: Number(v.salary), active: v.active === '1', joined: dstr().slice(0, 7), paid: '', att: {} }); Store.log('إضافة موظف', v.name); save(); UI.toast('تمت الإضافة'); } });
Actions.empEdit = el => { const e = Store.db.employees.find(x => x.id === el.dataset.id); UI.modal({ title: 'تعديل موظف', body: empForm(e), onSubmit: v => { Object.assign(e, { name: v.name.trim(), username: v.username, role: v.role, phone: v.phone, salary: Number(v.salary), active: v.active === '1' }); Store.log('تعديل موظف', e.name); save(); } }); };
Actions.empDel = el => { const e = Store.db.employees.find(x => x.id === el.dataset.id); UI.confirm(`حذف الموظف ${esc(e.name)}؟`, () => { Store.db.employees = Store.db.employees.filter(x => x.id !== e.id); Store.log('حذف موظف', e.name); save(); }, 'حذف'); };
Actions.empPay = el => { const e = Store.db.employees.find(x => x.id === el.dataset.id); UI.modal({ title: 'صرف راتب ' + esc(e.name), ok: 'صرف', body: UI.field('المبلغ', 'amount', { type: 'number', value: e.salary, min: 1, required: 1 }) + UI.field('من صندوق', 'box', { options: Store.db.boxes.map(b => [b.id, b.name]) }), onSubmit: v => { const a = Number(v.amount); Store.cash(v.box, 'out', a, 'راتب ' + e.name); Store.db.expenses.unshift({ id: uid(), title: 'راتب ' + e.name, amount: a, date: dstr(), box: v.box }); e.paid = dstr(); Store.log('صرف راتب', `${e.name} - ${fmt(a)} د.ع`); save(); UI.toast('تم صرف الراتب'); } }); };
Actions.empAtt = el => { const e = Store.db.employees.find(x => x.id === el.dataset.id), t = dstr(); if (e.att[t]) delete e.att[t]; else e.att[t] = tstr(); Store.log('حضور موظف', e.name); save(); };

/* ================= Operations log ================= */
const LOG_RANGES = [['today', 'اليوم', 0, 0], ['yest', 'أمس', -1, -1], ['y2', 'أول أمس', -2, -2], ['week', 'هذا الأسبوع', -6, 0], ['lweek', 'الأسبوع الماضي', -13, -7], ['month', 'هذا الشهر', -29, 0], ['lmonth', 'الشهر الماضي', -59, -30], ['year', 'هذه السنة', -365, 0], ['all', 'الكل']];
function logRows(st) {
  const q = (st.q || '').toLowerCase(), r = LOG_RANGES.find(x => x[0] === (st.r || 'all')) || LOG_RANGES[8];
  let from = '0000', to = '9999'; if (r.length > 2) { from = dstr(r[2]); to = dstr(r[3]); }
  if (st.from) from = st.from; if (st.to) to = st.to;
  return Store.db.log.filter(l => (!st.type || st.type === 'all' || l.op === st.type) && l.date >= from && l.date <= to && (!q || (l.op + l.details + l.emp).toLowerCase().includes(q)));
}
Pages.log = {
  side(sub, arg, st) {
    const n = Store.db.log.length;
    return UI.side({ tab: 'log', icon: '📜', title: 'سجل العمليات', sub: 'تتبع نشاط النظام', items: [], extra: `<div class="grid g2" style="padding:0 12px"><div class="card" style="text-align:center"><b>${n}</b><br><small>الإجمالي</small></div><div class="card" style="text-align:center"><b>${logRows(st).length}</b><br><small>معروض</small></div></div>`, footer: '<button class="btn green block" data-act="refresh">⟳ تحديث</button><button class="btn red block" data-act="logPdf">📄 تصدير PDF</button><button class="btn green block" data-act="logCsv">📊 تصدير Excel</button><button class="btn block" style="background:#334155;color:#fff" data-act="logClear">🗑 مسح السجل</button>' });
  },
  main(sub, arg, st) {
    const rows = logRows(st), types = [...new Set(Store.db.log.map(l => l.op))];
    return `<div class="page-head"><h2>سجل العمليات</h2></div><div class="card"><div class="toolbar">${UI.search('q', 'بحث في السجل...', st)}<select class="sel" style="width:auto" data-change="logType"><option value="all">الكل</option>${types.map(t => `<option ${st.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="toolbar">${LOG_RANGES.map(r => `<span class="chip ${(st.r || 'all') === r[0] && !st.from && !st.to ? 'on' : ''}" data-act="logRange" data-r="${r[0]}">${r[1]}</span>`).join('')}</div>
    <div class="toolbar"><input class="inp" type="date" id="lf" value="${st.from || ''}" style="width:auto"><input class="inp" type="date" id="lt" value="${st.to || ''}" style="width:auto"><button class="btn primary" data-act="logDates">عرض</button></div>
    ${UI.table(['#', 'العملية', 'التاريخ', 'الوقت', 'الموظف', 'التفاصيل', 'الحالة'], rows.slice(0, 300).map((l, i) => [i + 1, esc(l.op), l.date, l.time, esc(l.emp), esc(l.details), `<span class="badge b-g">${esc(l.status)}</span>`]), 'لا توجد عمليات')}</div>`;
  }
};
Actions.logType = el => { App.state.type = el.value; App.render(); };
Actions.logRange = el => { App.state.r = el.dataset.r; App.state.from = ''; App.state.to = ''; App.render(); };
Actions.logDates = () => { App.state.from = $('#lf').value; App.state.to = $('#lt').value; App.render(); };
Actions.logCsv = () => UI.csv('operations-log.csv', [['العملية', 'التاريخ', 'الوقت', 'الموظف', 'التفاصيل', 'الحالة'], ...logRows(App.state).map(l => [l.op, l.date, l.time, l.emp, l.details, l.status])]);
Actions.logPdf = () => window.print();
Actions.logClear = () => UI.confirm('مسح سجل العمليات بالكامل؟', () => { Store.db.log = []; save(); }, 'مسح');
