/* Optional two-way Supabase sync (extends js/supa.js). Off by default; localStorage stays the source of truth.
   Conflict policy (see docs/mobile.md): records are matched by id; nothing is ever deleted by a pull.
   - missing locally  -> added
   - present both     -> the copy with the newer `_u` stamp wins (a copy without `_u` counts as oldest)
   `_u` is stamped on a record only when its content changed since the last push/pull (hash map kept in localStorage). */
(function () {
  if (!window.Supa) return;
  const HK = 'olivia_supa_hash';
  const TABLES = { sales: 'sales', purchases: 'purchases', suppliers: 'suppliers', patients: 'patients', employees: 'employees', log: 'op_log', tickets: 'tickets', meds: 'inventory', boxes: 'boxes', cashTx: 'cash_tx', expenses: 'expenses' };
  const hashes = () => { try { return JSON.parse(localStorage.getItem(HK)) || {}; } catch (e) { return {}; } };
  const h = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x); };
  const body = r => { const c = Object.assign({}, r); delete c._u; return JSON.stringify(c); };
  const rid = (r, i) => String(r.id || r.no || i);
  const conf = () => { const c = Store.db.settings.supa; if (!c || !c.on || !c.url || !c.key) throw new Error('المزامنة غير مفعلة'); return c; };
  const hdr = c => ({ apikey: c.key, Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' });
  const base = c => c.url.replace(/\/+$/, '') + '/rest/v1/';

  Supa.TABLES = TABLES;

  Supa.push = async function () {
    const c = conf(), H = hashes(), now = new Date().toISOString(); let n = 0;
    for (const [k, t] of Object.entries(TABLES)) {
      const list = Store.db[k] || [], rows = [];
      list.forEach((r, i) => {
        const id = rid(r, i), key = k + ':' + id, hh = h(body(r));
        if (H[key] !== hh) { r._u = now; H[key] = hh; }
        rows.push({ id, data: r });
      });
      for (let i = 0; i < rows.length; i += 500) {
        const res = await fetch(base(c) + t + '?on_conflict=id', { method: 'POST', headers: Object.assign({ Prefer: 'resolution=merge-duplicates' }, hdr(c)), body: JSON.stringify(rows.slice(i, i + 500)) });
        if (!res.ok) throw new Error(t + ': ' + res.status);
        n += Math.min(500, rows.length - i);
      }
    }
    localStorage.setItem(HK, JSON.stringify(H)); c.last = now; Store.save(); return n;
  };

  Supa.pull = async function () {
    const c = conf(), H = hashes(); let added = 0, updated = 0;
    for (const [k, t] of Object.entries(TABLES)) {
      const list = Store.db[k] = Store.db[k] || [], idx = new Map(list.map((r, i) => [rid(r, i), r]));
      for (let from = 0; ; from += 1000) {
        const res = await fetch(base(c) + t + '?select=id,data&order=id&offset=' + from + '&limit=1000', { headers: hdr(c) });
        if (!res.ok) throw new Error(t + ': ' + res.status);
        const rows = await res.json();
        rows.forEach(row => {
          const rd = row.data; if (!rd || typeof rd !== 'object') return;
          const loc = idx.get(String(row.id));
          if (!loc) { list.push(rd); idx.set(String(row.id), rd); H[k + ':' + row.id] = h(body(rd)); added++; return; }
          if ((rd._u || '') > (loc._u || '')) { Object.keys(loc).forEach(x => delete loc[x]); Object.assign(loc, rd); H[k + ':' + row.id] = h(body(rd)); updated++; }
        });
        if (rows.length < 1000) break;
      }
    }
    localStorage.setItem(HK, JSON.stringify(H)); c.lastPull = new Date().toISOString(); Store.save(); return { added, updated };
  };

  Supa.sync = async function () { const p = await Supa.pull(), n = await Supa.push(); return { pulled: p, pushed: n }; };

  Actions.supaPull = async () => { try { UI.toast('جارٍ السحب...'); const r = await Supa.pull(); Store.log('سحب Supabase', r.added + ' جديد، ' + r.updated + ' محدّث'); UI.toast('تمّ: ' + r.added + ' جديد، ' + r.updated + ' محدّث'); App.render(); } catch (e) { UI.toast('فشل السحب: ' + e.message, 'err'); } };

  if (window.Pages && Pages.help) {
    const om = Pages.help.main;
    Pages.help.main = function (sub, arg, st) { const x = om.call(this, sub, arg, st); return sub === 'system' ? x + '<div class="card" style="margin-top:10px"><button class="btn" data-act="supaPull">⬇ سحب من Supabase (دمج آمن بدون حذف)</button></div>' : x; };
  }
})();
