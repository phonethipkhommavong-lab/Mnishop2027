import {
  KycDocumentType,
  OrderRecord,
  RiderAccountProfile,
  RiderSessionState,
  RiderVehicleType,
  StoreProfile,
} from '../types/shop';
import {
  acceptRiderOrderInFirestore,
  deliverRiderOrderInFirestore,
  loginRiderWithFirestore,
  registerRiderInFirestore,
  signOutRiderFirebase,
  updateRiderDutyInFirestore,
} from './riderFirestoreService';

export const RIDER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Strictly in-memory session & Bearer token fallback (never written to localStorage)
let inMemoryRiderToken: string | null = null;
let inMemoryRiderSession: RiderSessionState | null = null;

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50))
    .replace(/[໐-໙]/g, (ch) => String(ch.charCodeAt(0) - 0x0ed0))
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function normalizePhoneDigits(raw: string): string {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (/^008560?[23]0\d{7,8}$/.test(digits)) {
    return digits.replace(/^008560?/, '0');
  }
  if (/^8560?[23]0\d{7,8}$/.test(digits)) {
    return digits.replace(/^8560?/, '0');
  }
  if (/^20\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  if (/^30\d{7}$/.test(digits)) {
    return `0${digits}`;
  }
  return digits;
}

function cleanRiderIdStrict(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .trim();
}

function normalizePasswordInput(raw: string): string {
  return toAsciiDigits(raw)
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

function isApiEndpointUnavailable(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return true;
  if (res.status === 404 || res.status === 405 || res.status === 502) return true;
  return false;
}

export function isValidRiderSession(
  session: RiderSessionState | null | undefined
): boolean {
  if (!session || !session.authenticated) return false;
  if (typeof session.expiresAt !== 'number' || Date.now() >= session.expiresAt) {
    return false;
  }
  if (!cleanRiderIdStrict(session.riderId || '')) return false;
  if (!normalizePhoneDigits(session.phone || '')) return false;
  return true;
}

export function getRiderAuthHeaders(includeJson = true): HeadersInit {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryRiderToken) {
    headers.Authorization = `Bearer ${inMemoryRiderToken}`;
  }
  return headers;
}

export async function fetchRiderSession(): Promise<RiderSessionState> {
  try {
    const res = await fetch('/api/rider/session', {
      credentials: 'include',
      cache: 'no-store',
      headers: getRiderAuthHeaders(false),
    });
    if (!isApiEndpointUnavailable(res) && res.ok) {
      const serverSession = (await res.json()) as RiderSessionState;
      if (isValidRiderSession(serverSession)) {
        const normalized: RiderSessionState = {
          authenticated: true,
          accountId: serverSession.accountId,
          riderId: serverSession.riderId,
          phone: serverSession.phone,
          displayName: serverSession.displayName || 'Rider',
          vehicleType: serverSession.vehicleType || 'motorcycle',
          plateNumber: serverSession.plateNumber,
          serviceProvince: serverSession.serviceProvince,
          isOnline: serverSession.isOnline !== false,
          expiresAt: serverSession.expiresAt,
        };
        inMemoryRiderSession = normalized;
        return normalized;
      }
      inMemoryRiderToken = null;
      inMemoryRiderSession = null;
      return { authenticated: false };
    }
  } catch {
    // Keep in-memory session only on transient network hiccup
  }

  if (isValidRiderSession(inMemoryRiderSession)) {
    return inMemoryRiderSession!;
  }
  inMemoryRiderToken = null;
  inMemoryRiderSession = null;
  return { authenticated: false };
}

export async function loginRiderWithCredentials(params: {
  phone: string;
  riderId: string;
  password: string;
}): Promise<RiderSessionState> {
  const cleanPhone = normalizePhoneDigits(params.phone);
  const cleanRiderId = cleanRiderIdStrict(params.riderId);
  const cleanPass = normalizePasswordInput(params.password);

  if (!cleanPhone || !cleanRiderId || !cleanPass) {
    throw new Error(
      'ກະລຸນາປ້ອນຂໍ້ມູນໃຫ້ຄົບທັງ 3 ຊ່ອງ: ເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ (Rider ID) ແລະ ລະຫັດຜ່ານ'
    );
  }

  // 1) Try Firebase Auth + Cloud Firestore permanent Rider login first
  try {
    const { profile, idToken } = await loginRiderWithFirestore({
      phone: cleanPhone,
      riderId: cleanRiderId,
      password: cleanPass,
    });

    // Exchange verified Firebase ID Token for signed 7-day HttpOnly Express cookie
    const exchangeRes = await fetch('/api/rider/firebase-session', {
      method: 'POST',
      credentials: 'include',
      headers: getRiderAuthHeaders(true),
      body: JSON.stringify({ idToken, riderId: cleanRiderId }),
    });
    const exchangeData = (await exchangeRes.json().catch(() => ({}))) as RiderSessionState & {
      token?: string;
      error?: string;
    };
    if (exchangeRes.ok && isValidRiderSession(exchangeData)) {
      if (typeof exchangeData.token === 'string' && exchangeData.token) {
        inMemoryRiderToken = exchangeData.token;
      }
      const session: RiderSessionState = {
        authenticated: true,
        accountId: exchangeData.accountId || profile.id,
        riderId: exchangeData.riderId || profile.riderId,
        phone: exchangeData.phone || profile.phone,
        displayName: exchangeData.displayName || profile.displayName,
        vehicleType: exchangeData.vehicleType || profile.vehicleType,
        plateNumber: exchangeData.plateNumber || profile.plateNumber,
        serviceProvince: exchangeData.serviceProvince || profile.serviceProvince,
        isOnline: exchangeData.isOnline !== false,
        expiresAt: exchangeData.expiresAt || Date.now() + RIDER_SESSION_TTL_MS,
      };
      inMemoryRiderSession = session;
      return session;
    }

    // If Express rejected status (403 pending/suspended), bubble up that exact error
    if (exchangeRes.status === 403 && exchangeData.error) {
      throw new Error(exchangeData.error);
    }

    // Fallback: valid active Cloud Firestore profile even if Express exchange endpoint is temporarily unavailable
    const cloudSession: RiderSessionState = {
      authenticated: true,
      accountId: profile.firebaseUid || profile.id,
      riderId: profile.riderId,
      phone: profile.phone,
      displayName: profile.displayName,
      vehicleType: profile.vehicleType,
      plateNumber: profile.plateNumber,
      serviceProvince: profile.serviceProvince,
      isOnline: profile.isOnline,
      expiresAt: Date.now() + RIDER_SESSION_TTL_MS,
    };
    inMemoryRiderSession = cloudSession;
    return cloudSession;
  } catch (cloudErr) {
    // If Firebase Auth explicitly detected pending_approval, suspended, or mismatched Rider ID, throw immediately
    const msg = cloudErr instanceof Error ? cloudErr.message : '';
    if (
      msg.includes('ລໍຖ້າການອະນຸມັດ') ||
      msg.includes('ລະງັບການໃຊ້ງານ') ||
      msg.includes('ບໍ່ຕົງກັບບັນຊີ')
    ) {
      throw cloudErr;
    }
    // Otherwise fall through to Express /api/rider/login (supports env bootstrap or admin-created riders)
  }

  // 2) Fallback: Express /api/rider/login
  const res = await fetch('/api/rider/login', {
    method: 'POST',
    credentials: 'include',
    headers: getRiderAuthHeaders(true),
    body: JSON.stringify({
      phone: cleanPhone,
      riderId: cleanRiderId,
      password: cleanPass,
    }),
  });

  if (isApiEndpointUnavailable(res)) {
    throw new Error('ບໍ່ສາມາດເຊື່ອມຕໍ່ເຊີບເວີຢືນຢັນຕົວຕົນໄຣເດີ້ໄດ້ ກະລຸນາລອງໃໝ່');
  }

  const data = (await res.json().catch(() => ({}))) as RiderSessionState & {
    token?: string;
    error?: string;
  };
  if (res.ok && isValidRiderSession(data)) {
    if (typeof data.token === 'string' && data.token) {
      inMemoryRiderToken = data.token;
    }
    const session: RiderSessionState = {
      authenticated: true,
      accountId: data.accountId,
      riderId: data.riderId,
      phone: data.phone,
      displayName: data.displayName || 'Rider',
      vehicleType: data.vehicleType || 'motorcycle',
      plateNumber: data.plateNumber,
      serviceProvince: data.serviceProvince,
      isOnline: data.isOnline !== false,
      expiresAt: data.expiresAt || Date.now() + RIDER_SESSION_TTL_MS,
    };
    inMemoryRiderSession = session;
    return session;
  }

  throw new Error(
    data.error ||
      'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ ແລະ ລະຫັດຜ່ານ'
  );
}

export async function registerRiderApplication(payload: {
  displayName: string;
  phone: string;
  password: string;
  vehicleType: RiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
  docType?: KycDocumentType;
  docNumber?: string;
  docFrontImageUrl?: string;
  riderFaceImageUrl?: string;
  vehiclePhotoUrl?: string;
}): Promise<{ rider: RiderAccountProfile; message: string; firestoreSaved: boolean }> {
  const cleanPhone = normalizePhoneDigits(payload.phone);
  const cleanPass = normalizePasswordInput(payload.password);

  // 1) Permanently register in Firebase Auth + Cloud Firestore (`riders/{uid}`)
  const cloudResult = await registerRiderInFirestore({
    displayName: payload.displayName.trim(),
    phone: cleanPhone,
    password: cleanPass,
    vehicleType: payload.vehicleType,
    plateNumber: payload.plateNumber?.trim(),
    serviceProvince: payload.serviceProvince?.trim(),
    docType: payload.docType,
    docNumber: payload.docNumber?.trim(),
    docFrontImageUrl: payload.docFrontImageUrl,
    riderFaceImageUrl: payload.riderFaceImageUrl,
    vehiclePhotoUrl: payload.vehiclePhotoUrl,
  });

  // 2) Also mirror to Express /api/rider/register to trigger instant Admin Web Push & live SSE
  try {
    await fetch('/api/rider/register', {
      method: 'POST',
      credentials: 'include',
      headers: getRiderAuthHeaders(true),
      body: JSON.stringify({
        displayName: payload.displayName.trim(),
        phone: cleanPhone,
        password: cleanPass,
        vehicleType: payload.vehicleType,
        plateNumber: payload.plateNumber?.trim() || '',
        serviceProvince: payload.serviceProvince?.trim() || '',
        docType: payload.docType,
        docNumber: payload.docNumber?.trim() || '',
        docFrontImageUrl: payload.docFrontImageUrl,
        riderFaceImageUrl: payload.riderFaceImageUrl,
        vehiclePhotoUrl: payload.vehiclePhotoUrl,
        firebaseUid: cloudResult.rider.firebaseUid,
        preferredRiderId: cloudResult.rider.riderId,
      }),
    });
  } catch {
    // Non-fatal: permanent Cloud Firestore registration already succeeded
  }

  return {
    rider: cloudResult.rider,
    firestoreSaved: cloudResult.firestoreSaved,
    message: `ສົ່ງຄຳຂໍສະໝັກໄຣເດີ້ສຳເລັດ! ລະຫັດໄຣເດີ້ຂອງທ່ານຄື ${cloudResult.rider.riderId} — ບັນທຶກລົງລະບົບ Cloud ຖາວອນແລ້ວ ກະລຸນາລໍຖ້າແອັດມິນອະນຸມັດສິດ`,
  };
}

export async function logoutRiderAccount(): Promise<void> {
  const headers = getRiderAuthHeaders(false);
  inMemoryRiderToken = null;
  inMemoryRiderSession = null;
  await Promise.all([
    signOutRiderFirebase(),
    fetch('/api/rider/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    }).catch(() => undefined),
  ]);
}

export async function updateRiderDutyProfile(payload: {
  isOnline?: boolean;
  vehicleType?: RiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
}): Promise<RiderSessionState> {
  // Dual-write: persist permanently in Cloud Firestore + refresh signed Express cookie
  void updateRiderDutyInFirestore(payload);

  const res = await fetch('/api/rider/duty', {
    method: 'POST',
    credentials: 'include',
    headers: getRiderAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    session?: RiderSessionState;
    token?: string;
    error?: string;
  };
  if (res.ok && data.session) {
    if (typeof data.token === 'string' && data.token) {
      inMemoryRiderToken = data.token;
    }
    inMemoryRiderSession = data.session;
    return data.session;
  }

  if (inMemoryRiderSession) {
    const updated: RiderSessionState = {
      ...inMemoryRiderSession,
      isOnline:
        typeof payload.isOnline === 'boolean'
          ? payload.isOnline
          : inMemoryRiderSession.isOnline,
      vehicleType: payload.vehicleType || inMemoryRiderSession.vehicleType,
      plateNumber:
        payload.plateNumber !== undefined
          ? payload.plateNumber
          : inMemoryRiderSession.plateNumber,
      serviceProvince:
        payload.serviceProvince !== undefined
          ? payload.serviceProvince
          : inMemoryRiderSession.serviceProvince,
    };
    inMemoryRiderSession = updated;
    return updated;
  }

  throw new Error(data.error || 'ບໍ່ສາມາດອັບເດດສະຖານະໄຣເດີ້ໄດ້');
}

export interface RiderOrdersSnapshot {
  orders: OrderRecord[];
  stores: Array<
    Pick<StoreProfile, 'id' | 'name' | 'logoUrl' | 'city' | 'shopType'> & {
      phone?: string;
      province?: string;
      district?: string;
      village?: string;
    }
  >;
  serverTime?: number;
}

export async function fetchRiderOrdersSnapshot(): Promise<RiderOrdersSnapshot> {
  const res = await fetch('/api/rider/orders', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: getRiderAuthHeaders(false),
  });
  const data = (await res.json().catch(() => ({}))) as RiderOrdersSnapshot & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'ບໍ່ສາມາດໂຫຼດລາຍການງານຈັດສົ່ງໄດ້');
  }
  return {
    orders: Array.isArray(data.orders) ? data.orders : [],
    stores: Array.isArray(data.stores) ? data.stores : [],
    serverTime: data.serverTime,
  };
}

