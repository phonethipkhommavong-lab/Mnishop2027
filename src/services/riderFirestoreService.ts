import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseConfig, initFirebaseAppCheck } from './firebaseConfig';
import {
  KycDocumentType,
  OrderRecord,
  RiderAccountProfile,
  RiderSessionState,
  RiderVehicleType,
  StoreProfile,
} from '../types/shop';
import { isOrderAfterPurgeCutoff } from './firebaseDb';

export const RIDER_AUTH_EMAIL_DOMAIN = 'rider.minishop.app';

// Dedicated secondary Firebase app instance for Rider Portal so signing in as a Rider
// NEVER collides with or signs out Customer / Admin sessions in the same browser.
function getRiderFirebaseApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === 'minishop-rider');
  if (existing) return existing;
  return initializeApp(firebaseConfig, 'minishop-rider');
}

const riderFirebaseApp = getRiderFirebaseApp();
initFirebaseAppCheck(riderFirebaseApp);

function createRiderAuth(): Auth {
  try {
    return initializeAuth(riderFirebaseApp, {
      persistence: [
        browserLocalPersistence,
        indexedDBLocalPersistence,
        browserSessionPersistence,
      ],
    });
  } catch {
    return getAuth(riderFirebaseApp);
  }
}

export const riderAuth = createRiderAuth();
export const riderDb: Firestore = getFirestore(riderFirebaseApp);

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50))
    .replace(/[໐-໙]/g, (ch) => String(ch.charCodeAt(0) - 0x0ed0))
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

export function normalizeRiderPhone(raw: string): string {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (/^008560?[23]0\d{7,8}$/.test(digits)) {
    return digits.replace(/^008560?/, '0');
  }
  if (/^8560?[23]0\d{7,8}$/.test(digits)) {
    return digits.replace(/^8560?/, '0');
  }
  if (/^20\d{8}$/.test(digits)) return `0${digits}`;
  if (/^30\d{7}$/.test(digits)) return `0${digits}`;
  return digits;
}

export function riderPhoneToAuthEmail(rawPhone: string): string {
  const canonical = normalizeRiderPhone(rawPhone);
  const digits = canonical.replace(/\D/g, '');
  return `r.${digits}@${RIDER_AUTH_EMAIL_DOMAIN}`;
}

function generateRiderCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RIDER-${rand}`;
}

function trimMax(val: string | undefined, max: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const cleaned = val.trim();
  if (!cleaned) return undefined;
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function mapFirestoreRiderDoc(
  uid: string,
  data: Record<string, unknown>
): RiderAccountProfile {
  const vehicle =
    data.vehicleType === 'car' ||
    data.vehicleType === 'van' ||
    data.vehicleType === 'tuk_tuk'
      ? data.vehicleType
      : 'motorcycle';
  const status =
    data.status === 'active' || data.status === 'suspended'
      ? data.status
      : 'pending_approval';
  return {
    id: typeof data.id === 'string' && data.id ? data.id : uid,
    firebaseUid: uid,
    riderId: typeof data.riderId === 'string' ? data.riderId : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Rider',
    vehicleType: vehicle,
    plateNumber: typeof data.plateNumber === 'string' ? data.plateNumber : undefined,
    serviceProvince:
      typeof data.serviceProvince === 'string' ? data.serviceProvince : undefined,
    docType:
      data.docType === 'id_card' ||
      data.docType === 'passport' ||
      data.docType === 'family_book' ||
      data.docType === 'driver_license'
        ? data.docType
        : undefined,
    docNumber: typeof data.docNumber === 'string' ? data.docNumber : undefined,
    docFrontImageUrl:
      typeof data.docFrontImageUrl === 'string' ? data.docFrontImageUrl : undefined,
    riderFaceImageUrl:
      typeof data.riderFaceImageUrl === 'string' ? data.riderFaceImageUrl : undefined,
    vehiclePhotoUrl:
      typeof data.vehiclePhotoUrl === 'string' ? data.vehiclePhotoUrl : undefined,
    rejectionReason:
      typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
    isOnline: data.isOnline !== false,
    status,
    approvedBy: typeof data.approvedBy === 'string' ? data.approvedBy : undefined,
    approvedAt: typeof data.approvedAt === 'number' ? data.approvedAt : undefined,
    createdAt: typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
    updatedAt: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
  };
}

export interface RegisterRiderFirestorePayload {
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
  preferredRiderId?: string;
}

/**
 * Permanently registers a Rider in Firebase Auth (r.<phone>@rider.minishop.app)
 * and stores their KYC + vehicle profile in Cloud Firestore (`riders/{uid}`)
 * with status `'pending_approval'`. Survives all Vercel serverless cold starts & redeploys.
 */
export async function registerRiderInFirestore(
  payload: RegisterRiderFirestorePayload
): Promise<{
  rider: RiderAccountProfile;
  idToken: string;
  firestoreSaved: boolean;
}> {
  const cleanPhone = normalizeRiderPhone(payload.phone);
  const digits = cleanPhone.replace(/\D/g, '');
  if (digits.length < 8) {
    throw new Error('ກະລຸນາປ້ອນເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)');
  }
  const cleanPass = payload.password.trim();
  if (cleanPass.length < 6) {
    throw new Error('ລະຫັດຜ່ານໄຣເດີ້ຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ');
  }

  const email = riderPhoneToAuthEmail(cleanPhone);
  let userCredential;
  try {
    userCredential = await createUserWithEmailAndPassword(
      riderAuth,
      email,
      cleanPass
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        'ເບີໂທນີ້ໄດ້ລົງທະບຽນບັນຊີໄຣເດີ້ແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບ ຫຼື ຕິດຕໍ່ແອັດມິນ'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ');
    }
    throw new Error('ບໍ່ສາມາດສ້າງບັນຊີໄຣເດີ້ເທິງລະບົບ Cloud ໄດ້ ກະລຸນາລອງໃໝ່');
  }

  const user = userCredential.user;
  await updateProfile(user, { displayName: payload.displayName.trim() }).catch(
    () => undefined
  );

  const now = Date.now();
  const riderId = (payload.preferredRiderId || generateRiderCode()).trim().toUpperCase();
  const accountId = user.uid;

  const docPayload = stripUndefined({
    uid: user.uid,
    id: accountId,
    riderId,
    displayName: trimMax(payload.displayName, 120) || 'Rider',
    phone: cleanPhone,
    vehicleType: payload.vehicleType,
    plateNumber: trimMax(payload.plateNumber, 48),
    serviceProvince: trimMax(payload.serviceProvince, 120),
    docType: payload.docType,
    docNumber: trimMax(payload.docNumber, 64),
    docFrontImageUrl: trimMax(payload.docFrontImageUrl, 340000),
    riderFaceImageUrl: trimMax(payload.riderFaceImageUrl, 340000),
    vehiclePhotoUrl: trimMax(payload.vehiclePhotoUrl, 340000),
    isOnline: true,
    status: 'pending_approval' as const,
    createdAtMs: now,
    updatedAtMs: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  let firestoreSaved = false;
  try {
    await setDoc(doc(riderDb, 'riders', user.uid), docPayload);
    firestoreSaved = true;
  } catch {
    // If live Firestore rules have not yet been published for `riders`, keep going cleanly
    firestoreSaved = false;
  }

  const idToken = await user.getIdToken(true);
  // Pending riders remain signed out until Admin approves
  await signOut(riderAuth).catch(() => undefined);

  const profile: RiderAccountProfile = {
    id: accountId,
    firebaseUid: user.uid,
    riderId,
    phone: cleanPhone,
    displayName: payload.displayName.trim(),
    vehicleType: payload.vehicleType,
    plateNumber: trimMax(payload.plateNumber, 48),
    serviceProvince: trimMax(payload.serviceProvince, 120),
    docType: payload.docType,
    docNumber: trimMax(payload.docNumber, 64),
    docFrontImageUrl: trimMax(payload.docFrontImageUrl, 340000),
    riderFaceImageUrl: trimMax(payload.riderFaceImageUrl, 340000),
    vehiclePhotoUrl: trimMax(payload.vehiclePhotoUrl, 340000),
    isOnline: true,
    status: 'pending_approval',
    createdAt: now,
    updatedAt: now,
  };

  return { rider: profile, idToken, firestoreSaved };
}

/**
 * Authenticates a Rider against Firebase Auth + permanent Cloud Firestore (`riders/{uid}`).
 */
export async function loginRiderWithFirestore(params: {
  phone: string;
  riderId: string;
  password: string;
}): Promise<{ profile: RiderAccountProfile; idToken: string }> {
  const cleanPhone = normalizeRiderPhone(params.phone);
  const cleanRiderId = params.riderId.trim().toUpperCase();
  const cleanPass = params.password.trim();
  const email = riderPhoneToAuthEmail(cleanPhone);

  let cred;
  try {
    cred = await signInWithEmailAndPassword(riderAuth, email, cleanPass);
  } catch {
    throw new Error(
      'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ ແລະ ລະຫັດຜ່ານ'
    );
  }

  const user = cred.user;
  const snap = await getDoc(doc(riderDb, 'riders', user.uid)).catch(() => null);
  if (!snap || !snap.exists()) {
    await signOut(riderAuth).catch(() => undefined);
    throw new Error(
      'ບໍ່ພົບຂໍ້ມູນບັນຊີໄຣເດີ້ໃນຖານຂໍ້ມູນ Cloud — ກະລຸນາຕິດຕໍ່ແອັດມິນ'
    );
  }

  const profile = mapFirestoreRiderDoc(
    user.uid,
    snap.data() as Record<string, unknown>
  );

  if (profile.riderId.trim().toUpperCase() !== cleanRiderId) {
    await signOut(riderAuth).catch(() => undefined);
    throw new Error('ລະຫັດໄຣເດີ້ (Rider ID) ບໍ່ຕົງກັບບັນຊີນີ້');
  }

  if (profile.status === 'pending_approval') {
    await signOut(riderAuth).catch(() => undefined);
    throw new Error(
      'ບັນຊີໄຣເດີ້ນີ້ຍັງລໍຖ້າການອະນຸມັດຈາກແອັດມິນ ກະລຸນາຕິດຕໍ່ແອັດມິນເພື່ອເປີດໃຊ້ງານ'
    );
  }
  if (profile.status === 'suspended') {
    await signOut(riderAuth).catch(() => undefined);
    throw new Error(
      'ບັນຊີໄຣເດີ້ນີ້ຖືກລະງັບການໃຊ້ງານຊົ່ວຄາວ ກະລຸນາຕິດຕໍ່ແອັດມິນ'
    );
  }

  const idToken = await user.getIdToken(true);
  return { profile, idToken };
}

export async function updateRiderDutyInFirestore(payload: {
  isOnline?: boolean;
  vehicleType?: RiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
}): Promise<boolean> {
  const user = riderAuth.currentUser;
  if (!user) return false;
  try {
    const patch = stripUndefined({
      isOnline: typeof payload.isOnline === 'boolean' ? payload.isOnline : undefined,
      vehicleType: payload.vehicleType,
      plateNumber:
        payload.plateNumber !== undefined
          ? trimMax(payload.plateNumber, 48) || ''
          : undefined,
      serviceProvince:
        payload.serviceProvince !== undefined
          ? trimMax(payload.serviceProvince, 120) || ''
          : undefined,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(riderDb, 'riders', user.uid), patch);
    return true;
  } catch {
    return false;
  }
}

export async function acceptRiderOrderInFirestore(
  orderId: string,
  session: RiderSessionState,
  note?: string
): Promise<boolean> {
  const user = riderAuth.currentUser;
  if (!user || !orderId) return false;
  try {
    const nowLabel = new Date().toLocaleString('lo-LA');
    const patch = stripUndefined({
      fulfillmentStage: 'shipping',
      trackingStatus: 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ',
      riderId: session.riderId,
      riderAccountId: user.uid,
      riderName: session.displayName || 'Rider',
      riderPhone: session.phone || '',
      riderAssignedAt: nowLabel,
      riderPickedUpAt: nowLabel,
      adminStatusNote: trimMax(note, 300),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(riderDb, 'orders', orderId), patch);
    return true;
  } catch {
    return false;
  }
}

export async function deliverRiderOrderInFirestore(
  orderId: string,
  params: {
    deliveryProofImageUrl: string;
    note?: string;
  }
): Promise<boolean> {
  const user = riderAuth.currentUser;
  if (!user || !orderId || !params.deliveryProofImageUrl.trim()) return false;
  try {
    const nowLabel = new Date().toLocaleString('lo-LA');
    const patch = stripUndefined({
      fulfillmentStage: 'delivered',
      trackingStatus: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
      deliveredAt: nowLabel,
      deliveryProofImageUrl: trimMax(params.deliveryProofImageUrl, 340000),
      deliveryProofAt: nowLabel,
      adminStatusNote: trimMax(params.note, 300),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(riderDb, 'orders', orderId), patch);
    return true;
  } catch {
    return false;
  }
}

export function subscribeRiderCloudData(callbacks: {
  onOrders: (orders: OrderRecord[]) => void;
  onStores?: (
    stores: Array<
      Pick<StoreProfile, 'id' | 'name' | 'logoUrl' | 'city' | 'shopType'>
    >
  ) => void;
}): () => void {
  if (!riderAuth.currentUser) {
    return () => {};
  }

  const unsubs: Unsubscribe[] = [];

  try {
    const ordersQ = query(
      collection(riderDb, 'orders'),
      where('paymentStatus', '==', 'ຈ່າຍແລ້ວ')
    );
    unsubs.push(
      onSnapshot(
        ordersQ,
        (snap) => {
          const list: OrderRecord[] = [];
          snap.forEach((docSnap) => {
            const raw = docSnap.data() as Partial<OrderRecord>;
            if (!raw || raw.orderType === 'game_topup') return;
            if (
              raw.fulfillmentStage === 'cancelled' ||
              raw.fulfillmentStage === 'pending_payment'
            ) {
              return;
            }
            if (!isOrderAfterPurgeCutoff(raw)) return;
            list.push({
              ...(raw as OrderRecord),
              orderId: raw.orderId || docSnap.id,
            });
          });
          list.sort(
            (a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0)
          );
          callbacks.onOrders(list);
        },
        () => {
          // Non-fatal if Firestore rules haven't been published yet; Express API fallback stays active
        }
      )
    );
  } catch {
    // ignore
  }

  if (callbacks.onStores) {
    const onStores = callbacks.onStores;
    try {
      unsubs.push(
        onSnapshot(
          collection(riderDb, 'stores'),
          (snap) => {
            const storeList: Array<
              Pick<StoreProfile, 'id' | 'name' | 'logoUrl' | 'city' | 'shopType'>
            > = [];
            snap.forEach((docSnap) => {
              const data = docSnap.data() as Partial<StoreProfile>;
              if (!data?.name) return;
              storeList.push({
                id: data.id || docSnap.id,
                name: data.name,
                logoUrl: data.logoUrl,
                city: data.city || { lo: '', th: '', en: '', zh: '' },
                shopType: data.shopType,
              });
            });
            onStores(storeList);
          },
          () => {
            // ignore
          }
        )
      );
    } catch {
      // ignore
    }
  }

  return () => {
    unsubs.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  };
}

export async function signOutRiderFirebase(): Promise<void> {
  await signOut(riderAuth).catch(() => undefined);
}
