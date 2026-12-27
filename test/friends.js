// node test/friends.js: friends and invitations: how two become friends, who may invite whom, what each one sees, and what must not work. Run "npm install" in server first.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { create } = require('../server/server.js');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'golf-')), read = f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8');
let s, at, t = Date.now(); const up = async (o = {}) => { s = create({ data, now:() => t, ...o }); await new Promise(f => s.server.listen(0, '127.0.0.1', f)); at = `http://127.0.0.1:${s.server.address().port}/`; };
const post = async (p, b) => { const r = await fetch(at + 'api/' + p, { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify(b) }); return { status:r.status, ...await r.json().catch(() => ({})) }; };
// A browser with its own storage, and only the parts of the game that need no screen
const device = name => {
  const mem = {}, st = { getItem:k => mem[k] ?? null, setItem:(k, q) => mem[k] = String(q), removeItem:k => delete mem[k] }, doc = { visibilityState:'visible', querySelector:() => ({ content:'103' }), addEventListener() {} };
  const G = new Function('localStorage', 'document', 'navigator', 'location', 'window', 'addEventListener', 'fetch', 'setInterval', 'setTimeout', 'WebSocket', 'G0', ['book', 'net', 'league', 'friends', 'link'].map(read).join('\n').replace(/^/, 'const G = G0;\n') + '\nG.net.on = true;\nreturn G;')(st, doc, { userAgent:'iPhone' }, { protocol:'http:', href:at }, {}, () => {}, (u, o) => fetch(at + u, o), () => {}, () => 0, null, { COURSES:Array(10).fill({}), TEES:[1], RIVALS:[1, 2, 3, 4, 5, 6] });
  G.friends.name = () => name; G.friends.called = c => rung.push(name + ' < ' + c.name); return { name, F:G.friends, N:G.net, K:G.link, mem };
};
const rung = [], cfg = { course:4, level:1, tee:0, holes:[0, 1, 2], fill:false }, names = d => d.F.now.friends.map(f => f.name), look = async (...d) => { for (const q of d) await q.F.look(); }, both = async (...d) => { for (let k = 0; k < 3; k++) for (const q of d) { await q.K.sync(); await q.F.look(); } };
(async () => {
  await up(); const anna = device('Anna'), bo = device('Bo'), cia = device('Cia'), dan = device('Dan');
  await look(anna); assert.equal(s.friends.all.size, 0, 'nobody is saved who has not asked for it');
  // from a game that both are in: one asks, the other says yes
  const g1 = await anna.N.create('Anna', cfg); await bo.N.join(g1, 'Bo'); await cia.N.join(g1, 'Cia'); anna.N.code = bo.N.code = cia.N.code = g1;
  await anna.F.ask(g1, 1); assert.deepEqual(anna.F.now.here, { 1:2 }, 'asked'); await look(bo, cia, dan); assert.deepEqual(bo.F.now.asks.map(a => a.name), ['Anna']); assert.deepEqual(bo.F.now.here, { 0:3 }); assert(!bo.F.on(), 'being asked saves nothing'); assert.deepEqual(cia.F.now.asks, []);
  const anId = bo.F.now.asks[0].id; await bo.F.yes(anId); await look(anna); assert.deepEqual([names(anna), names(bo)], [['Bo'], ['Anna']]); assert.deepEqual([anna.F.now.here, bo.F.now.here, bo.F.now.asks], [{ 1:1 }, { 0:1 }, []]);
  // no is no: it does not come back, and the one who asked is not told. If both ask, that settles it
  await anna.F.ask(g1, 2); await look(cia); await cia.F.no(anId); assert.deepEqual(cia.F.now.asks, []); assert(!cia.F.on()); await anna.F.ask(g1, 2); await look(cia, anna); assert.deepEqual(cia.F.now.asks, []); assert.equal(anna.F.now.here[2], 2);
  await cia.F.ask(g1, 0); await look(anna); assert.deepEqual(names(anna), ['Bo', 'Cia']);
  await assert.rejects(dan.F.ask(g1, 0), { status:404 }); assert.deepEqual(names(dan), [], 'someone who is not in the game cannot ask');
  // with a link, for a week. Not with one's own, a wrong one or an old one
  const l = (await anna.F.link()).me.link.code; assert(anna.F.is(l)); assert.equal((await anna.F.link()).me.link.code, l, 'the same link while it is good'); assert.equal(await dan.F.who(l), 'Anna'); assert.deepEqual(names(dan), []); await dan.F.use(l); await dan.F.use(l); await look(anna); assert.deepEqual(names(anna), ['Bo', 'Cia', 'Dan']); await assert.rejects(anna.F.use(l), { status:409 }); await assert.rejects(bo.F.use('FABCDEFGH'), { status:404 });
  // an invitation reaches the friend it is for, once, with what is to be played. Others cannot invite, or see it
  const g2 = await anna.N.create('Anna', cfg); anna.N.code = g2; const id = n => anna.F.now.friends.find(f => f.name === n).id; await look(anna); const boId = id('Bo'); await anna.F.invite(boId, g2); await anna.F.invite(boId, g2); assert.deepEqual(anna.F.now.friends.map(f => f.call), [1, 0, 0]);
  await look(bo, bo, cia, dan); assert.deepEqual(rung, ['Bo < Anna']); assert.deepEqual(bo.F.now.calls.map(c => [c.name, c.code, c.n, c.cfg.course]), [['Anna', g2, 1, 4]]); assert.deepEqual([cia.F.now.calls, dan.F.now.calls], [[], []]);
  await assert.rejects(cia.F.invite(boId, g1), { status:404 }, 'not friends'); await assert.rejects(bo.F.invite(anId, g2), { status:409 }, 'not in that game');
  await bo.N.join(g2, 'Bo'); bo.N.code = g2; await look(bo, anna); assert.deepEqual(bo.F.now.calls, [], 'it is gone when the friend is in'); assert(anna.F.now.friends.find(f => f.name === 'Bo').in);
  await anna.F.invite(id('Cia'), g2); await look(cia); await cia.F.no(anId, g2); assert.deepEqual(cia.F.now.calls, []); await look(anna); assert.equal(anna.F.now.friends.find(f => f.name === 'Cia').call, 2, 'the answer was no');
  await anna.F.invite(id('Dan'), g2); await look(dan); assert.equal(dan.F.now.calls.length, 1); s.games.get(g2).started = true; await look(dan); assert.deepEqual(dan.F.now.calls, [], 'gone when the game begins'); await assert.rejects(anna.F.invite(id('Dan'), g2), { status:409 });
  const g3 = await anna.N.create('Anna', cfg); await anna.F.invite(id('Dan'), g3); await look(dan); assert.equal(dan.F.now.calls.length, 1); t += 4 * 3600e3; await look(dan); assert.deepEqual(dan.F.now.calls, [], 'gone after three hours');
  // whether a friend has the game open
  await look(bo, anna); assert(anna.F.now.friends[0].on && anna.F.now.friends[0].name === 'Bo'); t += 60e3; await look(anna); assert(!anna.F.now.friends[0].on);
  // removed on one side is removed on both, with the invitations
  await anna.F.invite(id('Dan'), g3); await dan.F.remove(anId); await look(anna, dan); assert.deepEqual([names(anna), names(dan), dan.F.now.calls], [['Bo', 'Cia'], [], []]); await assert.rejects(anna.F.invite(dan.F.now.me && [...s.friends.all.values()].find(p => p.name === 'Dan').id, g3), { status:404 });
  // and nothing from before brings them back: neither the old link nor a question that was left unanswered. A new question does
  { const e = device('Eva'), f = device('Fia'), g = await e.N.create('Eva', cfg); await f.N.join(g, 'Fia'); e.N.code = f.N.code = g; const g0 = await e.N.create('Eva', cfg); await f.N.join(g0, 'Fia'); await f.F.use((await e.F.link()).me.link.code); await look(e, f); const old = e.F.now.me.link.code, eva = f.F.now.friends[0].id, fia = e.F.now.friends[0].id;
    const seat = n => s.games.get(g0).players[n], again = async (theirs, ours) => { seat(1).asks = { [eva]:theirs }; seat(0).asks = { [fia]:ours }; };
    await again(0, 0); await e.F.remove(fia); await look(e, f); assert.deepEqual([names(e), names(f), e.F.now.asks, f.F.now.asks], [[], [], [], []]); await assert.rejects(f.F.use(old), { status:404 }, 'the old link'); await assert.rejects(f.F.yes(eva), { status:404 }, 'the old question'); await f.F.ask(g0, 0); await look(e, f); assert.deepEqual([names(e), names(f)], [[], []]);
    await e.F.ask(g0, 1); assert.deepEqual(names(e), ['Fia'], 'until the one who took them away asks');
    await again(1, 1); await e.F.remove(fia); await assert.rejects(f.F.yes(eva), { status:404 }, 'one that got a no'); await f.F.ask(g0, 0); await look(e, f); assert.deepEqual([names(e), names(f)], [[], []], 'nor by asking back');
    await f.F.use((await e.F.link()).me.link.code); await look(e); await again(0, 0); seat(1).pal = 'PSOMEONE'; await e.F.remove(fia); await assert.rejects(f.F.yes(eva), { status:404 }, 'nor from a place that someone else has used'); await e.F.erase(); await f.F.erase(); }
  // two devices that each had friends become one player. A device that is removed knows a key that no longer works
  const phone = device('Bo'); await phone.F.use((await dan.F.link()).me.link.code).catch(async () => { await phone.F.who(dan.F.now.me.link.code); await phone.F.use(dan.F.now.me.link.code); }); assert.deepEqual(names(phone), ['Dan']);
  await bo.K.begin(); await phone.K.use((await bo.K.code()).code); await both(bo, phone); for (const d of [bo, phone]) assert.deepEqual(names(d).sort(), ['Anna', 'Dan'], 'both lists in one'); assert.equal(JSON.parse(bo.mem['golf-friends']).id, JSON.parse(phone.mem['golf-friends']).id); await look(dan, anna); assert.deepEqual(names(dan), ['Bo']); assert.deepEqual(names(anna), ['Bo', 'Cia']); assert.equal([...s.friends.all.values()].filter(p => p.name === 'Bo').length, 1);
  const old = JSON.parse(phone.mem['golf-friends']); await bo.K.remove(bo.K.info().devices.find(d => d.id !== bo.K.info().you).id); await both(bo); assert.equal((await post('friends/look', { id:old.id, token:old.token })).status, 403); assert.deepEqual(names(bo).sort(), ['Anna', 'Dan']); await both(phone); assert(!phone.F.on());
  // nobody gets in with a wrong key, the file has no keys, and it all survives a restart
  for (const token of [undefined, '', 'x'.repeat(24), null, {}]) assert.equal((await post('friends/look', { id:anId, token })).status, 403); for (const b of [null, [], { seats:[null, 1, { code:'__proto__' }] }, { seats:{} }]) assert.equal((await post('friends/look', b)).status, 200);
  assert.equal((await post('friends/yes', { ...JSON.parse(anna.mem['golf-friends']), who:'__proto__' })).status, 404); await s.stop(); const file = fs.readFileSync(data + '/friends.json', 'utf8'); assert(!file.includes(JSON.parse(anna.mem['golf-friends']).token)); await up(); await look(anna); assert.deepEqual(names(anna), ['Bo', 'Cia']);
  // deleted is deleted, for the friends too. Someone who is never back goes by itself
  await anna.F.erase(); await look(bo, cia); assert.deepEqual([names(bo), names(cia)], [['Dan'], []]); assert(!anna.F.on()); assert(![...s.friends.all.values()].some(p => p.name === 'Anna')); t += 366 * 864e5; s.friends.sweep(); assert.equal(s.friends.all.size, 0);
  // the regular look for news may come at any time, also while a list is being made
  { const e = device('Eva'), f = device('Fia'), g = await e.N.create('Eva', cfg); await f.N.join(g, 'Fia'); e.N.code = g; await Promise.all([e.F.ask(g, 1), e.F.look(), e.F.link(), e.F.look()]); await look(f, e); assert(e.F.on()); assert.deepEqual(f.F.now.asks.map(a => a.name), ['Eva']); assert.equal(s.friends.all.size, 1, 'one list, not two'); await e.F.erase(); }
  // limits
  await s.stop(); await up({ limit:{ pals:1, calls:1, misses:3 } }); const [e, f, g] = ['Eva', 'Fia', 'Gun'].map(device), le = (await e.F.link()).me.link.code; await f.F.who(le); await f.F.use(le); await g.F.who(le); await assert.rejects(g.F.use(le), { status:409 });
  const g4 = await e.N.create('Eva', cfg), fi = f.F.now.friends[0].id; await e.F.look(); await e.F.invite(e.F.now.friends[0].id, g4); await assert.rejects(e.F.invite(e.F.now.friends[0].id, g4), { status:429 }); assert(fi); for (let i = 0; i < 3; i++) await assert.rejects(g.F.use('FAAAAAAA' + 'ABC'[i]), { status:404 }); await assert.rejects(g.F.use(le), { status:429 }, 'guessing is stopped');
  await s.stop(); fs.rmSync(data + '/friends.json'); await up({ limit:{ own:2, people:3, creates:99 } }); const make = async () => (await post('friends', { name:'X' })).status; assert.deepEqual([await make(), await make(), await make()], [200, 200, 429], 'so many from one address');
  await s.stop(); await up({ limit:{ own:9, people:3, creates:99 } }); assert.deepEqual([await make(), await make()], [200, 429], 'full'); t += 2 * 864e5; assert.equal(await make(), 200, 'the one who was away the longest makes room'); assert.equal(s.friends.all.size, 3);
  await s.stop(); fs.writeFileSync(data + '/friends.json', '{oops'); await up(); assert(fs.existsSync(data + '/friends.json.bad')); await s.stop(); fs.rmSync(data, { recursive:true }); console.log('friends ok');
})().catch(e => { console.error(e); process.exit(1); });
