// node test/browser.js [pictures folder] [computer, phone, offline, courses, online, pages, lessons, swedish, crowd or update: only those parts, with commas between]
// Plays the real game in Chrome: from the menu to the tee, a swing, a reload in the middle of a hole, a putt that drops, and the next hole.
// First: npm ci --prefix test, and npm ci --prefix server. CHROME: the browser to use, if it is not the installed Google Chrome. GPU=1: draw with the graphics card.
const fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright-core'), { create } = require('../server/server.js'), { mark } = require('../tools/version.js'), { files } = require('../tools/files.js');
let metrics;
const [, , PICS, ONLY] = process.argv, data = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-browser-')), errors = [], began = Date.now();
const say = (...a) => console.log(((Date.now() - began) / 1000).toFixed(0).padStart(3) + ' s', ...a);
const must = (ok, what) => { if (!ok) throw new Error('Not so: ' + what); say('ok:', what); };
const state = p => p.evaluate(() => { const { phase, R, P, hole, surf } = G.debug.get(); return { phase, hole:hole?.n, i:R?.i, course:R?.course, strokes:P?.strokes, scores:R?.players[0].scores, ball:P?.ball, surf }; });
const until = (p, ...names) => p.waitForFunction(n => n.includes(G.debug.get().phase), names);
const ready = p => p.waitForFunction(() => typeof G !== 'undefined' && G.debug?.get().phase === 'menu' && !document.getElementById('menu').inert && document.getElementById('splash')?.classList.contains('gone') !== false);   // the start picture is taken away a moment after it has faded

// Without a graphics card a picture takes up to a second, so the game's own loop would crawl. Here its clock goes on in the same small steps, with pictures a fifth of the time at most.
const run = p => p.evaluate(() => {
  const S = G.scene, draw = S.render, gl = S.r.getContext(), dot = new Uint8Array(4); let next = 0; S.render = (...a) => { const t = performance.now(); if (t < next) return; draw(...a); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); next = performance.now() + Math.max(500, (performance.now() - t) * 4); };   // reading a dot back waits until the picture is done
  G.debug.manual = true; window.holdFor = 0; const go = () => { const { phase, t } = G.debug.get(); if (!['menu', 'load', 'card'].includes(phase) && !(phase === 'back' && t >= window.holdFor)) G.debug.tick(1 / 60, phase === 'back' || phase === 'down' ? 1 : 4); if (window.tapAtLine && G.debug.get().phase === 'down' && G.debug.get().t >= G.play.sw.dur) { window.tapAtLine = false; G.debug.press(); } setTimeout(go, 10); }; go();
});
// Holds the key or the button for sec seconds of the game's clock, which stands still at the top until it is let go. So the power is the same on a slow machine.
const swing = async (p, sec, press, release) => { await p.evaluate(s => { window.holdFor = s; }, sec); await press(); await p.waitForFunction(s => { const g = G.debug.get(); return g.phase === 'back' && g.t >= s; }, sec); await release(); };

