// Where the cameras of a film stand. Tries many places for each cut and takes the one that sees the most, with trees out of the way. Needs no screen. The game's own replays use js/replay.js.
{
const K = G.cameras = {}, { clamp, lerp, smooth } = G, FOV = 46 * Math.PI / 180, WIDE = 16 / 9, T0 = Math.tan(FOV / 2);   // as the camera in js/scene.js
const go = (o, dir, f, r) => [o.x + Math.sin(dir) * f + Math.cos(dir) * r, o.z - Math.cos(dir) * f + Math.sin(dir) * r], ground = (h, x, z) => Math.max(h.hAt(x, z), h.level(x, z)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const on = (h, [x, z], up) => ({ x, y:ground(h, x, z) + up, z }), to = (a, b) => { const x = b.x - a.x, z = b.z - a.z; return { yaw:Math.atan2(x, -z), pitch:Math.atan2(b.y - a.y, Math.hypot(x, z)) }; };
const leaf = (h, x, y, z, more = 0) => { for (const t of h.treesAt(x, z)) { const u = (y - t.y) / t.h; if (u > -.1 && u < 1.05 && Math.hypot(x - t.x, z - t.z) < (u < .2 ? .5 : t.r) + more) return true; } return false; };   // under its crown a tree is only a trunk

const HALF = (f, wide) => Math.atan(Math.tan(f / 2) * (wide ? WIDE : 1)), HZ = 60;
const calm = raw => {                // evens out a list of [yaw, pitch, log of how wide], so that a camera neither shakes nor lags. The answer gives them at any place in the list
  const n = raw.length - 1, W = 30, g = Array.from({ length:W * 2 + 1 }, (_, i) => Math.exp(-(((i - W) / 14) ** 2) / 2)), sum = g.reduce((x, y) => x + y), even = raw.map((_, i) => [0, 1, 2].map(k => g.reduce((t, w, j) => t + w * raw[clamp(i + j - W, 0, n)][k], 0) / sum)); return u => { const k = clamp(u, 0, n), i = Math.min(n - 1, Math.floor(k)); return [0, 1, 2].map(m => lerp(even[i][m], even[i + 1][m], k - i)); };
};

K.sees = (h, a, b, more = .2) => {   // nothing between the camera and what it films
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(4, Math.ceil(d)); for (let k = 0; k < n; k++) { const u = k / n, x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u), z = lerp(a.z, b.z, u); if (y < ground(h, x, z) + .02 || leaf(h, x, y, z, more)) return false; } return true;
};
K.cover = (h, p, look, far = 14) => {   // how much of the picture is filled by trees close to the camera, 0 to 1. The nearest count the most
  if (leaf(h, p.x, p.y, p.z, .8)) return 1; let sum = 0; for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const a = look.yaw + Math.atan(i / 3.3 * T0 * WIDE), q = look.pitch + Math.atan(j / 2.3 * T0), c = Math.cos(q); for (let d = 1; d < far; d++) if (leaf(h, p.x + Math.sin(a) * c * d, p.y + Math.sin(q) * d, p.z - Math.cos(a) * c * d)) { sum += 1 - d / far * .6; break; } } return sum / 35;
};
const part = (h, p, pts) => { let n = 0; for (const b of pts) if (K.sees(h, p, b)) n++; return n / pts.length; };
const ball = (s, a, b, n) => Array.from({ length:n }, (_, i) => { const p = G.reel.at(s, lerp(a, Math.min(b, s.end), i / (n - 1))); return { ...p, y:p.y + .05 }; });
const best = (h, list, pts, look, room) => {   // list: [place, what is lost by not being the first choice]. The rest of the picture is only looked at when the place can win
  let win = null; for (const [p, less] of list) { if (h.edge(p.x, p.z, 2)) continue; if (win && less >= win.cost) continue; const seen = part(h, p, pts); let cost = less + (1 - seen) * 3; if (win && cost >= win.cost) continue; const cover = K.cover(h, p, look(p), room); cost += cover * 2.5; if (!win || cost < win.cost) win = { p, cost, seen, cover }; } return win;
};
const ring = (h, c, a0, turns, sizes, ups) => turns.flatMap(o => sizes.flatMap(([d, q]) => ups.map(([up, r]) => [on(h, [c.x + Math.sin(a0 + o) * d, c.z - Math.cos(a0 + o) * d], up), Math.abs(o) * .12 + q + r]))), TURNS = [0, .25, -.25, .5, -.5, .75, -.75, 1, -1, 1.3, -1.3, 1.6, -1.6, 2, -2, 2.4, -2.4, 2.8, -2.8];

