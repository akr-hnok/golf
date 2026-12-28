// The player on this server, with friends and invitations: asks the server how things stand, and tells it what the player does. Knows nothing about the screen. The rules are in server/friends.js.
// me: { id, token, at, old:[{ id, token }] }, made with the first online game or tour, or the first friend. { off:1 } when the player has deleted it: then it is not made again until they play something new. Linked devices share it as one more place, see js/link.js. old: lists from before the devices were linked, until the server has put them into this one
{
const N = G.net, KEY = N.box('golf-friends'), read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, NONE = { me:null, friends:[], calls:[], asks:[], here:{}, who:{}, all:null, code:'' };
const F = G.friends = { changed() {}, called() {}, looked() {}, gone() {}, name:() => '', busy:() => false, wide:() => false, now:NONE };   // now: what the server said last, see view in server/friends.js. code: the game on the screen when it was asked. called(invitation): a new one has come. looked(): the server has answered. gone(): the player is no longer there. busy(): a round is on the screen. wide(): the list of who is here is on the screen, so it should be asked for
let me = read(), off = !!me?.off, turn = 0, last = 0; const rang = new Set();   // turn: counts what is asked, so that a late answer never takes the place of a newer one
if (off) me = null; const keep = () => { try { me || off ? localStorage.setItem(KEY, JSON.stringify(me || { off:1 })) : localStorage.removeItem(KEY); } catch {} };
F.on = () => !!me; F.id = () => me?.id || ''; F.token = () => me?.token || ''; F.is = c => /^F[A-Z0-9]{8}$/.test(c); F.nice = c => [c.slice(0, 1), c.slice(1, 5), c.slice(5)].join('-');

// ---- As a place, for linked devices ---- Two lists become one: everyone goes over to the id that comes first in the alphabet
F.seats = () => me ? [{ kind:'friend', code:me.id, token:me.token, at:me.at }] : [];
F.seat = q => { if (me && me.id <= q.code) return false; me = { id:q.code, token:q.token, at:q.at, old:me ? [...me.old || [], { id:me.id, token:me.token }] : [] }; keep(); setTimeout(F.look, 0); return true; };
F.turn = (id, token) => { if (me?.id === id) { me.token = token; keep(); } };
F.forget = id => { if (me && (!id || me.id === id)) { me = null; F.now = NONE; keep(); F.gone(); F.changed(); } };

// ---- The server ----
const call = async (what, b = {}) => {
  const mine = me, k = ++turn, code = N.code, seats = N.seats().sort((a, c) => c.at - a.at).slice(0, 20).map(q => ({ code:q.code, token:q.token })), tours = G.league.seats().sort((a, c) => c.at - a.at).slice(0, 20).map(q => ({ code:q.code, token:q.token }));
  try {
    const a = await N.post('api/friends' + (what ? '/' + what : ''), { ...(mine ? { id:mine.id, token:mine.token } : {}), name:F.name() || undefined, seats, tours, code, ...b }); if (!what) { me = { id:a.id, token:a.token, at:Date.now(), old:me ? [...me.old || [], { id:me.id, token:me.token }] : [] }; keep(); }   // the key first of all: it is only sent once
    if (k !== turn || mine !== me && what) return a; if (a.friends) { const was = JSON.stringify(F.now); F.now = { me:a.me, friends:a.friends, calls:a.calls, asks:a.asks, here:a.here, who:a.who || {}, all:a.all || (F.wide() ? F.now.all : null), code }; last = Date.now(); if (was !== JSON.stringify(F.now)) F.changed(); for (const c of a.calls) if (!rang.has(c.code + c.id)) { rang.add(c.code + c.id); F.called(c); } F.looked(); }
    return a;
  } catch (e) { if (e.status === 403 && mine && me === mine && mine.token === me.token) { off = true; F.forget(); } throw e; }
};
let making = null; const begin = async () => { off = false; if (!me) await (making ||= call('').finally(() => { making = null; })); };
let busy = false;
F.look = async () => {               // nothing is asked for a player who has no friends and no games
  if (!N.on || busy || !me && !N.seats().length && !F.wide()) return; busy = true;
  try { for (const o of [...me?.old || []]) { await call('merge', { old:o }); if (!me) return; me.old = me.old.filter(q => q.id !== o.id); keep(); } await call('look', { busy:F.busy(), all:F.wide() }); } catch {} finally { busy = false; }
};
F.play = async fresh => { if (fresh) off = false; if (N.on && !me && !off && (N.seats().length || G.league.seats().length)) try { await begin(); } catch {} };   // whoever plays online here gets a place for their results. fresh: a new game or tour
F.player = async who => (await call('player', who ? { who } : {})).player; F.show = v => call('show', { show:v });   // someone's results, '' for the player's own, and whether others may see those
F.ask = async (game, to) => { await begin(); return call('ask', { game, to }); };           // someone in the same game
F.yes = async who => { await begin(); return call('yes', { who }); }; F.no = (who, game) => call('no', { who, game });
F.link = async () => { await begin(); return call('link'); };
F.who = async link => (await call('who', { link })).name; F.use = async link => { await begin(); return call('use', { link }); };   // a link from a friend
F.invite = (who, game) => call('invite', { who, game }); F.remove = who => call('remove', { who }); F.block = who => call('block', { who }); F.unblock = who => call('unblock', { who }); F.begin = begin; F.push = (sub, o) => call('push', sub ? { sub, hi:!!o } : { off:o });   // where to send notifications, see push.js
F.alone = () => call('alone'); F.erase = async () => { if (me) await call('delete'); off = true; F.forget(); keep(); };
setInterval(() => { if (document.visibilityState === 'visible') F.look(); }, 15000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 3000) F.look(); });
}
