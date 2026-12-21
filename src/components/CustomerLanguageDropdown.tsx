import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { LANGUAGE_OPTIONS } from '../i18n/translations';

interface CustomerLanguageDropdownProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  compact?: boolean;
}

const ARIA_LABELS: Record<AppLanguage, string> = {
  lo: 'ເລືອກພາສາ',
  th: 'เลือกภาษา',
  en: 'Select language',
  zh: '选择语言',
};

export const CustomerLanguageDropdown: React.FC<CustomerLanguageDropdownProps> = ({
  language,
  onChangeLanguage,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];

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
        className={`ms-lang-trigger inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full bg-[#F0F7FF] hover:bg-[#E6F2FF] border border-[#7DD3FC]/90 text-[#0284C7] shadow-xs transition-transform duration-150 ease-out active:scale-[0.97] cursor-pointer whitespace-nowrap ${
          open ? 'ring-2 ring-[#0284C7]/25' : ''
        }`}
      >
        <Globe className="w-4 h-4 text-[#0284C7] shrink-0" />
        <span className="text-[15px] leading-none" aria-hidden="true">
          {currentOption.flag}
        </span>
        <span
          className={`text-xs font-bold tracking-wide ${
            compact ? 'hidden sm:inline' : 'inline'
          }`}
        >
          {currentOption.code.toUpperCase()}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#0284C7] shrink-0 transition-transform duration-150 ease-out ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ARIA_LABELS[language]}
          className="ms-lang-menu ms-lang-menu-in absolute right-0 top-full mt-2 w-44 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_18px_42px_-12px_rgba(2,132,199,0.28)] py-1.5 z-50"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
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
                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? 'ms-lang-item-active bg-[#E6F2FF] text-[#0284C7] font-bold'
                    : 'ms-lang-item text-[#0F172A] hover:bg-[#F0F7FF] hover:text-[#0284C7] font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base leading-none shrink-0" aria-hidden="true">
                    {opt.flag}
                  </span>
                  <span className="truncate">{opt.nativeLabel}</span>
                </span>
                {isSelected && (
                  <Check className="w-4 h-4 text-[#0284C7] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
