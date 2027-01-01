// Cloudflare Worker for a-hana-golf: serves static assets and the /api/compe/* online competition API backed by D1.
// Supports the automatic monthly compe (1st to last day of each month, JST, best-score adopted) and multiple custom competitions.

const JST = 9 * 3600e3, DAY = 24 * 3600e3, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Hole pars for active courses 1..11 (kept in sync with js/courses.js).
const PARS = {
  1: [4,5,3,4,3,5,3,4,3,4,4,3,5,4,4,5,4,4],
  2: [4,4,4,3,4,3,5,4,5,4,5,3,4,4,5,3,4,4],
  3: [3,5,3,5,3,4,4,4,5,3,4,4,4,4,3,4,4,4],
  4: [4,3,5,4,3,4,4,4,5,4,3,4,5,3,4,4,5,4],
  5: [4,3,5,4,3,5,3,4,3,4,4,4,4,4,3,4,4,5],
  6: [5,4,4,4,3,4,5,4,3,4,4,3,4,5,3,4,5,4],
  7: [3,4,5,4,3,4,4,5,4,4,3,4,5,4,3,4,4,5],
  8: [4,4,3,4,4,4,5,3,4,4,3,4,5,4,4,5,3,4],
  9: [3,5,4,3,5,4,3,4,4,4,4,5,5,4,4,4,3,4],
  10: [5,3,4,5,4,4,3,4,4,4,3,4,4,5,3,5,4,4],
  11: [5,3,4,5,4,4,3,4,4,4,5,4,4,4,3,5,3,4],
};
const ACTIVE = Object.keys(PARS).map(Number);

const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const cleanName = (v, n = 14, none = 'Player') => (typeof v === 'string' ? v : '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, n).trim() || none;
const cleanCode = v => (typeof v === 'string' ? v : '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const randCode = (prefix, len) => { const b = new Uint8Array(len); crypto.getRandomValues(b); return prefix + [...b].map(v => LETTERS[v & 31]).join(''); };

const sha256Hex = async s => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
};
const equalStr = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0;
};

const compHoles = (course, k) => {
  const p = PARS[course]; if (!p) return null;
  if (!k) return Array.from({ length:18 }, (_, i) => i);
  if (k === 1) return Array.from({ length:9 }, (_, i) => i);
  if (k === 2) return Array.from({ length:9 }, (_, i) => i + 9);
  for (let i = 0; i <= p.length - 3; i++) { const w = p.slice(i, i + 3); if (w.includes(3) && w.some(v => v > 3)) return [i, i + 1, i + 2]; }
  return [0, 1, 2];
};

const compSetup = (course, holes, seed) => {
  const n = holes.length, pars = holes.map(i => PARS[course][i]), r = rng(seed * 73 + n * 19), seq = (a, b) => Array.from({ length:b - a }, (_, i) => a + i);
  const pick = (list, want) => {
    const goal = list.reduce((a, i) => a + pars[i], 0) * want / list.length; let best = list.slice(0, want), off = 1e9;
    for (let t = 0; t < 24; t++) {
      const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
      const q = a.slice(0, want), d = Math.abs(q.reduce((s, i) => s + pars[i], 0) - goal); if (d < off) { off = d; best = q; }
    } return best;
  };
  const segs = n === 18 ? [seq(0, 9), seq(9, 18)] : [seq(0, n)];
  const hid = segs.flatMap(s => pick(s, s.length === 9 ? 6 : 2)).sort((a, b) => a - b);
  const one = a => a.length ? [a[r() * a.length | 0]] : [];
  const dc = segs.flatMap(s => { const p5 = s.filter(i => pars[i] === 5); return one(p5.length ? p5 : s.filter(i => pars[i] === 4)); }).sort((a, b) => a - b);
  const np = segs.flatMap(s => one(s.filter(i => pars[i] === 3))).sort((a, b) => a - b);
  return { hid, dc, np };
};

const scorePeoria = (course, holes, hid, scores) => {
  const n = holes.length, hs = new Set(hid), maxH = n * 2;
  let totalPar = 0, gross = 0, hidSum = 0;
  for (let i = 0; i < n; i++) {
    const g = PARS[course][holes[i]], s = scores[i];
    totalPar += g; gross += s;
    if (hs.has(i)) hidSum += Math.min(s, g * 2);
  }
  const hdcp = Math.max(0, Math.min(maxH, Math.round((hidSum * 1.5 - totalPar) * 8) / 10));
  const net = Math.round((gross - hdcp) * 10) / 10;
  return { totalPar, gross, hdcp, net };
};

