const CACHE_NAME = 'minishop-pwa-v17';
const ICON_VERSION = '2027b';
const ADMIN_ICON_VERSION = '2027admin3';
const DEFAULT_PUSH_ICON = `/icons/icon-192x192.png?v=${ICON_VERSION}`;
const APP_SHELL_URLS = [
  '/',
  '/manifest.json?v=2027c',
  `/manifest-admin.json?v=${ADMIN_ICON_VERSION}`,
  '/manifest-shop.json?v=2027shop1',
  '/manifest-rider.json?v=2027rider1',
  '/icons/splash-ios.png?v=2027c',
  `/icons/admin-splash-ios.png?v=${ADMIN_ICON_VERSION}`,
  `/icons/icon-192x192.png?v=${ICON_VERSION}`,
  `/icons/icon-512x512.png?v=${ICON_VERSION}`,
  '/icons/admin-icon-192x192.png?v=2027admin2',
  `/assets/clean/minishop_logo_2027.png?v=${ICON_VERSION}`,
  '/assets/clean/logo_admin_mshop.png?v=2027admin2',
  '/assets/sounds/notification_tritone.mp3',
];

function warmAssetsFromHtml(cache, htmlText) {
  try {
    const assetMatches = htmlText.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g);
    if (!assetMatches) return;
    const uniqueUrls = Array.from(new Set(assetMatches)).slice(0, 6);
    uniqueUrls.forEach((assetUrl) => {
      cache.match(assetUrl).then((existing) => {
        if (existing) return;
        fetch(assetUrl)
          .then((res) => {
            if (res && res.ok) cache.put(assetUrl, res);
          })
          .catch(() => undefined);
      });
    });
  } catch {
    // ignore pre-warm errors
  }
}

const recentPushTagTimestamps = new Map();
function canonicalizeSwPushTag(rawTag) {
  const cleaned = String(rawTag || '').trim();
  if (!cleaned) return '';
  const withoutTs = cleaned.replace(/-\d{12,15}$/, '');
  const paidMatch = withoutTs.match(/^(?:email-)?order-(?:paid|approved)-([A-Za-z0-9_-]+)$/i);
  if (paidMatch) return `order:${paidMatch[1]}:approved`;
  const rejMatch = withoutTs.match(/^(?:email-)?order-rejected-([A-Za-z0-9_-]+)$/i);
  if (rejMatch) return `order:${rejMatch[1]}:rejected`;
  const stageMatch = withoutTs.match(/^order-(?:stage-)?([A-Za-z0-9_-]+)-(approved|paid|packing|shipping|delivered|cancelled|rejected)$/i);
  if (stageMatch) {
    const st = stageMatch[2].toLowerCase();
    return `order:${stageMatch[1]}:${st === 'paid' || st === 'packing' ? 'approved' : st}`;
  }
  return withoutTs.toLowerCase();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL_URLS).catch(() => undefined);
        // Pre-warm the fresh root HTML + its hashed JS/CSS chunks during SW install
        try {
          const freshRoot = await fetch('/', { cache: 'no-cache' });
          if (freshRoot && freshRoot.ok) {
            const htmlClone = freshRoot.clone();
            await cache.put('/', freshRoot);
            const htmlText = await htmlClone.text();
            warmAssetsFromHtml(cache, htmlText);
          }
        } catch {
          // offline install fallback
        }
      })
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache API calls, SSE streams, or media uploads
  if (url.pathname.startsWith('/api/')) return;

  // Instant Cache-First + Background Revalidate for HTML navigations
  // Delivers index.html in <5ms so the splash animation plays immediately with ZERO 1-2s black screen,
  // while silently updating HTML + hashed JS/CSS chunks in the background for automatic updates.
  if (request.mode === 'navigate') {
    const isOneClickAction =
      url.searchParams.has('adminAction') || url.searchParams.has('admin_approve');
    if (isOneClickAction) {
      event.respondWith(fetch(request).catch(() => caches.match('/')));
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match('/');
        const networkPromise = fetch('/', { cache: 'no-cache' })
          .then(async (response) => {
            if (response && response.ok) {
              const copyForCache = response.clone();
              const copyForScan = response.clone();
              await cache.put('/', copyForCache);
              copyForScan
                .text()
                .then((htmlText) => warmAssetsFromHtml(cache, htmlText))
                .catch(() => undefined);
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const net = await networkPromise;
        return net || (await cache.match(request));
      })
    );
    return;
  }

  // Network-first for manifests & app icons so Home Screen / WebAPK icon updates apply immediately
  if (
    url.pathname === '/manifest.json' ||
    url.pathname === '/manifest-admin.json' ||
    url.pathname === '/manifest-shop.json' ||
    url.pathname === '/manifest-rider.json' ||
    url.pathname === '/assets/clean/logo_admin_mshop.png' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/favicon.ico'
  ) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Stale-while-revalidate for static assets
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

// ==================== WEB PUSH NOTIFICATIONS ====================
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Mini Shop',
    body: 'ທ່ານມີການແຈ້ງເຕືອນໃໝ່',
    url: '/',
    tag: 'minishop-notification',
    icon: DEFAULT_PUSH_ICON,
    badge: DEFAULT_PUSH_ICON,
    data: {},
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          ...payload,
          ...parsed,
        };
      }
    }
  } catch {
    try {
      const text = event.data ? event.data.text() : '';
      if (text) payload.body = text;
    } catch {
      // use default payload
    }
  }

  const canonicalTag = canonicalizeSwPushTag(payload.tag) || `minishop-${Date.now()}`;
  const now = Date.now();
  const prevTs = recentPushTagTimestamps.get(canonicalTag);
  if (prevTs && now - prevTs < 90000) {
    // Drop duplicate push for the exact same order/status event within 90s
    return;
  }
  recentPushTagTimestamps.set(canonicalTag, now);
  if (recentPushTagTimestamps.size > 100) {
    for (const [k, ts] of recentPushTagTimestamps.entries()) {
      if (now - ts > 120000) recentPushTagTimestamps.delete(k);
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || DEFAULT_PUSH_ICON,
    badge: payload.badge || DEFAULT_PUSH_ICON,
    sound: '/assets/sounds/notification_tritone.mp3',
    tag: canonicalTag,
    renotify: false,
    requireInteraction: false,
    vibrate: [180, 80, 180],
    data: {
      url: payload.url || '/',
      ...(payload.data || {}),
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title || 'Mini Shop', options),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({
              type: 'MINISHOP_PUSH_RECEIVED',
              payload: { ...payload, canonicalTag },
            });
          }
        })
        .catch(() => undefined),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'MINISHOP_PUSH_CLICK',
              url: targetUrl,
              data: event.notification.data || {},
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
