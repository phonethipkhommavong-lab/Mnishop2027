import { OrderRecord, Product, StoreProfile } from '../types/shop';
import { ProductReview } from '../data/storeReviews';

export const CUSTOM_REVIEWS_STORAGE_KEY = 'minishop_user_reviews_v1';
export const DELETED_REVIEWS_STORAGE_KEY = 'minishop_deleted_reviews_v1';
export const REAL_REVIEWS_UPDATED_EVENT = 'minishop:reviews-updated';

export interface StoredCustomProductReview extends ProductReview {
  productId: string;
  storeId?: string;
  productName?: string;
  photos?: string[];
  createdAt?: number;
  source?: 'product' | 'order';
  orderId?: string;
}

export interface UnifiedRealReview extends ProductReview {
  productId: string;
  productName: string;
  storeId: string;
  storeName: string;
  photos?: string[];
  createdAt: number;
  source: 'order' | 'product';
  orderId?: string;
}

export interface RealStoreReviewSummary {
  storeId: string;
  rating: number;
  reviewCount: number;
  totalSoldCount: number;
  starCounts: Record<1 | 2 | 3 | 4 | 5, number>;
  reviews: UnifiedRealReview[];
}

export type CustomReviewsMap = Record<string, StoredCustomProductReview[]>;

let cachedOrdersSnapshot: OrderRecord[] = [];
let cachedProductsSnapshot: Product[] = [];

export function syncRealShopMetricsSnapshot(
  orders: OrderRecord[],
  products?: Product[]
): void {
  cachedOrdersSnapshot = Array.isArray(orders) ? orders : [];
  if (Array.isArray(products)) {
    cachedProductsSnapshot = products;
  }
}

export function getCachedOrdersSnapshot(): OrderRecord[] {
  return cachedOrdersSnapshot;
}

export function getCachedProductsSnapshot(): Product[] {
  return cachedProductsSnapshot;
}

export function readCustomReviewsMap(): CustomReviewsMap {
  try {
    const raw = localStorage.getItem(CUSTOM_REVIEWS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as CustomReviewsMap;
  } catch {
    return {};
  }
}

export function writeCustomReviewsMap(nextMap: CustomReviewsMap): void {
  try {
    localStorage.setItem(CUSTOM_REVIEWS_STORAGE_KEY, JSON.stringify(nextMap));
  } catch {
    // ignore quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REAL_REVIEWS_UPDATED_EVENT));
  }
}

export function readDeletedReviewIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_REVIEWS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

function writeDeletedReviewIds(ids: Set<string>): void {
  try {
    localStorage.setItem(
      DELETED_REVIEWS_STORAGE_KEY,
      JSON.stringify(Array.from(ids))
    );
  } catch {
    // ignore quota errors
  }
}

export function addRealProductReview(
  productId: string,
  entry: StoredCustomProductReview
): CustomReviewsMap {
  const current = readCustomReviewsMap();
  const nextMap: CustomReviewsMap = {
    ...current,
    [productId]: [
      {
        ...entry,
        productId,
        createdAt: entry.createdAt ?? Date.now(),
        source: entry.source ?? 'product',
      },
      ...(current[productId] || []),
    ],
  };
  writeCustomReviewsMap(nextMap);
  return nextMap;
}

export function deleteRealReviewByAdmin(params: {
  reviewId: string;
  productId?: string;
}): CustomReviewsMap {
  const { reviewId, productId } = params;
  const current = readCustomReviewsMap();
  const nextMap: CustomReviewsMap = {};
  for (const [pid, list] of Object.entries(current)) {
    if (productId && pid !== productId) {
      nextMap[pid] = list;
      continue;
    }
    const filtered = (Array.isArray(list) ? list : []).filter(
      (r) => r.id !== reviewId
    );
    if (filtered.length > 0) {
      nextMap[pid] = filtered;
    }
  }
  const deletedIds = readDeletedReviewIds();
  deletedIds.add(reviewId);
  writeDeletedReviewIds(deletedIds);
  writeCustomReviewsMap(nextMap);
  return nextMap;
}

/**
 * Counts only real confirmed/paid/fulfilled orders (excludes cancelled & unpaid orders).
 */
export function isOrderCountedAsRealSale(order: OrderRecord): boolean {
  if (!order) return false;
  if (
    order.paymentStatus === 'ຍົກເລີກແລ້ວ' ||
    order.fulfillmentStage === 'cancelled' ||
    Boolean(order.cancelledAt) ||
    order.outOfStockRefunded === true
  ) {
    return false;
  }
  if (order.paymentStatus === 'ຈ່າຍແລ້ວ') return true;
  if (
    order.fulfillmentStage === 'paid' ||
    order.fulfillmentStage === 'packing' ||
    order.fulfillmentStage === 'shipping' ||
    order.fulfillmentStage === 'delivered'
  ) {
    return true;
  }
  if (
    order.trackingStatus === 'ກຳລັງກຽມອໍເດີ້' ||
    order.trackingStatus === 'ຝາກອໍເດີ້ແລ້ວ' ||
    order.trackingStatus === 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ' ||
    order.trackingStatus === 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ'
  ) {
    return true;
  }
  return false;
}

export function computeRealSalesByProduct(
  orders: OrderRecord[] = cachedOrdersSnapshot
): Map<string, number> {
  const sales = new Map<string, number>();
  for (const order of orders) {
    if (!isOrderCountedAsRealSale(order)) continue;
    for (const item of order.items || []) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0 || !item.productId) continue;
      sales.set(item.productId, (sales.get(item.productId) || 0) + qty);
    }
  }
  return sales;
}

