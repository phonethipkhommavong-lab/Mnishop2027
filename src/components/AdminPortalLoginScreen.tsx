import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Phone,
  ShieldCheck,
  Store,
  Sun,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { AppThemeMode } from './SettingsView';
import {
  AdminSessionState,
  loginAdminWithCredentials,
} from '../services/adminAuthService';
import { LOGO_ADMIN_MSHOP_URL } from '../data/brandLogos';
import { ProSignInBackdrop } from './ui/pro-sign-in-animation';

interface AdminPortalLoginScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: AppThemeMode;
  onToggleThemeMode: () => void;
  onSuccess: (session: AdminSessionState) => void;
  onOpenShopRegistration: () => void;
  wrongRoleSession?: AdminSessionState | null;
  onLogoutWrongRole?: () => Promise<void> | void;
}

const LANG_OPTIONS: Array<{
  code: AppLanguage;
  shortLabel: string;
  nativeLabel: string;
  subLabel: string;
}> = [
  { code: 'lo', shortLabel: 'ລາວ', nativeLabel: 'ພາສາລາວ', subLabel: 'Lao' },
  { code: 'th', shortLabel: 'ไทย', nativeLabel: 'ภาษาไทย', subLabel: 'Thai' },
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', subLabel: 'English' },
  { code: 'zh', shortLabel: '中文', nativeLabel: '简体中文', subLabel: 'Chinese' },
];

