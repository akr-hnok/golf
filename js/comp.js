// Online competitions and the automatic monthly compe (1st to last day of each month, JST, best score adopted).
// Talks to /api/compe/* on Cloudflare Workers + D1 when available, and falls back to localStorage when offline or on a static host.
{
const tr = G.tr, play = G.play;
const B = G.book, { $, COMP_LENS, D, LEVELS, applyProfile, esc, loadProfile, many, nameOf, near, packPrefs, rel, saveProfile, set, store, toast } = G.words;
const { fillPlayers, keep, rivals, seg, segs, swap, turnTo, twice } = G.menu;
const { begin } = G.game;

const ME = 'golf-compe-me', LOCAL = 'golf-compes', JST = 9 * 3600e3, DAY = 24 * 3600e3, ACTIVE = G.COURSES.map((c, i) => c.gone ? 0 : i).filter(Boolean);
const hex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); };
const identity = () => {
  let m = store.get(ME); if (m?.id && m?.secret) return m;
  m = { id:'u_' + hex(8), secret:hex(16) }; store.set(ME, m); return m;
};
const auth = () => { const m = identity(); return { pid:m.id, secret:m.secret, name:nameOf(set, 0), left:!!set.hands[0] }; };
const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const niceCode = c => c && c.length >= 5 && c[0] === 'C' ? c[0] + '-' + c.slice(1) : c;
const AWARD = { win:tr('Winner'), second:tr('2nd|award'), third:tr('3rd|award'), bb:tr('Booby'), bm:tr('Booby maker') };

// ---- Date & title formatting ----
const fmtDay = ms => new Date(ms + JST).toLocaleDateString(G.locale, { month:'short', day:'numeric', timeZone:'UTC' });
const fmtMonth = key => { const [y, m] = key.split('-').map(Number); return G.lang === 'ja' ? `${y}年${m}月 ${tr('Monthly compe')}` : `${new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(G.locale, { month:'long', year:'numeric', timeZone:'UTC' })} ${tr('Monthly compe')}`; };
const titleOf = c => c.kind === 'monthly' && c.monthKey ? fmtMonth(c.monthKey) : c.title || `${G.COURSES[c.course]?.name || ''} ${tr('Competition')}`;
const lenText = h => h.length === 18 ? tr('18 holes') : h.length === 3 ? tr('3 holes') : h[0] ? tr('Back 9') : tr('Front 9');
const leftTime = (ends, now) => {
  const d = ends - now; if (d <= 0) return tr('Ended');
  const days = Math.ceil(d / DAY); return days > 1 ? tr`${days} days left` : tr`${Math.max(1, Math.ceil(d / 3600e3))} hours left`;
};

