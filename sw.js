// Offline support. Every file of one version is stored together at install, and requests are
// answered from that store first, always. Nothing expires and nothing is revalidated, so an
// installed copy keeps working for as long as the browser keeps its data.
/* precache:start */
const VERSION = 'babad55bcfbe';
const FILES = [
 "index.html",
 "manifest.webmanifest",
 "css/main.css",
 "src/audio/audio.js",
 "src/audio/songs.js",
 "src/boot-guard.js",
 "src/cars/details.js",
 "src/cars/model.js",
 "src/core/gfx.js",
 "src/core/governor.js",
 "src/core/input.js",
 "src/core/math.js",
 "src/core/pwa.js",
 "src/core/quality.js",
 "src/core/release.js",
 "src/core/storage.js",
 "src/core/warm.js",
 "src/fx/particles.js",
 "src/fx/textures.js",
 "src/game/camera.js",
 "src/game/drive.js",
 "src/game/game.js",
 "src/game/rules.js",
 "src/game/traffic.js",
 "src/main.js",
 "src/track/path.js",
 "src/track/stages.js",
 "src/ui/ui.js",
 "src/world/flora.js",
 "src/world/gen-worker.js",
 "src/world/gen.js",
 "src/world/grass.js",
 "src/world/ground.js",
 "src/world/landmarks.js",
 "src/world/lands.js",
 "src/world/looks.js",
 "src/world/models.js",
 "src/world/road.js",
 "src/world/signs.js",
 "src/world/skies.js",
 "src/world/sky.js",
 "src/world/stage-world.js",
 "src/world/water.js",
 "vendor/three/addons/csm/CSMFrustum.js",
 "vendor/three/addons/csm/CSMShadowNode.js",
 "vendor/three/addons/math/Halton.js",
 "vendor/three/addons/tsl/display/BloomNode.js",
 "vendor/three/addons/tsl/display/GTAONode.js",
 "vendor/three/addons/tsl/display/TAAUNode.js",
 "vendor/three/addons/tsl/utils/TAAUtils.js",
 "vendor/three/addons/utils/Reprojection.js",
 "vendor/three/three.core.js",
 "vendor/three/three.nodes.js",
 "vendor/three/three.tsl.js",
 "vendor/three/three.webgpu.js",
 "assets/audio/cassette.mp3",
 "assets/audio/costa.mp3",
 "assets/audio/fireworks.mp3",
 "assets/audio/loops.json",
 "assets/audio/overdrive.mp3",
 "assets/data/cars.bin",
 "assets/fonts/barlow-condensed-latin-500-normal.woff2",
 "assets/fonts/barlow-condensed-latin-600-normal.woff2",
 "assets/fonts/barlow-condensed-latin-700-italic.woff2",
 "assets/fonts/barlow-condensed-latin-800-italic.woff2",
 "assets/fonts/barlow-semi-condensed-latin-500-normal.woff2",
 "assets/fonts/barlow-semi-condensed-latin-700-normal.woff2",
 "assets/fonts/sansita-swashed-latin-800-normal.woff2",
 "assets/icons/apple-touch-icon.png",
 "assets/icons/icon-192.png",
 "assets/icons/icon-512.png",
 "assets/icons/icon-maskable-512.png",
 "assets/icons/icon.svg",
 "assets/sky/cala.jpg",
 "assets/sky/elder.jpg",
 "assets/sky/marsh.jpg",
 "assets/sky/neon.jpg",
 "assets/sky/redgate.jpg",
 "assets/sky/thunder.jpg",
 "assets/sky/tramonto.jpg",
 "assets/sky/vigna.jpg",
 "assets/sky/whitecrown.jpg",
 "assets/stages/aurora.jpg",
 "assets/stages/cala.jpg",
 "assets/stages/elder.jpg",
 "assets/stages/marsh.jpg",
 "assets/stages/neon.jpg",
 "assets/stages/redgate.jpg",
 "assets/stages/thunder.jpg",
 "assets/stages/tramonto.jpg",
 "assets/stages/vigna.jpg",
 "assets/stages/whitecrown.jpg"
];
/* precache:end */
const PREFIX = 'solstrada-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // All or nothing: a half-filled cache would break offline play, so any failure aborts.
    await cache.addAll(FILES.map((f) => new Request(new URL(f, self.registration.scope), { cache: 'reload' })));
    // First install takes over at once. Updates wait until the player accepts them.
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Any navigation inside the scope is the game, whatever its query string.
    const hit = await cache.match(req.mode === 'navigate' ? new URL('index.html', self.registration.scope).href : req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      // Repairs the cache if the browser dropped a single entry.
      const name = req.mode === 'navigate' ? 'index.html' : url.pathname.slice(new URL(self.registration.scope).pathname.length);
      if (res.ok && FILES.includes(name)) cache.put(new URL(name, self.registration.scope).href, res.clone());
      return res;
    } catch { return new Response('Offline', { status: 503, statusText: 'Offline' }); }
  })());
});