// Every run gets the same chance, so that it plays the same shots.
const visit = async (browser, port, name, view, where = '/') => {
  const c = await browser.newContext(view), p = await c.newPage(); p.setDefaultTimeout(80000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  await p.addInitScript(() => { let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; localStorage['islands-settings'] ||= JSON.stringify({ qual:0, sound:0, level:1, course:3 }); }); await p.goto(`http://localhost:${port}${where}`); await ready(p); await run(p);
  return { c, p, pic:async k => { if (PICS) { fs.mkdirSync(PICS, { recursive:true }); await p.screenshot({ path:path.join(PICS, `${name}-${k}.png`) }); } } };
};
const teeOff = async (p, course) => {
  await p.click('#bSolo'); await p.click('#soloP button >> nth=0'); await p.click(`#course [data-i="${course}"]`); await p.click('#start');
  await until(p, 'intro', 'aim'); await until(p, 'aim');
};
const putt = p => p.evaluate(() => {   // half a metre from the hole, on the green, on the green
  const { hole } = G.debug.get(), { x, z } = hole.pin; for (let a = 0; a < 6.3; a += .5) { const q = [x + Math.sin(a) * .5, z + Math.cos(a) * .5]; if (hole.surf(...q) === 'green') return G.debug.put(...q); }
});

const computer = async (browser, port) => {
  const { c, p, pic } = await visit(browser, port, 'computer', { viewport:{ width:900, height:600 } }); await pic('menu');
  await teeOff(p, 4); let s = await state(p); must(s.course === 4 && s.hole === 0 && s.strokes === 0 && s.surf === 'tee', 'the round begins on the first tee of the chosen course'); await pic('tee');

  await swing(p, .8, () => p.keyboard.down('Space'), () => p.keyboard.up('Space')); await p.waitForFunction(() => G.debug.get().P.strokes > 0); await until(p, 'aim'); s = await state(p);
  must(s.strokes === 1 && Math.hypot(s.ball.x, s.ball.z) > 20 || s.strokes === 2, 'Space swings, the ball flies and the stroke counts'); await pic('second');
  must(/ \d+ m$/.test(await p.textContent('#holeInfo')), 'distances are in metres from the start'); await p.click('#bCard'); must(!/regulation|putt/.test(await p.textContent('#cardB')), 'the card leaves out the hole that is being played'); await p.click('#cardGo');

  await p.reload(); await ready(p); await run(p); await p.click('#resume'); await until(p, 'aim'); const t = await state(p);
  must(t.course === 4 && t.strokes === s.strokes && Math.hypot(t.ball.x - s.ball.x, t.ball.z - s.ball.z) < .01, 'after a reload, Resume goes on from the same place'); await pic('resumed');

  await putt(p); await until(p, 'aim'); s = await state(p); await swing(p, .5, () => p.keyboard.down('Space'), () => p.keyboard.up('Space')); await p.waitForFunction(() => G.debug.get().R.players[0].scores.length === 1 || G.debug.get().phase === 'aim' && G.debug.get().P.strokes > 1);
  must((await state(p)).scores[0] === s.strokes + 1, 'a short putt drops, and the score is right'); await p.waitForSelector('#card[open]'); await pic('card');
  await p.click('#cardGo'); await until(p, 'intro', 'aim'); s = await state(p); must(s.i === 1 && s.hole === 1, 'the card leads on to the second hole'); await c.close();
};

const phone = async (browser, port) => {
  const { c, p, pic } = await visit(browser, port, 'phone', { viewport:{ width:390, height:760 }, hasTouch:true, isMobile:true }); await pic('menu'); must(await p.evaluate(() => { const m = document.getElementById('menu'); return m.scrollHeight <= m.clientHeight && m.scrollWidth <= m.clientWidth; }), 'the first page fits on a phone');
  for (const [open, id] of [['#bBook', '#book'], ['#bHelp', '#help']]) { await p.tap(open); must(await p.locator(id).evaluate(e => e.open), id + ' opens'); const top = await p.locator(id).evaluate(e => { e.scrollTop = 500; const b = e.querySelector('.back').getBoundingClientRect(), h = e.querySelector('header').getBoundingClientRect(), d = e.getBoundingClientRect(); return [b.x - d.x, b.y - d.y, h.y - d.y].map(Math.round); });
    must(top[0] < 30 && top[1] < 40 && top[2] === 0, `${id}: the way back is at the top left, also further down ${top}`); await p.tap(id + ' .back'); must(!await p.locator(id).evaluate(e => e.open), 'and it closes the page'); }
  await p.tap('#bClub'); await p.waitForSelector('[data-page="club"]:not([hidden])'); await p.tap('#back'); await p.waitForSelector('[data-page="home"]:not([hidden])');
  await teeOff(p, 8); await pic('tee'); const map = () => p.evaluate(() => document.getElementById('map').classList.contains('big')), at = await p.locator('#bMap').boundingBox(), deck = await p.locator('#deck').boundingBox(); must(at.x < 40 && at.y + at.height <= deck.y && deck.y - at.y < 80, 'the map button is at the bottom left, above the club'); await p.tap('#bMap'); must(await map(), 'it opens the map'); await p.tap('#bMap'); must(!await map(), 'and closes it'); const box = await p.locator('#swing').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await swing(p, .6, () => p.mouse.down(), () => p.mouse.up()); await p.waitForFunction(() => G.debug.get().P.strokes > 0); must(true, 'the Swing button swings'); await c.close();
};

const offline = async (browser, port) => {
  const { c, p } = await visit(browser, port, 'offline', { viewport:{ width:640, height:400 } }); await p.waitForFunction(() => navigator.serviceWorker.controller); const had = errors.length;
  await c.setOffline(true); await p.reload(); await ready(p); await run(p); await teeOff(p, 7); must((await state(p)).course === 7, 'without a connection the game starts, also on a course that was not opened before');
  errors.splice(had); await c.close();   // a page that can't reach the server says so in the console
};

const update = async () => {                 // a new version where one file has changed: only that one is fetched. Under a name that is not localhost, where every file is always fetched
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-root-')), home = path.join(__dirname, '..'), port = await new Promise(f => { const q = require('net').createServer().listen(0, '127.0.0.1', () => { const n = q.address().port; q.close(() => f(n)); }); }), at = `http://golf.test:${port}`; let asked = [];
  for (const f of ['index.html', 'sw.js', 'app.webmanifest', 'js', 'css', 'fonts', 'icons', 'tools/version.js']) fs.cpSync(path.join(home, f), path.join(root, f), { recursive:true });
  const s = create({ page:files({ root, origin:at }), data:path.join(root, 'data'), origin:at }); s.server.prependListener('request', r => asked.push(r.url)); await new Promise(f => s.server.listen(port, '127.0.0.1', f));
  const b = await launch([`--unsafely-treat-insecure-origin-as-secure=${at}`, '--host-resolver-rules=MAP golf.test 127.0.0.1']);
  try {
    const c = await b.newContext({ viewport:{ width:390, height:300 } }), p = await c.newPage(); p.setDefaultTimeout(80000); await p.goto(at + '/'); const has = v => p.waitForFunction(v => navigator.serviceWorker.controller?.scriptURL.endsWith('sw.js?v=' + v), v), v = await p.evaluate(() => G.net.v); await has(v);
    must(asked.some(u => u.includes('js/more.js?v=')), 'the first time every file is fetched');
    fs.appendFileSync(path.join(root, 'js/words.js'), '\nG.updated = 1;\n'); require('child_process').execFileSync('node', [path.join(root, 'tools/version.js')]); asked = []; await p.reload(); await has(v + 1);
    const files = [...new Set(asked.map(u => u.split('?')[0]).filter(u => /\.(js|css|woff2)$/.test(u)))].sort().join(); must(files === '/js/words.js,/sw.js', 'a new version fetches only the file that has changed: ' + files);
    let left; for (let i = 0; i < 100; i++) { left = (await p.evaluate(() => caches.keys())).join(); if (left === 'golf-files-' + (v + 1)) break; await p.waitForTimeout(100); } must(left === 'golf-files-' + (v + 1), 'the version before is removed: ' + left); await c.setOffline(true); await p.reload(); must(await p.waitForFunction(() => typeof G !== 'undefined' && G.start && G.updated).then(() => p.evaluate(() => G.updated === 1 && G.net.v)) === v + 1, 'and it starts without a connection');
    must(await p.evaluate(() => new Promise(f => { const t = setTimeout(() => f('no answer'), 30000), W = Worker; let alone = 0; window.Worker = function (...a) { const w = new W(...a); w.addEventListener('error', () => alone++); return w; }; G.field.done = j => { clearTimeout(t); f(alone ? 'the worker failed' : j.score > 0); }; G.need(5).then(() => G.field.ask({ id:'x', i:0, course:5, n:2, seed:3, tee:1, wind:{ x:0, z:0 }, skill:1, rival:0, luck:4 })); })) === true, 'also the worker that plays for the computer\'s players');
    await c.setOffline(false); const evil = await c.newPage(); await evil.goto(at + '/visits'); const got = await evil.evaluate(async () => { window.hit = []; const why = new Set(); document.addEventListener('securitypolicyviolation', v => why.add(v.effectiveDirective)); const d = document.createElement('div'); d.innerHTML = '<img src="nothing" onerror="hit.push(1)">'; const e = document.createElement('script'); e.textContent = 'hit.push(2)'; document.body.append(d, e); await fetch('https://example.invalid/').then(() => hit.push(3), () => {}); await new Promise(f => setTimeout(f, 500)); return hit.join() + '|' + [...why].sort().join(); });
    must(got === '|connect-src,img-src,script-src-attr,script-src-elem', 'a script that was sneaked in does not run on a page of the server, and can send nothing elsewhere: ' + got);
    const r = await fetch(`http://127.0.0.1:${port}/js/words.js?v=00000000`); must(r.headers.get('cache-control') === 'no-cache', 'a file with the wrong mark is not kept');
  } finally { await b.close(); await s.stop(); fs.rmSync(root, { recursive:true, force:true }); }
};

const courses = async (browser, port) => {   // one course at the start, and the others when they are needed
  const { c, p, pic } = await visit(browser, port, 'courses', { viewport:{ width:640, height:400 }, serviceWorkers:'block' }), files = () => p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map(r => r.name.match(/js\/([a-z]+)\.js/)?.[1]))].filter(f => G.LIST.some(c => c.file === f)).join());
  must(await files() === 'carlskrona', 'only the chosen course is fetched at the start'); const had = errors.length;
  const pick = async kind => { await p.click('#bSolo'); await p.click(`#soloP button >> nth=${kind}`); await p.click('#course [data-i="5"]'); await p.click('#start'); };
  await p.route('**/js/ronneby.js*', r => r.abort()); await pick(0); await p.waitForFunction(() => /Ronneby could not be loaded/.test(document.getElementById('netE').innerText)); await pic('failed');
  must((await state(p)).phase === 'menu' && !await p.evaluate(() => G.debug.get().R) && await p.isHidden('#fail'), 'a course that can\'t be fetched leads back to the menu, with a reason'); errors.splice(had);
  await p.unroute('**/js/ronneby.js*'); await pick(2); await until(p, 'aim'); must((await state(p)).course === 5, 'and it can be tried again');
  await p.waitForFunction(() => G.debug.get().R.field.filter(f => f.scores[0] > 0).length === 6); must(await files() === 'carlskrona,ronneby', 'the computer\'s players play the new course too'); await c.close();
};