// Behind the player and a little to the right, looking where the ball goes. Every shot but putts, and chips that the tower takes, is filmed from here until the ball comes down
K.behind = (h, s) => {
  const list = [-5.4, -6.4, -4.6, -7.6, -9].flatMap((f, i) => [1.2, .8, 1.8, 2.6, .3, -1.6, -2.4].flatMap((r, j) => [2, 2.6, 3.4].map((up, k) => [on(h, go(s, s.dir, f, r), up), i * .05 + j * .06 + k * .06]))), me = G.reel.at(s, 0), body = go(s, s.dir, 0, -.6), pts = [{ x:me.x, y:me.y + .1, z:me.z }, ...[.8, 1.6].map(u => on(h, body, u)), ...ball(s, .1, Math.min(4, s.land), 7)];
  const look = p => { const t = to(p, on(h, go(s, s.dir, 14, 0), 0)); return { yaw:lerp(s.dir, s.dir + wrap(t.yaw - s.dir), .6), pitch:Math.min(clamp(t.pitch + .06, -.22, .1), to(p, me).pitch + FOV / 2 * .82) }; }, w = best(h, list, pts, look);   // the ball on the ground is always in the picture
  return { ...w, look:look(w.p) };
};
// The ball is as large as it really is, so a camera must come closer to show it: how wide it may see to have a ball d metres away so many points large, where the picture is 1080 high
K.lens = (d, large = 5.5) => clamp(1080 / large * 2 * G.BALL_R / d, .045, FOV); const off = (p, b) => Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
// Follows the ball, but turns no more than it must, so that the player stays in the picture for a while
K.follow = (p, base, b) => { const t = to(p, b), x = wrap(t.yaw - base.yaw), y = t.pitch - base.pitch, mx = FOV * WIDE / 2 * .45, my = FOV / 2 * .5; return { yaw:base.yaw + x - clamp(x, -mx, mx), pitch:base.pitch + y - clamp(y, -my, my) }; };

// The same, but comes closer after the ball when it is on its way. Worked out at once for the time up to b, and evened out. It stands still until the ball is hit. The answer gives the camera at the time q
K.chase = (s, p, base, b) => {
  const n = Math.max(2, Math.ceil(b * HZ)), raw = [], side = (v, m) => v - clamp(v, -m, m); for (let i = 0; i <= n; i++) { const q = i / HZ, e = G.reel.at(s, q), t = to(p, e), z = smooth(.3, 1.7, q), f = lerp(Math.log(FOV), Math.log(K.lens(off(p, e), 4.5)), z), v = Math.exp(f), k = lerp(.45, .12, z); raw.push([side(wrap(t.yaw - base.yaw), HALF(v, true) * k), side(t.pitch - base.pitch, HALF(v) * (k + .05)), f]); }
  const even = calm(raw); return q => { const go = smooth(0, .4, q), [y, r, f] = even(q * HZ).map((x, i) => i < 2 ? x * go : x), v = q < 0 ? FOV : Math.exp(f), t = to(p, G.reel.at(s, Math.max(0, q))), dy = wrap(t.yaw - base.yaw) - y, dp = t.pitch - base.pitch - r, k = smooth(0, .3, q); return { yaw:base.yaw + y + side(dy, HALF(v, true) * .7) * k, pitch:base.pitch + r + side(dp, HALF(v) * .7) * k, fov:v }; };
};