export function getRealProductSoldCount(
  productId: string,
  orders: OrderRecord[] = cachedOrdersSnapshot
): number {
  let total = 0;
  for (const order of orders) {
    if (!isOrderCountedAsRealSale(order)) continue;
    for (const item of order.items || []) {
      if (item.productId === productId) {
        total += Math.max(0, Number(item.quantity) || 0);
      }
    }
  }
  return total;
}

function parseTimestamp(str?: string): number {
  if (!str) return 0;
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) ? parsed : 0;
}

function resolveStoreIdFromItemOrProduct(
  productId: string,
  itemStoreId: string | undefined,
  productById: Map<string, Product>,
  resolveFallbackStoreId: (p: Product) => string
): string {
  if (itemStoreId && itemStoreId.trim()) return itemStoreId.trim();
  const prod = productById.get(productId);
  if (prod) {
    if (prod.storeId && prod.storeId.trim()) return prod.storeId.trim();
    return resolveFallbackStoreId(prod);
  }
  return 'store-minishop-official';
}

export function buildAllUnifiedRealReviews(params: {
  products?: Product[];
  stores?: StoreProfile[];
  orders?: OrderRecord[];
  customReviewsMap?: CustomReviewsMap;
  resolveStoreIdForProduct?: (p: Product) => string;
}): UnifiedRealReview[] {
  const products = params.products ?? cachedProductsSnapshot;
  const stores = params.stores ?? [];
  const orders = params.orders ?? cachedOrdersSnapshot;
  const customMap = params.customReviewsMap ?? readCustomReviewsMap();
  const deletedIds = readDeletedReviewIds();

  const productById = new Map<string, Product>();
  for (const p of products) {
    productById.set(p.id, p);
  }
  const storeById = new Map<string, StoreProfile>();
  for (const s of stores) {
    storeById.set(s.id, s);
  }
  const fallbackStoreResolver =
    params.resolveStoreIdForProduct ||
    ((p: Product) => p.storeId || 'store-minishop-official');

  const results: UnifiedRealReview[] = [];
  const seenIds = new Set<string>();

  // 1. Real verified reviews submitted on real orders (order.review)
  for (const order of orders) {
    if (!order.review) continue;
    const rev = order.review;
    const orderItems = Array.isArray(order.items) ? order.items : [];
    const primaryItem = orderItems[0];
    const uniqueProductIds = Array.from(
      new Set(orderItems.map((it) => it.productId).filter(Boolean))
    );
    const targetProductIds =
      uniqueProductIds.length > 0 ? uniqueProductIds : [primaryItem?.productId || `order-${order.orderId}`];

    for (const pid of targetProductIds) {
      const reviewId = `order-rev-${order.orderId}-${pid}`;
      const legacyOrderReviewId = `order-rev-${order.orderId}`;
      if (deletedIds.has(reviewId) || deletedIds.has(legacyOrderReviewId) || seenIds.has(reviewId)) {
        continue;
      }
      seenIds.add(reviewId);
      const matchedItem = orderItems.find((it) => it.productId === pid) || primaryItem;
      const prod = productById.get(pid);
      const storeId = resolveStoreIdFromItemOrProduct(
        pid,
        matchedItem?.storeId,
        productById,
        fallbackStoreResolver
      );
      const store = storeById.get(storeId);
      const variantLabel = (matchedItem?.variant || '').trim();

      results.push({
        id: reviewId,
        productId: pid,
        productName: matchedItem?.name || prod?.name || order.orderId,
        storeId,
        storeName: matchedItem?.storeName || store?.name || 'Mini Shop',
        reviewerName: rev.reviewerName || order.customerName || 'ລູກຄ້າ Mini Shop',
        rating: Math.max(0, Math.min(5, Number(rev.rating) || 0)),
        dateLabel: rev.reviewedAt || order.orderDate || '',
        variantBought: variantLabel || undefined,
        comment: (rev.comment || '').trim(),
        verified: true,
        photos: Array.isArray(rev.photos) ? rev.photos.filter(Boolean) : undefined,
        createdAt:
          parseTimestamp(rev.reviewedAt) ||
          order.orderTimestamp ||
          parseTimestamp(order.orderDate) ||
          Date.now(),
        source: 'order',
        orderId: order.orderId,
      });
    }
  }

  // 2. Real user-submitted product reviews (minishop_user_reviews_v1)
  for (const [pid, list] of Object.entries(customMap)) {
    if (!Array.isArray(list)) continue;
    const prod = productById.get(pid);
    for (const rev of list) {
      if (!rev || !rev.id || deletedIds.has(rev.id) || seenIds.has(rev.id)) continue;
      seenIds.add(rev.id);
      const storeId = resolveStoreIdFromItemOrProduct(
        pid,
        rev.storeId,
        productById,
        fallbackStoreResolver
      );
      const store = storeById.get(storeId);
      results.push({
        id: rev.id,
        productId: pid,
        productName: rev.productName || prod?.name || pid,
        storeId,
        storeName: store?.name || 'Mini Shop',
        reviewerName: rev.reviewerName || 'ລູກຄ້າ Mini Shop',
        rating: Math.max(0, Math.min(5, Number(rev.rating) || 0)),
        dateLabel: rev.dateLabel || '',
        variantBought: rev.variantBought,
        comment: (rev.comment || '').trim(),
        verified: Boolean(rev.verified),
        photos: Array.isArray(rev.photos) ? rev.photos.filter(Boolean) : undefined,
        createdAt: rev.createdAt || 0,
        source: rev.source === 'order' ? 'order' : 'product',
        orderId: rev.orderId,
      });
    }
  }

  results.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return results;
}

