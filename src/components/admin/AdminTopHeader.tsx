import React, { useEffect, useRef, useState } from 'react';
import { Globe, LogOut, Moon, RefreshCw, Settings, Sun } from 'lucide-react';
import { AppLanguage } from '../../types/shop';
import { AppThemeMode } from '../SettingsView';
import { LOGO_ADMIN_MSHOP_URL } from '../../data/brandLogos';
import { ADMIN_LANG_OPTIONS, CountryFlagIcon } from './AdminLanguageDropdown';

interface AdminTopHeaderProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: AppThemeMode;
  onToggleThemeMode: () => void;
  roleLabel: string;
  displayName: string;
  adminId: string;
  isRefreshing: boolean;
  onRefresh: () => void;
  onLogout: () => void;
}

export const AdminTopHeader: React.FC<AdminTopHeaderProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  roleLabel,
  displayName,
  adminId,
  isRefreshing,
  onRefresh,
  onLogout,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const isDark = themeMode === 'dark';

  useEffect(() => {
    if (!isSettingsOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        menuContainerRef.current &&
        target &&
        !menuContainerRef.current.contains(target)
      ) {
        setIsSettingsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSettingsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSettingsOpen]);

  const labels =
    language === 'th'
      ? {
          refresh: 'รีเฟรชข้อมูล',
          settings: 'ตั้งค่า',
          settingsTitle: 'ตั้งค่าระบบแอดมิน',
          languageLabel: 'เปลี่ยนภาษา',
          themeLabel: 'สีหน้าจอ / ธีม',
          themeDark: 'โหมดมืด (Dark)',
          themeLight: 'โหมดสว่าง (Light)',
          logout: 'ออกจากระบบ',
        }
      : language === 'en'
      ? {
          refresh: 'Refresh Data',
          settings: 'Settings',
          settingsTitle: 'Admin Settings',
          languageLabel: 'Language',
          themeLabel: 'Display Theme',
          themeDark: 'Dark Mode',
          themeLight: 'Light Mode',
          logout: 'Logout',
        }
      : language === 'zh'
      ? {
          refresh: '刷新数据',
          settings: '设置',
          settingsTitle: '管理员设置',
          languageLabel: '切换语言',
          themeLabel: '主题 / 配色',
          themeDark: '深色模式 (Dark)',
          themeLight: '浅色模式 (Light)',
          logout: '退出登录',
        }
      : {
          refresh: 'ໂຫຼດຂໍ້ມູນໃໝ່',
          settings: 'ຕັ້ງຄ່າ',
          settingsTitle: 'ຕັ້ງຄ່າລະບົບແອັດມິນ',
          languageLabel: 'ປ່ຽນພາສາ',
          themeLabel: 'ສີໜ້າຈໍ / ທີມ',
          themeDark: 'ໂໝດມືດ (Dark)',
          themeLight: 'ໂໝດສະຫວ່າງ (Light)',
          logout: 'ອອກຈາກລະບົບ',
        };

  return (
    <header
      className={`sticky top-0 z-40 w-full backdrop-blur-2xl border-b transition-colors ${
        isDark
          ? 'bg-[#07192D]/95 border-cyan-400/25 shadow-[0_8px_28px_-10px_rgba(2,6,23,0.75)]'
          : 'bg-white/95 border-cyan-200/70 shadow-[0_8px_28px_-12px_rgba(14,124,148,0.16)]'
      }`}
    >
      {/* Signature 4px Aqua-Cyan Brand Accent Strip with Shimmer */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#9EE7ED] via-[#31B2C7] to-[#0E7C94] admin-accent-bar-shimmer"
      />
      <div className="w-full px-3 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-2.5 flex-nowrap">
        {/* Top-Left: Clean Brand Identity Only (zero buttons on left) */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center overflow-visible">
            <img
              src={LOGO_ADMIN_MSHOP_URL}
              alt="AD Mshop Admin"
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <p
                className={`font-display text-sm sm:text-base font-extrabold leading-tight truncate ${
                  isDark ? 'text-white' : 'text-[#0B2533]'
                }`}
              >
                AD Mshop Admin
              </p>
              <span className="admin-badge-shimmer inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-[#0E8AA6] to-[#2EB3C9] text-white shrink-0 shadow-xs">
                {roleLabel}
              </span>
            </div>
            <p
              className={`text-[11px] font-mono-tabular truncate ${
                isDark ? 'text-cyan-200/80' : 'text-[#3F6275]'
              }`}
            >
              {displayName} · ID: {adminId}
            </p>
          </div>
        </div>

        {/* Top-Right: Grouped Utility Controls [Refresh] + [Settings Gear Dropdown] */}
        <div
          ref={menuContainerRef}
          className="relative flex items-center gap-2 shrink-0"
        >
          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title={labels.refresh}
            aria-label={labels.refresh}
            className={`admin-shimmer-item w-10 h-10 rounded-full flex items-center justify-center border active:scale-[0.94] disabled:opacity-70 shrink-0 cursor-pointer ${
              isDark
                ? 'bg-slate-900/90 border-cyan-400/30 text-cyan-300 hover:bg-slate-800 hover:border-cyan-400/60'
                : 'bg-gradient-to-br from-white via-[#ECFAFC] to-[#D4F0F5] border-white ring-1 ring-cyan-200/80 text-[#0E7C94] hover:to-[#BEE8F0] shadow-xs'
            }`}
          >
            <RefreshCw
              className={`w-4 h-4 stroke-[2.5] ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
          </button>

          {/* Settings Gear Button (Top-Rightmost) */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            title={labels.settings}
            aria-label={labels.settings}
            aria-haspopup="menu"
            aria-expanded={isSettingsOpen}
            className={`admin-shimmer-item w-10 h-10 rounded-full flex items-center justify-center border active:scale-[0.94] shrink-0 cursor-pointer ${
              isSettingsOpen
                ? 'bg-[#0E8AA6] border-[#0E8AA6] text-white shadow-md shadow-cyan-700/30'
                : isDark
                ? 'bg-slate-900/90 border-cyan-400/30 text-slate-200 hover:bg-slate-800 hover:border-cyan-400/60'
                : 'bg-white border-cyan-200 text-[#0B2533] hover:bg-cyan-50 shadow-xs'
            }`}
          >
            <Settings
              className={`w-4 h-4 stroke-[2.3] transition-transform duration-200 ${
                isSettingsOpen ? 'rotate-45' : ''
              }`}
            />
          </button>

          {/* Settings Dropdown Menu (3 items: Language Switcher, Theme Toggle, Logout) */}
          {isSettingsOpen && (
            <div
              role="menu"
              aria-label={labels.settingsTitle}
              className={`absolute right-0 top-full mt-2.5 w-[min(18.5rem,calc(100vw-1.5rem))] rounded-2xl border p-3.5 shadow-2xl backdrop-blur-2xl z-50 space-y-3 ${
                isDark
                  ? 'bg-[#081F33]/98 border-cyan-400/30 text-slate-100 shadow-[0_20px_50px_-12px_rgba(2,6,23,0.85)]'
                  : 'bg-white/98 border-cyan-200/90 text-[#0B2533] shadow-[0_20px_50px_-12px_rgba(14,124,148,0.24)]'
              }`}
            >
              {/* Menu Title */}
              <div
                className={`flex items-center justify-between pb-2 border-b ${
                  isDark ? 'border-cyan-400/20' : 'border-cyan-100'
                }`}
              >
                <span className="text-xs font-extrabold tracking-wide flex items-center gap-1.5">
                  <Settings className={`w-3.5 h-3.5 ${isDark ? 'text-cyan-300' : 'text-[#0E7C94]'}`} />
                  <span>{labels.settingsTitle}</span>
                </span>
                <span
                  className={`text-[10px] font-mono-tabular px-2 py-0.5 rounded-full ${
                    isDark
                      ? 'bg-[#0A2238] text-cyan-300 border border-cyan-400/25'
                      : 'bg-[#EAF8FA] text-[#0E7C94] border border-cyan-200/80'
                  }`}
                >
                  {adminId}
                </span>
              </div>

              {/* 1. Language Switcher (Always visible on both Mobile & Desktop) */}
              <div className="space-y-1.5">
                <div
                  className={`flex items-center gap-1.5 text-[11px] font-bold ${
                    isDark ? 'text-cyan-200/90' : 'text-[#3F6275]'
                  }`}
                >
                  <Globe className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-cyan-300' : 'text-[#0E7C94]'}`} />
                  <span>{labels.languageLabel}</span>
                </div>
                <div
                  className={`grid grid-cols-4 gap-1 p-1 rounded-xl border ${
                    isDark
                      ? 'bg-[#0A2238] border-cyan-400/25'
                      : 'bg-[#EAF8FA] border-cyan-200/80'
                  }`}
                >
                  {ADMIN_LANG_OPTIONS.map((opt) => {
                    const active = language === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => onChangeLanguage(opt.code)}
                        className={`admin-shimmer-item py-2 px-1 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                          active
                            ? 'bg-[#0E8AA6] text-white shadow-xs'
                            : isDark
                            ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            : 'text-slate-700 hover:bg-white hover:text-[#0E7C94]'
                        }`}
                      >
                        <CountryFlagIcon code={opt.code} className="w-5 h-3.5" />
                        <span>{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Theme / Dark-Light Mode Switch */}
              <button
                type="button"
                role="menuitem"
                onClick={onToggleThemeMode}
                className={`admin-shimmer-item w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border cursor-pointer ${
                  isDark
                    ? 'bg-slate-900/75 border-slate-700/80 hover:bg-slate-800 text-slate-100'
                    : 'bg-cyan-50/70 border-cyan-200/70 hover:bg-cyan-100/70 text-[#0A2540]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isDark
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-cyan-500/15 text-[#0E7C94]'
                    }`}
                  >
                    {isDark ? (
                      <Moon className="w-4 h-4" />
                    ) : (
                      <Sun className="w-4 h-4" />
                    )}
                  </span>
                  <span className="text-left min-w-0">
                    <span className="block text-xs font-bold leading-tight">
                      {labels.themeLabel}
                    </span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        isDark ? 'text-cyan-300' : 'text-slate-500'
                      }`}
                    >
                      {isDark ? labels.themeDark : labels.themeLight}
                    </span>
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                    isDark ? 'bg-[#0E8AA6] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </span>
              </button>

              {/* 3. Logout Button */}
              <div
                className={`pt-2 border-t ${
                  isDark ? 'border-slate-700/80' : 'border-cyan-100'
                }`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsSettingsOpen(false);
                    onLogout();
                  }}
                  className="admin-shimmer-item w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white btn-3d-red cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{labels.logout}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
