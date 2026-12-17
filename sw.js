/* Service Worker — Cifra Pocket (Safari iOS 12 compatible)
   Cache-first para app shell; network-first com fallback para cifras.json
   Vendor OCR/PDF: cache-first on-demand (não no install, ficheiros grandes)
*/
var CACHE_VERSION = 'cifras-v41';
var SHELL_CACHE = CACHE_VERSION + '-shell';
/* Uma atualização visual não invalida a biblioteca nem o OCR já guardados. */
var DATA_CACHE = 'cifras-v19-data';
var VENDOR_CACHE = 'cifras-v19-vendor';

var SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=40',
  './app.js?v=41',
  './song-key.js?v=38',
  './guitar-chords.js?v=36',
  './pdf-import.js?v=30',
  './tags.js?v=25',
  './reading-keys.js?v=41',
  './drive.js?v=41',
  './drive.js',
  './drive-config.js',
  './oauth-callback.html',
  './manifest.json?v=23',
  './icons/icon-180.png?v=23',
  './icons/icon-192.png?v=23',
  './icons/icon-512.png?v=23',
  './vendor/fonts/instrument-sans-regular.woff2',
  './vendor/fonts/instrument-sans-semibold.woff2',
  './vendor/fonts/instrument-serif-regular.woff2',
  './vendor/fonts/spline-sans-mono-regular.woff2',
  './vendor/fonts/spline-sans-mono-bold.woff2'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      /* Não voltar a guardar o HTML antigo se ainda estiver na cache HTTP. */
      return cache.addAll(SHELL_ASSETS.map(function (url) {
        return new Request(url, { cache: 'reload' });
      }));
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
          if (key !== SHELL_CACHE && key !== DATA_CACHE && key !== VENDOR_CACHE) {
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

function isVendorRequest(url) {
  try {
    var u = new URL(url);
    return u.origin === self.location.origin && /\/vendor\/(tesseract|pdfjs)\//.test(u.pathname);
  } catch (e) {
    return false;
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
  if (new URL(url).origin !== self.location.origin) {
    return;
  }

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
            return cached.text().then(function (body) {
              return new Response(body, {
                headers: { 'Content-Type': 'application/json', 'X-Cifras-Cache': 'offline' }
              });
            });
          }
          return new Response(null, { status: 503 });
        });
      })
    );
    return;
  }

  /* Motores de extração — cache-first (on-demand) */
  if (isVendorRequest(url)) {
    event.respondWith(
      caches.open(VENDOR_CACHE).then(function (cache) {
        return cache.match(request).then(function (cached) {
          if (cached) {
            return cached;
          }
          return fetch(request).then(function (response) {
            if (response && response.ok) {
              return cache.put(request, response.clone()).catch(function () {}).then(function () {
                return response;
              });
            }
            return response;
          });
        });
      }).catch(function () {
        return fetch(request);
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
        return Response.error();
      });
    })
  );
});
