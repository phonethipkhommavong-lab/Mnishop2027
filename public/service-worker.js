const CACHE_NAME = 'minishop-pwa-v27';
const ICON_VERSION = '2027mn3';
const ADMIN_ICON_VERSION = '2027admin5';
const SHOP_ICON_VERSION = '2027shop2';
const RIDER_ICON_VERSION = '2027rider2';
const DEFAULT_PUSH_ICON = `/icons/icon-192x192.png?v=${ICON_VERSION}`;
const APP_SHELL_URLS = [
  '/',
  `/manifest.json?v=${ICON_VERSION}`,
  `/manifest-admin.json?v=${ADMIN_ICON_VERSION}`,
  `/manifest-shop.json?v=${SHOP_ICON_VERSION}`,
  `/manifest-rider.json?v=${RIDER_ICON_VERSION}`,
  `/icons/splash-ios.png?v=${ICON_VERSION}`,
  '/icons/admin-splash-ios.png?v=2027admin3',
  `/icons/shop-splash-ios.png?v=${SHOP_ICON_VERSION}`,
  `/icons/rider-splash-ios.png?v=${RIDER_ICON_VERSION}`,
  `/icons/icon-192x192.png?v=${ICON_VERSION}`,
  `/icons/icon-512x512.png?v=${ICON_VERSION}`,
  `/icons/admin-icon-192x192.png?v=${ADMIN_ICON_VERSION}`,
  `/icons/shop-icon-192x192.png?v=${SHOP_ICON_VERSION}`,
  `/icons/rider-icon-192x192.png?v=${RIDER_ICON_VERSION}`,
  `/assets/clean/minishop_logo_2027.png?v=${ICON_VERSION}`,
  `/assets/clean/logo_admin_mshop.png?v=${ADMIN_ICON_VERSION}`,
  `/assets/clean/logo_shop_portal.png?v=${SHOP_ICON_VERSION}`,
  `/assets/clean/logo_rider_portal.png?v=${RIDER_ICON_VERSION}`,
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
const clientReportedVisibility = new Map();

function detectPortalFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl, self.location.origin);
    const host = (u.hostname || '').toLowerCase();
    const path = (u.pathname || '').toLowerCase();
    const portalParam = (u.searchParams.get('portal') || '').toLowerCase();
    if (host.startsWith('admin.') || path === '/admin' || path.startsWith('/admin/') || portalParam === 'admin') {
      return 'admin';
    }
    if (host.startsWith('shop.') || path === '/shop' || path.startsWith('/shop/') || portalParam === 'shop') {
      return 'shop';
    }
    if (host.startsWith('rider.') || path === '/rider' || path.startsWith('/rider/') || portalParam === 'rider') {
      return 'rider';
    }
    return 'customer';
  } catch {
    return 'customer';
  }
}

function detectTargetPortalFromPayload(payload) {
  const explicit = payload && payload.data && payload.data.targetPortal;
  if (explicit === 'customer' || explicit === 'admin' || explicit === 'shop' || explicit === 'rider') {
    return explicit;
  }
  return detectPortalFromUrl((payload && payload.url) || '/');
}

function isWindowClientVisibleInForeground(client) {
  if (!client) return false;
  const reported = clientReportedVisibility.get(client.id);
  const now = Date.now();
  // If client explicitly reported hidden/pagehide recently, trust hidden immediately
  if (reported && reported.visible === false && now - reported.ts < 15000) {
    return false;
  }
  if (client.visibilityState === 'visible' || client.focused === true) {
    return true;
  }
  if (reported && reported.visible === true && now - reported.ts < 20000) {
    return true;
  }
  return false;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'MINISHOP_CLIENT_VISIBILITY' && event.source && event.source.id) {
    clientReportedVisibility.set(event.source.id, {
      visible: data.visible === true,
      portal: data.portal || detectPortalFromUrl(event.source.url || '/'),
      ts: Date.now(),
    });
    if (clientReportedVisibility.size > 60) {
      const cutoff = Date.now() - 120000;
      for (const [id, info] of clientReportedVisibility.entries()) {
        if (info.ts < cutoff) clientReportedVisibility.delete(id);
      }
    }
  }
});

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
  const isExplicitTestPush = canonicalTag === 'minishop-test-push';
  const targetPortal = detectTargetPortalFromPayload(payload);
  const now = Date.now();
  const prevTs = recentPushTagTimestamps.get(canonicalTag);
  if (!isExplicitTestPush && prevTs && now - prevTs < 90000) {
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
      targetPortal,
      ...(payload.data || {}),
    },
  };

  event.waitUntil(
    (async () => {
      const [clientList, subscription] = await Promise.all([
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).catch(() => []),
        self.registration.pushManager && self.registration.pushManager.getSubscription
          ? self.registration.pushManager.getSubscription().catch(() => null)
          : Promise.resolve(null),
      ]);

      const visibleMatchingClients = clientList.filter((client) => {
        const clientPortal = detectPortalFromUrl(client.url || '/');
        return clientPortal === targetPortal && isWindowClientVisibleInForeground(client);
      });

      const isApplePushEndpoint = Boolean(
        subscription &&
          typeof subscription.endpoint === 'string' &&
          subscription.endpoint.includes('web.push.apple.com')
      );

      // CASE 1: User is actively viewing THIS portal in the foreground
      if (!isExplicitTestPush && visibleMatchingClients.length > 0) {
        for (const client of visibleMatchingClients) {
          client.postMessage({
            type: 'MINISHOP_FOREGROUND_PUSH',
            payload: { ...payload, canonicalTag, targetPortal },
          });
        }
        // On Chrome / Android / Edge / Firefox: suppress OS phone notification completely!
        // (On Apple WebKit, Layer 1 server presence already skips sending pushes while foreground;
        //  if a race push ever slips through on iOS, Apple requires showNotification to avoid subscription revocation.)
        if (!isApplePushEndpoint) {
          return;
        }
      }

      // CASE 2: App is minimized, switched away, screen locked, or swiped closed -> show real phone OS notification!
      await self.registration.showNotification(payload.title || 'Mini Shop', options);

      // Inform any background/hidden clients so returning later will not re-fire duplicate in-app popups
      for (const client of clientList) {
        client.postMessage({
          type: 'MINISHOP_BACKGROUND_PUSH_SHOWN',
          payload: { ...payload, canonicalTag, targetPortal },
        });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    '/';
  const targetPortal =
    (event.notification &&
      event.notification.data &&
      event.notification.data.targetPortal) ||
    detectPortalFromUrl(targetUrl);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Prefer focusing an existing window belonging to the SAME portal
        const matchingClient = clientList.find(
          (c) => detectPortalFromUrl(c.url || '/') === targetPortal && 'focus' in c
        );
        if (matchingClient) {
          matchingClient.postMessage({
            type: 'MINISHOP_PUSH_CLICK',
            url: targetUrl,
            data: event.notification.data || {},
          });
          return matchingClient.focus();
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
