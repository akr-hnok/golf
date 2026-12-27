// A player's page: what they have done in online games and monthly tours on this server, the player's own or someone else's. The server keeps it (server/records.js), and here it meets the par of each hole.
{
const tr = G.tr, play = G.play, N = G.net, F = G.friends;
const { $, LEVELS, esc, many, rel } = G.words, { nth, points } = G.tour, { day } = G.stats, { draw, turnTo, twice } = G.menu, L = G.league;
let who = '', data = null, failed = '', turn = 0;   // who: whose page, '' for the player's own. data: what the server said. turn: so that a late answer never takes the place of a newer one

const parOf = (c, holes) => holes.reduce((a, h) => a + (G.COURSES[c]?.holes[h]?.par || 0), 0), known = c => G.COURSES[c] && !G.COURSES[c].gone;
const far = v => Math.abs(v) < .05 ? tr('E') : (v > 0 ? '+' : '−') + G.num(Math.abs(v).toFixed(1));
const sums = d => {                  // everything that needs par. An average says nothing before 18 holes
  let holes = 0, over = 0; const courses = Object.entries(d.courses).filter(([i]) => known(i)).map(([i, c]) => { const n = c.h.reduce((a, v) => a + v, 0), o = c.s - c.h.reduce((a, v, h) => a + v * parOf(i, [h]), 0); holes += n; over += o; return { i:+i, n:c.n, holes:n, avg:n ? o / n * 18 : 0, best:c.b && { ...c.b, over:c.b.t - parOf(i, [...Array(18).keys()]) } }; });
  return { avg:holes >= 18 ? over / holes * 18 : null, courses:courses.sort((a, b) => b.holes - a.holes || a.i - b.i) };
};
const result = r => {                // one row of the latest results
  if (!r.m && !known(r.c)) return ''; const at = r.pos ? tr`${nth(r.pos)} of ${r.of}` : tr('Not finished');
  return `<li><div><strong>${r.m ? L.title(r.m) : esc(G.COURSES[r.c].name)}</strong><span>${r.m ? at : `${at}, ${many(r.h.length, 'hole')}, ${day(r.at)}`}</span></div><b>${r.m ? points(r.points) : rel(r.t - parOf(r.c, r.h))}</b></li>`;
};
const page = () => {
  const d = data, tile = (v, n) => `<div><b>${v}</b><span>${n}</span></div>`, none = d && !d.games && !d.tours, mine = !who; $('plMe').hidden = !mine || !F.on();
  $('plN').textContent = !N.on ? tr('There is no connection to the server right now.') : failed ? G.trAny(failed) : mine && !F.on() ? tr('You have no results here yet. They begin with your first online game or monthly tour.') : !d ? tr('Loading...') : none ? mine ? tr('No results yet. A game counts when everyone in it has finished, or its time is up. A monthly tour counts three days after the month is over.') : tr`${d.name} has no results yet.` : mine ? tr`You are called ${d.name} here. This is what you have done in online games and monthly tours on this server.` : tr('Online games and monthly tours on this server.');
  if (!d || none) $('plB').innerHTML = $('plC').innerHTML = ''; else {
    const { avg, courses } = sums(d), v = d.vs;
    $('plB').innerHTML = `<div class="tiles">${tile(d.games, d.games === 1 ? tr('online game') : tr('online games'))}${tile(d.won, tr('won'))}${d.tours ? tile(d.tours, d.tours === 1 ? tr('monthly tour') : tr('monthly tours')) + tile(d.toursWon, tr('won')) : ''}${avg == null ? '' : tile(far(avg), tr('average to par'))}</div>`
      + (v ? `<h3>${tr`You and ${esc(d.name)}`}</h3><p class="note">${tr`You have finished ${many(v[0] + v[1] + v[2], 'game')} together. You were ahead in ${v[0]}, behind in ${v[1]} and level in ${v[2]}.`}</p>` : '');
    const last = who ? d.last : G.old.others(d.last), rest = last.map(result).join('');   // on the player's own page the games that can be watched are in a list of their own
    $('plC').innerHTML = (courses.length ? `<h3>${tr('Courses')}</h3><ul class="plL">${courses.map(c => `<li><div><strong>${esc(G.COURSES[c.i].name)}</strong><span>${[(c.n ? many(c.n, 'round') : many(c.holes, 'hole')) + (c.holes < 18 ? '' : ', ' + tr`average ${far(c.avg)} over 18 holes`), c.best ? tr`Best round: ${c.best.t} strokes, ${(LEVELS[c.best.level]?.[0] || '').toLowerCase()}, ${tr(G.TEES[c.best.tee]?.[1] || '').toLowerCase()} tees` : ''].filter(Boolean).join('. ')}</span></div>${c.best ? `<b>${rel(c.best.over)}</b>` : ''}</li>`).join('')}</ul>` : '')
      + (rest ? `<h3>${who || last.length === d.last.length ? tr('Latest results') : tr('Other results')}</h3><ul class="plL">${rest}</ul>` : '');
  }
  $('plOld').hidden = !mine; const pal = who && F.now.friends.some(f => f.id === who); if (!document.querySelector('#plHim .sure')) G.pals.put('plHim', !who || !N.on || !d && !pal ? '' : pal ? G.pals.button('remove', tr('Remove as friend'), { who }) : G.pals.button('block', tr('Block'), { who }));
  $('plWN').textContent = F.now.me?.show ? tr('Anyone who plays on this server can see your results. You choose that under Players.') : tr('Only your friends can see your results. You choose that under Players.'); if (!document.querySelector('#plDel.sure')) $('plDel').onblur();
};
const load = async () => {
  const k = ++turn; failed = ''; if (who || F.on()) try { const d = await F.player(who); if (k === turn) data = d; } catch (e) { if (k === turn) { data = null; failed = e.message; } } if (k === turn && play.page === 'player' && !play.R) draw();
};
const open = id => { who = id && id !== F.id() ? id : ''; data = null; failed = ''; if (play.page === 'player') draw(); else turnTo('player'); load(); if (!who) G.old.load(); };
const title = () => who ? data?.name || tr('Player') : tr('Your results');

$('bMine').onclick = () => open('');
twice('plDel', tr('Delete my results and friends'), async () => { $('plDel').classList.remove('sure'); $('plDel').disabled = true; try { await F.erase(); data = null; G.old.load(); } catch (e) { failed = e.message; } $('plDel').disabled = false; draw(); });
G.players = { open, page, title };
}
