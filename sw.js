/* Service Worker — Cifras Offline (Safari iOS 12 compatible)
   Cache-first para app shell; network-first com fallback para cifras.json
*/
var CACHE_VERSION = 'cifras-v2';
var SHELL_CACHE = CACHE_VERSION + '-shell';
var DATA_CACHE = CACHE_VERSION + '-data';

var SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.addAll(SHELL_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== SHELL_CACHE && key !== DATA_CACHE) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isCifrasRequest(url) {
  try {
    var u = new URL(url);
    var path = u.pathname;
    return path.indexOf('cifras.json') !== -1;
  } catch (e) {
    return url.indexOf('cifras.json') !== -1;
  }
}

function isNavigationRequest(request) {
  return request.mode === 'navigate' ||
    (request.method === 'GET' &&
      request.headers.get('accept') &&
      request.headers.get('accept').indexOf('text/html') !== -1);
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  var url = request.url;

  /* cifras.json — network-first, fallback cache */
  if (isCifrasRequest(url)) {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(DATA_CACHE).then(function (cache) {
            /* Guardar sem query string para reutilizar offline */
            cache.put('./cifras.json', copy);
          });
        }
        return response;
      }).catch(function () {
        return caches.match('./cifras.json').then(function (cached) {
          if (cached) {
            return cached;
          }
          return new Response('[]', {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        });
      })
    );
    return;
  }

  /* Navegação — servir index.html do cache se offline */
  if (isNavigationRequest(request)) {
    event.respondWith(
      fetch(request).then(function (response) {
        return response;
      }).catch(function () {
        return caches.match('./index.html').then(function (cached) {
          return cached || caches.match('./');
        });
      })
    );
    return;
  }

  /* App shell e restantes — cache-first */
  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var clone = response.clone();
          caches.open(SHELL_CACHE).then(function (cache) {
            cache.put(request, clone);
          });
        }
        return response;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});
