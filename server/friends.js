// Players: who they are on this server, what they have done (records.js), whom they know, and invitations to online games. No accounts: a player is a random id with a key, made the first time it is needed, and linked devices share it like a place in a game (see js/link.js).
// Two become friends by asking someone from a game they both are in, or with a link that one of them sends. Friends see each other's name and record and whether the game is open, and can invite.
// show: 1 when others on the server may see the player's record too, 0 when not. Without a choice they may if the server has a password (shown), as only invited people get in then.
// Whoever has the game open is in the list of who is here, for those who may see them, and can be invited by them. blocks: ids of players who can't invite this one, ask to be friends or see where they are.
// file: { people:[{ id, hash: of the key, name, as: the same with a number after it when someone else had it first, at, show, rec: see records.js, friends:[ids], link:{ code, end } or null, calls:[{ from, code, at, no }], push:[{ e, k, a }] }] }. calls: invitations. no: turned down. push: the browsers that want a notification of an invitation, see push.js
// A game's player gets two more things: pal, the id of who plays there (a member of a tour gets it too, and off: up to which month a record that was deleted should not come back, or 1 in a game), and asks:{ id of who asks: 0, 1 when the answer was no, and 2 more when the one who asked has taken it back }. They go when the game does, and are never sent to anyone as they are.
const fs = require('fs'), crypto = require('crypto'), records = require('./records.js');
const HOUR = 3600e3, DAY = 24 * HOUR, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', KEY = /^[\w-]{24}$/, LINK = /^F[A-Z0-9]{8}$/, OPEN = 40e3, HERE = 50, STRANGE = 5, BLOCKS = 200, BELLS = 5, WEEK = 7 * DAY;   // OPEN: heard from this lately means that the game is open. HERE: the most players and games in the list. STRANGE: the most invitations at once from players who are not friends. BELLS: the most browsers of one player that get notifications
const hash = s => crypto.createHash('sha256').update(s).digest('base64url'), letters = n => [...crypto.randomBytes(n)].map(b => LETTERS[b & 31]).join(''), str = v => typeof v === 'string' ? v : '';
class No extends Error { constructor(status, m) { super(m); this.status = status; } }