const countback = (a, b) => {
  for (let i = a.length - 1; i >= 0; i--) { const d = (a[i] ?? 99) - (b[i] ?? 99); if (d) return d; }
  return 0;
};

// JST month window: 1st 00:00:00 JST through last day 23:59:59.999 JST.
const jstMonth = (now = Date.now()) => {
  const d = new Date(now + JST), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const key = `${y}-${String(m).padStart(2, '0')}`;
  const startsAt = Date.UTC(y, m - 1, 1) - JST;
  const endsAt = Date.UTC(y, m, 1) - JST - 1;
  return { y, m, key, startsAt, endsAt };
};
const monthlyCourse = (y, m) => {
  const pick = idx => ACTIVE[Math.floor(rng(idx * 2654435761 + 17)() * ACTIVE.length)];
  const cur = pick(y * 12 + m), prev = pick(y * 12 + m - 1);
  return cur === prev ? ACTIVE[(ACTIVE.indexOf(cur) + 1) % ACTIVE.length] : cur;
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, line_sub TEXT UNIQUE, name TEXT NOT NULL, left_handed INTEGER NOT NULL DEFAULT 0, prefs_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS competitions (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, month_key TEXT UNIQUE, title TEXT NOT NULL, course INTEGER NOT NULL, holes_json TEXT NOT NULL, seed INTEGER NOT NULL, hid_json TEXT NOT NULL, dc_json TEXT NOT NULL, np_json TEXT NOT NULL, tee INTEGER NOT NULL DEFAULT 1, level_mode INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 1, fill INTEGER NOT NULL DEFAULT 0, pub INTEGER NOT NULL DEFAULT 1, host_id TEXT, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_comp_ends ON competitions(ends_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_comp_pub ON competitions(pub, ends_at DESC)`,
  `CREATE TABLE IF NOT EXISTS entries (comp_id TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, left_handed INTEGER NOT NULL DEFAULT 0, scores_json TEXT NOT NULL, gross INTEGER NOT NULL, hdcp REAL NOT NULL, net REAL NOT NULL, dc_json TEXT NOT NULL, np_json TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 1, level INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (comp_id, user_id))`,
  `CREATE INDEX IF NOT EXISTS idx_entries_comp ON entries(comp_id)`,
];
const readyDbs = new WeakSet();
const ensureSchema = async db => {
  if (readyDbs.has(db)) return;
  for (const sql of SCHEMA) await db.prepare(sql).run();
  try { await db.prepare(`ALTER TABLE users ADD COLUMN prefs_json TEXT NOT NULL DEFAULT '{}'`).run(); } catch {}
  readyDbs.add(db);
};
const cleanPrefs = p => {
  if (!p || typeof p !== 'object') return {};
  const o = {};
  if (p.level === 0 || p.level === 1) o.level = p.level;
  if ([0, 1, 2, 3, 4].includes(p.tee)) o.tee = p.tee;
  if (p.units === 'm' || p.units === 'yd') o.units = p.units;
  if (p.sound === 0 || p.sound === 1) o.sound = p.sound;
  if (p.again === 0 || p.again === 1) o.again = p.again;
  if ([0, 1, 2, 3, 4].includes(p.sky)) o.sky = p.sky;
  if ([0, 1, 2].includes(p.qual)) o.qual = p.qual;
  if (['ja', 'en', 'sv'].includes(p.lang)) o.lang = p.lang;
  return o;
};

const ensureMonthly = async (db, now) => {
  const mo = jstMonth(now);
  let row = await db.prepare('SELECT * FROM competitions WHERE month_key = ?').bind(mo.key).first();
  if (row) return row;
  const course = monthlyCourse(mo.y, mo.m), holes = compHoles(course, 0);
  const seed = 1 + ((mo.y * 100 + mo.m) * 7919) % 9999;
  const setup = compSetup(course, holes, seed);
  const id = 'm-' + mo.key, code = 'M' + String(mo.y).slice(2) + String(mo.m).padStart(2, '0');
  await db.prepare(`INSERT OR IGNORE INTO competitions (id, code, kind, month_key, title, course, holes_json, seed, hid_json, dc_json, np_json, tee, level_mode, best, fill, pub, host_id, starts_at, ends_at, created_at) VALUES (?, ?, 'monthly', ?, '', ?, ?, ?, ?, ?, ?, 1, 0, 1, 0, 1, NULL, ?, ?, ?)`)
    .bind(id, code, mo.key, course, JSON.stringify(holes), seed, JSON.stringify(setup.hid), JSON.stringify(setup.dc), JSON.stringify(setup.np), mo.startsAt, mo.endsAt, now).run();
  return db.prepare('SELECT * FROM competitions WHERE month_key = ?').bind(mo.key).first();
};

const authUser = async (db, pid, secret, name, left, now) => {
  if (typeof pid !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(pid) || typeof secret !== 'string' || secret.length < 16 || secret.length > 128) return null;
  const hash = await sha256Hex(secret), nm = cleanName(name), lf = left ? 1 : 0;
  const cur = await db.prepare('SELECT id, secret_hash FROM users WHERE id = ?').bind(pid).first();
  if (!cur) {
    await db.prepare('INSERT INTO users (id, secret_hash, name, left_handed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(pid, hash, nm, lf, now, now).run();
    return { id:pid, name:nm, left:!!lf };
  }
  if (!equalStr(cur.secret_hash, hash)) return null;
  await db.prepare('UPDATE users SET name = ?, left_handed = ?, updated_at = ? WHERE id = ?').bind(nm, lf, now, pid).run();
  return { id:pid, name:nm, left:!!lf };
};

const packComp = (row, now, pid, count = 0, me = null) => {
  const closed = now >= row.ends_at, holes = JSON.parse(row.holes_json);
  const totalPar = holes.reduce((a, h) => a + PARS[row.course][h], 0);
  return {
    id:row.id, code:row.code, kind:row.kind, monthKey:row.month_key || null, title:row.title,
    course:row.course, holes, totalPar, seed:row.seed,
    dc:JSON.parse(row.dc_json), np:JSON.parse(row.np_json),
    hid:closed ? JSON.parse(row.hid_json) : null,   // never reveal hidden holes while open
    tee:row.tee, levelMode:row.level_mode, best:!!row.best, fill:!!row.fill, pub:!!row.pub,
    startsAt:row.starts_at, endsAt:row.ends_at, closed, isHost:!!(pid && row.host_id && row.host_id === pid),
    players:count, mine:me ? { gross:me.gross, attempts:me.attempts, net:closed ? me.net : null } : null,
  };
};

const buildStandings = (row, entries, now, pid) => {
  const closed = now >= row.ends_at, holes = JSON.parse(row.holes_json), dcH = JSON.parse(row.dc_json), npH = JSON.parse(row.np_json);
  const totalPar = holes.reduce((a, h) => a + PARS[row.course][h], 0);
  const list = entries.map(e => ({
    uid:e.user_id, me:e.user_id === pid, name:e.name, left:!!e.left_handed,
    scores:JSON.parse(e.scores_json), gross:e.gross, over:e.gross - totalPar,
    hdcp:closed ? e.hdcp : null, net:closed ? e.net : null, netOver:closed ? Math.round((e.net - totalPar) * 10) / 10 : null,
    dc:JSON.parse(e.dc_json), np:JSON.parse(e.np_json), attempts:e.attempts, level:e.level,
    pos:0, award:'',
  }));
  if (closed) {
    list.sort((a, b) => a.net - b.net || a.hdcp - b.hdcp || countback(a.scores, b.scores) || a.gross - b.gross);
    list.forEach((e, i) => { e.pos = i + 1; e.award = !i ? 'win' : i === 1 ? 'second' : i === 2 ? 'third' : list.length >= 4 && i === list.length - 2 ? 'bb' : list.length >= 4 && i === list.length - 1 ? 'bm' : ''; });
  } else {
    list.sort((a, b) => a.gross - b.gross || countback(a.scores, b.scores));
    list.forEach((e, i) => { e.pos = i > 0 && list[i - 1].gross === e.gross ? list[i - 1].pos : i + 1; });
  }
  const low = list.length ? Math.min(...list.map(e => e.gross)) : null;
  const bestGross = low == null ? null : { gross:low, over:low - totalPar, who:list.filter(e => e.gross === low).map(e => ({ name:e.name, me:e.me })) };
  const dcs = dcH.map(i => {
    const a = list.filter(e => e.dc[i] > 0).sort((x, y) => y.dc[i] - x.dc[i]);
    return { i, h:holes[i], win:a[0] ? { name:a[0].name, me:a[0].me, v:a[0].dc[i] } : null };
  });
  const nps = npH.map(i => {
    const a = list.filter(e => e.np[i] != null).sort((x, y) => x.np[i] - y.np[i]);
    return { i, h:holes[i], win:a[0] ? { name:a[0].name, me:a[0].me, v:a[0].np[i] } : null };
  });
  // Strip private scores array from public response except for own row when open
  const rows = list.map(e => ({ pos:e.pos, me:e.me, name:e.name, left:e.left, gross:e.gross, over:e.over, hdcp:e.hdcp, net:e.net, netOver:e.netOver, attempts:e.attempts, level:e.level, award:e.award, ...(e.me || closed ? { scores:e.scores } : {}) }));
  return { rows, bestGross, dcs, nps };
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers:{ 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store' } });
const readJson = async req => { const t = await req.text(); if (t.length > 32768) throw Object.assign(new Error('Body too large'), { status:413 }); return JSON.parse(t); };

export const handleApi = async (request, env, now = Date.now()) => {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (!env.DB) return json({ online:false, error:'Database not configured' }, 503);
  await ensureSchema(env.DB);
  const pid = url.searchParams.get('pid') || '';

  if (method === 'POST' && path === '/api/compe/profile') {
    const b = await readJson(request), user = await authUser(env.DB, b.pid, b.secret, b.name, b.left, now);
    if (!user) return json({ error:'Invalid player credentials' }, 401);
    const prefs = cleanPrefs(b.prefs);
    await env.DB.prepare('UPDATE users SET prefs_json = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(prefs), now, user.id).run();
    return json({ ok:true, profile:{ name:user.name, left:user.left, prefs, updatedAt:now } });
  }

  if (method === 'POST' && path === '/api/compe/profile/load') {
    const b = await readJson(request);
    if (typeof b.pid !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(b.pid) || typeof b.secret !== 'string' || b.secret.length < 16 || b.secret.length > 128) {
      return json({ error:'Invalid player credentials' }, 401);
    }
    const cur = await env.DB.prepare('SELECT id, secret_hash, name, left_handed, prefs_json, updated_at FROM users WHERE id = ?').bind(b.pid).first();
    if (!cur) return json({ ok:true, profile:null });
    if (!equalStr(cur.secret_hash, await sha256Hex(b.secret))) return json({ error:'Invalid player credentials' }, 401);
    let prefs = {}; try { prefs = cleanPrefs(JSON.parse(cur.prefs_json || '{}')); } catch {}
    return json({ ok:true, profile:{ name:cur.name, left:!!cur.left_handed, prefs, updatedAt:cur.updated_at } });
  }

  if (method === 'GET' && path === '/api/compe/list') {
    const monthly = await ensureMonthly(env.DB, now);
    const { results:all } = await env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM entries e WHERE e.comp_id = c.id) AS cnt FROM competitions c WHERE c.pub = 1 OR c.host_id = ? OR EXISTS (SELECT 1 FROM entries e WHERE e.comp_id = c.id AND e.user_id = ?) ORDER BY c.ends_at DESC LIMIT 60`).bind(pid, pid).all();
    const { results:mine } = pid ? await env.DB.prepare('SELECT comp_id, gross, net, attempts FROM entries WHERE user_id = ?').bind(pid).all() : { results:[] };
    const myMap = new Map(mine.map(e => [e.comp_id, e]));
    const packed = all.map(r => packComp(r, now, pid, r.cnt, myMap.get(r.id)));
    const curMonthly = packed.find(c => c.id === monthly.id) || packComp(monthly, now, pid, 0, myMap.get(monthly.id));
    const open = packed.filter(c => !c.closed && c.id !== curMonthly.id);
    const closed = packed.filter(c => c.closed).slice(0, 20);
    return json({ online:true, now, monthly:curMonthly, open, closed });
  }

  if (method === 'POST' && path === '/api/compe/create') {
    const b = await readJson(request), user = await authUser(env.DB, b.pid, b.secret, b.name, b.left, now);
    if (!user) return json({ error:'Invalid player credentials' }, 401);
    const course = Number(b.course), compLen = Number(b.compLen || 0), days = [1, 3, 7, 14, 30].includes(Number(b.days)) ? Number(b.days) : 7;
    if (!PARS[course] || ![0, 1, 2, 3].includes(compLen)) return json({ error:'Invalid course or length' }, 400);
    const holes = compHoles(course, compLen), tee = [0, 1, 2, 3].includes(Number(b.tee)) ? Number(b.tee) : 1;
    const levelMode = b.levelMode ? 1 : 0, best = b.best === false ? 0 : 1, fill = b.fill ? 1 : 0, pub = b.pub === false ? 0 : 1;
    const title = cleanName(b.title, 28, ''), id = 'c-' + crypto.randomUUID().slice(0, 12);
    const seedBytes = new Uint16Array(1); crypto.getRandomValues(seedBytes);
    const seed = 1 + (seedBytes[0] % 9999), setup = compSetup(course, holes, seed);
    let code = '';
    for (let tries = 0; tries < 6; tries++) {
      const candidate = randCode('C', 5);
      const exists = await env.DB.prepare('SELECT 1 FROM competitions WHERE code = ?').bind(candidate).first();
      if (!exists) { code = candidate; break; }
    }
    if (!code) return json({ error:'Could not allocate competition code' }, 500);
    const endsAt = now + days * DAY;
    await env.DB.prepare(`INSERT INTO competitions (id, code, kind, month_key, title, course, holes_json, seed, hid_json, dc_json, np_json, tee, level_mode, best, fill, pub, host_id, starts_at, ends_at, created_at) VALUES (?, ?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, code, title, course, JSON.stringify(holes), seed, JSON.stringify(setup.hid), JSON.stringify(setup.dc), JSON.stringify(setup.np), tee, levelMode, best, fill, pub, user.id, now, endsAt, now).run();
    const row = await env.DB.prepare('SELECT * FROM competitions WHERE id = ?').bind(id).first();
    console.log(JSON.stringify({ message:'compe created', id, code, course, len:holes.length, days }));
    return json({ ok:true, compe:packComp(row, now, user.id, 0, null) }, 201);
  }

  if (method === 'POST' && path === '/api/compe/join') {
    const b = await readJson(request), code = cleanCode(b.code);
    if (!code) return json({ error:'Enter a competition code' }, 400);
    const row = await env.DB.prepare('SELECT * FROM competitions WHERE code = ? OR id = ?').bind(code, b.code || '').first();
    if (!row) return json({ error:'No competition with that code' }, 404);
    const { results:entries } = await env.DB.prepare('SELECT * FROM entries WHERE comp_id = ?').bind(row.id).all();
    const me = entries.find(e => e.user_id === (b.pid || '')) || null;
    return json({ ok:true, compe:packComp(row, now, b.pid || '', entries.length, me) });
  }

  const mDetail = /^\/api\/compe\/([a-z0-9-]+)$/.exec(path);
  if (method === 'GET' && mDetail) {
    const row = await env.DB.prepare('SELECT * FROM competitions WHERE id = ?').bind(mDetail[1]).first();
    if (!row) return json({ error:'Competition not found' }, 404);
    const { results:entries } = await env.DB.prepare('SELECT * FROM entries WHERE comp_id = ?').bind(row.id).all();
    const me = entries.find(e => e.user_id === pid) || null;
    return json({ online:true, now, compe:packComp(row, now, pid, entries.length, me), standings:buildStandings(row, entries, now, pid) });
  }

  const mSub = /^\/api\/compe\/([a-z0-9-]+)\/submit$/.exec(path);
  if (method === 'POST' && mSub) {
    const b = await readJson(request), user = await authUser(env.DB, b.pid, b.secret, b.name, b.left, now);
    if (!user) return json({ error:'Invalid player credentials' }, 401);
    const row = await env.DB.prepare('SELECT * FROM competitions WHERE id = ?').bind(mSub[1]).first();
    if (!row) return json({ error:'Competition not found' }, 404);
    if (now >= row.ends_at) return json({ error:'This competition has ended' }, 409);
    const holes = JSON.parse(row.holes_json), hid = JSON.parse(row.hid_json), dcH = JSON.parse(row.dc_json), npH = JSON.parse(row.np_json);
    if (!Array.isArray(b.scores) || b.scores.length !== holes.length || !b.scores.every((s, i) => Number.isInteger(s) && s >= 1 && s <= PARS[row.course][holes[i]] + 7)) {
      return json({ error:'Invalid scores' }, 400);
    }
    const level = row.level_mode ? 1 : (b.level ? 1 : 0);
    const calc = scorePeoria(row.course, holes, hid, b.scores);
    const inDc = {}, inNp = {};
    for (const i of dcH) { const v = Number(b.dc?.[i]); if (Number.isFinite(v) && v > 0 && v < 450) inDc[i] = Math.round(v * 10) / 10; }
    for (const i of npH) { const v = b.np?.[i]; if (v != null && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 100) inNp[i] = Math.round(Number(v) * 100) / 100; }

    const cur = await env.DB.prepare('SELECT * FROM entries WHERE comp_id = ? AND user_id = ?').bind(row.id, user.id).first();
    let improved = true;
    if (!cur) {
      await env.DB.prepare(`INSERT INTO entries (comp_id, user_id, name, left_handed, scores_json, gross, hdcp, net, dc_json, np_json, attempts, level, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
        .bind(row.id, user.id, user.name, user.left ? 1 : 0, JSON.stringify(b.scores), calc.gross, calc.hdcp, calc.net, JSON.stringify(inDc), JSON.stringify(inNp), level, now).run();
    } else {
      if (!row.best) return json({ error:'Only one try is allowed in this competition' }, 409);
      const curScores = JSON.parse(cur.scores_json), curDc = JSON.parse(cur.dc_json), curNp = JSON.parse(cur.np_json);
      // Merge best DC (longest) and NP (closest) across attempts
      for (const i of dcH) if (inDc[i] > 0 && !(curDc[i] >= inDc[i])) curDc[i] = inDc[i];
      for (const i of npH) if (inNp[i] != null && !(curNp[i] <= inNp[i])) curNp[i] = inNp[i];
      // Best-score adoption: better New Peoria Net (tie-break: lower HDCP, then countback)
      const better = calc.net < cur.net || (calc.net === cur.net && (calc.hdcp < cur.hdcp || (calc.hdcp === cur.hdcp && countback(b.scores, curScores) < 0)));
      improved = better;
      const keepScores = better ? b.scores : curScores, keepGross = better ? calc.gross : cur.gross, keepHdcp = better ? calc.hdcp : cur.hdcp, keepNet = better ? calc.net : cur.net, keepLevel = better ? level : cur.level;
      await env.DB.prepare(`UPDATE entries SET name = ?, left_handed = ?, scores_json = ?, gross = ?, hdcp = ?, net = ?, dc_json = ?, np_json = ?, attempts = attempts + 1, level = ?, updated_at = ? WHERE comp_id = ? AND user_id = ?`)
        .bind(user.name, user.left ? 1 : 0, JSON.stringify(keepScores), keepGross, keepHdcp, keepNet, JSON.stringify(curDc), JSON.stringify(curNp), keepLevel, now, row.id, user.id).run();
    }
    const { results:entries } = await env.DB.prepare('SELECT * FROM entries WHERE comp_id = ?').bind(row.id).all();
    const me = entries.find(e => e.user_id === user.id) || null;
    console.log(JSON.stringify({ message:'compe submit', comp:row.id, gross:calc.gross, improved, attempts:me?.attempts || 1 }));
    return json({ ok:true, improved, round:{ gross:calc.gross, over:calc.gross - calc.totalPar }, compe:packComp(row, now, user.id, entries.length, me), standings:buildStandings(row, entries, now, user.id) });
  }

  const mClose = /^\/api\/compe\/([a-z0-9-]+)\/close$/.exec(path);
  if (method === 'POST' && mClose) {
    const b = await readJson(request), user = await authUser(env.DB, b.pid, b.secret, b.name, b.left, now);
    if (!user) return json({ error:'Invalid player credentials' }, 401);
    const row = await env.DB.prepare('SELECT * FROM competitions WHERE id = ?').bind(mClose[1]).first();
    if (!row) return json({ error:'Competition not found' }, 404);
    if (row.kind === 'monthly' || row.host_id !== user.id) return json({ error:'Only the host can close this competition' }, 403);
    if (now < row.ends_at) await env.DB.prepare('UPDATE competitions SET ends_at = ? WHERE id = ?').bind(now, row.id).run();
    const updated = await env.DB.prepare('SELECT * FROM competitions WHERE id = ?').bind(row.id).first();
    const { results:entries } = await env.DB.prepare('SELECT * FROM entries WHERE comp_id = ?').bind(row.id).all();
    const me = entries.find(e => e.user_id === user.id) || null;
    console.log(JSON.stringify({ message:'compe closed by host', id:row.id }));
    return json({ ok:true, compe:packComp(updated, now, user.id, entries.length, me), standings:buildStandings(updated, entries, now, user.id) });
  }

  return json({ error:'Not found' }, 404);
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/compe' || url.pathname.startsWith('/api/compe/')) {
      try { return await handleApi(request, env); }
      catch (e) {
        const status = e?.status || 500;
        console.error(JSON.stringify({ message:'compe api error', path:url.pathname, status, error:e instanceof Error ? e.message : String(e) }));
        return json({ error:status < 500 ? e.message : 'Server error' }, status);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
