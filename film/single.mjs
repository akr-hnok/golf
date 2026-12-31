#!/usr/bin/env node
// Film your round, in one file. It needs Node 22 or newer, Google Chrome and ffmpeg. Start it with: node golf-film.mjs. The guide: https://github.com/osbe/golf/blob/main/film/README.md
// Everything else lies packed at the end. The first time it is unpacked in a folder of its own among the caches, and then run from there as film/film.js. tools/pack.js puts it together, and it lies beside the page on GitHub Pages.
// node golf-film.mjs update: changes this file for the newest one
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const FROM = process.env.FILM_FROM || 'https://osbe.github.io/golf/film/', self = fs.realpathSync(fileURLToPath(import.meta.url)), text = fs.readFileSync(self, 'latin1'), part = k => { const at = text.lastIndexOf(`\n//${k} `); return text.slice(at + k.length + 4, text.indexOf('\n', at + 1)); }, me = JSON.parse(part('INFO'));   // mark: of all that is packed. look: of what decides how a film looks. made: when
const caches = () => { const h = os.homedir(), e = process.env; return process.platform === 'win32' ? path.join(e.LOCALAPPDATA || path.join(h, 'AppData', 'Local'), 'golf-film', 'program') : process.platform === 'darwin' ? path.join(h, 'Library', 'Caches', 'golf-film') : path.join(e.XDG_CACHE_HOME || path.join(h, '.cache'), 'golf-film'); };
const is = (dir, f, n) => { try { return fs.statSync(path.join(dir, f)).size === n; } catch { return false; } }, whole = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, '.files'), 'utf8')).every(([f, n]) => is(dir, f, n)); } catch { return false; } };   // is all of it there? Something may have cleaned up among the caches
const unpack = () => {
  const home = caches(), dir = path.join(home, me.mark), used = d => path.join(d, '.files'); if (!whole(dir)) {   // only what is missing, one file at a time and each at once, as another one may be started at the same time
    const b = zlib.gunzipSync(Buffer.from(part('DATA'), 'base64')), n = b.readUInt32LE(0), list = JSON.parse(b.toString('utf8', 4, 4 + n)), put = (f, d) => { const to = path.join(dir, f), tmp = `${to}.${process.pid}`; fs.mkdirSync(path.dirname(to), { recursive:true }); fs.writeFileSync(tmp, d); try { fs.renameSync(tmp, to); } catch (e) { fs.rmSync(tmp, { force:true }); if (!is(dir, f, d.length)) throw e; } };
    let at = 4 + n; for (const [f, size] of list) { const d = b.subarray(at, at += size); if (!is(dir, f, size)) put(f, d); } put('.files', Buffer.from(JSON.stringify(list)));
  }
  fs.utimesSync(used(dir), new Date(), new Date()); for (const d of fs.readdirSync(home)) if (d !== me.mark && /^[0-9a-f]{16}$/.test(d)) try { if (Date.now() - fs.statSync(used(path.join(home, d))).mtimeMs > 60 * 864e5) fs.rmSync(path.join(home, d), { recursive:true }); } catch {}   // versions that have not been started for two months
  return dir;
};
const ask = async (f, ms) => { const r = await fetch(new URL(f, FROM), { cache:'no-store', signal:AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${r.status} from ${new URL(f, FROM)}`); return r; };
const newer = async ms => { const o = await (await ask('golf-film.json', ms)).json(); return typeof o.sha === 'string' && o.mark !== me.mark && o.made > me.made ? o : null; }, again = o => o.look === me.look ? '' : ' Holes that are filmed already are filmed again with it, if their film is made again.';
const update = async () => {
  const o = await newer(20000); if (!o) return 'This is the newest version'; const b = Buffer.from(await (await ask('golf-film.mjs', 300000)).arrayBuffer()); if (crypto.createHash('sha256').update(b).digest('hex') !== o.sha) throw new Error('What came is not whole. Try again in a few minutes');
  const { mode } = fs.statSync(self); fs.writeFileSync(self + '.new', b, { mode }); fs.renameSync(self + '.new', self); return `Updated. If the program is running, stop it and start it again.${again(o)}`;
};
const near = path.relative(process.cwd(), self), named = near.startsWith('..') || path.isAbsolute(near) ? self : near, call = `node ${/[^\w./\\:-]/.test(named) ? `"${named}"` : named}`;
const main = async () => {
  if (+process.versions.node.split('.')[0] < 22) throw new Error(`Node 22 or newer is needed, and this is ${process.versions.node}`); const [what] = process.argv.slice(2); if (what === 'update') return console.log(await update());
  const dir = unpack(); process.env.FILM_CALL = call; process.argv[1] = path.join(dir, 'film', 'film.js'); await createRequire(process.argv[1])('./film.js').main(); if (!process.argv.slice(2).some(a => ['make', 'link', 'unlink'].includes(a))) newer(5000).then(o => o && console.log(`There is a newer version. Fetch it with: ${call} update.${again(o)}`), () => {});
};
main().catch(e => { console.error(e.cause?.code ? `${e.message}: ${e.cause.code}` : e.message); process.exit(1); });