// ---- Local offline fallback (exact same monthly + multi-compe model when /api/compe is unavailable) ----
const jstMonth = (now = Date.now()) => {
  const d = new Date(now + JST), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  return { y, m, key:`${y}-${String(m).padStart(2, '0')}`, startsAt:Date.UTC(y, m - 1, 1) - JST, endsAt:Date.UTC(y, m, 1) - JST - 1 };
};
const monthlyCourse = (y, m) => {
  const pick = idx => ACTIVE[Math.floor(G.rng(idx * 2654435761 + 17)() * ACTIVE.length)], a = pick(y * 12 + m), b = pick(y * 12 + m - 1);
  return a === b ? ACTIVE[(ACTIVE.indexOf(a) + 1) % ACTIVE.length] : a;
};
const localAll = () => { const d = store.get(LOCAL); return d && Array.isArray(d.list) ? d : { list:[], entries:{} }; };
const saveLocal = d => store.set(LOCAL, d);
const localMonthly = (d, now) => {
  const mo = jstMonth(now); let c = d.list.find(q => q.monthKey === mo.key);
  if (!c) {
    const course = monthlyCourse(mo.y, mo.m), holes = B.compHoles(G.COURSES[course], 0), seed = 1 + ((mo.y * 100 + mo.m) * 7919) % 9999;
    const setup = B.compSetup(G.COURSES[course], holes, seed);
    c = { id:'m-' + mo.key, code:'M' + String(mo.y).slice(2) + String(mo.m).padStart(2, '0'), kind:'monthly', monthKey:mo.key, title:'', course, holes, seed, ...setup, tee:1, levelMode:0, best:true, fill:false, pub:true, hostId:null, startsAt:mo.startsAt, endsAt:mo.endsAt };
    d.list.unshift(c); saveLocal(d);
  } return c;
};
const localStandings = (c, entries, now, pid) => {
  const closed = now >= c.endsAt, totalPar = c.holes.reduce((a, h) => a + G.COURSES[c.course].holes[h].par, 0);
  const back = (a, b) => { for (let i = a.length - 1; i >= 0; i--) { const d = (a[i] ?? 99) - (b[i] ?? 99); if (d) return d; } return 0; };
  const list = entries.map(e => ({ ...e, me:e.uid === pid, over:e.gross - totalPar, hdcp:closed ? e.hdcp : null, net:closed ? e.net : null, netOver:closed ? Math.round((e.net - totalPar) * 10) / 10 : null, pos:0, award:'' }));
  if (closed) {
    list.sort((a, b) => a.net - b.net || a.hdcp - b.hdcp || back(a.scores, b.scores) || a.gross - b.gross);
    list.forEach((e, i) => { e.pos = i + 1; e.award = !i ? 'win' : i === 1 ? 'second' : i === 2 ? 'third' : list.length >= 4 && i === list.length - 2 ? 'bb' : list.length >= 4 && i === list.length - 1 ? 'bm' : ''; });
  } else {
    list.sort((a, b) => a.gross - b.gross || back(a.scores, b.scores));
    list.forEach((e, i) => { e.pos = i > 0 && list[i - 1].gross === e.gross ? list[i - 1].pos : i + 1; });
  }
  const low = list.length ? Math.min(...list.map(e => e.gross)) : null;
  const bestGross = low == null ? null : { gross:low, over:low - totalPar, who:list.filter(e => e.gross === low).map(e => ({ name:e.name, me:e.me })) };
  const dcs = c.dc.map(i => { const a = list.filter(e => e.dc[i] > 0).sort((x, y) => y.dc[i] - x.dc[i]); return { i, h:c.holes[i], win:a[0] ? { name:a[0].name, me:a[0].me, v:a[0].dc[i] } : null }; });
  const nps = c.np.map(i => { const a = list.filter(e => e.np[i] != null).sort((x, y) => x.np[i] - y.np[i]); return { i, h:c.holes[i], win:a[0] ? { name:a[0].name, me:a[0].me, v:a[0].np[i] } : null }; });
  return { rows:list, bestGross, dcs, nps };
};
const packLocal = (c, d, now, pid) => {
  const closed = now >= c.endsAt, ent = d.entries[c.id] || [], me = ent.find(e => e.uid === pid);
  const totalPar = c.holes.reduce((a, h) => a + G.COURSES[c.course].holes[h].par, 0);
  return { ...c, totalPar, hid:closed ? c.hid : null, closed, isHost:!!(pid && c.hostId === pid), players:ent.length, mine:me ? { gross:me.gross, attempts:me.attempts, net:closed ? me.net : null } : null };
};