// The start of a hole: all of it from high above the player, then down behind the player. The answer gives the camera for u from 0 to 1
K.open = (h, end) => {
  const l = h.line(), g = h.pin, L = Math.hypot(g.x, g.z), a = Math.atan2(g.x, -g.z), pts = [...l.map(([x, z]) => on(h, [x, z], 0))]; let p, look;
  for (let k = 1; k < 3; k *= 1.08) {   // higher until everything has room
    p = { x:-Math.sin(a) * L * .28 * k, z:Math.cos(a) * L * .28 * k }; p.y = Math.max(h.hAt(0, 0), g.y) + Math.max(45, L * .34) * k; const v = pts.map(q => to(p, q)), ys = v.map(q => wrap(q.yaw - a)), ps = v.map(q => q.pitch), mid = q => (Math.min(...q) + Math.max(...q)) / 2, half = q => (Math.max(...q) - Math.min(...q)) / 2;
    look = { yaw:a + mid(ys), pitch:mid(ps) }; if (half(ps) < FOV / 2 * .72 && half(ys) < Math.atan(T0 * WIDE) * .6) break;
  }
  const e = end.p, d = end.look.yaw, turn = wrap(d - look.yaw), at = (c, u) => { const k = u * u * u * (u * (u * 6 - 15) + 10), n = 1 - k, q = i => n * n * p[i] + 2 * n * k * c[i] + k * k * e[i], v = smooth(.05, .95, k); return { p:{ x:q('x'), y:q('y'), z:q('z') }, look:{ yaw:look.yaw + turn * v, pitch:lerp(look.pitch, end.look.pitch, v ** 1.6) } }; };
  let win = null; for (const f of [-14, -6, 0, -26]) for (const r of [0, 6, -6, 14, -14]) for (const up of [14, 22, 32]) {   // the way down goes between the trees, not through them
    const [x, z] = go(e, d, f, r), c = { x, y:e.y + up, z }; let cost = Math.abs(r) * .01 + Math.abs(up - 22) * .01 + Math.abs(f + 14) * .005; for (let i = 6; i <= 20; i++) { const w = at(c, i / 20); cost += K.cover(h, w.p, w.look, 10) * (i > 16 ? .3 : .6); if (w.p.y < ground(h, w.p.x, w.p.z) + 1) cost += 2; if (win && cost >= win.cost) break; } if (!win || cost < win.cost) win = { c, cost };
  }
  const f = u => at(win.c, clamp(u)); f.cost = win.cost; return f;
};

