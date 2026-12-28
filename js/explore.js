// Fly over a course before you play it. A page of the menu, but with the course in the open and its own bar at the bottom.
// It moves as maps do: drag the ground, pinch or scroll to come closer, and turn with two fingers, the right mouse button or the arrows on the screen. The slider follows the hole from tee to green, and Play flies along it. A tap on the ground tells how far it is.
{
const tr = G.tr, play = G.play, S = G.scene, { clamp, lerp } = G, { $, D, V, near, set } = G.words, { cam } = G.view, body = document.body;
const FAR = 330, NEAR = 14, LOW = .16, TOP = 1.5, calm = matchMedia('(prefers-reduced-motion:reduce)');   // metres between the eye and the spot it looks at, and how steeply it looks down
let n = -1, line = [], all = 1;      // the hole, the way from tee to flag, and its length
let to = null, now = null;           // where the player wants to look from, and where the picture is on its way there: { x, z: the spot in the middle, a: which way it looks, q: how steeply, d: how far away }
let k = 0, fly = false, spot = null, held = {}, busy = false;   // k: how far along the hole, 0 to 1. fly: it goes by itself
const on = () => play.phase === 'menu' && play.page === 'explore' && !play.R, turned = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- Along the hole ----
const at = s => { s = clamp(s, 0, all); let i = 1; for (; i < line.length - 1 && s > line[i].l; i++) s -= line[i].l; const p = line[i - 1], q = line[i], f = clamp(s / (q.l || 1)); return { x:lerp(p.x, q.x, f), z:lerp(p.z, q.z, f) }; };
const course = s => { const p = at(Math.min(s, all - 30) - 20), q = at(Math.min(s, all - 30) + 45); return Math.atan2(q.x - p.x, p.z - q.z); };   // smooth through a bend
const nearest = () => { let b = 1e9, r = k; for (let i = 0; i <= 100; i++) { const p = at(all * i / 100), d = Math.hypot(p.x - to.x, p.z - to.z); if (d < b) { b = d; r = i / 100; } } return r; };
const slide = () => { $('flyAt').value = Math.round(k * 1000); $('flyAt').setAttribute('aria-valuetext', tr`${D((1 - k) * all)} to the flag`); };
const move = v => { const a = course(k * all); k = clamp(v); Object.assign(to, at(k * all)); to.a += turned(course(k * all) - a); slide(); };   // keeps the way the player has turned
const run = v => { if (fly === v) return; fly = v; $('flyGo').setAttribute('aria-pressed', v); $('flyGo').setAttribute('aria-label', v ? tr('Stop') : tr('Fly along the hole')); };
const stay = () => { to.x = clamp(to.x, play.hole.x0, play.hole.x0 + play.hole.w); to.z = clamp(to.z, play.hole.z0, play.hole.z0 + play.hole.d); to.q = clamp(to.q, LOW, TOP); to.d = clamp(to.d, NEAR, FAR); };
const free = () => { run(false); stay(); k = nearest(); slide(); };   // the player went their own way: the slider tells how far along that is
const level = () => { to.q = .42; to.d = 78; to.a = course(k * all); };
const begin = () => { if (k > .985) k = 0; Object.assign(to, at(k * all)); level(); slide(); run(true); };

// ---- The picture ----
const film = dt => {
  if (!to || busy) return false; const turn = (held.right ? 1 : 0) - (held.left ? 1 : 0), x = (held.e ? 1 : 0) - (held.w ? 1 : 0), z = (held.n ? 1 : 0) - (held.s ? 1 : 0), zoom = (held.out ? 1 : 0) - (held.in ? 1 : 0), tilt = (held.down ? 1 : 0) - (held.up ? 1 : 0);
  if (turn || x || z || zoom || tilt) { run(false); to.a += turn * dt * 1.1; to.q += tilt * dt * .8; to.d *= Math.exp(zoom * dt * 1.3); go(x * dt * to.d * .7, z * dt * to.d * .7); free(); }
  if (fly) { const v = Math.max(all / 14, 16) * clamp((1 - k) * 6 + .15, 0, 1); move(k + v * dt / all); to.d = lerp(78, 46, G.smooth(.7, 1, k)); if (k >= .999) run(false); }
  const f = 1 - Math.exp(-dt * (fly ? 2.2 : 9)); for (const i of ['x', 'z', 'q']) now[i] = lerp(now[i], to[i], f); now.a += turned(to.a - now.a) * f; now.d *= Math.pow(to.d / now.d, f);
  const h = play.hole, land = (x, z) => Math.max(h.level(x, z), h.hAt(x, z)), y = land(now.x, now.z); now.y = now.y == null ? y : lerp(now.y, y, 1 - Math.exp(-dt * 4)); const r = now.d * Math.cos(now.q);
  cam.p.set(now.x - Math.sin(now.a) * r, now.y + now.d * Math.sin(now.q) + 1, now.z + Math.cos(now.a) * r); cam.p.y = Math.max(cam.p.y, land(cam.p.x, cam.p.z) + 2.5); cam.l.set(now.x, now.y + 1, now.z); S.focus = V(now.x, now.y, now.z); return true;
};
const label = () => {                // the distances stand at the spot that was tapped
  const e = $('flySpot'); if (!spot || !on() || busy) { e.hidden = true; return; } const v = V(spot.x, spot.y, spot.z).project(S.cam); e.hidden = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05; e.style.left = (v.x + 1) * 50 + '%'; e.classList.toggle('low', v.y > .55); e.style.top = (1 - v.y) * 50 + '%';
};
const go = (right, ahead) => { to.x += Math.cos(to.a) * right + Math.sin(to.a) * ahead; to.z += Math.sin(to.a) * right - Math.cos(to.a) * ahead; };
const drag = (dx, dy) => { const m = 2 * now.d * Math.tan(S.cam.fov * Math.PI / 360) / innerHeight; go(-dx * m, dy * m / Math.max(Math.sin(now.q), .3)); free(); now.x = to.x; now.z = to.z; };   // the ground stays under the finger
const twist = (da, dq) => { to.a += da; to.q += dq; free(); };
const zoom = f => { to.d *= f; free(); };
const tap = (X, Y) => {              // where on the ground is that? Along the line of sight until it is under the land
  const o = S.cam.position, v = V(X / innerWidth * 2 - 1, 1 - Y / innerHeight * 2, .5).unproject(S.cam).sub(o).normalize(), h = play.hole, over = t => o.y + v.y * t - Math.max(h.level(o.x + v.x * t, o.z + v.z * t), h.hAt(o.x + v.x * t, o.z + v.z * t)); let t = 1; while (t < 900 && over(t) > 0) t += Math.max(.5, over(t) * .5);
  if (t >= 900) { spot = null; return; } const x = o.x + v.x * t, z = o.z + v.z * t; if (spot && Math.hypot(spot.x - x, spot.z - z) < now.d * .03) { spot = null; return; } spot = { x, z, y:o.y + v.y * t };
  $('flyT').textContent = tr`${near(Math.hypot(x, z))} from the tee`; $('flyP').textContent = tr`${near(G.dist(spot, h.pin))} to the flag`; $('flyN').hidden = true;
};

// ---- Fingers, mouse and keys ----
const view = $('view'), down = new Map(); let two = null, still = null;   // still: a press that has not moved yet, so it may be a tap
const pair = () => { const [a, b] = down.values(); return { d:Math.hypot(a.x - b.x, a.y - b.y) || 1, a:Math.atan2(b.y - a.y, b.x - a.x), y:(a.y + b.y) / 2, turn:0 }; };
view.addEventListener('pointerdown', e => { if (!on() || !to || busy) return; down.set(e.pointerId, { x:e.clientX, y:e.clientY, turn:e.button === 2 || e.shiftKey || e.ctrlKey }); still = down.size === 1 && !e.button && !e.shiftKey && !e.ctrlKey ? { x:e.clientX, y:e.clientY } : null; two = down.size === 2 ? pair() : null; try { view.setPointerCapture(e.pointerId); } catch {} });
view.addEventListener('pointermove', e => {
  const p = down.get(e.pointerId); if (!p || !on() || busy) return; if (still) { if (Math.hypot(e.clientX - still.x, e.clientY - still.y) < 7) return; still = null; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (down.size === 1) return p.turn ? twist(dx * .006, dy * .005) : drag(dx, dy); if (down.size !== 2) return;
  const q = pair(), a = turned(q.a - two.a); two.turn += a; zoom(two.d / q.d); twist(Math.abs(two.turn) > .12 ? -a : 0, (q.y - two.y) * .005); two = { ...q, turn:two.turn };   // a pinch is never quite straight, so it turns only after a while
});
for (const i of ['pointerup', 'pointercancel']) view.addEventListener(i, e => { if (!down.delete(e.pointerId)) return; two = null; if (still && i === 'pointerup' && on() && !busy) { run(false); tap(still.x, still.y); } still = null; });
view.addEventListener('contextmenu', e => { if (on()) e.preventDefault(); });
view.addEventListener('wheel', e => { if (!on() || !to || busy) return; e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? .01 : .002))); }, { passive:false });
const KEYS = { ArrowLeft:'w', ArrowRight:'e', ArrowUp:'n', ArrowDown:'s', a:'w', d:'e', w:'n', s:'s', q:'left', e:'right', '+':'in', '=':'in', '-':'out', PageUp:'down', PageDown:'up' };
addEventListener('keydown', e => {
  if (!on() || !to || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const i = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key], own = e.target.closest?.('button,input,select');
  if (e.key === ' ' && !own) { e.preventDefault(); if (!e.repeat) $('flyGo').click(); } else if (i && !(e.target.closest?.('input,select') && /^(Arrow|Page)/.test(e.key))) { e.preventDefault(); held[i] = 1; }
});
addEventListener('keyup', e => { const i = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (i) held[i] = 0; }); addEventListener('blur', () => held = {});
for (const [id, i] of [['flyL', 'left'], ['flyR', 'right']]) { const b = $(id); b.addEventListener('pointerdown', () => held[i] = 1); for (const u of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(u, () => held[i] = 0); b.addEventListener('click', e => { if (!e.detail && to) twist(i === 'left' ? -.4 : .4, 0); }); }

// ---- The bar ----
const bar = () => {
  const c = G.COURSES[set.course], h = c.holes[n]; $('flyC').textContent = c.name; $('flyH').innerHTML = c.holes.map((q, i) => `<option value="${i}">${tr`Hole ${i + 1}`}</option>`).join(''); $('flyH').value = n; $('flyI').textContent = [tr`Hole ${n + 1}`, tr`Par ${h.par}`, busy ? tr('Loading...') : D(play.hole.length)].join(', ');
};
const show = async i => {            // another hole. The first one starts with the flight, so that there is something to see at once
  const of = G.COURSES[set.course].holes.length; n = (i + of) % of; busy = true; to = null; spot = null; held = {}; run(false); $('flySpot').hidden = true; bar(); const mine = n, c = set.course, ok = await G.menu.moveTo(n, true); if (!on() || mine !== n || c !== set.course) return; busy = false;
  if (!ok) { G.menu.back(); return G.online.say(tr`${G.COURSES[c].name} could not be loaded. Check the connection and try again.`); }
  line = play.hole.line().map(([x, z], i, l) => ({ x, z, l:i ? Math.hypot(x - l[i - 1][0], z - l[i - 1][1]) : 0 })); all = line.reduce((s, q) => s + q.l, 0) || 1; k = 0; to = { ...at(0), a:course(0), q:.42, d:78 }; now = { ...to, q:.55, d:105 }; bar(); slide(); if (!calm.matches) run(true);
};
const open = () => { body.classList.add('explore'); $('fly').hidden = false; $('flyN').hidden = false; $('flyN').textContent = matchMedia('(pointer:coarse)').matches ? tr('Drag to move, pinch to come closer, turn with two fingers. Tap the ground to measure.') : tr('Drag to move, scroll to come closer, turn with the right button. Click the ground to measure.'); $('flyOne').hidden = !G.menu.oneHole(); show(n < 0 || want != null ? want ?? 0 : n); want = null; };
const close = () => { body.classList.remove('explore'); $('fly').hidden = true; busy = false; to = null; spot = null; run(false); down.clear(); S.focus = null; G.menu.moveTo(); };
let want = null; const start = (c, i) => { want = i; if (c != null) { set.course = c; G.menu.keep(); } G.menu.turnTo('explore'); };
$('flyGo').onclick = () => { if (!to) return; fly ? run(false) : begin(); }; $('flyAt').oninput = () => { if (!to) return; run(false); move($('flyAt').value / 1000); };
$('flyTop').onclick = () => { if (!to) return; run(false); if (to.q > 1.2) { to.q = .42; to.d = 78; } else { to.q = TOP; to.d = Math.max(to.d, 170); } };
$('flyPrev').onclick = () => show(n - 1); $('flyNext').onclick = () => show(n + 1); $('flyH').onchange = () => { show(+$('flyH').value); $('flyH').blur(); }; $('flyBack').onclick = () => G.menu.back(); $('flyOne').onclick = () => G.menu.pickHole(n); $('flyAll').onclick = () => G.menu.pickHole(null);

G.explore = { close, film, label, open, start, get:() => ({ n, k, fly, busy, spot, to }) };
}