const lessons = async (browser, port) => {   // someone new: three lessons, each repeated until it is done, and nothing saved
  const { c, p, pic } = await visit(browser, port, 'lessons', { viewport:{ width:390, height:760 }, hasTouch:true, isMobile:true }), text = () => p.textContent('#teach'), says = r => p.waitForFunction(q => new RegExp(q).test(document.getElementById('teach').textContent), r);
  const go = async (sec, tap, text) => { await p.evaluate(on => { window.tapAtLine = on; }, tap); await swing(p, sec, () => p.evaluate(() => G.debug.press()), () => p.evaluate(() => G.debug.release())); return p.waitForFunction(q => G.debug.get().phase === 'rest' && new RegExp(q).test(document.getElementById('teach').textContent), text || '').then(() => true, () => false); };   // the text comes one step of the clock after the ball has stopped, so both are waited for at once
  const mark = () => p.evaluate(() => { const v = (parseFloat(document.getElementById('mPin').style.bottom) / 100 * 1.48 - .36), k = v < 1 ? v ** (1 / 1.35) : v; return k * (G.play.club.putter || G.play.club.touch ? 1.5 : 1.25); });
  await pic('menu'); await p.click('#bTeach'); await until(p, 'aim'); must(/1 of 3/.test(await text()) && await p.isVisible('#mPin'), 'a new player is offered lessons, and the first begins'); await pic('swing');
  must(await go(1, false, 'second press.*Try again'), 'without the second press the lesson says what was missing'); await pic('missed'); await until(p, 'aim'); await go(1.2, true); await until(p, 'aim'); must(/2 of 3/.test(await text()), 'a good swing leads on to the chip'); await pic('chip');
  await go(await mark(), true); await pic('chipped'); await until(p, 'aim'); if (/2 of 3/.test(await text())) { await go(await mark(), true); await until(p, 'aim'); } must(/3 of 3/.test(await text()), 'letting go at the mark puts the chip on the green'); await pic('putt');
  await go(await mark(), false); await until(p, 'aim', 'taught'); if ((await state(p)).phase === 'aim') { await go(await mark(), false); } await until(p, 'taught'); await pic('end'); await p.click('#teachGo'); await until(p, 'menu');
  must(await p.isHidden('#rowN') && await p.isHidden('#rowR') && !await p.evaluate(() => G.book.open().length), 'afterwards the menu is back, and nothing is saved as a round'); await c.close();
};

