/* OLIVIA AI chat (service mode): ChatGPT-style assistant in the «المساعد الذكي» side panel.
   All answers come from the service (ai.chat): OpenAI function-calling over permission-scoped DB queries; the API key never reaches this file.
   Proposed write actions are shown as cards and only run when the user presses «موافقة». */
(() => {
  const api = () => typeof Auth !== 'undefined' && Auth.apiMode;
  if (typeof Pages === 'undefined' || !Pages.smart) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = () => App.state.ai = App.state.ai || { chatId: null, msgs: [], busy: false, status: null, chats: null, cfg: false, actions: [] };

  function md(t) {
    const lines = esc(t).split('\n'), out = []; let tbl = [];
    const flush = () => { if (!tbl.length) return; const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const body = tbl.filter(r => !/^[\s|:-]+$/.test(r)); out.push('<table class="tbl" style="font-size:12px;margin:6px 0"><thead><tr>' + cells(body[0]).map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' + body.slice(1).map(r => '<tr>' + cells(r).map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>'); tbl = []; };
    for (const l of lines) { if (/^\s*\|.*\|\s*$/.test(l)) { tbl.push(l.trim()); continue; } flush(); out.push(/^\s*[-*] /.test(l) ? '• ' + l.replace(/^\s*[-*] /, '') + '<br>' : l + '<br>'); }
    flush(); return out.join('').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  }
  const bubble = m => `<div class="msg ${m.role === 'user' ? 'me' : 'bot'}" style="max-width:96%">${m.role === 'user' ? esc(m.content) : md(m.content)}${m.tools && m.tools.length ? `<div style="font-size:11px;opacity:.7;margin-top:4px">🔎 من بيانات النظام: ${esc([...new Set(m.tools)].join('، '))}</div>` : ''}${m.mode === 'local' ? '<div style="font-size:11px;opacity:.7">وضع محلي (بدون OpenAI)</div>' : ''}</div>`;
  const actionCard = a => `<div class="card" style="padding:10px;border:1px dashed var(--g)"><b>إجراء مقترح — بانتظار موافقتك</b><div style="margin:6px 0">${esc(a.summary)}</div>${a.reason ? `<small class="muted">السبب: ${esc(a.reason)}</small><br>` : ''}<button class="btn primary sm" data-act="aiDecide" data-id="${esc(a.id)}" data-ok="1">✔ موافقة وتنفيذ</button> <button class="btn sm" data-act="aiDecide" data-id="${esc(a.id)}">✖ رفض</button></div>`;

  function paint() {
    const st = S(), box = document.getElementById('aiBody'); if (!box) return;
    box.innerHTML = (st.msgs.length ? st.msgs.map(bubble).join('') : '<div class="msg bot">مرحباً! اسألني عن المخزون والمبيعات والأرباح والموردين والصلاحية — أجيب من بيانات النظام الحقيقية وحسب صلاحياتك. مثال: «شكد ربحنا هالشهر؟»</div>') +
      st.actions.filter(a => a.status === 'pending').map(actionCard).join('') + (st.busy ? '<div class="msg bot">⏳ جاري التحليل…</div>' : '');
    box.scrollTop = box.scrollHeight;
    const badge = document.getElementById('aiBadge'); if (badge) badge.textContent = st.status ? (st.status.ready ? '🟢 متصل بـ OpenAI' : st.status.hasKey ? '⚪ معطّل' : '⚪ بدون مفتاح — وضع محلي') : '';
    const cfg = document.getElementById('aiCfg'); if (cfg) cfg.style.display = st.cfg ? '' : 'none';
    const hist = document.getElementById('aiHist'); if (hist && st.chats) hist.innerHTML = '<option value="">محادثة جديدة</option>' + st.chats.map(c => `<option value="${esc(c.id)}" ${c.id === st.chatId ? 'selected' : ''}>${esc(c.title)}</option>`).join('');
  }
  async function refresh() {
    const st = S(), s = await Auth.call('ai.status'); if (s && s.ok) st.status = s;
    const h = await Auth.call('ai.history'); if (h && h.ok) st.chats = h.chats;
    const a = await Auth.call('ai.actions'); if (a && a.ok) st.actions = a.actions;
    paint();
  }

  const oldAfter = Pages.smart.after, oldMounted = Pages.smart.mounted;
  const panel = () => {
    const st = S(), admin = Auth.can('users.admin');
    const chips = ['شكد ربحنا هالشهر؟', 'شنو نشتري باجر؟', 'أدوية قريبة الانتهاء', 'أكثر مورد علينا ديون', 'أصناف ما انباعت شهرين'];
    return `<aside class="chat" style="width:400px"><div class="chat-head">🤖 <b>المساعد الذكي</b> <small id="aiBadge" class="muted"></small><span style="flex:1"></span><button class="btn sm" data-act="aiNew" title="محادثة جديدة">＋</button>${admin ? ' <button class="btn sm" data-act="aiCfgToggle" title="إعدادات الاتصال">⚙</button>' : ''}</div>
      <div style="padding:6px 10px"><select class="inp" id="aiHist" style="width:100%"><option value="">محادثة جديدة</option></select></div>
      ${admin ? `<div id="aiCfg" class="card" style="display:none;margin:0 10px 8px;padding:10px"><b>اتصال OpenAI</b><p class="muted" style="font-size:12px">المفتاح يُحفظ مشفّراً على هذا الجهاز داخل الخدمة ولا يظهر هنا بعد الحفظ. يمكنك بدلاً من ذلك ضبط متغير البيئة <bdi dir="ltr">OLIVIA_OPENAI_KEY</bdi>. تعطيل الاتصال لا يؤثر على باقي النظام.</p>
        <input class="inp" id="aiKey" type="password" dir="ltr" autocomplete="off" placeholder="sk-… (اتركه فارغاً بدون تغيير)"> <input class="inp" id="aiModel" dir="ltr" placeholder="gpt-4o-mini" value="${esc((st.status && st.status.model) || '')}">
        <label><input type="checkbox" id="aiOn" ${st.status && st.status.enabled === false ? '' : 'checked'}> تفعيل الاتصال</label><br><button class="btn primary sm" data-act="aiCfgSave">حفظ</button> <button class="btn sm" data-act="aiKeyClear">حذف المفتاح</button></div>` : ''}
      <div class="chat-msgs" id="aiBody" style="max-height:calc(100vh - 380px);min-height:260px"></div>
      <div class="chat-foot"><div class="chat-chips">${chips.map(c => `<button type="button" data-act="aiSend" data-t="${c}">${c}</button>`).join('')}</div><div style="display:flex;gap:6px"><input class="inp" id="aiIn" data-enter="aiSend" placeholder="اسأل عن المخزون، الأرباح، الموردين…" autocomplete="off"><button class="btn primary" data-act="aiSend">➤</button></div>
      <small class="muted">الإجابات من بيانات النظام. القرارات الدوائية للصيدلي المختص.</small></div></div>`;
  };
  const oldMain = Pages.smart.main;
  Pages.smart.main = function (sub, ...a) { return api() && sub === 'chat' ? '<div class="page-head"><h2>🤖 المساعد الذكي</h2></div>' + panel() : oldMain.call(this, sub, ...a); };
  Pages.smart.after = function (...a) { return api() ? '' : (oldAfter ? oldAfter.apply(this, a) : ''); };
  Pages.smart.mounted = function (...a) { if (oldMounted) oldMounted.apply(this, a); if (api() && document.getElementById('aiBody')) { paint(); refresh(); } };

  Actions.aiSend = async el => {
    const st = S(), inp = document.getElementById('aiIn'), t = ((el && el.dataset && el.dataset.t) || (inp && inp.value) || '').trim(); if (!t || st.busy) return;
    if (inp) inp.value = ''; st.msgs.push({ role: 'user', content: t }); st.busy = true; paint();
    const r = await Auth.call('ai.chat', { chatId: st.chatId, message: t }); st.busy = false;
    if (!r || r.error) { st.msgs.push({ role: 'assistant', content: '⚠ ' + ((r && r.error) || 'تعذر الحصول على رد') }); if (r && r.chatId) st.chatId = r.chatId; }
    else { st.chatId = r.chatId; st.msgs.push({ role: 'assistant', content: r.answer, tools: r.tools, mode: r.mode }); st.actions = r.actions || st.actions; }
    paint(); Auth.call('ai.history').then(h => { if (h && h.ok) { st.chats = h.chats; paint(); } });
  };
  Actions.aiNew = () => { const st = S(); st.chatId = null; st.msgs = []; paint(); };
  Actions.aiOpen = async el => { const st = S(), id = el && el.value; if (!id) return Actions.aiNew(); const r = await Auth.call('ai.history', { chatId: id }); if (r && r.ok) { st.chatId = id; st.msgs = r.chat.messages; paint(); } };
  Actions.aiDecide = async el => {
    const r = await Auth.call('ai.decide', { id: el.dataset.id, approve: !!el.dataset.ok }); const st = S();
    if (r && r.error) UI.toast(r.error, 'err'); else { UI.toast(el.dataset.ok ? 'تم تنفيذ الإجراء بعد موافقتك' : 'تم رفض الإجراء'); st.msgs.push({ role: 'assistant', content: (el.dataset.ok ? '✔ نُفّذ: ' : '✖ رُفض: ') + r.action.summary }); }
    const a = await Auth.call('ai.actions'); if (a && a.ok) st.actions = a.actions; paint();
  };
  Actions.aiCfgToggle = () => { const st = S(); st.cfg = !st.cfg; paint(); };
  Actions.aiCfgSave = async () => {
    const v = { enabled: document.getElementById('aiOn').checked, model: document.getElementById('aiModel').value.trim() || undefined }, k = document.getElementById('aiKey').value.trim(); if (k) v.key = k;
    const r = await Auth.call('ai.config', v); if (r && r.error) return UI.toast(r.error, 'err'); document.getElementById('aiKey').value = ''; S().status = r; UI.toast('تم حفظ إعدادات الاتصال'); paint();
  };
  Actions.aiKeyClear = async () => { const r = await Auth.call('ai.config', { clearKey: true }); if (r && !r.error) { S().status = r; UI.toast('تم حذف المفتاح'); paint(); } };
  const oldGo = Actions.goSmart; Actions.goSmart = () => { if (api()) location.hash = '#/smart/chat'; else if (oldGo) oldGo(); };
  document.addEventListener('change', e => { if (e.target && e.target.id === 'aiHist') Actions.aiOpen(e.target); });
})();