// ---- API transport (falls back smoothly to localStorage if /api/compe is not served) ----
let online = null, listData = null, curData = null, curId = '', lastSub = null;
const call = async (path, body) => {
  const o = body ? { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify(body) } : { cache:'no-store' };
  const r = await fetch(path, { ...o, signal:AbortSignal.timeout(8000) });
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('json')) throw Object.assign(new Error('offline'), { offline:true });
  const j = await r.json();
  if (r.status === 503 && j.online === false) throw Object.assign(new Error('offline'), { offline:true });
  if (!r.ok) throw Object.assign(new Error(j.error || tr('Something went wrong. Try again.')), { status:r.status });
  online = true; return j;
};
const apiList = async () => {
  const pid = identity().id, now = Date.now();
  try { return await call(`/api/compe/list?pid=${encodeURIComponent(pid)}`); }
  catch (e) { if (!e.offline && e.status) throw e; online = false; const d = localAll(), m = localMonthly(d, now); const all = d.list.map(c => packLocal(c, d, now, pid)).sort((a, b) => b.endsAt - a.endsAt); return { online:false, now, monthly:all.find(c => c.id === m.id), open:all.filter(c => !c.closed && c.id !== m.id), closed:all.filter(c => c.closed) }; }
};
const apiGet = async id => {
  const pid = identity().id, now = Date.now();
  try { return await call(`/api/compe/${encodeURIComponent(id)}?pid=${encodeURIComponent(pid)}`); }
  catch (e) { if (!e.offline && e.status) throw e; online = false; const d = localAll(); localMonthly(d, now); const c = d.list.find(q => q.id === id || q.code === cleanCode(id)); if (!c) throw new Error(tr('No competition with that code')); return { online:false, now, compe:packLocal(c, d, now, pid), standings:localStandings(c, d.entries[c.id] || [], now, pid) }; }
};
const apiCreate = async cfg => {
  const a = auth(), now = Date.now();
  try { return await call('/api/compe/create', { ...a, ...cfg }); }
  catch (e) { if (!e.offline && e.status) throw e; online = false; const d = localAll(), holes = B.compHoles(G.COURSES[cfg.course], cfg.compLen), seed = 1 + Math.random() * 9999 | 0, setup = B.compSetup(G.COURSES[cfg.course], holes, seed), code = 'C' + hex(3).toUpperCase().slice(0, 5), id = 'c-' + hex(6);
    const c = { id, code, kind:'custom', monthKey:null, title:cfg.title, course:cfg.course, holes, seed, ...setup, tee:cfg.tee, levelMode:cfg.levelMode, best:cfg.best, fill:cfg.fill, pub:cfg.pub, hostId:a.pid, startsAt:now, endsAt:now + cfg.days * DAY };
    d.list.unshift(c); saveLocal(d); return { ok:true, compe:packLocal(c, d, now, a.pid) }; }
};
const apiJoin = async code => {
  const a = auth();
  try { return await call('/api/compe/join', { code, pid:a.pid }); }
  catch (e) { if (!e.offline && e.status) throw e; online = false; const d = localAll(), cc = cleanCode(code), c = d.list.find(q => q.code === cc || q.id === code); if (!c) throw new Error(tr('No competition with that code')); return { ok:true, compe:packLocal(c, d, Date.now(), a.pid) }; }
};
const apiClose = async id => {
  const a = auth(), now = Date.now();
  try { return await call(`/api/compe/${encodeURIComponent(id)}/close`, a); }
  catch (e) { if (!e.offline && e.status) throw e; online = false; const d = localAll(), c = d.list.find(q => q.id === id); if (!c) throw new Error(tr('Competition not found')); c.endsAt = now; saveLocal(d); return { ok:true, compe:packLocal(c, d, now, a.pid), standings:localStandings(c, d.entries[c.id] || [], now, a.pid) }; }
};
const apiSubmit = async (R, p) => {
  const a = auth(), now = Date.now(), dc = {}, np = {};
  for (const i of R.comp.dc) if (p.log?.[i]?.f === 1 && p.log[i].d > 0) dc[i] = p.log[i].d;
  for (const i of R.comp.np) if (p.log?.[i]?.np != null) np[i] = p.log[i].np;
  const payload = { ...a, scores:p.scores.slice(0, R.n), dc, np, level:R.level };
  try { return await call(`/api/compe/${encodeURIComponent(R.compId)}/submit`, payload); }
  catch (e) {
    if (!e.offline && e.status) throw e;
    online = false; const d = localAll(), c = d.list.find(q => q.id === R.compId); if (!c) return null;
    const ent = d.entries[c.id] ||= [], hs = new Set(c.hid), totalPar = c.holes.reduce((q, h) => q + G.COURSES[c.course].holes[h].par, 0), maxH = c.holes.length * 2;
    let gross = 0, hidSum = 0; c.holes.forEach((h, i) => { const g = G.COURSES[c.course].holes[h].par, s = payload.scores[i]; gross += s; if (hs.has(i)) hidSum += Math.min(s, g * 2); });
    const hdcp = Math.max(0, Math.min(maxH, Math.round((hidSum * 1.5 - totalPar) * 8) / 10)), net = Math.round((gross - hdcp) * 10) / 10;
    const cur = ent.find(q => q.uid === a.pid); let improved = true;
    if (!cur) ent.push({ uid:a.pid, name:a.name, left:a.left, scores:payload.scores, gross, hdcp, net, dc, np, attempts:1, level:R.level });
    else if (c.best) {
      for (const i of c.dc) if (dc[i] > 0 && !(cur.dc[i] >= dc[i])) cur.dc[i] = dc[i];
      for (const i of c.np) if (np[i] != null && !(cur.np[i] <= np[i])) cur.np[i] = np[i];
      const better = net < cur.net || (net === cur.net && hdcp < cur.hdcp); improved = better;
      cur.name = a.name; cur.left = a.left; cur.attempts++;
      if (better) Object.assign(cur, { scores:payload.scores, gross, hdcp, net, level:R.level });
    }
    saveLocal(d);
    return { ok:true, improved, round:{ gross, over:gross - totalPar }, compe:packLocal(c, d, now, a.pid), standings:localStandings(c, ent, now, a.pid) };
  }
};

