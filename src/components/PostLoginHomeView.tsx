import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ShoppingCart,
  CreditCard,
  Star,
  Store,
  ArrowUp,
} from 'lucide-react';
import {
  AppLanguage,
  CollectionFilter,
  Product,
  ProductCategory,
  ProductSize,
  ProductVariant,
  StoreProfile,
} from '../types/shop';
import { CATEGORIES } from '../data/products';
import {
  TRANSLATIONS,
  getLocalizedCategoryLabel,
  getLocalizedProductName,
} from '../i18n/translations';
import {
  PromoCollectionLogo,
  BestSellerCollectionLogo,
  TrendingCollectionLogo,
  NewArrivalCollectionLogo,
} from './CollectionLogos';
import { RedDiscountBadge } from './RedDiscountBadge';
import { ProductMediaBox } from './ProductMediaBox';
import { getProductStoreMeta } from '../data/storeReviews';
import { useCurrency } from '../context/CurrencyContext';

const MIN_SLIDE_DISCOUNT_PERCENT = 30;
const MAX_SLIDES_PER_WINDOW = 10;
const ROTATION_INTERVAL_MS = 15 * 60 * 1000; // Rotate every 15 minutes across 24 hours

const SLIDE_GRADIENTS = [
  'from-[#0284C7] via-[#06B6D4] to-[#2DD4BF]',
  'from-[#0369A1] via-[#0284C7] to-[#38BDF8]',
  'from-[#0E7490] via-[#0891B2] to-[#14B8A6]',
  'from-[#1D4ED8] via-[#0284C7] to-[#06B6D4]',
  'from-[#0F766E] via-[#0D9488] to-[#2DD4BF]',
];

const ROTATION_COPY: Record<
  AppLanguage,
  {
    rotatesEvery15m: (minsLeft: number) => string;
    poolCount: (shown: number, total: number) => string;
  }
> = {
  lo: {
    rotatesEvery15m: (mins) => `ປ່ຽນຮອບທຸກ 15 ນາທີ (${mins} ນາທີ)`,
    poolCount: (shown, total) => `${shown}/${total} ລາຍການ 30%+`,
  },
  th: {
    rotatesEvery15m: (mins) => `เปลี่ยนทุก 15 นาที (อีก ${mins} นาที)`,
    poolCount: (shown, total) => `${shown}/${total} รายการ 30%+`,
  },
  en: {
    rotatesEvery15m: (mins) => `Rotates every 15m (${mins}m left)`,
    poolCount: (shown, total) => `${shown}/${total} deals 30%+`,
  },
  zh: {
    rotatesEvery15m: (mins) => `每15分钟轮换（剩${mins}分钟）`,
    poolCount: (shown, total) => `${shown}/${total} 件30%+特惠`,
  },
};

function isStorePromoActiveToday(store: StoreProfile, todayKey: string): boolean {
  const promo = store.promotion;
  if (!promo || !promo.discountPercent || promo.discountPercent <= 0) return false;
  if (promo.startDate && todayKey < promo.startDate) return false;
  if (promo.endDate && todayKey > promo.endDate) return false;
  return true;
}

interface EligiblePromoCandidate {
  product: Product;
  storeName: string;
  storeId: string;
  effectiveDiscount: number;
  promoLabel: string;
}

/**
 * Interleave eligible 30%+ deals fairly across categories (menus) and stores
 * so every menu & store rotates evenly throughout the 24-hour 15-minute windows.
 */
