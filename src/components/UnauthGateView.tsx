import React, { useState } from 'react';
import {
  Lock,
  LogIn,
  UserPlus,
  ShieldCheck,
  RefreshCw,
  Store,
  Gamepad2,
  Truck,
  Smartphone,
  QrCode,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { STORE_LOGO_URL } from '../data/products';
import { CustomerLanguageDropdown } from './CustomerLanguageDropdown';

interface UnauthGateViewProps {
  language?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onGoogleCustomerSignIn?: () => Promise<void>;
  onCopyContact?: (label: string, value: string) => void;
  supportEmail?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  sharedStoreBannerName?: string | null;
  blockedNotice?: string | null;
  onClearBlockedNotice?: () => void;
}

interface OnboardingStepItem {
  code: string;
  title: string;
  description: string;
  icon: 'smartphone' | 'storefront' | 'qr';
}

interface GateCopy {
  registerNav: string;
  loginBtn: string;
  refreshTitle: string;
  blockedTitle: string;
  closeBtn: string;
  sharedStoreBadge: string;
  sharedStorePromptPrefix: string;
  sharedStorePromptSuffix: string;
  statusBadge: string;
  welcomeTitle: string;
  subtitle: string;
  primaryCta: string;
  secondaryCta: string;
  trustLine: string;
  chipGameTopup: string;
  chipDelivery: string;
  cardTitle: string;
  cardSub: string;
  steps: OnboardingStepItem[];
  footerBrand: string;
  footerSub: string;
}

const GATE_COPY_BY_LANG: Record<AppLanguage, GateCopy> = {
  lo: {
    registerNav: 'ລົງທະບຽນ',
    loginBtn: 'ເຂົ້າສູ່ລະບົບ',
    refreshTitle: 'ໂຫຼດຂໍ້ມູນໃໝ່',
    blockedTitle: 'ແຈ້ງເຕືອນສະຖານະບັນຊີ',
    closeBtn: 'ປິດ',
    sharedStoreBadge: 'ລິ້ງແຊຣ໌ໂປຣໄຟລ໌ຮ້ານຄ້າ',
    sharedStorePromptPrefix: 'ກະລຸນາເຂົ້າສູ່ລະບົບ ຫຼື ລົງທະບຽນກ່ອນ ເພື່ອເຂົ້າຊົມຮ້ານ “',
    sharedStorePromptSuffix: '” ທັນທີ',
    statusBadge: 'ແຫຼ່ງລວມສິນຄ້າ ແລະ ເຕີມເກມໃນລາວ',
    welcomeTitle: 'ຍິນດີຕ້ອນຮັບສູ່',
    subtitle:
      'ເຂົ້າລະບົບແລ້ວເລືອກຊື້ສິນຄ້າ ຫຼື ເຕີມເກມໄດ້ທັນທີ — ຖ້າຍັງບໍ່ເຄີຍມີບັນຊີ ສາມາດສະໝັກດ້ວຍເບີໂທໃຊ້ເວລາບໍ່ເຖິງນາທີ.',
    primaryCta: 'ເຂົ້າສູ່ລະບົບໄປເລືອກຊື້',
    secondaryCta: 'ສະໝັກສະມາຊິກໃໝ່ຟຣີ',
    trustLine:
      'ທຸກຄຳສັ່ງຊື້ມີໃບບິນຢືນຢັນ ແລະ ທີມງານຊ່ວຍເຫຼືອ 08:00–20:00 ທຸກມື້',
    chipGameTopup: 'ເຕີມເກມ',
    chipDelivery: 'ສົ່ງທົ່ວປະເທດ',
    cardTitle: 'ເຂົ້າລະບົບກ່ອນເຂົ້າຊົມຮ້ານ',
    cardSub: 'ເບິ່ງລາຄາ, ຮັບບັດສ່ວນຫຼຸດ ແລະ ຕິດຕາມພັດສະດຸ',
    steps: [
      {
        code: '01 · ສະໝັກດ້ວຍເບີໂທ',
        title: 'ໃຊ້ເບີ 020 ຢືນຢັນ OTP',
        description: 'ບໍ່ເສຍຄ່າສະໝັກ ບັນທຶກທີ່ຢູ່ຈັດສົ່ງໄວ້ໄດ້ເລີຍ',
        icon: 'smartphone',
      },
      {
        code: '02 · ເລືອກຊື້ຕາມໃຈ',
        title: 'ທັງເຄື່ອງໃຊ້, ແຟຊັນ ແລະ ເຕີມເກມ',
        description: 'ຖາມຮ້ານຄ້າຜ່ານແຊັດໂດຍກົງກ່ອນກົດສັ່ງໄດ້',
        icon: 'storefront',
      },
      {
        code: '03 · ໂອນ QR ແລ້ວລໍຮັບ',
        title: 'ເຊັກບິນ ແລະ ຂົນສົ່ງໃນໜ້າດຽວ',
        description: 'ຮອງຮັບ BCEL One, LDB, JDB ແລະ ສົ່ງທົ່ວປະເທດ',
        icon: 'qr',
      },
    ],
    footerBrand: 'Mini Shop Laos',
    footerSub: 'ບໍລິການສັ່ງຊື້ສິນຄ້າ ແລະ ເຕີມເກມອອນລາຍ',
  },
  th: {
    registerNav: 'สมัครสมาชิก',
    loginBtn: 'เข้าสู่ระบบ',
    refreshTitle: 'รีเฟรชข้อมูล',
    blockedTitle: 'แจ้งเตือนสถานะบัญชี',
    closeBtn: 'ปิด',
    sharedStoreBadge: 'ลิงก์แชร์หน้าร้านค้า',
    sharedStorePromptPrefix: 'กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อน เพื่อเข้าชมร้าน “',
    sharedStorePromptSuffix: '” ทันที',
    statusBadge: 'แหล่งรวมสินค้าและเติมเกมในลาว',
    welcomeTitle: 'ยินดีต้อนรับสู่',
    subtitle:
      'เข้าสู่ระบบแล้วเลือกซื้อสินค้าหรือเติมเกมได้ทันที — หากยังไม่มีบัญชี สามารถสมัครด้วยเบอร์โทรได้ในไม่กี่วินาที',
    primaryCta: 'เข้าสู่ระบบเพื่อเลือกซื้อ',
    secondaryCta: 'สมัครสมาชิกใหม่ฟรี',
    trustLine:
      'ทุกคำสั่งซื้อมีใบเสร็จยืนยัน พร้อมทีมงานดูแล 08:00–20:00 ทุกวัน',
    chipGameTopup: 'เติมเกม',
    chipDelivery: 'ส่งทั่วประเทศ',
    cardTitle: 'เข้าสู่ระบบก่อนเข้าชมร้าน',
    cardSub: 'ดูราคา รับคูปองส่วนลด และติดตามพัสดุได้ทันที',
    steps: [
      {
        code: '01 · สมัครด้วยเบอร์โทร',
        title: 'ใช้เบอร์ 020 ยืนยัน OTP',
        description: 'สมัครฟรี บันทึกที่อยู่จัดส่งไว้ใช้งานได้เลย',
        icon: 'smartphone',
      },
      {
        code: '02 · เลือกซื้อตามใจ',
        title: 'ทั้งของใช้ แฟชั่น และเติมเกม',
        description: 'แชตสอบถามร้านค้าโดยตรงก่อนกดสั่งซื้อได้',
        icon: 'storefront',
      },
      {
        code: '03 · โอน QR แล้วรอรับ',
        title: 'เช็กบิลและขนส่งครบในหน้าเดียว',
        description: 'รองรับ BCEL One, LDB, JDB และจัดส่งทั่วประเทศ',
        icon: 'qr',
      },
    ],
    footerBrand: 'Mini Shop Laos',
    footerSub: 'บริการสั่งซื้อสินค้าและเติมเกมออนไลน์',
  },
  en: {
    registerNav: 'Sign Up',
    loginBtn: 'Sign In',
    refreshTitle: 'Refresh page',
    blockedTitle: 'Account Status Alert',
    closeBtn: 'Close',
    sharedStoreBadge: 'Shared Store Link',
    sharedStorePromptPrefix: 'Please sign in or register first to visit “',
    sharedStorePromptSuffix: '” right away',
    statusBadge: 'Shopping & Game Top-Up in Laos',
    welcomeTitle: 'Welcome to',
    subtitle:
      'Sign in to shop products or top up games instantly — new here? Register with your phone number in under a minute.',
    primaryCta: 'Sign In & Start Shopping',
    secondaryCta: 'Create Free Account',
    trustLine:
      'Confirmed receipts for every order with daily support from 08:00–20:00',
    chipGameTopup: 'Game Top-Up',
    chipDelivery: 'Nationwide Delivery',
    cardTitle: 'Sign in to browse the store',
    cardSub: 'View prices, claim vouchers, and track shipments',
    steps: [
      {
        code: '01 · Phone Sign-Up',
        title: 'Verify 020 phone via OTP',
        description: 'Free registration with saved delivery addresses',
        icon: 'smartphone',
      },
      {
        code: '02 · Shop Everything',
        title: 'Lifestyle, fashion & game top-ups',
        description: 'Chat directly with sellers before ordering',
        icon: 'storefront',
      },
      {
        code: '03 · Pay via QR',
        title: 'Track bills & shipping in one place',
        description: 'Supports BCEL One, LDB, JDB & nationwide shipping',
        icon: 'qr',
      },
    ],
    footerBrand: 'Mini Shop Laos',
    footerSub: 'Online shopping & game top-up service',
  },
  zh: {
    registerNav: '注册',
    loginBtn: '登录',
    refreshTitle: '刷新页面',
    blockedTitle: '账户状态提醒',
    closeBtn: '关闭',
    sharedStoreBadge: '店铺分享链接',
    sharedStorePromptPrefix: '请先登录或注册，即可立即浏览“',
    sharedStorePromptSuffix: '”店铺',
    statusBadge: '老挝综合购物与游戏充值平台',
    welcomeTitle: '欢迎来到',
    subtitle:
      '登录后即可选购商品或充值游戏 — 新用户仅需手机号，不到一分钟即可完成注册。',
    primaryCta: '登录并开始选购',
    secondaryCta: '免费注册新账户',
    trustLine: '每笔订单均提供确认收据，每日 08:00–20:00 客服支持',
    chipGameTopup: '游戏充值',
    chipDelivery: '全国配送',
    cardTitle: '登录后浏览商店',
    cardSub: '查看价格、领取优惠券并追踪物流进度',
    steps: [
      {
        code: '01 · 手机号注册',
        title: '使用 020 手机号验证 OTP',
        description: '免费注册并可保存常用收货地址',
        icon: 'smartphone',
      },
      {
        code: '02 · 自由选购',
        title: '涵盖生活用品、时尚与游戏充值',
        description: '下单前可直接与商家在线沟通',
        icon: 'storefront',
      },
      {
        code: '03 · 二维码支付',
        title: '账单与物流一站式查询',
        description: '支持 BCEL One、LDB、JDB 及全国配送',
        icon: 'qr',
      },
    ],
    footerBrand: 'Mini Shop Laos',
    footerSub: '在线购物与游戏充值服务',
  },
};

export const UnauthGateView: React.FC<UnauthGateViewProps> = ({
  language = 'lo',
  onChangeLanguage,
  onOpenLogin,
  onOpenRegister,
  onRefresh,
  isRefreshing = false,
  sharedStoreBannerName,
  blockedNotice,
  onClearBlockedNotice,
}) => {
  const [activeStep, setActiveStep] = useState<number>(2);
  const t = GATE_COPY_BY_LANG[language] || GATE_COPY_BY_LANG.lo;

  const renderStepIcon = (icon: OnboardingStepItem['icon']) => {
    switch (icon) {
      case 'smartphone':
        return <Smartphone className="w-5 h-5 shrink-0" />;
      case 'storefront':
        return <Store className="w-5 h-5 shrink-0" />;
      case 'qr':
        return <QrCode className="w-5 h-5 shrink-0" />;
    }
  };

  return (
    <div
      data-customer-gate="true"
      className="ms-gate-root relative w-full min-h-dvh flex flex-col overflow-x-clip bg-gradient-to-br from-[#F0F7FF] via-[#FFFFFF] to-[#E6F2FF] text-[#0F172A]"
    >
      {/* Top 4px Brand Gradient Accent Bar */}
      <div
        aria-hidden="true"
        className="w-full h-1 bg-gradient-to-r from-[#7DD3FC] via-[#0EA5E9] to-[#0284C7] shrink-0 relative z-40"
      />

      {/* GPU-Composited Pure Radial Ambient Glows (Zero blur-3xl stutter, 60fps locked) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        style={{
          contain: 'strict',
          transform: 'translate3d(0, 0, 0)',
          backfaceVisibility: 'hidden',
        }}
      >
        <div
          className="ms-gate-ambient-a absolute -top-24 -left-24 w-[320px] h-[320px] sm:w-[390px] sm:h-[390px] lg:w-[460px] lg:h-[460px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(125, 211, 252, 0.34) 0%, rgba(125, 211, 252, 0.14) 44%, rgba(125, 211, 252, 0) 72%)',
          }}
        />
        <div
          className="ms-gate-ambient-b absolute top-[32%] -right-28 w-[340px] h-[340px] sm:w-[420px] sm:h-[420px] lg:w-[480px] lg:h-[480px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(2, 132, 199, 0.22) 0%, rgba(14, 165, 233, 0.1) 46%, rgba(2, 132, 199, 0) 72%)',
          }}
        />
      </div>

      {/* Header: Brand Logo + Register Link + Primary Sign-In Pill + Top-Right Language Switcher */}
      <header className="ms-gate-header sticky top-0 z-30 w-full bg-white/75 backdrop-blur-md border-b border-[#E2E8F0]/60">
        <div className="w-full max-w-3xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src={STORE_LOGO_URL}
              alt="Mini Shop Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain bg-transparent shrink-0"
            />
            <span className="ms-gate-brand-text font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A]">
              Mini Shop
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenRegister}
              className="ms-gate-nav-link hidden sm:inline-flex items-center px-3 py-2 rounded-full text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#0284C7] transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.registerNav}
            </button>

            <button
              type="button"
              onClick={onOpenLogin}
              className="ms-gate-primary-btn ms-gate-sheen inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-5 py-2 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(2,132,199,0.48)] transition-all active:scale-[0.97] whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{t.loginBtn}</span>
            </button>

            {onChangeLanguage && (
              <CustomerLanguageDropdown
                language={language}
                onChangeLanguage={onChangeLanguage}
                compact
              />
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                title={t.refreshTitle}
                aria-label={t.refreshTitle}
                className="ms-gate-refresh-btn w-9 h-9 rounded-full bg-white/90 hover:bg-[#F0F7FF] border border-[#E2E8F0] text-[#475569] hover:text-[#0284C7] shadow-xs flex items-center justify-center transition-all active:scale-[0.95] disabled:opacity-60 shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
                />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content: Unified Responsive Mobile / Tablet / Desktop Customer Welcome Gate */}
      <main className="relative z-10 flex-1 w-full flex flex-col justify-center">
        <div className="w-full max-w-3xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-14">
          {blockedNotice && (
            <div
              role="alert"
              className="mb-6 p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-rose-800">
                    {t.blockedTitle}
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-rose-900 leading-relaxed">
                    {blockedNotice}
                  </p>
                </div>
              </div>
              {onClearBlockedNotice && (
                <button
                  type="button"
                  onClick={onClearBlockedNotice}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                >
                  {t.closeBtn}
                </button>
              )}
            </div>
          )}

          {sharedStoreBannerName && (
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-md flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-100">
                  {t.sharedStoreBadge}
                </p>
                <p className="text-sm font-bold leading-snug">
                  {t.sharedStorePromptPrefix}
                  {sharedStoreBannerName}
                  {t.sharedStorePromptSuffix}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Left Column: Hero Intro & Primary Customer Auth Actions */}
            <section className="lg:col-span-6 flex flex-col items-start">
              {/* Status Badge */}
              <div
                className="ms-gate-fade-up ms-gate-badge inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-[#E2E8F0] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]"
                style={{ animationDelay: '0ms' }}
              >
                <span className="w-2 h-2 rounded-full bg-[#0284C7] ms-gate-soft-pulse shrink-0" />
                <span className="text-xs font-semibold text-[#0284C7]">
                  {t.statusBadge}
                </span>
              </div>

              {/* Hero Title */}
              <h1
                className="ms-gate-fade-up ms-gate-heading mt-4 sm:mt-5 font-display text-[32px] leading-[1.25] sm:text-[46px] sm:leading-[1.18] lg:text-[48px] lg:leading-[1.16] font-bold tracking-tight text-[#0F172A]"
                style={{ animationDelay: '80ms' }}
              >
                {t.welcomeTitle}
                <span className="block text-[#0284C7]">Mini Shop</span>
              </h1>

              {/* Hero Subtitle */}
              <p
                className="ms-gate-fade-up ms-gate-subtext mt-3.5 sm:mt-4 text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl"
                style={{ animationDelay: '160ms' }}
              >
                {t.subtitle}
              </p>

              {/* CTA Buttons */}
              <div
                className="ms-gate-fade-up mt-6 sm:mt-7 w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                style={{ animationDelay: '240ms' }}
              >
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="ms-gate-primary-btn ms-gate-sheen inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-[15px] font-semibold shadow-[0_12px_26px_-8px_rgba(2,132,199,0.48)] transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{t.primaryCta}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="ms-gate-secondary-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-white hover:bg-[#F0F7FF] text-[#0F172A] border border-[#E2E8F0] hover:border-[#7DD3FC] text-sm sm:text-[15px] font-semibold shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>{t.secondaryCta}</span>
                </button>
              </div>

              {/* Trust Line */}
              <div
                className="ms-gate-fade-up ms-gate-trust mt-5 sm:mt-6 flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-[#475569]"
                style={{ animationDelay: '320ms' }}
              >
                <span className="w-6 h-6 rounded-full bg-[#D1FAE5] text-[#065F46] inline-flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <span>{t.trustLine}</span>
              </div>
            </section>

            {/* Right Column: Interactive 3-Step Onboarding Card + Floating Chips */}
            <section
              className="lg:col-span-6 w-full ms-gate-fade-up"
              style={{ animationDelay: '200ms' }}
            >
              <div className="relative w-full max-w-xl mx-auto lg:max-w-none lg:mx-0 sm:pt-4 sm:pb-4">
                {/* Floating Chip Top-Left: Game Top-Up */}
                <div className="mb-3 flex justify-start sm:mb-0 sm:block sm:absolute sm:-top-1 sm:-left-3 lg:-top-2 lg:-left-4 z-20">
                  <div className="ms-gate-chip ms-gate-float-a inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white border border-[#E2E8F0]/90 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.14)]">
                    <span className="w-7 h-7 rounded-xl bg-[#F3E8FF] text-[#632ECD] inline-flex items-center justify-center shrink-0">
                      <Gamepad2 className="w-4 h-4" />
                    </span>
                    <span className="ms-gate-chip-label text-xs sm:text-[13px] font-bold text-[#0F172A] whitespace-nowrap">
                      {t.chipGameTopup}
                    </span>
                  </div>
                </div>

                {/* Elevated Onboarding Card */}
                <div className="ms-gate-card relative z-10 rounded-[28px] bg-white/95 border border-[#E2E8F0]/90 p-5 sm:p-6 lg:p-7 shadow-[0_22px_54px_-18px_rgba(15,23,42,0.14),0_4px_14px_-4px_rgba(2,132,199,0.08)]">
                  {/* Card Header */}
                  <div className="flex items-center gap-3.5 mb-5">
                    <div className="ms-gate-card-icon w-11 h-11 rounded-2xl bg-[#E6F2FF] text-[#0284C7] flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="ms-gate-card-title text-[15px] sm:text-base font-bold text-[#0F172A] leading-snug">
                        {t.cardTitle}
                      </h2>
                      <p className="ms-gate-card-sub text-xs text-[#64748B] mt-0.5 leading-snug">
                        {t.cardSub}
                      </p>
                    </div>
                  </div>

                  {/* Interactive 3-Step Selector */}
                  <div className="space-y-3">
                    {t.steps.map((step, index) => {
                      const isActive = activeStep === index;
                      return (
                        <button
                          key={step.code}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setActiveStep(index)}
                          className={`w-full text-left flex items-start gap-3.5 p-4 rounded-2xl transition-all duration-200 cursor-pointer ${
                            isActive
                              ? 'ms-gate-step-active border-[1.5px] border-[#0284C7] bg-white shadow-[0_10px_24px_-10px_rgba(2,132,199,0.28)]'
                              : 'ms-gate-step-idle border border-transparent bg-[#F0F7FF]/75 hover:bg-[#E6F2FF]/80 hover:border-[#7DD3FC]/60'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200 ${
                              isActive
                                ? 'ms-gate-step-icon-active bg-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(2,132,199,0.45)]'
                                : 'ms-gate-step-icon-idle bg-[#E6F2FF] text-[#0284C7]'
                            }`}
                          >
                            {renderStepIcon(step.icon)}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="ms-gate-step-code text-[11px] sm:text-xs font-bold text-[#0284C7]">
                              {step.code}
                            </p>
                            <p className="ms-gate-step-title text-sm sm:text-[15px] font-bold text-[#0F172A] mt-0.5 leading-snug">
                              {step.title}
                            </p>
                            <p className="ms-gate-step-desc text-xs text-[#64748B] mt-1 leading-relaxed">
                              {step.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Floating Chip Bottom-Right: Nationwide Delivery */}
                <div className="mt-3 flex justify-end sm:mt-0 sm:block sm:absolute sm:-bottom-1 sm:-right-3 lg:-bottom-2 lg:-right-4 z-20">
                  <div className="ms-gate-chip ms-gate-float-b inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white border border-[#E2E8F0]/90 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.14)]">
                    <span className="w-7 h-7 rounded-xl bg-[#D1FAE5] text-[#065F46] inline-flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" />
                    </span>
                    <span className="ms-gate-chip-label text-xs sm:text-[13px] font-bold text-[#0F172A] whitespace-nowrap">
                      {t.chipDelivery}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="ms-gate-footer relative z-10 w-full border-t border-[#E2E8F0]/70 bg-white/60 py-4 sm:py-5">
        <div className="w-full max-w-3xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-center sm:text-left text-xs">
          <span className="ms-gate-footer-brand font-semibold text-[#475569]">
            {t.footerBrand}
          </span>
          <span className="ms-gate-footer-sub text-[#64748B]">
            {t.footerSub}
          </span>
        </div>
      </footer>
    </div>
  );
};
