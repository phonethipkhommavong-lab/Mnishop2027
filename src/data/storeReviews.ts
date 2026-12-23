import { AppLanguage, OrderRecord, Product, StoreProfile } from '../types/shop';
import {
  REMOVED_SAMPLE_GAME_STORE_IDS,
  SAMPLE_GAME_TOPUP_STORES,
} from './gameTopUpSamples';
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

// All built-in sample general & game top-up stores are removed so only real user/admin-created stores remain active.
export const SAMPLE_STORES: SampleStore[] = [];

const FALLBACK_VIRTUAL_STORE: StoreProfile = {
  id: 'minishop-official',
  name: 'Mini Shop',
  logoUrl: '/assets/clean/minishop_logo_2027.png?v=2027mn3',
  city: {
    lo: 'ນະຄອນຫຼວງວຽງຈັນ',
    th: 'เวียงจันทน์',
    en: 'Vientiane',
    zh: '万象',
  },
};

export const REMOVED_SAMPLE_STORE_IDS: ReadonlySet<string> = new Set([
  ...Array.from({ length: 36 }, (_, i) => `st-${String(i + 1).padStart(2, '0')}`),
  ...REMOVED_SAMPLE_GAME_STORE_IDS,
]);

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

// In-memory mirror guarantees newly created/edited stores are NEVER lost during a session
// even if browser localStorage hits QuotaExceededError (e.g. Full HD 1700x400 banner data URLs).
let inMemoryStoreOverrides: Record<string, StoreProfile> = {};

function readStoreOverridesMap(): Record<string, StoreProfile> {
  const merged: Record<string, StoreProfile> = { ...inMemoryStoreOverrides };
  if (typeof window === 'undefined') return merged;
  try {
    const raw = localStorage.getItem(STORES_STORAGE_KEY);
    if (!raw) return merged;
    const parsed = JSON.parse(raw) as StoreProfile[] | Record<string, StoreProfile>;
    if (Array.isArray(parsed)) {
      parsed.forEach((s) => {
        if (s && typeof s.id === 'string' && !merged[s.id]) {
          merged[s.id] = s;
        }
      });
      return merged;
    }
    if (parsed && typeof parsed === 'object') {
      Object.entries(parsed).forEach(([id, store]) => {
        if (store && typeof store.id === 'string' && !merged[id]) {
          merged[id] = store;
        }
      });
    }
    return merged;
  } catch {
    return merged;
  }
}

function stripOversizedStoreMedia(
  overrides: Record<string, StoreProfile>,
  maxBannerLen: number,
  maxLogoLen: number
): Record<string, StoreProfile> {
  const slim: Record<string, StoreProfile> = {};
  Object.entries(overrides).forEach(([id, store]) => {
    if (!store || typeof store.id !== 'string') return;
    const bannerUrl =
      typeof store.bannerUrl === 'string' &&
      store.bannerUrl.startsWith('data:') &&
      store.bannerUrl.length > maxBannerLen
        ? undefined
        : store.bannerUrl;
    const logoUrl =
      typeof store.logoUrl === 'string' &&
      store.logoUrl.startsWith('data:') &&
      store.logoUrl.length > maxLogoLen
        ? undefined
        : store.logoUrl;
    slim[id] = {
      ...store,
      bannerUrl,
      logoUrl,
    };
  });
  return slim;
}