// ---- Rendering: Hub (data-page="comp"), Create (data-page="cnew"), Detail (data-page="cview") ----
const err = m => G.online.say(m);
const renderPrizes = (dcs, nps, best) => `<ul class="prizes">${best ? `<li><strong>${tr`Best gross`}</strong><span>${esc(G.online.listed(best.who.map(e => e.name)))} (${best.gross}, ${rel(best.over)})</span></li>` : ''}${dcs.map(x => `<li><strong>${tr`Longest drive`} (${tr`Hole ${x.h + 1}`})</strong><span>${x.win ? `${esc(x.win.name)} (${D(x.win.v)})` : tr('No qualifier')}</span></li>`).join('')}${nps.map(x => `<li><strong>${tr`Nearest to pin`} (${tr`Hole ${x.h + 1}`})</strong><span>${x.win ? `${esc(x.win.name)} (${x.win.v ? near(x.win.v) : tr('Hole in one')})` : tr('No qualifier')}</span></li>`).join('')}</ul>`;

const renderHub = () => {
  if (!listData) { $('compN').textContent = tr('Loading...'); $('compMonth').innerHTML = $('compOpen').innerHTML = $('compOld').innerHTML = ''; return; }
  const { monthly:m, open, closed, now } = listData;
  $('compN').textContent = listData.online ? tr('Play anytime during the period, solo or with everyone online.') : tr('Local mode: connect a Cloudflare D1 database to share competitions online.');
  const cname = i => esc(G.COURSES[i]?.name || '');
  const mineBadge = c => c.mine ? tr`Your best: ${c.mine.gross} (${many(c.mine.attempts, 'round')})` : tr('Not played yet');
  $('compMonth').innerHTML = m ? `<div class="cHero"><div class="cTag">${tr`Monthly compe`} · ${fmtDay(m.startsAt)}–${fmtDay(m.endsAt)}</div><strong>${esc(titleOf(m))}</strong><p>${cname(m.course)} · ${lenText(m.holes)} · ${tr('Best score')} · ${many(m.players, 'player')}</p><small>${mineBadge(m)} · ${leftTime(m.endsAt, now)}</small><div class="cBtns"><button type="button" class="main" data-play="${esc(m.id)}">${m.mine ? tr('Play again') : tr('Play')}</button><button type="button" data-open="${esc(m.id)}">${tr('Standings')}</button></div></div>` : '';
  $('compOpen').innerHTML = open.length ? `<h3>${tr`Open competitions`}</h3><ul class="cList">` + open.map(c => `<li><div><strong>${esc(titleOf(c))}</strong><span>${cname(c.course)}, ${lenText(c.holes)} · ${c.best ? tr('Best score') : tr('One try')} · ${many(c.players, 'player')} · ${leftTime(c.endsAt, now)}</span></div><button type="button" data-open="${esc(c.id)}">${tr('Open')}</button></li>`).join('') + '</ul>' : '';
  $('compOld').innerHTML = closed.length ? `<h3>${tr`Ended competitions`}</h3><ul class="cList">` + closed.map(c => `<li><div><strong>${esc(titleOf(c))}</strong><span>${cname(c.course)}, ${lenText(c.holes)} · ${fmtDay(c.startsAt)}–${fmtDay(c.endsAt)} · ${many(c.players, 'player')}</span></div><button type="button" data-open="${esc(c.id)}">${tr('Results')}</button></li>`).join('') + '</ul>' : '';
};