function interleaveEligibleByCategory(
  items: EligiblePromoCandidate[]
): EligiblePromoCandidate[] {
  const byCategory = new Map<string, EligiblePromoCandidate[]>();
  items.forEach((item) => {
    const bucket = byCategory.get(item.product.category) || [];
    bucket.push(item);
    byCategory.set(item.product.category, bucket);
  });

  // Within each category, sort highest discount first then spread across stores
  const categoryQueues = Array.from(byCategory.values()).map((bucket) => {
    const sorted = [...bucket].sort((a, b) => {
      if (b.effectiveDiscount !== a.effectiveDiscount) {
        return b.effectiveDiscount - a.effectiveDiscount;
      }
      return a.product.id.localeCompare(b.product.id);
    });
    const byStore = new Map<string, EligiblePromoCandidate[]>();
    sorted.forEach((it) => {
      const list = byStore.get(it.storeId) || [];
      list.push(it);
      byStore.set(it.storeId, list);
    });
    const storeQueues = Array.from(byStore.values());
    const spread: EligiblePromoCandidate[] = [];
    let added = true;
    while (added) {
      added = false;
      for (const q of storeQueues) {
        const next = q.shift();
        if (next) {
          spread.push(next);
          added = true;
        }
      }
    }
    return spread;
  });

  const interleaved: EligiblePromoCandidate[] = [];
  let hasMore = true;
  while (hasMore) {
    hasMore = false;
    for (const q of categoryQueues) {
      const next = q.shift();
      if (next) {
        interleaved.push(next);
        hasMore = true;
      }
    }
  }
  return interleaved;
}

interface PostLoginHomeViewProps {
  products: Product[];
  stores: StoreProfile[];
  language: AppLanguage;
  couponClaimed: boolean;
  couponUsed: boolean;
  onClaimCoupon: () => void;
  onSelectCollectionShortcut: (collection: CollectionFilter) => void;
  onViewAllProducts: () => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (
    product: Product,
    variant: ProductVariant,
    selectedSize?: ProductSize,
    sourceRect?: DOMRect
  ) => void;
  onBuyNow: (
    product: Product,
    variant: ProductVariant,
    selectedSize?: ProductSize
  ) => void;
}