// The tower by the green: one place for all of the hole, high enough to look down on the green, where most of the green and of the way in can be seen
K.tower = h => {
  if (h.tower) return h.tower; const g = h.main, l = h.line(), [x0, z0] = l.at(-2) || [0, 0], a = Math.atan2(g.x - x0, -(g.z - z0)), R = Math.max(g.x1 - g.x0, g.z1 - g.z0) / 2, pts = [on(h, [h.pin.x, h.pin.z], .1), ...[0, 1, 2, 3, 4, 5].map(i => on(h, [g.x + Math.sin(i * 1.05) * R * .7, g.z - Math.cos(i * 1.05) * R * .7], .1)), ...[[-25, 9], [-50, 18], [-75, 24]].map(([f, up]) => on(h, go(g, a, f, 0), up))], c = { x:g.x, y:h.hAt(g.x, g.z), z:g.z };
  const list = [.6, -.6, .9, -.9, .35, -.35, 1.25, -1.25, 1.6, -1.6, 0, 2, -2].flatMap((o, i) => [[R + 20, 0], [R + 14, .05], [R + 28, .06], [R + 38, .15]].flatMap(([d, q]) => [[8, 0], [10.5, .05], [6, .08]].map(([up, r]) => [on(h, [c.x + Math.sin(a + o) * d, c.z - Math.cos(a + o) * d], up), i * .03 + q + r]))).filter(([p]) => h.level(p.x, p.z) < h.hAt(p.x, p.z)); return h.tower = best(h, list, pts, p => to(p, c), 16);
};
// The towers beside the fairway: one on each side of every place where long shots come down, about 190 m from the tee and then every 140 m, but not where the tower by the green takes over
K.fairway = h => {
  if (h.towers) return h.towers; const l = h.line(), len = l.map((p, i) => i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), all = len.reduce((a, b) => a + b), at = d => { let i = 1; while (i < l.length - 1 && d > len[i]) d -= len[i++]; const f = d / (len[i] || 1), [a, b] = [l[i - 1], l[i]]; return { x:lerp(a[0], b[0], f), z:lerp(a[1], b[1], f), dir:Math.atan2(b[0] - a[0], a[1] - b[1]) }; }; h.towers = [];
  for (let d = 190; d < all - 70; d += 140) for (const side of [1, -1]) {
    const m = at(d), pts = [-60, -35, -10, 15, 40].flatMap(f => [-9, 9].map(r => { const q = at(clamp(d + f, 1, all)); return on(h, go(q, q.dir, 0, r), .1); })), list = [30, 24, 38, 46].flatMap((r, i) => [15, 0, 35, -20].flatMap((f, j) => [[7, 0], [9.5, .05], [12, .1]].map(([up, q]) => [on(h, go(m, m.dir, f, r * side), up), i * .05 + j * .04 + q]))).filter(([p]) => h.level(p.x, p.z) < h.hAt(p.x, p.z)), w = best(h, list, pts, p => to(p, { x:m.x, y:h.hAt(m.x, m.z), z:m.z }), 16); if (w) h.towers.push(w);
  } return h.towers;
};
// How fast a camera at p must turn to follow the ball, in radians a second. No tower is used that a ball flies right past
K.turn = (s, p, a, b) => { let most = 0, was = null; for (let q = a; q <= Math.min(b, s.end); q += .1) { const v = to(p, G.reel.at(s, q)); if (was) most = Math.max(most, Math.hypot(wrap(v.yaw - was.yaw), v.pitch - was.pitch) / .1); was = v; } return most; };
// The one who holds the camera in the tower: keeps the ball, the place where it ends and a flag close by in the picture, so it opens up as the ball falls. High in the air only the ball matters, as the camera must be close to show it. On the ground it may be smaller. Worked out for the whole cut at once and evened out, so it neither shakes nor lags. Beside the fairway the ball itself matters more, and is kept nearer the middle. chip: the player is in the picture too, until the ball is on its way. The answer gives the camera at the time q
K.operate = (h, s, p, a, b, green, chip) => {
  const n = Math.max(2, Math.ceil((b - a) * HZ)), E = G.reel.at(s, s.end), D = Math.hypot(E.x - p.x, E.y - p.y, E.z - p.z), base = to(p, E).yaw, flag = G.dist(E, h.pin) < 14, stay = [E, ...(flag ? [{ ...h.pin, y:h.pin.y + .1 }, { ...h.pin, y:h.pin.y + 1.6 }] : [])].map(q => to(p, q)), least = clamp(2 * Math.atan((flag ? 2.4 : green ? 4 : 8) / D), .07, .6), room = green ? [.86, .84] : [.42, .5], at = q => to(p, G.reel.at(s, q)), raw = [], who = chip ? [0, 1.9].map(u => to(p, on(h, go(s, s.dir, 0, -.6), u))) : [];
  const fit = l => { const ys = l.map(v => wrap(v.yaw - base)), ps = l.map(v => v.pitch), Y = [Math.min(...ys), Math.max(...ys)], P = [Math.min(...ps), Math.max(...ps)]; return [(Y[0] + Y[1]) / 2, (P[0] + P[1]) / 2, Math.log(clamp(Math.max((P[1] - P[0]) / .68, (Y[1] - Y[0]) / .68 / WIDE), least, FOV))]; };
  for (let i = 0; i <= n; i++) { const q = a + i / HZ, t = at(q), l = [t, ...stay], v = fit(l), near = Math.log(K.lens(off(p, G.reel.at(s, q)), lerp(5.5, 3, smooth(s.land - .8, s.land + .6, q)))), z = smooth(0, .5, v[2] - near), k = chip ? 1 - smooth(.4, 2.6, q) : 0; v[0] = lerp(v[0], wrap(t.yaw - base), z); v[1] = lerp(v[1], t.pitch, z); v[2] = Math.min(v[2], near); raw.push(k ? fit([...l, ...who]).map((x, j) => lerp(v[j], x, k)) : v); }
  const even = calm(raw); return q => { const [y, r, f] = even((q - a) * HZ), fov = Math.exp(f), e = at(q), dy = wrap(e.yaw - base) - y, dp = e.pitch - r, my = HALF(fov, true) * room[0], mp = HALF(fov) * room[1]; return { yaw:base + y + dy - clamp(dy, -my, my), pitch:r + dp - clamp(dp, -mp, mp), fov }; };
};