const online = async (browser, port) => {    // two friends in one game, and the pages that need the server
  const small = { viewport:{ width:640, height:400 } }, [a, b] = await Promise.all(['host', 'friend'].map(n => visit(browser, port, n, small)));
  await a.p.click('#bMulti'); await a.p.click('#bNet'); await a.p.fill('#meN', 'Anna'); await a.p.click('#netFill button >> nth=0'); await a.p.click('#start'); await a.p.click('#course [data-i="2"]'); await a.p.click('#start');
  await a.p.waitForFunction(() => /\w{4}-\w{4}/.test(document.getElementById('roomCode').textContent)); const code = await a.p.textContent('#roomCode');
  await b.p.click('#bMulti'); await b.p.click('#bJoin'); await b.p.fill('#meN', 'Bo'); await b.p.fill('#netCode', code); await b.p.click('#start'); await a.p.waitForFunction(() => /Bo/.test(document.getElementById('roomWho').textContent)); must(true, 'a friend joins with the code');
  await a.pic('room'); await a.p.click('#roomGo'); await Promise.all([a, b].map(q => until(q.p, 'aim'))); must((await state(b.p)).course === 2, 'the host starts, and both stand on the tee');
  await swing(a.p, .8, () => a.p.keyboard.down('Space'), () => a.p.keyboard.up('Space')); await b.p.waitForFunction(() => { const f = G.debug.get().R.field.find(f => f.name === 'Anna'); return f?.net?.strokes > 0 || G.debug.get().R.net.reels.length > 0; }); must(true, 'the friend is told of the shot');
  await a.p.reload(); await a.p.waitForFunction(() => typeof G !== 'undefined' && G.debug?.get().R); await run(a.p); await until(a.p, 'aim'); must((await state(a.p)).strokes > 0, 'after a reload the game goes on by itself'); await Promise.all([a, b].map(q => q.c.close()));
};

const friends = async (browser, port) => {   // two who play together become friends, and one invites the other from the waiting room
  const small = { viewport:{ width:390, height:760 } }, [a, b] = await Promise.all(['anna', 'bo'].map(n => visit(browser, port, n, small))), text = (q, id) => q.p.textContent(id), has = (q, id, w) => q.p.waitForFunction(([id, w]) => { G.friends.look(); return new RegExp(w).test(document.querySelector(id).textContent); }, [id, w], { polling:500 }), home = async q => { while (await q.p.isVisible('#back')) { await q.p.click('#back'); await q.p.waitForTimeout(250); } };
  const game = async () => { await home(a); await a.p.click('#bMulti'); await a.p.click('#bNet'); await a.p.fill('#meN', 'Anna'); await a.p.click('#start'); await a.p.click('#course [data-i="2"]'); await a.p.click('#start'); await a.p.waitForSelector('#roomCode', { visible:true }); return text(a, '#roomCode'); };
  const code = await game(); await b.p.click('#bMulti'); await b.p.click('#bJoin'); await b.p.fill('#meN', 'Bo'); await b.p.fill('#netCode', code); await b.p.click('#start');
  await has(a, '#roomPals', 'New friends.*Bo'); await a.p.click('#roomPals [data-pal=ask]'); await has(a, '#roomPals', 'Asked'); await has(b, '#roomPals', 'Anna wants to be your friend'); await b.pic('asked'); await b.p.click('#roomPals [data-pal=yes]'); await has(a, '#roomPals', '^$'); must(true, 'two in the same game become friends');
  await home(b); const next = await game(); must(next !== code, 'a new game'); await has(a, '#roomPals', 'Invite friends.*Bo.*Has the game open'); await a.pic('invite'); await a.p.click('#roomPals [data-pal=invite]'); await has(a, '#roomPals', 'Invited');
  await has(b, '#calls', 'Anna invites you to a game'); await b.pic('invited'); await b.p.waitForTimeout(600); await b.p.click('#calls [data-pal=join]'); await has(a, '#roomWho', 'Bo'); await b.p.waitForSelector('#roomCode', { visible:true }); must(await text(b, '#roomCode') === next, 'an invitation on the first page leads straight to the waiting room');
  await home(b); await b.p.click('#bMulti'); await b.p.click('#bPals'); await has(b, '#palL', 'Anna'); await b.p.click('#palNew'); await b.p.waitForSelector('#palQ svg'); await b.pic('friends'); const link = await text(b, '#palC');
  const c = await visit(browser, port, 'cia', small); await c.p.goto(`http://localhost:${port}/#` + link.replace(/-/g, '')); await has(c, '#palAsk', 'Become friends with Bo'); await c.pic('link'); await c.p.fill('#meN', 'Cia'); await c.p.click('#palAsk [data-pal=use]'); await has(c, '#palL', 'Bo'); await has(b, '#palL', 'Cia'); must(true, 'a link makes friends too');
  await b.p.click('#palL [data-pal=remove]'); await b.p.click('#palL .sure'); await b.p.waitForFunction(() => document.querySelectorAll('#palL li').length === 1); must(true, 'a friend can be removed');
  must(await b.p.evaluate(() => { const { play, friends:F, pals } = G, was = [play.R, play.cardMode, F.now], see = () => { pals.card(); return document.getElementById('cardPals').textContent; }; play.R = { net:{ code:'X' }, field:[{ net:true, rival:101, name:'Dan' }, { net:true, rival:102, name:'Eva' }, { rival:3, name:'Bruno' }] }; F.now = { ...F.now, code:'X', here:{ 2:1 } }; play.cardMode = 'over'; const over = see(); play.cardMode = 'next'; const next = see(); [play.R, play.cardMode, F.now] = was; pals.card(); return /Dan.*Add as friend/.test(over) && !/Eva|Bruno/.test(over) && !next; }), 'after a game, those who are not friends yet can be asked'); await Promise.all([a, b, c].map(q => q.c.close()));
};

