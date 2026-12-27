// Old games: what is left of an online game two weeks after its time is up, so that it can be watched again. The scores are here, and the shots stay where they are (server/shots.js). Kept for a year.
// Whoever played in a game can open it, as far as they have played themselves while it is still on. A game that everyone could join can be opened by everyone here once it is over. Players are known by the record that friends.js keeps.
const fs = require('fs'), path = require('path'), DAY = 864e5, YEAR = 365 * DAY, MINE = 60, OPEN = 20;
class No extends Error { constructor(status, message) { super(message); this.status = status; } }
module.exports = ({ dir, max, games, shots, over, friends, now = Date.now }) => {
  fs.mkdirSync(dir, { recursive:true }); const all = new Map(), file = code => path.join(dir, code + '.json');
  for (const f of fs.readdirSync(dir)) if (/^[A-Z0-9]+\.json$/.test(f)) try { const g = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (games.has(g.code)) fs.rmSync(path.join(dir, f)); else all.set(g.code, g); } catch (e) { console.error('Skipped', f, e.message); }   // in both places: the server stopped in the middle of moving it
  const write = g => { fs.writeFileSync(file(g.code) + '.tmp', JSON.stringify(g)); fs.renameSync(file(g.code) + '.tmp', file(g.code)); };
  const drop = g => { all.delete(g.code); fs.rmSync(file(g.code), { force:true }); shots.drop(g.code); };
  const add = g => {                  // no keys to it any more, and no name of someone who has deleted their record. False: it could not be saved, so it should stay where it is
    const { code, cfg, seed, ends, cpu } = g, o = { code, cfg, seed, ends, cpu, players:g.players.map(({ id, name, pal, off, scores }) => ({ id, name:off ? '–' : name, ...(pal ? { pal } : {}), scores })) };
    try { write(o); } catch (e) { console.error('Could not save', e.message); return false; } all.set(code, o); return true;
  };
  const sweep = () => { for (const g of all.values()) if (now() - g.ends > YEAR) drop(g); while (all.size > max.old) drop([...all.values()].reduce((a, g) => g.ends < a.ends ? g : a)); };
  const seat = (g, p) => g.players.find(q => q.pal === p.id), knows = (g, p) => over(g) ? g.cfg.holes.length : seat(g, p)?.scores.length || 0, may = (g, p) => seat(g, p) ? knows(g, p) > 0 : !!g.cfg.open && over(g) && !g.players.some(q => friends.apart(p, q.pal));   // knows: how many holes they may see
  const look = (g, p) => { const n = knows(g, p), me = seat(g, p); return { code:g.code, cfg:g.cfg, seed:g.seed, ends:g.ends, closed:over(g), you:me ? me.id : null, cpu:Object.fromEntries(Object.entries(g.cpu).map(([r, a]) => [r, a.slice(0, n)])), players:g.players.map(q => ({ id:q.id, name:q.off ? '–' : q.name, thru:q.scores.length, scores:q.scores.slice(0, n) })) }; };
  const ask = (what, b, guard) => {
    if (guard.busy()) throw new No(429, 'Too many questions. Try again later.'); if (guard.blocked()) throw new No(429, 'Too many wrong codes. Try again in ten minutes.'); const p = friends.who(b); if (!p) { if (b?.id) guard.miss(); throw new No(403, 'Play an online game here first.'); }
    if (!what) { const list = [...games.values(), ...all.values()].filter(g => may(g, p) && g.players.some(q => q.scores.length)).sort((a, c) => c.ends - a.ends); return { mine:list.filter(g => seat(g, p)).slice(0, MINE).map(g => look(g, p)), open:list.filter(g => !seat(g, p)).slice(0, OPEN).map(g => look(g, p)) }; }
    const code = typeof b.code === 'string' ? b.code : '', g = games.get(code) || all.get(code); if (!g || !may(g, p)) throw new No(404, 'That game is no longer there.'); const n = knows(g, p);
    return Number.isInteger(b.i) ? { shots:b.i >= 0 && b.i < n ? shots.read(code, b.i) : [] } : { has:shots.list(code).filter(s => s.i < n).reduce((o, s) => { if (!(o[s.i] ||= []).includes(s.id)) o[s.i].push(s.id); return o; }, {}) };   // which players there is something to see of, on each hole
  };
  return { all, add, drop, write, sweep, ask, No };
};
