// Service Worker Galery Rasa PWA — Sinkron dengan index.html & Supabase Cloud
const CACHE_NAME = 'galery-rasa-pwa-v1.2.0';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './Logo.jpeg',
  './icon-192.png',
  './icon-512.png'
];

// Domain CDN statis yang aman dicache untuk kecepatan buka di HP
const SAFE_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // Gunakan allSettled agar gagal 1 file (misal ikon belum terupload) tidak membatalkan instalasi SW
      Promise.allSettled(
        APP_SHELL.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' })).catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('galery-rasa-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 1. Abaikan semua non-GET (POST/PUT/PATCH/DELETE transaksi Supabase, upload nota/foto)
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 2. Abaikan protokol non-HTTP(S) seperti chrome-extension://
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 3. WAJIB BYPASS TOTAL untuk semua endpoint Supabase (Auth, REST API, Realtime, Storage)
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    req.headers.has('authorization')
  ) {
    return;
  }

  // 4. Navigasi halaman HTML (index.html, ./, atau ?mode=katalog): Network-First
  // Memastikan update index.html di GitHub Pages langsung masuk, tapi tetap bisa dibuka saat sinyal putus
  if (req.mode === 'navigate' || (url.origin === self.location.origin && url.pathname.endsWith('.html'))) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  // 5. Aset lokal milik repo Galery_Rasa (Logo.jpeg, icon-192.png, icon-512.png, manifest.json):
  // Stale-While-Revalidate -> tampil cepat sekaligus diam-diam ambil versi terbaru dari GitHub
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && res.status === 200) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);

          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // 6. Aset CDN statis (Tailwind, Lucide, Supabase SDK JS, Google Fonts): Stale-While-Revalidate
  if (SAFE_CDN_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && (res.status === 200 || res.type === 'opaque')) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);

          return cached || networkFetch;
        })
      )
    );
    return;
  }
});
