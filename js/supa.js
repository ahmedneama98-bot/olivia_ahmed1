/* Optional Supabase adapter. Off by default; localStorage stays the source of truth.
   Push-only sync (upsert of JSON documents) via the REST API. SQL: docs/supabase.sql */
(function () {
  const cfg = () => Store.db.settings.supa = Store.db.settings.supa || { on: false, url: '', key: '' };
  const TABLES = { sales: 'sales', purchases: 'purchases', suppliers: 'suppliers', patients: 'patients', employees: 'employees', log: 'op_log', tickets: 'tickets', meds: 'inventory' };
  const Supa = window.Supa = {
    async push() {
      const c = cfg(); if (!c.on || !c.url || !c.key) throw new Error('المزامنة غير مفعلة');
      const base = c.url.replace(/\/+$/, '') + '/rest/v1/';
      let n = 0;
      for (const [k, t] of Object.entries(TABLES)) {
        const rows = (Store.db[k] || []).map((r, i) => ({ id: String(r.id || r.no || i), data: r }));
        for (let i = 0; i < rows.length; i += 500) {
          const res = await fetch(base + t + '?on_conflict=id', { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(rows.slice(i, i + 500)) });
          if (!res.ok) throw new Error(t + ': ' + res.status);
          n += Math.min(500, rows.length - i);
        }
      }
      c.last = new Date().toISOString(); Store.save(); return n;
    }
  };
  Actions.supaSave = () => { const c = cfg(); c.on = document.getElementById('supaOn').checked; c.url = document.getElementById('supaUrl').value.trim(); c.key = document.getElementById('supaKey').value.trim(); Store.log('إعدادات Supabase', c.on ? 'مفعل' : 'متوقف'); Store.save(); UI.toast('تم حفظ إعدادات الربط'); };
  Actions.supaSync = async () => { try { UI.toast('جارٍ المزامنة...'); const n = await Supa.push(); Store.log('مزامنة Supabase', n + ' سجل'); UI.toast('تمت مزامنة ' + n + ' سجل'); App.render(); } catch (e) { UI.toast('فشلت المزامنة: ' + e.message, 'err'); } };
  const card = () => { const c = cfg(); return `<div class="card" style="margin-top:14px"><b>☁ الربط مع Supabase (اختياري)</b><p style="color:var(--mu);font-size:13px">يعمل النظام بالكامل دون اتصال؛ عند التفعيل تُرفع نسخة من البيانات يدوياً. جداول SQL في docs/supabase.sql</p>
    <label><input type="checkbox" id="supaOn" ${c.on ? 'checked' : ''}> تفعيل الربط</label><div class="field"><label>Project URL</label><input class="inp" id="supaUrl" dir="ltr" value="${esc(c.url)}" placeholder="https://xxxx.supabase.co"></div><div class="field"><label>anon key</label><input class="inp" id="supaKey" dir="ltr" value="${esc(c.key)}"></div>
    <button class="btn primary" data-act="supaSave">حفظ</button> <button class="btn" data-act="supaSync">مزامنة الآن</button>${c.last ? ` <small>آخر مزامنة: ${esc(c.last.slice(0, 16).replace('T', ' '))}</small>` : ''}</div>`; };
  const om = Pages.help.main;
  Pages.help.main = function (sub, arg, st) { const h = om.call(this, sub, arg, st); return sub === 'system' ? h + card() : h; };
})();