const loadHub = async () => {
  err(''); renderHub();
  try { listData = await apiList(); if (play.page === 'comp' && !play.R) renderHub(); }
  catch (e) { err(e.message); }
};

// Create form state
const form = { course:set.course || 1, compLen:3, days:7, best:1, levelMode:0, tee:1, pub:1 };
const DAYS_OPT = [1, 3, 7, 14, 30];
const renderCreate = () => {
  if (!$('cnCourse').options.length) $('cnCourse').innerHTML = ACTIVE.map(i => `<option value="${i}">${esc(G.COURSES[i].name)}</option>`).join('');
  $('cnCourse').value = form.course;
  seg('cnLen', COMP_LENS, form.compLen, i => { form.compLen = i; renderCreate(); });
  seg('cnDays', DAYS_OPT.map(d => d === 1 ? tr('1 day') : tr`${d} days`), DAYS_OPT.indexOf(form.days), i => { form.days = DAYS_OPT[i]; renderCreate(); });
  seg('cnBest', [tr('Best score'), tr('One try')], form.best ? 0 : 1, i => { form.best = i ? 0 : 1; renderCreate(); });
  seg('cnLv', [tr('Either mode'), tr('Amateur only')], form.levelMode, i => { form.levelMode = i; renderCreate(); });
  seg('cnTee', G.TEES.map(t => tr(t[1])), form.tee, i => { form.tee = i; renderCreate(); });
  seg('cnPub', [tr('Everyone'), tr('Invite only')], form.pub ? 0 : 1, i => { form.pub = i ? 0 : 1; renderCreate(); });
};
$('cnCourse').onchange = e => form.course = +e.target.value;

const createGo = async () => {
  err('');
  try {
    const r = await apiCreate({ ...form, title:$('cnTitle').value.trim(), best:!!form.best, pub:!!form.pub });
    $('cnTitle').value = '';
    openView(r.compe.id, swap);
  } catch (e) { err(e.message); }
};

