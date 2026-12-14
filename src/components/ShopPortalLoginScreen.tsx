import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Gamepad2,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Phone,
  ShieldCheck,
  Store,
  Sun,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { AppThemeMode } from './SettingsView';
import {
  AdminSessionState,
  loginAdminWithCredentials,
} from '../services/adminAuthService';
import {
  getAdminPortalUrl,
  getCustomerStorefrontUrl,
} from '../utils/portalMode';

interface ShopPortalLoginScreenProps {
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

export const ShopPortalLoginScreen: React.FC<ShopPortalLoginScreenProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  onSuccess,
  wrongRoleSession,
  onLogoutWrongRole,
}) => {
  const [phone, setPhone] = useState('');
  const [shopOwnerId, setShopOwnerId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loggingOutWrongRole, setLoggingOutWrongRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDark = themeMode === 'dark';
  const storefrontUrl = getCustomerStorefrontUrl();
  const adminPortalUrl = getAdminPortalUrl();

  const copy =
    language === 'th'
      ? {
          badge: 'MERCHANT PORTAL · shop.minishoplaos.net',
          title: 'เข้าสู่ระบบหลังบ้านร้านค้า',
          subtitle:
            'สำหรับเจ้าของร้านค้าทั่วไปและร้านเติมเกมที่ได้รับอนุมัติ · จัดการสินค้า ออเดอร์ การจัดส่ง และรายรับ-รายจ่ายร้านแบบ Real-time',
          generalChip: 'ร้านค้าทั่วไป (SHOP-*)',
          gameChip: 'ร้านเติมเกม (GAMESHOP-*)',
          phoneLabel: 'เบอร์โทรศัพท์เจ้าของร้าน (Phone Number) *',
          idLabel: 'รหัสประจำตัวเจ้าของร้าน (Shop Owner ID) *',
          passLabel: 'รหัสผ่าน (Password) *',
          idPlaceholder: 'เช่น SHOP-1024 หรือ GAMESHOP-1024',
          submit: 'เข้าสู่ระบบจัดการร้านค้า',
          submitting: 'กำลังตรวจสอบสิทธิ์ร้านค้า...',
          footerNote:
            'เฉพาะเจ้าของร้านค้าที่ผ่านการอนุมัติจากแอดมิน · จดจำสถานะการเข้าสู่ระบบอัตโนมัติ 7 วัน',
          openStorefront: 'ไปหน้าร้านค้าลูกค้า (www.minishoplaos.net)',
          wrongRoleTitle: 'บัญชีปัจจุบันเป็นสิทธิ์แอดมิน (Admin / Super Admin)',
          wrongRoleDesc:
            'พอร์ทัล shop.minishoplaos.net สงวนไว้สำหรับเจ้าของร้านค้า (Shop Owner) เท่านั้น กรุณาออกจากระบบก่อนเพื่อเข้าสู่ระบบด้วยบัญชีร้านค้า หรือไปยังพอร์ทัลแอดมิน',
          wrongRoleLogout: 'ออกจากบัญชีแอดมินเพื่อล็อกอินร้านค้า',
          wrongRoleGoAdmin: 'เปิดพอร์ทัลแอดมิน (admin.minishoplaos.net)',
          wrongRoleRejected:
            'บัญชีนี้ไม่ใช่สิทธิ์เจ้าของร้านค้า (Shop Owner) กรุณาเข้าสู่ระบบที่ admin.minishoplaos.net',
        }
      : language === 'en'
      ? {
          badge: 'MERCHANT PORTAL · shop.minishoplaos.net',
          title: 'Merchant & Shop Owner Sign In',
          subtitle:
            'For approved general & game top-up store owners · Manage products, orders, shipping proof, and store finances in real time',
          generalChip: 'General Store (SHOP-*)',
          gameChip: 'Game Top-Up (GAMESHOP-*)',
          phoneLabel: 'Shop Owner Phone Number *',
          idLabel: 'Shop Owner ID *',
          passLabel: 'Password *',
          idPlaceholder: 'e.g. SHOP-1024 or GAMESHOP-1024',
          submit: 'Sign In to Shop Portal',
          submitting: 'Verifying shop owner credentials...',
          footerNote:
            'Approved Shop Owners only · Session remembered securely for 7 days',
          openStorefront: 'Open Customer Storefront (www.minishoplaos.net)',
          wrongRoleTitle: 'Currently Signed In as Administrator',
          wrongRoleDesc:
            'shop.minishoplaos.net is reserved for Shop Owner accounts. Sign out first to log in as a merchant, or switch to the Admin Portal.',
          wrongRoleLogout: 'Sign Out & Switch to Shop Owner Login',
          wrongRoleGoAdmin: 'Open Admin Portal (admin.minishoplaos.net)',
          wrongRoleRejected:
            'Admin accounts cannot sign in here. Please use admin.minishoplaos.net.',
        }
      : language === 'zh'
      ? {
          badge: 'MERCHANT PORTAL · shop.minishoplaos.net',
          title: '商家后台登录',
          subtitle:
            '仅供已审核通过的普通店铺与游戏充值店商家使用 · 实时管理商品、订单、配送与店铺财务',
          generalChip: '普通店铺 (SHOP-*)',
          gameChip: '游戏充值店 (GAMESHOP-*)',
          phoneLabel: '店主手机号 (Phone Number) *',
          idLabel: '商家 ID (Shop Owner ID) *',
          passLabel: '登录密码 (Password) *',
          idPlaceholder: '例如 SHOP-1024 或 GAMESHOP-1024',
          submit: '登录商家后台',
          submitting: '正在验证商家权限...',
          footerNote: '仅限已审核通过的商家账号 · 安全保持登录状态 7 天',
          openStorefront: '前往客户商城 (www.minishoplaos.net)',
          wrongRoleTitle: '当前已登录为管理员账号 (Admin)',
          wrongRoleDesc:
            'shop.minishoplaos.net 仅限商家登录，请先退出管理员账号再使用商家账号登录，或前往管理员后台。',
          wrongRoleLogout: '退出管理员账号并切换商家登录',
          wrongRoleGoAdmin: '前往管理员后台 (admin.minishoplaos.net)',
          wrongRoleRejected:
            '管理员账号无法登录商家后台，请前往 admin.minishoplaos.net 登录。',
        }
      : {
          badge: 'MERCHANT PORTAL · shop.minishoplaos.net',
          title: 'ເຂົ້າສູ່ລະບົບຫຼັງບ້ານຮ້ານຄ້າ',
          subtitle:
            'ສຳລັບເຈົ້າຂອງຮ້ານຄ້າທົ່ວໄປ ແລະ ຮ້ານເຕີມເກມທີ່ໄດ້ຮັບອະນຸມັດ · ຈັດການສິນຄ້າ, ອໍເດີ້, ການຈັດສົ່ງ ແລະ ລາຍຮັບ-ລາຍຈ່າຍຮ້ານແບບ Real-time',
          generalChip: 'ຮ້ານຄ້າທົ່ວໄປ (SHOP-*)',
          gameChip: 'ຮ້ານເຕີມເກມ (GAMESHOP-*)',
          phoneLabel: 'ເບີໂທລະສັບເຈົ້າຂອງຮ້ານ (Phone Number) *',
          idLabel: 'ລະຫັດປະຈຳຕົວເຈົ້າຂອງຮ້ານ (Shop Owner ID) *',
          passLabel: 'ລະຫັດຜ່ານ (Password) *',
          idPlaceholder: 'ເຊັ່ນ SHOP-1024 ຫຼື GAMESHOP-1024',
          submit: 'ເຂົ້າສູ່ລະບົບຈັດການຮ້ານຄ້າ',
          submitting: 'ກຳລັງກວດສອບສິດຮ້ານຄ້າ...',
          footerNote:
            'ສະເພາະເຈົ້າຂອງຮ້ານທີ່ຜ່ານການອະນຸມັດຈາກແອັດມິນ · ຈື່ສະຖານະການເຂົ້າລະບົບອັດຕະໂນມັດ 7 ວັນ',
          openStorefront: 'ເປີດໜ້າຮ້ານຄ້າລູກຄ້າ (www.minishoplaos.net)',
          wrongRoleTitle: 'ບັນຊີປັດຈຸບັນເປັນສິດແອັດມິນ (Admin / Super Admin)',
          wrongRoleDesc:
            'ພໍທັລ shop.minishoplaos.net ສະຫງວນໄວ້ສຳລັບເຈົ້າຂອງຮ້ານຄ້າ (Shop Owner) ເທົ່ານັ້ນ ກະລຸນາອອກຈາກລະບົບກ່ອນເພື່ອເຂົ້າສູ່ລະບົບຮ້ານຄ້າ ຫຼື ໄປທີ່ພໍທັລແອັດມິນ',
          wrongRoleLogout: 'ອອກຈາກບັນຊີແອັດມິນເພື່ອເຂົ້າລະບົບຮ້ານຄ້າ',
          wrongRoleGoAdmin: 'ເປີດພໍທັລແອັດມິນ (admin.minishoplaos.net)',
          wrongRoleRejected:
            'ບັນຊີນີ້ບໍ່ແມ່ນສິດເຈົ້າຂອງຮ້ານຄ້າ ກະລຸນາເຂົ້າສູ່ລະບົບທີ່ admin.minishoplaos.net',
        };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginAdminWithCredentials({
        phone: phone.trim(),
        adminId: shopOwnerId.trim(),
        password: password.trim(),
        loginMode: 'shop_owner',
      });
      if (session.role !== 'shop_owner' || !session.storeId) {
        setError(copy.wrongRoleRejected);
        return;
      }
      // Silently connect Firebase Auth in background so Firestore stores & products stream live on shop.minishoplaos.net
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
      setShopOwnerId('');
      setPassword('');
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ລະຫັດຮ້ານຄ້າ ແລະ ລະຫັດຜ່ານໃຫ້ຖືກຕ້ອງ'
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
          ? 'bg-gradient-to-br from-[#1C0F07] via-[#28150A] to-[#3B1D0B] text-amber-50'
          : 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/75 to-[#FFEDD5] text-[#451A03]'
      }`}
    >
      {/* Top utility bar: Merchant Portal badge + Language + Light/Dark switch */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-wide border ${
            isDark
              ? 'bg-amber-950/75 border-amber-500/40 text-amber-200'
              : 'bg-white/90 border-amber-200 text-amber-900 shadow-xs'
          }`}
        >
          <Store className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="truncate">{copy.badge}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-0.5 p-1 rounded-full border ${
              isDark
                ? 'bg-stone-900/80 border-amber-500/30'
                : 'bg-white/90 border-amber-200 shadow-xs'
            }`}
            aria-label="Language selector"
          >
            <Globe className="w-3.5 h-3.5 mx-1.5 text-amber-500 hidden sm:block" />
            {LANG_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onChangeLanguage(opt.code)}
                  className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-600 text-white shadow-xs'
                      : isDark
                      ? 'text-amber-100/80 hover:text-white'
                      : 'text-amber-900/75 hover:text-amber-950'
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
                ? 'bg-stone-900/85 border-amber-500/35 text-amber-300 hover:bg-stone-800'
                : 'bg-white/90 border-amber-200 text-amber-700 hover:bg-amber-50 shadow-xs'
            }`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Merchant Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div
          className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-xl ${
            isDark
              ? 'bg-[#21130A]/94 border-amber-500/30 shadow-[0_24px_60px_-16px_rgba(12,6,2,0.8)]'
              : 'bg-white/96 border-amber-200/95 shadow-[0_24px_60px_-16px_rgba(180,83,9,0.22)]'
          }`}
        >
          {/* Header Banner with Uncropped Transparent 2027 Logo + Transparent Merchant Emblem */}
          <div className="bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#D97706] px-6 py-6 text-white relative">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-16 h-16 shrink-0 flex items-center justify-center overflow-visible">
                  <img
                    src="/assets/clean/minishop_logo_2027.png?v=2027b"
                    alt="Mini Shop 2027"
                    className="w-16 h-16 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-lg sm:text-xl font-extrabold leading-tight">
                    {copy.title}
                  </h1>
                  <p className="text-[11px] sm:text-xs text-amber-50/90 mt-1 leading-relaxed">
                    {copy.subtitle}
                  </p>
                </div>
              </div>
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center p-1.5">
                <img
                  src="/assets/clean/logo_shop_portal.png?v=2027shop1"
                  alt="Merchant Portal Emblem"
                  className="w-full h-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
                />
              </div>
            </div>

            {/* Store Types Supported Strip */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold text-amber-50">
                <Store className="w-3 h-3" />
                <span>{copy.generalChip}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold text-amber-50">
                <Gamepad2 className="w-3 h-3" />
                <span>{copy.gameChip}</span>
              </span>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {wrongRoleSession?.authenticated &&
              wrongRoleSession.role !== 'shop_owner' && (
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isDark
                      ? 'bg-sky-950/50 border-sky-500/40 text-sky-100'
                      : 'bg-sky-50 border-sky-200 text-sky-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold">{copy.wrongRoleTitle}</p>
                      <p className="opacity-90 leading-relaxed">
                        {copy.wrongRoleDesc}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLogoutWrongRole()}
                      disabled={loggingOutWrongRole}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{copy.wrongRoleLogout}</span>
                    </button>
                    <a
                      href={adminPortalUrl}
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold transition-colors ${
                        isDark
                          ? 'border-sky-500/40 bg-sky-900/40 text-sky-200 hover:bg-sky-900/70'
                          : 'border-sky-300 bg-white text-sky-800 hover:bg-sky-50'
                      }`}
                    >
                      <span>{copy.wrongRoleGoAdmin}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="shop-portal-phone"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-amber-100' : 'text-stone-700'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5 text-amber-500" />
                  <span>{copy.phoneLabel}</span>
                </label>
                <input
                  id="shop-portal-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="020xxxxxxxx"
                  className={`w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-stone-900/85 border-amber-500/30 text-white placeholder:text-stone-500 focus:border-amber-400'
                      : 'bg-amber-50/45 border-amber-200 text-stone-900 placeholder:text-stone-400 focus:bg-white focus:border-amber-500'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="shop-portal-id"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-amber-100' : 'text-stone-700'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  <span>{copy.idLabel}</span>
                </label>
                <input
                  id="shop-portal-id"
                  type="text"
                  required
                  autoComplete="username"
                  value={shopOwnerId}
                  onChange={(e) => setShopOwnerId(e.target.value)}
                  placeholder={copy.idPlaceholder}
                  className={`w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-stone-900/85 border-amber-500/30 text-white placeholder:text-stone-500 focus:border-amber-400'
                      : 'bg-amber-50/45 border-amber-200 text-stone-900 placeholder:text-stone-400 focus:bg-white focus:border-amber-500'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="shop-portal-password"
                  className={`text-xs font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-amber-100' : 'text-stone-700'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{copy.passLabel}</span>
                </label>
                <div className="relative">
                  <input
                    id="shop-portal-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full pl-3.5 pr-10 py-2.5 text-sm font-mono-tabular rounded-xl border focus:outline-none transition-colors ${
                      isDark
                        ? 'bg-stone-900/85 border-amber-500/30 text-white placeholder:text-stone-500 focus:border-amber-400'
                        : 'bg-amber-50/45 border-amber-200 text-stone-900 placeholder:text-stone-400 focus:bg-white focus:border-amber-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-stone-400 hover:text-amber-200'
                        : 'text-stone-400 hover:text-amber-700'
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
                  !shopOwnerId.trim() ||
                  !password.trim()
                }
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D97706] to-[#B45309] hover:from-[#B45309] hover:to-[#92400E] disabled:from-slate-400 disabled:to-slate-400 text-white text-sm font-bold shadow-lg shadow-amber-900/25 transition-all active:scale-[0.99] cursor-pointer"
              >
                {submitting ? copy.submitting : copy.submit}
              </button>

              <p
                className={`text-[11px] text-center leading-relaxed ${
                  isDark ? 'text-amber-200/70' : 'text-stone-500'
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
              ? 'text-amber-300/85 hover:text-amber-200'
              : 'text-amber-800 hover:text-amber-950'
          }`}
        >
          <span>{copy.openStorefront}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </footer>
    </div>
  );
};
