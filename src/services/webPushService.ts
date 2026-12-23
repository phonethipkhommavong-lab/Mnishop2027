import { AppLanguage } from '../types/shop';
import { getAdminAuthHeaders } from './adminAuthService';
import { getRiderAuthHeaders } from './riderAuthService';
import { getCustomerAuthHeaders } from './accountSyncService';

const PUSH_DISMISSED_UNTIL_KEY = 'minishop_push_prompt_dismissed_until_v1';
const PUSH_ENDPOINT_KEY = 'minishop_push_active_endpoint_v1';

export type WebPushPermissionStatus =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export function isIosBrowserNeedsHomeScreen(): boolean {
  return isIosDevice() && !isStandalonePwa();
}

export function getWebPushPermissionStatus(): WebPushPermissionStatus {
  if (!isWebPushSupported()) return 'unsupported';
  return Notification.permission as WebPushPermissionStatus;
}

export function isPushPromptDismissed(): boolean {
  try {
    const raw = localStorage.getItem(PUSH_DISMISSED_UNTIL_KEY);
    if (!raw) return false;
    return Number(raw) > Date.now();
  } catch {
    return false;
  }
}

export function dismissPushPromptForDays(days = 3): void {
  try {
    localStorage.setItem(
      PUSH_DISMISSED_UNTIL_KEY,
      String(Date.now() + days * 24 * 60 * 60 * 1000)
    );
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker.register('/service-worker.js');
    }
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key', {
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    return typeof data.publicKey === 'string' && data.publicKey.length > 20
      ? data.publicKey
      : null;
  } catch {
    return null;
  }
}

async function postSubscriptionToServer(params: {
  subscription: PushSubscription;
  customerId?: string;
  phone?: string;
  role: 'customer' | 'admin' | 'shop_owner' | 'rider';
}): Promise<boolean> {
  try {
    const subJson = params.subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return false;
    }
    const headers: HeadersInit =
      params.role === 'rider'
        ? getRiderAuthHeaders(true)
        : params.role === 'admin' || params.role === 'shop_owner'
        ? getAdminAuthHeaders(true)
        : getCustomerAuthHeaders(true);
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          expirationTime: subJson.expirationTime ?? null,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        },
        customerId: params.customerId,
        phone: params.phone,
        role: params.role,
      }),
    });
    if (res.ok) {
      try {
        localStorage.setItem(PUSH_ENDPOINT_KEY, subJson.endpoint);
      } catch {
        // ignore
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function subscribeCurrentDeviceToWebPush(params: {
  customerId?: string;
  phone?: string;
  role: 'customer' | 'admin' | 'shop_owner' | 'rider';
}): Promise<{ ok: boolean; permission: WebPushPermissionStatus; error?: string }> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      error: isIosBrowserNeedsHomeScreen()
        ? 'IOS_ADD_TO_HOME_SCREEN'
        : 'UNSUPPORTED',
    };
  }

  let permission = Notification.permission as WebPushPermissionStatus;
  if (permission !== 'granted') {
    permission = (await Notification.requestPermission()) as WebPushPermissionStatus;
  }
  if (permission !== 'granted') {
    return { ok: false, permission, error: 'PERMISSION_DENIED' };
  }

  const reg = await getReadyServiceWorkerRegistration();
  if (!reg || !reg.pushManager) {
    return { ok: false, permission, error: 'SERVICE_WORKER_UNAVAILABLE' };
  }

  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) {
    return { ok: false, permission, error: 'VAPID_KEY_UNAVAILABLE' };
  }

  try {
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const saved = await postSubscriptionToServer({
      subscription,
      customerId: params.customerId,
      phone: params.phone,
      role: params.role,
    });
    return { ok: saved, permission };
  } catch (err) {
    // If existing subscription used a stale VAPID key, resubscribe cleanly
    try {
      const oldSub = await reg.pushManager.getSubscription();
      if (oldSub) await oldSub.unsubscribe();
      const freshSub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const saved = await postSubscriptionToServer({
        subscription: freshSub,
        customerId: params.customerId,
        phone: params.phone,
        role: params.role,
      });
      return { ok: saved, permission };
    } catch {
      return {
        ok: false,
        permission,
        error: err instanceof Error ? err.message : 'SUBSCRIBE_FAILED',
      };
    }
  }
}

/**
 * Silently ensures an already-granted device stays registered on the server
 * whenever a user logs in or opens the app (resilient to serverless cold starts).
 */
export async function syncExistingPushSubscription(params: {
  customerId?: string;
  phone?: string;
  role: 'customer' | 'admin' | 'shop_owner' | 'rider';
}): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg || !reg.pushManager) return false;

  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const publicKey = await fetchVapidPublicKey();
      if (!publicKey) return false;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    return await postSubscriptionToServer({
      subscription: sub,
      customerId: params.customerId,
      phone: params.phone,
      role: params.role,
    });
  } catch {
    return false;
  }
}

