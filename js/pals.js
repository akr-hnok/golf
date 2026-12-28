// Friends on the screen: their page, invitations on the first page, whom to invite to a game, and new friends after a game. What goes to the server is in friends.js.
{
const tr = G.tr, play = G.play, N = G.net, F = G.friends, K = G.link, P = G.push;
const { $, esc, set, toast } = G.words;
const { describe, enter, invited, named, say, share } = G.online;
const { back, calm, draw, seg, swap, turnTo, twice } = G.menu;

const put = (id, html) => { const e = $(id); if (e.was !== html) e.innerHTML = e.was = html; };   // only when it is new, so that a button does not go away under the finger
const row = (name, note, ...buttons) => `<li><div><strong>${name}</strong>${note ? `<span>${note}</span>` : ''}</div><div>${buttons.join('')}</div></li>`, button = (what, text, o = {}, more = '') => `<button type="button" data-pal="${what}" ${Object.entries(o).map(([k, v]) => `data-${k}="${esc(String(v))}"`).join(' ')} ${more}>${text}</button>`;
const name = p => `<button type="button" class="who" data-pal="see" data-who="${esc(p.id)}">${esc(p.name)}</button>`;   // leads to their results
const list = (head, rows) => rows.length ? `${head ? `<h3>${head}</h3>` : ''}<ul>${rows.join('')}</ul>` : '';
const asks = () => F.now.asks.map(a => row(tr`${esc(a.name)} wants to be your friend`, '', button('yes', tr('Yes'), { who:a.id }, 'class="main"'), button('no', tr('No'), { who:a.id })));

// ---- The pages ----
const calls = () => put('calls', list('', [...F.now.calls.map(c => row(tr`${esc(c.name)} invites you to a game`, esc(describe(c.cfg, 1)), button('join', tr('Join'), { game:c.code }, 'class="main"'), button('no', tr('No'), { who:c.id, game:c.code }))), ...asks()]));   // the first page and Multiplayer
let link = '', from = '', shown = false;   // link: a friend's, that was opened here, and from: whose it is. shown: the player's own is on the screen
const bell = () => {                 // notifications on this device. On iPhone and iPad they need the installed game
  const s = P.state(), apple = !s && !P.can && navigator.standalone === false && !!F.now.me?.push; $('palBell').hidden = !s && !apple; $('palB').hidden = !s || s === 'no';
  seg('palB', [tr('Off|notifications'), tr('On|notifications')], +(s === 'on'), i => { if (!i === (s !== 'on')) return; say(''); $('palB').inert = true; P[i ? 'on' : 'off']().catch(e => say(G.trAny(e.message))).finally(() => { $('palB').inert = false; bell(); }); });
  $('palBN').textContent = apple ? tr('On iPhone and iPad, notifications work when the game is installed. Press Share in Safari and then Add to Home Screen.') : s === 'no' ? tr('Notifications are blocked for the game. Allow them in the browser first, and then open this page again.') : s === 'other' ? tr`They are on for another server, ${P.where()}. Turn them on here to have them from this server instead.` : s === 'on' ? tr('This device tells you when someone invites you, also when the game is closed.') : tr('Get a notification on this device when someone invites you and the game is closed.');
};
P.asked = to => { if (play.phase === 'menu' && !play.R) location.hash = to; };   // in the middle of a round the invitation waits on the first page
const page = () => {
  const { me, friends } = F.now, own = shown && me?.link;
  put('palAsk', (link ? list('', [row(from ? tr`Become friends with ${esc(from)}?` : tr('Looking up the link'), '', button('use', tr('Yes'), {}, from ? 'class="main"' : 'disabled'), button('skip', tr('No')))]) : '') + list('', asks()));
  $('palN').hidden = !!friends.length || !N.on; $('palN').textContent = tr('With friends you can invite each other to online games. Press Add as friend after a game together, or send your link. Friends see your name, your results and when you have the game open.');
  put('palL', list('', friends.map(f => row(name(f), f.busy ? tr('Playing now') : f.on ? tr('Has the game open') : tr('Does not have the game open'), button('bring', tr('Invite'), { who:f.id, name:f.name }, f.on ? 'class="main"' : '')))));
  $('palNew').hidden = !!own || !N.on; $('palShow').hidden = !own; if (own) { $('palC').textContent = F.nice(own.code); put('palQ', G.devices.qr(own.code)); }
  bell(); $('palKeep').hidden = !friends.length || K.linked(); $('palDel').hidden = !friends.length; if (!document.querySelector('#palDel.sure')) $('palDel').onblur();
};
// others: the players in this game, { id, name }. Who is not a friend yet can become one
const meet = (others, code) => F.now.code === code ? others.filter(p => ![1, 3].includes(F.now.here[p.id])).map(p => row(esc(p.name), '', F.now.here[p.id] ? button('', tr('Asked'), {}, 'disabled') : button('ask', tr('Add as friend'), { to:p.id, game:code }))) : [];
const sent = new Set(), invite = async (who, game) => { await F.invite(who, game); sent.add(game + who); };   // sent: invitations from here to players who are not friends. The server tells about friends
const room = () => {
  const m = play.room; if (!m || m.code !== N.code) return put('roomPals', ''); const full = m.players.length >= 30;
  const near = F.now.code !== m.code || full ? [] : (F.now.all?.players || []).filter(p => !p.friend && !Object.values(F.now.who).includes(p.id));   // others who have the game open
  G.online.whoIn(); G.lobby.arrived(m); put('roomPals', list('', asks()) + list(tr('Invite friends'), F.now.code !== m.code || full ? [] : F.now.friends.filter(f => !f.in).map(f => row(esc(f.name), f.call === 2 ? tr('Can\'t play now') : f.busy ? tr('Playing now') : f.on ? tr('Has the game open') : f.bell ? tr('Gets a notification') : f.call ? tr('Sees it when the game is opened. Send the link too') : tr('Does not have the game open'), button('invite', f.call ? tr('Invited') : tr('Invite'), { who:f.id, game:m.code }, f.call ? 'disabled' : f.on ? 'class="main"' : ''))))
    + list(tr('Others who are here'), near.map(p => row(esc(p.name), p.busy ? tr('Playing now') : '', button('invite', sent.has(m.code + p.id) ? tr('Invited') : tr('Invite'), { who:p.id, game:m.code }, sent.has(m.code + p.id) ? 'disabled' : ''))))
    + list(tr('New friends?'), meet(m.players.filter(p => p.id !== m.you), m.code)));
};
const card = () => {                 // under the card when an online game is over
  const R = play.R, over = R?.net && play.cardMode === 'over'; put('cardPals', over && N.on ? list('', asks()) + list(tr('Play together again?'), meet(R.field.filter(f => f.net).map(f => ({ id:f.rival - 100, name:f.name })), R.net.code)) : '');
};

F.name = G.words.myName; F.busy = () => !!play.R; F.wide = () => !play.R && (play.page === 'lobby' || play.page === 'room');
F.changed = () => { if (play.phase === 'menu' && !play.R) { if (play.page === 'home' || play.page === 'multi') calm(); else if (play.page === 'room') room(); else if (play.page === 'lobby') { page(); G.lobby.page(); } } card(); };
F.called = c => { if (play.R) toast(tr`${c.name} invites you to a game`, 0, 4000); };   // in the middle of a round. The invitation itself waits on the first page
const act = async (b, f) => { const loud = m => play.R ? toast(G.trAny(m), 1, 4000) : say(m); if (!play.R) say(''); b.disabled = true; try { await f(); } catch (e) { loud(e.message); } b.disabled = false; F.changed(); };
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-pal]'); if (!b || b.disabled) return; const { pal:what, who, game, to } = b.dataset;
  if (what === 'join') { G.audio.start(); if (N.mine().some(g => g.code === game)) return void N.open(game); return F.name() ? void enter(n => N.join(game, n)) : invited(game); }
  if (what === 'see') return G.players.open(who);
  if (what === 'bring') return G.lobby.bring(who, b.dataset.name);
  if (what === 'skip') { link = from = ''; return page(); }
  if ((what === 'remove' || what === 'block') && !b.classList.contains('sure')) { const was = b.textContent; b.classList.add('sure'); b.textContent = what === 'block' ? tr('Really block') : tr('Really remove'); b.onblur = () => { b.classList.remove('sure'); b.textContent = was; }; return; }
  if (what === 'use' && !named()) return;
  if (what === 'remove' || what === 'block') b.classList.remove('sure');
  act(b, () => what === 'yes' ? F.yes(who) : what === 'no' ? F.no(who, game) : what === 'ask' ? F.ask(game, +to) : what === 'invite' ? invite(who, game) : what === 'remove' || what === 'block' ? F[what](who).then(() => { if (play.page === 'player') back(); }) : what === 'unblock' ? F.unblock(who) : what === 'use' ? F.use(link).finally(() => { link = from = ''; }) : null);
});
$('bLobby').addEventListener('click', () => shown = false);
$('palNew').onclick = () => { if (named()) act($('palNew'), async () => { shown = true; await F.link(); }); };
$('palCopy').onclick = () => share($('palCopy'), F.now.me.link.code);
$('palLink').onclick = () => turnTo('devices');
twice('palDel', tr('Remove all friends'), () => { $('palDel').classList.remove('sure'); act($('palDel'), async () => { shown = false; await F.alone(); }); });
const open = async c => {            // a friend's link was opened, or its code written
  link = c; from = ''; if (play.page === 'lobby') draw(); else (play.page === 'join' ? swap : turnTo)('lobby'); F.look();
  try { from = await F.who(c); } catch (e) { link = ''; say(e.message); } if (play.page === 'lobby') page();
};

G.pals = { button, calls, card, invite, list, name, open, page, put, room, row };
}
