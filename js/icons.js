/* Replaces emoji glyphs in the UI with consistent line icons (display only; data and logic are untouched) */
(function () {
  const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`, P = d => `<path d="${d}"/>`, R = (x, y, w, h, rx) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx || 0}"/>`;
  const I = {
    shield: P('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
    bell: P('M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 003.4 0'),
    gear: C(12, 12, 3) + P('M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1'),
    globe: C(12, 12, 10) + P('M2 12h20M12 2a15 15 0 010 20 15 15 0 010-20'),
    moon: P('M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z'),
    receipt: P('M4 2v20l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V2l-3 2-2.5-2L12 4 9.5 2 7 4zM8 9h8M8 13h8'),
    archive: R(3, 3, 18, 5, 1) + P('M5 8v11a2 2 0 002 2h10a2 2 0 002-2V8M10 12h4'),
    pill: P('M10.5 20.5l10-10a4.95 4.95 0 10-7-7l-10 10a4.95 4.95 0 107 7zM8.5 8.5l7 7'),
    building: R(4, 2, 16, 20, 2) + P('M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01'),
    cart: C(9, 21, 1) + C(20, 21, 1) + P('M1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6'),
    briefcase: R(2, 7, 20, 14, 2) + P('M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16'),
    users: P('M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2') + C(9, 7, 4) + P('M23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8'),
    user: P('M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2') + C(12, 7, 4),
    chart: P('M3 3v18h18M7 16v-5M12 16V7M17 16v-8'),
    help: C(12, 12, 10) + P('M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01'),
    plus: P('M12 5v14M5 12h14'),
    clock: C(12, 12, 10) + P('M12 6v6l4 2'),
    phone: R(5, 2, 14, 20, 2) + P('M12 18h.01'),
    refresh: P('M21 12a9 9 0 01-15.5 6.2L3 16M3 12a9 9 0 0115.5-6.2L21 8M21 3v5h-5M3 21v-5h5'),
    up: P('M23 6l-9.5 9.5-5-5L1 18M17 6h6v6'),
    down: P('M23 18l-9.5-9.5-5 5L1 6M17 18h6v-6'),
    bag: P('M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0'),
    x: P('M18 6L6 18M6 6l12 12'),
    hourglass: P('M5 22h14M5 2h14M17 22v-4.2a2 2 0 00-.6-1.4L12 12l-4.4 4.4a2 2 0 00-.6 1.4V22M7 2v4.2a2 2 0 00.6 1.4L12 12l4.4-4.4A2 2 0 0017 6.2V2'),
    clipboard: R(8, 2, 8, 4, 1) + P('M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2M9 12h6M9 16h4'),
    ban: C(12, 12, 10) + P('M4.9 4.9l14.2 14.2'),
    undo: P('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3'),
    bot: R(3, 8, 18, 12, 3) + P('M12 8V4M8 14h.01M16 14h.01') + C(12, 3, 1),
    zap: P('M13 2L3 14h9l-1 8 10-12h-9z'),
    printer: P('M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z'),
    card: R(1, 4, 22, 16, 2) + P('M1 10h22'),
    brush: P('M19 3l-8 8M9.5 10.5l4 4M3 21c2 0 5-1 6-4l1-2.5-3.5-3.5L4 12c-3 1-3 6-1 9z'),
    alert: P('M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01'),
    pin: P('M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z') + C(12, 10, 3),
    box: P('M16.5 9.4L7.5 4.2M21 16V8a2 2 0 00-1-1.7l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.7l7 4a2 2 0 002 0l7-4a2 2 0 001-1.7zM3.3 7L12 12l8.7-5M12 22V12'),
    check: P('M20 6L9 17l-5-5'),
    image: R(3, 3, 18, 18, 2) + C(8.5, 8.5, 1.5) + P('M21 15l-5-5L5 21'),
    wallet: P('M20 12V8a2 2 0 00-2-2H5a2 2 0 010-4h13v4M3 5v14a2 2 0 002 2h15a1 1 0 001-1v-4M18 12a2 2 0 000 4h4v-4z'),
    book: P('M4 19.5A2.5 2.5 0 016.5 17H20V2H6.5A2.5 2.5 0 004 4.5zM4 19.5V22h16'),
    arrowUp: P('M12 19V5M5 12l7-7 7 7'),
    arrowDown: P('M12 5v14M19 12l-7 7-7-7'),
    search: C(11, 11, 8) + P('M21 21l-4.3-4.3'),
    truck: P('M1 3h15v13H1zM16 8h4l3 3v5h-7z') + C(5.5, 18.5, 2.5) + C(18.5, 18.5, 2.5),
    eye: P('M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z') + C(12, 12, 3),
    trash: P('M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6'),
    repeat: P('M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3'),
    cash: R(2, 6, 20, 12, 2) + C(12, 12, 2) + P('M6 12h.01M18 12h.01'),
    steth: P('M6 3H5a2 2 0 00-2 2v4a5 5 0 0010 0V5a2 2 0 00-2-2h-1M8 14v1a5 5 0 0010 0v-2') + C(18, 11, 2),
    sparkles: P('M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z'),
    file: P('M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8'),
    bulb: P('M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z'),
    calendar: R(3, 4, 18, 18, 2) + P('M16 2v4M8 2v4M3 10h18'),
    star: P('M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z'),
    target: C(12, 12, 10) + C(12, 12, 6) + C(12, 12, 2),
    tag: P('M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8zM7 7h.01'),
    inbox: P('M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.5-6.9A2 2 0 0016.8 4H7.2a2 2 0 00-1.7 1.1z'),
    folder: P('M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z'),
    save: P('M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2zM17 21v-8H7v8M7 3v5h8'),
    stop: R(5, 5, 14, 14, 2),
    grid: R(3, 3, 18, 18, 2) + P('M3 9h18M3 15h18M9 3v18M15 3v18'),
    logout: P('M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9'),
    power: P('M18.4 6.6a9 9 0 11-12.8 0M12 2v10'),
    reset: P('M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.7L3 8M3 3v5h5'),
    lock: R(3, 11, 18, 11, 2) + P('M7 11V7a5 5 0 0110 0v4')
  };
  const M = {
    '🛡': 'shield', '🔔': 'bell', '⚙': 'gear', '🌐': 'globe', '🌙': 'moon', '🧾': 'receipt', '🗄': 'archive', '🗃': 'archive', '💊': 'pill',
    '🏢': 'building', '🏛': 'building', '🏬': 'building', '🏪': 'building', '🏦': 'building', '🛒': 'cart', '💼': 'briefcase', '👥': 'users', '👤': 'user',
    '📊': 'chart', '❓': 'help', '➕': 'plus', '🕘': 'clock', '🕒': 'clock', '⏱': 'clock', '📱': 'phone', '🔄': 'refresh', '📈': 'up', '📉': 'down',
    '🛍': 'bag', '✖': 'x', '⌛': 'hourglass', '⏳': 'hourglass', '📋': 'clipboard', '🚫': 'ban', '⛔': 'ban', '↩': 'undo', '🤖': 'bot', '⚡': 'zap',
    '🖨': 'printer', '💳': 'card', '🧹': 'brush', '⚠': 'alert', '📍': 'pin', '📦': 'box', '✔': 'check', '✅': 'check', '🖼': 'image', '👛': 'wallet',
    '📚': 'book', '⬆': 'arrowUp', '⬇': 'arrowDown', '🔎': 'search', '🔍': 'search', '🚚': 'truck', '👁': 'eye', '🗑': 'trash', '🔁': 'repeat',
    '💵': 'cash', '💰': 'cash', '💸': 'cash', '🩺': 'steth', '✨': 'sparkles', '📜': 'file', '📄': 'file', '📘': 'file', '🧠': 'bulb', '📅': 'calendar',
    '🗓': 'calendar', '⭐': 'star', '🎯': 'target', '🏷': 'tag', '📭': 'inbox', '📂': 'folder', '💾': 'save', '⏹': 'stop', '🔐': 'lock', '🔒': 'lock'
  };
  const SYM = { '▦': 'grid', '⎋': 'logout', '⏻': 'power', '✦': 'sparkles', '●': 'reset' };
  const RE = new RegExp('(' + Object.keys(M).join('|') + ')\\uFE0F?', 'g'), TEST = new RegExp(Object.keys(M).join('|'));
  const svg = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|SELECT|SVG|TITLE)$/;
  function sym(n) { const k = SYM[n.nodeValue.trim()]; if (!k || !n.parentNode) return false; if (n.nodeValue.trim() === '●' && n.parentNode.tagName !== 'BUTTON') return false; const t = document.createElement('span'); t.innerHTML = svg(k); n.parentNode.replaceChild(t.firstChild, n); return true; }
  function walk(root) {
    if (!root || root.nodeType === 8) return;
    if (root.nodeType === 3) return sym(root) || fix(root);
    if (root.nodeType !== 1 || SKIP.test(root.tagName.toUpperCase()) || root.id === 'printArea') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (TEST.test(n.nodeValue) || SYM[n.nodeValue.trim()]) && !SKIP.test((n.parentNode.tagName || '').toUpperCase()) && !(n.parentNode.closest && n.parentNode.closest('#printArea,svg,textarea,[contenteditable]')) ? 1 : 2 }), list = [];
    while (w.nextNode()) list.push(w.currentNode); list.forEach(n => sym(n) || fix(n));
  }
  function fix(n) {
    if (!n.parentNode || !TEST.test(n.nodeValue)) return;
    const frag = document.createDocumentFragment(), s = n.nodeValue; let last = 0, m; RE.lastIndex = 0;
    while ((m = RE.exec(s))) { if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index))); const t = document.createElement('span'); t.className = 'icw'; t.innerHTML = svg(M[m[1]]); frag.appendChild(t.firstChild); last = m.index + m[0].length; }
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last))); n.parentNode.replaceChild(frag, n);
  }
  let pend = new Set(), raf = 0;
  const mo = new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(a => pend.add(a))); if (m_ok()) raf = raf || requestAnimationFrame(() => { raf = 0; const p = pend; pend = new Set(); p.forEach(walk); }); });
  const m_ok = () => pend.size > 0;
  mo.observe(document.body, { childList: true, subtree: true });
  walk(document.body);
})();
