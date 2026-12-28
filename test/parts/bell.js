// For the tests of notifications.
const crypto = require('crypto'), assert = require('assert'), un = s => Buffer.from(s, 'base64url');
// A browser: gives out an address, and opens what comes there
let k = 0; module.exports = host => { const pair = crypto.createECDH('prime256v1'), auth = crypto.randomBytes(16); pair.generateKeys(); return { sub:{ e:`https://${host || 'fcm.googleapis.com'}/fcm/send/${++k}`, k:pair.getPublicKey('base64url'), a:auth.toString('base64url') }, open(b) {
  const hkdf = (s, k, info, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, info, n)), salt = b.subarray(0, 16), n = b[20], key = b.subarray(21, 21 + n), ikm = hkdf(auth, pair.computeSecret(key), Buffer.concat([Buffer.from('WebPush: info\0'), pair.getPublicKey(), key]), 32), d = crypto.createDecipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(b.subarray(-16)); const t = Buffer.concat([d.update(b.subarray(21 + n, -16)), d.final()]); assert.equal(t.at(-1), 2); return JSON.parse(t.subarray(0, -1)); } }; };
