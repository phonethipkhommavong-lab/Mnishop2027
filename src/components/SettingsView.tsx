import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  ChevronRight,
  Globe,
  LogOut,
  Moon,
  RefreshCw,
  Send,
  Settings,
  Share,
  Sun,
  UserCog,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { useCurrency } from '../context/CurrencyContext';
import { PageNavBar } from './PageNavBar';
import {
  getWebPushPermissionStatus,
  hasActiveDevicePushSubscription,
  isIosBrowserNeedsHomeScreen,
  isWebPushSupported,
  sendTestPushToCurrentDevice,
  subscribeCurrentDeviceToWebPush,
  unsubscribeCurrentDeviceFromWebPush,
} from '../services/webPushService';
import { playIphoneNotificationSound } from '../utils/iphoneSound';

export type AppThemeMode = 'light' | 'dark';

interface SettingsViewProps {
  language: AppLanguage;
  themeMode: AppThemeMode;
  customerId?: string;
  customerPhone?: string;
  pushRole?: 'customer' | 'admin';
  onConfirmThemeMode: (mode: AppThemeMode) => void;
  onOpenLanguageCurrency: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  onBack: () => void;
  onGoHome: () => void;
}

const SETTINGS_I18N: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    screenMode: string;
    screenModeHint: string;
    usingLabel: string;
    lightMode: string;
    darkMode: string;
    switchedTo: (modeLabel: string) => string;
    photoColorsNotice: string;
    languageAndCurrency: string;
    switchAccount: string;
    switchAccountDesc: string;
    logout: string;
    logoutDesc: string;
    accountPrefsTitle: string;
  }
> = {
  lo: {
    title: 'ການຕັ້ງຄ່າ',
    subtitle: 'ຈັດການໜ້າຈໍ, ພາສາ ແລະ ບັນຊີຂອງທ່ານ',
    screenMode: 'ໂໝດໜ້າຈໍ',
    screenModeHint: 'ແຕະເພື່ອສະຫຼັບ ຫຼື ໃຊ້ນິ້ວລາກເລື່ອນ ຊ້າຍ-ຂວາ ໄດ້ເລີຍ',
    usingLabel: 'ກຳລັງໃຊ້',
    lightMode: 'ໂໝດສະຫວ່າງ',
    darkMode: 'ໂໝດມືດ',
    switchedTo: (m) => `ປ່ຽນເປັນ${m}ແລ້ວ`,
    photoColorsNotice: 'ຮູບພາບສິນຄ້າຈະຍັງຄົງສີສົດໃສຕາມເດີມໃນທັງ 2 ໂໝດ',
    languageAndCurrency: 'ພາສາ ແລະ ສະກຸນເງິນ',
    switchAccount: 'ສະຫຼັບບັນຊີ',
    switchAccountDesc: 'ເຂົ້າໃຊ້ບັນຊີອື່ນ ຫຼື ສະໝັກໃໝ່',
    logout: 'ອອກຈາກລະບົບ',
    logoutDesc: 'ອອກຈາກບັນຊີໃນເຄື່ອງນີ້',
    accountPrefsTitle: 'ບັນຊີ ແລະ ພາສາ',
  },
  th: {
    title: 'การตั้งค่า',
    subtitle: 'จัดการหน้าจอ ภาษา และบัญชีของคุณ',
    screenMode: 'โหมดหน้าจอ',
    screenModeHint: 'แตะเพื่อสลับ หรือใช้นิ้วลากเลื่อน ซ้าย-ขวา ได้ทันที',
    usingLabel: 'กำลังใช้',
    lightMode: 'โหมดสว่าง',
    darkMode: 'โหมดมืด',
    switchedTo: (m) => `เปลี่ยนเป็น${m}แล้ว`,
    photoColorsNotice: 'รูปสินค้าจะยังคงสีสันสดใสเหมือนเดิมในทั้ง 2 โหมด',
    languageAndCurrency: 'ภาษาและสกุลเงิน',
    switchAccount: 'สลับบัญชี',
    switchAccountDesc: 'เข้าใช้งานบัญชีอื่นหรือสมัครใหม่',
    logout: 'ออกจากระบบ',
    logoutDesc: 'ออกจากบัญชีบนอุปกรณ์นี้',
    accountPrefsTitle: 'บัญชีและภาษา',
  },
  en: {
    title: 'Settings',
    subtitle: 'Manage display, language, and account preferences',
    screenMode: 'Display Mode',
    screenModeHint: 'Tap to switch or drag left & right smoothly',
    usingLabel: 'Active',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    switchedTo: (m) => `Switched to ${m}`,
    photoColorsNotice: 'Product photos remain vivid and true-to-color in both modes',
    languageAndCurrency: 'Language & Currency',
    switchAccount: 'Switch Account',
    switchAccountDesc: 'Sign in with another account or register',
    logout: 'Sign Out',
    logoutDesc: 'Sign out of your account on this device',
    accountPrefsTitle: 'Account & Language',
  },
  zh: {
    title: '设置',
    subtitle: '管理显示模式、语言与账户偏好',
    screenMode: '显示模式',
    screenModeHint: '点击切换或左右拖动滑块即可切换主题',
    usingLabel: '当前使用',
    lightMode: '浅色模式',
    darkMode: '深色模式',
    switchedTo: (m) => `已切换至${m}`,
    photoColorsNotice: '商品图片在两种模式下均保持原有色彩',
    languageAndCurrency: '语言与货币',
    switchAccount: '切换账户',
    switchAccountDesc: '登录其他账户或注册新账户',
    logout: '退出登录',
    logoutDesc: '退出当前设备上的登录状态',
    accountPrefsTitle: '账户与语言',
  },
};

