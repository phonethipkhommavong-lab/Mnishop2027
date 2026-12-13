import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { HERO_BANNER_URL, STORE_LOGO_URL } from '../data/products';

interface SplashAdModalProps {
  open: boolean;
  sessionKey?: number;
  language?: AppLanguage;
  onClose: () => void;
  onViewPromotions?: () => void;
}

const SPLASH_COPY: Record<
  AppLanguage,
  {
    ariaLabel: string;
    skipPrefix: string;
    secUnit: string;
    kicker: string;
    headline: string;
    ctaLabel: string;
  }
> = {
  lo: {
    ariaLabel: 'ໂຄສະນາໂປຣໂມຊັນ Mini Shop',
    skipPrefix: 'ຂ້າມໂຄສະນາ',
    secUnit: 'ວິ',
    kicker: 'ໂປຣໂມຊັນພິເສດ Mini Shop',
    headline: 'ຫຼຸດສູງສຸດ 15% & ໂປຣໂມຊັນ ຊື້ 1 ແຖມ 1',
    ctaLabel: 'ເບິ່ງໂປຣໂມຊັນ',
  },
  th: {
    ariaLabel: 'โฆษณาโปรโมชั่น Mini Shop',
    skipPrefix: 'ข้ามโฆษณา',
    secUnit: 'วิ',
    kicker: 'โปรโมชั่นพิเศษ Mini Shop',
    headline: 'ลดสูงสุด 15% & โปรโมชั่น ซื้อ 1 แถม 1',
    ctaLabel: 'ดูโปรโมชั่น',
  },
  en: {
    ariaLabel: 'Mini Shop Promotional Ad',
    skipPrefix: 'Skip',
    secUnit: 's',
    kicker: 'Mini Shop Special Promotion',
    headline: 'Up to 15% OFF & Buy 1 Get 1 Free Deals',
    ctaLabel: 'View Promos',
  },
  zh: {
    ariaLabel: 'Mini Shop 促销广告',
    skipPrefix: '跳过广告',
    secUnit: '秒',
    kicker: 'Mini Shop 限时特惠',
    headline: '全场最高立减 15% 及买一送一特惠',
    ctaLabel: '查看优惠',
  },
};

export const SplashAdModal: React.FC<SplashAdModalProps> = ({
  open,
  sessionKey = 0,
  language = 'lo',
  onClose,
  onViewPromotions,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(3);
  const [barStarted, setBarStarted] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setBarStarted(false);
      return;
    }

    setSecondsLeft(3);
    setBarStarted(false);

    const rafId = window.requestAnimationFrame(() => {
      setBarStarted(true);
    });

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const closeTimer = window.setTimeout(() => {
      onCloseRef.current();
    }, 3000);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(interval);
      window.clearTimeout(closeTimer);
    };
  }, [open, sessionKey]);

  if (!open) return null;

  const copy = SPLASH_COPY[language];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.ariaLabel}
    >
      <div className="w-full max-w-2xl rounded-3xl bg-white border border-sky-200 shadow-2xl overflow-hidden">
        <div className="relative aspect-[16/9] w-full bg-sky-50 overflow-hidden">
          <img
            src={HERO_BANNER_URL}
            alt="Mini Shop Promotion"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0C4A6E]/85 via-[#0C4A6E]/25 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-sky-950 text-xs font-semibold shadow-sm transition-colors whitespace-nowrap"
          >
            <span className="font-mono-tabular">
              {copy.skipPrefix} ({secondsLeft} {copy.secUnit})
            </span>
            <X className="w-3.5 h-3.5 shrink-0" />
          </button>

          <div className="absolute bottom-5 left-5 right-5 sm:left-6 sm:right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={STORE_LOGO_URL}
                alt="Mini Shop"
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-white shadow-md shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-sky-200 font-medium truncate">
                  {copy.kicker}
                </p>
                <h2 className="font-display text-lg sm:text-2xl font-bold leading-snug">
                  {copy.headline}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onViewPromotions) {
                  onViewPromotions();
                } else {
                  onClose();
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <span>{copy.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Smooth 3-second countdown bar */}
        <div className="h-1.5 w-full bg-sky-100 overflow-hidden">
          <div
            className="h-full bg-sky-600 transition-[width] ease-linear"
            style={{
              width: barStarted ? '100%' : '0%',
              transitionDuration: barStarted ? '3000ms' : '0ms',
            }}
          />
        </div>
      </div>
    </div>
  );
};
