// Player records: what a player has done in online games and monthly tours on this server. The player is the one in friends.js, and the record lies with them, as rec.
// A game goes into the record once its time is up, and a tour when its month is closed. Until then nothing of them is told to others, who may still have them to play. The server doesn't know par, so the game works that out from the strokes and the holes.
// rec: { g: online games, w: won, t: tours, tw: won, c:{ course:{ s: strokes, h: how many times each hole, n: whole rounds, b: the best one, { t: strokes, tee, level } } }, last:[the latest results], vs:{ another player's id: [won, lost, level] }, done:[games and months that are in it] }
// A game is won by the fewest strokes, computer players too, if someone else finished it. If more than one had the fewest, they all won.
const POINTS = [100, 70, 50, 40, 32, 26, 20, 15, 10, 5], LAST = 10, FOES = 100, sum = a => a.reduce((q, v) => q + v, 0);   // POINTS: the same as in js/book.js
const share = (pos, n) => Math.round(sum(Array.from({ length:n }, (_, i) => POINTS[pos - 1 + i] ?? 1)) / n);
const blank = () => ({ g:0, w:0, t:0, tw:0, c:{}, last:[], vs:{}, done:[] });

// holes: which ones were played, and strokes: all of them together. best: the fewest over 18, or null
const played = (rec, course, holes, strokes, rounds, best, tee, level) => {
  const c = rec.c[course] ||= { s:0, h:Array(18).fill(0), n:0, b:null }; c.s += strokes; for (const h of holes) c.h[h]++; c.n += rounds; if (best && (!c.b || best < c.b.t)) c.b = { t:best, tee, level };
};
const note = (rec, key, row) => { rec.last = [row, ...rec.last].sort((a, b) => b.at - a.at).slice(0, LAST); rec.done.push(key); };
const against = (rec, id, how) => { if (!rec.vs[id] && Object.keys(rec.vs).length >= FOES) delete rec.vs[Object.keys(rec.vs)[0]]; (rec.vs[id] ||= [0, 0, 0])[how]++; };   // how: 0 won, 1 lost, 2 level

const keyOf = (g, month) => month ? g.code + '/' + month : g.code;
const game = (rec, g, me) => {        // an online game, for one of its players
  const { holes, course, tee, level, fill } = g.cfg, n = holes.length, whole = me.scores.length === n, t = sum(me.scores); if (!me.scores.length) return void rec.done.push(keyOf(g));
  const done = g.players.filter(q => q !== me && q.scores.length === n).map(q => ({ pal:!q.off && q.pal, t:sum(q.scores) })), cpu = fill ? Object.values(g.cpu).filter(a => a.length === n && a.every(v => v)).map(sum) : [], pos = whole ? 1 + [...done.map(q => q.t), ...cpu].filter(v => v < t).length : null, rounds = Array.from({ length:n / 18 | 0 }, (_, k) => k * 18).filter(k => me.scores.length >= k + 18 && holes.slice(k, k + 18).every((h, i) => h === i)).map(k => sum(me.scores.slice(k, k + 18)));
  rec.g++; if (pos === 1 && done.length) rec.w++; played(rec, course, holes.slice(0, me.scores.length), t, rounds.length, rounds.length ? Math.min(...rounds) : null, tee, level);
  if (whole) for (const q of done) if (q.pal && q.pal !== me.pal) against(rec, q.pal, q.t > t ? 0 : q.t < t ? 1 : 2);
  note(rec, keyOf(g), { at:Math.min(g.at, g.ends), c:course, t, h:holes.slice(0, me.scores.length), n, pos, of:g.players.filter(q => q.scores.length).length + cpu.length });
};
const standings = m => {             // of a month: member -> points, as in js/league.js. Level on points are those who are level there too, as far as strokes on the same courses can tell
  const by = {}, n = m.rounds * 18, end = r => Array.isArray(r) ? { n:r.length, t:sum(r) } : r;
  m.list.forEach((_, k) => { const all = [...Object.entries(m.res).filter(([, r]) => r[k]).map(([id, r]) => ({ id:'p' + id, ...end(r[k]) })), ...(m.cpu[k] || []).map((r, i) => ({ id:'f' + i, ...end(r) }))].filter(e => e.n >= n); for (const e of all) { const q = by[e.id] ||= { points:0, t:0, on:'' }; q.points += share(1 + all.filter(o => o.t < e.t).length, all.filter(o => o.t === e.t).length); q.t += e.t; q.on += k + ','; } });
  const ahead = (a, b) => a.points > b.points || a.points === b.points && a.on === b.on && a.t < b.t; for (const q of Object.values(by)) q.pos = 1 + Object.values(by).filter(o => ahead(o, q)).length; return by;
};
const best = (s, n) => Array.isArray(s) ? Array.from({ length:s.length / 18 | 0 }, (_, k) => sum(s.slice(k * 18, k * 18 + 18))).reduce((a, v) => a && a < v ? a : v, null) : s.b ?? (n === 18 ? s.t : null);
const tour = (rec, g, me, month) => {  // a month of a tour, for one of its members
  const m = g.months[month], res = m.res[me.id] || {}, by = standings(m), mine = by['p' + me.id], people = Object.keys(by).filter(k => k[0] === 'p').length; let any = false;
  for (const [k, r] of Object.entries(res)) { const n = Array.isArray(r) ? r.length : r.n, t = Array.isArray(r) ? sum(r) : r.t; if (!n) continue; any = true; played(rec, m.list[k], Array.from({ length:n }, (_, i) => i % 18), t, n / 18 | 0, best(r, n), m.tee, m.level); }
  if (!any) return void rec.done.push(keyOf(g, month)); rec.t++; if (mine?.pos === 1 && people > 1) rec.tw++;
  note(rec, keyOf(g, month), { at:Date.parse(month + '-28T12:00:00Z'), m:month, pos:mine?.pos ?? null, of:Object.keys(by).length, points:mine?.points || 0 });
};
const merge = (a, b) => {            // two devices that each had a record were linked
  if (!b) return a; if (!a) return b; for (const k of ['g', 'w', 't', 'tw']) a[k] += b[k]; for (const [i, q] of Object.entries(b.c)) { const c = a.c[i]; if (!c) { a.c[i] = q; continue; } c.s += q.s; c.n += q.n; q.h.forEach((v, h) => c.h[h] += v); if (q.b && (!c.b || q.b.t < c.b.t)) c.b = q.b; }
  a.last = [...a.last, ...b.last].sort((x, y) => y.at - x.at).slice(0, LAST); for (const [id, v] of Object.entries(b.vs)) a.vs[id] = v.map((n, i) => n + (a.vs[id]?.[i] || 0)); a.done = [...new Set([...a.done, ...b.done])]; return a;
};
module.exports = { POINTS, blank, game, tour, merge, keyOf };
