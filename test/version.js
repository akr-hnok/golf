// node test/version.js
// Every file that index.html names is there, with the right mark of what is in it, and it names every file in js and css. If this fails: node tools/version.js
// And the server has a new version when anything in it has changed. If this fails: node tools/version.js server
const fs = require('fs'), { at, mark, serverMark, FILES, NUMBER } = require('../tools/version.js'), s = fs.readFileSync(at('index.html'), 'utf8'), v = NUMBER.exec(s)?.[2], named = new Set(); let bad = 0; const no = m => { bad++; console.log('BAD', m); };
if (!v) no('there is no version');
for (const [, , f, q] of s.matchAll(FILES)) { named.add(f); if (!fs.existsSync(at(f))) no(f + ' is not there'); else if (q !== mark(f)) no(`${f} has changed. Run "node tools/version.js"`); }
for (const d of ['js', 'css']) for (const f of fs.readdirSync(at(d))) if (!named.has(`${d}/${f}`)) no(`index.html does not name ${d}/${f}`);
{ const p = JSON.parse(fs.readFileSync(at('server/package.json'), 'utf8')); if (!/^1\.\d+\.0$/.test(p.version)) no('the version of the server is odd'); if (p.mark !== serverMark()) no('The server has changed. Run "node tools/version.js server"'); }
console.log(named.size, 'files, version', v); console.log('bad', bad); process.exit(bad ? 1 : 0);
