import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  import.meta.url
    ? fileURLToPath(import.meta.url)
    : path.resolve(process.cwd(), 'server.ts');
const __dirname = path.dirname(__filename);

const ADMIN_COOKIE_NAME = 'minishop_admin_session';
const ADMIN_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (1 week)
const ADMIN_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const ADMIN_MAX_FAILED_ATTEMPTS = 5;
const ADMIN_LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

const CUSTOMER_COOKIE_NAME = 'minishop_customer_session';
const CUSTOMER_SESSION_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
const CUSTOMER_SESSION_TTL_SECONDS = 3 * 24 * 60 * 60;
const CUSTOMER_MAX_FAILED_ATTEMPTS = 8;
const CUSTOMER_LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

const RIDER_COOKIE_NAME = 'minishop_rider_session';
const RIDER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RIDER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const RIDER_MAX_FAILED_ATTEMPTS = 6;
const RIDER_LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

const IS_VERCEL_SERVERLESS = Boolean(process.env.VERCEL);
const BUNDLED_DB_FILE = path.resolve(__dirname, 'data', 'minishop-db.json');
const DB_DIR = IS_VERCEL_SERVERLESS
  ? path.join('/tmp', 'minishop-data')
  : path.resolve(__dirname, 'data');
const DB_FILE = path.join(DB_DIR, 'minishop-db.json');

function getCleanEnv(name: string): string {
  const raw = (process.env[name] || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
  const value =
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
      ? raw.slice(1, -1).trim()
      : raw;
  if (!value || value.startsWith('MY_')) return '';
  return value;
}

const DEFAULT_SINGLE_ADMIN_PHONE = '02097315462';
const DEFAULT_SINGLE_ADMIN_ID = 'Admin-2005';
// Stored as salted SHA-256 digest of the single authorized admin passcode (overridable via process.env.ADMIN_PASSWORD)
const DEFAULT_SINGLE_ADMIN_PASS_SALT = 'minishop-single-admin-v1';
const DEFAULT_SINGLE_ADMIN_PASS_DIGEST =
  '1852beed68718365b59e9b205da4424d4f4db65072e0be0afcf21e0faab44f9f';
const OWNER_ADMIN_EMAIL = 'phonethipkhommavong@gmail.com';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadFirebaseProjectId(): string {
  const fromEnv = getCleanEnv('FIREBASE_PROJECT_ID');
  if (fromEnv) return fromEnv;
  return 'minishop-real-project';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
let cachedFirebaseCerts: Record<string, string> = {};
let cachedFirebaseCertsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedFirebaseCertsExpiresAt && Object.keys(cachedFirebaseCerts).length > 0) {
    return cachedFirebaseCerts;
  }
  const resp = await fetch(FIREBASE_CERTS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error('ບໍ່ສາມາດກວດສອບໃບຮັບຮອງຄວາມປອດໄພຂອງ Google ໄດ້');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedFirebaseCerts = certs;
  cachedFirebaseCertsExpiresAt = now + Math.max(60_000, Math.min(maxAgeMs, 6 * 3600 * 1000));
  return certs;
}

async function verifyOwnerFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  if (!FIREBASE_PROJECT_ID || typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: unknown; kid?: unknown };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureOk = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    if (!signatureOk) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: unknown;
      iss?: unknown;
      sub?: unknown;
      exp?: unknown;
      iat?: unknown;
      auth_time?: unknown;
      email?: unknown;
      email_verified?: unknown;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== expectedIss ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
    ) {
      return null;
    }

    if (
      payload.email_verified !== true ||
      typeof payload.email !== 'string' ||
      payload.email.trim().toLowerCase() !== OWNER_ADMIN_EMAIL
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: payload.email.trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseCustomerIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  phoneFromEmail: string | null;
  name?: string;
  picture?: string;
} | null> {
  if (!FIREBASE_PROJECT_ID || typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: unknown; kid?: unknown };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureOk = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    if (!signatureOk) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: unknown;
      iss?: unknown;
      sub?: unknown;
      exp?: unknown;
      iat?: unknown;
      auth_time?: unknown;
      email?: unknown;
      email_verified?: unknown;
      name?: unknown;
      picture?: unknown;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== expectedIss ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
    ) {
      return null;
    }

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const phoneMatch = email.match(/^p\.([0-9]{8,15})@member\.minishop\.app$/i);
    const isEligible = Boolean(payload.email_verified === true || phoneMatch);
    if (!isEligible || !email) {
      return null;
    }

    return {
      uid: payload.sub,
      email,
      phoneFromEmail: phoneMatch ? normalizePhoneDigits(phoneMatch[1]) : null,
      name: typeof payload.name === 'string' ? payload.name.trim().slice(0, 120) : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture.trim().slice(0, 500) : undefined,
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseRiderIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  phoneFromEmail: string;
} | null> {
  if (!FIREBASE_PROJECT_ID || typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: unknown; kid?: unknown };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureOk = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
    if (!signatureOk) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: unknown;
      iss?: unknown;
      sub?: unknown;
      exp?: unknown;
      iat?: unknown;
      auth_time?: unknown;
      email?: unknown;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== expectedIss ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
    ) {
      return null;
    }

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const riderMatch = email.match(/^r\.([0-9]{8,15})@rider\.minishop\.app$/i);
    if (!riderMatch) return null;

    return {
      uid: payload.sub,
      email,
      phoneFromEmail: normalizePhoneDigits(riderMatch[1]),
    };
  } catch {
    return null;
  }
}

async function fetchAuthoritativeRiderFromFirestore(
  uid: string,
  idToken: string
): Promise<{
  id: string;
  riderId: string;
  displayName: string;
  phoneNormalized: string;
  vehicleType: StoredRiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
  isOnline: boolean;
  status: StoredRiderStatus;
} | null> {
  if (!FIREBASE_PROJECT_ID || !uid || !idToken) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/(default)/documents/riders/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    const docJson = (await resp.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean; integerValue?: string }
      >;
    };
    const f = docJson.fields;
    if (!f) return null;
    const readStr = (k: string) =>
      typeof f[k]?.stringValue === 'string' ? f[k].stringValue!.trim() : '';
    const riderId = cleanAdminIdStrict(readStr('riderId'));
    const displayName = sanitizeShortString(readStr('displayName'), 120) || 'Rider';
    const phoneNormalized = normalizePhoneDigits(readStr('phone'));
    const rawStatus = readStr('status');
    const status: StoredRiderStatus =
      rawStatus === 'active' || rawStatus === 'suspended'
        ? rawStatus
        : 'pending_approval';
    const isOnline = f.isOnline?.booleanValue !== false;
    if (!riderId || !phoneNormalized) return null;
    return {
      id: readStr('id') || uid,
      riderId,
      displayName,
      phoneNormalized,
      vehicleType: normalizeRiderVehicleType(readStr('vehicleType')),
      plateNumber: sanitizeShortString(readStr('plateNumber'), 48) || undefined,
      serviceProvince:
        sanitizeShortString(readStr('serviceProvince'), 120) || undefined,
      isOnline,
      status,
    };
  } catch {
    return null;
  }
}

interface ClaimedAdminRecord {
  phoneNormalized: string;
  adminId: string;
  displayName?: string;
  passwordSalt: string;
  passwordHashHex: string;
  updatedByOwnerAt?: number;
  approvedViaEmail?: boolean;
  approvedByEmail?: string;
  approvedAt?: number;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
}

interface PendingAdminApprovalRecord {
  requestId: string;
  tokenHash: string;
  phoneNormalized: string;
  adminId: string;
  passwordSalt: string;
  passwordHashHex: string;
  createdAt: number;
  expiresAt: number;
  status: 'pending' | 'approved' | 'rejected';
  resolvedAt?: number;
  resolvedByEmail?: string;
}

const ADMIN_APPROVAL_TTL_MS = 30 * 60 * 1000; // 30 minutes
const ADMIN_APPROVAL_MAX_REQUESTS = 5;
const adminApprovalRateLimits = new Map<string, { count: number; resetAt: number }>();

interface StoredCustomerState {
  cart: unknown[];
  welcomeCouponClaimed: boolean;
  language: 'lo' | 'th' | 'en' | 'zh';
  notifications: unknown[];
}

interface StoredCustomerRecord {
  customerId: string;
  firebaseUid?: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  passwordSalt: string;
  passwordHashHex: string;
  passwordVault?: string;
  avatarUrl?: string;
  avatarFrameColor?: string;
  otpVerified: boolean;
  termsAccepted: boolean;
  termsAcceptedAt?: string;
  registeredAt: string;
  addresses: unknown[];
  bankAccounts: unknown[];
  storeCreditBalance?: number;
  storeCreditHistory?: unknown[];
  savedVoucherCodes?: string[];
  usedVoucherCodes?: string[];
  kyc?: Record<string, unknown>;
  blocked?: boolean;
  blockedAt?: string;
  lastActiveAt?: number;
  lastDevice?: string;
  accountState: StoredCustomerState;
  updatedAt: number;
}

interface StoredPromoAdRecord {
  id: string;
  adType: 'banner' | 'popup';
  shopType: 'general' | 'game_topup';
  storeId: string;
  storeName: string;
  storeLogoUrl?: string;
  itemId: string;
  itemName: string;
  itemPrice: number;
  originalPrice?: number;
  discountPercent: number;
  stock: number;
  imageUrl: string;
  createdByRole: AdminAccountRole;
  createdByName?: string;
  createdAt: number;
  expiresAt: number;
  lockedUntil: number;
}

interface SharedStorefrontDb {
  stores?: unknown[];
  deletedStoreIds?: string[];
  products?: unknown[];
  bankSettings?: Record<string, unknown>;
  chats?: Record<string, unknown[]>;
  vouchers?: unknown[];
  gameTopUps?: unknown[];
  ads?: StoredPromoAdRecord[];
}

interface StoredAdminExpense {
  id: string;
  title: string;
  category: 'shipping' | 'supplier' | 'packaging' | 'marketing' | 'other';
  amount: number;
  note?: string;
  createdAt: string;
  timestamp: number;
  relatedOrderId?: string;
  storeId?: string;
  storeName?: string;
}

type AdminAccountRole = 'super_admin' | 'admin' | 'shop_owner';
type ManagedAdminStatus = 'pending_approval' | 'active' | 'suspended';

interface ManagedAdminRecord {
  id: string;
  adminId: string;
  phone: string;
  phoneNormalized: string;
  displayName: string;
  role: 'admin' | 'shop_owner';
  storeId?: string;
  storeName?: string;
  shopCode?: string;
  shopType?: 'general' | 'game_topup';
  shopApplicationId?: string;
  productCategoryText?: string;
  logoUrl?: string;
  bannerUrl?: string;
  province?: string;
  district?: string;
  village?: string;
  email?: string;
  docType?: 'id_card' | 'passport' | 'family_book' | 'driver_license';
  docNumber?: string;
  docFrontImageUrl?: string;
  docBackImageUrl?: string;
  docSelfieImageUrl?: string;
  ownerFaceImageUrl?: string;
  bankId?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  status: ManagedAdminStatus;
  passwordSalt: string;
  passwordHashHex: string;
  passwordVault?: string;
  approvedBy?: string;
  approvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface StoredShopApplicationFieldRejection {
  fieldKey: string;
  fieldLabel: string;
  reason: string;
  updatedAt: string;
}

interface StoredShopApplicationRecord {
  id: string;
  customerId: string;
  customerPhone: string;
  storeName: string;
  shopType?: 'general' | 'game_topup';
  ownerFullName: string;
  productCategoryText: string;
  phone: string;
  logoUrl?: string;
  bannerUrl?: string;
  province: string;
  district: string;
  village: string;
  docType: 'id_card' | 'passport' | 'family_book' | 'driver_license';
  docNumber: string;
  docFrontImageUrl: string;
  docBackImageUrl?: string;
  docSelfieImageUrl: string;
  ownerFaceImageUrl: string;
  bankId: 'bcel_one' | 'ldb' | 'jdb' | 'indochina';
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  email: string;
  status: 'pending' | 'rejected' | 'approved';
  rejectedFields?: StoredShopApplicationFieldRejection[];
  adminNote?: string;
  approvedShopCode?: string;
  approvedStoreId?: string;
  approvedAdminAccountId?: string;
  createdAt: string;
  updatedAt: string;
  createdTimestamp: number;
}

interface BlockedPhoneRecord {
  phoneNormalized: string;
  customerId?: string;
  blockedAt: string;
}

interface WebPushSubscriptionRecord {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

type PushPortalScope = 'customer' | 'admin' | 'shop' | 'rider';

interface StoredPushDevice {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  customerId?: string;
  phone?: string;
  role: 'customer' | 'admin' | 'shop_owner' | 'rider';
  storeId?: string;
  riderId?: string;
  userAgent?: string;
  isForeground?: boolean;
  foregroundPortal?: PushPortalScope;
  lastPresenceAt?: number;
  updatedAt: number;
}

type StoredRiderVehicleType = 'motorcycle' | 'car' | 'van' | 'tuk_tuk';
type StoredRiderStatus = 'pending_approval' | 'active' | 'suspended';

interface StoredRiderAccountRecord {
  id: string;
  firebaseUid?: string;
  riderId: string;
  phone: string;
  phoneNormalized: string;
  displayName: string;
  vehicleType: StoredRiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
  docType?: 'id_card' | 'passport' | 'family_book' | 'driver_license';
  docNumber?: string;
  docFrontImageUrl?: string;
  riderFaceImageUrl?: string;
  vehiclePhotoUrl?: string;
  isOnline: boolean;
  status: StoredRiderStatus;
  passwordSalt: string;
  passwordHashHex: string;
  approvedBy?: string;
  approvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface RiderSessionPayload {
  accountId: string;
  riderId: string;
  phoneNormalized: string;
  displayName: string;
  vehicleType: StoredRiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
  isOnline: boolean;
  iat: number;
  exp: number;
}

interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
}

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface PersistentMiniShopDb {
  adminSessionSecret?: string;
  claimedAdmin: ClaimedAdminRecord | null;
  approvedAdmins: ClaimedAdminRecord[];
  pendingAdminApprovals: Record<string, PendingAdminApprovalRecord>;
  managedAdmins: Record<string, ManagedAdminRecord>;
  riders: Record<string, StoredRiderAccountRecord>;
  customers: Record<string, StoredCustomerRecord>;
  blockedPhones: Record<string, BlockedPhoneRecord>;
  orders: Record<string, Record<string, unknown>>;
  shared: SharedStorefrontDb;
  adminExpenses: StoredAdminExpense[];
  supportChatSessions: Record<string, Record<string, unknown>>;
  shopApplications: Record<string, StoredShopApplicationRecord>;
  pushSubscriptions?: Record<string, StoredPushDevice>;
  errorLogs?: StoredErrorLogEntry[];
}

interface StoredErrorLogEntry {
  id: string;
  timestamp: string;
  origin: 'frontend' | 'backend';
  source: string;
  fileName: string;
  lineNumber: number | null;
  columnNumber: number | null;
  cause: string;
  route?: string;
  method?: string;
  componentName?: string;
  url?: string;
}

const FRIENDLY_SYSTEM_ERROR_LAO =
  'ລະບົບກຳລັງປັບປຸງຂໍ້ມູນຊົ່ວຄາວ ກະລຸນາລໍຖ້າຈັກໜ່ອຍ ຫຼື ກົດໂຫຼດໜ້າເວັບໃໝ່ອີກຄັ້ງ.';

const MAX_STORED_ERROR_LOGS = 200;

function createEmptyDb(): PersistentMiniShopDb {
  return {
    adminSessionSecret: crypto.randomBytes(32).toString('hex'),
    claimedAdmin: null,
    approvedAdmins: [],
    pendingAdminApprovals: {},
    managedAdmins: {},
    riders: {},
    customers: {},
    blockedPhones: {},
    orders: {},
    shared: {},
    adminExpenses: [],
    supportChatSessions: {},
    shopApplications: {},
    pushSubscriptions: {},
    errorLogs: [],
  };
}

function loadPersistentDb(): PersistentMiniShopDb {
  try {
    const sourceFile = fs.existsSync(DB_FILE)
      ? DB_FILE
      : IS_VERCEL_SERVERLESS && fs.existsSync(BUNDLED_DB_FILE)
      ? BUNDLED_DB_FILE
      : null;
    if (!sourceFile) {
      return createEmptyDb();
    }
    const raw = fs.readFileSync(sourceFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistentMiniShopDb>;
    return {
      adminSessionSecret:
        typeof parsed.adminSessionSecret === 'string' &&
        parsed.adminSessionSecret.length >= 32
          ? parsed.adminSessionSecret
          : crypto.randomBytes(32).toString('hex'),
      claimedAdmin: null,
      approvedAdmins: [],
      pendingAdminApprovals: {},
      managedAdmins:
        parsed.managedAdmins && typeof parsed.managedAdmins === 'object'
          ? parsed.managedAdmins
          : {},
      riders:
        parsed.riders && typeof parsed.riders === 'object'
          ? parsed.riders
          : {},
      customers:
        parsed.customers && typeof parsed.customers === 'object'
          ? parsed.customers
          : {},
      blockedPhones:
        parsed.blockedPhones && typeof parsed.blockedPhones === 'object'
          ? parsed.blockedPhones
          : {},
      orders: (() => {
        const ORDER_HISTORY_PURGE_CUTOFF_TS = 1796254630000;
        if (!parsed.orders || typeof parsed.orders !== 'object') return {};
        const kept: Record<string, Record<string, unknown>> = {};
        for (const [oid, ord] of Object.entries(parsed.orders)) {
          const ts = Number((ord as Record<string, unknown>)?.orderTimestamp || 0);
          if (ts >= ORDER_HISTORY_PURGE_CUTOFF_TS) {
            kept[oid] = ord as Record<string, unknown>;
          }
        }
        return kept;
      })(),
      shared:
        parsed.shared && typeof parsed.shared === 'object' ? parsed.shared : {},
      adminExpenses: Array.isArray(parsed.adminExpenses)
        ? parsed.adminExpenses.slice(0, 500)
        : [],
      supportChatSessions:
        parsed.supportChatSessions &&
        typeof parsed.supportChatSessions === 'object'
          ? parsed.supportChatSessions
          : {},
      shopApplications:
        parsed.shopApplications &&
        typeof parsed.shopApplications === 'object'
          ? parsed.shopApplications
          : {},
      pushSubscriptions:
        parsed.pushSubscriptions &&
        typeof parsed.pushSubscriptions === 'object'
          ? parsed.pushSubscriptions
          : {},
      errorLogs: Array.isArray(parsed.errorLogs)
        ? parsed.errorLogs.slice(0, MAX_STORED_ERROR_LOGS)
        : [],
    };
  } catch {
    return createEmptyDb();
  }
}

const persistentDb: PersistentMiniShopDb = loadPersistentDb();
if (persistentDb.customers) {
  for (const [cid, rec] of Object.entries(persistentDb.customers)) {
    const phoneDigits = String(rec?.phoneNormalized || rec?.phone || '').replace(/\D+/g, '');
    const nameLower = String(rec?.fullName || '').trim().toLowerCase();
    const isPrimary =
      cid === 'Admin-2005' ||
      cid === 'super_admin' ||
      phoneDigits.endsWith('97315462');
    if (
      !isPrimary &&
      (cid === 'CUS-9463293' ||
        (phoneDigits === '0200000000' &&
          (nameLower.includes('phonethip') || nameLower === 'admin')))
    ) {
      delete persistentDb.customers[cid];
    }
  }
}

function parseServerErrorLocation(err: unknown): {
  fileName: string;
  lineNumber: number | null;
  columnNumber: number | null;
  cause: string;
} {
  let cause = 'Unknown server error';
  let stack = '';
  if (err instanceof Error) {
    cause = err.message || err.name || cause;
    stack = err.stack || '';
  } else if (typeof err === 'string') {
    cause = err;
  } else if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === 'string') cause = obj.message;
    if (typeof obj.stack === 'string') stack = obj.stack;
  }

  let fileName = 'server.ts';
  let lineNumber: number | null = null;
  let columnNumber: number | null = null;

  if (stack) {
    for (const line of stack.split('\n')) {
      const m = line.match(/(?:at\s+.*?\(?|@)([^\s()@]+):(\d+):(\d+)\)?/);
      if (m) {
        fileName = m[1];
        lineNumber = Number(m[2]) || null;
        columnNumber = Number(m[3]) || null;
        break;
      }
    }
  }

  return {
    fileName: fileName.slice(0, 260),
    lineNumber,
    columnNumber,
    cause: cause.slice(0, 500),
  };
}

function recordSystemErrorLog(
  entry: Omit<StoredErrorLogEntry, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
  }
): StoredErrorLogEntry {
  const fullEntry: StoredErrorLogEntry = {
    id:
      entry.id ||
      `srv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: entry.timestamp || new Date().toISOString(),
    origin: entry.origin,
    source: entry.source.slice(0, 64),
    fileName: entry.fileName.slice(0, 260),
    lineNumber:
      typeof entry.lineNumber === 'number' && Number.isFinite(entry.lineNumber)
        ? entry.lineNumber
        : null,
    columnNumber:
      typeof entry.columnNumber === 'number' &&
      Number.isFinite(entry.columnNumber)
        ? entry.columnNumber
        : null,
    cause: entry.cause.slice(0, 500),
    route: entry.route ? entry.route.slice(0, 200) : undefined,
    method: entry.method ? entry.method.slice(0, 16) : undefined,
    componentName: entry.componentName
      ? entry.componentName.slice(0, 120)
      : undefined,
    url: entry.url ? entry.url.slice(0, 300) : undefined,
  };

  console.error(
    `[AutoErrorLogger:${fullEntry.origin}] source=${fullEntry.source} file=${fullEntry.fileName}:${fullEntry.lineNumber ?? '?'} route=${fullEntry.route || '-'} cause=${fullEntry.cause}`
  );

  try {
    if (!Array.isArray(persistentDb.errorLogs)) {
      persistentDb.errorLogs = [];
    }
    persistentDb.errorLogs.unshift(fullEntry);
    if (persistentDb.errorLogs.length > MAX_STORED_ERROR_LOGS) {
      persistentDb.errorLogs.length = MAX_STORED_ERROR_LOGS;
    }
    savePersistentDb();
  } catch {
    // Logging must never crash request handling
  }

  return fullEntry;
}

// Global Node.js process crash guards (prevent unexpected uncaught errors from killing the server)
let processCrashGuardsInstalled = false;
function installProcessCrashGuards(): void {
  if (processCrashGuardsInstalled) return;
  processCrashGuardsInstalled = true;
  process.on('uncaughtException', (err) => {
    const loc = parseServerErrorLocation(err);
    recordSystemErrorLog({
      origin: 'backend',
      source: 'uncaughtException',
      fileName: loc.fileName,
      lineNumber: loc.lineNumber,
      columnNumber: loc.columnNumber,
      cause: loc.cause,
    });
  });
  process.on('unhandledRejection', (reason) => {
    const loc = parseServerErrorLocation(reason);
    recordSystemErrorLog({
      origin: 'backend',
      source: 'unhandledRejection',
      fileName: loc.fileName,
      lineNumber: loc.lineNumber,
      columnNumber: loc.columnNumber,
      cause: loc.cause,
    });
  });
}
installProcessCrashGuards();

function savePersistentDb(): void {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(persistentDb), 'utf8');
    fs.renameSync(tmpPath, DB_FILE);
  } catch (err) {
    if (!IS_VERCEL_SERVERLESS) {
      console.error('Failed to persist Mini Shop DB:', err);
    }
  }
}

const EXPLICIT_SESSION_SECRET =
  getCleanEnv('ADMIN_SESSION_SECRET') || getCleanEnv('SESSION_SECRET');

if (IS_VERCEL_SERVERLESS && !EXPLICIT_SESSION_SECRET) {
  console.warn(
    '[Security] ADMIN_SESSION_SECRET env var is not set; configure a 32+ byte random secret in Vercel Environment Variables.'
  );
}

const SERVERLESS_STABLE_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update(
    [
      'minishop-session-v2',
      DEFAULT_SINGLE_ADMIN_PASS_DIGEST,
      FIREBASE_PROJECT_ID,
      getCleanEnv('ADMIN_PASSWORD'),
      getCleanEnv('GEMINI_API_KEY'),
      getCleanEnv('VAPID_PRIVATE_KEY'),
      getCleanEnv('GMAIL_WEBHOOK_URL'),
      getCleanEnv('R2_SECRET_ACCESS_KEY'),
    ].join(':')
  )
  .digest('hex');

if (!persistentDb.adminSessionSecret) {
  persistentDb.adminSessionSecret = IS_VERCEL_SERVERLESS
    ? SERVERLESS_STABLE_FALLBACK_SECRET
    : crypto.randomBytes(32).toString('hex');
}
// Persist cleanup of any legacy non-whitelisted admins & ensure stable signing secret across restarts
if (!IS_VERCEL_SERVERLESS) {
  savePersistentDb();
}

const ADMIN_SESSION_SECRET =
  EXPLICIT_SESSION_SECRET ||
  (IS_VERCEL_SERVERLESS
    ? SERVERLESS_STABLE_FALLBACK_SECRET
    : persistentDb.adminSessionSecret);

const PASSWORD_VAULT_KEY = crypto
  .createHash('sha256')
  .update(`minishop-pw-vault-v1:${ADMIN_SESSION_SECRET}`)
  .digest();

function encryptRecoverablePassword(plain: string): string {
  const value = String(plain || '');
  if (!value) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', PASSWORD_VAULT_KEY, iv);
  const enc = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

function decryptRecoverablePassword(vault?: string | null): string | null {
  if (!vault || typeof vault !== 'string') return null;
  const parts = vault.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const enc = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', PASSWORD_VAULT_KEY, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

function webPushToBase64Url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function webPushFromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

function deriveDeterministicVapidKeys(
  seed: string,
  subject = 'mailto:support@minishop.la'
): VapidKeyPair {
  let attempt = 0;
  while (attempt < 16) {
    const scalar = crypto
      .createHash('sha256')
      .update(`minishop-vapid-p256-v1:${attempt}:${seed}`)
      .digest();
    try {
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(scalar);
      const pubUncompressed = ecdh.getPublicKey(undefined, 'uncompressed');
      if (pubUncompressed.length === 65 && pubUncompressed[0] === 0x04) {
        return {
          publicKey: webPushToBase64Url(pubUncompressed),
          privateKey: webPushToBase64Url(scalar),
          subject,
        };
      }
    } catch {
      // retry next attempt
    }
    attempt += 1;
  }
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: webPushToBase64Url(ecdh.getPublicKey(undefined, 'uncompressed')),
    privateKey: webPushToBase64Url(ecdh.getPrivateKey()),
    subject,
  };
}

function buildVapidAuthorizationHeader(
  endpoint: string,
  vapid: VapidKeyPair
): string {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const pubBuf = webPushFromBase64Url(vapid.publicKey);
  const privBuf = webPushFromBase64Url(vapid.privateKey);
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04 || privBuf.length !== 32) {
    throw new Error('Invalid VAPID P-256 keypair');
  }
  const privateKeyObj = crypto.createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: webPushToBase64Url(pubBuf.subarray(1, 33)),
      y: webPushToBase64Url(pubBuf.subarray(33, 65)),
      d: webPushToBase64Url(privBuf),
    },
    format: 'jwk',
  });
  const headerB64 = webPushToBase64Url(
    Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' }), 'utf8')
  );
  const payloadB64 = webPushToBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp,
        sub: vapid.subject || 'mailto:support@minishop.la',
      }),
      'utf8'
    )
  );
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: privateKeyObj,
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${signingInput}.${webPushToBase64Url(sig)}, k=${vapid.publicKey}`;
}

function encryptWebPushPayload(
  subscription: Pick<WebPushSubscriptionRecord, 'keys'>,
  plaintextUtf8: string
): Buffer {
  const userPublicKey = webPushFromBase64Url(subscription.keys.p256dh);
  const userAuthSecret = webPushFromBase64Url(subscription.keys.auth);
  if (userPublicKey.length !== 65 || userPublicKey[0] !== 0x04) {
    throw new Error('Invalid subscriber p256dh key');
  }
  if (userAuthSecret.length !== 16) {
    throw new Error('Invalid subscriber auth secret');
  }
  const asEcdh = crypto.createECDH('prime256v1');
  asEcdh.generateKeys();
  const asPublicKey = asEcdh.getPublicKey(undefined, 'uncompressed');
  const ecdhSecret = asEcdh.computeSecret(userPublicKey);
  const salt = crypto.randomBytes(16);

  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    userPublicKey,
    asPublicKey,
  ]);
  const ikm = Buffer.from(
    crypto.hkdfSync('sha256', ecdhSecret, userAuthSecret, keyInfo, 32)
  );
  const cek = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      ikm,
      salt,
      Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'),
      16
    )
  );
  const nonce = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      ikm,
      salt,
      Buffer.from('Content-Encoding: nonce\0', 'utf8'),
      12
    )
  );
  const recordPlaintext = Buffer.concat([
    Buffer.from(plaintextUtf8, 'utf8'),
    Buffer.from([0x02]),
  ]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(recordPlaintext),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const rsBuf = Buffer.alloc(4);
  rsBuf.writeUInt32BE(4096, 0);
  const header = Buffer.concat([
    salt,
    rsBuf,
    Buffer.from([asPublicKey.length]),
    asPublicKey,
  ]);
  return Buffer.concat([header, encrypted]);
}

async function sendWebPushNotification(
  subscription: WebPushSubscriptionRecord,
  payload: WebPushPayload,
  vapid: VapidKeyPair
): Promise<{ ok: boolean; status: number; gone?: boolean; error?: string }> {
  try {
    const endpointUrl = new URL(subscription.endpoint);
    if (endpointUrl.protocol !== 'https:') {
      return { ok: false, status: 400, error: 'Push endpoint must use HTTPS' };
    }
    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || '/',
      tag: payload.tag || `minishop-${Date.now()}`,
      icon: payload.icon || '/icons/icon-192x192.png?v=2027mn3',
      badge: payload.badge || '/icons/icon-192x192.png?v=2027mn3',
      data: payload.data || {},
    });
    const encryptedBody = encryptWebPushPayload(subscription, jsonPayload);
    const authorization = buildVapidAuthorizationHeader(
      subscription.endpoint,
      vapid
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const resp = await fetch(subscription.endpoint, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: '86400',
          Urgency: 'high',
          'Content-Length': String(encryptedBody.length),
        },
        body: new Uint8Array(encryptedBody),
        signal: controller.signal,
      });
      if (resp.status === 404 || resp.status === 410) {
        return { ok: false, status: resp.status, gone: true };
      }
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        return {
          ok: false,
          status: resp.status,
          error: text.slice(0, 200) || `HTTP ${resp.status}`,
        };
      }
      return { ok: true, status: resp.status };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Push delivery error',
    };
  }
}

const WEB_PUSH_VAPID_KEYS: VapidKeyPair = (() => {
  const envPub = getCleanEnv('VAPID_PUBLIC_KEY');
  const envPriv = getCleanEnv('VAPID_PRIVATE_KEY');
  const subject = getCleanEnv('VAPID_SUBJECT') || 'mailto:support@minishop.la';
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject };
  }
  return deriveDeterministicVapidKeys(ADMIN_SESSION_SECRET, subject);
})();

function getPushSubscriptionsMap(): Record<string, StoredPushDevice> {
  if (!persistentDb.pushSubscriptions || typeof persistentDb.pushSubscriptions !== 'object') {
    persistentDb.pushSubscriptions = {};
  }
  return persistentDb.pushSubscriptions;
}

// Real-time foreground/background device presence cache (supplements persisted device record)
const FOREGROUND_PRESENCE_TTL_MS = 28_000;
const pushEndpointPresence = new Map<
  string,
  { visible: boolean; portal: PushPortalScope; updatedAt: number }
>();

function normalizePushPortalScope(raw: unknown): PushPortalScope | null {
  if (raw === 'customer' || raw === 'admin' || raw === 'shop' || raw === 'rider') {
    return raw;
  }
  if (raw === 'shop_owner') return 'shop';
  return null;
}

function recordPushDevicePresence(
  endpoint: string,
  portal: PushPortalScope,
  visible: boolean
): void {
  if (!endpoint) return;
  const now = Date.now();
  pushEndpointPresence.set(endpoint, { visible, portal, updatedAt: now });
  if (pushEndpointPresence.size > 5000) {
    for (const [ep, rec] of pushEndpointPresence.entries()) {
      if (now - rec.updatedAt > 5 * 60 * 1000) {
        pushEndpointPresence.delete(ep);
      }
    }
  }
  const subMap = getPushSubscriptionsMap();
  const existing = subMap[endpoint];
  if (existing) {
    const stateChanged =
      existing.isForeground !== visible || existing.foregroundPortal !== portal;
    existing.isForeground = visible;
    existing.foregroundPortal = portal;
    existing.lastPresenceAt = now;
    if (stateChanged) {
      savePersistentDb();
    }
  }
}

function isDeviceActivelyInForeground(
  device: StoredPushDevice,
  targetPortal: PushPortalScope
): boolean {
  const now = Date.now();
  const mem = pushEndpointPresence.get(device.endpoint);
  const storedTs = typeof device.lastPresenceAt === 'number' ? device.lastPresenceAt : 0;

  // Pick whichever presence signal (in-memory or persisted) is most recent
  let visible = false;
  let portal: PushPortalScope | undefined;
  let updatedAt = 0;

  if (mem && mem.updatedAt >= storedTs) {
    visible = mem.visible;
    portal = mem.portal;
    updatedAt = mem.updatedAt;
  } else if (storedTs > 0) {
    visible = Boolean(device.isForeground);
    portal = device.foregroundPortal;
    updatedAt = storedTs;
  }

  if (!visible || !updatedAt) return false;
  if (now - updatedAt > FOREGROUND_PRESENCE_TTL_MS) return false;
  // Only suppress OS push if the user is actively viewing THIS exact portal
  if (portal && portal !== targetPortal) return false;
  return true;
}

async function dispatchWebPushToDevices(
  devices: StoredPushDevice[],
  payload: WebPushPayload,
  targetPortal?: PushPortalScope
): Promise<number> {
  if (devices.length === 0) return 0;
  // Smart Foreground/Background split:
  // Skip sending OS phone push to devices actively viewing this portal in the foreground
  // (they receive the sleek in-app notification box instead, and iOS never gets silent-push strikes).
  const backgroundDevices = targetPortal
    ? devices.filter((dev) => !isDeviceActivelyInForeground(dev, targetPortal))
    : devices;
  if (backgroundDevices.length === 0) return 0;

  const subMap = getPushSubscriptionsMap();
  let delivered = 0;
  let dirty = false;

  await Promise.all(
    backgroundDevices.map(async (device) => {
      const res = await sendWebPushNotification(
        {
          endpoint: device.endpoint,
          keys: device.keys,
        },
        payload,
        WEB_PUSH_VAPID_KEYS
      );
      if (res.ok) {
        delivered += 1;
      } else if (res.gone) {
        delete subMap[device.endpoint];
        pushEndpointPresence.delete(device.endpoint);
        dirty = true;
      }
    })
  );

  if (dirty) {
    savePersistentDb();
  }
  return delivered;
}

async function sendPushToCustomerDevices(params: {
  customerId?: string;
  phone?: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<number> {
  const cleanCid = (params.customerId || '').trim();
  const cleanPhoneDigits = (params.phone || '').replace(/\D+/g, '');
  if (!cleanCid && !cleanPhoneDigits) return 0;

  const allDevices = Object.values(getPushSubscriptionsMap());
  const matched = allDevices.filter((dev) => {
    if (dev.role !== 'customer') return false;
    if (cleanCid && dev.customerId && dev.customerId === cleanCid) return true;
    if (cleanPhoneDigits && dev.phone) {
      const devDigits = dev.phone.replace(/\D+/g, '');
      if (devDigits && (devDigits === cleanPhoneDigits || devDigits.endsWith(cleanPhoneDigits) || cleanPhoneDigits.endsWith(devDigits))) {
        return true;
      }
    }
    return false;
  });

  return dispatchWebPushToDevices(
    matched,
    {
      title: params.title,
      body: params.body,
      url: params.url || '/',
      tag: params.tag,
      data: { ...(params.data || {}), targetPortal: 'customer' },
    },
    'customer'
  );
}

async function sendPushToAdminDevices(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<number> {
  const allDevices = Object.values(getPushSubscriptionsMap());
  const adminDevices = allDevices.filter((dev) => dev.role === 'admin');
  return dispatchWebPushToDevices(
    adminDevices,
    {
      title: params.title,
      body: params.body,
      url: params.url || '/admin',
      tag: params.tag,
      icon: '/icons/admin-icon-192x192.png?v=2027admin6',
      badge: '/icons/admin-icon-192x192.png?v=2027admin6',
      data: { ...(params.data || {}), targetPortal: 'admin' },
    },
    'admin'
  );
}

async function sendPushToShopOwnerDevices(params: {
  storeId: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<number> {
  const cleanStoreId = (params.storeId || '').trim();
  if (!cleanStoreId) return 0;
  const allDevices = Object.values(getPushSubscriptionsMap());
  const shopDevices = allDevices.filter(
    (dev) => dev.role === 'shop_owner' && dev.storeId === cleanStoreId
  );
  if (shopDevices.length === 0) return 0;
  return dispatchWebPushToDevices(
    shopDevices,
    {
      title: params.title,
      body: params.body,
      url: params.url || '/shop',
      tag: params.tag,
      icon: '/icons/shop-icon-192x192.png?v=2027shop2',
      badge: '/icons/shop-icon-192x192.png?v=2027shop2',
      data: { ...(params.data || {}), targetPortal: 'shop' },
    },
    'shop'
  );
}

async function sendPushToRiderDevices(params: {
  riderId?: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<number> {
  const cleanRiderId = (params.riderId || '').trim();
  const allDevices = Object.values(getPushSubscriptionsMap());
  const riderDevices = allDevices.filter((dev) => {
    if (dev.role !== 'rider') return false;
    if (cleanRiderId && dev.riderId && dev.riderId !== cleanRiderId) return false;
    return true;
  });
  if (riderDevices.length === 0) return 0;
  return dispatchWebPushToDevices(
    riderDevices,
    {
      title: params.title,
      body: params.body,
      url: params.url || '/rider',
      tag: params.tag,
      data: { ...(params.data || {}), targetPortal: 'rider' },
    },
    'rider'
  );
}

let claimedAdminRecord: ClaimedAdminRecord | null = null;
const adminFailedAttempts = new Map<string, { count: number; resetAt: number }>();
const customerFailedAttempts = new Map<string, { count: number; resetAt: number }>();
const riderFailedAttempts = new Map<string, { count: number; resetAt: number }>();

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

function phonesMatch(inputRaw: string, storedRaw: string): boolean {
  const canonA = normalizePhoneDigits(inputRaw);
  const canonB = normalizePhoneDigits(storedRaw);
  if (canonA && canonB && timingSafeStringEqual(canonA, canonB)) {
    return true;
  }
  const rawA = toAsciiDigits(inputRaw).replace(/\D/g, '');
  const rawB = toAsciiDigits(storedRaw).replace(/\D/g, '');
  return Boolean(rawA && rawB && timingSafeStringEqual(rawA, rawB));
}

function normalizeAdminId(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function normalizePasswordInput(raw: string): string {
  return toAsciiDigits(raw)
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanAdminIdStrict(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .trim();
}

function getSingleAuthorizedAdmin(): {
  phoneNormalized: string;
  adminId: string;
  envPassword: string | null;
} {
  const envPhone = normalizePhoneDigits(getCleanEnv('ADMIN_PHONE'));
  const envAdminId = cleanAdminIdStrict(getCleanEnv('ADMIN_ID'));
  const envPassword = normalizePasswordInput(getCleanEnv('ADMIN_PASSWORD'));
  return {
    phoneNormalized: envPhone || DEFAULT_SINGLE_ADMIN_PHONE,
    adminId: envAdminId || DEFAULT_SINGLE_ADMIN_ID,
    envPassword: envPassword || null,
  };
}

function verifySingleAdminPassword(candidateRaw: string): boolean {
  const cleanPass = normalizePasswordInput(candidateRaw);
  if (!cleanPass) return false;
  const authCfg = getSingleAuthorizedAdmin();
  if (authCfg.envPassword) {
    return timingSafeStringEqual(cleanPass, authCfg.envPassword);
  }
  const digest = crypto
    .createHash('sha256')
    .update(`${DEFAULT_SINGLE_ADMIN_PASS_SALT}:${cleanPass}`)
    .digest('hex');
  return timingSafeHexEqual(digest, DEFAULT_SINGLE_ADMIN_PASS_DIGEST);
}

function verifySingleAdminAllThreeFields(params: {
  phone: string;
  adminId: string;
  password: string;
}): { ok: boolean; adminId: string; phoneNormalized: string } {
  const authCfg = getSingleAuthorizedAdmin();
  const cleanPhone = normalizePhoneDigits(params.phone);
  const cleanId = cleanAdminIdStrict(params.adminId);
  const phoneOk = Boolean(cleanPhone) && phonesMatch(cleanPhone, authCfg.phoneNormalized);
  const idOk = Boolean(cleanId) && timingSafeStringEqual(cleanId, authCfg.adminId);
  const passOk = verifySingleAdminPassword(params.password);
  return {
    ok: phoneOk && idOk && passOk,
    adminId: authCfg.adminId,
    phoneNormalized: authCfg.phoneNormalized,
  };
}

function getEnvAdminCredentials(): {
  phoneNormalized: string;
  adminId: string;
  password: string;
} | null {
  const phone = normalizePhoneDigits(getCleanEnv('ADMIN_PHONE'));
  const adminId = cleanAdminIdStrict(getCleanEnv('ADMIN_ID'));
  const password = getCleanEnv('ADMIN_PASSWORD');
  if (!phone || !adminId || !password) return null;
  return { phoneNormalized: phone, adminId, password };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

interface AdminSessionPayload {
  accountId: string;
  adminId: string;
  phoneNormalized: string;
  displayName?: string;
  role: AdminAccountRole;
  storeId?: string;
  storeName?: string;
  shopType?: 'general' | 'game_topup';
  authMethod?: 'password' | 'google_owner';
  iat: number;
  exp: number;
}

function toPublicManagedAdmin(rec: ManagedAdminRecord) {
  return {
    id: rec.id,
    adminId: rec.adminId,
    phone: rec.phoneNormalized,
    displayName: rec.displayName,
    role: rec.role,
    storeId: rec.storeId,
    storeName: rec.storeName,
    shopCode: rec.role === 'shop_owner' ? rec.shopCode || rec.adminId : undefined,
    shopType: rec.role === 'shop_owner' ? rec.shopType || resolveStoreTypeFromShared(rec.storeId) : undefined,
    shopApplicationId: rec.role === 'shop_owner' ? rec.shopApplicationId : undefined,
    productCategoryText: rec.role === 'shop_owner' ? rec.productCategoryText : undefined,
    logoUrl: rec.role === 'shop_owner' ? rec.logoUrl : undefined,
    bannerUrl: rec.role === 'shop_owner' ? rec.bannerUrl : undefined,
    province: rec.role === 'shop_owner' ? rec.province : undefined,
    district: rec.role === 'shop_owner' ? rec.district : undefined,
    village: rec.role === 'shop_owner' ? rec.village : undefined,
    email: rec.role === 'shop_owner' ? rec.email : undefined,
    docType: rec.role === 'shop_owner' ? rec.docType : undefined,
    docNumber: rec.role === 'shop_owner' ? rec.docNumber : undefined,
    docFrontImageUrl: rec.role === 'shop_owner' ? rec.docFrontImageUrl : undefined,
    docBackImageUrl: rec.role === 'shop_owner' ? rec.docBackImageUrl : undefined,
    docSelfieImageUrl: rec.role === 'shop_owner' ? rec.docSelfieImageUrl : undefined,
    ownerFaceImageUrl: rec.role === 'shop_owner' ? rec.ownerFaceImageUrl : undefined,
    bankId: rec.role === 'shop_owner' ? rec.bankId : undefined,
    bankName: rec.role === 'shop_owner' ? rec.bankName : undefined,
    bankAccountName: rec.role === 'shop_owner' ? rec.bankAccountName : undefined,
    bankAccountNumber: rec.role === 'shop_owner' ? rec.bankAccountNumber : undefined,
    status: rec.status,
    isSuperAdmin: false,
    approvedBy: rec.approvedBy,
    approvedAt: rec.approvedAt,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function resolveStoreNameFromShared(storeId?: string): string | undefined {
  if (!storeId) return undefined;
  const stores = Array.isArray(persistentDb.shared.stores)
    ? (persistentDb.shared.stores as Array<{ id?: unknown; name?: unknown }>)
    : [];
  const found = stores.find((s) => s && s.id === storeId);
  return typeof found?.name === 'string' && found.name.trim() ? found.name.trim() : undefined;
}

function resolveStoreTypeFromShared(storeId?: string): 'general' | 'game_topup' {
  if (!storeId) return 'general';
  const stores = Array.isArray(persistentDb.shared.stores)
    ? (persistentDb.shared.stores as Array<{ id?: unknown; shopType?: unknown }>)
    : [];
  const found = stores.find((s) => s && s.id === storeId);
  return found?.shopType === 'game_topup' ? 'game_topup' : 'general';
}

function orderMatchesStore(order: Record<string, unknown>, storeId: string): boolean {
  if (!storeId) return false;
  const items = Array.isArray(order.items) ? order.items : [];
  const sharedProducts = Array.isArray(persistentDb.shared.products)
    ? (persistentDb.shared.products as Array<{ id?: unknown; storeId?: unknown }>)
    : [];
  const storeProductIds = new Set<string>(
    sharedProducts
      .filter((p) => p && p.storeId === storeId && typeof p.id === 'string')
      .map((p) => String(p.id))
  );
  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as { product?: { id?: unknown; storeId?: unknown }; storeId?: unknown };
    if (item.storeId === storeId) return true;
    if (item.product && item.product.storeId === storeId) return true;
    if (item.product && typeof item.product.id === 'string' && storeProductIds.has(item.product.id)) {
      return true;
    }
  }
  return false;
}

function signAdminToken(payload: AdminSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function hashApprovalToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(`admin-approve:${rawToken.trim()}`)
    .digest('hex');
}

function pruneExpiredAdminApprovals(): void {
  const now = Date.now();
  const entries = Object.entries(persistentDb.pendingAdminApprovals);
  for (const [key, item] of entries) {
    if (!item || (item.status === 'pending' && now > item.expiresAt + 60 * 60 * 1000)) {
      delete persistentDb.pendingAdminApprovals[key];
    } else if (item.status !== 'pending' && item.resolvedAt && now > item.resolvedAt + 24 * 60 * 60 * 1000) {
      delete persistentDb.pendingAdminApprovals[key];
    }
  }
  const remaining = Object.values(persistentDb.pendingAdminApprovals).sort(
    (a, b) => b.createdAt - a.createdAt
  );
  if (remaining.length > 30) {
    for (const old of remaining.slice(30)) {
      delete persistentDb.pendingAdminApprovals[old.requestId];
    }
  }
}

function upsertApprovedAdminRecord(record: ClaimedAdminRecord): void {
  const targetIdNorm = normalizeAdminId(record.adminId);
  const filtered = persistentDb.approvedAdmins.filter(
    (existing) =>
      normalizeAdminId(existing.adminId) !== targetIdNorm &&
      !phonesMatch(existing.phoneNormalized, record.phoneNormalized)
  );
  persistentDb.approvedAdmins = [record, ...filtered].slice(0, 20);
  claimedAdminRecord = record;
  persistentDb.claimedAdmin = record;
}

function getAllActiveClaimedAdmins(): ClaimedAdminRecord[] {
  const list: ClaimedAdminRecord[] = [];
  const seen = new Set<string>();
  const pushUnique = (rec: ClaimedAdminRecord | null | undefined) => {
    if (!rec) return;
    const key = `${normalizeAdminId(rec.adminId)}:${rec.phoneNormalized}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push(rec);
  };
  for (const rec of persistentDb.approvedAdmins) {
    pushUnique(rec);
  }
  const envCreds = getEnvAdminCredentials();
  if (claimedAdminRecord?.updatedByOwnerAt || !envCreds) {
    pushUnique(claimedAdminRecord);
  }
  return list;
}

function buildPublicAppOrigin(req: express.Request): string {
  const envUrl = getCleanEnv('APP_URL');
  const originHeader =
    typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = forwardedHost || String(req.headers.host || '').trim();
  if (host) {
    const proto = isSecureRequest(req) ? 'https' : 'http';
    return `${proto}://${host}`;
  }
  return envUrl ? envUrl.replace(/\/+$/, '') : 'http://localhost:3000';
}

function checkApprovalRequestRateLimit(ip: string): number {
  const now = Date.now();
  const entry = adminApprovalRateLimits.get(ip);
  if (!entry || now >= entry.resetAt) {
    adminApprovalRateLimits.set(ip, {
      count: 1,
      resetAt: now + ADMIN_LOCKOUT_WINDOW_MS,
    });
    return 0;
  }
  if (entry.count >= ADMIN_APPROVAL_MAX_REQUESTS) {
    return Math.ceil((entry.resetAt - now) / 1000);
  }
  entry.count += 1;
  return 0;
}

function verifyAdminToken(token: string | undefined): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(body)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;
    if (
      typeof parsed.adminId !== 'string' ||
      typeof parsed.phoneNormalized !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number' ||
      Date.now() >= parsed.exp ||
      parsed.exp - parsed.iat > ADMIN_SESSION_TTL_MS + 60_000
    ) {
      return null;
    }

    const authorized = getSingleAuthorizedAdmin();
    // 1) Super Admin token
    if (
      parsed.authMethod === 'password' &&
      (!parsed.accountId || parsed.accountId === 'super_admin') &&
      timingSafeStringEqual(cleanAdminIdStrict(parsed.adminId), authorized.adminId) &&
      phonesMatch(parsed.phoneNormalized, authorized.phoneNormalized)
    ) {
      return {
        accountId: 'super_admin',
        adminId: authorized.adminId,
        phoneNormalized: authorized.phoneNormalized,
        displayName:
          typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : 'Super Admin',
        role: 'super_admin',
        authMethod: 'password',
        iat: parsed.iat,
        exp: parsed.exp,
      };
    }

    // 2) Approved managed Admin or Shop Owner token
    if (typeof parsed.accountId === 'string' && parsed.accountId) {
      const managed = persistentDb.managedAdmins[parsed.accountId];
      if (managed) {
        if (managed.status !== 'active') {
          return null;
        }
        return {
          accountId: managed.id,
          adminId: managed.adminId,
          phoneNormalized: managed.phoneNormalized,
          displayName: managed.displayName,
          role: managed.role,
          storeId: managed.role === 'shop_owner' ? managed.storeId : undefined,
          storeName:
            managed.role === 'shop_owner'
              ? resolveStoreNameFromShared(managed.storeId) || managed.storeName
              : undefined,
          shopType:
            managed.role === 'shop_owner'
              ? managed.shopType || resolveStoreTypeFromShared(managed.storeId)
              : undefined,
          authMethod: 'password',
          iat: parsed.iat,
          exp: parsed.exp,
        };
      }

      // Stateless HMAC-signed Store Owner token (e.g. Store Owner email magic-link or cold serverless container)
      if (
        parsed.role === 'shop_owner' &&
        typeof parsed.storeId === 'string' &&
        parsed.storeId.trim()
      ) {
        const cleanStoreId = parsed.storeId.trim();
        const storeManaged = Object.values(persistentDb.managedAdmins).find(
          (m) => m.role === 'shop_owner' && m.storeId === cleanStoreId
        );
        if (storeManaged && storeManaged.status !== 'active') {
          return null;
        }
        return {
          accountId: storeManaged?.id || parsed.accountId,
          adminId: storeManaged?.adminId || parsed.adminId,
          phoneNormalized: storeManaged?.phoneNormalized || parsed.phoneNormalized,
          displayName:
            storeManaged?.displayName ||
            (typeof parsed.displayName === 'string' && parsed.displayName.trim()
              ? parsed.displayName.trim()
              : 'ເຈົ້າຂອງຮ້ານ'),
          role: 'shop_owner',
          storeId: cleanStoreId,
          storeName:
            resolveStoreNameFromShared(cleanStoreId) ||
            storeManaged?.storeName ||
            (typeof parsed.storeName === 'string' ? parsed.storeName : undefined),
          shopType:
            storeManaged?.shopType ||
            resolveStoreTypeFromShared(cleanStoreId) ||
            (parsed.shopType === 'game_topup' ? 'game_topup' : 'general'),
          authMethod: 'password',
          iat: parsed.iat,
          exp: parsed.exp,
        };
      }
      return null;
    }

    return null;
  } catch {
    return null;
  }
}

function extractAdminTokenFromReq(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[ADMIN_COOKIE_NAME];
}

function normalizeHostname(raw: string): string {
  const first = raw.split(',')[0].trim().toLowerCase();
  if (!first) return '';
  try {
    if (first.includes('://')) {
      return new URL(first).hostname.toLowerCase();
    }
    return new URL(`https://${first}`).hostname.toLowerCase();
  } catch {
    return first.replace(/:\d+$/, '');
  }
}

function isTrustedDynamicHost(host: string): boolean {
  if (!host) return false;
  return (
    host === 'minishoplaos.net' ||
    host.endsWith('.minishoplaos.net') ||
    host.endsWith('.vercel.app') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  );
}

function isAllowedWebPushEndpoint(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    const exactHosts = new Set([
      'fcm.googleapis.com',
      'android.googleapis.com',
      'updates.push.services.mozilla.com',
      'push.services.mozilla.com',
    ]);
    if (exactHosts.has(host)) return true;
    const allowedSuffixes = [
      '.push.services.mozilla.com',
      '.push.apple.com',
      '.notify.windows.com',
      '.wns.windows.com',
      '.webpush.microsoft.com',
      '.push.samsungosp.com',
      '.push.opera.com',
    ];
    return allowedSuffixes.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function getAllowedHostnames(req: express.Request): Set<string> {
  const allowed = new Set<string>();
  const addHost = (val: unknown, requireTrusted = false) => {
    if (typeof val !== 'string' || !val.trim()) return;
    for (const part of val.split(',')) {
      const h = normalizeHostname(part);
      if (h && (!requireTrusted || isTrustedDynamicHost(h))) {
        allowed.add(h);
      }
    }
  };
  addHost(req.headers['x-forwarded-host'], true);
  addHost(req.headers.host);
  addHost(process.env.APP_URL);
  addHost(process.env.ADMIN_APP_URL);
  addHost(process.env.SHOP_APP_URL);
  addHost(process.env.RIDER_APP_URL);
  addHost(process.env.VERCEL_URL);
  addHost(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  addHost('minishoplaos.net');
  addHost('www.minishoplaos.net');
  addHost('admin.minishoplaos.net');
  addHost('shop.minishoplaos.net');
  addHost('rider.minishoplaos.net');
  return allowed;
}

function verifyMutationOrigin(req: express.Request): boolean {
  if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
    return false;
  }
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) return true;
  const allowed = getAllowedHostnames(req);
  if (origin === 'null') {
    const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
    if (!referer) return false;
    const refHost = normalizeHostname(referer);
    return Boolean(refHost) && allowed.has(refHost);
  }
  const originHost = normalizeHostname(origin);
  if (originHost && allowed.has(originHost)) {
    return true;
  }
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  if (referer) {
    const refHost = normalizeHostname(referer);
    if (refHost && originHost && refHost === originHost && allowed.has(refHost)) {
      return true;
    }
  }
  return false;
}

function isSecureRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (proto === 'https') return true;
  const origin = String(req.headers.origin || '').trim().toLowerCase();
  return origin.startsWith('https://');
}

function buildAdminCookieHeader(
  value: string,
  maxAgeSeconds: number,
  secure = true
): string {
  const attrs = secure
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  return `${ADMIN_COOKIE_NAME}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; ${attrs}`;
}

function buildRiderCookieHeader(
  value: string,
  maxAgeSeconds: number,
  secure = true
): string {
  const attrs = secure
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  return `${RIDER_COOKIE_NAME}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; ${attrs}`;
}

function isRiderIpLockedOut(ip: string): number {
  const entry = riderFailedAttempts.get(ip);
  if (!entry) return 0;
  const now = Date.now();
  if (now >= entry.resetAt) {
    riderFailedAttempts.delete(ip);
    return 0;
  }
  if (entry.count >= RIDER_MAX_FAILED_ATTEMPTS) {
    return Math.ceil((entry.resetAt - now) / 1000);
  }
  return 0;
}

function recordFailedRiderAttempt(ip: string): void {
  const now = Date.now();
  const entry = riderFailedAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    riderFailedAttempts.set(ip, { count: 1, resetAt: now + RIDER_LOCKOUT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function normalizeRiderVehicleType(raw: unknown): StoredRiderVehicleType {
  if (raw === 'car' || raw === 'van' || raw === 'tuk_tuk') return raw;
  return 'motorcycle';
}

function getEnvBootstrapRiderAccount(): {
  accountId: string;
  riderId: string;
  phoneNormalized: string;
  password: string;
  displayName: string;
  vehicleType: StoredRiderVehicleType;
  plateNumber?: string;
  serviceProvince?: string;
} | null {
  const phoneRaw = getCleanEnv('RIDER_PHONE');
  const riderIdRaw = getCleanEnv('RIDER_ID');
  const passwordRaw = getCleanEnv('RIDER_PASSWORD');
  if (!phoneRaw || !riderIdRaw || !passwordRaw) return null;
  const phoneNormalized = normalizePhoneDigits(phoneRaw);
  const riderId = cleanAdminIdStrict(riderIdRaw);
  const password = normalizePasswordInput(passwordRaw);
  if (!phoneNormalized || !riderId || !password) return null;
  return {
    accountId: 'env_bootstrap_rider',
    riderId,
    phoneNormalized,
    password,
    displayName: getCleanEnv('RIDER_NAME') || 'Mini Shop Rider',
    vehicleType: normalizeRiderVehicleType(getCleanEnv('RIDER_VEHICLE')),
    plateNumber: getCleanEnv('RIDER_PLATE') || undefined,
    serviceProvince: getCleanEnv('RIDER_PROVINCE') || undefined,
  };
}

function toPublicRiderAccount(rec: StoredRiderAccountRecord) {
  return {
    id: rec.id,
    firebaseUid: rec.firebaseUid,
    riderId: rec.riderId,
    phone: rec.phoneNormalized,
    displayName: rec.displayName,
    vehicleType: rec.vehicleType,
    plateNumber: rec.plateNumber,
    serviceProvince: rec.serviceProvince,
    docType: rec.docType,
    docNumber: rec.docNumber,
    docFrontImageUrl: rec.docFrontImageUrl,
    riderFaceImageUrl: rec.riderFaceImageUrl,
    vehiclePhotoUrl: rec.vehiclePhotoUrl,
    isOnline: rec.isOnline,
    status: rec.status,
    approvedBy: rec.approvedBy,
    approvedAt: rec.approvedAt,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function signRiderToken(payload: RiderSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(`rider:${body}`)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyRiderToken(token: string | undefined): RiderSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(`rider:${body}`)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as Partial<RiderSessionPayload>;
    if (
      typeof parsed.accountId !== 'string' ||
      !parsed.accountId.trim() ||
      typeof parsed.riderId !== 'string' ||
      !parsed.riderId.trim() ||
      typeof parsed.phoneNormalized !== 'string' ||
      !parsed.phoneNormalized.trim() ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number' ||
      Date.now() >= parsed.exp ||
      parsed.exp - parsed.iat > RIDER_SESSION_TTL_MS + 60_000
    ) {
      return null;
    }

    const ridersMap = persistentDb.riders || {};
    const stored = ridersMap[parsed.accountId];
    if (stored) {
      if (stored.status !== 'active') return null;
      return {
        accountId: stored.id,
        riderId: stored.riderId,
        phoneNormalized: stored.phoneNormalized,
        displayName: stored.displayName,
        vehicleType: stored.vehicleType,
        plateNumber: stored.plateNumber,
        serviceProvince: stored.serviceProvince,
        isOnline: stored.isOnline,
        iat: parsed.iat,
        exp: parsed.exp,
      };
    }

    // Cold-start resilient stateless HMAC Rider token (e.g. serverless container recycle or env bootstrap rider)
    return {
      accountId: parsed.accountId,
      riderId: parsed.riderId,
      phoneNormalized: parsed.phoneNormalized,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : 'Mini Shop Rider',
      vehicleType: normalizeRiderVehicleType(parsed.vehicleType),
      plateNumber:
        typeof parsed.plateNumber === 'string' && parsed.plateNumber.trim()
          ? parsed.plateNumber.trim()
          : undefined,
      serviceProvince:
        typeof parsed.serviceProvince === 'string' && parsed.serviceProvince.trim()
          ? parsed.serviceProvince.trim()
          : undefined,
      isOnline: parsed.isOnline !== false,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function extractRiderTokenFromReq(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[RIDER_COOKIE_NAME];
}

function sanitizeOrderForRider(rawOrder: Record<string, unknown>): Record<string, unknown> {
  const cloned: Record<string, unknown> = { ...rawOrder };
  delete cloned.totalCost;
  delete cloned.netProfit;
  delete cloned.paymentAccountUsed;
  delete cloned.paymentSlipUrl;
  delete cloned.paymentSlipNote;
  if (Array.isArray(cloned.items)) {
    cloned.items = (cloned.items as Array<Record<string, unknown>>).map((item) => {
      if (!item || typeof item !== 'object') return item;
      const safeItem = { ...item };
      delete safeItem.unitCost;
      return safeItem;
    });
  }
  return cloned;
}

interface CustomerSessionPayload {
  customerId: string;
  phoneNormalized: string;
  iat: number;
  exp: number;
}

function signCustomerToken(payload: CustomerSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(`cust:${body}`)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyCustomerTokenSignature(
  token: string | undefined
): CustomerSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(`cust:${body}`)
    .digest('base64url');

  if (!timingSafeStringEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as Partial<CustomerSessionPayload>;
    if (
      typeof parsed.customerId !== 'string' ||
      typeof parsed.phoneNormalized !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() >= parsed.exp
    ) {
      return null;
    }
    return {
      customerId: parsed.customerId,
      phoneNormalized: parsed.phoneNormalized,
      iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function verifyCustomerToken(
  token: string | undefined
): CustomerSessionPayload | null {
  const verified = verifyCustomerTokenSignature(token);
  if (!verified) return null;
  const record = persistentDb.customers[verified.customerId];
  if (!record) return null;
  return {
    customerId: verified.customerId,
    phoneNormalized: record.phoneNormalized,
    iat: verified.iat,
    exp: verified.exp,
  };
}

function extractCustomerTokenFromReq(req: express.Request): string | undefined {
  const headerToken = req.headers['x-customer-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[CUSTOMER_COOKIE_NAME];
}

function buildCustomerCookieHeader(
  value: string,
  maxAgeSeconds: number,
  secure = true
): string {
  const attrs = secure
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  return `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; ${attrs}`;
}

function isPrimaryOwnerCustomerRecord(
  record?: {
    customerId?: string | null;
    phoneNormalized?: string | null;
    phone?: string | null;
  } | null
): boolean {
  if (!record) return false;
  const cid = String(record.customerId || '').trim();
  if (cid === DEFAULT_SINGLE_ADMIN_ID || cid === 'super_admin') return true;
  return phonesMatch(
    String(record.phoneNormalized || record.phone || ''),
    DEFAULT_SINGLE_ADMIN_PHONE
  );
}

function isGhostBootstrappedGoogleCustomerRecord(
  record?: Partial<StoredCustomerRecord> | null
): boolean {
  if (!record || isPrimaryOwnerCustomerRecord(record)) return false;
  const cid = String(record.customerId || '').trim();
  if (cid === 'CUS-9463293') return true;
  const phoneNorm = normalizePhoneDigits(
    String(record.phoneNormalized || record.phone || '')
  );
  const nameLower = String(record.fullName || '').trim().toLowerCase();
  return (
    phoneNorm === '0200000000' &&
    (nameLower.includes('phonethip') || nameLower === 'admin')
  );
}

function purgeGhostGoogleAdminCustomers(): boolean {
  if (!persistentDb.customers) return false;
  let removed = false;
  for (const [cid, rec] of Object.entries(persistentDb.customers)) {
    if (cid === 'CUS-9463293' || isGhostBootstrappedGoogleCustomerRecord(rec)) {
      delete persistentDb.customers[cid];
      removed = true;
    }
  }
  return removed;
}

function isProtectedAdminAccount(
  id: string,
  record?: Partial<ManagedAdminRecord> | null
): boolean {
  const cleanId = String(id || '').trim();
  if (cleanId === 'super_admin' || cleanId === DEFAULT_SINGLE_ADMIN_ID) {
    return true;
  }
  if (!record) return false;
  if (record.role === 'shop_owner') return false;
  if (String(record.adminId || '').trim() === DEFAULT_SINGLE_ADMIN_ID) return true;
  return phonesMatch(
    String(record.phoneNormalized || record.phone || ''),
    DEFAULT_SINGLE_ADMIN_PHONE
  );
}

function toPublicCustomerProfile(record: StoredCustomerRecord) {
  return {
    customerId: isPrimaryOwnerCustomerRecord(record)
      ? DEFAULT_SINGLE_ADMIN_ID
      : record.customerId,
    fullName: record.fullName,
    phone: record.phone,
    password: '',
    avatarUrl: record.avatarUrl,
    avatarFrameColor: record.avatarFrameColor,
    otpVerified: record.otpVerified,
    termsAccepted: record.termsAccepted,
    termsAcceptedAt: record.termsAcceptedAt,
    registeredAt: record.registeredAt,
    addresses: Array.isArray(record.addresses) ? record.addresses.slice(0, 3) : [],
    bankAccounts: Array.isArray(record.bankAccounts)
      ? record.bankAccounts.slice(0, 1)
      : [],
    storeCreditBalance:
      typeof record.storeCreditBalance === 'number' ? record.storeCreditBalance : 0,
    storeCreditHistory: Array.isArray(record.storeCreditHistory)
      ? record.storeCreditHistory.slice(0, 100)
      : [],
    savedVoucherCodes: Array.isArray(record.savedVoucherCodes)
      ? record.savedVoucherCodes.slice(0, 50)
      : [],
    usedVoucherCodes: Array.isArray(record.usedVoucherCodes)
      ? record.usedVoucherCodes.slice(0, 100)
      : [],
    kyc: record.kyc || undefined,
    blocked: Boolean(record.blocked),
    blockedAt: record.blockedAt,
    lastActiveAt: record.lastActiveAt,
    lastDevice: record.lastDevice,
    isOnline: Boolean(record.lastActiveAt && Date.now() - record.lastActiveAt < 90_000),
  };
}

function detectDeviceFromUserAgent(uaRaw: unknown): string {
  const ua = typeof uaRaw === 'string' ? uaRaw : '';
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/android/i.test(ua)) return 'Android';
  if (/macintosh|mac os x/i.test(ua)) return 'Mac (PC)';
  if (/windows/i.test(ua)) return 'Windows (PC)';
  if (/linux/i.test(ua)) return 'Linux (PC)';
  return 'PC';
}

function sanitizeShortString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i;

function sanitizeSafeMediaUrl(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (SAFE_RASTER_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

const SAFE_DATA_PDF_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=\s]+$/i;

function sanitizeSafeShippingBillUrl(value: unknown, maxLen: number): string | undefined {
  const media = sanitizeSafeMediaUrl(value, maxLen);
  if (media) return media;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  if (SAFE_DATA_PDF_RE.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function sanitizeLanguage(value: unknown): 'lo' | 'th' | 'en' | 'zh' {
  return value === 'th' || value === 'en' || value === 'zh' || value === 'lo'
    ? value
    : 'lo';
}

function isCustomerIdTaken(candidate: string): boolean {
  if (!candidate) return true;
  if (persistentDb.customers[candidate]) return true;
  const candidateNorm = normalizeAdminId(candidate);
  const envCreds = getEnvAdminCredentials();
  if (envCreds && normalizeAdminId(envCreds.adminId) === candidateNorm) {
    return true;
  }
  if (
    claimedAdminRecord &&
    normalizeAdminId(claimedAdminRecord.adminId) === candidateNorm
  ) {
    return true;
  }
  for (const order of Object.values(persistentDb.orders)) {
    if (order && typeof order.customerId === 'string' && order.customerId === candidate) {
      return true;
    }
  }
  return false;
}

const BLOCKED_ACCOUNT_ERROR_LAO =
  'ບັນຊີຂອງທ່ານຖືກບລັອກຊົ່ວຄາວ ບໍ່ສາມາດເຂົ້າສູ່ລະບົບໄດ້. ກະລຸນາຕິດຕໍ່ຫາຜູ້ພັດທະນາ ຫຼື ແອັດມິນ ເພື່ອຂໍປົດບລັອກບັນຊີຂອງທ່ານ. ຂໍຂອບໃຈ.';

function generateServerCustomerId(): string {
  for (let i = 0; i < 120; i += 1) {
    const rand7 = String(crypto.randomInt(1000000, 10000000));
    const candidate = `CUS-${rand7}`;
    if (!isCustomerIdTaken(candidate)) return candidate;
  }
  const fallback7 = String(Date.now()).slice(-7).padStart(7, '9');
  return `CUS-${fallback7}`;
}

function findCustomerByNormalizedPhone(
  phoneNormalized: string
): StoredCustomerRecord | null {
  for (const record of Object.values(persistentDb.customers)) {
    if (phonesMatch(record.phoneNormalized, phoneNormalized)) {
      return record;
    }
  }
  return null;
}

function findCustomerRecordByIdOrOwner(
  customerId: string
): StoredCustomerRecord | null {
  const clean = String(customerId || '').trim();
  if (!clean) return null;
  if (persistentDb.customers[clean]) return persistentDb.customers[clean];
  if (clean === DEFAULT_SINGLE_ADMIN_ID || clean === 'super_admin') {
    return findCustomerByNormalizedPhone(normalizePhoneDigits(DEFAULT_SINGLE_ADMIN_PHONE));
  }
  return null;
}

function isPhoneBlocked(phoneNormalized: string): boolean {
  if (!phoneNormalized) return false;
  if (phonesMatch(phoneNormalized, DEFAULT_SINGLE_ADMIN_PHONE)) return false;
  for (const entry of Object.values(persistentDb.blockedPhones || {})) {
    if (entry && phonesMatch(entry.phoneNormalized, phoneNormalized)) {
      return true;
    }
  }
  const existing = findCustomerByNormalizedPhone(phoneNormalized);
  if (existing && isPrimaryOwnerCustomerRecord(existing)) return false;
  return Boolean(existing?.blocked);
}

function getCustomerOrdersSorted(customerId: string): Record<string, unknown>[] {
  const isOwner = customerId === DEFAULT_SINGLE_ADMIN_ID;
  const ownerNorm = normalizePhoneDigits(DEFAULT_SINGLE_ADMIN_PHONE);
  return Object.values(persistentDb.orders)
    .filter((o) => {
      if (!o) return false;
      if (o.customerId === customerId) return true;
      if (isOwner) {
        const orderPhone = normalizePhoneDigits(String(o.phone || o.customerPhone || ''));
        if (orderPhone && phonesMatch(orderPhone, ownerNorm)) return true;
      }
      return false;
    })
    .sort((a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0));
}

function isCustomerIpLockedOut(ip: string): number {
  const entry = customerFailedAttempts.get(ip);
  if (!entry) return 0;
  if (Date.now() >= entry.resetAt) {
    customerFailedAttempts.delete(ip);
    return 0;
  }
  if (entry.count >= CUSTOMER_MAX_FAILED_ATTEMPTS) {
    return Math.ceil((entry.resetAt - Date.now()) / 1000);
  }
  return 0;
}

function recordFailedCustomerAttempt(ip: string): void {
  const now = Date.now();
  const entry = customerFailedAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    customerFailedAttempts.set(ip, {
      count: 1,
      resetAt: now + CUSTOMER_LOCKOUT_WINDOW_MS,
    });
  } else {
    entry.count += 1;
  }
}

function getClientIp(req: express.Request): string {
  return (
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
}

function isIpLockedOut(ip: string): number {
  const entry = adminFailedAttempts.get(ip);
  if (!entry) return 0;
  if (Date.now() >= entry.resetAt) {
    adminFailedAttempts.delete(ip);
    return 0;
  }
  if (entry.count >= ADMIN_MAX_FAILED_ATTEMPTS) {
    return Math.ceil((entry.resetAt - Date.now()) / 1000);
  }
  return 0;
}

function recordFailedAdminAttempt(ip: string): void {
  const now = Date.now();
  const entry = adminFailedAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    adminFailedAttempts.set(ip, {
      count: 1,
      resetAt: now + ADMIN_LOCKOUT_WINDOW_MS,
    });
  } else {
    entry.count += 1;
  }
}

interface CatalogProductInput {
  id: string;
  name: string;
  nameEn: string;
  categoryLabel: string;
  description: string;
  specs: string;
  price: number;
}

interface ScanMatch {
  productId: string;
  similarityScore: number;
  reasonLao: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('ບໍ່ພົບ GEMINI_API_KEY ໃນການຕັ້ງຄ່າເຊີບເວີ');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeObjectKey(key: string): boolean {
  return Boolean(key) && !FORBIDDEN_OBJECT_KEYS.has(key);
}

function stripDangerousKeys<T>(input: T, depth = 0): T {
  if (depth > 12 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
    clean[key] = stripDangerousKeys(val, depth + 1);
  }
  return clean as T;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(options: {
  keyPrefix: string;
  windowMs: number;
  max: number;
  errorMessage: string;
  skip?: (req: express.Request) => boolean;
}): express.RequestHandler {
  const store = new Map<string, RateLimitBucket>();
  return (req, res, next) => {
    if (req.method === 'OPTIONS' || options.skip?.(req)) {
      next();
      return;
    }
    const now = Date.now();
    if (store.size > 4000) {
      for (const [k, v] of store.entries()) {
        if (now >= v.resetAt) store.delete(k);
      }
    }
    const bucketKey = `${options.keyPrefix}:${getClientIp(req)}`;
    let bucket = store.get(bucketKey);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      store.set(bucketKey, bucket);
    }
    bucket.count += 1;
    const remaining = Math.max(0, options.max - bucket.count);
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > options.max) {
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.errorMessage,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }
    next();
  };
}

interface SharedViewerContext {
  viewerType: 'public' | 'customer' | 'shop_owner' | 'admin';
  customerId?: string;
  storeId?: string;
}

function sanitizeVouchersForViewer(
  rawVouchers: unknown,
  viewer: SharedViewerContext
): unknown[] {
  if (!Array.isArray(rawVouchers)) return [];
  if (viewer.viewerType === 'admin') {
    return rawVouchers;
  }
  return rawVouchers.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const voucher = item as Record<string, unknown>;
    const claimedBy = Array.isArray(voucher.claimedBy)
      ? (voucher.claimedBy as Array<Record<string, unknown>>).filter(
          (entry) =>
            viewer.viewerType === 'customer' &&
            Boolean(viewer.customerId) &&
            entry?.customerId === viewer.customerId
        )
      : [];
    const usedBy = Array.isArray(voucher.usedBy)
      ? (voucher.usedBy as Array<Record<string, unknown>>).filter(
          (entry) =>
            viewer.viewerType === 'customer' &&
            Boolean(viewer.customerId) &&
            entry?.customerId === viewer.customerId
        )
      : [];
    return {
      ...voucher,
      claimedBy,
      usedBy,
    };
  });
}

const REMOVED_SAMPLE_GAME_STORE_IDS_SERVER = new Set([
  'store_game_vip_01',
  'store_game_pro_02',
  'store_game_hub_03',
]);

function isRemovedSampleGameStoreServer(storeId: unknown): boolean {
  const clean = typeof storeId === 'string' ? storeId.trim() : '';
  return Boolean(clean && REMOVED_SAMPLE_GAME_STORE_IDS_SERVER.has(clean));
}

function isRemovedSampleGameItemServer(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (isRemovedSampleGameStoreServer(obj.storeId)) return true;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  return (
    id.startsWith('store_game_vip_01-') ||
    id.startsWith('store_game_pro_02-') ||
    id.startsWith('store_game_hub_03-') ||
    id.startsWith('game_vip_') ||
    id.startsWith('game_pro_') ||
    id.startsWith('game_hub_')
  );
}

function filterOutRemovedSampleGameStores(stores?: unknown[]): unknown[] {
  if (!Array.isArray(stores)) return [];
  return stores.filter(
    (s) =>
      s &&
      typeof s === 'object' &&
      !isRemovedSampleGameStoreServer((s as Record<string, unknown>).id)
  );
}

function filterOutRemovedSampleGameItems(items?: unknown[]): unknown[] {
  if (!Array.isArray(items)) return [];
  return items.filter((g) => !isRemovedSampleGameItemServer(g));
}

function sanitizeSharedForViewer(
  shared: SharedStorefrontDb,
  viewer: SharedViewerContext
): SharedStorefrontDb {
  const deletedStoreIdSet = new Set(
    Array.isArray(shared.deletedStoreIds)
      ? shared.deletedStoreIds.map((id) => String(id || '').trim()).filter(Boolean)
      : []
  );
  const cleanStores = filterOutRemovedSampleGameStores(shared.stores).filter((s) => {
    const sid = s && typeof s === 'object' ? String((s as Record<string, unknown>).id || '').trim() : '';
    return !sid || !deletedStoreIdSet.has(sid);
  });
  const cleanGameTopUps = filterOutRemovedSampleGameItems(shared.gameTopUps);

  if (viewer.viewerType === 'admin') {
    return {
      ...shared,
      stores: cleanStores,
      gameTopUps: cleanGameTopUps,
    };
  }

  let scopedChats: Record<string, unknown[]> | undefined = undefined;
  if (shared.chats && typeof shared.chats === 'object') {
    if (viewer.viewerType === 'shop_owner' && viewer.storeId) {
      const ownMessages = shared.chats[viewer.storeId];
      scopedChats = Array.isArray(ownMessages) ? { [viewer.storeId]: ownMessages } : {};
    } else if (viewer.viewerType === 'customer' && viewer.customerId) {
      const filteredChats: Record<string, unknown[]> = {};
      for (const [storeKey, msgs] of Object.entries(shared.chats)) {
        if (!Array.isArray(msgs)) continue;
        const ownMsgs = msgs.filter(
          (m) =>
            m &&
            typeof m === 'object' &&
            (m as Record<string, unknown>).customerId === viewer.customerId
        );
        if (ownMsgs.length > 0) {
          filteredChats[storeKey] = ownMsgs;
        }
      }
      scopedChats = filteredChats;
    } else {
      scopedChats = {};
    }
  }

  return {
    stores: cleanStores,
    products: shared.products || [],
    bankSettings: shared.bankSettings,
    chats: scopedChats,
    vouchers: sanitizeVouchersForViewer(shared.vouchers, viewer),
    gameTopUps: cleanGameTopUps,
    ads: shared.ads || [],
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '25mb' }));

  // Baseline HTTP security headers (camera & geolocation allowed for self: KYC, Rider proof, visual/barcode scan)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), geolocation=(self), microphone=(), payment=()'
    );
    if (isSecureRequest(req)) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
      );
    }
    next();
  });

  // Rate limiters protecting auth, forms, uploads, AI endpoints, and general API traffic
  const globalApiLimiter = createRateLimiter({
    keyPrefix: 'api-global',
    windowMs: 60 * 1000,
    max: 240,
    errorMessage: 'ມີການຮ້ອງຂໍຖີ່ເກີນໄປ ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່',
    skip: (req) => req.path === '/realtime/events' || req.path === '/health',
  });

  const authRateLimiter = createRateLimiter({
    keyPrefix: 'api-auth',
    windowMs: 10 * 60 * 1000,
    max: 15,
    errorMessage: 'ມີການພະຍາຍາມເຂົ້າສູ່ລະບົບ ຫຼື ລົງທະບຽນຖີ່ເກີນໄປ ກະລຸນາລໍຖ້າແລ້ວລອງໃໝ່',
  });

  const mutationFormLimiter = createRateLimiter({
    keyPrefix: 'api-forms',
    windowMs: 5 * 60 * 1000,
    max: 30,
    errorMessage: 'ສົ່ງຂໍ້ມູນຖີ່ເກີນໄປ ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່',
  });

  const chatWriteLimiter = createRateLimiter({
    keyPrefix: 'api-chat',
    windowMs: 60 * 1000,
    max: 45,
    errorMessage: 'ສົ່ງຂໍ້ຄວາມແຊັດຖີ່ເກີນໄປ ກະລຸນາລໍຖ້າສັກຄູ່',
  });

  const aiRateLimiter = createRateLimiter({
    keyPrefix: 'api-ai',
    windowMs: 5 * 60 * 1000,
    max: 12,
    errorMessage: 'ໃຊ້ງານລະບົບ AI ຖີ່ເກີນກຳນົດ ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່',
  });

  // Prevent mobile browsers & cellular proxies from caching dynamic auth/session API responses
  // and handle same-origin CORS / OPTIONS preflight cleanly without wildcard origins
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (origin) {
      const originHost = normalizeHostname(origin);
      const allowedHosts = getAllowedHostnames(req);
      if (originHost && allowedHosts.has(originHost)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, X-Customer-Token, Cache-Control, Pragma'
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (req.body && typeof req.body === 'object') {
      req.body = stripDangerousKeys(req.body);
    }
    next();
  });

  app.use('/api', globalApiLimiter);

  const videoUploadDir = IS_VERCEL_SERVERLESS
    ? path.resolve(DB_DIR, 'uploads', 'videos')
    : path.resolve(process.cwd(), 'data', 'uploads', 'videos');
  try {
    fs.mkdirSync(videoUploadDir, { recursive: true });
  } catch {
    // ignore if already exists
  }
  app.use('/uploads/videos', express.static(videoUploadDir, { maxAge: '7d' }));
  app.get('/api/videos/:fileName', (req, res) => {
    const fileName = sanitizeShortString(req.params.fileName, 120);
    if (!/^vid-\d+-[a-f0-9]+\.(mp4|webm|mov|m4v|ogg)$/.test(fileName)) {
      res.status(400).json({ error: 'ຊື່ໄຟລ໌ວິດີໂອບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const targetPath = path.resolve(videoUploadDir, fileName);
    if (!targetPath.startsWith(videoUploadDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'ບໍ່ພົບໄຟລ໌ວິດີໂອນີ້' });
      return;
    }
    res.sendFile(targetPath);
  });

  // =========================================================================
  // REAL-TIME SSE HUB (ZERO-PII BROADCAST SIGNALS FOR INSTANT UI SYNC)
  // =========================================================================
  const realtimeSseClients = new Set<express.Response>();
  const realtimeSseCountByIp = new Map<string, number>();
  const MAX_SSE_CONNECTIONS_PER_IP = 10;

  function broadcastRealtimeEvent(
    type:
      | 'storefront_updated'
      | 'game_topups_updated'
      | 'ads_updated'
      | 'presence_updated'
      | 'shop_application_created'
      | 'shop_applications_updated'
      | 'customers_updated'
      | 'customer_blocked'
      | 'customer_deleted'
      | 'orders_updated'
      | 'managed_admins_updated'
      | 'riders_updated'
      | 'chat_updated',
    meta?: Record<string, string | number | boolean | undefined>
  ): void {
    if (realtimeSseClients.size === 0) return;
    const payload = JSON.stringify({
      type,
      ts: Date.now(),
      ...(meta || {}),
    });
    const frame = `data: ${payload}\n\n`;
    realtimeSseClients.forEach((clientRes) => {
      try {
        clientRes.write(frame);
      } catch {
        realtimeSseClients.delete(clientRes);
      }
    });
  }

  app.get('/api/realtime/events', (req, res) => {
    if (IS_VERCEL_SERVERLESS) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.write(
        `retry: 60000\ndata: ${JSON.stringify({
          type: 'connected',
          serverless: true,
          ts: Date.now(),
        })}\n\n`
      );
      res.end();
      return;
    }
    const ip = getClientIp(req);
    const activeForIp = realtimeSseCountByIp.get(ip) || 0;
    if (activeForIp >= MAX_SSE_CONNECTIONS_PER_IP) {
      res.status(429).json({ error: 'ການເຊື່ອມຕໍ່ Real-time ເກີນຂີດຈຳກັດ' });
      return;
    }
    realtimeSseCountByIp.set(ip, activeForIp + 1);

    let cleanedUp = false;
    const cleanupSse = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      realtimeSseClients.delete(res);
      const curr = realtimeSseCountByIp.get(ip) || 1;
      if (curr <= 1) {
        realtimeSseCountByIp.delete(ip);
      } else {
        realtimeSseCountByIp.set(ip, curr - 1);
      }
    };

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    realtimeSseClients.add(res);
    try {
      res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
    } catch {
      cleanupSse();
      return;
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        cleanupSse();
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      cleanupSse();
    });
  });

  function isServerSampleStoreId(storeId: unknown): boolean {
    const clean = typeof storeId === 'string' ? storeId.trim() : '';
    if (!clean || clean === 'minishop-official' || REMOVED_SAMPLE_GAME_STORE_IDS_SERVER.has(clean)) {
      return true;
    }
    return /^st-(?:0[1-9]|[12][0-9]|3[0-6])$/i.test(clean);
  }

  function ensureUserStoresFromServerRecords(): void {
    const existingStores = Array.isArray(persistentDb.shared.stores)
      ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
      : [];
    const existingIds = new Set(
      existingStores
        .map((s) => (s && typeof s.id === 'string' ? s.id.trim() : ''))
        .filter(Boolean)
    );

    const metaById = new Map<
      string,
      {
        name?: string;
        logoUrl?: string;
        bannerUrl?: string;
        province?: string;
        shopType?: 'general' | 'game_topup';
        shopCode?: string;
        ownerEmail?: string;
      }
    >();

    const deletedStoreIdSet = new Set(
      Array.isArray(persistentDb.shared.deletedStoreIds)
        ? persistentDb.shared.deletedStoreIds
            .map((id) => String(id || '').trim())
            .filter(Boolean)
        : []
    );

    const touch = (rawId: unknown) => {
      const id = typeof rawId === 'string' ? rawId.trim() : '';
      if (!id || existingIds.has(id) || deletedStoreIdSet.has(id) || isServerSampleStoreId(id)) {
        return null;
      }
      let meta = metaById.get(id);
      if (!meta) {
        meta = {};
        metaById.set(id, meta);
      }
      return meta;
    };

    Object.values(persistentDb.shopApplications || {}).forEach((app) => {
      if (!app || app.status !== 'approved' || !app.approvedStoreId) return;
      const meta = touch(app.approvedStoreId);
      if (!meta) return;
      if (typeof app.storeName === 'string' && app.storeName.trim()) meta.name = app.storeName.trim();
      if (typeof app.logoUrl === 'string' && app.logoUrl) meta.logoUrl = app.logoUrl;
      if (typeof app.bannerUrl === 'string' && app.bannerUrl) meta.bannerUrl = app.bannerUrl;
      if (typeof app.province === 'string' && app.province.trim()) meta.province = app.province.trim();
      if (app.shopType === 'game_topup' || app.shopType === 'general') meta.shopType = app.shopType;
      if (typeof app.approvedShopCode === 'string' && app.approvedShopCode) meta.shopCode = app.approvedShopCode;
      if (typeof app.email === 'string' && app.email) meta.ownerEmail = app.email;
    });

    Object.values(persistentDb.managedAdmins || {}).forEach((acc) => {
      if (!acc || acc.role !== 'shop_owner' || !acc.storeId) return;
      const meta = touch(acc.storeId);
      if (!meta) return;
      if (!meta.name && typeof acc.storeName === 'string' && acc.storeName.trim()) {
        meta.name = acc.storeName.trim();
      }
      if (!meta.shopType && (acc.shopType === 'game_topup' || acc.shopType === 'general')) {
        meta.shopType = acc.shopType;
      }
      if (!meta.shopCode && typeof acc.adminId === 'string' && acc.adminId.trim()) {
        meta.shopCode = acc.adminId.trim();
      }
    });

    Object.values(persistentDb.orders || {}).forEach((ord) => {
      const items = Array.isArray((ord as Record<string, unknown>)?.items)
        ? ((ord as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : [];
      items.forEach((item) => {
        const meta = touch(item?.storeId);
        if (!meta) return;
        if (
          !meta.name &&
          typeof item?.storeName === 'string' &&
          item.storeName.trim() &&
          item.storeName.trim() !== 'Mini Shop'
        ) {
          meta.name = item.storeName.trim();
        }
      });
    });

    const ads = Array.isArray(persistentDb.shared.ads)
      ? persistentDb.shared.ads
      : [];
    ads.forEach((ad) => {
      const meta = touch(ad?.storeId);
      if (!meta) return;
      if (!meta.name && typeof ad?.storeName === 'string' && ad.storeName.trim()) {
        meta.name = ad.storeName.trim();
      }
      if (!meta.logoUrl && typeof ad?.storeLogoUrl === 'string' && ad.storeLogoUrl) {
        meta.logoUrl = ad.storeLogoUrl;
      }
      if (!meta.shopType && (ad?.shopType === 'game_topup' || ad?.shopType === 'general')) {
        meta.shopType = ad.shopType;
      }
    });

    const games = Array.isArray(persistentDb.shared.gameTopUps)
      ? (persistentDb.shared.gameTopUps as Array<Record<string, unknown>>)
      : [];
    games.forEach((g) => {
      const meta = touch(g?.storeId);
      if (!meta) return;
      if (!meta.name && typeof g?.storeName === 'string' && g.storeName.trim()) {
        meta.name = g.storeName.trim();
      }
      if (!meta.logoUrl && typeof g?.storeLogoUrl === 'string' && g.storeLogoUrl) {
        meta.logoUrl = g.storeLogoUrl;
      }
      meta.shopType = 'game_topup';
    });

    const prods = Array.isArray(persistentDb.shared.products)
      ? (persistentDb.shared.products as Array<Record<string, unknown>>)
      : [];
    prods.forEach((p) => {
      const meta = touch(p?.storeId);
      if (!meta) return;
      if (!meta.bannerUrl && typeof p?.bannerImageUrl === 'string' && p.bannerImageUrl) {
        meta.bannerUrl = p.bannerImageUrl;
      }
    });

    if (metaById.size === 0) return;

    const restored: Array<Record<string, unknown>> = [];
    let seq = 1;
    metaById.forEach((meta, storeId) => {
      const inferredGame = meta.shopType === 'game_topup' || /^store[_-]game/i.test(storeId);
      const shortSuffix = storeId.replace(/^store-(?:custom-)?/i, '').slice(-4).toUpperCase();
      const cityLabel = meta.province || 'ນະຄອນຫຼວງວຽງຈັນ';
      restored.push({
        id: storeId,
        name:
          meta.name ||
          (inferredGame
            ? `ຮ້ານເຕີມເກມ #${shortSuffix || seq}`
            : `ຮ້ານຄ້າຂອງຂ້ອຍ #${shortSuffix || seq}`),
        city: { lo: cityLabel, th: cityLabel, en: cityLabel, zh: cityLabel },
        ...(meta.logoUrl ? { logoUrl: meta.logoUrl } : {}),
        ...(meta.bannerUrl ? { bannerUrl: meta.bannerUrl } : {}),
        shopType: inferredGame ? 'game_topup' : 'general',
        ...(meta.shopCode ? { shopCode: meta.shopCode } : {}),
        ...(meta.ownerEmail ? { ownerEmail: meta.ownerEmail } : {}),
        isCustom: true,
      });
      seq += 1;
    });

    persistentDb.shared.stores = [...restored, ...existingStores].slice(0, 200);
    savePersistentDb();
  }

  app.get('/api/storefront/public', (_req, res) => {
    ensureUserStoresFromServerRecords();
    const publicShared = sanitizeSharedForViewer(persistentDb.shared, {
      viewerType: 'public',
    });
    res.json({
      shared: {
        stores: publicShared.stores || [],
        products: publicShared.products || [],
        bankSettings: publicShared.bankSettings,
        vouchers: publicShared.vouchers || [],
        gameTopUps: publicShared.gameTopUps || [],
      },
    });
  });

  // Verified Firebase Root Admin -> Server storefront bridge (syncs Cloud Firestore stores/products to cross-subdomain portals)
  app.post('/api/cloud/bridge-storefront', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      idToken?: unknown;
      stores?: unknown[];
      products?: unknown[];
    };
    const rawIdToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!rawIdToken) {
      res.status(401).json({ error: 'ຕ້ອງການ Firebase ID Token' });
      return;
    }
    let verifiedAdmin = await verifyOwnerFirebaseIdToken(rawIdToken);
    if (!verifiedAdmin) {
      const custVerified = await verifyFirebaseCustomerIdToken(rawIdToken);
      if (custVerified && custVerified.email === 'p.02097315462@member.minishop.app') {
        verifiedAdmin = { uid: custVerified.uid, email: custVerified.email };
      }
    }
    if (!verifiedAdmin) {
      res.status(403).json({ error: 'ບໍ່ມີສິດຊິ້ງຂໍ້ມູນ Cloud Storefront' });
      return;
    }

    let changed = false;
    if (Array.isArray(body.stores) && body.stores.length > 0) {
      const deletedStoreIdSet = new Set(
        Array.isArray(persistentDb.shared.deletedStoreIds)
          ? persistentDb.shared.deletedStoreIds
              .map((id) => String(id || '').trim())
              .filter(Boolean)
          : []
      );
      const existingStores = Array.isArray(persistentDb.shared.stores)
        ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
        : [];
      const byId = new Map<string, Record<string, unknown>>();
      existingStores.forEach((s) => {
        if (s && typeof s.id === 'string' && s.id.trim() && !deletedStoreIdSet.has(s.id.trim())) {
          byId.set(s.id.trim(), s);
        }
      });
      (body.stores as Array<Record<string, unknown>>).forEach((incoming) => {
        if (!incoming || typeof incoming.id !== 'string' || !incoming.id.trim()) return;
        const id = incoming.id.trim();
        if (isServerSampleStoreId(id) || deletedStoreIdSet.has(id)) return;
        const prev = byId.get(id);
        byId.set(
          id,
          prev
            ? {
                ...prev,
                ...incoming,
                logoUrl: incoming.logoUrl || prev.logoUrl,
                bannerUrl: incoming.bannerUrl || prev.bannerUrl,
                shopType: incoming.shopType || prev.shopType,
                shopCode: incoming.shopCode || prev.shopCode,
                ownerEmail: incoming.ownerEmail || prev.ownerEmail,
                isCustom: incoming.isCustom ?? prev.isCustom ?? true,
              }
            : { ...incoming, isCustom: incoming.isCustom ?? true }
        );
        changed = true;
      });
      persistentDb.shared.stores = Array.from(byId.values()).slice(0, 200);
    }

    if (Array.isArray(body.products) && body.products.length > 0) {
      const existingProducts = Array.isArray(persistentDb.shared.products)
        ? (persistentDb.shared.products as Array<Record<string, unknown>>)
        : [];
      const prodById = new Map<string, Record<string, unknown>>();
      existingProducts.forEach((p) => {
        if (p && typeof p.id === 'string' && p.id.trim()) {
          prodById.set(p.id.trim(), p);
        }
      });
      (body.products as Array<Record<string, unknown>>).forEach((incoming) => {
        if (!incoming || typeof incoming.id !== 'string' || !incoming.id.trim()) return;
        const id = incoming.id.trim();
        const prev = prodById.get(id);
        prodById.set(id, prev ? { ...prev, ...incoming } : incoming);
        changed = true;
      });
      persistentDb.shared.products = Array.from(prodById.values()).slice(0, 500);
    }

    ensureUserStoresFromServerRecords();
    if (changed) {
      savePersistentDb();
      broadcastRealtimeEvent('storefront_updated');
    }

    res.json({
      ok: true,
      storesCount: Array.isArray(persistentDb.shared.stores)
        ? persistentDb.shared.stores.length
        : 0,
      productsCount: Array.isArray(persistentDb.shared.products)
        ? persistentDb.shared.products.length
        : 0,
    });
  });

  app.get('/api/chat/sessions', (req, res) => {
    const mode = req.query.mode === 'admin' ? 'admin' : 'customer';
    if (!persistentDb.supportChatSessions) {
      persistentDb.supportChatSessions = {};
    }
    if (mode === 'admin') {
      const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!adminSession) {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
        return;
      }
      const all = Object.values(persistentDb.supportChatSessions) as Array<Record<string, unknown>>;
      const scoped =
        adminSession.role === 'shop_owner' && adminSession.storeId
          ? all.filter((s) => s.channel === 'store' && s.storeId === adminSession.storeId)
          : all;
      scoped.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      res.json({ sessions: scoped.slice(0, 120) });
      return;
    }

    const custSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!custSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    const own = (Object.values(persistentDb.supportChatSessions) as Array<Record<string, unknown>>)
      .filter((s) => s.customerId === custSession.customerId)
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, 60);
    res.json({ sessions: own });
  });

  app.post('/api/chat/sessions', chatWriteLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    const custSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!adminSession && !custSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    const rawSession = (req.body as { session?: Record<string, unknown> })?.session;
    if (!rawSession || typeof rawSession !== 'object' || typeof rawSession.sessionId !== 'string') {
      res.status(400).json({ error: 'ຂໍ້ມູນແຊັດບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const sessionId = sanitizeShortString(rawSession.sessionId, 120);
    if (!sessionId || !isSafeObjectKey(sessionId)) {
      res.status(400).json({ error: 'ລະຫັດຫ້ອງແຊັດບໍ່ຖືກຕ້ອງ' });
      return;
    }
    if (!persistentDb.supportChatSessions) {
      persistentDb.supportChatSessions = {};
    }
    const existingSession = persistentDb.supportChatSessions[sessionId];
    if (!adminSession && custSession) {
      if (
        rawSession.customerId !== custSession.customerId ||
        (existingSession && existingSession.customerId !== custSession.customerId)
      ) {
        res.status(403).json({ error: 'ບໍ່ມີສິດແກ້ໄຂຫ້ອງແຊັດຂອງຜູ້ອື່ນ' });
        return;
      }
    }
    if (adminSession && adminSession.role === 'shop_owner') {
      if (
        !adminSession.storeId ||
        rawSession.channel !== 'store' ||
        rawSession.storeId !== adminSession.storeId ||
        (existingSession &&
          (existingSession.channel !== 'store' ||
            existingSession.storeId !== adminSession.storeId))
      ) {
        res.status(403).json({ error: 'ບໍ່ມີສິດຕອບແຊັດຮ້ານອື່ນ' });
        return;
      }
    }

    const safeMessages = Array.isArray(rawSession.messages)
      ? rawSession.messages.slice(-200).map((msg) => {
          if (!msg || typeof msg !== 'object') return msg;
          const rec = msg as Record<string, unknown>;
          if (!('attachmentUrl' in rec) || rec.attachmentUrl == null) return rec;
          const rawUrl = typeof rec.attachmentUrl === 'string' ? rec.attachmentUrl.trim() : '';
          const safeUrl =
            sanitizeSafeMediaUrl(rawUrl, 8_000_000) ||
            (rawUrl.length <= 8_000_000 && SAFE_DATA_PDF_RE.test(rawUrl) ? rawUrl : undefined);
          return { ...rec, attachmentUrl: safeUrl };
        })
      : [];
    persistentDb.supportChatSessions[sessionId] = {
      ...rawSession,
      sessionId,
      customerId: !adminSession && custSession ? custSession.customerId : rawSession.customerId,
      messages: safeMessages,
      updatedAt: Number(rawSession.updatedAt) || Date.now(),
    };
    savePersistentDb();
    broadcastRealtimeEvent('chat_updated', {
      sessionId,
      storeId: typeof rawSession.storeId === 'string' ? rawSession.storeId : undefined,
    });
    res.json({ ok: true });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/admin/status', (_req, res) => {
    res.json({
      configuredByEnv: true,
      claimed: true,
      approvedCount: 1,
      ownerEmail: OWNER_ADMIN_EMAIL,
      requiresSetup: false,
    });
  });

  app.get('/api/admin/session', (req, res) => {
    const rawToken = extractAdminTokenFromReq(req);
    const session = verifyAdminToken(rawToken);
    if (!session) {
      // Only clear cookie if an invalid/expired cookie was actually presented
      if (rawToken) {
        res.setHeader(
          'Set-Cookie',
          buildAdminCookieHeader('', 0, isSecureRequest(req))
        );
      }
      res.json({ authenticated: false });
      return;
    }
    const resolvedShopType =
      session.role === 'shop_owner'
        ? session.shopType || resolveStoreTypeFromShared(session.storeId)
        : undefined;
    res.json({
      authenticated: true,
      accountId: session.accountId,
      adminId: session.adminId,
      phone: session.phoneNormalized,
      displayName: session.displayName || 'Admin',
      role: session.role,
      storeId: session.storeId,
      storeName: session.storeName,
      shopType: resolvedShopType,
      expiresAt: session.exp,
    });
  });

  // Public self-registration for admins remains disabled — only Super Admin approves new accounts
  app.post('/api/admin/register', (_req, res) => {
    res.status(403).json({
      error: 'ປິດການສະໝັກສະມາຊິກແອັດມິນດ້ວຍຕົນເອງ — ຕ້ອງໄດ້ຮັບການເພີ່ມ ແລະ ອະນຸມັດຈາກແອັດມິນຫຼັກເທົ່ານັ້ນ',
    });
  });

  // Mode-Locked 3-Field Backend Login (Admin Mode vs Shop Owner Mode)
  const handleRoleLockedBackendLogin = (
    req: express.Request,
    res: express.Response
  ) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `ປ້ອນຂໍ້ມູນຜິດເກີນກຳນົດ ກະລຸນາລໍຖ້າອີກ ${Math.ceil(
          lockedSeconds / 60
        )} ນາທີແລ້ວລອງໃໝ່`,
      });
      return;
    }

    const { phone, adminId, password, loginMode } = req.body as {
      phone?: unknown;
      adminId?: unknown;
      password?: unknown;
      loginMode?: unknown;
    };
    const requestedMode: 'admin' | 'shop_owner' =
      loginMode === 'shop_owner' ? 'shop_owner' : 'admin';
    const rawPhone = typeof phone === 'string' ? phone.trim() : '';
    const rawAdminId = typeof adminId === 'string' ? adminId.trim() : '';
    const rawPassword = typeof password === 'string' ? password.trim() : '';

    if (!rawPhone || !rawAdminId || !rawPassword) {
      res.status(400).json({
        error:
          'ກະລຸນາປ້ອນຂໍ້ມູນໃຫ້ຄົບທັງ 3 ຊ່ອງ: ເບີໂທລະສັບ, ID ແລະ ລະຫັດຜ່ານ',
      });
      return;
    }

    // 1) Check Super Admin credentials
    const superCheck = verifySingleAdminAllThreeFields({
      phone: rawPhone,
      adminId: rawAdminId,
      password: rawPassword,
    });

    if (superCheck.ok) {
      if (requestedMode === 'shop_owner') {
        res.status(403).json({
          error:
            'ບັນຊີນີ້ເປັນຕຳແໜ່ງແອັດມິນຫຼັກ ບໍ່ສາມາດເຂົ້າສູ່ລະບົບໃນໂໝດເຈົ້າຂອງຮ້ານໄດ້ ກະລຸນາເລືອກໂໝດ "ເຂົ້າສູ່ລະບົບແບບແອັດມິນ"',
        });
        return;
      }
      adminFailedAttempts.delete(ip);
      const now = Date.now();
      const exp = now + ADMIN_SESSION_TTL_MS;
      const token = signAdminToken({
        accountId: 'super_admin',
        adminId: superCheck.adminId,
        phoneNormalized: superCheck.phoneNormalized,
        displayName: 'Super Admin',
        role: 'super_admin',
        authMethod: 'password',
        iat: now,
        exp,
      });
      res.setHeader(
        'Set-Cookie',
        buildAdminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
      );
      res.json({
        authenticated: true,
        accountId: 'super_admin',
        adminId: superCheck.adminId,
        phone: superCheck.phoneNormalized,
        displayName: 'Super Admin',
        role: 'super_admin',
        expiresAt: exp,
        token,
      });
      return;
    }

    // 2) Check Managed Admin / Shop Owner accounts
    const cleanId = cleanAdminIdStrict(rawAdminId);
    const cleanPass = normalizePasswordInput(rawPassword);
    const matched = Object.values(persistentDb.managedAdmins).find(
      (rec) =>
        phonesMatch(rawPhone, rec.phoneNormalized) &&
        timingSafeStringEqual(cleanId, cleanAdminIdStrict(rec.adminId))
    );

    if (matched) {
      const candidateHash = hashPasswordScrypt(cleanPass, matched.passwordSalt);
      if (timingSafeHexEqual(candidateHash, matched.passwordHashHex)) {
        if (!matched.passwordVault) {
          matched.passwordVault = encryptRecoverablePassword(cleanPass);
          savePersistentDb();
        }
        if (matched.status === 'pending_approval') {
          res.status(403).json({
            error:
              'ບັນຊີນີ້ຍັງລໍຖ້າການຢືນຢັນອະນຸມັດສິດຈາກແອັດມິນຫຼັກ (Super Admin) ຈຶ່ງຍັງບໍ່ສາມາດເຂົ້າສູ່ລະບົບໄດ້',
          });
          return;
        }
        if (matched.status === 'suspended') {
          res.status(403).json({
            error: 'ບັນຊີນີ້ຖືກລະງັບການໃຊ້ງານຊົ່ວຄາວ ກະລຸນາຕິດຕໍ່ແອັດມິນຫຼັກ',
          });
          return;
        }
        if (requestedMode === 'admin' && matched.role === 'shop_owner') {
          res.status(403).json({
            error:
              'ບັນຊີນີ້ເປັນຕຳແໜ່ງເຈົ້າຂອງຮ້ານ ບໍ່ສາມາດເຂົ້າສູ່ລະບົບໃນໂໝດແອັດມິນໄດ້ ກະລຸນາເລືອກໂໝດ "ເຂົ້າສູ່ລະບົບແບບເຈົ້າຂອງຮ້ານ"',
          });
          return;
        }
        if (requestedMode === 'shop_owner' && matched.role !== 'shop_owner') {
          res.status(403).json({
            error:
              'ບັນຊີນີ້ເປັນຕຳແໜ່ງແອັດມິນ ບໍ່ສາມາດເຂົ້າສູ່ລະບົບໃນໂໝດເຈົ້າຂອງຮ້ານໄດ້ ກະລຸນາເລືອກໂໝດ "ເຂົ້າສູ່ລະບົບແບບແອັດມິນ"',
          });
          return;
        }

        adminFailedAttempts.delete(ip);
        const now = Date.now();
        const exp = now + ADMIN_SESSION_TTL_MS;
        const resolvedStoreName =
          matched.role === 'shop_owner'
            ? resolveStoreNameFromShared(matched.storeId) || matched.storeName
            : undefined;
        const resolvedShopType =
          matched.role === 'shop_owner'
            ? matched.shopType || resolveStoreTypeFromShared(matched.storeId)
            : undefined;
        const token = signAdminToken({
          accountId: matched.id,
          adminId: matched.adminId,
          phoneNormalized: matched.phoneNormalized,
          displayName: matched.displayName,
          role: matched.role,
          storeId: matched.role === 'shop_owner' ? matched.storeId : undefined,
          storeName: resolvedStoreName,
          shopType: resolvedShopType,
          authMethod: 'password',
          iat: now,
          exp,
        });
        res.setHeader(
          'Set-Cookie',
          buildAdminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
        );
        res.json({
          authenticated: true,
          accountId: matched.id,
          adminId: matched.adminId,
          phone: matched.phoneNormalized,
          displayName: matched.displayName,
          role: matched.role,
          storeId: matched.role === 'shop_owner' ? matched.storeId : undefined,
          storeName: resolvedStoreName,
          shopType: resolvedShopType,
          expiresAt: exp,
          token,
        });
        return;
      }
    }

    recordFailedAdminAttempt(ip);
    res.status(401).json({
      error:
        'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ID ແລະ ລະຫັດຜ່ານໃຫ້ຖືກຕ້ອງທັງ 3 ຊ່ອງ',
    });
  };

  app.post('/api/admin/login-phone', authRateLimiter, handleRoleLockedBackendLogin);

  app.post('/api/admin/approval-requests', (_req, res) => {
    res.status(403).json({
      error: 'ປິດການຂໍສິດແອັດມິນຈາກພາຍນອກແລ້ວ — ໃຫ້ແອັດມິນຫຼັກເພີ່ມ ແລະ ອະນຸມັດໃນເມນູຈັດການແອັດມິນ',
    });
  });

  app.get('/api/admin/approval-requests/preview', (_req, res) => {
    res.status(403).json({
      valid: false,
      error: 'ປິດລະບົບຄຳຂໍສິດແອັດມິນຈາກພາຍນອກແລ້ວ',
    });
  });

  app.get('/api/admin/approval-requests/status/:requestId', (_req, res) => {
    res.json({ status: 'not_found' });
  });

  app.post('/api/admin/approval-requests/approve', (_req, res) => {
    res.status(403).json({
      error: 'ກະລຸນາອະນຸມັດຜ່ານເມນູຈັດການແອັດມິນໂດຍແອັດມິນຫຼັກ',
    });
  });

  app.post('/api/admin/approval-requests/reject', (_req, res) => {
    res.status(403).json({
      error: 'ປິດລະບົບຄຳຂໍສິດແອັດມິນຈາກພາຍນອກແລ້ວ',
    });
  });

  app.post('/api/admin/approval-requests/record-sheet', (_req, res) => {
    res.json({ saved: false });
  });

  app.post('/api/admin/claim', (_req, res) => {
    res.status(403).json({
      error: 'ປິດການຕັ້ງຄ່າບັນຊີແອັດມິນຈາກພາຍນອກແລ້ວ',
    });
  });

  app.post('/api/admin/login', authRateLimiter, handleRoleLockedBackendLogin);

  app.post('/api/admin/login-google', (_req, res) => {
    res.status(403).json({
      error:
        'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານດ້ວຍເບີໂທລະສັບ, ID ແລະ ລະຫັດຜ່ານໃຫ້ຄົບທັງ 3 ຊ່ອງ',
    });
  });

  app.post('/api/admin/reset-credentials', (_req, res) => {
    res.status(403).json({
      error: 'ປິດການປ່ຽນແປງບັນຊີແອັດມິນຫຼັກແລ້ວ',
    });
  });

  app.post('/api/admin/verify-password', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({
        error: 'ເຊສຊັນແອັດມິນໝົດອາຍຸ ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານໃໝ່ອີກຄັ້ງ',
      });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `ປ້ອນລະຫັດຜ່ານຜິດເກີນກຳນົດ ກະລຸນາລໍຖ້າອີກ ${Math.ceil(
          lockedSeconds / 60
        )} ນາທີແລ້ວລອງໃໝ່`,
      });
      return;
    }

    const { password } = req.body as { password?: unknown };
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    if (!cleanPassword) {
      res.status(400).json({ error: 'ກະລຸນາປ້ອນລະຫັດຜ່ານເພື່ອຢືນຢັນ' });
      return;
    }

    let ok = false;
    if (session.role === 'super_admin') {
      ok = verifySingleAdminPassword(cleanPassword);
    } else {
      const rec = persistentDb.managedAdmins[session.accountId];
      if (rec) {
        const cand = hashPasswordScrypt(cleanPassword, rec.passwordSalt);
        ok = timingSafeHexEqual(cand, rec.passwordHashHex);
      }
    }

    if (!ok) {
      recordFailedAdminAttempt(ip);
      res.status(401).json({
        error: 'ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ກະລຸນາລອງໃໝ່ອີກຄັ້ງ',
      });
      return;
    }

    adminFailedAttempts.delete(ip);
    res.json({ verified: true });
  });

  // =========================================================================
  // ADMIN ROLES & ACCOUNTS MANAGEMENT (SUPER ADMIN APPROVAL REQUIRED)
  // =========================================================================

  const VALID_SHOP_DOC_TYPES = new Set([
    'id_card',
    'passport',
    'family_book',
    'driver_license',
  ]);
  const VALID_SHOP_BANK_IDS = new Set(['bcel_one', 'ldb', 'jdb', 'indochina']);

  function generateUniqueShopCode(
    shopType: 'general' | 'game_topup' = 'general'
  ): string {
    const prefix = shopType === 'game_topup' ? 'GAMESHOP' : 'SHOP';
    const existingStores = Array.isArray(persistentDb.shared.stores)
      ? (persistentDb.shared.stores as Array<{ shopCode?: unknown }>)
      : [];
    for (let i = 0; i < 120; i += 1) {
      const code = `${prefix}-${String(crypto.randomInt(1000, 9999))}`;
      const norm = normalizeAdminId(code);
      const existsInManaged = Object.values(persistentDb.managedAdmins).some(
        (m) =>
          normalizeAdminId(m.adminId) === norm ||
          (m.shopCode && normalizeAdminId(m.shopCode) === norm)
      );
      const existsInApps = Object.values(persistentDb.shopApplications || {}).some(
        (a) => a.approvedShopCode && normalizeAdminId(a.approvedShopCode) === norm
      );
      const existsInStores = existingStores.some(
        (s) => typeof s?.shopCode === 'string' && normalizeAdminId(s.shopCode) === norm
      );
      if (!existsInManaged && !existsInApps && !existsInStores) return code;
    }
    return `${prefix}-${String(Date.now()).slice(-4)}`;
  }

  app.get('/api/admin/generate-shop-code', (req, res) => {
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນ' });
      return;
    }
    const shopType = req.query.shopType === 'game_topup' ? 'game_topup' : 'general';
    res.json({ shopCode: generateUniqueShopCode(shopType), shopType });
  });

  // Shared handler: Admin creates a full Shop Owner (Store + Approved Application History + Managed Admin Account)
  const handleAdminCreateFullShopOwner = (
    req: express.Request,
    res: express.Response
  ) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດເພີ່ມເຈົ້າຂອງຮ້ານໄດ້' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const shopType: 'general' | 'game_topup' =
      body.shopType === 'game_topup' ? 'game_topup' : 'general';
    const storeName = sanitizeShortString(body.storeName, 120);
    const ownerFullName =
      sanitizeShortString(body.ownerFullName, 120) ||
      sanitizeShortString(body.displayName, 120);
    const productCategoryText =
      sanitizeShortString(body.productCategoryText, 200) ||
      (shopType === 'game_topup' ? 'ເຕີມເກມ & ແພັກເກັດເກມ' : 'ສິນຄ້າທົ່ວໄປ');
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const province = sanitizeShortString(body.province, 100);
    const district = sanitizeShortString(body.district, 100);
    const village = sanitizeShortString(body.village, 120);
    const docType =
      typeof body.docType === 'string' && VALID_SHOP_DOC_TYPES.has(body.docType)
        ? (body.docType as StoredShopApplicationRecord['docType'])
        : 'id_card';
    const docNumber = sanitizeShortString(body.docNumber, 80);
    const docFrontImageUrl = sanitizeSafeMediaUrl(body.docFrontImageUrl, 1_500_000) || '';
    const docBackImageUrl = sanitizeSafeMediaUrl(body.docBackImageUrl, 1_500_000);
    const docSelfieImageUrl = sanitizeSafeMediaUrl(body.docSelfieImageUrl, 1_500_000) || '';
    const ownerFaceImageUrl = sanitizeSafeMediaUrl(body.ownerFaceImageUrl, 1_500_000) || '';
    const logoUrl = sanitizeSafeMediaUrl(body.logoUrl, 900_000);
    const bannerUrl = sanitizeSafeMediaUrl(body.bannerUrl, 1_200_000);
    const bankId =
      typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)
        ? (body.bankId as StoredShopApplicationRecord['bankId'])
        : 'bcel_one';
    const bankName = sanitizeShortString(body.bankName, 80) || 'BCEL One';
    const bankAccountName = sanitizeShortString(body.bankAccountName, 120);
    const bankAccountNumber = sanitizeShortString(body.bankAccountNumber, 64).replace(
      /[^0-9]/g,
      ''
    );
    const email = sanitizeShortString(body.email, 160).toLowerCase();
    const expectedPrefix = shopType === 'game_topup' ? 'GAMESHOP-' : 'SHOP-';
    const rawCodeSource =
      typeof body.shopCode === 'string' && body.shopCode.trim()
        ? body.shopCode
        : typeof body.adminId === 'string'
        ? body.adminId
        : '';
    const rawCode = rawCodeSource ? cleanAdminIdStrict(rawCodeSource).toUpperCase() : '';
    const shopCode =
      rawCode.startsWith(expectedPrefix) && /^(SHOP|GAMESHOP)-\d{4}$/.test(rawCode)
        ? rawCode
        : generateUniqueShopCode(shopType);
    const cleanPass =
      typeof body.password === 'string' ? normalizePasswordInput(body.password) : '';

    if (
      !storeName ||
      !ownerFullName ||
      phoneNormalized.replace(/\D/g, '').length < 6 ||
      cleanPass.length < 4
    ) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່ຮ້ານ, ຊື່ເຈົ້າຂອງຮ້ານ, ເບີໂທ ແລະ ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ)',
      });
      return;
    }

    const superCfg = getSingleAuthorizedAdmin();
    if (
      normalizeAdminId(shopCode) === normalizeAdminId(superCfg.adminId) ||
      phonesMatch(phoneNormalized, superCfg.phoneNormalized)
    ) {
      res.status(409).json({ error: 'ລະຫັດຮ້ານ ຫຼື ເບີໂທຊ້ຳກັບແອັດມິນຫຼັກ' });
      return;
    }

    const duplicateManaged = Object.values(persistentDb.managedAdmins).find(
      (m) =>
        normalizeAdminId(m.adminId) === normalizeAdminId(shopCode) ||
        phonesMatch(phoneNormalized, m.phoneNormalized)
    );
    if (duplicateManaged) {
      res.status(409).json({ error: 'ລະຫັດຮ້ານ (Shop ID) ຫຼື ເບີໂທນີ້ມີໃນລະບົບແລ້ວ' });
      return;
    }

    const nowTs = Date.now();
    const nowStr = new Date(nowTs).toLocaleString('lo-LA');
    const storeId = `store-${nowTs}-${crypto.randomInt(100, 999)}`;
    const appId = `SHOPAPP-${nowTs}-${crypto.randomInt(100, 999)}`;
    const accountId = `SHOPOWN-${nowTs}-${crypto.randomInt(100, 999)}`;
    const cityLabel = [province, district].filter(Boolean).join(' · ') || 'ນະຄອນຫຼວງວຽງຈັນ';

    const newStore = {
      id: storeId,
      name: storeName,
      shopType,
      shopCode,
      city: {
        lo: cityLabel,
        th: cityLabel,
        en: cityLabel,
        zh: cityLabel,
      },
      logoUrl: logoUrl || undefined,
      bannerUrl: bannerUrl || undefined,
      ownerEmail: email || undefined,
      isCustom: true,
    };

    const existingStores = Array.isArray(persistentDb.shared.stores)
      ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
      : [];
    persistentDb.shared.stores = [newStore, ...existingStores].slice(0, 200);
    if (Array.isArray(persistentDb.shared.deletedStoreIds)) {
      persistentDb.shared.deletedStoreIds = persistentDb.shared.deletedStoreIds.filter(
        (sid) => String(sid || '').trim() !== storeId
      );
    }

    const appRecord: StoredShopApplicationRecord = {
      id: appId,
      customerId: 'ADMIN-CREATED',
      customerPhone: phoneNormalized,
      storeName,
      shopType,
      ownerFullName,
      productCategoryText,
      phone: phoneNormalized,
      logoUrl,
      bannerUrl,
      province,
      district,
      village,
      docType,
      docNumber: docNumber || '-',
      docFrontImageUrl,
      docBackImageUrl,
      docSelfieImageUrl,
      ownerFaceImageUrl,
      bankId,
      bankName,
      bankAccountName,
      bankAccountNumber,
      email,
      status: 'approved',
      approvedShopCode: shopCode,
      approvedStoreId: storeId,
      approvedAdminAccountId: accountId,
      createdAt: nowStr,
      updatedAt: nowStr,
      createdTimestamp: nowTs,
    };

    if (!persistentDb.shopApplications) {
      persistentDb.shopApplications = {};
    }
    persistentDb.shopApplications[appId] = appRecord;

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(cleanPass, salt);
    const ownerAccount: ManagedAdminRecord = {
      id: accountId,
      adminId: shopCode,
      phone: phoneNormalized,
      phoneNormalized,
      displayName: ownerFullName,
      role: 'shop_owner',
      storeId,
      storeName,
      shopCode,
      shopType,
      shopApplicationId: appId,
      productCategoryText: appRecord.productCategoryText,
      logoUrl,
      bannerUrl,
      province,
      district,
      village,
      email,
      docType,
      docNumber: appRecord.docNumber,
      docFrontImageUrl,
      docBackImageUrl: appRecord.docBackImageUrl,
      docSelfieImageUrl,
      ownerFaceImageUrl,
      bankId,
      bankName,
      bankAccountName: appRecord.bankAccountName,
      bankAccountNumber,
      status: session.role === 'super_admin' ? 'active' : 'pending_approval',
      passwordSalt: salt,
      passwordHashHex: hash,
      passwordVault: encryptRecoverablePassword(cleanPass),
      approvedBy: session.role === 'super_admin' ? session.adminId : undefined,
      approvedAt: session.role === 'super_admin' ? nowTs : undefined,
      createdAt: nowTs,
      updatedAt: nowTs,
    };

    persistentDb.managedAdmins[accountId] = ownerAccount;
    savePersistentDb();
    broadcastRealtimeEvent('shop_applications_updated', { applicationId: appId });
    broadcastRealtimeEvent('storefront_updated');
    broadcastRealtimeEvent('managed_admins_updated');

    res.status(201).json({
      ok: true,
      application: appRecord,
      store: newStore,
      account: toPublicManagedAdmin(ownerAccount),
      stores: persistentDb.shared.stores,
    });
  };

  app.post('/api/admin/shop-owners/full', mutationFormLimiter, handleAdminCreateFullShopOwner);
  app.post('/api/admin/accounts/shop-owner', mutationFormLimiter, handleAdminCreateFullShopOwner);

  app.get('/api/admin/accounts', (req, res) => {
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດເຂົ້າເຖິງເມນູຈັດການແອັດມິນ' });
      return;
    }

    const superCfg = getSingleAuthorizedAdmin();
    const superEntry = {
      id: 'super_admin',
      adminId: superCfg.adminId,
      phone: superCfg.phoneNormalized,
      displayName: 'Super Admin (ແອັດມິນຫຼັກ)',
      role: 'super_admin' as const,
      status: 'active' as const,
      isSuperAdmin: true,
      createdAt: 0,
      updatedAt: 0,
    };

    const managedList = Object.values(persistentDb.managedAdmins)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((rec) => ({
        ...toPublicManagedAdmin(rec),
        storeName:
          rec.role === 'shop_owner'
            ? resolveStoreNameFromShared(rec.storeId) || rec.storeName
            : undefined,
      }));

    res.json({ accounts: [superEntry, ...managedList] });
  });

  app.post('/api/admin/accounts', mutationFormLimiter, (req, res) => {
    const rawBody = (req.body || {}) as Record<string, unknown>;
    if (
      rawBody.role === 'shop_owner' &&
      !sanitizeShortString(rawBody.storeId, 80) &&
      sanitizeShortString(rawBody.storeName, 120)
    ) {
      handleAdminCreateFullShopOwner(req, res);
      return;
    }

    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດເພີ່ມບັນຊີແອັດມິນ ຫຼື ເຈົ້າຂອງຮ້ານ' });
      return;
    }

    const body = rawBody as {
      displayName?: unknown;
      phone?: unknown;
      adminId?: unknown;
      password?: unknown;
      role?: unknown;
      shopType?: unknown;
      storeId?: unknown;
      storeName?: unknown;
      bankId?: unknown;
      bankName?: unknown;
      bankAccountName?: unknown;
      bankAccountNumber?: unknown;
    };

    const displayName = sanitizeShortString(body.displayName, 120);
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const adminId = cleanAdminIdStrict(typeof body.adminId === 'string' ? body.adminId : '');
    const password = normalizePasswordInput(
      typeof body.password === 'string' ? body.password : ''
    );
    const role: 'admin' | 'shop_owner' =
      body.role === 'shop_owner' ? 'shop_owner' : 'admin';
    const storeId = sanitizeShortString(body.storeId, 80) || undefined;
    const storeName =
      resolveStoreNameFromShared(storeId) ||
      sanitizeShortString(body.storeName, 120) ||
      undefined;
    const resolvedShopType: 'general' | 'game_topup' | undefined =
      role === 'shop_owner'
        ? body.shopType === 'game_topup'
          ? 'game_topup'
          : body.shopType === 'general'
          ? 'general'
          : resolveStoreTypeFromShared(storeId)
        : undefined;
    const bankId =
      typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)
        ? body.bankId
        : undefined;
    const bankName = sanitizeShortString(body.bankName, 80) || undefined;
    const bankAccountName = sanitizeShortString(body.bankAccountName, 120) || undefined;
    const bankAccountNumber =
      sanitizeShortString(body.bankAccountNumber, 64).replace(/[^0-9]/g, '') || undefined;

    if (!displayName || phoneNormalized.replace(/\D/g, '').length < 6 || !adminId || password.length < 4) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່, ເບີໂທ, ID ແລະ ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ) ໃຫ້ຄົບຖ້ວນ',
      });
      return;
    }
    if (role === 'shop_owner' && !storeId) {
      res.status(400).json({ error: 'ກະລຸນາເລືອກຮ້ານຄ້າທີ່ຮັບຜິດຊອບສຳລັບເຈົ້າຂອງຮ້ານ' });
      return;
    }

    const superCfg = getSingleAuthorizedAdmin();
    if (
      phonesMatch(phoneNormalized, superCfg.phoneNormalized) ||
      normalizeAdminId(adminId) === normalizeAdminId(superCfg.adminId)
    ) {
      res.status(409).json({ error: 'ເບີໂທ ຫຼື ID ນີ້ຊ້ຳກັບບັນຊີແອັດມິນຫຼັກ' });
      return;
    }

    const duplicate = Object.values(persistentDb.managedAdmins).find(
      (rec) =>
        phonesMatch(phoneNormalized, rec.phoneNormalized) ||
        normalizeAdminId(adminId) === normalizeAdminId(rec.adminId)
    );
    if (duplicate) {
      res.status(409).json({ error: 'ເບີໂທ ຫຼື ID ນີ້ມີຢູ່ໃນລະບົບແລ້ວ ກະລຸນາໃຊ້ຄ່າອື່ນ' });
      return;
    }

    const now = Date.now();
    const id = `ADM-${now}-${crypto.randomInt(100, 999)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    // Every newly added account starts as pending_approval and MUST be explicitly approved by Super Admin
    const record: ManagedAdminRecord = {
      id,
      adminId,
      phone: phoneNormalized,
      phoneNormalized,
      displayName,
      role,
      storeId: role === 'shop_owner' ? storeId : undefined,
      storeName: role === 'shop_owner' ? storeName : undefined,
      shopType: resolvedShopType,
      bankId: role === 'shop_owner' ? bankId : undefined,
      bankName: role === 'shop_owner' ? bankName : undefined,
      bankAccountName: role === 'shop_owner' ? bankAccountName : undefined,
      bankAccountNumber: role === 'shop_owner' ? bankAccountNumber : undefined,
      status: 'pending_approval',
      passwordSalt: salt,
      passwordHashHex: hash,
      passwordVault: encryptRecoverablePassword(password),
      createdAt: now,
      updatedAt: now,
    };

    persistentDb.managedAdmins[id] = record;
    savePersistentDb();
    broadcastRealtimeEvent('managed_admins_updated');
    res.status(201).json({ ok: true, account: toPublicManagedAdmin(record) });
  });

  app.post('/api/admin/accounts/:id/approve', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role !== 'super_admin') {
      res.status(403).json({
        error: 'ສະເພາະແອັດມິນຫຼັກ (Super Admin) ເທົ່ານັ້ນທີ່ສາມາດຢືນຢັນອະນຸມັດສິດໄດ້',
      });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const record = persistentDb.managedAdmins[id];
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີທີ່ຕ້ອງການອະນຸມັດ' });
      return;
    }

    const { superAdminPassword } = req.body as { superAdminPassword?: unknown };
    const cleanPass =
      typeof superAdminPassword === 'string'
        ? normalizePasswordInput(superAdminPassword)
        : '';
    if (!cleanPass || !verifySingleAdminPassword(cleanPass)) {
      res.status(401).json({
        error: 'ລະຫັດຜ່ານແອັດມິນຫຼັກບໍ່ຖືກຕ້ອງ — ການອະນຸມັດສິດຕ້ອງຢືນຢັນດ້ວຍລະຫັດຜ່ານແອັດມິນຫຼັກ',
      });
      return;
    }

    record.status = 'active';
    record.approvedBy = session.adminId;
    record.approvedAt = Date.now();
    record.updatedAt = Date.now();
    savePersistentDb();
    broadcastRealtimeEvent('managed_admins_updated');
    res.json({ ok: true, account: toPublicManagedAdmin(record) });
  });

  app.put('/api/admin/accounts/:id', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role !== 'super_admin') {
      res.status(403).json({
        error: 'ສະເພາະແອັດມິນຫຼັກ (Super Admin) ເທົ່ານັ້ນທີ່ສາມາດແກ້ໄຂຂໍ້ມູນບັນຊີໄດ້',
      });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const record = persistentDb.managedAdmins[id];
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີນີ້ໃນລະບົບ' });
      return;
    }

    const body = req.body as {
      displayName?: unknown;
      phone?: unknown;
      adminId?: unknown;
      role?: unknown;
      shopType?: unknown;
      storeId?: unknown;
      storeName?: unknown;
      logoUrl?: unknown;
      bannerUrl?: unknown;
      bankId?: unknown;
      bankName?: unknown;
      bankAccountName?: unknown;
      bankAccountNumber?: unknown;
      status?: unknown;
      newPassword?: unknown;
    };

    const nextDisplayName = sanitizeShortString(body.displayName, 120);
    if (nextDisplayName) record.displayName = nextDisplayName;

    if (typeof body.phone === 'string' && body.phone.trim()) {
      const nextPhone = normalizePhoneDigits(body.phone);
      if (nextPhone.replace(/\D/g, '').length >= 6) {
        const superCfg = getSingleAuthorizedAdmin();
        const conflict =
          phonesMatch(nextPhone, superCfg.phoneNormalized) ||
          Object.values(persistentDb.managedAdmins).some(
            (other) => other.id !== record.id && phonesMatch(nextPhone, other.phoneNormalized)
          );
        if (conflict) {
          res.status(409).json({ error: 'ເບີໂທນີ້ຊ້ຳກັບບັນຊີອື່ນໃນລະບົບ' });
          return;
        }
        record.phone = nextPhone;
        record.phoneNormalized = nextPhone;
      }
    }

    if (typeof body.adminId === 'string' && body.adminId.trim()) {
      const nextAdminId = cleanAdminIdStrict(body.adminId);
      const superCfg = getSingleAuthorizedAdmin();
      const conflict =
        normalizeAdminId(nextAdminId) === normalizeAdminId(superCfg.adminId) ||
        Object.values(persistentDb.managedAdmins).some(
          (other) =>
            other.id !== record.id &&
            normalizeAdminId(nextAdminId) === normalizeAdminId(other.adminId)
        );
      if (conflict) {
        res.status(409).json({ error: 'ID ນີ້ຊ້ຳກັບບັນຊີອື່ນໃນລະບົບ' });
        return;
      }
      record.adminId = nextAdminId;
      if (record.role === 'shop_owner') {
        record.shopCode = nextAdminId;
      }
    }

    if (body.role === 'admin' || body.role === 'shop_owner') {
      record.role = body.role;
    }

    let storefrontTouched = false;

    if (record.role === 'shop_owner') {
      const nextStoreId = sanitizeShortString(body.storeId, 80);
      if (nextStoreId) {
        record.storeId = nextStoreId;
        record.storeName =
          resolveStoreNameFromShared(nextStoreId) ||
          sanitizeShortString(body.storeName, 120) ||
          record.storeName;
      } else if (typeof body.storeName === 'string' && body.storeName.trim()) {
        record.storeName = sanitizeShortString(body.storeName, 120);
      }

      if (body.shopType === 'general' || body.shopType === 'game_topup') {
        record.shopType = body.shopType;
        storefrontTouched = true;
      }

      if (body.logoUrl !== undefined) {
        record.logoUrl = sanitizeSafeMediaUrl(body.logoUrl, 900_000);
        storefrontTouched = true;
      }
      if (body.bannerUrl !== undefined) {
        record.bannerUrl = sanitizeSafeMediaUrl(body.bannerUrl, 1_200_000);
        storefrontTouched = true;
      }

      if (typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)) {
        record.bankId = body.bankId;
      }
      if (body.bankName !== undefined) {
        record.bankName = sanitizeShortString(body.bankName, 80) || undefined;
      }
      if (body.bankAccountName !== undefined) {
        record.bankAccountName = sanitizeShortString(body.bankAccountName, 120) || undefined;
      }
      if (body.bankAccountNumber !== undefined) {
        record.bankAccountNumber =
          sanitizeShortString(body.bankAccountNumber, 64).replace(/[^0-9]/g, '') || undefined;
      }

      // Sync updated shopType / logo / banner / shopCode to linked store and application record
      if (storefrontTouched && record.storeId && Array.isArray(persistentDb.shared.stores)) {
        persistentDb.shared.stores = (
          persistentDb.shared.stores as Array<Record<string, unknown>>
        ).map((store) =>
          store && store.id === record.storeId
            ? {
                ...store,
                shopType: record.shopType || store.shopType || 'general',
                shopCode: record.shopCode || record.adminId || store.shopCode,
                ...(body.logoUrl !== undefined ? { logoUrl: record.logoUrl } : {}),
                ...(body.bannerUrl !== undefined ? { bannerUrl: record.bannerUrl } : {}),
              }
            : store
        );
      }
      if (
        record.shopApplicationId &&
        persistentDb.shopApplications?.[record.shopApplicationId]
      ) {
        const linkedApp = persistentDb.shopApplications[record.shopApplicationId];
        if (record.shopType) linkedApp.shopType = record.shopType;
        if (record.logoUrl !== undefined) linkedApp.logoUrl = record.logoUrl;
        if (record.bannerUrl !== undefined) linkedApp.bannerUrl = record.bannerUrl;
        linkedApp.updatedAt = new Date().toLocaleString('lo-LA');
      }
    } else {
      record.storeId = undefined;
      record.storeName = undefined;
      record.shopType = undefined;
      record.bankId = undefined;
      record.bankName = undefined;
      record.bankAccountName = undefined;
      record.bankAccountNumber = undefined;
    }

    if (body.status === 'active' || body.status === 'suspended') {
      if (body.status === 'suspended' && isProtectedAdminAccount(record.id, record)) {
        res.status(403).json({
          error: 'ບໍ່ສາມາດລະງັບບັນຊີແອັດມິນຫຼັກ (Admin-2005) ໄດ້',
        });
        return;
      }
      if (body.status === 'active' && record.status === 'pending_approval') {
        // Pending accounts must go through explicit /approve endpoint
        res.status(400).json({ error: 'ກະລຸນາກົດຢືນຢັນອະນຸມັດສິດດ້ວຍລະຫັດຜ່ານແອັດມິນຫຼັກກ່ອນເປີດໃຊ້ງານ' });
        return;
      }
      record.status = body.status;
    }

    if (typeof body.newPassword === 'string' && body.newPassword.trim()) {
      const cleanPass = normalizePasswordInput(body.newPassword);
      if (cleanPass.length < 4 || cleanPass.length > 128) {
        res.status(400).json({ error: 'ລະຫັດຜ່ານໃໝ່ຕ້ອງມີຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      record.passwordSalt = salt;
      record.passwordHashHex = hashPasswordScrypt(cleanPass, salt);
      record.passwordVault = encryptRecoverablePassword(cleanPass);
    }

    record.updatedAt = Date.now();
    savePersistentDb();
    broadcastRealtimeEvent('managed_admins_updated');
    if (storefrontTouched) {
      broadcastRealtimeEvent('storefront_updated');
    }
    res.json({ ok: true, account: toPublicManagedAdmin(record) });
  });

  app.delete('/api/admin/accounts/:id', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role !== 'super_admin') {
      res.status(403).json({
        error: 'ສະເພາະແອັດມິນຫຼັກ (Super Admin) ເທົ່ານັ້ນທີ່ສາມາດລົບບັນຊີນີ້ໄດ້',
      });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const existingAdmin = id ? persistentDb.managedAdmins[id] : null;
    if (!id || isProtectedAdminAccount(id, existingAdmin)) {
      res.status(403).json({
        error: 'ບໍ່ສາມາດລຶບບັນຊີແອັດມິນຫຼັກ (Admin-2005) ໄດ້ — ບັນຊີນີ້ຖືກລັອກໄວ້ຖາວອນ',
      });
      return;
    }
    delete persistentDb.managedAdmins[id];
    savePersistentDb();
    broadcastRealtimeEvent('managed_admins_updated');
    res.json({ ok: true });
  });

  // Admin-Only: Reveal recoverable password for managed Admin / Shop Owner accounts
  app.post('/api/admin/accounts/reveal-password', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດເບິ່ງລະຫັດຜ່ານໄດ້' });
      return;
    }

    const body = (req.body || {}) as { id?: unknown; storeId?: unknown };
    const rawId = typeof body.id === 'string' ? sanitizeShortString(body.id, 120) : '';
    const rawStoreId =
      typeof body.storeId === 'string' ? sanitizeShortString(body.storeId, 120) : '';

    if (rawId === 'super_admin' || rawId === DEFAULT_SINGLE_ADMIN_ID) {
      res.json({
        ok: true,
        available: false,
        password: null,
        reason: 'primary_protected',
      });
      return;
    }

    const effectiveStoreId =
      rawStoreId ||
      (rawId.startsWith('store-impersonate-')
        ? rawId.slice('store-impersonate-'.length)
        : '');

    let matched: ManagedAdminRecord | null = null;
    if (rawId && !rawId.startsWith('store-impersonate-')) {
      matched = persistentDb.managedAdmins?.[rawId] || null;
    }
    if (!matched && effectiveStoreId && persistentDb.managedAdmins) {
      matched =
        Object.values(persistentDb.managedAdmins).find(
          (rec) => rec && rec.storeId && String(rec.storeId).trim() === effectiveStoreId
        ) || null;
    }

    if (!matched) {
      res.json({
        ok: true,
        available: false,
        password: null,
        reason: 'not_found',
      });
      return;
    }

    const decrypted = decryptRecoverablePassword(matched.passwordVault);
    res.json({
      ok: true,
      available: Boolean(decrypted),
      password: decrypted,
      adminId: matched.adminId,
      phone: matched.phoneNormalized,
      displayName: matched.displayName,
      reason: decrypted ? undefined : 'legacy_hash',
    });
  });

  // Admin-Only: Reveal recoverable password for customer account
  app.post('/api/admin/customers/:customerId/reveal-password', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດເບິ່ງລະຫັດຜ່ານໄດ້' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const existing = findCustomerRecordByIdOrOwner(customerId);
    if (!existing) {
      res.json({
        ok: true,
        available: false,
        password: null,
        reason: 'not_found',
      });
      return;
    }

    const decrypted = decryptRecoverablePassword(existing.passwordVault);
    res.json({
      ok: true,
      available: Boolean(decrypted),
      password: decrypted,
      reason: decrypted ? undefined : 'legacy_hash',
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader('', 0, isSecureRequest(req))
    );
    res.json({ ok: true });
  });

  // =========================================================================
  // CROSS-DEVICE CUSTOMER ACCOUNT, STATE, ORDERS & STOREFRONT SYNC ROUTES
  // =========================================================================

  app.get('/api/customer/session', (req, res) => {
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.json({
        authenticated: false,
        shared: sanitizeSharedForViewer(persistentDb.shared, { viewerType: 'public' }),
      });
      return;
    }
    const record = findCustomerRecordByIdOrOwner(session.customerId);
    if (!record) {
      res.json({
        authenticated: false,
        shared: sanitizeSharedForViewer(persistentDb.shared, { viewerType: 'public' }),
      });
      return;
    }
    if (record.blocked || isPhoneBlocked(record.phoneNormalized)) {
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader('', 0, isSecureRequest(req))
      );
      res.json({
        authenticated: false,
        blocked: true,
        error: BLOCKED_ACCOUNT_ERROR_LAO,
        shared: sanitizeSharedForViewer(persistentDb.shared, { viewerType: 'public' }),
      });
      return;
    }
    const customerShopApps = Object.values(persistentDb.shopApplications || {})
      .filter((a) => a && a.customerId === record.customerId)
      .sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0));
    res.json({
      authenticated: true,
      token: extractCustomerTokenFromReq(req),
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
      orders: getCustomerOrdersSorted(record.customerId),
      shopApplications: customerShopApps,
      shared: sanitizeSharedForViewer(persistentDb.shared, {
        viewerType: 'customer',
        customerId: record.customerId,
      }),
    });
  });

  // Establish persistent HttpOnly server session cookie backed by a cryptographically verified Firebase ID token
  app.post('/api/customer/firebase-session', authRateLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = req.body as {
      idToken?: unknown;
      customerId?: unknown;
      fullName?: unknown;
      phone?: unknown;
      avatarUrl?: unknown;
      language?: unknown;
      termsAccepted?: unknown;
      termsAcceptedAt?: unknown;
    };
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'ບໍ່ພົບຂໍ້ມູນຢືນຢັນຕົວຕົນ' });
      return;
    }

    const verified = await verifyFirebaseCustomerIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'ໂທເຄັນຢືນຢັນຕົວຕົນບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸ' });
      return;
    }

    const verifiedPhone = verified.phoneFromEmail || '';
    const isOwnerAdminEmailOnly =
      !verifiedPhone &&
      Boolean(verified.email) &&
      verified.email!.toLowerCase() === OWNER_ADMIN_EMAIL;

    if (isOwnerAdminEmailOnly) {
      const primaryOwner = findCustomerByNormalizedPhone(DEFAULT_SINGLE_ADMIN_PHONE);
      if (!primaryOwner) {
        res.json({ authenticated: false, skippedAdminEmail: true });
        return;
      }
      const nowOwner = Date.now();
      const token = signCustomerToken({
        customerId: primaryOwner.customerId,
        phoneNormalized: primaryOwner.phoneNormalized,
        iat: nowOwner,
        exp: nowOwner + CUSTOMER_SESSION_TTL_MS,
      });
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader(
          token,
          CUSTOMER_SESSION_TTL_SECONDS,
          isSecureRequest(req)
        )
      );
      const ownerShopApps = Object.values(persistentDb.shopApplications || {})
        .filter((a) => a && a.customerId === primaryOwner.customerId)
        .sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0));
      res.json({
        authenticated: true,
        token,
        profile: toPublicCustomerProfile(primaryOwner),
        accountState: primaryOwner.accountState,
        orders: getCustomerOrdersSorted(primaryOwner.customerId),
        shopApplications: ownerShopApps,
        shared: sanitizeSharedForViewer(persistentDb.shared, {
          viewerType: 'customer',
          customerId: primaryOwner.customerId,
        }),
      });
      return;
    }

    const displayPhone =
      verifiedPhone ||
      normalizePhoneDigits(sanitizeShortString(body.phone, 32)) ||
      '0200000000';

    if (verifiedPhone && isPhoneBlocked(verifiedPhone)) {
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader('', 0, isSecureRequest(req))
      );
      res.status(403).json({
        authenticated: false,
        blocked: true,
        error: BLOCKED_ACCOUNT_ERROR_LAO,
      });
      return;
    }

    // Bind strictly using cryptographically verified Firebase claims (uid / verified phone email)
    let record: StoredCustomerRecord | null =
      Object.values(persistentDb.customers).find(
        (c) => c.firebaseUid && c.firebaseUid === verified.uid
      ) || null;

    if (!record && verifiedPhone) {
      record = findCustomerByNormalizedPhone(verifiedPhone);
    }

    if (record && (record.blocked || isPhoneBlocked(record.phoneNormalized))) {
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader('', 0, isSecureRequest(req))
      );
      res.status(403).json({
        authenticated: false,
        blocked: true,
        error: BLOCKED_ACCOUNT_ERROR_LAO,
      });
      return;
    }

    const incomingTermsAccepted = body.termsAccepted === true;
    const incomingTermsAcceptedAt =
      typeof body.termsAcceptedAt === 'string'
        ? sanitizeShortString(body.termsAcceptedAt, 64)
        : '';

    if (record) {
      let recordDirty = false;
      if (!record.firebaseUid) {
        record.firebaseUid = verified.uid;
        recordDirty = true;
      }
      if (incomingTermsAccepted && !record.termsAccepted) {
        record.termsAccepted = true;
        record.termsAcceptedAt =
          incomingTermsAcceptedAt || new Date().toISOString();
        recordDirty = true;
      }
      if (recordDirty) {
        record.updatedAt = Date.now();
        savePersistentDb();
      }
    }

    if (!record) {
      const customerId = phonesMatch(verifiedPhone, DEFAULT_SINGLE_ADMIN_PHONE)
        ? DEFAULT_SINGLE_ADMIN_ID
        : generateServerCustomerId();
      const salt = crypto.randomBytes(16).toString('hex');
      const randomSecret = crypto.randomBytes(24).toString('hex');
      record = {
        customerId,
        firebaseUid: verified.uid,
        fullName:
          sanitizeShortString(body.fullName, 120) ||
          verified.name ||
          'Mini Shop Member',
        phone: displayPhone,
        phoneNormalized: verifiedPhone || `fb_${verified.uid}`,
        passwordSalt: salt,
        passwordHashHex: hashPasswordScrypt(randomSecret, salt),
        avatarUrl:
          sanitizeSafeMediaUrl(body.avatarUrl, 500000) ||
          sanitizeSafeMediaUrl(verified.picture, 500),
        otpVerified: true,
        termsAccepted: incomingTermsAccepted,
        termsAcceptedAt: incomingTermsAccepted
          ? incomingTermsAcceptedAt || new Date().toISOString()
          : undefined,
        registeredAt: new Date().toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
        accountState: {
          cart: [],
          welcomeCouponClaimed: false,
          language: sanitizeLanguage(body.language),
          notifications: [],
        },
        updatedAt: Date.now(),
      };
      persistentDb.customers[customerId] = record;
      savePersistentDb();
    }

    const now = Date.now();
    const exp = now + CUSTOMER_SESSION_TTL_MS;
    const token = signCustomerToken({
      customerId: record.customerId,
      phoneNormalized: record.phoneNormalized,
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildCustomerCookieHeader(
        token,
        CUSTOMER_SESSION_TTL_SECONDS,
        isSecureRequest(req)
      )
    );
    const customerShopApps = Object.values(persistentDb.shopApplications || {})
      .filter((a) => a && a.customerId === record!.customerId)
      .sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0));
    res.json({
      authenticated: true,
      token,
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
      orders: getCustomerOrdersSorted(record.customerId),
      shopApplications: customerShopApps,
      shared: sanitizeSharedForViewer(persistentDb.shared, {
        viewerType: 'customer',
        customerId: record.customerId,
      }),
    });
  });

  app.post('/api/customer/register', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const body = req.body as {
      fullName?: unknown;
      phone?: unknown;
      password?: unknown;
      avatarUrl?: unknown;
      language?: unknown;
    };

    const fullName = sanitizeShortString(body.fullName, 120);
    const rawPhone = sanitizeShortString(body.phone, 32);
    const phoneNormalized = normalizePhoneDigits(rawPhone);
    const password =
      typeof body.password === 'string' ? normalizePasswordInput(body.password) : '';
    const avatarUrl = sanitizeSafeMediaUrl(body.avatarUrl, 500000);
    const language = sanitizeLanguage(body.language);

    if (!fullName || phoneNormalized.replace(/\D/g, '').length < 8) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່ ແລະ ເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)',
      });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({
        error: 'ກະລຸນາຕັ້ງລະຫັດຜ່ານຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ',
      });
      return;
    }

    if (isPhoneBlocked(phoneNormalized)) {
      res.status(403).json({
        error: BLOCKED_ACCOUNT_ERROR_LAO,
      });
      return;
    }

    if (findCustomerByNormalizedPhone(phoneNormalized)) {
      res.status(409).json({
        error: 'ເບີໂທລະສັບນີ້ຖືກລົງທະບຽນແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບ',
      });
      return;
    }

    const customerId = phonesMatch(phoneNormalized, DEFAULT_SINGLE_ADMIN_PHONE)
      ? DEFAULT_SINGLE_ADMIN_ID
      : generateServerCustomerId();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasswordScrypt(password, salt);

    const record: StoredCustomerRecord = {
      customerId,
      fullName,
      phone: phoneNormalized,
      phoneNormalized,
      passwordSalt: salt,
      passwordHashHex,
      passwordVault: encryptRecoverablePassword(password),
      avatarUrl,
      otpVerified: true,
      termsAccepted: false,
      registeredAt: new Date().toLocaleString('lo-LA'),
      addresses: [],
      bankAccounts: [],
      accountState: {
        cart: [],
        welcomeCouponClaimed: false,
        language,
        notifications: [],
      },
      updatedAt: Date.now(),
    };

    persistentDb.customers[customerId] = record;
    savePersistentDb();

    const now = Date.now();
    const exp = now + CUSTOMER_SESSION_TTL_MS;
    const token = signCustomerToken({
      customerId,
      phoneNormalized,
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildCustomerCookieHeader(
        token,
        CUSTOMER_SESSION_TTL_SECONDS,
        isSecureRequest(req)
      )
    );
    res.json({
      authenticated: true,
      token,
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
      orders: [],
      shared: sanitizeSharedForViewer(persistentDb.shared, {
        viewerType: 'customer',
        customerId,
      }),
    });
  });

  app.post('/api/customer/login', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isCustomerIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `ລອງເຂົ້າສູ່ລະບົບຜິດຫຼາຍຄັ້ງ ກະລຸນາລໍຖ້າ ${Math.ceil(
          lockedSeconds / 60
        )} ນາທີ`,
      });
      return;
    }

    const body = req.body as {
      phone?: unknown;
      password?: unknown;
      localFallbackProfile?: Record<string, unknown>;
      localFallbackState?: Partial<StoredCustomerState>;
      localFallbackOrders?: Record<string, unknown>[];
    };

    const rawPhone = sanitizeShortString(body.phone, 32);
    const phoneNormalized = normalizePhoneDigits(rawPhone);
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const password = normalizePasswordInput(rawPassword);

    if (!phoneNormalized || !password) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນເບີໂທ ແລະ ລະຫັດຜ່ານໃຫ້ຄົບຖ້ວນ',
      });
      return;
    }

    if (isPhoneBlocked(phoneNormalized)) {
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader('', 0, isSecureRequest(req))
      );
      res.status(403).json({
        authenticated: false,
        blocked: true,
        error: BLOCKED_ACCOUNT_ERROR_LAO,
      });
      return;
    }

    let record = findCustomerByNormalizedPhone(phoneNormalized);

    if (record) {
      if (record.blocked) {
        res.setHeader(
          'Set-Cookie',
          buildCustomerCookieHeader('', 0, isSecureRequest(req))
        );
        res.status(403).json({
          authenticated: false,
          blocked: true,
          error: BLOCKED_ACCOUNT_ERROR_LAO,
        });
        return;
      }
      const candidateHash = hashPasswordScrypt(password, record.passwordSalt);
      let passOk = timingSafeHexEqual(candidateHash, record.passwordHashHex);
      if (!passOk && rawPassword !== password) {
        const legacyHash = hashPasswordScrypt(rawPassword, record.passwordSalt);
        passOk = timingSafeHexEqual(legacyHash, record.passwordHashHex);
      }
      if (!passOk) {
        recordFailedCustomerAttempt(ip);
        res.status(401).json({
          error: 'ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບ ຫຼື ລົງທະບຽນໃໝ່',
        });
        return;
      }
      if (!record.passwordVault) {
        record.passwordVault = encryptRecoverablePassword(rawPassword || password);
        savePersistentDb();
      }
    } else if (
      body.localFallbackProfile &&
      typeof body.localFallbackProfile === 'object'
    ) {
      // Seamless one-time migration of a pre-existing localStorage-only account
      const fallbackPhone = normalizePhoneDigits(
        String(body.localFallbackProfile.phone || '')
      );
      const fallbackPass = String(body.localFallbackProfile.password || '');
      if (
        fallbackPhone === phoneNormalized &&
        fallbackPass.length >= 4 &&
        timingSafeStringEqual(fallbackPass, password)
      ) {
        const requestedId = sanitizeShortString(
          body.localFallbackProfile.customerId,
          64
        );
        const customerId =
          requestedId && !persistentDb.customers[requestedId]
            ? requestedId
            : generateServerCustomerId();
        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHashHex = hashPasswordScrypt(password, salt);

        record = {
          customerId,
          fullName:
            sanitizeShortString(body.localFallbackProfile.fullName, 120) ||
            'Mini Shop Member',
          phone: phoneNormalized,
          phoneNormalized,
          passwordSalt: salt,
          passwordHashHex,
          avatarUrl: sanitizeSafeMediaUrl(
            body.localFallbackProfile.avatarUrl,
            500000
          ),
          avatarFrameColor: sanitizeShortString(
            body.localFallbackProfile.avatarFrameColor,
            64
          ) || undefined,
          otpVerified: true,
          termsAccepted: body.localFallbackProfile.termsAccepted !== false,
          termsAcceptedAt:
            sanitizeShortString(body.localFallbackProfile.termsAcceptedAt, 64) ||
            undefined,
          registeredAt:
            sanitizeShortString(body.localFallbackProfile.registeredAt, 64) ||
            new Date().toLocaleString('lo-LA'),
          addresses: Array.isArray(body.localFallbackProfile.addresses)
            ? body.localFallbackProfile.addresses.slice(0, 3)
            : [],
          bankAccounts: Array.isArray(body.localFallbackProfile.bankAccounts)
            ? body.localFallbackProfile.bankAccounts.slice(0, 1)
            : [],
          accountState: {
            cart: Array.isArray(body.localFallbackState?.cart)
              ? body.localFallbackState.cart.slice(0, 50)
              : [],
            welcomeCouponClaimed: Boolean(
              body.localFallbackState?.welcomeCouponClaimed
            ),
            language: sanitizeLanguage(body.localFallbackState?.language),
            notifications: Array.isArray(body.localFallbackState?.notifications)
              ? body.localFallbackState.notifications.slice(0, 50)
              : [],
          },
          updatedAt: Date.now(),
        };

        persistentDb.customers[customerId] = record;

        if (Array.isArray(body.localFallbackOrders)) {
          for (const rawOrder of body.localFallbackOrders.slice(0, 100)) {
            if (!rawOrder || typeof rawOrder !== 'object') continue;
            const oid = sanitizeShortString(rawOrder.orderId, 64);
            if (!oid || !isSafeObjectKey(oid) || persistentDb.orders[oid]) continue;
            // Never trust client-claimed payment approval on migrated local orders
            persistentDb.orders[oid] = {
              ...rawOrder,
              orderId: oid,
              customerId,
              paymentStatus: 'ລໍຖ້າຊຳລະ',
              paymentApprovalState: 'waiting',
              fulfillmentStage: 'pending_payment',
              paymentSlipUrl: sanitizeSafeMediaUrl(rawOrder.paymentSlipUrl, 800000),
            };
          }
        }
        savePersistentDb();
      }
    }

    if (!record) {
      recordFailedCustomerAttempt(ip);
      res.status(401).json({
        error: 'ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບ ຫຼື ລົງທະບຽນໃໝ່',
      });
      return;
    }

    customerFailedAttempts.delete(ip);
    const now = Date.now();
    const exp = now + CUSTOMER_SESSION_TTL_MS;
    const token = signCustomerToken({
      customerId: record.customerId,
      phoneNormalized: record.phoneNormalized,
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildCustomerCookieHeader(
        token,
        CUSTOMER_SESSION_TTL_SECONDS,
        isSecureRequest(req)
      )
    );
    res.json({
      authenticated: true,
      token,
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
      orders: getCustomerOrdersSorted(record.customerId),
      shared: sanitizeSharedForViewer(persistentDb.shared, {
        viewerType: 'customer',
        customerId: record.customerId,
      }),
    });
  });

  app.post('/api/customer/logout', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      buildCustomerCookieHeader('', 0, isSecureRequest(req))
    );
    res.json({ ok: true });
  });

  app.put('/api/customer/sync', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນບັນທຶກຂໍ້ມູນ' });
      return;
    }

    const record = persistentDb.customers[session.customerId];
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີຜູ້ໃຊ້' });
      return;
    }
    if (record.blocked || isPhoneBlocked(record.phoneNormalized)) {
      res.status(403).json({ error: BLOCKED_ACCOUNT_ERROR_LAO });
      return;
    }

    const body = req.body as {
      profile?: Record<string, unknown>;
      accountState?: Partial<StoredCustomerState>;
    };

    if (body.profile && typeof body.profile === 'object') {
      const p = body.profile;
      const isKycVerifiedLocked = record.kyc?.status === 'verified';

      if (!isKycVerifiedLocked) {
        const nextFullName = sanitizeShortString(p.fullName, 120);
        if (nextFullName) record.fullName = nextFullName;

        if (typeof p.phone === 'string') {
          const nextPhoneNorm = normalizePhoneDigits(p.phone);
          if (nextPhoneNorm.replace(/\D/g, '').length >= 8) {
            const conflict = findCustomerByNormalizedPhone(nextPhoneNorm);
            if (!conflict || conflict.customerId === record.customerId) {
              record.phone = nextPhoneNorm;
              record.phoneNormalized = nextPhoneNorm;
            }
          }
        }

        if (p.avatarUrl !== undefined) {
          record.avatarUrl = sanitizeSafeMediaUrl(p.avatarUrl, 500000);
        }
      }
      if (p.avatarFrameColor !== undefined) {
        record.avatarFrameColor =
          sanitizeShortString(p.avatarFrameColor, 64) || undefined;
      }
      if (typeof p.termsAccepted === 'boolean' && p.termsAccepted) {
        record.termsAccepted = true;
        if (typeof p.termsAcceptedAt === 'string') {
          record.termsAcceptedAt = sanitizeShortString(p.termsAcceptedAt, 64);
        }
      }
      if (Array.isArray(p.addresses)) {
        record.addresses = p.addresses.slice(0, 3);
      }
      if (Array.isArray(p.bankAccounts)) {
        const isLockedByVerifiedKyc =
          record.kyc && record.kyc.status === 'verified' && record.kyc.locked === true;
        if (!isLockedByVerifiedKyc) {
          record.bankAccounts = p.bankAccounts.slice(0, 1);
        }
      }
      // Customers may ONLY spend/deduct existing server-held store credit (never self-mint or increase balance)
      if (typeof p.storeCreditBalance === 'number' && Number.isFinite(p.storeCreditBalance)) {
        const currentBalance =
          typeof record.storeCreditBalance === 'number' && Number.isFinite(record.storeCreditBalance)
            ? Math.max(0, record.storeCreditBalance)
            : 0;
        const requestedBalance = Math.max(0, Math.round(p.storeCreditBalance));
        if (requestedBalance <= currentBalance) {
          record.storeCreditBalance = requestedBalance;
        }
      }
      if (Array.isArray(p.storeCreditHistory)) {
        // Only accept customer-side spend entries if balance actually decreased; preserve server entries
        const serverHistory = Array.isArray(record.storeCreditHistory)
          ? record.storeCreditHistory
          : [];
        const incomingDebitOnly = p.storeCreditHistory
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).type === 'used')
          )
          .slice(0, 50);
        const existingIds = new Set(
          serverHistory
            .map((h) => (h && typeof h === 'object' ? (h as Record<string, unknown>).id : undefined))
            .filter((v): v is string => typeof v === 'string')
        );
        const newDebits = incomingDebitOnly.filter(
          (item) => typeof item.id === 'string' && !existingIds.has(item.id)
        );
        if (newDebits.length > 0) {
          record.storeCreditHistory = [...newDebits, ...serverHistory].slice(0, 100);
        }
      }
      if (Array.isArray(p.savedVoucherCodes)) {
        record.savedVoucherCodes = p.savedVoucherCodes
          .filter((c): c is string => typeof c === 'string')
          .slice(0, 50);
      }
      if (Array.isArray(p.usedVoucherCodes)) {
        record.usedVoucherCodes = p.usedVoucherCodes
          .filter((c): c is string => typeof c === 'string')
          .slice(0, 100);
      }
      if (p.kyc && typeof p.kyc === 'object' && !Array.isArray(p.kyc)) {
        // Protect Admin-approved (verified) KYC AND prevent customers from self-approving KYC
        const serverKycStatus = record.kyc?.status;
        const incomingKyc = p.kyc as Record<string, unknown>;
        if (serverKycStatus !== 'verified') {
          const sanitizedKyc: Record<string, unknown> = {
            ...incomingKyc,
            status: 'pending',
            locked: false,
            approvedAt: undefined,
            reviewedBy: undefined,
            verifiedAt: undefined,
          };
          if (incomingKyc.frontImageUrl !== undefined) {
            sanitizedKyc.frontImageUrl = sanitizeSafeMediaUrl(incomingKyc.frontImageUrl, 1_500_000);
          }
          if (incomingKyc.backImageUrl !== undefined) {
            sanitizedKyc.backImageUrl = sanitizeSafeMediaUrl(incomingKyc.backImageUrl, 1_500_000);
          }
          if (incomingKyc.selfieImageUrl !== undefined) {
            sanitizedKyc.selfieImageUrl = sanitizeSafeMediaUrl(incomingKyc.selfieImageUrl, 1_500_000);
          }
          record.kyc = sanitizedKyc;
        }
      }
    }

    if (body.accountState && typeof body.accountState === 'object') {
      const s = body.accountState;
      const existingNotifs = Array.isArray(record.accountState.notifications)
        ? (record.accountState.notifications as Array<{ id?: unknown }>)
        : [];
      let mergedNotifications = record.accountState.notifications;
      if (Array.isArray(s.notifications)) {
        const incomingNotifs = s.notifications as Array<{ id?: unknown }>;
        const incomingIds = new Set(
          incomingNotifs.map((n) => (typeof n?.id === 'string' ? n.id : '')).filter(Boolean)
        );
        // Preserve any server-pushed KYC & Shop Application notifications not yet synced to client
        const serverOnlyNotifs = existingNotifs.filter(
          (n) =>
            typeof n?.id === 'string' &&
            (n.id.startsWith('KYC-') || n.id.startsWith('SHOPAPP-')) &&
            !incomingIds.has(n.id)
        );
        mergedNotifications = [...serverOnlyNotifs, ...incomingNotifs].slice(0, 50);
      }

      record.accountState = {
        cart: Array.isArray(s.cart)
          ? s.cart.slice(0, 50)
          : record.accountState.cart,
        welcomeCouponClaimed:
          typeof s.welcomeCouponClaimed === 'boolean'
            ? s.welcomeCouponClaimed
            : record.accountState.welcomeCouponClaimed,
        language:
          s.language !== undefined
            ? sanitizeLanguage(s.language)
            : record.accountState.language,
        notifications: mergedNotifications,
      };
    }

    record.updatedAt = Date.now();
    savePersistentDb();
    res.json({
      ok: true,
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
    });
  });

  // Track customer voucher claim / usage into shared vouchers registry
  app.post('/api/customer/vouchers/track', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    const record = persistentDb.customers[session.customerId];
    if (!record || record.blocked) {
      res.status(403).json({ error: BLOCKED_ACCOUNT_ERROR_LAO });
      return;
    }

    const body = req.body as {
      action?: unknown;
      code?: unknown;
      orderId?: unknown;
      discountApplied?: unknown;
    };
    const action = body.action === 'use' ? 'use' : 'claim';
    const rawCode = sanitizeShortString(body.code, 64).toLowerCase();
    if (!rawCode) {
      res.status(400).json({ error: 'ບໍ່ພົບລະຫັດບັດສ່ວນຫຼຸດ' });
      return;
    }

    const vouchers = Array.isArray(persistentDb.shared.vouchers)
      ? (persistentDb.shared.vouchers as Array<Record<string, unknown>>)
      : [];
    const nowTs = Date.now();
    const nowStr = new Date(nowTs).toLocaleString('lo-LA');

    let changed = false;
    const nextVouchers = vouchers.map((v) => {
      if (!v || typeof v.code !== 'string' || v.code.toLowerCase() !== rawCode) {
        return v;
      }
      changed = true;
      if (action === 'claim') {
        const existingClaims = Array.isArray(v.claimedBy)
          ? (v.claimedBy as Array<Record<string, unknown>>)
          : [];
        const already = existingClaims.some((c) => c?.customerId === record.customerId);
        if (already) return v;
        return {
          ...v,
          claimedBy: [
            {
              customerId: record.customerId,
              customerName: record.fullName,
              customerPhone: record.phone,
              customerAvatarUrl: record.avatarUrl,
              claimedAt: nowStr,
              claimedTimestamp: nowTs,
            },
            ...existingClaims,
          ].slice(0, 200),
        };
      }
      const orderId = sanitizeShortString(body.orderId, 64) || '-';
      const existingUses = Array.isArray(v.usedBy)
        ? (v.usedBy as Array<Record<string, unknown>>)
        : [];
      const alreadyUsedForOrder = existingUses.some(
        (u) => u?.orderId === orderId && u?.customerId === record.customerId
      );
      if (alreadyUsedForOrder) return v;
      return {
        ...v,
        usedCount: Math.max(Number(v.usedCount || 0) + 1, existingUses.length + 1),
        usedBy: [
          {
            customerId: record.customerId,
            customerName: record.fullName,
            customerPhone: record.phone,
            customerAvatarUrl: record.avatarUrl,
            orderId,
            usedAt: nowStr,
            usedTimestamp: nowTs,
            discountApplied:
              typeof body.discountApplied === 'number'
                ? Math.max(0, body.discountApplied)
                : Number(v.discountAmount || 0),
          },
          ...existingUses,
        ].slice(0, 200),
      };
    });

    if (changed) {
      persistentDb.shared.vouchers = nextVouchers;
      savePersistentDb();
    }
    res.json({
      ok: true,
      vouchers: sanitizeVouchersForViewer(persistentDb.shared.vouchers || [], {
        viewerType: 'customer',
        customerId: record.customerId,
      }),
    });
  });

  app.post('/api/customer/orders', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນທຳລາຍການສັ່ງຊື້' });
      return;
    }

    const body = req.body as { order?: Record<string, unknown> };
    const incoming = body.order;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'ຂໍ້ມູນອໍເດີ້ບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const orderId = sanitizeShortString(incoming.orderId, 64);
    if (!orderId || !isSafeObjectKey(orderId)) {
      res.status(400).json({ error: 'ບໍ່ພົບລະຫັດອໍເດີ້' });
      return;
    }

    const existing = persistentDb.orders[orderId];
    if (existing && existing.customerId !== session.customerId) {
      res.status(403).json({ error: 'ບໍ່ມີສິດແກ້ໄຂອໍເດີ້ຂອງຜູ້ອື່ນ' });
      return;
    }

    if (!existing) {
      // New customer order: server enforces unpaid initial status (cannot self-approve)
      persistentDb.orders[orderId] = {
        ...incoming,
        orderId,
        customerId: session.customerId,
        paymentStatus: 'ລໍຖ້າຊຳລະ',
        paymentApprovalState: 'waiting',
        fulfillmentStage: 'pending_payment',
        paymentSlipUrl: sanitizeSafeMediaUrl(incoming.paymentSlipUrl, 800000),
      };
    } else {
      // Existing order update by owner: preserve Admin-authoritative payment fields
      const merged: Record<string, unknown> = { ...existing };

      if (existing.paymentStatus !== 'ຈ່າຍແລ້ວ') {
        if (incoming.paymentSlipUrl !== undefined) {
          merged.paymentSlipUrl = sanitizeSafeMediaUrl(
            incoming.paymentSlipUrl,
            800000
          );
        }
        if (typeof incoming.paymentSlipNote === 'string') {
          merged.paymentSlipNote = incoming.paymentSlipNote.slice(0, 300);
        }
        if (incoming.paymentApprovalState === 'waiting') {
          merged.paymentApprovalState = 'waiting';
          merged.paymentRejectedAt = undefined;
          if (typeof incoming.paymentExpiresAt === 'number') {
            merged.paymentExpiresAt = incoming.paymentExpiresAt;
          }
        }
      } else {
        // Already paid: customer may confirm receipt ('delivered') or submit review
        if (incoming.fulfillmentStage === 'delivered') {
          merged.fulfillmentStage = 'delivered';
          merged.trackingStatus = 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ';
          if (typeof incoming.deliveredAt === 'string') {
            merged.deliveredAt = incoming.deliveredAt.slice(0, 64);
          }
        }
        if (incoming.review && typeof incoming.review === 'object') {
          merged.review = incoming.review;
        }
      }

      if (typeof incoming.gmailAlertSent === 'boolean') {
        merged.gmailAlertSent = incoming.gmailAlertSent;
      }

      persistentDb.orders[orderId] = merged;
    }

    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');
    res.json({ ok: true, order: persistentDb.orders[orderId] });
  });

  app.delete('/api/customer/orders/:orderId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    const existing = persistentDb.orders[orderId];
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.customerId !== session.customerId) {
      res.status(403).json({ error: 'ບໍ່ມີສິດລຶບອໍເດີ້ຂອງຜູ້ອື່ນ' });
      return;
    }
    if (existing.paymentStatus === 'ຈ່າຍແລ້ວ') {
      res.status(400).json({ error: 'ບໍ່ສາມາດລຶບອໍເດີ້ທີ່ຊຳລະເງິນແລ້ວໄດ້' });
      return;
    }

    delete persistentDb.orders[orderId];
    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN-ONLY CROSS-DEVICE SYNC ROUTES
  // =========================================================================

  app.get('/api/admin/sync', (req, res) => {
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const isShopOwner = session.role === 'shop_owner';
    const scopedStoreId = session.storeId || '';

    if (purgeGhostGoogleAdminCustomers()) {
      savePersistentDb();
    }

    const customers = isShopOwner
      ? []
      : Object.values(persistentDb.customers)
          .filter((c) => !isGhostBootstrappedGoogleCustomerRecord(c))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .map(toPublicCustomerProfile);

    const allOrders = Object.values(persistentDb.orders).sort(
      (a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0)
    );
    const orders = isShopOwner
      ? allOrders.filter((o) => orderMatchesStore(o, scopedStoreId))
      : allOrders;

    const adminExpenses = isShopOwner
      ? persistentDb.adminExpenses.filter((e) => e.storeId === scopedStoreId)
      : persistentDb.adminExpenses;

    const shopApplications = isShopOwner
      ? []
      : Object.values(persistentDb.shopApplications || {}).sort(
          (a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0)
        );

    ensureUserStoresFromServerRecords();

    res.json({
      customers,
      orders,
      shared: sanitizeSharedForViewer(persistentDb.shared, {
        viewerType: isShopOwner ? 'shop_owner' : 'admin',
        storeId: isShopOwner ? scopedStoreId : undefined,
      }),
      adminExpenses,
      shopApplications,
    });
  });

  app.put('/api/admin/orders/:orderId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    const body = req.body as { order?: Record<string, unknown> };
    if (!orderId || !isSafeObjectKey(orderId) || !body.order || typeof body.order !== 'object') {
      res.status(400).json({ error: 'ຂໍ້ມູນອໍເດີ້ບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const existing = persistentDb.orders[orderId];
    if (session.role === 'shop_owner') {
      if (!session.storeId || !existing || !orderMatchesStore(existing, session.storeId)) {
        res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານສາມາດຈັດການໄດ້ສະເພາະອໍເດີ້ຂອງຮ້ານຕົນເອງເທົ່ານັ້ນ' });
        return;
      }
      // Preserve immutable ownership/order financials when updated by shop_owner
      const mergedShopOrder: Record<string, unknown> = {
        ...existing,
        ...body.order,
        orderId,
        customerId: existing.customerId,
        items: existing.items,
        subtotal: existing.subtotal,
        total: existing.total,
        storeCreditUsed: existing.storeCreditUsed,
        voucherCodeUsed: existing.voucherCodeUsed,
        voucherDiscountAmount: existing.voucherDiscountAmount,
      };
      if (body.order.shippingBillImageUrl !== undefined) {
        mergedShopOrder.shippingBillImageUrl = sanitizeSafeShippingBillUrl(
          body.order.shippingBillImageUrl,
          4_200_000
        );
      }
      if (body.order.paymentSlipUrl !== undefined) {
        mergedShopOrder.paymentSlipUrl = sanitizeSafeMediaUrl(
          body.order.paymentSlipUrl,
          800000
        );
      }
      persistentDb.orders[orderId] = mergedShopOrder;
    } else {
      const mergedAdminOrder: Record<string, unknown> = {
        ...(existing || {}),
        ...body.order,
        orderId,
      };
      if (body.order.shippingBillImageUrl !== undefined) {
        mergedAdminOrder.shippingBillImageUrl = sanitizeSafeShippingBillUrl(
          body.order.shippingBillImageUrl,
          4_200_000
        );
      }
      if (body.order.paymentSlipUrl !== undefined) {
        mergedAdminOrder.paymentSlipUrl = sanitizeSafeMediaUrl(
          body.order.paymentSlipUrl,
          800000
        );
      }
      persistentDb.orders[orderId] = mergedAdminOrder;
    }
    const prevStage = String(existing?.fulfillmentStage || '');
    const savedOrder = persistentDb.orders[orderId] || {};
    const nextStage = String(savedOrder.fulfillmentStage || '');
    const isPhysicalOrder = savedOrder.orderType !== 'game_topup';
    const hasAssignedRider = Boolean(savedOrder.riderId);
    if (
      isPhysicalOrder &&
      !hasAssignedRider &&
      nextStage !== prevStage &&
      (nextStage === 'packing' || nextStage === 'shipping')
    ) {
      const destSummary = [savedOrder.province, savedOrder.district, savedOrder.branchName || savedOrder.shippingBranch]
        .filter((v) => typeof v === 'string' && v.trim())
        .join(' · ');
      void sendPushToRiderDevices({
        title: `🛵 ມີງານຈັດສົ່ງໃໝ່ #${orderId}`,
        body: destSummary
          ? `ປາຍທາງ: ${destSummary} · ແຕະເພື່ອຮັບງານຈັດສົ່ງ`
          : `ອໍເດີ້ #${orderId} ພ້ອມຈັດສົ່ງແລ້ວ · ແຕະເພື່ອຮັບງານ`,
        url: '/rider',
        tag: `rider-job-ready-${orderId}`,
        data: { orderId, stage: nextStage },
      }).catch(() => undefined);
    }
    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');
    res.json({ ok: true, order: persistentDb.orders[orderId] });
  });

  function sanitizeGameTopUpItemsList(rawList: unknown[]) {
    return rawList
      .slice(0, 200)
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .filter((raw) => !isRemovedSampleGameItemServer(raw))
      .map((raw, idx) => {
        const id =
          sanitizeShortString(raw.id, 80).replace(/[^a-zA-Z0-9_-]/g, '') ||
          `game-${Date.now()}-${idx}`;
        const name = sanitizeShortString(raw.name, 120);
        if (!name) return null;
        const regularPriceNum = Number(raw.regularPrice);
        const promoPriceNum = Number(raw.promoPrice);
        const stockNum = Number(raw.stock);
        const image = sanitizeSafeMediaUrl(raw.image, 900000);
        const logoUrl = sanitizeSafeMediaUrl(raw.logoUrl, 500000);
        const storeId = sanitizeShortString(raw.storeId, 80) || undefined;
        const storeName = sanitizeShortString(raw.storeName, 120) || undefined;
        const storeLogoUrl = sanitizeSafeMediaUrl(raw.storeLogoUrl, 500000) || undefined;

        const rawPackages = Array.isArray(raw.packages) ? raw.packages : [];
        const packages = rawPackages
          .slice(0, 40)
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((pkg, pIdx) => {
            const pkgName = sanitizeShortString(pkg.name, 120);
            const amountLabel = sanitizeShortString(pkg.amountLabel, 120);
            if (!pkgName && !amountLabel) return null;
            const pPrice = Number(pkg.price);
            const pCost = Number(pkg.costPrice);
            const pPromo = Number(pkg.promoPrice);
            const pStock = Number(pkg.stock);
            const pkgImageUrl = sanitizeSafeMediaUrl(pkg.imageUrl, 600000) || undefined;
            return {
              id:
                sanitizeShortString(pkg.id, 80).replace(/[^a-zA-Z0-9_-]/g, '') ||
                `pkg-${Date.now()}-${pIdx}`,
              name: pkgName || amountLabel,
              amountLabel: amountLabel || pkgName,
              ...(Number.isFinite(pCost) && pCost >= 0
                ? { costPrice: Math.min(Math.round(pCost), 1_000_000_000) }
                : {}),
              price:
                Number.isFinite(pPrice) && pPrice >= 0
                  ? Math.min(Math.round(pPrice), 1_000_000_000)
                  : 0,
              ...(Number.isFinite(pPromo) && pPromo > 0
                ? { promoPrice: Math.min(Math.round(pPromo), 1_000_000_000) }
                : {}),
              ...(sanitizeShortString(pkg.promoDetails, 300)
                ? { promoDetails: sanitizeShortString(pkg.promoDetails, 300) }
                : {}),
              ...(pkgImageUrl ? { imageUrl: pkgImageUrl } : {}),
              ...(Number.isFinite(pStock) && pStock >= 0
                ? { stock: Math.min(Math.round(pStock), 1_000_000) }
                : {}),
            };
          })
          .filter((p): p is NonNullable<typeof p> => p !== null);

        const rawCustomFields = Array.isArray(raw.customFields) ? raw.customFields : [];
        const customFields = rawCustomFields
          .slice(0, 15)
          .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
          .map((f, fIdx) => {
            const label = sanitizeShortString(f.label, 120);
            if (!label) return null;
            const key =
              sanitizeShortString(f.key, 60).replace(/[^a-zA-Z0-9_-]/g, '') ||
              `field_${fIdx + 1}`;
            const fieldType =
              f.fieldType === 'number' || f.fieldType === 'tel' ? f.fieldType : 'text';
            return {
              id: sanitizeShortString(f.id, 60) || `cf-${Date.now()}-${fIdx}`,
              key,
              label,
              placeholder: sanitizeShortString(f.placeholder, 160),
              required: f.required !== false,
              fieldType,
            };
          })
          .filter((f): f is NonNullable<typeof f> => f !== null);

        return {
          id,
          name,
          currencyName: sanitizeShortString(raw.currencyName, 80) || 'ເພັດ / ຄູປອງ',
          discountBadge: sanitizeShortString(raw.discountBadge, 60) || 'ໂປຣໂມຊັນ',
          headline: sanitizeShortString(raw.headline, 160) || `ເຕີມເກມ ${name}`,
          subtitle: sanitizeShortString(raw.subtitle, 220),
          description: sanitizeShortString(raw.description, 600),
          regularPrice:
            Number.isFinite(regularPriceNum) && regularPriceNum >= 0
              ? Math.min(Math.round(regularPriceNum), 1_000_000_000)
              : 0,
          promoPrice:
            Number.isFinite(promoPriceNum) && promoPriceNum >= 0
              ? Math.min(Math.round(promoPriceNum), 1_000_000_000)
              : 0,
          stock:
            Number.isFinite(stockNum) && stockNum >= 0
              ? Math.min(Math.round(stockNum), 1_000_000)
              : 0,
          image: image || '/assets/aistudio/images_2c6022ae.jpg',
          ...(logoUrl ? { logoUrl } : {}),
          logoBgClass: sanitizeShortString(raw.logoBgClass, 60) || 'bg-slate-900',
          logoImgClass: sanitizeShortString(raw.logoImgClass, 60) || 'object-cover',
          gradient:
            sanitizeShortString(raw.gradient, 100) ||
            'from-[#0F172A] via-[#1E3A8A] to-[#0284C7]',
          accentColor: sanitizeShortString(raw.accentColor, 60) || 'text-cyan-200',
          isCustom: Boolean(raw.isCustom),
          ...(raw.paused ? { paused: true } : {}),
          ...(storeId ? { storeId } : {}),
          ...(storeName ? { storeName } : {}),
          ...(storeLogoUrl ? { storeLogoUrl } : {}),
          ...(customFields.length > 0 ? { customFields } : {}),
          ...(packages.length > 0 ? { packages } : {}),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  app.put('/api/admin/storefront', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const body = req.body as SharedStorefrontDb;

    if (session.role === 'shop_owner') {
      const ownStoreId = session.storeId;
      if (!ownStoreId) {
        res.status(403).json({ error: 'ບໍ່ພົບຮ້ານຄ້າທີ່ຜູກກັບບັນຊີເຈົ້າຂອງຮ້ານນີ້' });
        return;
      }
      const ownShopType = session.shopType || resolveStoreTypeFromShared(ownStoreId);

      // Shop owner can update ONLY their own store profile (cannot delete store, edit other stores, or change shopType)
      if (Array.isArray(body.stores)) {
        const incomingOwnStore = (body.stores as Array<Record<string, unknown>>).find(
          (s) => s && s.id === ownStoreId
        );
        if (incomingOwnStore) {
          const existingStores = Array.isArray(persistentDb.shared.stores)
            ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
            : [];
          const prevOwn = existingStores.find((s) => s && s.id === ownStoreId);
          const lockedOwnStore: Record<string, unknown> = {
            ...incomingOwnStore,
            id: ownStoreId,
            shopType: ownShopType,
            shopCode: prevOwn?.shopCode || incomingOwnStore.shopCode,
          };
          const hasExisting = Boolean(prevOwn);
          persistentDb.shared.stores = hasExisting
            ? existingStores.map((s) => (s && s.id === ownStoreId ? lockedOwnStore : s))
            : [...existingStores, lockedOwnStore];
        }
      }

      if (ownShopType === 'game_topup') {
        // Game Top-Up shop owner manages ONLY their own gameTopUps (never general products)
        if (Array.isArray(body.gameTopUps)) {
          const existingGames = Array.isArray(persistentDb.shared.gameTopUps)
            ? (persistentDb.shared.gameTopUps as Array<Record<string, unknown>>)
            : [];
          const otherGames = existingGames.filter((g) => g && g.storeId !== ownStoreId);
          const ownIncomingRaw = (body.gameTopUps as Array<Record<string, unknown>>)
            .filter((g) => g && g.storeId === ownStoreId)
            .map((g) => ({ ...g, storeId: ownStoreId }));
          const sanitizedOwn = sanitizeGameTopUpItemsList(ownIncomingRaw);
          persistentDb.shared.gameTopUps = [...sanitizedOwn, ...otherGames].slice(0, 80);
        }
      } else {
        // General shop owner manages ONLY general products belonging to their own store
        if (Array.isArray(body.products)) {
          const existingProducts = Array.isArray(persistentDb.shared.products)
            ? (persistentDb.shared.products as Array<Record<string, unknown>>)
            : [];
          const otherStoreProducts = existingProducts.filter(
            (p) => p && p.storeId !== ownStoreId
          );
          const incomingOwnProducts = (body.products as Array<Record<string, unknown>>)
            .filter((p) => p && p.storeId === ownStoreId)
            .slice(0, 300);
          persistentDb.shared.products = [...incomingOwnProducts, ...otherStoreProducts].slice(
            0,
            500
          );
        }
      }
      savePersistentDb();
      broadcastRealtimeEvent(ownShopType === 'game_topup' ? 'game_topups_updated' : 'storefront_updated');
      res.json({
        ok: true,
        shared: sanitizeSharedForViewer(persistentDb.shared, {
          viewerType: 'shop_owner',
          storeId: ownStoreId,
        }),
      });
      return;
    }

    const deletedSet = new Set(
      Array.isArray(persistentDb.shared.deletedStoreIds)
        ? persistentDb.shared.deletedStoreIds
            .map((id) => String(id || '').trim())
            .filter(Boolean)
        : []
    );
    const incomingDeletedIds = new Set<string>();
    if (Array.isArray(body.deletedStoreIds)) {
      for (const rawId of body.deletedStoreIds) {
        const cleanId = sanitizeShortString(rawId, 120);
        if (cleanId) {
          deletedSet.add(cleanId);
          incomingDeletedIds.add(cleanId);
        }
      }
    }
    if (incomingDeletedIds.size > 0 && persistentDb.managedAdmins) {
      let removedLinkedAdmin = false;
      for (const [accId, acc] of Object.entries(persistentDb.managedAdmins)) {
        if (
          acc &&
          acc.role === 'shop_owner' &&
          acc.storeId &&
          incomingDeletedIds.has(String(acc.storeId).trim()) &&
          !isProtectedAdminAccount(accId, acc)
        ) {
          delete persistentDb.managedAdmins[accId];
          removedLinkedAdmin = true;
        }
      }
      if (removedLinkedAdmin) {
        broadcastRealtimeEvent('managed_admins_updated');
      }
    }
    if (Array.isArray(body.stores)) {
      for (const s of body.stores) {
        const sid =
          s && typeof s === 'object'
            ? String((s as Record<string, unknown>).id || '').trim()
            : '';
        if (sid) deletedSet.delete(sid);
      }
      persistentDb.shared.stores = body.stores
        .filter((s) => {
          const sid =
            s && typeof s === 'object'
              ? String((s as Record<string, unknown>).id || '').trim()
              : '';
          return !sid || !deletedSet.has(sid);
        })
        .slice(0, 200);
    } else if (deletedSet.size > 0 && Array.isArray(persistentDb.shared.stores)) {
      persistentDb.shared.stores = persistentDb.shared.stores.filter((s) => {
        const sid =
          s && typeof s === 'object'
            ? String((s as Record<string, unknown>).id || '').trim()
            : '';
        return !sid || !deletedSet.has(sid);
      });
    }
    persistentDb.shared.deletedStoreIds = Array.from(deletedSet).slice(-500);
    if (Array.isArray(body.products)) {
      persistentDb.shared.products = body.products.slice(0, 500);
      if (!Array.isArray(body.stores)) {
        ensureUserStoresFromServerRecords();
      }
    }
    if (body.bankSettings && typeof body.bankSettings === 'object') {
      const rawBank = body.bankSettings as Record<string, unknown>;
      const validBankIds = new Set(['bcel_one', 'ldb', 'jdb', 'indochina']);
      const defaultBankNames: Record<string, string> = {
        bcel_one: 'BCEL One',
        ldb: 'LDB',
        jdb: 'JDB',
        indochina: 'INDOCHINA',
      };
      const updatedAtLabel =
        sanitizeShortString(rawBank.updatedAt, 64) ||
        new Date().toLocaleString('lo-LA');

      if (Array.isArray(rawBank.accounts)) {
        const seen = new Set<string>();
        const cleanAccounts: Array<Record<string, unknown>> = [];
        for (const entry of rawBank.accounts) {
          if (!entry || typeof entry !== 'object') continue;
          const item = entry as Record<string, unknown>;
          const id =
            typeof item.bankId === 'string' && validBankIds.has(item.bankId)
              ? item.bankId
              : '';
          if (!id || seen.has(id)) continue;
          const accName = sanitizeShortString(item.accountName, 120);
          const accNum = sanitizeShortString(item.accountNumber, 64).replace(
            /[^0-9]/g,
            ''
          );
          if (!accName || accNum.length < 6) continue;
          const bName = sanitizeShortString(item.bankName, 80);
          const qrUrl = sanitizeSafeMediaUrl(item.qrCodeImageUrl, 280000);
          seen.add(id);
          cleanAccounts.push({
            bankId: id,
            bankName: bName || defaultBankNames[id] || 'BCEL One',
            accountName: accName,
            accountNumber: accNum,
            ...(qrUrl ? { qrCodeImageUrl: qrUrl } : { qrCodeImageUrl: '' }),
            isConfigured: true,
            updatedAt:
              sanitizeShortString(item.updatedAt, 64) || updatedAtLabel,
          });
          if (cleanAccounts.length >= 4) break;
        }
        const primary = cleanAccounts[0];
        persistentDb.shared.bankSettings = {
          bankId: primary ? primary.bankId : 'bcel_one',
          bankName: primary ? primary.bankName : 'BCEL One',
          accountName: primary ? primary.accountName : '',
          accountNumber: primary ? primary.accountNumber : '',
          qrCodeImageUrl: primary ? primary.qrCodeImageUrl : '',
          isConfigured: Boolean(primary),
          accounts: cleanAccounts,
          updatedAt: updatedAtLabel,
        };
      } else {
        const bankId =
          typeof rawBank.bankId === 'string' && validBankIds.has(rawBank.bankId)
            ? rawBank.bankId
            : 'bcel_one';
        const accountName = sanitizeShortString(rawBank.accountName, 120);
        const accountNumber = sanitizeShortString(rawBank.accountNumber, 64).replace(
          /[^0-9]/g,
          ''
        );
        const bankName = sanitizeShortString(rawBank.bankName, 80);
        const qrCodeImageUrl = sanitizeSafeMediaUrl(rawBank.qrCodeImageUrl, 800000);
        const isConfigured = Boolean(accountName && accountNumber.length >= 6);
        persistentDb.shared.bankSettings = {
          bankId,
          bankName: bankName || defaultBankNames[bankId] || 'BCEL One',
          accountName,
          accountNumber,
          ...(qrCodeImageUrl ? { qrCodeImageUrl } : {}),
          isConfigured,
          accounts: isConfigured
            ? [
                {
                  bankId,
                  bankName: bankName || defaultBankNames[bankId] || 'BCEL One',
                  accountName,
                  accountNumber,
                  qrCodeImageUrl: qrCodeImageUrl || '',
                  isConfigured: true,
                  updatedAt: updatedAtLabel,
                },
              ]
            : [],
          updatedAt: updatedAtLabel,
        };
      }
    }
    if (body.chats && typeof body.chats === 'object') {
      persistentDb.shared.chats = body.chats;
    }
    if (Array.isArray(body.vouchers)) {
      persistentDb.shared.vouchers = body.vouchers.slice(0, 300);
    }
    if (Array.isArray(body.gameTopUps)) {
      persistentDb.shared.gameTopUps = sanitizeGameTopUpItemsList(body.gameTopUps);
    }
    savePersistentDb();
    broadcastRealtimeEvent(Array.isArray(body.gameTopUps) ? 'game_topups_updated' : 'storefront_updated');
    res.json({ ok: true, shared: persistentDb.shared });
  });

  app.post('/api/admin/expenses', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const body = req.body as {
      id?: unknown;
      title?: unknown;
      category?: unknown;
      amount?: unknown;
      note?: unknown;
      createdAt?: unknown;
      timestamp?: unknown;
      relatedOrderId?: unknown;
      storeId?: unknown;
      storeName?: unknown;
    };

    const title = sanitizeShortString(body.title, 160);
    const allowedCategories = new Set([
      'shipping',
      'supplier',
      'packaging',
      'marketing',
      'other',
    ]);
    const category =
      typeof body.category === 'string' && allowedCategories.has(body.category)
        ? (body.category as StoredAdminExpense['category'])
        : 'other';
    const amount = Number(body.amount);
    if (!title || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) {
      res.status(400).json({ error: 'ກະລຸນາປ້ອນຊື່ລາຍການ ແລະ ຈຳນວນເງິນລາຍຈ່າຍໃຫ້ຖືກຕ້ອງ' });
      return;
    }

    const storeId =
      session.role === 'shop_owner'
        ? session.storeId
        : sanitizeShortString(body.storeId, 80) || undefined;
    const storeName =
      resolveStoreNameFromShared(storeId) ||
      (session.role === 'shop_owner'
        ? session.storeName
        : sanitizeShortString(body.storeName, 120) || undefined);

    const requestedId = sanitizeShortString(body.id, 64);
    const existingWithId = requestedId
      ? persistentDb.adminExpenses.find((e) => e.id === requestedId)
      : undefined;
    if (
      existingWithId &&
      session.role === 'shop_owner' &&
      existingWithId.storeId !== session.storeId
    ) {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ສາມາດແກ້ໄຂລາຍຈ່າຍຂອງຮ້ານອື່ນໄດ້' });
      return;
    }

    const id =
      requestedId && isSafeObjectKey(requestedId)
        ? requestedId
        : `EXP-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const entry: StoredAdminExpense = {
      id,
      title,
      category,
      amount: Math.round(amount),
      note: sanitizeShortString(body.note, 300) || undefined,
      createdAt:
        sanitizeShortString(body.createdAt, 64) || new Date().toLocaleString('lo-LA'),
      timestamp:
        typeof body.timestamp === 'number' && Number.isFinite(body.timestamp)
          ? body.timestamp
          : Date.now(),
      relatedOrderId: sanitizeShortString(body.relatedOrderId, 64) || undefined,
      storeId,
      storeName,
    };

    persistentDb.adminExpenses = [
      entry,
      ...persistentDb.adminExpenses.filter((e) => e.id !== entry.id),
    ].slice(0, 500);
    savePersistentDb();
    const scopedExpenses =
      session.role === 'shop_owner'
        ? persistentDb.adminExpenses.filter((e) => e.storeId === session.storeId)
        : persistentDb.adminExpenses;
    res.json({ ok: true, expense: entry, adminExpenses: scopedExpenses });
  });

  app.put('/api/admin/expenses/:expenseId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const expenseId = sanitizeShortString(req.params.expenseId, 64);
    const existing = persistentDb.adminExpenses.find((e) => e.id === expenseId);
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບລາຍການລາຍຈ່າຍທີ່ຕ້ອງການແກ້ໄຂ' });
      return;
    }

    if (session.role === 'shop_owner' && existing.storeId !== session.storeId) {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານສາມາດແກ້ໄຂໄດ້ສະເພາະລາຍການຂອງຮ້ານຕົນເອງເທົ່ານັ້ນ' });
      return;
    }

    const body = req.body as {
      title?: unknown;
      category?: unknown;
      amount?: unknown;
      note?: unknown;
      storeId?: unknown;
      storeName?: unknown;
    };

    const allowedCategories = new Set([
      'shipping',
      'supplier',
      'packaging',
      'marketing',
      'other',
    ]);
    const nextTitle = sanitizeShortString(body.title, 160) || existing.title;
    const nextCategory =
      typeof body.category === 'string' && allowedCategories.has(body.category)
        ? (body.category as StoredAdminExpense['category'])
        : existing.category;
    const nextAmount = Number(body.amount);
    if (!Number.isFinite(nextAmount) || nextAmount <= 0 || nextAmount > 1_000_000_000_000) {
      res.status(400).json({ error: 'ຈຳນວນເງິນບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const nextStoreId =
      session.role === 'shop_owner'
        ? session.storeId
        : body.storeId !== undefined
        ? sanitizeShortString(body.storeId, 80) || undefined
        : existing.storeId;

    const updated: StoredAdminExpense = {
      ...existing,
      title: nextTitle,
      category: nextCategory,
      amount: Math.round(nextAmount),
      note: body.note !== undefined ? sanitizeShortString(body.note, 300) || undefined : existing.note,
      storeId: nextStoreId,
      storeName:
        resolveStoreNameFromShared(nextStoreId) ||
        (body.storeName !== undefined
          ? sanitizeShortString(body.storeName, 120) || undefined
          : existing.storeName),
    };

    persistentDb.adminExpenses = persistentDb.adminExpenses.map((e) =>
      e.id === expenseId ? updated : e
    );
    savePersistentDb();
    const scopedExpenses =
      session.role === 'shop_owner'
        ? persistentDb.adminExpenses.filter((e) => e.storeId === session.storeId)
        : persistentDb.adminExpenses;
    res.json({ ok: true, expense: updated, adminExpenses: scopedExpenses });
  });

  app.delete('/api/admin/expenses/:expenseId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const expenseId = sanitizeShortString(req.params.expenseId, 64);
    if (!expenseId) {
      res.status(400).json({ error: 'ບໍ່ພົບລະຫັດລາຍການລາຍຈ່າຍ' });
      return;
    }

    const existing = persistentDb.adminExpenses.find((e) => e.id === expenseId);
    if (existing && session.role === 'shop_owner' && existing.storeId !== session.storeId) {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານສາມາດລົບໄດ້ສະເພາະລາຍການຂອງຮ້ານຕົນເອງເທົ່ານັ້ນ' });
      return;
    }

    persistentDb.adminExpenses = persistentDb.adminExpenses.filter(
      (e) => e.id !== expenseId
    );
    savePersistentDb();
    const scopedExpenses =
      session.role === 'shop_owner'
        ? persistentDb.adminExpenses.filter((e) => e.storeId === session.storeId)
        : persistentDb.adminExpenses;
    res.json({ ok: true, adminExpenses: scopedExpenses });
  });

  // Admin-Only: Register new customer directly from backend (blocked for shop_owner)
  app.post('/api/admin/customers', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດລົງທະບຽນ ຫຼື ຈັດການຂໍ້ມູນລູກຄ້າ' });
      return;
    }

    const body = req.body as {
      fullName?: unknown;
      phone?: unknown;
      password?: unknown;
      avatarUrl?: unknown;
      addresses?: unknown;
      bankAccounts?: unknown;
      storeCreditBalance?: unknown;
    };

    const fullName = sanitizeShortString(body.fullName, 120);
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const cleanPass = typeof body.password === 'string' ? body.password.trim() : '';

    if (!fullName || phoneNormalized.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'ກະລຸນາປ້ອນຊື່-ນາມສະກຸນ ແລະ ເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ' });
      return;
    }
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      res.status(400).json({ error: 'ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ' });
      return;
    }

    if (findCustomerByNormalizedPhone(phoneNormalized)) {
      res.status(409).json({ error: 'ເບີໂທລະສັບນີ້ມີບັນຊີລູກຄ້າຢູ່ໃນລະບົບແລ້ວ' });
      return;
    }

    const customerId = phonesMatch(phoneNormalized, DEFAULT_SINGLE_ADMIN_PHONE)
      ? DEFAULT_SINGLE_ADMIN_ID
      : generateServerCustomerId();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(cleanPass, salt);
    const now = Date.now();
    const record: StoredCustomerRecord = {
      customerId,
      fullName,
      phone: phoneNormalized,
      phoneNormalized,
      passwordSalt: salt,
      passwordHashHex: hash,
      passwordVault: encryptRecoverablePassword(cleanPass),
      avatarUrl: sanitizeSafeMediaUrl(body.avatarUrl, 500000),
      otpVerified: true,
      termsAccepted: true,
      termsAcceptedAt: new Date(now).toLocaleString('lo-LA'),
      registeredAt: new Date(now).toLocaleString('lo-LA'),
      addresses: Array.isArray(body.addresses) ? body.addresses.slice(0, 3) : [],
      bankAccounts: Array.isArray(body.bankAccounts) ? body.bankAccounts.slice(0, 1) : [],
      storeCreditBalance:
        typeof body.storeCreditBalance === 'number' && Number.isFinite(body.storeCreditBalance)
          ? Math.max(0, body.storeCreditBalance)
          : 0,
      storeCreditHistory: [],
      savedVoucherCodes: [],
      accountState: {
        cart: [],
        welcomeCouponClaimed: false,
        language: 'lo',
        notifications: [],
      },
      updatedAt: now,
    };

    persistentDb.customers[customerId] = record;
    savePersistentDb();
    broadcastRealtimeEvent('customers_updated', { customerId });
    res.status(201).json({ ok: true, profile: toPublicCustomerProfile(record) });
  });

  // Admin-Only: Full customer profile edit (blocked for shop_owner)
  app.put('/api/admin/customers/:customerId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດແກ້ໄຂຂໍ້ມູນລູກຄ້າ' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const body = req.body as {
      fullName?: unknown;
      phone?: unknown;
      avatarUrl?: unknown;
      addresses?: unknown;
      bankAccounts?: unknown;
      kyc?: unknown;
      storeCreditBalance?: unknown;
      newPassword?: unknown;
      notification?: unknown;
    };

    let record = findCustomerRecordByIdOrOwner(customerId) || undefined;
    if (!record) {
      // Allow upserting local-only legacy customer into persistentDb when edited by Admin (no strict field blocking)
      const fullName = sanitizeShortString(body.fullName, 120) || 'ລູກຄ້າ Mini Shop';
      const rawPhoneStr = typeof body.phone === 'string' ? body.phone.trim() : '';
      const phoneNormalized = rawPhoneStr ? normalizePhoneDigits(rawPhoneStr) : '';
      if (!customerId) {
        res.status(404).json({ error: 'ບໍ່ພົບບັນຊີລູກຄ້າ' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const fallbackPass =
        typeof body.newPassword === 'string' && body.newPassword.trim().length >= 4
          ? body.newPassword.trim()
          : crypto.randomBytes(8).toString('hex');
      record = {
        customerId,
        fullName,
        phone: phoneNormalized || rawPhoneStr,
        phoneNormalized: phoneNormalized || rawPhoneStr,
        passwordSalt: salt,
        passwordHashHex: hashPasswordScrypt(fallbackPass, salt),
        otpVerified: true,
        termsAccepted: true,
        registeredAt: new Date().toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
        storeCreditBalance: 0,
        storeCreditHistory: [],
        savedVoucherCodes: [],
        usedVoucherCodes: [],
        accountState: {
          cart: [],
          welcomeCouponClaimed: false,
          language: 'lo',
          notifications: [],
        },
        updatedAt: Date.now(),
      };
      persistentDb.customers[customerId] = record;
    }

    if (typeof body.fullName === 'string') {
      const nextFullName = sanitizeShortString(body.fullName, 120);
      if (nextFullName) record.fullName = nextFullName;
    }

    if (typeof body.phone === 'string' && body.phone.trim()) {
      const nextPhone = normalizePhoneDigits(body.phone) || sanitizeShortString(body.phone, 32);
      if (nextPhone) {
        const conflict = findCustomerByNormalizedPhone(nextPhone);
        if (conflict && conflict.customerId !== record.customerId) {
          res.status(409).json({ error: 'ເບີໂທລະສັບນີ້ຊ້ຳກັບລູກຄ້າລາຍອື່ນໃນລະບົບ' });
          return;
        }
        record.phone = nextPhone;
        record.phoneNormalized = nextPhone;
      }
    }

    if (body.avatarUrl !== undefined) {
      record.avatarUrl =
        body.avatarUrl === '' || body.avatarUrl === null
          ? undefined
          : sanitizeSafeMediaUrl(body.avatarUrl, 500000);
    }
    if (Array.isArray(body.addresses)) {
      record.addresses = body.addresses.slice(0, 3);
    }
    if (Array.isArray(body.bankAccounts)) {
      record.bankAccounts = body.bankAccounts.slice(0, 1);
    }
    if (body.kyc && typeof body.kyc === 'object' && !Array.isArray(body.kyc)) {
      record.kyc = body.kyc as Record<string, unknown>;
    }
    if (typeof body.storeCreditBalance === 'number' && Number.isFinite(body.storeCreditBalance)) {
      record.storeCreditBalance = Math.max(0, body.storeCreditBalance);
    }
    if (typeof body.newPassword === 'string' && body.newPassword.trim()) {
      const cleanPass = body.newPassword.trim();
      if (cleanPass.length < 4 || cleanPass.length > 128) {
        res.status(400).json({ error: 'ລະຫັດຜ່ານໃໝ່ຕ້ອງມີຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      record.passwordSalt = salt;
      record.passwordHashHex = hashPasswordScrypt(cleanPass, salt);
      record.passwordVault = encryptRecoverablePassword(cleanPass);
    }
    if (body.notification && typeof body.notification === 'object' && !Array.isArray(body.notification)) {
      const incomingNotif = body.notification as { id?: unknown };
      const existingNotifs = Array.isArray(record.accountState?.notifications)
        ? (record.accountState.notifications as Array<{ id?: unknown }>)
        : [];
      const filtered =
        typeof incomingNotif.id === 'string'
          ? existingNotifs.filter((n) => n?.id !== incomingNotif.id)
          : existingNotifs;
      record.accountState = {
        ...(record.accountState || {
          cart: [],
          welcomeCouponClaimed: false,
          language: 'lo',
          notifications: [],
        }),
        notifications: [incomingNotif, ...filtered].slice(0, 50),
      };
    }

    record.updatedAt = Date.now();
    savePersistentDb();
    broadcastRealtimeEvent('customers_updated', { customerId });
    res.json({ ok: true, profile: toPublicCustomerProfile(record) });
  });

  // Admin-Only: Block or Unblock customer account without deleting
  app.post('/api/admin/customers/:customerId/block', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດບລັອກບັນຊີລູກຄ້າ' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const { blocked, phone, fullName, firebaseUid } = req.body as {
      blocked?: unknown;
      phone?: unknown;
      fullName?: unknown;
      firebaseUid?: unknown;
    };
    const nextBlocked = Boolean(blocked);
    const incomingPhoneNorm = normalizePhoneDigits(sanitizeShortString(phone, 32));
    let record: StoredCustomerRecord | undefined =
      findCustomerRecordByIdOrOwner(customerId) || undefined;
    if (!record && incomingPhoneNorm) {
      record = findCustomerByNormalizedPhone(incomingPhoneNorm) || undefined;
    }
    if (
      nextBlocked &&
      (customerId === DEFAULT_SINGLE_ADMIN_ID ||
        customerId === 'super_admin' ||
        isPrimaryOwnerCustomerRecord(record) ||
        phonesMatch(incomingPhoneNorm, DEFAULT_SINGLE_ADMIN_PHONE))
    ) {
      res.status(403).json({
        error: 'ບໍ່ສາມາດບລັອກບັນຊີຫຼັກ (Admin-2005) ໄດ້ — ບັນຊີນີ້ຖືກລັອກໄວ້ຖາວອນ',
      });
      return;
    }
    if (!record) {
      if (!incomingPhoneNorm) {
        res.status(404).json({ error: 'ບໍ່ພົບບັນຊີລູກຄ້າ' });
        return;
      }
      const nowStr = new Date().toLocaleString('lo-LA');
      record = {
        customerId,
        firebaseUid: sanitizeShortString(firebaseUid, 128) || undefined,
        fullName: sanitizeShortString(fullName, 120) || 'Mini Shop Member',
        phone: incomingPhoneNorm,
        phoneNormalized: incomingPhoneNorm,
        passwordSalt: '',
        passwordHashHex: '',
        otpVerified: true,
        termsAccepted: false,
        registeredAt: nowStr,
        addresses: [],
        bankAccounts: [],
        accountState: {
          cart: [],
          welcomeCouponClaimed: false,
          language: 'lo',
          notifications: [],
        },
        updatedAt: Date.now(),
      };
      persistentDb.customers[customerId] = record;
    }

    record.blocked = nextBlocked;
    record.blockedAt = nextBlocked ? new Date().toLocaleString('lo-LA') : undefined;
    record.updatedAt = Date.now();

    if (!persistentDb.blockedPhones) {
      persistentDb.blockedPhones = {};
    }
    if (nextBlocked) {
      persistentDb.blockedPhones[record.phoneNormalized] = {
        phoneNormalized: record.phoneNormalized,
        customerId: record.customerId,
        blockedAt: record.blockedAt || new Date().toLocaleString('lo-LA'),
      };
    } else {
      for (const [k, entry] of Object.entries(persistentDb.blockedPhones)) {
        if (entry && phonesMatch(entry.phoneNormalized, record.phoneNormalized)) {
          delete persistentDb.blockedPhones[k];
        }
      }
    }

    savePersistentDb();
    broadcastRealtimeEvent('customer_blocked', {
      customerId: record.customerId,
      blocked: nextBlocked,
    });
    broadcastRealtimeEvent('customers_updated', { customerId: record.customerId });
    res.json({ ok: true, profile: toPublicCustomerProfile(record) });
  });

  // Admin-Only: Permanently delete customer account (allows re-registration with same phone)
  app.delete('/api/admin/customers/:customerId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດລຶບບັນຊີລູກຄ້າ' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const existing = findCustomerRecordByIdOrOwner(customerId);
    if (
      customerId === DEFAULT_SINGLE_ADMIN_ID ||
      customerId === 'super_admin' ||
      isPrimaryOwnerCustomerRecord(existing)
    ) {
      res.status(403).json({
        error: 'ບໍ່ສາມາດລຶບບັນຊີຫຼັກ (Admin-2005) ໄດ້ — ບັນຊີນີ້ຖືກລັອກໄວ້ຖາວອນ',
      });
      return;
    }
    if (existing) {
      // Remove any block entries on this phone so customer can register again normally
      if (persistentDb.blockedPhones) {
        for (const [k, entry] of Object.entries(persistentDb.blockedPhones)) {
          if (entry && phonesMatch(entry.phoneNormalized, existing.phoneNormalized)) {
            delete persistentDb.blockedPhones[k];
          }
        }
      }
      delete persistentDb.customers[existing.customerId];
      savePersistentDb();
    }
    broadcastRealtimeEvent('customer_deleted', { customerId });
    res.json({ ok: true });
  });

  // Helper to verify the currently authenticated Admin or Shop Owner's password on server
  function verifySessionPasswordOnServer(
    session: AdminSessionPayload,
    rawPassword: string
  ): boolean {
    const cleanPassword = normalizePasswordInput(rawPassword);
    if (!cleanPassword) return false;
    if (session.role === 'super_admin') {
      return verifySingleAdminPassword(cleanPassword);
    }
    const rec = persistentDb.managedAdmins[session.accountId];
    if (!rec) return false;
    const cand = hashPasswordScrypt(cleanPassword, rec.passwordSalt);
    return timingSafeHexEqual(cand, rec.passwordHashHex);
  }

  // Real-Time Customer Presence Heartbeat (tracks online/offline + device)
  app.post('/api/customer/presence', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const customerSession = verifyCustomerTokenSignature(
      extractCustomerTokenFromReq(req)
    );
    if (!customerSession?.customerId) {
      res.status(401).json({ error: 'ບໍ່ພົບເຊສຊັນລູກຄ້າ' });
      return;
    }
    const customerId = customerSession.customerId;
    const now = Date.now();
    const detectedDevice = detectDeviceFromUserAgent(req.headers['user-agent']);
    const record = findCustomerRecordByIdOrOwner(customerId);
    if (
      (record && (record.blocked || isPhoneBlocked(record.phoneNormalized))) ||
      (customerSession.phoneNormalized && isPhoneBlocked(customerSession.phoneNormalized))
    ) {
      res.setHeader(
        'Set-Cookie',
        buildCustomerCookieHeader('', 0, isSecureRequest(req))
      );
      res.status(403).json({
        ok: false,
        blocked: true,
        error: BLOCKED_ACCOUNT_ERROR_LAO,
      });
      return;
    }
    if (!record) {
      res.json({ ok: true, lastActiveAt: now, lastDevice: detectedDevice, isOnline: true });
      return;
    }
    const wasOnline = Boolean(record.lastActiveAt && now - record.lastActiveAt < 90_000);
    const deviceChanged = record.lastDevice !== detectedDevice;
    record.lastActiveAt = now;
    record.lastDevice = detectedDevice;
    savePersistentDb();
    if (!wasOnline || deviceChanged) {
      broadcastRealtimeEvent('presence_updated', { customerId });
    }
    res.json({ ok: true, lastActiveAt: now, lastDevice: detectedDevice, isOnline: true });
  });

  // Super Admin: Clear All Order History (keeps customers, stores, products, and game top-ups intact)
  app.post('/api/admin/orders/clear-all', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role !== 'super_admin') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນຫຼັກເທົ່ານັ້ນທີ່ສາມາດລຶບປະຫວັດຄຳສັ່ງຊື້ທັງໝົດໄດ້' });
      return;
    }
    const clearedCount = Object.keys(persistentDb.orders || {}).length;
    persistentDb.orders = {};
    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');
    res.json({ ok: true, clearedCount });
  });

  // Bulk Customer Operations (Block / Unblock / Password-Protected Bulk Delete)
  app.post('/api/admin/customers/bulk', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດຈັດການບັນຊີລູກຄ້າ' });
      return;
    }

    const { action, customerIds, password } = req.body as {
      action?: unknown;
      customerIds?: unknown;
      password?: unknown;
    };
    const ids = Array.isArray(customerIds)
      ? Array.from(
          new Set(
            customerIds
              .map((v) => sanitizeShortString(v, 64))
              .filter(Boolean)
          )
        ).slice(0, 200)
      : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'ກະລຸນາເລືອກບັນຊີລູກຄ້າຢ່າງໜ້ອຍ 1 ລາຍການ' });
      return;
    }

    if (action === 'delete') {
      if (typeof password !== 'string' || !verifySessionPasswordOnServer(session, password)) {
        res.status(401).json({ error: 'ລະຫັດຜ່ານແອັດມິນບໍ່ຖືກຕ້ອງ ກະລຸນາລອງໃໝ່' });
        return;
      }
      const deletableIds = ids.filter((cid) => {
        if (cid === DEFAULT_SINGLE_ADMIN_ID || cid === 'super_admin') return false;
        const rec = findCustomerRecordByIdOrOwner(cid);
        return !isPrimaryOwnerCustomerRecord(rec);
      });
      if (deletableIds.length === 0) {
        res.status(403).json({
          error: 'ບໍ່ສາມາດລຶບບັນຊີຫຼັກ (Admin-2005) ໄດ້ — ບັນຊີນີ້ຖືກລັອກໄວ້ຖາວອນ',
        });
        return;
      }
      let deletedCount = 0;
      for (const cid of deletableIds) {
        const existing = persistentDb.customers[cid];
        if (existing && !isPrimaryOwnerCustomerRecord(existing)) {
          if (persistentDb.blockedPhones) {
            for (const [k, entry] of Object.entries(persistentDb.blockedPhones)) {
              if (entry && phonesMatch(entry.phoneNormalized, existing.phoneNormalized)) {
                delete persistentDb.blockedPhones[k];
              }
            }
          }
          delete persistentDb.customers[cid];
          deletedCount += 1;
        }
      }
      savePersistentDb();
      broadcastRealtimeEvent('customers_updated');
      res.json({ ok: true, affected: deletedCount });
      return;
    }

    if (action === 'block' || action === 'unblock') {
      const nextBlocked = action === 'block';
      if (!persistentDb.blockedPhones) {
        persistentDb.blockedPhones = {};
      }
      let affected = 0;
      for (const cid of ids) {
        const record = findCustomerRecordByIdOrOwner(cid);
        if (!record) continue;
        if (nextBlocked && isPrimaryOwnerCustomerRecord(record)) continue;
        record.blocked = nextBlocked;
        record.blockedAt = nextBlocked ? new Date().toLocaleString('lo-LA') : undefined;
        record.updatedAt = Date.now();
        if (nextBlocked) {
          persistentDb.blockedPhones[record.phoneNormalized] = {
            phoneNormalized: record.phoneNormalized,
            customerId: record.customerId,
            blockedAt: record.blockedAt || new Date().toLocaleString('lo-LA'),
          };
        } else {
          for (const [k, entry] of Object.entries(persistentDb.blockedPhones)) {
            if (entry && phonesMatch(entry.phoneNormalized, record.phoneNormalized)) {
              delete persistentDb.blockedPhones[k];
            }
          }
        }
        affected += 1;
        broadcastRealtimeEvent('customer_blocked', {
          customerId: record.customerId,
          blocked: nextBlocked,
        });
      }
      savePersistentDb();
      broadcastRealtimeEvent('customers_updated');
      res.json({ ok: true, affected });
      return;
    }

    res.status(400).json({ error: 'ຄຳສັ່ງບໍ່ຖືກຕ້ອງ' });
  });

  // =========================================================================
  // CLOUD OBJECT STORAGE HELPER (CLOUDFLARE R2 / AWS S3-COMPATIBLE, ZERO DEPS)
  // =========================================================================
  function getCloudStorageConfig(): {
    endpoint: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBaseUrl: string;
    region: string;
  } | null {
    const endpoint = (
      process.env.R2_ENDPOINT ||
      process.env.S3_ENDPOINT ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    const bucket = (process.env.R2_BUCKET || process.env.S3_BUCKET || '').trim();
    const accessKeyId = (
      process.env.R2_ACCESS_KEY_ID ||
      process.env.S3_ACCESS_KEY_ID ||
      ''
    ).trim();
    const secretAccessKey = (
      process.env.R2_SECRET_ACCESS_KEY ||
      process.env.S3_SECRET_ACCESS_KEY ||
      ''
    ).trim();
    const publicBaseUrl = (
      process.env.R2_PUBLIC_BASE_URL ||
      process.env.S3_PUBLIC_BASE_URL ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    const region = (
      process.env.R2_REGION ||
      process.env.S3_REGION ||
      'auto'
    ).trim();

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
      return null;
    }
    return {
      endpoint,
      bucket,
      accessKeyId,
      secretAccessKey,
      publicBaseUrl,
      region,
    };
  }

  async function uploadBufferToCloudObjectStorage(
    buffer: Buffer,
    objectKey: string,
    contentType: string
  ): Promise<string | null> {
    const cfg = getCloudStorageConfig();
    if (!cfg) return null;

    const cleanKey = objectKey.replace(/^\/+/, '');
    const endpointUrl = new URL(cfg.endpoint);
    const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${cleanKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;
    const targetUrl = `${cfg.endpoint}${canonicalUri}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = crypto.createHash('sha256').update(buffer).digest('hex');

    const canonicalHeaders =
      `content-type:${contentType}\n` +
      `host:${endpointUrl.host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (key: Buffer | string, data: string) =>
      crypto.createHmac('sha256', key).update(data).digest();
    const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, cfg.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    const authHeader = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const resp = await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authHeader,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: new Uint8Array(buffer),
    });

    if (!resp.ok) {
      throw new Error(`Cloud object storage upload failed (${resp.status})`);
    }
    return `${cfg.publicBaseUrl}/${cleanKey}`;
  }

  function createCloudStoragePresignedPutUrl(
    objectKey: string,
    expiresSeconds = 300
  ): { putUrl: string; publicUrl: string } | null {
    const cfg = getCloudStorageConfig();
    if (!cfg) return null;

    const cleanKey = objectKey.replace(/^\/+/, '');
    const endpointUrl = new URL(cfg.endpoint);
    const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${cleanKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const credential = `${cfg.accessKeyId}/${credentialScope}`;

    const queryPairs: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', credential],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expiresSeconds)],
      ['X-Amz-SignedHeaders', 'host'],
    ];
    queryPairs.sort((a, b) => a[0].localeCompare(b[0]));
    const canonicalQueryString = queryPairs
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    const canonicalHeaders = `host:${endpointUrl.host}\n`;
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (key: Buffer | string, data: string) =>
      crypto.createHmac('sha256', key).update(data).digest();
    const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, cfg.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    const putUrl = `${cfg.endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    return {
      putUrl,
      publicUrl: `${cfg.publicBaseUrl}/${cleanKey}`,
    };
  }

  // Presigned Direct Upload URL for Cloudflare R2 / S3 (bypasses Vercel 4.5MB limit for up to 25MB+ videos)
  app.post('/api/admin/r2-presign', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານກ່ອນ' });
      return;
    }
    const cfg = getCloudStorageConfig();
    if (!cfg) {
      res.json({ ok: true, configured: false });
      return;
    }

    const { contentType, folder, ext } = req.body as {
      contentType?: unknown;
      folder?: unknown;
      ext?: unknown;
    };
    const allowedMimeMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'video/x-m4v': 'm4v',
      'video/ogg': 'ogg',
    };
    const rawMime = typeof contentType === 'string' ? contentType.trim().toLowerCase() : '';
    const resolvedExt =
      allowedMimeMap[rawMime] ||
      (typeof ext === 'string' && /^(jpg|jpeg|png|webp|gif|mp4|webm|mov|m4v|ogg)$/i.test(ext.trim())
        ? ext.trim().toLowerCase()
        : '');
    if (!resolvedExt) {
      res.status(400).json({ error: 'ປະເພດໄຟລ໌ບໍ່ຮອງຮັບ' });
      return;
    }
    const isVideo = /^(mp4|webm|mov|m4v|ogg)$/.test(resolvedExt);
    const safeFolder =
      typeof folder === 'string' && /^[a-z0-9_-]{2,32}$/i.test(folder.trim())
        ? folder.trim().toLowerCase()
        : isVideo
        ? 'product-videos'
        : 'product-images';
    const objectKey = `${safeFolder}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${resolvedExt}`;
    const signed = createCloudStoragePresignedPutUrl(objectKey, 300);
    if (!signed) {
      res.json({ ok: true, configured: false });
      return;
    }
    res.json({
      ok: true,
      configured: true,
      putUrl: signed.putUrl,
      publicUrl: signed.publicUrl,
      contentType: rawMime || (isVideo ? 'video/mp4' : 'image/jpeg'),
    });
  });

  // Product Video Upload (General Stores Only — Cloudflare R2/S3 primary if configured, safe fallback otherwise)
  app.post(
    '/api/admin/upload-video',
    mutationFormLimiter,
    express.json({ limit: '35mb' }),
    async (req, res) => {
      if (!verifyMutationOrigin(req)) {
        res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
        return;
      }
      const session = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!session) {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານກ່ອນ' });
        return;
      }
      if (session.role === 'shop_owner' && session.shopType === 'game_topup') {
        res.status(403).json({ error: 'ຮ້ານເຕີມເກມບໍ່ຮອງຮັບການອັບໂຫຼດວິດີໂອສິນຄ້າ' });
        return;
      }

      const { dataUrl, durationSec } = req.body as {
        dataUrl?: unknown;
        durationSec?: unknown;
      };
      const dur = Number(durationSec);
      if (!Number.isFinite(dur) || dur < 0.5 || dur > 60) {
        res.status(400).json({
          error: 'ຄວາມຍາວວິດີໂອຕ້ອງຢູ່ລະຫວ່າງ 1 ຫາ 60 ວິນາທີເທົ່ານັ້ນ',
        });
        return;
      }
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'ຂໍ້ມູນໄຟລ໌ວິດີໂອບໍ່ຖືກຕ້ອງ' });
        return;
      }
      const match =
        /^data:(video\/(?:mp4|webm|quicktime|x-m4v|ogg))(?:;[^,]+)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(
          dataUrl.trim()
        );
      if (!match) {
        res.status(400).json({
          error: 'ຮອງຮັບສະເພາະໄຟລ໌ວິດີໂອ MP4, WebM, MOV ຫຼື M4V ເທົ່ານັ້ນ',
        });
        return;
      }
      const mimeType = match[1];
      const cleanBase64 = match[2].replace(/\s+/g, '');
      const extMap: Record<string, string> = {
        'video/mp4': 'mp4',
        'video/webm': 'webm',
        'video/quicktime': 'mov',
        'video/x-m4v': 'm4v',
        'video/ogg': 'ogg',
      };
      const ext = extMap[mimeType] || 'mp4';
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
        res.status(413).json({ error: 'ຂະໜາດໄຟລ໌ວິດີໂອຕ້ອງບໍ່ເກີນ 25MB' });
        return;
      }

      const safeFileName = `vid-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;

      // 1. Upload to Cloudflare R2 / S3 CDN automatically when env vars are configured
      try {
        const cloudUrl = await uploadBufferToCloudObjectStorage(
          buffer,
          `product-videos/${safeFileName}`,
          mimeType
        );
        if (cloudUrl) {
          res.json({
            ok: true,
            url: cloudUrl,
            storage: 'r2',
            durationSec: Math.round(dur * 10) / 10,
            message: 'ອັບໂຫຼດວິດີໂອສິນຄ້າຂຶ້ນ Cloud CDN ສຳເລັດແລ້ວ',
          });
          return;
        }
      } catch (cloudErr) {
        console.warn('[Storage] R2/S3 video upload fallback:', cloudErr);
      }

      // 2. Local disk / Vercel inline fallback when R2 is not configured yet
      const targetPath = path.resolve(videoUploadDir, safeFileName);
      if (!targetPath.startsWith(videoUploadDir + path.sep)) {
        res.status(400).json({ error: 'ເສັ້ນທາງໄຟລ໌ບໍ່ຖືກຕ້ອງ' });
        return;
      }
      try {
        if (!fs.existsSync(videoUploadDir)) {
          fs.mkdirSync(videoUploadDir, { recursive: true });
        }
        fs.writeFileSync(targetPath, buffer);
        const playableUrl =
          IS_VERCEL_SERVERLESS && buffer.length <= 3 * 1024 * 1024
            ? `data:${mimeType};base64,${cleanBase64}`
            : `/api/videos/${safeFileName}`;
        res.json({
          ok: true,
          url: playableUrl,
          storage: 'local',
          durationSec: Math.round(dur * 10) / 10,
          message: 'ອັບໂຫຼດວິດີໂອສິນຄ້າສຳເລັດແລ້ວ',
        });
      } catch {
        res.status(500).json({ error: 'ບໍ່ສາມາດບັນທຶກໄຟລ໌ວິດີໂອໄດ້ ກະລຸນາລອງໃໝ່' });
      }
    }
  );

  // Unified Cloud Media Upload Endpoint (Images & Videos -> Cloudflare R2 / S3 CDN when configured)
  app.post(
    '/api/admin/upload-media',
    mutationFormLimiter,
    express.json({ limit: '35mb' }),
    async (req, res) => {
      if (!verifyMutationOrigin(req)) {
        res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
        return;
      }
      const session = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!session) {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານກ່ອນ' });
        return;
      }
      const { dataUrl, folder } = req.body as {
        dataUrl?: unknown;
        folder?: unknown;
      };
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'ຂໍ້ມູນໄຟລ໌ບໍ່ຖືກຕ້ອງ' });
        return;
      }
      const match =
        /^data:((?:image\/(?:jpeg|jpg|png|webp|gif))|(?:video\/(?:mp4|webm|quicktime|x-m4v|ogg)))(?:;[^,]+)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(
          dataUrl.trim()
        );
      if (!match) {
        res.status(400).json({ error: 'ປະເພດໄຟລ໌ບໍ່ຮອງຮັບ' });
        return;
      }
      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const cleanBase64 = match[2].replace(/\s+/g, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      const isVideo = mimeType.startsWith('video/');
      const maxBytes = isVideo ? 25 * 1024 * 1024 : 8 * 1024 * 1024;
      if (buffer.length === 0 || buffer.length > maxBytes) {
        res.status(413).json({
          error: isVideo
            ? 'ຂະໜາດໄຟລ໌ວິດີໂອຕ້ອງບໍ່ເກີນ 25MB'
            : 'ຂະໜາດຮູບພາບຕ້ອງບໍ່ເກີນ 8MB',
        });
        return;
      }
      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'video/mp4': 'mp4',
        'video/webm': 'webm',
        'video/quicktime': 'mov',
        'video/x-m4v': 'm4v',
        'video/ogg': 'ogg',
      };
      const ext = extMap[mimeType] || 'bin';
      const safeFolder =
        typeof folder === 'string' && /^[a-z0-9_-]{2,32}$/i.test(folder.trim())
          ? folder.trim().toLowerCase()
          : isVideo
          ? 'product-videos'
          : 'product-images';
      const safeName = `${safeFolder}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;

      try {
        const cloudUrl = await uploadBufferToCloudObjectStorage(
          buffer,
          safeName,
          mimeType
        );
        if (cloudUrl) {
          res.json({
            ok: true,
            url: cloudUrl,
            storage: 'r2',
            message: 'ອັບໂຫຼດໄຟລ໌ຂຶ້ນ Cloud Storage ສຳເລັດແລ້ວ',
          });
          return;
        }
      } catch (err) {
        console.warn('[Storage] R2/S3 media upload failed:', err);
        res.status(502).json({
          error: 'ເຊື່ອມຕໍ່ Cloud Storage ບໍ່ສຳເລັດ ກະລຸນາກວດສອບຄ່າ R2/S3 ໃນ Vercel',
        });
        return;
      }

      res.json({
        ok: true,
        url: `data:${mimeType};base64,${cleanBase64}`,
        storage: 'inline',
        message: 'ບັນທຶກໄຟລ໌ແລ້ວ (ຍັງບໍ່ໄດ້ຕັ້ງຄ່າ R2/S3 Cloud Storage)',
      });
    }
  );

  // =========================================================================
  // REAL-TIME ADS & PROMOTIONS API (BANNER ADS 15-DAY LOCK + POPUP ADS)
  // =========================================================================
  const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

  app.get('/api/ads', (_req, res) => {
    const ads = Array.isArray(persistentDb.shared.ads) ? persistentDb.shared.ads : [];
    res.json({ ads });
  });

  app.post('/api/ads/create', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານກ່ອນ' });
      return;
    }

    const body = req.body as {
      adType?: unknown;
      shopType?: unknown;
      storeId?: unknown;
      storeName?: unknown;
      storeLogoUrl?: unknown;
      itemId?: unknown;
      itemName?: unknown;
      itemPrice?: unknown;
      originalPrice?: unknown;
      discountPercent?: unknown;
      stock?: unknown;
      imageUrl?: unknown;
      password?: unknown;
    };

    const password = typeof body.password === 'string' ? body.password : '';
    if (!verifySessionPasswordOnServer(session, password)) {
      res.status(401).json({
        error: 'ລະຫັດຜ່ານຢືນຢັນບໍ່ຖືກຕ້ອງ ກະລຸນາປ້ອນລະຫັດຜ່ານຂອງທ່ານໃຫ້ຖືກຕ້ອງ',
      });
      return;
    }

    const adType = body.adType === 'popup' ? 'popup' : body.adType === 'banner' ? 'banner' : null;
    if (!adType) {
      res.status(400).json({ error: 'ປະເພດໂຄສະນາບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const requestedStoreId = sanitizeShortString(body.storeId, 80);
    const effectiveStoreId =
      session.role === 'shop_owner' ? session.storeId || '' : requestedStoreId;
    if (!effectiveStoreId) {
      res.status(400).json({ error: 'ກະລຸນາເລືອກຮ້ານຄ້າສຳລັບລົງໂຄສະນາ' });
      return;
    }
    if (session.role === 'shop_owner' && requestedStoreId && requestedStoreId !== session.storeId) {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານສາມາດລົງໂຄສະນາໄດ້ສະເພາະຮ້ານຂອງຕົນເອງເທົ່ານັ້ນ' });
      return;
    }

    const shopType: 'general' | 'game_topup' =
      body.shopType === 'game_topup' ? 'game_topup' : 'general';
    const itemId = sanitizeShortString(body.itemId, 100);
    const itemName = sanitizeShortString(body.itemName, 160);
    const storeName =
      sanitizeShortString(body.storeName, 140) ||
      resolveStoreNameFromShared(effectiveStoreId) ||
      'ຮ້ານຄ້າ';
    const storeLogoUrl = sanitizeSafeMediaUrl(body.storeLogoUrl, 500000);
    const imageUrl = sanitizeSafeMediaUrl(body.imageUrl, 900000);
    const itemPrice = Math.max(0, Math.round(Number(body.itemPrice) || 0));
    const originalPrice = Math.max(0, Math.round(Number(body.originalPrice) || 0));
    const discountPercent = Math.max(0, Math.min(99, Math.round(Number(body.discountPercent) || 0)));
    const stock = Math.max(0, Math.round(Number(body.stock) || 0));

    if (!itemId || !itemName || !imageUrl) {
      res.status(400).json({
        error: 'ກະລຸນາເລືອກສິນຄ້າທີ່ມີຮູບພາບຄົບຖ້ວນກ່ອນບັນທຶກໂຄສະນາ',
      });
      return;
    }

    const now = Date.now();
    const existingAds: StoredPromoAdRecord[] = Array.isArray(persistentDb.shared.ads)
      ? persistentDb.shared.ads
      : [];

    if (adType === 'banner') {
      if (discountPercent < 30) {
        res.status(400).json({
          error:
            'ສິນຄ້າທີ່ລົງໂຄສະນາແບບແບນເນີຕ້ອງມີສ່ວນຫຼຸດຕັ້ງແຕ່ 30% ຂຶ້ນໄປ ກະລຸນາໄປແກ້ໄຂສິນຄ້າກ່ອນ',
        });
        return;
      }
      if (stock < 20) {
        res.status(400).json({
          error:
            'ສິນຄ້າທີ່ລົງໂຄສະນາແບບແບນເນີຕ້ອງມີສະຕັອກຕັ້ງແຕ່ 20 ຊິ້ນຂຶ້ນໄປ ກະລຸນາໄປເພີ່ມສະຕັອກກ່ອນ',
        });
        return;
      }
      const activeStoreBanners = existingAds.filter(
        (ad) =>
          ad.adType === 'banner' &&
          ad.storeId === effectiveStoreId &&
          ad.expiresAt > now
      );
      if (activeStoreBanners.length >= 2) {
        res.status(400).json({
          error:
            'ຮ້ານຄ້ານີ້ລົງໂຄສະນາແບບແບນເນີຄົບໂຄຕ້າສູງສຸດ 2 ລາຍການແລ້ວ (ກະລຸນາລໍຖ້າໃຫ້ຄົບ 15 ມື້ກ່ອນ)',
        });
        return;
      }
      if (activeStoreBanners.some((ad) => ad.itemId === itemId)) {
        res.status(400).json({
          error: 'ສິນຄ້ານີ້ກຳລັງສະແດງຢູ່ໃນໂຄສະນາແບບແບນເນີແລ້ວ',
        });
        return;
      }
    } else {
      if (discountPercent < 50) {
        res.status(400).json({
          error:
            'ສິນຄ້າທີ່ລົງໂຄສະນາແບບປັອບອັບຕ້ອງມີສ່ວນຫຼຸດຕັ້ງແຕ່ 50% ຂຶ້ນໄປ ກະລຸນາໄປແກ້ໄຂສິນຄ້າກ່ອນ',
        });
        return;
      }
      if (stock < 30) {
        res.status(400).json({
          error:
            'ສິນຄ້າທີ່ລົງໂຄສະນາແບບປັອບອັບຕ້ອງມີສະຕັອກຕັ້ງແຕ່ 30 ຊິ້ນຂຶ້ນໄປ ກະລຸນາໄປເພີ່ມສະຕັອກກ່ອນ',
        });
        return;
      }
      const alreadyActivePopup = existingAds.some(
        (ad) =>
          ad.adType === 'popup' &&
          ad.storeId === effectiveStoreId &&
          ad.itemId === itemId &&
          ad.expiresAt > now
      );
      if (alreadyActivePopup) {
        res.status(400).json({
          error: 'ສິນຄ້ານີ້ກຳລັງລົງໂຄສະນາແບບປັອບອັບຢູ່ແລ້ວ',
        });
        return;
      }
    }

    const expiresAt = now + FIFTEEN_DAYS_MS;
    const newAd: StoredPromoAdRecord = {
      id: `ad-${adType}-${Date.now()}-${crypto.randomInt(100, 999)}`,
      adType,
      shopType,
      storeId: effectiveStoreId,
      storeName,
      ...(storeLogoUrl ? { storeLogoUrl } : {}),
      itemId,
      itemName,
      itemPrice,
      ...(originalPrice > 0 ? { originalPrice } : {}),
      discountPercent,
      stock,
      imageUrl,
      createdByRole: session.role,
      createdByName: session.displayName || session.adminId,
      createdAt: now,
      expiresAt,
      lockedUntil: expiresAt,
    };

    persistentDb.shared.ads = [newAd, ...existingAds].slice(0, 300);
    savePersistentDb();
    broadcastRealtimeEvent('ads_updated', { adId: newAd.id, adType });
    res.json({ ok: true, ad: newAd, ads: persistentDb.shared.ads });
  });

  app.delete('/api/ads/:adId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຫຼັງບ້ານກ່ອນ' });
      return;
    }
    const adId = sanitizeShortString(req.params.adId, 100);
    const existingAds: StoredPromoAdRecord[] = Array.isArray(persistentDb.shared.ads)
      ? persistentDb.shared.ads
      : [];
    const target = existingAds.find((a) => a.id === adId);
    if (!target) {
      res.status(404).json({ error: 'ບໍ່ພົບລາຍການໂຄສະນາ' });
      return;
    }
    if (session.role === 'shop_owner' && target.storeId !== session.storeId) {
      res.status(403).json({ error: 'ບໍ່ມີສິດຈັດການໂຄສະນາຂອງຮ້ານອື່ນ' });
      return;
    }
    if (target.adType === 'banner' && target.lockedUntil > Date.now()) {
      res.status(403).json({
        error: 'ໂຄສະນາແບບແບນເນີຖືກລັອກໄວ້ ບໍ່ສາມາດແກ້ໄຂ ຫຼື ຍົກເລີກໄດ້ຈົນກວ່າຈະຄົບກຳນົດ 15 ມື້',
      });
      return;
    }
    const { password } = (req.body || {}) as { password?: unknown };
    if (typeof password !== 'string' || !verifySessionPasswordOnServer(session, password)) {
      res.status(401).json({ error: 'ລະຫັດຜ່ານຢືນຢັນບໍ່ຖືກຕ້ອງ' });
      return;
    }
    persistentDb.shared.ads = existingAds.filter((a) => a.id !== adId);
    savePersistentDb();
    broadcastRealtimeEvent('ads_updated');
    res.json({ ok: true, ads: persistentDb.shared.ads });
  });

  app.post('/api/admin/customers/:customerId/reset-password', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    if (session.role === 'shop_owner') {
      res.status(403).json({ error: 'ເຈົ້າຂອງຮ້ານບໍ່ມີສິດຣີເຊັດລະຫັດຜ່ານລູກຄ້າ' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const record = findCustomerRecordByIdOrOwner(customerId);
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີລູກຄ້າ' });
      return;
    }

    const { newPassword } = req.body as { newPassword?: unknown };
    const cleanPass = typeof newPassword === 'string' ? newPassword : '';
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      res.status(400).json({ error: 'ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    record.passwordSalt = salt;
    record.passwordHashHex = hashPasswordScrypt(cleanPass, salt);
    record.passwordVault = encryptRecoverablePassword(cleanPass);
    record.updatedAt = Date.now();
    savePersistentDb();
    res.json({ ok: true });
  });

  // =========================================================================
  // SHOP REGISTRATION APPLICATIONS (CUSTOMER SUBMIT + ADMIN REVIEW/APPROVE)
  // =========================================================================

  function pushNotificationToCustomer(
    customerId: string,
    notification: Record<string, unknown>
  ): void {
    const cust = persistentDb.customers[customerId];
    if (!cust) return;
    const existing = Array.isArray(cust.accountState?.notifications)
      ? (cust.accountState.notifications as Array<{ id?: unknown }>)
      : [];
    const filtered =
      typeof notification.id === 'string'
        ? existing.filter((n) => n?.id !== notification.id)
        : existing;
    cust.accountState = {
      ...(cust.accountState || {
        cart: [],
        welcomeCouponClaimed: false,
        language: 'lo',
        notifications: [],
      }),
      notifications: [notification, ...filtered].slice(0, 50),
    };
    cust.updatedAt = Date.now();
  }

  app.post('/api/customer/shop-applications', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນສະໝັກຮ້ານຄ້າ' });
      return;
    }
    const customer = persistentDb.customers[session.customerId];
    if (!customer || customer.blocked) {
      res.status(403).json({ error: BLOCKED_ACCOUNT_ERROR_LAO });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const shopType: 'general' | 'game_topup' =
      body.shopType === 'game_topup' ? 'game_topup' : 'general';
    const storeName = sanitizeShortString(body.storeName, 120);
    const ownerFullName = sanitizeShortString(body.ownerFullName, 120);
    const productCategoryText =
      sanitizeShortString(body.productCategoryText, 200) ||
      (shopType === 'game_topup' ? 'ເຕີມເກມ & ແພັກເກັດເກມ' : 'ສິນຄ້າທົ່ວໄປ');
    const phone = normalizePhoneDigits(typeof body.phone === 'string' ? body.phone : '');
    const province = sanitizeShortString(body.province, 100);
    const district = sanitizeShortString(body.district, 100);
    const village = sanitizeShortString(body.village, 120);
    const docType =
      typeof body.docType === 'string' && VALID_SHOP_DOC_TYPES.has(body.docType)
        ? (body.docType as StoredShopApplicationRecord['docType'])
        : 'id_card';
    const docNumber = sanitizeShortString(body.docNumber, 80);
    const docFrontImageUrl = sanitizeSafeMediaUrl(body.docFrontImageUrl, 1_500_000) || '';
    const docBackImageUrl = sanitizeSafeMediaUrl(body.docBackImageUrl, 1_500_000);
    const docSelfieImageUrl = sanitizeSafeMediaUrl(body.docSelfieImageUrl, 1_500_000) || '';
    const ownerFaceImageUrl = sanitizeSafeMediaUrl(body.ownerFaceImageUrl, 1_500_000) || '';
    const logoUrl = sanitizeSafeMediaUrl(body.logoUrl, 900_000);
    const bannerUrl = sanitizeSafeMediaUrl(body.bannerUrl, 1_200_000);
    const bankId =
      typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)
        ? (body.bankId as StoredShopApplicationRecord['bankId'])
        : 'bcel_one';
    const bankName = sanitizeShortString(body.bankName, 80) || 'BCEL One';
    const bankAccountName = sanitizeShortString(body.bankAccountName, 120);
    const bankAccountNumber = sanitizeShortString(body.bankAccountNumber, 64).replace(
      /[^0-9]/g,
      ''
    );
    const email = sanitizeShortString(body.email, 160).toLowerCase();

    // Unlocked flexible validation: only require storeName, ownerFullName, and phone (no bank-name matching or strict document restriction)
    if (!storeName || !ownerFullName || phone.replace(/\D/g, '').length < 6) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່ຮ້ານຄ້າ, ຊື່ເຈົ້າຂອງຮ້ານ ແລະ ເບີໂທລະສັບ',
      });
      return;
    }

    if (!persistentDb.shopApplications) {
      persistentDb.shopApplications = {};
    }

    const requestedId = sanitizeShortString(body.applicationId, 80);
    const existing =
      requestedId && persistentDb.shopApplications[requestedId]
        ? persistentDb.shopApplications[requestedId]
        : Object.values(persistentDb.shopApplications).find(
            (a) => a.customerId === customer.customerId && a.status !== 'approved'
          );

    if (existing && existing.customerId !== customer.customerId) {
      res.status(403).json({ error: 'ບໍ່ມີສິດແກ້ໄຂຄຳຂໍຂອງຜູ້ອື່ນ' });
      return;
    }

    const nowTs = Date.now();
    const nowStr = new Date(nowTs).toLocaleString('lo-LA');
    const id = existing ? existing.id : `SHOPAPP-${nowTs}-${crypto.randomInt(100, 999)}`;

    const record: StoredShopApplicationRecord = {
      id,
      customerId: customer.customerId,
      customerPhone: customer.phone,
      storeName,
      shopType,
      ownerFullName,
      productCategoryText,
      phone,
      logoUrl,
      bannerUrl,
      province,
      district,
      village,
      docType,
      docNumber,
      docFrontImageUrl,
      docBackImageUrl,
      docSelfieImageUrl,
      ownerFaceImageUrl,
      bankId,
      bankName,
      bankAccountName,
      bankAccountNumber,
      email,
      status: 'pending',
      rejectedFields: [],
      adminNote: undefined,
      createdAt: existing ? existing.createdAt : nowStr,
      updatedAt: nowStr,
      createdTimestamp: existing ? existing.createdTimestamp : nowTs,
    };

    persistentDb.shopApplications[id] = record;
    savePersistentDb();
    broadcastRealtimeEvent('shop_application_created', {
      applicationId: id,
      storeName,
      shopType,
    });
    res.status(201).json({ ok: true, application: record });
  });

  // Public Shop / Game Top-Up Application Submission (from Admin Portal Login page)
  app.post('/api/public/shop-applications', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const shopType: 'general' | 'game_topup' =
      body.shopType === 'game_topup' ? 'game_topup' : 'general';
    const storeName = sanitizeShortString(body.storeName, 120);
    const ownerFullName = sanitizeShortString(body.ownerFullName, 120);
    const productCategoryText =
      sanitizeShortString(body.productCategoryText, 200) ||
      (shopType === 'game_topup' ? 'ເຕີມເກມ & ແພັກເກັດເກມ' : 'ສິນຄ້າທົ່ວໄປ');
    const phone = normalizePhoneDigits(typeof body.phone === 'string' ? body.phone : '');
    const province = sanitizeShortString(body.province, 100);
    const district = sanitizeShortString(body.district, 100);
    const village = sanitizeShortString(body.village, 120);
    const docType =
      typeof body.docType === 'string' && VALID_SHOP_DOC_TYPES.has(body.docType)
        ? (body.docType as StoredShopApplicationRecord['docType'])
        : 'id_card';
    const docNumber = sanitizeShortString(body.docNumber, 80);
    const docFrontImageUrl = sanitizeSafeMediaUrl(body.docFrontImageUrl, 1_500_000) || '';
    const docBackImageUrl = sanitizeSafeMediaUrl(body.docBackImageUrl, 1_500_000);
    const docSelfieImageUrl = sanitizeSafeMediaUrl(body.docSelfieImageUrl, 1_500_000) || '';
    const ownerFaceImageUrl = sanitizeSafeMediaUrl(body.ownerFaceImageUrl, 1_500_000) || '';
    const logoUrl = sanitizeSafeMediaUrl(body.logoUrl, 900_000);
    const bannerUrl = sanitizeSafeMediaUrl(body.bannerUrl, 1_200_000);
    const bankId =
      typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)
        ? (body.bankId as StoredShopApplicationRecord['bankId'])
        : 'bcel_one';
    const bankName = sanitizeShortString(body.bankName, 80) || 'BCEL One';
    const bankAccountName = sanitizeShortString(body.bankAccountName, 120);
    const bankAccountNumber = sanitizeShortString(body.bankAccountNumber, 64).replace(
      /[^0-9]/g,
      ''
    );
    const email = sanitizeShortString(body.email, 160).toLowerCase();

    if (!storeName || !ownerFullName || phone.replace(/\D/g, '').length < 6) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່ຮ້ານຄ້າ, ຊື່ເຈົ້າຂອງຮ້ານ ແລະ ເບີໂທລະສັບ',
      });
      return;
    }

    if (!persistentDb.shopApplications) {
      persistentDb.shopApplications = {};
    }

    const matchedCustomer = Object.values(persistentDb.customers || {}).find(
      (c) => c && phonesMatch(phone, c.phoneNormalized || c.phone)
    );
    const applicantCustomerId =
      matchedCustomer?.customerId || `PUBLIC-${phone.replace(/\D/g, '').slice(-10)}`;

    const nowTs = Date.now();
    const nowStr = new Date(nowTs).toLocaleString('lo-LA');
    const id = `SHOPAPP-${nowTs}-${crypto.randomInt(100, 999)}`;

    const record: StoredShopApplicationRecord = {
      id,
      customerId: applicantCustomerId,
      customerPhone: phone,
      storeName,
      shopType,
      ownerFullName,
      productCategoryText,
      phone,
      logoUrl,
      bannerUrl,
      province,
      district,
      village,
      docType,
      docNumber,
      docFrontImageUrl,
      docBackImageUrl,
      docSelfieImageUrl,
      ownerFaceImageUrl,
      bankId,
      bankName,
      bankAccountName,
      bankAccountNumber,
      email,
      status: 'pending',
      rejectedFields: [],
      adminNote: undefined,
      createdAt: nowStr,
      updatedAt: nowStr,
      createdTimestamp: nowTs,
    };

    persistentDb.shopApplications[id] = record;
    savePersistentDb();
    broadcastRealtimeEvent('shop_application_created', {
      applicationId: id,
      storeName,
      shopType,
    });
    res.status(201).json({ ok: true, application: record });
  });

  app.put('/api/admin/shop-applications/:id', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດແກ້ໄຂຂໍ້ມູນສະໝັກຮ້ານຄ້າໄດ້' });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const existing = persistentDb.shopApplications?.[id];
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບຄຳຂໍສະໝັກຮ້ານຄ້ານີ້' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (body.shopType === 'general' || body.shopType === 'game_topup') {
      existing.shopType = body.shopType;
    }
    if (typeof body.storeName === 'string' && body.storeName.trim()) {
      existing.storeName = sanitizeShortString(body.storeName, 120);
    }
    if (typeof body.ownerFullName === 'string' && body.ownerFullName.trim()) {
      existing.ownerFullName = sanitizeShortString(body.ownerFullName, 120);
    }
    if (typeof body.productCategoryText === 'string') {
      existing.productCategoryText = sanitizeShortString(body.productCategoryText, 200);
    }
    if (typeof body.phone === 'string' && body.phone.trim()) {
      const nextPhone = normalizePhoneDigits(body.phone);
      if (nextPhone.replace(/\D/g, '').length >= 6) existing.phone = nextPhone;
    }
    if (typeof body.province === 'string') {
      existing.province = sanitizeShortString(body.province, 100);
    }
    if (typeof body.district === 'string') {
      existing.district = sanitizeShortString(body.district, 100);
    }
    if (typeof body.village === 'string') {
      existing.village = sanitizeShortString(body.village, 120);
    }
    if (typeof body.docType === 'string' && VALID_SHOP_DOC_TYPES.has(body.docType)) {
      existing.docType = body.docType as StoredShopApplicationRecord['docType'];
    }
    if (typeof body.docNumber === 'string') {
      existing.docNumber = sanitizeShortString(body.docNumber, 80);
    }
    if (body.logoUrl !== undefined) {
      existing.logoUrl =
        body.logoUrl === '' || body.logoUrl === null
          ? undefined
          : sanitizeSafeMediaUrl(body.logoUrl, 900_000);
    }
    if (body.bannerUrl !== undefined) {
      existing.bannerUrl =
        body.bannerUrl === '' || body.bannerUrl === null
          ? undefined
          : sanitizeSafeMediaUrl(body.bannerUrl, 1_200_000);
    }
    if (body.docFrontImageUrl !== undefined) {
      const safe = sanitizeSafeMediaUrl(body.docFrontImageUrl, 1_500_000);
      if (safe) existing.docFrontImageUrl = safe;
    }
    if (body.docBackImageUrl !== undefined) {
      existing.docBackImageUrl =
        body.docBackImageUrl === '' || body.docBackImageUrl === null
          ? undefined
          : sanitizeSafeMediaUrl(body.docBackImageUrl, 1_500_000);
    }
    if (body.docSelfieImageUrl !== undefined) {
      const safe = sanitizeSafeMediaUrl(body.docSelfieImageUrl, 1_500_000);
      if (safe) existing.docSelfieImageUrl = safe;
    }
    if (body.ownerFaceImageUrl !== undefined) {
      const safe = sanitizeSafeMediaUrl(body.ownerFaceImageUrl, 1_500_000);
      if (safe) existing.ownerFaceImageUrl = safe;
    }
    if (typeof body.bankId === 'string' && VALID_SHOP_BANK_IDS.has(body.bankId)) {
      existing.bankId = body.bankId as StoredShopApplicationRecord['bankId'];
    }
    if (typeof body.bankName === 'string' && body.bankName.trim()) {
      existing.bankName = sanitizeShortString(body.bankName, 80);
    }
    if (typeof body.bankAccountName === 'string') {
      existing.bankAccountName = sanitizeShortString(body.bankAccountName, 120);
    }
    if (typeof body.bankAccountNumber === 'string') {
      existing.bankAccountNumber = sanitizeShortString(body.bankAccountNumber, 64).replace(
        /[^0-9]/g,
        ''
      );
    }
    if (typeof body.email === 'string') {
      existing.email = sanitizeShortString(body.email, 160).toLowerCase();
    }
    if (typeof body.adminNote === 'string') {
      existing.adminNote = sanitizeShortString(body.adminNote, 400) || undefined;
    }
    existing.updatedAt = new Date().toLocaleString('lo-LA');

    // Sync updates to linked ManagedAdminRecord & StoreProfile if already approved
    if (existing.approvedAdminAccountId) {
      const linkedAcc = persistentDb.managedAdmins[existing.approvedAdminAccountId];
      if (linkedAcc) {
        linkedAcc.displayName = existing.ownerFullName;
        linkedAcc.storeName = existing.storeName;
        linkedAcc.shopType = existing.shopType || 'general';
        linkedAcc.productCategoryText = existing.productCategoryText;
        linkedAcc.logoUrl = existing.logoUrl;
        linkedAcc.bannerUrl = existing.bannerUrl;
        linkedAcc.province = existing.province;
        linkedAcc.district = existing.district;
        linkedAcc.village = existing.village;
        linkedAcc.email = existing.email;
        linkedAcc.docType = existing.docType;
        linkedAcc.docNumber = existing.docNumber;
        linkedAcc.docFrontImageUrl = existing.docFrontImageUrl;
        linkedAcc.docBackImageUrl = existing.docBackImageUrl;
        linkedAcc.docSelfieImageUrl = existing.docSelfieImageUrl;
        linkedAcc.ownerFaceImageUrl = existing.ownerFaceImageUrl;
        linkedAcc.bankId = existing.bankId;
        linkedAcc.bankName = existing.bankName;
        linkedAcc.bankAccountName = existing.bankAccountName;
        linkedAcc.bankAccountNumber = existing.bankAccountNumber;
        linkedAcc.updatedAt = Date.now();
      }
    }
    if (existing.approvedStoreId && Array.isArray(persistentDb.shared.stores)) {
      const cityLabel = [existing.province, existing.district].filter(Boolean).join(' · ') || 'ນະຄອນຫຼວງວຽງຈັນ';
      persistentDb.shared.stores = (
        persistentDb.shared.stores as Array<Record<string, unknown>>
      ).map((st) =>
        st && st.id === existing.approvedStoreId
          ? {
              ...st,
              name: existing.storeName,
              shopType: existing.shopType || st.shopType || 'general',
              logoUrl: existing.logoUrl || st.logoUrl,
              bannerUrl: existing.bannerUrl || st.bannerUrl,
              city: {
                lo: cityLabel,
                th: cityLabel,
                en: cityLabel,
                zh: cityLabel,
              },
            }
          : st
      );
    }

    savePersistentDb();
    broadcastRealtimeEvent('shop_applications_updated', { applicationId: id });
    broadcastRealtimeEvent('storefront_updated');
    res.json({ ok: true, application: existing });
  });

  app.post('/api/admin/shop-applications/:id/reject', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດປະຕິເສດຄຳຂໍໄດ້' });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const existing = persistentDb.shopApplications?.[id];
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບຄຳຂໍສະໝັກຮ້ານຄ້ານີ້' });
      return;
    }

    const body = req.body as {
      rejectedFields?: unknown;
      adminNote?: unknown;
    };
    const nowStr = new Date().toLocaleString('lo-LA');
    const rawFields = Array.isArray(body.rejectedFields) ? body.rejectedFields : [];
    const cleanFields: StoredShopApplicationFieldRejection[] = rawFields
      .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
      .map((f) => ({
        fieldKey: sanitizeShortString(f.fieldKey, 64),
        fieldLabel: sanitizeShortString(f.fieldLabel, 120),
        reason: sanitizeShortString(f.reason, 300),
        updatedAt: nowStr,
      }))
      .filter((f) => f.fieldKey && f.reason);

    const adminNote = sanitizeShortString(body.adminNote, 400);
    if (cleanFields.length === 0 && !adminNote) {
      res.status(400).json({ error: 'ກະລຸນາລະບຸຈຸດທີ່ຕ້ອງແກ້ໄຂ ຫຼື ເຫດຜົນການປະຕິເສດຢ່າງໜ້ອຍ 1 ລາຍການ' });
      return;
    }

    existing.status = 'rejected';
    existing.rejectedFields = cleanFields;
    existing.adminNote = adminNote || undefined;
    existing.updatedAt = nowStr;

    const summaryText =
      cleanFields.length > 0
        ? cleanFields.map((f) => `${f.fieldLabel}: ${f.reason}`).join(' | ')
        : adminNote;
    const bodyText = `ຄຳຂໍສະໝັກຮ້ານ "${existing.storeName}" ຖືກປະຕິເສດ — ຈຸດທີ່ຕ້ອງແກ້ໄຂ: ${summaryText}`;
    const nowTs = Date.now();
    pushNotificationToCustomer(existing.customerId, {
      id: `SHOPAPP-REJ-${nowTs}`,
      groupKey: `shop_application:${existing.id}`,
      type: 'shop_application',
      title: {
        lo: 'ຄຳຂໍສະໝັກຮ້ານຄ້າຖືກປະຕິເສດ (ກະລຸນາແກ້ໄຂ)',
        th: 'ຄຳຂໍສະໝັກຮ້ານຄ້າຖືກປະຕິເສດ (ກະລຸນາແກ້ໄຂ)',
        en: 'ຄຳຂໍສະໝັກຮ້ານຄ້າຖືກປະຕິເສດ (ກະລຸນາແກ້ໄຂ)',
        zh: 'ຄຳຂໍສະໝັກຮ້ານຄ້າຖືກປະຕິເສດ (ກະລຸນາແກ້ໄຂ)',
      },
      body: { lo: bodyText, th: bodyText, en: bodyText, zh: bodyText },
      count: 1,
      unreadCount: 1,
      createdAt: nowTs,
      updatedAt: nowTs,
      timeLabel: nowStr,
      read: false,
      target: { kind: 'shop_registration', applicationId: existing.id },
    });

    savePersistentDb();
    broadcastRealtimeEvent('shop_applications_updated', { applicationId: id });
    res.json({ ok: true, application: existing });
  });

  app.post('/api/admin/shop-applications/:id/approve', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session || session.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດອະນຸມັດຄຳຂໍເປີດຮ້ານໄດ້' });
      return;
    }

    const id = sanitizeShortString(req.params.id, 80);
    const existing = persistentDb.shopApplications?.[id];
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບຄຳຂໍສະໝັກຮ້ານຄ້ານີ້' });
      return;
    }

    const body = req.body as { shopCode?: unknown; password?: unknown; shopType?: unknown };
    const cleanPass =
      typeof body.password === 'string' ? normalizePasswordInput(body.password) : '';
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      res.status(400).json({ error: 'ກະລຸນາຕັ້ງລະຫັດຜ່ານສຳລັບເຈົ້າຂອງຮ້ານຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ' });
      return;
    }

    const shopType: 'general' | 'game_topup' =
      body.shopType === 'game_topup'
        ? 'game_topup'
        : body.shopType === 'general'
        ? 'general'
        : existing.shopType === 'game_topup'
        ? 'game_topup'
        : 'general';
    existing.shopType = shopType;

    const expectedPrefix = shopType === 'game_topup' ? 'GAMESHOP-' : 'SHOP-';
    const rawRequestedCode =
      typeof body.shopCode === 'string' ? cleanAdminIdStrict(body.shopCode).toUpperCase() : '';
    const isValidAutoCode =
      rawRequestedCode.startsWith(expectedPrefix) &&
      /^(SHOP|GAMESHOP)-\d{4}$/.test(rawRequestedCode);
    const requestedShopCode = isValidAutoCode
      ? rawRequestedCode
      : generateUniqueShopCode(shopType);

    const superCfg = getSingleAuthorizedAdmin();
    if (
      normalizeAdminId(requestedShopCode) === normalizeAdminId(superCfg.adminId) ||
      phonesMatch(existing.phone, superCfg.phoneNormalized)
    ) {
      res.status(409).json({ error: 'ລະຫັດຮ້ານ ຫຼື ເບີໂທຊ້ຳກັບບັນຊີແອັດມິນຫຼັກ' });
      return;
    }

    const duplicateManaged = Object.values(persistentDb.managedAdmins).find(
      (m) =>
        m.id !== existing.approvedAdminAccountId &&
        (normalizeAdminId(m.adminId) === normalizeAdminId(requestedShopCode) ||
          phonesMatch(existing.phone, m.phoneNormalized))
    );
    if (duplicateManaged) {
      res.status(409).json({
        error: 'ລະຫັດຮ້ານ (Shop ID) ຫຼື ເບີໂທນີ້ມີຢູ່ໃນບັນຊີຫຼັງບ້ານແລ້ວ',
      });
      return;
    }

    const nowTs = Date.now();
    const nowStr = new Date(nowTs).toLocaleString('lo-LA');
    const storeId = existing.approvedStoreId || `store-${nowTs}-${crypto.randomInt(100, 999)}`;
    const cityLabel = [existing.province, existing.district].filter(Boolean).join(' · ') || 'ນະຄອນຫຼວງວຽງຈັນ';
    const newStore = {
      id: storeId,
      name: existing.storeName,
      shopType,
      shopCode: requestedShopCode,
      city: {
        lo: cityLabel,
        th: cityLabel,
        en: cityLabel,
        zh: cityLabel,
      },
      logoUrl: existing.logoUrl || undefined,
      bannerUrl: existing.bannerUrl || undefined,
      ownerEmail: existing.email || undefined,
      isCustom: true,
    };

    const existingStores = Array.isArray(persistentDb.shared.stores)
      ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
      : [];
    const storeExists = existingStores.some((s) => s && s.id === storeId);
    persistentDb.shared.stores = storeExists
      ? existingStores.map((s) => (s && s.id === storeId ? newStore : s))
      : [newStore, ...existingStores].slice(0, 200);

    const accountId =
      existing.approvedAdminAccountId || `SHOPOWN-${nowTs}-${crypto.randomInt(100, 999)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(cleanPass, salt);
    const phoneNormalized = normalizePhoneDigits(existing.phone);

    const ownerAccount: ManagedAdminRecord = {
      id: accountId,
      adminId: requestedShopCode,
      phone: phoneNormalized,
      phoneNormalized,
      displayName: existing.ownerFullName,
      role: 'shop_owner',
      storeId,
      storeName: existing.storeName,
      shopCode: requestedShopCode,
      shopType,
      shopApplicationId: existing.id,
      productCategoryText: existing.productCategoryText,
      logoUrl: existing.logoUrl,
      bannerUrl: existing.bannerUrl,
      province: existing.province,
      district: existing.district,
      village: existing.village,
      email: existing.email,
      docType: existing.docType,
      docNumber: existing.docNumber,
      docFrontImageUrl: existing.docFrontImageUrl,
      docBackImageUrl: existing.docBackImageUrl,
      docSelfieImageUrl: existing.docSelfieImageUrl,
      ownerFaceImageUrl: existing.ownerFaceImageUrl,
      bankId: existing.bankId,
      bankName: existing.bankName,
      bankAccountName: existing.bankAccountName,
      bankAccountNumber: existing.bankAccountNumber,
      status: 'active',
      passwordSalt: salt,
      passwordHashHex: hash,
      passwordVault: encryptRecoverablePassword(cleanPass),
      approvedBy: session.adminId,
      approvedAt: nowTs,
      createdAt: nowTs,
      updatedAt: nowTs,
    };

    persistentDb.managedAdmins[accountId] = ownerAccount;
    existing.status = 'approved';
    existing.rejectedFields = [];
    existing.approvedShopCode = requestedShopCode;
    existing.approvedStoreId = storeId;
    existing.approvedAdminAccountId = accountId;
    existing.updatedAt = nowStr;

    const shopTypeLabel = shopType === 'game_topup' ? 'ຮ້ານເຕີມເກມ' : 'ຮ້ານຄ້າທົ່ວໄປ';
    const approvedBody = `ຍິນດີດ້ວຍ! ${shopTypeLabel} "${existing.storeName}" ໄດ້ຮັບການອະນຸມັດແລ້ວ · ລະຫັດຮ້ານ (Shop ID): ${requestedShopCode} · ເບີໂທເຂົ້າລະບົບ: ${phoneNormalized}`;
    pushNotificationToCustomer(existing.customerId, {
      id: `SHOPAPP-APP-${nowTs}`,
      groupKey: `shop_application:${existing.id}`,
      type: 'shop_application',
      title: {
        lo: 'ອະນຸມັດເປີດຮ້ານຄ້າສຳເລັດແລ້ວ!',
        th: 'ອະນຸມັດເປີດຮ້ານຄ້າສຳເລັດແລ້ວ!',
        en: 'ອະນຸມັດເປີດຮ້ານຄ້າສຳເລັດແລ້ວ!',
        zh: 'ອະນຸມັດເປີດຮ້ານຄ້າສຳເລັດແລ້ວ!',
      },
      body: {
        lo: approvedBody,
        th: approvedBody,
        en: approvedBody,
        zh: approvedBody,
      },
      count: 1,
      unreadCount: 1,
      createdAt: nowTs,
      updatedAt: nowTs,
      timeLabel: nowStr,
      read: false,
      target: { kind: 'shop_registration', applicationId: existing.id },
    });

    savePersistentDb();
    broadcastRealtimeEvent('shop_applications_updated', { applicationId: id });
    broadcastRealtimeEvent('storefront_updated');
    broadcastRealtimeEvent('managed_admins_updated');

    // Deliver approval result directly to Customer's phone (Web Push) + Customer's Gmail (NEVER Admin Gmail)
    void sendPushToCustomerDevices({
      customerId: existing.customerId,
      phone: phoneNormalized,
      title: `✅ ອະນຸມັດເປີດ${shopTypeLabel}ສຳເລັດແລ້ວ!`,
      body: approvedBody,
      url: '/shop',
      tag: `shop-app-approved-${existing.id}`,
    }).catch(() => undefined);

    const applicantEmail = sanitizeShortString(existing.email, 160).toLowerCase();
    if (
      applicantEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(applicantEmail) &&
      applicantEmail !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      const webhookUrl =
        getCleanEnv('GMAIL_WEBHOOK_URL') ||
        'https://script.google.com/macros/s/AKfycby9yFBt07NP26lX7_iEKKSkNHfHPqx_HYCZsT9Qdu3LPPsvXP7oRRHPS5ibogH0-m09uA/exec';
      const shopPortalLink = `${resolveShopPortalBaseUrl(req)}/`;
      const emailMessage = [
        `ຍິນດີດ້ວຍ ${existing.ownerFullName}!`,
        `${shopTypeLabel} "${existing.storeName}" ຂອງທ່ານໄດ້ຮັບການອະນຸມັດຈາກແອັດມິນ Mini Shop ຮຽບຮ້ອຍແລ້ວ`,
        `ລະຫັດຮ້ານ (Shop ID): ${requestedShopCode}`,
        `ເບີໂທເຂົ້າລະບົບ: ${phoneNormalized}`,
        `ລິ້ງເຂົ້າລະບົບຫຼັງບ້ານຮ້ານຄ້າ: ${shopPortalLink}`,
        `ເວລາອະນຸມັດ: ${nowStr}`,
      ].join('\n');
      void fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          to: applicantEmail,
          recipient: applicantEmail,
          recipientEmail: applicantEmail,
          email: applicantEmail,
          targetEmail: applicantEmail,
          recipientRole: 'customer',
          eventType: 'customer_approval_email',
          subject: `✅ [Mini Shop] ອະນຸມັດເປີດ${shopTypeLabel} "${existing.storeName}" ສຳເລັດແລ້ວ`,
          message: emailMessage,
          customerId: existing.customerId,
          customerName: existing.ownerFullName,
          customerPhone: phoneNormalized,
          storeName: existing.storeName,
          shopCode: requestedShopCode,
        }),
        redirect: 'follow',
      }).catch(() => undefined);
    }

    res.json({
      ok: true,
      application: existing,
      store: newStore,
      account: toPublicManagedAdmin(ownerAccount),
      stores: persistentDb.shared.stores,
    });
  });

  // (Full shop owner creation routes are registered in the RBAC section above)

  const ALLOWED_SCAN_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
  ]);

  app.post('/api/scan-product', aiRateLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    try {
      const { imageBase64, mimeType, products } = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        products?: CatalogProductInput[];
      };

      const cleanMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
      const cleanBase64 = typeof imageBase64 === 'string' ? imageBase64.trim() : '';

      if (!cleanBase64 || !ALLOWED_SCAN_IMAGE_MIMES.has(cleanMime)) {
        res.status(400).json({ error: 'ກະລຸນາອັບໂຫຼດ ຫຼື ຖ່າຍຮູບສິນຄ້າທີ່ຮອງຮັບ (JPG, PNG, WebP)' });
        return;
      }
      if (cleanBase64.length > 6_000_000) {
        res.status(413).json({ error: 'ຂະໜາດຮູບພາບໃຫຍ່ເກີນກຳນົດ' });
        return;
      }

      if (!Array.isArray(products) || products.length === 0) {
        res.status(400).json({ error: 'ບໍ່ພົບຂໍ້ມູນສິນຄ້າໃນຮ້ານສຳລັບປຽບທຽບ' });
        return;
      }

      const ai = getGeminiClient();
      const boundedProducts = products.slice(0, 120);

      const catalogSummary = boundedProducts.map((p) => ({
        id: sanitizeShortString(p?.id, 80),
        name: sanitizeShortString(p?.name, 160),
        nameEn: sanitizeShortString(p?.nameEn, 160),
        category: sanitizeShortString(p?.categoryLabel, 80),
        description: sanitizeShortString(p?.description, 400),
        specs: sanitizeShortString(p?.specs, 240),
        price: Number.isFinite(Number(p?.price)) ? Math.max(0, Number(p?.price)) : 0,
      }));

      const prompt = [
        'You are a visual product matching assistant for the Mini Shop online store.',
        'Inspect the uploaded image carefully and identify what product/object it shows (type, shape, material, color, purpose).',
        'Then compare it against this store product catalog and rank up to 4 closest matching products from the catalog:',
        JSON.stringify(catalogSummary),
        'Rules:',
        '- Respond ONLY with valid JSON matching the schema.',
        '- detectedItem: A concise description in Lao language of the item visible in the uploaded photo.',
        '- keywords: 3 to 5 short keywords describing the visual object.',
        '- matches: Array of up to 4 closest product matches from the catalog, ordered from highest similarityScore (0-100) to lowest. Each productId MUST exactly match one of the catalog ids above. reasonLao must explain briefly in Lao why this product is similar or suitable.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: cleanBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedItem: {
                type: Type.STRING,
                description: 'Brief Lao description of what is in the uploaded image',
              },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Visual search keywords',
              },
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productId: { type: Type.STRING },
                    similarityScore: { type: Type.INTEGER },
                    reasonLao: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        detectedItem?: string;
        keywords?: string[];
        matches?: ScanMatch[];
      };

      const validIds = new Set(catalogSummary.map((p) => p.id).filter(Boolean));
      const cleanMatches = (parsed.matches || [])
        .filter((m) => validIds.has(m.productId))
        .sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0))
        .slice(0, 4);

      res.json({
        detectedItem: parsed.detectedItem || 'ກວດພົບສິນຄ້າໃນຮູບພາບ',
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
        matches: cleanMatches,
      });
    } catch (err) {
      console.error('[scan-product] AI analysis error:', err instanceof Error ? err.message : 'unknown');
      res.status(500).json({ error: 'ບໍ່ສາມາດວິເຄາະຮູບພາບສິນຄ້າໄດ້ໃນຂະນະນີ້ ກະລຸນາລອງໃໝ່' });
    }
  });

  // =========================================================================
  // SUPPORT & STORE CHAT SYNC + GEMINI AI SUPPORT CHATBOT ROUTES
  // =========================================================================

  app.get('/api/support-chat/sessions', (req, res) => {
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    const custSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!adminSession && !custSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    const all = Object.values(persistentDb.supportChatSessions || {}) as Array<Record<string, unknown>>;
    let scoped: Array<Record<string, unknown>>;
    if (adminSession) {
      scoped =
        adminSession.role === 'shop_owner' && adminSession.storeId
          ? all.filter((s) => s.channel === 'store' && s.storeId === adminSession.storeId)
          : all;
    } else {
      scoped = all.filter((s) => s.customerId === custSession!.customerId);
    }
    scoped.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
    res.json({ sessions: scoped.slice(0, 80) });
  });

  app.post('/api/support-chat/sessions', chatWriteLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    const custSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!adminSession && !custSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' });
      return;
    }
    const { session } = req.body as { session?: Record<string, unknown> };
    if (!session || typeof session !== 'object') {
      res.status(400).json({ error: 'ຂໍ້ມູນແຊັດບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const sessionId = sanitizeShortString(session.sessionId, 120);
    if (!sessionId || !isSafeObjectKey(sessionId)) {
      res.status(400).json({ error: 'ບໍ່ພົບລະຫັດເຊສຊັນແຊັດ' });
      return;
    }
    if (!persistentDb.supportChatSessions) {
      persistentDb.supportChatSessions = {};
    }
    const existing = persistentDb.supportChatSessions[sessionId];
    if (!adminSession && custSession) {
      if (
        session.customerId !== custSession.customerId ||
        (existing && existing.customerId !== custSession.customerId)
      ) {
        res.status(403).json({ error: 'ບໍ່ມີສິດແກ້ໄຂຫ້ອງແຊັດຂອງຜູ້ອື່ນ' });
        return;
      }
    }
    if (adminSession && adminSession.role === 'shop_owner') {
      if (
        !adminSession.storeId ||
        session.channel !== 'store' ||
        session.storeId !== adminSession.storeId ||
        (existing &&
          (existing.channel !== 'store' || existing.storeId !== adminSession.storeId))
      ) {
        res.status(403).json({ error: 'ບໍ່ມີສິດຕອບແຊັດຮ້ານອື່ນ' });
        return;
      }
    }
    const rawMessages = Array.isArray(session.messages)
      ? session.messages.slice(-80).map((msg) => {
          if (!msg || typeof msg !== 'object') return msg;
          const rec = msg as Record<string, unknown>;
          if (!('attachmentUrl' in rec) || rec.attachmentUrl == null) return rec;
          const rawUrl = typeof rec.attachmentUrl === 'string' ? rec.attachmentUrl.trim() : '';
          const safeUrl =
            sanitizeSafeMediaUrl(rawUrl, 8_000_000) ||
            (rawUrl.length <= 8_000_000 && SAFE_DATA_PDF_RE.test(rawUrl) ? rawUrl : undefined);
          return { ...rec, attachmentUrl: safeUrl };
        })
      : [];
    persistentDb.supportChatSessions[sessionId] = {
      ...session,
      sessionId,
      customerId: !adminSession && custSession ? custSession.customerId : session.customerId,
      messages: rawMessages,
      updatedAt:
        typeof session.updatedAt === 'number' ? session.updatedAt : Date.now(),
    };
    const keys = Object.keys(persistentDb.supportChatSessions);
    if (keys.length > 100) {
      const sorted = Object.values(persistentDb.supportChatSessions).sort(
        (a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)
      );
      const nextMap: Record<string, Record<string, unknown>> = {};
      for (const item of sorted.slice(0, 80)) {
        if (typeof item.sessionId === 'string' && isSafeObjectKey(item.sessionId)) {
          nextMap[item.sessionId] = item;
        }
      }
      persistentDb.supportChatSessions = nextMap;
    }
    savePersistentDb();
    broadcastRealtimeEvent('chat_updated', { sessionId });
    res.json({ ok: true, session: persistentDb.supportChatSessions[sessionId] });
  });

  app.post('/api/support-chat/ai-reply', aiRateLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    try {
      const { message, language, customerName, recentOrders } = req.body as {
        message?: unknown;
        language?: unknown;
        customerName?: unknown;
        recentOrders?: unknown[];
      };
      const cleanMessage = sanitizeShortString(message, 1500);
      if (!cleanMessage) {
        res.status(400).json({ error: 'ກະລຸນາພິມຂໍ້ຄວາມ' });
        return;
      }

      const ai = getGeminiClient();
      const lang = sanitizeLanguage(language);
      const langInstruction =
        lang === 'en'
          ? 'Reply politely and concisely in English.'
          : lang === 'zh'
          ? 'Reply politely and concisely in Simplified Chinese.'
          : lang === 'th'
          ? 'Reply politely and concisely in Thai.'
          : 'Reply politely, naturally, and concisely in Lao language (ພາສາລາວ).';

      const orderSummary = Array.isArray(recentOrders)
        ? JSON.stringify(recentOrders.slice(0, 5))
        : '[]';

      const prompt = [
        'You are the helpful, polite AI Customer Support Assistant for Mini Shop E-Commerce.',
        langInstruction,
        'Store facts you know:',
        '- Official receiving bank account: PHONETHIP KHAMMAVONG MR, Account Number: 0191213197000.',
        '- Shipping carriers: HAL and Anousith.',
        '- Store Credit ("ຍອດສະສົມ"): refunded automatically when an item is out of stock; used on next orders and cannot be withdrawn.',
        '- Discount Vouchers ("ບັດສ່ວນຫຼຸດ"): code format #minishopXXXXXXX, claimable in the Vouchers menu and selectable at checkout.',
        '- Refunds policy: paid orders are not refundable in cash; out-of-stock refunds go to Store Credit.',
        '- If the user asks for a live human agent, remind them they can tap "ຂ້ອຍຕ້ອງການຕິດຕໍ່ກັບພະນັກງານບໍລິການ" at the top.',
        `Customer Name: ${sanitizeShortString(customerName, 80) || 'ລູກຄ້າ'}`,
        `Recent Orders JSON: ${orderSummary}`,
        `Customer Message: ${cleanMessage}`,
        'Keep your answer under 4 short sentences. Do not invent order statuses not in Recent Orders JSON.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
      });

      const reply = (response.text || '').trim();
      res.json({
        reply:
          reply ||
          'ຂອບໃຈທີ່ຕິດຕໍ່ Mini Shop ທ່ານສາມາດເລືອກຫົວຂໍ້ຊ່ວຍເຫຼືອດ້ານເທິງ ຫຼື ພິມລາຍລະອຽດເພີ່ມເຕີມໄດ້ເລີຍ',
      });
    } catch {
      res.json({
        reply:
          'ໄດ້ຮັບຂໍ້ຄວາມຂອງທ່ານແລ້ວ ທ່ານສາມາດກວດສອບລາຍລະອຽດເພີ່ມເຕີມຜ່ານຫົວຂໍ້ຊ່ວຍເຫຼືອດ້ານເທິງ ຫຼື ກົດ "ຂ້ອຍຕ້ອງການຕິດຕໍ່ກັບພະນັກງານບໍລິການ" ເພື່ອໃຫ້ແອັດມິນຊ່ວຍດູແລໂດຍກົງໄດ້ເລີຍ',
      });
    }
  });

  // =========================================================================
  // ADMIN GMAIL ONE-CLICK ACTIONS, MAGIC LINK AUTO-LOGIN & SHIPPING ALERTS
  // =========================================================================
  const DEFAULT_GMAIL_WEBHOOK_URL =
    'https://script.google.com/macros/s/AKfycby9yFBt07NP26lX7_iEKKSkNHfHPqx_HYCZsT9Qdu3LPPsvXP7oRRHPS5ibogH0-m09uA/exec';
  const EMAIL_ACTION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
  const LAO_SHIPPING_NOTIFY_TEXT =
    'ສະບາຍດີ ຈາກຮ້ານ MiniShop ເດີເຈົ້າ ສິນຄ້າຂອງທ່ານກຳລັງຢູ່ໃນການຈັດສົ່ງ ກະລຸນາເຂົ້າເວັບໄຊເພື່ອເບິ່ງບິນຂົນສົ່ງ ຂໍຂອບໃຈທີ່ໃຊ້ບໍລິການ';

  function escapeEmailHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolvePublicSiteBaseUrl(req: express.Request): string {
    const envUrl = getCleanEnv('APP_URL');
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const rawHost = String(
      req.headers['x-forwarded-host'] || req.headers.host || ''
    )
      .split(',')[0]
      .trim();
    if (rawHost && !/^localhost(?::\d+)?$/i.test(rawHost) && !/^127\.0\.0\.1(?::\d+)?$/.test(rawHost)) {
      const proto = isSecureRequest(req) ? 'https' : 'http';
      return `${proto}://${rawHost}`;
    }
    return 'https://www.minishoplaos.net';
  }

  function resolveAdminPortalBaseUrl(req: express.Request): string {
    const envAdminUrl = getCleanEnv('ADMIN_APP_URL');
    if (envAdminUrl && /^https?:\/\//i.test(envAdminUrl)) {
      return envAdminUrl.replace(/\/+$/, '');
    }
    return resolvePublicSiteBaseUrl(req);
  }

  function resolveShopPortalBaseUrl(req: express.Request): string {
    const envShopUrl = getCleanEnv('SHOP_APP_URL');
    if (envShopUrl && /^https?:\/\//i.test(envShopUrl)) {
      return envShopUrl.replace(/\/+$/, '');
    }
    return resolvePublicSiteBaseUrl(req);
  }

  function formatLaoInternationalPhone(rawPhone: string): string {
    const normalized = normalizePhoneDigits(rawPhone);
    if (!normalized) return '';
    if (normalized.startsWith('856')) return normalized;
    if (/^0[23]0\d{7,8}$/.test(normalized)) {
      return `856${normalized.slice(1)}`;
    }
    if (/^[23]0\d{7,8}$/.test(normalized)) {
      return `856${normalized}`;
    }
    return normalized;
  }

  type EmailEntityType = 'order' | 'shop_application' | 'kyc' | 'support' | 'store_chat';

  interface EmailActionTokenPayload {
    action: 'approve' | 'reject' | 'view';
    entityType?: EmailEntityType;
    orderId: string;
    tab?: string;
    recipientRole?: 'super_admin' | 'shop_owner';
    storeId?: string;
    storeName?: string;
    shopCode?: string;
    shopType?: 'general' | 'game_topup';
    accountId?: string;
    ownerDisplayName?: string;
    ownerPhone?: string;
    iat: number;
    exp: number;
  }

  function signEmailActionToken(payload: EmailActionTokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`email-action:${body}`)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyEmailActionToken(token: string | undefined): EmailActionTokenPayload | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.trim().split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`email-action:${body}`)
      .digest('base64url');
    if (!timingSafeStringEqual(sig, expectedSig)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8')
      ) as Partial<EmailActionTokenPayload>;
      if (
        (parsed.action !== 'approve' &&
          parsed.action !== 'reject' &&
          parsed.action !== 'view') ||
        typeof parsed.orderId !== 'string' ||
        !parsed.orderId ||
        typeof parsed.exp !== 'number' ||
        Date.now() >= parsed.exp
      ) {
        return null;
      }
      const validEntity =
        parsed.entityType === 'order' ||
        parsed.entityType === 'shop_application' ||
        parsed.entityType === 'kyc' ||
        parsed.entityType === 'support' ||
        parsed.entityType === 'store_chat'
          ? parsed.entityType
          : 'order';
      return {
        action: parsed.action,
        entityType: validEntity,
        orderId: parsed.orderId,
        tab: typeof parsed.tab === 'string' ? parsed.tab : undefined,
        recipientRole:
          parsed.recipientRole === 'shop_owner' ? 'shop_owner' : 'super_admin',
        storeId: typeof parsed.storeId === 'string' ? parsed.storeId : undefined,
        storeName: typeof parsed.storeName === 'string' ? parsed.storeName : undefined,
        shopCode: typeof parsed.shopCode === 'string' ? parsed.shopCode : undefined,
        shopType:
          parsed.shopType === 'game_topup'
            ? 'game_topup'
            : parsed.shopType === 'general'
            ? 'general'
            : undefined,
        accountId: typeof parsed.accountId === 'string' ? parsed.accountId : undefined,
        ownerDisplayName:
          typeof parsed.ownerDisplayName === 'string' ? parsed.ownerDisplayName : undefined,
        ownerPhone: typeof parsed.ownerPhone === 'string' ? parsed.ownerPhone : undefined,
        iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  function buildAdminActionEmailHtml(params: {
    subject: string;
    eventType: string;
    orderId: string;
    customerName: string;
    customerId: string;
    customerPhone: string;
    itemsSummary: string;
    shippingBranch: string;
    paymentMethodLabel: string;
    paymentAccountUsed: string;
    storeName: string;
    total: number | null;
    paymentStatus: string;
    timestamp: string;
    plainMessage: string;
    approveUrl?: string;
    rejectUrl?: string;
    viewUrl?: string;
    isStoreOwnerRecipient?: boolean;
  }): string {
    const isPaymentEvent =
      params.eventType === 'qr_payment_opened' ||
      params.eventType === 'qr_payment_game_topup';
    const isGame = params.eventType === 'qr_payment_game_topup';
    const isShopApp = params.eventType === 'shop_application';
    const isKyc = params.eventType === 'kyc_submitted';
    const isSupport = params.eventType === 'support_contact';
    const isStoreChat = params.eventType === 'store_chat_opened';
    const isPaymentApproved = params.eventType === 'payment_approved';
    const isPaymentRejected = params.eventType === 'payment_rejected';
    const isOrderStageUpdated = params.eventType === 'order_stage_updated';
    const isOrderReceived = params.eventType === 'order_received';
    const isKycApproved = params.eventType === 'kyc_approved';
    const isKycRejected = params.eventType === 'kyc_rejected';
    const formattedTotal =
      typeof params.total === 'number' && params.total > 0
        ? `₭${Math.round(params.total).toLocaleString('en-US')}`
        : '-';
    const headerTitle = isStoreChat
      ? `ລູກຄ້າແຊັດຫາຮ້ານ ${params.storeName || 'ຂອງທ່ານ'}`
      : isPaymentEvent
      ? isGame
        ? params.isStoreOwnerRecipient
          ? `ອໍເດີ້ເຕີມເກມໃໝ່ — ${params.storeName || 'ຮ້ານຂອງທ່ານ'}`
          : 'ແຈ້ງເຕືອນຊຳລະເງິນ QR — ຮ້ານເຕີມເກມ'
        : params.isStoreOwnerRecipient
        ? `ອໍເດີ້ສັ່ງຊື້ໃໝ່ — ${params.storeName || 'ຮ້ານຂອງທ່ານ'}`
        : 'ແຈ້ງເຕືອນຊຳລະເງິນ QR — ຮ້ານຄ້າ MiniShop'
      : isShopApp
      ? 'ຄຳຂໍສະໝັກເປີດຮ້ານຄ້າ / ຮ້ານເຕີມເກມໃໝ່'
      : isKyc
      ? 'ຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ໃໝ່'
      : isSupport
      ? 'ຂໍ້ຄວາມຕິດຕໍ່ຈາກລູກຄ້າ (ສູນບໍລິການ)'
      : isPaymentApproved
      ? 'ອະນຸມັດການຊຳລະເງິນສຳເລັດແລ້ວ'
      : isPaymentRejected
      ? 'ປະຕິເສດການຊຳລະເງິນ'
      : isOrderStageUpdated
      ? 'ອັບເດດສະຖານະການຈັດສົ່ງອໍເດີ້'
      : isOrderReceived
      ? 'ລູກຄ້າຢືນຢັນໄດ້ຮັບສິນຄ້າແລ້ວ'
      : isKycApproved
      ? 'ອະນຸມັດເອກະສານຢືນຢັນຕົວຕົນ (KYC) ແລ້ວ'
      : isKycRejected
      ? 'ປະຕິເສດເອກະສານຢືນຢັນຕົວຕົນ (KYC)'
      : params.subject;

    const fourDetailsHtml = isPaymentEvent
      ? `
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0 10px;margin:12px 0 18px 0;">
          <tr>
            <td style="background:#F0F9FF;border:1px solid #BAE6FD;border-radius:12px;padding:12px 14px;">
              <div style="font-size:11px;font-weight:700;color:#0369A1;margin-bottom:4px;">1. ຂໍ້ມູນລູກຄ້າ</div>
              <div style="font-size:14px;font-weight:700;color:#0F172A;">${escapeEmailHtml(params.customerName || '-')} (${escapeEmailHtml(params.customerId || '-')})</div>
              <div style="font-size:13px;color:#334155;margin-top:2px;">ເບີໂທລະສັບ: <strong>${escapeEmailHtml(params.customerPhone || '-')}</strong></div>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;">
              <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:4px;">2. ລາຍລະອຽດອໍເດີ້ ແລະ ລາຍການສິນຄ້າ</div>
              <div style="font-size:13px;color:#0F172A;">ລະຫັດອໍເດີ້: <strong>#${escapeEmailHtml(params.orderId || '-')}</strong>${params.storeName ? ` · ຮ້ານ: <strong>${escapeEmailHtml(params.storeName)}</strong>` : ''}</div>
              <div style="font-size:13px;color:#334155;margin-top:4px;line-height:1.5;">${escapeEmailHtml(params.itemsSummary || '-')}</div>
            </td>
          </tr>
          <tr>
            <td style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:12px 14px;">
              <div style="font-size:11px;font-weight:700;color:#047857;margin-bottom:4px;">3. ຍອດເງິນ ແລະ ຊ່ອງທາງຊຳລະເງິນ</div>
              <div style="font-size:20px;font-weight:800;color:#065F46;">${escapeEmailHtml(formattedTotal)}</div>
              <div style="font-size:12px;color:#065F46;margin-top:3px;">ຊ່ອງທາງ: ${escapeEmailHtml(params.paymentMethodLabel || 'ໂອນຜ່ານ QR')} ${params.paymentAccountUsed ? `(${escapeEmailHtml(params.paymentAccountUsed)})` : ''}</div>
              <div style="font-size:12px;color:#047857;margin-top:2px;">ສະຖານະ: <strong>${escapeEmailHtml(params.paymentStatus || 'ລໍຖ້າກວດສອບການຊຳລະເງິນ')}</strong></div>
            </td>
          </tr>
          <tr>
            <td style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:12px 14px;">
              <div style="font-size:11px;font-weight:700;color:#B45309;margin-bottom:4px;">4. ການຈັດສົ່ງ ແລະ ວັນເວລາ</div>
              <div style="font-size:13px;color:#0F172A;">ປາຍທາງ / ຂົນສົ່ງ: <strong>${escapeEmailHtml(params.shippingBranch || (isGame ? 'ເຕີມເກມອອນລາຍ' : '-'))}</strong></div>
              <div style="font-size:12px;color:#475569;margin-top:2px;">ເວລາ: ${escapeEmailHtml(params.timestamp || new Date().toLocaleString('lo-LA'))}</div>
            </td>
          </tr>
        </table>
      `
      : `
        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:14px 16px;margin:14px 0;font-size:13px;color:#1E293B;line-height:1.7;white-space:pre-line;">
          ${escapeEmailHtml(params.plainMessage)}
        </div>
      `;

    const viewButtonLabel = isStoreChat
      ? '💬 ເຂົ້າສູ່ເວັບໄຊຕອບແຊັດລູກຄ້າ'
      : params.isStoreOwnerRecipient
      ? '🔎 ເຂົ້າສູ່ເວັບໄຊເບິ່ງລາຍລະອຽດ'
      : '🔎 ເບິ່ງລາຍລະອຽດເພີ່ມເຕີມ';

    const showViewButton = Boolean(
      params.viewUrl && (params.isStoreOwnerRecipient || !isPaymentEvent)
    );

    const actionButtonsHtml = `
      ${
        params.approveUrl && params.rejectUrl
          ? `<div style="margin-top:18px;text-align:center;">
              <a href="${escapeEmailHtml(params.approveUrl)}" style="display:inline-block;background:#10B981;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:14px;padding:12px 24px;border-radius:10px;margin:4px 6px;">✅ ອະນຸມັດ</a>
              <a href="${escapeEmailHtml(params.rejectUrl)}" style="display:inline-block;background:#EF4444;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:14px;padding:12px 24px;border-radius:10px;margin:4px 6px;">❌ ປະຕິເສດ</a>
            </div>`
          : ''
      }
      ${
        showViewButton && params.viewUrl
          ? `<div style="margin-top:10px;text-align:center;">
              <a href="${escapeEmailHtml(params.viewUrl)}" style="display:inline-block;background:#0284C7;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:11px 22px;border-radius:10px;margin:4px;">${viewButtonLabel}</a>
            </div>`
          : ''
      }
    `;

    const topBadgeText = params.isStoreOwnerRecipient
      ? `MINISHOP LAOS · ແຈ້ງເຕືອນເຈົ້າຂອງຮ້ານ (${escapeEmailHtml(params.storeName || 'Shop Owner')})`
      : 'MINISHOP LAOS · ແຈ້ງເຕືອນລະບົບແອັດມິນ';

    const footerNoteText = params.isStoreOwnerRecipient
      ? 'ລິ້ງປອດໄພພ້ອມ Secure Token ມີອາຍຸ 24 ຊົ່ວໂມງ ສຳລັບເຈົ້າຂອງຮ້ານນີ້ເທົ່ານັ້ນ (ກົດອະນຸມັດ/ປະຕິເສດ ຫຼື ເປີດເວັບເພື່ອອັບເດດສະຖານະທັນທີ)'
      : 'ລິ້ງປອດໄພພ້ອມ Secure Token ມີອາຍຸ 24 ຊົ່ວໂມງ ສຳລັບແອັດມິນ MiniShop ເທົ່ານັ້ນ (ກະລຸນາຢ່າສົ່ງຕໍ່ອີເມວນີ້)';

    return `<!doctype html>
<html lang="lo">
<body style="margin:0;padding:16px;background:#EFF6FF;font-family:'Noto Sans Lao',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:18px;border:1px solid #BAE6FD;overflow:hidden;box-shadow:0 8px 24px rgba(2,132,199,0.12);">
    <div style="background:linear-gradient(135deg,#0284C7,#1D4ED8);padding:18px 20px;color:#FFFFFF;">
      <div style="font-size:12px;opacity:0.9;font-weight:700;letter-spacing:0.4px;">${topBadgeText}</div>
      <div style="font-size:17px;font-weight:800;margin-top:4px;">${escapeEmailHtml(headerTitle)}</div>
    </div>
    <div style="padding:16px 20px 22px 20px;">
      ${fourDetailsHtml}
      ${actionButtonsHtml}
      <div style="margin-top:18px;padding-top:12px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;text-align:center;">
        ${footerNoteText}
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  // One-Click Admin & Store Owner Action + Auto-Login Magic Link from Gmail (Orders, Store Chat, Shop Applications, KYC, Support)
  app.get('/api/admin/email-action', (req, res) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token : '';
    const parsed = verifyEmailActionToken(rawToken);
    if (!parsed) {
      res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="lo"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ລິ້ງໝົດອາຍຸ — MiniShop</title></head>
<body style="margin:0;padding:24px;background:#F0F9FF;font-family:'Noto Sans Lao',system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
  <div style="max-width:420px;background:#fff;border:1px solid #FECDD3;border-radius:18px;padding:24px;text-align:center;">
    <h2 style="margin:0 0 8px;color:#BE123C;">ລິ້ງບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸແລ້ວ</h2>
    <p style="font-size:14px;color:#475569;margin:0 0 18px;">Secure Token ໝົດອາຍຸ (ເກີນ 24 ຊົ່ວໂມງ) ຫຼື ຖືກແກ້ໄຂ ກະລຸນາເປີດເວັບໄຊເພື່ອຈັດການໂດຍກົງ</p>
    <a href="/" style="display:inline-block;background:#0284C7;color:#fff;text-decoration:none;padding:10px 20px;border-radius:10px;font-weight:700;">ກັບໄປໜ້າຫຼັກ MiniShop</a>
  </div>
</body></html>`);
      return;
    }

    const authCfg = getSingleAuthorizedAdmin();
    const now = Date.now();
    let adminPayload: AdminSessionPayload;

    if (parsed.recipientRole === 'shop_owner' && parsed.storeId) {
      const matchedManaged =
        (parsed.accountId && persistentDb.managedAdmins[parsed.accountId]) ||
        Object.values(persistentDb.managedAdmins).find(
          (m) => m.role === 'shop_owner' && m.storeId === parsed.storeId
        );
      adminPayload = {
        accountId: matchedManaged?.id || parsed.accountId || `shop-magic-${parsed.storeId}`,
        adminId: matchedManaged?.adminId || parsed.shopCode || 'SHOP-OWNER',
        phoneNormalized: matchedManaged?.phoneNormalized || parsed.ownerPhone || '0200000000',
        displayName:
          matchedManaged?.displayName ||
          parsed.ownerDisplayName ||
          parsed.storeName ||
          'ເຈົ້າຂອງຮ້ານ',
        role: 'shop_owner',
        storeId: matchedManaged?.storeId || parsed.storeId,
        storeName: matchedManaged?.storeName || parsed.storeName,
        shopType: matchedManaged?.shopType || parsed.shopType || 'general',
        authMethod: 'password',
        iat: now,
        exp: now + ADMIN_SESSION_TTL_MS,
      };
    } else {
      adminPayload = {
        accountId: 'super_admin',
        adminId: authCfg.adminId,
        phoneNormalized: authCfg.phoneNormalized,
        displayName: 'Admin',
        role: 'super_admin',
        authMethod: 'password',
        iat: now,
        exp: now + ADMIN_SESSION_TTL_MS,
      };
    }
    const signedSessionToken = signAdminToken(adminPayload);
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader(signedSessionToken, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
    );

    const safeTargetId = sanitizeShortString(parsed.orderId, 64);
    const entityType: EmailEntityType = parsed.entityType || 'order';
    const nowLabel = new Date().toLocaleString('lo-LA');

    if (entityType === 'order') {
      const existingOrder =
        safeTargetId && isSafeObjectKey(safeTargetId)
          ? persistentDb.orders[safeTargetId]
          : undefined;
      if (parsed.action === 'approve' && existingOrder) {
        persistentDb.orders[safeTargetId] = {
          ...existingOrder,
          paymentStatus: 'ຈ່າຍແລ້ວ',
          paymentApprovalState: 'approved',
          fulfillmentStage: 'packing',
          trackingStatus: 'ກຳລັງກຽມອໍເດີ້',
          paidAt: (existingOrder.paidAt as string) || nowLabel,
          paymentRejectedAt: undefined,
          updatedAt: now,
        };
        if (typeof existingOrder.customerId === 'string' && existingOrder.customerId) {
          pushNotificationToCustomer(existingOrder.customerId, {
            id: `email-order-paid-${safeTargetId}-${now}`,
            groupKey: `order-paid-${safeTargetId}`,
            type: 'payment_confirmed',
            title: {
              th: `✅ อนุมัติการชำระเงิน #${safeTargetId}`,
              lo: `✅ ອະນຸມັດການຊຳລະເງິນ #${safeTargetId}`,
              en: `✅ Payment Approved #${safeTargetId}`,
              zh: `✅ 付款已通过 #${safeTargetId}`,
            },
            body: {
              th: 'ร้านค้าอนุมัติยอดโอนแล้ว และกำลังเตรียมจัดส่งสินค้าให้คุณ',
              lo: 'ຮ້ານຄ້າອະນຸມັດຍອດໂອນແລ້ວ ແລະ ກຳລັງກຽມຈັດສົ່ງສິນຄ້າໃຫ້ທ່ານ',
              en: 'Your payment is approved and your order is now being prepared.',
              zh: '商家已审核通过您的付款，正在为您备货。',
            },
            count: 1,
            unreadCount: 1,
            createdAt: now,
            updatedAt: now,
            timeLabel: nowLabel,
            read: false,
            target: { kind: 'order_detail', orderId: safeTargetId },
          });
        }
        savePersistentDb();
        broadcastRealtimeEvent('orders_updated');
        void sendPushToCustomerDevices({
          customerId: typeof existingOrder.customerId === 'string' ? existingOrder.customerId : undefined,
          phone: typeof existingOrder.customerPhone === 'string' ? existingOrder.customerPhone : undefined,
          title: `✅ ອະນຸມັດການຊຳລະເງິນ #${safeTargetId}`,
          body: 'ຮ້ານຄ້າອະນຸມັດຍອດໂອນແລ້ວ ແລະ ກຳລັງກຽມຈັດສົ່ງສິນຄ້າໃຫ້ທ່ານ',
          url: '/',
          tag: `order-${safeTargetId}-approved`,
        });
      } else if (parsed.action === 'reject' && existingOrder) {
        persistentDb.orders[safeTargetId] = {
          ...existingOrder,
          paymentStatus: 'ລໍຖ້າຊຳລະ',
          paymentApprovalState: 'rejected',
          paymentRejectedAt: nowLabel,
          fulfillmentStage: 'pending_payment',
          updatedAt: now,
        };
        if (typeof existingOrder.customerId === 'string' && existingOrder.customerId) {
          pushNotificationToCustomer(existingOrder.customerId, {
            id: `email-order-rejected-${safeTargetId}-${now}`,
            groupKey: `order-rejected-${safeTargetId}`,
            type: 'payment_rejected',
            title: {
              th: `❌ กรุณาตรวจสอบการชำระเงิน #${safeTargetId}`,
              lo: `❌ ກະລຸນາກວດສອບການຊຳລະເງິນ #${safeTargetId}`,
              en: `❌ Payment Needs Review #${safeTargetId}`,
              zh: `❌ 请核对付款凭证 #${safeTargetId}`,
            },
            body: {
              th: 'แอดมินปฏิเสธสลิปการโอน กรุณาตรวจสอบและชำระเงินใหม่',
              lo: 'ແອັດມິນປະຕິເສດສະລິບການໂອນ ກະລຸນາກວດສອບ ແລະ ຊຳລະໃໝ່',
              en: 'Your transfer slip was rejected. Please review and pay again.',
              zh: '管理员未通过您的转账凭证，请核对后重新支付。',
            },
            count: 1,
            unreadCount: 1,
            createdAt: now,
            updatedAt: now,
            timeLabel: nowLabel,
            read: false,
            target: { kind: 'order_detail', orderId: safeTargetId },
          });
        }
        savePersistentDb();
        broadcastRealtimeEvent('orders_updated');
        void sendPushToCustomerDevices({
          customerId: typeof existingOrder.customerId === 'string' ? existingOrder.customerId : undefined,
          phone: typeof existingOrder.customerPhone === 'string' ? existingOrder.customerPhone : undefined,
          title: `❌ ກະລຸນາກວດສອບການຊຳລະເງິນ #${safeTargetId}`,
          body: 'ແອັດມິນປະຕິເສດສະລິບການໂອນ ກະລຸນາກວດສອບ ແລະ ຊຳລະໃໝ່',
          url: '/',
          tag: `order-${safeTargetId}-rejected`,
        });
      }
    } else if (entityType === 'kyc') {
      const targetCustomer =
        safeTargetId && isSafeObjectKey(safeTargetId)
          ? persistentDb.customers[safeTargetId]
          : undefined;
      if (targetCustomer && targetCustomer.kyc) {
        if (parsed.action === 'approve') {
          targetCustomer.kyc = {
            ...targetCustomer.kyc,
            status: 'verified',
            verifiedAt: nowLabel,
            rejectionReason: undefined,
          };
          targetCustomer.updatedAt = now;
          pushNotificationToCustomer(safeTargetId, {
            id: `email-kyc-approved-${safeTargetId}-${now}`,
            groupKey: `kyc-approved-${safeTargetId}`,
            type: 'system',
            title: {
              th: '✅ ยืนยันตัวตน (KYC) สำเร็จแล้ว',
              lo: '✅ ຢືນຢັນຕົວຕົນ (KYC) ສຳເລັດແລ້ວ',
              en: '✅ KYC Verification Approved',
              zh: '✅ 实名认证 (KYC) 已通过',
            },
            body: {
              th: 'บัญชีของคุณได้รับการอนุมัติยืนยันตัวตนเรียบร้อยแล้ว',
              lo: 'ບັນຊີຂອງທ່ານໄດ້ຮັບການອະນຸມັດຢືນຢັນຕົວຕົນຮຽບຮ້ອຍແລ້ວ',
              en: 'Your account identity verification has been approved.',
              zh: '您的账户实名认证已审核通过。',
            },
            count: 1,
            unreadCount: 1,
            createdAt: now,
            updatedAt: now,
            timeLabel: nowLabel,
            read: false,
            target: { kind: 'profile' },
          });
          savePersistentDb();
          broadcastRealtimeEvent('customers_updated', { customerId: safeTargetId });
          void sendPushToCustomerDevices({
            customerId: safeTargetId,
            phone: targetCustomer.phone,
            title: '✅ ຢືນຢັນຕົວຕົນ (KYC) ສຳເລັດແລ້ວ',
            body: 'ບັນຊີຂອງທ່ານໄດ້ຮັບການອະນຸມັດຢືນຢັນຕົວຕົນຮຽບຮ້ອຍແລ້ວ',
            url: '/',
            tag: `kyc-${safeTargetId}-approved`,
          });
        } else if (parsed.action === 'reject') {
          targetCustomer.kyc = {
            ...targetCustomer.kyc,
            status: 'rejected',
            rejectionReason: 'ປະຕິເສດໂດຍແອັດມິນຜ່ານອີເມວ — ກະລຸນາກວດສອບ ແລະ ສົ່ງເອກະສານໃໝ່',
          };
          targetCustomer.updatedAt = now;
          pushNotificationToCustomer(safeTargetId, {
            id: `email-kyc-rejected-${safeTargetId}-${now}`,
            groupKey: `kyc-rejected-${safeTargetId}`,
            type: 'system',
            title: {
              th: '❌ คำขอยืนยันตัวตน (KYC) ถูกปฏิเสธ',
              lo: '❌ ຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ຖືກປະຕິເສດ',
              en: '❌ KYC Verification Rejected',
              zh: '❌ 实名认证 (KYC) 未通过',
            },
            body: {
              th: 'กรุณาตรวจสอบเอกสารและส่งยืนยันตัวตนใหม่อีกครั้ง',
              lo: 'ກະລຸນາກວດສອບເອກະສານ ແລະ ສົ່ງຢືນຢັນຕົວຕົນໃໝ່',
              en: 'Please review your documents and resubmit KYC verification.',
              zh: '请核对您的证件资料并重新提交认证。',
            },
            count: 1,
            unreadCount: 1,
            createdAt: now,
            updatedAt: now,
            timeLabel: nowLabel,
            read: false,
            target: { kind: 'profile' },
          });
          savePersistentDb();
          broadcastRealtimeEvent('customers_updated', { customerId: safeTargetId });
          void sendPushToCustomerDevices({
            customerId: safeTargetId,
            phone: targetCustomer.phone,
            title: '❌ ຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ຖືກປະຕິເສດ',
            body: 'ກະລຸນາກວດສອບເອກະສານ ແລະ ສົ່ງຢືນຢັນຕົວຕົນໃໝ່',
            url: '/',
            tag: `kyc-${safeTargetId}-rejected`,
          });
        }
      }
    } else if (entityType === 'shop_application') {
      const targetApp =
        safeTargetId && isSafeObjectKey(safeTargetId)
          ? persistentDb.shopApplications?.[safeTargetId]
          : undefined;
      if (targetApp && parsed.action === 'reject') {
        targetApp.status = 'rejected';
        targetApp.adminNote = 'ປະຕິເສດໂດຍແອັດມິນຜ່ານອີເມວ';
        targetApp.updatedAt = nowLabel;
        savePersistentDb();
        broadcastRealtimeEvent('shop_applications_updated', { applicationId: safeTargetId });
      }
    }

    const queryParams = new URLSearchParams();
    queryParams.set('adminAction', parsed.action);
    queryParams.set('entityType', entityType);
    if (safeTargetId && safeTargetId !== 'DASHBOARD') {
      queryParams.set('orderId', safeTargetId);
    }
    if (parsed.tab) {
      queryParams.set('adminTab', parsed.tab);
    }
    const redirectBasePath = parsed.recipientRole === 'shop_owner' ? '/shop' : '/admin';
    res.redirect(302, `${redirectBasePath}?${queryParams.toString()}`);
  });

  // =========================================================================
  // STATELESS SMS OTP & FORGOT PASSWORD API (100% LAO — VERCEL SERVERLESS SAFE)
  // =========================================================================
  const OTP_TTL_MS = 5 * 60 * 1000;

  interface OtpChallengePayload {
    phone: string;
    purpose: 'register' | 'forgot_password';
    codeHash: string;
    iat: number;
    exp: number;
  }

  function hashOtpCode(phone: string, purpose: string, code: string): string {
    return crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`otp-code:${phone}:${purpose}:${code}`)
      .digest('hex');
  }

  function signOtpChallengeToken(payload: OtpChallengePayload): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`otp-challenge:${body}`)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyOtpChallengeToken(
    token: string | undefined,
    phoneNormalized: string,
    purpose: 'register' | 'forgot_password',
    code: string
  ): { ok: true } | { ok: false; error: string } {
    if (!token || typeof token !== 'string') {
      return { ok: false, error: 'ກະລຸນາກົດຂໍລະຫັດ OTP ກ່ອນ' };
    }
    const parts = token.trim().split('.');
    if (parts.length !== 2) {
      return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
    }
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`otp-challenge:${body}`)
      .digest('base64url');
    if (!timingSafeStringEqual(sig, expectedSig)) {
      return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8')
      ) as Partial<OtpChallengePayload>;
      if (
        !parsed ||
        typeof parsed.exp !== 'number' ||
        typeof parsed.phone !== 'string' ||
        typeof parsed.codeHash !== 'string' ||
        parsed.purpose !== purpose
      ) {
        return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
      }
      if (Date.now() > parsed.exp) {
        return { ok: false, error: 'ລະຫັດ OTP ໝົດອາຍຸແລ້ວ ກະລຸນາຂໍລະຫັດໃໝ່' };
      }
      if (!phonesMatch(parsed.phone, phoneNormalized)) {
        return { ok: false, error: 'ເບີໂທລະສັບບໍ່ກົງກັບທີ່ຂໍລະຫັດ OTP' };
      }
      const cleanCode = toAsciiDigits(code).replace(/\D/g, '');
      if (cleanCode.length !== 6) {
        return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
      }
      const candidateHash = hashOtpCode(parsed.phone, purpose, cleanCode);
      if (!timingSafeHexEqual(candidateHash, parsed.codeHash)) {
        return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ' };
    }
  }

  async function deliverLaoSmsOtp(
    phoneNormalized: string,
    otpCode: string,
    purpose: 'register' | 'forgot_password'
  ): Promise<{ delivered: boolean; via: string; messageText: string }> {
    const internationalPhone = formatLaoInternationalPhone(phoneNormalized);
    const messageText =
      purpose === 'forgot_password'
        ? `[MiniShop] ລະຫັດຢືນຢັນ OTP ສຳລັບປ່ຽນລະຫັດຜ່ານໃໝ່ຂອງທ່ານແມ່ນ: ${otpCode} (ໃຊ້ໄດ້ພາຍໃນ 5 ນາທີ ຫ້າມແຈ້ງລະຫັດນີ້ໃຫ້ຜູ້ອື່ນ)`
        : `[MiniShop] ລະຫັດຢືນຢັນ OTP ສຳລັບການລົງທະບຽນ MiniShop ຂອງທ່ານແມ່ນ: ${otpCode} (ໃຊ້ໄດ້ພາຍໃນ 5 ນາທີ ຫ້າມແຈ້ງລະຫັດນີ້ໃຫ້ຜູ້ອື່ນ)`;

    // Provider 1: Twilio SMS
    const twilioSid = getCleanEnv('TWILIO_ACCOUNT_SID');
    const twilioToken = getCleanEnv('TWILIO_AUTH_TOKEN');
    const twilioFrom = getCleanEnv('TWILIO_FROM_NUMBER');
    if (twilioSid && twilioToken && twilioFrom && internationalPhone) {
      try {
        const isWa = twilioFrom.toLowerCase().startsWith('whatsapp:');
        const form = new URLSearchParams({
          From: twilioFrom,
          To: isWa ? `whatsapp:+${internationalPhone}` : `+${internationalPhone}`,
          Body: messageText,
        });
        const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`, 'utf8').toString('base64');
        const r = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${basicAuth}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          }
        );
        if (r.ok) return { delivered: true, via: 'twilio_sms', messageText };
      } catch {
        // fall through
      }
    }

    // Provider 2: Custom Lao SMS Webhook Gateway (SMS_WEBHOOK_URL)
    const smsWebhook = getCleanEnv('SMS_WEBHOOK_URL');
    if (smsWebhook && internationalPhone) {
      try {
        const r = await fetch(smsWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: `+${internationalPhone}`,
            phone: phoneNormalized,
            code: otpCode,
            message: messageText,
            purpose,
          }),
        });
        if (r.ok) return { delivered: true, via: 'sms_webhook', messageText };
      } catch {
        // fall through
      }
    }

    // Provider 3: UltraMsg WhatsApp SMS OTP
    const ultraInstance = getCleanEnv('ULTRAMSG_INSTANCE_ID');
    const ultraToken = getCleanEnv('ULTRAMSG_TOKEN');
    if (ultraInstance && ultraToken && internationalPhone) {
      try {
        const form = new URLSearchParams({
          token: ultraToken,
          to: `+${internationalPhone}`,
          body: messageText,
        });
        const r = await fetch(
          `https://api.ultramsg.com/${encodeURIComponent(ultraInstance)}/messages/chat`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
          }
        );
        if (r.ok) return { delivered: true, via: 'ultramsg', messageText };
      } catch {
        // fall through
      }
    }

    return { delivered: false, via: 'in_app_preview', messageText };
  }

  const otpRateLimiter = createRateLimiter({
    keyPrefix: 'api-otp',
    windowMs: 10 * 60 * 1000,
    max: 30,
    errorMessage: 'ມີການຂໍລະຫັດ OTP ຖີ່ເກີນໄປ ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່',
  });

  app.post('/api/auth/otp/send', otpRateLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: unknown;
      purpose?: unknown;
      clientKnownRegistered?: unknown;
    };
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const purpose: 'register' | 'forgot_password' =
      body.purpose === 'forgot_password' ? 'forgot_password' : 'register';

    if (!phoneNormalized || phoneNormalized.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'ກະລຸນາປ້ອນເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)' });
      return;
    }

    if (isPhoneBlocked(phoneNormalized)) {
      res.status(403).json({ error: BLOCKED_ACCOUNT_ERROR_LAO });
      return;
    }

    if (
      purpose === 'forgot_password' &&
      phonesMatch(phoneNormalized, DEFAULT_SINGLE_ADMIN_PHONE)
    ) {
      res.status(403).json({
        error: 'ບໍ່ສາມາດຣີເຊັດລະຫັດຜ່ານຂອງບັນຊີແອັດມິນຫຼັກຜ່ານ OTP ໄດ້',
      });
      return;
    }

    const existingOnServer = findCustomerByNormalizedPhone(phoneNormalized);
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const now = Date.now();
    const challengeToken = signOtpChallengeToken({
      phone: phoneNormalized,
      purpose,
      codeHash: hashOtpCode(phoneNormalized, purpose, otpCode),
      iat: now,
      exp: now + OTP_TTL_MS,
    });

    const smsResult = await deliverLaoSmsOtp(phoneNormalized, otpCode, purpose);

    // Also deliver OTP directly via Web Push to any subscribed device for this phone number
    let pushDelivered = false;
    try {
      const pushCount = await sendPushToCustomerDevices({
        customerId: existingOnServer?.customerId,
        phone: phoneNormalized,
        title:
          purpose === 'forgot_password'
            ? '🔐 ລະຫັດ OTP ປ່ຽນລະຫັດຜ່ານ Mini Shop'
            : '🔐 ລະຫັດ OTP ລົງທະບຽນ Mini Shop',
        body: smsResult.messageText,
        url: '/',
        tag: `otp-${purpose}-${phoneNormalized}-${now}`,
      });
      pushDelivered = pushCount > 0;
    } catch {
      pushDelivered = false;
    }

    const allowInsecurePreview =
      purpose === 'register' || process.env.ALLOW_INSECURE_OTP_PREVIEW === 'true';
    if (
      purpose === 'forgot_password' &&
      !smsResult.delivered &&
      !pushDelivered &&
      !allowInsecurePreview
    ) {
      res.status(400).json({
        ok: false,
        error:
          'ບໍ່ສາມາດສົ່ງ OTP ໄດ້ເນື່ອງຈາກບັນຊີນີ້ຍັງບໍ່ໄດ້ເປີດແຈ້ງເຕືອນເທິງອຸປະກອນ ກະລຸນາຕິດຕໍ່ແອັດມິນເພື່ອຊ່ວຍຕັ້ງລະຫັດຜ່ານໃໝ່',
      });
      return;
    }

    const shouldExposePreview = !smsResult.delivered && allowInsecurePreview;

    res.json({
      ok: true,
      phone: phoneNormalized,
      challengeToken,
      expiresInSec: Math.round(OTP_TTL_MS / 1000),
      smsDelivered: smsResult.delivered,
      pushDelivered,
      sentVia: smsResult.delivered
        ? smsResult.via
        : pushDelivered
        ? shouldExposePreview
          ? 'web_push_and_preview'
          : 'web_push'
        : smsResult.via,
      message: smsResult.delivered
        ? 'ສົ່ງລະຫັດ OTP ຜ່ານ SMS ໄປຍັງເບີໂທລະສັບຂອງທ່ານແລ້ວ (ໃຊ້ໄດ້ພາຍໃນ 5 ນາທີ)'
        : pushDelivered
        ? 'ສົ່ງລະຫັດ OTP ຂຶ້ນໜ້າຈໍມືຖືຂອງທ່ານແລ້ວ (ໃຊ້ໄດ້ພາຍໃນ 5 ນາທີ)'
        : 'ສົ່ງລະຫັດ OTP ສຳເລັດແລ້ວ ກະລຸນານຳລະຫັດ OTP 6 ຕົວເລກມາປ້ອນຢືນຢັນ',
      ...(shouldExposePreview
        ? {
            previewOtpCode: otpCode,
            previewSmsText: smsResult.messageText,
          }
        : {}),
    });
  });

  app.post('/api/auth/otp/verify', otpRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: unknown;
      code?: unknown;
      challengeToken?: unknown;
      purpose?: unknown;
    };
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const code = typeof body.code === 'string' ? body.code : '';
    const challengeToken =
      typeof body.challengeToken === 'string' ? body.challengeToken : '';
    const purpose: 'register' | 'forgot_password' =
      body.purpose === 'forgot_password' ? 'forgot_password' : 'register';

    const check = verifyOtpChallengeToken(challengeToken, phoneNormalized, purpose, code);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    res.json({
      ok: true,
      phone: phoneNormalized,
      message: 'ຢືນຢັນລະຫັດ OTP ສຳເລັດແລ້ວ',
    });
  });

  app.post('/api/auth/forgot-password/confirm', otpRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: unknown;
      code?: unknown;
      challengeToken?: unknown;
      newPassword?: unknown;
      localFallbackProfile?: Record<string, unknown>;
    };
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const code = typeof body.code === 'string' ? body.code : '';
    const challengeToken =
      typeof body.challengeToken === 'string' ? body.challengeToken : '';
    const newPassword =
      typeof body.newPassword === 'string' ? normalizePasswordInput(body.newPassword) : '';

    if (!phoneNormalized || phoneNormalized.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'ກະລຸນາປ້ອນເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'ລະຫັດຜ່ານໃໝ່ຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ' });
      return;
    }

    if (phonesMatch(phoneNormalized, DEFAULT_SINGLE_ADMIN_PHONE)) {
      res.status(403).json({
        error: 'ບໍ່ສາມາດຣີເຊັດລະຫັດຜ່ານຂອງບັນຊີແອັດມິນຫຼັກຜ່ານ OTP ໄດ້',
      });
      return;
    }

    const check = verifyOtpChallengeToken(
      challengeToken,
      phoneNormalized,
      'forgot_password',
      code
    );
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    let record = findCustomerByNormalizedPhone(phoneNormalized);
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(newPassword, salt);
    const passwordVault = encryptRecoverablePassword(newPassword);
    const now = Date.now();

    if (record) {
      record.passwordSalt = salt;
      record.passwordHashHex = hash;
      record.passwordVault = passwordVault;
      record.updatedAt = now;
      savePersistentDb();
    } else {
      const fallback =
        body.localFallbackProfile && typeof body.localFallbackProfile === 'object'
          ? body.localFallbackProfile
          : null;
      const requestedId = fallback ? sanitizeShortString(fallback.customerId, 64) : '';
      const isAllowedRequestedId =
        requestedId &&
        isSafeObjectKey(requestedId) &&
        requestedId !== DEFAULT_SINGLE_ADMIN_ID &&
        requestedId !== 'super_admin' &&
        !persistentDb.customers[requestedId];
      const customerId = isAllowedRequestedId
        ? requestedId
        : generateServerCustomerId();
      record = {
        customerId,
        fullName:
          (fallback ? sanitizeShortString(fallback.fullName, 120) : '') ||
          `Mini Shop ${phoneNormalized.slice(-4)}`,
        phone: phoneNormalized,
        phoneNormalized,
        passwordSalt: salt,
        passwordHashHex: hash,
        passwordVault,
        otpVerified: true,
        termsAccepted: true,
        registeredAt:
          (fallback ? sanitizeShortString(fallback.registeredAt, 64) : '') ||
          new Date(now).toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
        accountState: {
          cart: [],
          welcomeCouponClaimed: false,
          language: 'lo',
          notifications: [],
        },
        updatedAt: now,
      };
      persistentDb.customers[customerId] = record;
      savePersistentDb();
    }

    broadcastRealtimeEvent('customers_updated', { customerId: record.customerId });
    res.json({
      ok: true,
      phone: phoneNormalized,
      profile: toPublicCustomerProfile(record),
      message: 'ປ່ຽນລະຫັດຜ່ານໃໝ່ສຳເລັດແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍລະຫັດຜ່ານໃໝ່',
    });
  });

  // Admin Automatic Shipping Notification to Customer (WhatsApp API / SMS API + wa.me fallback)
  app.post('/api/admin/orders/:orderId/notify-shipping', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    const body = (req.body || {}) as {
      customerId?: unknown;
      customerPhone?: unknown;
    };
    const storedOrder =
      orderId && isSafeObjectKey(orderId) ? persistentDb.orders[orderId] : undefined;
    const customerId =
      sanitizeShortString(body.customerId, 64) ||
      (typeof storedOrder?.customerId === 'string' ? storedOrder.customerId : '');
    const storedCustomer =
      customerId && isSafeObjectKey(customerId)
        ? persistentDb.customers[customerId]
        : undefined;

    // Prioritize registered user account phone, then request phone, then order phone
    const rawRecipientPhone =
      (storedCustomer && typeof storedCustomer.phone === 'string' && storedCustomer.phone) ||
      sanitizeShortString(body.customerPhone, 32) ||
      (typeof storedOrder?.customerPhone === 'string' ? storedOrder.customerPhone : '');

    const recipientPhone = normalizePhoneDigits(rawRecipientPhone);
    const internationalPhone = formatLaoInternationalPhone(recipientPhone);
    const senderPhone = normalizePhoneDigits(getCleanEnv('ADMIN_SENDER_PHONE')) || DEFAULT_SINGLE_ADMIN_PHONE;
    const messageText = LAO_SHIPPING_NOTIFY_TEXT;
    const whatsappUrl = internationalPhone
      ? `https://wa.me/${encodeURIComponent(internationalPhone)}?text=${encodeURIComponent(
          messageText
        )}`
      : '';

    if (!internationalPhone) {
      res.json({
        ok: false,
        sentAutomatically: false,
        sentVia: 'none',
        senderPhone,
        recipientPhone: '',
        internationalPhone: '',
        messageText,
        whatsappUrl: '',
        error: 'ບໍ່ພົບເບີໂທລະສັບຂອງລູກຄ້າໃນອໍເດີ້ນີ້',
      });
      return;
    }

    let sentAutomatically = false;
    let sentVia: 'whatsapp_cloud' | 'ultramsg' | 'twilio' | 'manual_whatsapp_link' =
      'manual_whatsapp_link';

    // Provider 1: Meta WhatsApp Cloud API (if configured in Vercel env)
    const waCloudToken = getCleanEnv('WHATSAPP_CLOUD_ACCESS_TOKEN');
    const waCloudPhoneId = getCleanEnv('WHATSAPP_CLOUD_PHONE_NUMBER_ID');
    if (!sentAutomatically && waCloudToken && waCloudPhoneId) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const r = await fetch(
            `https://graph.facebook.com/v20.0/${encodeURIComponent(waCloudPhoneId)}/messages`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${waCloudToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: internationalPhone,
                type: 'text',
                text: { body: messageText },
              }),
              signal: controller.signal,
            }
          );
          if (r.ok) {
            sentAutomatically = true;
            sentVia = 'whatsapp_cloud';
          }
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        // fall through to next provider
      }
    }

    // Provider 2: UltraMsg WhatsApp API (linked directly to Admin WhatsApp 02097315462)
    const ultraInstance = getCleanEnv('ULTRAMSG_INSTANCE_ID');
    const ultraToken = getCleanEnv('ULTRAMSG_TOKEN');
    if (!sentAutomatically && ultraInstance && ultraToken) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const form = new URLSearchParams({
            token: ultraToken,
            to: `+${internationalPhone}`,
            body: messageText,
          });
          const r = await fetch(
            `https://api.ultramsg.com/${encodeURIComponent(ultraInstance)}/messages/chat`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: form.toString(),
              signal: controller.signal,
            }
          );
          if (r.ok) {
            sentAutomatically = true;
            sentVia = 'ultramsg';
          }
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        // fall through to next provider
      }
    }

    // Provider 3: Twilio SMS / WhatsApp API
    const twilioSid = getCleanEnv('TWILIO_ACCOUNT_SID');
    const twilioToken = getCleanEnv('TWILIO_AUTH_TOKEN');
    const twilioFrom = getCleanEnv('TWILIO_FROM_NUMBER');
    if (!sentAutomatically && twilioSid && twilioToken && twilioFrom) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const isWhatsAppFrom = twilioFrom.toLowerCase().startsWith('whatsapp:');
          const toTarget = isWhatsAppFrom
            ? `whatsapp:+${internationalPhone}`
            : `+${internationalPhone}`;
          const form = new URLSearchParams({
            From: twilioFrom,
            To: toTarget,
            Body: messageText,
          });
          const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`, 'utf8').toString('base64');
          const r = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
              twilioSid
            )}/Messages.json`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${basicAuth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
              signal: controller.signal,
            }
          );
          if (r.ok) {
            sentAutomatically = true;
            sentVia = 'twilio';
          }
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        // fall through to manual_whatsapp_link
      }
    }

    res.json({
      ok: true,
      sentAutomatically,
      sentVia,
      senderPhone,
      recipientPhone,
      internationalPhone,
      messageText,
      whatsappUrl,
    });
  });

  const notifiedChatOpenSessions = new Set<string>();

  app.post('/api/notifications/gmail-webhook', chatWriteLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      subject?: unknown;
      message?: unknown;
      eventType?: unknown;
      orderId?: unknown;
      applicationId?: unknown;
      sessionId?: unknown;
      customerId?: unknown;
      customerName?: unknown;
      customerPhone?: unknown;
      itemsSummary?: unknown;
      shippingBranch?: unknown;
      paymentMethodLabel?: unknown;
      paymentAccountUsed?: unknown;
      storeId?: unknown;
      storeName?: unknown;
      storeOwnerEmail?: unknown;
      shopCode?: unknown;
      shopType?: unknown;
      storeTargets?: unknown;
      total?: unknown;
      paymentStatus?: unknown;
      timestamp?: unknown;
    };
    const cleanSubject = sanitizeShortString(body.subject, 200);
    const cleanMessage = sanitizeShortString(body.message, 4000);
    if (!cleanSubject || !cleanMessage) {
      res.json({ ok: true, forwarded: false });
      return;
    }

    const eventType = sanitizeShortString(body.eventType, 64);
    const orderId = sanitizeShortString(body.orderId, 64);
    const applicationId = sanitizeShortString(body.applicationId, 64);
    const sessionId = sanitizeShortString(body.sessionId, 120);
    const customerId = sanitizeShortString(body.customerId, 64);
    const customerName = sanitizeShortString(body.customerName, 120);
    const customerPhone = sanitizeShortString(body.customerPhone, 32);
    const itemsSummary = sanitizeShortString(body.itemsSummary, 1000);
    const shippingBranch = sanitizeShortString(body.shippingBranch, 240);
    const paymentMethodLabel = sanitizeShortString(body.paymentMethodLabel, 120);
    const paymentAccountUsed = sanitizeShortString(body.paymentAccountUsed, 240);
    const storeId = sanitizeShortString(body.storeId, 100);
    const storeName = sanitizeShortString(body.storeName, 120);
    const bodyStoreOwnerEmail = sanitizeShortString(body.storeOwnerEmail, 160).toLowerCase();
    const bodyShopCode = sanitizeShortString(body.shopCode, 64);
    const bodyShopType: 'general' | 'game_topup' | undefined =
      body.shopType === 'game_topup'
        ? 'game_topup'
        : body.shopType === 'general'
        ? 'general'
        : undefined;
    const paymentStatus = sanitizeShortString(body.paymentStatus, 64);
    const timestamp = sanitizeShortString(body.timestamp, 64);
    const numericTotal =
      typeof body.total === 'number' && Number.isFinite(body.total)
        ? Math.max(0, Math.round(body.total))
        : null;

    const baseUrl = resolvePublicSiteBaseUrl(req);
    const now = Date.now();
    const isPaymentEvent =
      eventType === 'qr_payment_opened' || eventType === 'qr_payment_game_topup';
    const isStoreChatEvent = eventType === 'store_chat_opened';
    const isShopAppEvent = eventType === 'shop_application';
    const isKycEvent = eventType === 'kyc_submitted';
    const isKycStatusEvent =
      eventType === 'kyc_approved' || eventType === 'kyc_rejected';
    const isSupportEvent = eventType === 'support_contact';

    // Chat notifications must fire ONLY ONCE per chat session to Admin
    if (isStoreChatEvent || isSupportEvent) {
      const chatDedupKey = `${eventType}:${sessionId || `${customerId || customerPhone || 'guest'}:${storeId || 'support'}`}`;
      if (notifiedChatOpenSessions.has(chatDedupKey)) {
        res.json({ ok: true, forwarded: false, deduplicated: true });
        return;
      }
      notifiedChatOpenSessions.add(chatDedupKey);
      if (notifiedChatOpenSessions.size > 5000) {
        const firstKey = notifiedChatOpenSessions.values().next().value;
        if (firstKey) notifiedChatOpenSessions.delete(firstKey);
      }
    }

    const entityType: EmailEntityType = isStoreChatEvent
      ? 'store_chat'
      : isShopAppEvent
      ? 'shop_application'
      : isKycEvent || isKycStatusEvent
      ? 'kyc'
      : isSupportEvent
      ? 'support'
      : 'order';

    const targetTab =
      isKycEvent || isKycStatusEvent
        ? 'customers'
        : isShopAppEvent
        ? 'shop_apps'
        : isSupportEvent || isStoreChatEvent
        ? 'chats'
        : 'orders';

    const targetEntityId = isStoreChatEvent
      ? sessionId || orderId || storeId || 'STORE_CHAT'
      : isShopAppEvent
      ? applicationId || orderId || customerPhone || 'SHOP_APP'
      : isKycEvent
      ? customerId || orderId || 'KYC'
      : isSupportEvent
      ? customerId || orderId || 'SUPPORT'
      : orderId || 'DASHBOARD';

    const isValidEmail = (em?: string): em is string =>
      Boolean(em && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em.trim()));

    interface ResolvedStoreOwnerTarget {
      email: string;
      storeId: string;
      storeName: string;
      shopCode?: string;
      shopType: 'general' | 'game_topup';
      accountId?: string;
      ownerDisplayName?: string;
      ownerPhone?: string;
    }

    const resolvedStoreOwners: ResolvedStoreOwnerTarget[] = [];
    const seenOwnerKeys = new Set<string>();

    const tryAddStoreOwner = (candidate: {
      storeId?: string;
      storeName?: string;
      ownerEmail?: string;
      shopCode?: string;
      shopType?: 'general' | 'game_topup';
    }) => {
      const cStoreId = sanitizeShortString(candidate.storeId, 100);
      const cStoreName = sanitizeShortString(candidate.storeName, 120);
      const cEmailRaw = sanitizeShortString(candidate.ownerEmail, 160).toLowerCase();

      const matchedAdmin = Object.values(persistentDb.managedAdmins || {}).find(
        (m) =>
          m.role === 'shop_owner' &&
          ((cStoreId && m.storeId === cStoreId) ||
            (cStoreName &&
              m.storeName &&
              m.storeName.trim().toLowerCase() === cStoreName.trim().toLowerCase()))
      );
      const matchedApp = Object.values(persistentDb.shopApplications || {}).find(
        (a) =>
          a.status === 'approved' &&
          ((cStoreId && a.approvedStoreId === cStoreId) ||
            (cStoreName &&
              a.storeName &&
              a.storeName.trim().toLowerCase() === cStoreName.trim().toLowerCase()))
      );
      const sharedStores = Array.isArray(persistentDb.shared.stores)
        ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
        : [];
      const matchedSharedStore = sharedStores.find(
        (s) =>
          s &&
          ((cStoreId && s.id === cStoreId) ||
            (cStoreName &&
              typeof s.name === 'string' &&
              s.name.trim().toLowerCase() === cStoreName.trim().toLowerCase()))
      );

      const finalEmail = [
        matchedAdmin?.email,
        matchedApp?.email,
        typeof matchedSharedStore?.ownerEmail === 'string'
          ? matchedSharedStore.ownerEmail
          : undefined,
        cEmailRaw,
      ]
        .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
        .find((e) => isValidEmail(e));

      const finalStoreId =
        matchedAdmin?.storeId ||
        matchedApp?.approvedStoreId ||
        (typeof matchedSharedStore?.id === 'string' ? matchedSharedStore.id : '') ||
        cStoreId;

      if (!finalEmail || !finalStoreId) return;
      const dedupeKey = `${finalEmail}|${finalStoreId}`;
      if (seenOwnerKeys.has(dedupeKey)) return;
      seenOwnerKeys.add(dedupeKey);

      resolvedStoreOwners.push({
        email: finalEmail,
        storeId: finalStoreId,
        storeName:
          matchedAdmin?.storeName ||
          matchedApp?.storeName ||
          (typeof matchedSharedStore?.name === 'string' ? matchedSharedStore.name : '') ||
          cStoreName ||
          'ຮ້ານຄ້າ MiniShop',
        shopCode:
          matchedAdmin?.shopCode ||
          matchedAdmin?.adminId ||
          matchedApp?.approvedShopCode ||
          (typeof matchedSharedStore?.shopCode === 'string'
            ? matchedSharedStore.shopCode
            : undefined) ||
          sanitizeShortString(candidate.shopCode, 64) ||
          undefined,
        shopType:
          matchedAdmin?.shopType === 'game_topup' ||
          matchedApp?.shopType === 'game_topup' ||
          matchedSharedStore?.shopType === 'game_topup' ||
          candidate.shopType === 'game_topup'
            ? 'game_topup'
            : 'general',
        accountId: matchedAdmin?.id || matchedApp?.approvedAdminAccountId,
        ownerDisplayName: matchedAdmin?.displayName || matchedApp?.ownerFullName,
        ownerPhone: matchedAdmin?.phoneNormalized || matchedApp?.phone,
      });
    };

    if (isPaymentEvent || isStoreChatEvent) {
      if (Array.isArray(body.storeTargets)) {
        for (const t of body.storeTargets.slice(0, 10)) {
          if (t && typeof t === 'object') {
            const rec = t as Record<string, unknown>;
            tryAddStoreOwner({
              storeId: typeof rec.storeId === 'string' ? rec.storeId : undefined,
              storeName: typeof rec.storeName === 'string' ? rec.storeName : undefined,
              ownerEmail: typeof rec.ownerEmail === 'string' ? rec.ownerEmail : undefined,
              shopCode: typeof rec.shopCode === 'string' ? rec.shopCode : undefined,
              shopType:
                rec.shopType === 'game_topup'
                  ? 'game_topup'
                  : rec.shopType === 'general'
                  ? 'general'
                  : undefined,
            });
          }
        }
      }
      if (storeId || storeName || bodyStoreOwnerEmail) {
        tryAddStoreOwner({
          storeId,
          storeName,
          ownerEmail: bodyStoreOwnerEmail,
          shopCode: bodyShopCode,
          shopType: bodyShopType || (eventType === 'qr_payment_game_topup' ? 'game_topup' : 'general'),
        });
      }
      if (orderId && isSafeObjectKey(orderId) && persistentDb.orders[orderId]) {
        const storedOrd = persistentDb.orders[orderId] as Record<string, unknown>;
        const items = Array.isArray(storedOrd.items)
          ? (storedOrd.items as Array<Record<string, unknown>>)
          : [];
        for (const it of items) {
          if (it && (typeof it.storeId === 'string' || typeof it.storeName === 'string')) {
            tryAddStoreOwner({
              storeId: typeof it.storeId === 'string' ? it.storeId : undefined,
              storeName: typeof it.storeName === 'string' ? it.storeName : undefined,
              shopType:
                storedOrd.orderType === 'game_topup' ? 'game_topup' : 'general',
            });
          }
        }
      }
    }

    const webhookUrl = getCleanEnv('GMAIL_WEBHOOK_URL') || DEFAULT_GMAIL_WEBHOOK_URL;
    const callmebotPhone = getCleanEnv('CALLMEBOT_PHONE');
    const callmebotKey = getCleanEnv('CALLMEBOT_APIKEY');
    const telegramToken = getCleanEnv('TELEGRAM_BOT_TOKEN');
    const telegramChatId = getCleanEnv('TELEGRAM_CHAT_ID');

    const postToGmailWebhook = async (payload: Record<string, unknown>): Promise<boolean> => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
          const upstream = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
            redirect: 'follow',
            signal: controller.signal,
          });
          return upstream.ok;
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        return false;
      }
    };

    const tasks: Array<Promise<boolean>> = [];

    const bodyRecipientRole = sanitizeShortString(
      (body as { recipientRole?: unknown }).recipientRole,
      32
    );
    const bodyRecipientEmail = sanitizeShortString(
      (body as { recipientEmail?: unknown }).recipientEmail,
      160
    ).toLowerCase();

    // A) Customer Approval Result Email ONLY (Rider / Shop / Game Top-Up / KYC approved -> send to Customer's Gmail)
    // NEVER send any email to OWNER_ADMIN_EMAIL (Admin Gmail alerts are permanently disabled).
    if (
      (eventType === 'customer_approval_email' || bodyRecipientRole === 'customer') &&
      isValidEmail(bodyRecipientEmail) &&
      bodyRecipientEmail !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!adminSession || adminSession.role === 'shop_owner') {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
        return;
      }
      const customerPayload: Record<string, unknown> = {
        to: bodyRecipientEmail,
        recipient: bodyRecipientEmail,
        recipientEmail: bodyRecipientEmail,
        email: bodyRecipientEmail,
        targetEmail: bodyRecipientEmail,
        recipientRole: 'customer',
        subject: cleanSubject,
        message: cleanMessage,
        eventType: eventType || 'customer_approval_email',
        customerId,
        customerName,
        customerPhone,
        storeName,
        shopCode: bodyShopCode,
        timestamp,
      };
      const delivered = await postToGmailWebhook(customerPayload);
      res.json({ ok: true, forwarded: delivered, recipientRole: 'customer' });
      return;
    }

    // B) Admin Real-Time In-App + Web Push ONLY (ZERO Gmail sent to Admin!)
    // Strictly allow ONLY:
    //  1) Customer opens QR Code waiting for payment (qr_payment_opened / qr_payment_game_topup)
    //  2) Customer submits registration/KYC form (shop_application / kyc_submitted / rider_application)
    const isRiderAppEvent = eventType === 'rider_application';
    const isAdminAllowedAlert =
      isPaymentEvent || isShopAppEvent || isKycEvent || isRiderAppEvent;

    if (isPaymentEvent) {
      broadcastRealtimeEvent('orders_updated', { orderId: targetEntityId });
    } else if (isShopAppEvent) {
      broadcastRealtimeEvent('shop_application_created', {
        applicationId: targetEntityId,
        storeName,
        shopType: bodyShopType || 'general',
      });
    } else if (isKycEvent) {
      broadcastRealtimeEvent('customers_updated', { customerId: targetEntityId });
    } else if (isRiderAppEvent) {
      broadcastRealtimeEvent('riders_updated', { riderId: targetEntityId });
    }

    if (isAdminAllowedAlert) {
      tasks.push(
        sendPushToAdminDevices({
          title: cleanSubject.slice(0, 120),
          body: cleanMessage.slice(0, 220),
          url: '/admin',
          tag: `admin-${eventType || 'event'}-${targetEntityId}`,
          data: {
            eventType,
            orderId: targetEntityId,
            tab: targetTab,
          },
        }).then((count) => count > 0)
      );
    }

    // C) Direct Phone Web Push to subscribed Shop Owner devices (Order/QR Payment ONLY — NEVER chat notifications, ZERO Admin Gmail)
    if (isPaymentEvent && resolvedStoreOwners.length > 0) {
      for (const ownerTarget of resolvedStoreOwners) {
        tasks.push(
          sendPushToShopOwnerDevices({
            storeId: ownerTarget.storeId,
            title: `💳 [${ownerTarget.storeName}] ມີອໍເດີ້ໃໝ່ #${targetEntityId}`.slice(0, 120),
            body: cleanMessage.slice(0, 220),
            url: '/shop',
            tag: `shop-${ownerTarget.storeId}-${eventType || 'order'}-${targetEntityId}`,
            data: {
              eventType,
              orderId: targetEntityId,
              storeId: ownerTarget.storeId,
              tab: 'orders',
            },
          }).then((count) => count > 0)
        );
      }
    }

    const results = await Promise.all(tasks);
    const forwarded = results.some(Boolean);
    // Always return HTTP 200 so non-critical webhook issues never surface as red browser console errors
    res.json({
      ok: true,
      forwarded,
      adminEmailDisabled: true,
      storeOwnersNotified: isPaymentEvent
        ? resolvedStoreOwners.map((s) => s.storeName)
        : [],
    });
  });

  // ==================== DIRECT PHONE WEB PUSH NOTIFICATIONS ====================
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      ok: true,
      publicKey: WEB_PUSH_VAPID_KEYS.publicKey,
    });
  });

  app.post('/api/push/subscribe', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      subscription?: {
        endpoint?: unknown;
        keys?: { p256dh?: unknown; auth?: unknown };
      };
      customerId?: unknown;
      phone?: unknown;
      role?: unknown;
    };

    const endpoint = sanitizeShortString(body.subscription?.endpoint, 1000);
    const p256dh = sanitizeShortString(body.subscription?.keys?.p256dh, 200);
    const authKey = sanitizeShortString(body.subscription?.keys?.auth, 100);

    if (!isAllowedWebPushEndpoint(endpoint) || !p256dh || !authKey) {
      res.status(400).json({ error: 'ຂໍ້ມູນ Push Subscription ບໍ່ຖືກຕ້ອງ' });
      return;
    }

    let role: 'customer' | 'admin' | 'shop_owner' | 'rider' = 'customer';
    let storeId: string | undefined;
    let riderId: string | undefined;
    let customerId: string | undefined;
    let phone: string | undefined;
    if (body.role === 'admin') {
      const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!adminSession || adminSession.role === 'shop_owner') {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
        return;
      }
      role = 'admin';
    } else if (body.role === 'shop_owner') {
      const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
      if (!adminSession || adminSession.role !== 'shop_owner' || !adminSession.storeId) {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບຮ້ານຄ້າກ່ອນ' });
        return;
      }
      role = 'shop_owner';
      storeId = adminSession.storeId;
    } else if (body.role === 'rider') {
      const riderSession = verifyRiderToken(extractRiderTokenFromReq(req));
      if (!riderSession || !riderSession.riderId) {
        res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບໄຣເດີ້ກ່ອນ' });
        return;
      }
      role = 'rider';
      riderId = riderSession.riderId;
    } else {
      const custSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
      if (custSession) {
        customerId = custSession.customerId;
        phone = custSession.phoneNormalized || undefined;
      }
    }

    const userAgent = sanitizeShortString(req.headers['user-agent'], 180) || undefined;

    const subMap = getPushSubscriptionsMap();
    const prevDev = subMap[endpoint];
    const portalFromRole: PushPortalScope =
      role === 'admin'
        ? 'admin'
        : role === 'shop_owner'
        ? 'shop'
        : role === 'rider'
        ? 'rider'
        : 'customer';
    const now = Date.now();
    subMap[endpoint] = {
      endpoint,
      keys: { p256dh, auth: authKey },
      customerId,
      phone,
      role,
      storeId,
      riderId,
      userAgent,
      isForeground: typeof prevDev?.isForeground === 'boolean' ? prevDev.isForeground : true,
      foregroundPortal: prevDev?.foregroundPortal || portalFromRole,
      lastPresenceAt: prevDev?.lastPresenceAt || now,
      updatedAt: now,
    };

    // Cap stored push devices to prevent unbounded growth
    const entries = Object.entries(subMap);
    if (entries.length > 5000) {
      entries
        .sort((a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0))
        .slice(0, entries.length - 5000)
        .forEach(([ep]) => {
          delete subMap[ep];
          pushEndpointPresence.delete(ep);
        });
    }

    savePersistentDb();
    res.json({ ok: true, role });
  });

  app.post('/api/push/unsubscribe', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as { endpoint?: unknown };
    const endpoint = sanitizeShortString(body.endpoint, 1000);
    if (endpoint) {
      const subMap = getPushSubscriptionsMap();
      pushEndpointPresence.delete(endpoint);
      if (subMap[endpoint]) {
        delete subMap[endpoint];
        savePersistentDb();
      }
    }
    res.json({ ok: true });
  });

  // Lightweight foreground/background presence heartbeat across all 4 portals
  // (customer / admin / shop / rider) — supports fetch() and navigator.sendBeacon()
  app.post(
    '/api/push/presence',
    express.text({ type: 'text/plain', limit: '4kb' }),
    (req, res) => {
      // navigator.sendBeacon cannot attach custom X-Requested-With headers,
      // so validate strict same-origin via Sec-Fetch-Site or Origin allowlist.
      const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
      const originHeader =
        typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
      const allowedHosts = getAllowedHostnames(req);
      const originHost = originHeader ? normalizeHostname(originHeader) : '';
      const isSameOriginAllowed =
        verifyMutationOrigin(req) ||
        secFetchSite === 'same-origin' ||
        (Boolean(originHost) && allowedHosts.has(originHost));
      if (!isSameOriginAllowed) {
        res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
        return;
      }
      let rawBody: Record<string, unknown> = {};
      if (typeof req.body === 'string') {
        try {
          const parsed = JSON.parse(req.body);
          if (parsed && typeof parsed === 'object') {
            rawBody = parsed as Record<string, unknown>;
          }
        } catch {
          rawBody = {};
        }
      } else if (req.body && typeof req.body === 'object') {
        rawBody = req.body as Record<string, unknown>;
      }

      const endpoint = sanitizeShortString(rawBody.endpoint, 1000);
      const portal = normalizePushPortalScope(rawBody.portal) || 'customer';
      const visible = rawBody.visible === true;

      if (endpoint && isAllowedWebPushEndpoint(endpoint)) {
        recordPushDevicePresence(endpoint, portal, visible);
      }
      res.json({ ok: true, visible, portal });
    }
  );

  app.post('/api/push/test', mutationFormLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const hasAuthSession = Boolean(
      verifyAdminToken(extractAdminTokenFromReq(req)) ||
        verifyCustomerToken(extractCustomerTokenFromReq(req)) ||
        verifyRiderToken(extractRiderTokenFromReq(req))
    );
    if (!hasAuthSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນທົດສອບການແຈ້ງເຕືອນ' });
      return;
    }
    const body = (req.body || {}) as {
      subscription?: {
        endpoint?: unknown;
        keys?: { p256dh?: unknown; auth?: unknown };
      };
      title?: unknown;
      body?: unknown;
    };
    const endpoint = sanitizeShortString(body.subscription?.endpoint, 1000);
    const p256dh = sanitizeShortString(body.subscription?.keys?.p256dh, 200);
    const authKey = sanitizeShortString(body.subscription?.keys?.auth, 100);
    if (!isAllowedWebPushEndpoint(endpoint) || !p256dh || !authKey) {
      res.status(400).json({ ok: false, delivered: false });
      return;
    }
    const subscription: WebPushSubscriptionRecord = {
      endpoint,
      keys: { p256dh, auth: authKey },
    };
    const result = await sendWebPushNotification(
      subscription,
      {
        title: sanitizeShortString(body.title, 120) || 'Mini Shop',
        body:
          sanitizeShortString(body.body, 240) ||
          'ທົດສອບການແຈ້ງເຕືອນເທິງມືຖືສຳເລັດແລ້ວ!',
        url: '/',
        tag: 'minishop-test-push',
      },
      WEB_PUSH_VAPID_KEYS
    );
    res.json({ ok: true, delivered: result.ok, status: result.status });
  });

  app.post('/api/push/send-customer', mutationFormLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    const body = (req.body || {}) as {
      customerId?: unknown;
      phone?: unknown;
      title?: unknown;
      body?: unknown;
      url?: unknown;
      tag?: unknown;
    };
    const customerId = sanitizeShortString(body.customerId, 80) || undefined;
    const phone = sanitizeShortString(body.phone, 40) || undefined;
    const title = sanitizeShortString(body.title, 140);
    const messageBody = sanitizeShortString(body.body, 320);
    const url = sanitizeShortString(body.url, 300) || '/';
    const tag = sanitizeShortString(body.tag, 80) || undefined;

    if (!title || !messageBody || (!customerId && !phone)) {
      res.json({ ok: true, delivered: 0 });
      return;
    }

    const delivered = await sendPushToCustomerDevices({
      customerId,
      phone,
      title,
      body: messageBody,
      url,
      tag,
    });
    res.json({ ok: true, delivered });
  });

  // Auto Error Logger: receive frontend runtime / boundary / API-retry error reports safely
  app.post('/api/system/error-log', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    try {
      const body =
        req.body && typeof req.body === 'object'
          ? (req.body as Record<string, unknown>)
          : {};
      const cause = sanitizeShortString(body.cause, 500);
      if (!cause) {
        res.status(200).json({ ok: true, skipped: true });
        return;
      }
      const saved = recordSystemErrorLog({
        id: sanitizeShortString(body.id, 64) || undefined,
        timestamp: sanitizeShortString(body.timestamp, 64) || undefined,
        origin: 'frontend',
        source: sanitizeShortString(body.source, 64) || 'frontend',
        fileName: sanitizeShortString(body.fileName, 260) || 'unknown',
        lineNumber:
          typeof body.lineNumber === 'number' &&
          Number.isFinite(body.lineNumber)
            ? body.lineNumber
            : null,
        columnNumber:
          typeof body.columnNumber === 'number' &&
          Number.isFinite(body.columnNumber)
            ? body.columnNumber
            : null,
        cause,
        componentName: sanitizeShortString(body.componentName, 120) || undefined,
        url: sanitizeShortString(body.url, 300) || undefined,
      });
      res.status(200).json({ ok: true, id: saved.id });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  // Super Admin Error Logs Inspector (view recent frontend + backend error diagnostics)
  app.get('/api/admin/error-logs', (req, res) => {
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນກ່ອນ' });
      return;
    }
    const logs = Array.isArray(persistentDb.errorLogs)
      ? persistentDb.errorLogs
      : [];
    res.json({ ok: true, count: logs.length, logs: logs.slice(0, 100) });
  });

  // =========================================================================
  // DEDICATED RIDER PORTAL API ROUTES (rider.minishoplaos.net / /rider)
  // Isolated token & cookie (minishop_rider_session) — never accepted by Admin routes
  // =========================================================================

  function generateUniqueRiderId(): string {
    const existingIds = new Set(
      Object.values(persistentDb.riders || {}).map((r) => normalizeAdminId(r.riderId))
    );
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const candidate = `RIDER-${crypto.randomInt(1000, 9999)}`;
      if (!existingIds.has(normalizeAdminId(candidate))) {
        return candidate;
      }
    }
    return `RIDER-${String(Date.now()).slice(-4)}`;
  }

  app.get('/api/rider/session', (req, res) => {
    const rawToken = extractRiderTokenFromReq(req);
    const session = verifyRiderToken(rawToken);
    if (!session) {
      if (rawToken) {
        res.setHeader(
          'Set-Cookie',
          buildRiderCookieHeader('', 0, isSecureRequest(req))
        );
      }
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      accountId: session.accountId,
      riderId: session.riderId,
      phone: session.phoneNormalized,
      displayName: session.displayName,
      vehicleType: session.vehicleType,
      plateNumber: session.plateNumber,
      serviceProvince: session.serviceProvince,
      isOnline: session.isOnline,
      expiresAt: session.exp,
    });
  });

  app.post('/api/rider/register', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const body = (req.body || {}) as {
      displayName?: unknown;
      phone?: unknown;
      password?: unknown;
      vehicleType?: unknown;
      plateNumber?: unknown;
      serviceProvince?: unknown;
      docType?: unknown;
      docNumber?: unknown;
      docFrontImageUrl?: unknown;
      riderFaceImageUrl?: unknown;
      vehiclePhotoUrl?: unknown;
      firebaseUid?: unknown;
      preferredRiderId?: unknown;
    };
    const displayName = sanitizeShortString(body.displayName, 120);
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const password = normalizePasswordInput(
      typeof body.password === 'string' ? body.password : ''
    );
    const vehicleType = normalizeRiderVehicleType(body.vehicleType);
    const plateNumber = sanitizeShortString(body.plateNumber, 48) || undefined;
    const serviceProvince = sanitizeShortString(body.serviceProvince, 120) || undefined;
    const docType =
      body.docType === 'id_card' ||
      body.docType === 'passport' ||
      body.docType === 'family_book' ||
      body.docType === 'driver_license'
        ? body.docType
        : undefined;
    const docNumber = sanitizeShortString(body.docNumber, 64) || undefined;
    const docFrontImageUrl = sanitizeSafeMediaUrl(body.docFrontImageUrl, 500000) || undefined;
    const riderFaceImageUrl = sanitizeSafeMediaUrl(body.riderFaceImageUrl, 500000) || undefined;
    const vehiclePhotoUrl = sanitizeSafeMediaUrl(body.vehiclePhotoUrl, 500000) || undefined;
    const firebaseUid = sanitizeShortString(body.firebaseUid, 128) || undefined;
    const preferredRiderId = cleanAdminIdStrict(
      typeof body.preferredRiderId === 'string' ? body.preferredRiderId : ''
    );

    if (!displayName || phoneNormalized.replace(/\D/g, '').length < 6 || password.length < 4) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່, ເບີໂທລະສັບ ແລະ ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ) ໃຫ້ຄົບຖ້ວນ',
      });
      return;
    }

    if (!persistentDb.riders || typeof persistentDb.riders !== 'object') {
      persistentDb.riders = {};
    }

    const dupPhone = Object.values(persistentDb.riders).find((r) =>
      phonesMatch(phoneNormalized, r.phoneNormalized)
    );
    if (dupPhone) {
      res.status(409).json({
        error: `ເບີໂທນີ້ໄດ້ລົງທະບຽນໄຣເດີ້ແລ້ວ (${dupPhone.riderId}) ກະລຸນາເຂົ້າສູ່ລະບົບ ຫຼື ຕິດຕໍ່ແອັດມິນ`,
      });
      return;
    }

    const now = Date.now();
    const id = firebaseUid || `RDR-${now}-${crypto.randomInt(100, 999)}`;
    const riderId =
      preferredRiderId && /^RIDER-[A-Z0-9_-]{3,16}$/i.test(preferredRiderId)
        ? preferredRiderId.toUpperCase()
        : generateUniqueRiderId();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    const record: StoredRiderAccountRecord = {
      id,
      firebaseUid,
      riderId,
      phone: phoneNormalized,
      phoneNormalized,
      displayName,
      vehicleType,
      plateNumber,
      serviceProvince,
      docType,
      docNumber,
      docFrontImageUrl,
      riderFaceImageUrl,
      vehiclePhotoUrl,
      isOnline: true,
      status: 'pending_approval',
      passwordSalt: salt,
      passwordHashHex: hash,
      createdAt: now,
      updatedAt: now,
    };

    persistentDb.riders[id] = record;
    savePersistentDb();
    broadcastRealtimeEvent('riders_updated');

    void sendPushToAdminDevices({
      title: `🛵 ມີຜູ້ສະໝັກໄຣເດີ້ໃໝ່ (${riderId})`,
      body: `${displayName} · ${phoneNormalized}${serviceProvince ? ` · ${serviceProvince}` : ''}`,
      url: '/admin',
      tag: `admin-rider-register-${id}`,
      data: { riderId, accountId: id },
    }).catch(() => undefined);

    res.status(201).json({
      ok: true,
      rider: toPublicRiderAccount(record),
      message: `ສົ່ງຄຳຂໍສະໝັກໄຣເດີ້ສຳເລັດ! ລະຫັດໄຣເດີ້ຂອງທ່ານຄື ${riderId} — ກະລຸນາລໍຖ້າແອັດມິນອະນຸມັດສິດກ່ອນເຂົ້າສູ່ລະບົບ`,
    });
  });

  // Authoritative Firebase Auth + Cloud Firestore Rider Session Exchange
  // Cryptographically verifies Firebase ID token (r.<phone>@rider.minishop.app)
  // and reads riders/{uid} directly from Cloud Firestore to verify status === 'active'
  app.post('/api/rider/firebase-session', authRateLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const { idToken, riderId } = (req.body || {}) as {
      idToken?: unknown;
      riderId?: unknown;
    };
    const rawIdToken = typeof idToken === 'string' ? idToken.trim() : '';
    const rawRiderId = typeof riderId === 'string' ? cleanAdminIdStrict(riderId) : '';
    if (!rawIdToken) {
      res.status(400).json({ error: 'ບໍ່ພົບ Firebase ID Token ຂອງໄຣເດີ້' });
      return;
    }

    const verified = await verifyFirebaseRiderIdToken(rawIdToken);
    if (!verified) {
      res.status(401).json({ error: 'ໂທເຄັນຢືນຢັນຕົວຕົນໄຣເດີ້ບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸແລ້ວ' });
      return;
    }

    const cloudRider = await fetchAuthoritativeRiderFromFirestore(
      verified.uid,
      rawIdToken
    );
    if (!cloudRider) {
      res.status(404).json({
        error: 'ບໍ່ພົບຂໍ້ມູນບັນຊີໄຣເດີ້ໃນ Cloud Firestore ກະລຸນາຕິດຕໍ່ແອັດມິນ',
      });
      return;
    }

    if (
      rawRiderId &&
      !timingSafeStringEqual(
        rawRiderId.toUpperCase(),
        cloudRider.riderId.toUpperCase()
      )
    ) {
      res.status(403).json({ error: 'ລະຫັດໄຣເດີ້ (Rider ID) ບໍ່ຕົງກັບບັນຊີນີ້' });
      return;
    }

    if (cloudRider.status === 'pending_approval') {
      res.status(403).json({
        error:
          'ບັນຊີໄຣເດີ້ນີ້ຍັງລໍຖ້າການອະນຸມັດຈາກແອັດມິນ ກະລຸນາຕິດຕໍ່ແອັດມິນເພື່ອເປີດໃຊ້ງານ',
      });
      return;
    }
    if (cloudRider.status === 'suspended') {
      res.status(403).json({
        error: 'ບັນຊີໄຣເດີ້ນີ້ຖືກລະງັບການໃຊ້ງານຊົ່ວຄາວ ກະລຸນາຕິດຕໍ່ແອັດມິນ',
      });
      return;
    }

    const now = Date.now();
    const exp = now + RIDER_SESSION_TTL_MS;
    const payload: RiderSessionPayload = {
      accountId: verified.uid,
      riderId: cloudRider.riderId,
      phoneNormalized: cloudRider.phoneNormalized || verified.phoneFromEmail,
      displayName: cloudRider.displayName,
      vehicleType: cloudRider.vehicleType,
      plateNumber: cloudRider.plateNumber,
      serviceProvince: cloudRider.serviceProvince,
      isOnline: cloudRider.isOnline,
      iat: now,
      exp,
    };

    const token = signRiderToken(payload);
    res.setHeader(
      'Set-Cookie',
      buildRiderCookieHeader(token, RIDER_SESSION_TTL_SECONDS, isSecureRequest(req))
    );
    res.json({
      authenticated: true,
      accountId: payload.accountId,
      riderId: payload.riderId,
      phone: payload.phoneNormalized,
      displayName: payload.displayName,
      vehicleType: payload.vehicleType,
      plateNumber: payload.plateNumber,
      serviceProvince: payload.serviceProvince,
      isOnline: payload.isOnline,
      expiresAt: exp,
      token,
    });
  });

  app.post('/api/rider/login', authRateLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isRiderIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `ປ້ອນຂໍ້ມູນຜິດເກີນກຳນົດ ກະລຸນາລໍຖ້າອີກ ${Math.ceil(
          lockedSeconds / 60
        )} ນາທີແລ້ວລອງໃໝ່`,
      });
      return;
    }

    const { phone, riderId, password } = (req.body || {}) as {
      phone?: unknown;
      riderId?: unknown;
      password?: unknown;
    };
    const rawPhone = typeof phone === 'string' ? phone.trim() : '';
    const rawRiderId = typeof riderId === 'string' ? riderId.trim() : '';
    const rawPassword = typeof password === 'string' ? password.trim() : '';

    if (!rawPhone || !rawRiderId || !rawPassword) {
      res.status(400).json({
        error:
          'ກະລຸນາປ້ອນຂໍ້ມູນໃຫ້ຄົບທັງ 3 ຊ່ອງ: ເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ (Rider ID) ແລະ ລະຫັດຜ່ານ',
      });
      return;
    }

    const cleanId = cleanAdminIdStrict(rawRiderId);
    const cleanPass = normalizePasswordInput(rawPassword);

    // 1) Optional Env-bootstrapped Rider account (works across stateless cold starts)
    const envRider = getEnvBootstrapRiderAccount();
    if (
      envRider &&
      phonesMatch(rawPhone, envRider.phoneNormalized) &&
      timingSafeStringEqual(cleanId.toUpperCase(), envRider.riderId.toUpperCase()) &&
      timingSafeStringEqual(cleanPass, envRider.password)
    ) {
      riderFailedAttempts.delete(ip);
      const now = Date.now();
      const exp = now + RIDER_SESSION_TTL_MS;
      const payload: RiderSessionPayload = {
        accountId: envRider.accountId,
        riderId: envRider.riderId,
        phoneNormalized: envRider.phoneNormalized,
        displayName: envRider.displayName,
        vehicleType: envRider.vehicleType,
        plateNumber: envRider.plateNumber,
        serviceProvince: envRider.serviceProvince,
        isOnline: true,
        iat: now,
        exp,
      };
      const token = signRiderToken(payload);
      res.setHeader(
        'Set-Cookie',
        buildRiderCookieHeader(token, RIDER_SESSION_TTL_SECONDS, isSecureRequest(req))
      );
      res.json({
        authenticated: true,
        accountId: payload.accountId,
        riderId: payload.riderId,
        phone: payload.phoneNormalized,
        displayName: payload.displayName,
        vehicleType: payload.vehicleType,
        plateNumber: payload.plateNumber,
        serviceProvince: payload.serviceProvince,
        isOnline: payload.isOnline,
        expiresAt: exp,
        token,
      });
      return;
    }

    // 2) Registered Rider accounts in persistentDb.riders
    const ridersMap = persistentDb.riders || {};
    const matchedRider = Object.values(ridersMap).find(
      (rec) =>
        phonesMatch(rawPhone, rec.phoneNormalized) &&
        timingSafeStringEqual(cleanId.toUpperCase(), cleanAdminIdStrict(rec.riderId).toUpperCase())
    );

    if (matchedRider) {
      const candidateHash = hashPasswordScrypt(cleanPass, matchedRider.passwordSalt);
      if (timingSafeHexEqual(candidateHash, matchedRider.passwordHashHex)) {
        if (matchedRider.status === 'pending_approval') {
          res.status(403).json({
            error:
              'ບັນຊີໄຣເດີ້ນີ້ຍັງລໍຖ້າການອະນຸມັດຈາກແອັດມິນ ກະລຸນາຕິດຕໍ່ແອັດມິນເພື່ອເປີດໃຊ້ງານ',
          });
          return;
        }
        if (matchedRider.status === 'suspended') {
          res.status(403).json({
            error: 'ບັນຊີໄຣເດີ້ນີ້ຖືກລະງັບການໃຊ້ງານຊົ່ວຄາວ ກະລຸນາຕິດຕໍ່ແອັດມິນ',
          });
          return;
        }

        riderFailedAttempts.delete(ip);
        const now = Date.now();
        const exp = now + RIDER_SESSION_TTL_MS;
        const payload: RiderSessionPayload = {
          accountId: matchedRider.id,
          riderId: matchedRider.riderId,
          phoneNormalized: matchedRider.phoneNormalized,
          displayName: matchedRider.displayName,
          vehicleType: matchedRider.vehicleType,
          plateNumber: matchedRider.plateNumber,
          serviceProvince: matchedRider.serviceProvince,
          isOnline: matchedRider.isOnline,
          iat: now,
          exp,
        };
        const token = signRiderToken(payload);
        res.setHeader(
          'Set-Cookie',
          buildRiderCookieHeader(token, RIDER_SESSION_TTL_SECONDS, isSecureRequest(req))
        );
        res.json({
          authenticated: true,
          accountId: payload.accountId,
          riderId: payload.riderId,
          phone: payload.phoneNormalized,
          displayName: payload.displayName,
          vehicleType: payload.vehicleType,
          plateNumber: payload.plateNumber,
          serviceProvince: payload.serviceProvince,
          isOnline: payload.isOnline,
          expiresAt: exp,
          token,
        });
        return;
      }
    }

    // 3) Helpful portal mismatch notice if Admin / Shop Owner tries to sign in on Rider portal
    const superCheck = verifySingleAdminAllThreeFields({
      phone: rawPhone,
      adminId: rawRiderId,
      password: rawPassword,
    });
    if (superCheck.ok) {
      res.status(403).json({
        error:
          'ບັນຊີນີ້ເປັນສິດແອັດມິນຫຼັກ ບໍ່ສາມາດເຂົ້າລະບົບໄຣເດີ້ໄດ້ — ກະລຸນາເຂົ້າສູ່ລະບົບທີ່ admin.minishoplaos.net',
      });
      return;
    }
    const matchedOther = Object.values(persistentDb.managedAdmins).find(
      (rec) =>
        phonesMatch(rawPhone, rec.phoneNormalized) &&
        timingSafeStringEqual(cleanId, cleanAdminIdStrict(rec.adminId))
    );
    if (matchedOther) {
      const otherHash = hashPasswordScrypt(cleanPass, matchedOther.passwordSalt);
      if (timingSafeHexEqual(otherHash, matchedOther.passwordHashHex)) {
        res.status(403).json({
          error:
            matchedOther.role === 'shop_owner'
              ? 'ບັນຊີນີ້ເປັນເຈົ້າຂອງຮ້ານ — ກະລຸນາເຂົ້າສູ່ລະບົບທີ່ shop.minishoplaos.net'
              : 'ບັນຊີນີ້ເປັນແອັດມິນ — ກະລຸນາເຂົ້າສູ່ລະບົບທີ່ admin.minishoplaos.net',
        });
        return;
      }
    }

    recordFailedRiderAttempt(ip);
    res.status(401).json({
      error:
        'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ (Rider ID) ແລະ ລະຫັດຜ່ານໃຫ້ຖືກຕ້ອງ',
    });
  });

  app.post('/api/rider/logout', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      buildRiderCookieHeader('', 0, isSecureRequest(req))
    );
    res.json({ ok: true });
  });

  app.post('/api/rider/duty', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyRiderToken(extractRiderTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບໄຣເດີ້ກ່ອນ' });
      return;
    }

    const body = (req.body || {}) as {
      isOnline?: unknown;
      vehicleType?: unknown;
      plateNumber?: unknown;
      serviceProvince?: unknown;
    };

    const nextIsOnline =
      typeof body.isOnline === 'boolean' ? body.isOnline : session.isOnline;
    const nextVehicleType =
      body.vehicleType !== undefined
        ? normalizeRiderVehicleType(body.vehicleType)
        : session.vehicleType;
    const nextPlateNumber =
      typeof body.plateNumber === 'string'
        ? sanitizeShortString(body.plateNumber, 48) || undefined
        : session.plateNumber;
    const nextProvince =
      typeof body.serviceProvince === 'string'
        ? sanitizeShortString(body.serviceProvince, 120) || undefined
        : session.serviceProvince;

    const stored = persistentDb.riders?.[session.accountId];
    if (stored) {
      stored.isOnline = nextIsOnline;
      stored.vehicleType = nextVehicleType;
      stored.plateNumber = nextPlateNumber;
      stored.serviceProvince = nextProvince;
      stored.updatedAt = Date.now();
      savePersistentDb();
      broadcastRealtimeEvent('riders_updated');
    }

    const updatedPayload: RiderSessionPayload = {
      ...session,
      isOnline: nextIsOnline,
      vehicleType: nextVehicleType,
      plateNumber: nextPlateNumber,
      serviceProvince: nextProvince,
    };
    const token = signRiderToken(updatedPayload);
    res.setHeader(
      'Set-Cookie',
      buildRiderCookieHeader(token, RIDER_SESSION_TTL_SECONDS, isSecureRequest(req))
    );

    res.json({
      ok: true,
      token,
      session: {
        authenticated: true,
        accountId: updatedPayload.accountId,
        riderId: updatedPayload.riderId,
        phone: updatedPayload.phoneNormalized,
        displayName: updatedPayload.displayName,
        vehicleType: updatedPayload.vehicleType,
        plateNumber: updatedPayload.plateNumber,
        serviceProvince: updatedPayload.serviceProvince,
        isOnline: updatedPayload.isOnline,
        expiresAt: updatedPayload.exp,
      },
    });
  });

  app.get('/api/rider/orders', (req, res) => {
    const session = verifyRiderToken(extractRiderTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບໄຣເດີ້ກ່ອນ' });
      return;
    }

    const allOrders = Object.values(persistentDb.orders || {})
      .filter((ord) => {
        if (!ord || typeof ord !== 'object') return false;
        if (ord.orderType === 'game_topup') return false;
        const stage = String(ord.fulfillmentStage || '');
        const isPaid = ord.paymentStatus === 'ຈ່າຍແລ້ວ';
        if (stage === 'cancelled' || stage === 'pending_payment') return false;
        if (!isPaid && !['paid', 'packing', 'shipping', 'delivered'].includes(stage)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0))
      .map(sanitizeOrderForRider);

    const rawStores = Array.isArray(persistentDb.shared?.stores)
      ? (persistentDb.shared.stores as Array<Record<string, unknown>>)
      : [];
    const managedByStoreId = new Map<string, ManagedAdminRecord>();
    for (const acc of Object.values(persistentDb.managedAdmins || {})) {
      if (acc.role === 'shop_owner' && acc.storeId) {
        managedByStoreId.set(acc.storeId, acc);
      }
    }
    const stores = rawStores.map((st) => {
      const id = String(st.id || '');
      const owner = managedByStoreId.get(id);
      return {
        id,
        name: String(st.name || ''),
        logoUrl: typeof st.logoUrl === 'string' ? st.logoUrl : undefined,
        city: st.city,
        shopType: st.shopType,
        phone: owner?.phoneNormalized,
        province: owner?.province,
        district: owner?.district,
        village: owner?.village,
      };
    });

    res.json({
      orders: allOrders,
      stores,
      serverTime: Date.now(),
    });
  });

  app.post('/api/rider/orders/:orderId/accept', mutationFormLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyRiderToken(extractRiderTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບໄຣເດີ້ກ່ອນ' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    if (!orderId || !isSafeObjectKey(orderId)) {
      res.status(400).json({ error: 'ລະຫັດອໍເດີ້ບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const existing = persistentDb.orders[orderId];
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້ນີ້ໃນລະບົບ' });
      return;
    }
    if (existing.orderType === 'game_topup') {
      res.status(400).json({ error: 'ອໍເດີ້ເຕີມເກມບໍ່ຕ້ອງໃຊ້ໄຣເດີ້ຈັດສົ່ງ' });
      return;
    }

    const currentStage = String(existing.fulfillmentStage || '');
    if (currentStage === 'delivered') {
      res.status(409).json({ error: 'ອໍເດີ້ນີ້ຈັດສົ່ງສຳເລັດແລ້ວ' });
      return;
    }
    if (currentStage === 'cancelled' || currentStage === 'pending_payment') {
      res.status(409).json({ error: 'ອໍເດີ້ນີ້ຍັງບໍ່ພ້ອມສຳລັບການຈັດສົ່ງ' });
      return;
    }

    const assignedRiderId =
      typeof existing.riderId === 'string' ? existing.riderId.trim() : '';
    if (assignedRiderId && assignedRiderId !== session.riderId) {
      res.status(409).json({
        error: `ອໍເດີ້ນີ້ມີໄຣເດີ້ຄົນອື່ນຮັບງານແລ້ວ (${assignedRiderId})`,
      });
      return;
    }

    const body = (req.body || {}) as { note?: unknown };
    const note = sanitizeShortString(body.note, 300);
    const nowLabel = new Date().toLocaleString('lo-LA');

    const updatedOrder: Record<string, unknown> = {
      ...existing,
      paymentStatus: 'ຈ່າຍແລ້ວ',
      paymentApprovalState: 'approved',
      fulfillmentStage: 'shipping',
      trackingStatus: 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ',
      riderId: session.riderId,
      riderAccountId: session.accountId,
      riderName: session.displayName,
      riderPhone: session.phoneNormalized,
      riderAssignedAt: existing.riderAssignedAt || nowLabel,
      riderPickedUpAt: existing.riderPickedUpAt || nowLabel,
      adminStatusNote: note || existing.adminStatusNote,
    };

    persistentDb.orders[orderId] = updatedOrder;
    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');

    // Single deduplicated push to customer when Rider starts delivery
    const customerId =
      typeof updatedOrder.customerId === 'string' ? updatedOrder.customerId : undefined;
    const customerPhone =
      typeof updatedOrder.customerPhone === 'string'
        ? updatedOrder.customerPhone
        : undefined;
    void sendPushToCustomerDevices({
      customerId,
      phone: customerPhone,
      title: `🛵 ໄຣເດີ້ກຳລັງຈັດສົ່ງ #${orderId}`,
      body: `ໄຣເດີ້ ${session.displayName} (${session.phoneNormalized}) ຮັບພັດສະດຸແລ້ວ ແລະ ກຳລັງນຳສົ່ງໃຫ້ທ່ານ`,
      url: '/',
      tag: `order-stage-${orderId}-shipping`,
      data: { orderId, stage: 'shipping', riderId: session.riderId },
    }).catch(() => undefined);

    res.json({ ok: true, order: sanitizeOrderForRider(updatedOrder) });
  });

  app.post('/api/rider/orders/:orderId/deliver', mutationFormLimiter, async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const session = verifyRiderToken(extractRiderTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'ກະລຸນາເຂົ້າສູ່ລະບົບໄຣເດີ້ກ່ອນ' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    if (!orderId || !isSafeObjectKey(orderId)) {
      res.status(400).json({ error: 'ລະຫັດອໍເດີ້ບໍ່ຖືກຕ້ອງ' });
      return;
    }

    const existing = persistentDb.orders[orderId];
    if (!existing) {
      res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້ນີ້ໃນລະບົບ' });
      return;
    }

    const currentStage = String(existing.fulfillmentStage || '');
    if (currentStage === 'delivered') {
      res.status(409).json({
        error: 'ອໍເດີ້ນີ້ຈັດສົ່ງສຳເລັດແລ້ວ ແລະ ລັອກຮູບຫຼັກຖານຖາວອນແລ້ວ',
      });
      return;
    }
    if (currentStage !== 'shipping') {
      res.status(409).json({
        error: 'ກະລຸນາກົດຮັບງານຈັດສົ່ງກ່ອນຢືນຢັນຈັດສົ່ງສຳເລັດ (ບໍ່ສາມາດຂ້າມຂັ້ນຕອນໄດ້)',
      });
      return;
    }

    const assignedRiderId =
      typeof existing.riderId === 'string' ? existing.riderId.trim() : '';
    if (assignedRiderId && assignedRiderId !== session.riderId) {
      res.status(403).json({
        error: `ອໍເດີ້ນີ້ຢູ່ພາຍໃຕ້ການຈັດສົ່ງຂອງໄຣເດີ້ ${assignedRiderId}`,
      });
      return;
    }

    const body = (req.body || {}) as {
      deliveryProofImageUrl?: unknown;
      note?: unknown;
    };
    const sanitizedProof = sanitizeSafeShippingBillUrl(
      body.deliveryProofImageUrl,
      4_200_000
    );
    if (!sanitizedProof) {
      res.status(400).json({
        error:
          'ຕ້ອງຖ່າຍຮູບຫຼັກຖານການຈັດສົ່ງດ້ວຍກ້ອງສົດກ່ອນຢືນຢັນຈັດສົ່ງສຳເລັດ',
      });
      return;
    }

    const note = sanitizeShortString(body.note, 300);
    const nowLabel = new Date().toLocaleString('lo-LA');

    // Delivery proof photo is permanently locked once captured & delivered
    const lockedProofUrl =
      typeof existing.deliveryProofImageUrl === 'string' &&
      existing.deliveryProofImageUrl.trim()
        ? existing.deliveryProofImageUrl
        : sanitizedProof;
    const lockedProofAt =
      typeof existing.deliveryProofAt === 'string' && existing.deliveryProofAt.trim()
        ? existing.deliveryProofAt
        : nowLabel;

    const updatedOrder: Record<string, unknown> = {
      ...existing,
      paymentStatus: 'ຈ່າຍແລ້ວ',
      paymentApprovalState: 'approved',
      fulfillmentStage: 'delivered',
      trackingStatus: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
      deliveredAt: existing.deliveredAt || nowLabel,
      deliveryProofImageUrl: lockedProofUrl,
      deliveryProofAt: lockedProofAt,
      riderId: existing.riderId || session.riderId,
      riderAccountId: existing.riderAccountId || session.accountId,
      riderName: existing.riderName || session.displayName,
      riderPhone: existing.riderPhone || session.phoneNormalized,
      adminStatusNote: note || existing.adminStatusNote,
    };

    persistentDb.orders[orderId] = updatedOrder;
    savePersistentDb();
    broadcastRealtimeEvent('orders_updated');

    const customerId =
      typeof updatedOrder.customerId === 'string' ? updatedOrder.customerId : undefined;
    const customerPhone =
      typeof updatedOrder.customerPhone === 'string'
        ? updatedOrder.customerPhone
        : undefined;

    // Single deduplicated push to customer + single push to admin
    void Promise.all([
      sendPushToCustomerDevices({
        customerId,
        phone: customerPhone,
        title: `✅ ຈັດສົ່ງສຳເລັດ #${orderId}`,
        body: `ໄຣເດີ້ ${session.displayName} ຈັດສົ່ງສິນຄ້າເຖິງປາຍທາງພ້ອມຮູບຫຼັກຖານສຳເລັດແລ້ວ`,
        url: '/',
        tag: `order-stage-${orderId}-delivered`,
        data: { orderId, stage: 'delivered', riderId: session.riderId },
      }),
      sendPushToAdminDevices({
        title: `✅ ໄຣເດີ້ປິດງານຈັດສົ່ງ #${orderId}`,
        body: `${session.displayName} (${session.riderId}) ຈັດສົ່ງສຳເລັດພ້ອມຮູບຢືນຢັນແລ້ວ`,
        url: '/admin',
        tag: `admin-rider-delivered-${orderId}`,
        data: { orderId, riderId: session.riderId },
      }),
    ]).catch(() => undefined);

    res.json({ ok: true, order: sanitizeOrderForRider(updatedOrder) });
  });

  // Admin-Only Rider Account Management APIs (platform admin / super_admin only)
  app.get('/api/admin/riders', (req, res) => {
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດຈັດການບັນຊີໄຣເດີ້ໄດ້' });
      return;
    }
    const riders = Object.values(persistentDb.riders || {})
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(toPublicRiderAccount);
    res.json({ riders });
  });

  app.post('/api/admin/riders', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດເພີ່ມບັນຊີໄຣເດີ້ໄດ້' });
      return;
    }
    const body = (req.body || {}) as {
      displayName?: unknown;
      phone?: unknown;
      riderId?: unknown;
      password?: unknown;
      vehicleType?: unknown;
      plateNumber?: unknown;
      serviceProvince?: unknown;
    };
    const displayName = sanitizeShortString(body.displayName, 120);
    const phoneNormalized = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const password = normalizePasswordInput(
      typeof body.password === 'string' ? body.password : ''
    );
    const riderId =
      cleanAdminIdStrict(typeof body.riderId === 'string' ? body.riderId : '') ||
      generateUniqueRiderId();

    if (!displayName || phoneNormalized.replace(/\D/g, '').length < 6 || password.length < 4) {
      res.status(400).json({
        error: 'ກະລຸນາປ້ອນຊື່, ເບີໂທ ແລະ ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ) ໃຫ້ຄົບຖ້ວນ',
      });
      return;
    }

    if (!persistentDb.riders || typeof persistentDb.riders !== 'object') {
      persistentDb.riders = {};
    }
    const dup = Object.values(persistentDb.riders).find(
      (r) =>
        phonesMatch(phoneNormalized, r.phoneNormalized) ||
        normalizeAdminId(riderId) === normalizeAdminId(r.riderId)
    );
    if (dup) {
      res.status(409).json({ error: 'ເບີໂທ ຫຼື ລະຫັດໄຣເດີ້ນີ້ມີຢູ່ໃນລະບົບແລ້ວ' });
      return;
    }

    const now = Date.now();
    const id = `RDR-${now}-${crypto.randomInt(100, 999)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    const record: StoredRiderAccountRecord = {
      id,
      riderId,
      phone: phoneNormalized,
      phoneNormalized,
      displayName,
      vehicleType: normalizeRiderVehicleType(body.vehicleType),
      plateNumber: sanitizeShortString(body.plateNumber, 48) || undefined,
      serviceProvince: sanitizeShortString(body.serviceProvince, 120) || undefined,
      isOnline: true,
      status: adminSession.role === 'super_admin' ? 'active' : 'pending_approval',
      approvedBy: adminSession.role === 'super_admin' ? adminSession.adminId : undefined,
      approvedAt: adminSession.role === 'super_admin' ? now : undefined,
      passwordSalt: salt,
      passwordHashHex: hash,
      createdAt: now,
      updatedAt: now,
    };

    persistentDb.riders[id] = record;
    savePersistentDb();
    broadcastRealtimeEvent('riders_updated');
    res.status(201).json({ ok: true, rider: toPublicRiderAccount(record) });
  });

  app.post('/api/admin/riders/:id/approve', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດອະນຸມັດໄຣເດີ້ໄດ້' });
      return;
    }
    const id = sanitizeShortString(req.params.id, 80);
    const record = persistentDb.riders?.[id];
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີໄຣເດີ້ນີ້' });
      return;
    }
    record.status = 'active';
    record.approvedBy = adminSession.adminId;
    record.approvedAt = Date.now();
    record.updatedAt = Date.now();

    const approvedRiderBody = `ຍິນດີດ້ວຍ ${record.displayName}! ບັນຊີໄຣເດີ້ (${record.riderId}) ໄດ້ຮັບການອະນຸມັດແລ້ວ · ເຂົ້າສູ່ລະບົບໄດ້ທີ່ https://rider.minishoplaos.net`;
    const matchedCustomerForRider = Object.values(persistentDb.customers || {}).find(
      (c) => normalizePhoneDigits(c.phone || '') === record.phoneNormalized
    );
    if (matchedCustomerForRider?.customerId) {
      const nowTs = Date.now();
      pushNotificationToCustomer(matchedCustomerForRider.customerId, {
        id: `RIDER-APP-${nowTs}`,
        groupKey: `rider_application:${record.id}`,
        type: 'system',
        title: {
          lo: 'ອະນຸມັດບັນຊີໄຣເດີ້ສຳເລັດແລ້ວ!',
          th: 'อนุมัติบัญชีไรเดอร์สำเร็จแล้ว!',
          en: 'Rider Account Approved!',
          zh: '骑手账号审核通过！',
        },
        body: {
          lo: approvedRiderBody,
          th: approvedRiderBody,
          en: approvedRiderBody,
          zh: approvedRiderBody,
        },
        count: 1,
        unreadCount: 1,
        createdAt: nowTs,
        updatedAt: nowTs,
        timeLabel: new Date(nowTs).toLocaleString('lo-LA'),
        read: false,
        target: { kind: 'profile' },
      });
    }

    savePersistentDb();
    broadcastRealtimeEvent('riders_updated');

    void sendPushToCustomerDevices({
      customerId: matchedCustomerForRider?.customerId,
      phone: record.phoneNormalized,
      title: '✅ ອະນຸມັດບັນຊີໄຣເດີ້ສຳເລັດແລ້ວ!',
      body: approvedRiderBody,
      url: '/rider',
      tag: `rider-approved-${record.id}`,
    }).catch(() => undefined);

    const riderEmail = sanitizeShortString(
      (req.body as { email?: unknown } | undefined)?.email ??
        (record as unknown as { email?: unknown }).email ??
        (matchedCustomerForRider as unknown as { email?: unknown } | undefined)?.email,
      160
    ).toLowerCase();
    if (
      riderEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(riderEmail) &&
      riderEmail !== OWNER_ADMIN_EMAIL.toLowerCase()
    ) {
      const webhookUrl = getCleanEnv('GMAIL_WEBHOOK_URL') || DEFAULT_GMAIL_WEBHOOK_URL;
      void fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          to: riderEmail,
          recipient: riderEmail,
          recipientEmail: riderEmail,
          email: riderEmail,
          targetEmail: riderEmail,
          recipientRole: 'customer',
          eventType: 'customer_approval_email',
          subject: `✅ [Mini Shop] ອະນຸມັດບັນຊີໄຣເດີ້ (${record.riderId}) ສຳເລັດແລ້ວ`,
          message: approvedRiderBody,
          customerName: record.displayName,
          customerPhone: record.phoneNormalized,
        }),
        redirect: 'follow',
      }).catch(() => undefined);
    }

    res.json({ ok: true, rider: toPublicRiderAccount(record) });
  });

  app.put('/api/admin/riders/:id', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດແກ້ໄຂໄຣເດີ້ໄດ້' });
      return;
    }
    const id = sanitizeShortString(req.params.id, 80);
    const record = persistentDb.riders?.[id];
    if (!record) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີໄຣເດີ້ນີ້' });
      return;
    }
    const body = (req.body || {}) as {
      displayName?: unknown;
      phone?: unknown;
      vehicleType?: unknown;
      plateNumber?: unknown;
      serviceProvince?: unknown;
      status?: unknown;
      newPassword?: unknown;
    };
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      record.displayName = sanitizeShortString(body.displayName, 120);
    }
    if (typeof body.phone === 'string' && body.phone.trim()) {
      const norm = normalizePhoneDigits(body.phone);
      if (norm.replace(/\D/g, '').length >= 6) {
        record.phone = norm;
        record.phoneNormalized = norm;
      }
    }
    if (body.vehicleType !== undefined) {
      record.vehicleType = normalizeRiderVehicleType(body.vehicleType);
    }
    if (typeof body.plateNumber === 'string') {
      record.plateNumber = sanitizeShortString(body.plateNumber, 48) || undefined;
    }
    if (typeof body.serviceProvince === 'string') {
      record.serviceProvince = sanitizeShortString(body.serviceProvince, 120) || undefined;
    }
    if (body.status === 'active' || body.status === 'suspended') {
      record.status = body.status;
    }
    if (typeof body.newPassword === 'string' && body.newPassword.trim()) {
      const cleanPass = normalizePasswordInput(body.newPassword);
      if (cleanPass.length >= 4) {
        const salt = crypto.randomBytes(16).toString('hex');
        record.passwordSalt = salt;
        record.passwordHashHex = hashPasswordScrypt(cleanPass, salt);
      }
    }
    record.updatedAt = Date.now();
    savePersistentDb();
    broadcastRealtimeEvent('riders_updated');
    res.json({ ok: true, rider: toPublicRiderAccount(record) });
  });

  app.delete('/api/admin/riders/:id', mutationFormLimiter, (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
      return;
    }
    const adminSession = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!adminSession || adminSession.role === 'shop_owner') {
      res.status(403).json({ error: 'ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດລົບບັນຊີໄຣເດີ້ໄດ້' });
      return;
    }
    const id = sanitizeShortString(req.params.id, 80);
    if (!persistentDb.riders?.[id]) {
      res.status(404).json({ error: 'ບໍ່ພົບບັນຊີໄຣເດີ້ນີ້' });
      return;
    }
    delete persistentDb.riders[id];
    savePersistentDb();
    broadcastRealtimeEvent('riders_updated');
    res.json({ ok: true });
  });

  // Ensure unknown /api/* routes always return structured JSON 404 (never fall through to HTML)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'ບໍ່ພົບເສັ້ນທາງ API ທີ່ຮ້ອງຂໍ' });
  });

  // Global Backend Error Middleware: catches ALL uncaught Express errors, logs file/line/cause,
  // and responds with the polite Lao recovery message (never exposes raw stack traces or crashes)
  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string; stack?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!err) {
        next();
        return;
      }
      if (res.headersSent) {
        return;
      }
      if (err.type === 'entity.too.large' || err.status === 413) {
        res.status(413).json({
          ok: false,
          error: 'ຂະໜາດຮູບພາບ ຫຼື ຂໍ້ມູນໃຫຍ່ເກີນໄປ ກະລຸນາລອງລົດຂະໜາດຮູບພາບແລ້ວບັນທຶກໃໝ່',
        });
        return;
      }
      if (err.type === 'entity.parse.failed' || err.status === 400) {
        res.status(400).json({
          ok: false,
          error: 'ຮູບແບບຂໍ້ມູນທີ່ສົ່ງມາບໍ່ຖືກຕ້ອງ',
        });
        return;
      }

      const loc = parseServerErrorLocation(err);
      recordSystemErrorLog({
        origin: 'backend',
        source: 'express_error_middleware',
        fileName: loc.fileName,
        lineNumber: loc.lineNumber,
        columnNumber: loc.columnNumber,
        cause: loc.cause,
        route: req.originalUrl || req.path,
        method: req.method,
      });

      const statusCode =
        typeof err.status === 'number' && err.status >= 400 && err.status < 600
          ? err.status
          : typeof err.statusCode === 'number' &&
            err.statusCode >= 400 &&
            err.statusCode < 600
          ? err.statusCode
          : 500;

      if (req.path.startsWith('/api') || req.headers.accept?.includes('application/json')) {
        res.status(statusCode).json({
          ok: false,
          error: FRIENDLY_SYSTEM_ERROR_LAO,
        });
        return;
      }

      res
        .status(statusCode)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          `<!doctype html><html lang="lo"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mini Shop</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F6FBFE;font-family:system-ui,sans-serif;padding:24px;"><div style="max-width:420px;width:100%;background:#fff;border:1px solid #bae6fd;border-radius:24px;padding:24px;text-align:center;box-shadow:0 4px 20px rgba(2,132,199,.08);"><p style="margin:0 0 16px;color:#334155;font-size:14px;line-height:1.6;">${FRIENDLY_SYSTEM_ERROR_LAO}</p><button onclick="window.location.reload()" style="background:#0284c7;color:#fff;border:none;border-radius:12px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer;">ໂຫຼດໜ້າເວັບໃໝ່</button></div></body></html>`
        );
    }
  );

  return app;
}

async function startServer() {
  const app = createApiApp();

  // Always expose uploaded public/assets and src/assets reliably across dev & production
  const publicAssetsDir = path.resolve(__dirname, 'public', 'assets');
  const srcAssetsDir = path.resolve(__dirname, 'src', 'assets');
  const defaultFaviconPath = path.join(publicAssetsDir, 'clean', 'minishop_logo_2027.png');
  app.get('/favicon.ico', (_req, res) => {
    if (fs.existsSync(defaultFaviconPath)) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(defaultFaviconPath);
      return;
    }
    res.status(204).end();
  });
  if (fs.existsSync(publicAssetsDir)) {
    app.use('/assets', express.static(publicAssetsDir, { maxAge: '7d' }));
  }
  if (fs.existsSync(srcAssetsDir)) {
    app.use('/src/assets', express.static(srcAssetsDir, { maxAge: '7d' }));
  }

  if (process.env.NODE_ENV !== 'production') {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = (await import(
      /* @vite-ignore */ vitePkg
    )) as typeof import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distAssetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(distAssetsDir)) {
      app.use(
        '/assets',
        express.static(distAssetsDir, {
          maxAge: '1y',
          immutable: true,
        })
      );
    }
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      // Never return index.html for missing JS/CSS/map/image assets (allows client chunk-recovery instead of syntax error)
      if (/\.(?:js|mjs|css|map|json|png|jpe?g|webp|svg|ico|woff2?)$/i.test(req.path)) {
        res.status(404).send('Asset not found');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mini Shop server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!IS_VERCEL_SERVERLESS) {
  void startServer();
}
