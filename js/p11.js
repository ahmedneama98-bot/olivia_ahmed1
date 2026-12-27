/* Phases 5-10 UI: "الإدارة الذكية" tab - admin dashboard, finance & cash register, analytics, supplier price comparison/rating/split,
   purchase plan, security/approvals, OLIVIA AI manager, smart search/camera, notifications. All numbers come from js/erp.js over real data;
   every write goes through the service (Auth.call) so permissions are enforced server-side. */
(() => {
  const api = () => typeof Auth !== 'undefined' && Auth.apiMode;
  const can = k => typeof Auth === 'undefined' || Auth.can(k);
  const money = n => `<bdi>${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} د.ع</bdi>`;
  const ctx = () => ({ uid, date: dstr(), time: tstr() });

  if (!App.tabs.some(t => t[0] === 'erp')) App.tabs.push(['erp', 'الإدارة الذكية', '🧠', '#0e8f69', '#e3f6ef', '#bde7d6']);
  if (window.ROLES) ['manager', 'accountant', 'pharmacist'].forEach(r => { if (ROLES[r] && Array.isArray(ROLES[r].tabs) && !ROLES[r].tabs.includes('erp')) ROLES[r].tabs.push('erp'); });

  async function op(method, p) {
    let r;
    if (api()) r = await Auth.call(method, p);
    else {
      const db = Store.db, who = Ext.userName(), c = ctx();
      const f = { 'fin.op': () => Erp.finOp(db, p, who, c), 'shift.open': () => Erp.shiftOpen(db, p, who, c), 'shift.close': () => Erp.shiftClose(db, p, who, c), 'supplier.rate': () => Erp.rateOp(db, p, who, c), 'ops.decide': () => Erp.decideOp(db, p, who, c) }[method];
      r = f(); if (!r.error) Store.save();
    }
    if (r && r.error) UI.toast(r.error, 'err'); else App.render();
    return r;
  }
  async function query(v) {
    if (api()) { const r = await Auth.call('erp.query', v); return r && r.data; }
    const db = Store.db, P = ['cost.view', 'finance.view'].filter(can);
    return v.what === 'ask' ? Erp.ask(db, v.q, P) : v.what === 'report' ? Erp.dailyReport(db, P) : v.what === 'notifications' ? Erp.notifications(db, P) : v.what === 'recognize' ? Erp.recognize(db, v.texts) : Erp.search(db, v.q);
  }

  const ITEMS = [
    { id: 'dash', label: 'لوحة الإدارة', ico: '▦', perm: '' }, { id: 'finance', label: 'المالية والصندوق', ico: '💰', perm: 'finance.view' },
    { id: 'analytics', label: 'تحليلات المبيعات', ico: '📈', perm: 'cost.view' }, { id: 'prices', label: 'مقارنة الموردين', ico: '⚖', perm: 'finance.view' },
    { id: 'plan', label: 'خطة الشراء الذكية', ico: '🛒', perm: 'finance.view' }, { id: 'security', label: 'الأمان والاعتمادات', ico: '🛡', perm: 'finance.view' },
    { id: 'ai', label: 'مدير OLIVIA الذكي', ico: '🤖', perm: '' }, { id: 'search', label: 'البحث الذكي', ico: '🔎', perm: '' },
    { id: 'branches', label: 'الفروع', ico: '🏬', perm: 'finance.view' }, { id: 'notify', label: 'الإشعارات و واتساب', ico: '🔔', perm: '' }
  ];
  const vis = () => ITEMS.filter(i => !i.perm || can(i.perm));
  const card = (ico, label, val, href, hint) => `<a href="${href}" class="card stat" style="text-decoration:none;color:inherit"><div class="sico">${ico}</div><div class="lbl">${label}</div><div class="val">${val}</div>${hint ? `<span class="hint">${hint}</span>` : ''}</a>`;
  const sevB = s => `<span class="badge ${s === 'high' ? 'b-r' : s === 'medium' ? 'b-m' : 'b-g'}">${s === 'high' ? 'عالٍ' : s === 'medium' ? 'متوسط' : 'منخفض'}</span>`;
  const per = st => st.erpPer || 'month';
  const perBar = st => `<div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">${[['today', 'اليوم'], ['week', 'أسبوع'], ['month', 'شهر'], ['3m', '3 أشهر'], ['6m', '6 أشهر'], ['year', 'سنة']].map(([k, l]) => `<button class="btn ${per(st) === k ? 'primary' : ''}" data-act="erpPer" data-p="${k}">${l}</button>`).join('')}<span>من <input type="date" id="erpFrom" class="inp" value="${esc(st.erpFrom || '')}"> إلى <input type="date" id="erpTo" class="inp" value="${esc(st.erpTo || '')}"> <button class="btn" data-act="erpCustom">فترة مخصصة</button></span></div>`;
  const list = (title, rows, f, heads) => `<div class="card"><h4>${title}</h4>${UI.table(heads, rows.map(f), 'لا بيانات في هذه الفترة')}</div>`;

  Pages.erp = {
    side(sub) { return UI.side({ tab: 'erp', icon: '🧠', title: 'الإدارة الذكية', items: vis(), cur: sub || 'dash' }); },
    main(sub, arg, st) {
      sub = sub || 'dash'; const it = ITEMS.find(i => i.id === sub);
      if (!it || (it.perm && !can(it.perm))) return `<div class="card">${UI.empty('🔒', 'ليس لديك صلاحية لهذه الصفحة')}</div>`;
      return `<div class="phead"><h2>${it.ico} ${it.label}</h2></div>` + (PG[sub] || (() => ''))(st);
    }
  };
  const PG = {};

  PG.dash = st => {
    const db = Store.db, f = can('finance.view') ? Erp.financeSummary(db) : null, cv = can('cost.view');
    const inv = D.inv(), nt = Erp.notifications(db, ['cost.view', 'finance.view', 'stock.approve'].filter(can));
    const t = Erp.pnl(db, Erp.range('today')), pend = (db.approvals || []).filter(a => a.status === 'pending').length;
    return `<div class="grid g4">
      ${card('🧾', 'مبيعات اليوم', money(t.revenue), '#/erp/analytics', `${t.count} فاتورة`)}
      ${f && cv ? card('📈', 'صافي الربح (اليوم)', money(t.netProfit), '#/erp/analytics', 'بعد المصروفات والخصومات') : ''}
      ${f ? card('🗄', 'قيمة المخزون (بالتكلفة)', money(f.stock.cost), '#/inventory', 'بيع متوقع ' + Number(f.stock.expectedSale).toLocaleString('en-US')) : ''}
      ${f ? card('💵', 'النقد في الصناديق', money(f.cash.total), '#/erp/finance', f.accounts.list.length ? 'حسابات ' + Number(f.accounts.total).toLocaleString('en-US') : '') : ''}
      ${f ? card('🏢', 'ديون الموردين', money(f.supplierDebts), '#/suppliers') : ''}
      ${f ? card('👥', 'ديون الزبائن', money(f.customerDebts), '#/erp/finance') : ''}
      ${card('⚠', 'النواقص', inv.low, '#/inventory/forecast', 'منتهية: ' + inv.expired)}
      ${card('⏳', 'قريبة الانتهاء', inv.near, '#/inventory/batches')}
      ${f ? card('🤖', 'تنبيهات الذكاء', nt.length, '#/erp/security', pend ? pend + ' بانتظار اعتماد' : '') : card('🔔', 'تنبيهات', nt.length, '#/erp/notify')}
    </div>` + `<div class="card" style="margin-top:14px"><h4>🔔 إشعارات حالية</h4>${nt.length ? nt.map(n => `<p>${sevB(n.sev)} <a href="${n.link}"><b>${esc(n.title)}</b></a> — ${esc(n.text)}</p>`).join('') : '<p class="muted">لا توجد إشعارات.</p>'}</div>`;
  };

  PG.finance = st => {
    const db = Store.db, f = Erp.financeSummary(db), canM = can('finance.manage'), cv = can('cost.view');
    const shifts = db.shifts || [], open = shifts.filter(s => s.status === 'open'), box = db.boxes || [];
    let h = `<div class="grid g4">${card('🗄', 'المخزون بالتكلفة', money(f.stock.cost), '#/inventory')}${card('🏷', 'المخزون بسعر البيع', money(f.stock.expectedSale), '#/inventory', 'هامش متوقع ' + Number(f.stock.expectedMargin).toLocaleString('en-US'))}${card('💵', 'النقد', money(f.cash.total), '#/erp/finance')}${card('🏦', 'البنوك والمحافظ', money(f.accounts.total), '#/erp/finance')}${card('🏢', 'ديون الموردين', money(f.supplierDebts), '#/suppliers')}${card('👥', 'ديون الزبائن', money(f.customerDebts), '#/erp/finance')}${card('🏛', 'رأس المال (صافي الحركات)', money(f.capital), '#/erp/finance')}${cv ? card('📊', 'صافي الربح الفعلي (الشهر)', money(f.month.netProfit), '#/erp/analytics', 'إجمالي ' + Number(f.month.grossProfit).toLocaleString('en-US') + ' − مصروفات ' + Number(f.month.expenses).toLocaleString('en-US') + ' + إيرادات أخرى ' + Number(f.month.otherIncome).toLocaleString('en-US')) : ''}</div>`;
    h += `<div class="card" style="margin-top:14px"><h4>الصناديق</h4>${UI.table(['الصندوق', 'الرصيد'], f.cash.boxes.map(b => [esc(b.name), money(b.balance)]))}</div>`;
    h += `<div class="card"><h4>الحسابات البنكية والمحافظ</h4>${UI.table(['الحساب', 'النوع', 'الرصيد'], f.accounts.list.map(a => [esc(a.name), a.type === 'bank' ? 'بنك' : 'محفظة', money(a.balance)]), 'لا توجد حسابات')}</div>`;
    if (canM) h += `<div class="card"><h4>حركات مالية</h4><button class="btn" data-act="erpAcct">+ حساب بنكي / محفظة</button> <button class="btn" data-act="erpFin" data-k="capital-in">+ رأس مال</button> <button class="btn" data-act="erpFin" data-k="capital-out">سحب رأس مال</button> <button class="btn" data-act="erpFin" data-k="income">+ إيراد آخر</button> <button class="btn" data-act="erpFin" data-k="deposit">إيداع نقد في حساب</button> <button class="btn" data-act="erpFin" data-k="withdraw">سحب من حساب إلى الصندوق</button></div>`;
    h += `<div class="card"><h4>🧮 وردية الصندوق</h4>${canM ? `<button class="btn primary" data-act="erpShiftOpen">فتح وردية</button>` : ''}${UI.table(['الصندوق', 'الحالة', 'افتتاحي', 'المتوقع', 'المعدود', 'الفرق', 'فُتحت بواسطة', 'أُغلقت بواسطة', ''], shifts.slice(0, 30).map(s => { const t = s.status === 'open' ? Erp.shiftTotals(db, s) : null; return [esc(s.box), s.status === 'open' ? '<span class="badge b-g">مفتوحة</span>' : 'مغلقة', money(s.opening), money(t ? t.expected : s.expected), s.status === 'open' ? '—' : money(s.counted), s.status === 'open' ? '—' : `<b style="color:${s.diff ? 'var(--red,#c0392b)' : 'inherit'}">${money(s.diff)}</b>`, esc(s.openedBy), esc(s.closedBy || ''), s.status === 'open' && canM ? `<button class="btn" data-act="erpShiftClose" data-id="${s.id}">إغلاق وعدّ</button>` : '']; }), 'لا توجد ورديات')}</div>`;
    h += `<div class="card"><h4>سجل الحركات المالية</h4>${UI.table(['التاريخ', 'النوع', 'المبلغ', 'الصندوق/الحساب', 'ملاحظة', 'بواسطة'], (db.finTx || []).slice(0, 60).map(t => [esc(t.date + ' ' + t.time), esc({ 'capital-in': 'رأس مال', 'capital-out': 'سحب رأس مال', income: 'إيراد آخر', deposit: 'إيداع بنكي', withdraw: 'سحب بنكي' }[t.kind] || t.kind), money(t.amount), esc((box.find(b => b.id === t.boxId) || {}).name || (((db.accounts || []).find(a => a.id === t.accountId)) || {}).name || ''), esc(t.note || t.category || ''), esc(t.by)]), 'لا حركات')}</div>`;
    return h;
  };

  PG.analytics = st => {
    const a = Erp.analytics(Store.db, per(st), undefined, st.erpFrom && st.erpTo ? { from: st.erpFrom, to: st.erpTo } : undefined), tt = a.totals, pt = a.prevTotals;
    const delta = (c, p) => p ? ` <small>(${c >= p ? '▲' : '▼'} ${Math.abs(Math.round((c - p) / Math.abs(p) * 100))}%)</small>` : '';
    const rows = r => r.map(x => [esc(x.name), x.qty, money(x.revenue), money(x.cost), money(x.profit), x.margin + '%']);
    const H = ['الصنف', 'الكمية', 'المبيعات', 'التكلفة', 'الربح', 'الهامش'];
    const ser = Erp.series(Store.db, 'day', a.range.from, a.range.to), mx = Math.max(1, ...ser.map(s => s.revenue));
    return perBar(st) + `<div class="grid g4" style="margin-top:12px">${UI.stat('🧾', '', 'المبيعات', money(tt.revenue) + delta(tt.revenue, pt.revenue))}${UI.stat('💊', '', 'تكلفة البضاعة (مع البونص)', money(tt.cogs))}${UI.stat('📈', '', 'الربح الإجمالي', money(tt.grossProfit) + delta(tt.grossProfit, pt.grossProfit))}${UI.stat('💰', '', 'صافي الربح الفعلي', money(tt.netProfit) + delta(tt.netProfit, pt.netProfit), `خصومات ${tt.discounts} · مرتجعات ${tt.returns} · مصروفات ${tt.expenses}`)}</div>` +
      `<div class="card" style="margin-top:12px"><h4>المبيعات اليومية</h4><div style="display:flex;align-items:flex-end;gap:3px;height:120px">${ser.map(s => `<div title="${s.label}: ${s.revenue}" style="flex:1;min-width:4px;background:#0e8f69;border-radius:3px 3px 0 0;height:${Math.max(3, s.revenue / mx * 100)}%"></div>`).join('') || '<span class="muted">لا مبيعات</span>'}</div></div>` +
      list('🥇 الأكثر ربحاً', a.mostProfitable, x => rows([x])[0], H) + list('🥉 الأقل ربحاً', a.leastProfitable, x => rows([x])[0], H) + list('📦 الأعلى مبيعاً (كمية)', a.highVolume, x => rows([x])[0], H) + list('⛔ تُباع بخسارة', a.lossMaking, x => rows([x])[0], H) + list('💎 هامش ربح عالٍ', a.highMargin, x => rows([x])[0], H) +
      list('📈 مبيعاتها في ارتفاع', a.rising, x => [esc(x.name), x.pQty, x.qty], ['الصنف', 'الفترة السابقة', 'الحالية']) + list('📉 مبيعاتها في انخفاض', a.falling, x => [esc(x.name), x.pQty, x.qty], ['الصنف', 'الفترة السابقة', 'الحالية']) + list('🧊 بضاعة راكدة', a.dead.slice(0, 30), x => [esc(x.name), x.qty, x.daysSince === undefined || x.daysSince === null ? 'لم تُبع' : x.daysSince + ' يوم'], ['الصنف', 'الكمية', 'منذ آخر بيع']);
  };

  PG.prices = st => {
    const db = Store.db, hist = Erp.priceHistory(db), keys = [...new Set(hist.map(h => h.key))], rt = Erp.ratings(db);
    const cmps = keys.map(k => Erp.compare(db, k, hist)).filter(c => c.suppliers.length > 0);
    let h = `<div class="card"><h4>⚖ مقارنة الأسعار (التكلفة الفعلية للوحدة بعد البونص)</h4>${UI.table(['الصنف', 'الأرخص', 'السعر', 'آخر شراء', 'كل الموردين (آخر سعر / متوسط)'], cmps.map(c => [esc(c.name), esc(c.cheapest.supplier), money(c.cheapest.last), esc(c.cheapest.lastDate), c.suppliers.map(s => `${esc(s.supplier)}: ${s.last} / ${s.avg}`).join('<br>')]), 'سجّل فواتير شراء لإظهار المقارنة')}</div>`;
    h += `<div class="card"><h4>⭐ تقييم الموردين</h4>${UI.table(['المورد', 'السعر (تلقائي)', ...Object.values(Erp.FACTORS), 'أجور التوصيل', 'الإجمالي', ''], rt.map(r => [esc(r.supplier), r.parts.price === null ? '—' : r.parts.price, ...Object.keys(Erp.FACTORS).map(f => r.parts[f] === null || r.parts[f] === undefined ? '—' : r.parts[f]), money(r.deliveryFee), r.overall === null ? '—' : `<b>${r.overall}/5</b>` + (r.complete ? '' : ' <small>(جزئي)</small>'), can('finance.manage') ? `<button class="btn" data-act="erpRate" data-id="${r.supplierId}">تقييم</button>` : '']), 'لا موردين')}<p class="muted">السعر يُحسب تلقائياً من فواتيرك؛ باقي العوامل تدخلها يدوياً (1–5). التقييم الإجمالي يعتمد على العوامل المتوفرة فقط.</p></div>`;
    return h;
  };

  PG.plan = st => {
    const pl = Erp.purchasePlan(Store.db), sp = pl.split;
    return `<div class="note">${pl.note}</div><div class="card"><h4>📋 أصناف مقترحة (حسب المبيعات الفعلية)</h4>${UI.table(['الصنف', 'الكمية الحالية', 'أيام متبقية', 'المقترح', 'أرخص مورد', 'سعر الوحدة', 'الإجمالي', 'الأساس'], pl.rows.map(r => [esc(r.name), r.qty, r.daysLeft === null || r.daysLeft === undefined ? '—' : r.daysLeft, r.suggest, esc(r.supplier || '—'), money(r.unitCost), money(r.total), esc(r.basis)]), 'لا حاجة للشراء حالياً')}</div>` +
      (sp ? `<div class="card"><h4>🧩 توزيع مقترح على الموردين (مع أجور التوصيل)</h4>${sp.suppliers.map(s => `<p><b>${esc(s.supplier)}</b> — أجور توصيل ${money(s.fee)} — مجموع ${money(s.subtotal)}<br><small>${s.items.map(i => esc(i.name) + ' × ' + i.qty).join('، ')}</small></p>`).join('')}<p><b>الإجمالي شامل التوصيل:</b> ${money(sp.total)}${sp.singleSupplierBest ? ` <small>(أفضل مورد واحد: ${money(sp.singleSupplierBest.t)})</small>` : ''}</p></div>` : '');
  };

  PG.security = st => {
    const db = Store.db, an = Erp.anomalies(db), canA = can('ops.approve');
    const apv = (db.approvals || []).filter(a => a.type === 'op');
    return `<div class="card"><h4>⏳ طلبات الاعتماد (خصم زائد / إلغاء فاتورة / تغيير سعر)</h4>${UI.table(['الطلب', 'بواسطة', 'التاريخ', 'الحالة', ''], apv.slice(0, 60).map(a => [esc(a.label), esc(a.by), esc(a.date + ' ' + a.time), { pending: 'بانتظار', approved: a.used ? 'معتمد ومُستخدم' : 'معتمد', rejected: 'مرفوض' }[a.status], a.status === 'pending' && canA ? `<button class="btn primary" data-act="erpOpDecide" data-id="${a.id}" data-ok="1">اعتماد</button> <button class="btn" data-act="erpOpDecide" data-id="${a.id}" data-ok="0">رفض</button>` : '']), 'لا طلبات')}</div>` +
      `<div class="card"><h4>🚨 تنبيهات الشذوذ (آخر 30 يوماً)</h4>${UI.table(['الخطورة', 'التنبيه', 'المستخدم', 'التاريخ'], an.map(x => [sevB(x.severity), esc(x.text), esc(x.user || ''), esc(x.date || '')]), 'لا تنبيهات')}</div>` +
      `<div class="card"><h4>🧾 سجل التدقيق (تعديل الأسعار)</h4>${UI.table(['التاريخ', 'الصنف', 'القديم', 'الجديد', 'بواسطة'], (db.auditTrail || []).slice(0, 50).map(t => [esc(t.date + ' ' + t.time), esc(t.name), t.old, t.new, esc(t.by)]), 'لا تعديلات')}</div>`;
  };

  PG.ai = st => {
    const ex = ['شكد ربحنا اليوم؟', 'منو أفضل مورد؟', 'شنو نشتري باجر؟', 'ليش الربح نزل؟', 'شكد بعنا هالأسبوع؟', 'النواقص؟', 'الأدوية القريبة من الانتهاء؟', 'الديون؟'];
    return `<div class="note">أجيب فقط من بيانات النظام الحقيقية ووفق صلاحياتك. أقدّم توصيات فقط ولا أنفّذ شراءً أو دفعاً أو تغيير سعر.</div>
      <div class="card"><form id="aiForm" style="display:flex;gap:8px"><input class="inp" id="aiQ" style="flex:1" placeholder="اسأل OLIVIA…" autocomplete="off"><button class="btn primary" type="submit">اسأل</button></form><p>${ex.map(e => `<button class="btn" data-act="erpAsk" data-q="${e}">${e}</button>`).join(' ')}</p><div id="aiOut" class="card" style="min-height:48px">${esc(st.aiAns || '')}</div></div>
      <div class="card"><h4>📰 التقرير اليومي الذكي</h4><button class="btn" data-act="erpReport">إنشاء التقرير</button> <button class="btn" data-act="erpReportCopy">نسخ</button><pre id="aiRep" style="white-space:pre-wrap">${esc(st.aiRep || '')}</pre></div>`;
  };

  PG.search = st => `<div class="card"><input class="inp" id="smQ" placeholder="اسم / مادة فعالة / باركود / شركة / تصنيف / تركيز" value="${esc(st.smQ || '')}" style="width:100%"><p><button class="btn primary" data-act="erpSearch">بحث</button> <button class="btn" data-act="erpScan">📷 مسح باركود بالكاميرا</button></p><div id="smOut">${st.smOut || ''}</div><small class="muted">التعرف على العلبة بالكاميرا يقرأ الباركود فقط؛ عند عدم اليقين تُعرض الاحتمالات لتختار منها بنفسك.</small></div><video id="smVid" style="display:none;width:100%;max-width:420px"></video>`;

  PG.branches = st => { const r = Erp.branchReport(Store.db, undefined, per(st)); return `<div class="note">${r.enabled ? 'تعدد الفروع مفعّل.' : 'تعدد الفروع غير مفعّل — الصيدلية الحالية تعمل كفرع «الرئيسي». البنية جاهزة (branchId على الحركات) ويمكن تفعيلها لاحقاً دون التأثير على البيانات الحالية. المخزون لكل فرع غير مطبّق بعد.'}</div>` + perBar(st) + `<div class="card">${UI.table(['الفرع', 'المبيعات', 'الفواتير'], r.branches.map(b => [esc(b.name), money(b.revenue), b.count]))}</div>`; };

  PG.notify = st => {
    const nt = Erp.notifications(Store.db, ['cost.view', 'finance.view', 'stock.approve'].filter(can)), wa = (Store.db.settings || {}).whatsapp || {};
    return `<div class="card"><h4>🔔 الإشعارات</h4>${nt.map(n => `<p>${sevB(n.sev)} <a href="${n.link}"><b>${esc(n.title)}</b></a> — ${esc(n.text)}</p>`).join('') || '<p class="muted">لا شيء.</p>'}<button class="btn" data-act="erpNotifyAllow">تفعيل إشعارات سطح المكتب</button></div>` +
      (can('users.admin') ? `<div class="card"><h4>💬 واتساب (اختياري — معطّل افتراضياً)</h4><p class="muted">يُستخدم WhatsApp Cloud API الرسمي فقط. لا يُرسل شيء تلقائياً: الإرسال بزر يدوي من المدير. الرمز السري يُقرأ من متغير البيئة <bdi dir="ltr">OLIVIA_WA_TOKEN</bdi> على الجهاز ولا يُخزّن في البيانات.</p><label><input type="checkbox" id="waOn" ${wa.enabled ? 'checked' : ''}> تفعيل</label> <input class="inp" id="waPhone" dir="ltr" placeholder="رقم المستلم بصيغة دولية" value="${esc(wa.to || '')}"> <input class="inp" id="waId" dir="ltr" placeholder="Phone number ID" value="${esc(wa.phoneId || '')}"> <button class="btn" data-act="erpWaSave">حفظ</button> <button class="btn primary" data-act="erpWaSend" ${wa.enabled ? '' : 'disabled'}>إرسال التقرير اليومي الآن</button></div>` : '');
  };

  /* ---------- actions ---------- */
  const fld = UI.field;
  const boxOpts = () => (Store.db.boxes || []).map(b => [b.id, b.name]), acctOpts = () => (Store.db.accounts || []).map(a => [a.id, a.name]);
  Actions.erpPer = el => { App.state.erpPer = el.dataset.p; App.state.erpFrom = ''; App.state.erpTo = ''; App.render(); };
  Actions.erpCustom = () => { const f = document.getElementById('erpFrom').value, t = document.getElementById('erpTo').value; if (!f || !t) return UI.toast('حدد التاريخين', 'err'); App.state.erpFrom = f; App.state.erpTo = t; App.state.erpPer = 'custom'; App.render(); };
  Actions.erpAcct = () => UI.modal({ title: 'حساب جديد', body: fld('الاسم', 'name', { required: 1 }) + fld('النوع', 'type', { options: [['bank', 'بنك'], ['wallet', 'محفظة إلكترونية']] }) + fld('رصيد افتتاحي (رأس مال)', 'opening', { type: 'number', value: 0, min: 0 }), onSubmit: v => { op('fin.op', { kind: 'account-add', name: v.name, type: v.type, opening: Number(v.opening) }); return true; } });
  Actions.erpFin = el => {
    const k = el.dataset.k, T = { 'capital-in': 'إيداع رأس مال', 'capital-out': 'سحب رأس مال', income: 'إيراد آخر', deposit: 'إيداع نقد في حساب', withdraw: 'سحب من حساب إلى الصندوق' }[k], needAcct = k === 'deposit' || k === 'withdraw';
    UI.modal({ title: T, body: fld('المبلغ', 'amount', { type: 'number', required: 1, min: 1 }) + fld('الصندوق', 'boxId', { options: boxOpts() }) + (needAcct ? fld('الحساب', 'accountId', { options: acctOpts() }) : '') + (k === 'income' ? fld('التصنيف', 'category') : '') + fld('ملاحظة', 'note'), onSubmit: v => { op('fin.op', { kind: k, amount: Number(v.amount), boxId: v.boxId, accountId: v.accountId, category: v.category, note: v.note }); return true; } });
  };
  Actions.erpShiftOpen = () => UI.modal({ title: 'فتح وردية', body: fld('الصندوق', 'boxId', { options: boxOpts() }), onSubmit: v => { op('shift.open', { boxId: v.boxId }); return true; } });
  Actions.erpShiftClose = el => { const sh = (Store.db.shifts || []).find(s => s.id === el.dataset.id), t = Erp.shiftTotals(Store.db, sh); UI.modal({ title: 'إغلاق وردية ' + esc(sh.box), body: `<p>المتوقع: ${money(t.expected)} (افتتاحي ${money(sh.opening)} + وارد ${money(t.in)} − صادر ${money(t.out)})</p>` + fld('المبلغ المعدود فعلياً', 'counted', { type: 'number', required: 1, min: 0 }) + fld('ملاحظة', 'note'), onSubmit: v => { op('shift.close', { id: sh.id, counted: Number(v.counted), note: v.note }); return true; } }); };
  Actions.erpRate = el => UI.modal({ title: 'تقييم المورد (1–5)', body: Object.entries(Erp.FACTORS).map(([k, l]) => fld(l, k, { type: 'number', min: 1, max: 5 })).join('') + fld('أجور التوصيل', 'deliveryFee', { type: 'number', min: 0 }), onSubmit: v => { op('supplier.rate', { supplierId: el.dataset.id, ...v }); return true; } });
  Actions.erpOpDecide = el => UI.confirm(el.dataset.ok === '1' ? 'اعتماد العملية؟ سيُسمح للموظف بإعادة المحاولة مرة واحدة.' : 'رفض الطلب؟', () => op('ops.decide', { id: el.dataset.id, approve: el.dataset.ok === '1' }));
  Actions.erpAsk = async el => { const q = el.dataset.q || (document.getElementById('aiQ') || {}).value; if (!q) return; const r = await query({ what: 'ask', q }); App.state.aiAns = (r && r.answer) || 'لا إجابة'; const o = document.getElementById('aiOut'); if (o) o.textContent = App.state.aiAns; };
  Actions.erpReport = async () => { const r = await query({ what: 'report' }); App.state.aiRep = r ? r.text : ''; const o = document.getElementById('aiRep'); if (o) o.textContent = App.state.aiRep; };
  Actions.erpReportCopy = () => { if (navigator.clipboard && App.state.aiRep) navigator.clipboard.writeText(App.state.aiRep).then(() => UI.toast('تم النسخ')); };
  const showSearch = rows => { const o = document.getElementById('smOut'); if (o) o.innerHTML = UI.table(['الدواء', 'الباركود', 'الكمية', 'السعر'], rows.map(r => [esc(r.name), esc(r.barcode || ''), r.qty, money(r.price)]), 'لا نتائج'); };
  Actions.erpSearch = async () => { const q = document.getElementById('smQ').value; App.state.smQ = q; showSearch((await query({ what: 'search', q })) || []); };
  Actions.erpScan = async () => {
    if (!('BarcodeDetector' in window)) return UI.toast('المتصفح لا يدعم قراءة الباركود بالكاميرا؛ اكتب الباركود في الحقل', 'err');
    const v = document.getElementById('smVid'); let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch (e) { return UI.toast('تعذر فتح الكاميرا', 'err'); }
    v.srcObject = stream; v.style.display = 'block'; await v.play(); const det = new BarcodeDetector(), t0 = Date.now();
    const loop = async () => { if (Date.now() - t0 > 20000) return end(); const c = await det.detect(v).catch(() => []); if (c.length) { end(); const r = await query({ what: 'recognize', texts: c.map(x => x.rawValue) }); if (!r || !r.candidates.length) return UI.toast('لا يوجد دواء بهذا الباركود', 'err'); showSearch(r.candidates); if (r.needsConfirm) UI.toast('تأكد من الدواء الصحيح من القائمة'); return; } requestAnimationFrame(loop); };
    const end = () => { stream.getTracks().forEach(t => t.stop()); v.style.display = 'none'; }; loop();
  };
  Actions.erpNotifyAllow = () => { if (!('Notification' in window)) return UI.toast('غير مدعوم', 'err'); Notification.requestPermission().then(p => UI.toast(p === 'granted' ? 'تم التفعيل' : 'لم يُسمح')); };
  Actions.erpWaSave = () => { const s = Store.db.settings; s.whatsapp = { enabled: document.getElementById('waOn').checked, to: document.getElementById('waPhone').value.trim(), phoneId: document.getElementById('waId').value.trim() }; Store.log('إعدادات واتساب', s.whatsapp.enabled ? 'مفعّل' : 'معطّل'); Store.save(); App.render(); };
  Actions.erpWaSend = async () => {
    const wa = (Store.db.settings || {}).whatsapp || {}; if (!wa.enabled) return UI.toast('واتساب غير مفعّل', 'err');
    if (!api()) return UI.toast('الإرسال متاح من تطبيق سطح المكتب فقط', 'err');
    const r = await Auth.call('whatsapp.send', {}); UI.toast(r && r.error ? r.error : 'تم الإرسال', r && r.error ? 'err' : undefined);
  };
  document.addEventListener('submit', e => { if (e.target && e.target.id === 'aiForm') { e.preventDefault(); Actions.erpAsk({ dataset: {} }); } });

  /* non-blocking "cheaper supplier" alert on the receive form */
  setInterval(() => {
    const box = document.getElementById('rcv-item'), f = box && box.querySelector('[name=cost]'); if (!box || typeof Cat === 'undefined' || !can('finance.view')) return;
    const d = App.draft && App.draft.rcv; if (!d || !d.cur || !d.supplierId) return;
    const eff = Calc.line({ qty: Number((box.querySelector('[name=qty]') || {}).value) || 1, cost: Number(f.value) || 0, bonusQty: Number((box.querySelector('[name=bonusQty]') || {}).value) || 0, bonusPct: Number((box.querySelector('[name=bonusPct]') || {}).value) || 0 }).effCost;
    if (!(eff > 0)) return; const r = Erp.cheaper(Store.db, d.cur, d.supplierId, eff);
    let n = document.getElementById('cheapAlert'); if (!r.alert) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('div'); n.id = 'cheapAlert'; n.className = 'note'; f.closest('.field, div').after(n); }
    n.innerHTML = `💡 يوجد سعر أرخص: <b>${esc(r.cheapest.supplier)}</b> بتكلفة فعلية ${r.cheapest.last} (آخر شراء ${esc(r.cheapest.lastDate)}) مقابل ${r.current} الحالي — فرق ${r.diff} (${r.pct}%). تنبيه فقط.`;
  }, 1200);
})();
