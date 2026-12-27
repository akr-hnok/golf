// The game was once played from this address, and saved itself in the browser. This takes that copy away, and then itself. The rounds are not touched.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('golf-files-')) await caches.delete(k); await registration.unregister(); })()));
