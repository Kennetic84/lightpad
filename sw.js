// Offline support: network first, cached copy when offline (so the app also starts at a venue with no internet).
const CACHE = 'lightpad-v77';
const SHELL = ['./', 'index.html', 'download.html', 'resolume.html', 'resolume-da.html', 'opsaetning.html','claude-pc.html', 'try.html', 'js/try.js', 'js/plugin-shaders.js', 'js/palettes.js', 'tools/led-kalibrering.html', 'tools/led-pixelkort.html', 'tools/resolume-setup.html', 'docs/make-an-effect-prompt.txt', 'css/app.css', 'manifest.json', 'js/app.js', 'js/engine.js', 'js/effects.js', 'js/glsl.js', 'js/rz.js', 'js/sims.js',
  'js/palettes.js', 'js/tempo.js', 'js/touch.js', 'js/dmx.js', 'js/bridge.js', 'js/midi.js', 'js/scenes.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(e.request.method !== 'GET' || u.pathname.startsWith('/ytcache/') || (u.origin !== location.origin && !u.hostname.includes('fonts.g'))) return;
  // own files: always ask the server if there is a newer one, so an update shows at once and not after the browser's 10 minutes
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: 'no-cache' } : {}).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