const standingsHtml = (c, s) => {
  const one = v => G.num(v.toFixed(1));
  if (c.closed) {
    const hidText = c.hid ? `<p class="sums">${tr`Hidden holes (New Peoria, double-par cap): ${c.hid.map(i => c.holes[i] + 1).join(', ')}`}</p>` : '';
    const tbl = s.rows.length ? `<div class="scroll"><table class="board comp"><thead><tr><th></th><th>${tr`Player`}</th><th>${tr`Gross`}</th><th>${tr`HDCP`}</th><th>${tr`Net`}</th><th>${tr`Prize`}</th></tr></thead><tbody>${s.rows.map(e => `<tr class="${e.me ? 'me' : ''}"><td>${e.pos}</td><td>${esc(e.name)}</td><td>${e.gross}</td><td>${one(e.hdcp)}</td><td class="sum${e.netOver < 0 ? ' u' : ''}">${one(e.net)}</td><td class="aw">${e.award ? `<b>${AWARD[e.award]}</b>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${tr('No scores were recorded in this competition.')}</p>`;
    return hidText + tbl + (s.rows.length ? `<h3>${tr`Special prizes`}</h3>` + renderPrizes(s.dcs, s.nps, s.bestGross) : '');
  }
  const tbl = s.rows.length ? `<div class="scroll"><table class="board comp"><thead><tr><th></th><th>${tr`Player`}</th><th>${tr`Gross`}</th><th>+/−</th><th>${tr`Tries`}</th></tr></thead><tbody>${s.rows.map(e => `<tr class="${e.me ? 'me' : ''}"><td>${e.pos}</td><td>${esc(e.name)}</td><td>${e.gross}</td><td class="sum${e.over < 0 ? ' u' : ''}">${rel(e.over)}</td><td>${e.attempts}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${tr('No scores yet. Be the first to tee off!')}</p>`;
  return `<p class="sums">${tr('Hidden holes and Net standings are revealed after the period ends.')}</p>` + tbl + `<h3>${tr`Provisional prizes`}</h3>` + renderPrizes(s.dcs, s.nps, s.bestGross);
};

const renderView = () => {
  if (!curData || curData.compe.id !== curId) { $('cvMeta').textContent = tr('Loading...'); $('cvCodeBox').hidden = $('cvPlay').hidden = $('cvClose').hidden = true; $('cvBoard').innerHTML = ''; return; }
  const { compe:c, standings:s, now } = curData;
  const openRound = B.open().find(r => r.open.compId === c.id);
  $('pageT').textContent = titleOf(c);
  $('cvMeta').textContent = `${G.COURSES[c.course]?.name || ''} · ${lenText(c.holes)} · ${fmtDay(c.startsAt)}–${fmtDay(c.endsAt)} (${leftTime(c.endsAt, now)}) · ${c.best ? tr('Best score') : tr('One try')} · ${many(c.players, 'player')}`;
  $('cvCodeBox').hidden = false; $('cvCode').textContent = niceCode(c.code);
  const canPlay = !c.closed && (c.best || !c.mine || !!openRound);
  $('cvPlay').hidden = !canPlay;
  if (canPlay) {
    $('cvLvRow').hidden = !!c.levelMode;
    if (!c.levelMode) seg('cvLv', LEVELS.map(l => l[0]), set.level, i => { set.level = i; keep(); });
    $('cvGo').textContent = openRound ? tr('Resume') : c.mine ? tr('Play again (best score)') : tr('Tee off');
  }
  $('cvClose').hidden = c.closed || !c.isHost || c.kind === 'monthly'; $('cvClose').onblur();
  $('cvBoard').innerHTML = standingsHtml(c, s);
};

const openView = async (id, go = turnTo) => {
  curId = id; err(''); go('cview'); renderView();
  try { curData = await apiGet(id); if (play.page === 'cview' && curId === id && !play.R) renderView(); }
  catch (e) { err(e.message); }
};

const startPlay = c => {
  const openRound = B.open().find(r => r.open.compId === c.id);
  if (openRound) return G.menu.goOnWith(openRound);
  G.audio.start();
  const lv = c.levelMode ? 1 : set.level;
  const players = [{ id:0, kit:0, name:nameOf(set, 0), cpu:false, ...(set.hands[0] ? { left:true } : {}), scores:[] }];
  // Hidden holes stay hidden on the server; client only knows dc & np holes for HUD notifications!
  play.R = {
    mode:3, won:[], level:lv, course:c.course, tee:c.tee, holes:[...c.holes], i:0, n:c.holes.length,
    seed:c.seed, id:B.id(), players, field:c.fill ? rivals() : [],
    compId:c.id, compTitle:titleOf(c), comp:{ hid:c.hid || [], dc:[...c.dc], np:[...c.np], online:1, best:c.best ? 1 : 0 },
  };
  begin();
};

const finish = async R => {
  lastSub = null;
  if (!R.compId) return null;
  const p = R.players.find(q => !q.cpu); if (!p) return null;
  try {
    lastSub = await apiSubmit(R, p);
    if (lastSub?.compe?.closed && lastSub.compe.hid) R.comp.hid = lastSub.compe.hid;
    return lastSub;
  } catch (e) { lastSub = { error:e.message }; return lastSub; }
};

const resultCard = (R, res) => {
  const p = R.players.find(q => !q.cpu), gross = p.scores.slice(0, R.n).reduce((a, b) => a + b, 0);
  const totalPar = R.holes.reduce((a, h) => a + G.COURSES[R.course].holes[h].par, 0), over = gross - totalPar;
  const note = !res ? `<p class="sums">${tr('Sending your score...')}</p>` : res.error ? `<p class="sums">${esc(res.error)}</p>` : res.ok ? `<p class="best">${res.improved ? tr('Score submitted — new personal best!') : tr('Score submitted. Your earlier best stands.')}</p>` : '';
  const body = res?.standings ? standingsHtml(res.compe, res.standings) : '';
  return { title:`${R.compTitle || tr('Competition')}: ${gross} (${rel(over)})`, html:note + body };
};

// ---- Events ----
$('compMonth').onclick = async e => {
  const pb = e.target.closest('[data-play]'), ob = e.target.closest('[data-open]');
  if (ob) return openView(ob.dataset.open);
  if (pb && listData?.monthly) startPlay(listData.monthly);
};
for (const id of ['compOpen', 'compOld']) $(id).onclick = e => { const b = e.target.closest('[data-open]'); if (b) openView(b.dataset.open); };
$('bCnew').onclick = () => { form.course = set.course || 1; turnTo('cnew'); };
$('cJoinGo').onclick = async () => {
  const code = cleanCode($('cCode').value); if (!code) return err(tr('Enter a competition code'));
  err('');
  try { const r = await apiJoin(code); $('cCode').value = ''; openView(r.compe.id); }
  catch (e) { err(e.message); }
};
$('cvGo').onclick = () => { if (curData?.compe) startPlay(curData.compe); };
$('cvCopy').onclick = () => {
  if (!curData?.compe) return;
  const url = location.href.split('#')[0] + '#' + niceCode(curData.compe.code);
  navigator.clipboard?.writeText(url).then(() => toast(tr('Link copied')), () => toast(niceCode(curData.compe.code)));
};
twice('cvClose', tr('Close and reveal results'), async () => {
  if (!curId) return; err('');
  try { curData = await apiClose(curId); renderView(); }
  catch (e) { err(e.message); }
});

const tryHash = hash => {
  const c = cleanCode(hash);
  if (!/^C[A-Z0-9]{5}$/.test(c) && !/^M\d{4}$/.test(c)) return false;
  apiJoin(c).then(r => { if (play.phase === 'menu' && !play.R) openView(r.compe.id); }).catch(() => {});
  return true;
};

let syncT = 0;
const syncProfile = () => {
  clearTimeout(syncT);
  syncT = setTimeout(() => {
    const p = { ...packPrefs(), lang:G.lang };
    call('/api/compe/profile', { ...auth(), prefs:p }).catch(() => {});
  }, 600);
};
const loadRemoteProfile = async () => {
  try {
    const r = await call('/api/compe/profile/load', auth());
    const p = r?.profile;
    if (!p) return syncProfile();
    const loc = loadProfile(p.name || nameOf(set, 0));
    if (!loc || (p.updatedAt || 0) > (loc.updatedAt || 0)) {
      if (p.name) set.names[0] = p.name;
      const merged = { ...(p.prefs || {}), left:p.left ? 1 : 0, name:p.name || nameOf(set, 0) };
      applyProfile(merged); saveProfile(merged.name, merged); fillPlayers(); segs();
    } else syncProfile();
  } catch {}
};

G.comp = { createGo, finish, loadHub, loadRemoteProfile, openView, renderCreate, renderHub, renderView, resultCard, syncProfile, tryHash };
}