const servers = async (browser, port) => {   // another server is added by its address and password, and a link to a game there leads others to it. What belongs to each stays apart
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-far-')), far = create({ data:dir, name:'Bo\'s <i>golf</i>', password:'birdie åtta', allow:`http://localhost:${port}` }); await new Promise(f => far.server.listen(0, '127.0.0.1', f)); const at = `http://localhost:${far.server.address().port}`, small = { viewport:{ width:390, height:560 } };
  try {
    const [{ c, p, pic }, b] = await Promise.all(['servers', 'guest'].map(n => visit(browser, port, n, small))), had = errors.length, open = async (q, w) => { await q.waitForFunction(w => !document.querySelector('[data-page=multi]').hidden && G.net.on && G.net.at === w, w); await ready(q); };
    await p.click('#bMulti'); await p.click('#bSrv'); await pic('list'); await p.fill('#srvA', at + '/'); await p.click('#srvGo'); await p.waitForFunction(() => !document.getElementById('srvPB').hidden); await p.fill('#srvP', 'bogey'); await p.click('#srvGo'); await p.waitForFunction(() => /not right/.test(document.getElementById('netE').textContent)); await pic('password'); must(await p.evaluate(() => G.net.at === ''), 'a wrong password does not lead in');
    await p.fill('#srvP', 'birdie åtta'); await p.click('#srvGo'); await open(p, at); must(await p.textContent('#srvNow') === 'Bo\'s igolf/i', 'the right one does, and the name of the server holds no piece of a page: ' + await p.textContent('#srvNow')); await pic('multi');
    await p.click('#bNet'); await p.fill('#meN', 'Anna'); await p.click('#start'); await p.click('#course [data-i="2"]'); await p.click('#start'); await p.waitForSelector('#roomCode', { visible:true }); const code = (await p.textContent('#roomCode')).replace('-', ''), link = await p.evaluate(() => location.href); must(far.games.has(code) && link.endsWith(`#${code}@${at}`), 'a game on the other server: ' + link);
    await b.p.goto(link); await b.p.waitForFunction(() => /This invitation is for a game on/.test(document.getElementById('srvN').textContent) && document.querySelector('[data-page=servers]').offsetParent); await b.pic('invited'); must(await b.p.evaluate(() => G.net.at === ''), 'a link to a server that is not known asks first'); await b.p.click('#srvGo'); await b.p.waitForSelector('#srvP', { visible:true }); await b.p.fill('#srvP', 'birdie åtta'); await b.p.click('#srvGo');
    await b.p.waitForFunction(() => document.querySelector('[data-page=join]')?.offsetParent && document.getElementById('netCode').value); await ready(b.p); await b.p.fill('#meN', 'Bo'); await b.p.click('#start'); await p.waitForFunction(() => /Bo/.test(document.getElementById('roomWho').textContent)); must(true, 'and leads into the game when the password is right'); await b.c.close();
    while (await p.isVisible('#back')) { await p.click('#back'); await p.waitForTimeout(250); } await p.click('#bMulti'); must(/Your online games/.test(await p.textContent('#netMine')), 'the game is in the list there'); await p.click('#bSrv'); await pic('two'); await p.click('#srvL li:first-child [data-do=use]'); await open(p, ''); must(!await p.textContent('#netMine') && await p.evaluate(() => G.net.mine().length === 0), 'and not on the page\'s own server');
    await p.click('#bSrv'); await p.click('#srvL [data-do=drop]'); await p.click('#srvL .sure'); await p.waitForFunction(() => document.querySelectorAll('#srvL li').length === 1); must(await p.evaluate(() => !Object.keys(localStorage).some(k => k.includes('@'))), 'a server that is removed leaves nothing behind');
    errors.splice(had, errors.length, ...errors.slice(had).filter(e => !/40[13]|localStorage.*denied/.test(e))); await c.close();   // a wrong password is also said in the console
  } finally { await far.stop(); fs.rmSync(dir, { recursive:true, force:true }); }
};

const locked = async browser => {            // the page's own server has a password: a friend who opens a link is asked for it, and lands in the game. Everything else can be played without
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-shut-')), own = create({ page:files(), data:dir, name:'Annas golf', password:'mulligan' }); await new Promise(f => own.server.listen(0, '127.0.0.1', f)); const port = own.server.address().port, had = errors.length;
  try {
    const g = await (await fetch(`http://localhost:${port}/api/games`, { method:'POST', headers:{ 'content-type':'application/json', 'x-golf-key':'mulligan' }, body:JSON.stringify({ name:'Anna', cfg:{ course:2, level:1, tee:1, holes:[0], fill:false } }) })).json();
    const { c, p, pic } = await visit(browser, port, 'locked', { viewport:{ width:390, height:560 } }); await p.click('#bMulti'); await p.waitForFunction(() => /has a password/.test(document.getElementById('netOff').textContent)); must(!await p.isVisible('#gNet') && await p.isVisible('#bHere'), 'without the password there is still a game to play'); await pic('multi');
    const link = `http://localhost:${port}/#${g.code}`, q = await c.newPage(); let lost = 0; q.setDefaultTimeout(80000); await q.route('**/api/hello', r => lost++ ? r.continue() : r.abort('connectionreset')); await q.goto(link); await q.waitForSelector('#srvP', { visible:true }); await q.close(); must(lost > 1, 'a link asks for the password, also when the first question to the server is lost');
    await p.goto(link); await p.waitForSelector('#srvP', { visible:true }); await p.waitForTimeout(400); await pic('asks'); await p.fill('#srvP', 'mulligan'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('[data-page=join]')?.offsetParent && document.getElementById('netCode').value); await ready(p); await p.fill('#meN', 'Bo'); await p.click('#start'); await p.waitForSelector('#roomCode', { visible:true }); must(/Anna.*Bo/.test(await p.textContent('#roomWho')), 'with it the link leads into the game');
    await c.close(); errors.splice(had, errors.length, ...errors.slice(had).filter(e => !/40[13]|CONNECTION_RESET/.test(e)));
  } finally { await own.stop(); fs.rmSync(dir, { recursive:true, force:true }); }
};

