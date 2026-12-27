// node tools/pages.js <folder>: the game alone, for a web server that only hands out files, such as GitHub Pages. It must be a new or empty folder.
// What the server says in its headers is written into the page instead: run and fetch the game's own files, and talk to the servers that the player adds. A script inside the page is known by its hash.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..'), out = process.argv[2];
if (!out || fs.existsSync(out) && fs.readdirSync(out).length) { console.error('Name a new or empty folder'); process.exit(1); }
fs.mkdirSync(out, { recursive:true }); for (const f of ['app.webmanifest', 'sw.js', 'js', 'css', 'fonts', 'icons', 'LICENSE']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive:true });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), own = [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`), first = '<meta charset="utf-8">\n'; if (html.split(first).length !== 2) throw new Error('Where does the page begin?');
const rules = `default-src 'none'; script-src 'self' ${own.join(' ')}; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; manifest-src 'self'; connect-src 'self' https: wss: http://localhost:* ws://localhost:*; base-uri 'none'; form-action 'none'`;
fs.writeFileSync(path.join(out, 'index.html'), html.replace(first, () => `${first}<meta http-equiv="Content-Security-Policy" content="${rules}">\n<meta name="referrer" content="same-origin">\n`));
console.log('pages ok');
