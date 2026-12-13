import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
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

const DB_DIR = path.resolve(__dirname, 'data');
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

const ADMIN_SESSION_SECRET =
  getCleanEnv('ADMIN_SESSION_SECRET') || crypto.randomBytes(32).toString('hex');

const OWNER_ADMIN_EMAIL = 'phonethipkhommavong@gmail.com';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: unknown;
      };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // ignore missing/invalid config file
  }
  return '';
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
    throw new Error('ไม่สามารถตรวจสอบใบรับรองความปลอดภัยของ Google ได้');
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

interface ClaimedAdminRecord {
  phoneNormalized: string;
  adminId: string;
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
  fullName: string;
  phone: string;
  phoneNormalized: string;
  passwordSalt: string;
  passwordHashHex: string;
  avatarUrl?: string;
  avatarFrameColor?: string;
  otpVerified: boolean;
  termsAccepted: boolean;
  termsAcceptedAt?: string;
  registeredAt: string;
  addresses: unknown[];
  bankAccounts: unknown[];
  accountState: StoredCustomerState;
  updatedAt: number;
}

interface SharedStorefrontDb {
  stores?: unknown[];
  products?: unknown[];
  bankSettings?: Record<string, unknown>;
  chats?: Record<string, unknown[]>;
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
}

interface PersistentMiniShopDb {
  claimedAdmin: ClaimedAdminRecord | null;
  approvedAdmins: ClaimedAdminRecord[];
  pendingAdminApprovals: Record<string, PendingAdminApprovalRecord>;
  customers: Record<string, StoredCustomerRecord>;
  orders: Record<string, Record<string, unknown>>;
  shared: SharedStorefrontDb;
  adminExpenses: StoredAdminExpense[];
}

function createEmptyDb(): PersistentMiniShopDb {
  return {
    claimedAdmin: null,
    approvedAdmins: [],
    pendingAdminApprovals: {},
    customers: {},
    orders: {},
    shared: {},
    adminExpenses: [],
  };
}

function loadPersistentDb(): PersistentMiniShopDb {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return createEmptyDb();
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistentMiniShopDb>;
    return {
      claimedAdmin: parsed.claimedAdmin ?? null,
      approvedAdmins: Array.isArray(parsed.approvedAdmins)
        ? parsed.approvedAdmins.slice(0, 20)
        : [],
      pendingAdminApprovals:
        parsed.pendingAdminApprovals &&
        typeof parsed.pendingAdminApprovals === 'object'
          ? parsed.pendingAdminApprovals
          : {},
      customers:
        parsed.customers && typeof parsed.customers === 'object'
          ? parsed.customers
          : {},
      orders:
        parsed.orders && typeof parsed.orders === 'object' ? parsed.orders : {},
      shared:
        parsed.shared && typeof parsed.shared === 'object' ? parsed.shared : {},
      adminExpenses: Array.isArray(parsed.adminExpenses)
        ? parsed.adminExpenses.slice(0, 500)
        : [],
    };
  } catch {
    return createEmptyDb();
  }
}

const persistentDb: PersistentMiniShopDb = loadPersistentDb();

function savePersistentDb(): void {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(persistentDb), 'utf8');
    fs.renameSync(tmpPath, DB_FILE);
  } catch (err) {
    console.error('Failed to persist Mini Shop DB:', err);
  }
}

let claimedAdminRecord: ClaimedAdminRecord | null = persistentDb.claimedAdmin;
const adminFailedAttempts = new Map<string, { count: number; resetAt: number }>();
const customerFailedAttempts = new Map<string, { count: number; resetAt: number }>();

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

function getEnvAdminCredentials(): {
  phoneNormalized: string;
  adminId: string;
  password: string;
} | null {
  const phone = normalizePhoneDigits(getCleanEnv('ADMIN_PHONE'));
  const adminId = getCleanEnv('ADMIN_ID');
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
  adminId: string;
  phoneNormalized: string;
  authMethod?: 'password' | 'google_owner';
  iat: number;
  exp: number;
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
      Date.now() >= parsed.exp
    ) {
      return null;
    }

    if (parsed.authMethod !== 'google_owner') {
      const envCreds = getEnvAdminCredentials();
      const activeClaimedList = getAllActiveClaimedAdmins();
      const matchedClaimed = activeClaimedList.some(
        (rec) =>
          timingSafeStringEqual(
            normalizeAdminId(parsed.adminId!),
            normalizeAdminId(rec.adminId)
          ) && phonesMatch(parsed.phoneNormalized!, rec.phoneNormalized)
      );
      const matchedEnv = Boolean(
        envCreds &&
          timingSafeStringEqual(
            normalizeAdminId(parsed.adminId),
            normalizeAdminId(envCreds.adminId)
          ) &&
          phonesMatch(parsed.phoneNormalized, envCreds.phoneNormalized)
      );
      if (!matchedClaimed && !matchedEnv) {
        return null;
      }
    }

    return {
      adminId: parsed.adminId,
      phoneNormalized: parsed.phoneNormalized,
      authMethod: parsed.authMethod === 'google_owner' ? 'google_owner' : 'password',
      iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
      exp: parsed.exp,
    };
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

