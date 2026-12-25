/* p8: design-match pass — smart services (7 items, tools) and reports card sections */
(function () {
  const SOON = ['تحسين المخزون بالذكاء الاصطناعي', 'التنبؤ بانتهاء الصلاحية (قريباً)', 'إعادة الطلب التلقائي (قريباً)', 'تحليل ولاء المرضى (قريباً)', 'محرك التسعير الذكي (قريباً)', 'تتبع أسعار المنافسين (قريباً)', 'متنبئ الأمراض الموسمية (قريباً)'];
  const now = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())} ${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`; };
  const debts = () => {
    const m = {}, t = Date.now();
    Store.db.purchases.forEach(p => { const r = D.remaining(p); if (r <= 0) return; const n = D.supName(p.supplierId), age = Math.max(0, Math.round((t - new Date(p.date)) / 864e5)); const o = m[n] = m[n] || { name: n, bal: 0, age: 0 }; o.bal += r; o.age = Math.max(o.age, age); });
    return Object.values(m).sort((a, b) => b.bal - a.bal);
  };
  const cls = d => d > 90 ? ['قديمة', 'b-r'] : d > 60 ? ['متأخرة', 'b-o'] : ['تحتاج متابعة', 'b-b'];
  const demand = () => { const c = {}; let inv = 0; Store.db.sales.forEach(s => { inv++; s.items.forEach(i => c[i.name] = (c[i.name] || 0) + i.qty); }); return { rows: Object.entries(c).sort((a, b) => b[1] - a[1]), inv }; };
  const banner = (t, c) => `<div class="note" style="border-color:${c};background:${c}18;font-weight:700;margin-bottom:14px">${t}</div>`;

  Pages.smart.side = function (sub) {
    const it = [{ id: 'overview', label: 'لوحة الخدمات الذكية', ico: '🧠' }, { id: 'demand', label: 'أداة التنبؤ بالطلب', ico: '📈' }, { id: 'debt', label: 'تحليل عمر الديون', ico: '⏳' }, { id: 'follow', label: 'متابعة الأدوية', ico: '💊' }, { id: 'sched', label: 'جدولة الدفعات الذكية', ico: '📅' }, { id: 'opt', label: SOON[0], ico: '⭐' }, ...SOON.slice(1).map((l, i) => ({ id: 'soon' + i, label: l, ico: '⭐' }))];
    return UI.side({ tab: 'smart', icon: '✨', title: 'الخدمات الذكية', sub: 'Medical ERP Intelligence', items: it, cur: sub || 'overview' });
  };
  Pages.smart.main = function (sub, arg, st) {
    const db = Store.db, ds = debts(), tot = ds.reduce((a, x) => a + x.bal, 0), dm = demand();
    if (sub === 'demand') {
      const q = (st.q || '').toLowerCase(), rows = dm.rows.filter(r => r[0].toLowerCase().includes(q));
      return `<div class="page-head"><h2>أداة التنبؤ بالطلب</h2></div><div class="grid g4" style="margin-bottom:14px">${UI.stat('💊', 'c-g', 'عدد الأدوية المحسوبة', dm.rows.length)}${UI.stat('🧾', 'c-b', 'عدد الفواتير المحللة', dm.inv)}${UI.stat('🎯', 'c-o', 'نسبة دقة التنبؤ', '0.0%')}${UI.stat('🕒', 'c-p', 'آخر تحديث', now())}</div>
      <div class="card" style="margin-bottom:14px"><div class="toolbar"><button class="btn green" data-act="refresh">تحديث التنبؤ</button><button class="btn" data-act="exportDemand">تصدير النتائج</button><button class="btn" data-act="demandCfg">إعدادات التحليل</button>${UI.search('q','بحث عن دواء / باركود...',st)}</div><small style="color:var(--mu)">المصدر: خوارزمية محلية</small></div>
      <div class="card" style="margin-bottom:14px"><b>الخطة الاستراتيجية المقترحة</b> <span class="badge b-g">محلي</span><p style="color:var(--mu)">${rows.length ? 'يُنصح بإعادة طلب: ' + rows.slice(0, 3).map(r => esc(r[0])).join('، ') : 'لا توجد بيانات كافية لتوليد الخطة.'}</p></div>` +
        (rows.length ? UI.table(['الدواء', 'الكمية المباعة', 'الطلب المتوقع (30 يوم)'], rows.slice(0, 40).map(r => [esc(r[0]), r[1], Math.ceil(r[1] * 1.1)])) : UI.empty('📈', 'لا توجد بيانات مطابقة للفلاتر الحالية'));
    }
    if (sub === 'debt') {
      const c = [0, 1, 2].map(i => ds.filter(x => [0, 1, 2][cls(x.age)[1] === 'b-r' ? 0 : cls(x.age)[1] === 'b-o' ? 1 : 2] === i));
      const pill = (l, a, k) => `<span class="badge ${k}" style="padding:8px 14px">${l}: ${a.length} • ${fmt(a.reduce((s, x) => s + x.bal, 0))} د.ع</span>`;
      return `<div class="page-head"><h2>تحليل عمر الديون</h2></div><div class="card" style="margin-bottom:14px"><div class="toolbar"><button class="btn green" data-act="refresh">تحديث التحليل</button><small>آخر تحديث ${now()}</small></div><div class="toolbar">${pill('قديمة', c[0], 'b-r')}${pill('متأخرة', c[1], 'b-o')}${pill('تحتاج متابعة', c[2], 'b-b')}</div></div>` +
        UI.table(['#', 'المورد', 'الرصيد (د.ع)', 'العمر (يوم)', 'أيام التأخير', 'التصنيف'], ds.map((x, i) => [i + 1, esc(x.name), fmt(x.bal), x.age, x.age, `<span class="badge ${cls(x.age)[1]}">${cls(x.age)[0]}</span>`]), 'لا توجد ديون مفتوحة');
    }
    if (sub === 'follow') {
      const q = (st.q || '').toLowerCase(), m = q ? db.meds.filter(x => (x.name + (x.barcode || '')).toLowerCase().includes(q)).slice(0, 10) : [];
      return `<div class="page-head"><h2>متابعة الأدوية</h2></div><div class="card" style="margin-bottom:14px"><b>البحث عن دواء</b>${UI.search('q','الباركود أو اسم الدواء...',st)}</div>` +
        (m.length ? UI.table(['الدواء', 'المتوفر', 'مرات البيع', 'الكمية المباعة'], m.map(x => { const s = db.sales.filter(v => v.items.some(i => i.name === x.name)); return [esc(x.name), x.qty, s.length, s.reduce((a, v) => a + v.items.filter(i => i.name === x.name).reduce((b, i) => b + i.qty, 0), 0)]; })) : UI.empty('🔍', 'ابحث عن دواء لعرض سجل الحركات'));
    }
    if (sub === 'sched') {
      const liq = +(st.liq || 0); let left = liq;
      const plan = liq > 0 ? ds.map(x => { const p = Math.min(left, x.bal); left -= p; return [esc(x.name), fmt(x.bal), fmt(p)]; }).filter(r => r[2] !== '0.00') : [];
      return `<div class="page-head"><h2>جدولة الدفعات الذكية</h2></div><div class="card" style="margin-bottom:14px"><div class="toolbar"><label>السيولة المتاحة</label><input class="inp" type="number" data-model="liq" value="${st.liq || 0}" style="width:160px"><button class="btn green" data-act="refresh">إنشاء الخطة</button><button class="btn" disabled>تنفيذ الدفعات</button><button class="btn" data-act="liqFill">تحديث السيولة</button></div><small>آخر تحديث: ${now()}</small></div>` +
        (plan.length ? UI.table(['المورد', 'الدين', 'دفعة مقترحة'], plan) : UI.empty('📅', 'لا توجد بيانات كافية لإنشاء خطة دفعات حالياً.'));
    }
    if (sub === 'opt' || (sub && sub.startsWith('soon'))) return UI.empty('🔒', 'هذه الخدمة قادمة قريباً');
    const card = (ico, t, d, s, id, b) => `<div class="card"><div style="display:flex;gap:10px;align-items:center"><div class="sico c-g">${ico}</div><div><b>${t}</b><br><small style="color:var(--mu)">${d}</small></div></div><div class="note" style="margin:10px 0">${s}</div><a class="btn green" href="#/smart/${id}">${b}</a></div>`;
    return `<div class="page-head"><h2>لوحة الخدمات الذكية</h2></div><div class="card" style="margin-bottom:14px"><b>لوحة الخدمات الذكية</b><br><small style="color:var(--mu)">تحليلات عملية متكاملة للتنبؤ بالطلب، متابعة الديون، وجدولة دفعات الموردين.</small></div>
    <div class="grid g3" style="margin-bottom:14px">${UI.stat('📈', 'c-b', 'أداة التنبؤ — أصناف محللة', dm.rows.length)}${UI.stat('⏳', 'c-r', 'تحليل الديون — موردين بديون مفتوحة', ds.length)}${UI.stat('📅', 'c-g', 'خطة الدفعات — إجمالي مقترح', cur(0))}</div>
    <div class="grid g2">${card('📈', 'التنبؤ بالطلب', 'توقع الأصناف المطلوبة بناءً على المبيعات', `${dm.rows.length} صنف • ${dm.inv} فاتورة`, 'demand', 'فتح الأداة')}${card('⏳', 'تحليل عمر الديون', 'تصنيف ديون الموردين حسب المدة', `${ds.length} مورد • ${fmt(tot)} د.ع`, 'debt', 'فتح التحليل')}${card('📅', 'جدولة الدفعات الذكية', 'اقتراح جدول تسديد للديون', 'حسب السيولة المتاحة', 'sched', 'فتح الأداة')}${card('🎯', 'تحسين المخزون بالذكاء الاصطناعي', 'اقتراح كميات إعادة الطلب', 'قريباً', 'opt', 'فتح الأداة')}</div>`;
  };
  Actions.refresh = () => App.render();
  Actions.liqFill = () => App.render();
  Actions.exportDemand = () => UI.csv('demand.csv', [['الدواء', 'الكمية']].concat(demand().rows));
  Actions.demandCfg = () => UI.toast('الفترة الحالية: 30 يوم');

  const rc = (t, d, c, h, b) => `<a class="card qa" href="${h}" style="border-top:4px solid ${c};display:block"><b>${t}</b>${b ? ` <span class="badge b-b">${b}</span>` : ''}<br><small style="color:var(--mu)">${d}</small></a>`;
  const SECT = {
    inventory: ['تقارير المخزون — تتبع حالة الأدوية والمخزون', '#16a34a', [['حالة المخزون الكاملة', 'عرض كامل للمخزون', '#16a34a', '#/reports/invfull'], ['الأدوية المنتهية وقريبة الانتهاء', 'متابعة الصلاحية', '#dc2626', '#/reports/invfull'], ['تقرير الأكثر مبيعاً', 'الأصناف الأعلى مبيعاً', '#eab308', '#/reports/profit']]],
    financial: ['التقارير المالية — تحليل الإيرادات والمصاريف والأرباح', '#3b5bdb', [['كشف الحركات المالية', 'حركة النقد التفصيلية', '#3b5bdb', '#/cash/reports', 'جديد'], ['تقرير المبيعات المالي', 'إيرادات المبيعات', '#16a34a', '#/reports/fin'], ['تقرير المشتريات', 'فواتير الموردين', '#8b5cf6', '#/purchases'], ['الأرباح والخسائر', 'صافي الربح', '#f97316', '#/reports/fin'], ['حركة الصندوق', 'إيداع وسحب', '#06b6d4', '#/cash'], ['تقرير المصاريف', 'المصاريف التشغيلية', '#dc2626', '#/purchases']]],
    credit: ['تقارير الآجل', '#eab308', [['تقرير البيع بالآجل', 'الفواتير الآجلة', '#eab308', '#/reports/creditlist'], ['حسابات العملاء', 'أرصدة العملاء', '#f97316', '#/reports/creditlist'], ['المستحقات المتأخرة', 'ديون متأخرة', '#dc2626', '#/reports/creditlist']]],
    staff: ['تقارير الموظفين والنظام', '#ec4899', [['سجل العمليات', 'نشاط النظام', '#3b5bdb', '#/log']]]
  };
  const oldMain = Pages.reports.main;
  Pages.reports.side = function (sub) {
    return UI.side({ tab: 'reports', icon: '📊', title: 'مركز التقارير', sub: 'التقارير والتحليلات', items: [['overview', 'نظرة عامة', '📊'], ['inventory', 'تقارير المخزون', '📦'], ['financial', 'التقارير المالية', '💰'], ['credit', 'تقارير الآجل', '🕘'], ['staff', 'الموظفين والنظام', '👥']].map(x => ({ id: x[0], label: x[1], ico: x[2] })), cur: sub || 'overview' });
  };
  Pages.reports.main = function (sub, arg, st) {
    const map = { fin: 'financial', creditlist: 'credit', profit: 'profit', invfull: 'inventory' };
    if (map[sub] || sub === 'profit') return oldMain.call(this, map[sub] || sub, arg, st);
    if (SECT[sub] && !arg) { const s = SECT[sub]; return `<div class="page-head"><h2>مركز التقارير</h2></div>${banner(s[0], s[1])}<div class="grid g3">${s[2].map(c => rc(c[0], c[1], c[2], c[3], c[4])).join('')}</div>`; }
    return oldMain.call(this, sub, arg, st);
  };
})();
