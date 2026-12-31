// node tools/pages.js <folder>: the game alone, for a web server that only hands out files, such as GitHub Pages. It must be a new or empty folder.
// What the server says in its headers is written into the page instead: run and fetch the game's own files, and talk to the servers that the player adds. A script inside the page is known by its hash.
const fs = require('fs'), path = require('path'), { rules } = require('./files.js'), root = path.join(__dirname, '..'), out = process.argv[2];
if (!out || fs.existsSync(out) && fs.readdirSync(out).length) { console.error('Name a new or empty folder'); process.exit(1); }
fs.mkdirSync(out, { recursive:true }); for (const f of ['app.webmanifest', 'sw.js', 'js', 'css', 'fonts', 'icons', 'LICENSE']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive:true });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), first = '<meta charset="utf-8">\n'; if (html.split(first).length !== 2) throw new Error('Where does the page begin?');
fs.writeFileSync(path.join(out, 'index.html'), html.replace(first, () => `${first}<meta http-equiv="Content-Security-Policy" content="${rules(html, 'https: wss: http://localhost:* ws://localhost:*')}">\n<meta name="referrer" content="same-origin">\n`));
// ---- The film's page ---- in a folder of its own, see film/page/online.js. The files have a mark of what is in them, so that a browser never mixes old and new ones
{
  const { mark } = require('./version.js'), film = path.join(out, 'film'), own = { 'page.css':'page', 'page.js':'page', 'card.js':'page', 'online.js':'page', 'round.js':'.', 'shots.js':'.', 'share.js':'.' }; fs.mkdirSync(film); for (const f in own) fs.cpSync(path.join(root, 'film', own[f], f), path.join(film, f));
  let t = fs.readFileSync(path.join(root, 'film/page/page.html'), 'utf8'); if (t.split(first).length !== 2) throw new Error('Where does the page of the film begin?'); t = t.replace('<script src="/film/page.js">', '<script src="/film/share.js"></script><script src="/film/online.js"></script>$&').replace(/(src|href)="\/film\/([a-z]+\.\w+)"/g, (_, a, f) => `${a}="${f}?v=${mark(path.posix.join('film', own[f], f))}"`).replace(/(src|href)="\/((?:js|css)\/[^"]+)"/g, (_, a, f) => `${a}="../${f}?v=${mark(f)}"`).replace(/(src|href)="\/(icons\/[^"]+)"/g, '$1="../$2"');
  const later = [...html.matchAll(/<link rel="later" href="(js\/[^"]+)">/g)].map(m => `<link rel="later" href="../${m[1]}">\n`); if (!later.length) throw new Error('Where are the courses?'); t = t.replace('</head>', () => later.join('') + '</head>');
  if (/(src|href)="\//.test(t) || !t.includes('online.js?v=')) throw new Error('A file of the film is missing'); fs.writeFileSync(path.join(film, 'index.html'), t.replace(first, () => `${first}<meta http-equiv="Content-Security-Policy" content="${rules(t, 'https: http://localhost:* http://127.0.0.1:*')}">\n<meta name="referrer" content="same-origin">\n`));
}
console.log('pages ok');
