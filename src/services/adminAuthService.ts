import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth } from './firebaseAuth';
import { BOOTSTRAPPED_ADMIN_EMAIL, db } from './firebaseDb';

export interface AdminAuthStatus {
  configuredByEnv: boolean;
  claimed: boolean;
  approvedCount?: number;
  ownerEmail?: string;
  requiresSetup: boolean;
  serverlessMode?: boolean;
}

export interface AdminApprovalRequestCreated {
  requestId: string;
  approvalToken: string;
  approvalUrl: string;
  adminId: string;
  phone: string;
  ownerEmail: string;
  createdAt: number;
  expiresAt: number;
  storageMode?: 'server' | 'firestore';
}

export interface AdminApprovalPreview {
  valid: boolean;
  requiresOwnerSignIn?: boolean;
  requestId?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'expired';
  adminId?: string;
  phone?: string;
  createdAt?: number;
  expiresAt?: number;
  resolvedAt?: number;
  ownerEmail?: string;
  error?: string;
}

export interface AdminApprovalStatusPoll {
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'not_found';
  adminId?: string;
  phone?: string;
  approvedAt?: number;
}

export interface AdminSessionState {
  authenticated: boolean;
  adminId?: string;
  phone?: string;
  expiresAt?: number;
}

const ADMIN_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_APPROVAL_TTL_MS = 30 * 60 * 1000;

// In-memory Bearer token & serverless cloud session (Never stored in localStorage or sessionStorage)
let inMemoryAdminToken: string | null = null;
let inMemoryCloudAdminSession: AdminSessionState | null = null;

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