export function computeAverageRating(reviews: Array<{ rating: number }>): number {
  const rated = reviews.filter((r) => Number(r.rating) > 0);
  if (rated.length === 0) return 0;
  const sum = rated.reduce((acc, r) => acc + Number(r.rating), 0);
  return Math.round((sum / rated.length) * 10) / 10;
}

export function getRealProductReviewStats(
  productId: string,
  params?: {
    products?: Product[];
    stores?: StoreProfile[];
    orders?: OrderRecord[];
    customReviewsMap?: CustomReviewsMap;
    resolveStoreIdForProduct?: (p: Product) => string;
  }
): {
  reviews: UnifiedRealReview[];
  reviewCount: number;
  rating: number;
  soldCount: number;
} {
  const orders = params?.orders ?? cachedOrdersSnapshot;
  const all = buildAllUnifiedRealReviews({
    products: params?.products ?? cachedProductsSnapshot,
    stores: params?.stores ?? [],
    orders,
    customReviewsMap: params?.customReviewsMap,
    resolveStoreIdForProduct: params?.resolveStoreIdForProduct,
  });
  const reviews = all.filter((r) => r.productId === productId);
  return {
    reviews,
    reviewCount: reviews.length,
    rating: computeAverageRating(reviews),
    soldCount: getRealProductSoldCount(productId, orders),
  };
}

export function getRealStoreReviewSummary(
  storeId: string,
  params: {
    products: Product[];
    stores?: StoreProfile[];
    orders: OrderRecord[];
    customReviewsMap?: CustomReviewsMap;
    resolveStoreIdForProduct: (p: Product) => string;
  }
): RealStoreReviewSummary {
  const { products, stores = [], orders, customReviewsMap, resolveStoreIdForProduct } = params;
  const storeProductIds = new Set(
    products
      .filter((p) => resolveStoreIdForProduct(p) === storeId)
      .map((p) => p.id)
  );

  const allReviews = buildAllUnifiedRealReviews({
    products,
    stores,
    orders,
    customReviewsMap,
    resolveStoreIdForProduct,
  });

  const storeReviews = allReviews.filter(
    (r) => r.storeId === storeId || storeProductIds.has(r.productId)
  );

  const starCounts: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  for (const r of storeReviews) {
    const rounded = Math.round(r.rating) as 1 | 2 | 3 | 4 | 5;
    if (rounded >= 1 && rounded <= 5) {
      starCounts[rounded] += 1;
    }
  }

  let totalSoldCount = 0;
  for (const order of orders) {
    if (!isOrderCountedAsRealSale(order)) continue;
    for (const item of order.items || []) {
      const matchesStore =
        item.storeId === storeId || storeProductIds.has(item.productId);
      if (matchesStore) {
        totalSoldCount += Math.max(0, Number(item.quantity) || 0);
      }
    }
  }

  return {
    storeId,
    rating: computeAverageRating(storeReviews),
    reviewCount: storeReviews.length,
    totalSoldCount,
    starCounts,
    reviews: storeReviews,
  };
}
