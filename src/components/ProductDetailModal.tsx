import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Minus,
  Plus,
  ShoppingCart,
  Check,
  Ruler,
  Star,
  MessageSquare,
  MessageCircle,
  CheckCircle2,
  Tag,
  Video,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Store,
  Layers,
  Heart,
  Truck,
  Trash2,
} from 'lucide-react';
import { CreditCardCheckIcon, GradientSendIcon } from './ChatAndPayIcons';
import {
  AppLanguage,
  OrderRecord,
  Product,
  ProductSize,
  ProductVariant,
  StoreProfile,
} from '../types/shop';
import { getDefaultSizesForCategory } from '../data/products';
import {
  TRANSLATIONS,
  getLocalizedCategoryLabel,
  getLocalizedColorLabel,
  getLocalizedProductName,
  getLocalizedProductDescription,
  getLocalizedProductSpecs,
  getLocalizedProductPromotion,
} from '../i18n/translations';
import { ProductVisualPreview } from './ProductVisualPreview';
import { ProductReviewVideoPlayer } from './ProductReviewVideoPlayer';
import { SquareAutoplayVideo } from './SquareAutoplayVideo';
import { StoreLogoAvatar } from './StoreLogoAvatar';
import { RedDiscountBadge } from './RedDiscountBadge';
import { AmbientGlassBackground } from './AmbientGlassBackground';
import { BackReturnButton } from './BackReturnButton';
import { ProductMediaBox } from './ProductMediaBox';
import { ImageLightboxModal, LightboxImageItem } from './ImageLightboxModal';
import { getProductStoreMeta } from '../data/storeReviews';
import {
  addRealProductReview,
  REAL_REVIEWS_UPDATED_EVENT,
} from '../utils/realShopMetrics';
import {
  getProductUnitShippingFee,
  getShippingSizeTier,
  SYSTEM_FEE_PER_ITEM,
} from '../data/pricing';
import { useCurrency } from '../context/CurrencyContext';
import { useWishlist } from '../context/WishlistContext';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts: Product[];
  stores?: StoreProfile[];
  orders?: OrderRecord[];
  isAdmin?: boolean;
  onAdminDeleteReview?: (params: {
    reviewId: string;
    productId?: string;
    orderId?: string;
  }) => void;
  language: AppLanguage;
  currentCustomerName?: string;
  cartQuantityByProductId?: Record<string, number>;
  cartCount?: number;
  activeOrderCount?: number;
  cartPulseKey?: number;
  lastCartAddedQty?: number;
  onOpenCart?: () => void;
  onClose: () => void;
  onGoHome?: () => void;
  onSelectProduct: (product: Product) => void;
  onViewStoreProducts?: (store: StoreProfile) => void;
  onOpenStoreChat?: (store: StoreProfile, product: Product) => void;
  onAddToCart: (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    selectedSize?: ProductSize,
    sourceRect?: DOMRect,
    selectedBrand?: string,
    selectedCustomOptions?: Record<string, string>,
    customOptionsPriceDelta?: number
  ) => void;
  onBuyNow: (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    selectedSize?: ProductSize,
    selectedBrand?: string,
    selectedCustomOptions?: Record<string, string>,
    customOptionsPriceDelta?: number
  ) => void;
  onProductReviewPosted?: (
    product: Product,
    rating: number,
    comment: string
  ) => void;
}

type PdpSectionTab = 'overview' | 'details' | 'reviews' | 'recommended';

const PDP_SECTION_ORDER: PdpSectionTab[] = [
  'overview',
  'details',
  'reviews',
  'recommended',
];

const PDP_TAB_LABELS: Record<
  AppLanguage,
  Record<PdpSectionTab | 'same_store' | 'similar' | 'specsTitle', string>