export const PostLoginHomeView: React.FC<PostLoginHomeViewProps> = ({
  products,
  stores,
  language,
  couponClaimed,
  couponUsed,
  onClaimCoupon,
  onSelectCollectionShortcut,
  onViewAllProducts,
  onSelectProduct,
  onQuickAdd,
  onBuyNow,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isPaused, setIsPaused] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const isHorizontalSwipeRef = useRef<boolean | null>(null);
  const didSwipeRef = useRef<boolean>(false);
  const [homeCategory, setHomeCategory] = useState<ProductCategory>('all');
  const [showScrollUpMenu, setShowScrollUpMenu] = useState(false);
  const lastScrollYRef = useRef<number>(0);
  const t = TRANSLATIONS[language];
  const rotCopy = ROTATION_COPY[language] || ROTATION_COPY.lo;
  const { formatPrice } = useCurrency();

  // Live 24-hour clock ticker to flip 15-minute promo slide batches automatically
  useEffect(() => {
    const ticker = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10_000);
    return () => window.clearInterval(ticker);
  }, []);

  const rotationSlotIndex = Math.floor(nowMs / ROTATION_INTERVAL_MS);
  const minutesUntilNextSlot = Math.max(
    1,
    Math.ceil(((rotationSlotIndex + 1) * ROTATION_INTERVAL_MS - nowMs) / 60_000)
  );
  const todayKey = useMemo(
    () => new Date(nowMs).toISOString().slice(0, 10),
    [nowMs]
  );

  // Reset active slide to 0 cleanly when the 15-minute window advances
  useEffect(() => {
    setActiveSlide(0);
  }, [rotationSlotIndex]);

  // Reveal quick choices & category bar (without promo banner) when scrolling UP deep in Home feed
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      const lastY = lastScrollYRef.current;

      if (currentY <= 300) {
        setShowScrollUpMenu(false);
      } else if (currentY < lastY - 6 && currentY > 360) {
        setShowScrollUpMenu(true);
      } else if (currentY > lastY + 12) {
        setShowScrollUpMenu(false);
      }

      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Collect ALL eligible products across every menu & store with >= 30% discount
  const eligible30Pool = useMemo(() => {
    const candidates: EligiblePromoCandidate[] = [];

    for (const product of products) {
      const storeMeta = getProductStoreMeta(product, language, stores);
      const storePromoActive = isStorePromoActiveToday(storeMeta.store, todayKey);
      const storeDiscount = storePromoActive
        ? storeMeta.store.promotion?.discountPercent || 0
        : 0;
      const productDiscount = product.discountPercent || 0;
      const effectiveDiscount = Math.max(productDiscount, storeDiscount);

      if (effectiveDiscount >= MIN_SLIDE_DISCOUNT_PERCENT) {
        const promoLabel =
          storeDiscount >= productDiscount && storeMeta.store.promotion?.title
            ? storeMeta.store.promotion.title
            : product.promotion;

        candidates.push({
          product,
          storeName: storeMeta.storeName,
          storeId: storeMeta.store.id,
          effectiveDiscount,
          promoLabel,
        });
      }
    }

    return interleaveEligibleByCategory(candidates);
  }, [products, stores, language, todayKey]);

  const isAuto30Mode = eligible30Pool.length > 0;

  const promoSlides = useMemo(() => {
    if (eligible30Pool.length > 0) {
      const total = eligible30Pool.length;
      const batchSize = Math.min(MAX_SLIDES_PER_WINDOW, total);
      const startIdx = (rotationSlotIndex * MAX_SLIDES_PER_WINDOW) % total;

      const selectedBatch: EligiblePromoCandidate[] = [];
      for (let i = 0; i < batchSize; i++) {
        selectedBatch.push(eligible30Pool[(startIdx + i) % total]);
      }

      return selectedBatch.map((entry, idx) => {
        const catLabel = getLocalizedCategoryLabel(entry.product.category, language);
        return {
          id: `promo30-slot${rotationSlotIndex}-${entry.product.id}`,
          badge: `${entry.storeName} · ${catLabel}`,
          title: getLocalizedProductName(entry.product, language),
          subtitle: `${formatPrice(entry.product.price)} · ${entry.promoLabel}`,
          gradient: SLIDE_GRADIENTS[idx % SLIDE_GRADIENTS.length],
          product: entry.product,
          effectiveDiscount: entry.effectiveDiscount,
          isCouponSlide: false,
        };
      });
    }

    // Graceful fallback when no product/store currently has >= 30% discount
    const promoList = products.filter((p) => (p.discountPercent || 0) > 0);
    const bogoList = products.filter((p) => p.isBuyOneGetOne);
    const p1 = promoList[0] || products[0];
    const p2 = promoList[1] || products[1] || products[0];
    const p3 = bogoList[0] || promoList[2] || products[0];

    return [
      {
        id: 'slide-1',
        badge: t.promoSlide1Badge,
        title: t.promoSlide1Title,
        subtitle: p1
          ? `${getLocalizedProductName(p1, language)} · ${formatPrice(p1.price)}`
          : '',
        gradient: SLIDE_GRADIENTS[0],
        product: p1,
        effectiveDiscount: p1?.discountPercent,
        isCouponSlide: true,
      },
      {
        id: 'slide-2',
        badge: p2?.discountPercent
          ? `${t.promoSlide2BadgePrefix} -${p2.discountPercent}%`
          : t.colBestSeller,
        title: p2 ? getLocalizedProductName(p2, language) : 'Mini Shop',
        subtitle: p2 ? `${formatPrice(p2.price)} · ${p2.promotion}` : '',
        gradient: SLIDE_GRADIENTS[1],
        product: p2,
        effectiveDiscount: p2?.discountPercent,
        isCouponSlide: false,
      },
      {
        id: 'slide-3',
        badge: t.promoSlide3Badge,
        title: p3 ? getLocalizedProductName(p3, language) : 'Buy 1 Get 1',
        subtitle: p3 ? `${formatPrice(p3.price)} · ${t.bogoPromoLabel}` : '',
        gradient: SLIDE_GRADIENTS[2],
        product: p3,
        effectiveDiscount: p3?.discountPercent,
        isCouponSlide: false,
      },
    ];
  }, [eligible30Pool, rotationSlotIndex, products, language, t, formatPrice]);

  const safeActiveSlide =
    promoSlides.length > 0 ? activeSlide % promoSlides.length : 0;

  useEffect(() => {
    if (isPaused || isDragging || promoSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % promoSlides.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [isPaused, isDragging, promoSlides.length]);

  const beginSwipe = (clientX: number, clientY: number) => {
    dragStartXRef.current = clientX;
    dragStartYRef.current = clientY;
    isHorizontalSwipeRef.current = null;
    didSwipeRef.current = false;
    setIsDragging(true);
    setDragOffsetPx(0);
  };

  const moveSwipe = (clientX: number, clientY: number) => {
    if (dragStartXRef.current === null || dragStartYRef.current === null) return;
    const dx = clientX - dragStartXRef.current;
    const dy = clientY - dragStartYRef.current;

    if (isHorizontalSwipeRef.current === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      isHorizontalSwipeRef.current = Math.abs(dx) >= Math.abs(dy);
    }

    if (isHorizontalSwipeRef.current) {
      setDragOffsetPx(dx);
      if (Math.abs(dx) > 10) {
        didSwipeRef.current = true;
      }
    }
  };

  const endSwipe = () => {
    if (dragStartXRef.current === null) return;
    const threshold = 42;
    if (isHorizontalSwipeRef.current && promoSlides.length > 0) {
      if (dragOffsetPx <= -threshold) {
        setActiveSlide((prev) => (prev + 1) % promoSlides.length);
      } else if (dragOffsetPx >= threshold) {
        setActiveSlide(
          (prev) => (prev - 1 + promoSlides.length) % promoSlides.length
        );
      }
    }
    dragStartXRef.current = null;
    dragStartYRef.current = null;
    isHorizontalSwipeRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const shortcuts: Array<{
    id: CollectionFilter;
    label: string;
    Logo: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'promotion',
      label: t.colPromo,
      Logo: PromoCollectionLogo,
    },
    {
      id: 'best-seller',
      label: t.colBestSeller,
      Logo: BestSellerCollectionLogo,
    },
    {
      id: 'trending',
      label: t.colTrending,
      Logo: TrendingCollectionLogo,
    },
    {
      id: 'new-arrival',
      label: t.colNewArrival,
      Logo: NewArrivalCollectionLogo,
    },
  ];

  // Long scrollable vertical list mixing all 112+ products
  const displayedFeed = useMemo(() => {
    if (homeCategory === 'all') return products;
    return products.filter((p) => p.category === homeCategory);
  }, [products, homeCategory]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-12 space-y-6">
      {/* Scroll-Up Floating Quick Choices & Categories Bar (Excludes Promotion Banner) */}
      <div
        aria-hidden={!showScrollUpMenu}
        className={`fixed top-16 left-0 right-0 z-25 bg-white/95 backdrop-blur-md border-b border-sky-200 shadow-md transition-all duration-250 ease-out ${
          showScrollUpMenu
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : '-translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 space-y-1.5">
          {/* Quick Collection Shortcuts Row + Back to Top */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {shortcuts.map(({ id, label, Logo }) => (
              <button
                key={`float-${id}`}
                type="button"
                onClick={() => onSelectCollectionShortcut(id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50/90 hover:bg-sky-100 border border-sky-200 text-[11px] sm:text-xs font-bold text-sky-900 whitespace-nowrap shrink-0 transition-colors"
              >
                <Logo className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5 shrink-0" />
              <span>{t.backToTopLabel}</span>
            </button>
          </div>

          {/* Category Quick Filter Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => {
              const isActive = homeCategory === cat.id;
              return (
                <button
                  key={`float-cat-${cat.id}`}
                  type="button"
                  onClick={() => {
                    setHomeCategory(cat.id);
                    window.scrollTo({ top: 380, behavior: 'smooth' });
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-slate-700 border-sky-100 hover:border-sky-300'
                  }`}
                >
                  {getLocalizedCategoryLabel(cat.id, language)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Auto-Sliding & Finger-Swipeable Promo Carousel (Max 10 Slides per 15-Min Window, 24h Rotation for >= 30% Deals) */}
      <section
        aria-label={t.colPromo}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => {
          setIsPaused(false);
          if (isDragging) endSwipe();
        }}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (touch) beginSwipe(touch.clientX, touch.clientY);
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (touch) moveSwipe(touch.clientX, touch.clientY);
        }}
        onTouchEnd={endSwipe}
        onTouchCancel={endSwipe}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          beginSwipe(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (isDragging) moveSwipe(e.clientX, e.clientY);
        }}
        onMouseUp={endSwipe}
        onClickCapture={(e) => {
          if (didSwipeRef.current) {
            e.preventDefault();
            e.stopPropagation();
            didSwipeRef.current = false;
          }
        }}
        className="relative rounded-3xl overflow-hidden shadow-sm select-none touch-pan-y cursor-grab active:cursor-grabbing"
      >
        {/* Top-Right 15-Minute Rotation Counter (when 30%+ auto-promo slides are active) */}
        {isAuto30Mode && (
          <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/35 backdrop-blur-xs px-2.5 py-1 text-[10px] sm:text-[11px] font-medium text-white/95 font-mono-tabular">
            <Clock className="w-3 h-3 shrink-0 text-sky-200" />
            <span>
              {safeActiveSlide + 1}/{promoSlides.length}
            </span>
            <span aria-hidden="true" className="text-white/50">
              ·
            </span>
            <span className="hidden sm:inline">
              {rotCopy.rotatesEvery15m(minutesUntilNextSlot)}
            </span>
            <span className="sm:hidden">{minutesUntilNextSlot}m</span>
            {eligible30Pool.length > MAX_SLIDES_PER_WINDOW && (
              <>
                <span aria-hidden="true" className="text-white/50 hidden md:inline">
                  ·
                </span>
                <span className="hidden md:inline text-sky-100">
                  {rotCopy.poolCount(promoSlides.length, eligible30Pool.length)}
                </span>
              </>
            )}
          </div>
        )}

        <div
          className={`flex ${
            isDragging
              ? 'transition-none'
              : 'transition-transform duration-500 ease-out'
          }`}
          style={{
            transform: `translateX(calc(-${safeActiveSlide * 100}% + ${dragOffsetPx}px))`,
          }}
        >
          {promoSlides.map((slide) => (
            <div
              key={slide.id}
              className={`w-full shrink-0 bg-gradient-to-br ${slide.gradient} p-5 pb-9 sm:p-8 sm:pb-10 text-white relative overflow-hidden`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -bottom-12 w-48 h-48 rounded-full bg-white/15 blur-xl"
              />

              <div className="relative z-10 flex items-center justify-between gap-4 sm:gap-8 pt-3 sm:pt-1">
                <div className="space-y-2.5 sm:space-y-3 flex-1 min-w-0">
                  <div className="inline-flex items-center gap-2 flex-wrap">
                    <span className="rounded-lg bg-white/20 backdrop-blur-xs px-3 py-1 text-[11px] sm:text-xs font-medium text-white max-w-full truncate">
                      {slide.badge}
                    </span>
                    {slide.effectiveDiscount && slide.effectiveDiscount > 0 && (
                      <RedDiscountBadge
                        discountPercent={slide.effectiveDiscount}
                        size="sm"
                      />
                    )}
                    {slide.product?.isBuyOneGetOne && (
                      <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {t.bogoBadge}
                      </span>
                    )}
                  </div>

                  <h1
                    className="font-display text-xl sm:text-3xl font-bold tracking-tight leading-snug line-clamp-2"
                    style={{ textWrap: 'balance' }}
                  >
                    {slide.title}
                  </h1>

                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed line-clamp-2">
                    {slide.subtitle}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    {slide.isCouponSlide ? (
                      <button
                        type="button"
                        onClick={onClaimCoupon}
                        className="min-h-[40px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-white hover:bg-sky-50 text-[#0891B2] text-xs sm:text-sm font-bold shadow-xs transition-colors whitespace-nowrap"
                      >
                        {couponUsed ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>{t.couponUsedBtn}</span>
                          </>
                        ) : couponClaimed ? (
                          <>
                            <Check className="w-4 h-4 shrink-0" />
                            <span>{t.couponClaimedBtn}</span>
                          </>
                        ) : (
                          <span>{t.claimCouponBtn}</span>
                        )}
                      </button>
                    ) : (
                      slide.product && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSelectProduct(slide.product!)}
                            className="min-h-[40px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-white hover:bg-sky-50 text-[#0891B2] text-xs sm:text-sm font-bold shadow-xs transition-colors whitespace-nowrap"
                          >
                            <span>{t.viewPromoBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={slide.product.stock <= 0}
                            onClick={(e) =>
                              onQuickAdd(
                                slide.product!,
                                slide.product!.variants[0],
                                slide.product!.sizes?.[1] || slide.product!.sizes?.[0],
                                e.currentTarget.getBoundingClientRect()
                              )
                            }
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.addToCartBtn}</span>
                          </button>
                        </>
                      )
                    )}
                  </div>
                </div>

                {slide.product && (
                  <button
                    type="button"
                    onClick={() => onSelectProduct(slide.product!)}
                    className="relative w-24 h-24 sm:w-40 sm:h-40 rounded-2xl bg-white/95 p-1.5 shadow-lg shrink-0 overflow-hidden hover:scale-[1.02] transition-transform"
                    aria-label={getLocalizedProductName(slide.product, language)}
                  >
                    <ProductMediaBox
                      product={slide.product}
                      language={language}
                      className="h-full rounded-xl"
                    />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {promoSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveSlide(
                  (prev) => (prev - 1 + promoSlides.length) % promoSlides.length
                )
              }
              aria-label="Prev"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 text-white items-center justify-center transition-colors z-20"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveSlide((prev) => (prev + 1) % promoSlides.length)
              }
              aria-label="Next"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 text-white items-center justify-center transition-colors z-20"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20 max-w-[90%]">
              {promoSlides.map((slide, idx) => {
                const isActive = idx === safeActiveSlide;
                const compact = promoSlides.length > 5;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`rounded-full transition-all ${
                      compact ? 'h-1.5' : 'h-2'
                    } ${
                      isActive
                        ? compact
                          ? 'w-5 bg-white'
                          : 'w-6 bg-white'
                        : compact
                        ? 'w-1.5 bg-white/50 hover:bg-white/80'
                        : 'w-2 bg-white/50 hover:bg-white/80'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* 4 Featured Collection Shortcuts with Custom Designed Logos */}
      <section aria-label={t.colPromo}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
          {shortcuts.map(({ id, label, Logo }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectCollectionShortcut(id)}
              className="bg-white border border-slate-100 hover:border-sky-300 rounded-2xl py-3.5 px-3 sm:py-4 sm:px-4 flex flex-col items-center justify-center gap-2 shadow-xs hover:shadow-md transition-all min-h-[96px]"
            >
              <Logo className="w-11 h-11 sm:w-12 sm:h-12 transition-transform duration-200 hover:scale-105" />
              <span className="text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap">
                {label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Long Scrollable Vertical Mixed Feed (112+ Items: Home Appliances + Clothing + Gadgets + Bags) */}
      <section aria-label={t.homeCatalogTitle} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-xl font-bold text-slate-900">
              {t.homeCatalogTitle}
            </h2>
            <p className="text-xs text-slate-500">
              {t.homeCatalogSubtitle} ({displayedFeed.length} {t.itemsUnit})
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllProducts}
            className="text-xs sm:text-sm font-semibold text-[#0891B2] hover:text-sky-800 hover:underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {t.seeAllBtn} ({products.length})
          </button>
        </div>

        {/* Category quick filter pills on Home */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const isActive = homeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setHomeCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white text-slate-700 border-sky-100 hover:border-sky-300'
                }`}
              >
                {getLocalizedCategoryLabel(cat.id, language)}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {displayedFeed.map((product) => {
            const isOutOfStock = product.stock <= 0;
            const localizedName = getLocalizedProductName(product, language);
            const defaultSize = product.sizes?.[1] || product.sizes?.[0];
            const storeMeta = getProductStoreMeta(product, language, stores);
            const storePromoActive = isStorePromoActiveToday(storeMeta.store, todayKey);
            const storeDiscount = storePromoActive
              ? storeMeta.store.promotion?.discountPercent || 0
              : 0;
            const effectiveDiscount = Math.max(
              product.discountPercent || 0,
              storeDiscount
            );

            return (
              <article
                key={product.id}
                className="group bg-white border border-slate-100 hover:border-sky-200 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 shadow-xs hover:shadow-md transition-all"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="text-left space-y-2 w-full"
                >
                  <ProductMediaBox
                    product={product}
                    language={language}
                    className="aspect-square rounded-xl border border-sky-50"
                  />

                  <div className="space-y-1">
                    {/* Store Name */}
                    <p className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-sky-800 bg-sky-50/80 border border-sky-100 px-1.5 py-0.5 rounded-md max-w-full">
                      <Store className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate">{storeMeta.storeName}</span>
                    </p>

                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-sky-700 transition-colors line-clamp-2 leading-snug">
                      {localizedName}
                    </h3>

                    {/* Star Rating + Sold Count */}
                    <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-500 flex-wrap">
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 font-mono-tabular">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                        <span>{storeMeta.rating.toFixed(1)}</span>
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono-tabular truncate">
                        {t.soldCountPrefix} {storeMeta.soldCount.toLocaleString('en-US')}
                      </span>
                    </div>
                  </div>

                  {/* Color swatches preview */}
                  <div className="flex items-center gap-1">
                    {product.variants.slice(0, 4).map((v) => (
                      <span
                        key={v.id}
                        className="w-2.5 h-2.5 rounded-full border border-slate-300"
                        style={{ backgroundColor: v.colorHex }}
                      />
                    ))}
                    <span className="text-[10px] text-slate-400 ml-1">
                      {product.sizes?.length || 3} {t.sizesUnit}
                    </span>
                  </div>
                </button>

                <div className="space-y-2 w-full pt-1.5 border-t border-sky-50">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-tabular text-sm sm:text-base font-bold text-[#0891B2] whitespace-nowrap">
                        {formatPrice(product.price)}
                      </span>
                      <RedDiscountBadge
                        discountPercent={effectiveDiscount > 0 ? effectiveDiscount : undefined}
                      />
                    </div>
                    {product.originalPrice && product.originalPrice > product.price && (
                      <span className="font-mono-tabular text-[11px] text-slate-400 line-through block">
                        {formatPrice(product.originalPrice)}
                      </span>
                    )}
                  </div>

                  {/* Direct Buy Now + Add to Cart buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={(e) =>
                        onQuickAdd(
                          product,
                          product.variants[0],
                          defaultSize,
                          e.currentTarget.getBoundingClientRect()
                        )
                      }
                      aria-label={`${t.addToCartBtn} ${localizedName}`}
                      className="w-9 h-9 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
                    >
                      <ShoppingCart className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() =>
                        onBuyNow(product, product.variants[0], defaultSize)
                      }
                      className="flex-1 h-9 inline-flex items-center justify-center gap-1 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] sm:text-xs font-bold disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.buyNowBtn}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
