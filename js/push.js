// Notifications on this device when someone invites the player and the game is closed: turns them on and off in the browser, and tells the server where to send them. Knows nothing about the screen.
// The browser's maker passes them on (Google, Mozilla, Apple or Microsoft) but can't read them. sw.js shows them, in the words that are left for it here. The server's part is in server/push.js.
// A browser can only have them from one server at a time. golf-push: { at } is that server
{
const tr = G.tr, N = G.net, F = G.friends, KEY = 'golf-push', WORDS = 'golf-words';
const P = G.push = { can:N.can && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, asked() {} };   // asked(address): a notification was pressed while the game was open. The address leads to the invitation
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, keep = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };
const pack = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), unpack = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const worker = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('Notifications do not work in this browser.')), 10000))]);
let busy = false, sent = '';         // sent: what the server has been told since the page was opened
const mark = () => [F.id(), F.token(), F.now.me?.push].join();
const address = async () => {        // the one the browser has, if it was made for this server
  const key = F.now.me.push, m = (await worker()).pushManager; let s = await m.getSubscription(); if (s && pack(s.options.applicationServerKey) !== key) { await s.unsubscribe(); s = null; }
  s ||= await m.subscribe({ userVisibleOnly:true, applicationServerKey:unpack(key) }); const { endpoint, keys } = s.toJSON(); return { e:endpoint, k:keys.p256dh, a:keys.auth };
};
const words = async () => (await caches.open(WORDS)).put(new URL('words.json', location.href.split(/[?#]/)[0]).href, new Response(JSON.stringify({ lang:G.lang, call:tr`${'{}'} invites you to a game`, open:tr('Press to see it.'), hi:tr('Notifications are on'), how:tr('This is how an invitation reaches you.'), courses:G.COURSES.map(c => c.name), at:N.tag('') })));
const stop = async () => { keep(null); sent = ''; await caches.delete(WORDS); const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(), e = s?.endpoint; await s?.unsubscribe(); return e; };

// '': can't be used here. 'no': the player has blocked them in the browser. 'other': on, but for another server
P.state = () => { const q = read(); return !P.can || !F.now.me?.push ? '' : Notification.permission === 'denied' ? 'no' : !q ? 'off' : q.at === N.at ? 'on' : 'other'; };
P.where = () => N.nameAt(read()?.at || '');
P.on = async () => {
  if (busy) return; busy = true;
  try { if (await Notification.requestPermission() !== 'granted') return; await words(); await F.push(await address(), true); keep({ at:N.at }); sent = mark(); }
  catch (e) { await stop().catch(() => {}); throw e.status || /^Notif/.test(e.message) ? e : new Error('Notifications do not work in this browser.'); } finally { busy = false; }
};
P.off = async () => { if (busy) return; busy = true; try { const e = await stop(); if (e) await F.push(null, e); } finally { busy = false; } };
// Once for every time the page is opened, and when the player's key has changed: the server may have lost the address, or the browser made a new one
F.looked = async () => {
  if (busy || !P.can || !F.now.me?.push || read()?.at !== N.at || mark() === sent) return; busy = true; sent = mark();
  try { if (Notification.permission !== 'granted') await stop(); else { await words(); await F.push(await address()); } } catch (e) { console.warn('Notifications:', e.message); } finally { busy = false; }
};
F.gone = () => { if (P.can && read()?.at === N.at) stop().catch(() => {}); };   // the player is no longer on the server
if (P.can) { const q = read(); if (q && !N.knows(q.at)) stop().catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if (e.data?.golf === 'call') P.asked(String(e.data.to)); }); }
}
