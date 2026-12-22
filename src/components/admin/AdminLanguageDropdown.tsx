import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { AppLanguage } from '../../types/shop';

export interface AdminLangOption {
  code: AppLanguage;
  shortLabel: string;
  nativeLabel: string;
}

export const ADMIN_LANG_OPTIONS: AdminLangOption[] = [
  { code: 'lo', shortLabel: 'ລາວ', nativeLabel: 'ພາສາລາວ' },
  { code: 'th', shortLabel: 'ไทย', nativeLabel: 'ภาษาไทย' },
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English' },
  { code: 'zh', shortLabel: '中文', nativeLabel: '中文' },
];

const ARIA_LABELS: Record<AppLanguage, string> = {
  lo: 'ເລືອກພາສາ',
  th: 'เลือกภาษา',
  en: 'Select language',
  zh: '选择语言',
};

/**
 * Crisp inline SVG country flags so flags render identically across
 * Windows, macOS, Linux, iOS, and Android (no emoji fallback letters like "LA"/"TH").
 */
export const CountryFlagIcon: React.FC<{
  code: AppLanguage;
  className?: string;
}> = ({ code, className = 'w-5 h-3.5' }) => {
  switch (code) {
    case 'lo':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className={`${className} rounded-[3px] shrink-0 shadow-[0_0_0_1px_rgba(15,23,42,0.12)]`}
        >
          <rect width="24" height="16" fill="#CE1126" />
          <rect y="4" width="24" height="8" fill="#002868" />
          <circle cx="12" cy="8" r="3" fill="#FFFFFF" />
        </svg>
      );
    case 'th':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className={`${className} rounded-[3px] shrink-0 shadow-[0_0_0_1px_rgba(15,23,42,0.12)]`}
        >
          <rect width="24" height="16" fill="#A51931" />
          <rect y="2.667" width="24" height="10.666" fill="#F4F5F8" />
          <rect y="5.333" width="24" height="5.334" fill="#2D2A4A" />
        </svg>
      );
    case 'en':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className={`${className} rounded-[3px] shrink-0 shadow-[0_0_0_1px_rgba(15,23,42,0.12)]`}
        >
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0 L24 16 M24 0 L0 16" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M0 0 L24 16 M24 0 L0 16" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M12 0 V16 M0 8 H24" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12 0 V16 M0 8 H24" stroke="#C8102E" strokeWidth="2.6" />
        </svg>
      );
    case 'zh':
      return (
        <svg
          viewBox="0 0 24 16"
          aria-hidden="true"
          className={`${className} rounded-[3px] shrink-0 shadow-[0_0_0_1px_rgba(15,23,42,0.12)]`}
        >
          <rect width="24" height="16" fill="#DE2910" />
          <polygon
            points="5,2.4 5.7,4.5 7.9,4.5 6.1,5.8 6.8,7.9 5,6.6 3.2,7.9 3.9,5.8 2.1,4.5 4.3,4.5"
            fill="#FFDE00"
          />
          <circle cx="9.6" cy="2.6" r="0.7" fill="#FFDE00" />
          <circle cx="11.2" cy="4.2" r="0.7" fill="#FFDE00" />
          <circle cx="11.2" cy="6.4" r="0.7" fill="#FFDE00" />
          <circle cx="9.6" cy="8.0" r="0.7" fill="#FFDE00" />
        </svg>
      );
  }
};

interface AdminLanguageDropdownProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  isDark?: boolean;
  compact?: boolean;
}

export const AdminLanguageDropdown: React.FC<AdminLanguageDropdownProps> = ({
  language,
  onChangeLanguage,
  isDark = false,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentOption =
    ADMIN_LANG_OPTIONS.find((opt) => opt.code === language) ||
    ADMIN_LANG_OPTIONS[0];

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${ARIA_LABELS[language]}: ${currentOption.nativeLabel}`}
        title={currentOption.nativeLabel}
        className={`admin-shimmer-item inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full border text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.97] ${
          isDark
            ? open
              ? 'bg-[#123052] border-cyan-400 text-white ring-2 ring-cyan-400/25'
              : 'bg-[#0C213D]/95 border-cyan-400/35 text-cyan-100 hover:bg-[#123052]'
            : open
            ? 'bg-[#ECFAFC] border-[#0E8AA6] text-[#0E7C94] ring-2 ring-cyan-400/25 shadow-xs'
            : 'bg-white/95 border-cyan-200/90 text-[#0B2533] hover:bg-[#ECFAFC] hover:border-[#38BDD2] shadow-xs'
        }`}
      >
        <Globe
          className={`w-3.5 h-3.5 shrink-0 ${
            isDark ? 'text-cyan-300' : 'text-[#0E8AA6]'
          }`}
        />
        <CountryFlagIcon code={currentOption.code} className="w-5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>
          {currentOption.shortLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isDark ? 'text-cyan-300' : 'text-[#0E8AA6]'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ARIA_LABELS[language]}
          className={`absolute right-0 top-full mt-2 w-48 max-w-[calc(100vw-1.5rem)] rounded-2xl border py-1.5 z-50 shadow-2xl ${
            isDark
              ? 'bg-[#0C213D] border-cyan-400/35 text-slate-100 shadow-[0_20px_48px_-12px_rgba(2,6,23,0.85)]'
              : 'bg-white border-cyan-200/90 text-[#0F172A] shadow-[0_18px_42px_-12px_rgba(14,116,144,0.28)]'
          }`}
        >
          {ADMIN_LANG_OPTIONS.map((opt) => {
            const isSelected = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChangeLanguage(opt.code);
                  setOpen(false);
                }}
                className={`admin-shimmer-item w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs sm:text-sm cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-cyan-500/20 text-cyan-200 font-bold'
                      : 'bg-[#ECFAFC] text-[#0E7C94] font-bold'
                    : isDark
                    ? 'text-slate-200 hover:bg-slate-800/80 font-medium'
                    : 'text-[#0F172A] hover:bg-[#F3FBFD] hover:text-[#0E7C94] font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CountryFlagIcon code={opt.code} className="w-5.5 h-3.5" />
                  <span className="truncate">{opt.nativeLabel}</span>
                </span>
                {isSelected && (
                  <Check
                    className={`w-4 h-4 shrink-0 ${
                      isDark ? 'text-cyan-300' : 'text-[#0E8AA6]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
