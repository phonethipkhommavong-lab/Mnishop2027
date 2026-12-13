import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import {
  AdminAuthStatus,
  AdminSessionState,
  claimInitialAdminAccount,
  fetchAdminStatus,
  loginAdminAccount,
  loginAdminWithGoogle,
  resetAdminCredentialsWithGoogle,
} from '../services/adminAuthService';
import { auth, googleCustomerSignIn } from '../services/firebaseAuth';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../services/firebaseDb';

interface AdminLoginModalProps {
  open: boolean;
  language: AppLanguage;
  onSuccess: (session: AdminSessionState) => void;
  onOpenEmailApproval?: (approvalToken: string, requestId?: string) => void;
  onClose: () => void;
}

type ModalMode = 'login' | 'reset';

async function acquireOwnerGoogleIdToken(): Promise<string> {
  const existing = auth.currentUser;
  if (
    existing &&
    existing.emailVerified &&
    existing.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    return await existing.getIdToken(true);
  }
  const user = await googleCustomerSignIn();
  return await user.getIdToken(true);
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  language,
  onSuccess,
  onClose,
}) => {
  const isLo = language === 'lo';
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);
  const [mode, setMode] = useState<ModalMode>('login');

  // Simple 2-field inputs: Admin ID + Account Password
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Loading & error state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(null);
    setMode('login');
    setAdminId('');
    setPassword('');
    setShowPassword(false);
    setError(null);
    fetchAdminStatus().then(setStatus);
  }, [open]);

  if (!open) return null;

  const ownerEmail = status?.ownerEmail || BOOTSTRAPPED_ADMIN_EMAIL;
  const isStatusLoading = status === null;
  const isFirstRunSetup = Boolean(status?.requiresSetup) && mode === 'login';
  const isBusy = isSubmitting || isGoogleLoading || isStatusLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isStatusLoading) return;

    const cleanAdminId = adminId.trim();
    const cleanPassword = password.trim();

    if (!cleanAdminId || !cleanPassword) {
      setError('กรุณากรอกเลขไอดีแอดมิน (Admin-2005) และรหัสผ่านบัญชีให้ครบถ้วน');
      return;
    }

    if (isFirstRunSetup) {
      if (cleanPassword.length < 4) {
        setError('กรุณากรอกรหัสผ่านอย่างน้อย 4 ตัวอักษร');
        return;
      }
      setIsSubmitting(true);
      try {
        const session = await claimInitialAdminAccount({
          adminId: cleanAdminId,
          password: cleanPassword,
        });
        onSuccess(session);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถตั้งค่าบัญชีแอดมินได้ กรุณาลองใหม่อีกครั้ง'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await loginAdminAccount({
        adminId: cleanAdminId,
        password: cleanPassword,
      });
      onSuccess(session);
    } catch (err) {
      const errWithCode = err as Error & { code?: string };
      if (errWithCode?.code === 'ADMIN_UNCLAIMED') {
        setStatus({
          configuredByEnv: false,
          claimed: false,
          ownerEmail,
          requiresSetup: true,
        });
        setError(null);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'เลขไอดีแอดมิน หรือรหัสผ่านบัญชีไม่ถูกต้อง'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanAdminId = adminId.trim() || 'Admin-2005';
    const cleanPassword = password.trim();

    if (cleanPassword.length < 4) {
      setError('กรุณาตั้งรหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร');
      return;
    }

    setIsSubmitting(true);
    try {
      const idToken = await acquireOwnerGoogleIdToken();
      const session = await resetAdminCredentialsWithGoogle({
        idToken,
        adminId: cleanAdminId,
        password: cleanPassword,
      });
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถตั้งรหัสแอดมินใหม่ได้ กรุณาเลือกบัญชี Google เจ้าของร้าน'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleOwnerLogin = async () => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      const idToken = await acquireOwnerGoogleIdToken();
      const session = await loginAdminWithGoogle(idToken);
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถยืนยันบัญชี Google เจ้าของร้านได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Login"
    >
      <div className="w-full max-w-md bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Top Navy Header */}
        <div className="px-6 py-5 bg-sky-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
              {mode === 'reset' ? (
                <KeyRound className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">
                {mode === 'reset'
                  ? 'ตั้งรหัสแอดมินใหม่'
                  : isLo
                    ? 'ເຂົ້າສູ່ລະບົບແອັດມິນ (Admin)'
                    : 'เข้าสู่ระบบแอดมิน (Admin)'}
              </h2>
              <p className="text-xs text-sky-300 truncate">
                {mode === 'reset'
                  ? 'ยืนยันด้วย Google เจ้าของร้านเพื่อตั้งรหัสใหม่'
                  : 'กรอกเลขไอดีแอดมิน และรหัสผ่านบัญชีแล้วกดยืนยัน'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-sky-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {isStatusLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
              <p className="text-sm font-medium">กำลังโหลด...</p>
            </div>
          ) : mode === 'reset' ? (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  เลขไอดีแอดมิน (ID) *
                </label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    autoCapitalize="none"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Admin-2005"
                    className="w-full pl-10 pr-3.5 py-3 text-sm font-mono-tabular bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  รหัสผ่านใหม่ *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="ตั้งรหัสผ่านบัญชีใหม่"
                    className="w-full pl-10 pr-10 py-3 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-sky-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 disabled:bg-slate-400 rounded-xl transition-colors shadow-xs"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังยืนยัน...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span>ยืนยันด้วย Google เจ้าของร้านและบันทึก</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-600 hover:text-sky-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าเข้าสู่ระบบแอดมิน</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  เลขไอดีแอดมิน (ID) *
                </label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Admin-2005"
                    className="w-full pl-10 pr-3.5 py-3 text-sm font-mono-tabular bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  รหัสผ่านบัญชี *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านบัญชีที่ตั้งไว้"
                    className="w-full pl-10 pr-10 py-3 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-sky-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 disabled:bg-slate-400 rounded-xl transition-colors shadow-xs"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังตรวจสอบ...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>ยืนยัน</span>
                  </>
                )}
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-200" />
                <span className="px-3 text-[11px] font-medium text-slate-400">
                  หรือเข้าด้วย Google เจ้าของร้าน
                </span>
                <div className="flex-1 border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleGoogleOwnerLogin}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 rounded-xl transition-colors shadow-2xs"
              >
                {isGoogleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                    <span>กำลังยืนยัน...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span className="truncate">Sign in with Google ({ownerEmail})</span>
                  </>
                )}
              </button>

              {!isFirstRunSetup && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setError(null);
                    setAdminId('Admin-2005');
                    setMode('reset');
                  }}
                  className="w-full py-1.5 text-xs font-semibold text-sky-700 hover:text-sky-950 transition-colors"
                >
                  ลืมรหัสผ่าน / ตั้งรหัสแอดมินใหม่
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
