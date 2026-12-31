// A small web server for this computer only. The page has one, and the generator has one that its hidden browser reads the game from and sends the pictures to
const fs = require('fs'), path = require('path'), http = require('http'), { pipeline } = require('stream'), { files } = require('../tools/files.js');
const TYPES = { html:'text/html; charset=utf-8', mp4:'video/mp4', jpg:'image/jpeg', js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8' }, OWN = Object.fromEntries(['page/page.js', 'page/page.css', 'page/card.js', 'round.js', 'shots.js', 'render/cameras.js', 'render/look.js', 'render/screen.js'].map(f => [path.basename(f), f]));

// Sends a file, or the piece of it that was asked for, as a video is fetched in pieces when somebody jumps in it
const range = (t, size) => { const [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(t || '') || []; if (a == null || !a && !b) return null; const lo = a ? +a : Math.max(0, size - b), hi = a && b ? Math.min(+b, size - 1) : size - 1; return lo <= hi && lo < size ? [lo, hi] : false; };   // null: all of it. false: there is no such piece
const send = (req, res, f) => { const fd = fs.openSync(f, 'r'), { size } = fs.fstatSync(fd), r = range(req.headers.range, size), [lo, hi] = r || [0, size - 1], head = { 'content-type':TYPES[f.split('.').pop()], 'accept-ranges':'bytes', 'cache-control':'no-store' }; if (r === false || !size) { fs.closeSync(fd); res.writeHead(416, { 'content-range':`bytes */${size}` }); return res.end(); }
  res.writeHead(r ? 206 : 200, { ...head, 'content-length':hi - lo + 1, ...(r ? { 'content-range':`bytes ${lo}-${hi}/${size}` } : {}) }); pipeline(fs.createReadStream(null, { fd, start:lo, end:hi }), res, () => {}); };

// ---- The server ---- only for this computer. key: only the pages that this tool has opened may read or change anything
const serve = async (on, key, port = 0) => {
  const game = files(), s = http.createServer((req, res) => {
    const say = (code, o) => { res.writeHead(code, { 'content-type':'application/json', 'cache-control':'no-store' }); res.end(JSON.stringify(o)); }, p = decodeURIComponent(req.url.split('?')[0]).slice(1); if (!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || '')) return say(403, { error:'Not from here' });
    if (req.method === 'POST') { const f = on[p.replace(/^film\//, '')]; if (!p.startsWith('film/') || !f || ['film/watch', 'film/pic'].includes(p)) return say(404, { error:'Not here' }); if (req.headers['x-film'] !== key) return say(403, { error:'Not from this page' }); return Promise.resolve(f(req)).then(o => say(200, o ?? null), e => say(400, { error:e.message })); }
    if (p === 'film/watch') { const u = new URL(req.url, 'http://x').searchParams, f = on.watch && u.get('key') === key && on.watch(u.get('file'), u.get('film')); if (!f) return say(404, { error:'Not here' }); try { return send(req, res, f); } catch (e) { return res.headersSent ? res.destroy() : say(404, { error:e.message }); } }   // a video can't send a header, so its key is in the address
    if (p === 'film/pic') { const u = new URL(req.url, 'http://x').searchParams; if (!on.pic || u.get('key') !== key) return say(404, { error:'Not here' }); return on.pic(u.get('file')).then(f => send(req, res, f)).catch(e => res.headersSent ? res.destroy() : say(404, { error:e.message })); }
    const own = p === 'round' ? 'page/page.html' : OWN[p.replace(/^film\//, '')]; if (own && (p === 'round' || p.startsWith('film/'))) { res.writeHead(200, { 'content-type':TYPES[own.split('.').pop()], 'cache-control':'no-store', 'content-security-policy':"default-src 'self'; frame-ancestors 'none'" }); return res.end(fs.readFileSync(path.join(__dirname, own))); }
    if (!game(req, res, p)) say(404, { error:'Not here' });
  }); s.requestTimeout = 0; await new Promise((ok, no) => { s.on('error', no); s.listen(port, '127.0.0.1', ok); }); return { at:`http://127.0.0.1:${s.address().port}`, stop:() => { s.closeAllConnections(); s.close(); } };
};
const body = async (req, max = 1e6) => { const l = []; let n = 0; for await (const c of req) { if ((n += c.length) > max) throw new Error('Too much'); l.push(c); } return Buffer.concat(l); };

module.exports = { serve, body, range };
