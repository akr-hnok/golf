// Films one hole inside the real game, picture by picture, on a clock of its own: however long a picture takes to draw, the film runs evenly. tools/film.js loads the game's page, puts this in it, and calls Film.hole.
// Nothing is in slow motion, unlike the replays of the game. Uses the replay of js/game.js for the swing and the ball, puts the cameras where cameras.js says, and draws the words on top by itself.
{
const play = G.play, S = G.scene, Go = G.golfer, { clamp, smooth } = G, V = G.view, K = G.cameras, plain = G.reel.cuts, SEEN = .45, OPEN = 6.4, F = window.Film = {};   // SEEN: seconds to fade in and out. OPEN: seconds from high above down to the player
const MARKS = d => ['Albatross', 'Eagle', 'Birdie', 'Par', 'Bogey', 'Double bogey', 'Triple bogey'][d + 3] || (d < 0 ? 'Better than an albatross' : `${d} over par`), rel = n => n ? (n > 0 ? '+' : '−') + Math.abs(n) : 'E', near = m => m < 20 ? m.toFixed(1) + ' m' : Math.round(m) + ' m';
const until = async f => { while (!f()) await new Promise(r => setTimeout(r, 20)); };
let C, X, o, frames, sounds, words, fade, sent;   // o: what Film.hole was asked. words: what is drawn over the picture now

// ---- Words over the picture ---- in points, as if it were 1080 high
const GREEN = '#0d3a29', TILE = '#fbfaf4', INK = '#14201a', SOFT = '#cfe0d2', YELLOW = '#ffd23e', RED = '#c4122f', font = (w, s, f = 'Barlow Condensed') => X.font = `${w} ${s}px '${f}',sans-serif`;
const box = (x, y, w, h, c) => { X.fillStyle = c; X.beginPath(); X.roundRect(x, y, w, h, 4); X.fill(); }, text = (t, x, y, c, at = 'left') => { X.fillStyle = c; X.textAlign = at; X.textBaseline = 'alphabetic'; X.fillText(t, x, y); };
const plaque = (x, bottom, tile, one, two) => { font(700, 56); const a = Math.max(84, X.measureText(tile).width + 36); font(700, 44); const w1 = X.measureText(one).width; font(500, 27, 'Barlow'); const w = a + Math.max(w1, X.measureText(two).width) + 56, y = bottom - 104; X.shadowColor = '#0006'; X.shadowBlur = 18; box(x, y, w, 104, GREEN); X.shadowBlur = 0; box(x + 10, y + 10, a, 84, TILE); font(700, 56); text(tile, x + 10 + a / 2, y + 72, INK, 'center'); font(700, 44); text(one, x + a + 30, y + 50, '#fff'); font(500, 27, 'Barlow'); text(two, x + a + 30, y + 86, SOFT); };
const DRAW = {
  title:(w, W) => { plaque(64, 1016, w.tile, w.one, w.two); font(700, 104); X.shadowColor = '#000a'; X.shadowBlur = 24; text(w.head, 64, 160, '#fff'); font(600, 44); if (w.sub) text(w.sub, 66, 220, '#fff'); X.shadowBlur = 0; }, plaque:w => plaque(64, 1016, w.tile, w.one, w.two),
  card:(w, W) => { X.fillStyle = '#051a1299'; X.fillRect(0, 0, W, 1080); const l = w.rows, two = l.length > 9, parts = two ? [l.slice(0, 9), l.slice(9)] : [l], cell = Math.max(Math.min(104, (W - 420) / 11), 710 / (parts[0].length + 1)), wide = 190 + cell * (parts[0].length + 1), x = (W - wide) / 2, top = two ? 170 : 330; font(700, 68); text(w.head, x, top - 24, '#fff'); font(600, 36); text(w.sub, x + wide, top - 24, SOFT, 'right');
    parts.forEach((p, k) => { const y = top + k * 330; box(x, y, wide, 306, TILE); box(x, y, wide, 74, GREEN); font(600, 34); for (const [t, d, c] of [['Hole', 50, '#fff'], ['Par', 124, INK], ['Score', 214, INK], ['Putts', 284, INK]]) text(t, x + 22, y + d, c); p.forEach((q, i) => { const m = x + 190 + cell * (i + .5), d = q.score - q.par; font(600, 38); text(q.n, m, y + 50, '#fff', 'center'); text(q.par, m, y + 124, INK, 'center'); text(q.putts ?? '', m, y + 284, INK, 'center'); font(700, 50); text(q.score, m, y + 217, d < 0 ? RED : INK, 'center'); X.strokeStyle = d < 0 ? RED : INK; X.lineWidth = 3; for (let e = 0; e < Math.min(2, Math.abs(d)); e++) { const r = 33 - e * 7; X.beginPath(); if (d < 0) X.arc(m, y + 200, r, 0, 7); else X.rect(m - r, y + 200 - r, r * 2, r * 2); X.stroke(); } });
      const m = x + 190 + cell * (p.length + .5), s = f => p.reduce((a, q) => a + (q[f] || 0), 0); font(700, 38); text(two ? k ? 'In' : 'Out' : 'Total', m, y + 50, YELLOW, 'center'); text(s('par'), m, y + 124, INK, 'center'); text(s('score'), m, y + 214, INK, 'center'); if (p.some(q => q.putts != null)) text(s('putts'), m, y + 284, INK, 'center'); }); font(700, 64); text(w.total, x, top + parts.length * 330 + 54, YELLOW); },
};
const over = () => {
  const k = o.high / 1080, W = o.wide / k; X.save(); X.scale(k, k); if (o.sofar) { const t = o.sofar; font(600, 34); const w = X.measureText(t).width + 36; X.shadowColor = '#0006'; X.shadowBlur = 14; box(W - 64 - w, 48, w, 54, GREEN); X.shadowBlur = 0; text(t, W - 64 - w / 2, 87, '#fff', 'center'); }
  if (words) { X.globalAlpha = clamp((frames / o.fps - words.at) / SEEN) * clamp(((words.end ?? 1e9) - frames / o.fps) / SEEN); DRAW[words.kind](words, W); X.globalAlpha = 1; } X.restore(); if (fade > 0) { X.fillStyle = `rgba(0,0,0,${fade})`; X.fillRect(0, 0, o.wide, o.high); }
};
const say = (kind, w, sec) => { const at = frames / o.fps; words = w && { kind, ...w, at, end:sec && at + sec }; };

// ---- One picture ---- drawn larger than the film, made smaller for smooth edges, and sent to the tool
const PARTS = 4, post = d => Promise.all(Array.from({ length:PARTS }, async (_, i) => { const n = d.length / PARTS, a = await fetch('/film/frame', { method:'POST', headers:{ 'x-film':o.key, 'x-part':i }, body:new Blob([d.subarray(i * n, (i + 1) * n)]) }), r = await a.json(); if (!a.ok) throw new Error(r.error); }));   // a Blob goes to the tool many times quicker than the bytes themselves
let kept = 0; const tidy = n => { if ((kept += n) > 3e8) { kept = 0; self.gc?.(); } };   // but the browser keeps them until it clears its memory, and stops at 2 GB. It can only let go of one whose answer has been read
const frame = async () => { S.render(1 / o.fps, play.breeze); X.imageSmoothingEnabled = true; X.imageSmoothingQuality = 'high'; X.drawImage(S.r.domElement, 0, 0, o.wide, o.high); over(); const d = X.getImageData(0, 0, o.wide, o.high).data; await sent; tidy(d.length); sent = post(d); sent.catch(() => {}); frames++; };
const point = (p, l) => { const c = Math.cos(l.pitch); S.cam.position.set(p.x, p.y, p.z); S.cam.lookAt(p.x + Math.sin(l.yaw) * c, p.y + Math.sin(l.pitch), p.z - Math.cos(l.yaw) * c); };
const lens = (v = 46 * Math.PI / 180) => { const f = v * 180 / Math.PI; if (Math.abs(S.cam.fov - f) > 1e-4) { S.cam.fov = f; S.cam.updateProjectionMatrix(); } };   // how close the camera sees
const run = async (sec, f) => { const n = Math.round(sec * o.fps); for (let i = 0; i < n; i++) { f?.(i / Math.max(1, n - 1)); await frame(); } };

F.info = () => { const g = S.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; };
// q: { key, wide, high, fps, fine, course, tee, i, hole: as in round.js, title, sub, sofar, cards: the rows of the card, or null if this is not the last hole }
F.hole = async q => {
  o = q; frames = 0; sounds = []; words = null; fade = 1; sent = null; const dt = 1 / o.fps, seed = G.rng(o.i * 131 + 17); Math.random = seed;   // no chance: the same round gives the same film
  C = document.createElement('canvas'); C.width = o.wide; C.height = o.high; X = C.getContext('2d', { alpha:false }); await Promise.all(["600 40px 'Barlow Condensed'", "700 40px 'Barlow Condensed'", "500 40px Barlow"].map(f => document.fonts.load(f, 'Aå−1')));
  const c = G.COURSES[o.course], make = c.make; c.make = (...a) => { const h = make(...a), work = h.work; h.work = (function* () { yield* work; G.shots.pin(h, o.hole.pin); })(); return h; };   // the flag where it was
  G.debug.manual = true; G.audio.play = (n, v = 1) => sounds.push([frames / o.fps, n, v]); let there = false, over1 = false; G.old.ready = () => { there = true; }; G.old.next = () => { over1 = true; };
  play.R = { film:true, mode:0, won:[], level:1, course:o.course, tee:o.tee, holes:[o.i], n:1, i:0, seed:3 + o.i, players:[{ id:0, kit:0, name:'', cpu:false, scores:[], log:[], strokes:0, holed:false, ball:{ x:0, z:0 } }] }; G.game.begin(true); await until(() => there || play.phase === 'menu'); if (!there) throw new Error('The course could not be loaded'); c.make = make;
  S.quality = 2; S.scale = o.high / innerHeight * o.fine; S.resize(); if (S.r.domElement.width < o.wide * o.fine - 2) throw new Error(`The browser can't draw pictures that large. Try --fine ${Math.max(1, o.fine - 1)}`);
  let eye = null, tee = true; G.reel.rate = () => 1; G.reel.cuts = (s, g) => K.cuts(s, g, tee, plain); play.wind = { x:0, z:0 }; play.breeze = { x:1.6, z:.9 }; const h = play.hole, shots = G.shots.hole(h, o.hole), n = shots.length, score = o.hole.score, step = () => { G.game.update(dt); V.film(dt); const r = play.reel, c = r?.cuts[r.k]; lens(c?.at?.(r.q).fov); if (c?.at) return point(c.p, c.at(r.q)); if (!c?.behind) return; const b = c.behind; eye ||= { ...b.look }; if (r.q > 0) { const l = K.follow(b.p, b.look, S.ball.position), k = 1 - Math.exp(-dt * 7); eye.yaw += (l.yaw - eye.yaw) * k; eye.pitch += (l.pitch - eye.pitch) * k; } point(b.p, eye); }, hd = { tile:String(o.i + 1), one:`Par ${h.par}`, two:`${h.length ? Math.round(h.length) + ' m' : ''}${h.index ? `, index ${h.index}` : ''}` };
  for (const [k, s] of shots.entries()) {
    const last = k === n - 1, P = play.P; P.ball = { x:s.x, z:s.z }; P.strokes = k; play.surf = s.surf; play.dir = s.dir; tee = !k; play.club = G.CLUBS[s.club]; Go.fresh(0); const swing = { ...s, kit:0, name:'', cpu:false, from:s.left, strokes:k, look:{ ...Go.look, re:last && s.holed ? [{ kind:'yes', at:.6 + (s.f.length / 3 - 1) / 60, amt:score <= h.par ? 1 : .4 }] : [] }, ev:[...s.ev] };
    play.shot = G.reel.time(swing); over1 = false; G.game.runReel(null, true); const r = play.reel, a = r.cuts[0].a = -swing.ts; r.q = a; if (swing.peg) S.setBall(swing.f[0], swing.f[1], swing.f[2]); const lie = k && s.surf !== 'green' ? `, from the ${G.SURF[s.surf].label.toLowerCase()}` : '';
    if (!k) {                        // all of the hole from high above the player, and down behind the player
      const f = K.open(h, r.cuts[0].behind || K.behind(h, swing)); S.lift = 0; say(o.title ? 'title' : 'plaque', { ...hd, head:o.title, sub:o.sub }, OPEN - .9); play.still = true; let t = 0; await run(OPEN, u => { step(); Go.pose('idle', 0, 0, t += dt); S.setBall(swing.f[0], swing.f[1], swing.f[2]); const c = f(u); point(c.p, c.look); fade = 1 - smooth(0, .6, t); }); play.still = false; fade = 0;
    }
    say('plaque', { tile:String(k + 1 + o.hole.shots.slice(0, k).filter(e => e.pen).length), one:s.name, two:`${s.after ? 'After a penalty. ' : ''}${near(s.left)} to the pin${lie}` });
    play.still = true; await run(s.small ? .7 : 1, u => { step(); Go.pose('idle', 0, 0, u); S.setBall(swing.f[0], swing.f[1], swing.f[2]); }); play.still = false; let air = play.club.putter, done = false;
    while (true) { step(); if (over1) break; if (!air && r.q > -.14) { air = true; G.audio.play('whoosh', play.club.chip ? .15 : clamp(s.power + .2)); } if (last && !done && r.q > swing.end + .25) { done = true; say('plaque', { tile:String(score), one:score === 1 ? 'Hole in one' : MARKS(score - h.par), two:`Hole ${o.i + 1}, par ${h.par}` }); } await frame(); }
  }
  lens();
  // a last look at the green, and the card if this was the last hole
  play.phase = 'menu'; play.page = 'home'; play.t = 0; S.ball.visible = false; S.path = []; S.focus = null; const look = async (sec, out) => { const m = play.t; await run(sec, () => { play.t += dt; V.film(dt); fade = out ? smooth(sec - .7, sec - .05, play.t - m) : 0; }); };
  if (o.cards) { o.sofar = ''; say('card', { rows:o.cards.rows, head:o.cards.head, sub:o.cards.sub, total:o.cards.total }); await look(9, true); } else await look(2.6, true); await sent; return { frames, sounds, off:shots.map(s => s.off) };
};

// ---- The sound ---- made afterwards. The game's own sounds are played to a context that writes them down instead, on a clock that is moved from one sound to the next
F.sound = async sec => {
  const rate = 48000, off = new OfflineAudioContext(2, Math.round(sec * rate), rate), wait = window.setTimeout.bind(window), every = window.setInterval.bind(window), timers = []; let T = 0, breathe = null;
  Object.defineProperties(off, { currentTime:{ get:() => T }, state:{ get:() => 'running' }, resume:{ value:async () => {} } }); const src = off.createBufferSource.bind(off); off.createBufferSource = () => { const s = src(), go = s.start.bind(s); s.start = (w = 0, ...r) => go(Math.max(w, T), ...r); return s; };
  self.AudioContext = function () { return off; }; window.setInterval = (f, ms) => ms === 250 ? (breathe = f, 0) : every(f, ms); window.setTimeout = (f, ms, ...r) => ms === 1500 ? (timers.push({ at:1.5, f }), 0) : wait(f, ms, ...r);
  G.audio.play = F.play; G.audio.start(); const t0 = performance.now(); while (!G.audio.ready()) { if (performance.now() - t0 > 60000) throw new Error('The sounds could not be loaded'); await new Promise(f => wait(f, 30)); }
  window.setTimeout = (f, ms = 0) => { timers.push({ at:T + ms / 1000, f }); return 0; }; AudioNode.prototype.disconnect = () => {};   // everything is set up before a second of it has been played, so nothing may be taken away
  for (const [at, n, v] of sounds) timers.push({ at, f:() => F.play(n, v) }); for (let t = 0; t < sec; t += .25) timers.push({ at:t, f:() => breathe?.() }); while (timers.length) { let i = 0; for (let k = 1; k < timers.length; k++) if (timers[k].at < timers[i].at) i = k; const [e] = timers.splice(i, 1); if (e.at >= sec) continue; T = Math.max(T, e.at); e.f(); }
  const b = await off.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), out = new Float32Array(L.length * 2), edge = .5 * rate; for (let i = 0; i < L.length; i++) { const k = Math.min(1, i / edge, (L.length - 1 - i) / edge); out[i * 2] = L[i] * k; out[i * 2 + 1] = R[i] * k; }
  const a = await fetch('/film/sound', { method:'POST', headers:{ 'x-film':o.key }, body:out }); if (!a.ok) throw new Error((await a.json()).error);
};
F.play = G.audio.play;
}