export const AdminPortalLoginScreen: React.FC<AdminPortalLoginScreenProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  onSuccess,
  onOpenShopRegistration,
  wrongRoleSession,
  onLogoutWrongRole,
}) => {
  const [phone, setPhone] = useState('');
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loggingOutWrongRole, setLoggingOutWrongRole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isHoveringPrimary, setIsHoveringPrimary] = useState(false);

  // Globe Language Picker Modal state (select + confirm)
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [draftLanguage, setDraftLanguage] = useState<AppLanguage>(language);

  useEffect(() => {
    setDraftLanguage(language);
  }, [language]);

  useEffect(() => {
    if (!isLangModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLangModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isLangModalOpen]);

  const isDark = themeMode === 'dark';

  const copy =
    language === 'th'
      ? {
          badge: 'ADMIN PORTAL · admin.minishoplaos.net',
          title: 'เข้าสู่ระบบหลังบ้านแอดมิน',
          subtitle:
            'สำหรับ Super Admin และแอดมินที่ได้รับอนุมัติสิทธิ์เท่านั้น · เชื่อมต่อฐานข้อมูลแบบ Real-time',
          phoneLabel: 'เบอร์โทรศัพท์แอดมิน (Phone Number) *',
          idLabel: 'รหัสแอดมิน (Admin ID) *',
          passLabel: 'รหัสผ่าน (Password) *',
          idPlaceholder: 'เช่น Admin-2005',
          submit: 'เข้าสู่ระบบแอดมิน',
          submitting: 'กำลังตรวจสอบสิทธิ์แอดมิน...',
          orLabel: 'หรือสำหรับผู้ประกอบการ',
          shopRegBtn: 'ส่งฟอร์มสมัครเปิดร้านค้า / ร้านเติมเกม',
          shopRegSub: 'สมัครเปิดร้านค้าทั่วไปหรือร้านเติมเกมใหม่ส่งตรงถึงแอดมิน',
          footerNote:
            'เฉพาะ Super Admin / Admin · จดจำสถานะการเข้าสู่ระบบอัตโนมัติ 7 วัน',
          langModalTitle: 'เลือกภาษา (Language)',
          langConfirm: 'ยืนยันภาษา',
          langCancel: 'ยกเลิก',
          wrongRoleTitle: 'บัญชีปัจจุบันเป็นสิทธิ์เจ้าของร้าน (Shop Owner)',
          wrongRoleDesc:
            'พอร์ทัล admin.minishoplaos.net สงวนไว้สำหรับ Super Admin และ Admin เท่านั้น กรุณาออกจากระบบก่อนเพื่อเข้าสู่ระบบด้วยบัญชีแอดมิน',
          wrongRoleLogout: 'ออกจากบัญชีร้านค้าเพื่อล็อกอินแอดมิน',
          wrongRoleRejected:
            'บัญชีนี้เป็นสิทธิ์เจ้าของร้าน (Shop Owner) ไม่สามารถเข้าใช้งานพอร์ทัลแอดมินได้',
        }
      : language === 'en'
      ? {
          badge: 'ADMIN PORTAL · admin.minishoplaos.net',
          title: 'Admin Control Center Sign In',
          subtitle:
            'Restricted to Super Admin and approved administrators · Real-time synced backend',
          phoneLabel: 'Admin Phone Number *',
          idLabel: 'Admin ID *',
          passLabel: 'Password *',
          idPlaceholder: 'e.g. Admin-2005',
          submit: 'Sign In to Admin Portal',
          submitting: 'Verifying admin credentials...',
          orLabel: 'or for merchants',
          shopRegBtn: 'Apply to Open Shop / Game Top-Up Store',
          shopRegSub: 'Submit your general store or game top-up application directly',
          footerNote:
            'Super Admin & Admin only · Session remembered securely for 7 days',
          langModalTitle: 'Select Language',
          langConfirm: 'Confirm Language',
          langCancel: 'Cancel',
          wrongRoleTitle: 'Currently Signed In as Shop Owner',
          wrongRoleDesc:
            'admin.minishoplaos.net is restricted to Super Admin and Admin roles. Please sign out first to sign in with an Admin account.',
          wrongRoleLogout: 'Sign Out & Switch to Admin Login',
          wrongRoleRejected:
            'Shop Owner accounts cannot access the Admin Portal.',
        }
      : language === 'zh'
      ? {
          badge: 'ADMIN PORTAL · admin.minishoplaos.net',
          title: '管理员后台登录',
          subtitle: '仅限超级管理员及已授权管理员访问 · 实时同步系统数据',
          phoneLabel: '管理员手机号 (Phone Number) *',
          idLabel: '管理员 ID (Admin ID) *',
          passLabel: '登录密码 (Password) *',
          idPlaceholder: '例如 Admin-2005',
          submit: '登录管理员后台',
          submitting: '正在验证管理员权限...',
          orLabel: '或商家入驻申请',
          shopRegBtn: '提交开店 / 游戏充值店申请表',
          shopRegSub: '提交普通店铺或游戏充值店入驻申请直达管理员审核',
          footerNote: '仅限 Super Admin / Admin · 安全保持登录状态 7 天',
          langModalTitle: '选择语言 (Language)',
          langConfirm: '确认语言',
          langCancel: '取消',
          wrongRoleTitle: '当前已登录为商家账号 (Shop Owner)',
          wrongRoleDesc:
            'admin.minishoplaos.net 仅限管理员登录，请先退出当前商家账号再使用管理员账号登录。',
          wrongRoleLogout: '退出商家账号并切换管理员登录',
          wrongRoleRejected: '商家账号无权访问管理员专用后台。',
        }
      : {
          badge: 'ADMIN PORTAL · admin.minishoplaos.net',
          title: 'ເຂົ້າສູ່ລະບົບຫຼັງບ້ານແອັດມິນ',
          subtitle:
            'ສຳລັບແອັດມິນຫຼັກ (Super Admin) ແລະ ແອັດມິນທີ່ໄດ້ຮັບອະນຸມັດສິດເທົ່ານັ້ນ · ເຊື່ອມຕໍ່ແບບ Real-time',
          phoneLabel: 'ເບີໂທລະສັບແອັດມິນ (Phone Number) *',
          idLabel: 'ລະຫັດແອັດມິນ (Admin ID) *',
          passLabel: 'ລະຫັດຜ່ານ (Password) *',
          idPlaceholder: 'ເຊັ່ນ Admin-2005',
          submit: 'ເຂົ້າສູ່ລະບົບແອັດມິນ',
          submitting: 'ກຳລັງກວດສອບສິດແອັດມິນ...',
          orLabel: 'ຫຼື ສຳລັບຜູ້ສະໝັກເປີດຮ້ານ',
          shopRegBtn: 'ສົ່ງຟອມສະໝັກເປີດຮ້ານຄ້າ / ຮ້ານເຕີມເກມ',
          shopRegSub: 'ສະໝັກເປີດຮ້ານຄ້າທົ່ວໄປ ຫຼື ຮ້ານເຕີມເກມສົ່ງຕົງເຖິງແອັດມິນ',
          footerNote:
            'ສະເພາະ Super Admin / Admin · ຈື່ສະຖານະການເຂົ້າລະບົບອັດຕະໂນມັດ 7 ວັນ',
          langModalTitle: 'ເລືອກພາສາ (Language)',
          langConfirm: 'ຢືນຢັນພາສາ',
          langCancel: 'ຍົກເລີກ',
          wrongRoleTitle: 'ບັນຊີປັດຈຸບັນເປັນສິດເຈົ້າຂອງຮ້ານ (Shop Owner)',
          wrongRoleDesc:
            'ພໍທັລ admin.minishoplaos.net ສະຫງວນໄວ້ສຳລັບ Super Admin ແລະ Admin ເທົ່ານັ້ນ ກະລຸນາອອກຈາກລະບົບກ່ອນເພື່ອເຂົ້າສູ່ລະບົບແອັດມິນ',
          wrongRoleLogout: 'ອອກຈາກບັນຊີຮ້ານຄ້າເພື່ອເຂົ້າລະບົບແອັດມິນ',
          wrongRoleRejected:
            'ບັນຊີເຈົ້າຂອງຮ້ານບໍ່ສາມາດເຂົ້າໃຊ້ງານພໍທັລແອັດມິນໄດ້',
        };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginAdminWithCredentials({
        phone: phone.trim(),
        adminId: adminId.trim(),
        password: password.trim(),
        loginMode: 'admin',
      });
      if (session.role === 'shop_owner') {
        setError(copy.wrongRoleRejected);
        return;
      }
      // Silently connect Firebase Auth in background so Firestore onSnapshot listeners
      // (orders, QR payments, KYC, riders) stream live in <300ms without manual refresh
      void Promise.all([
        import('firebase/auth'),
        import('../services/firebaseAuth'),
      ])
        .then(
          async ([
            { signInWithEmailAndPassword },
            { auth, phoneToAuthEmail },
          ]) => {
            const synthEmail = phoneToAuthEmail(phone.trim());
            if (synthEmail && !auth.currentUser) {
              await signInWithEmailAndPassword(
                auth,
                synthEmail,
                password.trim()
              ).catch(() => {});
            }
          }
        )
        .catch(() => {});
      setPhone('');
      setAdminId('');
      setPassword('');
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ID ແລະ ລະຫັດຜ່ານໃຫ້ຖືກຕ້ອງ'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutWrongRole = async () => {
    if (!onLogoutWrongRole) return;
    setLoggingOutWrongRole(true);
    try {
      await onLogoutWrongRole();
    } finally {
      setLoggingOutWrongRole(false);
    }
  };

  const handleOpenLangModal = () => {
    setDraftLanguage(language);
    setIsLangModalOpen(true);
  };

  const handleConfirmLanguage = () => {
    onChangeLanguage(draftLanguage);
    setIsLangModalOpen(false);
  };

  return (
    <ProSignInBackdrop isDark={isDark} isHoveringPrimary={isHoveringPrimary}>
      {/* Top utility bar: Compact Portal Badge on Left + Globe Icon & Theme Toggle on Right */}
      <header className="relative z-20 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-3.5 sm:pt-5 flex items-center justify-between gap-2.5 flex-nowrap">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-wide border backdrop-blur-md min-w-0 ${
            isDark
              ? 'bg-[#0B1F3A]/80 border-sky-400/30 text-sky-200'
              : 'bg-white/82 border-sky-200/90 text-sky-800 shadow-xs'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span className="truncate">{copy.badge}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Compact Globe Icon Button (opens viewport-safe language selector with Confirm) */}
          <button
            type="button"
            onClick={handleOpenLangModal}
            aria-label={copy.langModalTitle}
            title={copy.langModalTitle}
            aria-haspopup="dialog"
            aria-expanded={isLangModalOpen}
            className={`w-10 h-10 rounded-full flex items-center justify-center border backdrop-blur-md transition-all active:scale-[0.94] cursor-pointer ${
              isLangModalOpen
                ? 'bg-sky-600 border-sky-500 text-white shadow-md shadow-sky-600/30'
                : isDark
                ? 'bg-[#0B1F3A]/85 border-sky-400/30 text-sky-200 hover:bg-slate-800'
                : 'bg-white/90 border-sky-200 text-sky-700 hover:bg-sky-50 shadow-xs'
            }`}
          >
            <Globe className="w-4.5 h-4.5" />
          </button>

          {/* Light / Dark Theme Toggle */}
          <button
            type="button"
            onClick={onToggleThemeMode}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            className={`w-10 h-10 rounded-full flex items-center justify-center border backdrop-blur-md transition-all active:scale-[0.94] cursor-pointer ${
              isDark
                ? 'bg-[#0B1F3A]/85 border-sky-400/30 text-amber-300 hover:bg-slate-800'
                : 'bg-white/90 border-sky-200 text-sky-700 hover:bg-sky-50 shadow-xs'
            }`}
          >
            {isDark ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </button>
        </div>
      </header>

      {/* Main Responsive Centered Sign-In Card (Portrait, Landscape & Desktop friendly) */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-3.5 sm:px-6 py-5 sm:py-8">
        <div
          className={`admin-pro-rise w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-xl ${
            isDark
              ? 'bg-[#0A1D36]/90 border-sky-400/30 shadow-[0_24px_64px_-16px_rgba(2,6,23,0.85)]'
              : 'bg-white/92 border-sky-200/90 shadow-[0_24px_64px_-16px_rgba(3,105,161,0.24)]'
          }`}
        >
          {/* Header Banner with New Transparent AD Mshop Gear Logo */}
          <div className="bg-gradient-to-r from-[#082F49] via-[#0C4A6E] to-[#0284C7] px-5 sm:px-6 py-5 sm:py-6 text-white relative">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="w-15 h-15 sm:w-16 sm:h-16 shrink-0 flex items-center justify-center overflow-visible">
                <img
                  src={LOGO_ADMIN_MSHOP_URL}
                  alt="AD Mshop Admin"
                  className="w-15 h-15 sm:w-16 sm:h-16 object-contain drop-shadow-[0_0_12px_rgba(186,230,253,0.6)]"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-xl font-extrabold leading-tight">
                  {copy.title}
                </h1>
                <p className="text-[11px] sm:text-xs text-sky-100/90 mt-1 leading-relaxed">
                  {copy.subtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {wrongRoleSession?.authenticated &&
              wrongRoleSession.role === 'shop_owner' && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-3 ${
                    isDark
                      ? 'bg-amber-950/50 border-amber-500/40 text-amber-100'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold">{copy.wrongRoleTitle}</p>
                      <p className="opacity-90 leading-relaxed">
                        {copy.wrongRoleDesc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLogoutWrongRole()}
                    disabled={loggingOutWrongRole}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{copy.wrongRoleLogout}</span>
                  </button>
                </div>
              )}

            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-portal-phone"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-sky-100' : 'text-slate-700'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5 text-sky-500" />
                  <span>{copy.phoneLabel}</span>
                </label>
                <input
                  id="admin-portal-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="020xxxxxxxx"
                  className={`w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-sky-400'
                      : 'bg-slate-50/90 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-portal-id"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-sky-100' : 'text-slate-700'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 text-sky-500" />
                  <span>{copy.idLabel}</span>
                </label>
                <input
                  id="admin-portal-id"
                  type="text"
                  required
                  autoComplete="username"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder={copy.idPlaceholder}
                  className={`w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-sky-400'
                      : 'bg-slate-50/90 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-portal-password"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-sky-100' : 'text-slate-700'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-sky-500" />
                  <span>{copy.passLabel}</span>
                </label>
                <div className="relative">
                  <input
                    id="admin-portal-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full pl-3.5 pr-10 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                      isDark
                        ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-sky-400'
                        : 'bg-slate-50/90 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                    isDark
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  !phone.trim() ||
                  !adminId.trim() ||
                  !password.trim()
                }
                onPointerEnter={() => setIsHoveringPrimary(true)}
                onPointerLeave={() => setIsHoveringPrimary(false)}
                className="admin-pro-primary-btn w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0284C7] via-[#0369A1] to-[#0C4A6E] hover:brightness-110 disabled:from-slate-400 disabled:via-slate-400 disabled:to-slate-400 text-white text-sm font-bold shadow-lg shadow-sky-900/25 transition-all active:scale-[0.99] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{submitting ? copy.submitting : copy.submit}</span>
                {!submitting && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 pt-1">
              <div
                className={`h-px flex-1 ${
                  isDark ? 'bg-sky-500/20' : 'bg-sky-200/80'
                }`}
              />
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  isDark ? 'text-sky-200/75' : 'text-slate-500'
                }`}
              >
                {copy.orLabel}
              </span>
              <div
                className={`h-px flex-1 ${
                  isDark ? 'bg-sky-500/20' : 'bg-sky-200/80'
                }`}
              />
            </div>

            {/* Shop / Game Top-Up Registration Form CTA Button (Moved from Customer Mode) */}
            <button
              type="button"
              onClick={onOpenShopRegistration}
              className={`w-full p-3.5 rounded-2xl border text-left transition-all active:scale-[0.99] flex items-center justify-between gap-3 cursor-pointer ${
                isDark
                  ? 'bg-gradient-to-r from-sky-950/75 via-[#0E2A4A]/85 to-indigo-950/75 border-sky-400/35 hover:border-sky-300/60 text-white shadow-md'
                  : 'bg-gradient-to-r from-sky-50 via-cyan-50/90 to-indigo-50/80 border-sky-300/90 hover:border-sky-500 hover:shadow-md text-[#0A2540]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-sky-500/20 border border-sky-400/35 text-sky-300'
                      : 'bg-sky-600 text-white shadow-xs'
                  }`}
                >
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold leading-snug">
                    {copy.shopRegBtn}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 leading-snug ${
                      isDark ? 'text-sky-200/80' : 'text-slate-600'
                    }`}
                  >
                    {copy.shopRegSub}
                  </p>
                </div>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 ${
                  isDark ? 'text-sky-300' : 'text-sky-600'
                }`}
              />
            </button>

            <p
              className={`text-[11px] text-center leading-relaxed ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {copy.footerNote}
            </p>
          </div>
        </div>
      </main>

      {/* Responsive Centered Language Selector Modal (Mobile Portrait, Mobile Landscape & Desktop safe) */}
      {isLangModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-lang-title"
          onClick={() => setIsLangModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xs sm:max-w-sm rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] ${
              isDark
                ? 'bg-[#0C213D] border-sky-400/35 text-slate-100'
                : 'bg-white border-sky-200 text-[#0A2540]'
            }`}
          >
            {/* Modal Header */}
            <div
              className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
                isDark ? 'border-slate-700/80' : 'border-sky-100'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                </span>
                <h2
                  id="admin-login-lang-title"
                  className="text-sm font-extrabold truncate"
                >
                  {copy.langModalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsLangModalOpen(false)}
                aria-label="Close"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Language List (safe even on short mobile landscape screens) */}
            <div className="p-3.5 overflow-y-auto overscroll-contain space-y-2">
              <div className="grid grid-cols-1 landscape:grid-cols-2 sm:grid-cols-1 gap-2">
                {LANG_OPTIONS.map((opt) => {
                  const selected = draftLanguage === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDraftLanguage(opt.code)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                        selected
                          ? isDark
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-sky-600 bg-sky-50 text-sky-950'
                          : isDark
                          ? 'border-slate-700/80 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-sky-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold leading-tight truncate">
                          {opt.nativeLabel}
                        </p>
                        <p
                          className={`text-[11px] ${
                            selected
                              ? isDark
                                ? 'text-sky-200'
                                : 'text-sky-700'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {opt.subLabel}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : isDark
                            ? 'border-slate-600'
                            : 'border-slate-300'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confirm / Cancel Action Footer */}
            <div
              className={`px-4 py-3 border-t flex items-center gap-2 shrink-0 ${
                isDark ? 'border-slate-700/80' : 'border-sky-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setIsLangModalOpen(false)}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {copy.langCancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmLanguage}
                className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                {copy.langConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </ProSignInBackdrop>
  );
};
