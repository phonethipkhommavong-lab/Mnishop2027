import React, { useState, useEffect, useRef } from 'react';
import {
  LogIn,
  UserPlus,
  Smartphone,
  Lock,
  ArrowLeft,
  X,
  Camera,
  User,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import { AppLanguage, CustomerProfile } from '../types/shop';
import { STORE_LOGO_URL } from '../data/products';
import { normalizePhoneForAuth } from '../services/firebaseAuth';
import {
  sendSmsOtpOnServer,
  verifySmsOtpOnServer,
  confirmForgotPasswordOnServer,
} from '../services/accountSyncService';
import { showLocalDeviceNotification } from '../services/webPushService';
import { playIphoneNotificationSound } from '../utils/iphoneSound';

interface AuthGateModalProps {
  open: boolean;
  initialMode?: 'choice' | 'login' | 'register' | 'forgot';
  language?: AppLanguage;
  registeredCustomers: CustomerProfile[];
  onLoginSuccess: (customer: CustomerProfile) => void;
  onLoginWithCredentials?: (phone: string, password: string) => Promise<void>;
  onCompleteRegistration: (data: {
    fullName: string;
    phone: string;
    password: string;
    avatarUrl?: string;
  }) => void | Promise<void>;
  onGoogleCustomerSignIn?: () => Promise<void>;
  getKnownRegisteredPhoneProfile?: (phone: string) => Partial<CustomerProfile> | null;
  onForgotPasswordResetSuccess?: (profile: CustomerProfile, newPassword: string) => void;
  blockedNotice?: string | null;
  onClearBlockedNotice?: () => void;
  onClose: () => void;
}

const AUTH_COPY = {
  welcome: 'ຍິນດີຕ້ອນຮັບສູ່ Mini Shop',
  loginSubtitle: 'ໃສ່ເບີໂທ ແລະ ລະຫັດຜ່ານທີ່ສະໝັກໄວ້',
  registerSubtitle: 'ສະໝັກບັນຊີໃໝ່ດ້ວຍເບີໂທ ແລະ SMS OTP',
  forgotSubtitle: 'ຕັ້ງລະຫັດຜ່ານໃໝ່ຜ່ານລະຫັດ SMS',
  choiceHint:
    'ມີບັນຊີແລ້ວກົດເຂົ້າລະບົບໄດ້ເລີຍ ຫຼື ສະໝັກໃໝ່ດ້ວຍເບີໂທ — ຂໍ້ມູນກະຕ່າ ແລະ ອໍເດີ້ຈະຕາມໄປທຸກເຄື່ອງ.',
  loginExisting: 'ເຂົ້າສູ່ລະບົບ (ມີບັນຊີແລ້ວ)',
  registerNew: 'ສະໝັກສະມາຊິກໃໝ່',
  back: 'ກັບຄືນ',
  phoneLabel: 'ເບີໂທລະສັບ *',
  passwordLabel: 'ລະຫັດຜ່ານ *',
  passwordPlaceholder: 'ປ້ອນລະຫັດຜ່ານຂອງທ່ານ',
  loginBtn: 'ເຂົ້າສູ່ລະບົບ',
  forgotPasswordBtn: 'ລືມລະຫັດຜ່ານ?',
  noAccount: 'ຍັງບໍ່ມີບັນຊີ?',
  registerLink: 'ສະໝັກໃໝ່',
  hasAccount: 'ມີບັນຊີແລ້ວ?',
  loginLink: 'ເຂົ້າສູ່ລະບົບ',
  avatarTitle: 'ຮູບໂປຣໄຟລ໌ (ໃສ່ພາຍຫຼັງກໍໄດ້)',
  changeAvatar: 'ປ່ຽນຮູບໂປຣໄຟລ໌',
  uploadAvatar: 'ເລືອກຮູບໂປຣໄຟລ໌',
  fullNameLabel: 'ຊື່-ນາມສະກຸນ *',
  fullNamePlaceholder: 'ເຊັ່ນ ຄຳຫຼ້າ ວົງສະຫວັນ',
  regPhoneLabel: 'ເບີໂທລະສັບ (ຮັບລະຫັດ OTP) *',
  setPasswordLabel: 'ຕັ້ງລະຫັດຜ່ານ *',
  setPasswordPlaceholder: 'ຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ',
  confirmPasswordLabel: 'ຢືນຢັນລະຫັດຜ່ານອີກຄັ້ງ *',
  confirmPasswordPlaceholder: 'ພິມລະຫັດຜ່ານຄືນອີກເທື່ອ',
  finishRegisterBtn: 'ສ້າງບັນຊີສະມາຊິກ',
  errInvalidLogin:
    'ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກ ລອງກວດຄືນ ຫຼື ກົດ "ລືມລະຫັດຜ່ານ?"',
  errNameOrPhone:
    'ກະລຸນາໃສ່ຊື່ ແລະ ເບີໂທໃຫ້ຄົບ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)',
  errPhoneInvalid: 'ກະລຸນາໃສ່ເບີໂທໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)',
  errDuplicatePhone: 'ເບີໂທນີ້ສະໝັກໄວ້ແລ້ວ ກົດເຂົ້າສູ່ລະບົບໄດ້ເລີຍ',
  errPasswordShort: 'ຕັ້ງລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ',
  errPasswordMismatch: 'ລະຫັດຜ່ານທັງ 2 ຊ່ອງຍັງບໍ່ຕົງກັນ',
  errOtpRequired: 'ກົດຂໍລະຫັດ OTP ແລ້ວຢືນຢັນກ່ອນສະໝັກເດີ້',
  loadingText: 'ກຳລັງດຳເນີນການ...',
};

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  open,
  initialMode = 'choice',
  registeredCustomers,
  onLoginWithCredentials,
  onCompleteRegistration,
  getKnownRegisteredPhoneProfile,
  onForgotPasswordResetSuccess,
  blockedNotice,
  onClearBlockedNotice,
  onClose,
}) => {
  const c = AUTH_COPY;
  const [mode, setMode] = useState<'choice' | 'login' | 'register' | 'forgot'>(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Login State (Phone + Password)
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState<string | null>(null);

  // Registration State (Name + Phone + SMS OTP + Password + Confirm Password)
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAvatarUrl, setRegAvatarUrl] = useState<string>('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Registration SMS OTP State
  const [regOtpSending, setRegOtpSending] = useState(false);
  const [regOtpVerifying, setRegOtpVerifying] = useState(false);
  const [regOtpChallengeToken, setRegOtpChallengeToken] = useState('');
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regOtpVerified, setRegOtpVerified] = useState(false);
  const [regOtpVerifiedPhone, setRegOtpVerifiedPhone] = useState('');
  const [regOtpCountdown, setRegOtpCountdown] = useState(0);
  const [regOtpNotice, setRegOtpNotice] = useState<string | null>(null);
  const [regOtpPreviewCode, setRegOtpPreviewCode] = useState<string | null>(null);
  const [regOtpPreviewSms, setRegOtpPreviewSms] = useState<string | null>(null);

  // Forgot Password via SMS OTP State
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);
  const [forgotOtpSending, setForgotOtpSending] = useState(false);
  const [forgotOtpChallengeToken, setForgotOtpChallengeToken] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotOtpCountdown, setForgotOtpCountdown] = useState(0);
  const [forgotOtpNotice, setForgotOtpNotice] = useState<string | null>(null);
  const [forgotOtpPreviewCode, setForgotOtpPreviewCode] = useState<string | null>(null);
  const [forgotOtpPreviewSms, setForgotOtpPreviewSms] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const resetRegOtpState = () => {
    setRegOtpChallengeToken('');
    setRegOtpCode('');
    setRegOtpVerified(false);
    setRegOtpVerifiedPhone('');
    setRegOtpCountdown(0);
    setRegOtpNotice(null);
    setRegOtpPreviewCode(null);
    setRegOtpPreviewSms(null);
  };

  const resetForgotState = (prefillPhone = '') => {
    setForgotPhone(prefillPhone);
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotNewPassword(false);
    setShowForgotConfirmPassword(false);
    setForgotOtpChallengeToken('');
    setForgotOtpCode('');
    setForgotOtpCountdown(0);
    setForgotOtpNotice(null);
    setForgotOtpPreviewCode(null);
    setForgotOtpPreviewSms(null);
    setForgotError(null);
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setLoginPhone('');
      setLoginPassword('');
      setShowLoginPassword(false);
      setShowRegPassword(false);
      setShowRegConfirmPassword(false);
      setLoginError(null);
      setLoginSuccessNotice(null);
      setRegError(null);
      resetRegOtpState();
      resetForgotState('');
      setIsSubmitting(false);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (regOtpCountdown <= 0) return;
    const t = window.setInterval(() => {
      setRegOtpCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [regOtpCountdown]);

  useEffect(() => {
    if (forgotOtpCountdown <= 0) return;
    const t = window.setInterval(() => {
      setForgotOtpCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [forgotOtpCountdown]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const findLocalProfileForPhone = (
    rawPhone: string
  ): Partial<CustomerProfile> | null => {
    const cleanPhone = normalizePhoneForAuth(rawPhone);
    if (getKnownRegisteredPhoneProfile) {
      const found = getKnownRegisteredPhoneProfile(cleanPhone);
      if (found) return found;
    }
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const matched = registeredCustomers.find((item) => {
      const itemDigits = normalizePhoneForAuth(item.phone).replace(/\D/g, '');
      return (
        itemDigits === cleanDigits ||
        (itemDigits.length >= 8 &&
          cleanDigits.length >= 8 &&
          itemDigits.slice(-8) === cleanDigits.slice(-8))
      );
    });
    return matched || null;
  };

  // --- Item 4: Send SMS OTP for Registration ---
  const handleSendRegisterOtp = async () => {
    if (regOtpSending || regOtpCountdown > 0) return;
    setRegError(null);
    setRegOtpNotice(null);
    const cleanPhone = normalizePhoneForAuth(regPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setRegError(c.errPhoneInvalid);
      return;
    }
    setRegOtpSending(true);
    try {
      const result = await sendSmsOtpOnServer({
        phone: cleanPhone,
        purpose: 'register',
      });
      setRegOtpChallengeToken(result.challengeToken);
      setRegOtpVerified(false);
      setRegOtpVerifiedPhone('');
      setRegOtpCode('');
      setRegOtpCountdown(60);
      setRegOtpNotice(result.message);
      setRegOtpPreviewCode(result.previewOtpCode || null);
      setRegOtpPreviewSms(result.previewSmsText || null);
      if (result.previewOtpCode) {
        playIphoneNotificationSound(true);
        void showLocalDeviceNotification({
          title: '🔐 ລະຫັດ OTP ລົງທະບຽນ Mini Shop',
          body:
            result.previewSmsText ||
            `ລະຫັດຢືນຢັນ OTP ຂອງທ່ານແມ່ນ: ${result.previewOtpCode}`,
          url: '/',
          tag: `otp-register-${cleanPhone}`,
        });
      }
    } catch (err) {
      setRegError(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດສົ່ງລະຫັດ OTP ໄດ້ ກະລຸນາລອງໃໝ່'
      );
    } finally {
      setRegOtpSending(false);
    }
  };

  // --- Item 4: Verify SMS OTP for Registration ---
  const handleVerifyRegisterOtp = async (overrideCode?: string) => {
    if (regOtpVerifying) return;
    setRegError(null);
    const cleanPhone = normalizePhoneForAuth(regPhone);
    if (!regOtpChallengeToken) {
      setRegError('ກະລຸນາກົດ "ສົ່ງລະຫັດ OTP" ກ່ອນ');
      return;
    }
    const cleanCode = (overrideCode ?? regOtpCode).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setRegError('ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ');
      return;
    }
    setRegOtpVerifying(true);
    try {
      const res = await verifySmsOtpOnServer({
        phone: cleanPhone,
        code: cleanCode,
        challengeToken: regOtpChallengeToken,
        purpose: 'register',
      });
      setRegOtpVerified(true);
      setRegOtpVerifiedPhone(cleanPhone);
      setRegOtpNotice(res.message || 'ຢືນຢັນລະຫັດ OTP ສຳເລັດແລ້ວ');
    } catch (err) {
      setRegOtpVerified(false);
      setRegError(err instanceof Error ? err.message : 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ');
    } finally {
      setRegOtpVerifying(false);
    }
  };

  const handleFinishRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setRegError(null);

    const cleanPhone = normalizePhoneForAuth(regPhone);
    const digits = cleanPhone.replace(/\D/g, '');
    if (!regName.trim() || digits.length < 8) {
      setRegError(c.errNameOrPhone);
      return;
    }

    let otpOk = regOtpVerified && regOtpVerifiedPhone === cleanPhone;
    if (!otpOk && regOtpChallengeToken && regOtpCode.replace(/\D/g, '').length === 6) {
      try {
        await verifySmsOtpOnServer({
          phone: cleanPhone,
          code: regOtpCode.replace(/\D/g, ''),
          challengeToken: regOtpChallengeToken,
          purpose: 'register',
        });
        setRegOtpVerified(true);
        setRegOtpVerifiedPhone(cleanPhone);
        otpOk = true;
      } catch (err) {
        setRegError(err instanceof Error ? err.message : 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ');
        return;
      }
    }

    if (!otpOk) {
      setRegError(c.errOtpRequired);
      return;
    }

    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();
    if (cleanPass.length < 6) {
      setRegError(c.errPasswordShort);
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setRegError(c.errPasswordMismatch);
      return;
    }

    setIsSubmitting(true);
    try {
      await onCompleteRegistration({
        fullName: regName.trim(),
        phone: cleanPhone,
        password: cleanPass,
        avatarUrl: regAvatarUrl || undefined,
      });

      setRegName('');
      setRegPhone('');
      setRegAvatarUrl('');
      setRegPassword('');
      setRegConfirmPassword('');
      resetRegOtpState();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : c.errDuplicatePhone);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Item 5: Send SMS OTP for Forgot Password ---
  const handleSendForgotOtp = async () => {
    if (forgotOtpSending || forgotOtpCountdown > 0) return;
    setForgotError(null);
    setForgotOtpNotice(null);
    const cleanPhone = normalizePhoneForAuth(forgotPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setForgotError(c.errPhoneInvalid);
      return;
    }
    const localKnown = findLocalProfileForPhone(cleanPhone);
    setForgotOtpSending(true);
    try {
      const result = await sendSmsOtpOnServer({
        phone: cleanPhone,
        purpose: 'forgot_password',
        clientKnownRegistered: Boolean(localKnown),
      });
      setForgotOtpChallengeToken(result.challengeToken);
      setForgotOtpCode('');
      setForgotOtpCountdown(60);
      setForgotOtpNotice(result.message);
      setForgotOtpPreviewCode(result.previewOtpCode || null);
      setForgotOtpPreviewSms(result.previewSmsText || null);
      if (result.previewOtpCode) {
        playIphoneNotificationSound(true);
        void showLocalDeviceNotification({
          title: '🔐 ລະຫັດ OTP ປ່ຽນລະຫັດຜ່ານ Mini Shop',
          body:
            result.previewSmsText ||
            `ລະຫັດຢືນຢັນ OTP ຂອງທ່ານແມ່ນ: ${result.previewOtpCode}`,
          url: '/',
          tag: `otp-forgot-${cleanPhone}`,
        });
      }
    } catch (err) {
      setForgotError(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດສົ່ງລະຫັດ OTP ໄດ້ ກະລຸນາລອງໃໝ່'
      );
    } finally {
      setForgotOtpSending(false);
    }
  };

  // --- Item 5: Confirm Forgot Password with OTP + New Password ---
  const handleConfirmForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setForgotError(null);

    const cleanPhone = normalizePhoneForAuth(forgotPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setForgotError(c.errPhoneInvalid);
      return;
    }
    if (!forgotOtpChallengeToken) {
      setForgotError('ກະລຸນາກົດ "ສົ່ງລະຫັດ OTP" ກ່ອນ');
      return;
    }
    const cleanCode = forgotOtpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setForgotError('ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ');
      return;
    }
    const cleanNewPass = forgotNewPassword.trim();
    const cleanConfirmPass = forgotConfirmPassword.trim();
    if (cleanNewPass.length < 6) {
      setForgotError(c.errPasswordShort);
      return;
    }
    if (cleanNewPass !== cleanConfirmPass) {
      setForgotError(c.errPasswordMismatch);
      return;
    }

    const localKnown = findLocalProfileForPhone(cleanPhone);
    setIsSubmitting(true);
    try {
      const res = await confirmForgotPasswordOnServer({
        phone: cleanPhone,
        code: cleanCode,
        challengeToken: forgotOtpChallengeToken,
        newPassword: cleanNewPass,
        localFallbackProfile: localKnown,
      });
      onForgotPasswordResetSuccess?.(res.profile, cleanNewPass);
      setLoginPhone(cleanPhone);
      setLoginPassword('');
      setLoginError(null);
      setLoginSuccessNotice(
        res.message ||
          'ປ່ຽນລະຫັດຜ່ານໃໝ່ສຳເລັດແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍລະຫັດຜ່ານໃໝ່'
      );
      resetForgotState('');
      setMode('login');
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - minSide) / 2);
        const sy = Math.floor((img.height - minSide) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 600;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 600, 600);
          setRegAvatarUrl(canvas.toDataURL('image/jpeg', 0.88));
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLoginError(null);
    setLoginSuccessNotice(null);
    const cleanPhone = normalizePhoneForAuth(loginPhone);

    if (!onLoginWithCredentials) {
      setLoginError(c.errInvalidLogin);
      return;
    }
    setIsSubmitting(true);
    try {
      await onLoginWithCredentials(cleanPhone, loginPassword);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : c.errInvalidLogin);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRegOtpValidForCurrentPhone =
    regOtpVerified && regOtpVerifiedPhone === normalizePhoneForAuth(regPhone);

  const handleBackFromLogin = () => {
    setLoginError(null);
    if (initialMode === 'choice') {
      setMode('choice');
    } else {
      onClose();
    }
  };

  const handleBackFromRegister = () => {
    setRegError(null);
    if (initialMode === 'login') {
      setMode('login');
    } else if (initialMode === 'choice') {
      setMode('choice');
    } else {
      onClose();
    }
  };

  const inputBaseClass =
    'w-full py-2.5 sm:py-3 text-sm bg-white text-[#0F172A] placeholder:text-[#64748B]/75 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors ms-auth-input';

  return (
    <div
      data-customer-auth-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs p-3.5 sm:p-6 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Mini Shop Auth"
    >
      {/* Zero-cost GPU radial-gradient ambient glows (replaces heavy blur-3xl) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden"
        style={{ contain: 'strict' }}
      >
        <div
          className="ms-gate-ambient-a absolute -top-24 -left-24 w-[22rem] h-[22rem] sm:w-[28rem] sm:h-[28rem] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(125,211,252,0.28) 0%, rgba(125,211,252,0.08) 45%, rgba(125,211,252,0) 72%)',
          }}
        />
        <div
          className="ms-gate-ambient-b absolute -bottom-24 -right-24 w-[24rem] h-[24rem] sm:w-[30rem] sm:h-[30rem] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(29,122,224,0.22) 0%, rgba(37,99,235,0.07) 45%, rgba(37,99,235,0) 72%)',
          }}
        />
      </div>

      {/* Unified Responsive Auth Card: Mobile (max-w-md) -> iPad (540px) -> Desktop (560px) */}
      <div className="relative z-10 w-full max-w-md sm:max-w-lg md:max-w-[540px] lg:max-w-[560px] bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[calc(100dvh-1.75rem)] sm:max-h-[92dvh] flex flex-col my-auto ms-gate-fade-up ms-auth-card">
        {/* Card Header */}
        <div className="px-4 sm:px-6 lg:px-7 py-4 sm:py-[18px] bg-[#F0F7FF]/80 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0 ms-auth-header">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={STORE_LOGO_URL}
              alt="Mini Shop"
              referrerPolicy="no-referrer"
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain bg-transparent shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold text-[#0F172A] leading-tight truncate ms-auth-title">
                Mini Shop
              </h2>
              <p className="text-xs font-medium text-[#0369A1] mt-0.5 truncate ms-auth-subtitle">
                {mode === 'choice'
                  ? c.welcome
                  : mode === 'login'
                  ? c.loginSubtitle
                  : mode === 'forgot'
                  ? c.forgotSubtitle
                  : c.registerSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#E6F2FF] transition-colors cursor-pointer shrink-0 ms-auth-close"
            aria-label="ປິດໜ້າຕ່າງ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 lg:p-7 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y">
          {blockedNotice && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-[#FFDAD6]/75 border border-[#BA1A1A]/40 text-[#93000A] flex items-start gap-2.5 shadow-xs ms-auth-error-box"
            >
              <div className="w-8 h-8 rounded-xl bg-[#BA1A1A] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-extrabold">ບັນຊີຖືກບລັອກຊົ່ວຄາວ</p>
                <p className="text-xs font-semibold leading-relaxed">{blockedNotice}</p>
              </div>
              {onClearBlockedNotice && (
                <button
                  type="button"
                  onClick={onClearBlockedNotice}
                  aria-label="ປິດແຈ້ງເຕືອນ"
                  className="p-1 text-[#BA1A1A] hover:opacity-80 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {mode === 'choice' && (
            <div key="choice" className="space-y-4 ms-auth-panel-in">
              <p className="text-sm text-[#475569] text-center leading-relaxed ms-auth-muted">
                {c.choiceHint}
              </p>

              <div className="grid grid-cols-1 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setMode('login');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] rounded-xl shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] transition-all active:scale-[0.99] cursor-pointer ms-gate-sheen ms-auth-primary-btn"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{c.loginExisting}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegError(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-semibold text-[#0369A1] bg-[#F0F7FF] hover:bg-[#E6F2FF] border border-[#E2E8F0] rounded-xl transition-colors cursor-pointer ms-auth-secondary-btn"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{c.registerNew}</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <form
              key="login"
              onSubmit={handleLoginSubmit}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={handleBackFromLogin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] hover:text-[#1D4ED8] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{c.back}</span>
              </button>

              {loginSuccessNotice && (
                <div className="flex items-start gap-2 text-xs font-semibold text-[#065F46] bg-[#D1FAE5]/75 border border-[#10B981]/35 rounded-xl px-3.5 py-2.5 ms-auth-success-box">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>{loginSuccessNotice}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.phoneLabel}
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="020xxxxxxxx"
                    className={`${inputBaseClass} pl-10 pr-3.5 font-mono-tabular`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A] ms-auth-label">
                    {c.passwordLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      resetForgotState(loginPhone);
                      setMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#0369A1] hover:text-[#1D4ED8] hover:underline cursor-pointer ms-auth-link"
                  >
                    {c.forgotPasswordBtn}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={c.passwordPlaceholder}
                    className={`${inputBaseClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0369A1] transition-colors cursor-pointer ms-auth-eye-btn"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {loginError && loginError !== blockedNotice && (
                <div className="text-xs text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 space-y-1.5 ms-auth-error-box">
                  <p className="font-semibold leading-relaxed">{loginError}</p>
                  {!loginError.includes('ບລັອກ') && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForgotState(loginPhone);
                        setMode('forgot');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0369A1] hover:underline cursor-pointer ms-auth-link"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>ລືມລະຫັດຜ່ານ? ກົດທີ່ນີ້ເພື່ອຕັ້ງລະຫັດຜ່ານໃໝ່ຜ່ານ SMS OTP</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] rounded-xl shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] transition-all active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{isSubmitting ? c.loadingText : c.loginBtn}</span>
              </button>

              <p className="text-xs text-center text-[#475569] pt-1 ms-auth-muted">
                {c.noAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegError(null);
                  }}
                  className="text-[#0369A1] font-bold hover:underline cursor-pointer ms-auth-link"
                >
                  {c.registerLink}
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <form
              key="forgot"
              onSubmit={handleConfirmForgotPassword}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={() => {
                  setForgotError(null);
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#0369A1] hover:text-[#1D4ED8] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ກັບຄືນໜ້າເຂົ້າສູ່ລະບົບ</span>
              </button>

              <div className="p-3 sm:p-3.5 rounded-2xl bg-[#F0F7FF] border border-[#E2E8F0] flex items-start gap-2.5 ms-auth-surface-box">
                <KeyRound className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#0369A1] shrink-0 mt-0.5 ms-auth-link" />
                <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed ms-auth-muted">
                  ປ້ອນເບີໂທລະສັບທີ່ລົງທະບຽນໄວ້ ແລ້ວກົດ{' '}
                  <strong className="text-[#0F172A] font-semibold ms-auth-title">
                    ສົ່ງລະຫັດ OTP
                  </strong>{' '}
                  ເພື່ອຢືນຢັນຕົວຕົນ ແລະ ຕັ້ງລະຫັດຜ່ານໃໝ່ທັນທີ
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  ເບີໂທລະສັບທີ່ລົງທະບຽນໄວ້ *
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={forgotPhone}
                      onChange={(e) => {
                        setForgotPhone(e.target.value);
                        setForgotOtpChallengeToken('');
                        setForgotOtpCode('');
                        setForgotOtpNotice(null);
                        setForgotOtpPreviewCode(null);
                        setForgotOtpPreviewSms(null);
                        setForgotError(null);
                      }}
                      placeholder="020xxxxxxxx"
                      className={`${inputBaseClass} pl-10 pr-3 font-mono-tabular`}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={forgotOtpSending || forgotOtpCountdown > 0}
                    onClick={() => void handleSendForgotOtp()}
                    className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] disabled:from-[#CBD5E1] disabled:to-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:translate-y-0 rounded-xl shrink-0 shadow-[0_6px_16px_-6px_rgba(37,99,235,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out cursor-pointer disabled:cursor-not-allowed ms-auth-forgot-otp-btn"
                  >
                    {forgotOtpSending
                      ? 'ກຳລັງສົ່ງ...'
                      : forgotOtpCountdown > 0
                      ? `ສົ່ງໃໝ່ (${forgotOtpCountdown}ວິ)`
                      : 'ສົ່ງລະຫັດ OTP'}
                  </button>
                </div>
              </div>

              {forgotOtpNotice && (
                <div className="p-3 rounded-xl bg-[#D1FAE5]/65 border border-[#10B981]/35 text-xs text-[#065F46] space-y-2 ms-auth-success-box">
                  <p className="font-semibold flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                    <span>{forgotOtpNotice}</span>
                  </p>
                  {forgotOtpPreviewCode && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#10B981]/30 text-[11px] text-[#0F172A] space-y-1.5 ms-auth-otp-preview-card">
                      {forgotOtpPreviewSms && <p>{forgotOtpPreviewSms}</p>}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#065F46] ms-auth-subtitle">
                          ລະຫັດ OTP ຂອງທ່ານ:{' '}
                          <span className="font-mono-tabular text-sm tracking-widest bg-[#D1FAE5] text-[#065F46] px-2 py-0.5 rounded-md">
                            {forgotOtpPreviewCode}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setForgotOtpCode(forgotOtpPreviewCode)}
                          className="px-2.5 py-1 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-[11px] font-bold cursor-pointer"
                        >
                          ປ້ອນອັດຕະໂນມັດ
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  ລະຫັດ OTP 6 ຕົວເລກ *
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={forgotOtpCode}
                    onChange={(e) =>
                      setForgotOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="ປ້ອນລະຫັດ OTP 6 ຕົວເລກ"
                    className={`${inputBaseClass} pl-10 pr-3.5 font-mono-tabular tracking-widest`}
                  />
                </div>
              </div>

              {/* Password pair: stacked on Mobile, side-by-side 2-col on iPad & Desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    ຕັ້ງລະຫັດຜ່ານໃໝ່ *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showForgotNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="ຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ"
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotNewPassword((prev) => !prev)}
                      aria-label={showForgotNewPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0369A1] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showForgotNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    ຢືນຢັນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showForgotConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="ປ້ອນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ"
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotConfirmPassword((prev) => !prev)}
                      aria-label={
                        showForgotConfirmPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0369A1] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showForgotConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {forgotError && (
                <p className="text-xs font-semibold text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 ms-auth-error-box">
                  {forgotError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] rounded-xl shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out disabled:opacity-60 disabled:hover:translate-y-0 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting ? c.loadingText : 'ຢືນຢັນປ່ຽນລະຫັດຜ່ານໃໝ່'}
                </span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form
              key="register"
              onSubmit={handleFinishRegister}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={handleBackFromRegister}
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#0369A1] hover:text-[#1D4ED8] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{c.back}</span>
              </button>

              {/* Optional Square Profile Photo Upload */}
              <div className="flex items-center gap-4 p-3.5 sm:p-4 rounded-2xl bg-[#F0F7FF] border border-[#E2E8F0] ms-auth-surface-box">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleRegAvatarChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-16 h-16 aspect-square rounded-2xl overflow-hidden bg-white border-2 border-dashed border-[#1D7AE0] hover:border-[#1D4ED8] flex items-center justify-center text-[#0369A1] shrink-0 transition-colors cursor-pointer ms-auth-avatar-slot"
                >
                  {regAvatarUrl ? (
                    <img
                      src={regAvatarUrl}
                      alt="Avatar preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </button>
                <div className="min-w-0 space-y-1.5">
                  <p className="text-xs font-semibold text-[#0F172A] ms-auth-label">
                    {c.avatarTitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0369A1] bg-[#E6F2FF] hover:bg-[#D5EAFF] border border-[#CBD5E1]/70 rounded-xl transition-colors cursor-pointer ms-auth-chip-btn"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{regAvatarUrl ? c.changeAvatar : c.uploadAvatar}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.fullNameLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={c.fullNamePlaceholder}
                    className={`${inputBaseClass} pl-10 pr-3.5`}
                  />
                </div>
              </div>

              {/* Phone + SMS OTP Verification Step */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F0F7FF]/80 border border-[#E2E8F0] space-y-3 ms-auth-surface-box">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.regPhoneLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                      <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                        value={regPhone}
                        onChange={(e) => {
                          setRegPhone(e.target.value);
                          if (
                            regOtpVerified ||
                            regOtpChallengeToken ||
                            regOtpNotice
                          ) {
                            resetRegOtpState();
                          }
                        }}
                        placeholder="020xxxxxxxx"
                        className={`${inputBaseClass} pl-10 pr-3 font-mono-tabular`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={regOtpSending || regOtpCountdown > 0}
                      onClick={() => void handleSendRegisterOtp()}
                      className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] disabled:from-[#CBD5E1] disabled:to-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:translate-y-0 rounded-xl shrink-0 shadow-[0_6px_16px_-6px_rgba(37,99,235,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out cursor-pointer disabled:cursor-not-allowed ms-auth-otp-btn"
                    >
                      {regOtpSending
                        ? 'ກຳລັງສົ່ງ...'
                        : regOtpCountdown > 0
                        ? `ສົ່ງໃໝ່ (${regOtpCountdown}ວິ)`
                        : 'ສົ່ງລະຫັດ OTP'}
                    </button>
                  </div>
                </div>

                {regOtpNotice && !isRegOtpValidForCurrentPhone && (
                  <div className="p-2.5 rounded-xl bg-[#E6F2FF] border border-[#7DD3FC]/60 text-xs text-[#0C4A6E] space-y-1.5 ms-auth-surface-box">
                    <p className="font-semibold flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#0369A1] shrink-0 ms-auth-link" />
                      <span>{regOtpNotice}</span>
                    </p>
                    {regOtpPreviewCode && (
                      <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[11px] text-[#0F172A] space-y-1.5 ms-auth-otp-preview-card">
                        {regOtpPreviewSms && <p>{regOtpPreviewSms}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-[#0369A1] ms-auth-subtitle">
                            ລະຫັດ OTP ຂອງທ່ານ:{' '}
                            <span className="font-mono-tabular text-sm tracking-widest bg-[#E6F2FF] text-[#1D4ED8] px-2 py-0.5 rounded-md">
                              {regOtpPreviewCode}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setRegOtpCode(regOtpPreviewCode);
                              void handleVerifyRegisterOtp(regOtpPreviewCode);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer"
                          >
                            ປ້ອນ & ຢືນຢັນທັນທີ
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {regOtpChallengeToken && !isRegOtpValidForCurrentPhone && (
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={regOtpCode}
                        onChange={(e) =>
                          setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="ປ້ອນລະຫັດ OTP 6 ຕົວເລກ"
                        className={`${inputBaseClass} border-[#1D4ED8]/70 pl-10 pr-3 font-mono-tabular tracking-widest`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={regOtpVerifying || regOtpCode.length !== 6}
                      onClick={() => void handleVerifyRegisterOtp()}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-[#10B981] hover:bg-[#059669] disabled:bg-[#CBD5E1] disabled:text-[#475569] rounded-xl shrink-0 transition-colors cursor-pointer"
                    >
                      {regOtpVerifying ? 'ກຳລັງກວດ...' : 'ຢືນຢັນ OTP'}
                    </button>
                  </div>
                )}

                {isRegOtpValidForCurrentPhone && (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#065F46] bg-[#D1FAE5]/80 border border-[#10B981]/35 rounded-xl px-3 py-2 ms-auth-success-box">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>ຢືນຢັນເບີໂທລະສັບດ້ວຍລະຫັດ OTP ສຳເລັດແລ້ວ</span>
                  </div>
                )}
              </div>

              {/* Password pair: full-width stacked matching Stitch Desktop + Mobile/iPad */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.setPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={c.setPasswordPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0369A1] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.confirmPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showRegConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder={c.confirmPasswordPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                      aria-label={
                        showRegConfirmPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0369A1] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showRegConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {regError && regError !== blockedNotice && (
                <p className="text-xs font-semibold text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 leading-relaxed ms-auth-error-box">
                  {regError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] rounded-xl shadow-[0_8px_22px_-6px_rgba(37,99,235,0.48)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out disabled:opacity-60 disabled:hover:translate-y-0 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{isSubmitting ? c.loadingText : c.finishRegisterBtn}</span>
              </button>

              {!isRegOtpValidForCurrentPhone && (
                <p className="text-xs text-center text-[#BA1A1A] font-medium leading-relaxed ms-auth-helper-err">
                  * ກະລຸນາກົດ "ສົ່ງລະຫັດ OTP" ແລະ ຢືນຢັນລະຫັດ 6 ຕົວເລກໃຫ້ສຳເລັດກ່ອນກົດລົງທະບຽນ
                </p>
              )}

              <p className="text-xs text-center text-[#475569] ms-auth-muted">
                {c.hasAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setMode('login');
                  }}
                  className="text-[#0369A1] font-bold hover:underline cursor-pointer ms-auth-link"
                >
                  {c.loginLink}
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
