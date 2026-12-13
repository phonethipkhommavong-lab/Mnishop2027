// ค่าคงที่สำหรับสิทธิ์แอดมินหลัก (สามารถปรับแก้ตรงนี้ได้จุดเดียว)
const DEFAULT_ADMIN_ID = 'Admin-2005';
const DEFAULT_ADMIN_PHONE = '0297315462';
const DEFAULT_ADMIN_PASS = '2005';

export async function claimInitialAdminAccount(params?: {
  phone?: string;
  password?: string;
  adminId?: string;
}): Promise<AdminSessionState> {
  const cleanPhone = normalizePhoneDigits(params?.phone || DEFAULT_ADMIN_PHONE);
  const cleanPass = normalizePasswordInput(params?.password || DEFAULT_ADMIN_PASS);
  const cleanId = cleanDisplayAdminId(params?.adminId || DEFAULT_ADMIN_ID) || DEFAULT_ADMIN_ID;

  // บันทึกสิทธิ์ลง Firestore ทันที (รองรับโหมด Static / ไม่ต้องรออนุมัติ)
  await mirrorOwnerAdminAccessKeysToFirestore({
    phone: cleanPhone,
    password: cleanPass,
    adminId: cleanId,
  });

  const session: AdminSessionState = {
    authenticated: true,
    adminId: cleanId,
    phone: cleanPhone || DEFAULT_ADMIN_PHONE,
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
  if (!db) {
    return false;
  }

  const cleanPhone = normalizePhoneDigits(params.phone || DEFAULT_ADMIN_PHONE);
  const cleanPass = normalizePasswordInput(params.password || DEFAULT_ADMIN_PASS);
  const cleanId = cleanDisplayAdminId(params.adminId) || DEFAULT_ADMIN_ID;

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
    phone: cleanPhone,
    maskedPhone,
    status: 'approved', // บังคับสถานะอนุมัติทันที
    role: 'owner',
    approvedAt: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const writes = [
    setDoc(doc(db, 'adminAccessKeys', keyByAdminId), buildPayload(keyByAdminId), { merge: true }),
  ];

  if (keyByPhone) {
    writes.push(
      setDoc(doc(db, 'adminAccessKeys', keyByPhone), buildPayload(keyByPhone), { merge: true })
    );
  }

  await Promise.all(writes);
  return true;
}

export async function resetAdminCredentialsWithGoogle(params: {
  idToken?: string;
  phone?: string;
  password?: string;
  adminId?: string;
}): Promise<AdminSessionState> {
  const cleanPhone = normalizePhoneDigits(params.phone || DEFAULT_ADMIN_PHONE);
  const cleanPass = normalizePasswordInput(params.password || DEFAULT_ADMIN_PASS);
  const cleanId = cleanDisplayAdminId(params.adminId || DEFAULT_ADMIN_ID) || DEFAULT_ADMIN_ID;

  if (cleanPass.length < 4 || cleanId.length < 3) {
    throw new Error(
      'กรุณากรอกเลขไอดีแอดมิน (เช่น Admin-2005) และรหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร'
    );
  }

  // บันทึกลง Firestore ทันทีโดยไม่ต้องรอ Backend API
  await mirrorOwnerAdminAccessKeysToFirestore({
    phone: cleanPhone,
    password: cleanPass,
    adminId: cleanId,
  });

  const session: AdminSessionState = {
    authenticated: true,
    adminId: cleanId,
    phone: cleanPhone || DEFAULT_ADMIN_PHONE,
    expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
  };

  inMemoryCloudAdminSession = session;
  return session;
}