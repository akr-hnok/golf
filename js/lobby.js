// The page with players, below the friends (js/pals.js): the others who have the game open on this server, and the games that anyone can join, last those that the player is in already. The server decides who sees whom (server/friends.js).
{
const tr = G.tr, play = G.play, N = G.net, F = G.friends;
const { $, esc, many, set, toast } = G.words, { describe, say, until } = G.online, { seg, turnTo } = G.menu, { button, invite, list, name, put, row } = G.pals;
let guest = null;                    // { id, name }: someone who was chosen in the list, and is invited to the next new game

const choose = g => { guest = g; $('netWho').hidden = !g; $('netWho').textContent = g ? tr`${g.name} is invited when the game is ready.` : ''; };
const page = () => {
  choose(null);
  const a = F.now.all, me = F.now.me, on = !!me?.show, others = (a?.players || []).filter(p => !p.friend), text = !N.on ? tr('There is no connection to the server right now.') : !F.name() ? tr('Write your name to see who is here.') : F.on() && !a ? tr('Loading...') : others.length || F.now.friends.length ? tr('Press a name to see what they have done. Invite starts a new game with them.') : '';
  $('lobN').textContent = text; $('lobN').hidden = !text;
  put('lobL', !a || !N.on ? '' : `<h3>${tr('Others who are here')}</h3>` + (list('', others.map(p => row(name(p), p.busy ? tr('Playing now') : tr('Free to play'), button('bring', tr('Invite'), { who:p.id, name:p.name })))) || `<p class="note">${tr('Nobody else is here right now, or they have chosen not to be shown.')}</p>`));
  put('lobG', !a || !N.on ? '' : `<h3>${tr('Open games')}</h3>` + (a.games.some(g => g.cfg && !g.in) ? '' : `<p class="note">${tr('Nobody has started an open game that you can join right now.')}</p>`) + list('', a.games.filter(g => g.cfg).sort((a, b) => !!a.in - !!b.in).map(g => row(esc(describe(g.cfg, 1)), `${g.in ? tr('You are in this game') : tr`Started by ${esc(g.by)}`}. ${many(g.n, 'player')}. ${tr`Open until ${until(g.ends)}`}`, g.in ? button('join', tr('Open'), { game:g.code }) : button('join', tr('Join'), { game:g.code }, 'class="main"')))));
  $('lobMe').hidden = !me; seg('lobW', [tr('Only friends'), tr('Everyone here')], +on, i => { if (!!i !== on) F.show(i).then(() => F.look(), e => say(e.message)); }); $('lobWN').textContent = on ? tr('Anyone who plays on this server can see your name, that you are here, and your results.') : tr('You are not in the list for others. Your friends still see when you have the game open.');
  put('lobB', list(tr('Blocked'), (me?.blocks || []).map(p => row(esc(p.name), '', button('unblock', tr('Unblock'), { who:p.id })))));
};
const arrived = m => {               // a new game is on the screen: the one who was chosen gets the invitation
  if (!guest || m.players.length !== 1) return; const g = guest; choose(null); invite(g.id, m.code).then(() => { toast(tr`${g.name} is invited`, 0, 4000); F.look(); }, e => say(e.message));
};
const bring = (id, name) => { choose({ id, name }); set.pub = 0; play.path = 'net'; turnTo('net'); };
const enter = async () => { if (N.on && F.name() && !F.on()) try { await F.begin(); } catch (e) { say(e.message); } await F.look(); };   // whoever has a name can be seen here, if they want to
$('bLobby').onclick = () => { turnTo('lobby'); enter(); }; $('bNet').addEventListener('click', () => choose(null));
let wait = 0; $('meN').addEventListener('input', () => { clearTimeout(wait); if (play.page === 'lobby') wait = setTimeout(() => { if (play.page === 'lobby') enter(); }, 1500); });
G.lobby = { arrived, bring, page };
}