function writeStoreOverridesSafely(overrides: Record<string, StoreProfile>): void {
  inMemoryStoreOverrides = { ...overrides };
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
    return;
  } catch {
    // Retry with oversized inline base64 banners stripped so store records NEVER vanish on quota error
  }
  try {
    const slim1 = stripOversizedStoreMedia(overrides, 120_000, 120_000);
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(slim1));
    return;
  } catch {
    // Retry more aggressively stripping inline data URLs while preserving 100% of store metadata
  }
  try {
    const slim2 = stripOversizedStoreMedia(overrides, 0, 0);
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(slim2));
  } catch {
    // Keep inMemoryStoreOverrides intact even when storage is completely unavailable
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

export function isSampleOrVirtualStoreId(storeId: string | undefined | null): boolean {
  const clean = String(storeId || '').trim();
  if (!clean) return true;
  if (clean === FALLBACK_VIRTUAL_STORE.id) return true;
  if (REMOVED_SAMPLE_STORE_IDS.has(clean)) return true;
  if (SAMPLE_GAME_TOPUP_STORES.some((s) => s.id === clean)) return true;
  return false;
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
      !REMOVED_SAMPLE_STORE_IDS.has(s.id)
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
  overrides[updated.id] = {
    ...(overrides[updated.id] || {}),
    ...updated,
    city: {
      ...(overrides[updated.id]?.city || {}),
      ...(updated.city || {}),
    },
  };
  writeStoreOverridesSafely(overrides);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
  }
  return getAllStores();
}

export function deleteStoreProfile(storeId: string): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  delete overrides[storeId];
  delete inMemoryStoreOverrides[storeId];
  const deletedIds = readDeletedStoreIds();
  deletedIds.add(storeId);
  writeDeletedStoreIds(deletedIds);
  writeStoreOverridesSafely(overrides);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
  }
  return getAllStores();
}

export function applyRemoteStores(remoteStores: StoreProfile[]): StoreProfile[] {
  if (!Array.isArray(remoteStores) || remoteStores.length === 0) {
    return getAllStores();
  }
  const overrides = readStoreOverridesMap();
  const deletedIds = readDeletedStoreIds();
  remoteStores.forEach((store) => {
    if (
      store &&
      typeof store.id === 'string' &&
      store.id &&
      !REMOVED_SAMPLE_STORE_IDS.has(store.id) &&
      !deletedIds.has(store.id)
    ) {
      const prev = overrides[store.id];
      // Non-destructive merge so minimal Firestore docs never erase bannerUrl/shopType/shopCode/isCustom
      overrides[store.id] = prev
        ? {
            ...prev,
            ...store,
            logoUrl: store.logoUrl || prev.logoUrl,
            bannerUrl: store.bannerUrl || prev.bannerUrl,
            shopType: store.shopType || prev.shopType,
            shopCode: store.shopCode || prev.shopCode,
            ownerEmail: store.ownerEmail || prev.ownerEmail,
            isCustom: store.isCustom ?? prev.isCustom,
            city: {
              ...(prev.city || {}),
              ...(store.city || {}),
            },
          }
        : store;
    }
  });
  writeStoreOverridesSafely(overrides);
  return getAllStores();
}

export interface StoreRecoverySources {
  products?: Product[];
  shopApplications?: Array<{
    status?: string;
    approvedStoreId?: string;
    storeName?: string;
    logoUrl?: string;
    bannerUrl?: string;
    province?: string;
    shopType?: 'general' | 'game_topup';
    approvedShopCode?: string;
    email?: string;
  }>;
  orders?: OrderRecord[];
  promoAds?: Array<{
    storeId?: string;
    storeName?: string;
    storeLogoUrl?: string;
    shopType?: 'general' | 'game_topup';
  }>;
  gameTopUps?: Array<{
    storeId?: string;
    storeName?: string;
    storeLogoUrl?: string;
    isCustom?: boolean;
  }>;
  managedAdmins?: Array<{
    role?: string;
    storeId?: string;
    storeName?: string;
    shopType?: 'general' | 'game_topup';
    adminId?: string;
  }>;
  activeShopSession?: {
    role?: string;
    storeId?: string;
    storeName?: string;
    shopType?: 'general' | 'game_topup';
    adminId?: string;
  } | null;
  /** When true (e.g. explicit recovery button), also restore stores still referenced by active products even if previously marked deleted locally. */
  forceUnblockActiveProductStores?: boolean;
}

function buildCityRecord(label?: string): Record<AppLanguage, string> {
  const clean = (label || '').trim();
  if (!clean) {
    return {
      lo: 'ນະຄອນຫຼວງວຽງຈັນ',
      th: 'เวียงจันทน์',
      en: 'Vientiane',
      zh: '万象',
    };
  }
  return { lo: clean, th: clean, en: clean, zh: clean };
}

