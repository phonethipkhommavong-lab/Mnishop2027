import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, firebaseApp } from './firebaseAuth';
import {
  AppLanguage,
  AppNotification,
  BankAccountSettings,
  CartItem,
  CustomerProfile,
  OrderRecord,
  Product,
  StoreProfile,
} from '../types/shop';

// CRITICAL: Must pass firebaseConfig.firestoreDatabaseId so the app targets the provisioned database.
// experimentalAutoDetectLongPolling allows Firestore to connect smoothly across restrictive mobile carriers/firewalls without VPN.
function createResilientFirestore(): Firestore {
  try {
    return initializeFirestore(
      firebaseApp,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createResilientFirestore();

export const BOOTSTRAPPED_ADMIN_EMAIL = 'phonethipkhommavong@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isVerifiedBootstrappedAdmin(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
  );
}

// Defensive payload sanitizers strictly aligned with firebase-blueprint.json boundaries
function trimMax(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value : fallback;
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 3 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

export interface CloudWorkspaceState {
  cart: CartItem[];
  welcomeCouponClaimed: boolean;
  language: AppLanguage;
  notifications: AppNotification[];
}

export interface HydratedCloudAccount {
  profile: CustomerProfile;
  workspace: CloudWorkspaceState;
}

export async function ensureAndLoadUserCloudAccount(
  user: User,
  fallbackProfile: CustomerProfile,
  fallbackWorkspace: CloudWorkspaceState
): Promise<HydratedCloudAccount> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;
  const statePath = `users/${uid}/state/workspace`;

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');
  const stateRef = doc(db, 'users', uid, 'state', 'workspace');

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const safeCustomerId = sanitizeId(fallbackProfile.customerId, 'CUS');
  const safeDisplayName = trimMax(
    fallbackProfile.fullName || user.displayName || 'Mini Shop Member',
    120,
    'Mini Shop Member'
  );
  const safePhone = trimMax(
    fallbackProfile.phone && fallbackProfile.phone.length >= 6
      ? fallbackProfile.phone
      : '0200000000',
    32,
    '0200000000'
  );
  const safeAvatar = trimMax(fallbackProfile.avatarUrl || user.photoURL || '', 200000);

  if (!existingUserSnap.exists()) {
    const publicPayload: Record<string, unknown> = {
      uid,
      customerId: safeCustomerId,
      displayName: safeDisplayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) publicPayload.avatarUrl = safeAvatar;
    if (fallbackProfile.avatarFrameColor) {
      publicPayload.avatarFrameColor = trimMax(fallbackProfile.avatarFrameColor, 64);
    }
    try {
      await setDoc(userRef, publicPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  let existingPrivateSnap;
  try {
    existingPrivateSnap = await getDoc(privateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  let hydratedProfile: CustomerProfile = {
    ...fallbackProfile,
    customerId: safeCustomerId,
    fullName: safeDisplayName,
    phone: safePhone,
    avatarUrl: safeAvatar || fallbackProfile.avatarUrl,
  };

  if (existingPrivateSnap.exists()) {
    const d = existingPrivateSnap.data();
    hydratedProfile = {
      customerId: typeof d.customerId === 'string' ? d.customerId : safeCustomerId,
      fullName: typeof d.fullName === 'string' ? d.fullName : safeDisplayName,
      phone: typeof d.phone === 'string' ? d.phone : safePhone,
      password: fallbackProfile.password || '',
      avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : safeAvatar || undefined,
      avatarFrameColor:
        typeof d.avatarFrameColor === 'string' ? d.avatarFrameColor : undefined,
      otpVerified: typeof d.otpVerified === 'boolean' ? d.otpVerified : true,
      termsAccepted:
        typeof d.termsAccepted === 'boolean' ? d.termsAccepted : true,
      termsAcceptedAt:
        typeof d.termsAcceptedAt === 'string' ? d.termsAcceptedAt : undefined,
      registeredAt:
        typeof d.registeredAt === 'string'
          ? d.registeredAt
          : fallbackProfile.registeredAt,
      addresses: Array.isArray(d.addresses) ? d.addresses.slice(0, 3) : [],
      bankAccounts: Array.isArray(d.bankAccounts) ? d.bankAccounts.slice(0, 1) : [],
    };
  } else {
    const privatePayload: Record<string, unknown> = {
      ownerUid: uid,
      customerId: hydratedProfile.customerId,
      fullName: hydratedProfile.fullName,
      phone: hydratedProfile.phone,
      otpVerified: true,
      termsAccepted: hydratedProfile.termsAccepted !== false,
      registeredAt: trimMax(
        hydratedProfile.registeredAt || new Date().toLocaleString('lo-LA'),
        64
      ),
      addresses: stripUndefinedDeep((hydratedProfile.addresses || []).slice(0, 3)),
      bankAccounts: stripUndefinedDeep(
        (hydratedProfile.bankAccounts || []).slice(0, 1)
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) privatePayload.avatarUrl = safeAvatar;
    if (hydratedProfile.avatarFrameColor) {
      privatePayload.avatarFrameColor = trimMax(
        hydratedProfile.avatarFrameColor,
        64
      );
    }
    if (hydratedProfile.termsAcceptedAt) {
      privatePayload.termsAcceptedAt = trimMax(hydratedProfile.termsAcceptedAt, 64);
    }
    try {
      await setDoc(privateRef, privatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privatePath);
    }
  }

  let existingStateSnap;
  try {
    existingStateSnap = await getDoc(stateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statePath);
  }

  let hydratedWorkspace: CloudWorkspaceState = fallbackWorkspace;

  if (existingStateSnap.exists()) {
    const s = existingStateSnap.data();
    hydratedWorkspace = {
      cart: Array.isArray(s.cart) ? (s.cart.slice(0, 50) as CartItem[]) : [],
      welcomeCouponClaimed: Boolean(s.welcomeCouponClaimed),
      language:
        s.language === 'lo' ||
        s.language === 'th' ||
        s.language === 'en' ||
        s.language === 'zh'
          ? s.language
          : fallbackWorkspace.language,
      notifications: Array.isArray(s.notifications)
        ? (s.notifications.slice(0, 50) as AppNotification[])
        : [],
    };
  } else {
    const statePayload = {
      ownerUid: uid,
      customerId: hydratedProfile.customerId,
      cart: stripUndefinedDeep((fallbackWorkspace.cart || []).slice(0, 50)),
      welcomeCouponClaimed: Boolean(fallbackWorkspace.welcomeCouponClaimed),
      language: fallbackWorkspace.language,
      notifications: stripUndefinedDeep(
        (fallbackWorkspace.notifications || []).slice(0, 50)
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(stateRef, statePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, statePath);
    }
  }

  return { profile: hydratedProfile, workspace: hydratedWorkspace };
}

export async function saveUserProfileToCloud(
  uid: string,
  profile: CustomerProfile
): Promise<void> {
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');

  const safeDisplayName = trimMax(profile.fullName || 'Mini Shop Member', 120, 'Member');
  const safePhone = trimMax(
    profile.phone && profile.phone.length >= 6 ? profile.phone : '0200000000',
    32,
    '0200000000'
  );
  const safeAvatar = trimMax(profile.avatarUrl || '', 200000);

  try {
    const userSnap = await getDoc(userRef);
    const existingPublic = userSnap.exists() ? userSnap.data() : null;
    const publicPayload: Record<string, unknown> = {
      uid,
      customerId: existingPublic?.customerId || sanitizeId(profile.customerId, 'CUS'),
      displayName: safeDisplayName,
      createdAt: existingPublic?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) publicPayload.avatarUrl = safeAvatar;
    if (profile.avatarFrameColor) {
      publicPayload.avatarFrameColor = trimMax(profile.avatarFrameColor, 64);
    }
    await setDoc(userRef, publicPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const privSnap = await getDoc(privateRef);
    const existingPriv = privSnap.exists() ? privSnap.data() : null;
    const privPayload: Record<string, unknown> = {
      ownerUid: uid,
      customerId: existingPriv?.customerId || sanitizeId(profile.customerId, 'CUS'),
      fullName: safeDisplayName,
      phone: safePhone,
      otpVerified: true,
      termsAccepted: profile.termsAccepted !== false,
      registeredAt:
        existingPriv?.registeredAt ||
        trimMax(profile.registeredAt || new Date().toLocaleString('lo-LA'), 64),
      addresses: stripUndefinedDeep((profile.addresses || []).slice(0, 3)),
      bankAccounts: stripUndefinedDeep((profile.bankAccounts || []).slice(0, 1)),
      createdAt: existingPriv?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) privPayload.avatarUrl = safeAvatar;
    if (profile.avatarFrameColor) {
      privPayload.avatarFrameColor = trimMax(profile.avatarFrameColor, 64);
    }
    if (profile.termsAcceptedAt) {
      privPayload.termsAcceptedAt = trimMax(profile.termsAcceptedAt, 64);
    }
    await setDoc(privateRef, privPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function saveUserWorkspaceToCloud(
  uid: string,
  customerId: string,
  workspace: CloudWorkspaceState
): Promise<void> {
  const statePath = `users/${uid}/state/workspace`;
  const stateRef = doc(db, 'users', uid, 'state', 'workspace');
  try {
    const snap = await getDoc(stateRef);
    const existing = snap.exists() ? snap.data() : null;
    await setDoc(stateRef, {
      ownerUid: uid,
      customerId: existing?.customerId || sanitizeId(customerId, 'CUS'),
      cart: stripUndefinedDeep((workspace.cart || []).slice(0, 50)),
      welcomeCouponClaimed: Boolean(workspace.welcomeCouponClaimed),
      language: workspace.language,
      notifications: stripUndefinedDeep(
        (workspace.notifications || []).slice(0, 50)
      ),
      createdAt: existing?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statePath);
  }
}

export async function saveOrderToCloud(
  ownerUid: string,
  order: OrderRecord
): Promise<void> {
  const orderId = sanitizeId(order.orderId, 'MS');
  const orderPath = `orders/${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  try {
    const snap = await getDoc(orderRef);
    const existing = snap.exists() ? snap.data() : null;
    const payload = stripUndefinedDeep({
      orderId,
      ownerUid: existing?.ownerUid || ownerUid,
      customerId: existing?.customerId || sanitizeId(order.customerId, 'CUS'),
      customerName: trimMax(order.customerName, 120, 'Customer'),
      customerPhone: trimMax(order.customerPhone, 32, '0200000000'),
      orderDate: trimMax(order.orderDate, 64),
      orderTimestamp: order.orderTimestamp,
      carrierId: order.carrierId ? trimMax(order.carrierId, 32) : undefined,
      province: trimMax(order.province, 120),
      village: order.village ? trimMax(order.village, 120) : undefined,
      district: order.district ? trimMax(order.district, 120) : undefined,
      branchName: order.branchName ? trimMax(order.branchName, 200) : undefined,
      addressDetail: order.addressDetail ? trimMax(order.addressDetail, 300) : undefined,
      shippingBranch: trimMax(order.shippingBranch, 240),
      note: order.note ? trimMax(order.note, 400) : undefined,
      itemsSummary: trimMax(order.itemsSummary, 1000),
      items: (order.items || []).slice(0, 50),
      subtotal: Math.max(0, Number(order.subtotal) || 0),
      systemFee:
        typeof order.systemFee === 'number' ? Math.max(0, order.systemFee) : undefined,
      shippingFee: Math.max(0, Number(order.shippingFee) || 0),
      total: Math.max(0, Number(order.total) || 0),
      cartItemKeys: order.cartItemKeys ? order.cartItemKeys.slice(0, 50) : undefined,
      paymentMethod: order.paymentMethod,
      paymentMethodLabel: trimMax(order.paymentMethodLabel, 120),
      paymentAccountUsed: trimMax(order.paymentAccountUsed, 240),
      paymentStatus: order.paymentStatus,
      paymentApprovalState: order.paymentApprovalState || 'waiting',
      paymentRejectedAt: order.paymentRejectedAt
        ? trimMax(order.paymentRejectedAt, 64)
        : undefined,
      paymentExpiresAt: order.paymentExpiresAt,
      fulfillmentStage: order.fulfillmentStage || 'pending_payment',
      paidAt: order.paidAt ? trimMax(order.paidAt, 64) : undefined,
      deliveredAt: order.deliveredAt ? trimMax(order.deliveredAt, 64) : undefined,
      cancelledAt: order.cancelledAt ? trimMax(order.cancelledAt, 64) : undefined,
      adminStatusNote: order.adminStatusNote
        ? trimMax(order.adminStatusNote, 400)
        : undefined,
      receiptVerifyCode: order.receiptVerifyCode
        ? trimMax(order.receiptVerifyCode, 128)
        : undefined,
      paymentSlipUrl: order.paymentSlipUrl
        ? trimMax(order.paymentSlipUrl, 350000)
        : undefined,
      paymentSlipNote: order.paymentSlipNote
        ? trimMax(order.paymentSlipNote, 200)
        : undefined,
      review: order.review,
      trackingStatus: order.trackingStatus,
      syncedToSheet: order.syncedToSheet,
      gmailAlertSent: order.gmailAlertSent,
      createdAt: existing?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(orderRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, orderPath);
  }
}

export async function deleteOrderFromCloud(orderId: string): Promise<void> {
  const safeId = sanitizeId(orderId, 'MS');
  const orderPath = `orders/${safeId}`;
  try {
    await deleteDoc(doc(db, 'orders', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, orderPath);
  }
}

export async function saveStoreToCloud(store: StoreProfile): Promise<void> {
  const safeId = sanitizeId(store.id, 'store');
  const storePath = `stores/${safeId}`;
  const ref = doc(db, 'stores', safeId);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : null;
    await setDoc(
      ref,
      stripUndefinedDeep({
        id: safeId,
        name: trimMax(store.name, 120, 'Store'),
        city: store.city,
        logoUrl: store.logoUrl ? trimMax(store.logoUrl, 200000) : undefined,
        promotion: store.promotion,
        createdAt: existing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, storePath);
  }
}

export async function saveProductToCloud(product: Product): Promise<void> {
  const safeId = sanitizeId(product.id, 'prod');
  const prodPath = `products/${safeId}`;
  const ref = doc(db, 'products', safeId);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : null;
    await setDoc(
      ref,
      stripUndefinedDeep({
        id: safeId,
        sku: trimMax(product.sku, 64, safeId),
        name: trimMax(product.name, 200, 'Product'),
        nameEn: trimMax(product.nameEn, 200, product.name),
        nameTh: product.nameTh ? trimMax(product.nameTh, 200) : undefined,
        nameZh: product.nameZh ? trimMax(product.nameZh, 200) : undefined,
        category: product.category,
        categoryLabel: trimMax(product.categoryLabel, 120),
        price: Math.max(0, Number(product.price) || 0),
        originalPrice: product.originalPrice,
        discountPercent: product.discountPercent,
        isBuyOneGetOne: product.isBuyOneGetOne,
        soldCount: product.soldCount,
        collectionTags: product.collectionTags?.slice(0, 10),
        stock: Math.max(0, Number(product.stock) || 0),
        promotion: trimMax(product.promotion, 240),
        image: trimMax(product.image, 200000),
        extraImages: product.extraImages?.slice(0, 12),
        storeId: product.storeId ? trimMax(product.storeId, 128) : undefined,
        description: trimMax(product.description, 2000),
        specs: trimMax(product.specs, 1000),
        variants: (product.variants || []).slice(0, 20),
        sizes: product.sizes?.slice(0, 20),
        createdAt: existing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, prodPath);
  }
}

export async function saveBankSettingsToCloud(
  settings: BankAccountSettings
): Promise<void> {
  const cleanName = trimMax(settings.accountName, 120);
  const cleanNumber = trimMax(settings.accountNumber, 64).replace(/[^0-9]/g, '');
  if (!cleanName || cleanNumber.length < 6) {
    return;
  }
  const settingPath = 'settings/receiving_bank';
  const ref = doc(db, 'settings', 'receiving_bank');
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : null;
    await setDoc(ref, {
      bankId: settings.bankId,
      bankName: trimMax(settings.bankName, 120, 'BCEL One'),
      accountName: cleanName,
      accountNumber: cleanNumber,
      qrCodeImageUrl: trimMax(settings.qrCodeImageUrl, 350000),
      createdAt: existing?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingPath);
  }
}

export interface CloudRealtimeCallbacks {
  onPrivateProfile: (profile: Partial<CustomerProfile>) => void;
  onWorkspaceState: (state: CloudWorkspaceState) => void;
  onOrders: (orders: OrderRecord[]) => void;
  onStores: (stores: StoreProfile[]) => void;
  onProducts: (products: Product[]) => void;
  onBankSettings: (settings: BankAccountSettings) => void;
}

export function subscribeCloudRealtime(
  user: User,
  callbacks: CloudRealtimeCallbacks
): () => void {
  const unsubs: Array<() => void> = [];
  const uid = user.uid;
  const isAdminUser = isVerifiedBootstrappedAdmin(user);

  const privatePath = `users/${uid}/private/profile`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'private', 'profile'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onPrivateProfile({
          customerId: typeof d.customerId === 'string' ? d.customerId : undefined,
          fullName: typeof d.fullName === 'string' ? d.fullName : undefined,
          phone: typeof d.phone === 'string' ? d.phone : undefined,
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
          avatarFrameColor:
            typeof d.avatarFrameColor === 'string' ? d.avatarFrameColor : undefined,
          otpVerified: typeof d.otpVerified === 'boolean' ? d.otpVerified : true,
          termsAccepted:
            typeof d.termsAccepted === 'boolean' ? d.termsAccepted : undefined,
          termsAcceptedAt:
            typeof d.termsAcceptedAt === 'string' ? d.termsAcceptedAt : undefined,
          registeredAt:
            typeof d.registeredAt === 'string' ? d.registeredAt : undefined,
          addresses: Array.isArray(d.addresses) ? d.addresses.slice(0, 3) : [],
          bankAccounts: Array.isArray(d.bankAccounts)
            ? d.bankAccounts.slice(0, 1)
            : [],
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, privatePath);
      }
    )
  );

  const statePath = `users/${uid}/state/workspace`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'state', 'workspace'),
      (snap) => {
        if (!snap.exists()) return;
        const s = snap.data();
        callbacks.onWorkspaceState({
          cart: Array.isArray(s.cart) ? (s.cart.slice(0, 50) as CartItem[]) : [],
          welcomeCouponClaimed: Boolean(s.welcomeCouponClaimed),
          language:
            s.language === 'lo' ||
            s.language === 'th' ||
            s.language === 'en' ||
            s.language === 'zh'
              ? s.language
              : 'lo',
          notifications: Array.isArray(s.notifications)
            ? (s.notifications.slice(0, 50) as AppNotification[])
            : [],
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, statePath);
      }
    )
  );

  const ordersPath = 'orders';
  const ordersQuery = isAdminUser
    ? collection(db, 'orders')
    : query(collection(db, 'orders'), where('ownerUid', '==', uid));
  unsubs.push(
    onSnapshot(
      ordersQuery,
      (snap) => {
        const list: OrderRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            ...(d as unknown as OrderRecord),
            orderId: typeof d.orderId === 'string' ? d.orderId : docSnap.id,
          };
        });
        list.sort((a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0));
        callbacks.onOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'stores'),
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs.map((d) => d.data() as unknown as StoreProfile);
        callbacks.onStores(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'stores');
      }
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'products'),
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs.map((d) => d.data() as unknown as Product);
        callbacks.onProducts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'products');
      }
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'receiving_bank'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onBankSettings({
          bankId: d.bankId,
          bankName: d.bankName,
          accountName: d.accountName,
          accountNumber: d.accountNumber,
          qrCodeImageUrl: d.qrCodeImageUrl,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/receiving_bank');
      }
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}
