// A real round as it is saved: what the scorecard says, and where the balls lay. Knows nothing about the screen. Used by the page, by the film and by the tests.
// round: { name, date, course: its name, tee: white to orange, sky: 0 to 4 as in the game, holes: one for each hole of the course, { score, putts, pens, pin, shots } }
// score: strokes with penalties, or null for a hole that was not played. pin: [x, y]. shots: { club, to: [x, y], pen: 1 if it cost a penalty, drop: [x, y] where the next one was played from then, or same: 1 if that was the same place again }
// The last shot has no to, as it ends in the hole. All places are in the course's own metres, east and north, so they hold whatever tee is chosen.
{
const W = G.round = {}, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), spot = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
// What can be chosen, and the club of the game that hits it. The game has one putter, one chip and one splash for each distance, and that choice is made for the player
W.CLUBS = { Driver:'Driver', '3 wood':'3 wood', '5 wood':'5 wood', '7 wood':'5 wood', Hybrid:'3 iron', '2 iron':'3 iron', '3 iron':'3 iron', '4 iron':'4 iron', '5 iron':'5 iron', '6 iron':'6 iron', '7 iron':'7 iron', '8 iron':'8 iron', '9 iron':'9 iron', 'Pitching wedge':'Pitching wedge', 'Gap wedge':'Gap wedge', 'Sand wedge':'Sand wedge', 'Lob wedge':'Lob wedge', Chip:'Chip', Putter:'Putter' };
W.course = r => G.LIST.findIndex(c => c.name === r.course) + 1;                     // its place in G.COURSES, 0 if it is not there
W.tee = r => Math.max(0, G.TEES.findIndex(t => t[0] === r.tee));
W.blank = course => ({ name:'', date:'', course, tee:'yellow', sky:0, holes:G.LIST.find(c => c.name === course).holes.map(() => ({ score:null, putts:null, pens:0, pin:null, shots:[] })) });
W.count = q => q.score ? Math.max(1, q.score - (q.pens || 0)) : 0;                  // how many shots there are to place
W.fit = q => { const n = W.count(q); q.shots.length = Math.min(q.shots.length, n); const l = q.shots[n - 1]; if (l) { for (const w of ['to', 'pen', 'drop', 'same']) delete l[w]; } return q; };   // after the score has changed: no more shots than it says, and the last one in the hole
W.from = (q, k, tee) => { for (let i = k - 1; i >= 0; i--) { const s = q.shots[i], p = s?.pen ? s.drop : s?.to; if (p) return p; if (!s?.pen) return null; } return tee; };   // where shot k is played from.
W.placed = q => { const n = W.count(q); let k = 0; while (k < n - 1 && spot(q.shots[k]?.to)) k++; return k; };   // the balls that lie on the map, of the W.count - 1 that should
W.marked = q => q.shots.filter(s => s?.pen).length;                                 // penalties on the map. The card must say as many, or the numbers in the film don't add up
W.left = q => {                      // what is left to do before a hole can be filmed, in words. '' if it is ready
  const n = W.count(q), k = W.placed(q), m = W.marked(q), p = q.pens || 0, lost = q.shots.findIndex(s => s?.pen && !s.drop && !s.same); if (!n) return 'no score'; if (k < n - 1) return `${k} of ${n - 1} balls are placed`; if (lost >= 0) return `where was the ball dropped after shot ${lost + 1}?`;
  if (m !== p) return `the card says ${p} penalt${p === 1 ? 'y' : 'ies'}, but ${m} ${m === 1 ? 'is' : 'are'} marked on the map`; return q.shots.length === n && q.shots.every(s => W.CLUBS[s?.club]) ? '' : 'open it on the map to choose clubs';
};
W.done = q => !W.left(q);
W.wrong = r => {                     // what is wrong with a file, in words. '' if it can be used
  if (!r || typeof r !== 'object' || !Array.isArray(r.holes)) return 'This is not a saved round'; const i = W.course(r); if (!i) return `There is no course called ${r.course}. Choose one of ${G.LIST.map(c => c.name).join(', ')}`;
  if (!G.TEES.some(t => t[0] === r.tee)) return `There is no ${r.tee} tee`; if (r.holes.length !== G.LIST[i - 1].holes.length) return `${r.course} has ${G.LIST[i - 1].holes.length} holes, not ${r.holes.length}`;
  for (const [k, q] of r.holes.entries()) { const no = w => `Hole ${k + 1}: ${w}`; if (!q || !Array.isArray(q.shots)) return no('no shots'); if (q.score != null && !(Number.isInteger(q.score) && q.score > 0 && q.score < 31)) return no('the score must be 1 to 30'); if (!Number.isInteger(q.pens || 0) || q.pens < 0 || q.score && q.pens >= q.score) return no('more penalties than strokes');
    if (q.pin && !spot(q.pin)) return no('the flag has no place'); for (const [j, s] of q.shots.entries()) if (!s || !W.CLUBS[s.club] || s.to && !spot(s.to) || s.drop && !spot(s.drop)) return no(`shot ${j + 1} can't be read`); }
  return '';
};
W.guess = (h, q, k, a) => {          // the likely club for shot k from a, until the player says otherwise
  const n = W.count(q); if (q.putts != null && k >= n - q.putts && G.dist(a, h.pin) < 30 || h.surf(a.x, a.z) === 'green') return 'Putter'; const c = G.suggest(h, a).club; return c.putter ? 'Putter' : c.chip ? 'Chip' : c.splash ? 'Sand wedge' : c.name;
};
W.near = near;
}
