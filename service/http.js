'use strict';
/* Optional HTTP transport for the OLIVIA service (LAN / mobile / headless tests). Off by default.
   POST /api/<method>  body: { token, payload }  ->  JSON. Binds to 127.0.0.1 unless a host is given.
   Requests from other machines may only call the mobile allowlist (never import/users/finance/admin methods), are size-limited and
   login attempts are rate-limited per address. Every allowed method still needs a valid session token (except login/status). */
const http = require('http');
const REMOTE_OK = new Set(['status', 'login', 'logout', 'me', 'get', 'changePassword', 'sales.sync', 'erp.query', 'ai.status', 'ai.chat', 'ai.history', 'ai.actions', 'ai.decide']);
const LOOP = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
function serve(service, { port = 8787, host = '127.0.0.1', origins = [] } = {}) {
  const tries = new Map();
  const limited = ip => { const now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < 60000); tries.set(ip, t); return t.length >= 30; };
  const srv = http.createServer((req, res) => {
    const origin = req.headers.origin, ip = req.socket.remoteAddress || '', local = LOOP.has(ip);
    const allow = origin && (origins.includes('*') || origins.includes(origin)) ? origin : '';
    const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (allow) { h['Access-Control-Allow-Origin'] = allow; h['Access-Control-Allow-Headers'] = 'content-type'; h['Vary'] = 'Origin'; }
    if (req.method === 'OPTIONS') { res.writeHead(204, h); return res.end(); }
    const m = /^\/api\/([\w.]+)$/.exec(req.url || '');
    if (req.method !== 'POST' || !m) { res.writeHead(404, h); return res.end('{"error":"not found"}'); }
    if (!local && !REMOTE_OK.has(m[1])) { res.writeHead(403, h); return res.end('{"error":"غير مسموح عبر الشبكة"}'); }
    const max = local ? 64e6 : 4e6; let body = '', dead = false;
    req.on('data', d => { body += d; if (body.length > max && !dead) { dead = true; res.writeHead(413, h); res.end('{"error":"too large"}'); req.destroy(); } });
    req.on('end', () => {
      if (dead) return;
      let j = {}; try { j = JSON.parse(body || '{}'); } catch (e) { res.writeHead(400, h); return res.end('{"error":"bad json"}'); }
      if (!local && m[1] === 'login') { if (limited(ip)) { res.writeHead(429, h); return res.end('{"error":"محاولات كثيرة، حاول بعد دقيقة"}'); } tries.get(ip).push(Date.now()); }
      Promise.resolve(service.handle(m[1], j.token, j.payload)).then(r => { res.writeHead(200, h); res.end(JSON.stringify(r)); });
    });
  });
  return new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(port, host, () => resolve(srv)); });
}
module.exports = { serve, REMOTE_OK };
