import React from 'react';
import { Menu } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { BackReturnButton } from './BackReturnButton';

interface NavbarProps {
  cartCount: number;
  activeOrderCount?: number;
  unreadNotificationCount?: number;
  cartPulseKey?: number;
  language: AppLanguage;
  onOpenDrawer: () => void;
  onGoHome: () => void;
  onGoBack: () => void;
  onOpenCart: () => void;
  customerName?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  activeOrderCount = 0,
  unreadNotificationCount = 0,
  cartPulseKey = 0,
  language,
  onOpenDrawer,
  onGoHome,
  onGoBack,
  onOpenCart,
  customerName,
}) => {
  const t = TRANSLATIONS[language];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-sky-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: 3-Line Menu Button (≡) + Mini Shop Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label={t.openMenuAria}
            className="relative w-10 h-10 rounded-xl bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-sky-200 flex items-center justify-center text-sky-800 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Menu className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center border border-white shadow-xs">
                {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="text-left min-w-0 focus-visible:outline-2 focus-visible:outline-sky-600 rounded-xl px-1"
          >
            <p className="text-[11px] text-slate-400 leading-tight truncate max-w-[140px] sm:max-w-[210px]">
              {customerName ? `${t.welcomeUser} · ${customerName}` : t.welcomeUser}
            </p>
            <p className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 leading-tight">
              Mini Shop
            </p>
          </button>
        </div>

        {/* Right: Single-Step Back Return Button + Shopping Bag */}
        <div className="flex items-center gap-2 shrink-0">
          <BackReturnButton
            compact
            onClick={onGoBack}
            label={t.backBtn}
          />

          <button
            id="navbar-cart-button"
            key={cartPulseKey > 0 ? `cart-pop-${cartPulseKey}` : 'cart-idle'}
            type="button"
            onClick={onOpenCart}
            aria-label={`${t.myCartTitle} (${cartCount})`}
            className={`relative w-10 h-10 rounded-full bg-white hover:bg-sky-50 border border-slate-200/80 flex items-center justify-center text-slate-700 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600 ${
              cartPulseKey > 0 ? 'animate-cart-pop border-sky-400 ring-2 ring-sky-200' : ''
            }`}
          >
            <img
              src="/assets/aistudio/images__1__a9da8bee.jpg"
              alt={t.myCartTitle}
              referrerPolicy="no-referrer"
              className="w-6 h-6 object-contain mix-blend-multiply"
            />
            {cartCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow-xs">
                {cartCount}
              </span>
            ) : activeOrderCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow-xs">
                {activeOrderCount}
              </span>
            ) : null}
            {cartCount > 0 && activeOrderCount > 0 && (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-orange-500 border-2 border-white"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
