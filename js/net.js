// Playing over the internet: finds the server, creates and joins games, and keeps the line open. Knows nothing about the screen.
// Each browser plays its own round and sends how it stands: all of it every time, so a lost message never matters.
{
// ---- Which server ---- '' is the one this page came from. Others are known by their address, and what belongs to one never mixes with another: each has its own boxes in the browser, and the page is loaded again when the server is changed
const PROTO = 2, LIST = 'golf-servers', N = G.net = { at:'', on:false, off:false, locked:false, old:false, seen:false, title:'', v:0, code:'', up:false, heard() {}, lost() {}, ended() {} };   // PROTO: see server/server.js. on: there is a server, and it lets us in. off: no answer, so there may be one. locked: it wants a password. old: it talks in another way. seen: it has been looked for. title: what it is called. v: the version this page runs. up: the line is open. heard(message), lost(): the line broke and is being mended, ended(why): it is over
const web = !window.claude && /^http/.test(location.protocol), base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '').replace(/\/$/, ''), LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const all = (() => { try { const o = JSON.parse(localStorage.getItem(LIST)); if (Array.isArray(o?.list)) return o; } catch {} return { at:'', list:[] }; })(), store = () => { try { localStorage.setItem(LIST, JSON.stringify(all)); } catch {} }, find = at => all.list.find(q => q.at === at);
N.can = web; N.tidy = text => {      // an address as it was written, or null. '' for this page's own server
  let t = String(text).trim(), u; if (!t) return null; if (!/^[a-z]+:\/\//i.test(t)) t = (LOCAL.test(t.split(/[:/]/)[0]) ? 'http://' : 'https://') + t; try { u = new URL(t); } catch { return null; } if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const a = (u.origin + u.pathname).replace(/index\.html$/, '').replace(/\/+$/, ''); return a === base ? '' : /[<>"'\s@]/.test(a) ? null : a;
};
N.safe = at => !at || at.startsWith('https:') || location.protocol === 'http:' || LOCAL.test(new URL(at).hostname);   // a page with https may not talk to a server without
N.nameAt = at => (at || base).replace(/^https?:\/\//, '');
N.tag = code => code + (N.at ? '@' + N.at.replace(/^https:\/\//, '') : ''); N.cut = hash => { let h = hash.replace(/^#/, ''); try { h = decodeURIComponent(h); } catch {} const k = h.indexOf('@'), at = k < 0 ? '' : N.tidy(h.slice(k + 1)); return { code:at == null ? '' : N.clean(k < 0 ? h : h.slice(0, k)), at:at || '' }; };   // the code in a link, and its server when that is another than the page's own
// bare: this page only hands out the game, as on GitHub Pages, and has no server of its own. It is remembered, as another server may be in use
N.knows = at => !at || !!find(at); N.bare = () => all.own === false; N.servers = () => [...(N.bare() ? [] : [{ at:'', ...find('') }]), ...all.list.filter(q => q.at)].map(q => ({ at:q.at, name:q.name || '', key:q.key || '' }));
N.use = (at, o = {}) => { let q = find(at); if (!q) all.list.push(q = { at }); Object.assign(q, o); all.at = at; all.tries = 0; store(); };
N.box = (k, at = N.at) => at ? k + '@' + at : k;
N.drop = at => { all.list = all.list.filter(q => q.at !== at); if (all.at === at) all.at = ''; store(); try { for (const k of ['net', 'friends', 'tours', 'link', 'club', 'seen', 'counted']) localStorage.removeItem(N.box('golf-' + k, at)); } catch {} };
N.clean = v => String(v).toUpperCase().replace(/[^A-Z0-9]/g, '');
N.wanted = null; N.asked = '';       // asked: the code of the invitation in the address. wanted: the whole of it, when it is for a server that is not in the list. Without a code it only names the server
if (web) {
  const q = N.cut(location.hash || ''); if (q.code || q.at) { if (N.knows(q.at)) { N.asked = q.code; if (all.at !== q.at) { all.at = q.at; all.tries = 0; store(); } } else N.wanted = q; }
  if (all.at) { all.tries = (all.tries || 0) + 1; if (all.tries > 3 || !find(all.at)) { all.at = ''; all.tries = 0; } store(); } N.at = all.at || '';   // a server that sends something the game can't start with must not stop the game: after three tries in a row it starts at home
}
N.fine = () => { if (all.tries) { all.tries = 0; store(); } };
const tame = (k, v) => typeof v === 'string' ? v.replace(/[<>"]/g, '') : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([n]) => !/[<>"]/.test(n))) : v;   // anyone may run a server, so nothing from one can hold a piece of a page
const url = (path, at = N.at) => (at ? at + '/' : '') + path, pass = key => key ? { 'x-golf-key':encodeURIComponent(key) } : {}, open = async (r, packed) => JSON.parse(await r.text(), packed ? (k, v) => k === 'd' && typeof v === 'string' ? v : tame(k, v) : tame); N.tame = tame;   // packed: rounds from linked devices are text in d, and js/link.js throws out those that hold anything odd
N.hello = async (at, key, again) => {   // what a server says about itself, without going there. Asks twice if the question is lost on the way
  try { const r = await fetch(url('api/hello', at), { cache:'no-store', headers:pass(key), signal:AbortSignal.timeout(8000) }), b = r.ok ? await open(r).catch(() => null) : null; if (b?.golf !== 1) return { ok:false, off:r.status >= 500 || !!at };
    return { ok:true, off:false, old:b.p !== undefined && b.p !== PROTO, locked:!!b.locked, name:typeof b.name === 'string' ? b.name.slice(0, 40) : '' }; } catch (e) { if (again || e.name === 'TimeoutError') return { ok:false, off:true }; await new Promise(f => setTimeout(f, 400)); return N.hello(at, key, true); }
};

const KEY = N.box('golf-net'), read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
let ws = null, wait = 0, tries = 0;
const post = async (path, o, last) => { let r; const body = JSON.stringify(o); try { r = await fetch(url(path), { method:'POST', headers:{ 'content-type':'application/json', ...pass(find(N.at)?.key) }, body, keepalive:!!last && body.length < 50000 }); } catch { throw new Error('No answer from the server. Check the connection.'); } const b = await open(r, path.startsWith('api/devices')).catch(() => ({})); if (r.status === 401) { N.on = false; N.locked = true; } if (!r.ok) throw Object.assign(new Error(b.error || 'Something went wrong. Try again.'), { status:r.status }); return b; };
const mine = +(document.querySelector('meta[name=version]')?.content || 0); N.v = mine;
// last: the page is on its way out, so let the browser finish it alone
const keep = b => { if (!/^[A-Z0-9]{8}$/.test(b.code)) throw new Error('Something went wrong. Try again.'); const all = read(); all[b.code] = { token:b.token, at:Date.now() }; write(all); return b.code; };
N.post = post; N.get = async path => { const r = await fetch(url(path), { cache:'no-store', headers:pass(find(N.at)?.key), signal:AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('Something went wrong. Try again.'); return open(r); };
N.games = {}; let looked = -1e5;     // how the player's games stand, by code, as the server told it last
N.look = async () => {               // asks again, but not all the time. True if there is news
  const seats = N.mine().slice(0, 20).map(g => ({ code:g.code, token:read()[g.code].token })); if (!N.on || !seats.length || performance.now() - looked < 5000) return false; looked = performance.now();
  try { for (const g of (await post('api/games/look', { seats })).games) if (g.gone) { if (seats.some(q => q.code === g.code)) N.forget(g.code); } else N.games[g.code] = g; return true; } catch { return false; }
};
N.nice = c => c.slice(0, 4) + '-' + c.slice(4);
const own = r => { if (r.off || all.own === r.ok) return; all.own = r.ok; store(); };   // without an answer nothing is known
N.find = async () => {               // a Claude artifact can't reach a server, and a plain web server has none
  if (!web) return false; const r = await N.hello(N.at, find(N.at)?.key); N.seen = true; N.off = r.off; N.old = !!r.old; N.locked = !!r.locked; N.on = r.ok && !r.old && !r.locked; N.title = r.name || ''; 
  if (!N.at) own(r); else if (all.own === undefined) N.hello('', find('')?.key).then(own); const q = find(N.at); if (r.ok && q && (q.name || '') !== N.title) { q.name = N.title; store(); } return N.on;
};
N.newer = async () => {              // the number of another version where this page came from, or 0. Also 0 without an answer, as then a reload would end at an error page
  if (!mine || !web) return 0; try { const r = await fetch('index.html', { cache:'no-store', signal:AbortSignal.timeout(5000) }); if (!r.ok) return 0;
    const v = +(/<meta name="version" content="(\d+)"/.exec(await r.text())?.[1] || 0); return v && v !== mine ? v : 0; } catch { return 0; }
};
// How many play, see server/visits.js. No name and no score, and nothing at all without a connection
// fresh: the browser itself notes the day it last came, and says only if this is its first visit today, and then if it is also the first this week, this month or ever. So the server can count different players without knowing one from another
const SEEN = N.box('golf-seen'), COUNTED = N.box('golf-counted'), dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone:'Europe/Stockholm', year:'numeric', month:'2-digit', day:'2-digit' }), monday = d => { const t = new Date(d + 'T12:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
N.fresh = (was, day, played) => ({ week:!was || monday(was) !== monday(day), month:!was || was.slice(0, 7) !== day.slice(0, 7), ever:!was && !played });
const say = async o => {
  if (!N.on) return; let was, day, noted = false;
  try { if (o.t !== 'on') { was = localStorage.getItem(SEEN); if (!/^\d{4}-\d\d-\d\d$/.test(was)) was = null; day = dayFmt.format(new Date()); if (was !== day) { const fresh = N.fresh(was, day, !!localStorage.getItem(COUNTED)); localStorage.setItem(SEEN, day); noted = true; o = { ...o, fresh }; } } } catch { o = { ...o, fresh:{} }; }   // nothing can be noted here: the server sorts out who came today
  try { await post('api/visit', { phone:matchMedia('(pointer:coarse)').matches, ...o }); } catch { try { if (noted) was ? localStorage.setItem(SEEN, was) : localStorage.removeItem(SEEN); } catch {} }   // not heard: say it again next time
};   // whatever goes wrong here, the game goes on
const sort = R => ({ course:R.course || 0, kind:R.net ? 'net' : R.league ? 'month' : R.players.filter(p => !p.cpu && !p.extra).length > 1 ? 'here' : 'solo' });
N.came = () => { let from = ''; try { from = new URL(document.referrer).hostname; } catch {} say({ t:'hi', from:from === location.hostname ? '' : from }); };
N.played = (t, R) => {               // t: 'start' or 'end'. Each round counts once, also after a reload
  if (!N.on || R.lesson || R.film || !R.id) return; const id = t + R.id; try { const was = JSON.parse(localStorage.getItem(COUNTED)) || []; if (was.includes(id)) return; localStorage.setItem(COUNTED, JSON.stringify([...was, id].slice(-40))); } catch { return; }
  say({ t, ...sort(R) });
};
N.playing = R => { if (!R.lesson && !R.film) say({ t:'on', ...sort(R) }); };   // each minute while a round is on the screen
N.create = async (name, cfg) => keep(await post('api/games', { name, cfg }));
N.join = async (code, name) => read()[code] ? code : keep(await post(`api/games/${encodeURIComponent(code)}/join`, { name }));   // already in it: just go back
N.mine = () => Object.entries(read()).sort((a, b) => b[1].at - a[1].at).map(([code, v]) => ({ code, at:v.at }));
N.seats = () => Object.entries(read()).map(([code, v]) => ({ kind:'game', code, token:v.token, at:v.at })); N.seat = q => { const all = read(); if (all[q.code]) return false; all[q.code] = { token:q.token, at:q.at }; write(all); return true; };   // the player's places in games, for their other devices, see link.js
N.turn = (code, token) => { const all = read(); if (!all[code]) return; all[code].token = token; write(all); };   // the same place with a new key
N.forget = code => { const all = read(); delete all[code]; write(all); hold(held().filter(q => q[0] !== code)); };
// Shots wait in the browser until the server says that it has them, one at a time: a break in the line, or a page that closes, loses none. N.saves: this server keeps shots, as an older one does not
const LOG = N.box('golf-shots'), held = () => { try { const a = JSON.parse(localStorage.getItem(LOG)); return Array.isArray(a) ? a : []; } catch { return []; } }, hold = a => { try { if (a.length) localStorage.setItem(LOG, JSON.stringify(a.slice(-600))); else localStorage.removeItem(LOG); return true; } catch { return false; } };
let sent = '';                       // the one that has no answer yet
const next = () => { const q = held().find(q => q[0] === N.code); sent = q && N.send({ t:'shot', i:q[1], k:q[2], d:q[3] }) ? q[1] + '.' + q[2] : ''; };
N.shot = (i, k, d) => { if (!N.saves || !hold([...held(), [N.code, i, k, d]])) return N.send({ t:'shot', i, k, d }); if (!sent) next(); };
const got = m => { hold(held().filter(q => q[0] !== N.code || q[1] !== m.i || q[2] !== m.k)); if (sent === m.i + '.' + m.k) next(); };
N.shots = async i => (await post(`api/games/${N.code}/shots`, { token:read()[N.code]?.token, i })).shots;   // how everyone played a hole that the player has finished
N.send = m => { if (N.up) ws.send(JSON.stringify(m)); return N.up; };
const dial = () => {
  clearTimeout(wait); wait = 0; const me = read()[N.code]; if (!me) return end('gone'); const url = new URL('ws', N.at ? N.at + '/' : location.href.split('#')[0]); url.protocol = url.protocol.replace('http', 'ws'); url.search = '';
  const w = ws = new WebSocket(url); sent = ''; w.onopen = () => w === ws && w.send(JSON.stringify({ t:'hi', code:N.code, token:me.token, key:find(N.at)?.key }));
  w.onmessage = e => { if (w !== ws) return; tries = 0; N.up = true; const m = JSON.parse(e.data, tame), on = N.code; if (m.t === 'got') return got(m); if (m.t === 'all') N.saves = !!m.saves; N.heard(m); if (m.t === 'all' && !sent && N.code === on) next(); };   // after the scores, as the server takes no shots from a hole it has not heard of
  w.onclose = e => { if (w !== ws) return; ws = null; const was = N.up; N.up = false; if (e.code === 4004) { N.forget(N.code); return end('gone'); } if (e.code === 4003) { N.on = false; N.locked = true; return end('locked'); } if (e.code === 4009) return end('elsewhere'); if (e.code === 4010) return end('key'); if (was) N.lost(); wait = setTimeout(dial, Math.min(15000, 500 * 2 ** tries++)); };
};
const end = why => { N.code = ''; N.ended(why); };
N.open = code => { N.close(); N.code = code; tries = 0; dial(); };
N.close = last => { looked = -1e5; clearTimeout(wait); wait = 0; const w = ws; ws = null; if (w) { if (N.up) w.send(JSON.stringify({ t:last || 'bye' })); else w.close(); } N.up = false; if (last === 'leave') N.forget(N.code); N.code = ''; };
const again = () => { if (N.code && wait && document.visibilityState === 'visible') { tries = 0; dial(); } }; addEventListener('online', again); document.addEventListener('visibilitychange', again);   // a phone that wakes up should not wait for the next try
}