const onFiles = async work => {               // the game on a web server that only has files, as on GitHub
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-moved-')), out = path.join(dir, 'out'), had = errors.length; require('child_process').execFileSync('node', [path.join(__dirname, '../tools/pages.js'), out]); const TYPE = { html:'text/html', js:'text/javascript', css:'text/css', png:'image/png', woff2:'font/woff2', webmanifest:'application/manifest+json' };
  const web = require('http').createServer((r, a) => { const u = decodeURI(r.url.split('?')[0]), f = path.join(out, u.replace(/^\/golf\//, '') || 'index.html'); if (!u.startsWith('/golf/') || !f.startsWith(out + path.sep) || !fs.existsSync(f)) { a.writeHead(404); return a.end('no'); } a.writeHead(200, { 'content-type':TYPE[f.split('.').pop()] || 'text/plain' }); a.end(fs.readFileSync(f)); }); await new Promise(f => web.listen(0, '127.0.0.1', f));
  const there = `http://localhost:${web.address().port}/golf`;
  try { await work({ there, dir }); errors.splice(had, errors.length, ...errors.slice(had).filter(e => !/404|CONNECTION_RESET|INTERNET_DISCONNECTED|localStorage.*denied/.test(e)));
  } finally { web.closeAllConnections(); web.close(); fs.rmSync(dir, { recursive:true, force:true }); }
};
const front = browser => onFiles(async ({ there, dir }) => {   // the server's own address, where the game was played before: it leads to the game, which offers to connect, and the old copy in the browser is gone
  const one = async (o, port = 0) => { const s = create({ data:path.join(dir, 'data'), ...o }); await new Promise(f => s.server.listen(port, '127.0.0.1', f)); return s; }; let s = await one({ page:files() }); const port = s.server.address().port, from = `http://localhost:${port}`;
  try {
    const { c, p, pic } = await visit(browser, port, 'front', { viewport:{ width:390, height:620 } }); await p.waitForFunction(() => navigator.serviceWorker.controller); await s.stop(); s = await one({ game:there }, port);
    await p.goto(from + '/'); await p.waitForURL(there + '/'); await p.waitForSelector('#srvGo', { visible:true }); await p.waitForFunction(() => !document.querySelector('#srvL li')); await pic('arrives'); must(/You came here from localhost/.test(await p.textContent('#srvN')) && await p.inputValue('#srvA') === from.slice(7), 'the server leads to the game, and the game asks before it connects');
    await p.click('#srvGo'); await p.waitForFunction(at => typeof G !== 'undefined' && G.net?.at === at && G.net.on, from); await ready(p); await p.waitForSelector('#bNet', { visible:true }); must(!await p.evaluate(() => location.hash), 'and then online play is there');
    const q = await c.newPage(); q.setDefaultTimeout(80000); await q.goto(from + '/visits'); let left; for (let i = 0; i < 100; i++) { left = await q.evaluate(async () => (await caches.keys()).length + (await navigator.serviceWorker.getRegistrations()).length); if (!left) break; await q.waitForTimeout(100); } must(!left, 'the old copy of the game is gone from the browser'); await q.goto(from + '/'); await q.waitForURL(there + '/**'); await q.close(); await c.close();
    const d = await visit(browser, port, 'front', {}, '/#ABCD2345'); await d.p.waitForSelector('#srvGo', { visible:true }); must(/This invitation is for a game on/.test(await d.p.textContent('#srvN')), 'an invitation comes along'); await d.c.close();
  } finally { await s.stop(); }
});
const alone = browser => onFiles(async ({ there }) => {   // it plays, says that there is no server, and starts without a connection
    const c = await browser.newContext(); await c.addInitScript(() => localStorage['islands-settings'] ||= JSON.stringify({ qual:0, sound:0, level:1, course:3 }));
    const q = await c.newPage(); q.setDefaultTimeout(80000); q.on('pageerror', e => errors.push('files: ' + e.message)); const csp = []; q.on('console', m => /Content Security/.test(m.text()) && csp.push(m.text())); await q.goto(there + '/'); await ready(q); await q.click('#bMulti'); await q.waitForFunction(() => /No server is needed here/.test(document.getElementById('netOff').textContent)); must(await q.textContent('#srvNow') === 'Add a server' && !await q.evaluate(() => G.net.servers().length), 'and it is not in the list of servers'); must(await q.isVisible('#bHere') && await q.isVisible('#bSrv') && !await q.isVisible('#gNet'), 'a page without a server says so, and the rest is there'); await q.waitForFunction(() => navigator.serviceWorker.controller);
    must(!csp.length, 'the rules in the page let the game through' + (csp[0] ? ': ' + csp[0] : '')); await c.setOffline(true); await q.reload(); await ready(q); must(true, 'and it starts without a connection'); await c.close();
});

const pages = async (browser, port) => {     // every page of the menu opens
  const { c, p, pic } = await visit(browser, port, 'pages', { viewport:{ width:900, height:600 } }), at = n => p.waitForSelector(`[data-page="${n}"]:not([hidden])`), home = async () => { while (await p.isVisible('#back')) await p.click('#back'); await at('home'); };
  await p.click('#bClub'); await at('club'); await p.waitForFunction(() => (document.getElementById('houseB').textContent + document.getElementById('houseN').textContent).length > 20); await pic('club'); await home();
  for (const [k, n] of [[1, 'foes'], [3, 'tour'], [4, 'away']]) { await p.click('#bSolo'); await p.click(`#soloP button >> nth=${k}`); await at(n); await pic(n); await home(); }
  await p.click('#bMulti'); await p.click('#bHere'); await at('here'); await home(); await p.click('#bMulti'); await p.click('#bMnew'); await at('mnew'); await p.fill('#meN', 'Anna'); await p.click('#start'); await at('month'); await p.waitForFunction(() => /\w{4}/.test(document.getElementById('monthCode').textContent)); await pic('month'); await home();
  await p.click('#bHelp'); await p.click('#bLink'); await at('devices'); await p.click('#devNew'); await p.waitForFunction(() => /D-\w{4}/.test(document.getElementById('devC').textContent)); await pic('devices'); await home(); must(true, 'every page of the menu opens, and a tour and a device code can be made');
  await p.click('#bSolo'); await p.click('#soloP button >> nth=4'); await p.click('#start'); await at('round'); await p.click('#start'); await until(p, 'aim'); must((await state(p)).course === 9, 'the away match begins at Möre'); await p.waitForFunction(() => JSON.parse(localStorage['golf-counted'] || '[]').length === 1);
  const q = await c.newPage(); q.on('pageerror', e => errors.push('visits: ' + e.message)); q.setDefaultTimeout(20000); await q.goto(`http://localhost:${port}/visits#` + fs.readFileSync(path.join(data, 'visits-key.txt'), 'utf8').trim()); await q.waitForSelector('#all:not([hidden])'); must(/Möre1/.test(await q.textContent('#course')) && +await q.textContent('#tiles b') > 0, 'the round and the visitor are counted, and the owner can see it'); must(/unique this week/.test(await q.textContent('#uniq')) && +await q.textContent('#uniq div:nth-child(2) b') > 0 && /Player 1.*Playing/.test(await q.textContent('#players')), 'the owner sees unique players, and today\'s by number'); if (PICS) await q.screenshot({ path:path.join(PICS, 'visits.png'), fullPage:true });
  must(await p.evaluate(() => { const f = (...a) => Object.values(G.net.fresh(...a)).map(Number).join(''); return /^\d{4}-\d\d-\d\d$/.test(localStorage['golf-seen']) && [f(null, '2026-12-26', false), f(null, '2026-12-26', true), f('2026-12-26', '2026-12-27', true), f('2026-12-27', '2026-12-28', true), f('2026-12-31', '2027-01-01', true)].join(); }) === '111,110,000,100,010', 'the browser knows if it is new this week, this month or ever'); must(/golf_playing\{kind="\w+"\} [1-9]/.test(metrics()), 'whoever has a round on the screen counts as playing'); await c.close();
};

const crowd = async (browser, port) => {     // the crowd at a missed putt: when the ball goes past the hole, or when it stops short of it
  const { c, p } = await visit(browser, port, 'crowd', { viewport:{ width:390, height:300 } }); await p.click('#bTeach'); await until(p, 'aim');
  const { out:seen, lips, tap } = await p.evaluate(() => {
    const D = G.debug, pin = D.get().hole.pin, far = () => Math.hypot(D.get().st.x - pin.x, D.get().st.z - pin.z), on = f => { for (let i = 0; i < 3000 && !f(D.get()); i++) D.tick(1 / 60, 1); }; let oh = [];
    G.debug.manual = true; window.holdFor = 99; G.play.R.lesson = null; const draw = G.scene.render; G.scene.render = () => {}; G.crowd.on = true; G.crowd.react = k => { oh.push({ k, t:D.get().st.t }); };
    const out = [[3, 0, .5], [3, .12, 1.25], [4.5, .05, 1.1], [5.5, .03, 1.1]].map(([from, off, hold]) => {
      D.put(pin.x, pin.z + from); G.play.dir = off; oh = []; on(g => g.phase === 'aim'); D.press(); on(g => g.phase === 'back' && g.t >= hold); D.release(); let near = 99, at = 0; on(g => { if (g.phase === 'flight' && far() < near) { near = far(); at = g.st.t; } return g.phase === 'rest'; });
      return { near, at, end:D.get().st.t, left:far(), oh }; }); 
    const lip = (from, hold, club) => { D.put(pin.x, pin.z + from); G.play.dir = 0; oh = []; on(g => g.phase === 'aim'); if (club) { G.play.club = club; G.golfer.setClub(club); } D.press(); on(g => g.phase === 'back' && g.t >= hold); D.release(); on(g => g.phase === 'flight'); D.tick(1 / 60, 10); D.get().st.ev.push({ type:'lip', v:0, x:0, y:0, z:0 }); D.tick(1 / 60, 1); const r = [D.get().phase, ...oh.map(o => o.k)].join(); on(g => g.phase === 'rest'); return r + ',' + oh.filter(o => o.k === 'oh').length; };   // a real one depends on chance, so it is said to have happened
    const lips = [lip(3, .8), lip(7, .3, G.CLUBS.find(c => c.chip))]; 
    const R = G.play.R, one = R.players[0], tap = {}, alone = n => { let shots = 0, last = ''; on(g => { if (g.phase === 'flight' && last !== 'flight') shots++; last = g.phase; if (g.phase === 'back') D.press(); return one.holed || n-- < 0; }); return [one.holed, shots, one.strokes].join(); };
    const said = n => { D.put(pin.x, pin.z + .25, n - 1); return document.getElementById('toast').textContent; }, par = D.get().hole.par; tap.said = [par - 1, par, par + 2, par + 4].map(said).join('|'); tap.want = `Tapping in for birdie|Tapping in for par|Tapping in for double bogey|Tapping in for ${par + 4} strokes`;
    D.put(pin.x, pin.z + .25); tap.near = alone(600); tap.look = [G.play.shot.look.tap, G.play.shot.look.re.length].join(); one.holed = false; one.scores.length = 0; D.put(pin.x, pin.z + .35); on(g => g.t > 3); tap.far = D.get().phase; tap.usual = !G.golfer.look.tap;
    const two = { ...one, id:one.id + 1, name:'Kim', scores:[], log:[], ball:{ x:pin.x, z:pin.z + 9 }, holed:false }; R.players.push(two); D.put(pin.x, pin.z + .2); tap.first = D.get().P === one; tap.name = document.getElementById('toast').textContent; tap.group = alone(600); R.players.pop();
    G.scene.render = draw; return { out, lips, tap };
  });
  const [short, ...past] = seen, one = s => s.oh.length === 1 && s.oh[0].k === 'oh'; must(one(short) && short.oh[0].t >= short.end - .05, 'a putt that stops short: the crowd sighs when it stops');
  must(past.every(s => s.left > s.near + .3 && s.oh[0]?.k === 'oh' && s.oh[0].t - s.at < .2 && s.end - s.oh[0].t > 1 && s.oh.filter(o => o.k === 'oh').length === 1), 'a putt that goes past: they sigh once, as it passes ' + JSON.stringify(past.map(s => [s.at, s.oh.map(o => o.t), s.end])));
  must(tap.near === 'true,1,2' && tap.far === 'aim', 'a ball right by the hole is tapped in by itself, also if a button is pressed, and one further away is not ' + JSON.stringify(tap)); must(tap.said === tap.want && /^\S.* taps in for \S/.test(tap.name), 'a line says what the tap-in is for: ' + tap.said + '|' + tap.name); must(tap.look === 'true,0' && tap.usual, 'a tap-in is made in passing and without a fist pump, and a longer putt as usual'); must(tap.first && tap.group === 'true,1,2', 'in a group the one with a tap-in finishes first');
  must(lips.every(l => l === 'flight,oh,1'), 'a putt or a chip that lips out: they sigh at once ' + lips.join(' | '));
  await p.waitForFunction(() => { const S = G.scene; S.path = [0, 2, 4, 6, 8].map(t => ({ x:t, y:1, z:0, t })); S.pathT = 8; G.debug.draw(); const c = S.trail.geometry.attributes.color, a = S.path.map((_, i) => c.getW(i * 2)); return a.length === 4 && a[0] < .01 && a[3] === 1 && a.every((v, i) => !i || v > a[i - 1]); }); must(true, 'the tracer fades from its oldest end, and what is too old is gone'); await c.close();
};

const swedish = async (browser, port) => {   // on a Swedish device: every text has its Swedish and fits on a phone, and the language can be changed
  const { c, p, pic } = await visit(browser, port, 'swedish', { locale:'sv-SE', reducedMotion:'reduce', viewport:{ width:390, height:760 }, hasTouch:true, isMobile:true }), at = n => p.waitForSelector(`[data-page="${n}"]:not([hidden])`), home = async () => { while (await p.isVisible('#back')) await p.click('#back'); await at('home'); };
  const look = async k => { await pic(k); const out = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.offsetParent && !e.closest('.scroll,.sr,svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && getComputedStyle(e).visibility !== 'hidden' && (e.getBoundingClientRect().right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')).map(e => e.id + ' ' + e.textContent.trim().slice(0, 60))); if (out.length) throw new Error(`Not so: the texts fit (${k}): ${out.join(' | ')}`); };
  must(await p.evaluate(() => document.documentElement.lang === 'sv' && document.getElementById('bSolo').textContent.includes('En spelare')), 'a Swedish device gets Swedish'); await look('home');
  await p.click('#bBook'); await look('book'); await p.keyboard.press('Escape'); await p.click('#bHelp'); await look('help'); await p.keyboard.press('Escape'); await p.click('#bClub'); await at('club'); await p.waitForFunction(() => document.getElementById('houseN').textContent.length > 20); await look('club'); await home();
  await p.click('#bSolo'); await at('solo'); await look('solo'); await home(); for (const [k, n] of [[1, 'foes'], [3, 'tour'], [4, 'away']]) { await p.click('#bSolo'); await p.click(`#soloP button >> nth=${k}`); await at(n); await look(n); await home(); }
  await p.click('#bMulti'); await at('multi'); await look('multi'); await p.click('#bHere'); await at('here'); await look('here'); await home(); await p.click('#bMulti'); await p.click('#bMnew'); await at('mnew'); await look('mnew'); await p.fill('#meN', 'Anna'); await p.click('#start'); await at('month'); await p.waitForFunction(() => /\w{4}/.test(document.getElementById('monthCode').textContent)); await look('month'); await home();
  await p.click('#bHelp'); await p.click('#bLink'); await at('devices'); await look('devices'); await home();
  await p.click('#bSolo'); await p.click('#soloP button >> nth=2'); await at('course'); await look('course'); await p.click('#course [data-i="4"]'); await at('round'); await look('round'); await p.click('#start'); await until(p, 'aim'); await look('tee'); must(/^Hål 1$/.test(await p.textContent('#holeName')) && /Slag 1, tee/.test(await p.textContent('#pShot')), 'the first tee is in Swedish');
  await p.evaluate(() => document.getElementById('bCard').click()); await look('card'); await p.click('#cardGo'); await swing(p, .8, () => p.evaluate(() => G.debug.press()), () => p.evaluate(() => G.debug.release())); await p.waitForFunction(() => G.debug.get().P.strokes > 0); await until(p, 'aim'); await look('second');
  await putt(p); await until(p, 'aim'); await look('green'); const missing = await p.evaluate(() => [...G.missing]); must(!missing.length, 'no text on the way was without its Swedish' + (missing.length ? ': ' + missing.join(' | ') : ''));
  await p.reload(); await ready(p); await p.click('#bHelp'); await p.click('#lang0'); await p.waitForFunction(() => document.documentElement.lang === 'en'); await ready(p); must(/Single player/.test(await p.textContent('#bSolo')) && await p.evaluate(() => G.book.open().length === 1), 'English can be chosen instead, and the round is still there'); await c.close();
};

const launch = (more = []) => chromium.launch({ ...(process.env.CHROME ? { executablePath:process.env.CHROME } : { channel:'chrome' }), args:[...(process.env.GPU ? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), ...more] });
(async () => {
  const s = create({ page:files(), data }); metrics = s.metrics; s.server.prependListener('request', r => { const [, f, q] = /^\/((?:js|css)\/[a-z]+\.(?:js|css))(?:\?v=(.*))?$/.exec(r.url) || []; if (q && q !== mark(f)) errors.push('asked for with the wrong mark: ' + r.url); }); await new Promise(f => s.server.listen(0, '127.0.0.1', f)); const port = s.server.address().port; let bad = 0;
  const browser = await launch();
  try { for (const some of [[computer, phone, offline], [courses, online, pages], [lessons, swedish, crowd], [update, friends, servers], [locked, front, alone]]) for (const r of await Promise.allSettled(some.filter(f => !ONLY || ONLY.split(',').includes(f.name)).map(f => f(browser, port)))) if (r.status === 'rejected') { bad++; console.log('FAILED', r.reason.message); } } finally { await browser.close(); await s.stop(); fs.rmSync(data, { recursive:true, force:true }); }
  for (const e of errors) { bad++; console.log('ERROR IN THE PAGE', e); }
  console.log(bad ? `browser: ${bad} wrong` : 'browser ok'); process.exit(bad ? 1 : 0);
})();