> = {
  lo: {
    overview: 'ພາບລວມ',
    details: 'ລາຍລະອຽດສິນຄ້າ',
    reviews: 'ຣີວິວ',
    recommended: 'ສິນຄ້າແນະນຳ',
    same_store: 'ຈາກຮ້ານດຽວກັນ',
    similar: 'ສິນຄ້າທີ່ຄ້າຍຄືກັນ',
    specsTitle: 'ລາຍລະອຽດ ແລະ ສະເປັກສິນຄ້າ',
  },
  th: {
    overview: 'ภาพรวม',
    details: 'รายละเอียดสินค้า',
    reviews: 'รีวิว',
    recommended: 'สินค้าแนะนำ',
    same_store: 'จากร้านเดียวกัน',
    similar: 'สินค้าที่คล้ายกัน',
    specsTitle: 'รายละเอียดและสเปกสินค้า',
  },
  en: {
    overview: 'Overview',
    details: 'Details',
    reviews: 'Reviews',
    recommended: 'Recommended',
    same_store: 'From Same Store',
    similar: 'Similar Items',
    specsTitle: 'Product Details & Specs',
  },
  zh: {
    overview: '概览',
    details: '商品详情',
    reviews: '评价',
    recommended: '推荐商品',
    same_store: '同店商品',
    similar: '相似商品',
    specsTitle: '商品详情与规格',
  },
};

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts,
  stores,
  orders,
  isAdmin = false,
  onAdminDeleteReview,
  language,
  currentCustomerName,
  cartQuantityByProductId = {},
  cartCount = 0,
  activeOrderCount = 0,
  cartPulseKey = 0,
  lastCartAddedQty = 1,
  onOpenCart,
  onClose,
  onGoHome,
  onSelectProduct,
  onViewStoreProducts,
  onOpenStoreChat,
  onAddToCart,
  onBuyNow,
  onProductReviewPosted,
}) => {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedSizeId, setSelectedSizeId] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedGroupedItemId, setSelectedGroupedItemId] = useState<string>('');
  const [selectedCustomOptions, setSelectedCustomOptions] = useState<
    Record<string, string>
  >({});
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [justAddedNotice, setJustAddedNotice] = useState<boolean>(false);
  const [historyStack, setHistoryStack] = useState<Product[]>([]);
  const [similarCount, setSimilarCount] = useState<number>(8);
  const [reviewsVersion, setReviewsVersion] = useState<number>(0);
  const [newReviewStars, setNewReviewStars] = useState<number>(0);
  const [newReviewComment, setNewReviewComment] = useState<string>('');
  const [activeSectionTab, setActiveSectionTab] =
    useState<PdpSectionTab>('overview');
  const [shelfTab, setShelfTab] = useState<'same_store' | 'similar'>('similar');

  useEffect(() => {
    const onUpdated = () => setReviewsVersion((v) => v + 1);
    window.addEventListener(REAL_REVIEWS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(REAL_REVIEWS_UPDATED_EVENT, onUpdated);
  }, []);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const overviewSectionRef = useRef<HTMLDivElement | null>(null);
  const detailsSectionRef = useRef<HTMLDivElement | null>(null);
  const reviewsSectionRef = useRef<HTMLDivElement | null>(null);
  const recommendedSectionRef = useRef<HTMLDivElement | null>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const shelfScrollRef = useRef<HTMLDivElement | null>(null);
  const pageSwipeRef = useRef<{ x: number; y: number; ignore: boolean } | null>(
    null
  );
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const swipePointerRef = useRef<{ x: number; y: number; dragged: boolean } | null>(null);

  const t = TRANSLATIONS[language];
  const pdpLabels = PDP_TAB_LABELS[language] || PDP_TAB_LABELS.lo;
  const { formatPrice } = useCurrency();

  useEffect(() => {
    if (product) {
      setSelectedVariantId(product.variants[0]?.id || '');
      const sizes = product.sizes?.length
        ? product.sizes
        : getDefaultSizesForCategory(product.category);
      setSelectedSizeId(sizes[1]?.id || sizes[0]?.id || '');
      setSelectedBrand(product.brandOptions?.[0] || '');
      setSelectedGroupedItemId(product.groupedItems?.[0]?.id || '');
      const initialCustom: Record<string, string> = {};
      (product.customOptionGroups || []).forEach((grp) => {
        if (grp.name && grp.options.length > 0) {
          initialCustom[grp.name] = grp.options[0].label;
        }
      });
      setSelectedCustomOptions(initialCustom);
      setActiveSlideIndex(0);
      setIsLightboxOpen(false);
      setQuantity(1);
      setSimilarCount(8);
      setNewReviewStars(0);
      setNewReviewComment('');
      setActiveSectionTab('overview');
      setShelfTab('similar');
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      if (shelfScrollRef.current) {
        shelfScrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
      }
    } else {
      setHistoryStack([]);
      setIsLightboxOpen(false);
    }
  }, [product]);

  // Infinite scroll sentinel to load more similar products continuously
  useEffect(() => {
    if (!product) return;
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSimilarCount((prev) => prev + 8);
        }
      },
      { root, rootMargin: '220px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [product, similarCount]);

  const storeMeta = useMemo(() => {
    void reviewsVersion;
    return product ? getProductStoreMeta(product, language, stores, orders) : null;
  }, [product, language, stores, orders, reviewsVersion]);

  // Build immediate swipeable store photo gallery: current product photos FIRST,
  // followed by all other product photos in the same store (no option selection needed)
  const storeGallerySlides = useMemo(() => {
    if (!product || !storeMeta) return [];
    const slides: Array<{
      url: string;
      ownerProduct: Product;
      caption: string;
      subcaption: string;
      isCurrentProduct: boolean;
    }> = [];
    const seen = new Set<string>();

    const pushProductImages = (p: Product, isCurrent: boolean) => {
      const urls = [p.image, ...(p.extraImages || [])].filter(Boolean);
      const pName = getLocalizedProductName(p, language);
      urls.forEach((url, idx) => {
        const key = `${p.id}::${url}`;
        if (seen.has(key)) return;
        seen.add(key);
        slides.push({
          url,
          ownerProduct: p,
          caption: pName,
          subcaption: `${storeMeta.storeName} · ${p.sku}${idx > 0 ? ` (#${idx + 1})` : ''}`,
          isCurrentProduct: isCurrent,
        });
      });
    };

    pushProductImages(product, true);

    const sameStoreOthers = allProducts.filter((p) => {
      if (p.id === product.id) return false;
      const meta = getProductStoreMeta(p, language, stores);
      return meta.store.id === storeMeta.store.id;
    });
    sameStoreOthers.forEach((p) => pushProductImages(p, false));

    return slides;
  }, [product, storeMeta, allProducts, language, stores]);

  const storeProductCount = useMemo(() => {
    if (!product || !storeMeta) return 0;
    return allProducts.filter(
      (p) => getProductStoreMeta(p, language, stores).store.id === storeMeta.store.id
    ).length;
  }, [product, storeMeta, allProducts, language, stores]);

  // Ordered similar products pool (same category first, then other products)
  const similarPool = useMemo(() => {
    if (!product) return [];
    const sameCategory = allProducts.filter(
      (p) => p.id !== product.id && p.category === product.category
    );
    const others = allProducts.filter(
      (p) => p.id !== product.id && p.category !== product.category
    );
    return [...sameCategory, ...others];
  }, [product, allProducts]);

  // Products from the same store for the Lazada-style horizontal shelf
  const sameStoreProducts = useMemo(() => {
    if (!product || !storeMeta) return [];
    return allProducts.filter((p) => {
      if (p.id === product.id) return false;
      const meta = getProductStoreMeta(p, language, stores);
      return meta.store.id === storeMeta.store.id;
    });
  }, [product, storeMeta, allProducts, language, stores]);

  const scrollToSection = (tab: PdpSectionTab) => {
    setActiveSectionTab(tab);
    const refMap: Record<PdpSectionTab, React.RefObject<HTMLDivElement | null>> = {
      overview: overviewSectionRef,
      details: detailsSectionRef,
      reviews: reviewsSectionRef,
      recommended: recommendedSectionRef,
    };
    const targetEl = refMap[tab].current;
    const container = scrollContainerRef.current;
    if (targetEl && container) {
      const top = Math.max(0, targetEl.offsetTop - 16);
      container.scrollTo({ top, behavior: 'smooth' });
    }
    const tabBtn = tabStripRef.current?.querySelector<HTMLElement>(
      `[data-pdp-tab-btn="${tab}"]`
    );
    tabBtn?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  };

  const stepSectionTab = (delta: -1 | 1) => {
    const idx = PDP_SECTION_ORDER.indexOf(activeSectionTab);
    const nextIdx = Math.max(
      0,
      Math.min(PDP_SECTION_ORDER.length - 1, idx + delta)
    );
    if (nextIdx !== idx) {
      scrollToSection(PDP_SECTION_ORDER[nextIdx]);
    }
  };

  // Produce endless stream for infinite scroll
  const infiniteSimilarList = useMemo(() => {
    if (similarPool.length === 0) return [];
    const result: Array<{ product: Product; renderKey: string }> = [];
    for (let i = 0; i < similarCount; i++) {
      const p = similarPool[i % similarPool.length];
      result.push({ product: p, renderKey: `${p.id}-sim-${i}` });
    }
    return result;
  }, [similarPool, similarCount]);

  if (!product || !storeMeta) return null;

  const safeSlideIndex = Math.max(
    0,
    Math.min(activeSlideIndex, Math.max(0, storeGallerySlides.length - 1))
  );
  const currentSlide = storeGallerySlides[safeSlideIndex] || {
    url: product.image,
    ownerProduct: product,
    caption: getLocalizedProductName(product, language),
    subcaption: storeMeta.storeName,
    isCurrentProduct: true,
  };
  const lightboxItems: LightboxImageItem[] = storeGallerySlides.map((s) => ({
    url: s.url,
    caption: s.caption,
    subcaption: s.subcaption,
  }));

  const goPrevSlide = () => {
    if (storeGallerySlides.length <= 1) return;
    setActiveSlideIndex(
      (prev) => (prev - 1 + storeGallerySlides.length) % storeGallerySlides.length
    );
  };
  const goNextSlide = () => {
    if (storeGallerySlides.length <= 1) return;
    setActiveSlideIndex((prev) => (prev + 1) % storeGallerySlides.length);
  };

  const isGroupedProduct =
    product.productType === 'grouped' &&
    Boolean(product.groupedItems && product.groupedItems.length > 0);
  const isSimpleProduct = product.productType === 'simple';
  const groupedItems = isGroupedProduct ? product.groupedItems || [] : [];
  const activeGroupedItem = isGroupedProduct
    ? groupedItems.find((g) => g.id === selectedGroupedItemId) || groupedItems[0]
    : undefined;

  const sizes = product.sizes?.length
    ? product.sizes
    : getDefaultSizesForCategory(product.category);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ||
    product.variants[0];
  const activeSize = sizes.find((s) => s.id === selectedSizeId) || sizes[0];
  const brands = isSimpleProduct || isGroupedProduct ? [] : product.brandOptions || [];
  const customGroups =
    isSimpleProduct || isGroupedProduct ? [] : product.customOptionGroups || [];

  const resolvedCustomOptions: Record<string, string> = {};
  let customOptionsPriceDelta = 0;
  customGroups.forEach((grp) => {
    if (!grp.name || grp.options.length === 0) return;
    const chosenLabel = selectedCustomOptions[grp.name] || grp.options[0].label;
    resolvedCustomOptions[grp.name] = chosenLabel;
    const matched = grp.options.find((c) => c.label === chosenLabel);
    if (matched?.priceDelta) {
      customOptionsPriceDelta += matched.priceDelta;
    }
  });

  const activeStock = activeGroupedItem ? activeGroupedItem.stock : product.stock;
  const isOutOfStock = activeStock <= 0;
  const maxQty = Math.max(1, activeStock);

  const groupedEffectivePrice = activeGroupedItem
    ? activeGroupedItem.promoPrice &&
      activeGroupedItem.promoPrice > 0 &&
      activeGroupedItem.promoPrice < activeGroupedItem.price
      ? activeGroupedItem.promoPrice
      : activeGroupedItem.price
    : product.price;
  const groupedOriginalPrice =
    activeGroupedItem &&
    activeGroupedItem.promoPrice &&
    activeGroupedItem.promoPrice > 0 &&
    activeGroupedItem.promoPrice < activeGroupedItem.price
      ? activeGroupedItem.price
      : undefined;

  const unitPrice = isGroupedProduct
    ? groupedEffectivePrice
    : isSimpleProduct
    ? product.price
    : product.price + (activeSize?.priceDelta || 0) + customOptionsPriceDelta;
  const unitOriginalPrice = isGroupedProduct
    ? groupedOriginalPrice
    : isSimpleProduct
    ? product.originalPrice && product.originalPrice > product.price
      ? product.originalPrice
      : undefined
    : product.originalPrice && product.originalPrice > product.price
    ? product.originalPrice +
      (activeSize?.priceDelta || 0) +
      customOptionsPriceDelta
    : undefined;

  const effectiveVariant = activeGroupedItem
    ? {
        id: `grp-var-${activeGroupedItem.id}`,
        label: activeGroupedItem.color?.trim() || activeVariant.label || 'ມາດຕະຖານ',
        colorHex: activeVariant.colorHex || '#0284C7',
      }
    : activeVariant;

  const effectiveSize = activeGroupedItem
    ? {
        id: `grp-sz-${activeGroupedItem.id}`,
        label: activeGroupedItem.size?.trim() || 'ມາດຕະຖານ',
        dimensionText:
          [activeGroupedItem.brand, activeGroupedItem.color, activeGroupedItem.size]
            .map((v) => (v || '').trim())
            .filter(Boolean)
            .join(' · ') || 'ສິນຄ້າຍ່ອຍໃນກຸ່ມ',
        priceDelta: groupedEffectivePrice - product.price,
        scaleFactor: 1,
      }
    : isSimpleProduct
    ? {
        ...(activeSize || sizes[0]),
        priceDelta: 0,
      }
    : activeSize;

  const effectiveBrand = isGroupedProduct
    ? activeGroupedItem?.brand?.trim() || undefined
    : isSimpleProduct
    ? undefined
    : selectedBrand || brands[0];

  const effectiveProductForCart: Product =
    activeGroupedItem && activeGroupedItem.imageUrl?.trim()
      ? { ...product, image: activeGroupedItem.imageUrl.trim() }
      : product;

  const displayedMainImageUrl =
    isGroupedProduct &&
    safeSlideIndex === 0 &&
    activeGroupedItem?.imageUrl?.trim()
      ? activeGroupedItem.imageUrl.trim()
      : currentSlide.url;

  const itemSubtotal = unitPrice * quantity;
  const systemFee = SYSTEM_FEE_PER_ITEM * quantity;
  const sizeTier = getShippingSizeTier(effectiveSize);
  const hasCustomShippingFee =
    typeof product.shippingFee === 'number' &&
    !Number.isNaN(product.shippingFee) &&
    product.shippingFee >= 0;
  const unitShippingFee = getProductUnitShippingFee(product, effectiveSize);
  const shippingFee = unitShippingFee * quantity;
  const estimatedGrandTotal = itemSubtotal + systemFee + shippingFee;

  const displayName = getLocalizedProductName(product, language);
  const displayCategory = getLocalizedCategoryLabel(
    product.category,
    language,
    product.categoryLabel
  );
  const displayColor = getLocalizedColorLabel(effectiveVariant, language);

  const allReviews = storeMeta.reviews;
  const totalReviewCount = storeMeta.reviewCount;

  const handleBackOneStep = () => {
    if (historyStack.length > 0) {
      const prevProduct = historyStack[historyStack.length - 1];
      setHistoryStack((prev) => prev.slice(0, -1));
      onSelectProduct(prevProduct);
    } else {
      onClose();
    }
  };

  const handleGoHomeAll = () => {
    setHistoryStack([]);
    onClose();
    onGoHome?.();
  };

  const handleOpenSimilar = (nextProduct: Product) => {
    setHistoryStack((prev) => [...prev, product]);
    onSelectProduct(nextProduct);
  };

  const handlePostReview = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newReviewComment.trim();
    if (newReviewStars === 0 && !trimmed) return;

    addRealProductReview(product.id, {
      id: `user-rev-${Date.now()}`,
      productId: product.id,
      storeId: storeMeta.store.id,
      productName: displayName,
      reviewerName: currentCustomerName || 'ລູກຄ້າ Mini Shop',
      rating: newReviewStars,
      dateLabel:
        language === 'th'
          ? 'เมื่อสักครู่'
          : language === 'lo'
          ? 'ຫາກໍ່ຣີວິວ'
          : language === 'zh'
          ? '刚刚'
          : 'Just now',
      variantBought: `${displayColor}${activeSize ? ` · ${activeSize.label}` : ''}${
        selectedBrand ? ` · ${selectedBrand}` : ''
      }`,
      comment: trimmed,
      verified: true,
      createdAt: Date.now(),
      source: 'product',
    });
    setReviewsVersion((v) => v + 1);
    onProductReviewPosted?.(product, newReviewStars, trimmed);
    setNewReviewComment('');
    setNewReviewStars(0);
  };

  return (
    <div
      data-fullscreen-dialog="true"
      data-product-detail-page="true"
      className="fixed inset-0 z-40 w-full h-[100dvh] flex flex-col bg-transparent overflow-hidden"
      role="region"
      aria-labelledby="pdp-title"
    >
      <AmbientGlassBackground variant="customer" />
      <div className="relative z-10 w-full h-full flex flex-col glass-surface-scope">
        {/* Top #0284C7 Accent Bar */}
        <div
          aria-hidden="true"
          className="w-full h-1 bg-gradient-to-r from-[#38BDF8] via-[#0284C7] to-[#0369A1] shrink-0"
        />

        {/* Sticky Full-Page Header: Back Button Only (Left) + Category/SKU + Cart Target (Right) */}
        <header className="w-full shrink-0 bg-white/85 backdrop-blur-xl border-b border-sky-100/90 shadow-[0_6px_24px_-12px_rgba(7,37,79,0.18)]">
          <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <BackReturnButton
                compact
                onClick={handleBackOneStep}
                label={t.backBtn}
              />
              <div className="text-xs text-slate-500 flex items-center gap-1.5 min-w-0">
                <span className="font-semibold text-sky-900 truncate">
                  {displayCategory}
                </span>
                <span aria-hidden="true" className="hidden sm:inline">/</span>
                <span className="hidden sm:inline font-mono-tabular text-sky-700 shrink-0">
                  {product.sku}
                </span>
              </div>
            </div>

            {onOpenCart && (
              <div className="relative shrink-0">
                {cartPulseKey > 0 && (
                  <>
                    <span
                      key={`pdp-cart-ripple-${cartPulseKey}`}
                      aria-hidden="true"
                      className="animate-cart-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[#38BDF8]"
                    />
                    <span
                      key={`pdp-cart-plus-${cartPulseKey}`}
                      aria-hidden="true"
                      className="animate-cart-plus-one pointer-events-none absolute -top-2 left-1/2 z-20 font-mono-tabular text-xs font-extrabold text-[#0284C7] whitespace-nowrap drop-shadow-xs"
                    >
                      +{lastCartAddedQty}
                    </span>
                  </>
                )}
                <button
                  id="pdp-cart-button"
                  key={cartPulseKey > 0 ? `pdp-cart-pop-${cartPulseKey}` : 'pdp-cart-idle'}
                  type="button"
                  onClick={onOpenCart}
                  aria-label={`${t.myCartTitle} (${cartCount})`}
                  className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-white via-[#EEF7FF] to-[#D4EAFF] hover:from-white hover:to-[#C0E2FF] border border-white ring-1 ring-sky-200/80 shadow-[0_6px_16px_-4px_rgba(2,132,199,0.34),inset_0_1.5px_2px_rgba(255,255,255,1)] flex items-center justify-center text-[#0284C7] transition-all active:scale-[0.96] shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600 cursor-pointer ${
                    cartPulseKey > 0 ? 'animate-cart-pop ring-2 ring-sky-400' : ''
                  }`}
                >
                  <img
                    src="/assets/aistudio/images__1__a9da8bee.jpg"
                    alt={t.myCartTitle}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 sm:w-6 sm:h-6 object-contain mix-blend-multiply"
                  />
                  {cartCount > 0 ? (
                    <span className="badge-3d-red absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full text-[10px] font-extrabold font-mono-tabular flex items-center justify-center">
                      {cartCount}
                    </span>
                  ) : activeOrderCount > 0 ? (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-gradient-to-b from-amber-400 to-orange-600 text-white border border-white text-[10px] font-extrabold font-mono-tabular flex items-center justify-center shadow-[0_4px_10px_rgba(234,88,12,0.55)]">
                      {activeOrderCount}
                    </span>
                  ) : null}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Sticky Horizontal Swipeable Section Menu Bar (Overview / Details / Reviews / Recommended) */}
        <nav
          data-pdp-tabs="true"
          aria-label={pdpLabels.specsTitle}
          className="w-full shrink-0 bg-white/92 backdrop-blur-md border-b border-sky-100/90 z-20"
        >
          <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
            <div
              ref={tabStripRef}
              data-horizontal-scroll="true"
              className="flex-1 flex items-center gap-1 sm:gap-3 overflow-x-auto no-scrollbar"
            >
              {PDP_SECTION_ORDER.map((tab) => {
                const isActive = activeSectionTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    data-pdp-tab-btn={tab}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => scrollToSection(tab)}
                    className={`relative shrink-0 px-2.5 sm:px-3.5 py-2.5 text-xs sm:text-[13px] whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#0284C7] text-[#0284C7] font-extrabold'
                        : 'border-transparent text-slate-600 hover:text-sky-700 font-semibold'
                    }`}
                  >
                    <span>{pdpLabels[tab]}</span>
                    {tab === 'reviews' && totalReviewCount > 0 && (
                      <span className="ml-1 text-[10px] font-mono-tabular opacity-80">
                        ({totalReviewCount})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => stepSectionTab(-1)}
                disabled={activeSectionTab === PDP_SECTION_ORDER[0]}
                aria-label="Previous section"
                className="w-7 h-7 rounded-full border border-sky-100 bg-sky-50/70 hover:bg-sky-100 text-sky-800 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSectionTab(1)}
                disabled={
                  activeSectionTab ===
                  PDP_SECTION_ORDER[PDP_SECTION_ORDER.length - 1]
                }
                aria-label="Next section"
                className="w-7 h-7 rounded-full border border-sky-100 bg-sky-50/70 hover:bg-sky-100 text-sky-800 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </nav>

        {/* Scrollable Full-Page Content */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 360) {
              setSimilarCount((prev) => prev + 8);
            }
            const scrollProbe = el.scrollTop + 90;
            const entries: Array<[PdpSectionTab, HTMLDivElement | null]> = [
              ['overview', overviewSectionRef.current],
              ['details', detailsSectionRef.current],
              ['reviews', reviewsSectionRef.current],
              ['recommended', recommendedSectionRef.current],
            ];
            let current: PdpSectionTab = 'overview';
            for (const [key, node] of entries) {
              if (node && node.offsetTop <= scrollProbe) {
                current = key;
              }
            }
            setActiveSectionTab((prev) => (prev === current ? prev : current));
          }}
          onTouchStart={(e) => {
            if (e.touches.length !== 1) {
              pageSwipeRef.current = null;
              return;
            }
            const target = e.target as HTMLElement | null;
            const ignore = Boolean(
              target?.closest(
                '[data-horizontal-scroll="true"], [data-product-media="true"], input, textarea, select'
              )
            );
            pageSwipeRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              ignore,
            };
          }}
          onTouchEnd={(e) => {
            const state = pageSwipeRef.current;
            pageSwipeRef.current = null;
            if (!state || state.ignore) return;
            const changed = e.changedTouches[0];
            if (!changed) return;
            const dx = changed.clientX - state.x;
            const dy = changed.clientY - state.y;
            if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              if (dx < 0) stepSectionTab(1);
              else stepSectionTab(-1);
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y"
        >
          <div className="w-full max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 py-0 sm:py-6 pb-10 space-y-4 sm:space-y-6">
            <div
              ref={overviewSectionRef}
              className="grid grid-cols-1 lg:grid-cols-12 bg-white sm:rounded-3xl sm:border sm:border-sky-100 sm:shadow-sm overflow-hidden"
            >
            {/* Left Media Preview + Side-by-Side AI Product Review Video */}
            <div className="lg:col-span-6 bg-gradient-to-b from-[#EFF8FE] to-[#F7FBFF] p-4 sm:p-6 flex flex-col gap-3.5 border-b lg:border-b-0 lg:border-r border-sky-100">
              <div
                className={
                  product.videoUrl || product.reviewVideo
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-3 items-start'
                    : 'w-full'
                }
              >
                {/* Product Main Photo — Immediate Horizontal Swipe + Click to Zoom */}
                <div className="relative w-full space-y-2">
                  <div
                    data-product-media="true"
                    className="relative w-full select-none cursor-zoom-in group rounded-2xl overflow-hidden"
                    onTouchStart={(e) => {
                      if (e.touches.length === 1) {
                        swipePointerRef.current = {
                          x: e.touches[0].clientX,
                          y: e.touches[0].clientY,
                          dragged: false,
                        };
                      }
                    }}
                    onTouchMove={(e) => {
                      if (!swipePointerRef.current || e.touches.length !== 1) return;
                      const dx = e.touches[0].clientX - swipePointerRef.current.x;
                      if (Math.abs(dx) > 15) {
                        swipePointerRef.current.dragged = true;
                      }
                    }}
                    onTouchEnd={(e) => {
                      if (!swipePointerRef.current) return;
                      const changed = e.changedTouches[0];
                      if (changed) {
                        const dx = changed.clientX - swipePointerRef.current.x;
                        const dy = changed.clientY - swipePointerRef.current.y;
                        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.1) {
                          swipePointerRef.current.dragged = true;
                          if (dx < 0) goNextSlide();
                          else goPrevSlide();
                        }
                      }
                    }}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      swipePointerRef.current = {
                        x: e.clientX,
                        y: e.clientY,
                        dragged: false,
                      };
                    }}
                    onMouseUp={(e) => {
                      if (!swipePointerRef.current) return;
                      const dx = e.clientX - swipePointerRef.current.x;
                      const dy = e.clientY - swipePointerRef.current.y;
                      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.1) {
                        swipePointerRef.current.dragged = true;
                        if (dx < 0) goNextSlide();
                        else goPrevSlide();
                      }
                    }}
                    onClick={() => {
                      if (swipePointerRef.current?.dragged) {
                        swipePointerRef.current = null;
                        return;
                      }
                      setIsLightboxOpen(true);
                    }}
                  >
                    <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 flex-wrap pointer-events-none">
                      {currentSlide.ownerProduct.discountPercent &&
                        currentSlide.ownerProduct.discountPercent > 0 && (
                          <RedDiscountBadge
                            discountPercent={currentSlide.ownerProduct.discountPercent}
                            size="md"
                          />
                        )}
                      {currentSlide.ownerProduct.isBuyOneGetOne && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-rose-600 to-orange-500 text-white px-2.5 py-1 text-xs font-bold shadow-xs">
                          {t.bogoBadge}
                        </span>
                      )}
                    </div>

                    {/* Top-right wishlist heart, slide counter & zoom trigger */}
                    <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 flex-wrap justify-end">
                      {(() => {
                        const saved = isWishlisted(product.id);
                        return (
                          <button
                            type="button"
                            data-pdp-wishlist-btn={product.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleWishlist(product);
                            }}
                            aria-label={saved ? 'ບັນທຶກເປັນລາຍການທີ່ມັກແລ້ວ' : 'ບັນທຶກເປັນລາຍການທີ່ມັກ'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shadow-xs backdrop-blur-xs transition-all active:scale-95 cursor-pointer ${
                              saved
                                ? 'bg-rose-600 text-white border-rose-400'
                                : 'bg-white/92 hover:bg-rose-50 text-slate-800 hover:text-rose-700 border-white/90'
                            }`}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 shrink-0 ${
                                saved ? 'fill-white text-white' : 'text-rose-500'
                              }`}
                            />
                            <span>
                              {saved ? 'ບັນທຶກແລ້ວ' : 'ບັນທຶກເປັນລາຍການທີ່ມັກ'}
                            </span>
                          </button>
                        );
                      })()}
                      {storeGallerySlides.length > 1 && (
                        <span className="px-2.5 py-1 rounded-full bg-slate-900/65 text-white text-[11px] font-mono-tabular font-bold backdrop-blur-xs">
                          {safeSlideIndex + 1} / {storeGallerySlides.length}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsLightboxOpen(true);
                        }}
                        aria-label="ຂະຫຍາຍຮູບເຕັມຈໍ"
                        className="w-8 h-8 rounded-full bg-slate-900/65 hover:bg-sky-600 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </div>

                    <ProductVisualPreview
                      image={displayedMainImageUrl}
                      alt={currentSlide.caption}
                      variant={effectiveVariant}
                      selectedSize={effectiveSize}
                      isBuyOneGetOne={currentSlide.ownerProduct.isBuyOneGetOne}
                      language={language}
                      className="w-full aspect-square"
                    />

                    {/* Immediate Left / Right Swipe Arrows */}
                    {storeGallerySlides.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goPrevSlide();
                          }}
                          aria-label="Previous store photo"
                          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-800 border border-sky-200 shadow-md flex items-center justify-center transition-all"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goNextSlide();
                          }}
                          aria-label="Next store photo"
                          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-800 border border-sky-200 shadow-md flex items-center justify-center transition-all"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* If swiped onto another product from the same store, offer 1-click switch */}
                  {!currentSlide.isCurrentProduct && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-sky-200 shadow-2xs">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {currentSlide.caption}
                        </p>
                        <p className="text-[11px] font-mono-tabular font-semibold text-sky-700">
                          {formatPrice(currentSlide.ownerProduct.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenSimilar(currentSlide.ownerProduct)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shrink-0 transition-colors"
                      >
                        {language === 'th' ? 'เลือกสินค้านี้' : 'ເລືອກສິນຄ້ານີ້'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Uploaded Product Video — 1:1 Square, Autoplay, Unmuted by default + Mute/Unmute Toggle, Loop */}
                {typeof product.videoUrl === 'string' && product.videoUrl.trim() && (
                  <div className="space-y-1.5">
                    <SquareAutoplayVideo
                      src={product.videoUrl.trim()}
                      durationSec={product.videoDurationSec}
                      defaultUnmuted
                    />
                  </div>
                )}

                {/* AI Product Review Video beside Product Image */}
                {!product.videoUrl && product.reviewVideo && (
                  <div className="space-y-1.5">
                    <ProductReviewVideoPlayer
                      video={product.reviewVideo}
                      productImage={currentSlide.url}
                      productName={displayName}
                    />
                    <p className="text-[10px] text-sky-800 font-semibold flex items-center gap-1 px-1">
                      <Video className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate">{product.reviewVideo.title}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Swipeable Store Photos Strip */}
              {storeGallerySlides.length > 1 && (
                <div
                  data-horizontal-scroll="true"
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full py-1 px-0.5"
                >
                  {storeGallerySlides.map((slide, idx) => {
                    const isSelected = safeSlideIndex === idx;
                    return (
                      <button
                        key={`pdp-store-thumb-${slide.ownerProduct.id}-${idx}`}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        title={slide.caption}
                        className={`relative w-13 h-13 rounded-xl border-2 bg-slate-50 overflow-hidden shrink-0 transition-all ${
                          isSelected
                            ? 'border-sky-600 ring-2 ring-sky-200 scale-105'
                            : 'border-sky-100 hover:border-sky-300 opacity-80 hover:opacity-100'
                        }`}
                      >
                        {slide.url?.trim() ? (
                          <img
                            src={slide.url.trim()}
                            alt={slide.caption}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-slate-500 text-center">
                {language === 'th'
                  ? 'ปัดซ้าย-ขวาเพื่อเลื่อนดูรูปสินค้าทั้งหมดในร้าน · แตะที่รูปเพื่อขยายเต็มจอและซูม'
                  : 'ປັດຊ້າຍ-ຂວາເພື່ອເລື່ອນເບິ່ງຮູບສິນຄ້າທັງໝົດໃນຮ້ານ · ແຕະຮູບເພື່ອຂະຫຍາຍເຕັມຈໍ ແລະ ຊູມ'}
              </p>
            </div>

            {/* Right Details & Buy Actions */}
            <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                {/* Store Header with Unique Realistic Logo + View All Store Products Button */}
                <div className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-50/90 to-cyan-50/50 border border-sky-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <StoreLogoAvatar store={storeMeta.store} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-[10px] font-semibold text-sky-700 leading-none">
                            {t.storeLabel}
                          </p>
                          <span className="text-[10px] text-slate-400">·</span>
                          <span className="text-[10px] font-medium text-slate-500 truncate">
                            {storeMeta.store.city[language]}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate mt-0.5">
                          {storeMeta.storeName}
                        </p>
                      </div>
                    </div>
                    {onViewStoreProducts && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetStore = storeMeta.store;
                          onClose();
                          onViewStoreProducts(targetStore);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full btn-3d-blue text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] transition-transform"
                      >
                        <Store className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          ເບິ່ງສິນຄ້າທັງໝົດໃນຮ້ານ
                          {storeProductCount > 0 ? ` (${storeProductCount})` : ''}
                        </span>
                      </button>
                    )}
                  </div>
                  {storeMeta.store.promotion?.title && (
                    <p className="text-[11px] font-semibold text-rose-700 flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-100">
                      <span>{storeMeta.store.promotion.title}</span>
                      {(storeMeta.store.promotion.startDate ||
                        storeMeta.store.promotion.endDate) && (
                        <span className="text-slate-500 font-normal font-mono-tabular">
                          ({storeMeta.store.promotion.startDate || '...'} –{' '}
                          {storeMeta.store.promotion.endDate || '...'})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <h2
                    id="pdp-title"
                    className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug"
                  >
                    {displayName}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2.5 mt-2 text-xs">
                    <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span className="font-bold text-amber-800 font-mono-tabular">
                        {storeMeta.rating.toFixed(1)}
                      </span>
                      <span className="text-amber-700/80 font-mono-tabular">
                        ({totalReviewCount} {t.reviewsUnit})
                      </span>
                    </div>

                    <span className="text-slate-600 font-semibold font-mono-tabular">
                      {t.soldCountPrefix}{' '}
                      {storeMeta.soldCount.toLocaleString('en-US')}
                    </span>

                    <span className="text-slate-300">·</span>

                    <span className="text-sky-700 font-medium">
                      {isOutOfStock
                        ? t.outOfStock
                        : `${t.inStockPrefix} ${activeStock}`}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="font-mono-tabular text-2xl font-bold text-sky-700">
                      {formatPrice(unitPrice)}
                    </p>
                    {unitOriginalPrice && (
                      <span className="font-mono-tabular text-sm text-slate-400 line-through">
                        {formatPrice(unitOriginalPrice)}
                      </span>
                    )}
                    <RedDiscountBadge
                      discountPercent={product.discountPercent}
                      size="md"
                    />
                  </div>

                  {/* Prominent Per-Product Shipping Fee Indicator */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold border ${
                        unitShippingFee === 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-sky-50 border-sky-200 text-sky-900'
                      }`}
                    >
                      <Truck
                        className={`w-3.5 h-3.5 shrink-0 ${
                          unitShippingFee === 0 ? 'text-emerald-600' : 'text-sky-600'
                        }`}
                      />
                      <span>
                        {t.shippingFeeLabel}:{' '}
                        <strong className="font-mono-tabular">
                          {unitShippingFee === 0
                            ? language === 'th'
                              ? 'ส่งฟรี'
                              : language === 'en'
                              ? 'Free Shipping'
                              : language === 'zh'
                              ? '免运费'
                              : 'ສົ່ງຟຣີ'
                            : formatPrice(unitShippingFee)}
                        </strong>
                      </span>
                    </span>
                  </div>

                  {product.isBuyOneGetOne ? (
                    <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 inline-block">
                      {t.bogoPromoLabel}
                    </p>
                  ) : getLocalizedProductPromotion(product, language) ? (
                    <p className="text-xs font-medium text-sky-800">
                      {t.promoLabel}: {getLocalizedProductPromotion(product, language)}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                    {getLocalizedProductDescription(product, language)}
                  </p>
                  <button
                    type="button"
                    onClick={() => scrollToSection('details')}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0284C7] hover:text-[#0369A1] cursor-pointer"
                  >
                    <span>{pdpLabels.details}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Grouped Product Interactive Sub-Item Selector */}
                {isGroupedProduct && groupedItems.length > 0 && (
                  <div className="pt-1 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-indigo-600" />
                        <span>
                          {language === 'en'
                            ? `Select sub-item in bundle (${groupedItems.length} items)`
                            : language === 'th'
                            ? `เลือกสินค้าย่อยในชุด (${groupedItems.length} รายการ)`
                            : language === 'zh'
                            ? `选择套装内单品（共 ${groupedItems.length} 项）`
                            : `ເລືອກສິນຄ້າຍ່ອຍໃນກຸ່ມ (${groupedItems.length} ລາຍການ)`}
                        </span>
                      </p>
                      {activeGroupedItem && (
                        <span className="text-[11px] font-semibold text-indigo-700 truncate max-w-[55%]">
                          {[
                            activeGroupedItem.brand,
                            activeGroupedItem.color,
                            activeGroupedItem.size,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'ລາຍການທີ່ເລືອກ'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {groupedItems.map((item, idx) => {
                        const isSelected = activeGroupedItem?.id === item.id;
                        const itemHasPromo =
                          Boolean(item.promoPrice) &&
                          (item.promoPrice || 0) > 0 &&
                          (item.promoPrice || 0) < item.price;
                        const displayItemPrice = itemHasPromo
                          ? item.promoPrice || item.price
                          : item.price;
                        const itemOut = item.stock <= 0;
                        const attrs = [
                          item.brand ? `ຍີ່ຫໍ້: ${item.brand}` : '',
                          item.color ? `ສີ: ${item.color}` : '',
                          item.size ? `ຂະໜາດ: ${item.size}` : '',
                        ].filter(Boolean);

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedGroupedItemId(item.id);
                              setQuantity(1);
                              setActiveSlideIndex(0);
                            }}
                            className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-200 shadow-xs'
                                : 'border-slate-200 bg-white hover:border-indigo-300'
                            } ${itemOut ? 'opacity-60' : ''}`}
                          >
                            <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                              {item.imageUrl?.trim() ? (
                                <img
                                  src={item.imageUrl.trim()}
                                  alt={attrs.join(' ') || `ສິນຄ້າຍ່ອຍ #${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-xs font-extrabold text-indigo-500">
                                  #{idx + 1}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {attrs.length > 0
                                  ? attrs.join(' · ')
                                  : `ສິນຄ້າຍ່ອຍລາຍການທີ ${idx + 1}`}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-mono-tabular font-extrabold text-sky-700">
                                  {formatPrice(displayItemPrice)}
                                </span>
                                {itemHasPromo && (
                                  <span className="text-[10px] font-mono-tabular text-slate-400 line-through">
                                    {formatPrice(item.price)}
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[10px] font-semibold ${
                                  itemOut ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {itemOut
                                  ? 'ສິນຄ້າໝົດສະຕັອກ'
                                  : `ຍັງເຫຼືອ ${item.stock} ຊິ້ນ`}
                              </p>
                            </div>

                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Brand Selector (Variable Product Only) */}
                {!isSimpleProduct && !isGroupedProduct && brands.length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-sky-600" />
                      <span>ເລືອກແບຣນສິນຄ້າ:</span>
                      <span className="font-bold text-sky-700">
                        {selectedBrand || brands[0]}
                      </span>
                    </p>
                    <div
                      data-horizontal-scroll="true"
                      className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1"
                    >
                      {brands.map((brand) => {
                        const isSelected = (selectedBrand || brands[0]) === brand;
                        return (
                          <button
                            key={brand}
                            type="button"
                            onClick={() => setSelectedBrand(brand)}
                            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                              isSelected
                                ? 'border-sky-600 bg-sky-50 text-sky-950 ring-2 ring-sky-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                            }`}
                          >
                            <span>{brand}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-sky-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Color Variant Selector (Variable Product Only) */}
                {!isSimpleProduct && !isGroupedProduct && (
                  <div className="pt-1">
                    <p className="text-xs font-semibold text-slate-800 mb-2">
                      {t.chooseColor}:{' '}
                      <span className="font-normal text-sky-700">
                        {displayColor}
                      </span>
                    </p>
                    <div
                      data-horizontal-scroll="true"
                      className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1"
                    >
                      {product.variants.map((variant) => {
                        const isSelected = variant.id === activeVariant.id;
                        const vLabel = getLocalizedColorLabel(variant, language);
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => setSelectedVariantId(variant.id)}
                            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                              isSelected
                                ? 'border-sky-600 bg-sky-50 text-sky-950 ring-2 ring-sky-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: variant.colorHex }}
                            />
                            <span>{vLabel}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-sky-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Size Selector (Variable Product Only) */}
                {!isSimpleProduct && !isGroupedProduct && (
                  <div className="pt-1">
                    <p className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-sky-600" />
                      <span>{t.chooseSize}:</span>
                      <span className="font-normal text-sky-700">
                        {activeSize?.label} ({activeSize?.dimensionText})
                      </span>
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {sizes.map((size) => {
                        const isSelected = size.id === activeSize?.id;
                        return (
                          <button
                            key={size.id}
                            type="button"
                            onClick={() => setSelectedSizeId(size.id)}
                            className={`px-2.5 py-2 rounded-xl text-left border transition-all ${
                              isSelected
                                ? 'border-sky-600 bg-sky-50 text-sky-950 ring-2 ring-sky-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                            }`}
                          >
                            <span className="block text-xs font-bold truncate">
                              {size.label}
                            </span>
                            <span className="block text-[10px] font-mono-tabular text-slate-500 mt-0.5">
                              {size.priceDelta === 0
                                ? t.sizeMainPrice
                                : `+${formatPrice(size.priceDelta)}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Custom Option Groups (Variable Product Only) */}
                {!isSimpleProduct && !isGroupedProduct && customGroups.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {customGroups.map((grp) => {
                      if (!grp.name || grp.options.length === 0) return null;
                      const activeChoice =
                        resolvedCustomOptions[grp.name] || grp.options[0].label;
                      return (
                        <div key={grp.id}>
                          <p className="text-xs font-semibold text-slate-800 mb-2 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                            <span>{grp.name}:</span>
                            <span className="font-bold text-violet-700">
                              {activeChoice}
                            </span>
                          </p>
                          <div
                            data-horizontal-scroll="true"
                            className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1"
                          >
                            {grp.options.map((choice) => {
                              const isSelected = activeChoice === choice.label;
                              return (
                                <button
                                  key={choice.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedCustomOptions((prev) => ({
                                      ...prev,
                                      [grp.name]: choice.label,
                                    }))
                                  }
                                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                    isSelected
                                      ? 'border-violet-600 bg-violet-50 text-violet-950 ring-2 ring-violet-200'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300'
                                  }`}
                                >
                                  <span>{choice.label}</span>
                                  {choice.priceDelta && choice.priceDelta > 0 ? (
                                    <span className="text-[10px] font-mono-tabular text-violet-700">
                                      +{formatPrice(choice.priceDelta)}
                                    </span>
                                  ) : null}
                                  {isSelected && (
                                    <Check className="w-3.5 h-3.5 text-violet-600" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quantity Stepper */}
                <div className="pt-1">
                  <p className="text-xs font-semibold text-slate-800 mb-2">
                    {t.quantityLabel}
                  </p>
                  <div className="inline-flex items-center border border-sky-200 rounded-xl bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2.5 text-slate-600 hover:text-sky-700 hover:bg-sky-50 rounded-l-xl transition-colors"
                      aria-label="-"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-semibold font-mono-tabular text-slate-900">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      className="p-2.5 text-slate-600 hover:text-sky-700 hover:bg-sky-50 rounded-r-xl transition-colors"
                      aria-label="+"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Live Cost Preview */}
                <div className="rounded-2xl bg-[#F8FCFF] border border-sky-100 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{t.subtotalLabel}</span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatPrice(itemSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {t.systemFeeLabel} ({formatPrice(SYSTEM_FEE_PER_ITEM)} ×{' '}
                      {quantity})
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatPrice(systemFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {t.shippingFeeLabel}
                      {hasCustomShippingFee ? '' : ` (${sizeTier})`}
                    </span>
                    <span
                      className={`font-mono-tabular font-medium ${
                        shippingFee === 0 ? 'text-emerald-700 font-bold' : 'text-slate-900'
                      }`}
                    >
                      {shippingFee === 0
                        ? language === 'th'
                          ? 'ส่งฟรี'
                          : language === 'en'
                          ? 'Free'
                          : language === 'zh'
                          ? '免运费'
                          : 'ສົ່ງຟຣີ'
                        : formatPrice(shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-sky-950 pt-1.5 border-t border-sky-100">
                    <span>{t.grandTotalLabel}</span>
                    <span className="font-mono-tabular text-sky-700">
                      {formatPrice(estimatedGrandTotal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-sky-100">
                {justAddedNotice && (
                  <p className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      ເພີ່ມສິນຄ້າໃສ່ກະຕ່າແລ້ວ — ທ່ານສາມາດເລືອກຊື້ຕໍ່ໄດ້ເລີຍ
                    </span>
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  {(() => {
                    const inCartQty = cartQuantityByProductId[product.id] || 0;
                    return (
                      <button
                        type="button"
                        data-pdp-add-cart={product.id}
                        disabled={isOutOfStock}
                        onClick={(e) => {
                          onAddToCart(
                            effectiveProductForCart,
                            effectiveVariant,
                            quantity,
                            effectiveSize,
                            e.currentTarget.getBoundingClientRect(),
                            effectiveBrand,
                            !isSimpleProduct &&
                              !isGroupedProduct &&
                              Object.keys(resolvedCustomOptions).length > 0
                              ? resolvedCustomOptions
                              : undefined,
                            !isSimpleProduct &&
                              !isGroupedProduct &&
                              customOptionsPriceDelta > 0
                              ? customOptionsPriceDelta
                              : undefined
                          );
                          // Keep modal open (prevent page reset) so customer can continue selecting smoothly
                          setJustAddedNotice(true);
                          window.setTimeout(() => setJustAddedNotice(false), 2600);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold border disabled:opacity-50 rounded-xl transition-all whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                          inCartQty > 0
                            ? 'bg-slate-950 hover:bg-slate-900 text-white border-slate-900 shadow-sm'
                            : 'text-sky-800 bg-sky-50 hover:bg-sky-100 border-sky-200'
                        }`}
                      >
                        <ShoppingCart className="w-4 h-4 shrink-0" />
                        <span>
                          {inCartQty > 0
                            ? `ຢູ່ໃນກະຕ່າ (${inCartQty}) · + ເພີ່ມອີກ`
                            : t.addToCartBtn}
                        </span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => {
                      onBuyNow(
                        effectiveProductForCart,
                        effectiveVariant,
                        quantity,
                        effectiveSize,
                        effectiveBrand,
                        !isSimpleProduct &&
                          !isGroupedProduct &&
                          Object.keys(resolvedCustomOptions).length > 0
                          ? resolvedCustomOptions
                          : undefined,
                        !isSimpleProduct &&
                          !isGroupedProduct &&
                          customOptionsPriceDelta > 0
                          ? customOptionsPriceDelta
                          : undefined
                      );
                      onClose();
                    }}
                    className="ms-customer-cta flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] disabled:opacity-50 rounded-xl shadow-[0_8px_20px_-6px_rgba(2,132,199,0.42)] transition-all whitespace-nowrap cursor-pointer"
                  >
                    <CreditCardCheckIcon className="w-5 h-5 shrink-0" />
                    <span>
                      {t.buyNowBtn} · {formatPrice(estimatedGrandTotal)}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Product Details & Specs Section */}
          <div
            ref={detailsSectionRef}
            className="bg-white sm:rounded-3xl border-y sm:border border-sky-100 p-4 sm:p-7 space-y-4 scroll-mt-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-[#0284C7] shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    {pdpLabels.specsTitle}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {displayCategory} · <span className="font-mono-tabular">{product.sku}</span>
                  </p>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {getLocalizedProductDescription(product, language)}
            </p>

            <div className="rounded-2xl bg-[#F0F7FF] border border-sky-100 p-3.5 text-xs text-slate-700 space-y-1.5">
              <p className="font-medium leading-relaxed">
                {getLocalizedProductSpecs(product, language)}
                {!isSimpleProduct && effectiveSize
                  ? ` · ${effectiveSize.dimensionText}`
                  : ''}
              </p>
              {getLocalizedProductPromotion(product, language) && (
                <p className="text-sky-800 font-semibold pt-1.5 border-t border-sky-200/70">
                  {t.promoLabel}: {getLocalizedProductPromotion(product, language)}
                </p>
              )}
            </div>

            <div className="bg-gradient-to-r from-sky-50 via-white to-cyan-50 border border-sky-200 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <StoreLogoAvatar store={storeMeta.store} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-sky-950 truncate">
                    {storeMeta.storeName}
                  </p>
                  <p className="text-xs text-slate-600 truncate">
                    {storeMeta.store.city[language]} · ★ {storeMeta.rating.toFixed(1)} · {t.soldCountPrefix}{' '}
                    {storeMeta.soldCount.toLocaleString('en-US')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {onViewStoreProducts && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetStore = storeMeta.store;
                      onClose();
                      onViewStoreProducts(targetStore);
                    }}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-sky-800 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Store className="w-3.5 h-3.5 shrink-0" />
                    <span>{pdpLabels.same_store}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenStoreChat?.(storeMeta.store, product)}
                  className="ms-customer-cta flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>ແຊັດກັບທາງຮ້ານ</span>
                </button>
              </div>
            </div>
          </div>

          {/* Customer Reviews & Feedback Comments Section */}
          <div
            ref={reviewsSectionRef}
            className="bg-[#FAFDFF] sm:rounded-3xl border-y sm:border border-sky-100 p-4 sm:p-7 space-y-5 scroll-mt-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    {t.reviewsSectionTitle}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {storeMeta.storeName} · {t.soldCountPrefix}{' '}
                    {storeMeta.soldCount.toLocaleString('en-US')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-white border border-amber-200 rounded-2xl px-4 py-2.5 self-start sm:self-auto">
                <span className="font-mono-tabular text-2xl font-bold text-amber-600">
                  {storeMeta.rating.toFixed(1)}
                </span>
                <div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((starIdx) => (
                      <Star
                        key={starIdx}
                        className={`w-3.5 h-3.5 ${
                          starIdx <= Math.round(storeMeta.rating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                    {totalReviewCount} {t.reviewsUnit} · {t.soldCountPrefix}{' '}
                    {storeMeta.soldCount.toLocaleString('en-US')}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {allReviews.length === 0 ? (
                <div className="bg-white border border-dashed border-sky-200 rounded-2xl p-6 text-center space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-700">
                    {language === 'th'
                      ? 'ยังไม่มีรีวิวจากผู้ใช้งานจริงสำหรับสินค้านี้'
                      : language === 'en'
                      ? 'No customer reviews yet for this product'
                      : language === 'zh'
                      ? '暂无真实用户评价'
                      : 'ຍັງບໍ່ມີຣີວິວຈາກຜູ້ໃຊ້ງານຕົວຈິງສຳລັບສິນຄ້ານີ້'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {language === 'th'
                      ? 'รีวิวจากลูกค้าที่ซื้อจริงจะแสดงที่นี่'
                      : language === 'en'
                      ? 'Real customer reviews will appear here.'
                      : 'ຣີວິວຈາກລູກຄ້າຕົວຈິງຈະສະແດງຢູ່ບ່ອນນີ້'}
                  </p>
                </div>
              ) : (
                allReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white border border-sky-100 rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          {rev.reviewerName}
                        </span>
                        {rev.verified && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{t.verifiedBuyerBadge}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">
                          {rev.dateLabel}
                        </span>
                        {isAdmin && onAdminDeleteReview && (
                          <button
                            type="button"
                            onClick={() => {
                              const ok = window.confirm(
                                language === 'th'
                                  ? `ยืนยันลบรีวิวของ "${rev.reviewerName}"?`
                                  : `ຢືນຢັນລຶບຣີວິວຂອງ "${rev.reviewerName}" ບໍ່?`
                              );
                              if (!ok) return;
                              onAdminDeleteReview({
                                reviewId: rev.id,
                                productId: product.id,
                                orderId: rev.orderId,
                              });
                              setReviewsVersion((v) => v + 1);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[10px] font-bold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{language === 'th' ? 'ลบรีวิว' : 'ລຶບຣີວິວ'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(rev.rating > 0 || rev.variantBought) && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {rev.rating > 0 && (
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                        {rev.variantBought && (
                          <span className="text-[11px] text-slate-500">
                            {rev.variantBought}
                          </span>
                        )}
                      </div>
                    )}

                    {rev.comment && (
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {rev.comment}
                      </p>
                    )}

                    {rev.photos && rev.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {rev.photos.map((photoUrl, pIdx) => (
                          <img
                            key={`${rev.id}-img-${pIdx}`}
                            src={photoUrl}
                            alt={rev.reviewerName}
                            className="w-16 h-16 rounded-xl object-cover border border-sky-100"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Write Customer Feedback Form */}
            <form
              onSubmit={handlePostReview}
              className="bg-white border border-sky-100 rounded-2xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  {t.writeReviewTitle}
                </p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        setNewReviewStars((prev) => (prev === s ? 0 : s))
                      }
                      aria-label={`${s} stars`}
                      className="p-0.5"
                    >
                      <Star
                        className={`w-5 h-5 transition-colors ${
                          s <= newReviewStars
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 hover:text-amber-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  placeholder={t.writeReviewPlaceholder}
                  className="flex-1 px-4 py-2.5 text-xs sm:text-sm border-2 border-blue-500 rounded-full focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 bg-white transition-all"
                />
                <button
                  type="submit"
                  disabled={newReviewStars === 0 && !newReviewComment.trim()}
                  className="inline-flex items-center justify-center gap-1.5 pl-2 pr-4 py-1.5 text-xs sm:text-sm font-bold text-blue-700 bg-white border-2 border-blue-500 hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-full transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <GradientSendIcon className="w-7 h-7 shrink-0" />
                  <span>{t.submitReviewBtn}</span>
                </button>
              </div>
            </form>

            {/* Category 5.3: Store Chat Button directly below Reviews & Comments */}
            <div className="bg-gradient-to-r from-sky-50 via-white to-cyan-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <StoreLogoAvatar store={storeMeta.store} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-sky-950 truncate">
                    ສອບຖາມຂໍ້ມູນສິນຄ້າກັບ {storeMeta.storeName}
                  </p>
                  <p className="text-xs text-slate-600">
                    ແຊັດສອບຖາມສະຕັອກ ໄຊສ໌ ສີ ຫຼື ລາຍລະອຽດເພີ່ມເຕີມໄດ້ໂດຍກົງກັບທາງຮ້ານ
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenStoreChat?.(storeMeta.store, product)}
                className="ms-customer-cta w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>ແຊັດກັບທາງຮ້ານ</span>
              </button>
            </div>
          </div>

          {/* Category 2.5: Recommended Horizontal Shelf + Infinite Scroll Similar Products */}
          <div
            ref={recommendedSectionRef}
            className="bg-white sm:rounded-3xl border-y sm:border border-sky-100 p-4 sm:p-7 space-y-5 scroll-mt-4"
          >
            {/* Lazada-style Horizontal Swipeable Shelf: From Same Store / Similar Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div
                  data-horizontal-scroll="true"
                  className="flex items-center gap-4 overflow-x-auto no-scrollbar"
                >
                  {sameStoreProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShelfTab('same_store');
                        shelfScrollRef.current?.scrollTo({
                          left: 0,
                          behavior: 'smooth',
                        });
                      }}
                      className={`shrink-0 pb-1.5 text-xs sm:text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                        shelfTab === 'same_store'
                          ? 'border-[#0284C7] text-[#0284C7] font-extrabold'
                          : 'border-transparent text-slate-500 hover:text-sky-700 font-semibold'
                      }`}
                    >
                      {pdpLabels.same_store} ({sameStoreProducts.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShelfTab('similar');
                      shelfScrollRef.current?.scrollTo({
                        left: 0,
                        behavior: 'smooth',
                      });
                    }}
                    className={`shrink-0 pb-1.5 text-xs sm:text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      shelfTab === 'similar' || sameStoreProducts.length === 0
                        ? 'border-[#0284C7] text-[#0284C7] font-extrabold'
                        : 'border-transparent text-slate-500 hover:text-sky-700 font-semibold'
                    }`}
                  >
                    {pdpLabels.similar}
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      shelfScrollRef.current?.scrollBy({
                        left: -260,
                        behavior: 'smooth',
                      })
                    }
                    aria-label="Scroll shelf left"
                    className="w-8 h-8 rounded-full border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-sky-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      shelfScrollRef.current?.scrollBy({
                        left: 260,
                        behavior: 'smooth',
                      })
                    }
                    aria-label="Scroll shelf right"
                    className="w-8 h-8 rounded-full border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-sky-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={shelfScrollRef}
                data-horizontal-scroll="true"
                className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
              >
                {(shelfTab === 'same_store' && sameStoreProducts.length > 0
                  ? sameStoreProducts
                  : similarPool.slice(0, 14)
                ).map((item) => {
                  const itemStore = getProductStoreMeta(item, language, stores);
                  const itemInCart = cartQuantityByProductId[item.id] || 0;
                  const itemIsGrouped =
                    item.productType === 'grouped' &&
                    Boolean(item.groupedItems && item.groupedItems.length > 0);
                  const defaultItemSize = item.sizes?.[1] || item.sizes?.[0];
                  const itemOut = item.stock <= 0;

                  return (
                    <article
                      key={`shelf-${shelfTab}-${item.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenSimilar(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenSimilar(item);
                        }
                      }}
                      className="group w-[152px] sm:w-[176px] shrink-0 snap-start bg-[#FAFDFF] hover:bg-white border border-sky-100 hover:border-sky-300 rounded-2xl overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500"
                    >
                      <ProductMediaBox
                        compact
                        product={item}
                        language={language}
                        className="aspect-square w-full border-b border-sky-50"
                      />

                      <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-sky-700 line-clamp-2 leading-snug">
                          {getLocalizedProductName(item, language)}
                        </p>

                        <div className="flex items-end justify-between gap-1.5 pt-0.5">
                          <div className="min-w-0 space-y-0.5">
                            <span className="block font-mono-tabular text-xs sm:text-sm font-extrabold text-[#0369A1] truncate leading-tight">
                              {formatPrice(item.price)}
                            </span>
                            <div className="flex items-center gap-1 text-[10px] text-slate-500 leading-none">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                              <span className="font-bold text-amber-600 font-mono-tabular shrink-0">
                                {itemStore.rating.toFixed(1)}
                              </span>
                              {itemStore.soldCount > 0 && (
                                <span className="font-mono-tabular truncate">
                                  · {itemStore.soldCount.toLocaleString('en-US')}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={itemOut}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (itemIsGrouped) {
                                handleOpenSimilar(item);
                                return;
                              }
                              onAddToCart(
                                item,
                                item.variants[0],
                                1,
                                defaultItemSize,
                                e.currentTarget.getBoundingClientRect(),
                                item.brandOptions?.[0]
                              );
                            }}
                            aria-label={t.addToCartBtn}
                            className={`relative rounded-xl disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 ${
                              itemInCart > 0
                                ? 'h-7 px-1.5 gap-0.5 bg-slate-950 hover:bg-slate-900 text-white border border-slate-800'
                                : 'w-7 h-7 bg-[#0284C7] hover:bg-[#0369A1] text-white'
                            }`}
                          >
                            {itemInCart > 0 ? (
                              <>
                                <ShoppingCart className="w-3 h-3 shrink-0" />
                                <span className="text-[10px] font-mono-tabular font-extrabold leading-none">
                                  {itemInCart}
                                </span>
                              </>
                            ) : (
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-100">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    ສິນຄ້າຄ້າຍຄືກັນແນະນຳສຳລັບທ່ານ
                  </h3>
                  <p className="text-xs text-slate-500">
                    ເລື່ອນລົງເພື່ອເບິ່ງສິນຄ້າໃກ້ຄຽງເພີ່ມເຕີມໄດ້ບໍ່ຈຳກັດ
                  </p>
                </div>
              </div>

              <BackReturnButton
                compact
                onClick={handleBackOneStep}
                label={t.backBtn}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {infiniteSimilarList.map(({ product: simProd, renderKey }) => {
                const simStore = getProductStoreMeta(simProd, language, stores);
                return (
                  <div
                    key={renderKey}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenSimilar(simProd)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenSimilar(simProd);
                      }
                    }}
                    className="group text-left bg-[#FAFDFF] hover:bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-2.5 space-y-2 shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500"
                  >
                    <div className="space-y-2 w-full">
                      <ProductMediaBox
                        compact
                        product={simProd}
                        language={language}
                        className="aspect-square rounded-xl border border-sky-50"
                      />
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StoreLogoAvatar store={simStore.store} size="xs" />
                        <span className="text-[10px] font-semibold text-sky-800 truncate">
                          {simStore.storeName}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 group-hover:text-sky-700 line-clamp-2 leading-snug">
                        {getLocalizedProductName(simProd, language)}
                      </p>
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-1">
                      <span className="font-mono-tabular text-xs sm:text-sm font-bold text-[#0891B2]">
                        {formatPrice(simProd.price)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {simStore.rating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Infinite scroll sentinel */}
            <div
              ref={sentinelRef}
              className="py-4 text-center flex flex-col items-center gap-2"
            >
              <span className="text-xs font-semibold text-sky-600">
                ກຳລັງໂຫຼດສິນຄ້າຄ້າຍຄືກັນເພີ່ມເຕີມ...
              </span>
              <BackReturnButton
                compact
                onClick={handleBackOneStep}
                label={t.backBtn}
              />
            </div>
          </div>
          </div>
        </div>
      </div>

      <ImageLightboxModal
        isOpen={isLightboxOpen}
        images={lightboxItems}
        initialIndex={safeSlideIndex}
        onClose={() => setIsLightboxOpen(false)}
      />
    </div>
  );
};
