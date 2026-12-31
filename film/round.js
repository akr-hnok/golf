// A real round as it is saved: what the scorecard says, and where the balls lay. Knows nothing about the screen. Used by the page, by the film and by the tests.
// round: { name, date, course: its name, tee: white to orange, sky: 0 to 4 as in the game, holes: one for each hole of the course, { score, putts, pens, pin, shots } }
// score: strokes with penalties, or null for a hole that was not played. pin: [x, y]. shots: { club, to: [x, y], pen: 1 if it cost a penalty, drop: [x, y] where the next one was played from then, or same: 1 if that was the same place again, shape: one of W.SHAPES if it was chosen, guess: 1 if the place is only suggested, auto: 1 or 2 if the club is }
// The last shot has no to, as it ends in the hole. All places are in the course's own metres, east and north, so they hold whatever tee is chosen.
{
const W = G.round = {}, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), spot = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
// What can be chosen, and the club of the game that hits it. The game has one putter, one chip and one splash for each distance, and that choice is made for the player
W.CLUBS = { Driver:'Driver', '3 wood':'3 wood', '5 wood':'5 wood', '7 wood':'5 wood', Hybrid:'3 iron', '2 iron':'3 iron', '3 iron':'3 iron', '4 iron':'4 iron', '5 iron':'5 iron', '6 iron':'6 iron', '7 iron':'7 iron', '8 iron':'8 iron', '9 iron':'9 iron', 'Pitching wedge':'Pitching wedge', 'Gap wedge':'Gap wedge', 'Sand wedge':'Sand wedge', 'Lob wedge':'Lob wedge', Chip:'Chip', Putter:'Putter' };
// How the ball flew, if the player says so. Without it the shot is as simple as the trees allow. curve and height as in G.launch, err: a bad strike, as in the game, thin: hit on the top. The first that gets there and stays out of the trees is used
const each = (l, f) => l.map(f), side = s => each([.6, .4, .8, 1], c => ({ curve:s * c })), lift = height => each([0, .35, -.35, .8, -.8], curve => ({ curve, height })), wild = s => each([[1, 1], [1, .7], [.7, .7]], ([c, e]) => ({ curve:s * c, err:s * e }));
W.SHAPES = { Draw:side(-1), Fade:side(1), Low:lift(-1), High:lift(1), Hook:wild(-1), Slice:wild(1), Topped:[{ thin:1 }] }; W.MISSED = ['Hook', 'Slice', 'Topped'];
W.course = r => G.LIST.findIndex(c => c.name === r.course) + 1;                     // its place in G.COURSES, 0 if it is not there
W.tee = r => Math.max(0, G.TEES.findIndex(t => t[0] === r.tee));
W.blank = course => ({ name:'', date:'', course, tee:'yellow', sky:0, holes:G.LIST.find(c => c.name === course).holes.map(() => ({ score:null, putts:null, pens:0, pin:null, shots:[] })) });
W.count = q => q.score ? Math.max(1, q.score - (q.pens || 0)) : 0;                  // how many shots there are to place
W.fit = q => { const n = W.count(q); q.shots.length = Math.min(q.shots.length, n); const l = q.shots[n - 1]; if (l) { for (const w of ['to', 'pen', 'drop', 'same', 'guess']) delete l[w]; } return q; };   // after the score has changed: no more shots than it says, and the last one in the hole
W.from = (q, k, tee) => { for (let i = k - 1; i >= 0; i--) { const s = q.shots[i], p = s?.pen ? s.drop : s?.to; if (p) return p; if (!s?.pen) return null; } return tee; };   // where shot k is played from.
W.placed = q => { const n = W.count(q); let k = 0; while (k < n - 1 && spot(q.shots[k]?.to)) k++; return k; };   // the balls that lie on the map, of the W.count - 1 that should
W.marked = q => q.shots.filter(s => s?.pen).length;                                 // penalties on the map. The card must say as many, or the numbers in the film don't add up
W.left = q => {                      // what is left to do before a hole can be filmed, in words. '' if it is ready
  const n = W.count(q), k = W.placed(q), m = W.marked(q), p = q.pens || 0, lost = q.shots.findIndex(s => s?.pen && !s.drop && !s.same); if (!n) return 'no score'; if (k < n - 1) return `${k} of ${n - 1} balls are placed`; if (lost >= 0) return `where was the ball dropped after shot ${lost + 1}?`;
  if (m !== p) return `the card says ${p} penalt${p === 1 ? 'y' : 'ies'}, but ${m} ${m === 1 ? 'is' : 'are'} marked on the map`; const g = q.shots.filter(s => s.guess).length; if (g) return `${g} suggested ball${g === 1 ? '' : 's'} to check on the map`; return q.shots.length === n && q.shots.every(s => W.CLUBS[s?.club]) ? '' : 'open it on the map to choose clubs';
};
W.done = q => !W.left(q);
W.wrong = r => {                     // what is wrong with a file, in words. '' if it can be used
  if (!r || typeof r !== 'object' || !Array.isArray(r.holes)) return 'This is not a saved round'; const i = W.course(r); if (!i) return `There is no course called ${r.course}. Choose one of ${G.LIST.map(c => c.name).join(', ')}`;
  if (!G.TEES.some(t => t[0] === r.tee)) return `There is no ${r.tee} tee`; if (r.holes.length !== G.LIST[i - 1].holes.length) return `${r.course} has ${G.LIST[i - 1].holes.length} holes, not ${r.holes.length}`;
  for (const [k, q] of r.holes.entries()) { const no = w => `Hole ${k + 1}: ${w}`; if (!q || !Array.isArray(q.shots)) return no('no shots'); if (q.score != null && !(Number.isInteger(q.score) && q.score > 0 && q.score < 31)) return no('the score must be 1 to 30'); if (!Number.isInteger(q.pens || 0) || q.pens < 0 || q.score && q.pens >= q.score) return no('more penalties than strokes');
    if (q.pin && !spot(q.pin)) return no('the flag has no place'); for (const [j, s] of q.shots.entries()) if (!s || !W.CLUBS[s.club] || s.shape && !W.SHAPES[s.shape] || s.to && !spot(s.to) || s.drop && !spot(s.drop)) return no(`shot ${j + 1} can't be read`); }
  return '';
};
W.guess = (h, q, k, a) => {          // the likely club for shot k from a, until the player says otherwise
  const n = W.count(q); if (q.putts != null && k >= n - q.putts && G.dist(a, h.pin) < 30 || h.surf(a.x, a.z) === 'green') return 'Putter'; const c = G.suggest(h, a).club; return c.putter ? 'Putter' : c.chip ? 'Chip' : c.splash ? 'Sand wedge' : c.name;
};
W.fits = (h, q, k, a, b) => {         // the same for a ball that was suggested at first: a shorter club if it only went to b, as that was the plan
  const c = W.guess(h, q, k, a); if (c === 'Putter' || !b) return c; const f = h.surf(a.x, a.z), d = G.dist(a, b), full = G.dist(a, G.suggest(h, a).to); if (d > full * .75) return c; const s = G.chipClub(h, a, b, f) || G.splashClub(h, a, b, f) || G.pickClub(d, f); return s.chip ? 'Chip' : s.splash ? 'Sand wedge' : s.name;
};
W.sure = q => { for (const s of q.shots) delete s.guess; };

