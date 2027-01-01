// Shot replay: what to film. Knows the shot and the ground, not the screen.
// shot: { x, z, dir, small, ts: seconds of swing before impact, end: seconds of ball, land: when it first came down, holed, f: ball positions 60 times a second }
// Time q is 0 at impact: before it the swing, after it the ball.
G.reel = {};
{
const R = G.reel, HZ = R.HZ = 60;
R.at = (s, q) => {                  // where the ball is
  const f = s.f, n = f.length / 3 - 1, k = G.clamp(q * HZ, 0, n), i = Math.min(n, Math.floor(k)), j = Math.min(n, i + 1), a = k - i, m = c => f[i * 3 + c] + (f[j * 3 + c] - f[i * 3 + c]) * a; return { x:m(0), y:m(1), z:m(2) };
};
// The way down into the hole, t seconds after the ball was caught. It is worked out from how the ball came in, also for shots saved before the hole had a bottom
R.sink = (s, h, t) => { if (!s.fall) { const n = s.f.length / 3 - 1, a = R.at(s, (n - 3) / HZ), b = R.at(s, (n - 1) / HZ), e = R.at(s, n / HZ), k = HZ / 2; s.fall = G.fall(h, { ...e, vx:(b.x - a.x) * k, vy:G.clamp((e.y - b.y) * HZ, -3, 0), vz:(b.z - a.z) * k }, s.surf === 'green'); } return R.at({ f:s.fall }, t * 2); };
const floor = (h, x, z) => Math.max(h.hAt(x, z), h.level(x, z));
const clear = (h, a, b) => {        // nothing between the camera and what it films
  const n = Math.max(6, Math.ceil(G.dist(a, b) / 1.2));
  for (let k = 0; k < n; k++) { const u = k / n, x = G.lerp(a.x, b.x, u), y = G.lerp(a.y, b.y, u), z = G.lerp(a.z, b.z, u); if (y < floor(h, x, z) + .04) return false;
    for (const t of h.treesAt(x, z)) { const v = (y - t.y) / t.h; if (v > -.1 && v < 1.05 && Math.hypot(x - t.x, z - t.z) < t.r + .5) return false; } }
  return true;
};
const pick = (h, aim, list) => {    // the first place with a clear view. list: [x, z, height]
  let first; for (const [x, z, up] of list) { const p = { x, y:floor(h, x, z) + up, z }; first ||= p; if (clear(h, p, aim)) return p; } return { ...first, y:first.y + 2.5 };
};
R.cuts = (s, h, tall) => {
  const go = (o, f, r) => [o.x + Math.sin(s.dir) * f + Math.cos(s.dir) * r, o.z - Math.cos(s.dir) * f + Math.sin(s.dir) * r], k = tall ? 1.35 : 1, h0 = s.left ? -1 : 1, me = R.at(s, 0), E = R.at(s, s.end), cuts = [], [bx, bz] = go(s, 0, -.6 * h0), body = { x:bx, y:h.hAt(s.x, s.z) + 1, z:bz };
  // the swing, from in front of the player
  const side = pick(h, body, [[.7, 4], [-.8, 4], [2.4, 3.2], [-2.6, 3], [3.6, 1.2], [-3.6, .6]].map(([f, r]) => [...go(s, f * k, r * k * h0), 1.3])), q = R.hot(s), one = s.small ? Math.min(s.end * .4, .9, q == null ? 9 : Math.max(.25, q - .6)) : Math.min(1.4, s.end * .5);   // long enough to see what the player made of it
  cuts.push({ a:-Math.min(s.ts, 1.6), b:one, p:side, look:body, swing:1 });
  let from = one; const arrive = s.small ? one : Math.max(one, s.land - 1.7);
  // away it goes, from behind
  if (arrive - from > .7) { const p = pick(h, { ...me, y:me.y + 1.6 }, [[-6.5, 1.6], [-6.5, -2.4], [-4, 1.4], [-9, 0]].map(([f, r]) => [...go(s, f, r * h0), 2.6])); cuts.push({ a:from, b:Math.min(arrive, from + 2.8), p }); }
  // and down it comes, from beside where it ends up
  const d = s.small ? Math.min(3, 1.6 + G.dist(s, E) * .15) * k : 8.5, up = s.small ? .75 : 1.7, was = R.at(s, Math.max(0, arrive)), a0 = Math.atan2(E.x - was.x, -(E.z - was.z)), low = { ...E, y:floor(h, E.x, E.z) + .25 };
  const there = pick(h, low, [.7, -.7, 1.2, -1.2, .3, 1.8, -1.8, 2.6, -2.6].flatMap(o => [1, .7].map(q => [E.x + Math.sin(a0 + o) * d * q, E.z - Math.cos(a0 + o) * d * q, up]))), slow = q == null ? 0 : Math.max(arrive, q - .6);
  // a ball that drops or lips out is seen from close by, with a look down into the hole
  if (q != null) { const g = h.pin, b = R.at(s, Math.max(0, q - .3)), a = Math.atan2(g.x - b.x, -(g.z - b.z)); if (slow - arrive > .25) cuts.push({ a:arrive, b:slow, p:there }); cuts.push({ a:slow, b:q + (s.holed ? 1 : .5), p:pick(h, { ...g, y:floor(h, g.x, g.z) + .1 }, [.8, -.8, .3, 1.5].map(o => [g.x + Math.sin(a + o) * .75 * k, g.z - Math.cos(a + o) * .75 * k, .55 * k])) }); if (!s.holed) cuts.push({ a:q + .5, b:s.end + 1, p:there }); }
  else cuts.push({ a:arrive, b:s.end + 1, p:there });
  return cuts;
};
// When everything in a shot happens, worked out from the swing and the flight. take: the swing as it was drawn, { ph: back or down, a: { t, ... } }
R.time = s => {
  s.end = (s.f.length / 3 - 1) / HZ; s.land ||= s.end; s.ts = 0; for (let i = 0, was = null; i < s.take.length; i++) { const e = s.take[i]; s.ts += was && was.ph === e.ph ? Math.max(0, e.a.t - was.a.t) : e.a.t; e.T = s.ts; was = e; } return s;
};
// ---- A shot in few bytes ---- To send to friends and to save. One list of whole numbers, small ones in one byte, so most are the way from the one before.
// The flight is only the places that are needed: between two of them runs a smooth curve, from the speed at the first to the speed at the last, at most OFF metres from where the ball was.
// In order: FORM, the shot (x, z, dir, club, surf, power, err, 1 small + 2 holed), move, peg (0, or 1 and x, y, z), look, re, the swing back, the swing down, the flight, ev. Before each list comes how long it is.
const FORM = 1, EV = ['bounce', 'splash', 'leaves', 'wood', 'pin', 'lip', 'cup'], RE = ['swing', 'yes', 'oh'], LOOK = ['turn', 'arms', 'hips', 'sway', 'wide', 'dip', 'fin', 'arch', 'hold', 'wag', 'pace', 'waits', 'bob', 'let'], MOVE = ['u', 'v', 'dur', 'rate'], SURFS = () => Object.keys(G.SURF), MAX = 4000;
const K = v => Math.round(v * 1000), U = v => v / 1000, P = .005, Q = P / 8, LONG = 600, OFF = .02;   // P: how exact a place is, Q: a speed, in metres a picture. LONG: pictures in one curve
const curve = (a, b, m, n, u, L) => { const v = u * u, w = v * u; return (2 * w - 3 * v + 1) * a + (3 * v - 2 * w) * b + ((w - 2 * v + u) * m + (w - v) * n) * L; };
const bytes = a => { const o = []; for (let v of a) { v = v < 0 ? -v * 2 - 1 : v * 2; while (v > 127) { o.push(v % 128 + 128); v = Math.floor(v / 128); } o.push(v); } return Uint8Array.from(o); };
const numbers = b => { const o = []; let v = 0, m = 1; for (const c of b) { v += c % 128 * m; if (c > 127) { if ((m *= 128) > 2 ** 35) return null; continue; } o.push(v % 2 ? -(v + 1) / 2 : v / 2); v = 0; m = 1; } return m === 1 ? o : null; };   // null: cut off, or a number that is too big
R.text = b => btoa(String.fromCharCode(...b)); R.bytes = t => { try { return Uint8Array.from(atob(t), c => c.charCodeAt(0)); } catch { return null; } };
const flight = (f, off) => {        // how many pictures, the first place, how many curves, and for each its length, how far its end is from straight on, and the two speeds
  const n = f.length / 3, o = [], g = (i, c) => Math.round(f[i * 3 + c] / P), sp = (i, j, c) => Math.round((f[j * 3 + c] - f[i * 3 + c]) / (j - i) / Q);
  const fit = (i, L) => { const m = [0, 1, 2].map(c => [g(i, c) * P, g(i + L, c) * P, sp(i, i + 1, c), sp(i + L - 1, i + L, c)]); for (let t = 1; t < L; t++) { let e = 0; for (let c = 0; c < 3; c++) e += (curve(m[c][0], m[c][1], m[c][2] * Q, m[c][3] * Q, t / L, L) - f[(i + t) * 3 + c]) ** 2; if (e > off * off) return null; } return m; };
  let i = 0, many = 0; while (i < n - 1) {
    const top = Math.min(n - 1 - i, LONG); let L = 1, no = top + 1; for (let t = 2; t < no; t = Math.min(t * 2, top)) { if (!fit(i, t)) no = t; else { L = t; if (t === top) break; } } while (no - L > 1) { const t = L + no >> 1; if (fit(i, t)) L = t; else no = t; }
    const m = fit(i, L); o.push(L); m.forEach(([, , a, b], c) => o.push(g(i + L, c) - g(i, c) - Math.round(a * Q * L / P), a, b - a)); i += L; many++;
  }
  return [n, g(0, 0), g(0, 1), g(0, 2), many, ...o];
};
R.pack = s => {                     // the bytes. null: this shot can't be sent
  const back = [], down = [], lie = [K(s.x), K(s.z)], ev = s.ev.filter(e => EV.includes(e.type)).slice(-60), re = s.look.re.slice(0, 3).filter(e => RE.includes(e.kind)); let T = -1, a = [0, 0, 0], d = 0, q = 0;
  s.take.forEach((e, i) => { const n = s.take[i + 1]; if (e.T - T < .03 && n && n.ph === e.ph) return; T = e.T; if (e.ph === 'back') { const b = [K(e.a.t), K(e.a.u), K(e.a.v)]; back.push(...b.map((v, c) => v - a[c])); a = b; } else { down.push(K(e.a.t) - d); d = K(e.a.t); } });
  const o = [FORM, ...lie, K(s.dir), s.club, SURFS().indexOf(s.surf), K(s.power), K(s.err), +!!s.small + 2 * !!s.holed, ...MOVE.map(k => K(s.move[k])), ...s.peg ? [1, K(s.peg.x) - lie[0], K(s.peg.y), K(s.peg.z) - lie[1]] : [0], ...LOOK.map(k => K(s.look[k])), re.length, ...re.flatMap(e => [RE.indexOf(e.kind), K(e.at), K(e.amt ?? 1)]), back.length / 3, ...back, down.length, ...down];
  const last = [ev.length, ...ev.flatMap(e => { const b = R.at(s, e.q), t = K(e.q) - q; q += t; return [EV.indexOf(e.type), t, K(e.v || 0), ...['x', 'y', 'z'].map(k => Math.round((e[k] - b[k]) * 100))]; })];
  for (let off = OFF; off < 2; off *= 3) { const b = bytes([...o, ...flight(s.f, off), ...last]); if (b.length <= MAX) return b; }
  return null;
};
let guests = 0;
R.unpack = (b, hole) => {           // null if anything is wrong with it, as it comes from someone else's computer. Values that are only too big are brought back to what the game itself can make
  const a = b && b.length <= MAX && numbers(b); if (!a) return null; let at = 0; const bad = () => { throw 0; }, I = () => at < a.length ? a[at++] : bad(), C = (v, lo, hi) => G.clamp(U(v), lo, hi), len = top => { const n = I(); return n >= 0 && n <= top ? n : bad(); }, list = (top, f) => Array.from({ length:len(top) }, f);
  const near = (x, y, z) => Math.abs(y) < 500 && (hole ? x > hole.x0 - 300 && x < hole.x0 + hole.w + 300 && z > hole.z0 - 300 && z < hole.z0 + hole.d + 300 : Math.abs(x) < 3000 && Math.abs(z) < 3000);
  try {
    if (I() !== FORM) return null; const X = I(), Z = I(), dir = U(I()), club = I(), surf = SURFS()[I()], power = C(I(), 0, 1.1), err = C(I(), -1, 1), flags = len(3); if (!G.CLUBS[club] || !surf || !near(U(X), 0, U(Z))) return null;
    const move = { u:C(I(), 0, 1.08), v:C(I(), -5, 5), dur:C(I(), .05, 2), rate:C(I(), .1, 4) }, peg = len(1) ? { x:U(X + I()), y:U(I()), z:U(Z + I()) } : null; if (peg && !near(peg.x, peg.y, peg.z)) return null;
    const look = Object.fromEntries(LOOK.map(k => [k, C(I(), -1, 4)])); look.id = 'g' + ++guests; look.re = list(3, () => ({ kind:RE[I()] || bad(), at:C(I(), 0, 90), amt:C(I(), -1, 1) }));
    let t = 0, u = 0, v = 0, d = 0, q = 0; const take = [...list(1000, () => ({ ph:'back', a:{ t:C(t += I(), 0, 20), u:C(u += I(), 0, 1.08), v:C(v += I(), -5, 5) } })), ...list(300, () => ({ ph:'down', a:{ ...move, t:C(d += I(), 0, 20) } }))]; if (!take.length) return null;
    const n = len(60 * 90 + 2), p = [I(), I(), I()], f = p.map(w => w * P); if (n < 2 || !near(...f)) return null;
    for (let many = len(n); many; many--) { const L = I(); if (L < 1 || L > LONG || f.length / 3 + L > n) return null; const m = p.map((w, c) => { const e = I(), k = I(), to = w + e + Math.round(k * Q * L / P); p[c] = to; return [w * P, to * P, k * Q, (k + I()) * Q]; }); for (let i = 1; i <= L; i++) { const w = m.map(([g, h, k, l]) => curve(g, h, k, l, i / L, L)); if (!near(...w)) return null; f.push(...w); } }
    if (f.length !== n * 3) return null; const s = { x:U(X), z:U(Z), dir, club, surf, power, err, small:!!(flags & 1), holed:!!(flags & 2), move, peg, look, take, f };
    s.ev = list(60, () => { const type = EV[I()] || bad(), w = C(q += I(), 0, 90), hard = C(I(), 0, 100), o = R.at(s, w), e = { type, q:w, v:hard, x:o.x + I() / 100, y:o.y + I() / 100, z:o.z + I() / 100 }; return near(e.x, e.y, e.z) ? e : bad(); }); if (at !== a.length) return null;
    s.land = s.ev.find(e => ['bounce', 'splash', 'leaves'].includes(e.type))?.q || 0; return R.time(s);
  } catch (e) { if (e) throw e; return null; }
};
R.hot = s => s.holed ? s.end : s.ev.find(e => e.type === 'lip')?.q ?? null;   // when the ball drops, or has just left the edge of the hole
R.rate = (s, q, hot = R.hot(s)) => !s.small && q > -.12 && q < .05 ? .3 : hot != null && q > hot - .4 && q < hot + (s.holed ? .4 : .1) ? .3 : 1;   // slow through the ball, and at the hole
}
