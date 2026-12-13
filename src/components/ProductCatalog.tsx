import React, { useMemo, useState, useEffect } from 'react';
import { Search, ShoppingCart, CreditCard, Package, Store, Star } from 'lucide-react';
import { CATEGORIES, FEATURED_COLLECTIONS } from '../data/products';
import { getProductStoreMeta } from '../data/storeReviews';
import {
  AppLanguage,
  CollectionFilter,
  Product,
  ProductCategory,
  ProductSize,
  ProductVariant,
} from '../types/shop';
import {
  TRANSLATIONS,
  getLocalizedCategoryLabel,
  getLocalizedCollectionLabel,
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
import { BackReturnButton } from './BackReturnButton';
import { useCurrency } from '../context/CurrencyContext';

interface ProductCatalogProps {
  products: Product[];
  language: AppLanguage;
  onBack: () => void;
  selectedCategory?: ProductCategory;
  onSelectCategory?: (category: ProductCategory) => void;
  selectedCollection?: CollectionFilter;
  onSelectCollection?: (collection: CollectionFilter) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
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

const PAGE_SIZE = 30;

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  products,
  language,
  onBack,
  selectedCategory: controlledCategory,
  onSelectCategory,
  selectedCollection: controlledCollection,
  onSelectCollection,
  searchQuery: controlledSearch,
  onSearchChange,
  onSelectProduct,
  onQuickAdd,
  onBuyNow,
}) => {
  const { formatPrice } = useCurrency();
  const [internalCategory, setInternalCategory] = useState<ProductCategory>('all');
  const selectedCategory = controlledCategory ?? internalCategory;
  const setSelectedCategory = (cat: ProductCategory) => {
    if (onSelectCategory) onSelectCategory(cat);
    else setInternalCategory(cat);
  };

  const [internalCollection, setInternalCollection] = useState<CollectionFilter>('all');
  const selectedCollection = controlledCollection ?? internalCollection;
  const setSelectedCollection = (col: CollectionFilter) => {
    if (onSelectCollection) onSelectCollection(col);
    else setInternalCollection(col);
  };

  const [internalSearch, setInternalSearch] = useState('');
  const searchQuery = controlledSearch ?? internalSearch;
  const setSearchQuery = (q: string) => {
    if (onSearchChange) onSearchChange(q);
    else setInternalSearch(q);
  };

  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const t = TRANSLATIONS[language];

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, selectedCollection, searchQuery]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'all' || product.category === selectedCategory;

      const matchesCollection =
        selectedCollection === 'all' ||
        (product.collectionTags && product.collectionTags.includes(selectedCollection)) ||
        (selectedCollection === 'promotion' &&
          ((product.discountPercent || 0) > 0 || product.isBuyOneGetOne));

      const storeMeta = getProductStoreMeta(product, language);
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.nameEn.toLowerCase().includes(q) ||
        (product.nameTh && product.nameTh.toLowerCase().includes(q)) ||
        (product.nameZh && product.nameZh.toLowerCase().includes(q)) ||
        storeMeta.storeName.toLowerCase().includes(q) ||
        product.categoryLabel.toLowerCase().includes(q) ||
        product.promotion.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q);

      return matchesCategory && matchesCollection && matchesSearch;
    });
  }, [products, selectedCategory, selectedCollection, searchQuery, language]);

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProducts.length;

  const renderCollectionIcon = (colId: CollectionFilter) => {
    switch (colId) {
      case 'promotion':
        return <PromoCollectionLogo className="w-5 h-5 shrink-0" />;
      case 'best-seller':
        return <BestSellerCollectionLogo className="w-5 h-5 shrink-0" />;
      case 'trending':
        return <TrendingCollectionLogo className="w-5 h-5 shrink-0" />;
      case 'new-arrival':
        return <NewArrivalCollectionLogo className="w-5 h-5 shrink-0" />;
      default:
        return null;
    }
  };

  return (
    <section id="catalog" className="py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Header with Top-Right Back Return Button */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-sky-700 mb-1">
              {t.catalogKicker} · {products.length} {t.itemsUnit}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-sky-950 tracking-tight">
              {t.catalogHeading}
            </h2>
          </div>

          <BackReturnButton onClick={onBack} label={t.backBtn} />
        </div>

        {/* Search bar */}
        <div className="mb-5">
          <div className="w-full md:w-96 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchBtn}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-sky-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200 transition-colors"
            />
          </div>
        </div>

        {/* 4 Featured Collection Tabs */}
        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4"
          role="tablist"
          aria-label={t.colPromo}
        >
          {FEATURED_COLLECTIONS.map((col) => {
            const isActive = selectedCollection === col.id;
            return (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCollection(col.id)}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-white text-slate-700 border-sky-100 hover:border-sky-300 hover:bg-sky-50/50'
                }`}
              >
                {renderCollectionIcon(col.id)}
                <span>{getLocalizedCollectionLabel(col.id, language)}</span>
              </button>
            );
          })}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center justify-between gap-4 mb-8 flex-wrap">
          <div
            className="flex items-center gap-1.5 p-1.5 bg-[#EAF5FC] border border-sky-100 rounded-xl overflow-x-auto"
            role="tablist"
            aria-label={t.categories.all}
          >
            {CATEGORIES.map((category) => {
              const isActive = selectedCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-sky-900 shadow-xs'
                      : 'text-slate-600 hover:text-sky-900 hover:bg-white/50'
                  }`}
                >
                  {getLocalizedCategoryLabel(category.id, language)}
                </button>
              );
            })}
          </div>

          <p className="text-xs font-medium text-slate-500 font-mono-tabular">
            {t.foundItemsPrefix} {filteredProducts.length} {t.itemsUnit} ({t.showingItemsPrefix} {displayedProducts.length})
          </p>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-sky-100 rounded-2xl p-12 text-center">
            <Package className="w-10 h-10 text-sky-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-slate-900">
              {t.noCatalogResultsTitle}
            </p>
            <p className="text-sm text-slate-500 mt-1 mb-4">
              {t.noCatalogResultsSubtitle}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedCollection('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-sm font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
            >
              {t.showAllProductsBtn}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {displayedProducts.map((product) => {
                const isOutOfStock = product.stock <= 0;
                const defaultSize = product.sizes?.[1] || product.sizes?.[0];
                const localizedName = getLocalizedProductName(product, language);
                const storeMeta = getProductStoreMeta(product, language);

                return (
                  <article
                    key={product.id}
                    className="group bg-white border border-sky-100 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-sky-200"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="text-left focus-visible:outline-2 focus-visible:outline-sky-600 w-full"
                    >
                      <ProductMediaBox
                        product={product}
                        language={language}
                        className="aspect-[4/3] border-b border-sky-50"
                      />
                    </button>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-semibold text-sky-800 bg-sky-50 border border-sky-100 px-2 py-0.5 rounded-md truncate">
                            <Store className="w-3 h-3 text-sky-600 shrink-0" />
                            <span className="truncate">{storeMeta.storeName}</span>
                          </span>
                          <span
                            className={`font-mono-tabular font-semibold whitespace-nowrap shrink-0 ${
                              isOutOfStock ? 'text-rose-600' : 'text-sky-700'
                            }`}
                          >
                            {isOutOfStock
                              ? t.outOfStock
                              : `${t.inStockPrefix}: ${product.stock}`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left block w-full"
                        >
                          <h3 className="text-base font-semibold text-slate-900 group-hover:text-sky-700 transition-colors leading-snug line-clamp-2">
                            {localizedName}
                          </h3>
                        </button>

                        {/* Star Rating + Review Count + Sold Count */}
                        <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 font-mono-tabular">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>{storeMeta.rating.toFixed(1)}</span>
                          </span>
                          <span className="text-slate-400 font-mono-tabular">
                            ({storeMeta.reviewCount} {t.reviewsUnit})
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono-tabular font-medium text-slate-600">
                            {t.soldCountPrefix} {storeMeta.soldCount.toLocaleString('en-US')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1.5">
                            {product.variants.slice(0, 4).map((v) => (
                              <span
                                key={v.id}
                                title={v.label}
                                className="w-3.5 h-3.5 rounded-full border border-slate-300"
                                style={{ backgroundColor: v.colorHex }}
                              />
                            ))}
                            <span className="text-[11px] text-slate-400">
                              {product.variants.length} {t.colorsUnit}
                            </span>
                          </div>
                          {product.sizes && product.sizes.length > 0 && (
                            <span className="text-[11px] text-slate-500 font-mono-tabular">
                              {product.sizes.length} {t.sizesUnit}
                            </span>
                          )}
                        </div>

                        {product.isBuyOneGetOne ? (
                          <p className="text-xs font-semibold text-rose-600 line-clamp-1">
                            {t.bogoPromoLabel}
                          </p>
                        ) : (
                          <p className="text-xs font-medium text-sky-700 line-clamp-1">
                            {product.promotion}
                          </p>
                        )}

                        <div className="pt-1 flex items-center gap-2 flex-wrap">
                          <span className="font-mono-tabular text-lg font-bold text-sky-950">
                            {formatPrice(product.price)}
                          </span>
                          {product.originalPrice && product.originalPrice > product.price && (
                            <span className="font-mono-tabular text-xs text-slate-400 line-through">
                              {formatPrice(product.originalPrice)}
                            </span>
                          )}
                          <RedDiscountBadge discountPercent={product.discountPercent} />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-sky-50 grid grid-cols-2 gap-2.5">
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
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.addToCartBtn}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() =>
                            onBuyNow(product, product.variants[0], defaultSize)
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <CreditCard className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.buyNowBtn}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="px-6 py-3 text-sm font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-2xl shadow-xs transition-colors"
                >
                  {t.loadMoreBtn} (+{Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)})
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