export async function unsubscribeCurrentDeviceFromWebPush(): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg || !reg.pushManager) return false;
  try {
    const sub = await reg.pushManager.getSubscription();
    const endpoint = sub?.endpoint || localStorage.getItem(PUSH_ENDPOINT_KEY) || '';
    if (sub) {
      await sub.unsubscribe();
    }
    if (endpoint) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
        credentials: 'include',
        body: JSON.stringify({ endpoint }),
      }).catch(() => undefined);
    }
    localStorage.removeItem(PUSH_ENDPOINT_KEY);
    return true;
  } catch {
    return false;
  }
}

export async function hasActiveDevicePushSubscription(): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg || !reg.pushManager) return false;
  try {
    const sub = await reg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export async function sendTestPushToCurrentDevice(
  language: AppLanguage
): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg || !reg.pushManager) return false;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return false;
  const subJson = sub.toJSON();
  if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
    return false;
  }

  const title =
    language === 'th'
      ? 'Mini Shop · เปิดแจ้งเตือนบนมือถือแล้ว!'
      : language === 'en'
      ? 'Mini Shop · Phone Notifications Enabled!'
      : 'Mini Shop · ເປີດແຈ້ງເຕືອນເທິງມືຖືສຳເລັດແລ້ວ!';
  const body =
    language === 'th'
      ? 'ระบบจะแจ้งเตือนสถานะออเดอร์ เงินคืน และข้อความแชตขึ้นหน้าจอมือถือคุณโดยตรงทันที'
      : language === 'en'
      ? 'Order updates, refunds, and chat replies will now pop up directly on your phone.'
      : 'ລະບົບຈະແຈ້ງເຕືອນສະຖານະອໍເດີ້, ເງິນຄືນ ແລະ ຂໍ້ຄວາມແຊັດຂຶ້ນໜ້າຈໍມືຖືຂອງທ່ານໂດຍກົງທັນທີ';

  try {
    const custHeaders = getCustomerAuthHeaders(true) as Record<string, string>;
    const adminHeaders = getAdminAuthHeaders(false) as Record<string, string>;
    const riderHeaders = getRiderAuthHeaders(false) as Record<string, string>;
    const headers: Record<string, string> = { ...custHeaders };
    if (adminHeaders.Authorization) {
      headers.Authorization = adminHeaders.Authorization;
    } else if (riderHeaders.Authorization) {
      headers.Authorization = riderHeaders.Authorization;
    }
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        },
        title,
        body,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { delivered?: boolean };
      if (data.delivered) return true;
    }
  } catch {
    // fallback to local SW showNotification below
  }

  // Fallback: directly show notification via Service Worker
  const isAdminOrigin =
    typeof window !== 'undefined' &&
    ((window as unknown as { __MINISHOP_PORTAL__?: string }).__MINISHOP_PORTAL__ === 'admin' ||
      window.location.pathname === '/admin' ||
      window.location.pathname.startsWith('/admin/'));
  const isShopOrigin =
    typeof window !== 'undefined' &&
    ((window as unknown as { __MINISHOP_PORTAL__?: string }).__MINISHOP_PORTAL__ === 'shop' ||
      window.location.pathname === '/shop' ||
      window.location.pathname.startsWith('/shop/'));
  const iconUrl = isAdminOrigin
    ? '/icons/admin-icon-192x192.png?v=2027admin6'
    : isShopOrigin
    ? '/icons/shop-icon-192x192.png?v=2027shop2'
    : '/icons/icon-192x192.png?v=2027mn3';
  try {
    await reg.showNotification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag: 'minishop-test-push',
      data: { url: isAdminOrigin ? '/admin' : isShopOrigin ? '/shop' : '/' },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers a Web Push notification directly to a customer's phone(s) from the backend
 * (used when Admin/Shop updates order status, refunds Store Credit, or replies in chat).
 */
export async function pushToCustomerPhone(params: {
  customerId?: string;
  phone?: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<void> {
  if (!params.customerId && !params.phone) return;
  try {
    await fetch('/api/push/send-customer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify(params),
    });
  } catch {
    // non-fatal network error
  }
}

export type PushPortalScope = 'customer' | 'admin' | 'shop' | 'rider';

/**
 * Returns true when the user is actively viewing this app/website in the foreground.
 * Used across all 4 portals (Customer, Admin, Shop, Rider) so foreground alerts ONLY appear
 * as sleek in-app notification boxes while OS phone notifications fire only when minimized/closed.
 */
export function isAppCurrentlyVisibleInForeground(): boolean {
  if (typeof document === 'undefined') return false;
  return document.visibilityState === 'visible';
}

function postVisibilityToServiceWorker(portal: PushPortalScope, visible: boolean): void {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({
      type: 'MINISHOP_CLIENT_VISIBILITY',
      portal,
      visible,
    });
  } catch {
    // ignore SW messaging errors
  }
}

function sendPresencePayloadToServer(
  endpoint: string,
  portal: PushPortalScope,
  visible: boolean,
  preferBeacon: boolean
): void {
  if (!endpoint || !endpoint.startsWith('https://')) return;
  const bodyStr = JSON.stringify({ endpoint, portal, visible });
  if (preferBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([bodyStr], { type: 'application/json' });
      if (navigator.sendBeacon('/api/push/presence', blob)) {
        return;
      }
    } catch {
      // fall through to fetch keepalive
    }
  }
  try {
    void fetch('/api/push/presence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      keepalive: true,
      body: bodyStr,
    }).catch(() => undefined);
  } catch {
    // ignore network errors
  }
}

