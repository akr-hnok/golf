// Every shot in the online games, so that they can be watched later. One file for each game, and a new shot goes last in it.
// A shot: whose it is (the player's id in the game) in two bytes, the hole and the strokes before it in one each, how long it is in two, and then the shot as js/replay.js packs it. Nothing here looks inside: the game that shows it checks everything.
// max.shot: bytes in one shot. max.hole: for one player on one hole. max.game: for one game. max.log: for all of it together. room(): lets go of the oldest shots that can be spared, false when there are none. share(code): the one who made this game has filled their part, so that nobody can push out what others have saved.
const fs = require('fs'), path = require('path'), HEAD = 6, TEXT = /^[A-Za-z0-9+/]+={0,2}$/;
module.exports = ({ dir, max, room = () => false, share = () => false }) => {
  fs.mkdirSync(dir, { recursive:true }); const files = new Map(), known = new Map(), file = code => path.join(dir, code + '.bin');   // files: code -> bytes. known: code -> where the shots are, for the games asked about last
  let all = 0; for (const f of fs.readdirSync(dir)) { const m = /^([A-Z0-9]+)\.bin$/.exec(f); if (m) { const n = fs.statSync(path.join(dir, f)).size; files.set(m[1], n); all += n; } else if (f.endsWith('.tmp')) fs.rmSync(path.join(dir, f)); }
  const size = (code, n) => { all += n - (files.get(code) || 0); if (n) files.set(code, n); else files.delete(code); };
  const list = code => {              // [{ id, i, k, at, n }]
    let a = known.get(code); if (!a) { a = []; if (files.has(code)) { const b = fs.readFileSync(file(code)); let at = 0; while (at + HEAD <= b.length && at + HEAD + b.readUInt16BE(at + 4) <= b.length) { const n = b.readUInt16BE(at + 4); a.push({ id:b.readUInt16BE(at), i:b[at + 2], k:b[at + 3], at:at + HEAD, n }); at += HEAD + n; } if (at < b.length) { fs.truncateSync(file(code), at); size(code, at); } } }   // the power went in the middle of a shot
    known.delete(code); known.set(code, a); if (known.size > 50) known.delete(known.keys().next().value); return a;
  };
  const put = (code, id, i, k, text) => {   // 1: saved. 0: it was here already, and the first one stands. -1: there is no room
    const b = Buffer.from(text, 'base64'), a = list(code); if (a.some(s => s.id === id && s.i === i && s.k === k)) return 0;
    if (b.length > max.shot || a.reduce((n, s) => n + (s.id === id && s.i === i ? s.n : 0), b.length) > max.hole || (files.get(code) || 0) + b.length > max.game || share(code)) return -1; while (all + b.length + HEAD > max.log) if (!room()) return -1;
    const at = files.get(code) || 0, h = Buffer.alloc(HEAD); h.writeUInt16BE(id); h[2] = i; h[3] = k; h.writeUInt16BE(b.length, 4);
    try { fs.appendFileSync(file(code), Buffer.concat([h, b])); } catch (e) { console.error('Could not save a shot', e.message); try { fs.truncateSync(file(code), at); } catch {} known.delete(code); return -1; }
    a.push({ id, i, k, at:at + HEAD, n:b.length }); size(code, at + HEAD + b.length); return 1;
  };
  const read = (code, i) => {         // all shots on a hole, as [id, strokes before, shot], each player's in order
    const a = list(code).filter(s => s.i === i).sort((p, q) => p.id - q.id || p.k - q.k); if (!a.length) return []; const fd = fs.openSync(file(code), 'r');
    try { return a.map(s => { const b = Buffer.alloc(s.n); fs.readSync(fd, b, 0, s.n, s.at); return [s.id, s.k, b.toString('base64')]; }); } finally { fs.closeSync(fd); }
  };
  const drop = code => { known.delete(code); if (files.has(code)) { size(code, 0); fs.rmSync(file(code), { force:true }); } };
  const forget = (code, id) => {      // one player's shots go
    const a = list(code), keep = a.filter(s => s.id !== id); if (keep.length === a.length) return; if (!keep.length) return drop(code);
    const b = fs.readFileSync(file(code)), out = Buffer.concat(keep.map(s => b.subarray(s.at - HEAD, s.at + s.n))); fs.writeFileSync(file(code) + '.tmp', out); fs.renameSync(file(code) + '.tmp', file(code)); known.delete(code); size(code, out.length);
  };
  return { put, read, list, drop, forget, files, get all() { return all; }, ok:t => typeof t === 'string' && t.length <= Math.ceil(max.shot / 3) * 4 && TEXT.test(t) };
};
