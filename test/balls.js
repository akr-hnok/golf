// node test/balls.js [part of 2]: the balls that the film's page suggests, see W.suggest in tools/film/round.js. On every hole, for good and bad scores: all are there, none in water or outside, the right number of them on the green, and those that the player has placed stay.
const fs = require('fs'), path = require('path'), assert = require('assert'), G = require('./parts/game.js')('replay'); new Function('G', fs.readFileSync(path.join(__dirname, '../tools/film/round.js'), 'utf8'))(G); const W = G.round, part = +process.argv[2] || 0; let n = 0, took = 0, slow = 0, turn = 0;
for (let c = 1; c < G.COURSES.length; c++) for (const [i, { par }] of G.LIST[c - 1].holes.entries()) {
  if (part && i % 2 !== part - 1) continue; const h = G.COURSES[c].make(i, 3, 1), pin = h.world(h.pin.x, h.pin.z), at = p => { const [x, z] = h.loc(...p); return { x, z }; }, again = turn++ % 7;
  for (const [j, [score, putts]] of [[par - 1, null], [par, 2], [par + 1, null], [par + 1, 3], [par + 2, 2], [par + 4, 1], [par, 0]].entries()) {
    const q = { score, putts, pens:0, pin, shots:[] }, say = `course ${c}, hole ${i + 1}, ${score} with ${putts ?? 'unknown'} putts`, A = score - (putts ?? G.clamp(score - par + 2, 0, 2)), t = performance.now(); W.suggest(h, q, par); const ms = performance.now() - t; took += ms; slow = Math.max(slow, ms); n++;
    q.shots[score - 1] ||= {}; q.shots.forEach((s, k) => { s.club = W.fits(h, q, k, at(W.from(q, k, h.world(0, 0))), s.to && at(s.to)); assert(W.CLUBS[s.club], say); }); assert.equal(W.placed(q), score - 1, say); assert.match(W.left(q), /suggested/, say);
    q.shots.slice(0, -1).forEach((s, k) => { const p = at(s.to); assert(!h.oob(p.x, p.z) && h.surf(p.x, p.z) !== 'water', `${say}: ball ${k + 1} is in ${h.surf(p.x, p.z)}`); assert.equal(h.ownD(p.x, p.z) < 0, k >= A - 1, `${say}: ball ${k + 1} and the green`); });
    if (j === again && score > 3) {
      const was = JSON.stringify(q), s = q.shots[1]; W.suggest(h, q, par); assert.equal(JSON.stringify(q), was, say + ' changes by itself'); delete s.guess; const own = [...s.to]; q.pin = h.world(h.pin.x + .5, h.pin.z); W.suggest(h, q, par); assert.deepEqual(s.to, own, say + ' moves a ball that the player has placed');
      s.pen = 1; W.suggest(h, q, par); assert(!q.shots[2].to, say + ' guesses on before it knows where the ball was dropped'); s.same = 1; W.suggest(h, q, par); assert(q.shots[2].to, say); delete s.pen; delete s.same; W.suggest(h, q, par);
    } W.sure(q); assert.equal(W.left(q), '', say);
  }
}
console.log(`${n} cards, ${(took / n).toFixed(1)} ms each and at most ${slow.toFixed(0)}\nballs ok`);
