/* Olivia - drug images: multi-source lookup, strict matching with confidence levels, IndexedDB storage (never localStorage).
   Confirmed (auto-linked) / review (manual) / rejected. Runs as a stoppable, resumable, rate-limited background batch. No API keys. */
(function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const SETTINGS = () => { const s = Store.db.settings; return s.images || (s.images = { sources: { off: 1, commons: 1, custom: 1 }, nameSearch: 1, custom: [] }); };
  const PLACEHOLDER = /^صنف بدون اسم/;

  /* ---------- IndexedDB ---------- */
  const open = () => open.p || (open.p = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no indexedDB'));
    const r = indexedDB.open('olivia_images', 1);
    r.onupgradeneeded = () => { ['meta', 'blobs', 'thumbs', 'urls'].forEach(s => r.result.createObjectStore(s)); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = (store, mode, fn) => open().then(d => new Promise((res, rej) => { const t = d.transaction(store, mode), rq = fn(t.objectStore(store)); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }));
  const DB = {
    get: (s, k) => run(s, 'readonly', o => o.get(k)), put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)),
    del: (s, k) => run(s, 'readwrite', o => o.delete(k)), all: s => run(s, 'readonly', o => o.getAll()), clear: s => run(s, 'readwrite', o => o.clear())
  };

  /* ---------- matching ---------- */
  const STOP = new Set(['tablet', 'tablets', 'tab', 'tabs', 'capsule', 'capsules', 'cap', 'caps', 'syrup', 'cream', 'gel', 'drops', 'injection', 'solution', 'box', 'pack', 'of', 'the', 'and', 'for', 'film', 'coated', 'ml', 'mg', 'mcg', 'g', 'iu']);
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff.%]+/g, ' ').trim();
  const toks = s => norm(s).split(' ').filter(t => t && !STOP.has(t) && !/^\d+(\.\d+)?%?$/.test(t));
  const nums = s => { const o = new Set(); String(s || '').toLowerCase().replace(/(\d+(?:\.\d+)?)\s*(mg|mcg|gm|g|ml|iu|%)/g, (m, n, u) => { o.add(String(parseFloat(n)) + (u === 'gm' ? 'g' : u)); }); return o; };
  const FORMW = { Tablet: ['tablet', 'tab', 'قرص', 'اقراص'], Capsule: ['capsule', 'cap', 'كبسول'], Syrup: ['syrup', 'شراب'], Injection: ['injection', 'amp', 'حقن'], Cream: ['cream', 'كريم'], Drops: ['drops', 'قطرة'], Spray: ['spray', 'بخاخ'], Gel: ['gel', 'جل'], Ointment: ['ointment', 'مرهم'] };
  const bcOk = it => /^\d{8,14}$/.test(it.barcode || '') && !it.barcodeUnverified && !/^622\d{10}$/.test(it.barcode);
  const stripZ = s => String(s || '').replace(/^0+/, '');

  function score(it, cand) {
    const text = norm([cand.name, cand.brand, cand.generic, cand.quantity].join(' ')), ct = new Set(toks(text)), it0 = toks(it.brand);
    const inter = it0.filter(t => ct.has(t)).length, ctn = toks(cand.name + ' ' + (cand.brand || ''));
    const dice = it0.length && ctn.length ? 2 * inter / (it0.length + ctn.length) : 0;
    const a = nums((it.strength || '') + ' ' + it.brand), b = nums([cand.name, cand.quantity, cand.generic].join(' '));
    let st = 0, conflict = false;
    if (a.size && b.size) { const hit = [...a].every(x => b.has(x)); if (hit) st = 0.2; else if ([...a].some(x => !b.has(x) && [...b].some(y => y.replace(/[\d.]+/, '') === x.replace(/[\d.]+/, '')))) conflict = true; }
    const co = toks(it.company); const company = co.length && co.every(t => ct.has(t)) ? 0.1 : 0;
    const g = toks(it.generic || it.ingredient)[0]; const gen = g && text.includes(g) ? 0.1 : 0;
    const fw = FORMW[it.form]; const form = fw && fw.some(w => text.includes(w)) ? 0.05 : 0;
    const ps = parseFloat(it.packSize || it.packCount); const pack = ps && new RegExp('(^|\\D)' + ps + '(\\D|$)').test(cand.quantity || '') ? 0.05 : 0;
    const bc = bcOk(it) && cand.code && stripZ(cand.code) === stripZ(it.barcode);
    let sc = dice * 0.35 + st + company + gen + form + pack + (bc ? 0.35 : 0);
    if (conflict) sc = Math.min(sc, 0.4);
    sc = Math.min(1, sc);
    let status = 'reject';
    if (!conflict && ((bc && dice >= 0.5) || sc >= 0.85)) status = 'confirmed';
    else if (!conflict && (sc >= 0.5 || bc)) status = 'review';
    return { score: Math.round(sc * 100) / 100, status, bc: !!bc, conflict };
  }

  /* ---------- sources (each skipped automatically on failure) ---------- */
  const last = {};
  const gate = async (k, ms) => { const w = (last[k] || 0) + ms - Date.now(); if (w > 0) await sleep(w); last[k] = Date.now(); };
  const getJson = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } };
  const OFFS = ['openfoodfacts', 'openbeautyfacts', 'openproductsfacts'];
  const OFF_F = 'code,product_name,brands,quantity,generic_name,image_front_url';
  const offCand = (p, db) => p && p.image_front_url ? { name: p.product_name || '', brand: p.brands || '', quantity: p.quantity || '', generic: p.generic_name || '', code: p.code || '', image: p.image_front_url, source: db, license: 'Open Database / CC BY-SA', page: 'https://world.' + db + '.org/product/' + (p.code || '') } : null;
  const SOURCES = {
    off: {
      label: 'Open Food/Beauty/Products Facts',
      async byBarcode(it) { const out = []; for (const db of OFFS) { await gate('off', 800); try { const j = await getJson(`https://world.${db}.org/api/v2/product/${it.barcode}.json?fields=${OFF_F}`); const c = j.status === 1 && offCand(j.product, db); if (c) out.push(c); } catch (e) { } } return out; },
      async byName(q) { const out = []; for (const db of OFFS) { await gate('offq', 6500); try { const j = await getJson(`https://world.${db}.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=4&fields=${OFF_F}`); (j.products || []).forEach(p => { const c = offCand(p, db); if (c) out.push(c); }); } catch (e) { } } return out; }
    },
    commons: {
      label: 'Wikimedia Commons',
      async byName(q) {
        await gate('commons', 1500); const out = [];
        try {
          const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=4&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600&format=json&origin=*`);
          Object.values((j.query && j.query.pages) || {}).forEach(p => { const ii = p.imageinfo && p.imageinfo[0]; if (ii && ii.thumburl) out.push({ name: String(p.title || '').replace(/^File:/, '').replace(/\.\w+$/, ''), brand: '', quantity: '', generic: '', code: '', image: ii.thumburl, source: 'commons', license: ((ii.extmetadata || {}).LicenseShortName || {}).value || 'Wikimedia Commons', page: ii.descriptionurl || '' }); });
        } catch (e) { }
        return out;
      }
    },
    custom: {
      label: 'مصادر مخصصة (JSON)',
      async run(it, q, byCode) {
        const out = [];
        for (const s of (SETTINGS().custom || [])) {
          if (!/^https:\/\//.test(s.url || '') || (byCode && !/\{barcode\}/.test(s.url)) || (!byCode && !/\{q\}/.test(s.url))) continue;
          await gate('c:' + s.name, 1500);
          try { const j = await getJson(s.url.replace('{q}', encodeURIComponent(q)).replace('{barcode}', encodeURIComponent(it.barcode || ''))); const arr = s.items ? s.items.split('.').reduce((o, k) => o && o[k], j) : j; (Array.isArray(arr) ? arr : []).slice(0, 4).forEach(p => { const m = s.map || {}; const img = p[m.image || 'image']; if (img) out.push({ name: p[m.name || 'name'] || '', brand: p[m.brand || 'brand'] || '', quantity: p[m.quantity || 'quantity'] || '', generic: p[m.generic || 'generic'] || '', code: p[m.code || 'code'] || '', image: img, source: s.name || 'custom', license: s.license || '', page: s.url }); }); } catch (e) { }
        }
        return out;
      }
    }
  };

  /* ---------- image handling ---------- */
  async function hashBlob(b) {
    const buf = await b.arrayBuffer();
    if (window.crypto && crypto.subtle) { try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { } }
    let h = 2166136261; new Uint8Array(buf).forEach(x => { h = Math.imul(h ^ x, 16777619); }); return 'f' + (h >>> 0).toString(16) + b.size;
  }
  async function process(blob, force) {
    const bmp = await createImageBitmap(blob), w = bmp.width, h = bmp.height;
    const draw = (max) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); return c; };
    const toBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
    const small = document.createElement('canvas'); small.width = small.height = 16; const sx = small.getContext('2d', { willReadFrequently: true }); sx.fillStyle = '#fff'; sx.fillRect(0, 0, 16, 16); sx.drawImage(bmp, 0, 0, 16, 16);
    const px = [[0, 0], [15, 0], [0, 15], [15, 15]].map(p => { const d = sx.getImageData(p[0], p[1], 1, 1).data; return (d[0] + d[1] + d[2]) / 3 * (d[3] / 255) + 255 * (1 - d[3] / 255); });
    const whiteBg = px.reduce((a, b) => a + b, 0) / 4 > 215, ratio = w / h;
    const ok = Math.min(w, h) >= 200 && ratio >= 0.4 && ratio <= 2.5;
    const out = { w, h, whiteBg, ok };
    if (ok || force) { out.full = await toBlob(draw(600), 0.85); out.thumb = await toBlob(draw(96), 0.8); }
    return out;
  }
  async function fetchImage(url, force) {
    const known = await DB.get('urls', url); if (known) return { hash: known, known: true };
    const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
    try {
      const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const blob = await r.blob(); if (!/^image\//.test(blob.type) || blob.size < 2000) throw new Error('not an image');
      const hash = await hashBlob(blob); await DB.put('urls', url, hash);
      if (await DB.get('blobs', hash)) return { hash, known: true };
      const p = await process(blob, force); if (!p.ok && !force) return { hash, bad: 'صورة صغيرة أو بنسبة أبعاد غير مناسبة' };
      await DB.put('blobs', hash, p.full); await DB.put('thumbs', hash, p.thumb); return { hash, whiteBg: p.whiteBg };
    } finally { clearTimeout(t); }
  }

  /* ---------- items ---------- */
  const keyOfMed = m => m.catalogId || 'm:' + m.id;
  const itemOfMed = m => { const c = (m.catalogId && Cat.get(m.catalogId)) || Cat.byBarcode(m.barcode); return c || { id: 'm:' + m.id, brand: m.name, barcode: m.barcode || '', ingredient: m.ingredient || '', generic: m.ingredient || '', strength: '', form: '', company: '' }; };
  const stockKeys = () => new Set(Store.db.meds.map(m => itemOfMed(m).id));
  const queries = it => { const base = toks(it.brand).join(' '); return [...new Set([it.brand, [it.generic || it.ingredient, base].filter(Boolean).join(' ')].filter(x => x && x.length > 3))].slice(0, 2); };

  const S = { running: false, stop: false, cur: '', done: 0, found: 0, stats: null, names: new Map(), stock: new Map(), urls: new Map(), ts: 0, log: [] };
  const Img = window.Img = {
    S,
    async refresh() {
      let all = []; try { all = await DB.all('meta'); } catch (e) { S.err = e.message; }
      const cnt = { confirmed: 0, review: 0, none: 0, rejected: 0 }, src = {}; S.names = new Map(); S.review = []; S.recent = [];
      all.forEach(m => { cnt[m.status] = (cnt[m.status] || 0) + 1; if (m.status === 'confirmed') { src[m.source] = (src[m.source] || 0) + 1; (m.names || []).forEach(n => S.names.set(norm(n), m.key)); S.recent.push(m); } if (m.status === 'review') S.review.push(m); });
      S.recent.sort((a, b) => (b.fetchedAt || '').localeCompare(a.fetchedAt || '')); S.metas = new Map(all.map(m => [m.key, m]));
      const cat = typeof Cat !== 'undefined' && Cat.seed ? Cat.all() : [], total = cat.filter(c => !PLACEHOLDER.test(c.brand)).length;
      const sk = stockKeys(); let stockHave = 0; sk.forEach(k => { const m = S.metas.get(k); if (m && m.status === 'confirmed') stockHave++; });
      S.stock = new Map(Store.db.meds.map(m => [norm(m.name), itemOfMed(m).id]));
      S.stats = { total, ...cnt, searched: all.length, unsearched: Math.max(0, total - all.length), pct: total ? Math.round(cnt.confirmed / total * 1000) / 10 : 0, src, stockTotal: sk.size, stockHave };
      S.ts = Date.now(); Img.decorate(); Img.repaint(); return S.stats;
    },
    repaint() { if (/^#\/(images|catalog\/images)/.test(location.hash) && !document.querySelector('.modal-bg')) { const a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) App.render(); } },
    async url(key, kind) {
      const m = S.metas && S.metas.get(key); if (!m || !m.hash) return '';
      const ck = key + (kind || 't'); if (S.urls.has(ck)) return S.urls.get(ck);
      const b = await DB.get(kind === 'f' ? 'blobs' : 'thumbs', m.hash); if (!b) return ''; const u = URL.createObjectURL(b); S.urls.set(ck, u); return u;
    },
    decorate() {
      if (/^#\/catalog/.test(location.hash)) return;
      const root = document.getElementById('app'); if (!root || (!S.names.size && !S.stock.size)) return;
      let need = 0;
      root.querySelectorAll('td,b,strong,.nm,.name').forEach(el => {
        if (el.dataset.pimg || el.querySelector('td,b,strong,.nm,.name,img,button')) return;
        const t = norm(el.textContent); if (!t || t.length > 90) return;
        const key = S.names.get(t) || S.stock.get(t); if (!key) return;
        el.dataset.pimg = '1'; const m = S.metas && S.metas.get(key), ok = m && m.status === 'confirmed';
        const ck = key + 't';
        if (ok && S.urls.has(ck)) { const i = document.createElement('img'); i.className = 'pimg'; i.alt = ''; i.src = S.urls.get(ck); i.title = 'المصدر: ' + (m.source || ''); el.prepend(i); }
        else { const s = document.createElement('span'); s.className = 'pimg ph'; s.textContent = '💊'; el.prepend(s); if (ok) { need++; Img.url(key).then(u => { if (u) { const i = document.createElement('img'); i.className = 'pimg'; i.alt = ''; i.src = u; i.title = 'المصدر: ' + (m.source || ''); if (s.isConnected) s.replaceWith(i); } }); } }
      });
    },
    pick(scope) {
      const sk = stockKeys(), cat = Cat.all().filter(c => !PLACEHOLDER.test(c.brand)), seen = new Set(), out = [];
      const add = it => { if (!it || seen.has(it.id) || (S.metas && S.metas.has(it.id))) return; seen.add(it.id); out.push(it); };
      Store.db.meds.forEach(m => add(itemOfMed(m)));
      if (scope !== 'stock') { cat.filter(bcOk).forEach(add); if (scope === 'all') cat.forEach(add); }
      return out;
    },
    async one(it) {
      const log = (st, c) => { S.log.unshift(it.brand.slice(0, 40) + ' — ' + st + (c ? ' (' + c.source + ' ' + c.score + ')' : '')); S.log.length = Math.min(S.log.length, 8); };
      const cfg = SETTINGS(); let best = null, tried = 0;
      const consider = async (cands) => {
        for (const c of cands) {
          if (S.stop) return;
          const sc = score(it, c); if (sc.status === 'reject') continue;
          if (!best || sc.score > best.sc.score) best = { c, sc };
          if (sc.status === 'confirmed') return;
        }
      };
      const done = () => best && best.sc.status === 'confirmed';
      try {
        if (bcOk(it)) {
          if (cfg.sources.off) { tried++; await consider(await SOURCES.off.byBarcode(it)); }
          if (!done() && cfg.sources.custom) { tried++; await consider(await SOURCES.custom.run(it, it.barcode, true)); }
        }
        for (const q of queries(it)) {
          if (done() || S.stop) break;
          if (cfg.sources.commons) { tried++; await consider(await SOURCES.commons.byName(q)); }
          if (!done() && cfg.sources.custom) { tried++; await consider(await SOURCES.custom.run(it, q, false)); }
          if (!done() && cfg.sources.off && cfg.nameSearch) { tried++; await consider(await SOURCES.off.byName(q)); }
        }
      } catch (e) { }
      if (S.stop && !best) return;
      const rec = { key: it.id, name: it.brand, names: [it.brand, [it.brand, it.strength].filter(Boolean).join(' ')], fetchedAt: new Date().toISOString(), tries: ((S.metas && S.metas.get(it.id) || {}).tries || 0) + 1 };
      if (best) {
        let st = best.sc.status, note = '';
        try {
          const f = await fetchImage(best.c.image);
          if (f.bad) { st = 'none'; note = f.bad; } else { rec.hash = f.hash; if (f.whiteBg === false && st === 'confirmed') { st = 'review'; note = 'الخلفية ليست بيضاء'; } }
        } catch (e) { st = 'none'; note = 'تعذّر تنزيل الصورة'; }
        Object.assign(rec, { status: st, conf: best.sc.score, source: best.c.source, url: best.c.image, page: best.c.page, license: best.c.license, cand: best.c.name, bc: best.sc.bc, note });
        if (st === 'confirmed') S.found++;
      } else Object.assign(rec, { status: 'none', note: tried ? 'لا توجد مطابقة مؤكدة' : 'لا مصدر مفعّل' });
      await DB.put('meta', it.id, rec); S.metas && S.metas.set(it.id, rec); log(rec.status, best && { source: best.c.source, score: best.sc.score });
    },
    async start(limit, scope) {
      if (S.running) return; S.running = true; S.stop = false; S.done = 0; S.found = 0;
      try { await Img.refresh(); const list = Img.pick(scope || 'stock').slice(0, limit || 25); S.total = list.length;
        for (const it of list) { if (S.stop) break; S.cur = it.brand; await Img.one(it); S.done++; if (S.done % 3 === 0) await Img.refresh(); }
      } catch (e) { S.err = e.message; }
      S.running = false; S.cur = ''; await Img.refresh();
    },
    stop() { S.stop = true; },
    async retryMissing() { const all = await DB.all('meta'); for (const m of all) if (m.status === 'none') await DB.del('meta', m.key); await Img.refresh(); },
    async decide(key, ok) { const m = S.metas.get(key); if (!m) return; m.status = ok ? 'confirmed' : 'rejected'; m.manual = true; await DB.put('meta', key, m); await Img.refresh(); },
    can() { const r = window.Ext && window.ROLES && ROLES[Ext.user().role]; return !r || r.tabs === '*' || (Array.isArray(r.tabs) && r.tabs.includes('images')); },
    async setBlob(key, name, blob, source, url) {
      const hash = await hashBlob(blob), p = await process(blob, true); if (!p.full) throw new Error('تعذّر قراءة الصورة');
      if (!(await DB.get('blobs', hash))) { await DB.put('blobs', hash, p.full); await DB.put('thumbs', hash, p.thumb); }
      if (url) await DB.put('urls', url, hash);
      [key + 't', key + 'f'].forEach(k => S.urls.delete(k));
      await DB.put('meta', key, { key, name, names: [name], status: 'confirmed', manual: true, conf: 1, source: source || 'manual', url: url || '', license: 'رفع يدوي', hash, fetchedAt: new Date().toISOString(), tries: 1 });
      await Img.refresh(); fillThumbs();
    },
    async remove(key) { await DB.del('meta', key); [key + 't', key + 'f'].forEach(k => S.urls.delete(k)); await Img.refresh(); fillThumbs(true); },
    score, norm
  };

  /* ---------- page ---------- */
  const f0 = n => Number(n || 0).toLocaleString('en-US');
  const SRC_L = { openfoodfacts: 'Open Food Facts', openbeautyfacts: 'Open Beauty Facts', openproductsfacts: 'Open Products Facts', commons: 'Wikimedia Commons', manual: 'رفع يدوي' };
  
  if (window.ROLES) ['pharmacist'].forEach(r => { if (ROLES[r] && Array.isArray(ROLES[r].tabs) && !ROLES[r].tabs.includes('images')) ROLES[r].tabs.push('images'); });
  Pages.images = {
    side() { return ''; },
    main() {
      const st = S.stats, cfg = SETTINGS(), sc = App.state.imgScope || 'stock', lim = App.state.imgLimit || '25';
      if (!st) return '<div class="card">جارٍ التحميل…</div>';
      const kpi = (l, v, c) => `<div class="card" style="text-align:center"><div style="font-size:12px;color:#5b7b70">${l}</div><b style="font-size:22px;color:${c || '#0e8f69'}">${v}</b></div>`;
      const rev = (S.review || []).slice(0, 12).map(m => `<div class="card" style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><img class="pimg" style="width:64px;height:64px" data-rv="${esc(m.key)}" alt=""><div style="flex:1"><b>${esc(m.name)}</b><br><small>المرشّح: ${esc(m.cand || '')} · ${esc(SRC_L[m.source] || m.source || '')} · ثقة ${Math.round((m.conf || 0) * 100)}%${m.note ? ' · ' + esc(m.note) : ''}</small></div><button class="btn primary" data-act="imgOk" data-key="${esc(m.key)}">اعتماد</button><button class="btn" data-act="imgNo" data-key="${esc(m.key)}">رفض</button></div>`).join('');
      const recent = UI.table(['الدواء', 'المصدر', 'الثقة', 'الرخصة', 'تاريخ الجلب'], (S.recent || []).slice(0, 10).map(m => [esc(m.name), esc(SRC_L[m.source] || m.source), Math.round((m.conf || 0) * 100) + '%', esc(m.license || ''), esc((m.fetchedAt || '').slice(0, 10))]), 'لا توجد صور معتمدة بعد');
      const srcRows = Object.keys(st.src).map(k => `<span class="chip">${esc(SRC_L[k] || k)}: ${f0(st.src[k])}</span>`).join(' ') || '—';
      const prog = S.running ? `<div class="note"><p>⏳ جارٍ البحث: <b>${esc(S.cur)}</b> (${S.done}/${S.total}) · وُجدت ${S.found}</p></div>` : '';
      return `<div class="card"><h3>صور الأدوية — لوحة المتابعة</h3><p>بحث متعدد المصادر، مطابقة صارمة (الاسم، التركيز، الشكل، الحجم، الشركة، الباركود). المؤكدة تُربط تلقائياً، المحتملة للمراجعة، الضعيفة تُرفض. الصور تُخزَّن في IndexedDB وليس في قاعدة البيانات.</p></div>
      <div class="grid g4" style="margin:12px 0">${kpi('إجمالي المنتجات', f0(st.total))}${kpi('صور مؤكدة', f0(st.confirmed))}${kpi('تحتاج مراجعة', f0(st.review), '#d97706')}${kpi('بدون صورة (بحث فاشل)', f0(st.none + st.rejected), '#dc2626')}${kpi('لم يُبحث بعد', f0(st.unsearched), '#64748b')}${kpi('نسبة الاكتمال', st.pct + '%')}${kpi('أصناف المخزن بصور', f0(st.stockHave) + ' / ' + f0(st.stockTotal))}</div>
      <div class="card" style="margin-bottom:12px"><b>المصادر (عدد الصور):</b> ${srcRows}</div>${prog}
      <div class="card" style="margin-bottom:12px"><div class="toolbar">
        <label>النطاق <select data-model="imgScope"><option value="stock"${sc === 'stock' ? ' selected' : ''}>أصناف المخزن</option><option value="barcode"${sc === 'barcode' ? ' selected' : ''}>المخزن + ذات الباركود</option><option value="all"${sc === 'all' ? ' selected' : ''}>كل الكتالوج</option></select></label>
        <label>الدفعة <select data-model="imgLimit">${['10', '25', '100', '500', '5000'].map(v => `<option${lim === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        ${S.running ? '<button class="btn red" data-act="imgStop">⏹ إيقاف</button>' : '<button class="btn primary" data-act="imgStart">▶ بدء / استئناف البحث</button>'}
        <button class="btn" data-act="imgRetry">🔁 إعادة البحث للناقصة</button></div>
        <div class="toolbar" style="margin-top:6px"><span>المصادر المفعّلة:</span>${['off', 'commons', 'custom'].map(k => `<label><input type="checkbox" data-act="imgSrc" data-s="${k}"${cfg.sources[k] ? ' checked' : ''}> ${k === 'off' ? 'Open Facts' : k === 'commons' ? 'Wikimedia Commons' : 'مخصص'}</label>`).join(' ')}</div>
        <small>معدّل الطلبات محدود (≈1 طلب/ثانية، والبحث بالاسم في Open Facts كل 6.5 ثانية) والبحث قابل للإيقاف والاستئناف؛ الدواء الذي لا تُوجد له مطابقة يبقى بلا صورة (أيقونة افتراضية).</small></div>
      ${S.log && S.log.length ? `<div class="card" style="margin-bottom:12px"><b>آخر العمليات</b><br><small>${S.log.map(esc).join('<br>')}</small></div>` : ''}
      <h4>للمراجعة اليدوية (${f0(st.review)})</h4>${rev || UI.empty('✅', 'لا توجد صور بانتظار المراجعة')}
      <h4 style="margin-top:14px">آخر الصور المعتمدة</h4>${recent}`;
    },
    mounted() { if (!S.stats || Date.now() - S.ts > 4000) Img.refresh(); document.querySelectorAll('img[data-rv]').forEach(i => Img.url(i.dataset.rv, 'f').then(u => { if (u) i.src = u; })); }
  };
  Actions.imgStart = () => Img.start(parseInt(App.state.imgLimit || '25', 10), App.state.imgScope || 'stock').then(() => 0) && setTimeout(() => App.render(), 50);
  Actions.imgStop = () => { Img.stop(); UI.toast('سيتوقف البحث بعد الدواء الحالي'); };
  Actions.imgRetry = () => Img.retryMissing().then(() => UI.toast('أُعيدت الأصناف الناقصة إلى قائمة البحث'));
  Actions.imgOk = el => Img.decide(el.dataset.key, true);
  Actions.imgNo = el => Img.decide(el.dataset.key, false);
  Actions.imgSrc = el => { SETTINGS().sources[el.dataset.s] = el.checked ? 1 : 0; Store.save(); };

  /* thumbnails next to names in inventory, sales, purchases, search, POS */
  const st = document.createElement('style');
  st.textContent = '.pimg{width:28px;height:28px;object-fit:contain;border-radius:6px;background:#fff;border:1px solid #dcebe5;margin-inline-end:8px;vertical-align:middle;display:inline-block}.pimg.ph{display:inline-flex;align-items:center;justify-content:center;background:#eef6f3;font-size:15px}';
  document.head.appendChild(st);
  const _render = App.render;
  App.render = function () { _render.apply(this, arguments); try { Img.decorate(); } catch (e) { } };
  /* ---------- catalog integration: thumbnails tied to the drug record + per-drug image management ---------- */
  function fillThumbs(reset) {
    document.querySelectorAll('[data-ikey]').forEach(el => {
      const key = el.dataset.ikey, fb = el.dataset.fb || '';
      Img.url(key, el.dataset.big ? 'f' : 't').then(u => {
        const src = u || fb; if (!el.isConnected) return;
        if (src) { if (el.tagName === 'IMG') el.src = src; else { const i = document.createElement('img'); i.className = el.className.replace(' ph', ''); i.alt = ''; i.dataset.ikey = key; i.dataset.fb = fb; if (el.dataset.big) i.dataset.big = '1'; i.src = src; el.replaceWith(i); } }
        else if (reset && el.tagName === 'IMG') { const d = document.createElement('div'); d.className = el.className + ' ph'; d.dataset.ikey = key; d.textContent = '💊'; el.replaceWith(d); }
      });
    });
  }
  const _modal = UI.modal;
  UI.modal = function () { const r = _modal.apply(this, arguments); setTimeout(() => { Img.refresh().then(fillThumbs).catch(() => { }); }, 0); return r; };
  const _catMounted = Pages.catalog.mounted;
  Pages.catalog.mounted = function (sub) {
    if (sub === 'images') return Pages.images.mounted();
    if (_catMounted) _catMounted.apply(this, arguments);
    if (!S.stats) Img.refresh().then(fillThumbs).catch(() => { }); else fillThumbs();
  };
  const _route = App.route;
  App.route = function () { const r = _route.apply(this, arguments); return r.tab === 'images' ? { tab: 'catalog', sub: 'images', arg: '' } : r; };
  if (location.hash === '#/images') location.replace('#/catalog/images');

  const mgKey = () => App.state.imgKey, mgItem = () => Cat.get(mgKey());
  const mgPaint = async () => {
    const box = document.getElementById('imgMgPrev'); if (!box) return; const u = await Img.url(mgKey(), 'f'), m = S.metas && S.metas.get(mgKey());
    box.innerHTML = u ? `<img src="${u}" style="max-width:220px;max-height:220px;border:1px solid #dcebe5;border-radius:10px;background:#fff">` : '<span>لا توجد صورة لهذا الدواء</span>';
    const info = document.getElementById('imgMgInfo'); if (info) info.textContent = m && m.hash ? 'المصدر: ' + (SRC_L[m.source] || m.source || '') + (m.fetchedAt ? ' · ' + m.fetchedAt.slice(0, 10) : '') : '';
  };
  const mgDone = async (msg) => { await Img.refresh(); fillThumbs(true); await mgPaint(); if (msg) UI.toast(msg); };
  Actions.imgManage = el => {
    if (!Perm.edit()) return Perm.denied('إدارة صور الأدوية'); const c = Cat.get(el.dataset.id); if (!c) return; App.state.imgKey = c.id;
    UI.modal({ title: 'صورة الدواء — ' + c.brand, noSubmit: true, body: `<div id="imgMgPrev" style="text-align:center;margin-bottom:8px"></div><small id="imgMgInfo"></small>
      <div class="toolbar" style="margin:10px 0"><label class="btn sm">📷 رفع / استبدال صورة<input type="file" accept="image/*" data-change="imgFile" hidden></label><button type="button" class="btn sm red" data-act="imgDel">🗑 حذف الصورة</button></div>
      <div class="toolbar"><input class="inp" id="imgMgUrl" dir="ltr" placeholder="أو الصق رابط صورة https://…" style="flex:1"><button type="button" class="btn sm" data-act="imgUrl">إضافة من الرابط</button></div>
      <small>يمكنك أيضاً لصق صورة من الحافظة (Ctrl+V). ارفع صورة هذا الدواء نفسه فقط (نفس التركيز والشركة والعبوة). تُحفظ الصورة مرتبطة بسجل الدواء وتظهر في البحث والقائمة.</small>` });
    setTimeout(mgPaint, 30);
  };
  const mgSet = async (blob, source, url) => { const c = mgItem(); if (!c) return; try { await Img.setBlob(c.id, c.brand, blob, source, url); Repo.audit && Repo.audit('صورة دواء', c.brand + ' — إضافة/استبدال'); await mgDone('تم ربط الصورة بالدواء'); } catch (e) { UI.toast(e.message || 'فشل حفظ الصورة', 'err'); } };
  Actions.imgFile = el => { if (!Perm.edit()) return Perm.denied('رفع صورة'); const f = el.files && el.files[0]; if (f) mgSet(f, 'manual'); };
  Actions.imgUrl = async () => {
    if (!Perm.edit()) return Perm.denied('إضافة صورة'); const u = (document.getElementById('imgMgUrl').value || '').trim(); if (!/^https?:\/\//.test(u)) return UI.toast('أدخل رابطاً صحيحاً يبدأ بـ http', 'err');
    try { const r = await fetch(u); if (!r.ok) throw 0; const b = await r.blob(); if (!/^image\//.test(b.type)) throw 0; await mgSet(b, 'manual', u); } catch (e) { UI.toast('تعذّر تنزيل الصورة من الرابط (قد يمنعها الموقع) — ارفعها كملف', 'err'); }
  };
  Actions.imgDel = () => {
    if (!Perm.edit()) return Perm.denied('حذف صورة'); const c = mgItem(); if (!c) return;
    Img.remove(c.id).then(() => { Repo.audit && Repo.audit('صورة دواء', c.brand + ' — حذف'); mgPaint(); UI.toast('حُذفت صورة الدواء'); });
  };
  document.addEventListener('paste', e => {
    if (!document.getElementById('imgMgPrev')) return; const it = [...(e.clipboardData && e.clipboardData.items || [])].find(x => /^image\//.test(x.type)); if (it && Perm.edit()) { e.preventDefault(); mgSet(it.getAsFile(), 'manual'); }
  });
  setTimeout(() => { Img.refresh().then(fillThumbs).catch(() => { }); }, 600);
})();