module.exports = ({ file, max, cleanName, games, tours, shown = false, same, noted, gone = () => {}, older = () => [], push = null, now = Date.now }) => {   // games: code -> the online games. tours: from tours.js. noted(game or tour): it has changed and should be saved. gone(game, player): the one who played there has deleted their record. older(): games that are gone from games but can still be watched, see archive.js. push: from push.js, when this server sends notifications
  const all = new Map(), seen = new Map(), busy = new Set(), links = new Map(), makers = new WeakMap(); let dirty = false, saved = 0;   // seen: id -> when we last heard from them, only in memory. busy: ids of those with a round on the screen. links: code -> person. makers: person -> the address they came from, never saved
  try { for (const p of JSON.parse(fs.readFileSync(file, 'utf8')).people) { all.set(p.id, p); if (p.link) links.set(p.link.code, p); } } catch (e) { if (e.code !== 'ENOENT') { console.error('Skipped the friends', e.message); try { fs.copyFileSync(file, file + '.bad'); } catch {} } }
  // Two players can have the same name. The second one is shown as "Anna 2"
  const called = (p, name) => { const used = new Set(); for (const q of all.values()) if (q !== p && q.as) used.add(q.as.toLowerCase()); p.name = name; let n = name, k = 2; while (used.has(n.toLowerCase())) n = name + ' ' + k++; p.as = n; dirty = true; };
  for (const p of all.values()) if (!p.as) called(p, p.name);
  const write = end => { if (!dirty || !end && Date.now() - saved < 10000) return; try { fs.writeFileSync(file + '.tmp', JSON.stringify({ people:[...all.values()] }), { mode:0o600 }); fs.renameSync(file + '.tmp', file); dirty = false; saved = Date.now(); } catch (e) { console.error('Could not save', e.message); } };
  const unlink = p => { if (p.link) links.delete(p.link.code); p.link = null; };
  const part = (p, q) => { for (const [a, b] of [[p, q], [q, p]]) { a.friends = a.friends.filter(id => id !== b.id); a.calls = a.calls.filter(c => c.from !== b.id); } dirty = true; };
  const drop = p => { for (const id of [...p.friends]) if (all.has(id)) part(p, all.get(id)); unlink(p); all.delete(p.id); seen.delete(p.id); busy.delete(p.id); for (const q of all.values()) { if (q.rec) delete q.rec.vs[p.id]; if (q.blocks) q.blocks = q.blocks.filter(id => id !== p.id); q.calls = q.calls.filter(c => c.from !== p.id); } dirty = true; };
  // p takes q away. Nothing from before may bring them together again: p's link stops, and so does everything p has asked, whoever it was, as a place in a game can be used by someone else later. What q has asked p gets a no
  const remove = (p, q) => { part(p, q); unlink(p); for (const g of games.values()) for (const r of g.players) { const a = r.asks; if (!a) continue; if (a[p.id] < 2) { a[p.id] += 2; noted(g); } if (r.pal === p.id && a[q.id] === 0) { a[q.id] = 1; noted(g); } } };
  const idle = () => { let o = null; for (const p of all.values()) if (!p.friends.length && now() - p.at > (p.rec ? 90 : 1) * DAY && (!o || p.at < o.at)) o = p; if (o) drop(o); return !!o; };   // when it gets full: whoever has no friends and has been away the longest makes room, but not lately if there is a record
  const free = (p, q, gone) => { if (shuts(p, q)) throw new No(409, 'You have blocked that player. Unblock them first.'); if (shuts(q, p)) throw new No(404, gone); };   // the one who is blocked is not told why
  const join = (p, q, gone) => { if (p === q) throw new No(409, 'That is your own link.'); free(p, q, gone); if (p.friends.includes(q.id)) return; if (p.friends.length >= max.pals || q.friends.length >= max.pals) throw new No(409, `There can be ${max.pals} friends at most.`); p.friends.push(q.id); q.friends.push(p.id); dirty = true; };
  const who = b => { const p = all.get(str(b?.id)); return p && KEY.test(str(b.token)) && same(p.hash, hash(b.token)) ? p : null; };

  const seatsOf = b => (Array.isArray(b?.seats) ? b.seats.slice(0, 20) : []).map(s => { const g = games.get(str(s?.code)); return g && { g, q:g.players.find(q => same(q.token, s.token)) }; }).filter(s => s?.q);   // the places in games that the caller has the keys to
  const monthly = b => (Array.isArray(b?.tours) ? b.tours.slice(0, 20) : []).map(s => { const g = tours.all.get(str(s?.code)); return g && { g, q:g.members.find(q => same(q.token, s.token)) }; }).filter(s => s?.q);

  // ---- Records ----
  const closed = () => tours.monthOf(now() - 3 * DAY), ended = g => now() >= g.ends;   // a month is closed when nothing more can come in, see late in tours.js
  // What isn't in p's record yet. Whoever was in a game that all have finished sees it at once. Others have to wait until nobody can join it any more
  const waiting = (p, by) => { const has = new Set(p.rec?.done), out = []; for (const g of games.values()) { const q = g.players.find(q => q.pal === p.id && !q.off); if (q && !has.has(g.code) && (ended(g) || by && q.scores.length && g.players.every(r => r.scores.length === g.cfg.holes.length) && g.players.some(r => r.pal === by.id))) out.push(r => records.game(r, g, q)); } return out; };
  const months = p => { const has = new Set(p.rec?.done), out = []; for (const g of tours.all.values()) { const q = g.members.find(q => q.pal === p.id); if (q) for (const m of Object.keys(g.months)) if (m < closed() && !(q.off >= m) && !has.has(records.keyOf(g, m))) out.push(r => records.tour(r, g, q, m)); } return out; };
  const settle = () => { for (const p of all.values()) { const more = [...waiting(p), ...months(p)]; if (more.length) { p.rec ||= records.blank(); for (const f of more) f(p.rec); if (!p.rec.g && !p.rec.t) { p.rec = { ...records.blank(), done:p.rec.done }; } dirty = true; } if (p.rec) { const keep = p.rec.done.filter(k => { const [c, m] = k.split('/'); return m ? tours.all.get(c)?.months[m] : games.has(c); }); if (keep.length !== p.rec.done.length) { p.rec.done = keep; dirty = true; } } } };
  const open = f => f.show === undefined ? shown : !!f.show, shuts = (f, p) => !!f.blocks?.includes(p.id), sees = (p, f) => p === f || p.friends.includes(f.id) || open(f) && !shuts(f, p);
  const record = (p, f) => { const r = structuredClone(f.rec || records.blank()); for (const g of [...waiting(f, p), ...months(f)]) g(r); return { id:f.id, name:f.as, mine:p === f, friend:p.friends.includes(f.id), games:r.g, won:r.w, tours:r.t, toursWon:r.tw, courses:r.c, last:r.last, vs:p !== f && r.vs[p.id] ? [r.vs[p.id][1], r.vs[p.id][0], r.vs[p.id][2]] : null }; };   // vs: as the one who asks sees it: won, lost, level

  const alive = (p, c) => { const g = games.get(c.code); return g && now() < g.ends && all.has(c.from) && !p.blocks?.includes(c.from) && g.players.some(q => q.pal === c.from) ? g : null; };   // an invitation counts while the one who sent it is still in a game that is open
  // A notification to every browser where p has turned them on. One that no longer wants them is forgotten
  const ring = (p, o, topic, end, to = p.push || []) => { if (push) for (const s of to) push.send(s, o, topic, Math.min(3 * DAY, end - now()) / 1000).then(ok => { if (!ok && p.push?.some(q => q.e === s.e)) { p.push = p.push.filter(q => q.e !== s.e); dirty = true; } }); };
  // What a player gets to see. here: how it stands with each player of the game on the screen: 1 a friend, 2 asked, 3 has asked
  const here = f => now() - (seen.get(f.id) || 0) < OPEN;
  // Who has the game open now, friends first, and the games that anyone can join. Only for someone with a place here, as a player who is blocked could otherwise look without saying who they are
  const lobby = (p, seats) => ({
    players:[...seen.keys()].map(id => all.get(id)).filter(f => f && f !== p && here(f) && sees(p, f) && !p.blocks?.includes(f.id)).map(f => ({ id:f.id, name:f.as, friend:p.friends.includes(f.id), busy:busy.has(f.id) })).sort((a, b) => b.friend - a.friend || a.busy - b.busy || a.name.localeCompare(b.name, 'sv')).slice(0, HERE),
    games:[...games.values()].filter(g => g.cfg.open && now() < g.ends).map(g => ({ g, in:seats.some(s => s.g === g) })).filter(q => q.in || q.g.players.length < max.players && !q.g.players.some(r => p.blocks?.includes(r.pal) || shuts(all.get(r.pal) || {}, p))).sort((a, b) => b.g.ends - b.g.cfg.days * DAY - a.g.ends + a.g.cfg.days * DAY).slice(0, HERE).map(({ g, in:mine }) => ({ code:g.code, cfg:g.cfg, by:g.players[0].name, n:g.players.length, ends:g.ends, in:mine }))
  });
  const view = (p, seats, code, places = []) => {
    const o = { me:null, friends:[], calls:[], asks:[], here:{}, who:{} }, now0 = now(), mine = seats.find(s => s.g.code === code);
    if (p) for (const { g, q } of seats) if (q.pal !== p.id) { q.pal = p.id; noted(g); }
    if (p) for (const { g, q } of places) if (q.pal !== p.id) { q.pal = p.id; noted(g); }
    const asking = new Set(); for (const { q } of seats) for (const [id, no] of Object.entries(q.asks || {})) { const f = all.get(id); if (f && no === 0 && !asking.has(id) && !p?.blocks?.includes(id) && !p?.friends.includes(id)) { asking.add(id); o.asks.push({ id, name:f.as }); } }
    if (mine) for (const r of mine.g.players) if (r !== mine.q) { if (p?.friends.includes(r.pal)) o.here[r.id] = 1; else if (mine.q.asks?.[r.pal] === 0) o.here[r.id] = 3; else if (p && [0, 1, 3].includes(r.asks?.[p.id])) o.here[r.id] = 2; }
    if (mine && p) for (const r of mine.g.players) { const f = r !== mine.q && all.get(r.pal); if (f && sees(p, f)) o.who[r.id] = f.id; }
    if (!p) return o; if (now0 - p.at > HOUR) { p.at = now0; dirty = true; } seen.set(p.id, now0);
    const were = p.calls.length; p.calls = p.calls.filter(c => alive(p, c)); if (p.calls.length !== were) dirty = true; if (p.link && p.link.end < now0) { unlink(p); dirty = true; }
    o.me = { name:p.as, ...(push ? { push:push.key } : {}), show:open(p), blocks:(p.blocks || []).map(id => all.get(id)).filter(Boolean).map(f => ({ id:f.id, name:f.as })), link:p.link && { ...p.link } };
    o.friends = p.friends.map(id => all.get(id)).filter(Boolean).map(f => { const c = mine && f.calls.find(c => c.from === p.id && c.code === code); return { id:f.id, name:f.as, on:here(f), busy:here(f) && busy.has(f.id), in:!!mine && mine.g.players.some(q => q.pal === f.id), call:c ? c.no ? 2 : 1 : 0, bell:!!push && !!f.push?.length }; }).sort((a, b) => b.on - a.on || a.name.localeCompare(b.name, 'sv'));   // call: 1 invited to the game on the screen, 2 said no. bell: gets a notification
    for (const c of p.calls) { const g = games.get(c.code); if (!c.no && g.players.length < max.players && !g.players.some(q => q.pal === p.id) && !o.calls.some(q => q.code === c.code)) o.calls.push({ id:c.from, name:all.get(c.from).as, code:c.code, cfg:g.cfg, n:g.players.length }); }
    return o;
  };

  // what: '' to begin, 'look' to see how things stand, or something to do. guard: the limits of the address it comes from. Every answer is how things stand afterwards
  const ask = (what, b, guard) => {
    if (guard.busy()) throw new No(429, 'Too many questions. Try again later.'); const seats = seatsOf(b), code = str(b?.code), places = monthly(b);
    if (!what) {
      if (guard.make() || [...all.values()].filter(p => makers.get(p) === guard.ip).length >= max.own || all.size >= max.people && !idle()) throw new No(429, 'Too many new players right now. Try again later.'); let id; do id = 'P' + letters(8); while (all.has(id)); const key = crypto.randomBytes(18).toString('base64url');
      const p = { id, hash:hash(key), at:now(), friends:[], link:null, calls:[] }; called(p, cleanName(b?.name)); all.set(id, p); makers.set(p, guard.ip); dirty = true; return { id, token:key, ...view(p, seats, code, places) };
    }
    if (guard.blocked()) throw new No(429, 'Too many wrong codes. Try again in ten minutes.');
    const p = who(b); if (b?.id != null && !p) { guard.miss(); throw new No(403, 'Your friends are no longer on the server.'); }
    if (what === 'look') { if (p && b.name != null) { const n = cleanName(b.name); if (n !== p.name) called(p, n); } if (p) { if (b?.busy) busy.add(p.id); else busy.delete(p.id); } const o = view(p, seats, code, places); return p && b?.all ? { ...o, all:lobby(p, seats) } : o; }
    const from = all.get(str(b.who));
    if (what === 'no') { for (const { g, q } of seats) if (from && q.asks?.[from.id] === 0) { q.asks[from.id] = 1; noted(g); } if (p && from) for (const c of p.calls) if (c.from === from.id && c.code === b.game) { c.no = 1; dirty = true; } return view(p, seats, code); }   // no to a friend's invitation, or to someone who wants to be a friend. That one is not told
    const byLink = () => { const c = str(b.link), q = LINK.test(c) && links.get(c); if (!q || q.link.end < now()) { guard.miss(); throw new No(404, 'That link has stopped working. Ask your friend for a new one.'); } return q; };
    if (what === 'who') return { name:byLink().as };   // before the player has said yes, so nothing is saved
    if (!p) throw new No(403, 'Your friends are no longer on the server.');
    if (what === 'player') { const f = b.who == null ? p : from; if (!f || !sees(p, f)) throw new No(404, 'That player does not show any results.'); return { player:record(p, f) }; }
    if (what === 'use') join(p, byLink(), 'That link has stopped working. Ask your friend for a new one.');
    else if (what === 'link') { if (!p.link || p.link.end - now() < DAY) { unlink(p); let c; do c = 'F' + letters(8); while (links.has(c)); p.link = { code:c, end:now() + WEEK }; links.set(c, p); dirty = true; } }
    else if (what === 'ask') {         // from a game that both are in
      const s = seats.find(s => s.g.code === b.game), q = s?.g.players.find(q => q.id === b.to && q !== s.q); if (!q) throw new No(404, 'That player has left the game.');
      const f = all.get(q.pal); if (f && shuts(p, f)) free(p, f); if (f && !shuts(f, p) && s.q.asks?.[f.id] < 2) { join(p, f); delete s.q.asks[f.id]; } else if (!(f && p.friends.includes(f.id)) && [undefined, 2].includes((q.asks ||= {})[p.id])) q.asks[p.id] = 0; noted(s.g);   // both have asked: then it is settled
    } else if (what === 'yes') {
      const s = seats.filter(s => from && s.q.asks?.[from.id] === 0); if (!s.length) throw new No(404, 'That question is no longer there.'); join(p, from, 'That question is no longer there.'); for (const { g, q } of s) { delete q.asks[from.id]; noted(g); }
    } else if (what === 'invite') {
      const s = seats.find(s => s.g.code === b.game); if (!s || now() >= s.g.ends) throw new No(409, 'That game is over.'); const pal = !!from && p.friends.includes(from.id), has = from?.calls.some(c => c.from === p.id && c.code === s.g.code); if (!pal && !(from && from !== p && open(from) && !shuts(from, p) && here(from))) throw new No(404, 'That player is not here to be invited now.');
      if (!pal && !has && from.calls.filter(c => !from.friends.includes(c.from) && !c.no && alive(from, c)).length >= STRANGE) throw new No(429, 'That player has many invitations already.');
      if (guard.call()) throw new No(429, 'Too many invitations. Try again later.'); s.q.pal = p.id; noted(s.g); if (!has) { from.calls = [...from.calls.filter(c => alive(from, c)), { from:p.id, code:s.g.code, at:now(), no:0 }].slice(-10); dirty = true; ring(from, { n:p.as, c:s.g.code, g:s.g.cfg.course }, s.g.code, s.g.ends); }
    } else if (what === 'remove') { if (from && p.friends.includes(from.id)) remove(p, from); }
    else if (what === 'block') { if (!from || from === p) throw new No(404, 'That player is no longer there.'); remove(p, from); p.blocks = [...(p.blocks || []).filter(id => id !== from.id), from.id].slice(-BLOCKS); }
    else if (what === 'unblock') { p.blocks = (p.blocks || []).filter(id => id !== b.who); dirty = true; }
    else if (what === 'push') {        // this browser wants notifications, or not any more: off is its address then. One browser belongs to one player
      if (!push) throw new No(404, 'This server does not send notifications.'); const s = b.off ? null : push.clean(b.sub); if (!b.off && !s) throw new No(400, 'Notifications do not work in this browser.'); const e = s ? s.e : str(b.off), had = p.push?.some(q => q.e === e);
      if (s && !had && guard.call()) throw new No(429, 'Too many questions. Try again later.'); for (const q of s ? all.values() : [p]) if (q.push?.some(r => r.e === e)) { q.push = q.push.filter(r => r.e !== e); dirty = true; }
      if (s) { p.push = [...(p.push || []), s].slice(-BELLS); dirty = true; if (!had && b.hi) ring(p, { hi:1 }, 'hi', now() + HOUR / 60, [s]); }   // hi: the first one, so that the player sees that it works
    }
    else if (what === 'show') { p.show = b.show ? 1 : 0; dirty = true; }
    else if (what === 'alone') for (const id of [...p.friends]) { if (all.has(id)) remove(p, all.get(id)); }
    else if (what === 'delete') {      // what has been played so far must not come back in a new record
      for (const g of [...games.values(), ...older()]) for (const q of g.players) if (q.pal === p.id) { q.off = 1; delete q.pal; gone(g, q); noted(g); } for (const g of tours.all.values()) for (const q of g.members) if (q.pal === p.id) { q.off = tours.monthOf(now()); delete q.pal; noted(g); } drop(p); return { ok:true };
    }
    else if (what === 'merge') {       // two devices that each had friends were linked: the other list goes into this one. The same question twice is fine
      const o = who(b.old); if (o && o !== p) { const no = p.blocks = [...new Set([...(p.blocks || []), ...(o.blocks || [])])].filter(id => id !== p.id && id !== o.id), shut = f => no.includes(f.id) || shuts(f, p) || shuts(f, o);   // a block by either, or of either, holds for both
        for (const f of all.values()) if (shuts(f, o) && f !== p) f.blocks = [...new Set(f.blocks.map(id => id === o.id ? p.id : id))]; for (const id of [...p.friends]) if (all.has(id) && shut(all.get(id))) part(p, all.get(id));
        for (const id of o.friends) { const f = all.get(id); if (f && f !== p && !shut(f) && !p.friends.includes(id) && p.friends.length < max.pals) { p.friends.push(id); f.friends.push(p.id); } } for (const g of [...games.values(), ...older()]) for (const q of g.players) if (q.pal === o.id) { q.pal = p.id; noted(g); } for (const g of tours.all.values()) for (const q of g.members) if (q.pal === o.id) { q.pal = p.id; noted(g); } if (o.show === 0) p.show = 0; if (o.push?.length) p.push = [...o.push, ...(p.push || [])].slice(-BELLS);
        for (const q of all.values()) if (q.rec?.vs[o.id]) { if (q !== p && q !== o) q.rec.vs[p.id] = q.rec.vs[o.id].map((n, i) => n + (q.rec.vs[p.id]?.[i] || 0)); delete q.rec.vs[o.id]; } if (o.rec) { p.rec = records.merge(p.rec, o.rec); delete p.rec.vs[p.id]; } drop(o); if (o.name === p.name) called(p, p.name); }
    }
    return view(p, seats, code);
  };
  // A device was removed, so the key and the link that it knew must stop working, and its notifications. The others ask for theirs again by themselves. The same question twice is fine, as the first answer may have been lost
  const rekey = (id, b, guard) => {
    if (guard.blocked()) throw new No(429, 'Too many wrong codes. Try again in ten minutes.'); const p = who({ id, token:b?.token }) || who({ id, token:b?.next }); if (!p) { guard.miss(); throw new No(403, 'Your friends are no longer on the server.'); }
    if (!KEY.test(str(b.next))) throw new No(400, 'Bad request'); const h = hash(b.next); if (p.hash !== h) { p.hash = h; delete p.push; unlink(p); dirty = true; } return { ok:true };
  };
  const sweep = () => { for (const p of all.values()) if (now() - p.at > (p.friends.length || p.rec ? 365 : 30) * DAY) drop(p); settle(); };
  const apart = (p, id) => { const f = id && all.get(id); return !!p.blocks?.includes(id) || !!f && shuts(f, p); };   // one of them has blocked the other
  return { all, seen, who, apart, ask, rekey, write, sweep, settle, No };
};
