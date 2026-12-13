import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.send',
];

export const firebaseApp =
  getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

// Workspace OAuth provider (Sheets + Gmail scopes for Admin Workspace integration)
const workspaceProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({
  prompt: 'consent',
});

// Lightweight Customer/Account Google Sign-In provider for cross-device Firebase Firestore sync
const customerGoogleProvider = new GoogleAuthProvider();
customerGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// Strictly cache OAuth access token in memory only (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const observeFirebaseAuth = (
  callback: (user: User | null) => void
): (() => void) => {
  return onAuthStateChanged(auth, callback);
};

function formatGoogleAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';

  if (code === 'auth/unauthorized-domain') {
    return new Error(
      `โดเมนนี้ (${host}) ยังไม่ได้เพิ่มใน Firebase Authentication → Settings → Authorized domains — กรุณาเพิ่ม "${host}" ใน Firebase Console แล้วลองใหม่`
    );
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป Google Sign-In กรุณากดอนุญาตป๊อปอัป (Allow Pop-ups) แล้วลองอีกครั้ง'
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('ยกเลิกการเข้าสู่ระบบ Google แล้ว กรุณากดลองใหม่อีกครั้ง');
  }
  if (err instanceof Error) return err;
  return new Error('ไม่สามารถเข้าสู่ระบบ Google ได้ กรุณาลองใหม่อีกครั้ง');
}

export const googleCustomerSignIn = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, customerGoogleProvider);
    return result.user;
  } catch (err) {
    throw formatGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, workspaceProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('ບໍ່ສາມາດຮັບສິດເຂົ້າເຖິງ Google Workspace ໄດ້ ກະລຸນາລອງໃໝ່ອີກຄັ້ງ');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw formatGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const logoutGoogle = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};
