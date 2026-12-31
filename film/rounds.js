// The saved rounds and their films, as files in a folder. Used by the page and by the generator
const fs = require('fs'), path = require('path'), G = require('./engine.js'), W = G.round;
const read = f => { let t; try { t = fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } let r; try { r = JSON.parse(t); } catch { throw new Error(`${f} is not a saved round`); } const no = W.wrong(r); if (no) throw new Error(`${f}: ${no}`); return r; };
const keep = (f, r) => { fs.mkdirSync(path.dirname(f), { recursive:true }); const t = f + '.new'; fs.writeFileSync(t, JSON.stringify(r, null, 1)); fs.renameSync(t, f); };

// ---- The saved rounds ---- in a folder of their own. A file has its name from what is in it, and gets a new one when that changes, together with its films. A name that somebody has chosen is left alone
const ends = (dir, n) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith(n)).map(f => f.slice(n.length)).filter(e => /^(\.json|\.parts|(-hole-\d+)?(-small|-\d+x\d+-\d+)?\.mp4)$/.test(e)) : [], slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const named = r => [/^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : '', slug(r.course), slug(r.name)].filter(Boolean).join('-');
const store = (dir, file, r, hold = false) => {   // saves r and answers with the name of its file. file: what it was called, or nothing if it is new. hold: it is being filmed, so the name must wait
  const was = file ? file.replace(/\.json$/, '') : '', old = file ? read(path.join(dir, file)) : null; if (file && !old) throw new Error(`${file} is no longer there. Open the round again from the list`);
  const own = (n, q) => n.startsWith(named(q)) && /^(-\d+)?$/.test(n.slice(named(q).length)); if (file && (hold || !own(was, old) || own(was, r))) { keep(path.join(dir, file), r); return file; }
  let n = named(r); for (let i = 2; ends(dir, n).length; i++) n = `${named(r)}-${i}`; if (file) for (const e of ends(dir, was)) fs.renameSync(path.join(dir, was + e), path.join(dir, n + e)); keep(path.join(dir, n + '.json'), r); return n + '.json';
};
const saved = dir => { let l = []; try { l = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch {} return l.map(file => { const at = fs.statSync(path.join(dir, file)).mtimeMs; try { return { file, at, ...G.share.about(read(path.join(dir, file))), film:ends(dir, file.replace(/\.json$/, '')).some(e => e.endsWith('.mp4')) }; } catch (e) { return { file, at, wrong:e.message }; } }).sort((a, b) => b.at - a.at); };   // the last changed first

const films = (r, more = []) => { const l = ends(path.dirname(r), path.basename(r, '.json')).filter(e => e.endsWith('.mp4')).map(e => r.replace(/\.json$/, e)); return [...new Set([...l, ...more])].filter(p => fs.existsSync(p)).map(p => ({ p, film:path.basename(p), full:p, at:Math.round(fs.statSync(p).mtimeMs), size:fs.statSync(p).size })).sort((a, b) => b.at - a.at); };   // the finished films of a round, the newest first. more: those that --out put somewhere else
module.exports = { read, keep, ends, named, store, saved, films };