/**
 * Automatically recovers missing real user/admin-created stores (NEVER sample st-01..st-36 stores)
 * from surviving products, approved shop applications, managed shop owner accounts, orders, promo ads,
 * custom game top-up items, and active Shop Owner sessions.
 */
export function recoverMissingUserStores(sources: StoreRecoverySources): {
  stores: StoreProfile[];
  recoveredStores: StoreProfile[];
} {
  const overrides = readStoreOverridesMap();
  const deletedIds = readDeletedStoreIds();
  const existingIds = new Set(getAllStores().map((s) => s.id));

  // Collect richest metadata per real non-sample storeId across all surviving sources
  const metaById = new Map<
    string,
    {
      name?: string;
      logoUrl?: string;
      bannerUrl?: string;
      province?: string;
      shopType?: 'general' | 'game_topup';
      shopCode?: string;
      ownerEmail?: string;
      hasActiveProducts?: boolean;
      firstProductHint?: string;
    }
  >();

  const ensureMeta = (rawId?: string) => {
    const id = String(rawId || '').trim();
    if (!id || isSampleOrVirtualStoreId(id)) return null;
    let entry = metaById.get(id);
    if (!entry) {
      entry = {};
      metaById.set(id, entry);
    }
    return { id, entry };
  };

  // 1. Approved shop applications (richest real metadata: name, logo, banner, province, code, email)
  (sources.shopApplications || []).forEach((app) => {
    if (app.status !== 'approved' || !app.approvedStoreId) return;
    const hit = ensureMeta(app.approvedStoreId);
    if (!hit) return;
    if (app.storeName) hit.entry.name = app.storeName.trim();
    if (app.logoUrl) hit.entry.logoUrl = app.logoUrl;
    if (app.bannerUrl) hit.entry.bannerUrl = app.bannerUrl;
    if (app.province) hit.entry.province = app.province;
    if (app.shopType) hit.entry.shopType = app.shopType;
    if (app.approvedShopCode) hit.entry.shopCode = app.approvedShopCode;
    if (app.email) hit.entry.ownerEmail = app.email;
  });

  // 2. Managed shop owner accounts (passed in + cached locally in minishop_managed_admins_cache_v1)
  const cachedManagedAdmins: Array<{
    role?: string;
    storeId?: string;
    storeName?: string;
    shopType?: 'general' | 'game_topup';
    adminId?: string;
  }> = [...(sources.managedAdmins || [])];
  if (typeof window !== 'undefined') {
    try {
      const rawCache = localStorage.getItem('minishop_managed_admins_cache_v1');
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        if (Array.isArray(parsed)) {
          cachedManagedAdmins.push(...parsed);
        }
      }
    } catch {
      // ignore cache parse errors
    }
  }
  cachedManagedAdmins.forEach((acc) => {
    if (acc?.role !== 'shop_owner' || !acc.storeId) return;
    const hit = ensureMeta(acc.storeId);
    if (!hit) return;
    if (!hit.entry.name && acc.storeName) hit.entry.name = acc.storeName.trim();
    if (!hit.entry.shopType && acc.shopType) hit.entry.shopType = acc.shopType;
    if (!hit.entry.shopCode && acc.adminId) hit.entry.shopCode = acc.adminId.trim();
  });

  // 3. Active Shop Owner session
  if (
    sources.activeShopSession?.role === 'shop_owner' &&
    sources.activeShopSession.storeId
  ) {
    const hit = ensureMeta(sources.activeShopSession.storeId);
    if (hit) {
      if (!hit.entry.name && sources.activeShopSession.storeName) {
        hit.entry.name = sources.activeShopSession.storeName.trim();
      }
      if (!hit.entry.shopType && sources.activeShopSession.shopType) {
        hit.entry.shopType = sources.activeShopSession.shopType;
      }
      if (!hit.entry.shopCode && sources.activeShopSession.adminId) {
        hit.entry.shopCode = sources.activeShopSession.adminId.trim();
      }
    }
  }

  // 4. Orders (carry real item.storeId + item.storeName)
  (sources.orders || []).forEach((order) => {
    (order.items || []).forEach((item) => {
      if (!item?.storeId) return;
      const hit = ensureMeta(item.storeId);
      if (!hit) return;
      if (!hit.entry.name && item.storeName && item.storeName !== 'Mini Shop') {
        hit.entry.name = item.storeName.trim();
      }
    });
  });

  // 5. Promo Ads (carry storeId + storeName + storeLogoUrl)
  (sources.promoAds || []).forEach((ad) => {
    if (!ad?.storeId) return;
    const hit = ensureMeta(ad.storeId);
    if (!hit) return;
    if (!hit.entry.name && ad.storeName && ad.storeName !== 'Mini Shop') {
      hit.entry.name = ad.storeName.trim();
    }
    if (!hit.entry.logoUrl && ad.storeLogoUrl) {
      hit.entry.logoUrl = ad.storeLogoUrl;
    }
    if (!hit.entry.shopType && ad.shopType) {
      hit.entry.shopType = ad.shopType;
    }
  });

  // 6. Custom Game Top-Up items
  (sources.gameTopUps || []).forEach((g) => {
    if (!g?.storeId) return;
    const hit = ensureMeta(g.storeId);
    if (!hit) return;
    if (!hit.entry.name && g.storeName) hit.entry.name = g.storeName.trim();
    if (!hit.entry.logoUrl && g.storeLogoUrl) hit.entry.logoUrl = g.storeLogoUrl;
    hit.entry.shopType = 'game_topup';
  });

  // 7. Surviving real Products (most critical when only products remain!)
  (sources.products || []).forEach((prod) => {
    if (!prod?.storeId) return;
    const hit = ensureMeta(prod.storeId);
    if (!hit) return;
    hit.entry.hasActiveProducts = true;
    if (!hit.entry.bannerUrl && prod.bannerImageUrl) {
      hit.entry.bannerUrl = prod.bannerImageUrl;
    }
    if (!hit.entry.firstProductHint && prod.name) {
      hit.entry.firstProductHint = prod.name.trim();
    }
  });

  const recoveredStores: StoreProfile[] = [];
  let deletedChanged = false;
  let seq = 1;

  metaById.forEach((meta, storeId) => {
    if (existingIds.has(storeId)) return;
    const isBlockedByDeleted = deletedIds.has(storeId);
    if (isBlockedByDeleted) {
      if (!sources.forceUnblockActiveProductStores) {
        return;
      }
      deletedIds.delete(storeId);
      deletedChanged = true;
    }

    const inferredGameShop =
      meta.shopType === 'game_topup' || /^store[_-]game/i.test(storeId);
    const shortSuffix = storeId.replace(/^store-(?:custom-)?/i, '').slice(-4).toUpperCase();
    const fallbackName = meta.name
      ? meta.name
      : inferredGameShop
      ? `ຮ້ານເຕີມເກມ #${shortSuffix || seq}`
      : `ຮ້ານຄ້າຂອງຂ້ອຍ #${shortSuffix || seq}`;
    seq += 1;

    const restored: StoreProfile = {
      id: storeId,
      name: fallbackName,
      city: buildCityRecord(meta.province),
      logoUrl: meta.logoUrl,
      bannerUrl: meta.bannerUrl,
      shopType: inferredGameShop ? 'game_topup' : 'general',
      shopCode: meta.shopCode,
      ownerEmail: meta.ownerEmail,
      isCustom: true,
    };

    overrides[storeId] = restored;
    recoveredStores.push(restored);
  });

  if (deletedChanged) {
    writeDeletedStoreIds(deletedIds);
  }
  if (recoveredStores.length > 0) {
    writeStoreOverridesSafely(overrides);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
    }
  }

  return {
    stores: getAllStores(),
    recoveredStores,
  };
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
