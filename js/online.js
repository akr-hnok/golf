// Games over the internet as the player sees them: the page of a game, friends' shots and scores. The line to the server is in net.js.
{
const tr = G.tr, play = G.play;
const S = G.scene, Go = G.golfer, B = G.book, N = G.net, L = G.league, K = G.link;
const { dist } = G;
const { $, LEVELS, esc, holesOf, many, near, parOf, rel, save, set, store, toast } = G.words;
const { behind, drawMap, phone, setPeg, snap } = G.view;
const { endTour, finished, leaders, live, news, placed } = G.tour;
const { bestYet, card } = G.cards;
const { begin, hudScore, runReel } = G.game;

// ---- Over the internet ---- R.net: { reels: friends' shots, asked: the hole they have been fetched for, at: the hole that is on the screen, code, fill: the computer players take part, sums: what the field here has worked out, ends: when the game closes, ended: it has }
// Everyone plays when it suits them. The server tells how the others did on a hole once this player has finished it, so scores in R.field are never ahead. thru: how far a friend has come
const FRIEND = 100;   // friends sit in R.field with rival 100 and up
const LAST = 'golf-last', tellMe = air => {   // also noted here, for strokes played while the line is down. air: a shot that has just been hit, see hit
  const q = play.R.players[0], m = { scores:q.scores, log:q.log || [], strokes:q.holed ? 0 : q.strokes, ball:q.holed ? null : [+q.ball.x.toFixed(2), +q.ball.z.toFixed(2)], air:air || null }; store.set(LAST, { code:play.R.net.code, id:q.id, ...m }); return N.send({ t:'me', ...m }); };
const later = (a, b) => a.scores.length - b.scores.length || a.strokes - b.strokes || !!a.air - !!b.air;
const friend = (f, p) => Object.assign(f, { name:p.name, on:p.on, scores:p.scores, strokes:p.strokes, thru:p.thru, ball:p.ball && { x:p.ball[0], z:p.ball[1] } });
const listed = a => a.length > 1 ? a.slice(0, -1).join(', ') + tr(' and ') + a.at(-1) : a[0] || '';
const left = () => play.R.net.ended ? [] : play.R.field.filter(f => f.net && f.thru < play.R.n), leftNames = () => { const w = left(); return w.length > 3 ? many(w.length, 'player') : listed(w.map(f => f.name)); };   // friends who have not finished
const until = ends => new Date(ends).toLocaleDateString(G.locale, { weekday:'long', day:'numeric', month:'long' });
const endNet = () => { $('toast').className = ''; play.phase = 'card'; play.R.i++; live.clear(); play.due = []; news(''); play.R.fresh = true; hudScore(); if (play.R.i >= play.R.n) B.finish(play.R); const r = play.R, i = r.i - 1; setTimeout(() => play.R === r && r.field.some(f => !f.net && f.scores[i] == null) && G.field.alone(), 12000); card(play.R.i >= play.R.n ? 'over' : 'next'); };
const netLine = over => {
  const all = B.board(play.R, parOf), me = all.find(e => e.p), top = all.filter(e => e.pos === 1 && !e.out), w = leftNames();
  if (me.out && !play.R.field.some(f => f.scores.length)) return tr('The game is over.'); if (!play.R.field.some(f => f.scores.length)) return over ? tr`You finished at ${rel(me.over)}. Nobody else has played yet` : tr`${rel(me.over)} after ${many(play.R.i, 'hole')}`;
  if (!over) return tr`You are ${placed(me)}` + (me.over > all[0].over ? tr`, ${me.over - all[0].over} behind` : '');
  return w ? tr`You are ${placed(me)}. ${w} still to finish` : top.length > 1 ? tr`${listed(top.map(e => e.name))} share the win` : tr`${top[0].name} wins` + (all[1] && !all[1].out ? tr` by ${all[1].over - top[0].over}|strokes` : '');
};
const netMore = mode => {            // below the board: who is further on, without telling how it went, and how long the game is open
  const R = play.R, on = R.net.ended ? [] : R.field.filter(f => f.net && f.thru > R.i), say = f => `${esc(f.name)} (${f.thru >= R.n ? tr('finished') : many(f.thru, 'hole')})`;
  return (on.length ? `<p class="sums">${tr`Further on: ${listed(on.slice(0, 8).map(say))}`}</p>` : '') + (mode === 'next' ? '' : `<p class="sums">${R.net.ended ? tr('The game is over.') : tr`Open until ${until(R.net.ends)}. Until then others can join with the link.`}</p>`);
};
const stand = g => {                 // how a game stands, for the list. g: as the server tells it
  const me = g.players.find(p => p.id === g.you), n = g.cfg.holes.length, r = { net:1, going:g.closed ? 0 : 1, mode:3, course:g.cfg.course, holes:g.cfg.holes, n, i:n, players:[me], field:[...g.players.filter(p => p !== me).map(p => friend({ rival:FRIEND + p.id, net:true }, p)), ...(g.cfg.fill ? G.RIVALS.map(q => ({ rival:q.i, name:q.name, scores:g.cpu[q.i] || [] })) : [])] };
  const done = me.thru >= n, place = done && G.COURSES[g.cfg.course] && !G.COURSES[g.cfg.course].gone && r.field.some(f => f.scores.length) ? placed(B.board(r, parOf).find(e => e.p)) : '';
  return { place, short:me.thru ? tr`${me.thru} of ${many(n, 'hole')} played` : me.strokes ? tr('Begun') : tr('Not begun'), done:done || g.closed, begun:me.thru || me.strokes, text:[g.closed ? tr('Over') : done ? tr('Finished|game') : me.thru ? tr`${me.thru} of ${many(n, 'hole')} played` : me.strokes ? tr('Begun') : tr('Not begun'), place && (g.closed ? tr`You came ${place}` : tr`You are ${place}`), many(g.players.length, 'player'), g.closed ? '' : tr`Open until ${until(g.ends)}`].filter(Boolean).join('. ') };
};
const redraw = () => { if (!play.R?.net) return; leaders(); if (play.phase === 'watch') return nextGuest(); if (play.phase === 'aim' || play.phase === 'rest') drawMap(); if ($('card').open && play.cardMode) { const y = $('card').scrollTop; if (play.cardMode === 'over') B.finish(play.R); card(play.cardMode); $('card').scrollTop = y; } };
// Watching friends while you wait at the card: first the shots they have hit on this hole, then the rest as they come.
const unseen = () => play.R.net.at == null ? [] : play.R.net.reels.filter(q => q.i === play.R.net.at && !q.seen), playing = () => play.R.field.filter(f => f.net && f.on && f.thru === play.R.i - 1);   // those who are on the hole that this player has just finished
const tvGo = mode => { const b = $('cardTv'), n = play.R.net && mode !== 'look' && play.R.net.at != null ? unseen().length : 0, w = play.R.net && mode !== 'look' && play.R.net.at != null ? playing() : []; b.hidden = !n && !w.length; b.textContent = n ? tr`Watch ${many(n, 'shot')} by ${listed([...new Set(unseen().map(q => play.R.field.find(f => f.rival === q.rival)?.name).filter(Boolean))])}` : tr`Watch ${listed(w.map(f => f.name))} play`; };
const reel = (i, id, k, d) => { const all = play.R.net.reels, rival = FRIEND + id; if (typeof d === 'string' && !all.some(q => q.i === i && q.rival === rival && q.k === k)) { all.push({ rival, i, k, d }); all.sort((a, b) => a.i - b.i || (a.rival < b.rival ? -1 : a.rival > b.rival ? 1 : a.k - b.k)); } };
const fetchReels = async () => {     // the hole is finished: how did the others play it, whenever that was?
  const R = play.R, q = R?.net, i = q?.at; if (!N.saves || i == null || q.asked === i || R.players[0].scores.length <= i) return; q.asked = i;
  try { const all = await N.shots(i); if (play.R !== R || q.at !== i || !Array.isArray(all)) return; for (const [id, k, d] of all) if (id !== R.players[0].id) reel(i, id, k, d); redraw(); } catch { if (q.asked === i) q.asked = null; }
};
play.own = null; let staged = '';        // own: your last shot, put aside while you watch
const watch = () => { if (play.phase !== 'card' || !play.R?.net) return; play.own = { shot:play.shot, mode:play.cardMode }; play.cardMode = null; $('card').close(); staged = ''; play.phase = 'watch'; play.t = 0; nextGuest(); };
const leaveWatch = () => { if (!play.own) return; const { shot:s, mode } = play.own; play.own = null; play.reel = null; play.shot = s; S.path = []; S.focus = null; S.peg.visible = false; play.phase = 'card'; if (mode === 'over') B.finish(play.R); card(mode); };
const nextGuest = () => {
  const q = unseen()[0], f = q && play.R.field.find(e => e.rival === q.rival); $('tvBack').hidden = false;
  if (q) { q.seen = true; const s = f && G.reel.unpack(G.reel.bytes(q.d), play.hole); if (!s) return nextGuest(); s.kit = f.kit; s.name = f.name; staged = ''; play.shot = s; $('tvT').textContent = f.name; $('tvS').textContent = tr('Tap to skip'); runReel(null, true); $('tvN').textContent = tr`${tr(G.CLUBS[s.club].name)}, ${near(dist(s, play.hole.pin))} to the pin`; return; }
  const w = playing(), g = w.find(e => staged.startsWith(e.rival + ':')) || w[0]; if (!g) return leaveWatch();   // everyone is in
  const b = g.ball || { x:0, z:0 }, key = [g.rival + ':', g.strokes, b.x, b.z].join(); if (key === staged) return; staged = key; play.t = 0;
  const me = play.P, h = G.suggest(play.hole, b); play.dir = h.dir; play.club = h.club; play.surf = play.hole.surf(b.x, b.z); play.P = { ...me, ball:b, kit:g.kit, strokes:g.strokes }; Go.dress(g.kit); Go.fresh(g.kit); Go.setClub(play.club); Go.place(b.x, b.z, play.dir, play.hole); setPeg(); S.growTufts(b.x, b.z, play.dir); behind(); snap(); play.P = me;
  S.ball.visible = true; S.aim.visible = S.pline.visible = S.showGrid = false; S.path = []; $('tvT').textContent = g.name; $('tvN').textContent = tr`Shot ${g.strokes + 1}, ${near(dist(b, play.hole.pin))} to the pin`; $('tvS').textContent = tr('You see the shot when it is done');
};
$('cardTv').onclick = watch; $('tvBack').onclick = () => play.R?.film ? G.old.stop() : leaveWatch();
const newFriend = p => friend({ rival:FRIEND + p.id, kit:p.id, net:true }, p);
const netStart = m => { if (play.phase === 'load') G.menu.halt();   // build the round from what the server knows, at the hole where this player is
  const me = m.players.find(p => p.id === m.you), c = m.cfg, name = p => p.name, i = me.scores.length, n = c.holes.length; if (!G.COURSES[c.course] || G.COURSES[c.course].gone || !G.TEES[c.tee]) return quitNet(tr('This game needs a newer version. Reload the page.'));
  const field = m.players.filter(p => p !== me).map(newFriend); if (c.fill) for (const r of G.RIVALS) field.push({ rival:r.i, name:r.name, kit:4 + r.i, scores:m.cpu[r.i] || [] });
  G.field.clear(); play.reel = play.own = null; if ($('card').open) { play.cardMode = null; $('card').close(); }
  play.R = { net:{ code:m.code, fill:c.fill, sums:[], reels:[], at:null, ends:m.ends, ended:m.closed }, id:'n' + m.code, mode:3, won:[], level:c.level, course:c.course, tee:c.tee, holes:c.holes, n, i, seed:m.seed, field, fresh:!me.strokes, players:[{ id:me.id, kit:me.id, name:name(me), cpu:false, scores:me.scores, log:m.log || [], strokes:me.strokes, holed:false, ball:me.ball ? { x:me.ball[0], z:me.ball[1] } : { x:0, z:0 } }] };
  if (i >= n || m.closed) { play.P = null; if (m.closed && i < n) toast(tr('The time is up, and the game is over'), 0, 5000); play.phase = 'menu'; live.clear(); B.finish(play.R); card('over'); } else { play.given = m.air ? { ...m.air, id:play.R.id, i, n:me.strokes } : null; begin(!!me.strokes || !!m.air); }
};
const endHole = () => { if (play.R.mode === 3) return endTour(); play.phase = 'card'; if (play.R.mode) (play.R.won ||= [])[play.R.i] = B.winner(play.R, play.R.i); play.R.i++; const over = play.R.i >= play.R.holes.length || play.R.mode === 1 && B.match(play.R).over; hudScore(); if (over) { play.best = bestYet(); B.finish(play.R); } else { play.R.fresh = true; save(); } card(over ? 'over' : 'next'); };

// ---- Multiplayer: new game, join, and the page of a game ----
const mark0 = code => history.replaceState(history.state, '', location.pathname + location.search + (code ? '#' + N.tag(code) : ''));   // the code in the address: a reload comes back to the game
const say = m => { $('netE').textContent = G.trAny(m) || ''; $('netE').hidden = !m; };
const DAYS = [1, 7, 30];               // how long a game can be open
const cfgNow = () => ({ course:set.course, level:set.level, tee:set.tee, holes:holesOf(set, 'net'), fill:!!set.fill, open:!!set.pub, days:DAYS[set.open] });
const describe = (c, short) => `${G.COURSES[c.course]?.name || tr('Another course')}, ${c.holes.length === 1 ? tr('hole ') + (c.holes[0] + 1) : c.holes.length > 18 ? many(c.holes.length / 18, 'round') : c.holes.length === 18 ? tr('18 holes') : c.holes[0] ? tr('back 9') : tr('front 9')}, ${LEVELS[c.level][0].toLowerCase()}` + (short ? '' : tr`, ${tr(G.TEES[c.tee]?.[1] || '').toLowerCase()} tees`);
const whoIn = () => {                  // who is in the game. Those who show their results have a page to open
  const m = play.room, n = m.cfg.holes.length, id = p => G.friends.now.code === m.code && G.friends.now.who[p.id], e = $('roomWho'), html = m.players.map(p => `<li>${id(p) ? `<button type="button" class="who" data-pal="see" data-who="${esc(id(p))}">${esc(p.name)}</button>` : esc(p.name)}${p.id === m.you ? tr(' (you)') : ''}${p.thru >= n ? tr(', finished') : p.thru ? tr`, ${many(p.thru, 'hole')} played` : p.on && p.id !== m.you ? tr(', here now') : ''}</li>`).join(''); if (e.was !== html) e.innerHTML = e.was = html;
};
const room = m => {
  if (play.page === 'player' && play.room?.code === m.code) return void (play.room = m);   // looking at someone's results. Back leads here again
  if (play.page !== 'room') { play.path = 'net'; G.menu.turnTo('room'); } mark0(m.code); say(''); $('roomCode').textContent = N.nice(m.code); $('roomWhat').textContent = describe(m.cfg) + (m.cfg.fill ? tr('. The computer players take part.') : '.') + ' ' + tr`Open until ${until(m.ends)}.` + (m.cfg.open ? ' ' + tr('Anyone on the server can join.') : '');
  const came = play.room?.code !== m.code || play.room.players.length !== m.players.length; play.room = m; G.pals.room(); if (came) G.friends.look();
  whoIn();
};
const quitNet = why => { N.close(); if (play.R?.net) G.menu.menu(); else mark0(''); if (play.page === 'room') G.menu.swap('multi'); else if (play.page === 'home') G.menu.turnTo('multi'); say(why); };
const named = () => { const n = G.words.myName(); if (!n) { say(tr('Write your name first.')); $('meN').focus(); } return n; };
const enter = async (get, month) => { const n = named(); if (!n) return; say(''); G.audio.start(); $('start').disabled = true; try { const c = await get(n); G.friends.play(true); if (month) { mark0(''); G.menu.openMonth(c, G.menu.swap); } else N.open(c); } catch (e) { say(e.message); } $('start').disabled = false; };
const sendSums = () => { for (const q of play.R.net.sums) if (!q.sent) q.sent = N.send({ t:'cpu', i:q.i, rival:q.rival, score:q.score }); };   // each once. The server does not tell what it has before the hole is finished here
let off = false;                    // the line is down, and the player knows
N.heard = m => {
  if (off) { off = false; toast(tr('Connected again')); G.start.ask(true); }   // the server restarts when there is a new version
  if (m.t === 'all') { const me = m.players.find(p => p.id === m.you), b = play.brought; play.brought = null; if (!play.R && !m.closed && b?.code === m.code && b.scores.length > me.scores.length) { Object.assign(me, { scores:b.scores, strokes:0, ball:null }); m.log = b.log; m.air = null; netStart(m); return tellMe(); }   // the server had not heard the last score before the update
    if (!play.R && !m.closed) { const l = store.get(LAST); if (l?.code === m.code && l.id === me.id && later(l, { ...me, air:m.air }) > 0) { Object.assign(me, { scores:l.scores, strokes:l.strokes, ball:l.ball }); m.log = l.log; m.air = l.air; netStart(m); return void tellMe(l.air); } }   // strokes the server has not heard of
    if (!play.R && !m.closed && !me.scores.length && !me.strokes && !m.air) return room(m);   // not begun: the game's page, until the player tees off
    const mine = play.R?.net?.code === m.code && play.R.players[0], at = mine && (mine.holed ? 0 : mine.strokes); if (!mine || m.closed && !play.R.net.ended || me.scores.length > mine.scores.length || me.scores.length === mine.scores.length && me.strokes > at) return netStart(m);
    play.R.net.ends = m.ends; play.R.net.ended = m.closed; play.R.field = play.R.field.filter(f => !f.net || m.players.some(p => FRIEND + p.id === f.rival)); for (const p of m.players) if (p !== me) { const f = play.R.field.find(q => q.rival === FRIEND + p.id); if (f) friend(f, p); else play.R.field.unshift(newFriend(p)); }   // friends can join at any time
    for (const f of play.R.field) if (!f.net) (m.cpu[f.rival] || []).forEach((s, i) => { if (s != null) f.scores[i] = s; });
    if (mine.scores.length > me.scores.length || at > me.strokes) tellMe(); sendSums(); leaders(); redraw(); if (me.scores.length > play.R.net.at) fetchReels(); }
  if (m.t === 'p' && !play.R && play.page === 'room' && play.room) return room({ ...play.room, players:play.room.players.map(p => p.id === m.p.id ? m.p : p) });
  if (!play.R?.net) return;
  if (m.t === 'p') { const f = play.R.field.find(q => q.rival === FRIEND + m.p.id); if (!f) return; const k = f.scores.length; if (m.p.scores.length > k) finished(f, m.p.scores.length - 1, () => friend(f, m.p)); else friend(f, m.p); redraw(); }
  if (m.t === 'shot' && play.R.net.reels.length < 1500) { reel(m.i, m.id, m.k, m.d); redraw(); }
  if (m.t === 'cpu') { const f = play.R.field.find(q => q.rival === m.rival); if (f) f.scores[m.i] = m.score; if (play.phase === 'card' || play.phase === 'watch') redraw(); }
};
N.lost = () => { if (off) return; off = true; for (const q of play.R?.net?.sums || []) q.sent = false; if (play.R?.net) toast(tr('Connection lost. You can keep playing'), 1, 4000); else say(tr('Connection lost. Trying again.')); };
N.ended = why => { off = false; K.sync(); quitNet(why === 'key' ? tr('One of the linked devices was removed. Go back in from the list.') : why === 'locked' ? tr('This server has a password.') : why === 'gone' ? tr('That game is no longer there.') : tr('The game was opened in another window or on another device.')); };
$('netMine').onclick = e => { if (G.menu.shared(e)) return; const c = e.target.closest('button')?.dataset.code; if (c) { G.audio.start(); N.open(c); } }; $('roomGo').onclick = () => { if (play.room?.code !== N.code) return; G.audio.start(); netStart(play.room); }; $('roomLeave').onclick = () => { N.close('leave'); mark0(''); G.menu.swap('multi'); };
// The link to a game or a monthly tour. told: says that it is copied. On a phone the phone's own list of ways to send it comes up instead
const told = b => { b.textContent = tr('Copied'); setTimeout(() => b.textContent = tr('Copy link'), 1500); };
const share = async (b, code, say = told) => { const url = location.href.split('#')[0] + '#' + N.tag(code); try { if (navigator.share && phone.matches) await navigator.share({ title:'Blekinge Golf', url }); else { await navigator.clipboard.writeText(url); say(b); } } catch (e) { if (e.name !== 'AbortError') prompt(tr('Copy this link'), url); } }; $('roomCopy').onclick = () => share($('roomCopy'), N.code); $('monthCopy').onclick = () => share($('monthCopy'), play.monthOn);
const link = N.asked;   // an invitation in the address, or a reload in the middle of a game
const invited = c => { if (G.friends.is(c)) { G.start.splash.end(); mark0(''); return void G.pals.open(c); } if (K.is(c)) { G.start.splash.end(); mark0(''); if (!K.on()) { $('devI').value = K.nice(c); play.devSay = tr('Link this device to the one that showed you the code? Your rounds on both are put together, and nothing is lost.'); } else play.devSay = tr('This device is already linked.'); if (play.page !== 'devices') G.menu.turnTo('devices'); else G.menu.draw(); return; } if (L.is(c)) { G.start.splash.end(); if (L.has(c)) return G.menu.openMonth(c); $('netCode').value = L.nice(c); if (play.page !== 'join') G.menu.turnTo('join'); return; } if (c.length !== 8 || c === N.code) return; G.start.splash.end(); if (N.mine().some(g => g.code === c)) N.open(c); else { $('netCode').value = N.nice(c); if (play.page !== 'join') G.menu.turnTo('join'); } };
addEventListener('hashchange', e => { const q = N.cut(new URL(e.newURL).hash); if (!N.can || !q.code && !q.at || play.phase !== 'menu' || play.R) return; if (q.at !== N.at) return G.servers.invited(q); if (!q.code) return; if (N.on) invited(q.code); else if (N.locked || N.old) G.servers.locked(q.code); });   // from the event: the first page has already cleared the address

G.online = { cfgNow, describe, endHole, endNet, enter, invited, leaveWatch, link, listed, mark0, named, netLine, netMore, nextGuest, until, say, sendSums, share, stand, tellMe, whoIn, tvGo };
}
