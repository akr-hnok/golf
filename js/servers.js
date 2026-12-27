// The servers on the screen: which one is in use, the others in the list, and how to add one. Online play belongs to the server, and everything else to the player. The list itself is in net.js.
{
const tr = G.tr, play = G.play, N = G.net;
const { $, esc } = G.words;
const { mark0, say } = G.online, K = G.link;
const { draw, turnTo } = G.menu;

const TO = 'golf-to';                // the page to open when the game has been loaded again
let code = '', note = '';            // code: of the invitation that led here
const title = q => q.name || N.nameAt(q.at), why = () => N.locked ? tr('This server has a password.') : N.old ? tr('This server runs another version of online play, so you can\'t play together until it has been updated.') : N.off ? tr('There is no connection, so online games have to wait. They come back here by themselves.') : N.at ? tr('There is no server here. Add one to play online.') : tr('No server is needed here. Add one to play online.');   // the last one stands right below the button for playing on this device
const now = () => {                  // on the page for multiplayer
  const bad = N.seen && !N.on; $('netOff').hidden = !bad; if (bad) $('netOff').textContent = why(); $('gSrv').hidden = !N.can; $('srvNow').textContent = !N.at && N.bare() ? tr('Add a server') : N.title || N.nameAt(N.at);
};
const page = () => {
  $('srvN').textContent = note || tr('Online games, friends, tours and the clubhouse belong to a server. Anyone can run one, for friends or for all. Whoever runs it can see your name and your IP address. Your own rounds stay in this browser.');
  if (!document.querySelector('#srvL .sure')) $('srvL').innerHTML = N.servers().map((q, i) => { const at = q.at === N.at, n = N.nameAt(q.at); return `<li class="${at ? 'now' : ''}"><div><strong>${esc(title(q))}</strong><span>${[q.name ? esc(n) : '', !q.at ? tr('Where this page comes from') : '', at ? tr('In use') : ''].filter(Boolean).join('. ')}</span></div><div>${at && !N.locked ? '' : `<button type="button" data-i="${i}" data-do="use">${tr('Connect')}</button>`}${q.at ? `<button type="button" data-i="${i}" data-do="drop">${tr('Remove')}</button>` : ''}</div></li>`; }).join('');
};
const again = (at, c) => { try { sessionStorage.setItem(TO, c ? '' : 'multi'); } catch {} history.replaceState(history.state, '', location.pathname + location.search + (c ? '#' + c + (at ? '@' + at.replace(/^https:\/\//, '') : '') : '')); location.reload(); };
const fill = (at, locked) => { $('srvA').value = N.nameAt(at); $('srvPB').hidden = !locked; if (locked) { $('srvP').value = ''; $('srvP').focus(); } };
const connect = async (at, key) => {
  if (at == null) throw new Error(tr('That is not an address. It looks like golf.example.org.')); if (!N.safe(at)) throw new Error(tr('The address has to begin with https.'));
  const r = await N.hello(at, key); if (play.page !== 'servers' || play.R) return; if (!r.ok) throw new Error(tr('No golf server answers at that address. It may be down, or not let this page in.')); if (r.old) throw new Error(tr('This server runs another version of online play, so you can\'t play together until it has been updated.'));
  if (r.locked) { fill(at, true); throw new Error(key ? tr('That password is not right.') : tr('This server has a password.')); } N.use(at, { name:r.name, key }); again(at, code);
};
const go = async (b, at, key) => { say(''); b.disabled = true; try { await connect(at, key); } catch (e) { say(e.message); } b.disabled = false; };
$('bSrv').onclick = () => { code = note = ''; $('srvA').value = $('srvP').value = ''; $('srvPB').hidden = true; turnTo('servers'); if (N.locked) fill(N.at, true); };
$('srvGo').onclick = () => go($('srvGo'), N.tidy($('srvA').value), $('srvPB').hidden ? '' : $('srvP').value);
$('srvA').oninput = () => $('srvPB').hidden = true;
$('srvL').onclick = e => {
  const b = e.target.closest('button'), q = b && N.servers()[+b.dataset.i]; if (!q) return; if (b.dataset.do === 'use') return void go(b, q.at, q.key);
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = tr('Really remove'); b.onblur = () => { b.classList.remove('sure'); b.textContent = tr('Remove'); }; return; }
  b.classList.remove('sure'); N.drop(q.at); if (q.at === N.at) again('', ''); else draw();
};
const show = () => { if (play.page !== 'servers') turnTo('servers'); else draw(); };
const invited = q => {               // a link to a game on another server
  mark0(''); code = q.code; if (N.knows(q.at)) return again(q.at, q.code); note = K.is(q.code) ? tr`This link puts your rounds together with those from ${N.nameAt(q.at)}. Connect only if you just pressed Move there, or made the link yourself. That server gets your rounds, your name and your IP address. Press Connect, and then Link this device.` : tr`This invitation is for a game on ${N.nameAt(q.at)}. Connect only if you trust whoever sent it. The server can see your name and your IP address.`; show(); fill(q.at, false);
};
const locked = c => { code = c; note = ''; show(); fill(N.at, N.locked); say(why()); };   // an invitation to a server that is in the list, but wants a password
// The game itself has moved to another address, which a browser sees as another place with nothing saved. So the player goes there with a code that links the two, as for two devices
const moved = () => { $('moved').hidden = !N.moved || N.at !== '' || !N.on; $('movedN').textContent = tr`${N.nameAt(N.moved)}. Your rounds, friends and games come along`; };
$('movedGo').onclick = async () => { const b = $('movedGo'); say(''); b.disabled = true; try { await K.begin(); const { code } = await K.code(); try { localStorage.setItem(LEFT, JSON.stringify(K.info().devices.map(d => d.id))); } catch {} location.href = `${N.moved}/#${code}@${base()}`; } catch (e) { say(e.message); } b.disabled = false; };
// Whoever has nothing saved here goes straight on, with the invitation if there was one, and so does whoever has taken their rounds along: then another device is linked than when the button was pressed. Others are told on the first page, as their rounds would be left behind
const LEFT = 'golf-left', left = async () => { let was; try { was = JSON.parse(localStorage.getItem(LEFT)); } catch {} if (was === true || !was || !K.on()) return was === true; await K.sync(); if (K.note || !K.info()?.devices.some(d => !was.includes(d.id))) return false; try { localStorage.setItem(LEFT, 'true'); } catch {} return true; };
const leave = async c => { const free = () => !play.R && !N.code; if (!N.moved || N.at || !free() || !K.empty() && !await left() || !free()) return false; location.replace(N.moved + '/' + (c ? `#${c}@${base()}` : '')); return true; };
const base = () => location.href.split(/[?#]/)[0].replace(/(index\.html|\/)$/, '').replace(/\/$/, '').replace(/^https:\/\//, '');
const begin = () => { let to = ''; try { to = sessionStorage.getItem(TO); sessionStorage.removeItem(TO); } catch {} if (N.wanted) { G.start.splash.end(); const q = N.wanted; N.wanted = null; return invited(q); } if (to === 'multi') { G.start.splash.end(); turnTo('multi'); } };

G.servers = { begin, invited, leave, locked, moved, now, page };
}
