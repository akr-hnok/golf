// A hole that is marked shot by shot while it is played, and where the phone is. No part of a film depends on it, so a change here leaves the films as they are.
// Such a hole has live: 1. Until the ball is in the hole, its score is one more than what has been hit. So a shot is always missing, and no generator, also an older one that knows nothing of live, takes it for a hole that is ready.
{
const W = G.round, L = G.live = {}, last = q => q.shots.at(-1);
L.begin = q => { Object.assign(q, { putts:null, pens:0, shots:[], fresh:1, live:1 }); return L.even(q); };
L.even = q => { if (!q.live) return W.even(q); q.pens = W.marked(q); q.score = q.shots.length + 1 + q.pens; return q; };   // after every change, of any hole
L.wants = q => { const s = last(q); return !s ? '' : !s.to ? 'to' : s.pen && !s.drop && !s.same ? 'drop' : ''; };   // what is not known about the last shot: where it ended, or where the ball was dropped
L.spot = q => ({ k:q.shots.length - 1, what:last(q).to && last(q).pen ? 'drop' : 'to' });   // the place that the next shot is hit from. It is the same as where the last one ended, so it is only asked for once
L.add = (q, club, shape) => { q.shots.push({ club, ...(shape ? { shape } : {}) }); return L.even(q); };
L.holed = q => { const s = last(q); for (const w of ['to', 'pen', 'drop', 'same', 'guess']) delete s[w]; delete q.live; q.pens = W.marked(q); q.score = q.shots.length + q.pens; return q; };   // the last shot went in
L.putts = (h, q, par, n) => { delete q.live; q.putts = n; q.pens = W.marked(q); q.score = q.shots.length + n + q.pens; W.suggest(h, q, par); for (const s of q.shots) s.club ||= 'Putter'; q.shots.push({ club:'Putter' }); return W.sure(q), q; };   // the ball lies on the green, and n putts were left. Where the ones between lay is worked out

// A hole that was ready, and had a stroke too few or too many
L.again = q => { q.live = 1; q.putts = null; return L.even(q); };                   // the last shot did not go in after all: it is asked where it ended
L.insert = (q, k, s) => { q.shots.splice(k, 0, s); if (!q.live) q.score++; return L.even(q); };   // a shot that was forgotten, before shot k. s ends somewhere on the way, and shot k goes on from there
L.drop = (q, k) => { q.shots.splice(k, 1); if (!q.live) { if (k === q.shots.length) L.holed(q); q.pens = W.marked(q); q.score = q.shots.length + q.pens; } return L.even(q); };   // shot k was never hit. The one after it starts where it did. If it was the last one, the one before it went in

// ---- The phone ---- the middle of each course, north and east, as its file in js says. All places on a course are metres from there, worked out as in tools/course.py
L.MIDDLE = { nicklastorp:[56.2245, 15.5464], trummenas:[56.1608, 15.7375], carlskrona:[56.1591, 15.4502], solvesborg:[56.0424, 14.6049], ronneby:[56.1861, 15.2895], karlshamngamla:[56.2124, 14.7621], karlshamnnya:[56.2064, 14.7658], olofstrom:[56.2097, 14.604], more:[56.4494, 16.0935], araslovnorra:[56.0651, 14.0932], araslovsodra:[56.059, 14.0934] };
const wide = a => 111320 * Math.cos(a * Math.PI / 180), mid = course => L.MIDDLE[G.LIST.find(c => c.name === course).file];
L.place = (course, lat, lon) => { const [a, o] = mid(course); return [(lon - o) * wide(a), (lat - a) * 111250]; }; L.earth = (course, [x, y]) => { const [a, o] = mid(course); return [a + y / 111250, o + x / wide(a)]; };
const SURE = 8, WAIT = 8000, geo = globalThis.navigator?.geolocation; let watch = null, news = () => {}, me = null; L.can = !!geo;
const got = p => { me = { lat:p.coords.latitude, lon:p.coords.longitude, acc:p.coords.accuracy, at:Date.now() }; news(); }, how = { enableHighAccuracy:true, maximumAge:0, timeout:9000 };
L.me = () => me && Date.now() - me.at < 60000 ? me : null; L.follow = (on, f) => { if (!geo || on === (watch != null)) return; if (on) { news = f; watch = geo.watchPosition(got, () => {}, how); } else { geo.clearWatch(watch); watch = null; me = null; } };
L.find = async () => {               // where the phone is now. One that lies still may not say so again, and then the last it said counts. A position that is not sure gets some seconds to become better
  const t0 = Date.now(), first = await new Promise((ok, no) => geo.getCurrentPosition(p => { got(p); ok(me); }, e => e.code !== 1 && L.me() ? ok(me) : no(new Error(e.code === 1 ? 'The page may not see where you are. Allow it in the settings of the browser, or tap on the map.' : 'The GPS gives no answer. Tap on the map instead.')), how)); let best = first;
  while (best.acc > SURE && Date.now() - t0 < WAIT) { await new Promise(f => setTimeout(f, 300)); if (me && me.acc < best.acc) best = me; } return best;
};
}
