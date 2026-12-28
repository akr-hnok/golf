// Old games: a list of the online games that are over, or that the player has got somewhere in, and a film of how they were played. The server keeps the shots (server/shots.js) and says which ones the player may see (server/archive.js).
{
const tr = G.tr, play = G.play, N = G.net, F = G.friends, S = G.scene;
const { $, esc, near, rel, toast } = G.words, { day } = G.stats, { describe, listed, say, stand, until } = G.online, { draw, menu, seg, turnTo } = G.menu, { dist } = G;
let list = null, failed = '', turn = 0, game = null, who = 0, film = null;   // list: what the server said. game: the one that is chosen, and in has which players there are shots of on each hole. who: 0 for all, or one more than a player's place in the list. film: what is running

const key = () => ({ id:F.id(), token:F.token() }), known = g => G.COURSES[g.cfg?.course] && !G.COURSES[g.cfg.course].gone && Array.isArray(g.players);
const total = g => { const me = g.players.find(p => p.id === g.you); return me && me.scores.reduce((a, s, i) => a + s - (G.COURSES[g.cfg.course].holes[g.cfg.holes[i]]?.par || 0), 0); };
const row = (g, k) => `<li><div><strong>${esc(describe(g.cfg, 1))}</strong><span>${g.you == null ? '' : [rel(total(g)), stand(g).place].filter(Boolean).join(', ') + '. '}${esc(listed(g.players.slice(0, 3).map(p => p.name)))}${g.players.length > 3 ? tr` and ${g.players.length - 3} more` : ''}. ${g.closed ? day(g.ends) : tr`Open until ${until(g.ends)}`}</span></div><button type="button" data-k="${k}">${tr('Watch')}</button></li>`;
const page = () => {                 // a part of the player's own results
  const a = list, text = !N.on || !F.on() ? '' : failed ? G.trAny(failed) : !a ? tr('Loading...') : a.all.length ? tr('Press Watch to see the card, and how it was played. Games are kept for a year.') : ''; $('olN').textContent = text; $('olN').hidden = !text;
  const part = (h, l) => l.length ? `<h3>${h}</h3><ul>${l.map(g => row(g, a.all.indexOf(g))).join('')}</ul>` : ''; $('olL').innerHTML = !N.on || !a ? '' : part(tr('Still being played'), a.mine.filter(g => !g.closed)) + part(tr('Games you have played'), a.mine.filter(g => g.closed)) + part(tr('Open games that are over'), a.open);
};
const others = last => {             // the results that are not of a game in the list. A result has no code, so it is known by its course, holes and strokes
  const left = [...list?.mine || []]; return last.filter(r => { const k = r.m ? -1 : left.findIndex(g => { const me = g.players.find(p => p.id === g.you); return me && g.cfg.course === r.c && me.scores.length === r.h.length && me.scores.reduce((a, s) => a + s, 0) === r.t; }); if (k < 0) return true; left.splice(k, 1); return false; });
};
const load = async () => {
  const k = ++turn; failed = ''; if (!F.on()) list = { mine:[], open:[], all:[] }; else try { const a = await N.post('api/old', key()); if (k !== turn) return; const mine = (a.mine || []).filter(known), open = (a.open || []).filter(known); list = { mine, open, all:[...mine, ...open] }; } catch (e) { if (k !== turn) return; list = null; failed = e.message; }
  if (play.page === 'player' && play.phase === 'menu') draw();
};
const choose = async g => {
  game = g; who = 0; turnTo('oldgame'); if (g.has) return; try { const a = await N.post('api/old/shots', { ...key(), code:g.code }); g.has = Object.fromEntries(Object.entries(a.has || {}).filter(([i, ids]) => g.cfg.holes[i] != null && Array.isArray(ids))); } catch (e) { say(e.message); return; } if (game === g && play.page === 'oldgame' && play.phase === 'menu') draw();
};
const wanted = i => { const ids = game.has?.[i] || [], p = game.players[who - 1]; return p ? ids.includes(p.id) : ids.length > 0; }, holes = () => game.cfg.holes.map((_, i) => i).filter(wanted);
const gamePage = () => {             // the card, and what there is to see
  const g = game; if (!g) return; const c = g.cfg, par = i => G.COURSES[c.course].holes[c.holes[i]]?.par || 0, over = p => p.scores.reduce((a, s, i) => a + s - par(i), 0), all = [...g.players].sort((a, b) => b.scores.length - a.scores.length || over(a) - over(b)), has = holes();
  $('ogN').textContent = [describe(c, 1), (g.closed || g.you == null) && day(g.ends), g.you != null && stand(g).text].filter(Boolean).join('. ') + '.'; $('ogB').innerHTML = G.cards.sheet({ course:c.course, tee:c.tee, holes:c.holes, mode:0, level:c.level, players:all }, all);
  $('ogW').hidden = !has.length && !who; seg('ogWho', [tr('Everyone'), ...g.players.map(p => esc(p.name))], who, i => { who = i; draw(); }); $('ogH').innerHTML = has.length ? `<h3>${tr('Watch')}</h3><div class="holesB">${c.holes.map((h, i) => `<button type="button" data-i="${i}"${has.includes(i) ? '' : ' disabled'}>${h + 1}</button>`).join('')}</div>` : '';
  $('ogS').textContent = !g.has ? tr('Loading...') : !Object.keys(g.has).length ? tr('No shots were saved from this game.') : !has.length ? tr('There are no shots by this player.') : tr('Press a hole. When it is over, the next one follows.');
};

// ---- The film ---- R.film: a round that nobody plays, with the pins and the wind of the game (see seed in game.js). game.js loads its hole and then calls ready
const fetchHole = i => N.post('api/old/shots', { ...key(), code:film.g.code, i }).then(a => Array.isArray(a.shots) ? a.shots : []);
const start = i => {
  const g = game, c = g.cfg; G.audio.start(); film = { g, who:who ? g.players[who - 1].id : null, left:holes().filter(k => k > i), i, at:-1, list:[], got:null }; play.R = { film:true, mode:0, won:[], level:c.level, course:c.course, tee:c.tee, holes:c.holes, n:c.holes.length, i, players:[{ id:0, kit:0, name:'', cpu:false, scores:[], log:[], strokes:0, holed:false, ball:{ x:0, z:0 } }] }; film.R = play.R; hole(i);
};
const hole = i => { film.i = i; film.list = []; film.at = -1; pause(false); film.got = fetchHole(i).catch(e => { failed = e.message; return null; }); play.R.i = i; play.R.seed = film.g.seed + 977 * Math.floor(i / 18); G.game.begin(true); };
const inOrder = (shots, pin) => {    // as they would have played it together: everyone from the tee, and then whoever is furthest away
  const far = q => q.k ? dist(q.s, pin) : Infinity, by = new Map(); for (const s of shots) { if (!by.has(s.id)) by.set(s.id, []); by.get(s.id).push(s); } const left = [...by.values()].map(a => a.sort((p, q) => p.k - q.k)), out = []; while (left.some(a => a.length)) { out.push(left.filter(a => a.length).reduce((a, b) => far(b[0]) > far(a[0]) ? b : a).shift()); } return out;
};
const moved = (s, h) => {            // the ball did not lie there, or did not go in there, as the hole is now
  const [x, y, z] = s.f, e = s.f.slice(-3); return ![[0, 0], [.05, 0], [-.05, 0], [0, .05], [0, -.05]].some(([a, b]) => h.surf(x + a, z + b) === s.surf) || Math.abs(y - h.hAt(x, z)) > .3 || s.holed && Math.hypot(e[0] - h.pin.x, e[2] - h.pin.z) > .5;
};
const ready = async () => {          // the hole is on the screen
  const f = film, R = play.R; $('tvBack').hidden = false; $('tvBack').textContent = tr('Stop watching'); $('tvC').hidden = false; $('tvT').textContent = tr`Hole ${play.hole.n + 1}`; $('tvN').textContent = tr('Loading...'); $('tvS').textContent = ''; const all = await f.got; if (film !== f || play.R !== R || play.phase !== 'watch') return; if (!all) { stop(); return say(failed); }
  const shots = all.filter(([id]) => f.who == null || id === f.who).map(([id, k, d]) => ({ id, k, p:f.g.players.find(p => p.id === id), s:typeof d === 'string' && G.reel.unpack(G.reel.bytes(d), play.hole) })).filter(q => q.p && q.s && Number.isInteger(q.k)); f.list = inOrder(shots, play.hole.pin); f.changed = f.list.some(q => moved(q.s, play.hole)); if (f.changed) toast(tr('This hole has been changed since the game was played, so the ball may not follow the ground.'), 1, 6000); f.at = -1; next();
};
const show = k => {
  const q = film.list[film.at = k], s = q.s, h = play.hole, c = G.CLUBS[s.club], last = film.list.filter(e => e.id === q.id).at(-1) === q, t = q.p.scores[film.i]; play.shot = { ...s, ev:[...s.ev], kit:q.id, name:q.p.name }; play.P.strokes = q.k;
  G.game.runReel(null, true); $('tvT').textContent = q.p.name; $('tvN').textContent = tr`Shot ${q.k + 1}, ${tr(c.name)}, ${near(dist(s, h.pin))} to the pin`; $('tvS').textContent = [tr`Hole ${h.n + 1}, par ${h.par}`, last && s.holed && t ? tr`Finished in ${t}` : ''].filter(Boolean).join('. '); $('tvPrev').disabled = !k;
};
const next = () => { pause(false); if (film.at + 1 < film.list.length) return show(film.at + 1); const i = film.left.shift(); if (i == null) return stop(); hole(i); };
const prev = () => { pause(false); if (film.at > 0) show(film.at - 1); };
const pause = on => { play.still = on; $('tvStop').textContent = on ? tr('Go on') : tr('Pause'); $('tvStop').setAttribute('aria-pressed', on); };
const stop = () => { const g = film?.g; film = null; pause(false); $('tvC').hidden = true; $('tvBack').textContent = tr('Back to the card'); play.reel = play.shot = null; S.path = []; S.focus = null; menu(); if (g) for (const p of ['multi', 'player', 'oldgame']) turnTo(p); };   // the way there, so that Back leads to the list and on
$('tvPrev').onclick = prev; $('tvNext').onclick = next; $('tvStop').onclick = () => pause(!play.still);


$('olL').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k != null && list?.all[k]) choose(list.all[k]); };
$('ogH').onclick = e => { const i = e.target.closest('button')?.dataset.i; if (i != null) start(+i); };
G.old = { load, others, gamePage, next, page, ready, stop };
}
