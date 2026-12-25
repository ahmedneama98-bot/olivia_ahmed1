/* New dashboard layout ("الجديد"). The classic dashboard (Pages.dashboard.main in p1.js) is untouched and
   used when settings.dashStyle === 'classic'. */
(function () {
  const P = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    home: P('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    cart: P('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 002 1.6h7.6a2 2 0 002-1.5L21 7H6"/>'),
    box: P('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
    pill: P('<path d="M10.5 20.5a5 5 0 01-7-7l10-10a5 5 0 017 7z"/><path d="M8.5 8.5l7 7"/>'),
    users: P('<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.5c2.5.6 4 2.5 4 5.5"/>'),
    doc: P('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/>'),
    chart: P('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
    report: P('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 17v-4M12 17V8M16 17v-6"/>'),
    ai: P('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 15l3-7 3 7M10 13h4"/>'),
    support: P('<path d="M4 14v-2a8 8 0 0116 0v2"/><rect x="2" y="14" width="4" height="6" rx="1.5"/><rect x="18" y="14" width="4" height="6" rx="1.5"/>'),
    clock: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    gear: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h0a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v0a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    bell: P('<path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/>'),
    power: P('<path d="M18.4 6.6a9 9 0 11-12.8 0M12 2v10"/>'),
    refresh: P('<path d="M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5"/>'),
    moon: P('<path d="M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z"/>'),
    globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>'),
    cal: P('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    safe: P('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5v1M12 14.5v1"/>'),
    coins: P('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'),
    trend: P('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
    warn: P('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'),
    trophy: P('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3"/>'),
    scale: P('<path d="M12 3v18M5 21h14M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0z"/>'),
    bolt: P('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
    receipt: P('<path d="M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>')
  };
  window.DashIC = IC;
  const logo = `<svg viewBox="0 0 64 64" width="64" height="64"><path d="M32 6c-9 0-16 8-16 18 0 4 1 7 3 10 3-2 5-6 6-10 0 6-1 11-5 15 3 4 7 6 12 6s9-2 12-6c-4-4-5-9-5-15 1 4 3 8 6 10 2-3 3-6 3-10 0-10-7-18-16-18z" fill="#34d399" opacity=".9"/><rect x="26" y="26" width="12" height="28" rx="3" fill="#fff"/><rect x="18" y="34" width="28" height="12" rx="3" fill="#fff"/></svg>`;
  const f0 = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const mon = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = n => { const a = Math.abs(n); return a >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : a >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(Math.round(n)); };
  const growth = (cur, prev) => prev > 0 ? Math.round((cur - prev) / prev * 1000) / 10 : null;
  const gtxt = g => g === null ? '' : `<span class="dn-gr ${g < 0 ? 'neg' : ''}">${g < 0 ? '↓' : '↑'} ${g > 0 ? '+' : ''}${g}%</span>`;

  function days(n) { const o = []; for (let i = n - 1; i >= 0; i--) o.push(dstr(-i)); return o; }
  function metricOver(f) { const p = D.profit(f); return p; }

  function spark(vals, color) {
    const w = 160, h = 46, mx = Math.max(1, ...vals), n = vals.length;
    const pts = vals.map((v, i) => [i / (n - 1) * w, h - 4 - v / mx * (h - 10)]);
    const bw = w / n * .55;
    const bars = vals.map((v, i) => `<rect x="${(i / n * w + 2).toFixed(1)}" y="${(h - Math.max(2, v / mx * (h - 6))).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, v / mx * (h - 6)).toFixed(1)}" rx="2" fill="${color}" opacity=".35"/>`).join('');
    return `<svg class="dn-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bars}<polyline points="${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  }

  function series(range) {
    const t = new Date(), y = t.getFullYear(), AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    if (range === 'week') return days(7).map(d => [AR[new Date(d + 'T00:00:00').getDay()], D.profit(x => x === d).revenue]);
    if (range === 'month') return days(30).map(d => [d.slice(8), D.profit(x => x === d).revenue]);
    if (range === 'quarter') return [1, 2, 3, 4].map(q => [ 'ر' + q, D.profit(x => x.slice(0, 4) === String(y) && Math.ceil(+x.slice(5, 7) / 3) === q).revenue]);
    const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return MN.map((m, i) => [m, D.profit(x => x.slice(0, 7) === y + '-' + String(i + 1).padStart(2, '0')).revenue]);
  }

  function lineChart(data) {
    const W = 480, H = 230, L = 52, R = 18, T = 20, B = 34, mx = Math.max(1, ...data.map(d => d[1]));
    const step = Math.pow(10, Math.floor(Math.log10(mx))), top = Math.ceil(mx / step) * step || 1, n = data.length;
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i / (n - 1) * (W - L - R)), y = v => T + (1 - v / top) * (H - T - B);
    const grid = [0, .25, .5, .75, 1].map(k => `<line x1="${L}" x2="${W - R}" y1="${y(top * k)}" y2="${y(top * k)}" stroke="#e2ece8"/><text x="${L - 8}" y="${y(top * k) + 4}" text-anchor="end" font-size="11" fill="#7b8a86">${short(top * k)}</text>`).join('');
    const pts = data.map((d, i) => [x(i), y(d[1])]);
    const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    const area = `${L},${H - B} ${line} ${x(n - 1).toFixed(1)},${H - B}`;
    const skip = Math.ceil(n / 12);
    const labels = data.map((d, i) => i % skip ? '' : `<text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#5a6b66">${d[0]}</text>`).join('');
    const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="#fff" stroke="#10a37a" stroke-width="2.5"><title>${data[i][0]}: ${mon(data[i][1])}</title></circle>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="dn-line"><defs><linearGradient id="dnA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10a37a" stop-opacity=".35"/><stop offset="1" stop-color="#10a37a" stop-opacity="0"/></linearGradient></defs>${grid}<polygon points="${area}" fill="url(#dnA)"/><polyline points="${line}" fill="none" stroke="#10a37a" stroke-width="2.6" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }

  function donut(segs, total) {
    const r = 62, c = 2 * Math.PI * r; let off = 0;
    const sum = Math.max(1, segs.reduce((a, s) => a + s[1], 0));
    const arcs = segs.map(s => { const len = s[1] / sum * c, el = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${s[2]}" stroke-width="26" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 80 80)"/>`; off += len; return s[1] ? el : ''; }).join('');
    return `<svg viewBox="0 0 160 160" class="dn-donut"><circle cx="80" cy="80" r="${r}" fill="none" stroke="#e7efec" stroke-width="26"/>${arcs}<text x="80" y="74" text-anchor="middle" font-size="11" fill="#5a6b66">إجمالي الأصناف</text><text x="80" y="98" text-anchor="middle" font-size="24" font-weight="800" fill="#0b3b2e">${f0(total)}</text></svg>`;
  }

  function barPair(data) {
    const W = 420, H = 200, L = 44, B = 26, T = 10, mx = Math.max(1, ...data.flatMap(d => [Math.abs(d[1]), d[2]]));
    const gw = (W - L) / data.length, bw = gw * .26, y = v => (H - B) - Math.abs(v) / mx * (H - B - T);
    const bars = data.map((d, i) => { const cx = L + gw * i + gw / 2; return `<rect x="${cx - bw - 2}" y="${y(d[1])}" width="${bw}" height="${H - B - y(d[1])}" rx="3" fill="#16a34a"><title>${d[0]} أرباح: ${mon(d[1])}</title></rect><rect x="${cx + 2}" y="${y(d[2])}" width="${bw}" height="${H - B - y(d[2])}" rx="3" fill="#ef4444"><title>${d[0]} مصاريف: ${mon(d[2])}</title></rect><text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5a6b66">${d[0]}</text>`; }).join('');
    const grid = [0, .5, 1].map(k => `<line x1="${L}" x2="${W}" y1="${y(mx * k)}" y2="${y(mx * k)}" stroke="#e2ece8"/><text x="${L - 6}" y="${y(mx * k) + 4}" text-anchor="end" font-size="11" fill="#7b8a86">${short(mx * k)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="dn-bars">${grid}${bars}</svg>`;
  }

  const NAV = [
    ['dashboard', 'لوحة التحكم', 'home', '#/dashboard'], ['pos', 'نقطة البيع', 'cart', '#/pos'], ['inventory', 'المخزن', 'box', '#/inventory'],
    ['catalog', 'دليل الأدوية', 'pill', '#/catalog'], ['suppliers', 'الموردين', 'users', '#/suppliers'], ['purchases', 'المشتريات والدفعات', 'doc', '#/purchases'],
    ['cash', 'المبيعات', 'chart', '#/cash/sales'], ['patients', 'المراجعين', 'users', '#/patients'], ['reports', 'التقارير', 'report', '#/reports'],
    ['smart', 'الخدمات الذكية', 'ai', '#/smart'], ['help', 'الأنشطة والدعم', 'support', '#/help'], ['employees', 'الموظفين', 'users', '#/employees'],
    ['log', 'سجل العمليات', 'clock', '#/log'], ['help', 'الإعدادات', 'gear', '#/help/system']
  ];

  function view(st) {
    const db = Store.db, inv = D.inv(), today = dstr(), t = D.period('today');
    const vis = window.Ext ? Ext.visibleTabs().map(x => x[0]) : null;
    const mo = D.period('month'), pm = d => d.slice(0, 7) === dstr(-30).slice(0, 7) && d.slice(0, 7) !== today.slice(0, 7);
    const prM = D.profit(mo), prPrev = D.profit(pm);
    const wk = D.profit(D.period('week')), wkPrev = D.profit(d => d >= dstr(-13) && d <= dstr(-7));
    const d7 = days(7), dayP = d7.map(d => D.profit(x => x === d));
    const range = st.drange || 'week', data = series(range);
    const user = window.Ext ? Ext.user() : { name: 'مدير النظام' }, role = window.ROLES && user.role && ROLES[user.role] ? ROLES[user.role].label : 'مدير';
    const ph = esc(db.settings.pharmacy || 'صيدلية أوليفيا'), h = new Date().getHours();
    const n = (typeof Alerts !== 'undefined' && Alerts.count ? Alerts.count() : (inv.low + inv.expired + inv.near)) + (window.Ext ? Ext.reminderCount() : 0);
    const sold = {}; db.sales.filter(s => !s.returned).forEach(s => s.items.forEach(i => { sold[i.name] = (sold[i.name] || 0) + i.qty; }));
    const top = Object.entries(sold).sort((a, b) => b[1] - a[1]).slice(0, 5), tmx = top.length ? top[0][1] : 1;
    const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setMonth(d.getMonth() - i, 1); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); const p = D.profit(x => x.slice(0, 7) === k); months.push([['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'][d.getMonth()], Math.max(0, p.gross), p.exp]); }
    const todaySales = db.sales.filter(s => !s.returned && s.date === today);
    const custToday = new Set(todaySales.map(s => s.customer)).size;
    const gS = growth(wk.revenue, wkPrev.revenue), gP = growth(wk.net, wkPrev.net);
    const nav = NAV.filter(x => !vis || vis.includes(x[0])).map(x => `<a href="${x[3]}" class="${x[0] === 'dashboard' ? 'on' : ''}"><span>${IC[x[2]]}</span>${x[1]}</a>`).join('');
    const tab = (k, l) => `<span class="${range === k ? 'on' : ''}" data-act="setSt" data-k="drange" data-v="${k}">${l}</span>`;
    const kpi = (cls, ico, lbl, val, g, vals, col, hint) => `<div class="dn-kpi ${cls}"><div class="ki">${ico}</div><div class="kb"><div class="kl">${lbl}</div><div class="kv">${val}</div><div class="kg">${g || ''}${hint ? `<small>${hint}</small>` : ''}</div></div>${vals ? spark(vals, col) : '<svg class="dn-spark" viewBox="0 0 160 46" preserveAspectRatio="none"><path d="M0 34 C30 14 50 44 85 28 S135 12 160 26 V46 H0Z" fill="#0f9d8a" opacity=".18"/></svg>'}</div>`;
    const seg = [['متوفر', inv.ok - inv.near, '#22a05a'], ['قريب الانتهاء', inv.near, '#f59e0b'], ['منتهي الصلاحية', inv.expired, '#ef4444'], ['منخفض المخزون', inv.low, '#3b82f6'], ['نفد المخزون', inv.out, '#cbd5d1']];
    return `<div class="dn-shell">
    <aside class="dn-side"><div class="dn-logo">${logo}<b>OLIVIA</b><small>Pharmacy</small></div><nav>${nav}</nav>
      <a class="dn-bot" href="#/smart"><div class="bot">${IC.ai}</div><div><b>المساعد الذكي</b><small><i></i> جاهز للمساعدة</small></div></a></aside>
    <div class="dn-main">
      <header class="dn-top"><div class="dn-brand"><div class="dn-blogo">${logo}</div><div><h2>${ph}</h2><small>معاً من أجل صحة أفضل</small></div></div>
        <a class="dn-btn" href="#/help"><span>${IC.support}</span><small>الدعم</small></a>
        <button class="dn-btn bell" data-act="bell">${IC.bell}<b>${n > 99 ? '99+' : n}</b></button>
        <div class="dn-trial">${IC.cal}<span>نسخة تجريبية - متبقي 2 يوم و 23 ساعة</span></div>
        <div class="dn-tools"><button data-act="lang" title="اللغة">${IC.globe}</button><button data-act="dark" title="الوضع الليلي">${IC.moon}</button><button data-act="refresh" title="تحديث">${IC.refresh}</button><button data-act="logout" class="pw" title="خروج">${IC.power}</button></div>
        <div class="dn-user" data-act="userSwitch"><div class="av">${esc(user.name[0])}</div><div><b>${esc(user.name)}</b><small>${role}</small></div></div></header>
      <section class="dn-banner"><div class="bq">"الصحة ... هي ثروتك الحقيقية"</div><div class="bt"><h1>${h < 12 ? 'صباح الخير' : 'مساء الخير'}</h1><p>مرحباً بك في نظام ${ph}</p></div>
        <svg class="bh" viewBox="0 0 120 120"><path d="M60 100S14 72 14 42a22 22 0 0146-7 22 22 0 0146 7c0 30-46 58-46 58z" fill="#16a37a"/><path d="M20 56h22l8-16 12 32 8-16h30" transform="translate(-6 -4) scale(.95)" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></section>
      <section class="dn-kpis">
        ${kpi('k-safe', IC.safe, 'الرصيد في الخزينة', 'د.ع ' + mon(Store.box('main').balance), '', null, '', 'الخزينة الرئيسية')}
        ${kpi('k-cust', IC.users, 'العملاء النشطين', f0(db.patients.length), '', null, '', 'مراجع مسجل')}
        ${kpi('k-cnt', IC.box, 'عدد المبيعات', f0(prM.count), gtxt(growth(prM.count, prPrev.count)), dayP.map(p => p.count), '#2563eb', 'هذا الشهر')}
        ${kpi('k-tot', IC.cart, 'إجمالي المبيعات', 'د.ع ' + mon(prM.revenue), gtxt(growth(prM.revenue, prPrev.revenue)), dayP.map(p => p.revenue), '#7c3aed', 'هذا الشهر')}
        ${kpi('k-pro', IC.coins, 'إجمالي الأرباح', 'د.ع ' + mon(prM.net), gtxt(growth(prM.net, prPrev.net)), dayP.map(p => Math.max(0, p.net)), '#16a34a', 'هذا الشهر')}
      </section>
      <section class="dn-row r1">
        <div class="dn-card"><div class="dn-ch dark"><span>${IC.trend}</span><h3>المبيعات خلال الفترة</h3><div class="dn-tabs">${tab('week', 'أسبوع')}${tab('quarter', 'الأرباع')}${tab('year', 'سنة')}${tab('month', 'شهر')}</div></div><div class="dn-cb">${data.some(d => d[1]) ? '' : '<div class="dn-note">لا توجد مبيعات في هذه الفترة</div>'}${lineChart(data)}</div></div>
        <div class="dn-card"><div class="dn-ch dark"><span>${IC.box}</span><h3>حالة المخزون</h3></div><div class="dn-cb dn-inv">${donut(seg, inv.total)}<ul>${seg.map(s => `<li><i style="background:${s[2]}"></i><span>${s[0]}</span><b>${f0(s[1])}</b></li>`).join('')}</ul></div></div>
        <div class="dn-card dn-alerts"><div class="dn-ch red"><span>${IC.bell}</span><h3>تنبيهات مهمة</h3></div><div class="dn-cb">
          <a class="al r" href="#/inventory"><span>${IC.warn}</span><div><b>${f0(inv.expired)} صنف منتهي الصلاحية</b><small>${inv.expired ? 'يرجى مراجعتها فوراً' : 'لا توجد أصناف منتهية'}</small></div></a>
          <a class="al y" href="#/inventory"><span>${IC.box}</span><div><b>${f0(inv.low)} صنف منخفض المخزون</b><small>${inv.low ? 'تحتاج إلى إعادة طلب' : 'المخزون كافٍ'}</small></div></a>
          <a class="al b" href="#/inventory"><span>${IC.clock}</span><div><b>${f0(inv.near)} صنف قريب الانتهاء</b><small>خلال ${db.settings.nearDays} يوم</small></div></a>
          <a class="dn-all" href="#/inventory">عرض الكل ←</a></div></div>
      </section>
      <section class="dn-row r2">
        <div class="dn-card"><div class="dn-ch light"><span>${IC.trophy}</span><h3>أكثر الأدوية مبيعاً</h3></div><div class="dn-cb">${top.length ? top.map(x => `<div class="tp"><b>${f0(x[1])}</b><div class="bar"><i style="width:${Math.max(6, x[1] / tmx * 100)}%"></i></div><span>${esc(x[0])}</span></div>`).join('') : '<div class="dn-note">لا توجد مبيعات بعد</div>'}</div></div>
        <div class="dn-card"><div class="dn-ch light"><span>${IC.scale}</span><h3>الأرباح والمصاريف</h3><div class="lg"><i style="background:#16a34a"></i>الأرباح <i style="background:#ef4444"></i>المصاريف</div></div><div class="dn-cb">${barPair(months)}</div></div>
        <div class="dn-card"><div class="dn-ch light"><span>${IC.bolt}</span><h3>أحصائيات سريعة</h3></div><div class="dn-cb dn-q">
          <div class="q q1"><span>${IC.receipt}</span><b>${f0(todaySales.length)}</b><small>فاتورة اليوم</small></div><div class="q q2"><span>${IC.users}</span><b>${f0(custToday)}</b><small>عملاء اليوم</small></div>
          <div class="q q3"><span>${IC.trend}</span><b dir="ltr">${gP === null ? '0%' : (gP > 0 ? '+' : '') + gP + '%'}</b><small>نمو الأرباح</small></div><div class="q q4"><span>${IC.chart}</span><b dir="ltr">${gS === null ? '0%' : (gS > 0 ? '+' : '') + gS + '%'}</b><small>نمو المبيعات</small></div></div></div>
      </section>
    </div></div>`;
  }

  Pages.dashboard.full = function (sub, arg, st) { return (Store.db.settings.dashStyle || 'new') === 'new' ? view(st) : null; };

  const render = App.render;
  App.render = function () {
    render.apply(this, arguments);
    const r = this.route();
    document.body.classList.toggle('dn', r.tab === 'dashboard' && (Store.db.settings.dashStyle || 'new') === 'new');
  };

  Actions.dashStyle = el => { Store.db.settings.dashStyle = el.value || el.dataset.v; Store.log('تغيير شكل لوحة التحكم', Store.db.settings.dashStyle === 'new' ? 'الجديد' : 'الكلاسيكي'); Store.save(); App.render(); UI.toast('تم حفظ شكل لوحة التحكم'); };
})();
