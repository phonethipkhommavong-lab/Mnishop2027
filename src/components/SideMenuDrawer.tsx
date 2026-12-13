import React from 'react';
import {
  User,
  Bell,
  Headphones,
  Globe,
  FileText,
  LogOut,
  ArrowLeftRight,
  ChevronRight,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { LANGUAGE_OPTIONS, TRANSLATIONS } from '../i18n/translations';
import { useCurrency } from '../context/CurrencyContext';
import { BackReturnButton } from './BackReturnButton';

export type DrawerSection =
  | 'profile'
  | 'notifications'
  | 'support'
  | 'language'
  | 'terms';

interface SideMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  onSelectSection: (section: DrawerSection) => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
  customerName?: string;
  customerPhone?: string;
  customerAvatarUrl?: string;
  customerAvatarFrameColor?: string;
  notificationCount?: number;
}

export const SideMenuDrawer: React.FC<SideMenuDrawerProps> = ({
  open,
  onClose,
  language,
  onSelectSection,
  onSwitchAccount,
  onLogout,
  customerName,
  customerPhone,
  customerAvatarUrl,
  customerAvatarFrameColor,
  notificationCount = 0,
}) => {
  const { currency, currencyOption } = useCurrency();

  if (!open) return null;

  const t = TRANSLATIONS[language];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-[#0C4A6E]/35 backdrop-blur-xs touch-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.menuDrawerTitle}
      onClick={onClose}
    >
      {/* Half-screen left drawer sliding in from left to right */}
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-[62vw] min-w-[272px] max-w-[360px] h-full bg-white border-r border-sky-100 shadow-2xl flex flex-col justify-between overflow-hidden touch-auto"
      >
        {/* Top Header + Scrollable Menu Choices */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="px-4 py-3.5 border-b border-sky-100 bg-[#F6FBFE] flex items-center justify-between gap-2 sticky top-0 z-10">
            <p className="font-display text-sm sm:text-base font-bold text-sky-950 truncate">
              {t.menuDrawerTitle}
            </p>
            <BackReturnButton compact label={t.backBtn} onClick={onClose} />
          </div>

          {/* Customer mini summary */}
          {customerName && (
            <div className="px-4 py-3.5 border-b border-sky-50 bg-white flex items-center gap-3">
              <div
                style={
                  customerAvatarFrameColor && customerAvatarFrameColor !== 'none'
                    ? { borderColor: customerAvatarFrameColor }
                    : undefined
                }
                className={`w-10 h-10 aspect-square rounded-xl shrink-0 transition-all ${
                  customerAvatarFrameColor && customerAvatarFrameColor !== 'none'
                    ? `border-[2.5px] p-[1.5px] bg-white ${
                        customerAvatarFrameColor === '#FFFFFF' ? 'ring-1 ring-slate-200' : ''
                      }`
                    : 'border border-sky-200 bg-sky-50'
                }`}
              >
                <div className="w-full h-full rounded-[8px] overflow-hidden bg-sky-50 flex items-center justify-center text-sky-600">
                  {customerAvatarUrl ? (
                    <img
                      src={customerAvatarUrl}
                      alt={customerName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {customerName}
                </p>
                {customerPhone && (
                  <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5 truncate">
                    {customerPhone}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Main Menu Choices */}
          <nav className="p-2.5 space-y-1" aria-label={t.menuDrawerTitle}>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectSection('profile');
              }}
              className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <User className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">{t.menuProfile}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectSection('notifications');
              }}
              className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">{t.menuNotifications}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {notificationCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-tabular">
                    {notificationCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectSection('support');
              }}
              className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Headphones className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">{t.menuSupport}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectSection('language');
              }}
              className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">{t.menuChangeLanguage}</span>
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 shrink-0">
                <span>
                  {LANGUAGE_OPTIONS.find((l) => l.code === language)?.flag}
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-sky-50 border border-sky-200 font-mono-tabular text-[10px]">
                  {currencyOption.symbol} {currency}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectSection('terms');
              }}
              className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">{t.menuTerms}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <div className="my-1.5 border-t border-sky-100 pt-1.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchAccount();
                }}
                className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-sky-900 hover:bg-sky-50 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ArrowLeftRight className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="truncate">{t.menuSwitchAccount}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="w-full px-3 py-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="truncate">{t.menuLogout}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-rose-300 shrink-0" />
              </button>
            </div>
          </nav>
        </div>
      </aside>
    </div>
  );
};
