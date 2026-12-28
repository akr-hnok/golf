// Notifications to phones and computers where the game is closed. The browser there gives out an address at its maker's push service, and we send a message to it, sealed so that only that browser can read it (RFC 8291), and signed so that the push service knows it is from us (RFC 8292).
// This is the only thing here that calls out, so it is off unless it is asked for. The addresses come from the players: only those of the push services we know are ever called, as this could otherwise be used to reach into the home network.
// file: our own key, made the first time. about: a page about the game, for the push services. post(url, headers, body): sends it, and gives the status
const fs = require('fs'), https = require('https'), crypto = require('crypto');
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/, MOST = 50, un = s => Buffer.from(s, 'base64url'), B64 = /^[\w-]{1,200}$/;   // MOST: messages on their way at once. More than that are left out, as the invitation waits in the game anyway
const net = (url, headers, body) => new Promise((ok, no) => { const r = https.request(url, { method:'POST', headers:{ ...headers, 'content-length':body.length }, timeout:10000 }, a => { a.resume(); ok(a.statusCode); }); r.on('timeout', () => r.destroy(new Error('no answer'))); r.on('error', no); r.end(body); });   // it follows no redirects

// text for one browser. pair and salt: only given by the test
const seal = (text, to, pair, salt = crypto.randomBytes(16)) => {
  const key = un(to.k), hkdf = (s, k, info, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, info, n)); if (!pair) { pair = crypto.createECDH('prime256v1'); pair.generateKeys(); }
  const mine = pair.getPublicKey(), ikm = hkdf(un(to.a), pair.computeSecret(key), Buffer.concat([Buffer.from('WebPush: info\0'), key, mine]), 32), c = crypto.createCipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
  return Buffer.concat([salt, Buffer.from([0, 0, 16, 0, mine.length]), mine, c.update(text), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
};
// What a browser sent about itself: { e: the address, k and a: its keys }, or null
const clean = s => { try { const u = new URL(s.e); if (typeof s.e !== 'string' || s.e.length > 600 || u.protocol !== 'https:' || u.port || u.username || u.password || !HOSTS.test(u.hostname) || !B64.test(s.k) || !B64.test(s.a) || un(s.a).length !== 16 || un(s.k).length !== 65) return null; seal('', s); return { e:u.href, k:s.k, a:s.a }; } catch { return null; } };

const create = ({ file, about, post = net, now = Date.now }) => {
  let pair; try { pair = JSON.parse(fs.readFileSync(file, 'utf8')); crypto.createPrivateKey({ key:pair, format:'jwk' }); } catch (e) { if (e.code !== 'ENOENT') throw e; pair = crypto.generateKeyPairSync('ec', { namedCurve:'P-256' }).privateKey.export({ format:'jwk' }); fs.writeFileSync(file, JSON.stringify(pair), { mode:0o600 }); }   // a broken file stops the server: with a new key every notification that is turned on would be lost
  const secret = crypto.createPrivateKey({ key:pair, format:'jwk' }), key = Buffer.concat([Buffer.from([4]), un(pair.x), un(pair.y)]).toString('base64url'), json = o => Buffer.from(JSON.stringify(o)).toString('base64url'); let busy = 0;
  const sign = url => { const t = json({ typ:'JWT', alg:'ES256' }) + '.' + json({ aud:new URL(url).origin, exp:Math.floor(now() / 1000) + 12 * 3600, sub:about }); return `vapid t=${t}.${crypto.sign('sha256', Buffer.from(t), { key:secret, dsaEncoding:'ieee-p1363' }).toString('base64url')}, k=${key}`; };
  // false: that browser does not want them any more, so forget it. topic: a later message with the same one takes the place of the first. secs: how long it is worth waiting for a phone that is off
  const send = async (to, o, topic, secs) => {
    if (busy >= MOST) return true; busy++;
    try { const s = await post(to.e, { authorization:sign(to.e), 'content-encoding':'aes128gcm', 'content-type':'application/octet-stream', ttl:String(Math.max(0, Math.floor(secs))), topic, urgency:'high' }, seal(JSON.stringify(o), to)); if (s === 404 || s === 410) return false; if (s >= 300) console.error('No notification:', new URL(to.e).hostname, 'says', s); }
    catch (e) { console.error('No notification:', new URL(to.e).hostname, e.code || e.message); } finally { busy--; } return true;
  };
  return { key, clean, send };
};
module.exports = { create, clean, seal };
