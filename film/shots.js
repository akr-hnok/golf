// Turns the balls on the map into shots: finds a swing that sends the ball from one place to the next, with the game's own flight, bounce and roll. Needs no screen.
{
const H = G.shots = {}, { clamp, dist } = G, CALM = { x:0, z:0 }, even = () => .5, DT = 1 / 240, by = n => G.CLUBS.find(c => c.name === n), full = c => !c.putter && !c.touch;
const free = (h, trees) => Object.create(h, { pin:{ value:{ x:1e6, y:0, z:1e6 } }, ...(trees ? {} : { treesAt:{ value:() => [] } }) });   // the hole without its cup and flagstick, and without trees if there is no way round them

H.club = (name, d, surf) => {        // the club in the game, for a shot of d metres
  const of = G.round.CLUBS[name]; if (of === 'Putter') return G.CLUBS.find(c => c.putter && c.range >= d * 1.15) || G.CLUBS.at(-1); if (of === 'Chip') return G.CLUBS.find(c => c.chip && c.range >= d * 1.15) || by('Chip, long');
  const c = by(of); return surf === 'bunker' && c.i > 9 && d < 40 ? G.CLUBS.find(q => q.splash && q.range >= d * 1.1) || by('Splash, long') : c;
};
// w: { dir, e: how hard, 1 is a full swing and more is only speed, curve, height, err: a bad strike, thin: hit on the top, a full swing that never gets up }
const start = (h, a, club, surf, lift, w) => {
  const st = G.launch({ ...a, dir:w.dir, club, power:Math.min(1, w.e), err:w.err || 0, curve:w.curve || 0, height:w.height || 0, surf, hole:h, rnd:even }), k = Math.max(1, w.e); if (k > 1) for (const c of ['vx', 'vy', 'vz']) st[c] *= k;
  if (w.thin) { st.vy = Math.hypot(st.vx, st.vz) * .07; st.wx = st.wy = st.wz = 0; } st.y += lift; return st;
};
const inLeaves = (h, s) => { for (const t of h.treesAt(s.x, s.z)) { const u = (s.y - t.y) / t.h; if (u > .25 && u < 1 && Math.hypot(s.x - t.x, s.z - t.z) < t.r * .8) return true; } return false; };
const through = (h, f) => { let n = 0; for (let i = 0; i < f.length; i += 3) if (inLeaves(h, { x:f[i], y:f[i + 1], z:f[i + 2] })) n++; return n; };   // pictures of a flight that are inside a tree
const fly = (h, st, keep) => {       // keep: every picture of it, 60 a second, as the replay wants it
  const f = keep ? [st.x, st.y, st.z] : null, ev = []; let n = 0, leaves = 0; while (st.mode === 'air' || st.mode === 'roll') { G.step(st, DT, h, CALM, even); if (++n % 4 === 0) { if (keep) f.push(st.x, st.y, st.z); if (st.mode === 'air' && inLeaves(h, st)) leaves++; } for (const e of st.ev.splice(0)) ev.push({ ...e, q:st.t }); }
  if (keep) f.push(st.x, st.y, st.z); return { st, f, ev, leaves };
};
// Aims, sees where it ends, and aims again. Gives the best of the tries: { w, miss, leaves, wet }
const aim = (h, a, b, club, surf, lift, shape) => {
  const D = dist(a, b), A = G.heading(a, b), wet = h.surf(b.x, b.z) === 'water', carry = club.range || club.carry; let dir = A, e = clamp(D / carry / (shape.thin ? 1 : G.liePower(club, surf) || 1), .002, 1.8), was = null, best = null;
  for (let i = 0; i < 22; i++) {
    const w = { ...shape, dir, e }, r = fly(h, start(h, a, club, surf, lift, w)), s = r.st, miss = dist(s, b) + ((s.mode === 'water') !== wet ? 30 : 0); if (!best || miss < best.miss) best = { w, miss, leaves:r.leaves }; if (miss < .04 + D * .0005) break;
    const got = dist(a, s), turn = A - G.heading(a, s); if (got > .02) dir += Math.atan2(Math.sin(turn), Math.cos(turn)) * .95; let k = was && Math.abs(e - was.e) > 1e-5 ? (got - was.got) / (e - was.e) : 0; if (!(k > carry * .25 && k < carry * 4)) k = carry * 1.25; was = { e, got }; e = clamp(e + clamp((D - got) / k, -.35, .35), .002, 1.8);
  }
  return best;
};
const SHAPES = [[0, 0], [.35, 0], [-.35, 0], [0, 1], [0, -1], [.8, 0], [-.8, 0], [.5, 1], [-.5, 1], [.8, -1], [-.8, -1]].map(([curve, height]) => ({ curve, height }));
const find = (h, a, b, club, surf, lift, own) => {   // the simplest shot that gets there and stays out of the trees. own: only one of these shapes
  const d = dist(a, b), thin = full(club) && club.i < 9 && d < club.carry * .4, shapes = !full(club) ? [{}] : own ? own : thin ? [{ thin:1 }, { height:-1 }, ...SHAPES] : SHAPES; let best = null;
  for (const trees of [true, false]) { const o = free(h, trees); for (const [i, q] of shapes.entries()) { const r = aim(o, a, b, club, surf, lift, q); r.cost = r.miss + r.leaves * .06 + i * .04; r.hole = o; if (!best || r.cost < best.cost) best = r; if (r.cost < .5) return best; } if (best.miss < 1) return best; }
  return best;
};
const nearest = (f, p) => { let i = 0, m = 1e9; for (let k = 0; k < f.length; k += 3) { const d = Math.hypot(f[k] - p.x, f[k + 2] - p.z); if (d < m) { m = d; i = k / 3; } } return [i, m]; };
const drop = (h, a, club, surf, lift, w0) => {   // the same shot, but with the pace and the line that make it fall. null: no luck
  const o = free(h, true), D = dist(a, h.pin), A = G.heading(a, h.pin);
  for (const past of [.35, .5, .25, .7, .15, 1, 1.4]) { const w = { ...w0, e:w0.e + past / (club.range || club.carry) * (full(club) ? .4 : 1) };
    for (let i = 0; i < 6; i++) { const { f } = fly(o, start(h, a, club, surf, lift, w), true), [k, m] = nearest(f, h.pin), q = G.heading(a, { x:f[k * 3], z:f[k * 3 + 2] }) - A; if (m < .01) break; w.dir -= Math.atan2(Math.sin(q), Math.cos(q)); }
    for (const off of [0, .01, -.01, .025, -.025, .04, -.04]) { const r = fly(h, start(h, a, club, surf, lift, { ...w, dir:w.dir + off / Math.max(.3, D) }), true); if (r.st.mode === 'cup') return { ...r, w }; } }
  return null;
};
const bend = (h, r, b, from) => {    // the last bit: moves the end of the flight to exactly where the ball lay. from: the first picture that moves
  const f = r.f, n = f.length / 3 - 1, dx = b.x - f[n * 3], dz = b.z - f[n * 3 + 2], wet = r.st.mode === 'water'; for (let i = from + 1; i <= n; i++) { const u = (i - from) / (n - from), w = u * u, x = f[i * 3], z = f[i * 3 + 2], up = f[i * 3 + 1] - h.hAt(x, z), X = x + dx * w, Z = z + dz * w; f[i * 3] = X; f[i * 3 + 2] = Z; if (!wet) f[i * 3 + 1] += (h.hAt(X, Z) - h.hAt(x, z)) * clamp(1 - up / 8); }
  for (const e of r.ev) { const u = clamp((e.q * 60 - from) / (n - from)), w = u * u; e.x += dx * w; e.z += dz * w; } return Math.hypot(dx, dz);
};
H.bends = (name, d, surf) => full(H.club(name, d, surf));   // can it have a shape? Not a putt, a chip or a splash
// One shot. a, b: from and to, { x, z } on the hole. holed: b is the hole. first: from a peg on the tee. shape: one of W.SHAPES, if the player has chosen. The answer is a shot as js/replay.js wants it, but for the player's looks. off: metres it had to be moved to end in the right place, woods: it goes through trees, short: it can't get there with that shape, so it has none
H.make = (h, a, b, name, { holed = false, first = false, shape = '' } = {}) => {
  const d = dist(a, b), surf = first ? 'tee' : h.surf(a.x, a.z), club = H.club(name, d, surf), lift = first ? club.wood ? .035 : .012 : surf === 'deep' ? -.006 : 0;
  let best = find(h, a, b, club, surf, lift, G.round.SHAPES[shape]); const short = !!shape && best.miss > 6; if (short) best = find(h, a, b, club, surf, lift); let w = best.w, r = holed && drop(h, a, club, surf, lift, w), off = 0;
  if (r) w = r.w; else {
    const on = !holed && best.hole.treesAt === h.treesAt ? Object.create(h) : best.hole; r = fly(on, start(h, a, club, surf, lift, w), true); let from = 0;
    if (!holed && r.st.mode === 'cup') { r = fly(best.hole, start(h, a, club, surf, lift, w), true); }   // it would have dropped on the way, but it did not: past the edge of the hole
    { const [i, m] = nearest(r.f, h.pin), n = r.f.length / 3 - 1, side = .085; if (!holed && m < side && i > 1 && i < n - 1 && surf === 'green') { const x = r.f[i * 3] - r.f[i * 3 - 3], z = r.f[i * 3 + 2] - r.f[i * 3 - 1], l = Math.hypot(x, z) || 1; for (let k = 1; k < n; k++) { const u = k < i ? k / i : (n - k) / (n - i), v = Math.min(1, u * u * (3 - 2 * u)) * (side - m * .5); r.f[k * 3] += -z / l * v; r.f[k * 3 + 2] += x / l * v; r.f[k * 3 + 1] = h.hAt(r.f[k * 3], r.f[k * 3 + 2]) + G.BALL_R; } } }
    off = bend(h, r, b, from); if (holed) { r.st.mode = 'cup'; r.ev.push({ type:'cup', v:0, x:b.x, y:h.pin.y, z:b.z, q:(r.f.length / 3 - 1) / 60 }); }
  }
  const p = w.thin ? .95 : Math.min(1, w.e), slow = club.putter || club.touch, sw = club.putter ? { dur:.3 + .25 * p, rate:1 } : G.tempo(p), at = t => { const k = t / (slow ? 1.5 : 1.25); return k < 1 ? k ** 1.35 : k; }, S = 1 / 60, take = []; let grow = 0, t = 0;   // the swing, as js/game.js draws it
  for (;;) { t += S; const q = at(t); grow = t <= S * 1.5 ? 0 : grow + ((q - at(Math.max(0, t - .01))) / .01 - grow) * Math.min(1, S * 14); take.push({ ph:'back', a:{ t, u:Math.min(q, p), v:grow } }); if (q >= p) break; }
  const move = { u:p, v:grow, dur:sw.dur, rate:sw.rate }; for (t = 0; t < sw.dur; t += S) take.push({ ph:'down', a:{ t, ...move } });
  const land = r.ev.find(e => ['bounce', 'splash', 'leaves'].includes(e.type))?.q || 0;
  return { x:a.x, z:a.z, dir:w.dir, club:club.i, surf, power:p, err:w.err || (w.thin ? .8 : 0), small:!!(club.putter || club.touch || d < 22), holed, peg:first ? { x:a.x, y:h.hAt(a.x, a.z) + lift, z:a.z } : null, move, take, ev:r.ev, land, f:r.f, off, short, woods:full(club) && through(h, r.f) > 3, far:d, left:dist(a, h.pin) };
};
H.hole = (h, q) => {                 // every shot of a hole. h.pin must be where the flag was
  const W = G.round, n = W.count(q), at = p => { const [x, z] = h.loc(...p); return { x, z }; }, tee = h.world(0, 0); return q.shots.slice(0, n).map((s, k) => { const a = at(W.from(q, k, tee)), last = k === n - 1; return { ...H.make(h, a, last ? h.pin : at(s.to), s.club, { holed:last, first:!k, shape:s.shape }), name:s.club, after:!!q.shots[k - 1]?.pen }; });
};
H.pin = (h, p) => { if (!p) return; const [x, z] = h.loc(...p); h.pin = { x, z, y:h.hAt(x, z) }; };
}