function getAllowedHostnames(req: express.Request): Set<string> {
  const allowed = new Set<string>();
  const addHost = (val: unknown) => {
    if (typeof val !== 'string' || !val.trim()) return;
    for (const part of val.split(',')) {
      const h = normalizeHostname(part);
      if (h) allowed.add(h);
    }
  };
  addHost(req.headers['x-forwarded-host']);
  addHost(req.headers.host);
  addHost(process.env.APP_URL);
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
    if (!referer) return true;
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

function verifyCustomerToken(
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
    const record =
      persistentDb.customers[parsed.customerId] ||
      findCustomerByNormalizedPhone(parsed.phoneNormalized);
    if (!record) return null;
    return {
      customerId: record.customerId,
      phoneNormalized: record.phoneNormalized,
      iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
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

function toPublicCustomerProfile(record: StoredCustomerRecord) {
  return {
    customerId: record.customerId,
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
  };
}

function sanitizeShortString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function sanitizeSafeMediaUrl(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('/') ||
    lower.startsWith('data:image/')
  ) {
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

function generateServerCustomerId(): string {
  for (let i = 0; i < 80; i += 1) {
    const timeTail = String(Date.now()).slice(-4);
    const randDigits = String(crypto.randomInt(10000, 100000));
    const candidate = `CUS-${timeTail}${randDigits}`;
    if (!isCustomerIdTaken(candidate)) return candidate;
  }
  return `CUS-${Date.now()}${crypto.randomInt(100, 999)}`;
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

function getCustomerOrdersSorted(customerId: string): Record<string, unknown>[] {
  return Object.values(persistentDb.orders)
    .filter((o) => o && o.customerId === customerId)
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

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/admin/status', (_req, res) => {
    const envCreds = getEnvAdminCredentials();
    const approvedCount = persistentDb.approvedAdmins.length;
    res.json({
      configuredByEnv: Boolean(envCreds),
      claimed: Boolean(claimedAdminRecord) || approvedCount > 0,
      approvedCount,
      ownerEmail: OWNER_ADMIN_EMAIL,
      requiresSetup: !envCreds && !claimedAdminRecord && approvedCount === 0,
    });
  });

  app.get('/api/admin/session', (req, res) => {
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      adminId: session.adminId,
      phone: session.phoneNormalized,
      expiresAt: session.exp,
    });
  });

  app.post('/api/admin/approval-requests', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }

    const ip = getClientIp(req);
    const waitSec = checkApprovalRequestRateLimit(ip);
    if (waitSec > 0) {
      res.status(429).json({
        error: `ส่งคำขออนุมัติบ่อยเกินไป กรุณารออีก ${Math.ceil(waitSec / 60)} นาทีแล้วลองใหม่`,
      });
      return;
    }

    const { phone, password, adminId } = req.body as {
      phone?: unknown;
      password?: unknown;
      adminId?: unknown;
    };
    const cleanPhone =
      typeof phone === 'string' ? normalizePhoneDigits(phone) : '';
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    const cleanAdminId =
      typeof adminId === 'string'
        ? adminId
            .normalize('NFC')
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
            .trim()
        : '';

    if (cleanPhone.length < 8 || cleanPassword.length < 6 || cleanAdminId.length < 3) {
      res.status(400).json({
        error:
          'กรุณากรอกเบอร์โทรศัพท์ (อย่างน้อย 8 หลัก), รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) และเลขไอดีแอดมินให้ครบถ้วน',
      });
      return;
    }

    pruneExpiredAdminApprovals();

    const requestId = crypto.randomUUID();
    const approvalToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashApprovalToken(approvalToken);
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasswordScrypt(cleanPassword, salt);
    const now = Date.now();
    const expiresAt = now + ADMIN_APPROVAL_TTL_MS;

    persistentDb.pendingAdminApprovals[requestId] = {
      requestId,
      tokenHash,
      phoneNormalized: cleanPhone,
      adminId: cleanAdminId,
      passwordSalt: salt,
      passwordHashHex,
      createdAt: now,
      expiresAt,
      status: 'pending',
    };
    savePersistentDb();

    const origin = buildPublicAppOrigin(req);
    const approvalUrl = `${origin}/?admin_approve=${encodeURIComponent(approvalToken)}`;

    res.json({
      requestId,
      approvalToken,
      approvalUrl,
      adminId: cleanAdminId,
      phone: cleanPhone,
      ownerEmail: OWNER_ADMIN_EMAIL,
      createdAt: now,
      expiresAt,
    });
  });

  app.get('/api/admin/approval-requests/preview', (req, res) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken) {
      res.status(400).json({ valid: false, error: 'ไม่พบรหัสยืนยันคำขออนุมัติ' });
      return;
    }
    pruneExpiredAdminApprovals();
    const candidateHash = hashApprovalToken(rawToken);
    const record = Object.values(persistentDb.pendingAdminApprovals).find((item) =>
      timingSafeStringEqual(item.tokenHash, candidateHash)
    );
    if (!record) {
      res.status(404).json({
        valid: false,
        error: 'ลิงก์คำขออนุมัตินี้ไม่ถูกต้องหรือหมดอายุแล้ว',
      });
      return;
    }
    const isExpired = record.status === 'pending' && Date.now() > record.expiresAt;
    res.json({
      valid: record.status === 'pending' && !isExpired,
      requestId: record.requestId,
      status: isExpired ? 'expired' : record.status,
      adminId: record.adminId,
      phone: record.phoneNormalized,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      resolvedAt: record.resolvedAt,
      ownerEmail: OWNER_ADMIN_EMAIL,
    });
  });

  app.get('/api/admin/approval-requests/status/:requestId', (req, res) => {
    const requestId = sanitizeShortString(req.params.requestId, 80);
    if (!requestId) {
      res.status(400).json({ status: 'not_found' });
      return;
    }
    const record = persistentDb.pendingAdminApprovals[requestId];
    if (!record) {
      res.json({ status: 'not_found' });
      return;
    }
    const isExpired = record.status === 'pending' && Date.now() > record.expiresAt;
    res.json({
      status: isExpired ? 'expired' : record.status,
      adminId: record.adminId,
      phone: record.phoneNormalized,
      approvedAt: record.resolvedAt,
    });
  });

  app.post('/api/admin/approval-requests/approve', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const { token, idToken, spreadsheetId, spreadsheetUrl } = req.body as {
      token?: unknown;
      idToken?: unknown;
      spreadsheetId?: unknown;
      spreadsheetUrl?: unknown;
    };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'ไม่พบรหัสยืนยันคำขออนุมัติ' });
      return;
    }
    if (typeof idToken !== 'string' || !idToken.trim()) {
      res.status(400).json({
        error: 'กรุณายืนยันตัวตนด้วยบัญชี Google เจ้าของเว็บไซต์ก่อนอนุมัติ',
      });
      return;
    }

    const verifiedOwner = await verifyOwnerFirebaseIdToken(idToken);
    if (!verifiedOwner) {
      res.status(403).json({
        error: `เฉพาะอีเมลเจ้าของเว็บไซต์ (${OWNER_ADMIN_EMAIL}) เท่านั้นที่สามารถอนุมัติสิทธิ์แอดมินได้`,
      });
      return;
    }

    pruneExpiredAdminApprovals();
    const candidateHash = hashApprovalToken(token);
    const record = Object.values(persistentDb.pendingAdminApprovals).find((item) =>
      timingSafeStringEqual(item.tokenHash, candidateHash)
    );
    if (!record) {
      res.status(404).json({ error: 'ไม่พบคำขออนุมัติหรือลิงก์หมดอายุแล้ว' });
      return;
    }
    if (record.status !== 'pending') {
      res.status(409).json({
        error:
          record.status === 'approved'
            ? 'คำขออนุมัตินี้ได้รับการยืนยันไปแล้ว'
            : 'คำขออนุมัตินี้ถูกปฏิเสธไปแล้ว',
      });
      return;
    }
    if (Date.now() > record.expiresAt) {
      res.status(410).json({ error: 'ลิงก์คำขออนุมัติหมดอายุแล้ว กรุณาส่งคำขอใหม่' });
      return;
    }

    const now = Date.now();
    record.status = 'approved';
    record.resolvedAt = now;
    record.resolvedByEmail = verifiedOwner.email;

    const approvedAdmin: ClaimedAdminRecord = {
      phoneNormalized: record.phoneNormalized,
      adminId: record.adminId,
      passwordSalt: record.passwordSalt,
      passwordHashHex: record.passwordHashHex,
      updatedByOwnerAt: now,
      approvedViaEmail: true,
      approvedByEmail: verifiedOwner.email,
      approvedAt: now,
      spreadsheetId:
        typeof spreadsheetId === 'string' ? spreadsheetId.trim().slice(0, 128) : undefined,
      spreadsheetUrl:
        typeof spreadsheetUrl === 'string' &&
        spreadsheetUrl.trim().startsWith('https://docs.google.com/spreadsheets/')
          ? spreadsheetUrl.trim().slice(0, 400)
          : undefined,
    };
    upsertApprovedAdminRecord(approvedAdmin);
    savePersistentDb();

    const ip = getClientIp(req);
    adminFailedAttempts.delete(ip);

    const exp = now + ADMIN_SESSION_TTL_MS;
    const sessionToken = signAdminToken({
      adminId: approvedAdmin.adminId,
      phoneNormalized: approvedAdmin.phoneNormalized,
      authMethod: 'password',
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader(sessionToken, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
    );
    res.json({
      authenticated: true,
      approved: true,
      adminId: approvedAdmin.adminId,
      phone: approvedAdmin.phoneNormalized,
      approvedByEmail: verifiedOwner.email,
      approvedAt: now,
      expiresAt: exp,
      token: sessionToken,
    });
  });

  app.post('/api/admin/approval-requests/reject', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const { token, idToken } = req.body as {
      token?: unknown;
      idToken?: unknown;
    };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'ไม่พบรหัสคำขออนุมัติ' });
      return;
    }
    if (typeof idToken !== 'string' || !idToken.trim()) {
      res.status(400).json({
        error: 'กรุณายืนยันตัวตนด้วยบัญชี Google เจ้าของเว็บไซต์ก่อนปฏิเสธคำขอ',
      });
      return;
    }
    const verifiedOwner = await verifyOwnerFirebaseIdToken(idToken);
    if (!verifiedOwner) {
      res.status(403).json({
        error: `เฉพาะอีเมลเจ้าของเว็บไซต์ (${OWNER_ADMIN_EMAIL}) เท่านั้นที่สามารถปฏิเสธคำขอได้`,
      });
      return;
    }
    const candidateHash = hashApprovalToken(token);
    const record = Object.values(persistentDb.pendingAdminApprovals).find((item) =>
      timingSafeStringEqual(item.tokenHash, candidateHash)
    );
    if (!record) {
      res.status(404).json({ error: 'ไม่พบคำขออนุมัติ' });
      return;
    }
    record.status = 'rejected';
    record.resolvedAt = Date.now();
    record.resolvedByEmail = verifiedOwner.email;
    savePersistentDb();
    res.json({ rejected: true });
  });

  app.post('/api/admin/approval-requests/record-sheet', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }
    const { spreadsheetId, spreadsheetUrl } = req.body as {
      spreadsheetId?: unknown;
      spreadsheetUrl?: unknown;
    };
    const cleanSheetId =
      typeof spreadsheetId === 'string' ? spreadsheetId.trim().slice(0, 128) : '';
    const cleanSheetUrl =
      typeof spreadsheetUrl === 'string' &&
      spreadsheetUrl.trim().startsWith('https://docs.google.com/spreadsheets/')
        ? spreadsheetUrl.trim().slice(0, 400)
        : '';
    if (cleanSheetId) {
      for (const rec of persistentDb.approvedAdmins) {
        if (normalizeAdminId(rec.adminId) === normalizeAdminId(session.adminId)) {
          rec.spreadsheetId = cleanSheetId;
          if (cleanSheetUrl) rec.spreadsheetUrl = cleanSheetUrl;
        }
      }
      if (claimedAdminRecord) {
        claimedAdminRecord.spreadsheetId = cleanSheetId;
        if (cleanSheetUrl) claimedAdminRecord.spreadsheetUrl = cleanSheetUrl;
      }
      savePersistentDb();
    }
    res.json({ saved: true });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const envCreds = getEnvAdminCredentials();
    if (envCreds || claimedAdminRecord || persistentDb.approvedAdmins.length > 0) {
      res.status(409).json({
        error: 'บัญชีแอดมินหลักถูกตั้งค่าไว้เรียบร้อยแล้ว ไม่สามารถตั้งค่าซ้ำได้',
      });
      return;
    }

    const { phone, password, adminId } = req.body as {
      phone?: unknown;
      password?: unknown;
      adminId?: unknown;
    };
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    const rawAdminId =
      typeof adminId === 'string'
        ? adminId
            .normalize('NFC')
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
            .trim()
        : '';
    const cleanAdminId = rawAdminId || 'Admin-2005';

    // If a customer is already signed in during first-run setup, link & upgrade their account ID to cleanAdminId
    const activeCustSession = verifyCustomerToken(extractCustomerTokenFromReq(req));
    const activeCustRecord = activeCustSession
      ? persistentDb.customers[activeCustSession.customerId]
      : null;

    const cleanPhone =
      (typeof phone === 'string' ? normalizePhoneDigits(phone) : '') ||
      activeCustRecord?.phoneNormalized ||
      '00000000';

    if (cleanPassword.length < 4 || cleanAdminId.length < 3) {
      res.status(400).json({
        error:
          'กรุณากรอกเลขไอดีแอดมิน (เช่น Admin-2005) และรหัสผ่านบัญชี (อย่างน้อย 4 ตัวอักษร) ให้ครบถ้วน',
      });
      return;
    }

    let salt = crypto.randomBytes(16).toString('hex');
    let passwordHashHex = hashPasswordScrypt(cleanPassword, salt);

    if (activeCustRecord) {
      const custHashCheck = hashPasswordScrypt(cleanPassword, activeCustRecord.passwordSalt);
      if (timingSafeHexEqual(custHashCheck, activeCustRecord.passwordHashHex)) {
        salt = activeCustRecord.passwordSalt;
        passwordHashHex = activeCustRecord.passwordHashHex;
      }
      if (activeCustRecord.customerId !== cleanAdminId && !persistentDb.customers[cleanAdminId]) {
        const oldId = activeCustRecord.customerId;
        delete persistentDb.customers[oldId];
        activeCustRecord.customerId = cleanAdminId;
        activeCustRecord.updatedAt = Date.now();
        persistentDb.customers[cleanAdminId] = activeCustRecord;
        for (const order of Object.values(persistentDb.orders)) {
          if (order && order.customerId === oldId) {
            order.customerId = cleanAdminId;
          }
        }
      }
    }

    const createdRecord: ClaimedAdminRecord = {
      phoneNormalized: cleanPhone,
      adminId: cleanAdminId,
      passwordSalt: salt,
      passwordHashHex,
    };
    upsertApprovedAdminRecord(createdRecord);
    savePersistentDb();

    const now = Date.now();
    const exp = now + ADMIN_SESSION_TTL_MS;
    const token = signAdminToken({
      adminId: cleanAdminId,
      phoneNormalized: cleanPhone,
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
    );
    res.json({
      authenticated: true,
      adminId: cleanAdminId,
      phone: cleanPhone,
      expiresAt: exp,
      token,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `กรอกข้อมูลแอดมินผิดเกินกำหนด กรุณารออีก ${Math.ceil(
          lockedSeconds / 60
        )} นาทีแล้วลองใหม่`,
      });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    const activeClaimedList = getAllActiveClaimedAdmins();
    const ownerCustomerRecord = persistentDb.customers['Admin-2005'] || null;
    if (!envCreds && activeClaimedList.length === 0 && !ownerCustomerRecord) {
      res.status(503).json({
        code: 'ADMIN_UNCLAIMED',
        error: 'ยังไม่ได้ตั้งค่าบัญชีแอดมินครั้งแรก กรุณากรอกเลขไอดีแอดมินและรหัสผ่านบัญชีเพื่อเริ่มใช้งาน',
      });
      return;
    }

    const { identifier, phone, password, adminId } = req.body as {
      identifier?: unknown;
      phone?: unknown;
      password?: unknown;
      adminId?: unknown;
    };
    const cleanIdentifier = typeof identifier === 'string' ? identifier.trim() : '';
    const cleanPhone =
      typeof phone === 'string' ? normalizePhoneDigits(phone) : '';
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    const cleanAdminIdNorm =
      typeof adminId === 'string' ? normalizeAdminId(adminId) : '';

    if (!cleanPassword || (!cleanIdentifier && !cleanPhone && !cleanAdminIdNorm)) {
      res.status(400).json({
        error: 'กรุณากรอกเลขไอดีแอดมิน (Admin-2005) และรหัสผ่านบัญชีให้ครบถ้วน',
      });
      return;
    }

    const adminIdsMatch = (inputRaw: string, storedRaw: string): boolean => {
      const normA = normalizeAdminId(inputRaw);
      const normB = normalizeAdminId(storedRaw);
      if (normA && normB && timingSafeStringEqual(normA, normB)) return true;
      const compactA = normA.replace(/[^a-z0-9]/g, '');
      const compactB = normB.replace(/[^a-z0-9]/g, '');
      return Boolean(compactA && compactB && timingSafeStringEqual(compactA, compactB));
    };

    const matchesIdentity = (storedPhone: string, storedAdminId: string): boolean => {
      if (cleanIdentifier) {
        return (
          phonesMatch(cleanIdentifier, storedPhone) ||
          adminIdsMatch(cleanIdentifier, storedAdminId)
        );
      }
      const phoneOk = !cleanPhone || phonesMatch(cleanPhone, storedPhone);
      const idOk = !cleanAdminIdNorm || adminIdsMatch(cleanAdminIdNorm, storedAdminId);
      return phoneOk && idOk;
    };

    let valid = false;
    let verifiedAdminId = '';
    let verifiedPhone = '';

    for (const candidate of activeClaimedList) {
      if (!matchesIdentity(candidate.phoneNormalized, candidate.adminId)) continue;
      const candidateHash = hashPasswordScrypt(cleanPassword, candidate.passwordSalt);
      if (timingSafeHexEqual(candidateHash, candidate.passwordHashHex)) {
        valid = true;
        verifiedAdminId = candidate.adminId;
        verifiedPhone = candidate.phoneNormalized;
        break;
      }
    }

    // Also allow the migrated Admin-2005 account to authenticate directly with its own account password
    if (!valid && ownerCustomerRecord) {
      if (matchesIdentity(ownerCustomerRecord.phoneNormalized, ownerCustomerRecord.customerId)) {
        const custHash = hashPasswordScrypt(cleanPassword, ownerCustomerRecord.passwordSalt);
        if (timingSafeHexEqual(custHash, ownerCustomerRecord.passwordHashHex)) {
          valid = true;
          verifiedAdminId = ownerCustomerRecord.customerId;
          verifiedPhone = ownerCustomerRecord.phoneNormalized;
        }
      }
    }

    if (!valid && envCreds) {
      const idOrPhoneOk = matchesIdentity(envCreds.phoneNormalized, envCreds.adminId);
      const passOk = timingSafeStringEqual(
        cleanPassword,
        normalizePasswordInput(envCreds.password)
      );
      if (idOrPhoneOk && passOk) {
        valid = true;
        verifiedAdminId = envCreds.adminId;
        verifiedPhone = envCreds.phoneNormalized;
      }
    }

    if (!valid) {
      recordFailedAdminAttempt(ip);
      res.status(401).json({
        error:
          'เลขไอดีแอดมิน หรือรหัสผ่านบัญชีไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง (ID: Admin-2005)',
      });
      return;
    }

    adminFailedAttempts.delete(ip);
    const now = Date.now();
    const exp = now + ADMIN_SESSION_TTL_MS;
    const token = signAdminToken({
      adminId: verifiedAdminId,
      phoneNormalized: verifiedPhone,
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
    );
    res.json({
      authenticated: true,
      adminId: verifiedAdminId,
      phone: verifiedPhone,
      expiresAt: exp,
      token,
    });
  });

  app.post('/api/admin/login-google', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }

    const { idToken } = req.body as { idToken?: unknown };
    if (typeof idToken !== 'string' || !idToken.trim()) {
      res.status(400).json({ error: 'กรุณายืนยันตัวตนด้วยบัญชี Google เจ้าของร้าน' });
      return;
    }

    const verifiedOwner = await verifyOwnerFirebaseIdToken(idToken);
    if (!verifiedOwner) {
      res.status(403).json({
        error:
          'บัญชี Google นี้ไม่มีสิทธิ์แอดมินเจ้าของร้าน กรุณาเลือกบัญชีเจ้าของร้านที่ลงทะเบียนไว้',
      });
      return;
    }

    const ip = getClientIp(req);
    adminFailedAttempts.delete(ip);

    const envCreds = getEnvAdminCredentials();
    const resolvedAdminId =
      envCreds?.adminId || claimedAdminRecord?.adminId || 'OWNER-ADMIN';
    const resolvedPhone =
      envCreds?.phoneNormalized ||
      claimedAdminRecord?.phoneNormalized ||
      verifiedOwner.email;

    const now = Date.now();
    const exp = now + ADMIN_SESSION_TTL_MS;
    const token = signAdminToken({
      adminId: resolvedAdminId,
      phoneNormalized: resolvedPhone,
      authMethod: 'google_owner',
      iat: now,
      exp,
    });
    res.setHeader(
      'Set-Cookie',
      buildAdminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, isSecureRequest(req))
    );
    res.json({
      authenticated: true,
      adminId: resolvedAdminId,
      phone: resolvedPhone,
      expiresAt: exp,
      token,
    });
  });

  app.post('/api/admin/reset-credentials', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }

    const { idToken, phone, password, adminId } = req.body as {
      idToken?: unknown;
      phone?: unknown;
      password?: unknown;
      adminId?: unknown;
    };

    if (typeof idToken !== 'string' || !idToken.trim()) {
      res.status(400).json({ error: 'กรุณายืนยันตัวตนด้วยบัญชี Google เจ้าของร้านก่อน' });
      return;
    }

    const verifiedOwner = await verifyOwnerFirebaseIdToken(idToken);
    if (!verifiedOwner) {
      res.status(403).json({
        error:
          'เฉพาะบัญชี Google เจ้าของร้านเท่านั้นที่สามารถตั้งค่ารหัสแอดมินใหม่ได้',
      });
      return;
    }

    const existingOwnerCust = persistentDb.customers['Admin-2005'];
    const cleanPhone =
      (typeof phone === 'string' ? normalizePhoneDigits(phone) : '') ||
      claimedAdminRecord?.phoneNormalized ||
      existingOwnerCust?.phoneNormalized ||
      '00000000';
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    const rawResetId =
      typeof adminId === 'string'
        ? adminId
            .normalize('NFC')
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
            .trim()
        : '';
    const cleanAdminId = rawResetId || 'Admin-2005';

    if (cleanPassword.length < 4 || cleanAdminId.length < 3) {
      res.status(400).json({
        error:
          'กรุณากรอกเลขไอดีแอดมิน (เช่น Admin-2005) และรหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasswordScrypt(cleanPassword, salt);
    upsertApprovedAdminRecord({
      phoneNormalized: cleanPhone,
      adminId: cleanAdminId,
      passwordSalt: salt,
      passwordHashHex,
      updatedByOwnerAt: Date.now(),
      approvedByEmail: verifiedOwner.email,
      approvedAt: Date.now(),
    });
    if (existingOwnerCust) {
      existingOwnerCust.passwordSalt = salt;
      existingOwnerCust.passwordHashHex = passwordHashHex;
      existingOwnerCust.updatedAt = Date.now();
    }
    savePersistentDb();

    const ip = getClientIp(req);
    adminFailedAttempts.delete(ip);

    const now = Date.now();
    const exp = now + ADMIN_SESSION_TTL_MS;
    const token = signAdminToken({
      adminId: cleanAdminId,
      phoneNormalized: cleanPhone,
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
      adminId: cleanAdminId,
      phone: cleanPhone,
      expiresAt: exp,
      token,
    });
  });

  app.post('/api/admin/verify-password', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }

    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({
        error: 'เซสชันแอดมินหมดอายุ กรุณาเข้าสู่ระบบโหมดแอดมินใหม่อีกครั้ง',
      });
      return;
    }

    const ip = getClientIp(req);
    const lockedSeconds = isIpLockedOut(ip);
    if (lockedSeconds > 0) {
      res.status(429).json({
        error: `กรอกรหัสผ่านผิดเกินกำหนด กรุณารออีก ${Math.ceil(
          lockedSeconds / 60
        )} นาทีแล้วลองใหม่`,
      });
      return;
    }

    const { password } = req.body as { password?: unknown };
    const cleanPassword =
      typeof password === 'string' ? normalizePasswordInput(password) : '';
    if (!cleanPassword) {
      res.status(400).json({ error: 'กรุณากรอกรหัสผ่านแอดมินเพื่อยืนยัน' });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    const activeClaimedList = getAllActiveClaimedAdmins();
    let valid = false;

    for (const candidate of activeClaimedList) {
      const candidateHash = hashPasswordScrypt(cleanPassword, candidate.passwordSalt);
      if (timingSafeHexEqual(candidateHash, candidate.passwordHashHex)) {
        valid = true;
        break;
      }
    }

    if (!valid && envCreds) {
      valid = timingSafeStringEqual(
        cleanPassword,
        normalizePasswordInput(envCreds.password)
      );
    }

    if (!valid) {
      recordFailedAdminAttempt(ip);
      res.status(401).json({
        error: 'รหัสผ่านแอดมินไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
      });
      return;
    }

    adminFailedAttempts.delete(ip);
    res.json({ verified: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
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
        shared: persistentDb.shared,
      });
      return;
    }
    const record = persistentDb.customers[session.customerId];
    if (!record) {
      res.json({
        authenticated: false,
        shared: persistentDb.shared,
      });
      return;
    }
    res.json({
      authenticated: true,
      profile: toPublicCustomerProfile(record),
      accountState: record.accountState,
      orders: getCustomerOrdersSorted(record.customerId),
      shared: persistentDb.shared,
    });
  });

  app.post('/api/customer/register', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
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

    if (findCustomerByNormalizedPhone(phoneNormalized)) {
      res.status(409).json({
        error: 'ເບີໂທລະສັບນີ້ຖືກລົງທະບຽນແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບ',
      });
      return;
    }

    const customerId = generateServerCustomerId();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasswordScrypt(password, salt);

    const record: StoredCustomerRecord = {
      customerId,
      fullName,
      phone: phoneNormalized,
      phoneNormalized,
      passwordSalt: salt,
      passwordHashHex,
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
      shared: persistentDb.shared,
    });
  });

  app.post('/api/customer/login', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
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

    let record = findCustomerByNormalizedPhone(phoneNormalized);

    if (record) {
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
            if (!oid || persistentDb.orders[oid]) continue;
            persistentDb.orders[oid] = {
              ...rawOrder,
              orderId: oid,
              customerId,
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
      shared: persistentDb.shared,
    });
  });

  app.post('/api/customer/logout', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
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
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล' });
      return;
    }

    const record = persistentDb.customers[session.customerId];
    if (!record) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
      return;
    }

    const body = req.body as {
      profile?: Record<string, unknown>;
      accountState?: Partial<StoredCustomerState>;
    };

    if (body.profile && typeof body.profile === 'object') {
      const p = body.profile;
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
        record.bankAccounts = p.bankAccounts.slice(0, 1);
      }
    }

    if (body.accountState && typeof body.accountState === 'object') {
      const s = body.accountState;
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
        notifications: Array.isArray(s.notifications)
          ? s.notifications.slice(0, 50)
          : record.accountState.notifications,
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

  app.post('/api/customer/orders', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนทำรายการสั่งซื้อ' });
      return;
    }

    const body = req.body as { order?: Record<string, unknown> };
    const incoming = body.order;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'ข้อมูลออเดอร์ไม่ถูกต้อง' });
      return;
    }

    const orderId = sanitizeShortString(incoming.orderId, 64);
    if (!orderId) {
      res.status(400).json({ error: 'ไม่พบรหัสออเดอร์' });
      return;
    }

    const existing = persistentDb.orders[orderId];
    if (existing && existing.customerId !== session.customerId) {
      res.status(403).json({ error: 'ไม่มีสิทธิ์แก้ไขออเดอร์ของผู้อื่น' });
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
    res.json({ ok: true, order: persistentDb.orders[orderId] });
  });

  app.delete('/api/customer/orders/:orderId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyCustomerToken(extractCustomerTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    const existing = persistentDb.orders[orderId];
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.customerId !== session.customerId) {
      res.status(403).json({ error: 'ไม่มีสิทธิ์ลบออเดอร์ของผู้อื่น' });
      return;
    }
    if (existing.paymentStatus === 'ຈ່າຍແລ້ວ') {
      res.status(400).json({ error: 'ไม่สามารถลบออเดอร์ที่ชำระเงินแล้วได้' });
      return;
    }

    delete persistentDb.orders[orderId];
    savePersistentDb();
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN-ONLY CROSS-DEVICE SYNC ROUTES
  // =========================================================================

  app.get('/api/admin/sync', (req, res) => {
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }

    const customers = Object.values(persistentDb.customers)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .map(toPublicCustomerProfile);

    const orders = Object.values(persistentDb.orders).sort(
      (a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0)
    );

    res.json({
      customers,
      orders,
      shared: persistentDb.shared,
      adminExpenses: persistentDb.adminExpenses,
    });
  });

  app.put('/api/admin/orders/:orderId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }

    const orderId = sanitizeShortString(req.params.orderId, 64);
    const body = req.body as { order?: Record<string, unknown> };
    if (!orderId || !body.order || typeof body.order !== 'object') {
      res.status(400).json({ error: 'ข้อมูลออเดอร์ไม่ถูกต้อง' });
      return;
    }

    persistentDb.orders[orderId] = {
      ...(persistentDb.orders[orderId] || {}),
      ...body.order,
      orderId,
    };
    savePersistentDb();
    res.json({ ok: true, order: persistentDb.orders[orderId] });
  });

  app.put('/api/admin/storefront', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }

    const body = req.body as SharedStorefrontDb;
    if (Array.isArray(body.stores)) {
      persistentDb.shared.stores = body.stores.slice(0, 200);
    }
    if (Array.isArray(body.products)) {
      persistentDb.shared.products = body.products.slice(0, 500);
    }
    if (body.bankSettings && typeof body.bankSettings === 'object') {
      const rawBank = body.bankSettings as Record<string, unknown>;
      const validBankIds = new Set(['bcel_one', 'ldb', 'jdb', 'indochina']);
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
      persistentDb.shared.bankSettings = {
        bankId,
        bankName: bankName || 'BCEL One',
        accountName,
        accountNumber,
        ...(qrCodeImageUrl ? { qrCodeImageUrl } : {}),
        isConfigured: Boolean(accountName && accountNumber.length >= 6),
        updatedAt:
          sanitizeShortString(rawBank.updatedAt, 64) ||
          new Date().toLocaleString('lo-LA'),
      };
    }
    if (body.chats && typeof body.chats === 'object') {
      persistentDb.shared.chats = body.chats;
    }
    savePersistentDb();
    res.json({ ok: true, shared: persistentDb.shared });
  });

  app.post('/api/admin/expenses', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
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
      res.status(400).json({ error: 'กรุณากรอกชื่อรายการและจำนวนเงินรายจ่ายให้ถูกต้อง' });
      return;
    }

    const id =
      sanitizeShortString(body.id, 64) ||
      `EXP-${Date.now()}-${crypto.randomInt(100, 999)}`;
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
    };

    persistentDb.adminExpenses = [
      entry,
      ...persistentDb.adminExpenses.filter((e) => e.id !== entry.id),
    ].slice(0, 500);
    savePersistentDb();
    res.json({ ok: true, expense: entry, adminExpenses: persistentDb.adminExpenses });
  });

  app.delete('/api/admin/expenses/:expenseId', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }

    const expenseId = sanitizeShortString(req.params.expenseId, 64);
    if (!expenseId) {
      res.status(400).json({ error: 'ไม่พบรหัสรายการรายจ่าย' });
      return;
    }

    persistentDb.adminExpenses = persistentDb.adminExpenses.filter(
      (e) => e.id !== expenseId
    );
    savePersistentDb();
    res.json({ ok: true, adminExpenses: persistentDb.adminExpenses });
  });

  app.post('/api/admin/customers/:customerId/reset-password', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'คำขอไม่ถูกต้อง' });
      return;
    }
    const session = verifyAdminToken(extractAdminTokenFromReq(req));
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบแอดมินก่อน' });
      return;
    }

    const customerId = sanitizeShortString(req.params.customerId, 64);
    const record = persistentDb.customers[customerId];
    if (!record) {
      res.status(404).json({ error: 'ไม่พบบัญชีลูกค้า' });
      return;
    }

    const { newPassword } = req.body as { newPassword?: unknown };
    const cleanPass = typeof newPassword === 'string' ? newPassword : '';
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    record.passwordSalt = salt;
    record.passwordHashHex = hashPasswordScrypt(cleanPass, salt);
    record.updatedAt = Date.now();
    savePersistentDb();
    res.json({ ok: true });
  });

  app.post('/api/scan-product', async (req, res) => {
    try {
      const { imageBase64, mimeType, products } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        products?: CatalogProductInput[];
      };

      if (!imageBase64 || !mimeType) {
        res.status(400).json({ error: 'ກະລຸນາອັບໂຫຼດ ຫຼື ຖ່າຍຮູບສິນຄ້າກ່ອນ' });
        return;
      }

      if (!Array.isArray(products) || products.length === 0) {
        res.status(400).json({ error: 'ບໍ່ພົບຂໍ້ມູນສິນຄ້າໃນຮ້ານສຳລັບປຽບທຽບ' });
        return;
      }

      const ai = getGeminiClient();

      const catalogSummary = products.map((p) => ({
        id: p.id,
        name: p.name,
        nameEn: p.nameEn,
        category: p.categoryLabel,
        description: p.description,
        specs: p.specs,
        price: p.price,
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
                mimeType,
                data: imageBase64,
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

      const validIds = new Set(products.map((p) => p.id));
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
      const message =
        err instanceof Error
          ? err.message
          : 'ບໍ່ສາມາດວິເຄາະຮູບພາບສິນຄ້າໄດ້ໃນຂະນະນີ້';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mini Shop server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
