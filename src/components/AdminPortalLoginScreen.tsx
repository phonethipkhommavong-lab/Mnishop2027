import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { AppThemeMode } from './SettingsView';
import {
  AdminSessionState,
  loginAdminWithCredentials,
} from '../services/adminAuthService';
import { getCustomerStorefrontUrl } from '../utils/portalMode';

interface AdminPortalLoginScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: AppThemeMode;
  onToggleThemeMode: () => void;
  onSuccess: (session: AdminSessionState) => void;
  wrongRoleSession?: AdminSessionState | null;
  onLogoutWrongRole?: () => Promise<void> | void;
}

const LANG_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'lo', label: 'ລາວ' },
  { code: 'th', label: 'ไทย' },
  { code: 'en', label: 'EN' },
  { code: 'zh', label: '中文' },
];

export const AdminPortalLoginScreen: React.FC<AdminPortalLoginScreenProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  onSuccess,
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

  const isDark = themeMode === 'dark';
  const storefrontUrl = getCustomerStorefrontUrl();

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
          footerNote:
            'เฉพาะ Super Admin / Admin · จดจำสถานะการเข้าสู่ระบบอัตโนมัติ 7 วัน',
          openStorefront: 'ไปหน้าร้านค้าลูกค้า (www.minishoplaos.net)',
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
          footerNote:
            'Super Admin & Admin only · Session remembered securely for 7 days',
          openStorefront: 'Open Customer Storefront (www.minishoplaos.net)',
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
          footerNote: '仅限 Super Admin / Admin · 安全保持登录状态 7 天',
          openStorefront: '前往客户商城 (www.minishoplaos.net)',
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
          footerNote:
            'ສະເພາະ Super Admin / Admin · ຈື່ສະຖານະການເຂົ້າລະບົບອັດຕະໂນມັດ 7 ວັນ',
          openStorefront: 'ເປີດໜ້າຮ້ານຄ້າລູກຄ້າ (www.minishoplaos.net)',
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
        .then(async ([{ signInWithEmailAndPassword }, { auth, phoneToAuthEmail }]) => {
          const synthEmail = phoneToAuthEmail(phone.trim());
          if (synthEmail && !auth.currentUser) {
            await signInWithEmailAndPassword(auth, synthEmail, password.trim()).catch(() => {});
          }
        })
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

  return (
    <div
      className={`min-h-[100dvh] w-full flex flex-col justify-between relative overflow-x-hidden transition-colors ${
        isDark
          ? 'bg-gradient-to-br from-[#061325] via-[#0A1E38] to-[#0E294B] text-slate-100'
          : 'bg-gradient-to-br from-[#EAF6FF] via-[#F4FAFF] to-[#DFF0FF] text-[#0A2540]'
      }`}
    >
      {/* Top utility bar: Language + Light/Dark switch */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-wide border ${
            isDark
              ? 'bg-sky-950/70 border-sky-500/35 text-sky-200'
              : 'bg-white/85 border-sky-200 text-sky-800 shadow-xs'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span className="truncate">{copy.badge}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-0.5 p-1 rounded-full border ${
              isDark
                ? 'bg-slate-900/75 border-slate-700/80'
                : 'bg-white/85 border-sky-200 shadow-xs'
            }`}
            aria-label="Language selector"
          >
            <Globe className="w-3.5 h-3.5 mx-1.5 text-sky-500 hidden sm:block" />
            {LANG_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onChangeLanguage(opt.code)}
                  className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-sky-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleThemeMode}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
              isDark
                ? 'bg-slate-900/80 border-slate-700 text-amber-300 hover:bg-slate-800'
                : 'bg-white/90 border-sky-200 text-sky-700 hover:bg-sky-50 shadow-xs'
            }`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div
          className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-xl ${
            isDark
              ? 'bg-[#0C203B]/92 border-sky-500/30 shadow-[0_24px_60px_-16px_rgba(2,6,23,0.75)]'
              : 'bg-white/95 border-sky-200/90 shadow-[0_24px_60px_-16px_rgba(3,105,161,0.22)]'
          }`}
        >
          {/* Header Banner with Transparent AD Mshop Admin Logo */}
          <div className="bg-gradient-to-r from-[#082F49] via-[#0C4A6E] to-[#0284C7] px-6 py-6 text-white relative">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 shrink-0 flex items-center justify-center overflow-visible">
                <img
                  src="/assets/clean/logo_admin_mshop.png?v=2027admin2"
                  alt="AD Mshop Admin"
                  className="w-16 h-16 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.35)]"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-extrabold leading-tight">
                  {copy.title}
                </h1>
                <p className="text-[11px] sm:text-xs text-sky-100/90 mt-1 leading-relaxed">
                  {copy.subtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {wrongRoleSession?.authenticated &&
              wrongRoleSession.role === 'shop_owner' && (
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isDark
                      ? 'bg-amber-950/45 border-amber-500/40 text-amber-100'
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

            <form onSubmit={handleSubmit} className="space-y-4">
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
                      : 'bg-slate-50 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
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
                      : 'bg-slate-50 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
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
                        : 'bg-slate-50 border-sky-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-sky-500'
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
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0369A1] hover:from-[#0369A1] hover:to-[#0C4A6E] disabled:from-slate-400 disabled:to-slate-400 text-white text-sm font-bold shadow-lg shadow-sky-900/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                {submitting ? copy.submitting : copy.submit}
              </button>

              <p
                className={`text-[11px] text-center leading-relaxed ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {copy.footerNote}
              </p>
            </form>
          </div>
        </div>
      </main>

      {/* Footer link back to Customer Storefront */}
      <footer className="relative z-10 pb-6 px-4 text-center">
        <a
          href={storefrontUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
            isDark
              ? 'text-sky-300/85 hover:text-sky-200'
              : 'text-sky-700 hover:text-sky-900'
          }`}
        >
          <span>{copy.openStorefront}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </footer>
    </div>
  );
};