export async function acceptRiderOrder(
  orderId: string,
  note?: string,
  fallbackOrder?: OrderRecord,
  session?: RiderSessionState
): Promise<OrderRecord> {
  const activeSession = session || inMemoryRiderSession || { authenticated: false };
  // Dual-write: persist to permanent Cloud Firestore + Express (for deduplicated customer push)
  const cloudOk = await acceptRiderOrderInFirestore(orderId, activeSession, note);

  try {
    const res = await fetch(
      `/api/rider/orders/${encodeURIComponent(orderId)}/accept`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getRiderAuthHeaders(true),
        body: JSON.stringify({ note: note?.trim() || '' }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      order?: OrderRecord;
      error?: string;
    };
    if (res.ok && data.order) {
      return data.order;
    }
    if (!cloudOk) {
      throw new Error(data.error || 'ບໍ່ສາມາດຮັບງານຈັດສົ່ງນີ້ໄດ້');
    }
  } catch (err) {
    if (!cloudOk) throw err;
  }

  const nowLabel = new Date().toLocaleString('lo-LA');
  return {
    ...(fallbackOrder || ({ orderId } as OrderRecord)),
    fulfillmentStage: 'shipping',
    trackingStatus: 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ',
    riderId: activeSession.riderId,
    riderAccountId: activeSession.accountId,
    riderName: activeSession.displayName,
    riderPhone: activeSession.phone,
    riderAssignedAt: fallbackOrder?.riderAssignedAt || nowLabel,
    riderPickedUpAt: fallbackOrder?.riderPickedUpAt || nowLabel,
  };
}

export async function deliverRiderOrderWithProof(
  orderId: string,
  params: {
    deliveryProofImageUrl: string;
    note?: string;
  },
  fallbackOrder?: OrderRecord,
  session?: RiderSessionState
): Promise<OrderRecord> {
  if (!params.deliveryProofImageUrl || !params.deliveryProofImageUrl.trim()) {
    throw new Error(
      'ຕ້ອງຖ່າຍຮູບຫຼັກຖານການຈັດສົ່ງດ້ວຍກ້ອງສົດກ່ອນຢືນຢັນຈັດສົ່ງສຳເລັດ'
    );
  }
  const activeSession = session || inMemoryRiderSession || { authenticated: false };
  const cloudOk = await deliverRiderOrderInFirestore(orderId, params);

  try {
    const res = await fetch(
      `/api/rider/orders/${encodeURIComponent(orderId)}/deliver`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getRiderAuthHeaders(true),
        body: JSON.stringify({
          deliveryProofImageUrl: params.deliveryProofImageUrl,
          note: params.note?.trim() || '',
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      order?: OrderRecord;
      error?: string;
    };
    if (res.ok && data.order) {
      return data.order;
    }
    if (!cloudOk) {
      throw new Error(data.error || 'ບໍ່ສາມາດຢືນຢັນການຈັດສົ່ງສຳເລັດໄດ້');
    }
  } catch (err) {
    if (!cloudOk) throw err;
  }

  const nowLabel = new Date().toLocaleString('lo-LA');
  return {
    ...(fallbackOrder || ({ orderId } as OrderRecord)),
    fulfillmentStage: 'delivered',
    trackingStatus: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
    deliveredAt: nowLabel,
    deliveryProofImageUrl: params.deliveryProofImageUrl,
    deliveryProofAt: nowLabel,
    riderId: fallbackOrder?.riderId || activeSession.riderId,
    riderAccountId: fallbackOrder?.riderAccountId || activeSession.accountId,
    riderName: fallbackOrder?.riderName || activeSession.displayName,
    riderPhone: fallbackOrder?.riderPhone || activeSession.phone,
  };
}