function normalizeAdminId(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function cleanDisplayAdminId(raw: string): string {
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

function maskPhoneForStorage(phone: string): string {
  const clean = normalizePhoneDigits(phone);
  if (clean.length <= 6) return clean || '****';
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

async function deriveAdminAccessKeyHash(
  kind: 'id' | 'phone',
  identifier: string,
  password: string
): Promise<string> {
  const normId =
    kind === 'id' ? normalizeAdminId(identifier) : normalizePhoneDigits(identifier);
  const normPass = normalizePasswordInput(password);
  const saltBytes = new TextEncoder().encode(`minishop-admin-${kind}-v1:${normId}`);
  const passBytes = new TextEncoder().encode(normPass);
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    passBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function generateRandomHex(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  window.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function generateRandomTokenUrlSafe(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  window.crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

function isApiEndpointUnavailable(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return true;
  if (res.status === 404 || res.status === 405 || res.status === 502) return true;
  return false;
}

export function getAdminAuthHeaders(includeJson = true): HeadersInit {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryAdminToken) {
    headers.Authorization = `Bearer ${inMemoryAdminToken}`;
  }
  return headers;
}

export async function fetchAdminStatus(): Promise<AdminAuthStatus> {
  try {
    const res = await fetch('/api/admin/status', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (isApiEndpointUnavailable(res) || !res.ok) {
      return {
        configuredByEnv: false,
        claimed: true,
        ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        requiresSetup: false,
        serverlessMode: true,
      };
    }
    return (await res.json()) as AdminAuthStatus;
  } catch {
    return {
      configuredByEnv: false,
      claimed: true,
      ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
      requiresSetup: false,
      serverlessMode: true,
    };
  }
}

export async function fetchAdminSession(): Promise<AdminSessionState> {
  try {
    const res = await fetch('/api/admin/session', {
      credentials: 'include',
      cache: 'no-store',
      headers: getAdminAuthHeaders(false),
    });
    if (!isApiEndpointUnavailable(res) && res.ok) {
      const serverSession = (await res.json()) as AdminSessionState;
      if (serverSession.authenticated) {
        return serverSession;
      }
    }
  } catch {
    // fallback to in-memory cloud session below
  }
  if (
    inMemoryCloudAdminSession?.authenticated &&
    (!inMemoryCloudAdminSession.expiresAt ||
      Date.now() < inMemoryCloudAdminSession.expiresAt)
  ) {
    return inMemoryCloudAdminSession;
  }
  return { authenticated: false };
}

export async function createAdminApprovalRequest(params: {
  phone: string;
  password: string;
  adminId: string;
  requesterUid?: string;
}): Promise<AdminApprovalRequestCreated> {
  const cleanPhone = normalizePhoneDigits(params.phone);
  const cleanPass = normalizePasswordInput(params.password);
  const cleanId = cleanDisplayAdminId(params.adminId);

  if (cleanPhone.length < 8 || cleanPass.length < 6 || cleanId.length < 3) {
    throw new Error(
      'กรุณากรอกเบอร์โทรศัพท์ (อย่างน้อย 8 หลัก), รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) และเลขไอดีแอดมินให้ครบถ้วน'
    );
  }

  // Always compute salted PBKDF2-SHA256 keys (never plaintext password) for cross-domain Firestore login
  const [keyByAdminId, keyByPhone] = await Promise.all([
    deriveAdminAccessKeyHash('id', cleanId, cleanPass),
    deriveAdminAccessKeyHash('phone', cleanPhone, cleanPass),
  ]);

  // 1) Try Express server first when hosted on Node/AI Studio
  let serverResult: AdminApprovalRequestCreated | null = null;
  try {
    const res = await fetch('/api/admin/approval-requests', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify({
        phone: cleanPhone,
        password: cleanPass,
        adminId: cleanId,
      }),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as Partial<AdminApprovalRequestCreated> & {
        error?: string;
      };
      if (!res.ok || !data.requestId || !data.approvalUrl) {
        throw new Error(data.error || 'ไม่สามารถสร้างคำขออนุมัติแอดมินได้');
      }
      serverResult = {
        ...(data as AdminApprovalRequestCreated),
        storageMode: 'server',
      };
    }
  } catch (err) {
    // Re-throw real validation/rate-limit errors from Express; fall through on network/404
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // 2) Write to Firestore as well (mandatory on Vercel static hosting, and keeps both deployments synced!)
  const uid = params.requesterUid || auth.currentUser?.uid || '';
  const isVerifiedAuth = Boolean(auth.currentUser?.emailVerified && uid);

  if (serverResult) {
    // Also mirror into Firestore if authenticated so approval works even if opened on Vercel
    if (isVerifiedAuth) {
      try {
        const tokenHash = await sha256Hex(serverResult.approvalToken);
        await setDoc(doc(db, 'adminApprovalRequests', serverResult.requestId), {
          requestId: serverResult.requestId,
          requesterUid: uid,
          tokenHash,
          adminId: cleanId,
          phoneNormalized: cleanPhone,
          phoneMasked: maskPhoneForStorage(cleanPhone),
          keyByAdminId,
          keyByPhone,
          status: 'pending',
          expiresAtMs: serverResult.expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        serverResult.approvalUrl = `${serverResult.approvalUrl}&req=${encodeURIComponent(
          serverResult.requestId
        )}`;
      } catch {
        // Express server copy is still valid
      }
    }
    return serverResult;
  }

  // Pure Serverless Mode (Vercel static deployment without Express /api/*)
  if (!isVerifiedAuth) {
    throw new Error(
      'กรุณายืนยันตัวตนด้วยบัญชี Google ก่อน เพื่อบันทึกคำขออนุมัติและส่งอีเมลผ่าน Gmail'
    );
  }

  const requestId = `req_${generateRandomHex(16)}`;
  const approvalToken = generateRandomTokenUrlSafe(32);
  const tokenHash = await sha256Hex(approvalToken);
  const now = Date.now();
  const expiresAt = now + ADMIN_APPROVAL_TTL_MS;

  await setDoc(doc(db, 'adminApprovalRequests', requestId), {
    requestId,
    requesterUid: uid,
    tokenHash,
    adminId: cleanId,
    phoneNormalized: cleanPhone,
    phoneMasked: maskPhoneForStorage(cleanPhone),
    keyByAdminId,
    keyByPhone,
    status: 'pending',
    expiresAtMs: expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const approvalUrl = `${origin}/?admin_approve=${encodeURIComponent(
    approvalToken
  )}&req=${encodeURIComponent(requestId)}`;

  return {
    requestId,
    approvalToken,
    approvalUrl,
    adminId: cleanId,
    phone: cleanPhone,
    ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    createdAt: now,
    expiresAt,
    storageMode: 'firestore',
  };
}

export async function previewAdminApprovalRequest(
  token: string,
  requestId?: string | null
): Promise<AdminApprovalPreview> {
  // 1) Try Express server first
  try {
    const res = await fetch(
      `/api/admin/approval-requests/preview?token=${encodeURIComponent(token)}`,
      {
        credentials: 'include',
        cache: 'no-store',
      }
    );
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as AdminApprovalPreview;
      if (res.ok || data.status) {
        return data;
      }
    }
  } catch {
    // fall through to Firestore serverless lookup
  }

  // 2) Serverless Firestore lookup (for Vercel static hosting)
  if (!requestId) {
    return {
      valid: false,
      error: 'ลิงก์คำขออนุมัตินี้ไม่สมบูรณ์ กรุณาส่งคำขออนุมัติใหม่อีกครั้ง',
    };
  }

  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return {
      valid: true,
      requiresOwnerSignIn: true,
      requestId,
      ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    };
  }

  try {
    const snap = await getDoc(doc(db, 'adminApprovalRequests', requestId));
    if (!snap.exists()) {
      return {
        valid: false,
        error: 'ไม่พบคำขออนุมัตินี้หรือคำขอหมดอายุแล้ว',
      };
    }
    const data = snap.data() as {
      requestId: string;
      tokenHash: string;
      adminId: string;
      phoneNormalized: string;
      status: 'pending' | 'approved' | 'rejected';
      expiresAtMs: number;
    };
    const expectedHash = await sha256Hex(token.trim());
    if (expectedHash !== data.tokenHash) {
      return {
        valid: false,
        error: 'รหัสยืนยันในลิงก์ไม่ถูกต้อง กรุณาส่งคำขอใหม่',
      };
    }
    const isExpired = data.status === 'pending' && Date.now() > data.expiresAtMs;
    return {
      valid: data.status === 'pending' && !isExpired,
      requestId: data.requestId,
      status: isExpired ? 'expired' : data.status,
      adminId: data.adminId,
      phone: data.phoneNormalized,
      expiresAt: data.expiresAtMs,
      ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    };
  } catch {
    return {
      valid: true,
      requiresOwnerSignIn: true,
      requestId,
      ownerEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    };
  }
}

export async function fetchAdminApprovalRequestStatus(
  requestId: string
): Promise<AdminApprovalStatusPoll> {
  try {
    const res = await fetch(
      `/api/admin/approval-requests/status/${encodeURIComponent(requestId)}`,
      {
        credentials: 'include',
        cache: 'no-store',
      }
    );
    if (!isApiEndpointUnavailable(res) && res.ok) {
      return (await res.json()) as AdminApprovalStatusPoll;
    }
  } catch {
    // fall through to Firestore
  }

  try {
    if (!auth.currentUser?.emailVerified) return { status: 'pending' };
    const snap = await getDoc(doc(db, 'adminApprovalRequests', requestId));
    if (!snap.exists()) return { status: 'not_found' };
    const data = snap.data() as {
      status: 'pending' | 'approved' | 'rejected';
      adminId?: string;
      phoneNormalized?: string;
      expiresAtMs?: number;
    };
    const isExpired =
      data.status === 'pending' &&
      typeof data.expiresAtMs === 'number' &&
      Date.now() > data.expiresAtMs;
    return {
      status: isExpired ? 'expired' : data.status,
      adminId: data.adminId,
      phone: data.phoneNormalized,
    };
  } catch {
    return { status: 'pending' };
  }
}

async function writeApprovedAdminKeysToFirestore(params: {
  requestId?: string | null;
  token: string;
  spreadsheetId?: string;
}): Promise<{ adminId: string; phone: string; approvedAt: number }> {
  const user = auth.currentUser;
  if (
    !user ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    throw new Error(
      `เฉพาะอีเมลเจ้าของเว็บไซต์ (${BOOTSTRAPPED_ADMIN_EMAIL}) เท่านั้นที่สามารถอนุมัติสิทธิ์แอดมินได้`
    );
  }
  if (!params.requestId) {
    throw new Error('ไม่พบรหัสคำขออนุมัติ (requestId)');
  }

  const reqRef = doc(db, 'adminApprovalRequests', params.requestId);
  const snap = await getDoc(reqRef);
  if (!snap.exists()) {
    throw new Error('ไม่พบคำขออนุมัตินี้หรือลิงก์หมดอายุแล้ว');
  }
  const data = snap.data() as {
    tokenHash: string;
    adminId: string;
    phoneNormalized: string;
    phoneMasked: string;
    keyByAdminId: string;
    keyByPhone: string;
    status: 'pending' | 'approved' | 'rejected';
    expiresAtMs: number;
  };

  const expectedHash = await sha256Hex(params.token.trim());
  if (expectedHash !== data.tokenHash) {
    throw new Error('รหัสยืนยันในลิงก์ไม่ถูกต้อง');
  }
  if (data.status !== 'pending') {
    throw new Error(
      data.status === 'approved'
        ? 'คำขออนุมัตินี้ได้รับการยืนยันไปแล้ว'
        : 'คำขออนุมัตินี้ถูกปฏิเสธไปแล้ว'
    );
  }
  if (Date.now() > data.expiresAtMs) {
    throw new Error('ลิงก์คำขออนุมัติหมดอายุแล้ว กรุณาส่งคำขอใหม่');
  }

  const now = Date.now();
  await updateDoc(reqRef, {
    status: 'approved',
    approvedByEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    updatedAt: serverTimestamp(),
  });

  const baseKeyPayload = (keyHash: string) => ({
    keyHash,
    adminId: data.adminId,
    phoneMasked: data.phoneMasked || maskPhoneForStorage(data.phoneNormalized),
    approvedAtMs: now,
    ...(params.spreadsheetId ? { spreadsheetId: params.spreadsheetId } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await Promise.all([
    setDoc(doc(db, 'adminAccessKeys', data.keyByAdminId), baseKeyPayload(data.keyByAdminId)),
    setDoc(doc(db, 'adminAccessKeys', data.keyByPhone), baseKeyPayload(data.keyByPhone)),
  ]);

  return {
    adminId: data.adminId,
    phone: data.phoneNormalized,
    approvedAt: now,
  };
}

export async function approveAdminApprovalRequest(params: {
  token: string;
  requestId?: string | null;
  idToken: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
}): Promise<AdminSessionState & { approvedByEmail?: string; approvedAt?: number }> {
  let serverSession: (AdminSessionState & { approvedByEmail?: string; approvedAt?: number }) | null = null;

  // 1) Try Express server first
  try {
    const res = await fetch('/api/admin/approval-requests/approve', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify(params),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as AdminSessionState & {
        token?: string;
        approvedByEmail?: string;
        approvedAt?: number;
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || 'ไม่สามารถอนุมัติคำขอแอดมินได้');
      }
      if (typeof data.token === 'string' && data.token) {
        inMemoryAdminToken = data.token;
      }
      serverSession = {
        authenticated: true,
        adminId: data.adminId,
        phone: data.phone,
        expiresAt: data.expiresAt,
        approvedByEmail: data.approvedByEmail,
        approvedAt: data.approvedAt,
      };
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // 2) Also persist to Firestore (mandatory on Vercel, and keeps Vercel & AI Studio synced!)
  if (serverSession) {
    if (params.requestId) {
      writeApprovedAdminKeysToFirestore({
        requestId: params.requestId,
        token: params.token,
        spreadsheetId: params.spreadsheetId,
      }).catch(() => {
        // non-fatal mirror when Express already approved
      });
    }
    inMemoryCloudAdminSession = serverSession;
    return serverSession;
  }

  const cloudApproved = await writeApprovedAdminKeysToFirestore({
    requestId: params.requestId,
    token: params.token,
    spreadsheetId: params.spreadsheetId,
  });

  const session: AdminSessionState & { approvedByEmail?: string; approvedAt?: number } = {
    authenticated: true,
    adminId: cloudApproved.adminId,
    phone: cloudApproved.phone,
    expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    approvedByEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    approvedAt: cloudApproved.approvedAt,
  };
  inMemoryCloudAdminSession = session;
  return session;
}

export async function rejectAdminApprovalRequest(params: {
  token: string;
  requestId?: string | null;
  idToken: string;
}): Promise<void> {
  try {
    const res = await fetch('/api/admin/approval-requests/reject', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify(params),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'ไม่สามารถปฏิเสธคำขอได้');
      }
      return;
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  if (!params.requestId) {
    throw new Error('ไม่พบรหัสคำขออนุมัติ');
  }
  const user = auth.currentUser;
  if (
    !user ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    throw new Error(
      `เฉพาะอีเมลเจ้าของเว็บไซต์ (${BOOTSTRAPPED_ADMIN_EMAIL}) เท่านั้นที่สามารถปฏิเสธคำขอได้`
    );
  }
  await updateDoc(doc(db, 'adminApprovalRequests', params.requestId), {
    status: 'rejected',
    approvedByEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    updatedAt: serverTimestamp(),
  });
}

export async function recordAdminApprovalSheet(params: {
  spreadsheetId: string;
  spreadsheetUrl?: string;
}): Promise<void> {
  await fetch('/api/admin/approval-requests/record-sheet', {
    method: 'POST',
    credentials: 'include',
    headers: getAdminAuthHeaders(true),
    body: JSON.stringify(params),
  }).catch(() => {
    // non-fatal metadata sync
  });
}

export async function claimInitialAdminAccount(params: {
  phone?: string;
  password: string;
  adminId: string;
}): Promise<AdminSessionState> {
  const res = await fetch('/api/admin/claim', {
    method: 'POST',
    credentials: 'include',
    headers: getAdminAuthHeaders(true),
    body: JSON.stringify(params),
  });
  if (isApiEndpointUnavailable(res)) {
    throw new Error(
      'เซิร์ฟเวอร์นี้เป็นโหมด Static — กดปุ่ม "ตั้งรหัสแอดมินใหม่ (ด้วย Google เจ้าของร้าน)" ด้านล่างเพื่อบันทึก ID: Admin-2005 ได้เลย'
    );
  }
  const data = (await res.json().catch(() => ({}))) as AdminSessionState & {
    token?: string;
    error?: string;
  };
  if (!res.ok || !data.authenticated) {
    throw new Error(data.error || 'ไม่สามารถตั้งค่าบัญชีแอดมินได้');
  }
  if (typeof data.token === 'string' && data.token) {
    inMemoryAdminToken = data.token;
  }
  const session: AdminSessionState = {
    authenticated: true,
    adminId: data.adminId,
    phone: data.phone,
    expiresAt: data.expiresAt,
  };
  inMemoryCloudAdminSession = session;
  return session;
}

async function loginAdminViaFirestoreAccessKeys(params: {
  identifier?: string;
  phone?: string;
  password: string;
  adminId?: string;
}): Promise<AdminSessionState | null> {
  const cleanIdentifier = params.identifier ? params.identifier.trim() : '';
  const cleanPhone = params.phone
    ? normalizePhoneDigits(params.phone)
    : cleanIdentifier
      ? normalizePhoneDigits(cleanIdentifier)
      : '';
  const cleanId = params.adminId
    ? cleanDisplayAdminId(params.adminId)
    : cleanIdentifier
      ? cleanDisplayAdminId(cleanIdentifier)
      : '';
  const cleanPass = normalizePasswordInput(params.password);
  if (!cleanPass || (!cleanPhone && !cleanId)) return null;

  try {
    const idSnap = cleanId
      ? await getDoc(
          doc(
            db,
            'adminAccessKeys',
            await deriveAdminAccessKeyHash('id', cleanId, cleanPass)
          )
        )
      : null;

    const phoneSnap = cleanPhone
      ? await getDoc(
          doc(
            db,
            'adminAccessKeys',
            await deriveAdminAccessKeyHash('phone', cleanPhone, cleanPass)
          )
        )
      : null;

    if (!cleanIdentifier && params.adminId && params.phone) {
      if (!idSnap?.exists() || !phoneSnap?.exists()) return null;
      const idData = idSnap.data() as { adminId?: string; phoneMasked?: string };
      const phoneData = phoneSnap.data() as { adminId?: string; phoneMasked?: string };
      if (
        !idData.adminId ||
        !phoneData.adminId ||
        normalizeAdminId(idData.adminId) !== normalizeAdminId(phoneData.adminId)
      ) {
        return null;
      }
      const session: AdminSessionState = {
        authenticated: true,
        adminId: idData.adminId,
        phone: idData.phoneMasked || cleanPhone,
        expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
      };
      inMemoryCloudAdminSession = session;
      return session;
    }

    const matchedSnap = phoneSnap?.exists()
      ? phoneSnap
      : idSnap?.exists()
        ? idSnap
        : null;
    if (!matchedSnap) return null;
    const data = matchedSnap.data() as { adminId?: string; phoneMasked?: string };
    const session: AdminSessionState = {
      authenticated: true,
      adminId: data.adminId || cleanId || 'ADMIN',
      phone: data.phoneMasked || cleanPhone,
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    };
    inMemoryCloudAdminSession = session;
    return session;
  } catch {
    return null;
  }
}

export async function loginAdminAccount(params: {
  identifier?: string;
  phone?: string;
  password: string;
  adminId?: string;
}): Promise<AdminSessionState> {
  // 1) Try Express server first
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify(params),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as AdminSessionState & {
        token?: string;
        code?: string;
        error?: string;
      };
      if (res.ok && data.authenticated) {
        if (typeof data.token === 'string' && data.token) {
          inMemoryAdminToken = data.token;
        }
        const session: AdminSessionState = {
          authenticated: true,
          adminId: data.adminId,
          phone: data.phone,
          expiresAt: data.expiresAt,
        };
        inMemoryCloudAdminSession = session;
        return session;
      }
      // If Express rejected (e.g. account was saved via Firestore/Vercel), also check Firestore keys before failing
      const cloudSession = await loginAdminViaFirestoreAccessKeys(params);
      if (cloudSession) return cloudSession;

      const err = new Error(
        data.error ||
          'เบอร์โทรศัพท์/เลขไอดี หรือรหัสผ่านไม่ถูกต้อง — หากลืมรหัสผ่าน กด "ตั้งเบอร์โทรและรหัสผ่านแอดมินใหม่" ด้านล่างได้เลย'
      ) as Error & { code?: string };
      err.code = data.code;
      throw err;
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // 2) Serverless Firestore verification (Vercel static hosting)
  const cloudSession = await loginAdminViaFirestoreAccessKeys(params);
  if (cloudSession) return cloudSession;

  throw new Error(
    'ยังไม่พบบัญชีแอดมินนี้ในระบบ — กด "ตั้งเบอร์โทรและรหัสผ่านแอดมินใหม่ (ด้วย Google เจ้าของร้าน)" ด้านล่างเพื่อบันทึกแล้วเข้าใช้งานได้ทันที'
  );
}

export async function loginAdminWithGoogle(
  idToken: string
): Promise<AdminSessionState> {
  try {
    const res = await fetch('/api/admin/login-google', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify({ idToken }),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as AdminSessionState & {
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        throw new Error(
          data.error || 'ไม่สามารถยืนยันสิทธิ์แอดมินด้วยบัญชี Google ได้'
        );
      }
      if (typeof data.token === 'string' && data.token) {
        inMemoryAdminToken = data.token;
      }
      const session: AdminSessionState = {
        authenticated: true,
        adminId: data.adminId,
        phone: data.phone,
        expiresAt: data.expiresAt,
      };
      inMemoryCloudAdminSession = session;
      return session;
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // Serverless Firebase Auth verification (Vercel static hosting)
  const user = auth.currentUser;
  if (
    !user ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    throw new Error(
      `บัญชี Google นี้ไม่มีสิทธิ์แอดมิน กรุณาเลือกบัญชีเจ้าของเว็บ (${BOOTSTRAPPED_ADMIN_EMAIL})`
    );
  }
  const session: AdminSessionState = {
    authenticated: true,
    adminId: 'OWNER-ADMIN',
    phone: BOOTSTRAPPED_ADMIN_EMAIL,
    expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
  };
  inMemoryCloudAdminSession = session;
  return session;
}

async function mirrorOwnerAdminAccessKeysToFirestore(params: {
  phone?: string;
  password: string;
  adminId: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (
    !user ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    return false;
  }
  const cleanPhone = params.phone ? normalizePhoneDigits(params.phone) : '';
  const cleanPass = normalizePasswordInput(params.password);
  const cleanId = cleanDisplayAdminId(params.adminId) || 'Admin-2005';
  if (cleanPass.length < 4 || cleanId.length < 3) {
    return false;
  }
  const keyByAdminId = await deriveAdminAccessKeyHash('id', cleanId, cleanPass);
  const keyByPhone =
    cleanPhone.length >= 8
      ? await deriveAdminAccessKeyHash('phone', cleanPhone, cleanPass)
      : null;
  const now = Date.now();
  const maskedPhone = cleanPhone.length >= 8 ? maskPhoneForStorage(cleanPhone) : 'ADMIN';
  const buildPayload = (keyHash: string) => ({
    keyHash,
    adminId: cleanId,
    phoneMasked: maskedPhone,
    approvedAtMs: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const writes = [
    setDoc(doc(db, 'adminAccessKeys', keyByAdminId), buildPayload(keyByAdminId)),
  ];
  if (keyByPhone) {
    writes.push(
      setDoc(doc(db, 'adminAccessKeys', keyByPhone), buildPayload(keyByPhone))
    );
  }
  await Promise.all(writes);
  return true;
}

export async function resetAdminCredentialsWithGoogle(params: {
  idToken: string;
  phone?: string;
  password: string;
  adminId: string;
}): Promise<AdminSessionState> {
  const cleanPhone = params.phone ? normalizePhoneDigits(params.phone) : '';
  const cleanPass = normalizePasswordInput(params.password);
  const cleanId = cleanDisplayAdminId(params.adminId) || 'Admin-2005';
  if (cleanPass.length < 4 || cleanId.length < 3) {
    throw new Error(
      'กรุณากรอกเลขไอดีแอดมิน (เช่น Admin-2005) และรหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร'
    );
  }

  let serverSession: AdminSessionState | null = null;
  try {
    const res = await fetch('/api/admin/reset-credentials', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify({
        idToken: params.idToken,
        phone: cleanPhone || undefined,
        password: cleanPass,
        adminId: cleanId,
      }),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as AdminSessionState & {
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || 'ไม่สามารถตั้งค่าข้อมูลแอดมินใหม่ได้');
      }
      if (typeof data.token === 'string' && data.token) {
        inMemoryAdminToken = data.token;
      }
      serverSession = {
        authenticated: true,
        adminId: data.adminId || cleanId,
        phone: data.phone || cleanPhone,
        expiresAt: data.expiresAt || Date.now() + ADMIN_SESSION_TTL_MS,
      };
    }
  } catch (err) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('Load failed') &&
      !err.message.includes('NetworkError')
    ) {
      throw err;
    }
  }

  // Always mirror PBKDF2-SHA256 access keys to Firestore so mobile login works across all hosts
  let cloudSaved = false;
  try {
    cloudSaved = await mirrorOwnerAdminAccessKeysToFirestore({
      phone: cleanPhone || undefined,
      password: cleanPass,
      adminId: cleanId,
    });
  } catch {
    cloudSaved = false;
  }

  if (serverSession) {
    inMemoryCloudAdminSession = serverSession;
    return serverSession;
  }

  if (cloudSaved) {
    const session: AdminSessionState = {
      authenticated: true,
      adminId: cleanId,
      phone: cleanPhone || 'ADMIN',
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    };
    inMemoryCloudAdminSession = session;
    return session;
  }

  throw new Error(
    `เฉพาะบัญชี Google เจ้าของเว็บ (${BOOTSTRAPPED_ADMIN_EMAIL}) เท่านั้นที่สามารถตั้งค่ารหัสแอดมินใหม่ได้`
  );
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/verify-password', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify({ password }),
    });
    if (!isApiEndpointUnavailable(res)) {
      const data = (await res.json().catch(() => ({}))) as {
        verified?: boolean;
        error?: string;
      };
      if (res.ok && data.verified) return true;
    }
  } catch {
    // fallback to Firestore access key verification below
  }

  if (inMemoryCloudAdminSession?.adminId) {
    const matched = await loginAdminViaFirestoreAccessKeys({
      adminId: inMemoryCloudAdminSession.adminId,
      password,
    });
    if (matched) return true;
  }
  throw new Error('รหัสผ่านแอดมินไม่ถูกต้อง');
}

export async function logoutAdminAccount(): Promise<void> {
  const headers = getAdminAuthHeaders(false);
  inMemoryAdminToken = null;
  inMemoryCloudAdminSession = null;
  await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
    headers,
  }).catch(() => {
    // ignore network errors on logout
  });
}