interface InteractiveThemeToggleSwitchProps {
  themeMode: AppThemeMode;
  lightLabel: string;
  darkLabel: string;
  onChangeMode: (mode: AppThemeMode) => void;
}

/**
 * Unified Interactive Light / Dark Mode Sliding Toggle Switch
 * - Left: Light Mode (Pink-to-Orange track, Golden Sun icon, Light Mode text)
 * - Right: Dark Mode (Blue-to-Indigo track, Cyan Crescent Moon + Stars icon, Dark Mode text)
 * - Supports both click/tap and smooth 1:1 pointer/finger dragging left-right.
 */
const InteractiveThemeToggleSwitch: React.FC<
  InteractiveThemeToggleSwitchProps
> = ({ themeMode, lightLabel, darkLabel, onChangeMode }) => {
  const switchRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  const isDark = themeMode === 'dark';
  const [progress, setProgress] = useState<number>(isDark ? 1 : 0);
  const [isSnapping, setIsSnapping] = useState<boolean>(true);
  const [maxTravel, setMaxTravel] = useState<number>(146);

  const dragStateRef = useRef({
    isDragging: false,
    hasMoved: false,
    startX: 0,
    startProgress: 0,
    latestProgress: isDark ? 1 : 0,
  });

  const measureTravel = useCallback(() => {
    const trackEl = trackRef.current;
    const knobEl = knobRef.current;
    if (!trackEl || !knobEl) return 146;
    const travel = Math.max(1, trackEl.clientWidth - knobEl.offsetWidth - 6);
    setMaxTravel(travel);
    return travel;
  }, []);

  useEffect(() => {
    measureTravel();
    const onResize = () => {
      measureTravel();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [measureTravel]);

  useEffect(() => {
    if (!dragStateRef.current.isDragging) {
      const target = isDark ? 1 : 0;
      setIsSnapping(true);
      setProgress(target);
      dragStateRef.current.latestProgress = target;
    }
  }, [isDark]);

  const commitMode = useCallback(
    (nextDark: boolean) => {
      const target = nextDark ? 1 : 0;
      setIsSnapping(true);
      setProgress(target);
      dragStateRef.current.latestProgress = target;
      const nextMode: AppThemeMode = nextDark ? 'dark' : 'light';
      if (nextMode !== themeMode) {
        onChangeMode(nextMode);
      }
    },
    [onChangeMode, themeMode]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    measureTravel();
    dragStateRef.current.isDragging = true;
    dragStateRef.current.hasMoved = false;
    dragStateRef.current.startX = e.clientX;
    dragStateRef.current.startProgress = progress;
    dragStateRef.current.latestProgress = progress;
    setIsSnapping(false);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDragging) return;
    const deltaX = e.clientX - dragStateRef.current.startX;
    if (Math.abs(deltaX) > 4) {
      dragStateRef.current.hasMoved = true;
    }
    const travel = Math.max(1, maxTravel);
    const nextProgress = Math.max(
      0,
      Math.min(1, dragStateRef.current.startProgress + deltaX / travel)
    );
    dragStateRef.current.latestProgress = nextProgress;
    setProgress(nextProgress);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDragging) return;
    dragStateRef.current.isDragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!dragStateRef.current.hasMoved) {
      commitMode(!isDark);
    } else {
      commitMode(dragStateRef.current.latestProgress >= 0.5);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commitMode(!isDark);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitMode(false);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitMode(true);
    }
  };

  const translateX = progress * maxTravel;
  const dayLabelOpacity = Math.max(0, 1 - progress * 1.8);
  const nightLabelOpacity = Math.max(0, (progress - 0.45) * 1.82);

  const sunOpacity = Math.max(0, 1 - progress * 1.6);
  const sunRotate = progress * 120;
  const sunScale = 1 - progress * 0.45;

  const moonOpacity = Math.max(0, (progress - 0.35) * 1.55);
  const moonRotate = -90 + progress * 90;
  const moonScale = 0.5 + progress * 0.5;

  return (
    <div
      ref={switchRef}
      role="switch"
      aria-checked={isDark}
      aria-label={`${lightLabel} / ${darkLabel}`}
      tabIndex={0}
      data-theme-toggle-switch="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
      className="ms-theme-toggle-bezel"
    >
      <div ref={trackRef} className="ms-theme-toggle-track">
        {/* Left: Light Mode Gradient */}
        <div className="ms-theme-bg-day" />

        {/* Right: Dark Mode Gradient */}
        <div
          className={`ms-theme-bg-night ${isSnapping ? 'ms-theme-smooth-fade' : ''}`}
          style={{ opacity: progress }}
        />

        {/* Light Mode Text (visible when knob is on Left) */}
        <span
          className={`ms-theme-track-label ms-theme-label-day ${
            isSnapping ? 'ms-theme-smooth-fade' : ''
          }`}
          style={{ opacity: dayLabelOpacity }}
        >
          {lightLabel}
        </span>

        {/* Dark Mode Text (visible when knob is on Right) */}
        <span
          className={`ms-theme-track-label ms-theme-label-night ${
            isSnapping ? 'ms-theme-smooth-fade' : ''
          }`}
          style={{ opacity: nightLabelOpacity }}
        >
          {darkLabel}
        </span>

        {/* Draggable Circular Knob with Morphing Sun & Moon Icons */}
        <div
          ref={knobRef}
          className={`ms-theme-toggle-knob ${isSnapping ? 'ms-theme-smooth-snap' : ''}`}
          style={{ transform: `translateX(${translateX}px)` }}
        >
          <div className="relative w-7 h-7 flex items-center justify-center">
            {/* Golden Sun Logo (Light Mode) */}
            <svg
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute inset-0 w-full h-full will-change-transform"
              style={{
                opacity: sunOpacity,
                transform: `rotate(${sunRotate}deg) scale(${sunScale})`,
              }}
              aria-hidden="true"
            >
              <circle cx="32" cy="32" r="13" fill="#FFC107" />
              <g stroke="#FFC107" strokeWidth="4.2" strokeLinecap="round">
                <line x1="32" y1="7" x2="32" y2="13" />
                <line x1="32" y1="51" x2="32" y2="57" />
                <line x1="7" y1="32" x2="13" y2="32" />
                <line x1="51" y1="32" x2="57" y2="32" />
                <line x1="14.3" y1="14.3" x2="18.6" y2="18.6" />
                <line x1="45.4" y1="45.4" x2="49.7" y2="49.7" />
                <line x1="49.7" y1="14.3" x2="45.4" y2="18.6" />
                <line x1="18.6" y1="45.4" x2="14.3" y2="49.7" />
              </g>
            </svg>

            {/* Cyan Crescent Moon & Sparkle Stars Logo (Dark Mode) */}
            <svg
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute inset-0 w-full h-full will-change-transform"
              style={{
                opacity: moonOpacity,
                transform: `rotate(${moonRotate}deg) scale(${moonScale})`,
              }}
              aria-hidden="true"
            >
              <path
                d="M36.5 13.5C26.5 14.8 19 23.3 19 33.6C19 44.8 28.1 53.9 39.3 53.9C45.8 53.9 51.6 50.8 55.3 46C53.2 46.7 51 47.1 48.6 47.1C37.4 47.1 28.3 38 28.3 26.8C28.3 21.4 30.4 16.5 33.9 12.9C34.8 13.1 35.6 13.3 36.5 13.5Z"
                fill="#22D3EE"
              />
              <path
                d="M44 15L45.6 19.4L50 21L45.6 22.6L44 27L42.4 22.6L38 21L42.4 19.4L44 15Z"
                fill="#22D3EE"
              />
              <path
                d="M52 26L53 28.8L55.8 29.8L53 30.8L52 33.6L51 30.8L48.2 29.8L51 28.8L52 26Z"
                fill="#22D3EE"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  language,
  themeMode,
  customerId,
  customerPhone,
  pushRole = 'customer',
  onConfirmThemeMode,
  onOpenLanguageCurrency,
  onSwitchAccount,
  onLogout,
  onBack,
  onGoHome,
}) => {
  const { currency, currencyOption } = useCurrency();
  const [savedNotice, setSavedNotice] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [iosNeedsInstall] = useState(() => isIosBrowserNeedsHomeScreen());
  const [pushSupported] = useState(() => isWebPushSupported());

  useEffect(() => {
    void hasActiveDevicePushSubscription().then((active) => {
      setPushEnabled(active);
    });
  }, []);

  const s = SETTINGS_I18N[language] || SETTINGS_I18N.lo;
  const currentLang = LANGUAGE_OPTIONS.find((l) => l.code === language);

  const handleThemeChange = (nextMode: AppThemeMode) => {
    onConfirmThemeMode(nextMode);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleTogglePhonePush = async () => {
    setPushBusy(true);
    setPushStatusMsg(null);
    if (pushEnabled) {
      await unsubscribeCurrentDeviceFromWebPush();
      setPushEnabled(false);
      setPushStatusMsg(
        language === 'th'
          ? 'ปิดการแจ้งเตือนบนมือถือแล้ว'
          : language === 'en'
          ? 'Phone notifications disabled'
          : 'ປິດການແຈ້ງເຕືອນເທິງມືຖືແລ້ວ'
      );
      setPushBusy(false);
      return;
    }

    const res = await subscribeCurrentDeviceToWebPush({
      customerId,
      phone: customerPhone,
      role: pushRole,
    });
    setPushBusy(false);
    if (res.ok) {
      setPushEnabled(true);
      setPushStatusMsg(
        language === 'th'
          ? 'เปิดแจ้งเตือนบนมือถือสำเร็จ! กำลังส่งแจ้งเตือนทดสอบ...'
          : language === 'en'
          ? 'Phone notifications enabled! Sending test alert...'
          : 'ເປີດແຈ້ງເຕືອນເທິງມືຖືສຳເລັດ! ກຳລັງສົ່ງແຈ້ງເຕືອນທົດສອບ...'
      );
      void sendTestPushToCurrentDevice(language);
    } else if (res.permission === 'denied') {
      setPushStatusMsg(
        language === 'th'
          ? 'เบราว์เซอร์บล็อกการแจ้งเตือน กรุณาอนุญาตในการตั้งค่าเบราว์เซอร์/มือถือ'
          : language === 'en'
          ? 'Notifications are blocked. Please allow them in your browser settings.'
          : 'ບຣາວເຊີບລັອກການແຈ້ງເຕືອນ ກະລຸນາເປີດອະນຸຍາດໃນການຕັ້ງຄ່າບຣາວເຊີ/ມືຖື'
      );
    } else {
      setPushStatusMsg(
        language === 'th'
          ? 'ไม่สามารถเปิดแจ้งเตือนได้ในเบราว์เซอร์นี้'
          : 'ບໍ່ສາມາດເປີດການແຈ້ງເຕືອນໄດ້ໃນບຣາວເຊີນີ້'
      );
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    playIphoneNotificationSound(true);
    const ok = await sendTestPushToCurrentDevice(language);
    setPushBusy(false);
    setPushStatusMsg(
      ok
        ? language === 'th'
          ? 'ส่งแจ้งเตือนทดสอบไปที่มือถือของคุณแล้ว!'
          : language === 'en'
          ? 'Test notification sent to your phone!'
          : 'ສົ່ງແຈ້ງເຕືອນທົດສອບໄປທີ່ມືຖືຂອງທ່ານແລ້ວ!'
        : language === 'th'
        ? 'ยังส่งไม่ได้ กรุณาลองกดเปิดแจ้งเตือนใหม่อีกครั้ง'
        : 'ຍັງສົ່ງບໍ່ໄດ້ ກະລຸນາລອງກົດເປີດແຈ້ງເຕືອນໃໝ່ອີກຄັ້ງ'
    );
  };

  return (
    <div
      data-settings-canvas="true"
      className="w-full min-h-[calc(100dvh-4rem)] flex flex-col justify-between transition-colors duration-300"
    >
      {/* Top #0284C7 Accent Bar */}
      <div
        aria-hidden="true"
        className="w-full h-1 bg-gradient-to-r from-[#38BDF8] via-[#0284C7] to-[#0369A1] shrink-0"
      />

      {/* Main Content Container */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 md:pb-8 space-y-4 md:space-y-6">
        {/* Open Header Row (matching Stitch MiniShopSettings) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] text-white shadow-md shadow-sky-500/25 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0A2540]">
                {s.title}
              </h1>
              <p className="text-xs text-slate-600">{s.subtitle}</p>
            </div>
          </div>
          <PageNavBar compact language={language} onBack={onBack} onGoHome={onGoHome} />
        </div>

        {/* Mobile-Only Quick-Status Summary Strip */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => handleThemeChange(themeMode === 'dark' ? 'light' : 'dark')}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
              themeMode === 'dark'
                ? 'bg-cyan-950/80 border-cyan-700/70 text-cyan-300'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {themeMode === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span>{themeMode === 'dark' ? s.darkMode : s.lightMode}</span>
          </button>

          <span
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold ${
              pushEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                pushEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span>
              {pushEnabled
                ? language === 'th'
                  ? 'แจ้งเตือนเปิด'
                  : language === 'en'
                  ? 'Alerts On'
                  : language === 'zh'
                  ? '通知开启'
                  : 'ແຈ້ງເຕືອນເປີດ'
                : language === 'th'
                ? 'แจ้งเตือนปิด'
                : language === 'en'
                ? 'Alerts Off'
                : language === 'zh'
                ? '通知关闭'
                : 'ແຈ້ງເຕືອນປິດ'}
            </span>
          </span>

          <button
            type="button"
            onClick={onOpenLanguageCurrency}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-sky-200/80 bg-white/90 text-[#0284C7] text-[11px] font-bold transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>
              {currentLang?.nativeLabel || 'ພາສາລາວ'} · {currencyOption.symbol}
            </span>
          </button>
        </div>

        {/* Main 50/50 Split Content (Desktop & iPad) / Clean Vertical Stack (Mobile) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-6 items-start">
          {/* LEFT COLUMN (col-span-6): Display Mode + Push Notification */}
          <div className="md:col-span-6 flex flex-col gap-4 md:gap-5 lg:gap-6">
            {/* Card 1: Display Mode */}
            <section
              data-settings-card="true"
              className="w-full rounded-2xl bg-white border border-sky-200/65 shadow-[0_10px_28px_-10px_rgba(2,132,199,0.14)] p-4 sm:p-5 lg:p-6 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      themeMode === 'dark'
                        ? 'bg-cyan-950/70 border border-cyan-700/60 text-cyan-300'
                        : 'bg-amber-50 border border-amber-200/80 text-amber-500'
                    }`}
                  >
                    {themeMode === 'dark' ? (
                      <Moon className="w-5 h-5" />
                    ) : (
                      <Sun className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0A2540]">
                      {s.screenMode}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{s.screenModeHint}</p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    themeMode === 'dark'
                      ? 'bg-cyan-950/80 border border-cyan-700/70 text-cyan-300'
                      : 'bg-sky-100/80 text-sky-900 border border-sky-200/70'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse ${
                      themeMode === 'dark' ? 'bg-cyan-400' : 'bg-amber-500'
                    }`}
                  />
                  <span>
                    {s.usingLabel}: {themeMode === 'dark' ? s.darkMode : s.lightMode}
                  </span>
                </span>
              </div>

              {/* Centered Single Sliding Toggle Switch */}
              <div className="flex flex-col items-center justify-center gap-2 py-1.5">
                <InteractiveThemeToggleSwitch
                  themeMode={themeMode}
                  lightLabel={s.lightMode}
                  darkLabel={s.darkMode}
                  onChangeMode={handleThemeChange}
                />

                {savedNotice ? (
                  <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>
                      {s.switchedTo(themeMode === 'dark' ? s.darkMode : s.lightMode)}
                    </span>
                  </span>
                ) : (
                  <p className="text-[11px] text-slate-500 text-center">
                    {s.photoColorsNotice}
                  </p>
                )}
              </div>
            </section>

            {/* Card 2: Direct Phone Push Notifications */}
            <section
              data-settings-card="true"
              className="w-full rounded-2xl bg-white border border-sky-200/65 shadow-[0_10px_28px_-10px_rgba(2,132,199,0.14)] p-4 sm:p-5 lg:p-6 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      pushEnabled
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-600'
                        : 'bg-sky-50 border border-sky-200 text-[#0284C7]'
                    }`}
                  >
                    {pushEnabled ? (
                      <BellRing className="w-5 h-5" />
                    ) : (
                      <Bell className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0A2540]">
                      {language === 'th'
                        ? 'การแจ้งเตือนบนมือถือโดยตรง (Push Notification)'
                        : language === 'en'
                        ? 'Direct Phone Push Notifications'
                        : 'ການແຈ້ງເຕືອນເທິງມືຖືໂດຍກົງ (Push Notification)'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {language === 'th'
                        ? 'เด้งแจ้งเตือนสถานะออเดอร์ เงินคืน และข้อความแชตขึ้นหน้าจอมือถือทันที แม้ปิดเว็บไปแล้ว โดยไม่ต้องผ่านอีเมล'
                        : language === 'en'
                        ? 'Receive order status, refunds, and chat alerts directly on your phone screen without email.'
                        : 'ເດັ້ງແຈ້ງເຕືອນສະຖານະອໍເດີ້, ເງິນຄືນ ແລະ ຂໍ້ຄວາມແຊັດຂຶ້ນໜ້າຈໍມືຖືທັນທີ ເຖິງປິດເວັບໄປແລ້ວ ໂດຍບໍ່ຕ້ອງຜ່ານອີເມວ'}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                    pushEnabled
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      pushEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {pushEnabled
                      ? language === 'th'
                        ? 'เปิดใช้งานอยู่'
                        : language === 'en'
                        ? 'Active'
                        : 'ເປີດໃຊ້ງານຢູ່'
                      : language === 'th'
                      ? 'ปิดอยู่'
                      : language === 'en'
                      ? 'Off'
                      : 'ປິດຢູ່'}
                  </span>
                </span>
              </div>

              <div className="space-y-2.5">
                {iosNeedsInstall ? (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 p-3.5 text-xs text-sky-900 space-y-1">
                    <p className="font-bold">
                      {language === 'th'
                        ? 'วิธีเปิดแจ้งเตือนสำหรับ iPhone / iPad:'
                        : 'ວິທີເປີດແຈ້ງເຕືອນສຳລັບ iPhone / iPad:'}
                    </p>
                    <p className="flex flex-wrap items-center gap-1 text-slate-700">
                      <span>
                        {language === 'th' ? '1. แตะปุ่ม แชร์' : '1. ແຕະປຸ່ມ ແຊຣ໌'}
                      </span>
                      <Share className="w-3.5 h-3.5 text-sky-600 inline" />
                      <span>
                        {language === 'th'
                          ? 'ด้านล่างจอ Safari → 2. เลือก "เพิ่มไปยังหน้าจอโฮม" → 3. เปิดแอป Mini Shop จากหน้าจอโฮมแล้วกดเปิดแจ้งเตือนที่นี่'
                          : 'ດ້ານລຸ່ມຈໍ Safari → 2. ເລືອກ "ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ (Add to Home Screen)" → 3. ເປີດແອັບ Mini Shop ຈາກໜ້າຈໍຫຼັກ ແລ້ວກົດເປີດແຈ້ງເຕືອນຢູ່ບ່ອນນີ້'}
                      </span>
                    </p>
                  </div>
                ) : (
                  <div
                    className={`pt-1 ${
                      pushEnabled
                        ? 'grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5'
                        : 'flex flex-wrap items-center gap-2.5'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={pushBusy || !pushSupported}
                      onClick={handleTogglePhonePush}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        pushEnabled
                          ? 'bg-[#F0F7FF] border border-sky-200/80 hover:bg-sky-100/70 text-slate-800'
                          : 'btn-3d-blue text-white'
                      }`}
                    >
                      {pushEnabled ? (
                        <>
                          <BellOff className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {language === 'th'
                              ? 'ปิดการแจ้งเตือน'
                              : language === 'en'
                              ? 'Disable Notifications'
                              : 'ປິດການແຈ້ງເຕືອນ'}
                          </span>
                        </>
                      ) : (
                        <>
                          <BellRing className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {pushBusy
                              ? language === 'th'
                                ? 'กำลังเปิด...'
                                : 'ກຳລັງເປີດ...'
                              : language === 'th'
                              ? 'เปิดแจ้งเตือนบนมือถือ'
                              : language === 'en'
                              ? 'Enable Phone Notifications'
                              : 'ເປີດແຈ້ງເຕືອນເທິງມືຖື'}
                          </span>
                        </>
                      )}
                    </button>

                    {pushEnabled && (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={handleTestPush}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-sky-100/70 border border-[#0284C7]/40 text-[#0284C7] hover:bg-[#0284C7] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {language === 'th'
                            ? 'ทดสอบส่งแจ้งเตือน'
                            : language === 'en'
                            ? 'Send Test Alert'
                            : 'ທົດສອບສົ່ງແຈ້ງເຕືອນ'}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {pushStatusMsg && (
                  <p className="text-xs font-semibold text-sky-700">{pushStatusMsg}</p>
                )}
                {!pushSupported && !iosNeedsInstall && (
                  <p className="text-[11px] text-amber-700">
                    {getWebPushPermissionStatus() === 'unsupported'
                      ? language === 'th'
                        ? 'เบราว์เซอร์นี้ยังไม่รองรับ Web Push กรุณาเปิดผ่าน Chrome หรือ Safari'
                        : 'ບຣາວເຊີນີ້ຍັງບໍ່ຮອງຮັບ Web Push ກະລຸນາເປີດຜ່ານ Chrome ຫຼື Safari'
                      : ''}
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN (col-span-6): Account & Language */}
          <div className="md:col-span-6 flex flex-col gap-4 md:gap-5 lg:gap-6">
            <section
              data-settings-card="true"
              className="w-full rounded-2xl bg-white border border-sky-200/65 shadow-[0_10px_28px_-10px_rgba(2,132,199,0.14)] p-4 sm:p-5 lg:p-6 flex flex-col gap-3.5 sm:gap-4"
            >
              <div className="flex items-center gap-2.5 pb-3.5 border-b border-sky-100">
                <span className="w-8 h-8 rounded-lg bg-sky-100/80 text-[#0284C7] flex items-center justify-center shrink-0">
                  <UserCog className="w-4 h-4" />
                </span>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0A2540]">
                  {s.accountPrefsTitle}
                </h2>
              </div>

              {/* Row 1: Language & Currency */}
              <button
                type="button"
                data-settings-row="sky"
                onClick={onOpenLanguageCurrency}
                className="w-full flex items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#F0F7FF]/85 border border-[#0284C7]/35 hover:bg-sky-100/60 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sky-100/90 text-[#0284C7] flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0A2540]">
                      {s.languageAndCurrency}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {currentLang?.nativeLabel || 'ພາສາລາວ'} · {currencyOption.symbol}{' '}
                      {currency}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#0284C7] shrink-0" />
              </button>

              {/* Row 2: Switch Account */}
              <button
                type="button"
                data-settings-row="violet"
                onClick={onSwitchAccount}
                className="w-full flex items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#F5F8FC]/90 border border-slate-200/80 hover:border-violet-400/60 hover:bg-violet-50/50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-violet-100/80 text-violet-600 flex items-center justify-center shrink-0">
                    <RefreshCw className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0A2540]">
                      {s.switchAccount}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {s.switchAccountDesc}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-violet-600 shrink-0" />
              </button>

              {/* Row 3: Log Out */}
              <button
                type="button"
                data-settings-row="danger"
                onClick={onLogout}
                className="w-full flex items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-rose-50/85 border border-rose-300/60 hover:bg-rose-100/80 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-rose-600 text-white shadow-sm flex items-center justify-center shrink-0">
                    <LogOut className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-rose-700">
                      {s.logout}
                    </p>
                    <p className="text-xs text-rose-600/80 truncate">
                      {s.logoutDesc}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-rose-600 shrink-0" />
              </button>
            </section>
          </div>
        </div>
      </div>

      {/* Subtle Footer Strip (Desktop & iPad) */}
      <footer
        data-settings-footer="true"
        className="hidden md:block w-full border-t border-sky-200/60 bg-white/75 backdrop-blur-md"
      >
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500">© 2026 Mini Shop Laos</span>
          <span className="font-mono-tabular text-[11px] font-bold tracking-wider text-[#0284C7]">
            SETTINGS &amp; PREFERENCES
          </span>
        </div>
      </footer>
    </div>
  );
};
