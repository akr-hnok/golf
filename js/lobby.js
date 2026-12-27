// Who is here: the players who have the game open on this server, and the games that anyone can join. The server decides who sees whom (server/friends.js).
{
const tr = G.tr, play = G.play, N = G.net, F = G.friends;
const { $, esc, many, set, toast } = G.words, { describe, say, until } = G.online, { seg, turnTo } = G.menu, { button, invite, list, put, row } = G.pals;
let guest = null;                    // { id, name }: someone who was chosen in the list, and is invited to the next new game

const choose = g => { guest = g; $('netWho').hidden = !g; $('netWho').textContent = g ? tr`${g.name} is invited when the game is ready.` : ''; };
const page = () => {
  choose(null);
  const a = F.now.all, me = F.now.me, on = !!me?.show, old = document.querySelector('#lobL .sure');
  $('lobN').textContent = !N.on ? tr('There is no connection to the server right now.') : !F.name() ? tr('Write your name to see who is here.') : !a ? tr('Loading...') : a.players.length ? tr('These players have the game open. Press a name to see what they have done.') : tr('Nobody else is here right now, or they have chosen not to be shown.');
  if (!old) put('lobL', !a || !N.on ? '' : list('', a.players.map(p => row(`<button type="button" class="who" data-pal="see" data-who="${esc(p.id)}">${esc(p.name)}</button>`, [p.friend ? tr('Your friend') : '', p.busy ? tr('Playing now') : tr('Free to play')].filter(Boolean).join('. '), button('bring', tr('Invite'), { who:p.id, name:p.name }), p.friend ? '' : button('block', tr('Block'), { who:p.id })))));
  put('lobG', !a || !N.on ? '' : `<h3>${tr('Open games')}</h3>` + (list('', a.games.filter(g => g.cfg).map(g => row(esc(describe(g.cfg, 1)), `${tr`Started by ${esc(g.by)}`}. ${many(g.n, 'player')}. ${tr`Open until ${until(g.ends)}`}`, button('join', g.in ? tr('Open') : tr('Join'), { game:g.code }, g.in ? '' : 'class="main"')))) || `<p class="note">${tr('There are none right now. Start one, and choose that everyone on the server can join.')}</p>`));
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
