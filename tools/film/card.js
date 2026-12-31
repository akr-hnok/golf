// What the page needs to know about a hole beside round.js: how the score, the penalties and the balls follow each other, and how long a film may take. No part of a film depends on it, so a change here leaves the films as they are.
{
const W = G.round;
W.none = () => ({ score:null, putts:null, pens:0, pin:null, shots:[] });            // a hole that was not played
W.open = (q, par) => { if (!q.score) Object.assign(q, { score:par, putts:null, pens:0, fresh:1 }); return q; };   // fresh: par is only suggested. The hole is not saved before the player has done something with it
W.kept = r => ({ ...r, holes:r.holes.map(q => q.fresh ? W.none() : q) });             // the round without them
W.putts = (q, par) => q.putts ?? G.clamp(W.count(q) - par + 2, 0, Math.min(2, W.count(q)));   // as in W.suggest, until the player says so
// The score is what the player says. A penalty is one of those strokes, so there is one ball less for each that is marked. A suggested ball goes first, from the end
W.least = q => 2 * (q.pens || 0) + 1;                                               // the lowest score: each penalty, the shot that cost it, and one that goes in
W.even = q => {
  for (let i = 0; i < 3 && q.pens !== W.marked(q) || !i; i++) { q.pens = W.marked(q); if (!q.score) break; q.score = Math.max(q.score, W.least(q)); if (q.putts != null) q.putts = G.clamp(q.putts, 0, W.count(q)); while (q.shots.length > W.count(q)) { const k = q.shots.findLastIndex(s => s?.guess); if (k < 0) break; q.shots.splice(k, 1); } W.fit(q); } return q;
};
// times: { '1280x720-30-1': { ms, shots } }, what earlier films took. Answers with milliseconds, or 0 if nothing has been filmed. For other choices it is a rough guess from the nearest one: most of the time goes to what every picture needs, however large it is, so 4K is far from as slow as its pixels say
const work = k => { const [s, fps, fine] = k.split('-'), [w, h] = s.split('x'); return (8 + w * h / 1e6) * fps * (3 + fine * fine); };
W.about = (times, kind, shots) => { const l = Object.entries(times || {}).filter(([, t]) => t.shots > 0), own = l.find(([k]) => k === kind); if (own) return own[1].ms / own[1].shots * shots; const far = k => Math.abs(Math.log(work(k) / work(kind))), [k, t] = l.sort((a, b) => far(a[0]) - far(b[0]))[0] || []; return t ? t.ms / t.shots * shots * work(kind) / work(k) : 0; };
}
