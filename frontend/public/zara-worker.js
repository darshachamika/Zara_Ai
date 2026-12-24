self.addEventListener('install', e=>e.waitUntil(caches.open('zara-art-1').then(cache=>cache.addAll(['/zara.svg','/zara-art.svg']))))
self.addEventListener('fetch', e=>{
 const u=new URL(e.request.url)
 if(u.origin===self.location.origin&&['/zara.svg','/zara-art.svg'].includes(u.pathname))e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)))
})
