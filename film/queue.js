// The films that are to be made, as small files in a folder: the page writes what it wants, and the generator how it goes. So each can be stopped and started without the other, and nothing is forgotten when the computer is turned off.
// id.job: { file: the round, name: of its file, opts: as in options.js }, by the page. id.state: { state: filming, done, failed or stopped, part: 0 to 1, text, made: the film }, by the generator. id.stop: the page wants it to stop
const fs = require('fs'), path = require('path'), KEEP = 20, read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }, write = (f, o, mode = 0o644) => { fs.writeFileSync(f + '.new', JSON.stringify(o), { mode }); fs.renameSync(f + '.new', f); }, gone = f => fs.rmSync(f, { force:true }); let last = 0;
const queue = dir => {
  const at = (id, e) => path.join(dir, `${id}.${e}`), over = j => !['waiting', 'filming'].includes(j.state); fs.mkdirSync(dir, { recursive:true });
  const list = () => fs.readdirSync(dir).filter(f => f.endsWith('.job')).sort().map(f => { const id = f.slice(0, -4), j = read(at(id, 'job')); const s = read(at(id, 'state')), stopping = fs.existsSync(at(id, 'stop')); return j && { part:0, text:'', state:stopping ? 'stopped' : 'waiting', ...j, ...s, id, stopping }; }).filter(Boolean);   // in the order they were asked for
  return {
    list, over, add:(file, opts) => { const same = list().find(j => j.state === 'waiting' && j.file === file && JSON.stringify(j.opts) === JSON.stringify(opts)); if (same) return same.id; last = Math.max(last + 1, Date.now()); const id = `${last}-${process.pid}`; write(at(id, 'job'), { file, name:path.basename(file), opts }); return id; },
    stop:id => { if (list().some(j => j.id === id && !over(j))) fs.writeFileSync(at(id, 'stop'), ''); }, stopped:id => fs.existsSync(at(id, 'stop')),
    say:(id, o) => write(at(id, 'state'), o),
    next:() => list().find(j => !over(j)),   // also one that was being filmed when the computer was turned off: the holes that are ready are not filmed again
    tidy:() => { const l = list().filter(over), ahead = j => j.opts?.early != null; for (const j of [...l.filter(ahead).slice(0, -3), ...l.filter(j => !ahead(j)).slice(0, -KEEP)]) for (const e of ['state', 'stop', 'job']) gone(at(j.id, e)); },
  };
};
// Only one may have it at a time. It is touched every few seconds, so one that was left behind when the computer was turned off is not believed. Answers with how to let go, or null if somebody else has it
const BEAT = 4000, OLD = 20000, alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const held = f => { try { const p = read(f)?.pid, age = Date.now() - fs.statSync(f).mtimeMs; return age < OLD && (!p && age < 2000 || alive(p)); } catch { return false; } };
const lock = f => {
  fs.mkdirSync(path.dirname(f), { recursive:true }); for (let i = 0; i < 2; i++) try { fs.writeFileSync(f, JSON.stringify({ pid:process.pid }), { flag:'wx' }); const mine = () => read(f)?.pid === process.pid, t = setInterval(() => { try { if (mine()) fs.utimesSync(f, new Date(), new Date()); } catch {} }, BEAT), free = () => { clearInterval(t); process.off('exit', free); if (mine()) gone(f); }; t.unref(); process.on('exit', free); return free; }
  catch (e) { if (e.code !== 'EEXIST') throw e; if (held(f)) return null; gone(f); } return null;
};
module.exports = { queue, lock, held, read, write };
