/* Skin 2 — integrated page design (banner + action pills + KPI cards) applied on top of the existing pages.
   Original page render code is untouched; settings.uiStyle === 'classic' disables everything here. */
(function () {
  const IC = window.DashIC || {};
  const f0 = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const money = n => `<bdi>${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} د.ع</bdi>`;
  const on = () => (Store.db.settings.uiStyle || 'new') === 'new';
  const btn = (cls, ico, label, attrs) => attrs.startsWith('#') ? `<a class="sk-pill ${cls}" href="${attrs}">${IC[ico] || ''}${label}</a>` : `<button class="sk-pill ${cls}" ${attrs}>${IC[ico] || ''}${label}</button>`;

  /* ---- new route: المبيعات ---- */
  const salesTab = ['sales', 'المبيعات', '🧾', '#7c3aed', '#efe8ff', '#d9c8ff'];
  if (!App.tabs.some(t => t[0] === 'sales')) { const i = App.tabs.findIndex(t => t[0] === 'patients'); App.tabs.splice(i + 1, 0, salesTab); }
  if (window.ROLES) ['pharmacist', 'accountant'].forEach(r => { if (ROLES[r] && Array.isArray(ROLES[r].tabs) && !ROLES[r].tabs.includes('sales')) ROLES[r].tabs.push('sales'); });

  const PAGE = 8;
  const payLabel = s => s.type === 'credit' ? '<span class="sk-tag o">آجل / حساب</span>' : '<span class="sk-tag g">نقدي (كاش)</span>';
  const statusLabel = s => s.returned ? '<span class="sk-tag r">مرتجعة</span>' : (s.type === 'credit' && !s.paid) ? '<span class="sk-tag y">معلقة</span>' : '<span class="sk-tag g">مكتملة</span>';
  function filterSales(st) {
    const q = (st.sq || '').trim().toLowerCase(), per = st.sper || '';
    const d0 = dstr(), pf = per === 'today' ? d => d === d0 : per === 'yest' ? d => d === dstr(-1) : per === 'week' ? d => d >= dstr(-6) && d <= d0 : per === 'month' ? d => d.slice(0, 7) === d0.slice(0, 7) : () => true;
    return Store.db.sales.filter(s => pf(s.date) &&
      (!q || String(s.no).includes(q) || (s.customer || '').toLowerCase().includes(q) || s.date.includes(q)) &&
      (!st.spay || (st.spay === 'credit' ? s.type === 'credit' : s.type !== 'credit')) &&
      (!st.sst || (st.sst === 'returned' ? s.returned : st.sst === 'pending' ? (!s.returned && s.type === 'credit' && !s.paid) : (!s.returned && !(s.type === 'credit' && !s.paid)))));
  }
  Pages.sales = {
    side() { return ''; },
    main(sub, arg, st) {
      const list = filterSales(st), pages = Math.max(1, Math.ceil(list.length / PAGE)), pg = Math.min(Math.max(1, +st.spg || 1), pages);
      const rows = list.slice((pg - 1) * PAGE, pg * PAGE);
      const chip = (k, l) => `<span class="sk-chip ${(st.sper || '') === k ? 'on' : ''}" data-act="setSt" data-k="sper" data-v="${k}">${l}</span>`;
      const sel = (k, opts) => `<select class="sk-sel" data-model="${k}">${opts.map(o => `<option value="${o[0]}" ${(st[k] || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
      const body = rows.map(s => `<tr><td><b>#${String(s.no).padStart(6, '0')}</b></td><td>${esc(s.customer)}</td><td dir="ltr" style="text-align:right">${s.date} - ${s.time}</td><td>${s.items.length} ${s.items.length > 2 ? 'مواد' : 'مادة'}</td><td><b>${money(s.total)}</b></td><td>${payLabel(s)}</td><td>${statusLabel(s)}</td>
        <td class="sk-acts"><button class="sk-mini" data-act="receipt" data-id="${s.id}">عرض</button><button class="sk-mini" data-act="receipt" data-id="${s.id}">طباعة</button>${s.returned ? '' : `<button class="sk-mini" data-act="saleReturn" data-id="${s.id}">إرجاع</button>`}</td></tr>`).join('');
      const pgs = []; for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - pg) <= 1) pgs.push(i); else if (pgs[pgs.length - 1] !== '…') pgs.push('…');
      return `<div class="sk-card"><div class="sk-filters"><div class="sk-search">${IC.cal ? '' : ''}<input id="q-sq" data-model="sq" value="${esc(st.sq || '')}" placeholder="ابحث عن رقم الفاتورة، اسم العميل، أو التاريخ..."></div>
        ${chip('today', 'اليوم')}${chip('yest', 'أمس')}${chip('week', 'آخر 7 أيام')}${chip('month', 'هذا الشهر')}
        ${sel('spay', [['', 'طريقة الدفع: الكل'], ['cash', 'نقدي'], ['credit', 'آجل / حساب']])}${sel('sst', [['', 'حالة الفاتورة: الكل'], ['done', 'مكتملة'], ['pending', 'معلقة'], ['returned', 'مرتجعة']])}
        <button class="sk-mini" data-act="skReset">إعادة تعيين</button></div>
        <div class="tw"><table class="sk-table"><thead><tr><th>رقم الفاتورة</th><th>العميل / المريض</th><th>التاريخ والوقت</th><th>عدد المواد</th><th>الإجمالي</th><th>طريقة الدفع</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${body || `<tr><td colspan="8">${UI.empty('🧾', 'لا توجد مبيعات مطابقة')}</td></tr>`}</tbody></table></div>
        <div class="sk-pager"><span>عرض ${list.length ? (pg - 1) * PAGE + 1 : 0}-${Math.min(pg * PAGE, list.length)} من أصل ${f0(list.length)} فاتورة</span><div>
        <button class="sk-pg" ${pg <= 1 ? 'disabled' : ''} data-act="skPage" data-v="${pg - 1}">السابق</button>${pgs.map(p => p === '…' ? '<span>…</span>' : `<button class="sk-pg ${p === pg ? 'on' : ''}" data-act="skPage" data-v="${p}">${p}</button>`).join('')}<button class="sk-pg" ${pg >= pages ? 'disabled' : ''} data-act="skPage" data-v="${pg + 1}">التالي</button></div></div></div>`;
    }
  };
  Actions.skPage = el => { App.state.spg = +el.dataset.v; App.render(); };
  Actions.skReset = () => { ['sq', 'sper', 'spay', 'sst', 'spg'].forEach(k => delete App.state[k]); App.render(); };

  /* ---- support tickets (user data, starts empty) ---- */
  const tickets = () => Store.db.tickets = Store.db.tickets || [];
  const TST = { open: ['مفتوحة', 'y'], solved: ['محلولة', 'g'], done: ['مكتملة', 'g'] };
  const faqs = [['كيف أربط قارئ الباركود الجديد؟', 'وصّل القارئ بمنفذ USB ثم افتح نقطة البيع؛ يعمل كلوحة مفاتيح ويضيف الصنف عند الضغط على Enter.'], ['كيف أفعّل النسخ الاحتياطي؟', 'من الأنشطة والدعم ← إعدادات النظام والنسخ الاحتياطي ← تصدير نسخة (JSON).'], ['كيف أضيف مستخدماً جديداً وأحدد صلاحياته؟', 'من شاشة الموظفين ← المستخدمون والصلاحيات.']];
  function supportMain(st) {
    const tk = tickets(), open = tk.filter(t => t.status === 'open').length;
    const rows = tk.map(t => `<tr><td><b>#TKT-${t.no}</b></td><td>${esc(t.title)}</td><td>${esc(t.cat)}</td><td>${t.date}</td><td><span class="sk-tag ${TST[t.status][1]}">${TST[t.status][0]}</span></td><td class="sk-acts">${t.status === 'open' ? `<button class="sk-mini" data-act="tkClose" data-id="${t.id}">تحديد كمحلولة</button>` : ''}<button class="sk-mini" data-act="tkDel" data-id="${t.id}">حذف</button></td></tr>`).join('');
    return `<div class="sk-two"><div class="sk-card"><div class="sk-tabs"><span class="on">تذاكر الدعم والطلبات</span></div>
      <table class="sk-table"><thead><tr><th>رقم الدعم</th><th>الشعار</th><th>التصنيف</th><th>التاريخ</th><th>الأداء</th><th>الحلول</th></tr></thead><tbody>${rows || `<tr><td colspan="6">${UI.empty('🎧', 'لا توجد تذاكر دعم — افتح تذكرة جديدة عند الحاجة')}</td></tr>`}</tbody></table>
      <h3 class="sk-h3">الأسئلة الشائعة ودليل الحلول</h3>${faqs.map((f, i) => `<div class="sk-faq" data-act="skFaq" data-i="${i}"><b>${f[0]}</b><span>${st['f' + i] ? '⌃' : '⌄'}</span></div>${st['f' + i] ? `<p class="sk-faqa">${f[1]}</p>` : ''}`).join('')}</div>
      <div class="sk-col"><div class="sk-card"><h3 class="sk-h3">أرقام الدعم الفني السريع</h3><p>الدعم الهاتفي: <bdi>07701234567</bdi></p><p>واتساب الدعم: <bdi>07801234567</bdi></p><p>ساعات العمل: 24/7 طوال أيام الأسبوع</p></div></div></div><span hidden>${open}</span>`;
  }
  Actions.skFaq = el => { const k = 'f' + el.dataset.i; App.state[k] = !App.state[k]; App.render(); };
  Actions.tkAdd = () => UI.modal({ title: 'فتح تذكرة دعم جديدة', ok: 'إرسال', body: UI.field('عنوان المشكلة', 'title', { required: 1 }) + UI.field('التصنيف', 'cat', { options: [['دعم فني - هاردوير', 'دعم فني - هاردوير'], ['استفسار عام', 'استفسار عام'], ['طلب ميزة', 'طلب ميزة'], ['خطأ في النظام', 'خطأ في النظام']] }),
    onSubmit: v => { const t = tickets(); t.unshift({ id: 't' + uid(), no: 4800 + t.length + 1, title: v.title.trim(), cat: v.cat, date: dstr(), status: 'open' }); Store.log('فتح تذكرة دعم', v.title); save(); UI.toast('تم إنشاء التذكرة'); } });
  Actions.tkClose = el => { const t = tickets().find(x => x.id === el.dataset.id); if (t) { t.status = 'solved'; Store.log('إغلاق تذكرة دعم', 'TKT-' + t.no); save(); } };
  Actions.tkDel = el => UI.confirm('حذف التذكرة؟', () => { Store.db.tickets = tickets().filter(x => x.id !== el.dataset.id); save(); }, 'حذف');
  wrapMain('help', { '': (s, a, st) => supportMain(st) });
  sideLink('help', [['', 'التذاكر والأسئلة الشائعة', '🎧']]);

  /* ---- smart services cards ---- */
  const smartOn = () => Store.db.settings.smartOn = Store.db.settings.smartOn || {};
  function smartMain() {
    const so = smartOn();
    return `<div class="sk-cards">${SMART_TOOLS.map(x => { const act = so[x[0]] !== false; return `<div class="sk-svc"><div class="h"><span class="sw ${act ? 'on' : ''}" data-act="smartToggle" data-id="${x[0]}"></span><h4>${x[2]}</h4><i>${x[1]}</i></div><p>${x[3]}</p><div class="f"><a class="sk-mini" href="#/smart/${x[0]}">فتح الأداة</a><span class="sk-tag ${act ? 'g' : ''}">${act ? '● نشط' : 'متوقف'}</span></div></div>`; }).join('')}</div>`;
  }
  Actions.smartToggle = el => { const so = smartOn(); so[el.dataset.id] = so[el.dataset.id] === false; Store.save(); App.render(); };
  wrapMain('smart', { '': smartMain, overview: smartMain });

  /* ---- banner + KPIs ---- */
  let curTab = '';
  const COL = { g: '#10b981', b: '#3b82f6', p: '#8b5cf6', o: '#f59e0b', r: '#ef4444' };
  function series() {
    const db = Store.db, src = curTab === 'purchases' ? db.purchases : db.sales, out = [];
    for (let i = 6; i >= 0; i--) { const d = dstr(-i); out.push(src.filter(x => x.date === d && !x.returned).reduce((a, x) => a + (x.total || 0), 0)); }
    return out;
  }
  function spark(cls) {
    const s = series(), mx = Math.max(1, ...s);
    return `<svg class="sk-spark" viewBox="0 0 70 34" aria-hidden="true">${s.map((v, i) => { const h = Math.max(3, v / mx * 30); return `<rect x="${i * 10}" y="${34 - h}" width="6" height="${h}" rx="2" fill="${COL[cls]}" opacity="${.35 + i * .09}"/>`; }).join('')}</svg>`;
  }
  const kp = (cls, ico, label, val, hint) => `<div class="sk-kpi ${cls}"><div class="ki">${IC[ico] || ''}</div><div class="kb"><div class="kl">${label}</div><div class="kv">${val}</div>${hint ? `<small>${hint}</small>` : ''}</div>${spark(cls)}</div>`;  const CFG = {
    pos: { t: 'نقطة البيع', s: 'الكاشير والباركود وفواتير البيع', ico: 'cart', noImg: 1, badge: 'ورديتك مفتوحة', pills: [],
      k() { const T = D.profit(D.period('today')); return [kp('g', 'chart', 'مبيعات اليوم', money(T.revenue), 'إجمالي مبيعات اليوم'), kp('b', 'receipt', 'فواتير اليوم', f0(T.count) + ' فاتورة', ''), kp('p', 'cart', 'متوسط الفاتورة', money(T.count ? T.revenue / T.count : 0), 'لليوم'), kp('o', 'safe', 'الرصيد في الخزينة', money(Store.box('main').balance), 'الخزينة الرئيسية')]; } },
    sales: { t: 'المبيعات', s: 'إدارة فواتير ومبيعات الصيدلية', ico: 'cart', badge: 'نشط', pills: [['blue', 'cart', 'بيع جديد', '#/pos'], ['amber', 'refresh', 'إضافة مرتجع', '#/cash/sales'], ['gray', 'doc', 'تصدير تقرير', 'data-act="exportCsv" data-name="sales"']],
      k() { const T = D.profit(D.period('today')), M = D.profit(D.period('month')), rs = Store.db.sales.filter(s => s.returned); return [kp('g', 'chart', 'إجمالي المبيعات', money(T.revenue), 'إجمالي مبيعات اليوم'), kp('b', 'receipt', 'عدد الفواتير', f0(T.count) + ' فاتورة', f0(Store.db.sales.length) + ' عملية مسجلة'), kp('r', 'refresh', 'المرتجعات', money(rs.reduce((a, s) => a + s.total, 0)), f0(rs.length) + ' فواتير مسترجعة'), kp('p', 'trend', 'صافي الأرباح', money(M.net), 'هذا الشهر')]; } },
    purchases: { t: 'المشتريات والدفعات', s: 'إدارة فواتير الشراء، حسابات الموردين والدفعات المالية', ico: 'cart', pills: [['green', 'cart', 'فاتورة شراء جديدة', 'data-act="purAdd"'], ['blue', 'users', 'إضافة مورد', 'data-act="supAdd"'], ['amber', 'doc', 'تقرير المشتريات', '#/purchases/invoices']],
      k() { const p = Store.db.purchases, tot = p.reduce((a, x) => a + x.total, 0), rem = p.reduce((a, x) => a + D.remaining(x), 0); return [kp('g', 'cart', 'إجمالي المشتريات', money(tot), 'إجمالي فواتير الفترة'), kp('p', 'coins', 'المدفوع للموردين', money(tot - rem), 'إجمالي الدفعات المسددة'), kp('o', 'warn', 'الديون المتبقية', money(rem), 'مستحقات للموردين'), kp('r', 'doc', 'فواتير قيد الانتظار', f0(p.filter(x => D.remaining(x) > 0).length) + ' فاتورة', 'بانتظار السداد والتدقيق')]; } },
    inventory: { t: 'المخزن والمستودع', s: 'قائمة الأصناف والكميات وتواريخ الانتهاء', ico: 'box', badge: 'متصل - مباشر', pills: [['green', 'pill', 'إضافة دواء', 'data-act="medAdd"'], ['blue', 'doc', 'جرد المخزن', '#/inventory'], ['purple', 'pill', 'صور الأدوية', '#/images'], ['white', 'refresh', 'تحديث البيانات', 'data-act="refresh"']],
      k() { const i = D.inv(); return [kp('b', 'pill', 'إجمالي الأصناف', f0(i.total) + ' دواء', f0(Store.db.meds.length) + ' في المخزن'), kp('g', 'box', 'الكمية الكلية بالمستودع', f0(i.units) + ' عبوة', ''), kp('o', 'warn', 'مخزون منخفض / حرج', f0(i.low) + ' دواء', 'بحاجة لإعادة طلب'), kp('r', 'clock', 'منتهية الصلاحية / قريبة الانتهاء', f0(i.expired) + ' منتهي', f0(i.near) + ' قريبة الانتهاء')]; } },
    catalog: { t: 'دليل الأدوية', s: 'دليل الأدوية الشامل والبدائل', ico: 'pill', pills: [['blue', 'pill', 'إضافة دواء جديد', 'data-act="catAdd"'], ['green', 'doc', 'استيراد دليل الأدوية', '#/catalog/import'], ['purple', 'users', 'تصدير', 'data-act="exportCsv" data-name="catalog"']],
      k() { const a = Cat.all(), wi = a.filter(c => c.ingredient || c.generic).length, stocked = Store.db.meds.length; return [kp('g', 'pill', 'إجمالي الأدوية المسجلة', f0(a.length) + ' صنف', ''), kp('p', 'doc', 'لها مادة فعالة', f0(wi) + ' دواء', ''), kp('o', 'warn', 'بدون مادة فعالة', f0(a.length - wi) + ' دواء', 'تحتاج إدخال/مراجعة'), kp('b', 'box', 'متوفرة في المخزن', f0(stocked) + ' صنف', '')]; } },
    suppliers: { t: 'إدارة الموردين والشركات الدوائية', s: 'قاعدة بيانات الموردين، الحسابات، ومواعيد التوريد', ico: 'users', pills: [['blue', 'users', 'إضافة مورد جديد', 'data-act="supAdd"'], ['green', 'coins', 'سجل الدفعات', '#/purchases/invoices'], ['amber', 'chart', 'تقييم الموردين', '#/suppliers']],
      k() { const s = Store.db.suppliers, rem = Store.db.purchases.reduce((a, x) => a + D.remaining(x), 0), last = Store.db.purchases[0]; return [kp('p', 'users', 'إجمالي الموردين', f0(s.length) + ' مورد', ''), kp('g', 'trend', 'الموردون النشطون', f0(new Set(Store.db.purchases.map(p => p.supplierId)).size), 'تم التعامل معهم'), kp('o', 'warn', 'إجمالي المستحقات', money(rem), 'إجمالي المبلغ المتاح'), kp('r', 'box', 'آخر فاتورة شراء', last ? last.date : '—', last ? D.supName(last.supplierId) : 'لا توجد فواتير')]; } },
    patients: { t: 'إدارة المراجعين والمرضى', s: 'ملفات المرضى، سجل الوصفات، الحسابات الآجلة، وبرامج الولاء', ico: 'users', pills: [['blue', 'users', 'إضافة مراجع جديد', 'data-act="patAdd"'], ['purple', 'doc', 'سجل الوصفات الطبية', '#/patients'], ['amber', 'coins', 'حسابات الآجل', '#/patients']],
      k() { const p = Store.db.patients, cr = db_credit(), pts = p.reduce((a, x) => a + (x.points || 0), 0); return [kp('p', 'users', 'إجمالي المراجعين', f0(p.length) + ' مراجع', ''), kp('g', 'trend', 'مراجعون بمشتريات', f0(p.filter(x => (x.spent || 0) > 0).length) + ' مراجع', ''), kp('o', 'doc', 'حسابات الآجل النشطة', f0(cr) + ' حساب', 'عملاء لديهم بيع آجل'), kp('r', 'bolt', 'نقاط الولاء الممنوحة', f0(pts) + ' نقطة', '')]; } },
    reports: { t: 'التقارير والتحليلات الشاملة', s: 'تقارير المبيعات، المشتريات، المخزون، الأرباح، والأداء المالي', ico: 'report', pills: [['purple', 'chart', 'تقرير مبيعات يومي', '#/reports/overview'], ['green', 'trend', 'جرد الأرباح والخسائر', '#/reports/financial'], ['amber', 'box', 'تقرير حركة المخزون', '#/reports/inventory'], ['gray', 'doc', 'تصدير PDF / Excel', '#/reports/overview']],
      k() { const M = D.profit(D.period('month')); return [kp('g', 'trend', 'صافي الأرباح (الشهر)', money(M.net), 'إجمالي المبيعات ' + money(M.revenue)), kp('b', 'chart', 'عدد المبيعات', f0(M.count), 'هذا الشهر'), kp('o', 'cart', 'معدل سلة الشراء', money(M.count ? M.revenue / M.count : 0), 'للفاتورة الواحدة'), kp('p', 'doc', 'التقارير الجاهزة', f0(5), 'تقرير مفصل')]; } },
    smart: { t: 'الخدمات الذكية والذكاء الاصطناعي', s: 'التنبؤ بالنواقص، قراءة الوصفات الطبية، والتحليل الذكي للمبيعات', ico: 'ai', pills: [['blue', 'cal', 'قراءة وصفة (روشتة)', '#/smart/overview'], ['purple', 'ai', 'تنبؤ النواقص التلقائي', '#/smart/demand'], ['green', 'doc', 'تحليل الأسعار والبدائل', '#/smart/opt']],
      k() { const i = D.inv(), so = smartOn(); return [kp('b', 'ai', 'الخدمات الفعالة', f0(SMART_TOOLS.filter(x => so[x.id || x[0]] !== false).length) + ' خدمة', ''), kp('g', 'cart', 'أدوية مقترحة لإعادة الطلب', f0(Store.db.meds.filter(m => m.qty <= (m.min || 10)).length) + ' اقتراحاً', ''), kp('r', 'warn', 'نواقص متوقعة قريباً', f0(i.low) + ' صنفاً', ''), kp('p', 'chart', 'عمليات البيع المحللة', f0(Store.db.sales.length), '')]; } },
    help: { t: 'الأنشطة والدعم الفني', s: 'الدعم الفني المباشر، تذاكر المساعدة، دليل الاستخدام، ومراقبة النظام', ico: 'support', pills: [['green', 'support', 'فتح تذكرة دعم جديدة', 'data-act="tkAdd"'], ['white', 'bell', 'محادثة الدعم المباشر', '#/smart'], ['blue', 'gear', 'مركز المساعدة ودليل النظام', '#/help/sales'], ['gray', 'trend', 'فحص حالة الخوادم والاتصال', '#/help/system']],
      k() { const o = tickets().filter(t => t.status === 'open').length; return [kp('g', 'support', 'حالة الدعم الفني', 'متصل (فوري)', ''), kp('b', 'doc', 'التذاكر النشطة', f0(o) + ' تذكرة مفتوحة', ''), kp('o', 'bolt', 'سرعة الاستجابة', 'أقل من 5 دقائق', ''), kp('p', 'safe', 'حالة النظام والربط', navigator.onLine ? 'مستقر 100%' : 'دون اتصال', '')]; } },
    employees: { t: 'إدارة الموظفين والصلاحيات', s: 'إدارة حسابات الصيادلة، المساعدين، الكاشير، والورديات والصلاحيات', ico: 'users', pills: [['blue', 'users', 'إضافة موظف جديد', 'data-act="empAdd"'], ['amber', 'gear', 'إدارة الصلاحيات والمهام', '#/employees/users'], ['purple', 'cal', 'جدول الورديات (الشفتات)', '#/cash/shifts'], ['gray', 'clock', 'سجل الحضور والانصراف', '#/employees/attendance']],
      k() { const e = Store.db.employees, today = dstr(); return [kp('b', 'users', 'إجمالي الموظفين', f0(e.length) + ' موظفين', ''), kp('g', 'trend', 'النشطون', f0(e.filter(x => x.active).length) + ' موظف', ''), kp('p', 'clock', 'عمليات اليوم', f0(Store.db.log.filter(l => l.date === today).length) + ' عملية', ''), kp('o', 'receipt', 'مبيعات اليوم', f0(Store.db.sales.filter(s => s.date === today).length) + ' فاتورة', '')]; } },
    log: { t: 'سجل العمليات والتدقيق الأمني', s: 'مراقبة وتوثيق كافة العمليات، التعديلات، المبيعات، وحركات المخزن في النظام', ico: 'clock', pills: [['green', 'doc', 'تصدير سجل العمليات', 'data-act="logCsv"'], ['blue', 'users', 'تصفية حسب الموظف', '#/log'], ['purple', 'gear', 'تصفية حسب نوع العملية', '#/log']],
      k() { const L = Store.db.log, today = dstr(), tl = L.filter(l => l.date === today); return [kp('b', 'trend', 'إجمالي عمليات اليوم', f0(tl.length) + ' عملية', ''), kp('g', 'cart', 'عمليات المبيعات', f0(L.filter(l => /بيع|فاتورة/.test(l.op)).length) + ' عملية', 'إجمالي السجل'), kp('o', 'box', 'تعديلات المخزون', f0(L.filter(l => /مخزن|مخزون|صنف|دواء/.test(l.op)).length) + ' تعديلاً', ''), kp('r', 'bell', 'محاولات الدخول', f0(L.filter(l => /دخول/.test(l.op)).length) + ' تسجيل دخول', '')]; } }
  };
  function db_credit() { return new Set(Store.db.sales.filter(s => s.type === 'credit' && !s.returned && !s.paid).map(s => s.customer)).size; }
  const EXTRA = { sales: 1 };

  function repChart() {
    const st = App.state, per = st.rper || 'week', n = per === 'week' ? 7 : per === 'month' ? 30 : per === 'year' ? 12 : 1;
    const pts = [];
    for (let i = n - 1; i >= 0; i--) {
      let f, lab;
      if (per === 'year') { const d = new Date(); d.setMonth(d.getMonth() - i, 1); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); f = x => x.slice(0, 7) === k; lab = k.slice(5); }
      else { const d = dstr(-i); f = x => x === d; lab = d.slice(5); }
      const P = D.profit(f); pts.push({ lab, s: P.revenue, n: P.net, e: P.exp });
    }
    const W = 640, H = 200, mx = Math.max(1, ...pts.flatMap(p => [p.s, p.n, p.e])), mn = Math.min(0, ...pts.map(p => p.n));
    const X = i => 30 + i * (W - 50) / Math.max(1, pts.length - 1), Y = v => 10 + (H - 40) * (1 - (v - mn) / (mx - mn || 1));
    const path = k => pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[k]).toFixed(1)).join(' ');
    const area = k => path(k) + ` L${X(pts.length - 1)} ${H - 30} L${X(0)} ${H - 30}Z`;
    const ser = [['s', '#10b981', 'المبيعات'], ['n', '#8b5cf6', 'صافي الأرباح'], ['e', '#f59e0b', 'المصروفات']];
    const tab = (k, l) => `<span class="${per === k ? 'on' : ''}" data-act="setSt" data-k="rper" data-v="${k}">${l}</span>`;
    const tot = k => pts.reduce((a, p) => a + p[k], 0);
    return `<div class="sk-card sk-rep"><div class="sk-tabs">${tab('week', 'هذا الأسبوع')}${tab('month', 'هذا الشهر')}${tab('year', 'السنة')}</div>
      <svg viewBox="0 0 ${W} ${H}" class="sk-area">${ser.map(s => `<path d="${area(s[0])}" fill="${s[1]}" opacity=".12"/><path d="${path(s[0])}" fill="none" stroke="${s[1]}" stroke-width="2.5" stroke-linejoin="round"/>`).join('')}
      ${pts.map((p, i) => (pts.length < 14 || i % 5 === 0) ? `<text x="${X(i)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#64748b">${p.lab}</text>` : '').join('')}</svg>
      <div class="sk-legend">${ser.map(s => `<span><i style="background:${s[1]}"></i>${s[2]}: <b>${money(tot(s[0]))}</b></span>`).join('')}</div></div>`;
  }
  function bannerHtml(tab) {
    const c = CFG[tab]; if (!c) return '';
    curTab = tab; let ks = ''; try { ks = c.k().join(''); } catch (e) { ks = ''; }
    return `<div class="sk-top"><section class="sk-banner"><div class="sk-bi">${IC[c.ico] || ''}</div><div class="sk-bt"><h1>${c.t}</h1><p>${c.s}</p>${c.badge ? `<span class="sk-badge">● ${c.badge}</span>` : ''}</div>${c.noImg ? '' : `<img class="sk-ill" src="img/ban-${tab}.png" alt="">`}</section>
      <div class="sk-pills">${c.pills.map(p => btn(p[0], p[1], p[2], p[3])).join('')}</div><section class="sk-kpis">${ks}</section>${tab === 'reports' ? repChart() : ''}</div>`;
  }

  const render = App.render;
  App.render = function () {
    render.apply(this, arguments);
    const r = this.route(), skin = on() && !(r.tab === 'dashboard' || r.tab === 'pos');
    document.body.classList.toggle('sk', skin); document.body.dataset.skTab = skin ? r.tab + (r.sub ? '' : '-root') : '';
    document.body.classList.toggle('sk-pos', on() && r.tab === 'pos');
    if (on() && r.tab === 'pos') { const nv = document.querySelector('#app .nav'); if (nv) nv.insertAdjacentHTML('afterend', bannerHtml('pos')); }
    if (!skin) return;
    const host = document.querySelector('#app .page'); if (host && CFG[r.tab]) host.insertAdjacentHTML('beforebegin', bannerHtml(r.tab));
  };
  Actions.uiStyle = el => { Store.db.settings.uiStyle = el.value; Store.log('تغيير تصميم الواجهة', el.value === 'new' ? 'الجديد' : 'الكلاسيكي'); Store.save(); App.render(); UI.toast('تم حفظ التصميم'); };

  /* nav label for the new tab uses the same renderer; allow dashboard-style guard */
})();
