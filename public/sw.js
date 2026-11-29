const CACHE='cotego-shell-20261129-programme-01';
const SHELL=['/','/manifest.webmanifest','/favicon.svg','/cotego-rework.css','/cotego-programme.css?v=1','/fonts/barlow-condensed-bold.woff2','/media/programme-stade.jpg','/cotego-sport.css?v=20261129-football-desk','/cotego-platform.js?v=20261129-match-lab','/live-scores.js','/cotego-media.js?v=20261115-1','/cotego-presentation.js?v=20261115-1','/cotego-match-lab.js?v=1','/cotego-match-evidence.js?v=1','/data/wyscout-2017-18.json'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async()=>{for(const name of await caches.keys()) if(name.startsWith('cotego-shell-') && name !== CACHE) await caches.delete(name);await self.clients.claim()})()));
self.addEventListener('fetch', event => {
  const request=event.request;
  if(request.method!=='GET' || new URL(request.url).origin!==self.location.origin)return;
  // Live match feeds and prediction audit must never be served from the offline shell cache.
  if(new URL(request.url).pathname === '/api' || new URL(request.url).pathname.startsWith('/api/'))return;
  if(request.mode==='navigate')event.respondWith(fetch(request).catch(()=>caches.match('/')));
  else event.respondWith(caches.match(request).then(response=>response||fetch(request)));
});
