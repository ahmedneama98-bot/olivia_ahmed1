/* "الهاتف" — gateway to the installable mobile app. Read-only view of existing data; reuses the Supa actions. */
(function () {
  const REPO = 'https://github.com/ahmedneama98-bot/olivia_ahmed1';
  const LINKS = { actions: REPO + '/actions/workflows/mobile.yml', releases: REPO + '/releases', doc: REPO + '/blob/main/docs/mobile.md' };
  const f0 = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const mon = n => `<bdi>${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} د.ع</bdi>`;
  const IC = window.DashIC || {};

  if (!App.tabs.some(t => t[0] === 'phone')) App.tabs.push(['phone', 'الهاتف', '📱', '#0e8f69', '#e3f6ef', '#bde7d6']);
  if (window.ROLES) ['pharmacist', 'accountant'].forEach(r => { if (ROLES[r] && Array.isArray(ROLES[r].tabs) && !ROLES[r].tabs.includes('phone')) ROLES[r].tabs.push('phone'); });

  const cfg = () => (Store.db.settings.supa || { on: false, url: '', key: '' });
  const isJwtRole = k => { try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch (e) { return ''; } };

  const kpi = (l, v, h) => `<div class="card stat"><div class="lbl">${l}</div><div class="val">${v}</div><span class="hint">${h}</span></div>`;
  const step = (n, t, d) => `<li><b>${n}. ${t}</b><br><small style="color:var(--mu)">${d}</small></li>`;
  const dl = (href, label, cls) => `<a class="btn ${cls || ''}" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;

  Pages.phone = {
    side() { return ''; },
    main() {
      const db = Store.db, c = cfg(), inv = D.inv();
      const main = Store.box('main'), sales = Store.box('sales');
      const role = c.key ? isJwtRole(c.key) : '';
      const linked = c.on && c.url && c.key && role !== 'service_role', dis = linked ? '' : 'disabled title="الربط غير مفعّل"';
      const status = role === 'service_role' ? '<span class="sk-tag r">مرفوض: مفتاح service_role</span>' : linked ? '<span class="sk-tag g">● مفعّل</span>' : '<span class="sk-tag">غير مفعّل (يعمل النظام دون اتصال)</span>';
      const hdr = `<div class="card" style="display:flex;gap:14px;align-items:center"><div style="font-size:34px">📱</div><div><h2 style="margin:0">تطبيق الهاتف (أندرويد وآيفون)</h2><p style="margin:4px 0 0;color:var(--mu)">نسخة الموبايل تستخدم نفس البيانات والمنطق: بيع نقدي، مسح باركود، وتنبيهات النواقص والصلاحية. الأرقام أدناه للقراءة فقط من بيانات هذه الحاسبة.</p></div></div>`;
      const kpis = `<div class="grid g4" style="margin-top:14px">${kpi('رصيد الخزينة', mon(main ? main.balance : 0), 'الخزينة الرئيسية')}${kpi('رصيد صندوق المبيعات', mon(sales ? sales.balance : 0), 'صندوق المبيعات')}${kpi('عدد الفواتير', f0(db.sales.filter(s => !s.returned).length), 'غير المرتجعة')}${kpi('أصناف المخزن (المتوفرة فعلياً)', f0(db.meds.length), `نواقص: ${f0(inv.low)} · منتهية: ${f0(inv.expired)} · قريبة: ${f0(inv.near)}`)}</div>`;
      const link = `<div class="card" style="margin-top:14px"><b>حالة الربط مع الحاسبة و Supabase</b>
        <div style="margin:8px 0">الحالة: ${status} ${c.last ? `<small>آخر رفع: ${esc(c.last.slice(0, 16).replace('T', ' '))}</small>` : ''} ${c.lastPull ? `<small>· آخر سحب: ${esc(c.lastPull.slice(0, 16).replace('T', ' '))}</small>` : ''}</div>
        <div class="note" dir="rtl" style="margin:8px 0;display:block;text-align:right;unicode-bidi:isolate"><span style="display:block;line-height:1.9">⚠ خذ <bdi><b style="display:inline;margin:0">نسخة احتياطية</b></bdi> (تصدير JSON من الأنشطة والدعم ← إعدادات النظام) قبل أول مزامنة. استخدم مفتاح <bdi dir="ltr"><b style="display:inline;margin:0">anon</b></bdi> فقط، ولا تضع مفتاح <bdi dir="ltr"><b style="display:inline;margin:0">service_role</b></bdi> أبداً. سياسة RLS في docs/supabase.sql تجريبية ومفتوحة ويجب تشديدها قبل الإنتاج. المزامنة ثنائية الاتجاه تجريبية: السحب لا يحذف سجلات محلية، والتعارض يُحسم بآخر تعديل (<bdi dir="ltr"><code>_u</code></bdi>).</span></div>
        <label><input type="checkbox" id="supaOn" ${c.on ? 'checked' : ''}> تفعيل الربط</label>
        <div class="field"><label>Project URL</label><input class="inp" id="supaUrl" dir="ltr" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></div>
        <div class="field"><label>anon key (فقط)</label><input class="inp" id="supaKey" dir="ltr" value="${esc(c.key || '')}"></div>
        <button class="btn primary" data-act="phoneSave">حفظ</button> <button class="btn" data-act="phonePull" ${dis}>سحب من Supabase</button> <button class="btn" data-act="phonePush" ${dis}>رفع إلى Supabase</button> <button class="btn" data-act="phoneBoth" ${dis}>مزامنة ثنائية</button>${linked ? '' : '<div class="note" dir="rtl" style="margin-top:8px"><span>الربط غير مفعّل: فعّل الربط وأدخل URL ومفتاح anon ثم اضغط «حفظ» لتفعيل أزرار المزامنة.</span></div>'}</div>`;
      const install = `<div class="grid g2" style="margin-top:14px">
        <div class="card"><b>🤖 أندرويد (APK / AAB)</b>
          <p style="color:var(--mu);font-size:13px">لا توجد إصدارات (Releases) منشورة بعد. يُبنى APK تجريبي (Debug) تلقائياً عبر GitHub Actions ويُرفع كـ Artifact داخل صفحة التشغيل؛ ملف AAB الموقّع يتطلب أسرار التوقيع.</p>
          <p>${dl(LINKS.actions, 'تشغيلات البناء (Actions) ← حمّل APK', 'green')} ${dl(LINKS.releases, 'صفحة الإصدارات')} <button class="btn" data-act="phoneCopy">نسخ خطوات التشغيل</button></p>
          <ol style="padding-inline-start:18px;margin:6px 0">${step(1, 'حمّل ملف APK', 'من آخر تشغيل ناجح ← Artifacts ← olivia-android-debug-apk ثم فك الضغط.')}${step(2, 'انقله إلى الهاتف', 'وافق على «التثبيت من مصدر غير معروف» ثم ثبّت التطبيق.')}${step(3, 'اربطه', 'من داخل التطبيق: الإعدادات ← أدخل Project URL ومفتاح anon ← سحب.')}</ol></div>
        <div class="card"><b>🍎 آيفون (TestFlight / IPA)</b>
          <p style="color:var(--mu);font-size:13px">لا يوجد ملف جاهز: يحتاج حساب Apple Developer وجهاز Mac أو مهمة macOS اليدوية (<code>ios-testflight</code>) مع أسرار التوقيع. لا يمكن تنصيب IPA مباشرة دون TestFlight/توقيع.</p>
          <p>${dl(LINKS.doc, 'خطوات iOS في docs/mobile.md')}</p>
          <ol style="padding-inline-start:18px;margin:6px 0">${step(1, 'جهّز الأسرار', 'أضف أسرار iOS (بالأسماء الموثقة) في GitHub ← Settings ← Secrets.')}${step(2, 'شغّل المهمة يدوياً', 'Actions ← Mobile ← Run workflow ← ios_testflight.')}${step(3, 'ثبّت من TestFlight', 'ادعُ المختبرين من App Store Connect.')}</ol></div></div>`;
      const feat = `<div class="card" style="margin-top:14px"><b>ما تقدمه نسخة الهاتف</b><p style="color:var(--mu);font-size:13px;margin:6px 0 0">بيع نقدي عبر نفس دوال نقطة البيع (المخزون والخزينة وترقيم الفواتير وسجل العمليات)، مسح الباركود بالكاميرا، تنبيهات النواقص والصلاحية، المراجعون، الموردون، التقارير، وسجل العمليات. التفاصيل: docs/mobile.md.</p></div>`;
      return hdr + kpis + link + install + feat;
    }
  };
  Actions.phoneSave = () => { Actions.supaSave(); const c = cfg(); if (isJwtRole(c.key || '') === 'service_role') { c.on = false; c.key = ''; Store.save(); UI.toast('مفتاح service_role مرفوض — استخدم anon فقط', 'err'); } App.render(); };
  const ready = () => { const c = cfg(); if (!(c.on && c.url && c.key) || isJwtRole(c.key) === 'service_role') { UI.toast('الربط غير مفعّل — فعّله واحفظ أولاً', 'err'); return false; } return true; };
  const confirmSync = (msg, fn) => UI.confirm(msg + '<br><small>تأكد من حفظ الإعدادات وأخذ نسخة احتياطية قبل المتابعة.</small>', fn, 'متابعة');
  Actions.phonePull = () => ready() && confirmSync('سحب البيانات من Supabase إلى هذه الحاسبة؟', () => Actions.supaPull());
  Actions.phonePush = () => ready() && confirmSync('رفع بيانات هذه الحاسبة إلى Supabase؟', () => Actions.supaSync());
  Actions.phoneCopy = () => {
    const txt = ['خطوات تشغيل بناء الموبايل عبر GitHub Actions:', '1. افتح ' + LINKS.actions, '2. Run workflow (للبناء اليدوي) أو افتح آخر تشغيل ناجح', '3. من Artifacts حمّل olivia-android-debug-apk', '4. فك الضغط وانقل APK إلى الهاتف وثبّته', '5. iOS: شغّل المهمة ios-testflight يدوياً بعد إضافة الأسرار (راجع docs/mobile.md)'].join('\n');
    const done = () => UI.toast('تم نسخ الخطوات');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => UI.toast('تعذّر النسخ', 'err'));
    else { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { UI.toast('تعذّر النسخ', 'err'); } t.remove(); }
  };
  Actions.phoneBoth = () => ready() && confirmSync('مزامنة ثنائية (سحب ثم رفع)؟', () => Actions.phoneBothRun());
  Actions.phoneBothRun = async () => { try { UI.toast('جارٍ المزامنة...'); const r = await Supa.sync(); Store.log('مزامنة ثنائية Supabase', r.pushed + ' مرفوع'); UI.toast('تمت المزامنة'); App.render(); } catch (e) { UI.toast('فشلت المزامنة: ' + e.message, 'err'); } };

})();
