const CACHE_NAME = 'cotiza-facil-v1';
const APP_URL = '/';

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async cache => {
            const response = await fetch(APP_URL);
            if (!response.ok) throw new Error('No se pudo guardar la pantalla inicial para usar sin conexión.');
            await cache.put(APP_URL, response.clone());

            const html = await response.text();
            const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
                .map(([, path]) => new URL(path, self.location.origin))
                .filter(url => url.origin === self.location.origin && url.pathname.startsWith('/_next/static/'));
            await Promise.all(assets.map(async url => {
                const asset = await fetch(url);
                if (asset.ok) await cache.put(url, asset);
            }));
        })
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(names => Promise.all(names
                .filter(name => name.startsWith('cotiza-facil-') && name !== CACHE_NAME)
                .map(name => caches.delete(name))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

    const url = new URL(request.url);
    if (request.mode === 'navigate' && url.pathname === '/') {
        event.respondWith(
            fetch(request)
                .then(response => {
                    if (response.ok) {
                        return caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()))
                            .then(() => response);
                    }
                    return response;
                })
                .catch(async () => {
                    const cached = await caches.match(request, { ignoreSearch: true });
                    if (cached) return cached;
                    const appShell = await caches.match(APP_URL);
                    if (appShell) return appShell;
                    throw new Error('Cotiza Fácil no está disponible sin conexión todavía.');
                }),
        );
        return;
    }

    if (url.pathname.startsWith('/_next/static/')) {
        event.respondWith(
            caches.match(request).then(cached => {
                const update = fetch(request).then(response => {
                    if (response.ok) {
                        return caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()))
                            .then(() => response);
                    }
                    return response;
                });
                return cached ?? update;
            }),
        );
    }
});
