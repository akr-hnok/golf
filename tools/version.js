// node tools/version.js
// Run it when a file in js or css has changed. It raises the version of the game in index.html by one, and gives each file there a mark of what is in it.
// So browsers fetch a file again only when it has changed, and never mix old and new files.
// node tools/version.js server
// Run it when the server, its image or its chart has changed. It raises the middle number in server/package.json, which is the version that is released.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), at = f => path.join(__dirname, '..', f);
const mark = f => crypto.createHash('sha256').update(fs.readFileSync(at(f))).digest('hex').slice(0, 8);
const kept = d => fs.readdirSync(at(d), { withFileTypes:true }).filter(e => !['node_modules', 'data'].includes(e.name)).flatMap(e => e.isDirectory() ? kept(`${d}/${e.name}`) : [`${d}/${e.name}`]).sort();
const serverMark = () => { const h = crypto.createHash('sha256'); for (const f of ['Dockerfile', ...kept('server'), ...kept('helm/golf')]) h.update(f + '\n').update(f === 'server/package.json' ? fs.readFileSync(at(f), 'utf8').replace(/"(version|mark)": "[^"]*"/g, '') : fs.readFileSync(at(f))); return h.digest('hex').slice(0, 8); };   // of all that makes the image and the chart
module.exports = { at, mark, serverMark, FILES:/((?:src|href)=")((?:js|css)\/[^"?]+)(?:\?v=([^"]*))?"/g, NUMBER:/(<meta name="version" content=")(\d+)"/ };
if (require.main === module && process.argv[2] === 'server') {
  const f = at('server/package.json'), s = fs.readFileSync(f, 'utf8'), m = serverMark(); if (JSON.parse(s).mark === m) console.log('nothing new in the server'); else { const v = +/"version": "1\.(\d+)\./.exec(s)[1] + 1; fs.writeFileSync(f, s.replace(/"version": "[^"]*"/, `"version": "1.${v}.0"`).replace(/"mark": "[^"]*"/, `"mark": "${m}"`)); console.log(`the server is now 1.${v}.0`); }
} else if (require.main === module) {
  const { FILES, NUMBER } = module.exports, s = fs.readFileSync(at('index.html'), 'utf8'), v = +NUMBER.exec(s)[2], news = [];
  fs.writeFileSync(at('index.html'), s.replace(NUMBER, `$1${v + 1}"`).replace(FILES, (_, a, f, q) => { const m = mark(f); if (m !== q) news.push(f); return `${a}${f}?v=${m}"`; }));
  console.log(`version ${v} is now ${v + 1}. New: ${news.join(', ') || 'no files'}`);
}
