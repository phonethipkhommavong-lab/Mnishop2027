import { AppLanguage } from '../types/shop';
import { getAdminAuthHeaders } from './adminAuthService';
import { getRiderAuthHeaders } from './riderAuthService';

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
        : {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          };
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
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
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
  const iconUrl = isAdminOrigin
    ? '/icons/admin-icon-192x192.png?v=2027admin2'
    : '/icons/icon-192x192.png?v=2027b';
  try {
    await reg.showNotification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag: 'minishop-test-push',
      data: { url: isAdminOrigin ? '/admin' : '/' },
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

/**
 * Shows an immediate native OS notification via Service Worker (using canonical tag to prevent OS duplicates).
 */
export async function showLocalDeviceNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<void> {
  if (!isWebPushSupported()) return;
  if (Notification.permission !== 'granted') return;
  const reg = await getReadyServiceWorkerRegistration();
  if (!reg) return;
  const isAdminOrigin =
    typeof window !== 'undefined' &&
    ((window as unknown as { __MINISHOP_PORTAL__?: string }).__MINISHOP_PORTAL__ === 'admin' ||
      window.location.pathname === '/admin' ||
      window.location.pathname.startsWith('/admin/'));
  const iconUrl = isAdminOrigin
    ? '/icons/admin-icon-192x192.png?v=2027admin2'
    : '/icons/icon-192x192.png?v=2027b';
  try {
    const cleanTag = params.tag
      ? params.tag.replace(/-\d{12,15}$/, '')
      : `minishop-local-${Date.now()}`;
    await reg.showNotification(params.title, {
      body: params.body,
      icon: iconUrl,
      badge: iconUrl,
      tag: cleanTag,
      data: { url: params.url || (isAdminOrigin ? '/admin' : '/') },
    });
  } catch {
    // ignore
  }
}
