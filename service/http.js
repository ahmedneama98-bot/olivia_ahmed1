'use strict';
/* Optional HTTP transport for the OLIVIA service (LAN / mobile / headless tests). Off by default.
   POST /api/<method>  body: { token, payload }  ->  JSON. Binds to 127.0.0.1 unless a host is given. */
const http = require('http');
function serve(service, { port = 8787, host = '127.0.0.1', origins = [] } = {}) {
  const srv = http.createServer((req, res) => {
    const origin = req.headers.origin;
    const allow = origin && (origins.includes('*') || origins.includes(origin)) ? origin : '';
    const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    if (allow) { h['Access-Control-Allow-Origin'] = allow; h['Access-Control-Allow-Headers'] = 'content-type'; h['Vary'] = 'Origin'; }
    if (req.method === 'OPTIONS') { res.writeHead(204, h); return res.end(); }
    const m = /^\/api\/([\w.]+)$/.exec(req.url || '');
    if (req.method !== 'POST' || !m) { res.writeHead(404, h); return res.end('{"error":"not found"}'); }
    let body = ''; req.on('data', d => { body += d; if (body.length > 64e6) req.destroy(); });
    req.on('end', () => {
      let j = {}; try { j = JSON.parse(body || '{}'); } catch (e) { res.writeHead(400, h); return res.end('{"error":"bad json"}'); }
      Promise.resolve(service.handle(m[1], j.token, j.payload)).then(r => { res.writeHead(200, h); res.end(JSON.stringify(r)); });
    });
  });
  return new Promise(r => srv.listen(port, host, () => r(srv)));
}
module.exports = { serve };
