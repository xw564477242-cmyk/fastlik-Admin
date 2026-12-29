const http = require('node:http');
const dns = require('node:dns').promises;
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const log = fs.openSync(path.join(root, 'events-final.jsonl'), 'wx', 0o600);
const base = '/__fastlink_probe__';
const routes = { [base + '/cli']: 'cli', [base + '/iab']: 'iab', [base + '/system']: 'system', [base + '/redirect']: 'redirect', [base + '/landing']: 'landing' };
const counts = { cli: 0, iab: 0, system: 0, redirect: 0, landing: 0 };
let redirectAt = 0;
let finished = false;
function record(event) {
  const item = { timeUTC: new Date().toISOString(), ...event };
  const line = JSON.stringify(item) + '\n';
  fs.writeSync(log, line); process.stdout.write(line);
}
const server = http.createServer((req, res) => {
  // Only exact paths qualify: queries and every OAuth callback are rejected unread.
  const category = req.method === 'GET' ? routes[req.url] : undefined;
  if (!category) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end('Not a diagnostic path'); return; }
  counts[category]++;
  const afterRedirect = category === 'landing' && redirectAt > 0 && Date.now() - redirectAt < 5000;
  record({ event: 'hit', category, count: counts[category], afterRecentRedirect: afterRedirect });
  if (category === 'redirect') {
    redirectAt = Date.now();
    res.writeHead(302, { Location: base + '/landing', 'Cache-Control': 'no-store' }); res.end(); return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  res.end('<!doctype html><meta charset="utf-8"><title>本地诊断，不是授权</title><h1>本地诊断，不是授权</h1><p>浏览器已到达本机诊断端口。不收集账号、Cookie、授权码或令牌。</p>');
});
server.on('clientError', (_, socket) => socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'));
function stop(reason) {
  if (finished) return; finished = true;
  record({ event: 'stop', reason, counts });
  server.close(() => { fs.closeSync(log); process.exitCode = 0; });
  server.closeAllConnections();
}
process.on('SIGINT', () => stop('normal_interrupt'));
process.on('SIGTERM', () => stop('normal_terminate'));
server.on('error', error => { record({ event: 'error', code: error.code || 'UNKNOWN' }); fs.closeSync(log); process.exitCode = 1; });
(async () => {
  const resolution = await dns.lookup('localhost', { all: true });
  if (!resolution.length || resolution.some(x => !['127.0.0.1', '::1'].includes(x.address))) throw new Error('LOCALHOST_NOT_LOOPBACK');
  server.listen(8976, 'localhost', () => {
    const address = server.address();
    if (!['127.0.0.1', '::1'].includes(address.address)) { stop('NON_LOOPBACK_BIND_REFUSED'); return; }
    record({ event: 'ready', pid: process.pid, address, localhostResolution: resolution, autoStopSeconds: 600, noOAuthOrQueryOrHeadersRead: true });
    setTimeout(() => stop('ten_minute_limit'), 600000).unref();
  });
})().catch(error => { record({ event: 'error', code: error.message === 'LOCALHOST_NOT_LOOPBACK' ? error.message : 'START_FAILED' }); fs.closeSync(log); process.exitCode = 1; });