/**
 * Continuously reports whether THIS device & portal is currently visible in the foreground
 * or minimized / swiped closed so both server Web Push and Service Worker route alerts accurately:
 * - Visible in foreground  -> sleek in-app notification box ONLY (no OS phone banner)
 * - Minimized / Closed     -> real OS phone push notification on lock screen / notification shade
 */
export function startPushPresenceSync(portal: PushPortalScope): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  let activeEndpoint = '';
  try {
    activeEndpoint = localStorage.getItem(PUSH_ENDPOINT_KEY) || '';
  } catch {
    activeEndpoint = '';
  }

  let disposed = false;

  const resolveEndpoint = async (): Promise<string> => {
    if (activeEndpoint) return activeEndpoint;
    try {
      const cached = localStorage.getItem(PUSH_ENDPOINT_KEY) || '';
      if (cached) {
        activeEndpoint = cached;
        return cached;
      }
    } catch {
      // ignore
    }
    if (!isWebPushSupported()) return '';
    try {
      const reg = await getReadyServiceWorkerRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub?.endpoint) {
        activeEndpoint = sub.endpoint;
        try {
          localStorage.setItem(PUSH_ENDPOINT_KEY, sub.endpoint);
        } catch {
          // ignore
        }
        return sub.endpoint;
      }
    } catch {
      // ignore
    }
    return '';
  };

  const reportNow = (visible: boolean, preferBeacon = false) => {
    if (disposed) return;
    postVisibilityToServiceWorker(portal, visible);
    if (activeEndpoint) {
      sendPresencePayloadToServer(activeEndpoint, portal, visible, preferBeacon);
      return;
    }
    void resolveEndpoint().then((ep) => {
      if (!disposed && ep) {
        sendPresencePayloadToServer(ep, portal, visible, preferBeacon);
      }
    });
  };

  // Report initial foreground state right away
  reportNow(document.visibilityState === 'visible', false);

  const onVisibilityChange = () => {
    const isVisible = document.visibilityState === 'visible';
    reportNow(isVisible, !isVisible);
  };
  const onFocus = () => {
    if (document.visibilityState === 'visible') {
      reportNow(true, false);
    }
  };
  const onPageShow = () => {
    reportNow(document.visibilityState === 'visible', false);
  };
  const onPageHide = () => {
    reportNow(false, true);
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', onFocus);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('beforeunload', onPageHide);

  // Refresh foreground heartbeat every 15s while visible (expires on server in 28s if app is force-killed)
  const heartbeatTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      reportNow(true, false);
    }
  }, 15_000);

  return () => {
    disposed = true;
    window.clearInterval(heartbeatTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onPageHide);
    if (activeEndpoint) {
      sendPresencePayloadToServer(activeEndpoint, portal, false, true);
    }
  };
}

/**
 * Shows a native OS notification via Service Worker ONLY when the app is hidden/backgrounded
 * (NEVER pops an OS phone notification while the user is actively looking at the webpage).
 */
export async function showLocalDeviceNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  forceEvenInForeground?: boolean;
}): Promise<void> {
  // Smart Foreground/Background split:
  // When the user is actively inside the webpage, show ONLY the in-app notification box.
  if (!params.forceEvenInForeground && isAppCurrentlyVisibleInForeground()) {
    return;
  }
  if (!isWebPushSupported()) return;
  if (Notification.permission !== 'granted') return;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg) return;
  const portalHint =
    typeof window !== 'undefined'
      ? (window as unknown as { __MINISHOP_PORTAL__?: string }).__MINISHOP_PORTAL__ ||
        (window.location.pathname.startsWith('/admin')
          ? 'admin'
          : window.location.pathname.startsWith('/shop')
          ? 'shop'
          : window.location.pathname.startsWith('/rider')
          ? 'rider'
          : 'customer')
      : 'customer';
  const isAdminOrigin = portalHint === 'admin';
  const defaultPortalUrl =
    portalHint === 'admin'
      ? '/admin'
      : portalHint === 'shop'
      ? '/shop'
      : portalHint === 'rider'
      ? '/rider'
      : '/';
  const iconUrl = isAdminOrigin
    ? '/icons/admin-icon-192x192.png?v=2027admin6'
    : portalHint === 'shop'
    ? '/icons/shop-icon-192x192.png?v=2027shop2'
    : '/icons/icon-192x192.png?v=2027mn3';
  try {
    const cleanTag = params.tag
      ? params.tag.replace(/-\d{12,15}$/, '')
      : `minishop-local-${Date.now()}`;
    await reg.showNotification(params.title, {
      body: params.body,
      icon: iconUrl,
      badge: iconUrl,
      tag: cleanTag,
      data: { url: params.url || defaultPortalUrl, targetPortal: portalHint },
    });
  } catch {
    // ignore
  }
}
