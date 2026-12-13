import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Camera, X, ArrowRight, Package } from 'lucide-react';
import { AppLanguage, Product } from '../types/shop';
import {
  TRANSLATIONS,
  getLocalizedCategoryLabel,
  getLocalizedProductName,
} from '../i18n/translations';
import { RedDiscountBadge } from './RedDiscountBadge';
import { getProductStoreMeta } from '../data/storeReviews';
import { useCurrency } from '../context/CurrencyContext';

interface TopSearchBarProps {
  products: Product[];
  language: AppLanguage;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSubmitSearch: () => void;
  onSelectProduct: (product: Product) => void;
  onOpenImageScan: () => void;
}

export const TopSearchBar: React.FC<TopSearchBarProps> = ({
  products,
  language,
  searchQuery,
  onSearchChange,
  onSubmitSearch,
  onSelectProduct,
  onOpenImageScan,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = TRANSLATIONS[language];
  const { formatPrice } = useCurrency();

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const quickMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const meta = getProductStoreMeta(p, language);
        return (
          p.name.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          (p.nameTh && p.nameTh.toLowerCase().includes(q)) ||
          (p.nameZh && p.nameZh.toLowerCase().includes(q)) ||
          meta.storeName.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q) ||
          p.promotion.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [products, searchQuery, language]);

  const showDropdown = isFocused && searchQuery.trim().length > 0;

  return (
    <div className="bg-white/95 border-b border-sky-100 relative z-20">
      <div
        ref={containerRef}
        className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 relative"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setIsFocused(false);
            onSubmitSearch();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setIsFocused(true)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setIsFocused(true);
              }}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchBtn}
              className="w-full h-10 pl-10 pr-9 text-xs sm:text-sm bg-[#F6FBFE] border border-sky-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-100 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                aria-label="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="hidden sm:inline-flex h-10 items-center gap-1.5 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>{t.searchBtn}</span>
          </button>

          <button
            type="button"
            onClick={onOpenImageScan}
            className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-[#0E7490] bg-[#ECFEFF] hover:bg-[#CFFAFE] border border-[#A5F3FC] rounded-xl transition-colors whitespace-nowrap shrink-0"
            aria-label={t.scanBtn}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{t.scanBtn}</span>
          </button>
        </form>

        {showDropdown && (
          <div className="absolute left-4 right-4 sm:left-6 sm:right-6 top-full mt-1 bg-white border border-sky-200 rounded-2xl shadow-xl overflow-hidden z-40">
            {quickMatches.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs sm:text-sm text-slate-600">
                  {t.noSearchMatch} "{searchQuery}"
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsFocused(false);
                    onOpenImageScan();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{t.tryImageScan}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-sky-50">
                {quickMatches.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      setIsFocused(false);
                      onSelectProduct(product);
                    }}
                    className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-sky-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#EEF2F6] overflow-hidden shrink-0">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={getLocalizedProductName(product, language)}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                          {getLocalizedProductName(product, language)}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {getProductStoreMeta(product, language).storeName} ·{' '}
                          {getLocalizedCategoryLabel(product.category, language)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <RedDiscountBadge discountPercent={product.discountPercent} />
                      <span className="font-mono-tabular text-xs sm:text-sm font-bold text-[#0891B2]">
                        {formatPrice(product.price)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setIsFocused(false);
                    onSubmitSearch();
                  }}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-sky-700 bg-[#F6FBFE] hover:bg-sky-50 text-center transition-colors"
                >
                  {t.seeAllSearchResults}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
