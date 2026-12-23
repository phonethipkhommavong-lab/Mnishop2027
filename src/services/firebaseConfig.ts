import type { FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';

/**
 * Firebase Web SDK Configuration for Mini Shop (minishop-real-project).
 * Used centrally by Firebase Authentication and Cloud Firestore across all devices.
 */
const env =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as Record<string, string | undefined>)
    : {};

const pickEnv = (key: string, fallback: string): string => {
  const val = (env[key] || '').trim();
  return val && !val.startsWith('MY_') ? val : fallback;
};

export const firebaseConfig = {
  apiKey: pickEnv('VITE_FIREBASE_API_KEY', 'AIzaSyAKklcacCeAJbhy8luCHt_DzqQTEAqZ_04'),
  authDomain: pickEnv('VITE_FIREBASE_AUTH_DOMAIN', 'minishop-real-project.firebaseapp.com'),
  projectId: pickEnv('VITE_FIREBASE_PROJECT_ID', 'minishop-real-project'),
  storageBucket: pickEnv('VITE_FIREBASE_STORAGE_BUCKET', 'minishop-real-project.firebasestorage.app'),
  messagingSenderId: pickEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', '960520519984'),
  appId: pickEnv('VITE_FIREBASE_APP_ID', '1:960520519984:web:3593ea6e18e97fa0bdc8f5'),
  measurementId: pickEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-0L1LFGGEB4'),
};

/**
 * Public reCAPTCHA v3 Site Key for Firebase App Check (set in .env / Vercel Environment Variables).
 * When empty, App Check stays in dormant-ready mode without disrupting live traffic.
 */
export const RECAPTCHA_V3_SITE_KEY = pickEnv('VITE_RECAPTCHA_V3_SITE_KEY', '');

const initializedAppCheckApps = new WeakSet<FirebaseApp>();

/**
 * Initializes Firebase App Check with ReCaptchaV3Provider at most once per FirebaseApp instance.
 */
export function initFirebaseAppCheck(app: FirebaseApp): AppCheck | null {
  if (typeof window === 'undefined' || !RECAPTCHA_V3_SITE_KEY) {
    return null;
  }
  if (initializedAppCheckApps.has(app)) {
    return null;
  }
  try {
    const appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(RECAPTCHA_V3_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
    initializedAppCheckApps.add(app);
    return appCheck;
  } catch (err) {
    console.warn('[AppCheck] Initialization skipped:', err);
    return null;
  }
}
