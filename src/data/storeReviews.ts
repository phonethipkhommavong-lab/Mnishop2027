import { AppLanguage, OrderRecord, Product, StoreProfile } from '../types/shop';
import { SAMPLE_GAME_TOPUP_STORES } from './gameTopUpSamples';
import {
  getCachedOrdersSnapshot,
  getRealProductReviewStats,
} from '../utils/realShopMetrics';

export type SampleStore = StoreProfile;

export const STORES_STORAGE_KEY = 'minishop_stores_v1';
export const STORES_UPDATED_EVENT = 'minishop-stores-updated';

export interface ProductReview {
  id: string;
  reviewerName: string;
  rating: number;
  dateLabel: string;
  variantBought?: string;
  comment: string;
  verified: boolean;
  photos?: string[];
  orderId?: string;
  source?: 'order' | 'product';
}

export interface ProductStoreMeta {
  store: StoreProfile;
  storeName: string;
  rating: number;
  soldCount: number;
  reviewCount: number;
  reviews: ProductReview[];
}

// All built-in sample general stores (st-01..st-36) are removed so only real user/admin-created
// stores and Game Top-Up stores (SAMPLE_GAME_TOPUP_STORES) remain active.
export const SAMPLE_STORES: SampleStore[] = [];

const FALLBACK_VIRTUAL_STORE: StoreProfile = {
  id: 'minishop-official',
  name: 'Mini Shop',
  logoUrl: '/assets/clean/minishop_logo_2027.png?v=2027b',
  city: {
    lo: 'ນະຄອນຫຼວງວຽງຈັນ',
    th: 'เวียงจันทน์',
    en: 'Vientiane',
    zh: '万象',
  },
};

export const REMOVED_SAMPLE_STORE_IDS: ReadonlySet<string> = new Set(
  Array.from({ length: 36 }, (_, i) => `st-${String(i + 1).padStart(2, '0')}`)
);

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function readStoreOverridesMap(): Record<string, StoreProfile> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoreProfile[] | Record<string, StoreProfile>;
    if (Array.isArray(parsed)) {
      const map: Record<string, StoreProfile> = {};
      parsed.forEach((s) => {
        if (s && typeof s.id === 'string') map[s.id] = s;
      });
      return map;
    }
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const DELETED_STORES_KEY = 'minishop_deleted_stores_v1';

function readDeletedStoreIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_STORES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeDeletedStoreIds(ids: Set<string>): void {
  try {
    localStorage.setItem(DELETED_STORES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage quota errors
  }
}

export function getAllStores(): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  const deletedIds = readDeletedStoreIds();
  const baseStores = [...SAMPLE_GAME_TOPUP_STORES, ...SAMPLE_STORES];
  const baseIds = new Set(baseStores.map((s) => s.id));
  const mergedBase = baseStores.filter((b) => !deletedIds.has(b.id)).map((base) => {
    const custom = overrides[base.id];
    return custom
      ? {
          ...base,
          ...custom,
          city: { ...base.city, ...(custom.city || {}) },
        }
      : base;
  });
  const extraStores = Object.values(overrides).filter(
    (s) =>
      !baseIds.has(s.id) &&
      !deletedIds.has(s.id) &&
      (s.shopType === 'game_topup' || !REMOVED_SAMPLE_STORE_IDS.has(s.id))
  );
  return [...extraStores, ...mergedBase];
}

export function saveStoreProfile(updated: StoreProfile): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  const deletedIds = readDeletedStoreIds();
  if (deletedIds.has(updated.id)) {
    deletedIds.delete(updated.id);
    writeDeletedStoreIds(deletedIds);
  }
  overrides[updated.id] = updated;
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
    }
  } catch {
    // ignore storage quota errors
  }
  return getAllStores();
}

export function deleteStoreProfile(storeId: string): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  delete overrides[storeId];
  const deletedIds = readDeletedStoreIds();
  deletedIds.add(storeId);
  writeDeletedStoreIds(deletedIds);
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
    }
  } catch {
    // ignore storage quota errors
  }
  return getAllStores();
}

export function applyRemoteStores(remoteStores: StoreProfile[]): StoreProfile[] {
  if (!Array.isArray(remoteStores) || remoteStores.length === 0) {
    return getAllStores();
  }
  const overrides = readStoreOverridesMap();
  remoteStores.forEach((store) => {
    if (
      store &&
      typeof store.id === 'string' &&
      store.id &&
      (store.shopType === 'game_topup' || !REMOVED_SAMPLE_STORE_IDS.has(store.id))
    ) {
      overrides[store.id] = store;
    }
  });
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
  return getAllStores();
}

export function getStoreIdForProduct(product: Product): string {
  if (product.storeId && !REMOVED_SAMPLE_STORE_IDS.has(product.storeId)) {
    return product.storeId;
  }
  const generalStores = getAllStores().filter((s) => s.shopType !== 'game_topup');
  if (generalStores.length > 0) {
    const seed = hashString(`${product.id}|${product.sku}`);
    return generalStores[seed % generalStores.length].id;
  }
  return FALLBACK_VIRTUAL_STORE.id;
}

export function getProductStoreMeta(
  product: Product,
  _language: AppLanguage,
  storesOverride?: StoreProfile[],
  ordersOverride?: OrderRecord[]
): ProductStoreMeta {
  const stores =
    storesOverride && storesOverride.length > 0 ? storesOverride : getAllStores();
  const seed = hashString(`${product.id}|${product.sku}`);
  const explicitStore =
    product.storeId && !REMOVED_SAMPLE_STORE_IDS.has(product.storeId)
      ? stores.find((s) => s.id === product.storeId)
      : undefined;
  const generalStores = stores.filter((s) => s.shopType !== 'game_topup');
  const store =
    explicitStore ||
    (generalStores.length > 0
      ? generalStores[seed % generalStores.length]
      : FALLBACK_VIRTUAL_STORE);

  const realStats = getRealProductReviewStats(product.id, {
    stores,
    orders: ordersOverride ?? getCachedOrdersSnapshot(),
    resolveStoreIdForProduct: getStoreIdForProduct,
  });

  const reviews: ProductReview[] = realStats.reviews.map((rev) => ({
    id: rev.id,
    reviewerName: rev.reviewerName,
    rating: rev.rating,
    dateLabel: rev.dateLabel,
    variantBought: rev.variantBought,
    comment: rev.comment,
    verified: rev.verified,
    photos: rev.photos,
    orderId: rev.orderId,
    source: rev.source,
  }));

  return {
    store,
    storeName: store.name,
    rating: realStats.rating,
    soldCount: realStats.soldCount,
    reviewCount: realStats.reviewCount,
    reviews,
  };
}