// ---- Suggested balls ---- where the balls may have lain, from what the card says. Full shots along the hole, spare strokes just off the green, the last one before the putts on it
const bad = (h, p, sand) => h.edge(p.x, p.z, 6) || h.oob(p.x, p.z) || h.surf(p.x, p.z) === 'water' || sand && (h.surf(p.x, p.z) === 'bunker' || h.trees.some(t => Math.hypot(t.x - p.x, t.z - p.z) < 1.5));
const around = (h, a, first, ok) => { const u = Math.atan2(a.x - h.pin.x, a.z - h.pin.z); for (let i = 0; i < 24; i++) { const t = u + first + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .26, p = ok(d => ({ x:h.pin.x + Math.sin(t) * d, z:h.pin.z + Math.cos(t) * d })); if (p) return p; } return null; };   // tries the side of the flag that a is on, and then further and further round it
const onto = (h, a, d) => { for (d = Math.min(d, G.dist(a, h.pin) * .5); d > .4; d *= .7) { const p = around(h, a, .4, at => h.ownD(at(d).x, at(d).z) < -.8 && at(d)); if (p) return p; } return { x:h.pin.x, z:h.pin.z + .4 }; };   // on the green, d from the flag if there is room
const miss = (h, a, out) => { const e = Math.max(1.5, Math.min(out, h.ownD(a.x, a.z) * .5)), look = sand => around(h, a, .2, at => { for (let d = 1; d < 80; d++) { const p = at(d), o = h.ownD(p.x, p.z); if (o > e + 8) return null; if (o >= e && !bad(h, p, sand)) return p; } }); return look(true) || look(false) || onto(h, a, 8); };   // out metres outside the green
const ahead = (h, a, f) => {         // where a full shot ends, f of the usual length. null: it reaches the green
  const s = h.surf(a.x, a.z), c = G.pickClub(999, s), far = Math.max(40, c.carry * G.liePower(c, s) * f), D = G.dist(a, h.pin), L = h.line(); if (D <= far + 4) return null; let best = null, m = 0;
  for (let k = 1; k < L.length; k++) for (let t = 0; t < 1; t += .04) { const p = { x:G.lerp(L[k - 1][0], L[k][0], t), z:G.lerp(L[k - 1][1], L[k][1], t) }, d = G.dist(a, p); if (d > far || d < 25) continue; const v = D - G.dist(p, h.pin) + (h.surf(p.x, p.z) === 'fairway' ? 25 : 0); if (v > m && h.ownD(p.x, p.z) > 3 && !bad(h, p, true)) { m = v; best = p; } }
  if (!best) { const u = G.heading(a, h.pin); for (const g of [1, .85, .7, .5, .3]) for (const v of [0, .15, -.15, .3, -.3, .5, -.5]) { const p = { x:a.x + Math.sin(u + v) * far * g, z:a.z - Math.cos(u + v) * far * g }; if (h.ownD(p.x, p.z) > 3 && !bad(h, p)) return p; } }   // the hole has no fairway ahead
  return best || { x:G.lerp(a.x, h.pin.x, far / D), z:G.lerp(a.z, h.pin.z, far / D) };
};
const steps = (h, a, f, most) => { let n = 1; for (let p = a; n <= most && (p = ahead(h, p, f)); n++); return n; };   // how many shots it is to the green, or most + 1 if it is more
const next = (h, a, left, putts) => { // the ball after a shot from a. left: shots to the green with this one, putts: those after that
  const D = G.dist(a, h.pin); if (h.ownD(a.x, a.z) < 0) { const d = Math.min(D * .5, G.clamp(D * .12, .4, 1.2) * Math.max(1, left + putts - 1)), k = d / Math.max(D, .01); return { x:G.lerp(h.pin.x, a.x, k), z:G.lerp(h.pin.z, a.z, k) }; }
  if (left <= 1) return onto(h, a, putts > 2 ? 11 : putts > 1 ? 6 : 2.5); let f = .92, n = steps(h, a, f, left); for (const g of [1.1, 1.3, 1.6, 2, 3]) if (n > left) n = steps(h, a, f = g, left); if (f < 1) for (const g of [.8, .68, .56, .44]) if (n < left - 2) n = steps(h, a, f = g, left); return ahead(h, a, f) || miss(h, a, left > 2 ? 14 : 5);
};
W.suggest = (h, q, par) => {         // places the balls that the player has not placed. The others are never moved
  const n = W.count(q), putts = q.putts ?? G.clamp(n - par + 2, 0, 2), A = Math.max(1, n - putts), own = s => s?.to && !s.guess, at = p => { const [x, z] = h.loc(...p); return { x, z }; }; let stop = false;
  for (let k = 0; k < n - 1; k++) {
    const s = q.shots[k] ||= {}, b4 = q.shots[k - 1], w = !stop && !(b4?.pen && !b4.drop && !b4.same) && W.from(q, k, h.world(0, 0)); if (!w) { stop = true; if (s.guess) { delete s.to; delete s.guess; } continue; } if (own(s)) continue;
    const a = at(w), m = q.shots.findIndex((e, i) => i > k && i < n - 1 && own(e)); let p = next(h, a, A - k, n - Math.max(A, k + 1)); if (m > 0) { const b = at(q.shots[m].to); if (G.dist(p, h.pin) < G.dist(b, h.pin)) { const t = 1 / (m - k + 1); p = { x:G.lerp(a.x, b.x, t), z:G.lerp(a.z, b.z, t) }; } }   // not past a ball that the player has placed after it
    s.to = h.world(p.x, p.z).map(v => Math.round(v * 100) / 100); s.guess = 1;
  }
};
W.near = near;
}