// The cuts of a shot, with the times of js/replay.js
K.cuts = (s, h, old = G.reel.cuts) => {
  const cuts = old(s, h), me = G.reel.at(s, 0), E = G.reel.at(s, s.end), putt = G.CLUBS[s.club].putter, arrive = Math.max(cuts[0].b, s.small ? 0 : s.land - 1.7), body = go(s, s.dir, 0, -.6), [bx, bz] = body, was = G.reel.at(s, arrive), a0 = Math.atan2(E.x - was.x, -(E.z - was.z)); let there = null, side = 1, high = null;
  const R = Math.max(h.main.x1 - h.main.x0, h.main.z1 - h.main.z0) / 2, green = G.dist(E, h.main) < R + 18;
  if (!putt && green && G.dist(s, h.pin) < 45 && K.tower(h)) {   // a chip or a pitch is one long take from the tower, from the swing to the end, if the player can be seen from there
    const { p } = K.tower(h), w = best(h, [[p, 0]], [...[.3, 1, 1.7].map(u => on(h, body, u)), { ...me, y:me.y + .06 }, ...ball(s, 0, s.end, 12)], () => to(p, E), 10), hot = G.reel.hot(s), j = hot == null ? -1 : cuts.findIndex(c => c.a <= hot && c.b > hot); if (w && w.seen > .93 && w.cover < .1 && K.turn(s, p, 0, s.end) < 1.2) {
      const all = { a:cuts[0].a, b:j > 0 ? cuts[j].a : cuts.at(-1).b, p, tower:true, green:true, chip:true }; cuts.splice(0, j > 0 ? j : cuts.length, all); for (const c of cuts.slice(j > 0 ? 2 : 1)) Object.assign(c, { p, tower:true, green:true, chip:true });
    }
  }
  if (!putt && !cuts[0].chip) { const b = K.behind(h, s), i = cuts.findIndex(c => c.a >= arrive - 1e-6), rest = i < 0 ? [] : cuts.slice(i); cuts.splice(0, cuts.length, { a:cuts[0].a, b:s.small ? cuts[0].b : Math.min(arrive, 4.6), p:b.p, look:b.p, swing:1, behind:b }, ...rest); }
  for (const c of cuts) {
    if (c.behind || c.chip) continue; if (c.swing) { const pts = [.25, 1, 1.65].map(u => on(h, body, u)).concat({ ...me, y:me.y + .06 }), m = { x:bx, y:h.hAt(bx, bz) + 1, z:bz }, w = best(h, [[c.p, 0], ...ring(h, m, s.dir + 1.4, TURNS, [[4.1, .1], [5.2, .15], [3.3, .2]], [[1.3, 0], [1.9, .05]])], pts, p => to(p, m), 7); c.p = w.p; side = Math.sign(wrap(to(m, c.p).yaw - s.dir)) || 1; continue; }
    if (s.small || c.a >= arrive - 1e-6) {
      if (!s.small && !there) {        // a longer shot belongs to a tower, by the green or beside the fairway, a little before the ball comes down
        const far = p => G.dist(p, E), same = p => Math.sign(wrap(to(E, p).yaw - s.dir)) === side ? 0 : .06, list = green ? [K.tower(h)].filter(Boolean).map(({ p }) => [p, -.25]) : K.fairway(h).filter(({ p }) => far(p) < 110).map(({ p }) => [p, far(p) * .002 + same(p) - .25]);
        const calm = list.map(([p, q]) => [p, q, K.turn(s, p, Math.max(0, s.land - 3.5), s.end)]).filter(e => e[2] < 1.2).map(([p, q, v]) => [p, q + Math.max(0, v - .6)]);
        high = best(h, calm, [...ball(s, arrive, s.end, 9), ...ball(s, s.end, s.end, 2)], p => to(p, E), 8);
      }
      if (Math.hypot(c.p.x - h.pin.x, c.p.z - h.pin.z) < 1.3 && G.reel.hot(s) != null) continue;   // the look down into the hole
      if (!there) { const d0 = Math.hypot(c.p.x - E.x, c.p.z - E.z), pts = [...ball(s, arrive, s.end, 9), ...ball(s, s.end, s.end, 2)], look = p => to(p, E), way = p => Math.sign(wrap(to(E, p).yaw - s.dir)) === side ? 0 : .08; there = best(h, [[c.p, 0], ...ring(h, E, a0 + .7 * side, putt ? TURNS.slice(0, 9) : TURNS, [[d0, .1], [d0 * .75, .14], [d0 * 1.4, .16]], s.small ? [[.75, 0], [1.5, .08]] : [[1.7, 0], [2.8, .05], [4.5, .12], [7, .22]])].map(([p, q]) => [p, q + way(p) + (putt ? 0 : Math.min(1.5, Math.max(0, K.turn(s, p, arrive, s.end) - 1.2) * .3))]), pts, look, s.small ? 5 : 8); if (high && high.cost <= there.cost) there = high; } c.p = there.p; if (there === high) { c.tower = true; c.green = there.p === h.tower?.p; }
    } else c.p = best(h, [[c.p, 0], ...[-6.5, -5, -8.5].flatMap((f, i) => [1.6, -2.4, 3.5, -4.5, 0].flatMap((r, j) => [2.6, 1.9, 4, 6.5].map((up, k) => [on(h, go(s, s.dir, f, r), up), .05 + i * .05 + j * .04 + k * .05])))], ball(s, c.a, c.b, 9), p => to(p, G.reel.at(s, (c.a + c.b) / 2)), 9).p;
  }
  const hot = G.reel.hot(s), j = hot == null ? -1 : cuts.findIndex(c => c.a <= hot && c.b > hot); if (j > 0) {   // the look down into the hole is at full speed here, so it begins earlier and stays longer
    const c = cuts[j], was = cuts[j - 1], from = Math.max(was.swing ? .25 : was.a + .8, c.a - .6); if (from < c.a) { c.a = from; was.b = Math.min(was.b, from); } if (s.holed) c.b += .6;
  }
  const i = cuts.findIndex(c => c.tower); if (i >= 0 && cuts[i].chip) { for (const e of cuts) if (e.chip) e.at = K.operate(h, s, e.p, e.a, e.b, true, e === cuts[0]); } else if (i > 0) {   // the tower has the ball for up to three and a half seconds in the air, if the cut before is not too short then
    const c = cuts[i], was = cuts[i - 1], from = Math.max(was.behind ? 1.8 : was.swing ? was.b : was.a + 1, s.land - 3.5); if (from < c.a) { c.a = from; was.b = Math.min(was.b, from); } for (const e of cuts) if (e.tower) e.at = K.operate(h, s, e.p, e.a, e.b, e.green);
  }
  for (const c of cuts) if (c.behind) c.behind.at = K.chase(s, c.p, c.behind.look, c.b); else if (!putt && !c.at && !c.swing && !(Math.hypot(c.p.x - h.pin.x, c.p.z - h.pin.z) < 1.3 && G.reel.hot(s) != null)) c.at = K.operate(h, s, c.p, c.a, c.b, green);   // the cameras on the ground too, but not the one that looks down into the hole
  return cuts;
};
// How well the cuts of a shot see, for the test: the part of the time that the ball is in view, and how much of the picture trees close by fill
K.rate = (s, h, cuts) => { let seen = 0, cover = 0, n = 0; for (const c of cuts) for (let q = Math.max(0, c.a); q < Math.min(c.b, s.end); q += .1) { const b = G.reel.at(s, q), t = to(c.p, b); n++; seen += K.sees(h, c.p, { ...b, y:b.y + .05 }, 0); cover += K.cover(h, c.p, c.at ? c.at(q) : c.behind ? K.follow(c.p, c.behind.look, b) : t, 6); } return { seen, cover, n }; };
}
