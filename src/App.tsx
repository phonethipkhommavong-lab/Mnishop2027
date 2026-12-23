import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  ExternalLink,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  AdminExpenseRecord,
  AppLanguage,
  AppNotification,
  AppNotificationTarget,
  AppNotificationType,
  BankAccountSettings,
  CartHubTab,
  CartItem,
  CollectionFilter,
  CustomerKycData,
  CustomerProfile,
  DiscountVoucher,
  GameTopUpPackage,
  ManagedAdminAccount,
  OrderFulfillmentStage,
  OrderRecord,
  OrderTrackingStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductSize,
  ProductVariant,
  PromoAdRecord,
  RiderAccountProfile,
  RiderSessionState,
  SavedAddress,
  SavedBankAccount,
  ShopApplicationFieldRejection,
  ShopApplicationRecord,
  StoreCreditTransaction,
  StoreProfile,
  VoucherClaimRecord,
  VoucherUsageRecord,
  WorkspaceConfig,
} from './types/shop';
import {
  isNotificationSoundEnabled,
  playIphoneNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from './utils/iphoneSound';
import {
  DEFAULT_PRODUCTS,
  REMOVED_SAMPLE_PRODUCT_IDS,
} from './data/products';
import {
  applyRemoteStores,
  deleteStoreProfile,
  getAllStores,
  getProductStoreMeta,
  isSampleOrVirtualStoreId,
  recoverMissingUserStores,
  REMOVED_SAMPLE_STORE_IDS,
  saveStoreProfile,
  STORES_UPDATED_EVENT,
} from './data/storeReviews';
import {
  calculateCheckoutTotals,
  getCartItemKey,
} from './data/pricing';
import {
  PRIMARY_ADMIN_MEMBER_ID,
  auth,
  checkGoogleRedirectSignInResult,
  createFirebaseCustomerWithoutSwitchingSession,
  extractPhoneFromAuthEmail,
  generateRandomNumericMemberId,
  getFirebaseCustomerIdToken,
  initAuth,
  isAdminPhoneNumber,
  isEligibleFirebaseCustomer,
  isPrimaryOwnerCustomer,
  getAccessToken,
  googleCustomerSignIn,
  googleSignIn,
  loginWithPhoneAndPassword,
  logoutGoogle,
  normalizePhoneForAuth,
  observeFirebaseAuth,
  registerWithPhoneAndPassword,
  waitForFirebaseAuthReady,
} from './services/firebaseAuth';
import {
  adminSetCustomerBlockedInCloud,
  adminUpdateCustomerKycInCloud,
  deductCustomerCheckoutBenefitsInCloud,
  deleteAllOrdersFromCloud,
  deleteCustomerFromCloud,
  deleteOrderFromCloud,
  deleteProductFromCloud,
  deleteStoreFromCloud,
  deleteTestOrdersBeforeCutoffFromCloud,
  deleteVoucherFromCloud,
  ensureAndLoadUserCloudAccount,
  isAppAdminUser,
  isOrderAfterPurgeCutoff,
  isVerifiedBootstrappedAdmin,
  pushNotificationToCustomerCloud,
  redeemVoucherInCloud,
  saveBankSettingsToCloud,
  saveOrderToCloud,
  saveProductToCloud,
  saveStoreToCloud,
  saveUserProfileToCloud,
  saveUserWorkspaceToCloud,
  saveVoucherToCloud,
  subscribeAdminRidersRealtime,
  subscribeCloudRealtime,
} from './services/firebaseDb';
import {
  clearInMemorySupportSessions,
  hydrateSupportSessionsFromServer,
  readSupportSessions,
  startFirestoreChatSync,
  SUPPORT_CHAT_UPDATED_EVENT,
} from './services/supportChatService';
import { subscribeRealtimeEvents } from './services/realtimeSyncService';
import {
  BLOCKED_ACCOUNT_ERROR_LAO,
  CustomerSessionSnapshot,
  SharedStorefrontSnapshot,
  SubmitShopApplicationPayload,
  addAdminExpenseOnServer,
  adminApproveShopApplicationOnServer,
  adminBulkCustomersActionOnServer,
  adminClearAllOrdersOnServer,
  adminCreateCustomerOnServer,
  adminDeleteCustomerOnServer,
  adminRejectShopApplicationOnServer,
  adminToggleCustomerBlockOnServer,
  adminUpdateCustomerOnServer,
  adminUpdateShopApplicationOnServer,
  deleteAdminExpenseOnServer,
  deleteUnpaidOrderOnServer,
  fetchAdminFullSyncSnapshot,
  fetchCustomerSessionSnapshot,
  fetchPromoAdsFromServer,
  fetchPublicStorefrontSnapshot,
  hasActiveCustomerServerSession,
  isBlockedAccountError,
  loginCustomerOnServer,
  logoutCustomerOnServer,
  pingCustomerPresenceOnServer,
  registerCustomerOnServer,
  resetCustomerPasswordOnServer,
  submitPublicShopApplicationOnServer,
  submitShopApplicationOnServer,
  syncAdminOrderToServer,
  syncAdminStorefrontToServer,
  syncCustomerAccountToServer,
  syncCustomerVoucherEventOnServer,
  syncFirebaseCustomerSessionOnServer,
  updateAdminExpenseOnServer,
  upsertCustomerOrderOnServer,
  notifyCustomerShippingOnServer,
  type CustomerShippingNotifyResult,
} from './services/accountSyncService';
import {
  notifyCustomerApprovalEmail,
  notifyKycSubmittedWebhook,
  notifyOrderStatusChangedWebhook,
  notifyShopApplicationWebhook,
} from './services/gmailWebhookService';
import {
  createMiniShopSpreadsheet,
  appendCustomerToSheet,
  appendAddressToSheet,
  ensureMiniShopStructure,
  exportFinanceReportToSheet,
  fetchCustomersFromSheet,
  fetchProductsFromSheet,
  parseSpreadsheetId,
  updateOrderTrackingInSheet,
  writeProductsToSheet,
} from './services/googleWorkspace';
import { GoogleSheetsExportPayload } from './components/admin/FinanceReportFullscreenModal';
import {
  AdminSessionState,
  fetchAdminSession,
  getAdminAuthHeaders,
  getEffectiveSessionRole,
  isValidWhitelistedAdminSession,
  logoutAdminAccount,
} from './services/adminAuthService';
import {
  AdminCreateCustomerPayload,
  AdminUpdateCustomerPayload,
} from './components/admin/AdminCustomersTab';
import { ADMIN_I18N } from './i18n/adminTranslations';
import { Navbar } from './components/Navbar';
import { TopSearchBar } from './components/TopSearchBar';
import { ProductImageScanModal } from './components/ProductImageScanModal';
import { AuthGateModal } from './components/AuthGateModal';
import { AdminPortalLoginScreen } from './components/AdminPortalLoginScreen';
import { AdminTopHeader } from './components/admin/AdminTopHeader';
import { ShopRegistrationModal } from './components/ShopRegistrationModal';
import { ShopPortalLoginScreen } from './components/ShopPortalLoginScreen';
import { RiderPortalLoginScreen } from './components/RiderPortalLoginScreen';
import { RiderPortalDashboard } from './components/RiderPortalDashboard';
import { AdminEmailApprovalModal } from './components/AdminEmailApprovalModal';
import {
  fetchRiderSession,
  isValidRiderSession,
  logoutRiderAccount,
} from './services/riderAuthService';
import {
  getCustomerStorefrontUrl,
  isAdminPortalLocation,
  isRiderPortalLocation,
  isShopPortalLocation,
} from './utils/portalMode';
import { UnauthGateView } from './components/UnauthGateView';
import { PostLoginHomeView } from './components/PostLoginHomeView';
import { ProductCatalog } from './components/ProductCatalog';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  CartCheckoutDrawer,
  CheckoutOrderDraft,
  OFFICIAL_RECEIVING_ACCOUNT_NAME,
  OFFICIAL_RECEIVING_ACCOUNT_NUMBER,
} from './components/CartCheckoutDrawer';
import { NotificationsView } from './components/NotificationsView';
import { CustomerProfileSection } from './components/CustomerProfileSection';
import { AdminBackendSection } from './components/AdminBackendSection';
import { SupportCenterView } from './components/SupportCenterView';
import { TermsOfServiceView } from './components/TermsOfServiceView';
import {
  NewCustomerPermissionsModal,
  hasCustomerPermissionsPrompted,
} from './components/NewCustomerPermissionsModal';
import { StoreCreditView } from './components/StoreCreditView';
import { VouchersView, isVoucherValidNow } from './components/VouchersView';
import { KycVerificationView } from './components/KycVerificationView';
import {
  GAME_TOPUP_LIST,
  GameTopUpComingSoonView,
  GameTopUpItem,
  normalizeGameTopUpList,
} from './components/GameTopUpBanner';
import { StoreChatModal } from './components/StoreChatModal';
import { SideMenuDrawer, DrawerSection } from './components/SideMenuDrawer';
import { AmbientGlassBackground } from './components/AmbientGlassBackground';
import { ProductColorFiltersSvg } from './components/ProductColorFiltersSvg';
import { SplashAdModal } from './components/SplashAdModal';
import { MiniShopPreloader } from './components/MiniShopPreloader';
import { FloatingBottomNav, FloatingNavTab } from './components/FloatingBottomNav';
import {
  CustomerChatInboxView,
  countUnreadCustomerStoreChats,
  CHAT_SEEN_UPDATED_EVENT,
} from './components/CustomerChatInboxView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { FlyToCartOverlay, FlyingCartItem } from './components/FlyToCartOverlay';
import { StoreReceiptModal } from './components/StoreReceiptModal';
import { SafeSection } from './components/ErrorBoundary';
import { safeArray, safeStorageGet } from './utils/safeData';
import { resolveOrderStage } from './components/CartOrderStatusPanels';
import {
  deleteRealReviewByAdmin,
  syncRealShopMetricsSnapshot,
} from './utils/realShopMetrics';
import { PushNotificationPrompt } from './components/PushNotificationPrompt';
import {
  isAppCurrentlyVisibleInForeground,
  PushPortalScope,
  pushToCustomerPhone,
  showLocalDeviceNotification,
  startPushPresenceSync,
  syncExistingPushSubscription,
} from './services/webPushService';
import {
  canonicalizeNotificationKey,
  claimNotificationEventOnce,
} from './utils/notificationDedup';
import {
  AdminOrderStageOptions,
  isOrderStageTransitionValid,
  normalizeEditableStage,
} from './utils/orderStageRules';
import {
  PaymentAcceptModal,
  PaymentAcceptSummary,
} from './components/PaymentAcceptModal';
import { PostLoginTermsModal } from './components/PostLoginTermsModal';
import { LanguageCurrencyView } from './components/LanguageCurrencyView';
import { WishlistView } from './components/WishlistView';
import { SettingsView, AppThemeMode } from './components/SettingsView';
import { SwipeableToast } from './components/SwipeableToast';
import { WishlistProvider } from './context/WishlistContext';
import { DEFAULT_ADMIN_QR_IMAGE } from './components/admin/AdminPaymentsTab';
import { sanitizeImageUrl } from './utils/safeImage';
import {
  findAdminBankAccountById,
  normalizeBankSettingsData,
} from './utils/adminBankAccounts';

type PostLoginView =
  | 'home'
  | 'wishlist'
  | 'categories'
  | 'profile'
  | 'credit'
  | 'vouchers'
  | 'kyc'
  | 'game-topup'
  | 'admin'
  | 'notifications'
  | 'chats'
  | 'support'
  | 'language'
  | 'settings'
  | 'terms';

const STORAGE_KEYS = {
  PRODUCTS: 'minishop_products_v6',
  CART: 'minishop_cart_v4',
  CUSTOMERS: 'minishop_customers_v2',
  CURRENT_CUSTOMER_ID: 'minishop_current_customer_id_v2',
  AUTH_SESSION_EXPIRES_AT: 'minishop_auth_session_expires_at_v1',
  TERMS_ACCEPTED_IDS: 'minishop_terms_accepted_ids_v2',
  OWNER_ID_MIGRATED: 'minishop_owner_id_migrated_admin2005_v1',
  ORDERS: 'minishop_orders_v4_clean',
  BANK_SETTINGS: 'minishop_bank_settings_v3',
  WORKSPACE_CONFIG: 'minishop_workspace_config_v2',
  COUPON_CLAIMED: 'minishop_coupon_claimed_v3',
  LANGUAGE: 'minishop_language_v1',
  FORCE_LAO_MIGRATED: 'minishop_force_lao_v2',
  NOTIFICATIONS: 'minishop_notifications_v2',
  DAILY_PROMO_DATE: 'minishop_daily_promo_date_v1',
  ADMIN_EXPENSES: 'minishop_admin_expenses_v1',
  VOUCHERS: 'minishop_vouchers_v1',
  GAME_TOPUPS: 'minishop_game_topups_v2',
};

const OWNER_ADMIN_ID = 'Admin-2005';
const DEFAULT_NOTIFY_EMAIL = 'phonethipkhommavong@gmail.com';
const UNPAID_EXPIRE_MS = 5 * 60 * 1000;
const AUTH_SESSION_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function normalizeBankSettings(
  raw: Partial<BankAccountSettings> | null | undefined
): BankAccountSettings {
  return normalizeBankSettingsData(raw);
}

function formatNowTimeLabel(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
}

const DAILY_PROMO_MESSAGES: Array<{
  title: Record<AppLanguage, string>;
  body: Record<AppLanguage, string>;
}> = [
  {
    title: {
      th: 'โปรโมชั่นประจำวันนี้ · ลดแรงสูงสุด 50%',
      lo: 'ໂປຣໂມຊັນປະຈຳວັນນີ້ · ຫຼຸດແຮງສູງສຸດ 50%',
      en: 'Daily Deal · Up to 50% Off Today',
      zh: '每日特惠 · 今日最高立减 50%',
    },
    body: {
      th: 'ช้อปสินค้าขายดีและดีลซื้อ 1 แถม 1 วันนี้ แตะเพื่อดูรายการโปรโมชั่นทั้งหมด',
      lo: 'ຊື້ສິນຄ້າຂາຍດີ ແລະ ດີລຊື້ 1 ແຖມ 1 ວັນນີ້ ແຕະເພື່ອເບິ່ງລາຍການໂປຣໂມຊັນທັງໝົດ',
      en: 'Explore today’s best sellers and Buy 1 Get 1 deals. Tap to browse promotions.',
      zh: '今日精选热卖与买一送一活动火热进行中，点击立即查看优惠商品。',
    },
  },
  {
    title: {
      th: 'ดีลพิเศษรายวัน · คูปองส่วนลดสมาชิกใหม่ 15%',
      lo: 'ດີລພິເສດປະຈຳວັນ · ຄູປອງສ່ວນຫຼຸດສະມາຊິກໃໝ່ 15%',
      en: 'Daily Promo · 15% Welcome Voucher',
      zh: '每日优惠 · 15% 会员专享券',
    },
    body: {
      th: 'สินค้าแฟชั่นและของใช้มินิมอลลดราคาพิเศษตลอดวัน แตะเพื่อช้อปเลย',
      lo: 'ສິນຄ້າແຟຊັນ ແລະ ເຄື່ອງໃຊ້ມິນິມອລຫຼຸດລາຄາພິເສດຕະຫຼອດວັນ ແຕະເພື່ອຊື້ເລີຍ',
      en: 'Minimalist lifestyle favorites on special discount all day. Tap to shop now.',
      zh: '精选极简生活好物全天特价，点击立即选购。',
    },
  },
  {
    title: {
      th: 'โปรเด็ดวันนี้ · สินค้าเข้าใหม่พร้อมส่งไว',
      lo: 'ໂປຣເດັດວັນນີ້ · ສິນຄ້າເຂົ້າໃໝ່ພ້ອມສົ່ງໄວ',
      en: 'Today’s Highlight · Fresh New Arrivals',
      zh: '今日推荐 · 新品上架极速发货',
    },
    body: {
      th: 'อัปเดตสินค้าโปรโมชั่นใหม่ประจำวัน รีบช้อปก่อนสินค้าหมดสต็อก',
      lo: 'ອັບເດດສິນຄ້າໂປຣໂມຊັນໃໝ່ປະຈຳວັນ ຟ້າວຊື້ກ່ອນສິນຄ້າໝົດສະຕັອກ',
      en: 'Fresh daily promotional items just dropped. Tap to view before stock runs out.',
      zh: '今日新品特惠已上线，点击抢购，售完即止。',
    },
  },
];

const LEGACY_TEST_ORDER_KEYS = [
  'minishop_orders_v3',
  'minishop_orders_v2',
  'minishop_orders_v1',
  'minishop_orders',
];

function readStorage<T>(key: string, fallback: T): T {
  const value = safeStorageGet<T>(key, fallback);
  if (Array.isArray(fallback)) {
    return safeArray(value, fallback as unknown[]).filter(
      (item) => item !== null && item !== undefined
    ) as unknown as T;
  }
  return value;
}

function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'bcel_one':
      return 'ຊຳລະຜ່ານທະນາຄານ BCEL One';
    case 'ldb':
      return 'ຊຳລະຜ່ານທະນາຄານ LDB';
    case 'jdb':
      return 'ຊຳລະຜ່ານທະນາຄານ JDB';
    case 'indochina':
      return 'ຊຳລະຜ່ານທະນາຄານ INDOCHINA';
    default:
      return 'ຊຳລະຜ່ານທະນາຄານ';
  }
}

function generateUniqueMiniShopOrderId(existingOrders: OrderRecord[]): string {
  const existingIds = new Set(existingOrders.map((o) => o.orderId.toLowerCase()));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let rawNum: number;
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      rawNum = 1000000 + (buf[0] % 9000000);
    } else {
      rawNum = Math.floor(1000000 + Math.random() * 9000000);
    }
    const digits = String(rawNum);
    // Reject obvious sequential patterns like 1234567 or all-same digits
    if (/^(\d)\1{6}$/.test(digits) || digits === '1234567' || digits === '7654321') {
      continue;
    }
    const candidate = `minishop${digits}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  const fallbackDigits = String(Date.now()).slice(-7).padStart(7, '9');
  return `minishop${fallbackDigits}`;
}

function generateReceiptVerifyCode(orderId: string): string {
  let hash = 2166136261;
  const seed = `${orderId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `MS-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

type PendingConfirmation =
  | {
      kind: 'save-customer';
      customer: CustomerProfile;
    }
  | {
      kind: 'create-order';
      draft: CheckoutOrderDraft;
    }
  | {
      kind: 'resume-order-qr';
      orderId: string;
    }
  | {
      kind: 'sync-products';
    };

const ACCOUNTS_RESET_EPOCH_KEY = 'minishop_accounts_reset_epoch_20261129_v1';

function runOneTimeAccountsResetIfNeeded(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(ACCOUNTS_RESET_EPOCH_KEY) === 'done') {
      return false;
    }
    const keysToReset = [
      STORAGE_KEYS.CUSTOMERS,
      STORAGE_KEYS.CURRENT_CUSTOMER_ID,
      STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT,
      STORAGE_KEYS.TERMS_ACCEPTED_IDS,
      STORAGE_KEYS.CART,
      STORAGE_KEYS.ORDERS,
      STORAGE_KEYS.NOTIFICATIONS,
      STORAGE_KEYS.COUPON_CLAIMED,
      'minishop_simple_admin_accounts_v1',
      'minishop_simple_admin_session_v1',
      'minishop_support_sessions_v1',
    ];
    keysToReset.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore individual key error
      }
    });
    localStorage.setItem(ACCOUNTS_RESET_EPOCH_KEY, 'done');
    return true;
  } catch {
    return false;
  }
}

const DID_RESET_ACCOUNTS_THIS_LOAD = runOneTimeAccountsResetIfNeeded();

function migrateOwnerAdminIdOnce(): void {
  // Disabled: Every registered customer account keeps its own globally unique ID
  // and must never be overwritten to a shared Admin ID.
}

function safeWriteStorage(key: string, value: unknown, maxChars = 1_200_000): void {
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length > maxChars) {
      return;
    }
    localStorage.setItem(key, serialized);
  } catch {
    // Never crash React or evict Firebase Auth keys on iOS Safari Private Mode / QuotaExceededError
  }
}

function normalizePhoneKey(raw?: string): string {
  if (!raw) return '';
  const digits = raw
    .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50))
    .replace(/[໐-໙]/g, (ch) => String(ch.charCodeAt(0) - 0x0ed0))
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\D/g, '');
  if (!digits) return '';
  if (/^008560?[23]0\d{7,8}$/.test(digits)) return digits.replace(/^008560?/, '0');
  if (/^8560?[23]0\d{7,8}$/.test(digits)) return digits.replace(/^8560?/, '0');
  if (/^20\d{8}$/.test(digits)) return `0${digits}`;
  if (/^30\d{7}$/.test(digits)) return `0${digits}`;
  return digits;
}

function buildTermsAcceptedKeys(
  profile?: {
    customerId?: string;
    firebaseUid?: string;
    phone?: string;
  } | null
): string[] {
  if (!profile) return [];
  const keys: string[] = [];
  if (profile.customerId && profile.customerId.trim()) {
    keys.push(profile.customerId.trim());
  }
  if (profile.firebaseUid && profile.firebaseUid.trim()) {
    keys.push(`uid:${profile.firebaseUid.trim()}`);
  }
  const normalizedPhone = normalizePhoneKey(profile.phone);
  if (normalizedPhone && normalizedPhone !== '0200000000') {
    keys.push(`phone:${normalizedPhone}`);
  }
  return keys;
}

const PENDING_SHARED_STORE_KEY = 'minishop_pending_store_id';

function getOrderProgressRank(order: OrderRecord): number {
  if (order.fulfillmentStage === 'delivered' || order.deliveredAt) return 6;
  if (order.fulfillmentStage === 'shipping') return 5;
  if (order.fulfillmentStage === 'packing') return 4;
  if (order.fulfillmentStage === 'paid' || order.paymentStatus === 'ຈ່າຍແລ້ວ') return 3;
  if (order.fulfillmentStage === 'cancelled' || order.paymentStatus === 'ຍົກເລີກແລ້ວ') return 2;
  if (order.paymentApprovalState === 'rejected' || order.paymentRejectedAt) return 1;
  return 0;
}

function getKycProgressRank(status?: CustomerKycData['status']): number {
  if (status === 'verified') return 3;
  if (status === 'rejected') return 2;
  if (status === 'pending') return 1;
  return 0;
}

export default function App() {
  // Auth Gate Modal, Admin Login Modal, Mandatory Post-Login Terms Gate & 3-Second Promo Splash Ad State
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [blockedAuthNotice, setBlockedAuthNotice] = useState<string | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  // Branded Splash Screen with Store Logo shown cleanly on initial load / browser reload (Item 4)
  const [showBootSplash, setShowBootSplash] = useState(true);
  const [isRefreshingPage, setIsRefreshingPage] = useState(false);
  const [pageLoader, setPageLoader] = useState<{
    active: boolean;
    fading: boolean;
    runId: number;
  }>({ active: false, fading: false, runId: 0 });
  const pageLoaderFadeTimerRef = useRef<number | null>(null);
  const pageLoaderHideTimerRef = useRef<number | null>(null);

  const clearPageLoaderTimers = useCallback(() => {
    if (pageLoaderFadeTimerRef.current !== null) {
      window.clearTimeout(pageLoaderFadeTimerRef.current);
      pageLoaderFadeTimerRef.current = null;
    }
    if (pageLoaderHideTimerRef.current !== null) {
      window.clearTimeout(pageLoaderHideTimerRef.current);
      pageLoaderHideTimerRef.current = null;
    }
  }, []);

  const triggerPagePreloader = useCallback(
    (holdMs = 2250) => {
      if (typeof document !== 'undefined') {
        const initialBootLoader = document.getElementById('minishop-preloader');
        if (initialBootLoader) {
          return;
        }
      }
      clearPageLoaderTimers();
      setPageLoader((prev) => ({
        active: true,
        fading: false,
        runId: prev.runId + 1,
      }));
      pageLoaderHideTimerRef.current = window.setTimeout(() => {
        setPageLoader((prev) => ({ ...prev, active: false, fading: false }));
        pageLoaderHideTimerRef.current = null;
      }, holdMs);
    },
    [clearPageLoaderTimers]
  );

  useEffect(() => clearPageLoaderTimers, [clearPageLoaderTimers]);
  // Shared Store Link (/store/:storeId) deep-link state (Item 2)
  const [pendingSharedStoreId, setPendingSharedStoreId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const pathMatch = window.location.pathname.match(/^\/store\/([^/?#]+)/i);
      const queryStore = new URLSearchParams(window.location.search).get('store');
      const rawId = pathMatch?.[1]
        ? decodeURIComponent(pathMatch[1]).trim()
        : queryStore?.trim() || '';
      if (rawId) {
        window.sessionStorage.setItem(PENDING_SHARED_STORE_KEY, rawId);
        return rawId;
      }
      const saved = window.sessionStorage.getItem(PENDING_SHARED_STORE_KEY);
      return saved ? saved.trim() : null;
    } catch {
      return null;
    }
  });
  const [authGateMode, setAuthGateMode] = useState<'choice' | 'login' | 'register'>('choice');
  const [isAdminPortal] = useState<boolean>(() => isAdminPortalLocation());
  const [isAdminShopRegOpen, setIsAdminShopRegOpen] = useState(false);
  const [isCheckingAdminPortalSession, setIsCheckingAdminPortalSession] =
    useState<boolean>(() => isAdminPortalLocation());
  const [isShopPortal] = useState<boolean>(() => isShopPortalLocation());
  const [isCheckingShopPortalSession, setIsCheckingShopPortalSession] =
    useState<boolean>(() => isShopPortalLocation());
  const [isRiderPortal] = useState<boolean>(() => isRiderPortalLocation());
  const [isCheckingRiderPortalSession, setIsCheckingRiderPortalSession] =
    useState<boolean>(() => isRiderPortalLocation());
  const [riderSession, setRiderSession] = useState<RiderSessionState>({
    authenticated: false,
  });
  const [adminSession, setAdminSession] = useState<AdminSessionState>({
    authenticated: false,
  });
  const [pendingAdminApproval, setPendingAdminApproval] = useState<{
    token: string;
    requestId?: string | null;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('admin_approve')?.trim() || '';
      const requestId = params.get('req')?.trim() || null;
      if (!token) return null;
      params.delete('admin_approve');
      params.delete('req');
      const remaining = params.toString();
      const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      return { token, requestId };
    } catch {
      return null;
    }
  });
  const [showPostLoginTerms, setShowPostLoginTerms] = useState(false);
  const [showFirstLoginPermissions, setShowFirstLoginPermissions] = useState(false);
  const [termsSessionKey, setTermsSessionKey] = useState(0);
  const [showSplashAd, setShowSplashAd] = useState(false);
  const [splashAdKey, setSplashAdKey] = useState(0);

  // Dark Mode / Light Mode state persisted locally (Item 5)
  const [themeMode, setThemeMode] = useState<AppThemeMode>(() => {
    try {
      return localStorage.getItem('minishop_theme_mode_v1') === 'dark'
        ? 'dark'
        : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', themeMode);
    }
    try {
      localStorage.setItem('minishop_theme_mode_v1', themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  // Language & Post-login Navigation & Coupon State
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const isCustomerPortalBoot =
        !isAdminPortalLocation() && !isShopPortalLocation() && !isRiderPortalLocation();
      if (isCustomerPortalBoot) {
        const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
        const pathLang =
          cleanPath === '/lo' || cleanPath === '/th' || cleanPath === '/en' || cleanPath === '/zh'
            ? cleanPath.slice(1)
            : '';
        const urlLang =
          pathLang ||
          new URLSearchParams(window.location.search).get('lang')?.trim().toLowerCase() ||
          '';
        if (urlLang === 'lo' || urlLang === 'th' || urlLang === 'en' || urlLang === 'zh') {
          localStorage.setItem(STORAGE_KEYS.FORCE_LAO_MIGRATED, 'done');
          localStorage.setItem(STORAGE_KEYS.LANGUAGE, JSON.stringify(urlLang));
          return urlLang;
        }
      }
      if (localStorage.getItem(STORAGE_KEYS.FORCE_LAO_MIGRATED) !== 'done') {
        localStorage.setItem(STORAGE_KEYS.LANGUAGE, JSON.stringify('lo'));
        localStorage.setItem(STORAGE_KEYS.FORCE_LAO_MIGRATED, 'done');
        return 'lo';
      }
    } catch {
      // ignore storage errors
    }
    return readStorage<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'lo');
  });
  useEffect(() => {
    try {
      document.documentElement.lang = language;
      const isCustomerPortalMode =
        !isAdminPortalLocation() && !isShopPortalLocation() && !isRiderPortalLocation();
      if (!isCustomerPortalMode) return;

      const metaByLang: Record<AppLanguage, { description: string; locale: string }> = {
        lo: {
          description: 'ຊື້ໄວ ຊຳລະເງິນໄວ ຈັດສົ່ງໄວ ຕ້ອງ MiniShop ເທົ່ານັ້ນ',
          locale: 'lo_LA',
        },
        th: {
          description: 'ซื้อไว ชำระเงินไว จัดส่งไว ต้อง MiniShop เท่านั้น',
          locale: 'th_TH',
        },
        en: {
          description: 'Buy fast, pay fast, deliver fast — only at MiniShop.',
          locale: 'en_US',
        },
        zh: {
          description: '快速购买、快速支付、极速配送，尽在 MiniShop。',
          locale: 'zh_CN',
        },
      };
      const meta = metaByLang[language] || metaByLang.lo;
      const canonicalUrl =
        language === 'lo'
          ? 'https://www.minishoplaos.net/'
          : `https://www.minishoplaos.net/${language}`;

      const setMetaContent = (selector: string, content: string) => {
        const el = document.querySelector(selector);
        if (el) el.setAttribute('content', content);
      };
      setMetaContent('meta[name="description"]', meta.description);
      setMetaContent('meta[property="og:description"]', meta.description);
      setMetaContent('meta[property="og:locale"]', meta.locale);
      setMetaContent('meta[property="og:image:alt"]', `MiniShoplaos — ${meta.description}`);
      setMetaContent('meta[property="og:url"]', canonicalUrl);
      setMetaContent('meta[name="twitter:description"]', meta.description);
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

      // Sync clean language path (/ for lo, /th /en /zh for others) on root/language routes
      const currentUrl = new URL(window.location.href);
      const cleanPath = currentUrl.pathname.replace(/\/+$/, '').toLowerCase() || '/';
      const isLangRoute =
        cleanPath === '/' ||
        cleanPath === '/lo' ||
        cleanPath === '/th' ||
        cleanPath === '/en' ||
        cleanPath === '/zh';
      if (isLangRoute) {
        const targetPath = language === 'lo' ? '/' : `/${language}`;
        const hadLangQuery = currentUrl.searchParams.has('lang');
        if (currentUrl.pathname !== targetPath || hadLangQuery) {
          currentUrl.pathname = targetPath;
          currentUrl.searchParams.delete('lang');
          const next = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
          window.history.replaceState(null, '', next);
        }
      }
    } catch {
      // ignore DOM/history errors
    }
  }, [language]);
  const [activeView, setActiveView] = useState<PostLoginView>('home');
  const [viewHistory, setViewHistory] = useState<PostLoginView[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const homeScrollYRef = useRef<number>(0);
  const activeViewRef = useRef<PostLoginView>('home');
  const lockedScrollYRef = useRef<number>(0);
  const isBodyLockedRef = useRef<boolean>(false);
  const [catalogCategory, setCatalogCategory] = useState<ProductCategory>('all');
  const [catalogCollection, setCatalogCollection] = useState<CollectionFilter>('all');
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const [catalogStoreFilter, setCatalogStoreFilter] = useState<StoreProfile | null>(null);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [welcomeCouponClaimed, setWelcomeCouponClaimed] = useState<boolean>(false);

  // Products, Stores, Vouchers, Game Top-Up, Store Chat & Cart State
  const mergeCatalogWithDefaults = useCallback((incoming: Product[]): Product[] => {
    const defaultById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
    const incomingById = new Map(incoming.map((p) => [p.id, p]));

    // 1. Preserve real custom Admin-added products (excluding trimmed sample product IDs)
    const customProducts: Product[] = incoming.filter(
      (p) =>
        !defaultById.has(p.id) &&
        (p.isAdminCreated || !REMOVED_SAMPLE_PRODUCT_IDS.has(p.id))
    );

    // 2. Merge every kept DEFAULT_PRODUCT with any saved Admin edits while hydrating missing reviewVideo/discount
    const mergedDefaults: Product[] = DEFAULT_PRODUCTS.map((defProd) => {
      const saved = incomingById.get(defProd.id);
      if (!saved) return defProd;
      const safeStoreId =
        saved.storeId && !REMOVED_SAMPLE_STORE_IDS.has(saved.storeId)
          ? saved.storeId
          : defProd.storeId;
      return {
        ...defProd,
        ...saved,
        storeId: safeStoreId,
        originalPrice:
          typeof saved.originalPrice === 'number' && saved.originalPrice > saved.price
            ? saved.originalPrice
            : defProd.originalPrice,
        discountPercent:
          typeof saved.discountPercent === 'number' && saved.discountPercent > 0
            ? saved.discountPercent
            : defProd.discountPercent,
        reviewVideo: saved.reviewVideo || defProd.reviewVideo,
      };
    });

    return [...customProducts, ...mergedDefaults];
  }, []);

  const [stores, setStores] = useState<StoreProfile[]>(() => getAllStores());
  const [products, setProducts] = useState<Product[]>(() => {
    const stored = readStorage<Product[]>(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
    const defaultById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
    const storedById = new Map(stored.map((p) => [p.id, p]));
    const custom = stored.filter(
      (p) =>
        !defaultById.has(p.id) &&
        (p.isAdminCreated || !REMOVED_SAMPLE_PRODUCT_IDS.has(p.id))
    );
    const merged = DEFAULT_PRODUCTS.map((defProd) => {
      const saved = storedById.get(defProd.id);
      if (!saved) return defProd;
      const safeStoreId =
        saved.storeId && !REMOVED_SAMPLE_STORE_IDS.has(saved.storeId)
          ? saved.storeId
          : defProd.storeId;
      return {
        ...defProd,
        ...saved,
        storeId: safeStoreId,
        originalPrice:
          typeof saved.originalPrice === 'number' && saved.originalPrice > saved.price
            ? saved.originalPrice
            : defProd.originalPrice,
        discountPercent:
          typeof saved.discountPercent === 'number' && saved.discountPercent > 0
            ? saved.discountPercent
            : defProd.discountPercent,
        reviewVideo: saved.reviewVideo || defProd.reviewVideo,
      };
    });
    return [...custom, ...merged];
  });
  const [vouchers, setVouchers] = useState<DiscountVoucher[]>([]);
  const [promoAds, setPromoAds] = useState<PromoAdRecord[]>([]);
  const [gameTopUps, setGameTopUps] = useState<GameTopUpItem[]>(() =>
    normalizeGameTopUpList(
      readStorage<GameTopUpItem[]>(STORAGE_KEYS.GAME_TOPUPS, GAME_TOPUP_LIST)
    )
  );
  const [selectedGameTopUp, setSelectedGameTopUp] =
    useState<GameTopUpItem | null>(null);
  const [activeStoreChat, setActiveStoreChat] = useState<{
    store: StoreProfile;
    product?: Product | null;
  } | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartHubTab, setCartHubTab] = useState<CartHubTab>('cart');
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [cartFocusItemKey, setCartFocusItemKey] = useState<string | null>(null);
  const [returnToCheckoutAfterAddressSave, setReturnToCheckoutAfterAddressSave] =
    useState(false);
  const [autoOpenProfileAddressForm, setAutoOpenProfileAddressForm] =
    useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isGhostBootstrappedGoogleCustomer = useCallback(
    (c?: Partial<CustomerProfile> | null): boolean => {
      if (!c || isPrimaryOwnerCustomer(c)) return false;
      const cid = String(c.customerId || '').trim();
      if (cid === 'CUS-9463293') return true;
      const phoneNorm = normalizePhoneForAuth(c.phone || '');
      const nameLower = String(c.fullName || '').trim().toLowerCase();
      return (
        phoneNorm === '0200000000' &&
        (nameLower.includes('phonethip') || nameLower === 'admin')
      );
    },
    []
  );

  // Deduplicate customer profiles strictly by BOTH customerId and normalized phone so editing a phone number never creates duplicate rows
  const deduplicateCustomerProfiles = useCallback(
    (list: CustomerProfile[], deletedIds?: Set<string>): CustomerProfile[] => {
      const result: CustomerProfile[] = [];
      const idxById = new Map<string, number>();
      const idxByPhone = new Map<string, number>();

      for (const rawItem of list) {
        if (!rawItem || !rawItem.customerId) continue;
        if (isGhostBootstrappedGoogleCustomer(rawItem)) continue;
        const isOwner = isPrimaryOwnerCustomer(rawItem);
        const item: CustomerProfile = isOwner
          ? { ...rawItem, customerId: PRIMARY_ADMIN_MEMBER_ID, blocked: false }
          : rawItem;
        if (!isOwner && deletedIds?.has(item.customerId)) continue;
        const idKey = item.customerId.trim();
        const phoneKey = normalizePhoneForAuth(item.phone || '');
        const existingIdxById = idxById.get(idKey);
        const existingIdxByPhone = phoneKey ? idxByPhone.get(phoneKey) : undefined;
        const targetIdx = existingIdxById ?? existingIdxByPhone;

        if (targetIdx !== undefined) {
          const prev = result[targetIdx];
          const mergedIsOwner = isOwner || isPrimaryOwnerCustomer(prev);
          result[targetIdx] = {
            ...prev,
            ...item,
            customerId: mergedIsOwner
              ? PRIMARY_ADMIN_MEMBER_ID
              : item.customerId,
            blocked: mergedIsOwner ? false : item.blocked,
            firebaseUid: item.firebaseUid || prev.firebaseUid,
            kyc: item.kyc || prev.kyc,
            addresses: item.addresses?.length ? item.addresses : prev.addresses,
            bankAccounts: item.bankAccounts?.length ? item.bankAccounts : prev.bankAccounts,
            password: item.password || prev.password || '',
          };
          idxById.set(idKey, targetIdx);
          if (phoneKey) idxByPhone.set(phoneKey, targetIdx);
        } else {
          const nextIdx = result.length;
          result.push(item);
          idxById.set(idKey, nextIdx);
          if (phoneKey) idxByPhone.set(phoneKey, nextIdx);
        }
      }
      return result;
    },
    []
  );

  // Customer Accounts & Auth Session State (Cloud Firebase Auth + Firestore + persistent local backup so cold serverless instances never erase members)
  const DELETED_CUSTOMER_IDS_STORAGE_KEY = 'minishop_deleted_customer_ids_v1';
  const LOCAL_AUTH_REHYDRATE_STORAGE_KEY = 'minishop_local_auth_rehydrate_v1';
  const deletedCustomerIdsRef = useRef<Set<string>>(
    new Set(readStorage<string[]>(DELETED_CUSTOMER_IDS_STORAGE_KEY, []))
  );
  const [registeredCustomers, setRegisteredCustomers] = useState<CustomerProfile[]>(() => {
    const raw = readStorage<CustomerProfile[]>(STORAGE_KEYS.CUSTOMERS, []);
    const seenIds = new Set<string>();
    const seenPhones = new Set<string>();
    const cleaned: CustomerProfile[] = [];
    for (const c of raw) {
      if (!c || !c.customerId || deletedCustomerIdsRef.current.has(c.customerId)) continue;
      const pk = normalizePhoneForAuth(c.phone || '');
      if (seenIds.has(c.customerId) || (pk && seenPhones.has(pk))) continue;
      seenIds.add(c.customerId);
      if (pk) seenPhones.add(pk);
      cleaned.push(c);
    }
    return cleaned;
  });

  const saveLocalCustomerAuthRehydrate = useCallback(
    (profile: CustomerProfile, password: string) => {
      const phoneKey = normalizePhoneForAuth(profile.phone);
      const cleanPass = password.trim();
      if (!phoneKey || cleanPass.length < 4) return;
      try {
        const current = readStorage<Record<string, CustomerProfile>>(
          LOCAL_AUTH_REHYDRATE_STORAGE_KEY,
          {}
        );
        current[phoneKey] = {
          ...profile,
          phone: phoneKey,
          password: cleanPass,
          avatarUrl:
            typeof profile.avatarUrl === 'string' &&
            profile.avatarUrl.startsWith('data:') &&
            profile.avatarUrl.length > 40_000
              ? ''
              : profile.avatarUrl,
        };
        safeWriteStorage(LOCAL_AUTH_REHYDRATE_STORAGE_KEY, current, 400_000);
      } catch {
        // ignore storage quota errors
      }
    },
    []
  );

  const getLocalCustomerAuthRehydrate = useCallback(
    (rawPhone: string): CustomerProfile | null => {
      const phoneKey = normalizePhoneForAuth(rawPhone);
      if (!phoneKey) return null;
      const current = readStorage<Record<string, CustomerProfile>>(
        LOCAL_AUTH_REHYDRATE_STORAGE_KEY,
        {}
      );
      return current[phoneKey] || null;
    },
    []
  );

  const removeLocalCustomerAuthRehydrate = useCallback((rawPhone?: string) => {
    const phoneKey = normalizePhoneForAuth(rawPhone || '');
    if (!phoneKey) return;
    try {
      const current = readStorage<Record<string, CustomerProfile>>(
        LOCAL_AUTH_REHYDRATE_STORAGE_KEY,
        {}
      );
      if (phoneKey in current) {
        delete current[phoneKey];
        safeWriteStorage(LOCAL_AUTH_REHYDRATE_STORAGE_KEY, current, 400_000);
      }
    } catch {
      // ignore
    }
  }, []);
  const [termsAcceptedCustomerIds, setTermsAcceptedCustomerIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.TERMS_ACCEPTED_IDS, [])
  );
  const termsAcceptedCustomerIdsRef = useRef<string[]>(termsAcceptedCustomerIds);
  const markCustomerTermsAcceptedLocally = useCallback(
    (
      profile?: {
        customerId?: string;
        firebaseUid?: string;
        phone?: string;
      } | null
    ) => {
      const keys = buildTermsAcceptedKeys(profile);
      if (keys.length === 0) return;
      setTermsAcceptedCustomerIds((prev) => {
        const missing = keys.filter((k) => !prev.includes(k));
        if (missing.length === 0) return prev;
        const next = [...prev, ...missing];
        termsAcceptedCustomerIdsRef.current = next;
        safeWriteStorage(STORAGE_KEYS.TERMS_ACCEPTED_IDS, next, 100_000);
        return next;
      });
    },
    []
  );
  const isCustomerTermsAcceptedLocally = useCallback(
    (
      profile?: {
        customerId?: string;
        firebaseUid?: string;
        phone?: string;
      } | null
    ) => {
      const keys = buildTermsAcceptedKeys(profile);
      if (keys.length === 0) return false;
      const list = termsAcceptedCustomerIdsRef.current;
      return keys.some((k) => list.includes(k));
    },
    []
  );
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [currentCustomerId, setCurrentCustomerId] = useState<string | null>(null);
  const [shopApplications, setShopApplications] = useState<ShopApplicationRecord[]>([]);
  const storesWithOwnerEmail = useMemo<StoreProfile[]>(() => {
    if (shopApplications.length === 0) return stores;
    return stores.map((store) => {
      if (store.ownerEmail) return store;
      const matchedApp = shopApplications.find(
        (app) =>
          app.email &&
          ((app.approvedStoreId && app.approvedStoreId === store.id) ||
            (app.approvedShopCode &&
              store.shopCode &&
              app.approvedShopCode.toLowerCase() === store.shopCode.toLowerCase()) ||
            app.storeName.trim().toLowerCase() === store.name.trim().toLowerCase())
      );
      if (!matchedApp?.email) return store;
      return {
        ...store,
        ownerEmail: matchedApp.email,
      };
    });
  }, [stores, shopApplications]);
  const [adminRiders, setAdminRiders] = useState<RiderAccountProfile[]>([]);
  const knownPendingShopAppIdsRef = useRef<Set<string> | null>(null);
  const knownPendingQrOrderIdsRef = useRef<Set<string> | null>(null);
  const knownPendingKycIdsRef = useRef<Set<string> | null>(null);
  const knownPendingRiderIdsRef = useRef<Set<string> | null>(null);

  const handleApprovePendingRider = useCallback(async (riderId: string) => {
    const target = adminRiders.find((r) => r.id === riderId || r.riderId === riderId);
    try {
      await fetch(`/api/admin/riders/${encodeURIComponent(riderId)}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: getAdminAuthHeaders(true),
        body: JSON.stringify({}),
      });
    } catch {
      // non-fatal if Firestore approval succeeds
    }
    if (target?.firebaseUid && isAppAdminUser(firebaseUserRef.current)) {
      try {
        const [{ doc, updateDoc }, { db }] = await Promise.all([
          import('firebase/firestore'),
          import('./services/firebaseDb'),
        ]);
        await updateDoc(doc(db, 'riders', target.firebaseUid), {
          status: 'active',
          approvedAt: Date.now(),
          updatedAt: Date.now(),
        });
      } catch {
        // ignore
      }
    }
    setAdminRiders((prev) =>
      prev.map((r) =>
        r.id === riderId || r.riderId === riderId
          ? { ...r, status: 'active', updatedAt: Date.now() }
          : r
      )
    );
  }, [adminRiders]);

  // Orders & Active Payment / Tracking State (Synced from Cloud Firestore — Zero Local Storage)
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pendingPaymentOrderId, setPendingPaymentOrderId] = useState<string | null>(null);
  const [activeTrackingOrderId, setActiveTrackingOrderId] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [flyingCartItems, setFlyingCartItems] = useState<FlyingCartItem[]>([]);
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const [lastCartAddedQty, setLastCartAddedQty] = useState(1);

  // Notifications Center State & iPhone Sound Mode (Synced from Cloud Firestore)
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    isNotificationSoundEnabled()
  );
  const [bannerNotification, setBannerNotification] =
    useState<AppNotification | null>(null);
  const prevOrderMetaRef = useRef<
    Record<
      string,
      {
        stage: OrderFulfillmentStage;
        hasSlip: boolean;
        approvalState: 'waiting' | 'approved' | 'rejected';
      }
    >
  >({});
  const orderWatcherInitRef = useRef<boolean>(false);

  // Admin & Store Owner Gmail Magic Link & One-Click Action deep-link state
  const [emailDeepLink, setEmailDeepLink] = useState<{
    action: 'approve' | 'reject' | 'view';
    entityType?: 'order' | 'shop_application' | 'kyc' | 'support' | 'store_chat';
    orderId?: string;
    tab?: string;
    applied?: boolean;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const act = params.get('adminAction');
      if (act === 'approve' || act === 'reject' || act === 'view') {
        const orderId = params.get('orderId') || undefined;
        const tab = params.get('adminTab') || undefined;
        const rawEntity = params.get('entityType');
        const entityType =
          rawEntity === 'order' ||
          rawEntity === 'shop_application' ||
          rawEntity === 'kyc' ||
          rawEntity === 'support' ||
          rawEntity === 'store_chat'
            ? rawEntity
            : 'order';
        window.history.replaceState({}, '', window.location.pathname || '/');
        return { action: act, entityType, orderId, tab, applied: false };
      }
    } catch {
      // ignore URL parsing issues
    }
    return null;
  });

  // Track automatic WhatsApp / SMS shipping alerts sent per order
  const [shippingNotifyByOrder, setShippingNotifyByOrder] = useState<
    Record<string, CustomerShippingNotifyResult>
  >({});

  // Bank Settings State (Single Primary Admin Receiving Account + QR Code)
  const [bankSettings, setBankSettings] = useState<BankAccountSettings>(() =>
    normalizeBankSettings(
      readStorage<Partial<BankAccountSettings> | null>(
        STORAGE_KEYS.BANK_SETTINGS,
        null
      )
    )
  );

  // Admin Income/Expense Ledger Records
  const [adminExpenses, setAdminExpenses] = useState<AdminExpenseRecord[]>(() =>
    readStorage<AdminExpenseRecord[]>(STORAGE_KEYS.ADMIN_EXPENSES, [])
  );

  // Google Workspace, Firebase Cloud Sync & Admin State (OAuth access token strictly in memory via firebaseAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const firebaseUserRef = useRef<User | null>(null);
  const isPhoneAuthInProgressRef = useRef<boolean>(false);
  const isHydratingRemoteRef = useRef<boolean>(false);
  const hasHydratedSessionRef = useRef<boolean>(false);
  const hasServerCustomerSessionRef = useRef<boolean>(false);
  const hadFirebaseUserRef = useRef<boolean>(false);
  const firebaseAuthCheckedRef = useRef<boolean>(false);
  const serverSessionCheckedRef = useRef<boolean>(false);
  const isPushingLocalSyncRef = useRef<boolean>(false);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [isConnectingCloudFirestore, setIsConnectingCloudFirestore] = useState(false);
  const lastCloudBridgeDigestRef = useRef<{ stores: string; products: string }>({
    stores: '',
    products: '',
  });
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const [workspaceFeedback, setWorkspaceFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [sheetCustomers, setSheetCustomers] = useState<
    Array<{
      customerId: string;
      registeredAt: string;
      fullName: string;
      phone: string;
      otpStatus: string;
    }>
  >([]);
  const [workspaceConfig, setWorkspaceConfig] = useState<WorkspaceConfig>(() => {
    const saved = readStorage<WorkspaceConfig>(STORAGE_KEYS.WORKSPACE_CONFIG, {
      spreadsheetId: '',
      spreadsheetTitle: '',
      spreadsheetUrl: '',
      notifyEmail: DEFAULT_NOTIFY_EMAIL,
    });
    return {
      ...saved,
      notifyEmail: saved.notifyEmail?.trim() || DEFAULT_NOTIFY_EMAIL,
    };
  });

  // Mandatory Confirmation Dialog
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [isConfirmProcessing, setIsConfirmProcessing] = useState(false);

  const currentCustomer =
    registeredCustomers.find((c) => c.customerId === currentCustomerId) || null;
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);

  useEffect(() => {
    const recomputeUnreadChats = () => {
      if (!currentCustomer) {
        setUnreadChatCount(0);
        return;
      }
      setUnreadChatCount(
        countUnreadCustomerStoreChats(currentCustomer.customerId, currentCustomer.phone)
      );
    };
    recomputeUnreadChats();
    window.addEventListener(SUPPORT_CHAT_UPDATED_EVENT, recomputeUnreadChats);
    window.addEventListener(CHAT_SEEN_UPDATED_EVENT, recomputeUnreadChats);
    return () => {
      window.removeEventListener(SUPPORT_CHAT_UPDATED_EVENT, recomputeUnreadChats);
      window.removeEventListener(CHAT_SEEN_UPDATED_EVENT, recomputeUnreadChats);
    };
  }, [currentCustomer]);

  const pendingPaymentOrder =
    orders.find((o) => o.orderId === pendingPaymentOrderId) || null;
  const activeReceiptOrder =
    orders.find((o) => o.orderId === receiptOrderId) || null;

  const couponUsed = Boolean(
    currentCustomer &&
      orders.some(
        (o) =>
          o.customerId === currentCustomer.customerId &&
          o.paymentStatus === 'ຈ່າຍແລ້ວ'
      )
  );
  const activeDiscountRate =
    currentCustomer && welcomeCouponClaimed && !couponUsed ? 0.15 : 0;

  // Sync editable stores across tabs/events
  useEffect(() => {
    const syncStores = () => setStores(getAllStores());
    window.addEventListener(STORES_UPDATED_EVENT, syncStores);
    window.addEventListener('storage', syncStores);
    return () => {
      window.removeEventListener(STORES_UPDATED_EVENT, syncStores);
      window.removeEventListener('storage', syncStores);
    };
  }, []);

  // Purge only legacy test/ephemeral keys on boot; preserve STORAGE_KEYS.CUSTOMERS & STORAGE_KEYS.ORDERS so cold serverless instances never erase member records
  useEffect(() => {
    try {
      [
        STORAGE_KEYS.CURRENT_CUSTOMER_ID,
        STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT,
        STORAGE_KEYS.CART,
        STORAGE_KEYS.NOTIFICATIONS,
        STORAGE_KEYS.COUPON_CLAIMED,
        STORAGE_KEYS.VOUCHERS,
        ...LEGACY_TEST_ORDER_KEYS,
      ].forEach((key) => localStorage.removeItem(key));
    } catch {
      // ignore storage cleanup errors
    }
  }, []);

  // Persist customer directory cache safely (strip plaintext passwords & large inline data URLs)
  useEffect(() => {
    const safeCustomers = registeredCustomers.map((c) => ({
      ...c,
      password: '',
      avatarUrl:
        typeof c.avatarUrl === 'string' && c.avatarUrl.startsWith('data:') && c.avatarUrl.length > 60_000
          ? ''
          : c.avatarUrl,
    }));
    safeWriteStorage(STORAGE_KEYS.CUSTOMERS, safeCustomers, 600_000);
  }, [registeredCustomers]);

  // Persist non-account storefront display cache safely (strip large inline data URLs so Safari localStorage quota is never exceeded)
  useEffect(() => {
    const lightProducts = products.map((p) => ({
      ...p,
      image:
        typeof p.image === 'string' && p.image.startsWith('data:') && p.image.length > 60_000
          ? ''
          : p.image,
      extraImages: Array.isArray(p.extraImages)
        ? p.extraImages.filter(
            (img) => !(typeof img === 'string' && img.startsWith('data:') && img.length > 60_000)
          )
        : undefined,
    }));
    safeWriteStorage(STORAGE_KEYS.PRODUCTS, lightProducts, 1_000_000);
  }, [products]);

  // Enforce 3-day login session expiry (checks periodically and when returning to the tab)
  useEffect(() => {
    if (!currentCustomerId || !sessionExpiresAt) return;

    const checkSessionExpiry = () => {
      if (Date.now() >= sessionExpiresAt) {
        setCurrentCustomerId(null);
        setSessionExpiresAt(null);
        setIsCartOpen(false);
        setSelectedProduct(null);
        setIsDrawerOpen(false);
        setShowPostLoginTerms(false);
        setShowSplashAd(false);
        setViewHistory([]);
        setActiveView('home');
        setAuthGateMode('login');
        setShowAuthGate(true);
        setToastMessage(
          language === 'th'
            ? 'ครบกำหนดเข้าสู่ระบบ 3 วันแล้ว กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
            : language === 'en'
            ? 'Your 3-day session has expired. Please sign in again.'
            : language === 'zh'
            ? '登录已满 3 天，请重新登录'
            : 'ຄົບກຳນົດເຂົ້າສູ່ລະບົບ 3 ວັນແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່ອີກຄັ້ງ'
        );
      }
    };

    checkSessionExpiry();
    const intervalId = window.setInterval(checkSessionExpiry, 30 * 1000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSessionExpiry();
      }
    };
    window.addEventListener('focus', checkSessionExpiry);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkSessionExpiry);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [currentCustomerId, sessionExpiresAt, language]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.BANK_SETTINGS, bankSettings, 1_200_000);
  }, [bankSettings]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.ADMIN_EXPENSES, adminExpenses, 400_000);
  }, [adminExpenses]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.WORKSPACE_CONFIG, workspaceConfig, 200_000);
  }, [workspaceConfig]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.LANGUAGE, language, 1024);
  }, [language]);

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.GAME_TOPUPS, gameTopUps, 900_000);
  }, [gameTopUps]);

  const notificationsRef = useRef<AppNotification[]>(notifications);
  const ordersRef = useRef<OrderRecord[]>(orders);
  const registeredCustomersRef = useRef<CustomerProfile[]>(registeredCustomers);
  const currentCustomerIdRef = useRef<string | null>(currentCustomerId);
  const cartRef = useRef<CartItem[]>(cart);
  const welcomeCouponClaimedRef = useRef<boolean>(welcomeCouponClaimed);
  const languageRef = useRef<AppLanguage>(language);
  const productsRef = useRef<Product[]>(products);
  const adminAuthenticatedRef = useRef<boolean>(adminSession.authenticated);
  const vouchersRef = useRef<DiscountVoucher[]>(vouchers);
  const gameTopUpsRef = useRef<GameTopUpItem[]>(gameTopUps);

  useEffect(() => {
    vouchersRef.current = vouchers;
  }, [vouchers]);

  useEffect(() => {
    gameTopUpsRef.current = gameTopUps;
  }, [gameTopUps]);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    registeredCustomersRef.current = registeredCustomers;
  }, [registeredCustomers]);

  useEffect(() => {
    currentCustomerIdRef.current = currentCustomerId;
  }, [currentCustomerId]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    welcomeCouponClaimedRef.current = welcomeCouponClaimed;
  }, [welcomeCouponClaimed]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    adminAuthenticatedRef.current = adminSession.authenticated;
  }, [adminSession.authenticated]);

  const sharedSnapshotDigestRef = useRef<Record<string, string>>({});
  const coldStartStorefrontResyncedRef = useRef(false);

  const applySharedStorefrontSnapshot = useCallback(
    (shared?: SharedStorefrontSnapshot) => {
      if (!shared) return;
      const digests = sharedSnapshotDigestRef.current;
      const shouldUpdate = (key: string, value: unknown): boolean => {
        try {
          const next = JSON.stringify(value);
          if (digests[key] === next) return false;
          digests[key] = next;
          return true;
        } catch {
          return true;
        }
      };

      const remoteStores = Array.isArray(shared.stores) ? shared.stores : [];
      if (remoteStores.length > 0) {
        const mergedStores = applyRemoteStores(remoteStores);
        if (shouldUpdate('stores', mergedStores)) {
          setStores(mergedStores);
        }
      }
      const remoteProducts = Array.isArray(shared.products) ? shared.products : [];
      if (remoteProducts.length > 0) {
        const defaultById = new Map(DEFAULT_PRODUCTS.map((p) => [p.id, p]));
        const cleanedRemote = remoteProducts
          .filter(
            (p) => p.isAdminCreated || !REMOVED_SAMPLE_PRODUCT_IDS.has(p.id)
          )
          .map((p) => {
            if (p.storeId && REMOVED_SAMPLE_STORE_IDS.has(p.storeId)) {
              return {
                ...p,
                storeId: defaultById.get(p.id)?.storeId || undefined,
              };
            }
            return p;
          });
        if (shouldUpdate('products', cleanedRemote)) {
          setProducts(cleanedRemote);
        }
      }

      // If Vercel serverless cold-started empty while this authenticated Admin/Shop device holds real custom stores or products,
      // re-push them once so all devices & portals immediately receive the real stores/products again.
      if (adminAuthenticatedRef.current && !coldStartStorefrontResyncedRef.current) {
        const localAllStores = getAllStores();
        const localCustomStores = localAllStores.filter(
          (s) => !isSampleOrVirtualStoreId(s.id)
        );
        const remoteStoreIds = new Set(
          remoteStores.map((s) => s?.id).filter((id): id is string => Boolean(id))
        );
        const missingCustomStoresOnServer = localCustomStores.some(
          (s) => !remoteStoreIds.has(s.id)
        );
        const missingProductsOnServer =
          remoteProducts.length === 0 && productsRef.current.length > 0;
        if (missingCustomStoresOnServer || missingProductsOnServer) {
          coldStartStorefrontResyncedRef.current = true;
          const payload: { stores?: StoreProfile[]; products?: Product[] } = {};
          if (missingCustomStoresOnServer) payload.stores = localAllStores;
          if (missingProductsOnServer) payload.products = productsRef.current;
          void syncAdminStorefrontToServer(payload);
        }
      }
      if (shared.bankSettings) {
        const normalizedBank = normalizeBankSettings(shared.bankSettings);
        if (shouldUpdate('bankSettings', normalizedBank)) {
          setBankSettings(normalizedBank);
        }
      }
      if (Array.isArray(shared.vouchers) && shared.vouchers.length > 0) {
        if (shouldUpdate('vouchers', shared.vouchers)) {
          setVouchers(shared.vouchers);
        }
      }
      if (Array.isArray(shared.gameTopUps)) {
        const normalizedGames = normalizeGameTopUpList(shared.gameTopUps);
        if (shouldUpdate('gameTopUps', normalizedGames)) {
          setGameTopUps(normalizedGames);
        }
      }
      if (Array.isArray(shared.ads)) {
        if (shouldUpdate('ads', shared.ads)) {
          setPromoAds(shared.ads);
        }
      }
    },
    []
  );

  const forceLogoutBlockedCustomer = useCallback(
    (reason?: string, targetCustomerId?: string | null) => {
      const notice =
        reason && reason.trim() ? reason.trim() : BLOCKED_ACCOUNT_ERROR_LAO;
      const cidToMark = targetCustomerId || currentCustomerIdRef.current;
      hasServerCustomerSessionRef.current = false;
      firebaseUserRef.current = null;
      setFirebaseUser(null);
      setCurrentCustomerId(null);
      setSessionExpiresAt(null);
      setIsCartOpen(false);
      setIsDrawerOpen(false);
      setActiveStoreChat(null);
      setSelectedProduct(null);
      setShowPostLoginTerms(false);
      setActiveView('home');
      setIsRestoringSession(false);
      if (cidToMark) {
        setRegisteredCustomers((prev) =>
          prev.map((c) =>
            c.customerId === cidToMark ? { ...c, blocked: true } : c
          )
        );
      }
      setBlockedAuthNotice(notice);
      setAuthGateMode('login');
      setShowAuthGate(true);
      setToastMessage(notice);
      void logoutGoogle().catch(() => {});
      void logoutCustomerOnServer().catch(() => {});
    },
    []
  );

  const forceLogoutBlockedCustomerRef = useRef(forceLogoutBlockedCustomer);
  useEffect(() => {
    forceLogoutBlockedCustomerRef.current = forceLogoutBlockedCustomer;
  }, [forceLogoutBlockedCustomer]);

  const hydrateCustomerSessionSnapshot = useCallback(
    (
      snapshot: CustomerSessionSnapshot,
      options?: { isExplicitLogin?: boolean; isBackgroundPoll?: boolean }
    ) => {
      applySharedStorefrontSnapshot(snapshot.shared);

      if (snapshot.blocked) {
        forceLogoutBlockedCustomer(snapshot.error, snapshot.profile?.customerId);
        return;
      }

      if (!snapshot.authenticated || !snapshot.profile) {
        return;
      }

      const remoteProfile = snapshot.profile;
      const acceptedAlready =
        remoteProfile.termsAccepted === true ||
        isCustomerTermsAcceptedLocally(remoteProfile);
      const mergedRemoteProfile: CustomerProfile = acceptedAlready
        ? {
            ...remoteProfile,
            termsAccepted: true,
            termsAcceptedAt: remoteProfile.termsAcceptedAt,
          }
        : remoteProfile;
      hasServerCustomerSessionRef.current = true;
      isHydratingRemoteRef.current = true;

      setRegisteredCustomers((prev) => {
        const exists = prev.some((c) => c.customerId === mergedRemoteProfile.customerId);
        if (exists) {
          return prev.map((c) => {
            if (c.customerId !== mergedRemoteProfile.customerId) return c;
            const localKycRank = getKycProgressRank(c.kyc?.status);
            const remoteKycRank = getKycProgressRank(mergedRemoteProfile.kyc?.status);
            const resolvedKyc =
              remoteKycRank >= localKycRank
                ? mergedRemoteProfile.kyc || c.kyc
                : c.kyc;
            return {
              ...c,
              ...mergedRemoteProfile,
              kyc: resolvedKyc,
              bankAccounts:
                mergedRemoteProfile.bankAccounts &&
                mergedRemoteProfile.bankAccounts.length > 0
                  ? mergedRemoteProfile.bankAccounts
                  : c.bankAccounts,
              termsAccepted: Boolean(
                c.termsAccepted === true || mergedRemoteProfile.termsAccepted === true
              ),
              termsAcceptedAt:
                mergedRemoteProfile.termsAcceptedAt || c.termsAcceptedAt,
              password: mergedRemoteProfile.password || c.password || '',
            };
          });
        }
        return [mergedRemoteProfile, ...prev];
      });

      if (acceptedAlready) {
        markCustomerTermsAcceptedLocally(mergedRemoteProfile);
        setShowPostLoginTerms(false);
      }

      if (
        options?.isExplicitLogin ||
        currentCustomerIdRef.current !== remoteProfile.customerId
      ) {
        setCurrentCustomerId(remoteProfile.customerId);
        setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
      }

      if (snapshot.accountState && !isPushingLocalSyncRef.current) {
        const st = snapshot.accountState;
        if (Array.isArray(st.cart)) {
          setCart(st.cart);
        }
        if (typeof st.welcomeCouponClaimed === 'boolean') {
          setWelcomeCouponClaimed(st.welcomeCouponClaimed);
        }
        if (
          options?.isExplicitLogin &&
          (st.language === 'lo' ||
            st.language === 'th' ||
            st.language === 'en' ||
            st.language === 'zh')
        ) {
          setLanguage(st.language);
        }
        if (Array.isArray(st.notifications) && st.notifications.length > 0) {
          setNotifications((prev) => {
            const hadInitial = prev.length > 0;
            const prevIds = new Set(prev.map((n) => n.id));
            const byId = new Map<string, AppNotification>();
            prev.forEach((n) => byId.set(n.id, n));
            st.notifications!.forEach((n) => byId.set(n.id, n));
            const sorted = Array.from(byId.values())
              .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
              .slice(0, 50);

            if (hadInitial && activeViewRef.current !== 'admin') {
              const newlyArrived = st.notifications!.find(
                (n) => !n.read && !prevIds.has(n.id)
              );
              if (
                newlyArrived &&
                claimNotificationEventOnce(newlyArrived.groupKey || newlyArrived.id)
              ) {
                if (isAppCurrentlyVisibleInForeground()) {
                  playIphoneNotificationSound();
                  setBannerNotification(newlyArrived);
                } else {
                  const lang = languageRef.current;
                  void showLocalDeviceNotification({
                    title:
                      newlyArrived.title[lang] ||
                      newlyArrived.title.lo ||
                      newlyArrived.title.th,
                    body:
                      newlyArrived.body[lang] ||
                      newlyArrived.body.lo ||
                      newlyArrived.body.th,
                    url: '/',
                    tag: canonicalizeNotificationKey(newlyArrived.groupKey || newlyArrived.id),
                  });
                }
              }
            }
            return sorted;
          });
        }
      }

      if (Array.isArray(snapshot.orders)) {
        const cleanRemoteOrders = snapshot.orders.filter(isOrderAfterPurgeCutoff);
        setOrders((prev) => {
          const hadPrevOrders = prev.length > 0;
          const byId = new Map<string, OrderRecord>();
          prev.filter(isOrderAfterPurgeCutoff).forEach((o) => byId.set(o.orderId, o));
          let changedOrderAlert: { title: string; body: string; tag: string } | null = null;
          cleanRemoteOrders.forEach((remoteOrder) => {
            const existing = byId.get(remoteOrder.orderId);
            if (!existing) {
              byId.set(remoteOrder.orderId, remoteOrder);
              return;
            }
            const stageChanged =
              existing.fulfillmentStage !== remoteOrder.fulfillmentStage ||
              existing.paymentStatus !== remoteOrder.paymentStatus ||
              existing.paymentApprovalState !== remoteOrder.paymentApprovalState ||
              existing.trackingStatus !== remoteOrder.trackingStatus;

            const existingRank = getOrderProgressRank(existing);
            const remoteRank = getOrderProgressRank(remoteOrder);
            const isExplicitTerminalOrReject =
              remoteOrder.fulfillmentStage === 'cancelled' ||
              remoteOrder.fulfillmentStage === 'delivered' ||
              remoteOrder.paymentApprovalState === 'rejected';

            if (remoteRank >= existingRank || isExplicitTerminalOrReject) {
              const mergedOrder: OrderRecord = {
                ...existing,
                ...remoteOrder,
                shippingBillImageUrl:
                  remoteOrder.shippingBillImageUrl || existing.shippingBillImageUrl,
                packingProofImageUrl:
                  remoteOrder.packingProofImageUrl || existing.packingProofImageUrl,
                deliveryProofImageUrl:
                  remoteOrder.deliveryProofImageUrl || existing.deliveryProofImageUrl,
              };
              byId.set(remoteOrder.orderId, mergedOrder);

              if (
                hadPrevOrders &&
                stageChanged &&
                !changedOrderAlert &&
                activeViewRef.current !== 'admin'
              ) {
                const lang = languageRef.current;
                const stageKey =
                  remoteOrder.paymentApprovalState === 'rejected'
                    ? 'rejected'
                    : remoteOrder.fulfillmentStage ||
                      (remoteOrder.paymentStatus === 'ຈ່າຍແລ້ວ' ? 'paid' : 'pending_payment');
                // Customer alerts ONLY when Admin changes status to paid, shipping, delivered, cancelled, or rejected
                if (
                  !isAdminPortal &&
                  !isShopPortal &&
                  !isRiderPortal &&
                  (stageKey === 'paid' ||
                    stageKey === 'shipping' ||
                    stageKey === 'delivered' ||
                    stageKey === 'cancelled' ||
                    stageKey === 'rejected')
                ) {
                  const labelsTh: Record<string, string> = {
                    paid: 'อนุมัติชำระเงินสำเร็จ',
                    shipping: 'กำลังจัดส่งสินค้า',
                    delivered: 'จัดส่งสำเร็จแล้ว',
                    cancelled: 'คำสั่งซื้อถูกยกเลิก',
                    rejected: 'กรุณาตรวจสอบการชำระเงินใหม่',
                  };
                  const labelsLo: Record<string, string> = {
                    paid: 'ອະນຸມັດການຊຳລະເງິນສຳເລັດ',
                    shipping: 'ກຳລັງຈັດສົ່ງສິນຄ້າ',
                    delivered: 'ຈັດສົ່ງສຳເລັດແລ້ວ',
                    cancelled: 'ຄຳສັ່ງຊື້ຖືກຍົກເລີກ',
                    rejected: 'ກະລຸນາກວດສອບການຊຳລະເງິນໃໝ່',
                  };
                  const label =
                    lang === 'th'
                      ? labelsTh[stageKey] || remoteOrder.trackingStatus
                      : labelsLo[stageKey] || remoteOrder.trackingStatus;
                  const refundExtra =
                    stageKey === 'cancelled' && remoteOrder.cancelRefundedToCredit && (remoteOrder.cancelRefundAmount || 0) > 0
                      ? lang === 'th'
                        ? ` · คืนเงิน ₭${(remoteOrder.cancelRefundAmount || 0).toLocaleString('en-US')} เข้ายอดสะสมแล้ว`
                        : ` · ຄືນເງິນ ₭${(remoteOrder.cancelRefundAmount || 0).toLocaleString('en-US')} ເຂົ້າຍອດສະສົມແລ້ວ`
                      : '';
                  changedOrderAlert = {
                    title:
                      lang === 'th'
                        ? `อัปเดตออเดอร์ #${remoteOrder.orderId}`
                        : `ອັບເດດອໍເດີ້ #${remoteOrder.orderId}`,
                    body: `${label}${refundExtra}`,
                    tag: `order-stage-${remoteOrder.orderId}-${stageKey}`,
                  };
                }
              }
            }
          });
          if (changedOrderAlert) {
            const alert = changedOrderAlert as { title: string; body: string; tag: string };
            if (claimNotificationEventOnce(alert.tag)) {
              if (isAppCurrentlyVisibleInForeground()) {
                playIphoneNotificationSound();
                setToastMessage(`${alert.title}: ${alert.body}`);
              } else {
                void showLocalDeviceNotification({
                  title: alert.title,
                  body: alert.body,
                  url: '/',
                  tag: canonicalizeNotificationKey(alert.tag),
                });
              }
            }
          }
          const merged = Array.from(byId.values()).sort(
            (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
          );
          try {
            if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
          } catch {
            // fall through
          }
          return merged;
        });
      }

      if (Array.isArray(snapshot.shopApplications)) {
        if (!adminAuthenticatedRef.current) {
          setShopApplications(snapshot.shopApplications);
        } else {
          setShopApplications((prev) => {
            const byId = new Map<string, ShopApplicationRecord>();
            prev.forEach((a) => byId.set(a.id, a));
            snapshot.shopApplications!.forEach((a) => byId.set(a.id, a));
            return Array.from(byId.values()).sort(
              (a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0)
            );
          });
        }
      }

      window.setTimeout(() => {
        isHydratingRemoteRef.current = false;
      }, 60);
    },
    [applySharedStorefrontSnapshot, isAdminPortal, isRiderPortal, isShopPortal]
  );

  const hydrateAdminFullSnapshot = useCallback(async () => {
    const snap = await fetchAdminFullSyncSnapshot();
    if (!snap) return;
    applySharedStorefrontSnapshot(snap.shared);
    if (Array.isArray(snap.customers)) {
      if (isAdminPortal) {
        const pendingKycList = snap.customers.filter((c) => c.kyc?.status === 'pending');
        if (knownPendingKycIdsRef.current !== null) {
          const newKyc = pendingKycList.find(
            (c) => !knownPendingKycIdsRef.current!.has(c.customerId)
          );
          if (newKyc && claimNotificationEventOnce(`admin-kyc-${newKyc.customerId}`)) {
            playIphoneNotificationSound();
            setToastMessage(
              languageRef.current === 'th'
                ? `🪪 มีคำขอยืนยันตัวตน (KYC) ใหม่: ${newKyc.kyc?.fullName || newKyc.fullName}`
                : `🪪 ມີຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ໃໝ່: ${newKyc.kyc?.fullName || newKyc.fullName}`
            );
          }
        }
        knownPendingKycIdsRef.current = new Set(pendingKycList.map((c) => c.customerId));
      }
      setRegisteredCustomers((prev) => {
        const merged = deduplicateCustomerProfiles(
          [...prev, ...snap.customers],
          deletedCustomerIdsRef.current
        );
        try {
          if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
        } catch {
          // fall through
        }
        return merged;
      });
    }
    if (Array.isArray(snap.orders)) {
      const cleanSnapOrders = snap.orders.filter(isOrderAfterPurgeCutoff);
      if (isAdminPortal) {
        const pendingQrOrders = cleanSnapOrders.filter(
          (o) => o.paymentStatus === 'ລໍຖ້າຊຳລະ' && o.paymentApprovalState !== 'rejected'
        );
        if (knownPendingQrOrderIdsRef.current !== null) {
          const newQr = pendingQrOrders.find(
            (o) => !knownPendingQrOrderIdsRef.current!.has(o.orderId)
          );
          if (newQr && claimNotificationEventOnce(`admin-qr-${newQr.orderId}`)) {
            playIphoneNotificationSound();
            setToastMessage(
              languageRef.current === 'th'
                ? `💳 ลูกค้าเปิด QR รอชำระเงิน #${newQr.orderId} · ₭${(newQr.total || 0).toLocaleString('en-US')}`
                : `💳 ລູກຄ້າເປີດ QR ລໍຖ້າຊຳລະ #${newQr.orderId} · ₭${(newQr.total || 0).toLocaleString('en-US')}`
            );
          }
        }
        knownPendingQrOrderIdsRef.current = new Set(pendingQrOrders.map((o) => o.orderId));
      }
      setOrders((prev) => {
        const byId = new Map<string, OrderRecord>();
        prev.filter(isOrderAfterPurgeCutoff).forEach((o) => byId.set(o.orderId, o));
        cleanSnapOrders.forEach((o) => byId.set(o.orderId, o));
        const merged = Array.from(byId.values()).sort(
          (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
        );
        try {
          if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
        } catch {
          // fall through
        }
        return merged;
      });
    }
    const remoteExpenses = snap.adminExpenses;
    if (Array.isArray(remoteExpenses) && remoteExpenses.length > 0) {
      setAdminExpenses((prev) => {
        const byId = new Map<string, AdminExpenseRecord>();
        prev.forEach((e) => byId.set(e.id, e));
        remoteExpenses.forEach((e) => byId.set(e.id, e));
        const merged = Array.from(byId.values()).sort(
          (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
        );
        try {
          if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
        } catch {
          // fall through
        }
        return merged;
      });
    }
    const remoteShopApps = snap.shopApplications;
    if (Array.isArray(remoteShopApps)) {
      const pendingApps = remoteShopApps.filter((a) => a.status === 'pending');
      if (isAdminPortal && knownPendingShopAppIdsRef.current !== null) {
        const newlyArrived = pendingApps.find(
          (a) => !knownPendingShopAppIdsRef.current!.has(a.id)
        );
        if (newlyArrived && claimNotificationEventOnce(`admin-shop-app-${newlyArrived.id}`)) {
          playIphoneNotificationSound();
          const typeLabel =
            newlyArrived.shopType === 'game_topup' ? 'ຮ້ານເຕີມເກມ' : 'ຮ້ານຄ້າ';
          setToastMessage(
            `🏪 ມີຄຳຂໍສະໝັກເປີດ${typeLabel}ໃໝ່: ${newlyArrived.storeName} (${newlyArrived.ownerFullName})`
          );
        }
      }
      knownPendingShopAppIdsRef.current = new Set(pendingApps.map((a) => a.id));
      if (remoteShopApps.length > 0) {
        setShopApplications((prev) => {
          const byId = new Map<string, ShopApplicationRecord>();
          prev.forEach((a) => byId.set(a.id, a));
          remoteShopApps.forEach((a) => byId.set(a.id, a));
          const merged = Array.from(byId.values()).sort(
            (a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0)
          );
          try {
            if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
          } catch {
            // fall through
          }
          return merged;
        });
      }
    }
    // Also refresh Rider applications from Express API in real time for Admin Portal
    if (isAdminPortal) {
      try {
        const riderRes = await fetch('/api/admin/riders', {
          credentials: 'include',
          cache: 'no-store',
          headers: getAdminAuthHeaders(false),
        });
        if (riderRes.ok) {
          const riderData = (await riderRes.json().catch(() => null)) as {
            riders?: RiderAccountProfile[];
          } | null;
          if (Array.isArray(riderData?.riders)) {
            const pendingRidersList = riderData.riders.filter(
              (r) => r.status === 'pending_approval'
            );
            if (knownPendingRiderIdsRef.current !== null) {
              const newlyArrivedRider = pendingRidersList.find(
                (r) => !knownPendingRiderIdsRef.current!.has(r.id)
              );
              if (
                newlyArrivedRider &&
                claimNotificationEventOnce(`admin-rider-${newlyArrivedRider.id}`)
              ) {
                playIphoneNotificationSound();
                setToastMessage(
                  languageRef.current === 'th'
                    ? `🛵 มีคำขอสมัครไรเดอร์ใหม่: ${newlyArrivedRider.displayName} (${newlyArrivedRider.phone})`
                    : `🛵 ມີຄຳຂໍສະໝັກໄຣເດີ້ໃໝ່: ${newlyArrivedRider.displayName} (${newlyArrivedRider.phone})`
                );
              }
            }
            knownPendingRiderIdsRef.current = new Set(pendingRidersList.map((r) => r.id));
            setAdminRiders((prev) => {
              const byId = new Map<string, RiderAccountProfile>();
              prev.forEach((r) => byId.set(r.id, r));
              riderData.riders!.forEach((r) => byId.set(r.id, r));
              const merged = Array.from(byId.values()).sort(
                (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
              );
              try {
                if (JSON.stringify(merged) === JSON.stringify(prev)) return prev;
              } catch {
                // fall through
              }
              return merged;
            });
          }
        }
      } catch {
        // ignore transient rider fetch error
      }
    }
  }, [applySharedStorefrontSnapshot, deduplicateCustomerProfiles, isAdminPortal]);

  const broadcastLiveUpdate = useCallback(
    (payload: {
      type:
        | 'orders_updated'
        | 'bank_updated'
        | 'expenses_updated'
        | 'customer_kyc_updated'
        | 'vouchers_updated'
        | 'game_topups_updated'
        | 'customer_blocked'
        | 'shop_applications_updated';
      orders?: OrderRecord[];
      bankSettings?: BankAccountSettings;
      adminExpenses?: AdminExpenseRecord[];
      customerId?: string;
      fullName?: string;
      kyc?: CustomerKycData;
      bankAccounts?: SavedBankAccount[];
      notification?: AppNotification;
      vouchers?: DiscountVoucher[];
      gameTopUps?: GameTopUpItem[];
      blocked?: boolean;
      shopApplications?: ShopApplicationRecord[];
      stores?: StoreProfile[];
    }) => {
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('minishop_live_sync');
          channel.postMessage(payload);
          channel.close();
        }
      } catch {
        // ignore BroadcastChannel unavailability
      }
    },
    []
  );

  const syncProfileMutation = useCallback((updatedProfile: CustomerProfile) => {
    if (hasServerCustomerSessionRef.current) {
      void syncCustomerAccountToServer({ profile: updatedProfile });
    }
    const fbUser = firebaseUserRef.current;
    const isOwnProfile =
      !currentCustomerIdRef.current ||
      updatedProfile.customerId === currentCustomerIdRef.current;
    if (isEligibleFirebaseCustomer(fbUser) && fbUser && isOwnProfile) {
      saveUserProfileToCloud(fbUser.uid, updatedProfile).catch(() => {});
    }
  }, []);

  const maybeFinishSessionRestore = useCallback(() => {
    if (
      currentCustomerIdRef.current ||
      (firebaseAuthCheckedRef.current && serverSessionCheckedRef.current)
    ) {
      setIsRestoringSession(false);
    }
  }, []);

  // Safety timeout so mobile slow networks never stay on the restore screen > 2.2s
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsRestoringSession(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  // Sync verified Firebase customer into an Express HttpOnly cookie session for rock-solid mobile persistence
  const establishServerCustomerBridge = useCallback(
    async (
      user: User,
      profileHint?: Partial<CustomerProfile>
    ): Promise<{ blocked: boolean; error?: string }> => {
      try {
        const idToken = await getFirebaseCustomerIdToken(user);
        if (!idToken) return { blocked: false };
        const resolvedTermsAccepted =
          profileHint?.termsAccepted === true ||
          isCustomerTermsAcceptedLocally({
            customerId: profileHint?.customerId || currentCustomerIdRef.current || undefined,
            firebaseUid: user.uid,
            phone: profileHint?.phone || extractPhoneFromAuthEmail(user.email) || undefined,
          });
        const synced = await syncFirebaseCustomerSessionOnServer({
          idToken,
          customerId: profileHint?.customerId || currentCustomerIdRef.current || undefined,
          fullName: profileHint?.fullName || user.displayName || undefined,
          phone:
            profileHint?.phone ||
            extractPhoneFromAuthEmail(user.email) ||
            undefined,
          avatarUrl: profileHint?.avatarUrl || user.photoURL || undefined,
          language: languageRef.current,
          termsAccepted: resolvedTermsAccepted,
          termsAcceptedAt: profileHint?.termsAcceptedAt,
        });
        if (synced?.blocked) {
          const errMsg = synced.error || BLOCKED_ACCOUNT_ERROR_LAO;
          forceLogoutBlockedCustomer(
            errMsg,
            profileHint?.customerId || currentCustomerIdRef.current
          );
          return { blocked: true, error: errMsg };
        }
        if (synced?.authenticated) {
          hasServerCustomerSessionRef.current = true;
          if (synced.profile?.termsAccepted) {
            markCustomerTermsAcceptedLocally({
              ...synced.profile,
              firebaseUid: user.uid,
            });
            setRegisteredCustomers((prev) =>
              prev.map((c) =>
                c.customerId === synced.profile?.customerId ||
                c.customerId === currentCustomerIdRef.current
                  ? {
                      ...c,
                      termsAccepted: true,
                      termsAcceptedAt:
                        synced.profile?.termsAcceptedAt || c.termsAcceptedAt,
                    }
                  : c
              )
            );
            setShowPostLoginTerms(false);
          }
        }
        return { blocked: false };
      } catch {
        // Firebase Auth remains active even if server bridge fails transiently
        return { blocked: false };
      }
    },
    [
      forceLogoutBlockedCustomer,
      isCustomerTermsAcceptedLocally,
      markCustomerTermsAcceptedLocally,
    ]
  );

  // Initial cross-device server hydration on mount + adaptive fast polling (2s for Admin/active QR, 10s idle)
  useEffect(() => {
    let active = true;
    const pullFromServer = async (isInitial: boolean) => {
      try {
        const snapshot = await fetchCustomerSessionSnapshot();
        if (!active) return;

        // If a legacy localStorage customer exists without a server cookie yet, silently migrate & establish server session
        if (isInitial && !snapshot.authenticated && currentCustomerIdRef.current) {
          const localCust = registeredCustomersRef.current.find(
            (c) => c.customerId === currentCustomerIdRef.current
          );
          if (localCust && localCust.phone && localCust.password) {
            try {
              const migrated = await loginCustomerOnServer({
                phone: localCust.phone,
                password: localCust.password,
                localFallbackProfile: localCust,
                localFallbackState: {
                  cart: cartRef.current,
                  welcomeCouponClaimed: welcomeCouponClaimedRef.current,
                  language: languageRef.current,
                  notifications: notificationsRef.current,
                },
                localFallbackOrders: ordersRef.current.filter(
                  (o) => o.customerId === localCust.customerId
                ),
              });
              if (active && migrated.authenticated) {
                hydrateCustomerSessionSnapshot(migrated, {
                  isExplicitLogin: false,
                  isBackgroundPoll: false,
                });
                if (active && adminAuthenticatedRef.current) {
                  await hydrateAdminFullSnapshot().catch(() => {});
                }
                return;
              }
            } catch {
              // ignore silent migration mismatch
            }
          }
        }

        hydrateCustomerSessionSnapshot(snapshot, {
          isExplicitLogin: isInitial && snapshot.authenticated,
          isBackgroundPoll: !isInitial,
        });
        if (snapshot.authenticated) {
          setIsRestoringSession(false);
        }
      } catch {
        // ignore transient network issues
      } finally {
        if (isInitial) {
          hasHydratedSessionRef.current = true;
          serverSessionCheckedRef.current = true;
          maybeFinishSessionRestore();
        }
      }
      if (active && adminAuthenticatedRef.current) {
        await hydrateAdminFullSnapshot().catch(() => {});
      }
    };

    void pullFromServer(true);
    const pollDelayMs =
      isAdminPortal && adminSession.authenticated
        ? 2000
        : adminSession.authenticated || Boolean(pendingPaymentOrderId)
        ? 2500
        : 4500;
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void pullFromServer(false);
    }, pollDelayMs);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pullFromServer(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [
    adminSession.authenticated,
    isAdminPortal,
    pendingPaymentOrderId,
    hydrateAdminFullSnapshot,
    hydrateCustomerSessionSnapshot,
  ]);

  // Branded Splash Screen with Store Logo on initial load / reload (Item 4)
  useEffect(() => {
    const minVisibleTimer = window.setTimeout(() => {
      if (!isRestoringSession || currentCustomerIdRef.current) {
        setShowBootSplash(false);
      }
    }, 600);
    const maxVisibleTimer = window.setTimeout(() => {
      setShowBootSplash(false);
    }, 1600);
    return () => {
      window.clearTimeout(minVisibleTimer);
      window.clearTimeout(maxVisibleTimer);
    };
  }, [isRestoringSession]);

  // Shared Store Link (/store/:storeId) enforcement & auto-redirect after login/register (Item 2)
  useEffect(() => {
    if (!pendingSharedStoreId) return;
    if (!currentCustomer) {
      if (!isRestoringSession && !adminSession.authenticated) {
        setAuthGateMode('choice');
        setShowAuthGate(true);
      }
      return;
    }
    const targetLower = pendingSharedStoreId.toLowerCase();
    const matchedStore = stores.find(
      (s) =>
        s.id.toLowerCase() === targetLower ||
        (s.shopCode && s.shopCode.toLowerCase() === targetLower)
    );
    if (!matchedStore) return;

    setCatalogStoreFilter(matchedStore);
    setActiveView('categories');
    setShowAuthGate(false);
    setPendingSharedStoreId(null);
    try {
      window.sessionStorage.removeItem(PENDING_SHARED_STORE_KEY);
    } catch {
      // ignore storage issues
    }
    setToastMessage(`ກຳລັງເປີດໂປຣໄຟລ໌ຮ້ານ "${matchedStore.name}"`);
  }, [
    pendingSharedStoreId,
    currentCustomer,
    isRestoringSession,
    adminSession.authenticated,
    stores,
  ]);

  // Immediately pull all customers, orders, riders & expenses from server when Admin Mode authenticates
  useEffect(() => {
    if (adminSession.authenticated) {
      void hydrateAdminFullSnapshot();
      void hydrateSupportSessionsFromServer('admin');
    }
  }, [adminSession.authenticated, hydrateAdminFullSnapshot]);

  // Real-Time Cloud Firestore onSnapshot listener for Admin to receive new Rider applications in <300ms
  useEffect(() => {
    if (!isAdminPortal || !adminSession.authenticated || !firebaseUser) return;
    return subscribeAdminRidersRealtime(firebaseUser, (cloudRiders) => {
      const pendingList = cloudRiders.filter((r) => r.status === 'pending_approval');
      if (knownPendingRiderIdsRef.current !== null) {
        const newlyArrived = pendingList.find(
          (r) => !knownPendingRiderIdsRef.current!.has(r.id)
        );
        if (
          newlyArrived &&
          claimNotificationEventOnce(`admin-rider-${newlyArrived.id}`)
        ) {
          playIphoneNotificationSound();
          setToastMessage(
            languageRef.current === 'th'
              ? `🛵 มีคำขอสมัครไรเดอร์ใหม่: ${newlyArrived.displayName} (${newlyArrived.phone})`
              : `🛵 ມີຄຳຂໍສະໝັກໄຣເດີ້ໃໝ່: ${newlyArrived.displayName} (${newlyArrived.phone})`
          );
        }
      }
      knownPendingRiderIdsRef.current = new Set(pendingList.map((r) => r.id));
      setAdminRiders((prev) => {
        const byId = new Map<string, RiderAccountProfile>();
        prev.forEach((r) => byId.set(r.id, r));
        cloudRiders.forEach((r) => byId.set(r.id, r));
        return Array.from(byId.values()).sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        );
      });
    });
  }, [adminSession.authenticated, firebaseUser, isAdminPortal]);

  // Real-Time Server-Sent Events (SSE) Sync Across All Devices & Tabs Without Page Refresh
  useEffect(() => {
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeRealtimeEvents((evt) => {
      if (
        evt.type === 'shop_application_created' &&
        adminAuthenticatedRef.current &&
        isAdminPortal
      ) {
        const dedupKey = `admin-shop-app-${evt.applicationId || evt.storeName || Date.now()}`;
        if (claimNotificationEventOnce(dedupKey)) {
          playIphoneNotificationSound();
          const typeLabel = evt.shopType === 'game_topup' ? 'ຮ້ານເຕີມເກມ' : 'ຮ້ານຄ້າທົ່ວໄປ';
          setToastMessage(
            evt.storeName
              ? `🏪 ມີຄຳຂໍສະໝັກ${typeLabel}ໃໝ່: ${evt.storeName}`
              : `🏪 ມີຄຳຂໍສະໝັກເປີດ${typeLabel}ໃໝ່ລໍຖ້າອະນຸມັດ!`
          );
        }
      }

      if (evt.type === 'chat_updated') {
        if (adminAuthenticatedRef.current) {
          void hydrateSupportSessionsFromServer('admin');
        } else if (hasServerCustomerSessionRef.current) {
          void hydrateSupportSessionsFromServer('customer');
        }
        return;
      }

      if (evt.type === 'ads_updated') {
        void fetchPromoAdsFromServer()
          .then((freshAds) => setPromoAds(freshAds))
          .catch(() => {});
        return;
      }

      if (evt.type === 'customer_blocked' && evt.customerId) {
        const nextBlocked = evt.blocked !== false;
        setRegisteredCustomers((prev) =>
          prev.map((c) =>
            c.customerId === evt.customerId
              ? { ...c, blocked: nextBlocked }
              : c
          )
        );
        if (
          nextBlocked &&
          currentCustomerIdRef.current &&
          evt.customerId === currentCustomerIdRef.current
        ) {
          forceLogoutBlockedCustomer(BLOCKED_ACCOUNT_ERROR_LAO, evt.customerId);
          return;
        }
        if (adminAuthenticatedRef.current) {
          void hydrateAdminFullSnapshot().catch(() => {});
        }
        return;
      }

      if (evt.type === 'presence_updated') {
        if (adminAuthenticatedRef.current) {
          void hydrateAdminFullSnapshot().catch(() => {});
        }
        return;
      }

      // Debounce rapid bursts of server events cleanly
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(async () => {
        debounceTimer = null;
        if (
          evt.type === 'storefront_updated' ||
          evt.type === 'game_topups_updated'
        ) {
          const shared = await fetchPublicStorefrontSnapshot();
          if (shared) {
            applySharedStorefrontSnapshot(shared);
          }
        }
        if (adminAuthenticatedRef.current) {
          await hydrateAdminFullSnapshot().catch(() => {});
        }
        if (
          evt.type === 'orders_updated' ||
          evt.type === 'customers_updated' ||
          evt.type === 'customer_deleted' ||
          evt.type === 'customer_blocked' ||
          evt.type === 'shop_applications_updated'
        ) {
          try {
            const snap = await fetchCustomerSessionSnapshot();
            hydrateCustomerSessionSnapshot(snap, {
              isExplicitLogin: false,
              isBackgroundPoll: true,
            });
          } catch {
            // ignore transient network errors
          }
        }
      }, 180);
    });

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [
    applySharedStorefrontSnapshot,
    forceLogoutBlockedCustomer,
    hydrateAdminFullSnapshot,
    hydrateCustomerSessionSnapshot,
    isAdminPortal,
  ]);

  // Initial load of Promo Ads
  useEffect(() => {
    void fetchPromoAdsFromServer()
      .then((freshAds) => setPromoAds(freshAds))
      .catch(() => {});
  }, []);

  // Real-time Customer Online/Offline & Device Presence Heartbeat (every 30s + tab focus)
  // Strictly skips firing even on initial load when user is not logged in or lacks a verified server session/token.
  useEffect(() => {
    if (
      isRestoringSession ||
      !currentCustomerId ||
      !hasServerCustomerSessionRef.current ||
      !hasActiveCustomerServerSession()
    ) {
      return;
    }
    let stopped = false;
    let interval: number | null = null;

    const stopHeartbeat = () => {
      stopped = true;
      if (interval !== null) {
        window.clearInterval(interval);
        interval = null;
      }
      document.removeEventListener('visibilitychange', onVisible);
    };

    const ping = async () => {
      if (
        stopped ||
        !currentCustomerIdRef.current ||
        !hasServerCustomerSessionRef.current ||
        !hasActiveCustomerServerSession()
      ) {
        return;
      }
      const result = await pingCustomerPresenceOnServer();
      if (result.blocked) {
        stopHeartbeat();
        forceLogoutBlockedCustomer(result.error, currentCustomerIdRef.current);
        return;
      }
      if (result.unauthorized) {
        hasServerCustomerSessionRef.current = false;
        stopHeartbeat();
      }
    };

    const onVisible = () => {
      if (!stopped && document.visibilityState === 'visible') {
        void ping();
      }
    };

    void ping();
    interval = window.setInterval(() => {
      void ping();
    }, 30_000);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopHeartbeat();
    };
  }, [currentCustomerId, forceLogoutBlockedCustomer, isRestoringSession]);

  // If a fresh account reset just ran on this browser, also sign out any lingering server/Firebase sessions
  const isClearingResetAuthRef = useRef<boolean>(DID_RESET_ACCOUNTS_THIS_LOAD);
  useEffect(() => {
    if (!DID_RESET_ACCOUNTS_THIS_LOAD) return;
    void Promise.allSettled([
      logoutCustomerOnServer(),
      logoutAdminAccount(),
      logoutGoogle(),
    ]).finally(() => {
      isClearingResetAuthRef.current = false;
    });
  }, []);

  // Observe Firebase Auth & attach real-time Firestore cloud sync listeners (orders, profile, chats) across devices
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    let unsubChats: (() => void) | null = null;
    let hasReceivedInitialOrders = false;

    // Complete any pending mobile Google redirect sign-in smoothly
    void checkGoogleRedirectSignInResult();

    const unsubAuth = observeFirebaseAuth((user) => {
      if (isClearingResetAuthRef.current) {
        if (user) {
          void logoutGoogle().catch(() => {});
        }
        return;
      }
      firebaseAuthCheckedRef.current = true;
      setFirebaseUser(user);
      firebaseUserRef.current = user;
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }
      if (unsubChats) {
        unsubChats();
        unsubChats = null;
      }
      hasReceivedInitialOrders = false;

      if (isPhoneAuthInProgressRef.current) {
        return;
      }
      if (!user) {
        maybeFinishSessionRestore();
        // Guard against transient mobile Safari/WebView onAuthStateChanged(null) glitches:
        // Only clear an active customer session if Firebase was previously signed in, authStateReady confirms null,
        // AND no server HttpOnly customer session exists.
        if (
          hadFirebaseUserRef.current &&
          !hasServerCustomerSessionRef.current &&
          currentCustomerIdRef.current &&
          currentCustomerIdRef.current !== OWNER_ADMIN_ID
        ) {
          void waitForFirebaseAuthReady(1500).then((readyUser) => {
            if (
              !readyUser &&
              !auth.currentUser &&
              !hasServerCustomerSessionRef.current &&
              !isPhoneAuthInProgressRef.current &&
              currentCustomerIdRef.current &&
              currentCustomerIdRef.current !== OWNER_ADMIN_ID
            ) {
              hadFirebaseUserRef.current = false;
              clearInMemorySupportSessions();
              setCurrentCustomerId(null);
              setSessionExpiresAt(null);
              setVouchers([]);
            }
          });
        }
        return;
      }
      if (!isEligibleFirebaseCustomer(user)) {
        maybeFinishSessionRestore();
        return;
      }

      hadFirebaseUserRef.current = true;
      const isUserAdmin = isAppAdminUser(user);
      const phoneFromEmail = extractPhoneFromAuthEmail(user.email);
      const isGoogleOnlyAdmin = isVerifiedBootstrappedAdmin(user) && !phoneFromEmail;

      // Attach real-time Firestore Live Chat listener (Admin sees all chats, Customer sees own chats)
      unsubChats = startFirestoreChatSync({
        mode: isUserAdmin ? 'admin' : 'customer',
        uid: user.uid,
      });

      const attachCloudRealtime = () => {
        unsubCloud = subscribeCloudRealtime(user, {
          onPrivateProfile: (partialProfile) => {
            if (partialProfile.blocked) {
              forceLogoutBlockedCustomer(
                BLOCKED_ACCOUNT_ERROR_LAO,
                partialProfile.customerId || currentCustomerIdRef.current
              );
              return;
            }
            if (hasServerCustomerSessionRef.current || isGoogleOnlyAdmin) return;
            const targetId =
              partialProfile.customerId || currentCustomerIdRef.current;
            if (!targetId) return;
            isHydratingRemoteRef.current = true;
            setRegisteredCustomers((prev) =>
              prev.map((c) =>
                c.customerId === targetId
                  ? {
                      ...c,
                      ...partialProfile,
                      termsAccepted: Boolean(
                        c.termsAccepted === true ||
                          partialProfile.termsAccepted === true
                      ),
                      termsAcceptedAt:
                        partialProfile.termsAcceptedAt || c.termsAcceptedAt,
                      addresses: partialProfile.addresses ?? c.addresses,
                      bankAccounts: partialProfile.bankAccounts ?? c.bankAccounts,
                    }
                  : c
              )
            );
            if (partialProfile.termsAccepted) {
              markCustomerTermsAcceptedLocally({
                customerId: targetId,
                firebaseUid: user.uid,
                phone: partialProfile.phone,
              });
              setShowPostLoginTerms(false);
            }
            window.setTimeout(() => {
              isHydratingRemoteRef.current = false;
            }, 60);
          },
            onWorkspaceState: (ws) => {
              if (isPushingLocalSyncRef.current) {
                return;
              }
              if (hasServerCustomerSessionRef.current) {
                // Still deliver newly arrived real-time cloud notifications (e.g. Delivered / Cancelled / Refund)
                if (Array.isArray(ws.notifications) && ws.notifications.length > 0) {
                  setNotifications((prevNotifs) => {
                    const prevIds = new Set(prevNotifs.map((n) => n.id));
                    const newestIncoming = ws.notifications.find(
                      (n) => !n.read && !prevIds.has(n.id)
                    );
                    if (
                      prevNotifs.length > 0 &&
                      newestIncoming &&
                      activeViewRef.current !== 'admin' &&
                      claimNotificationEventOnce(newestIncoming.groupKey || newestIncoming.id)
                    ) {
                      if (isAppCurrentlyVisibleInForeground()) {
                        playIphoneNotificationSound();
                        setBannerNotification(newestIncoming);
                      } else {
                        const lang = languageRef.current;
                        void showLocalDeviceNotification({
                          title:
                            newestIncoming.title[lang] ||
                            newestIncoming.title.lo ||
                            newestIncoming.title.th,
                          body:
                            newestIncoming.body[lang] ||
                            newestIncoming.body.lo ||
                            newestIncoming.body.th,
                          url: '/',
                          tag: canonicalizeNotificationKey(newestIncoming.groupKey || newestIncoming.id),
                        });
                      }
                    }
                    const byId = new Map<string, AppNotification>();
                    prevNotifs.forEach((n) => byId.set(n.id, n));
                    ws.notifications.forEach((n) => byId.set(n.id, n));
                    return Array.from(byId.values())
                      .sort(
                        (a, b) =>
                          (b.updatedAt || b.createdAt || 0) -
                          (a.updatedAt || a.createdAt || 0)
                      )
                      .slice(0, 80);
                  });
                }
                return;
              }
              isHydratingRemoteRef.current = true;
              setCart(ws.cart);
              setWelcomeCouponClaimed(ws.welcomeCouponClaimed);
              setNotifications((prevNotifs) => {
                const prevIds = new Set(prevNotifs.map((n) => n.id));
                const newestIncoming = ws.notifications[0];
                if (
                  prevNotifs.length > 0 &&
                  newestIncoming &&
                  !newestIncoming.read &&
                  !prevIds.has(newestIncoming.id) &&
                  activeViewRef.current !== 'admin' &&
                  claimNotificationEventOnce(newestIncoming.groupKey || newestIncoming.id)
                ) {
                  if (isAppCurrentlyVisibleInForeground()) {
                    playIphoneNotificationSound();
                    setBannerNotification(newestIncoming);
                  } else {
                    const lang = languageRef.current;
                    void showLocalDeviceNotification({
                      title:
                        newestIncoming.title[lang] ||
                        newestIncoming.title.lo ||
                        newestIncoming.title.th,
                      body:
                        newestIncoming.body[lang] ||
                        newestIncoming.body.lo ||
                        newestIncoming.body.th,
                      url: '/',
                      tag: canonicalizeNotificationKey(newestIncoming.groupKey || newestIncoming.id),
                    });
                  }
                }
                return ws.notifications;
              });
              window.setTimeout(() => {
                isHydratingRemoteRef.current = false;
              }, 60);
            },
            onOrders: (cloudOrders) => {
              const sortedCloud = cloudOrders
                .filter(isOrderAfterPurgeCutoff)
                .sort((a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0));

              setOrders((prev) => {
                if (hasReceivedInitialOrders) {
                  const prevMap = new Map(prev.map((o) => [o.orderId, o]));
                  const isOnAdminView = activeViewRef.current === 'admin';
                  // Notify customer instantly if Admin/Shop updated payment or delivery status on another device
                  const isCustomerSurface =
                    !isOnAdminView && !isAdminPortal && !isShopPortal && !isRiderPortal;
                  for (const nextOrder of sortedCloud) {
                    const oldOrder = prevMap.get(nextOrder.orderId);
                    if (
                      oldOrder &&
                      isCustomerSurface &&
                      oldOrder.paymentStatus === 'ລໍຖ້າຊຳລະ' &&
                      nextOrder.paymentStatus === 'ຈ່າຍແລ້ວ'
                    ) {
                      const dedupTag = `order-${nextOrder.orderId}-approved`;
                      if (claimNotificationEventOnce(dedupTag)) {
                        const title =
                          languageRef.current === 'th'
                            ? `อนุมัติชำระเงินสำเร็จ #${nextOrder.orderId}`
                            : `ອະນຸມັດການຊຳລະເງິນແລ້ວ #${nextOrder.orderId}`;
                        const body =
                          languageRef.current === 'th'
                            ? `ออเดอร์ #${nextOrder.orderId} ได้รับการอนุมัติการชำระเงินแล้ว!`
                            : `ອໍເດີ້ #${nextOrder.orderId} ໄດ້ຮັບການອະນຸມັດການຊຳລະເງິນແລ້ວ!`;
                        if (isAppCurrentlyVisibleInForeground()) {
                          playIphoneNotificationSound();
                          setToastMessage(body);
                        } else {
                          void showLocalDeviceNotification({
                            title,
                            body,
                            url: '/',
                            tag: canonicalizeNotificationKey(dedupTag),
                          });
                        }
                      }
                      break;
                    }
                    if (
                      oldOrder &&
                      isCustomerSurface &&
                      oldOrder.paymentApprovalState !== 'rejected' &&
                      nextOrder.paymentApprovalState === 'rejected'
                    ) {
                      const dedupTag = `order-${nextOrder.orderId}-rejected`;
                      if (claimNotificationEventOnce(dedupTag)) {
                        const title =
                          languageRef.current === 'th'
                            ? `ตรวจสอบการชำระเงินใหม่ #${nextOrder.orderId}`
                            : `ກວດສອບການຊຳລະເງິນໃໝ່ #${nextOrder.orderId}`;
                        const body =
                          languageRef.current === 'th'
                            ? `ออเดอร์ #${nextOrder.orderId} ต้องตรวจสอบการชำระเงินใหม่`
                            : `ອໍເດີ້ #${nextOrder.orderId} ຕ້ອງກວດສອບການຊຳລະເງິນໃໝ່`;
                        if (isAppCurrentlyVisibleInForeground()) {
                          playIphoneNotificationSound();
                          setToastMessage(body);
                        } else {
                          void showLocalDeviceNotification({
                            title,
                            body,
                            url: '/',
                            tag: canonicalizeNotificationKey(dedupTag),
                          });
                        }
                      }
                      break;
                    }
                    if (
                      oldOrder &&
                      isCustomerSurface &&
                      (oldOrder.fulfillmentStage !== nextOrder.fulfillmentStage ||
                        oldOrder.trackingStatus !== nextOrder.trackingStatus ||
                        oldOrder.paymentStatus !== nextOrder.paymentStatus)
                    ) {
                      const stageKey = nextOrder.fulfillmentStage || 'paid';
                      // Notify Customer ONLY on Admin-confirmed payment, shipping, delivered, or cancelled (skip intermediate packing)
                      if (
                        stageKey === 'paid' ||
                        stageKey === 'shipping' ||
                        stageKey === 'delivered' ||
                        stageKey === 'cancelled'
                      ) {
                        const dedupTag = `order-stage-${nextOrder.orderId}-${stageKey}`;
                        if (claimNotificationEventOnce(dedupTag)) {
                          const stageNameTh: Record<string, string> = {
                            paid: 'ชำระเงินสำเร็จ',
                            shipping: 'อยู่ระหว่างการจัดส่ง',
                            delivered: 'จัดส่งสำเร็จแล้ว',
                            cancelled: 'ยกเลิกคำสั่งซื้อแล้ว',
                          };
                          const stageNameLo: Record<string, string> = {
                            paid: 'ຊຳລະເງິນສຳເລັດ',
                            shipping: 'ຢູ່ລະຫວ່າງການຈັດສົ່ງ',
                            delivered: 'ຈັດສົ່ງສຳເລັດແລ້ວ',
                            cancelled: 'ຍົກເລີກຄຳສັ່ງຊື້ແລ້ວ',
                          };
                          const refundNote =
                            stageKey === 'cancelled' &&
                            nextOrder.cancelRefundedToCredit &&
                            (nextOrder.cancelRefundAmount || 0) > 0
                              ? languageRef.current === 'th'
                                ? ` · คืนเงิน ₭${(nextOrder.cancelRefundAmount || 0).toLocaleString('en-US')} เข้ายอดสะสมแล้ว`
                                : ` · ຄືນເງິນ ₭${(nextOrder.cancelRefundAmount || 0).toLocaleString('en-US')} ເຂົ້າຍອດສະສົມແລ້ວ`
                              : '';
                          const title =
                            languageRef.current === 'th'
                              ? `อัปเดตสถานะออเดอร์ #${nextOrder.orderId}`
                              : `ອັບເດດສະຖານະອໍເດີ້ #${nextOrder.orderId}`;
                          const body =
                            languageRef.current === 'th'
                              ? `${stageNameTh[stageKey] || nextOrder.trackingStatus}${refundNote}`
                              : `${stageNameLo[stageKey] || nextOrder.trackingStatus}${refundNote}`;
                          if (isAppCurrentlyVisibleInForeground()) {
                            playIphoneNotificationSound();
                            setToastMessage(`${title}: ${body}`);
                          } else {
                            void showLocalDeviceNotification({
                              title,
                              body,
                              url: '/',
                              tag: canonicalizeNotificationKey(dedupTag),
                            });
                          }
                        }
                      }
                      break;
                    }
                    // Admin real-time alert: ONLY when customer opens a NEW QR Code waiting for payment (single-fire dedup)
                    if (
                      isUserAdmin &&
                      (isAdminPortal || isOnAdminView) &&
                      !oldOrder &&
                      nextOrder.paymentStatus === 'ລໍຖ້າຊຳລະ' &&
                      nextOrder.paymentApprovalState !== 'rejected'
                    ) {
                      const adminQrTag = `admin-qr-${nextOrder.orderId}`;
                      if (claimNotificationEventOnce(adminQrTag)) {
                        const title =
                          languageRef.current === 'th'
                            ? `💳 ลูกค้าเปิด QR รอชำระเงิน #${nextOrder.orderId} · ₭${(nextOrder.total || 0).toLocaleString('en-US')}`
                            : `💳 ລູກຄ້າເປີດ QR ລໍຖ້າຊຳລະ #${nextOrder.orderId} · ₭${(nextOrder.total || 0).toLocaleString('en-US')}`;
                        const body = nextOrder.itemsSummary || nextOrder.customerName;
                        if (isAppCurrentlyVisibleInForeground()) {
                          playIphoneNotificationSound();
                          setToastMessage(title);
                        } else {
                          void showLocalDeviceNotification({
                            title,
                            body,
                            url: '/admin',
                            tag: adminQrTag,
                          });
                        }
                      }
                      break;
                    }
                  }
                }
                hasReceivedInitialOrders = true;

                if (!hasServerCustomerSessionRef.current) {
                  return sortedCloud;
                }
                const byId = new Map<string, OrderRecord>();
                prev.filter(isOrderAfterPurgeCutoff).forEach((o) => byId.set(o.orderId, o));
                sortedCloud.forEach((o) => byId.set(o.orderId, o));
                return Array.from(byId.values()).sort(
                  (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
                );
              });
            },
            onAllCustomers: (cloudCustomers) => {
              if (!isUserAdmin) return;
              setRegisteredCustomers((prev) => {
                if (prev.length > 0 && (isAdminPortal || activeViewRef.current === 'admin')) {
                  const prevMap = new Map(prev.map((c) => [c.customerId, c]));
                  const newPendingKyc = cloudCustomers.find((c) => {
                    const old = prevMap.get(c.customerId);
                    return (
                      c.kyc?.status === 'pending' &&
                      old?.kyc?.status !== 'pending'
                    );
                  });
                  if (newPendingKyc && claimNotificationEventOnce(`admin-kyc-${newPendingKyc.customerId}`)) {
                    playIphoneNotificationSound();
                    setToastMessage(
                      languageRef.current === 'th'
                        ? `🪪 มีคำขอยืนยันตัวตน (KYC) ใหม่จาก ${newPendingKyc.kyc?.fullName || newPendingKyc.fullName}`
                        : `🪪 ມີຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ໃໝ່ຈາກ ${newPendingKyc.kyc?.fullName || newPendingKyc.fullName}`
                    );
                  }
                }

                const byId = new Map<string, CustomerProfile>();
                cloudCustomers.forEach((raw) => {
                  if (isGhostBootstrappedGoogleCustomer(raw)) return;
                  const isOwner = isPrimaryOwnerCustomer(raw);
                  const c = isOwner
                    ? { ...raw, customerId: PRIMARY_ADMIN_MEMBER_ID, blocked: false }
                    : raw;
                  if (!isOwner && deletedCustomerIdsRef.current.has(c.customerId)) return;
                  byId.set(c.customerId, c);
                });
                // Keep richer local details for currently active profile
                prev.forEach((raw) => {
                  if (isGhostBootstrappedGoogleCustomer(raw)) return;
                  const isOwner = isPrimaryOwnerCustomer(raw);
                  const c = isOwner
                    ? { ...raw, customerId: PRIMARY_ADMIN_MEMBER_ID, blocked: false }
                    : raw;
                  if (!isOwner && deletedCustomerIdsRef.current.has(c.customerId)) return;
                  const existing = byId.get(c.customerId);
                  if (!existing) {
                    byId.set(c.customerId, c);
                  } else if (c.customerId === currentCustomerIdRef.current) {
                    byId.set(c.customerId, { ...existing, ...c });
                  }
                });
                return Array.from(byId.values());
              });
            },
            onStores: (cloudStores) => {
              const merged = applyRemoteStores(cloudStores);
              setStores(merged);
              if (isUserAdmin && cloudStores.length > 0) {
                const digest = `s:${cloudStores.map((s) => `${s.id}:${s.name}`).sort().join('|')}`;
                if (lastCloudBridgeDigestRef.current.stores !== digest) {
                  lastCloudBridgeDigestRef.current.stores = digest;
                  void getFirebaseCustomerIdToken(user).then((idToken) => {
                    if (!idToken) return;
                    void fetch('/api/cloud/bridge-storefront', {
                      method: 'POST',
                      credentials: 'include',
                      headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                      },
                      body: JSON.stringify({ idToken, stores: merged }),
                    }).catch(() => {});
                  });
                }
              }
            },
            onProducts: (cloudProducts) => {
              if (cloudProducts.length > 0) {
                const mergedProducts = mergeCatalogWithDefaults(cloudProducts);
                setProducts(mergedProducts);
                if (isUserAdmin) {
                  const digest = `p:${mergedProducts.map((p) => `${p.id}:${p.storeId || ''}:${p.price}`).sort().join('|')}`;
                  if (lastCloudBridgeDigestRef.current.products !== digest) {
                    lastCloudBridgeDigestRef.current.products = digest;
                    void getFirebaseCustomerIdToken(user).then((idToken) => {
                      if (!idToken) return;
                      void fetch('/api/cloud/bridge-storefront', {
                        method: 'POST',
                        credentials: 'include',
                        headers: {
                          'Content-Type': 'application/json',
                          'X-Requested-With': 'XMLHttpRequest',
                        },
                        body: JSON.stringify({ idToken, products: mergedProducts }),
                      }).catch(() => {});
                    });
                  }
                }
              }
            },
            onBankSettings: (cloudBank) => {
              setBankSettings(normalizeBankSettings(cloudBank));
            },
            onVouchers: (cloudVouchers) => {
              setVouchers(cloudVouchers);
            },
          });
      };

      // Google-only Admin (phonethipkhommavong@gmail.com) on Admin Portal must NEVER create a
      // dummy 0200000000 customer account (CUS-9463293) in Customers directory or Firestore.
      if (isGoogleOnlyAdmin && isAdminPortal) {
        setIsRestoringSession(false);
        void deleteCustomerFromCloud(user.uid, 'CUS-9463293');
        void adminDeleteCustomerOnServer('CUS-9463293').catch(() => {});
        attachCloudRealtime();
        return;
      }

      const existingLocal = registeredCustomersRef.current.find(
        (c) => c.customerId === currentCustomerIdRef.current
      );
      const fallbackProfile: CustomerProfile = existingLocal || {
        customerId: isUserAdmin
          ? PRIMARY_ADMIN_MEMBER_ID
          : generateRandomNumericMemberId(),
        fullName: isUserAdmin
          ? user.displayName || 'Admin'
          : user.displayName || user.email?.split('@')[0] || 'Mini Shop Member',
        phone: phoneFromEmail || '0200000000',
        password: '',
        avatarUrl: user.photoURL || undefined,
        otpVerified: true,
        // Leave undefined on the temporary optimistic fallback so returning users never flash the Terms popup before Firestore responds
        termsAccepted: undefined,
        registeredAt: new Date().toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
      };
      const fallbackWorkspace = {
        cart: cartRef.current,
        welcomeCouponClaimed: welcomeCouponClaimedRef.current,
        language: languageRef.current,
        notifications: notificationsRef.current,
      };

      // Immediately hydrate fallbackProfile on mobile so slow 4G / Firestore latency NEVER bounces the user to Login!
      if (!currentCustomerIdRef.current) {
        isHydratingRemoteRef.current = true;
        setRegisteredCustomers((prev) => {
          const exists = prev.some((c) => c.customerId === fallbackProfile.customerId);
          return exists ? prev : [fallbackProfile, ...prev];
        });
        setCurrentCustomerId(fallbackProfile.customerId);
        setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
        setIsRestoringSession(false);
        window.setTimeout(() => {
          isHydratingRemoteRef.current = false;
        }, 60);
      } else {
        setIsRestoringSession(false);
      }

      void ensureAndLoadUserCloudAccount(
        user,
        { ...fallbackProfile, termsAccepted: false },
        fallbackWorkspace
      )
        .then(({ profile, workspace }) => {
          if (profile.blocked) {
            forceLogoutBlockedCustomer(
              BLOCKED_ACCOUNT_ERROR_LAO,
              profile.customerId
            );
            return;
          }

          const acceptedAlready =
            profile.termsAccepted === true ||
            isCustomerTermsAcceptedLocally({ ...profile, firebaseUid: user.uid });
          const resolvedProfile: CustomerProfile = acceptedAlready
            ? {
                ...profile,
                firebaseUid: user.uid,
                termsAccepted: true,
                termsAcceptedAt:
                  profile.termsAcceptedAt || new Date().toISOString(),
              }
            : { ...profile, firebaseUid: user.uid };

          // Bind verified Firebase user to server HttpOnly cookie backup for mobile browsers
          void establishServerCustomerBridge(user, resolvedProfile);

          isHydratingRemoteRef.current = true;
          setRegisteredCustomers((prev) => {
            const exists = prev.some(
              (c) => c.customerId === resolvedProfile.customerId
            );
            const cleaned = prev.filter(
              (c) =>
                c.customerId === resolvedProfile.customerId ||
                c.customerId !== fallbackProfile.customerId ||
                resolvedProfile.customerId === fallbackProfile.customerId
            );
            return exists
              ? cleaned.map((c) =>
                  c.customerId === resolvedProfile.customerId
                    ? {
                        ...c,
                        ...resolvedProfile,
                        termsAccepted: Boolean(
                          c.termsAccepted === true ||
                            resolvedProfile.termsAccepted === true
                        ),
                      }
                    : c
                )
              : [resolvedProfile, ...cleaned];
          });
          setCurrentCustomerId(resolvedProfile.customerId);
          setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
          setIsRestoringSession(false);
          if (acceptedAlready) {
            markCustomerTermsAcceptedLocally(resolvedProfile);
            setShowPostLoginTerms(false);
            if (profile.termsAccepted !== true) {
              syncProfileMutation(resolvedProfile);
            }
          }
          if (!isPushingLocalSyncRef.current) {
            setCart(workspace.cart);
            setWelcomeCouponClaimed(workspace.welcomeCouponClaimed);
            setLanguage(
              workspace.language === 'lo' ||
                workspace.language === 'th' ||
                workspace.language === 'en' ||
                workspace.language === 'zh'
                ? workspace.language
                : 'lo'
            );
            setNotifications(workspace.notifications);
          }
          window.setTimeout(() => {
            isHydratingRemoteRef.current = false;
          }, 60);

          if (isUserAdmin) {
            try {
              if (localStorage.getItem('minishop_orders_cutoff_purged_v1') !== 'done') {
                void deleteTestOrdersBeforeCutoffFromCloud()
                  .then(() => {
                    try {
                      localStorage.setItem('minishop_orders_cutoff_purged_v1', 'done');
                    } catch {
                      // ignore storage error
                    }
                  })
                  .catch(() => {});
              }
            } catch {
              // ignore storage error
            }
          }

          attachCloudRealtime();
        })
        .catch(() => {
          // Firestore errors are logged by handleFirestoreError
        });
    });

    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
      if (unsubChats) unsubChats();
    };
  }, []);

  // Debounced cross-device sync for customer workspace state (cart, coupon, language, notifications)
  useEffect(() => {
    if (
      !currentCustomerId ||
      isHydratingRemoteRef.current ||
      !hasHydratedSessionRef.current
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isHydratingRemoteRef.current) return;
      const accountState = {
        cart,
        welcomeCouponClaimed,
        language,
        notifications: notifications.slice(0, 50),
      };
      isPushingLocalSyncRef.current = true;
      const tasks: Array<Promise<unknown>> = [];
      if (hasServerCustomerSessionRef.current) {
        tasks.push(syncCustomerAccountToServer({ accountState }));
      }
      const fbUser = firebaseUserRef.current;
      if (isEligibleFirebaseCustomer(fbUser) && fbUser) {
        tasks.push(
          saveUserWorkspaceToCloud(fbUser.uid, currentCustomerId, accountState).catch(
            () => {}
          )
        );
      }
      Promise.all(tasks).finally(() => {
        window.setTimeout(() => {
          isPushingLocalSyncRef.current = false;
        }, 120);
      });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [cart, welcomeCouponClaimed, language, notifications, currentCustomerId]);

  // Unlock browser Web Audio on first user interaction so iPhone notification chime plays cleanly
  useEffect(() => {
    const unlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  // Item 5: In-place soft Refresh for the current page ONLY — never redirects to home and never logs out
  const handleSoftRefreshCurrentPage = useCallback(async () => {
    if (isRefreshingPage) return;
    setIsRefreshingPage(true);
    const isCustomerPortalMode = !isAdminPortal && !isShopPortal && !isRiderPortal;
    triggerPagePreloader(isCustomerPortalMode ? 3600 : 2250);
    const startedAt = Date.now();
    try {
      const tasks: Array<Promise<unknown>> = [
        fetchPublicStorefrontSnapshot()
          .then((shared) => {
            if (shared) applySharedStorefrontSnapshot(shared);
          })
          .catch(() => {}),
        fetchPromoAdsFromServer()
          .then((freshAds) => setPromoAds(freshAds))
          .catch(() => {}),
      ];

      if (currentCustomerIdRef.current || hasServerCustomerSessionRef.current) {
        tasks.push(
          fetchCustomerSessionSnapshot()
            .then((snap) => {
              if (snap.authenticated) {
                hydrateCustomerSessionSnapshot(snap, {
                  isExplicitLogin: false,
                  isBackgroundPoll: true,
                });
              }
            })
            .catch(() => {})
        );
        tasks.push(hydrateSupportSessionsFromServer('customer').catch(() => {}));
      }

      if (adminAuthenticatedRef.current) {
        tasks.push(hydrateAdminFullSnapshot().catch(() => {}));
        tasks.push(hydrateSupportSessionsFromServer('admin').catch(() => {}));
      }

      await Promise.all(tasks);
      showToast('ໂຫຼດຂໍ້ມູນໜ້າປັດຈຸບັນໃໝ່ສຳເລັດແລ້ວ');
    } finally {
      const elapsed = Date.now() - startedAt;
      const waitMore = Math.max(0, 450 - elapsed);
      window.setTimeout(() => {
        setIsRefreshingPage(false);
      }, waitMore);
    }
  }, [
    isRefreshingPage,
    isAdminPortal,
    isShopPortal,
    isRiderPortal,
    triggerPagePreloader,
    applySharedStorefrontSnapshot,
    hydrateCustomerSessionSnapshot,
    hydrateAdminFullSnapshot,
    showToast,
  ]);

  // Item 2: Copy / share dedicated store profile URL (/store/:storeId) in Lao
  const handleShareStoreLink = useCallback(
    (store: StoreProfile) => {
      const shareUrl = `${window.location.origin}/store/${encodeURIComponent(store.id)}`;
      const copyFallback = () => {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {
          // ignore clipboard failure
        }
        document.body.removeChild(ta);
      };

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        navigator
          .share({
            title: `${store.name} — Mini Shop`,
            text: `ເຂົ້າຊົມສິນຄ້າຮ້ານ ${store.name} ໄດ້ທີ່ Mini Shop`,
            url: shareUrl,
          })
          .catch(() => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(shareUrl).catch(copyFallback);
            } else {
              copyFallback();
            }
          });
      } else if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        navigator.clipboard.writeText
      ) {
        navigator.clipboard.writeText(shareUrl).catch(copyFallback);
      } else {
        copyFallback();
      }
      showToast(`ຄັດລອກລິ້ງແຊຣ໌ຮ້ານ "${store.name}" ແລ້ວ!`);
    },
    [showToast]
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!bannerNotification) return;
    const timer = window.setTimeout(() => setBannerNotification(null), 4200);
    return () => window.clearTimeout(timer);
  }, [bannerNotification]);

  // Push or group notification by groupKey, increment repeat count, and play iPhone sound
  const pushNotification = useCallback(
    (params: {
      groupKey: string;
      type: AppNotificationType;
      title: Record<AppLanguage, string>;
      body: Record<AppLanguage, string>;
      target: AppNotificationTarget;
      silent?: boolean;
    }) => {
      const now = Date.now();
      const timeLabel = formatNowTimeLabel();

      const currentList = notificationsRef.current;
      const existingMatch = currentList.find(
        (n) => n.groupKey === params.groupKey
      );
      const nextCount = existingMatch ? existingMatch.count + 1 : 1;
      const nextUnreadCount = existingMatch
        ? existingMatch.read
          ? 1
          : existingMatch.unreadCount + 1
        : 1;
      const nextId =
        existingMatch?.id ||
        `notif-${now}-${Math.random().toString(36).slice(2, 6)}`;

      const nextEntry: AppNotification = {
        id: nextId,
        groupKey: params.groupKey,
        type: params.type,
        title: params.title,
        body: params.body,
        count: nextCount,
        unreadCount: nextUnreadCount,
        createdAt: existingMatch?.createdAt || now,
        updatedAt: now,
        timeLabel,
        read: false,
        target: params.target,
        history: [
          { body: params.body, timeLabel, timestamp: now },
          ...(existingMatch?.history ||
            (existingMatch
              ? [
                  {
                    body: existingMatch.body,
                    timeLabel: existingMatch.timeLabel,
                    timestamp: existingMatch.updatedAt,
                  },
                ]
              : [])),
        ].slice(0, 20),
      };

      setNotifications((prev) => {
        const rest = prev.filter((n) => n.groupKey !== params.groupKey);
        const updated = [nextEntry, ...rest].slice(0, 80);
        notificationsRef.current = updated;
        return updated;
      });

      if (!params.silent && claimNotificationEventOnce(params.groupKey)) {
        if (isAppCurrentlyVisibleInForeground()) {
          playIphoneNotificationSound();
          if (activeViewRef.current !== 'notifications') {
            setBannerNotification(nextEntry);
          }
        } else {
          const portalUrl = isAdminPortal
            ? '/admin'
            : isShopPortal
            ? '/shop'
            : isRiderPortal
            ? '/rider'
            : '/';
          void showLocalDeviceNotification({
            title:
              params.title[languageRef.current] ||
              params.title.lo ||
              params.title.th ||
              params.title.en,
            body:
              params.body[languageRef.current] ||
              params.body.lo ||
              params.body.th ||
              params.body.en,
            url: portalUrl,
            tag: canonicalizeNotificationKey(params.groupKey),
          });
        }
      }
    },
    [isAdminPortal, isRiderPortal, isShopPortal]
  );

  // Listen for receiving bank & expense updates across tabs (Orders sync exclusively via Firestore onSnapshot)
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.BANK_SETTINGS && e.newValue) {
        try {
          const remoteBank = JSON.parse(
            e.newValue
          ) as Partial<BankAccountSettings>;
          setBankSettings(normalizeBankSettings(remoteBank));
        } catch {
          // ignore parse error
        }
      }
      if (e.key === STORAGE_KEYS.ADMIN_EXPENSES && e.newValue) {
        try {
          const remoteExpenses = JSON.parse(e.newValue) as AdminExpenseRecord[];
          if (Array.isArray(remoteExpenses)) {
            setAdminExpenses(remoteExpenses);
          }
        } catch {
          // ignore parse error
        }
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('minishop_live_sync');
        channel.onmessage = (event: MessageEvent) => {
          const msg = event.data as {
            type?: string;
            orders?: OrderRecord[];
            bankSettings?: Partial<BankAccountSettings>;
            adminExpenses?: AdminExpenseRecord[];
            customerId?: string;
            fullName?: string;
            kyc?: CustomerKycData;
            bankAccounts?: SavedBankAccount[];
            notification?: AppNotification;
            vouchers?: DiscountVoucher[];
            gameTopUps?: GameTopUpItem[];
            blocked?: boolean;
            shopApplications?: ShopApplicationRecord[];
            stores?: StoreProfile[];
          };
          if (msg?.type === 'orders_updated' && Array.isArray(msg.orders)) {
            setOrders(msg.orders.filter(isOrderAfterPurgeCutoff));
          } else if (msg?.type === 'bank_updated' && msg.bankSettings) {
            setBankSettings(normalizeBankSettings(msg.bankSettings));
          } else if (
            msg?.type === 'expenses_updated' &&
            Array.isArray(msg.adminExpenses)
          ) {
            setAdminExpenses(msg.adminExpenses);
          } else if (
            msg?.type === 'customer_kyc_updated' &&
            msg.customerId &&
            msg.kyc
          ) {
            setRegisteredCustomers((prev) =>
              prev.map((c) =>
                c.customerId === msg.customerId
                  ? {
                      ...c,
                      fullName: msg.fullName || c.fullName,
                      kyc: msg.kyc,
                      bankAccounts: msg.bankAccounts || c.bankAccounts,
                    }
                  : c
              )
            );
            if (
              msg.notification &&
              currentCustomerIdRef.current === msg.customerId
            ) {
              setNotifications((prev) => [
                msg.notification!,
                ...prev.filter((n) => n.id !== msg.notification!.id),
              ]);
            }
          } else if (
            msg?.type === 'vouchers_updated' &&
            Array.isArray(msg.vouchers)
          ) {
            setVouchers(msg.vouchers);
          } else if (
            msg?.type === 'game_topups_updated' &&
            Array.isArray(msg.gameTopUps)
          ) {
            setGameTopUps(normalizeGameTopUpList(msg.gameTopUps));
          } else if (msg?.type === 'shop_applications_updated') {
            if (Array.isArray(msg.shopApplications)) {
              setShopApplications(msg.shopApplications);
            }
            if (Array.isArray(msg.stores) && msg.stores.length > 0) {
              const merged = applyRemoteStores(msg.stores);
              setStores(merged);
            }
          } else if (msg?.type === 'customer_blocked' && msg.customerId) {
            setRegisteredCustomers((prev) =>
              prev.map((c) =>
                c.customerId === msg.customerId
                  ? { ...c, blocked: Boolean(msg.blocked) }
                  : c
              )
            );
            if (msg.blocked && currentCustomerIdRef.current === msg.customerId) {
              forceLogoutBlockedCustomerRef.current(
                BLOCKED_ACCOUNT_ERROR_LAO,
                msg.customerId
              );
            }
          }
        };
      }
    } catch {
      channel = null;
    }

    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      channel?.close();
    };
  }, []);

  // 1) GLOBAL 5-MINUTE UNPAID ORDER AUTO-DISAPPEAR WATCHER
  // Any unpaid order without payment slip automatically vanishes once 5 minutes pass
  useEffect(() => {
    const checkExpiredUnpaidOrders = () => {
      const now = Date.now();
      const expiredOrders = orders.filter((order) => {
        if (
          order.paymentStatus === 'ຈ່າຍແລ້ວ' ||
          order.paymentStatus === 'ຍົກເລີກແລ້ວ' ||
          order.fulfillmentStage === 'cancelled' ||
          order.fulfillmentStage === 'delivered'
        ) {
          return false;
        }
        if (order.paymentSlipUrl) return false;
        if (order.paymentApprovalState === 'rejected') return false;
        const expiresAt =
          order.paymentExpiresAt ||
          (order.orderTimestamp
            ? order.orderTimestamp + UNPAID_EXPIRE_MS
            : now + UNPAID_EXPIRE_MS);
        return now >= expiresAt;
      });

      if (expiredOrders.length === 0) return;

      const expiredIdSet = new Set(expiredOrders.map((o) => o.orderId));
      setOrders((prev) => prev.filter((o) => !expiredIdSet.has(o.orderId)));
      setPendingPaymentOrderId((prevId) =>
        prevId && expiredIdSet.has(prevId) ? null : prevId
      );

      expiredOrders.forEach((exp) => {
        if (hasServerCustomerSessionRef.current) {
          void deleteUnpaidOrderOnServer(exp.orderId);
        }
        if (isEligibleFirebaseCustomer(firebaseUserRef.current)) {
          deleteOrderFromCloud(exp.orderId).catch(() => {});
        }
        pushNotification({
          groupKey: 'order-cancelled-auto-expired',
          type: 'order_cancelled',
          title: {
            th: 'ออเดอร์ถูกยกเลิกอัตโนมัติ (เกิน 5 นาที)',
            lo: 'ອໍເດີ້ຖືກຍົກເລີກອັດຕະໂນມັດ (ເກີນ 5 ນາທີ)',
            en: 'Order Auto-Cancelled (5-Min Timeout)',
            zh: '订单已自动取消（超过5分钟未付款）',
          },
          body: {
            th: `ออเดอร์ #${exp.orderId} ไม่มีการชำระเงินภายใน 5 นาที จึงถูกลบออกอัตโนมัติ`,
            lo: `ອໍເດີ້ #${exp.orderId} ບໍ່ມີການຊຳລະເງິນພາຍໃນ 5 ນາທີ ຈຶ່ງຖືກລຶບອອກອັດຕະໂນມັດ`,
            en: `Order #${exp.orderId} was unpaid after 5 minutes and automatically removed.`,
            zh: `订单 #${exp.orderId} 超过5分钟未支付，系统已自动移除。`,
          },
          target: { kind: 'cart_tab', tab: 'cart' },
        });
      });
    };

    checkExpiredUnpaidOrders();
    const timer = window.setInterval(checkExpiredUnpaidOrders, 1000);
    return () => window.clearInterval(timer);
  }, [orders, pushNotification]);

  // 2) AUTOMATIC ORDER STATUS, ADMIN APPROVAL & PAYMENT REJECTION NOTIFICATION WATCHER
  useEffect(() => {
    const nextMap: Record<
      string,
      {
        stage: OrderFulfillmentStage;
        hasSlip: boolean;
        approvalState: 'waiting' | 'approved' | 'rejected';
      }
    > = {};
    orders.forEach((order) => {
      nextMap[order.orderId] = {
        stage: resolveOrderStage(order),
        hasSlip: Boolean(order.paymentSlipUrl),
        approvalState:
          order.paymentStatus === 'ຈ່າຍແລ້ວ'
            ? 'approved'
            : order.paymentApprovalState || 'waiting',
      };
    });

    if (!orderWatcherInitRef.current) {
      prevOrderMetaRef.current = nextMap;
      orderWatcherInitRef.current = true;
      return;
    }

    // Never fire Customer-facing order notifications on Admin / Shop / Rider portals
    if (isAdminPortal || isShopPortal || isRiderPortal) {
      prevOrderMetaRef.current = nextMap;
      return;
    }

    orders.forEach((order) => {
      const prev = prevOrderMetaRef.current[order.orderId];
      const curr = nextMap[order.orderId];

      // Customer opening QR Code (new pending_payment order) MUST NOT show any popup or notification on Customer screen
      if (!prev) {
        return;
      }

      // Admin clicked Reject -> immediately notify customer "Payment Not Received Yet"
      if (
        prev.approvalState !== 'rejected' &&
        curr.approvalState === 'rejected' &&
        curr.stage === 'pending_payment'
      ) {
        pushNotification({
          groupKey: `order-payment-rejected-${order.orderId}`,
          type: 'order_cancelled',
          title: {
            th: `ยังไม่ได้รับยอดเงิน #${order.orderId}`,
            lo: `ຍັງບໍ່ໄດ້ຮັບຍອດເງິນ #${order.orderId}`,
            en: `Payment Not Received #${order.orderId}`,
            zh: `尚未收到款项 #${order.orderId}`,
          },
          body: {
            th: `แอดมินตรวจสอบแล้วพบว่ายังไม่ได้รับยอดโอน ₭${order.total.toLocaleString('en-US')} กรุณาตรวจสอบการโอนหรือแนบสลิปยืนยัน`,
            lo: `ແອັດມິນກວດສອບແລ້ວພົບວ່າຍັງບໍ່ໄດ້ຮັບຍອດໂອນ ₭${order.total.toLocaleString('en-US')} ກະລຸນາກວດສອບການໂອນ ຫຼື ແນບສະລິບຢືນຢັນ`,
            en: `Admin has not received your transfer of ₭${order.total.toLocaleString('en-US')} yet. Please check or attach your payment slip.`,
            zh: `管理员核对暂未收到 ₭${order.total.toLocaleString('en-US')} 转账，请重新确认或上传凭证。`,
          },
          target: { kind: 'cart_tab', tab: 'payment', orderId: order.orderId },
        });
      }

      if (prev.stage !== curr.stage) {
        if (curr.stage === 'paid') {
          pushNotification({
            groupKey: `order-paid-${order.orderId}`,
            type: 'payment_success',
            title: {
              th: `อนุมัติแล้ว · ได้รับยอดเงิน #${order.orderId}`,
              lo: `ອະນຸມັດແລ້ວ · ໄດ້ຮັບຍອດເງິນ #${order.orderId}`,
              en: `Approved · Payment Received #${order.orderId}`,
              zh: `已批准 · 收款成功 #${order.orderId}`,
            },
            body: {
              th: `ได้รับยอดชำระเงินเรียบร้อยแล้ว แตะเพื่อดูใบเสร็จและสถานะสินค้า`,
              lo: `ໄດ້ຮັບຍອດຊຳລະເງິນຮຽບຮ້ອຍແລ້ວ ແຕະເພື່ອເບິ່ງໃບບິນ ແລະ ສະຖານະສິນຄ້າ`,
              en: `Your payment is approved and received. Tap to view receipt and order status.`,
              zh: `您的付款已批准确认，点击查看电子收据与订单状态。`,
            },
            target: {
              kind: 'cart_tab',
              tab: 'payment',
              orderId: order.orderId,
              openReceipt: true,
            },
          });
        } else if (curr.stage === 'shipping') {
          pushNotification({
            groupKey: `order-shipping-${order.orderId}`,
            type: 'order_status',
            title: {
              th: `สินค้าอยู่ในการจัดส่ง #${order.orderId}`,
              lo: `ສິນຄ້າຢູ່ໃນການຈັດສົ່ງ #${order.orderId}`,
              en: `Out for Delivery #${order.orderId}`,
              zh: `商品配送中 #${order.orderId}`,
            },
            body: {
              th: `พัสดุถูกส่งมอบให้ขนส่ง (${order.shippingBranch}) แล้ว แตะเพื่อติดตามการจัดส่ง`,
              lo: `ພັດສະດຸຖືກສົ່ງມອບໃຫ້ຂົນສົ່ງ (${order.shippingBranch}) ແລ້ວ ແຕະເພື່ອຕິດຕາມ`,
              en: `Shipped via ${order.shippingBranch}. Tap to view delivery status.`,
              zh: `已交由物流（${order.shippingBranch}）派送，点击查看物流状态。`,
            },
            target: {
              kind: 'cart_tab',
              tab: 'shipping',
              orderId: order.orderId,
            },
          });
        } else if (curr.stage === 'delivered') {
          pushNotification({
            groupKey: `order-delivered-${order.orderId}`,
            type: 'order_status',
            title: {
              th: `จัดส่งสำเร็จแล้ว #${order.orderId}`,
              lo: `ຈັດສົ່ງສຳເລັດແລ້ວ #${order.orderId}`,
              en: `Delivered #${order.orderId}`,
              zh: `订单已送达 #${order.orderId}`,
            },
            body: {
              th: `ยืนยันรับสินค้าเรียบร้อยแล้ว แตะเพื่อดูประวัติการสั่งซื้อและเขียนรีวิว`,
              lo: `ຢືນຢັນຮັບສິນຄ້າຮຽບຮ້ອຍແລ້ວ ແຕະເພື່ອເບິ່ງປະຫວັດ ແລະ ຂຽນຣີວິວ`,
              en: `Delivery completed. Tap to view order history and leave a review.`,
              zh: `订单已确认收货，点击查看历史订单并发表评价。`,
            },
            target: { kind: 'cart_tab', tab: 'history', orderId: order.orderId },
          });
        } else if (curr.stage === 'cancelled') {
          pushNotification({
            groupKey: `order-cancelled-${order.orderId}`,
            type: 'order_cancelled',
            title: {
              th: `ยกเลิกคำสั่งซื้อ #${order.orderId}`,
              lo: `ຍົກເລີກຄຳສັ່ງຊື້ #${order.orderId}`,
              en: `Order Cancelled #${order.orderId}`,
              zh: `订单已取消 #${order.orderId}`,
            },
            body: {
              th: `คำสั่งซื้อของคุณถูกยกเลิกแล้ว แตะเพื่อดูรายละเอียด`,
              lo: `ຄຳສັ່ງຊື້ຂອງທ່ານຖືກຍົກເລີກແລ້ວ ແຕະເພື່ອເບິ່ງລາຍລະອຽດ`,
              en: `Your order has been cancelled. Tap to view details.`,
              zh: `您的订单已取消，点击查看详情。`,
            },
            target: { kind: 'cart_tab', tab: 'history', orderId: order.orderId },
          });
        }
      }
    });

    prevOrderMetaRef.current = nextMap;
  }, [isAdminPortal, isRiderPortal, isShopPortal, orders, pushNotification]);

  // 3) DAILY PROMOTION NOTIFICATION (Once per calendar day when logged in)
  useEffect(() => {
    if (!currentCustomer) return;
    const todayKey = getTodayDateKey();
    const lastPromoDate = readStorage<string>(STORAGE_KEYS.DAILY_PROMO_DATE, '');
    if (lastPromoDate === todayKey) return;

    const dayIndex = new Date().getDate() % DAILY_PROMO_MESSAGES.length;
    const promo = DAILY_PROMO_MESSAGES[dayIndex];

    localStorage.setItem(
      STORAGE_KEYS.DAILY_PROMO_DATE,
      JSON.stringify(todayKey)
    );
    pushNotification({
      groupKey: 'daily-promo-feed',
      type: 'daily_promo',
      title: promo.title,
      body: promo.body,
      target: { kind: 'promotions' },
      silent: true,
    });
  }, [currentCustomer, pushNotification]);

  const handleCopyContact = useCallback(
    async (label: string, value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        showToast(`ສຳເນົາ ${label}: ${value} ແລ້ວ`);
      } catch {
        showToast(`${label}: ${value}`);
      }
    },
    [showToast]
  );

  const refreshSheetData = useCallback(
    async (explicitToken?: string, explicitSheetId?: string) => {
      const token = explicitToken || getAccessToken();
      const sheetId = explicitSheetId || workspaceConfig.spreadsheetId;
      if (!token || !sheetId) return;

      try {
        const [remoteProducts, remoteCustomers] = await Promise.all([
          fetchProductsFromSheet(token, sheetId),
          fetchCustomersFromSheet(token, sheetId),
        ]);
        if (remoteProducts.length > 0) {
          setProducts(remoteProducts);
        }
        setSheetCustomers(remoteCustomers);
      } catch {
        // ignore background sheet sync error
      }
    },
    [workspaceConfig.spreadsheetId]
  );

  // Admin Mode Handlers
  const handleSaveBankSettings = useCallback(
    (settings: BankAccountSettings) => {
      const normalized = normalizeBankSettings(settings);
      setBankSettings(normalized);
      broadcastLiveUpdate({ type: 'bank_updated', bankSettings: normalized });
      void syncAdminStorefrontToServer({ bankSettings: normalized });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveBankSettingsToCloud(normalized).catch(() => {});
      }
      showToast((ADMIN_I18N[language] || ADMIN_I18N.lo).toastBankSaved);
    },
    [broadcastLiveUpdate, language, showToast]
  );

  const handleAddAdminExpense = useCallback(
    (expense: AdminExpenseRecord) => {
      setAdminExpenses((prev) => {
        const next = [expense, ...prev.filter((e) => e.id !== expense.id)].slice(
          0,
          500
        );
        broadcastLiveUpdate({ type: 'expenses_updated', adminExpenses: next });
        return next;
      });
      void addAdminExpenseOnServer(expense);
      showToast((ADMIN_I18N[language] || ADMIN_I18N.lo).expenseAddedSuccess);
    },
    [broadcastLiveUpdate, language, showToast]
  );

  const handleUpdateAdminExpense = useCallback(
    (updatedExpense: AdminExpenseRecord) => {
      setAdminExpenses((prev) => {
        const next = prev.map((e) =>
          e.id === updatedExpense.id ? updatedExpense : e
        );
        broadcastLiveUpdate({ type: 'expenses_updated', adminExpenses: next });
        return next;
      });
      void updateAdminExpenseOnServer(updatedExpense);
      showToast('ອັບເດດລາຍການລາຍຈ່າຍຮຽບຮ້ອຍແລ້ວ');
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleDeleteAdminExpense = useCallback(
    (expenseId: string) => {
      setAdminExpenses((prev) => {
        const next = prev.filter((e) => e.id !== expenseId);
        broadcastLiveUpdate({ type: 'expenses_updated', adminExpenses: next });
        return next;
      });
      void deleteAdminExpenseOnServer(expenseId);
    },
    [broadcastLiveUpdate]
  );

  const handleConfirmBankPaymentReceived = useCallback(
    (orderId: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const locale =
        language === 'th'
          ? 'th-TH'
          : language === 'en'
          ? 'en-US'
          : language === 'zh'
          ? 'zh-CN'
          : 'lo-LA';
      const nowPaidTs = Date.now();
      const paidAt = new Date(nowPaidTs).toLocaleString(locale);
      const nextStatus: OrderTrackingStatus = 'ກຳລັງກຽມອໍເດີ້';
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            paymentStatus: 'ຈ່າຍແລ້ວ',
            paymentApprovalState: 'approved',
            paymentRejectedAt: undefined,
            fulfillmentStage: 'paid',
            paidAt,
            paidAtTimestamp: nowPaidTs,
            trackingStatus: nextStatus,
          }
        : null;

      setOrders((prev) => {
        const next = prev.map((o) =>
          o.orderId === orderId
            ? {
                ...o,
                paymentStatus: 'ຈ່າຍແລ້ວ' as const,
                paymentApprovalState: 'approved' as const,
                paymentRejectedAt: undefined,
                fulfillmentStage: 'paid' as const,
                paidAt,
                paidAtTimestamp: nowPaidTs,
                trackingStatus: nextStatus,
              }
            : o
        );
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });

      if (updatedOrder) {
        void syncAdminOrderToServer(updatedOrder);
        if (firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
        const matchedCustomerForNotif = registeredCustomersRef.current.find(
          (c) => c.customerId === updatedOrder.customerId
        );
        const nowTs = Date.now();
        const approveNotif: AppNotification = {
          id: `ORDER-PAID-${orderId}-${nowTs}`,
          groupKey: `order-paid-${orderId}`,
          type: 'order_status',
          title: {
            th: `ອະນຸມັດການຊຳລະເງິນແລ້ວ #${orderId}`,
            lo: `ອະນຸມັດການຊຳລະເງິນແລ້ວ #${orderId}`,
            en: `Payment Approved #${orderId}`,
            zh: `支付已审核通过 #${orderId}`,
          },
          body: {
            th: 'ແອັດມິນຢືນຢັນການຊຳລະເງິນຂອງທ່ານແລ້ວ ກຳລັງກຽມຈັດສົ່ງສິນຄ້າ',
            lo: 'ແອັດມິນຢືນຢັນການຊຳລະເງິນຂອງທ່ານແລ້ວ ກຳລັງກຽມຈັດສົ່ງສິນຄ້າ',
            en: 'Admin confirmed your payment. Your order is now being prepared.',
            zh: '管理员已确认您的付款，正在为您准备商品。',
          },
          createdAt: nowTs,
          updatedAt: nowTs,
          timeLabel: paidAt,
          read: false,
          count: 1,
          unreadCount: 1,
          target: { kind: 'cart_tab', tab: 'packing', orderId },
        };
        void adminUpdateCustomerOnServer(updatedOrder.customerId, {
          notification: approveNotif,
        }).catch(() => {});
        void pushToCustomerPhone({
          customerId: updatedOrder.customerId,
          phone: matchedCustomerForNotif?.phone || updatedOrder.customerPhone,
          title: approveNotif.title.lo,
          body: approveNotif.body.lo,
          url: '/',
          tag: `order-${orderId}-approved`,
        });
        if (firebaseUserRef.current) {
          void pushNotificationToCustomerCloud(
            matchedCustomerForNotif?.firebaseUid,
            updatedOrder.customerId,
            approveNotif
          ).catch(() => {});
        }

        // Ensure approved order using a voucher is recorded in voucher tracking
        if (updatedOrder.voucherCodeUsed) {
          const usedCodeLower = updatedOrder.voucherCodeUsed.toLowerCase();
          const matchedCust = registeredCustomersRef.current.find(
            (c) => c.customerId === updatedOrder.customerId
          );
          const nextVouchers = vouchersRef.current.map((v) => {
            if (v.code.toLowerCase() !== usedCodeLower) return v;
            const prevUsedBy = v.usedBy || [];
            if (prevUsedBy.some((u) => u.orderId === updatedOrder.orderId)) {
              return v;
            }
            const usageRecord: VoucherUsageRecord = {
              customerId: updatedOrder.customerId,
              customerName: matchedCust?.fullName || updatedOrder.customerName,
              customerPhone: matchedCust?.phone || updatedOrder.customerPhone,
              customerAvatarUrl: matchedCust?.avatarUrl,
              orderId: updatedOrder.orderId,
              usedAt: paidAt,
              usedTimestamp: Date.now(),
              discountApplied: updatedOrder.voucherDiscountAmount || v.discountAmount,
            };
            return {
              ...v,
              usedCount: Math.max(v.usedCount, prevUsedBy.length + 1),
              usedBy: [usageRecord, ...prevUsedBy],
            };
          });
          setVouchers(nextVouchers);
          void syncAdminStorefrontToServer({ vouchers: nextVouchers });
          broadcastLiveUpdate({ type: 'vouchers_updated', vouchers: nextVouchers });
        }
      }

      if (targetOrder?.cartItemKeys && targetOrder.cartItemKeys.length > 0) {
        const orderedKeySet = new Set(targetOrder.cartItemKeys);
        setCart((prev) =>
          prev.filter((item) => !orderedKeySet.has(getCartItemKey(item)))
        );
      }

      const token = getAccessToken();
      if (token && workspaceConfig.spreadsheetId) {
        updateOrderTrackingInSheet(
          token,
          workspaceConfig.spreadsheetId,
          orderId,
          nextStatus
        ).catch(() => {
          // ignore sheet sync error
        });
      }
    },
    [
      broadcastLiveUpdate,
      language,
      workspaceConfig.spreadsheetId,
    ]
  );

  const handleRejectBankPayment = useCallback(
    (orderId: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const locale =
        language === 'th'
          ? 'th-TH'
          : language === 'en'
          ? 'en-US'
          : language === 'zh'
          ? 'zh-CN'
          : 'lo-LA';
      const rejectedAt = new Date().toLocaleString(locale);
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            paymentStatus: 'ລໍຖ້າຊຳລະ',
            paymentApprovalState: 'rejected',
            paymentRejectedAt: rejectedAt,
            fulfillmentStage: 'pending_payment',
          }
        : null;
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.orderId === orderId && updatedOrder ? updatedOrder : o
        );
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });
      if (updatedOrder) {
        void syncAdminOrderToServer(updatedOrder);
        if (firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
        const matchedCustomerForNotif = registeredCustomersRef.current.find(
          (c) => c.customerId === updatedOrder.customerId
        );
        const nowTs = Date.now();
        const rejectNotif: AppNotification = {
          id: `ORDER-REJECTED-${orderId}-${nowTs}`,
          groupKey: `order-rejected-${orderId}`,
          type: 'order_status',
          title: {
            th: `ປະຕິເສດການຊຳລະເງິນ #${orderId}`,
            lo: `ປະຕິເສດການຊຳລະເງິນ #${orderId}`,
            en: `Payment Rejected #${orderId}`,
            zh: `支付被拒绝 #${orderId}`,
          },
          body: {
            th: 'ແອັດມິນກວດສອບແລ້ວຍັງບໍ່ພົບຍອດໂອນ ກະລຸນາກວດສອບ ແລະ ສົ່ງຫຼັກຖານໃໝ່',
            lo: 'ແອັດມິນກວດສອບແລ້ວຍັງບໍ່ພົບຍອດໂອນ ກະລຸນາກວດສອບ ແລະ ສົ່ງຫຼັກຖານໃໝ່',
            en: 'Admin could not verify your payment. Please check and try again.',
            zh: '管理员未能核实您的付款，请核对后重新提交。',
          },
          createdAt: nowTs,
          updatedAt: nowTs,
          timeLabel: rejectedAt,
          read: false,
          count: 1,
          unreadCount: 1,
          target: { kind: 'cart_tab', tab: 'payment', orderId },
        };
        void adminUpdateCustomerOnServer(updatedOrder.customerId, {
          notification: rejectNotif,
        }).catch(() => {});
        void pushToCustomerPhone({
          customerId: updatedOrder.customerId,
          phone: matchedCustomerForNotif?.phone || updatedOrder.customerPhone,
          title: rejectNotif.title.lo,
          body: rejectNotif.body.lo,
          url: '/',
          tag: `order-${orderId}-rejected`,
        });
        if (firebaseUserRef.current) {
          void pushNotificationToCustomerCloud(
            matchedCustomerForNotif?.firebaseUid,
            updatedOrder.customerId,
            rejectNotif
          ).catch(() => {});
        }
        showToast(
          `ປະຕິເສດ / ຍັງບໍ່ໄດ້ຮັບຍອດ #${orderId} ແລະ ລຶບອອກຈາກໜ້າລໍຖ້າແລ້ວ`
        );
      }
    },
    [broadcastLiveUpdate, language, showToast]
  );

  const handleReRequestPaymentApproval = useCallback(
    (orderId: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            paymentStatus: 'ລໍຖ້າຊຳລະ',
            paymentApprovalState: 'waiting',
            paymentRejectedAt: undefined,
            paymentExpiresAt: Date.now() + UNPAID_EXPIRE_MS,
            fulfillmentStage: 'pending_payment',
          }
        : null;
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.orderId === orderId && updatedOrder ? updatedOrder : o
        );
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });
      if (updatedOrder) {
        void upsertCustomerOrderOnServer(updatedOrder);
        if (isEligibleFirebaseCustomer(firebaseUserRef.current) && firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
      }
      showToast(
        language === 'th'
          ? `แจ้งเตือนแอดมินให้ตรวจสอบยอด #${orderId} อีกครั้งแล้ว`
          : language === 'en'
          ? `Notified Admin to verify #${orderId} again`
          : language === 'zh'
          ? `已重新提醒管理员核对订单 #${orderId}`
          : `ແຈ້ງເຕືອນແອັດມິນໃຫ້ກວດສອບຍອດ #${orderId} ອີກຄັ້ງແລ້ວ`
      );
    },
    [broadcastLiveUpdate, language, showToast]
  );

  const handleAdminUpdateOrderStage = useCallback(
    (
      orderId: string,
      stage: 'paid' | 'packing' | 'shipping' | 'delivered' | 'cancelled',
      note?: string,
      proofImageUrl?: string,
      options?: AdminOrderStageOptions
    ) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      if (!targetOrder) return;

      const isShopOwnerActor =
        options?.isAdminActor !== undefined
          ? !options.isAdminActor
          : getEffectiveSessionRole(adminSession) === 'shop_owner';

      const prevStage = normalizeEditableStage(resolveOrderStage(targetOrder));
      const isSameStageNoteOnly =
        stage === prevStage &&
        typeof note === 'string' &&
        note.trim() !== (targetOrder.adminStatusNote || '').trim();
      const isSameStagePackingProof =
        stage === prevStage &&
        stage === 'packing' &&
        Boolean(proofImageUrl);

      if (
        !isSameStageNoteOnly &&
        !isSameStagePackingProof &&
        !isOrderStageTransitionValid(prevStage, stage, isShopOwnerActor)
      ) {
        showToast(
          language === 'th'
            ? 'ไม่สามารถเปลี่ยนสถานะออเดอร์ย้อนกลับได้ (เดินหน้าได้ทางเดียวเท่านั้น)'
            : 'ບໍ່ສາມາດປ່ຽນສະຖານະອໍເດີ້ຍ້ອນຫຼັງໄດ້ (ເດີນໜ້າໄດ້ທາງດຽວເທົ່ານັ້ນ)'
        );
        return;
      }

      const locale =
        language === 'th'
          ? 'th-TH'
          : language === 'en'
          ? 'en-US'
          : language === 'zh'
          ? 'zh-CN'
          : 'lo-LA';
      const nowLabel = new Date().toLocaleString(locale);

      const trackingByStage: Record<
        'paid' | 'packing' | 'shipping' | 'delivered' | 'cancelled',
        OrderTrackingStatus
      > = {
        paid: 'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ',
        packing: 'ກຳລັງກຽມອໍເດີ້',
        shipping: 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ',
        delivered: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
        cancelled: targetOrder.trackingStatus,
      };

      const cancelReasonClean = (options?.cancelReason || note || '').trim();
      const alreadyRefunded =
        Boolean(targetOrder.cancelRefundedToCredit) ||
        Boolean(targetOrder.outOfStockRefunded);
      const shouldRefundCancelToCredit =
        stage === 'cancelled' &&
        Boolean(options?.refundToStoreCredit) &&
        !alreadyRefunded;
      // Refund ONLY product subtotal (excluding system fee and shipping fee)
      const cancelRefundSubtotal = shouldRefundCancelToCredit
        ? Math.max(0, Math.round(targetOrder.subtotal || 0))
        : 0;

      // Part 4: Restoring Cancelled -> Delivered automatically claws back previously refunded Store Credit
      const isRestoringCancelledToDelivered =
        prevStage === 'cancelled' && stage === 'delivered' && !isShopOwnerActor;
      const clawbackCreditAmount = isRestoringCancelledToDelivered
        ? targetOrder.cancelRefundedToCredit
          ? Math.max(
              0,
              Math.round(targetOrder.cancelRefundAmount || targetOrder.subtotal || 0)
            )
          : targetOrder.outOfStockRefunded
          ? Math.max(
              0,
              Math.round(
                targetOrder.outOfStockRefundAmount || targetOrder.subtotal || 0
              )
            )
          : 0
        : 0;

      // Delivery proof photo is permanently locked once captured & delivered (cannot be replaced/added later)
      const lockedDeliveryProofUrl = targetOrder.deliveryProofImageUrl
        ? targetOrder.deliveryProofImageUrl
        : stage === 'delivered' && proofImageUrl
        ? proofImageUrl
        : undefined;
      const lockedDeliveryProofAt = targetOrder.deliveryProofImageUrl
        ? targetOrder.deliveryProofAt
        : stage === 'delivered' && proofImageUrl
        ? nowLabel
        : undefined;

      // Packing proof photo is also locked once order reaches delivered
      const nextPackingProofUrl =
        prevStage === 'delivered'
          ? targetOrder.packingProofImageUrl
          : stage === 'packing' && proofImageUrl
          ? proofImageUrl
          : targetOrder.packingProofImageUrl;
      const nextPackingProofAt =
        prevStage === 'delivered'
          ? targetOrder.packingProofAt
          : stage === 'packing' && proofImageUrl
          ? nowLabel
          : targetOrder.packingProofAt;

      const updatedOrder: OrderRecord =
        stage === 'cancelled'
          ? {
              ...targetOrder,
              paymentStatus: 'ຍົກເລີກແລ້ວ',
              fulfillmentStage: 'cancelled',
              cancelledAt: nowLabel,
              deliveredAt: undefined,
              adminStatusNote:
                cancelReasonClean || targetOrder.adminStatusNote,
              cancelReason: cancelReasonClean || targetOrder.cancelReason,
              cancelledFromStage: prevStage,
              cancelRefundedToCredit: shouldRefundCancelToCredit
                ? true
                : targetOrder.cancelRefundedToCredit,
              cancelRefundAmount: shouldRefundCancelToCredit
                ? cancelRefundSubtotal
                : targetOrder.cancelRefundAmount,
            }
          : {
              ...targetOrder,
              paymentStatus: 'ຈ່າຍແລ້ວ',
              paymentApprovalState: 'approved',
              fulfillmentStage: stage,
              trackingStatus: trackingByStage[stage],
              paidAt: targetOrder.paidAt || nowLabel,
              deliveredAt:
                stage === 'delivered'
                  ? targetOrder.deliveredAt || nowLabel
                  : undefined,
              cancelledAt: undefined,
              adminStatusNote: note || targetOrder.adminStatusNote,
              packingProofImageUrl: nextPackingProofUrl,
              packingProofAt: nextPackingProofAt,
              deliveryProofImageUrl: lockedDeliveryProofUrl,
              deliveryProofAt: lockedDeliveryProofAt,
              ...(isRestoringCancelledToDelivered
                ? {
                    cancelRefundedToCredit: false,
                    cancelRefundAmount: 0,
                    outOfStockRefunded: false,
                    outOfStockRefundAmount: 0,
                  }
                : {}),
            };

      setOrders((prev) => {
        const next = prev.map((o) => (o.orderId === orderId ? updatedOrder : o));
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });

      // Apply Store Credit refund (Part 3: Admin cancel with product-subtotal refund)
      if (
        shouldRefundCancelToCredit &&
        cancelRefundSubtotal > 0 &&
        targetOrder.customerId
      ) {
        const creditTx: StoreCreditTransaction = {
          id: `CRED-CANCEL-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          type: 'refund_credit',
          amount: cancelRefundSubtotal,
          orderId,
          note: cancelReasonClean
            ? `ຄືນເງິນຄ່າສິນຄ້າຈາກການຍົກເລີກອໍເດີ້ #${orderId} (${cancelReasonClean})`
            : `ຄືນເງິນຄ່າສິນຄ້າຈາກການຍົກເລີກອໍເດີ້ #${orderId}`,
          createdAt: nowLabel,
          timestamp: Date.now(),
        };
        setRegisteredCustomers((prev) =>
          prev.map((c) => {
            if (c.customerId !== targetOrder.customerId) return c;
            const updatedCustomer: CustomerProfile = {
              ...c,
              storeCreditBalance:
                (c.storeCreditBalance || 0) + cancelRefundSubtotal,
              storeCreditHistory: [creditTx, ...(c.storeCreditHistory || [])],
            };
            syncProfileMutation(updatedCustomer);
            return updatedCustomer;
          })
        );
      }

      // Apply Store Credit clawback (Part 4: Admin restore Cancelled -> Delivered)
      if (
        isRestoringCancelledToDelivered &&
        clawbackCreditAmount > 0 &&
        targetOrder.customerId
      ) {
        const debitTx: StoreCreditTransaction = {
          id: `DEBIT-RESTORE-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          type: 'order_deduct',
          amount: clawbackCreditAmount,
          orderId,
          note: `ຫັກຄືນຍອດຄ່າສິນຄ້າ #${orderId} ກັບເຂົ້າຍອດຮ້ານຄ້າ/ແອັດມິນ (ປ່ຽນສະຖານະຈາກຍົກເລີກກັບເປັນຈັດສົ່ງສຳເລັດ)`,
          createdAt: nowLabel,
          timestamp: Date.now(),
        };
        setRegisteredCustomers((prev) =>
          prev.map((c) => {
            if (c.customerId !== targetOrder.customerId) return c;
            const updatedCustomer: CustomerProfile = {
              ...c,
              storeCreditBalance: Math.max(
                0,
                (c.storeCreditBalance || 0) - clawbackCreditAmount
              ),
              storeCreditHistory: [debitTx, ...(c.storeCreditHistory || [])],
            };
            syncProfileMutation(updatedCustomer);
            return updatedCustomer;
          })
        );
      }

      void syncAdminOrderToServer(updatedOrder);
      if (firebaseUserRef.current) {
        saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
      }

      // Trigger automatic text-only Lao shipping notification from 02097315462 to customer's registered phone
      // once payment is approved, shipping bill is uploaded, and status is updated to "shipping"
      if (
        stage === 'shipping' &&
        updatedOrder.paymentStatus === 'ຈ່າຍແລ້ວ' &&
        Boolean(updatedOrder.shippingBillImageUrl)
      ) {
        const matchedCustomer = registeredCustomersRef.current.find(
          (c) => c.customerId === targetOrder.customerId
        );
        const recipientPhone = matchedCustomer?.phone || targetOrder.customerPhone;
        void notifyCustomerShippingOnServer(orderId, {
          customerId: targetOrder.customerId,
          customerPhone: recipientPhone,
        }).then((res) => {
          if (!res) return;
          setShippingNotifyByOrder((prev) => ({ ...prev, [orderId]: res }));
        });
      }

      const fmtCancelRefund = cancelRefundSubtotal.toLocaleString('en-US');
      const fmtClawback = clawbackCreditAmount.toLocaleString('en-US');

      const stageMeta: Record<
        'paid' | 'packing' | 'shipping' | 'delivered' | 'cancelled',
        {
          tab: 'packing' | 'shipping' | 'history';
          title: { th: string; lo: string; en: string; zh: string };
          body: { th: string; lo: string; en: string; zh: string };
        }
      > = {
        paid: {
          tab: 'packing',
          title: {
            th: `ชำระเงินสำเร็จ #${orderId}`,
            lo: `ຊຳລະເງິນສຳເລັດ #${orderId}`,
            en: `Payment Confirmed #${orderId}`,
            zh: `支付成功 #${orderId}`,
          },
          body: {
            th: 'ร้านค้ารับคำสั่งซื้อและยืนยันการชำระเงินแล้ว กำลังเตรียมจัดเตรียมสินค้า',
            lo: 'ຮ້ານຄ້າຮັບຄຳສັ່ງຊື້ ແລະ ຢືນຢັນການຊຳລະເງິນແລ້ວ ກຳລັງກຽມຈັດສິນຄ້າ',
            en: 'Payment confirmed. Store is preparing your order.',
            zh: '订单支付已确认，商家正在准备商品。',
          },
        },
        packing: {
          tab: 'packing',
          title: {
            th: `กำลังแพ็กสินค้า #${orderId}`,
            lo: `ກຳລັງແພັກສິນຄ້າ #${orderId}`,
            en: `Packing Order #${orderId}`,
            zh: `正在打包发货 #${orderId}`,
          },
          body: {
            th: 'แอดมินอัปเดตสถานะเป็นกำลังแพ็กสินค้า เตรียมส่งให้บริษัทขนส่ง',
            lo: 'ແອັດມິນອັບເດດສະຖານະເປັນກຳລັງແພັກສິນຄ້າ ກຽມສົ່ງໃຫ້ບໍລິສັດຂົນສົ່ງ',
            en: 'Your order is currently being packed for shipment.',
            zh: '管理员已更新为正在打包中，即将交付物流。',
          },
        },
        shipping: {
          tab: 'shipping',
          title: {
            th: `อยู่ระหว่างการจัดส่ง #${orderId}`,
            lo: `ຢູ່ລະຫວ່າງການຈັດສົ່ງ #${orderId}`,
            en: `Order In Transit #${orderId}`,
            zh: `商品配送中 #${orderId}`,
          },
          body: {
            th: 'พัสดุของคุณกำลังอยู่ระหว่างการจัดส่งไปยังปลายทาง แตะเพื่อติดตามสถานะ',
            lo: 'ພັດສະດຸຂອງທ່ານກຳລັງຢູ່ລະຫວ່າງການຈັດສົ່ງໄປຍັງປາຍທາງ ແຕະເພື່ອຕິດຕາມສະຖານະ',
            en: 'Your parcel is on its way. Tap to track delivery.',
            zh: '您的包裹正在运输途中，点击查看物流状态。',
          },
        },
        delivered: {
          tab: 'history',
          title: {
            th: `จัดส่งสำเร็จ #${orderId}`,
            lo: `ຈັດສົ່ງສຳເລັດ #${orderId}`,
            en: `Order Delivered #${orderId}`,
            zh: `订单已送达 #${orderId}`,
          },
          body:
            isRestoringCancelledToDelivered && clawbackCreditAmount > 0
              ? {
                  th: `แอดมินเปลี่ยนสถานะออเดอร์ #${orderId} กลับเป็นจัดส่งสำเร็จ และหักยอดค่าสินค้า ₭${fmtClawback} จากยอดสะสมกลับเข้ายอดร้านค้าตามเดิมเรียบร้อยแล้ว`,
                  lo: `ແອັດມິນປ່ຽນສະຖານະອໍເດີ້ #${orderId} ກັບເປັນຈັດສົ່ງສຳເລັດ ແລະ ຫັກຄືນຍອດຄ່າສິນຄ້າ ₭${fmtClawback} ຈາກຍອດສະສົມກັບເຂົ້າຍອດຮ້ານຄ້າຕາມເດີມແລ້ວ`,
                  en: `Admin restored order #${orderId} to Delivered and adjusted ₭${fmtClawback} Store Credit back to store balance automatically.`,
                  zh: `管理员已将订单 #${orderId} 恢复为已送达，并自动从余额扣回 ₭${fmtClawback} 商品款至商家账户。`,
                }
              : {
                  th: 'คำสั่งซื้อจัดส่งถึงปลายทางสำเร็จแล้ว ขอบคุณที่ใช้บริการ Mini Shop',
                  lo: 'ຄຳສັ່ງຊື້ຈັດສົ່ງເຖິງປາຍທາງສຳເລັດແລ້ວ ຂອບໃຈທີ່ໃຊ້ບໍລິການ Mini Shop',
                  en: 'Your order has been delivered. Thank you for shopping with Mini Shop!',
                  zh: '您的订单已成功送达，感谢光临 Mini Shop！',
                },
        },
        cancelled: {
          tab: 'history',
          title: {
            th: shouldRefundCancelToCredit
              ? `ยกเลิกคำสั่งซื้อ & คืนค่าสินค้าเข้ายอดสะสม #${orderId}`
              : `ยกเลิกคำสั่งซื้อ #${orderId}`,
            lo: shouldRefundCancelToCredit
              ? `ຍົກເລີກຄຳສັ່ງຊື້ & ຄືນຄ່າສິນຄ້າເຂົ້າຍອດສະສົມ #${orderId}`
              : `ຍົກເລີກຄຳສັ່ງຊື້ #${orderId}`,
            en: shouldRefundCancelToCredit
              ? `Order Cancelled & Refunded to Store Credit #${orderId}`
              : `Order Cancelled #${orderId}`,
            zh: shouldRefundCancelToCredit
              ? `订单已取消并退回商品款至余额 #${orderId}`
              : `订单已取消 #${orderId}`,
          },
          body: shouldRefundCancelToCredit
            ? {
                th: `คืนเฉพาะค่าสินค้า ₭${fmtCancelRefund} เข้า "ยอดสะสม" ของคุณแล้ว${
                  cancelReasonClean ? ` · เหตุผล: ${cancelReasonClean}` : ''
                }`,
                lo: `ຄືນສະເພາະຄ່າສິນຄ້າ ₭${fmtCancelRefund} ເຂົ້າ "ຍອດສະສົມ" ຂອງທ່ານແລ້ວ${
                  cancelReasonClean ? ` · ເຫດຜົນ: ${cancelReasonClean}` : ''
                }`,
                en: `Product subtotal ₭${fmtCancelRefund} has been credited to your Store Credit.${
                  cancelReasonClean ? ` Reason: ${cancelReasonClean}` : ''
                }`,
                zh: `已将商品金额 ₭${fmtCancelRefund} 退回至您的账户余额。${
                  cancelReasonClean ? `原因：${cancelReasonClean}` : ''
                }`,
              }
            : {
                th: cancelReasonClean
                  ? `คำสั่งซื้อถูกยกเลิก (ไม่คืนเงิน) · เหตุผล: ${cancelReasonClean}`
                  : 'สถานะคำสั่งซื้อถูกอัปเดตเป็นยกเลิกแล้ว',
                lo: cancelReasonClean
                  ? `ຄຳສັ່ງຊື້ຖືກຍົກເລີກ (ບໍ່ຄືນເງິນ) · ເຫດຜົນ: ${cancelReasonClean}`
                  : 'ສະຖານະຄຳສັ່ງຊື້ຖືກອັບເດດເປັນຍົກເລີກແລ້ວ',
                en: cancelReasonClean
                  ? `Order was cancelled (no refund). Reason: ${cancelReasonClean}`
                  : 'Order status has been updated to cancelled.',
                zh: cancelReasonClean
                  ? `订单已取消（不退款）· 原因：${cancelReasonClean}`
                  : '订单状态已更新为已取消。',
              },
        },
      };

      const meta = stageMeta[stage];
      const nowTs = Date.now();
      const cloudNotif: AppNotification = {
        id: `ORD-STAGE-${orderId}-${stage}-${nowTs}`,
        groupKey: `order-stage-${orderId}-${stage}`,
        type: stage === 'cancelled' ? 'order_cancelled' : 'order_status',
        title: meta.title,
        body: meta.body,
        createdAt: nowTs,
        updatedAt: nowTs,
        timeLabel: nowLabel,
        read: false,
        count: 1,
        unreadCount: 1,
        target: { kind: 'cart_tab', tab: meta.tab, orderId },
      };

      const shouldNotifyCustomerStage = stage !== 'packing';
      if (shouldNotifyCustomerStage) {
        const matchedCustomerForPush = registeredCustomersRef.current.find(
          (c) => c.customerId === updatedOrder.customerId
        );
        void adminUpdateCustomerOnServer(updatedOrder.customerId, {
          notification: cloudNotif,
        }).catch(() => {});
        void pushToCustomerPhone({
          customerId: updatedOrder.customerId,
          phone: matchedCustomerForPush?.phone || updatedOrder.customerPhone,
          title: meta.title.lo,
          body: meta.body.lo,
          url: '/',
          tag: `order-${orderId}-${stage === 'paid' ? 'approved' : stage}`,
        });
      }

      if (isAppAdminUser(firebaseUserRef.current)) {
        saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder)
          .then((ownerUid) => {
            if (shouldNotifyCustomerStage) {
              void pushNotificationToCustomerCloud(
                ownerUid || undefined,
                updatedOrder.customerId,
                cloudNotif
              );
            }
          })
          .catch(() => {});
      }

      const token = getAccessToken();
      if (token && workspaceConfig.spreadsheetId && stage !== 'cancelled') {
        updateOrderTrackingInSheet(
          token,
          workspaceConfig.spreadsheetId,
          orderId,
          trackingByStage[stage]
        ).catch(() => {});
      }
      // Note: Do NOT pop up self-notification toast on Admin screen when Admin updates order stage
    },
    [
      adminSession,
      broadcastLiveUpdate,
      syncProfileMutation,
      workspaceConfig.spreadsheetId,
    ]
  );

  const handleUpdateOrderTrackingStatus = useCallback(
    (orderId: string, status: OrderTrackingStatus) => {
      const stageFromTracking: Record<
        OrderTrackingStatus,
        'paid' | 'packing' | 'shipping' | 'delivered'
      > = {
        'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ': 'paid',
        'ກຳລັງກຽມອໍເດີ້': 'packing',
        'ຝາກອໍເດີ້ແລ້ວ': 'shipping',
        'ກຳລັງຢູ່ໃນການຈັດສົ່ງ': 'shipping',
        'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ': 'delivered',
      };
      const mappedStage = stageFromTracking[status] || 'packing';
      handleAdminUpdateOrderStage(orderId, mappedStage);
    },
    [handleAdminUpdateOrderStage]
  );

  const handleSaveStore = useCallback(
    (updatedStore: StoreProfile) => {
      const nextStores = saveStoreProfile(updatedStore);
      setStores(nextStores);
      void syncAdminStorefrontToServer({ stores: nextStores });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveStoreToCloud(updatedStore).catch(() => {});
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastStoreSaved(updatedStore.name)
      );
    },
    [language, showToast]
  );

  const handleDeleteStore = useCallback(
    (storeId: string) => {
      const nextStores = deleteStoreProfile(storeId);
      setStores(nextStores);
      void deleteStoreFromCloud(storeId);
      void syncAdminStorefrontToServer({
        stores: nextStores,
        deletedStoreIds: [storeId],
      });
      showToast('ລຶບຮ້ານຄ້າອອກຈາກລະບົບຮຽບຮ້ອຍແລ້ວ');
    },
    [showToast]
  );

  const handleRecoverMissingStores = useCallback((): number => {
    const result = recoverMissingUserStores({
      products: productsRef.current,
      shopApplications,
      orders: ordersRef.current,
      promoAds,
      gameTopUps: gameTopUpsRef.current,
      activeShopSession: adminSession.authenticated ? adminSession : null,
      forceUnblockActiveProductStores: true,
    });
    if (result.recoveredStores.length > 0) {
      setStores(result.stores);
      if (adminAuthenticatedRef.current) {
        void syncAdminStorefrontToServer({ stores: result.stores });
      }
      if (isAppAdminUser(firebaseUserRef.current)) {
        result.recoveredStores.forEach((restored) => {
          saveStoreToCloud(restored).catch(() => {});
        });
      }
      showToast(
        language === 'th'
          ? `กู้คืนร้านค้าที่เพิ่มเองกลับมาแล้ว ${result.recoveredStores.length} ร้าน!`
          : language === 'en'
          ? `Restored ${result.recoveredStores.length} missing custom store(s)!`
          : language === 'zh'
          ? `已成功找回 ${result.recoveredStores.length} 家自定义店铺！`
          : `ກູ້ຄືນຮ້ານຄ້າທີ່ເພີ່ມເອງກັບມາແລ້ວ ${result.recoveredStores.length} ຮ້ານ!`
      );
      return result.recoveredStores.length;
    }
    showToast(
      language === 'th'
        ? 'ไม่พบร้านค้าที่หายไปเพิ่มเติม (ทุกร้านที่มีสินค้าแสดงครบแล้ว)'
        : language === 'en'
        ? 'No missing custom stores found.'
        : 'ບໍ່ພົບຮ້ານຄ້າທີ່ຫາຍໄປເພີ່ມເຕີມ (ທຸກຮ້ານທີ່ມີສິນຄ້າສະແດງຄົບແລ້ວ)'
    );
    return 0;
  }, [adminSession, language, promoAds, shopApplications, showToast]);

  // Auto-recover any real user/admin-created stores that disappeared while their products/apps/orders still exist
  useEffect(() => {
    const result = recoverMissingUserStores({
      products,
      shopApplications,
      orders,
      promoAds,
      gameTopUps,
      activeShopSession: adminSession.authenticated ? adminSession : null,
      forceUnblockActiveProductStores: false,
    });
    if (result.recoveredStores.length === 0) return;
    setStores(result.stores);
    if (adminAuthenticatedRef.current) {
      void syncAdminStorefrontToServer({ stores: result.stores });
    }
    if (isAppAdminUser(firebaseUserRef.current)) {
      result.recoveredStores.forEach((restored) => {
        saveStoreToCloud(restored).catch(() => {});
      });
    }
  }, [adminSession, gameTopUps, orders, products, promoAds, shopApplications]);

  const handleConnectCloudFirestore = useCallback(async () => {
    setIsConnectingCloudFirestore(true);
    try {
      const signedInUser = await googleCustomerSignIn();
      showToast(
        language === 'th'
          ? `เชื่อมต่อ Cloud Firestore สำเร็จ (${signedInUser.email || signedInUser.displayName || 'Google'}) — กำลังดึงร้านค้าและสินค้า...`
          : language === 'en'
          ? `Connected to Cloud Firestore (${signedInUser.email || 'Google'}) — syncing stores & products...`
          : `ເຊື່ອມຕໍ່ Cloud Firestore ສຳເລັດ (${signedInUser.email || signedInUser.displayName || 'Google'}) — ກຳລັງດຶງຮ້ານຄ້າ ແລະ ສິນຄ້າ...`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ Cloud Firestore ໄດ້ ກະລຸນາລອງໃໝ່'
      );
    } finally {
      setIsConnectingCloudFirestore(false);
    }
  }, [language, showToast]);

  const handleSaveVoucher = useCallback(
    (voucher: DiscountVoucher) => {
      const exists = vouchersRef.current.some((v) => v.id === voucher.id);
      const nextVouchers = exists
        ? vouchersRef.current.map((v) => (v.id === voucher.id ? voucher : v))
        : [voucher, ...vouchersRef.current];
      setVouchers(nextVouchers);
      void syncAdminStorefrontToServer({ vouchers: nextVouchers });
      broadcastLiveUpdate({ type: 'vouchers_updated', vouchers: nextVouchers });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveVoucherToCloud(voucher).catch(() => {});
      }
      showToast(`ບັນທຶກບັດສ່ວນຫຼຸດ ${voucher.code} ຮຽບຮ້ອຍແລ້ວ`);
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleDeleteVoucher = useCallback(
    (voucherId: string) => {
      const target = vouchersRef.current.find((v) => v.id === voucherId);
      if (
        target &&
        (target.usedCount > 0 || (target.usedBy && target.usedBy.length > 0))
      ) {
        showToast('ບໍ່ສາມາດລຶບໄດ້ — ບັດສ່ວນຫຼຸດນີ້ຖືກໃຊ້ງານແລ້ວ');
        return;
      }
      const nextVouchers = vouchersRef.current.filter((v) => v.id !== voucherId);
      setVouchers(nextVouchers);
      void syncAdminStorefrontToServer({ vouchers: nextVouchers });
      broadcastLiveUpdate({ type: 'vouchers_updated', vouchers: nextVouchers });
      if (isAppAdminUser(firebaseUserRef.current)) {
        deleteVoucherFromCloud(voucherId).catch(() => {});
      }
      showToast('ລຶບບັດສ່ວນຫຼຸດຮຽບຮ້ອຍແລ້ວ');
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleSaveGameTopUp = useCallback(
    (game: GameTopUpItem) => {
      const exists = gameTopUpsRef.current.some((g) => g.id === game.id);
      const nextGames = exists
        ? gameTopUpsRef.current.map((g) => (g.id === game.id ? game : g))
        : [game, ...gameTopUpsRef.current];
      setGameTopUps(nextGames);
      if (selectedGameTopUp?.id === game.id) {
        setSelectedGameTopUp(game);
      }
      void syncAdminStorefrontToServer({ gameTopUps: nextGames });
      broadcastLiveUpdate({ type: 'game_topups_updated', gameTopUps: nextGames });
      showToast(`ບັນທຶກຂໍ້ມູນເກມ ${game.name} ຮຽບຮ້ອຍແລ້ວ`);
    },
    [broadcastLiveUpdate, selectedGameTopUp, showToast]
  );

  const handleDeleteGameTopUp = useCallback(
    (gameId: string) => {
      const nextGames = gameTopUpsRef.current.filter((g) => g.id !== gameId);
      setGameTopUps(nextGames);
      if (selectedGameTopUp?.id === gameId) {
        setSelectedGameTopUp(null);
      }
      void syncAdminStorefrontToServer({ gameTopUps: nextGames });
      broadcastLiveUpdate({ type: 'game_topups_updated', gameTopUps: nextGames });
      showToast('ລຶບລາຍການເຕີມເກມຮຽບຮ້ອຍແລ້ວ');
    },
    [broadcastLiveUpdate, selectedGameTopUp, showToast]
  );

  const handleMarkOrderOutOfStockRefund = useCallback(
    (orderId: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      if (!targetOrder || targetOrder.outOfStockRefunded) return;
      const refundAmount = Math.max(0, targetOrder.total || 0);
      const nowStr = new Date().toLocaleString('lo-LA');

      const updatedOrder: OrderRecord = {
        ...targetOrder,
        outOfStockRefunded: true,
        outOfStockRefundAmount: refundAmount,
        paymentStatus: 'ຍົກເລີກແລ້ວ',
        fulfillmentStage: 'cancelled',
        cancelledAt: nowStr,
        adminStatusNote: 'ສິນຄ້າໝົດ — ຄືນເງິນເຕັມຈຳນວນເຂົ້າຍອດສະສົມ (Store Credit)',
      };

      setOrders((prev) => {
        const next = prev.map((o) => (o.orderId === orderId ? updatedOrder : o));
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });
      void syncAdminOrderToServer(updatedOrder);
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
      }

      if (targetOrder.customerId && refundAmount > 0) {
        const tx: StoreCreditTransaction = {
          id: `CRED-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          type: 'refund_credit',
          amount: refundAmount,
          orderId,
          note: 'ຍອດທີ່ຄືນເງິນໃນລະບົບນີ້ຈະທຳການໃຊ້ໃນຍອດຄຳສັ່ງຊື້ຄັ້ງຕໍ່ໄປ ບໍ່ສາມາດຖອນອອກໄດ້',
          createdAt: nowStr,
          timestamp: Date.now(),
        };
        setRegisteredCustomers((prev) =>
          prev.map((c) => {
            if (c.customerId !== targetOrder.customerId) return c;
            const updatedCustomer: CustomerProfile = {
              ...c,
              storeCreditBalance: (c.storeCreditBalance || 0) + refundAmount,
              storeCreditHistory: [tx, ...(c.storeCreditHistory || [])],
            };
            syncProfileMutation(updatedCustomer);
            return updatedCustomer;
          })
        );
      }

      const refundNotifTitle = {
        th: `สินค้าหมด · คืนเงินเข้ายอดสะสม #${orderId}`,
        lo: `ສິນຄ້າໝົດ · ຄືນເງິນເຂົ້າຍອດສະສົມ #${orderId}`,
        en: `Out of Stock · Refunded to Store Credit #${orderId}`,
        zh: `商品缺货 · 已退至账户积分余额 #${orderId}`,
      };
      const refundNotifBody = {
        th: 'ยอดที่คืนเงินในระบบนี้จะทำการใช้ในยอดคำสั่งซื้อครั้งต่อไป ไม่สามารถถอนออกได้',
        lo: 'ຍອດທີ່ຄືນເງິນໃນລະບົບນີ້ຈະທຳການໃຊ້ໃນຍອດຄຳສັ່ງຊື້ຄັ້ງຕໍ່ໄປ ບໍ່ສາມາດຖອນອອກໄດ້',
        en: 'Refunded balance has been credited to your Store Credit for future orders (non-withdrawable).',
        zh: '退款已退回至您的系统余额，仅限下次下单抵扣，不可提现。',
      };
      const matchedCustomerForRefund = registeredCustomersRef.current.find(
        (c) => c.customerId === updatedOrder.customerId
      );
      void pushToCustomerPhone({
        customerId: updatedOrder.customerId,
        phone: matchedCustomerForRefund?.phone || updatedOrder.customerPhone,
        title: refundNotifTitle.lo,
        body: refundNotifBody.lo,
        url: '/',
        tag: `order-${orderId}-cancelled`,
      });
      if (isAppAdminUser(firebaseUserRef.current)) {
        const nowMs = Date.now();
        void pushNotificationToCustomerCloud(undefined, updatedOrder.customerId, {
          id: `order-outofstock-refund-${orderId}-${nowMs}`,
          groupKey: `order-outofstock-refund-${orderId}`,
          type: 'order_cancelled',
          title: refundNotifTitle,
          body: refundNotifBody,
          count: 1,
          unreadCount: 1,
          createdAt: nowMs,
          updatedAt: nowMs,
          timeLabel: new Date(nowMs).toLocaleTimeString('lo-LA', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          read: false,
          target: { kind: 'cart_tab', tab: 'history', orderId },
        }).catch(() => {});
      }
      // Note: Do NOT pop up self-notification/toast on Admin screen when Admin updates order status
    },
    [broadcastLiveUpdate, syncProfileMutation]
  );

  const handleUploadShippingBill = useCallback(
    (orderId: string, billImageUrl: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      if (!targetOrder) return;
      const nowStr = new Date().toLocaleString('lo-LA');
      const updatedOrder: OrderRecord = {
        ...targetOrder,
        shippingBillImageUrl: billImageUrl,
        shippingBillUploadedAt: nowStr,
      };
      setOrders((prev) => {
        const next = prev.map((o) => (o.orderId === orderId ? updatedOrder : o));
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });
      void syncAdminOrderToServer(updatedOrder);
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
      }

      if (
        updatedOrder.paymentStatus === 'ຈ່າຍແລ້ວ' &&
        updatedOrder.fulfillmentStage === 'shipping'
      ) {
        const matchedCustomer = registeredCustomersRef.current.find(
          (c) => c.customerId === targetOrder.customerId
        );
        const recipientPhone = matchedCustomer?.phone || targetOrder.customerPhone;
        void notifyCustomerShippingOnServer(orderId, {
          customerId: targetOrder.customerId,
          customerPhone: recipientPhone,
        }).then((res) => {
          if (!res) return;
          setShippingNotifyByOrder((prev) => ({ ...prev, [orderId]: res }));
        });
      }
      // Note: Do NOT pop up self-notification/toast on Admin screen when Admin uploads shipping bill
    },
    [broadcastLiveUpdate]
  );

  const handleClearAllOrders = useCallback(async () => {
    try {
      await Promise.allSettled([
        adminClearAllOrdersOnServer(),
        isAppAdminUser(firebaseUserRef.current)
          ? deleteAllOrdersFromCloud()
          : Promise.resolve(0),
      ]);
      setOrders([]);
      setPendingPaymentOrderId(null);
      setActiveTrackingOrderId(null);
      setReceiptOrderId(null);
      try {
        localStorage.removeItem(STORAGE_KEYS.ORDERS);
        localStorage.setItem('minishop_orders_cutoff_purged_v1', 'done');
      } catch {
        // ignore storage error
      }
      broadcastLiveUpdate({ type: 'orders_updated', orders: [] });
      showToast(
        'ລຶບປະຫວັດຄຳສັ່ງຊື້ທັງໝົດສຳເລັດແລ້ວ (ຂໍ້ມູນລູກຄ້າ, ຮ້ານຄ້າ ແລະ ສິນຄ້າຍັງຢູ່ຄົບຖ້ວນ)'
      );
    } catch {
      showToast('ບໍ່ສາມາດລຶບປະຫວັດຄຳສັ່ງຊື້ໄດ້ໃນຂະນະນີ້ ກະລຸນາລອງໃໝ່');
    }
  }, [broadcastLiveUpdate, showToast]);

  const handleAdminUpdateCustomerKyc = useCallback(
    (
      customerId: string,
      nextKyc: CustomerKycData,
      nextBankAccounts: SavedBankAccount[]
    ) => {
      const targetCustomer = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      const targetUid = targetCustomer?.firebaseUid;
      const nextFullName = nextKyc.fullName || targetCustomer?.fullName || '';

      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId
            ? {
                ...c,
                fullName: nextFullName || c.fullName,
                kyc: nextKyc,
                bankAccounts: nextBankAccounts,
              }
            : c
        )
      );

      void adminUpdateCustomerOnServer(customerId, {
        fullName: nextFullName || undefined,
        kyc: nextKyc,
        bankAccounts: nextBankAccounts,
      }).catch(() => {});

      broadcastLiveUpdate({
        type: 'customer_kyc_updated',
        customerId,
        fullName: nextFullName || undefined,
        kyc: nextKyc,
        bankAccounts: nextBankAccounts,
      });

      if (isAppAdminUser(firebaseUserRef.current)) {
        void adminUpdateCustomerKycInCloud(
          targetUid,
          customerId,
          nextKyc,
          nextBankAccounts
        );
      }
      showToast(`ອັບເດດຂໍ້ມູນ KYC ແລະ ບັນຊີຂອງ ${customerId} ຮຽບຮ້ອຍແລ້ວ`);
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleApproveCustomerKyc = useCallback(
    (customerId: string) => {
      const targetCustomer = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      if (!targetCustomer || !targetCustomer.kyc) return;

      const nowStr = new Date().toLocaleString('lo-LA');
      const nowTs = Date.now();
      const targetUid = targetCustomer.firebaseUid;
      const approvedFullName =
        targetCustomer.kyc.fullName || targetCustomer.fullName;
      const approvedKyc: CustomerKycData = {
        ...targetCustomer.kyc,
        status: 'verified',
        locked: true,
        verifiedAt: nowStr,
        reviewedAt: nowStr,
        rejectionReason: undefined,
      };
      const lockedBanks: SavedBankAccount[] = [
        {
          id: `KYC-BNK-${customerId}`,
          bankId: targetCustomer.kyc.bankId,
          bankName: targetCustomer.kyc.bankName,
          accountName: targetCustomer.kyc.bankAccountName,
          accountNumber: targetCustomer.kyc.bankAccountNumber,
          createdAt: nowStr,
          lockedByKyc: true,
        },
      ];

      const approveNotification: AppNotification = {
        id: `KYC-APPROVED-${customerId}-${nowTs}`,
        groupKey: `kyc-status-${customerId}`,
        type: 'kyc_status',
        title: {
          th: 'ການຢືນຢັນຕົວຕົນ (KYC) ໄດ້ຮັບການອະນຸມັດແລ້ວ!',
          lo: 'ການຢືນຢັນຕົວຕົນ (KYC) ໄດ້ຮັບການອະນຸມັດແລ້ວ!',
          en: 'Identity Verification (KYC) Approved!',
          zh: '实名认证 (KYC) 已通过审核！',
        },
        body: {
          th: 'ແອັດມິນກວດສອບ ແລະ ອະນຸມັດເອກະສານຢືນຢັນຕົວຕົນຂອງທ່ານຮຽບຮ້ອຍແລ້ວ ບັນຊີທະນາຄານຂອງທ່ານຖືກຜູກຢ່າງປອດໄພ',
          lo: 'ແອັດມິນກວດສອບ ແລະ ອະນຸມັດເອກະສານຢືນຢັນຕົວຕົນຂອງທ່ານຮຽບຮ້ອຍແລ້ວ ບັນຊີທະນາຄານຂອງທ່ານຖືກຜູກຢ່າງປອດໄພ',
          en: 'Your KYC verification has been approved by Admin and your bank account is now securely verified.',
          zh: '管理员已审核通过您的实名认证，您的银行账户已安全绑定。',
        },
        createdAt: nowTs,
        updatedAt: nowTs,
        timeLabel: nowStr,
        read: false,
        count: 1,
        unreadCount: 1,
        target: { kind: 'kyc' },
      };

      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId
            ? {
                ...c,
                fullName: approvedFullName,
                kyc: approvedKyc,
                bankAccounts: lockedBanks,
              }
            : c
        )
      );

      // Persist immediately on Express server so refresh/re-login always sees verified status
      void adminUpdateCustomerOnServer(customerId, {
        fullName: approvedFullName,
        kyc: approvedKyc,
        bankAccounts: lockedBanks,
        notification: approveNotification,
      }).catch(() => {});

      // Broadcast real-time update to any open customer tabs
      broadcastLiveUpdate({
        type: 'customer_kyc_updated',
        customerId,
        fullName: approvedFullName,
        kyc: approvedKyc,
        bankAccounts: lockedBanks,
        notification: approveNotification,
      });

      if (firebaseUserRef.current) {
        void adminUpdateCustomerKycInCloud(
          targetUid,
          customerId,
          approvedKyc,
          lockedBanks,
          approveNotification
        ).catch(() => {});
      }

      void pushToCustomerPhone({
        customerId,
        phone: targetCustomer.phone,
        title: approveNotification.title.lo,
        body: approveNotification.body.lo,
        url: '/',
        tag: `kyc-${customerId}-approved`,
      });

      const customerEmailForKyc = (
        (targetCustomer as unknown as { email?: string }).email || ''
      )
        .trim()
        .toLowerCase();
      if (
        customerEmailForKyc &&
        !customerEmailForKyc.endsWith('@member.minishop.app')
      ) {
        void notifyCustomerApprovalEmail({
          recipientEmail: customerEmailForKyc,
          applicantType: 'kyc',
          customerName: approvedFullName,
          customerId,
          customerPhone: targetCustomer.phone,
          portalUrl: 'https://www.minishoplaos.net',
        });
      }
    },
    [broadcastLiveUpdate]
  );

  const handleRejectCustomerKyc = useCallback(
    (customerId: string, reason: string) => {
      const cleanReason = reason.trim();
      if (!cleanReason) return;
      const targetCustomer = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      if (!targetCustomer || !targetCustomer.kyc) return;

      const nowStr = new Date().toLocaleString('lo-LA');
      const nowTs = Date.now();
      const targetUid = targetCustomer.firebaseUid;
      const rejectedKyc: CustomerKycData = {
        ...targetCustomer.kyc,
        status: 'rejected',
        locked: false,
        reviewedAt: nowStr,
        rejectionReason: cleanReason,
      };

      const rejectNotification: AppNotification = {
        id: `KYC-REJECTED-${customerId}-${nowTs}`,
        groupKey: `kyc-status-${customerId}`,
        type: 'kyc_status',
        title: {
          th: 'ການຢືນຢັນຕົວຕົນ (KYC) ບໍ່ຜ່ານການອະນຸມັດ — ກະລຸນາແກ້ໄຂ',
          lo: 'ການຢືນຢັນຕົວຕົນ (KYC) ບໍ່ຜ່ານການອະນຸມັດ — ກະລຸນາແກ້ໄຂ',
          en: 'KYC Verification Rejected — Action Required',
          zh: '实名认证 (KYC) 未通过 — 请修改后重新提交',
        },
        body: {
          th: `ເຫດຜົນຈາກແອັດມິນ: ${cleanReason} (ແຕະເພື່ອເປີດໜ້າຢືນຢັນຕົວຕົນ ແລະ ແກ້ໄຂຂໍ້ມູນສົ່ງໃໝ່)`,
          lo: `ເຫດຜົນຈາກແອັດມິນ: ${cleanReason} (ແຕະເພື່ອເປີດໜ້າຢືນຢັນຕົວຕົນ ແລະ ແກ້ໄຂຂໍ້ມູນສົ່ງໃໝ່)`,
          en: `Admin reason: ${cleanReason} (Tap to open KYC verification and resubmit).`,
          zh: `管理员拒绝原因：${cleanReason}（点击前往实名认证页面修改并重新提交）`,
        },
        createdAt: nowTs,
        updatedAt: nowTs,
        timeLabel: nowStr,
        read: false,
        count: 1,
        unreadCount: 1,
        target: { kind: 'kyc' },
      };

      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId ? { ...c, kyc: rejectedKyc } : c
        )
      );

      void adminUpdateCustomerOnServer(customerId, {
        kyc: rejectedKyc,
        notification: rejectNotification,
      }).catch(() => {});

      broadcastLiveUpdate({
        type: 'customer_kyc_updated',
        customerId,
        kyc: rejectedKyc,
        notification: rejectNotification,
      });

      if (firebaseUserRef.current) {
        void adminUpdateCustomerKycInCloud(
          targetUid,
          customerId,
          rejectedKyc,
          undefined,
          rejectNotification
        ).catch(() => {});
      }

      void pushToCustomerPhone({
        customerId,
        phone: targetCustomer.phone,
        title: rejectNotification.title.lo,
        body: rejectNotification.body.lo,
        url: '/',
        tag: `kyc-${customerId}-rejected`,
      });
    },
    [broadcastLiveUpdate]
  );

  const handleSaveProductEdit = useCallback(
    (updated: Product) => {
      const nextProducts = productsRef.current.map((p) =>
        p.id === updated.id ? updated : p
      );
      setProducts(nextProducts);
      void syncAdminStorefrontToServer({ products: nextProducts });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveProductToCloud(updated).catch(() => {});
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastProductUpdated(updated.name)
      );
    },
    [language, showToast]
  );

  const handleAddProductToStore = useCallback(
    (newProduct: Product) => {
      const nextProducts = [newProduct, ...productsRef.current];
      setProducts(nextProducts);
      void syncAdminStorefrontToServer({ products: nextProducts });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveProductToCloud(newProduct).catch(() => {});
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastProductAdded(newProduct.name)
      );
    },
    [language, showToast]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      const target = productsRef.current.find((p) => p.id === productId);
      const nextProducts = productsRef.current.filter((p) => p.id !== productId);
      setProducts(nextProducts);
      void syncAdminStorefrontToServer({ products: nextProducts });
      if (isAppAdminUser(firebaseUserRef.current)) {
        deleteProductFromCloud(productId).catch(() => {});
      }
      showToast(
        target ? `ລົບສິນຄ້າ "${target.name}" ຮຽບຮ້ອຍແລ້ວ` : 'ລົບສິນຄ້າຮຽບຮ້ອຍແລ້ວ'
      );
    },
    [showToast]
  );

  const handleAdminCreateCustomer = useCallback(
    async (payload: AdminCreateCustomerPayload) => {
      const cleanName = payload.fullName.trim();
      const cleanPhone = normalizePhoneCanonical(payload.phone);
      const cleanPassword = payload.password.trim();

      // 1. Create on Express server (may be ephemeral on serverless, so also provision permanently in Firebase Auth below)
      let serverCreated: CustomerProfile | null = null;
      let serverError: unknown = null;
      try {
        serverCreated = await adminCreateCustomerOnServer(payload);
      } catch (err) {
        serverError = err;
      }

      // 2. Provision permanently in Firebase Authentication + Firestore (isolated secondary app — does NOT log out Admin!)
      const fbResult = await createFirebaseCustomerWithoutSwitchingSession({
        fullName: cleanName,
        phone: cleanPhone,
        password: cleanPassword,
        customerId: serverCreated?.customerId,
        language,
      });

      if (!serverCreated && !fbResult.ok) {
        throw (
          serverError instanceof Error
            ? serverError
            : new Error(fbResult.error || 'ບໍ່ສາມາດສ້າງບັນຊີລູກຄ້າໄດ້ ກະລຸນາລອງໃໝ່')
        );
      }

      const finalCustomer: CustomerProfile = serverCreated
        ? {
            ...serverCreated,
            firebaseUid: fbResult.firebaseUid || serverCreated.firebaseUid,
          }
        : {
            customerId: generateRandomNumericMemberId(),
            fullName: cleanName || 'Mini Shop Member',
            phone: fbResult.canonicalPhone || cleanPhone,
            password: '',
            firebaseUid: fbResult.firebaseUid,
            otpVerified: true,
            termsAccepted: true,
            termsAcceptedAt: new Date().toISOString(),
            registeredAt: new Date().toLocaleString('lo-LA'),
            addresses: [],
            bankAccounts: [],
          };

      if (deletedCustomerIdsRef.current.has(finalCustomer.customerId)) {
        deletedCustomerIdsRef.current.delete(finalCustomer.customerId);
        safeWriteStorage(
          DELETED_CUSTOMER_IDS_STORAGE_KEY,
          Array.from(deletedCustomerIdsRef.current),
          100_000
        );
      }

      saveLocalCustomerAuthRehydrate(finalCustomer, cleanPassword);

      setRegisteredCustomers((prev) => {
        const phoneKey = normalizePhoneCanonical(finalCustomer.phone);
        const filtered = prev.filter(
          (c) =>
            c.customerId !== finalCustomer.customerId &&
            (!phoneKey || normalizePhoneCanonical(c.phone) !== phoneKey)
        );
        return [finalCustomer, ...filtered];
      });
      showToast(
        fbResult.ok
          ? `ລົງທະບຽນລູກຄ້າ "${finalCustomer.fullName}" ສຳເລັດແລ້ວ (ບັນທຶກຖາວອນໃນ Cloud ແລ້ວ)`
          : `ລົງທະບຽນລູກຄ້າ "${finalCustomer.fullName}" ສຳເລັດແລ້ວ`
      );
    },
    [language, saveLocalCustomerAuthRehydrate, showToast]
  );

  const handleAdminUpdateCustomer = useCallback(
    async (customerId: string, payload: AdminUpdateCustomerPayload) => {
      const updated = await adminUpdateCustomerOnServer(customerId, payload);
      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId
            ? {
                ...c,
                ...updated,
                password: '',
              }
            : c
        )
      );
      if (isAppAdminUser(firebaseUserRef.current) && updated.firebaseUid) {
        saveUserProfileToCloud(updated.firebaseUid, updated).catch(() => {});
      }
      showToast(`ບັນທຶກການແກ້ໄຂຂໍ້ມູນລູກຄ້າ "${updated.fullName}" ຮຽບຮ້ອຍແລ້ວ`);
    },
    [showToast]
  );

  const handleToggleBlockCustomer = useCallback(
    async (customerId: string, blocked: boolean) => {
      const targetCustomer = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      if (
        blocked &&
        (customerId === PRIMARY_ADMIN_MEMBER_ID ||
          isPrimaryOwnerCustomer(targetCustomer))
      ) {
        showToast('ບັນຊີຫຼັກ Admin-2005 ຖືກລັອກ ບໍ່ສາມາດລຶບ ຫຼື ບລັອກໄດ້');
        return;
      }
      let updated: CustomerProfile | null = null;
      let serverError: unknown = null;
      try {
        updated = await adminToggleCustomerBlockOnServer(customerId, blocked, {
          phone: targetCustomer?.phone,
          fullName: targetCustomer?.fullName,
          firebaseUid: targetCustomer?.firebaseUid,
        });
      } catch (err) {
        serverError = err;
      }

      let cloudUpdated = false;
      if (isAppAdminUser(firebaseUserRef.current)) {
        try {
          cloudUpdated = await adminSetCustomerBlockedInCloud(
            targetCustomer?.firebaseUid,
            customerId,
            blocked,
            targetCustomer?.kyc
          );
        } catch {
          cloudUpdated = false;
        }
      }

      if (!updated && !cloudUpdated && serverError) {
        throw serverError;
      }

      const blockedAtValue = blocked
        ? updated?.blockedAt || new Date().toLocaleString('lo-LA')
        : undefined;
      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId
            ? {
                ...c,
                ...(updated || {}),
                blocked,
                blockedAt: blockedAtValue,
              }
            : c
        )
      );
      broadcastLiveUpdate({
        type: 'customer_blocked',
        customerId,
        blocked,
      });
      showToast(
        blocked
          ? `ບລັອກບັນຊີລູກຄ້າ ${customerId} ຮຽບຮ້ອຍແລ້ວ`
          : `ປົດບລັອກບັນຊີລູກຄ້າ ${customerId} ຮຽບຮ້ອຍແລ້ວ`
      );
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleDeleteCustomer = useCallback(
    async (customerId: string) => {
      const targetCustomer = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      if (
        customerId === PRIMARY_ADMIN_MEMBER_ID ||
        isPrimaryOwnerCustomer(targetCustomer)
      ) {
        showToast('ບັນຊີຫຼັກ Admin-2005 ຖືກລັອກ ບໍ່ສາມາດລຶບ ຫຼື ບລັອກໄດ້');
        return;
      }
      await Promise.allSettled([
        adminDeleteCustomerOnServer(customerId),
        deleteCustomerFromCloud(targetCustomer?.firebaseUid, customerId),
      ]);
      if (targetCustomer?.phone) {
        removeLocalCustomerAuthRehydrate(targetCustomer.phone);
      }
      deletedCustomerIdsRef.current.add(customerId);
      safeWriteStorage(
        DELETED_CUSTOMER_IDS_STORAGE_KEY,
        Array.from(deletedCustomerIdsRef.current),
        100_000
      );
      setRegisteredCustomers((prev) =>
        prev.filter((c) => c.customerId !== customerId)
      );
      setSheetCustomers((prev) =>
        prev.filter((c) => c.customerId !== customerId)
      );
      showToast(`ລຶບບັນຊີລູກຄ້າ ${customerId} ຮຽບຮ້ອຍແລ້ວ`);
    },
    [removeLocalCustomerAuthRehydrate, showToast]
  );

  const handleBulkDeleteCustomers = useCallback(
    async (
      customerIds: string[],
      password: string
    ): Promise<{ affected: number }> => {
      const targets = customerIds
        .map((id) => ({
          id,
          record: registeredCustomersRef.current.find((c) => c.customerId === id),
        }))
        .filter(
          ({ id, record }) =>
            Boolean(id) &&
            id !== PRIMARY_ADMIN_MEMBER_ID &&
            id !== 'super_admin' &&
            !isPrimaryOwnerCustomer(record)
        );
      if (targets.length === 0) {
        return { affected: 0 };
      }
      const targetIds = targets.map((t) => t.id);
      const res = await adminBulkCustomersActionOnServer({
        action: 'delete',
        customerIds: targetIds,
        password,
      });
      await Promise.allSettled(
        targets.map(({ id, record }) =>
          deleteCustomerFromCloud(record?.firebaseUid, id)
        )
      );
      const deletedSet = new Set(targetIds);
      targets.forEach(({ id, record }) => {
        if (record?.phone) {
          removeLocalCustomerAuthRehydrate(record.phone);
        }
        deletedCustomerIdsRef.current.add(id);
      });
      safeWriteStorage(
        DELETED_CUSTOMER_IDS_STORAGE_KEY,
        Array.from(deletedCustomerIdsRef.current),
        100_000
      );
      setRegisteredCustomers((prev) =>
        prev.filter((c) => !deletedSet.has(c.customerId))
      );
      setSheetCustomers((prev) =>
        prev.filter((c) => !deletedSet.has(c.customerId))
      );
      return { affected: Math.max(res.affected || 0, targetIds.length) };
    },
    [removeLocalCustomerAuthRehydrate]
  );

  const handleExportFinanceReportToGoogleSheets = useCallback(
    async (payload: GoogleSheetsExportPayload) => {
      const token = getAccessToken();
      if (!token) {
        throw new Error(
          'ກະລຸນາເຂົ້າສູ່ລະບົບ Google ໃນແຖບ Google Workspace ກ່ອນສົ່ງອອກໄປ Google Sheets'
        );
      }
      if (!workspaceConfig.spreadsheetId) {
        throw new Error(
          'ຍັງບໍ່ໄດ້ເຊື່ອມຕໍ່ Google Sheets — ກະລຸນາສ້າງ ຫຼື ເຊື່ອມຕໍ່ Sheet ໃນແຖບ Google Workspace ກ່ອນ'
        );
      }
      const res = await exportFinanceReportToSheet(
        token,
        workspaceConfig.spreadsheetId,
        {
          reportTitle: payload.title,
          dateRangeLabel: payload.dateRangeLabel,
          categoryLabel: payload.categoryLabel,
          headers: payload.headers,
          rows: payload.rows,
          summaryRows: payload.summaryRows,
          spreadsheetTitle: payload.spreadsheetTitle,
          sheetTabName: payload.sheetTabName,
          rowStatuses: payload.rowStatuses,
          productSalesRows: payload.productSalesRows,
        }
      );
      showToast('ສົ່ງອອກລາຍງານໄປ Google Sheets ສຳເລັດແລ້ວ');
      return { spreadsheetUrl: res.spreadsheetUrl };
    },
    [showToast, workspaceConfig.spreadsheetId]
  );

  const handleAdminSetOrderOutcome = useCallback(
    (orderId: string, outcome: 'completed' | 'cancelled', note?: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const locale =
        language === 'th'
          ? 'th-TH'
          : language === 'en'
          ? 'en-US'
          : language === 'zh'
          ? 'zh-CN'
          : 'lo-LA';
      const timestampLabel = new Date().toLocaleString(locale);
      const updatedOrder: OrderRecord | null = targetOrder
        ? outcome === 'completed'
          ? {
              ...targetOrder,
              paymentStatus: 'ຈ່າຍແລ້ວ',
              paymentApprovalState: 'approved',
              fulfillmentStage: 'delivered',
              trackingStatus: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
              paidAt: targetOrder.paidAt || timestampLabel,
              deliveredAt: timestampLabel,
              cancelledAt: undefined,
              adminStatusNote: note || targetOrder.adminStatusNote,
            }
          : {
              ...targetOrder,
              paymentStatus: 'ຍົກເລີກແລ້ວ',
              fulfillmentStage: 'cancelled',
              cancelledAt: timestampLabel,
              deliveredAt: undefined,
              adminStatusNote: note || targetOrder.adminStatusNote,
            }
        : null;

      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId && updatedOrder ? updatedOrder : o))
      );

      if (updatedOrder) {
        void syncAdminOrderToServer(updatedOrder);
        const outcomeTitle =
          outcome === 'completed'
            ? {
                th: `จัดส่งสำเร็จแล้ว #${orderId}`,
                lo: `ຈັດສົ່ງສຳເລັດແລ້ວ #${orderId}`,
                en: `Order Delivered #${orderId}`,
                zh: `订单已送达 #${orderId}`,
              }
            : {
                th: `ออเดอร์ #${orderId} ถูกยกเลิกโดยแอดมิน`,
                lo: `ອໍເດີ້ #${orderId} ຖືກຍົກເລີກໂດຍແອັດມິນ`,
                en: `Order #${orderId} Cancelled by Admin`,
                zh: `订单 #${orderId} 已被管理员取消`,
              };
        const outcomeBody =
          outcome === 'completed'
            ? {
                th: 'สินค้าจัดส่งถึงมือลูกค้าเรียบร้อยแล้ว แตะเพื่อดูประวัติการสั่งซื้อและรีวิวสินค้า',
                lo: 'ສິນຄ້າຈັດສົ່ງເຖິງມືລູກຄ້າຮຽບຮ້ອຍແລ້ວ ແຕະເພື່ອເບິ່ງປະຫວັດ ແລະ ຣີວິວສິນຄ້າ',
                en: 'Your order has been delivered. Tap to view order history and leave a review.',
                zh: '您的订单已送达，点击查看历史订单并评价。',
              }
            : {
                th: note
                  ? `สถานะถูกแก้ไขเป็นยกเลิก (${note})`
                  : `สถานะคำสั่งซื้อถูกแก้ไขเป็นยกเลิกเรียบร้อยแล้ว`,
                lo: note
                  ? `ສະຖານະຖືກແກ້ໄຂເປັນຍົກເລີກ (${note})`
                  : `ສະຖານະຄຳສັ່ງຊື້ຖືກແກ້ໄຂເປັນຍົກເລີກແລ້ວ`,
                en: note
                  ? `Order status updated to cancelled (${note}).`
                  : `Order status has been updated to cancelled.`,
                zh: note
                  ? `订单状态已更正为已取消（${note}）。`
                  : `订单状态已更正为已取消。`,
              };
        const matchedCustomerForOutcome = registeredCustomersRef.current.find(
          (c) => c.customerId === updatedOrder.customerId
        );
        void pushToCustomerPhone({
          customerId: updatedOrder.customerId,
          phone: matchedCustomerForOutcome?.phone || updatedOrder.customerPhone,
          title: outcomeTitle.lo,
          body: outcomeBody.lo,
          url: '/',
          tag: `order-${orderId}-${outcome === 'completed' ? 'delivered' : 'cancelled'}`,
        });
        if (isAppAdminUser(firebaseUserRef.current)) {
          saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder)
            .then((ownerUid) => {
              const nowMs = Date.now();
              void pushNotificationToCustomerCloud(
                ownerUid || undefined,
                updatedOrder.customerId,
                {
                  id: `order-outcome-${outcome}-${orderId}-${nowMs}`,
                  groupKey: `order-outcome-${outcome}-${orderId}`,
                  type: outcome === 'completed' ? 'order_status' : 'order_cancelled',
                  title: outcomeTitle,
                  body: outcomeBody,
                  count: 1,
                  unreadCount: 1,
                  createdAt: nowMs,
                  updatedAt: nowMs,
                  timeLabel: new Date(nowMs).toLocaleTimeString('lo-LA', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  read: false,
                  target: { kind: 'cart_tab', tab: 'history', orderId },
                }
              );
            })
            .catch(() => {});
        }
      }

      const token = getAccessToken();
      if (token && workspaceConfig.spreadsheetId && outcome === 'completed') {
        updateOrderTrackingInSheet(
          token,
          workspaceConfig.spreadsheetId,
          orderId,
          'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ'
        ).catch(() => {
          // ignore sheet sync error
        });
      }
      // Note: Do NOT pop up self-notification/toast on Admin screen when Admin updates order outcome
    },
    [language, workspaceConfig.spreadsheetId]
  );

  const handleResetCustomerPassword = useCallback(
    (customerId: string, newPassword: string) => {
      const target = registeredCustomersRef.current.find(
        (c) => c.customerId === customerId
      );
      if (target) {
        saveLocalCustomerAuthRehydrate(target, newPassword);
      }
      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === customerId ? { ...c, password: newPassword } : c
        )
      );
      void resetCustomerPasswordOnServer(customerId, newPassword);
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastPasswordReset(customerId)
      );
    },
    [language, saveLocalCustomerAuthRehydrate, showToast]
  );

  const handleGoogleLogin = useCallback(async () => {
    setIsLoggingInGoogle(true);
    setWorkspaceFeedback(null);
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUser(user);
      setWorkspaceConfig((prev) => ({
        ...prev,
        notifyEmail: prev.notifyEmail || user.email || '',
      }));
      if (workspaceConfig.spreadsheetId) {
        await refreshSheetData(accessToken, workspaceConfig.spreadsheetId);
      }
      setWorkspaceFeedback({
        type: 'success',
        message: `ເຊື່ອມຕໍ່ Google Workspace (${user.email}) ສຳເລັດ`,
      });
    } catch (err) {
      setWorkspaceFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ Google Workspace ໄດ້',
      });
    } finally {
      setIsLoggingInGoogle(false);
    }
  }, [refreshSheetData, workspaceConfig.spreadsheetId]);

  const handleGoogleLogout = useCallback(async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setWorkspaceFeedback(null);
  }, []);

  const handleCreateNewSheet = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setWorkspaceFeedback({
        type: 'error',
        message: 'ກະລຸນາເຊື່ອມຕໍ່ Google ກ່ອນ',
      });
      return;
    }
    setIsSheetBusy(true);
    setWorkspaceFeedback(null);
    try {
      const meta = await createMiniShopSpreadsheet(token);
      setWorkspaceConfig((prev) => ({
        ...prev,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
      }));
      await writeProductsToSheet(token, meta.spreadsheetId, products);
      setWorkspaceFeedback({
        type: 'success',
        message: `ສ້າງສະເປຣດຊີດ "${meta.title}" ສຳເລັດແລ້ວ`,
      });
    } catch (err) {
      setWorkspaceFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ບໍ່ສາມາດສ້າງ Google Sheet ໄດ້',
      });
    } finally {
      setIsSheetBusy(false);
    }
  }, [products]);

  const handleConnectExistingSheet = useCallback(
    async (rawInput: string) => {
      const token = getAccessToken();
      if (!token) {
        setWorkspaceFeedback({
          type: 'error',
          message: 'ກະລຸນາເຊື່ອມຕໍ່ Google ກ່ອນ',
        });
        return;
      }
      const parsedId = parseSpreadsheetId(rawInput);
      if (!parsedId) {
        setWorkspaceFeedback({
          type: 'error',
          message: 'ລິ້ງ ຫຼື Spreadsheet ID ບໍ່ຖືກຕ້ອງ',
        });
        return;
      }
      setIsSheetBusy(true);
      setWorkspaceFeedback(null);
      try {
        const meta = await ensureMiniShopStructure(token, parsedId);
        setWorkspaceConfig((prev) => ({
          ...prev,
          spreadsheetId: meta.spreadsheetId,
          spreadsheetTitle: meta.title,
          spreadsheetUrl: meta.spreadsheetUrl,
        }));
        await refreshSheetData(token, meta.spreadsheetId);
        setWorkspaceFeedback({
          type: 'success',
          message: `ເຊື່ອມຕໍ່ສະເປຣດຊີດ "${meta.title}" ສຳເລັດແລ້ວ`,
        });
      } catch (err) {
        setWorkspaceFeedback({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'ບໍ່ສາມາດເຊື່ອມຕໍ່ Google Sheet ໄດ້',
        });
      } finally {
        setIsSheetBusy(false);
      }
    },
    [refreshSheetData]
  );

  const handlePullProductsFromSheet = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !workspaceConfig.spreadsheetId) {
      setWorkspaceFeedback({
        type: 'error',
        message: 'ກະລຸນາເຊື່ອມຕໍ່ Google Sheet ກ່ອນ',
      });
      return;
    }
    setIsSheetBusy(true);
    try {
      const remoteProducts = await fetchProductsFromSheet(
        token,
        workspaceConfig.spreadsheetId
      );
      if (remoteProducts.length > 0) {
        setProducts(remoteProducts);
        setWorkspaceFeedback({
          type: 'success',
          message: `ດຶງຂໍ້ມູນສິນຄ້າ ${remoteProducts.length} ລາຍການຈາກ Sheet ແລ້ວ`,
        });
      }
    } catch (err) {
      setWorkspaceFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ບໍ່ສາມາດດຶງຂໍ້ມູນຈາກ Sheet ໄດ້',
      });
    } finally {
      setIsSheetBusy(false);
    }
  }, [workspaceConfig.spreadsheetId]);

  const handleRefreshSheetData = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !workspaceConfig.spreadsheetId) return;
    setIsSheetBusy(true);
    try {
      await refreshSheetData(token, workspaceConfig.spreadsheetId);
      setWorkspaceFeedback({
        type: 'success',
        message: 'ອັບເດດຂໍ້ມູນຈາກ Google Sheet ແລ້ວ',
      });
    } finally {
      setIsSheetBusy(false);
    }
  }, [refreshSheetData, workspaceConfig.spreadsheetId]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setWorkspaceConfig((prev) => ({
          ...prev,
          notifyEmail: prev.notifyEmail || user.email || '',
        }));
        if (workspaceConfig.spreadsheetId) {
          refreshSheetData(token, workspaceConfig.spreadsheetId);
        }
      },
      (user) => {
        setGoogleUser(user);
      }
    );
    return () => unsubscribe();
  }, [refreshSheetData, workspaceConfig.spreadsheetId]);

  // Restore 7-day server-verified Admin Mode session on load (strict single-admin whitelist + Gmail Magic Link auto-login)
  const initialEmailDeepLinkRef = useRef(emailDeepLink);
  useEffect(() => {
    let active = true;
    fetchAdminSession()
      .then((session) => {
        if (!active) return;
        const valid = isValidWhitelistedAdminSession(session);
        setAdminSession(valid ? session : { authenticated: false });
        const validPlatformAdmin =
          valid && getEffectiveSessionRole(session) !== 'shop_owner';
        const validShopOwner =
          valid &&
          getEffectiveSessionRole(session) === 'shop_owner' &&
          Boolean(session.storeId);
        if (isAdminPortal) {
          setIsCheckingAdminPortalSession(false);
          if (validPlatformAdmin) {
            setActiveView('admin');
            setIsRestoringSession(false);
            void hydrateAdminFullSnapshot().catch(() => {});
          }
          return;
        }
        if (isShopPortal) {
          setIsCheckingShopPortalSession(false);
          if (validShopOwner) {
            setActiveView('admin');
            setIsRestoringSession(false);
            void hydrateAdminFullSnapshot().catch(() => {});
          }
          return;
        }
        if (valid && initialEmailDeepLinkRef.current) {
          setActiveView('admin');
          setIsRestoringSession(false);
          void hydrateAdminFullSnapshot().catch(() => {});
        }
      })
      .catch(() => {
        if (active && isAdminPortal) {
          setIsCheckingAdminPortalSession(false);
        }
        if (active && isShopPortal) {
          setIsCheckingShopPortalSession(false);
        }
      });
    return () => {
      active = false;
    };
  }, [hydrateAdminFullSnapshot, isAdminPortal, isShopPortal]);

  // Execute One-Click Approve / Reject / View deep-link from Gmail once Admin session & data are ready
  useEffect(() => {
    if (!emailDeepLink || emailDeepLink.applied || !adminSession.authenticated) {
      return;
    }

    const entityType = emailDeepLink.entityType || 'order';
    const targetId = emailDeepLink.orderId;

    if (entityType === 'kyc') {
      if (emailDeepLink.action === 'view') {
        setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
        showToast(
          targetId
            ? `ເຂົ້າສູ່ລະບົບແອັດມິນອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດຂໍ້ມູນ KYC (${targetId})`
            : 'ເຂົ້າສູ່ລະບົບແອັດມິນອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດໜ້າກວດສອບ KYC'
        );
        return;
      }
      if (!targetId) {
        setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
        return;
      }
      const foundCustomer = registeredCustomers.find(
        (c) => c.customerId === targetId
      );
      if (!foundCustomer) {
        setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
        showToast(
          emailDeepLink.action === 'approve'
            ? `✅ ອະນຸມັດ KYC (${targetId}) ຈາກອີເມວສຳເລັດແລ້ວ`
            : `❌ ປະຕິເສດ KYC (${targetId}) ຈາກອີເມວສຳເລັດແລ້ວ`
        );
        return;
      }
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      if (emailDeepLink.action === 'approve') {
        if (foundCustomer.kyc?.status !== 'verified') {
          handleApproveCustomerKyc(targetId);
        } else {
          showToast(`✅ ອະນຸມັດ KYC (${targetId}) ຈາກອີເມວສຳເລັດແລ້ວ`);
        }
      } else if (emailDeepLink.action === 'reject') {
        if (foundCustomer.kyc?.status !== 'rejected') {
          handleRejectCustomerKyc(
            targetId,
            'ປະຕິເສດໂດຍແອັດມິນຜ່ານອີເມວ — ກະລຸນາກວດສອບ ແລະ ສົ່ງເອກະສານໃໝ່'
          );
        } else {
          showToast(`❌ ປະຕິເສດ KYC (${targetId}) ຈາກອີເມວສຳເລັດແລ້ວ`);
        }
      }
      return;
    }

    if (entityType === 'shop_application') {
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      if (emailDeepLink.action === 'approve') {
        showToast(
          'ເຂົ້າສູ່ລະບົບແອັດມິນອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດຄຳຂໍສະໝັກເປີດຮ້ານຄ້າເພື່ອກົດອະນຸມັດ'
        );
      } else if (emailDeepLink.action === 'reject') {
        showToast('❌ ປະຕິເສດຄຳຂໍສະໝັກເປີດຮ້ານຄ້າຈາກອີເມວສຳເລັດແລ້ວ');
      } else {
        showToast(
          'ເຂົ້າສູ່ລະບົບແອັດມິນອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດລາຍລະອຽດຄຳຂໍເປີດຮ້ານຄ້າ'
        );
      }
      return;
    }

    if (entityType === 'store_chat') {
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      const roleLabel =
        adminSession.role === 'shop_owner' ? 'ເຈົ້າຂອງຮ້ານ' : 'ແອັດມິນ';
      showToast(
        `ເຂົ້າສູ່ລະບົບ${roleLabel}ອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດໜ້າແຊັດລູກຄ້າ`
      );
      return;
    }

    if (entityType === 'support') {
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      if (emailDeepLink.action === 'approve') {
        showToast('✅ ຢືນຢັນຮັບເລື່ອງຂໍ້ຄວາມລູກຄ້າແລ້ວ — ກຳລັງເປີດໜ້າແຊັດສູນບໍລິການ');
      } else if (emailDeepLink.action === 'reject') {
        showToast('❌ ປະຕິເສດ/ປິດຄຳຂໍຕິດຕໍ່ລູກຄ້າແລ້ວ');
      } else {
        showToast(
          'ເຂົ້າສູ່ລະບົບແອັດມິນອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດໜ້າແຊັດສູນບໍລິການ'
        );
      }
      return;
    }

    // Default entityType === 'order'
    const actorLabel =
      adminSession.role === 'shop_owner' ? 'ເຈົ້າຂອງຮ້ານ' : 'ແອັດມິນ';
    if (emailDeepLink.action === 'view') {
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      showToast(
        targetId
          ? `ເຂົ້າສູ່ລະບົບ${actorLabel}ອັດຕະໂນມັດແລ້ວ — ກຳລັງເປີດອໍເດີ້ #${targetId}`
          : `ເຂົ້າສູ່ລະບົບ${actorLabel}ອັດຕະໂນມັດແລ້ວ`
      );
      return;
    }

    if (!targetId) {
      setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));
      return;
    }

    const foundOrder = orders.find((o) => o.orderId === targetId);
    if (!foundOrder) return;

    setEmailDeepLink((prev) => (prev ? { ...prev, applied: true } : prev));

    if (emailDeepLink.action === 'approve') {
      if (foundOrder.paymentStatus !== 'ຈ່າຍແລ້ວ') {
        handleConfirmBankPaymentReceived(targetId);
      } else {
        showToast(`✅ ອະນຸມັດການຊຳລະເງິນ #${targetId} ຈາກອີເມວສຳເລັດແລ້ວ`);
      }
    } else if (emailDeepLink.action === 'reject') {
      if (foundOrder.paymentApprovalState !== 'rejected') {
        handleRejectBankPayment(targetId);
      } else {
        showToast(`❌ ປະຕິເສດການຊຳລະເງິນ #${targetId} ຈາກອີເມວສຳເລັດແລ້ວ`);
      }
    }
  }, [
    emailDeepLink,
    adminSession.authenticated,
    adminSession.role,
    orders,
    registeredCustomers,
    handleConfirmBankPaymentReceived,
    handleRejectBankPayment,
    handleApproveCustomerKyc,
    handleRejectCustomerKyc,
    showToast,
  ]);

  // Enforce 7-day (1 week) Admin / Shop Owner session expiration & Auto Logout
  useEffect(() => {
    if (!adminSession.authenticated || !adminSession.expiresAt) return;

    const handleAdminExpired = () => {
      void logoutAdminAccount();
      setAdminSession({ authenticated: false });
      if (!isAdminPortal && !isShopPortal && activeViewRef.current === 'admin') {
        setActiveView('home');
      }
      setToastMessage(
        isShopPortal
          ? language === 'th'
            ? 'ครบกำหนดสถานะเข้าสู่ระบบร้านค้า 7 วันแล้ว ระบบออกจากระบบอัตโนมัติ กรุณาเข้าสู่ระบบใหม่'
            : language === 'en'
            ? 'Your 7-day Shop Owner session has expired. Please sign in again.'
            : language === 'zh'
            ? '商家登录状态已满 7 天，系统已自动退出，请重新登录'
            : 'ຄົບກຳນົດການເຂົ້າລະບົບຮ້ານຄ້າ 7 ວັນແລ້ວ ລະບົບອອກອັດຕະໂນມັດ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່'
          : language === 'th'
          ? 'ครบกำหนดโหมดแอดมิน 7 วันแล้ว ระบบออกจากระบบอัตโนมัติ กรุณายืนยันตัวตนแอดมินใหม่'
          : language === 'en'
          ? 'Your 7-day Admin Mode session has expired. Please sign in again.'
          : language === 'zh'
          ? '管理员模式已满 7 天，系统已自动退出，请重新登录验证'
          : 'ຄົບກຳນົດໂໝດແອັດມິນ 7 ວັນແລ້ວ ລະບົບອອກອັດຕະໂນມັດ ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນໃໝ່'
      );
    };

    const checkExpiry = () => {
      if (!isValidWhitelistedAdminSession(adminSession)) {
        handleAdminExpired();
      }
    };

    const revalidateWithServer = async () => {
      if (!isValidWhitelistedAdminSession(adminSession)) {
        handleAdminExpired();
        return;
      }
      const fresh = await fetchAdminSession();
      if (!isValidWhitelistedAdminSession(fresh)) {
        handleAdminExpired();
      } else {
        setAdminSession(fresh);
      }
    };

    checkExpiry();
    const msRemaining = Math.max(0, adminSession.expiresAt - Date.now());
    const exactTimeoutId =
      msRemaining <= 2_147_483_647
        ? window.setTimeout(checkExpiry, msRemaining + 500)
        : null;
    const intervalId = window.setInterval(checkExpiry, 30 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void revalidateWithServer();
      }
    };
    window.addEventListener('focus', revalidateWithServer);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (exactTimeoutId !== null) window.clearTimeout(exactTimeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', revalidateWithServer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [adminSession, isAdminPortal, isShopPortal, language]);

  // Strict guard: Customer storefront never renders embedded Admin view (handled by dedicated Admin/Shop portals)
  useEffect(() => {
    if (isAdminPortal || isShopPortal) return;
    if (activeView === 'admin' && currentCustomer) {
      setActiveView('home');
    }
  }, [activeView, currentCustomer, isAdminPortal, isShopPortal]);

  const handleAdminLoginSuccess = useCallback(
    (session: AdminSessionState) => {
      if (!isValidWhitelistedAdminSession(session)) {
        setAdminSession({ authenticated: false });
        return;
      }
      setAdminSession(session);
      setIsAdminShopRegOpen(false);
      if (!isAdminPortal && !isShopPortal) {
        setViewHistory((prev) => [...prev, activeViewRef.current]);
      }
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const isMerchantSession =
        isShopPortal || getEffectiveSessionRole(session) === 'shop_owner';
      showToast(
        isMerchantSession
          ? language === 'th'
            ? `เข้าสู่ระบบร้านค้าสำเร็จ (${session.storeName || session.adminId || ''})`
            : language === 'en'
            ? `Signed in to Shop Portal (${session.storeName || session.adminId || ''})`
            : language === 'zh'
            ? `已登录商家后台 (${session.storeName || session.adminId || ''})`
            : `ເຂົ້າສູ່ລະບົບຮ້ານຄ້າສຳເລັດ (${session.storeName || session.adminId || ''})`
          : language === 'th'
          ? `เข้าสู่โหมดแอดมินสำเร็จ (${session.adminId || ''})`
          : language === 'en'
          ? `Signed in to Admin Mode (${session.adminId || ''})`
          : language === 'zh'
          ? `已进入管理员模式 (${session.adminId || ''})`
          : `ເຂົ້າສູ່ໂໝດແອັດມິນສຳເລັດ (${session.adminId || ''})`
      );
    },
    [isAdminPortal, isShopPortal, language, showToast]
  );

  const handleLogoutAdminMode = useCallback(async () => {
    await logoutAdminAccount();
    setAdminSession({ authenticated: false });
    if (!isAdminPortal && !isShopPortal) {
      setActiveView('profile');
    }
    showToast(
      isShopPortal
        ? language === 'th'
          ? 'ออกจากระบบร้านค้าแล้ว'
          : language === 'en'
          ? 'Signed out of Shop Portal'
          : language === 'zh'
          ? '已退出商家后台'
          : 'ອອກຈາກລະບົບຮ້ານຄ້າແລ້ວ'
        : language === 'th'
        ? 'ออกจากโหมดแอดมินแล้ว'
        : language === 'en'
        ? 'Signed out of Admin Mode'
        : language === 'zh'
        ? '已退出管理员模式'
        : 'ອອກຈາກໂໝດແອັດມິນແລ້ວ'
    );
  }, [isAdminPortal, isShopPortal, language, showToast]);

  // Dedicated Rider Portal (rider.minishoplaos.net / /rider) isolated session lifecycle
  useEffect(() => {
    if (!isRiderPortal) return;
    let active = true;
    setIsCheckingRiderPortalSession(true);
    fetchRiderSession()
      .then((session) => {
        if (!active) return;
        const valid = isValidRiderSession(session);
        setRiderSession(valid ? session : { authenticated: false });
        setIsRestoringSession(false);
        setIsCheckingRiderPortalSession(false);
      })
      .catch(() => {
        if (!active) return;
        setRiderSession({ authenticated: false });
        setIsRestoringSession(false);
        setIsCheckingRiderPortalSession(false);
      });
    return () => {
      active = false;
    };
  }, [isRiderPortal]);

  useEffect(() => {
    if (!isRiderPortal || !riderSession.authenticated || !riderSession.expiresAt) return;

    const handleRiderExpired = () => {
      void logoutRiderAccount();
      setRiderSession({ authenticated: false });
      setToastMessage(
        language === 'th'
          ? 'ครบกำหนดสถานะเข้าสู่ระบบไรเดอร์ 7 วันแล้ว กรุณาเข้าสู่ระบบใหม่'
          : language === 'en'
          ? 'Your 7-day Rider session has expired. Please sign in again.'
          : language === 'zh'
          ? '骑手登录状态已满 7 天，请重新登录'
          : 'ຄົບກຳນົດການເຂົ້າລະບົບໄຣເດີ້ 7 ວັນແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່'
      );
    };

    const checkExpiry = () => {
      if (!isValidRiderSession(riderSession)) {
        handleRiderExpired();
      }
    };

    const revalidate = async () => {
      if (!isValidRiderSession(riderSession)) {
        handleRiderExpired();
        return;
      }
      const fresh = await fetchRiderSession();
      if (!isValidRiderSession(fresh)) {
        handleRiderExpired();
      } else {
        setRiderSession(fresh);
      }
    };

    checkExpiry();
    const intervalId = window.setInterval(checkExpiry, 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void revalidate();
      }
    };
    window.addEventListener('focus', revalidate);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', revalidate);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isRiderPortal, language, riderSession]);

  const handleRiderLoginSuccess = useCallback(
    (session: RiderSessionState) => {
      if (!isValidRiderSession(session)) {
        setRiderSession({ authenticated: false });
        return;
      }
      setRiderSession(session);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        language === 'th'
          ? `เข้าสู่ระบบไรเดอร์สำเร็จ (${session.displayName || session.riderId || ''})`
          : language === 'en'
          ? `Signed in to Rider Portal (${session.displayName || session.riderId || ''})`
          : language === 'zh'
          ? `已登录骑手端 (${session.displayName || session.riderId || ''})`
          : `ເຂົ້າສູ່ລະບົບໄຣເດີ້ສຳເລັດ (${session.displayName || session.riderId || ''})`
      );
    },
    [language, showToast]
  );

  const handleLogoutRider = useCallback(async () => {
    await logoutRiderAccount();
    setRiderSession({ authenticated: false });
    showToast(
      language === 'th'
        ? 'ออกจากระบบไรเดอร์แล้ว'
        : language === 'en'
        ? 'Signed out of Rider Portal'
        : language === 'zh'
        ? '已退出骑手端'
        : 'ອອກຈາກລະບົບໄຣເດີ້ແລ້ວ'
    );
  }, [language, showToast]);

  const handleAdminEmailApprovalSuccess = useCallback(
    (
      session: AdminSessionState,
      summary: { gmailSent: boolean; sheetSaved: boolean; spreadsheetUrl?: string }
    ) => {
      setPendingAdminApproval(null);
      setAdminSession(session);
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const extra =
        summary.sheetSaved && summary.gmailSent
          ? ' (ບັນທຶກ Gmail + Google Sheets ແລ້ວ)'
          : summary.sheetSaved
            ? ' (ບັນທຶກ Google Sheets ແລ້ວ)'
            : summary.gmailSent
              ? ' (ບັນທຶກ Gmail ແລ້ວ)'
              : '';
      showToast(`ອະນຸມັດສິດແອັດມິນ ${session.adminId || ''} ຮຽບຮ້ອຍແລ້ວ${extra}`);
    },
    [showToast]
  );

  // Strict body scroll lock whenever any menu, cart drawer, or modal is open
  // Prevents background main page from scrolling when touching/swiping inside overlays
  const hasOpenOverlay =
    isDrawerOpen ||
    isCartOpen ||
    Boolean(selectedProduct) ||
    Boolean(activeStoreChat) ||
    Boolean(receiptOrderId) ||
    isScanModalOpen ||
    showAuthGate ||
    Boolean(pendingAdminApproval) ||
    showPostLoginTerms ||
    showSplashAd ||
    Boolean(pendingConfirm);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    if (!hasOpenOverlay) return;

    const currentScrollY = window.scrollY;
    lockedScrollYRef.current = currentScrollY;
    isBodyLockedRef.current = true;

    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const viewWhenLocked = activeViewRef.current;

    // Lock background page scroll WITHOUT setting document.body.style.position = 'fixed'
    // (position:fixed on body breaks touch scrolling and clips/freezes modals on iOS & Android mobile browsers)
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      isBodyLockedRef.current = false;

      if (activeViewRef.current !== viewWhenLocked) {
        window.requestAnimationFrame(() => {
          if (activeViewRef.current === 'home') {
            window.scrollTo(0, homeScrollYRef.current);
          } else {
            window.scrollTo(0, 0);
          }
        });
      }
    };
  }, [hasOpenOverlay]);

  const navigateTo = useCallback(
    (nextView: PostLoginView) => {
      if (activeView === 'home' && nextView !== 'home') {
        homeScrollYRef.current = isBodyLockedRef.current
          ? lockedScrollYRef.current
          : window.scrollY;
      }

      if (nextView === 'home') {
        setViewHistory([]);
        setActiveView('home');
        if (!isBodyLockedRef.current) {
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: homeScrollYRef.current, behavior: 'auto' });
          });
        }
      } else if (nextView !== activeView) {
        setViewHistory((prev) => [...prev, activeView]);
        setActiveView(nextView);
        if (!isBodyLockedRef.current) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      } else if (!isBodyLockedRef.current) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeView]
  );

  const handleGoBack = useCallback(() => {
    if (receiptOrderId) {
      setReceiptOrderId(null);
      return;
    }
    if (isCartOpen) {
      setIsCartOpen(false);
      return;
    }
    if (isScanModalOpen) {
      setIsScanModalOpen(false);
      return;
    }
    if (selectedProduct) {
      setSelectedProduct(null);
      return;
    }
    if (isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    if (viewHistory.length > 0) {
      const previous = viewHistory[viewHistory.length - 1];
      setViewHistory((prev) => prev.slice(0, -1));
      setActiveView(previous);
      window.requestAnimationFrame(() => {
        window.scrollTo({
          top: previous === 'home' ? homeScrollYRef.current : 0,
          behavior: 'auto',
        });
      });
      return;
    }
    if (activeView !== 'home') {
      setActiveView('home');
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: homeScrollYRef.current, behavior: 'auto' });
      });
      return;
    }
    if (
      catalogSearchQuery ||
      catalogCategory !== 'all' ||
      catalogCollection !== 'all'
    ) {
      setCatalogSearchQuery('');
      setCatalogCategory('all');
      setCatalogCollection('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [
    receiptOrderId,
    isCartOpen,
    isScanModalOpen,
    selectedProduct,
    isDrawerOpen,
    viewHistory,
    activeView,
    catalogSearchQuery,
    catalogCategory,
    catalogCollection,
  ]);

  const handleClaimCoupon = useCallback(() => {
    if (couponUsed) {
      showToast('ທ່ານໄດ້ໃຊ້ສິດຄູປອງ 15% ສຳລັບອໍເດີ້ທຳອິດແລ້ວ');
      return;
    }
    if (!welcomeCouponClaimed) {
      setWelcomeCouponClaimed(true);
      showToast('ເກັບຄູປອງຫຼຸດ 15% (WELCOME15) ສຳເລັດ! ຈະຫຼຸດອັດຕະໂນມັດໃນກະຕ່າ');
    } else {
      setCartHubTab('cart');
      setCartInitialStep('cart');
      setIsCartOpen(true);
    }
  }, [couponUsed, welcomeCouponClaimed, showToast]);

  // Cart Actions
  const addToCart = (
    product: Product,
    variant: ProductVariant,
    quantity = 1,
    selectedSize?: ProductSize,
    sourceRect?: DOMRect,
    skipFlyAnimation = false,
    selectedBrand?: string,
    selectedCustomOptions?: Record<string, string>,
    customOptionsPriceDelta?: number
  ) => {
    if (!currentCustomer || product.stock <= 0) return;
    const resolvedSize =
      selectedSize || product.sizes?.[1] || product.sizes?.[0];
    const resolvedBrand =
      selectedBrand || product.brandOptions?.[0] || undefined;
    const cleanCustomOptions =
      selectedCustomOptions && Object.keys(selectedCustomOptions).length > 0
        ? selectedCustomOptions
        : undefined;
    const cleanCustomDelta =
      typeof customOptionsPriceDelta === 'number' && customOptionsPriceDelta > 0
        ? customOptionsPriceDelta
        : 0;
    const targetKey = getCartItemKey({
      product,
      variant,
      selectedSize: resolvedSize,
      selectedBrand: resolvedBrand,
      selectedCustomOptions: cleanCustomOptions,
    });
    setPendingPaymentOrderId(null);
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => getCartItemKey(item) === targetKey
      );
      if (existingIndex >= 0) {
        return prev.map((item, idx) =>
          idx === existingIndex
            ? {
                ...item,
                quantity: Math.min(product.stock, item.quantity + quantity),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          variant,
          selectedSize: resolvedSize,
          selectedBrand: resolvedBrand,
          selectedCustomOptions: cleanCustomOptions,
          customOptionsPriceDelta:
            cleanCustomDelta > 0 ? cleanCustomDelta : undefined,
          quantity: Math.min(product.stock, quantity),
        },
      ];
    });

    if (!skipFlyAnimation && typeof window !== 'undefined') {
      const pdpCartRect = document
        .getElementById('pdp-cart-button')
        ?.getBoundingClientRect();
      const navCartRect = document
        .getElementById('navbar-cart-button')
        ?.getBoundingClientRect();
      const cartBtnRect =
        pdpCartRect && pdpCartRect.width > 0 && pdpCartRect.height > 0
          ? pdpCartRect
          : navCartRect;
      const startX = sourceRect
        ? sourceRect.left + sourceRect.width / 2
        : window.innerWidth / 2;
      const startY = sourceRect
        ? sourceRect.top + sourceRect.height / 2
        : window.innerHeight * 0.55;
      const endX = cartBtnRect
        ? cartBtnRect.left + cartBtnRect.width / 2
        : window.innerWidth - 36;
      const endY = cartBtnRect
        ? cartBtnRect.top + cartBtnRect.height / 2
        : 32;

      const flyId = `fly-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setFlyingCartItems((prev) => [
        ...prev,
        {
          id: flyId,
          image: variant.image || product.image,
          startX,
          startY,
          endX,
          endY,
          quantity,
        },
      ]);

      window.setTimeout(() => {
        setLastCartAddedQty(quantity);
        setCartPulseKey((k) => k + 1);
      }, 700);

      window.setTimeout(() => {
        setFlyingCartItems((prev) => prev.filter((item) => item.id !== flyId));
      }, 780);
    }

    showToast(`ເພີ່ມ "${product.name}" ໃສ່ກະຕ່າແລ້ວ`);
  };

  const handleBuyNow = (
    product: Product,
    variant: ProductVariant,
    quantity = 1,
    selectedSize?: ProductSize,
    selectedBrand?: string,
    selectedCustomOptions?: Record<string, string>,
    customOptionsPriceDelta?: number
  ) => {
    if (!currentCustomer) return;
    const resolvedSize =
      selectedSize || product.sizes?.[1] || product.sizes?.[0];
    const resolvedBrand =
      selectedBrand || product.brandOptions?.[0] || undefined;
    const cleanCustomOptions =
      selectedCustomOptions && Object.keys(selectedCustomOptions).length > 0
        ? selectedCustomOptions
        : undefined;
    addToCart(
      product,
      variant,
      quantity,
      resolvedSize,
      undefined,
      true,
      resolvedBrand,
      cleanCustomOptions,
      customOptionsPriceDelta
    );
    setPendingPaymentOrderId(null);
    setCartFocusItemKey(
      getCartItemKey({
        product,
        variant,
        selectedSize: resolvedSize,
        selectedBrand: resolvedBrand,
        selectedCustomOptions: cleanCustomOptions,
      })
    );
    setCartHubTab('cart');
    setCartInitialStep('checkout');
    setIsCartOpen(true);
  };

  const updateCartQuantity = (
    productId: string,
    variantId: string,
    sizeId: string | undefined,
    delta: number,
    selectedBrand?: string
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.product.id === productId &&
            item.variant.id === variantId &&
            item.selectedSize?.id === sizeId &&
            (selectedBrand === undefined ||
              (item.selectedBrand || '') === (selectedBrand || ''))
          ) {
            const nextQty = Math.min(item.product.stock, item.quantity + delta);
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const handleUpdateCartItemVariant = (
    oldKey: string,
    updates: {
      variant?: ProductVariant;
      selectedSize?: ProductSize;
      selectedBrand?: string;
    }
  ) => {
    setCart((prev) => {
      const targetIdx = prev.findIndex((i) => getCartItemKey(i) === oldKey);
      if (targetIdx < 0) return prev;
      const target = prev[targetIdx];
      const updatedItem: CartItem = {
        ...target,
        variant: updates.variant ?? target.variant,
        selectedSize:
          updates.selectedSize !== undefined
            ? updates.selectedSize
            : target.selectedSize,
        selectedBrand:
          updates.selectedBrand !== undefined
            ? updates.selectedBrand
            : target.selectedBrand,
      };
      const newKey = getCartItemKey(updatedItem);
      const duplicateIdx = prev.findIndex(
        (i, idx) => idx !== targetIdx && getCartItemKey(i) === newKey
      );
      if (duplicateIdx >= 0) {
        return prev
          .map((item, idx) => {
            if (idx === duplicateIdx) {
              return {
                ...item,
                quantity: Math.min(
                  item.product.stock,
                  item.quantity + updatedItem.quantity
                ),
              };
            }
            return idx === targetIdx ? null : item;
          })
          .filter((item): item is CartItem => item !== null);
      }
      return prev.map((item, idx) => (idx === targetIdx ? updatedItem : item));
    });
    showToast('ອັບເດດຕົວເລືອກສິນຄ້າໃນກະຕ່າແລ້ວ');
  };

  const removeCartItem = (
    productId: string,
    variantId: string,
    sizeId?: string,
    selectedBrand?: string
  ) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.product.id === productId &&
            item.variant.id === variantId &&
            item.selectedSize?.id === sizeId &&
            (selectedBrand === undefined ||
              (item.selectedBrand || '') === (selectedBrand || ''))
          )
      )
    );
  };

  const hasCustomerAcceptedTerms = useCallback(
    (customer: CustomerProfile) => {
      if (customer.termsAccepted === true) return true;
      const keys = buildTermsAcceptedKeys(customer);
      return (
        keys.some((k) => termsAcceptedCustomerIds.includes(k)) ||
        isCustomerTermsAcceptedLocally(customer)
      );
    },
    [isCustomerTermsAcceptedLocally, termsAcceptedCustomerIds]
  );

  // Show the Terms acceptance modal ONLY once for new members who have explicitly unaccepted terms (termsAccepted === false)
  useEffect(() => {
    if (!currentCustomer || showAuthGate || isRestoringSession) {
      return;
    }
    if (hasCustomerAcceptedTerms(currentCustomer)) {
      setShowPostLoginTerms(false);
      return;
    }
    if (currentCustomer.termsAccepted === false) {
      setShowPostLoginTerms(true);
    }
  }, [currentCustomer, showAuthGate, isRestoringSession, hasCustomerAcceptedTerms]);

  const normalizePhoneCanonical = useCallback((raw: string): string => {
    const digits = raw
      .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50))
      .replace(/[໐-໙]/g, (ch) => String(ch.charCodeAt(0) - 0x0ed0))
      .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
      .replace(/\D/g, '');
    if (!digits) return '';
    if (/^008560?[23]0\d{7,8}$/.test(digits)) {
      return digits.replace(/^008560?/, '0');
    }
    if (/^8560?[23]0\d{7,8}$/.test(digits)) {
      return digits.replace(/^8560?/, '0');
    }
    if (/^20\d{8}$/.test(digits)) return `0${digits}`;
    if (/^30\d{7}$/.test(digits)) return `0${digits}`;
    return digits;
  }, []);

  const computeSaltedDigest = useCallback(
    async (salt: string, secret: string): Promise<string> => {
      const input = `${salt}:${secret}`;
      if (typeof window !== 'undefined' && window.crypto?.subtle) {
        try {
          const encoded = new TextEncoder().encode(input);
          const buf = await window.crypto.subtle.digest('SHA-256', encoded);
          const hex = Array.from(new Uint8Array(buf))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
          return `sha256:${salt}:${hex}`;
        } catch {
          // fallback below on non-secure HTTP contexts
        }
      }
      // Deterministic FNV-1a 64-bit fallback when SubtleCrypto is unavailable on plain HTTP
      let h1 = 0x811c9dc5;
      let h2 = 0x811c9dc5;
      for (let i = 0; i < input.length; i += 1) {
        const ch = input.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= ch + i;
        h2 = Math.imul(h2, 0x01000193);
      }
      const hex =
        (h1 >>> 0).toString(16).padStart(8, '0') +
        (h2 >>> 0).toString(16).padStart(8, '0');
      return `localhash:${salt}:${hex}`;
    },
    []
  );

  const hashLocalPassword = useCallback(
    async (password: string): Promise<string> => {
      const saltBytes = new Uint8Array(8);
      if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(saltBytes);
      } else {
        for (let i = 0; i < saltBytes.length; i += 1) {
          saltBytes[i] = Math.floor(Math.random() * 256);
        }
      }
      const salt = Array.from(saltBytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return computeSaltedDigest(salt, password);
    },
    [computeSaltedDigest]
  );

  const verifyLocalPassword = useCallback(
    async (stored: string, candidate: string): Promise<boolean> => {
      if (!stored || !candidate) return false;
      if (stored.startsWith('sha256:') || stored.startsWith('localhash:')) {
        const parts = stored.split(':');
        if (parts.length !== 3) return false;
        const [scheme, salt] = parts;
        const recomputed = await computeSaltedDigest(salt, candidate);
        if (recomputed === stored) return true;
        if (scheme === 'localhash') {
          const input = `${salt}:${candidate}`;
          let h1 = 0x811c9dc5;
          let h2 = 0x811c9dc5;
          for (let i = 0; i < input.length; i += 1) {
            const ch = input.charCodeAt(i);
            h1 ^= ch;
            h1 = Math.imul(h1, 0x01000193);
            h2 ^= ch + i;
            h2 = Math.imul(h2, 0x01000193);
          }
          const hex =
            (h1 >>> 0).toString(16).padStart(8, '0') +
            (h2 >>> 0).toString(16).padStart(8, '0');
          return `localhash:${salt}:${hex}` === stored;
        }
        return false;
      }
      // Legacy accounts created in the initial version
      return stored === candidate || stored.trim() === candidate.trim();
    },
    [computeSaltedDigest]
  );

  const withShortTimeout = useCallback(
    async <T,>(promise: Promise<T>, timeoutMs = 4500): Promise<T> => {
      let timerId: number | undefined;
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timerId = window.setTimeout(
          () => reject(new Error('SERVER_TIMEOUT')),
          timeoutMs
        );
      });
      try {
        return await Promise.race([promise, timeoutPromise]);
      } finally {
        if (timerId !== undefined) window.clearTimeout(timerId);
      }
    },
    []
  );

  // Customer Auth & Cloud Firestore Handlers (Centralized Cross-Device Firebase Auth + Firestore)
  const handleCompleteRegistration = async (data: {
    fullName: string;
    phone: string;
    password: string;
    avatarUrl?: string;
  }) => {
    const cleanPhone = normalizePhoneCanonical(data.phone);
    const cleanPassword = data.password.trim();
    const cleanName = data.fullName.trim();
    setBlockedAuthNotice(null);

    if (
      registeredCustomersRef.current.some(
        (c) => normalizePhoneCanonical(c.phone) === cleanPhone && c.blocked
      )
    ) {
      setBlockedAuthNotice(BLOCKED_ACCOUNT_ERROR_LAO);
      throw new Error(BLOCKED_ACCOUNT_ERROR_LAO);
    }

    isPhoneAuthInProgressRef.current = true;
    try {
      let fbRegResult: Awaited<ReturnType<typeof registerWithPhoneAndPassword>> | null = null;
      let fbRegError: unknown = null;
      try {
        fbRegResult = await registerWithPhoneAndPassword({
          fullName: cleanName,
          phone: cleanPhone,
          password: cleanPassword,
          language,
        });
      } catch (err) {
        fbRegError = err;
        // If Firebase Auth still holds an old ghost record from a previously deleted member:
        // 1) Try signing in with the exact password they just provided;
        // 2) Otherwise fall back to Express server registration so re-registration is never deadlocked.
        try {
          fbRegResult = await loginWithPhoneAndPassword({
            phone: cleanPhone,
            password: cleanPassword,
            language,
          });
        } catch {
          fbRegResult = null;
        }
      }

      if (!fbRegResult) {
        try {
          const serverSnap = await registerCustomerOnServer({
            fullName: cleanName,
            phone: cleanPhone,
            password: cleanPassword,
            avatarUrl: data.avatarUrl,
            language,
          });
          if (serverSnap.blocked || serverSnap.profile?.blocked) {
            const msg = serverSnap.error || BLOCKED_ACCOUNT_ERROR_LAO;
            setBlockedAuthNotice(msg);
            throw new Error(msg);
          }
          if (serverSnap.authenticated && serverSnap.profile) {
            const srvProfile = serverSnap.profile;
            if (adminSession.authenticated && !isAdminPhoneNumber(cleanPhone)) {
              void logoutAdminAccount();
              setAdminSession({ authenticated: false });
            }
            saveLocalCustomerAuthRehydrate(srvProfile, cleanPassword);
            hydrateCustomerSessionSnapshot(serverSnap, {
              isExplicitLogin: true,
              isBackgroundPoll: false,
            });
            setViewHistory([]);
            setActiveView('home');
            setIsDrawerOpen(false);
            setShowAuthGate(false);
            setShowSplashAd(false);
            setIsRestoringSession(false);

            const regTermsAccepted = hasCustomerAcceptedTerms(srvProfile);
            if (!regTermsAccepted) {
              setTermsSessionKey((k) => k + 1);
              setShowPostLoginTerms(true);
            } else {
              markCustomerTermsAcceptedLocally(srvProfile);
              setShowPostLoginTerms(false);
            }

            showToast(`ລົງທະບຽນສຳເລັດ! ຍິນດີຕ້ອນຮັບ ${srvProfile.fullName}`);
            return;
          }
        } catch (srvErr) {
          if (isBlockedAccountError(srvErr)) {
            const msg =
              srvErr instanceof Error && srvErr.message.includes('ບລັອກ')
                ? srvErr.message
                : BLOCKED_ACCOUNT_ERROR_LAO;
            setBlockedAuthNotice(msg);
            throw new Error(msg);
          }
          throw srvErr instanceof Error
            ? srvErr
            : fbRegError instanceof Error
            ? fbRegError
            : new Error('ບໍ່ສາມາດລົງທະບຽນໄດ້ ກະລຸນາລອງໃໝ່');
        }
        throw fbRegError instanceof Error
          ? fbRegError
          : new Error('ບໍ່ສາມາດລົງທະບຽນໄດ້ ກະລຸນາລອງໃໝ່');
      }

      const { user, canonicalPhone } = fbRegResult;
      hadFirebaseUserRef.current = true;

      const isPhoneAdmin = isAdminPhoneNumber(canonicalPhone);
      const uniqueCustomerId = isPhoneAdmin
        ? PRIMARY_ADMIN_MEMBER_ID
        : generateRandomNumericMemberId();
      const initialProfile: CustomerProfile = {
        customerId: uniqueCustomerId,
        fullName: cleanName || (isPhoneAdmin ? 'Admin' : 'Mini Shop Member'),
        phone: canonicalPhone,
        password: '',
        avatarUrl: data.avatarUrl,
        otpVerified: true,
        termsAccepted: false,
        registeredAt: new Date().toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
      };
      const initialWorkspace = {
        cart: [],
        welcomeCouponClaimed: false,
        language,
        notifications: [],
      };

      let profile: CustomerProfile = initialProfile;
      let workspace: {
        cart: CartItem[];
        welcomeCouponClaimed: boolean;
        language: AppLanguage;
        notifications: AppNotification[];
      } = initialWorkspace;
      try {
        const hydrated = await ensureAndLoadUserCloudAccount(
          user,
          initialProfile,
          initialWorkspace
        );
        profile = hydrated.profile;
        workspace = hydrated.workspace;
      } catch {
        // Firebase Auth already succeeded; fall back gracefully to local/server profile instead of blocking registration
        profile = { ...initialProfile, firebaseUid: user.uid };
        workspace = initialWorkspace;
      }

      if (profile.blocked) {
        await logoutGoogle().catch(() => {});
        await logoutCustomerOnServer().catch(() => {});
        setBlockedAuthNotice(BLOCKED_ACCOUNT_ERROR_LAO);
        throw new Error(BLOCKED_ACCOUNT_ERROR_LAO);
      }

      const regTermsAccepted = hasCustomerAcceptedTerms({
        ...profile,
        firebaseUid: user.uid,
      });
      const resolvedRegProfile: CustomerProfile = regTermsAccepted
        ? {
            ...profile,
            firebaseUid: user.uid,
            termsAccepted: true,
            termsAcceptedAt: profile.termsAcceptedAt || new Date().toISOString(),
          }
        : { ...profile, firebaseUid: user.uid };

      // Strictly verify with server before allowing entry (blocks re-registration of blocked phones)
      const bridgeResult = await establishServerCustomerBridge(
        user,
        resolvedRegProfile
      );
      if (bridgeResult.blocked) {
        throw new Error(bridgeResult.error || BLOCKED_ACCOUNT_ERROR_LAO);
      }

      if (adminSession.authenticated && !isPhoneAdmin) {
        void logoutAdminAccount();
        setAdminSession({ authenticated: false });
      }

      saveLocalCustomerAuthRehydrate(resolvedRegProfile, cleanPassword);

      isHydratingRemoteRef.current = true;
      setFirebaseUser(user);
      firebaseUserRef.current = user;
      setRegisteredCustomers((prev) => {
        const phoneKey = normalizePhoneCanonical(resolvedRegProfile.phone);
        const filtered = prev.filter(
          (c) =>
            c.customerId !== resolvedRegProfile.customerId &&
            (!phoneKey || normalizePhoneCanonical(c.phone) !== phoneKey)
        );
        return [resolvedRegProfile, ...filtered];
      });
      setCurrentCustomerId(resolvedRegProfile.customerId);
      setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
      setCart(workspace.cart);
      setWelcomeCouponClaimed(workspace.welcomeCouponClaimed);
      setLanguage(
        workspace.language === 'lo' ||
          workspace.language === 'th' ||
          workspace.language === 'en' ||
          workspace.language === 'zh'
          ? workspace.language
          : 'lo'
      );
      setNotifications(workspace.notifications);
      setViewHistory([]);
      setActiveView('home');
      setIsDrawerOpen(false);
      setShowAuthGate(false);
      setShowSplashAd(false);

      if (!regTermsAccepted) {
        setTermsSessionKey((k) => k + 1);
        setShowPostLoginTerms(true);
      } else {
        markCustomerTermsAcceptedLocally(resolvedRegProfile);
        setShowPostLoginTerms(false);
      }
      window.setTimeout(() => {
        isHydratingRemoteRef.current = false;
      }, 60);

      void registerCustomerOnServer({
        fullName: resolvedRegProfile.fullName,
        phone: canonicalPhone,
        password: cleanPassword,
        avatarUrl: resolvedRegProfile.avatarUrl,
      }).catch(() => {});
      setIsRestoringSession(false);

      showToast(`ລົງທະບຽນສຳເລັດ! ຍິນດີຕ້ອນຮັບ ${resolvedRegProfile.fullName}`);

      if (getAccessToken() && googleUser) {
        setPendingConfirm({ kind: 'save-customer', customer: resolvedRegProfile });
      }
    } finally {
      isPhoneAuthInProgressRef.current = false;
    }
  };

  const handleLoginWithCredentials = async (phone: string, password: string) => {
    const cleanPhone = normalizePhoneCanonical(phone);
    const cleanPassword = password.trim();
    setBlockedAuthNotice(null);

    if (
      registeredCustomersRef.current.some(
        (c) => normalizePhoneCanonical(c.phone) === cleanPhone && c.blocked
      )
    ) {
      setBlockedAuthNotice(BLOCKED_ACCOUNT_ERROR_LAO);
      throw new Error(BLOCKED_ACCOUNT_ERROR_LAO);
    }

    isPhoneAuthInProgressRef.current = true;
    try {
      let fbLoginResult: Awaited<ReturnType<typeof loginWithPhoneAndPassword>> | null = null;
      let fbLoginError: unknown = null;
      try {
        fbLoginResult = await loginWithPhoneAndPassword({
          phone: cleanPhone,
          password: cleanPassword,
          language,
        });
      } catch (err) {
        fbLoginError = err;
      }

      // Fallback to Express server login (handles Admin-created, password-reset, re-registered, and cold-container accounts)
      if (!fbLoginResult) {
        const localRehydrate = getLocalCustomerAuthRehydrate(cleanPhone);
        const matchingFallback =
          localRehydrate && localRehydrate.password === cleanPassword
            ? localRehydrate
            : undefined;
        try {
          const serverSnap = await loginCustomerOnServer({
            phone: cleanPhone,
            password: cleanPassword,
            ...(matchingFallback ? { localFallbackProfile: matchingFallback } : {}),
          });
          if (serverSnap.blocked || serverSnap.profile?.blocked) {
            const msg = serverSnap.error || BLOCKED_ACCOUNT_ERROR_LAO;
            setBlockedAuthNotice(msg);
            throw new Error(msg);
          }
          if (serverSnap.authenticated && serverSnap.profile) {
            const srvProfile = serverSnap.profile;
            if (
              adminSession.authenticated &&
              adminSession.adminId &&
              srvProfile.customerId !== adminSession.adminId
            ) {
              void logoutAdminAccount();
              setAdminSession({ authenticated: false });
            }
            saveLocalCustomerAuthRehydrate(srvProfile, cleanPassword);
            hydrateCustomerSessionSnapshot(serverSnap, {
              isExplicitLogin: true,
              isBackgroundPoll: false,
            });
            setViewHistory([]);
            setActiveView('home');
            setIsDrawerOpen(false);
            setShowAuthGate(false);
            setShowSplashAd(false);
            setIsRestoringSession(false);

            // Silently migrate this account into Firebase Auth if not yet present
            void createFirebaseCustomerWithoutSwitchingSession({
              fullName: srvProfile.fullName,
              phone: srvProfile.phone || cleanPhone,
              password: cleanPassword,
              customerId: srvProfile.customerId,
              language,
            }).catch(() => {});

            showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${srvProfile.fullName})`);
            return;
          }
        } catch (srvErr) {
          if (isBlockedAccountError(srvErr)) {
            const msg =
              srvErr instanceof Error && srvErr.message.includes('ບລັອກ')
                ? srvErr.message
                : BLOCKED_ACCOUNT_ERROR_LAO;
            setBlockedAuthNotice(msg);
            throw new Error(msg);
          }
        }
        throw fbLoginError instanceof Error
          ? fbLoginError
          : new Error('ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບ ຫຼື ລົງທະບຽນໃໝ່');
      }

      const { user, canonicalPhone } = fbLoginResult;
      hadFirebaseUserRef.current = true;

      const existingLocalMatch = registeredCustomersRef.current.find(
        (c) => normalizePhoneCanonical(c.phone) === canonicalPhone
      );
      const localRehydrateProfile = getLocalCustomerAuthRehydrate(canonicalPhone);
      const isPhoneAdmin = isAdminPhoneNumber(canonicalPhone);
      const fallbackProfile: CustomerProfile = existingLocalMatch
        ? {
            ...existingLocalMatch,
            phone: canonicalPhone,
            firebaseUid: user.uid,
            password: '',
          }
        : localRehydrateProfile
        ? {
            ...localRehydrateProfile,
            phone: canonicalPhone,
            firebaseUid: user.uid,
            password: '',
          }
        : {
            customerId: isPhoneAdmin
              ? PRIMARY_ADMIN_MEMBER_ID
              : generateRandomNumericMemberId(),
            fullName: isPhoneAdmin
              ? user.displayName || 'Admin'
              : user.displayName || 'Mini Shop Member',
            phone: canonicalPhone,
            password: '',
            avatarUrl: user.photoURL || undefined,
            otpVerified: true,
            termsAccepted: false,
            registeredAt: new Date().toLocaleString('lo-LA'),
            addresses: [],
            bankAccounts: [],
          };
      const fallbackWorkspace = {
        cart: [] as CartItem[],
        welcomeCouponClaimed: false,
        language,
        notifications: [] as AppNotification[],
      };

      const applyResolvedLoginProfile = (
        resolvedProfile: CustomerProfile,
        resolvedWorkspace: typeof fallbackWorkspace
      ) => {
        if (resolvedProfile.blocked) {
          forceLogoutBlockedCustomer(
            BLOCKED_ACCOUNT_ERROR_LAO,
            resolvedProfile.customerId
          );
          return;
        }
        const termsOk = hasCustomerAcceptedTerms({
          ...resolvedProfile,
          firebaseUid: user.uid,
        });
        const finalProfile: CustomerProfile = termsOk
          ? {
              ...resolvedProfile,
              firebaseUid: user.uid,
              termsAccepted: true,
              termsAcceptedAt:
                resolvedProfile.termsAcceptedAt || new Date().toISOString(),
            }
          : { ...resolvedProfile, firebaseUid: user.uid };

        saveLocalCustomerAuthRehydrate(finalProfile, cleanPassword);
        isHydratingRemoteRef.current = true;
        setRegisteredCustomers((prev) => {
          const phoneKey = normalizePhoneCanonical(finalProfile.phone);
          const filtered = prev.filter(
            (c) =>
              c.customerId !== finalProfile.customerId &&
              (!phoneKey || normalizePhoneCanonical(c.phone) !== phoneKey)
          );
          return [finalProfile, ...filtered];
        });
        setCurrentCustomerId(finalProfile.customerId);
        if (resolvedWorkspace.cart.length > 0) setCart(resolvedWorkspace.cart);
        if (resolvedWorkspace.welcomeCouponClaimed) {
          setWelcomeCouponClaimed(true);
        }
        if (
          resolvedWorkspace.language === 'lo' ||
          resolvedWorkspace.language === 'th' ||
          resolvedWorkspace.language === 'en' ||
          resolvedWorkspace.language === 'zh'
        ) {
          setLanguage(resolvedWorkspace.language);
        }
        if (resolvedWorkspace.notifications.length > 0) {
          setNotifications(resolvedWorkspace.notifications);
        }
        if (termsOk) {
          markCustomerTermsAcceptedLocally(finalProfile);
          setShowPostLoginTerms(false);
        } else {
          setTermsSessionKey((k) => k + 1);
          setShowPostLoginTerms(true);
        }
        window.setTimeout(() => {
          isHydratingRemoteRef.current = false;
        }, 60);
      };

      // Run Firestore cloud load and Express server session bridge CONCURRENTLY
      const cloudPromise = ensureAndLoadUserCloudAccount(
        user,
        fallbackProfile,
        fallbackWorkspace
      ).catch(() => ({
        profile: { ...fallbackProfile, firebaseUid: user.uid },
        workspace: fallbackWorkspace,
      }));
      const bridgePromise = establishServerCustomerBridge(
        user,
        fallbackProfile
      ).catch(() => ({ blocked: false as const }));

      const fallbackTermsAccepted = hasCustomerAcceptedTerms({
        ...fallbackProfile,
        firebaseUid: user.uid,
      });
      const fastCapMs = fallbackTermsAccepted ? 350 : 800;

      const settled = await Promise.race([
        Promise.all([cloudPromise, bridgePromise]).then(([cloud, bridge]) => ({
          done: true as const,
          cloud,
          bridge,
        })),
        new Promise<{ done: false }>((resolve) =>
          window.setTimeout(() => resolve({ done: false }), fastCapMs)
        ),
      ]);

      if (settled.done) {
        if (settled.cloud.profile.blocked || settled.bridge.blocked) {
          await logoutGoogle().catch(() => {});
          await logoutCustomerOnServer().catch(() => {});
          const msg =
            (settled.bridge.blocked && settled.bridge.error) ||
            BLOCKED_ACCOUNT_ERROR_LAO;
          setBlockedAuthNotice(msg);
          throw new Error(msg);
        }

        if (
          adminSession.authenticated &&
          adminSession.adminId &&
          settled.cloud.profile.customerId !== adminSession.adminId
        ) {
          void logoutAdminAccount();
          setAdminSession({ authenticated: false });
        }

        const loginTermsAccepted = hasCustomerAcceptedTerms({
          ...settled.cloud.profile,
          firebaseUid: user.uid,
        });
        const resolvedLoginProfile: CustomerProfile = loginTermsAccepted
          ? {
              ...settled.cloud.profile,
              firebaseUid: user.uid,
              termsAccepted: true,
              termsAcceptedAt:
                settled.cloud.profile.termsAcceptedAt ||
                new Date().toISOString(),
            }
          : { ...settled.cloud.profile, firebaseUid: user.uid };

        saveLocalCustomerAuthRehydrate(resolvedLoginProfile, cleanPassword);

        isHydratingRemoteRef.current = true;
        setFirebaseUser(user);
        firebaseUserRef.current = user;
        setRegisteredCustomers((prev) => {
          const phoneKey = normalizePhoneCanonical(resolvedLoginProfile.phone);
          const filtered = prev.filter(
            (c) =>
              c.customerId !== resolvedLoginProfile.customerId &&
              (!phoneKey || normalizePhoneCanonical(c.phone) !== phoneKey)
          );
          return [resolvedLoginProfile, ...filtered];
        });
        setCurrentCustomerId(resolvedLoginProfile.customerId);
        setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
        setCart(settled.cloud.workspace.cart);
        setWelcomeCouponClaimed(settled.cloud.workspace.welcomeCouponClaimed);
        setLanguage(
          settled.cloud.workspace.language === 'lo' ||
            settled.cloud.workspace.language === 'th' ||
            settled.cloud.workspace.language === 'en' ||
            settled.cloud.workspace.language === 'zh'
            ? settled.cloud.workspace.language
            : 'lo'
        );
        setNotifications(settled.cloud.workspace.notifications);
        setViewHistory([]);
        setActiveView('home');
        setIsDrawerOpen(false);
        setShowAuthGate(false);
        setShowSplashAd(false);

        if (loginTermsAccepted) {
          markCustomerTermsAcceptedLocally(resolvedLoginProfile);
          setShowPostLoginTerms(false);
          if (settled.cloud.profile.termsAccepted !== true) {
            syncProfileMutation(resolvedLoginProfile);
          }
        } else {
          setTermsSessionKey((k) => k + 1);
          setShowPostLoginTerms(true);
        }
        window.setTimeout(() => {
          isHydratingRemoteRef.current = false;
        }, 60);

        setIsRestoringSession(false);
        showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${resolvedLoginProfile.fullName})`);
        return;
      }

      // Fast path: enter Home immediately (~<1s) using verified Firebase user & cached profile,
      // then seamlessly hydrate fresh cloud data & strictly enforce blocked status once ready
      if (
        adminSession.authenticated &&
        adminSession.adminId &&
        fallbackProfile.customerId !== adminSession.adminId
      ) {
        void logoutAdminAccount();
        setAdminSession({ authenticated: false });
      }

      saveLocalCustomerAuthRehydrate(fallbackProfile, cleanPassword);
      isHydratingRemoteRef.current = true;
      setFirebaseUser(user);
      firebaseUserRef.current = user;
      setRegisteredCustomers((prev) => {
        const phoneKey = normalizePhoneCanonical(fallbackProfile.phone);
        const filtered = prev.filter(
          (c) =>
            c.customerId !== fallbackProfile.customerId &&
            (!phoneKey || normalizePhoneCanonical(c.phone) !== phoneKey)
        );
        return [fallbackProfile, ...filtered];
      });
      setCurrentCustomerId(fallbackProfile.customerId);
      setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
      setViewHistory([]);
      setActiveView('home');
      setIsDrawerOpen(false);
      setShowAuthGate(false);
      setShowSplashAd(false);
      if (fallbackTermsAccepted) {
        setShowPostLoginTerms(false);
      }
      setIsRestoringSession(false);
      showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${fallbackProfile.fullName})`);

      void Promise.all([cloudPromise, bridgePromise]).then(([cloud, bridge]) => {
        if (bridge.blocked || cloud.profile.blocked) {
          forceLogoutBlockedCustomer(
            (bridge.blocked && bridge.error) || BLOCKED_ACCOUNT_ERROR_LAO,
            cloud.profile.customerId
          );
          return;
        }
        applyResolvedLoginProfile(cloud.profile, cloud.workspace);
      });
    } finally {
      isPhoneAuthInProgressRef.current = false;
    }
  };

  const handleGetKnownRegisteredPhoneProfile = useCallback(
    (rawPhone: string): Partial<CustomerProfile> | null => {
      const cleanPhone = normalizePhoneForAuth(rawPhone);
      if (!cleanPhone) return null;
      const rehydrated = getLocalCustomerAuthRehydrate(cleanPhone);
      if (rehydrated) {
        return {
          customerId: rehydrated.customerId,
          fullName: rehydrated.fullName,
          phone: rehydrated.phone,
          registeredAt: rehydrated.registeredAt,
        };
      }
      const existing = registeredCustomersRef.current.find(
        (c) => normalizePhoneForAuth(c.phone) === cleanPhone
      );
      return existing || null;
    },
    [getLocalCustomerAuthRehydrate]
  );

  const handleForgotPasswordResetSuccess = useCallback(
    (profile: CustomerProfile, newPassword: string) => {
      saveLocalCustomerAuthRehydrate(profile, newPassword);
      setRegisteredCustomers((prev) =>
        deduplicateCustomerProfiles([profile, ...prev])
      );
      showToast('ປ່ຽນລະຫັດຜ່ານໃໝ່ສຳເລັດແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍລະຫັດຜ່ານໃໝ່');
    },
    [saveLocalCustomerAuthRehydrate, showToast]
  );

  const handleGoogleCustomerSignIn = useCallback(async () => {
    setBlockedAuthNotice(null);
    const user = await googleCustomerSignIn();
    hadFirebaseUserRef.current = true;

    const isGoogleAdmin = isAppAdminUser(user);
    const fallbackProfile: CustomerProfile = {
      customerId: isGoogleAdmin
        ? PRIMARY_ADMIN_MEMBER_ID
        : generateRandomNumericMemberId(),
      fullName: isGoogleAdmin
        ? user.displayName || 'Admin'
        : user.displayName || user.email?.split('@')[0] || 'Mini Shop Member',
      phone: '0200000000',
      password: '',
      avatarUrl: user.photoURL || undefined,
      otpVerified: true,
      termsAccepted: false,
      registeredAt: new Date().toLocaleString('lo-LA'),
      addresses: [],
      bankAccounts: [],
    };
    const { profile, workspace } = await ensureAndLoadUserCloudAccount(
      user,
      fallbackProfile,
      {
        cart: [],
        welcomeCouponClaimed: false,
        language: languageRef.current,
        notifications: [],
      }
    );

    if (profile.blocked) {
      forceLogoutBlockedCustomer(BLOCKED_ACCOUNT_ERROR_LAO, profile.customerId);
      return;
    }

    const googleTermsAccepted = hasCustomerAcceptedTerms({
      ...profile,
      firebaseUid: user.uid,
    });
    const resolvedGoogleProfile: CustomerProfile = googleTermsAccepted
      ? {
          ...profile,
          firebaseUid: user.uid,
          termsAccepted: true,
          termsAcceptedAt: profile.termsAcceptedAt || new Date().toISOString(),
        }
      : { ...profile, firebaseUid: user.uid };

    const bridgeResult = await establishServerCustomerBridge(
      user,
      resolvedGoogleProfile
    );
    if (bridgeResult.blocked) {
      return;
    }

    isHydratingRemoteRef.current = true;
    setRegisteredCustomers((prev) => {
      const exists = prev.some((c) => c.customerId === resolvedGoogleProfile.customerId);
      return exists
        ? prev.map((c) =>
            c.customerId === resolvedGoogleProfile.customerId
              ? { ...c, ...resolvedGoogleProfile }
              : c
          )
        : [resolvedGoogleProfile, ...prev];
    });
    setCurrentCustomerId(resolvedGoogleProfile.customerId);
    setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
    setCart(workspace.cart);
    setWelcomeCouponClaimed(workspace.welcomeCouponClaimed);
    setLanguage(
        workspace.language === 'lo' ||
          workspace.language === 'th' ||
          workspace.language === 'en' ||
          workspace.language === 'zh'
          ? workspace.language
          : 'lo'
      );
    setNotifications(workspace.notifications);
    setViewHistory([]);
    setActiveView('home');
    setIsDrawerOpen(false);
    setShowAuthGate(false);
    setShowSplashAd(false);

    if (googleTermsAccepted) {
      markCustomerTermsAcceptedLocally(resolvedGoogleProfile);
      setShowPostLoginTerms(false);
      if (profile.termsAccepted !== true) {
        syncProfileMutation(resolvedGoogleProfile);
      }
    } else {
      setTermsSessionKey((k) => k + 1);
      setShowPostLoginTerms(true);
    }
    window.setTimeout(() => {
      isHydratingRemoteRef.current = false;
    }, 60);
    setIsRestoringSession(false);
    showToast(`ເຂົ້າສູ່ລະບົບດ້ວຍ Google ສຳເລັດ (${profile.fullName})`);
  }, [
    establishServerCustomerBridge,
    forceLogoutBlockedCustomer,
    hasCustomerAcceptedTerms,
    markCustomerTermsAcceptedLocally,
    showToast,
    syncProfileMutation,
  ]);

  const handleLoginSuccess = (customer: CustomerProfile) => {
    if (customer.blocked) {
      forceLogoutBlockedCustomer(BLOCKED_ACCOUNT_ERROR_LAO, customer.customerId);
      return;
    }
    setBlockedAuthNotice(null);
    // If switching to a different customer account, revoke any prior Admin Mode session
    if (
      adminSession.authenticated &&
      adminSession.adminId &&
      customer.customerId !== adminSession.adminId
    ) {
      logoutAdminAccount();
      setAdminSession({ authenticated: false });
    }
    setCurrentCustomerId(customer.customerId);
    setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
    setViewHistory([]);
    setActiveView('home');
    setIsDrawerOpen(false);
    setShowAuthGate(false);
    setShowSplashAd(false);

    if (!hasCustomerAcceptedTerms(customer)) {
      setTermsSessionKey((k) => k + 1);
      setShowPostLoginTerms(true);
    } else {
      markCustomerTermsAcceptedLocally(customer);
      setShowPostLoginTerms(false);
    }
    showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${customer.fullName})`);
  };

  const handleAcceptPostLoginTerms = useCallback(() => {
    const target = currentCustomerId
      ? registeredCustomersRef.current.find(
          (c) => c.customerId === currentCustomerId
        )
      : undefined;
    if (currentCustomerId) {
      const acceptedAt = new Date().toISOString();
      const fbUid = target?.firebaseUid || firebaseUserRef.current?.uid;
      const updated = target
        ? {
            ...target,
            firebaseUid: fbUid,
            termsAccepted: true,
            termsAcceptedAt: acceptedAt,
          }
        : null;
      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === currentCustomerId
            ? {
                ...c,
                firebaseUid: fbUid || c.firebaseUid,
                termsAccepted: true,
                termsAcceptedAt: acceptedAt,
              }
            : c
        )
      );
      markCustomerTermsAcceptedLocally({
        customerId: currentCustomerId,
        firebaseUid: fbUid,
        phone: target?.phone,
      });
      if (updated) {
        syncProfileMutation(updated);
      }
    }
    setShowPostLoginTerms(false);

    const alreadyPrompted = hasCustomerPermissionsPrompted(
      currentCustomerId || undefined,
      target?.phone
    );
    const notifAlreadyGranted =
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted';
    if (!alreadyPrompted && !notifAlreadyGranted) {
      setShowFirstLoginPermissions(true);
      return;
    }

    setSplashAdKey((k) => k + 1);
    setShowSplashAd(true);
  }, [currentCustomerId, markCustomerTermsAcceptedLocally, syncProfileMutation]);

  const handleCloseSplashAd = useCallback(() => {
    setShowSplashAd(false);
  }, []);

  const handleSwitchAccount = () => {
    setIsDrawerOpen(false);
    setAuthGateMode('login');
    setShowAuthGate(true);
  };

  const handleLogoutCustomer = () => {
    if (adminSession.authenticated) {
      void logoutAdminAccount();
      setAdminSession({ authenticated: false });
    }
    hasServerCustomerSessionRef.current = false;
    hadFirebaseUserRef.current = false;
    void logoutCustomerOnServer();
    clearInMemorySupportSessions();
    if (firebaseUserRef.current) {
      void logoutGoogle().catch(() => {});
    }
    isHydratingRemoteRef.current = true;
    setCurrentCustomerId(null);
    setSessionExpiresAt(null);
    setCart([]);
    setNotifications([]);
    setWelcomeCouponClaimed(false);
    setIsCartOpen(false);
    setSelectedProduct(null);
    setIsDrawerOpen(false);
    setShowPostLoginTerms(false);
    setShowFirstLoginPermissions(false);
    setShowSplashAd(false);
    setViewHistory([]);
    setActiveView('home');
    setAuthGateMode('login');
    setShowAuthGate(true);
    try {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_CUSTOMER_ID);
      localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT);
    } catch {
      // ignore storage cleanup errors
    }
    window.setTimeout(() => {
      isHydratingRemoteRef.current = false;
    }, 60);
    showToast('ອອກຈາກລະບົບບັນຊີລູກຄ້າແລ້ວ');
  };

  const addAddressToCustomer = (
    customerId: string,
    address: Omit<SavedAddress, 'id'>
  ) => {
    const existingCustomer = registeredCustomers.find(
      (c) => c.customerId === customerId
    );
    if (existingCustomer && existingCustomer.addresses.length >= 3) {
      showToast(
        language === 'th'
          ? 'เพิ่มที่ตั้งได้สูงสุด 3 ที่ตั้งเท่านั้น กรุณาลบที่ตั้งเดิมออกก่อน'
          : language === 'en'
          ? 'Maximum 3 locations reached. Delete an unused location first.'
          : language === 'zh'
          ? '最多只能保存 3 个地址，请先删除不使用的地址'
          : 'ເພີ່ມທີ່ຕັ້ງໄດ້ສູງສຸດ 3 ທີ່ຕັ້ງເທົ່ານັ້ນ ກະລຸນາລຶບທີ່ຕັ້ງເດີມອອກກ່ອນ'
      );
      return;
    }

    const newAddr: SavedAddress = {
      ...address,
      id: `ADR-${Math.floor(1000 + Math.random() * 9000)}`,
    };
    const updatedCustomer = existingCustomer
      ? {
          ...existingCustomer,
          addresses: [...existingCustomer.addresses, newAddr].slice(0, 3),
        }
      : null;

    setRegisteredCustomers((prev) =>
      prev.map((c) => {
        if (c.customerId !== customerId) return c;
        if (c.addresses.length >= 3) return c;
        return { ...c, addresses: [...c.addresses, newAddr] };
      })
    );
    if (updatedCustomer) {
      syncProfileMutation(updatedCustomer);
    }
    showToast('ບັນທຶກທີ່ຢູ່ຈັດສົ່ງແລ້ວ');

    const token = getAccessToken();
    if (token && workspaceConfig.spreadsheetId && updatedCustomer) {
      appendAddressToSheet(
        token,
        workspaceConfig.spreadsheetId,
        customerId,
        updatedCustomer.phone,
        newAddr
      ).catch(() => {});
    }
  };

  const deleteCustomerAddress = (addressId: string) => {
    if (!currentCustomer) return;
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      addresses: currentCustomer.addresses.filter((a) => a.id !== addressId),
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast('ລຶບທີ່ຢູ່ຈັດສົ່ງແລ້ວ');
  };

  const handleUpdateCustomerAvatar = (avatarUrl: string) => {
    if (!currentCustomer) return;
    if (currentCustomer.kyc?.status === 'verified') {
      showToast(
        'ທ່ານບໍ່ສາມາດປ່ຽນຂໍ້ມູນໄດ້ດ້ວຍຕົນເອງ ກະລຸນາຕິດຕໍ່ຫາແອັດມິນເພື່ອທຳການປ່ຽນແປງຂໍ້ມູນໃໝ່'
      );
      return;
    }
    const updatedCustomer: CustomerProfile = { ...currentCustomer, avatarUrl };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast('ອັບເດດຮູບໂປຣໄຟລ໌ສຳເລັດແລ້ວ');
  };

  const handleUpdateCustomerAvatarFrame = (avatarFrameColor: string) => {
    if (!currentCustomer) return;
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      avatarFrameColor,
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast('ອັບເດດກອບຮູບໂປຣໄຟລ໌ສຳເລັດແລ້ວ');
  };

  const handleUpdateCustomerFullName = (fullName: string) => {
    if (!currentCustomer) return;
    if (currentCustomer.kyc?.status === 'verified') {
      showToast(
        'ທ່ານບໍ່ສາມາດປ່ຽນຂໍ້ມູນໄດ້ດ້ວຍຕົນເອງ ກະລຸນາຕິດຕໍ່ຫາແອັດມິນເພື່ອທຳການປ່ຽນແປງຂໍ້ມູນໃໝ່'
      );
      return;
    }
    const updatedCustomer: CustomerProfile = { ...currentCustomer, fullName };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast(`ອັບເດດຊື່ເປັນ "${fullName}" ສຳເລັດແລ້ວ`);
  };

  const handleUpdateCustomerPhone = (newPhone: string) => {
    if (!currentCustomer) return;
    if (currentCustomer.kyc?.status === 'verified') {
      showToast(
        'ທ່ານບໍ່ສາມາດປ່ຽນຂໍ້ມູນໄດ້ດ້ວຍຕົນເອງ ກະລຸນາຕິດຕໍ່ຫາແອັດມິນເພື່ອທຳການປ່ຽນແປງຂໍ້ມູນໃໝ່'
      );
      return;
    }
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      phone: newPhone,
      otpVerified: true,
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast(`ປ່ຽນເບີໂທໃໝ່ເປັນ ${newPhone} ສຳເລັດແລ້ວ`);
  };

  const handleAddCustomerBankAccount = (
    account: Omit<SavedBankAccount, 'id' | 'createdAt'>
  ) => {
    if (!currentCustomer) return;
    if ((currentCustomer.bankAccounts || []).length >= 1) {
      showToast(
        language === 'th'
          ? 'เพิ่มบัญชีได้สูงสุด 1 บัญชีเท่านั้น กรุณาลบบัญชีเดิมออกก่อน'
          : language === 'en'
          ? 'Only 1 bank account allowed. Delete the existing account first.'
          : language === 'zh'
          ? '最多只能绑定 1 个银行账户，请先删除原账户'
          : 'ເພີ່ມບັນຊີໄດ້ສູງສຸດ 1 ບັນຊີເທົ່ານັ້ນ ກະລຸນາລຶບບັນຊີເດີມອອກກ່ອນ'
      );
      return;
    }
    const newAccount: SavedBankAccount = {
      ...account,
      id: `BNK-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toLocaleString('lo-LA'),
    };
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      bankAccounts: [newAccount],
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) => {
        if (c.customerId !== currentCustomer.customerId) return c;
        if ((c.bankAccounts || []).length >= 1) return c;
        return updatedCustomer;
      })
    );
    syncProfileMutation(updatedCustomer);
    showToast(`ບັນທຶກບັນຊີ ${account.bankName} ສຳເລັດແລ້ວ`);
  };

  const handleDeleteCustomerBankAccount = (accountId: string) => {
    if (!currentCustomer) return;
    if (currentCustomer.kyc?.status === 'verified') {
      showToast('ບັນຊີທີ່ຜູກຜ່ານການຢືນຢັນຕົວຕົນ (KYC) ບໍ່ສາມາດລຶບ ຫຼື ແກ້ໄຂໄດ້');
      return;
    }
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      bankAccounts: (currentCustomer.bankAccounts || []).filter(
        (b) => b.id !== accountId
      ),
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    showToast('ລຶບບັນຊີທະນາຄານແລ້ວ');
  };

  const handleClaimVoucher = (
    rawCode: string
  ): { ok: boolean; message: string; voucher?: DiscountVoucher } => {
    if (!currentCustomer) {
      return { ok: false, message: 'ລົ້ມເຫຼວ — ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ' };
    }
    const cleaned = rawCode.trim();
    const normalized = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    const found = vouchers.find(
      (v) =>
        v.code.toLowerCase() === cleaned.toLowerCase() ||
        v.code.toLowerCase() === normalized.toLowerCase()
    );
    if (!found) {
      return {
        ok: false,
        message: 'ລົ້ມເຫຼວ — ບໍ່ພົບລະຫັດບັດສ່ວນຫຼຸດນີ້ໃນລະບົບ',
      };
    }
    if (!isVoucherValidNow(found)) {
      return {
        ok: false,
        message: 'ລົ້ມເຫຼວ — ບັດສ່ວນຫຼຸດນີ້ໝົດອາຍຸ ຫຼື ຖືກໃຊ້ຄົບສິດແລ້ວ',
      };
    }
    const usedCodes = currentCustomer.usedVoucherCodes || [];
    if (usedCodes.some((c) => c.toLowerCase() === found.code.toLowerCase())) {
      return {
        ok: false,
        message: 'ລົ້ມເຫຼວ — ທ່ານໃຊ້ບັດສ່ວນຫຼຸດນີ້ໄປແລ້ວ ບໍ່ສາມາດເກັບຊ້ຳໄດ້',
      };
    }
    const existingCodes = currentCustomer.savedVoucherCodes || [];
    if (
      existingCodes.some((c) => c.toLowerCase() === found.code.toLowerCase())
    ) {
      return {
        ok: true,
        message: `ສຳເລັດ — ທ່ານເກັບບັດສ່ວນຫຼຸດ ${found.code} ໄວ້ແລ້ວ ພ້ອມໃຊ້ໃນໜ້າຊຳລະເງິນ`,
        voucher: found,
      };
    }
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      savedVoucherCodes: [found.code, ...existingCodes],
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    // Record customer claim on the voucher so Admin tracking shows "ຖືກເພີ່ມແລ້ວ"
    const claimRecord: VoucherClaimRecord = {
      customerId: currentCustomer.customerId,
      customerName: currentCustomer.fullName,
      customerPhone: currentCustomer.phone,
      customerAvatarUrl: currentCustomer.avatarUrl,
      claimedAt: new Date().toLocaleString('lo-LA'),
      claimedTimestamp: Date.now(),
    };
    const nextVouchers = vouchersRef.current.map((v) => {
      if (v.code.toLowerCase() !== found.code.toLowerCase()) return v;
      const existingClaims = v.claimedBy || [];
      if (existingClaims.some((c) => c.customerId === currentCustomer.customerId)) {
        return v;
      }
      return {
        ...v,
        claimedBy: [claimRecord, ...existingClaims],
      };
    });
    setVouchers(nextVouchers);
    broadcastLiveUpdate({ type: 'vouchers_updated', vouchers: nextVouchers });
    if (hasServerCustomerSessionRef.current) {
      void syncCustomerVoucherEventOnServer({
        action: 'claim',
        code: found.code,
      });
    }
    syncProfileMutation(updatedCustomer);
    showToast(`ສຳເລັດ — ເກັບບັດສ່ວນຫຼຸດ ${found.code} ຮຽບຮ້ອຍແລ້ວ`);
    return {
      ok: true,
      message: `ສຳເລັດ — ເກັບບັດສ່ວນຫຼຸດ ${found.code} ແລ້ວ! ໃຊ້ຫຼຸດທັນທີໃນໜ້າຊຳລະເງິນ`,
      voucher: found,
    };
  };

  const handleSubmitKyc = (kycData: CustomerKycData) => {
    if (!currentCustomer) return;
    if (currentCustomer.kyc?.status === 'verified' && currentCustomer.kyc.locked) {
      showToast(
        language === 'th'
          ? 'ยืนยันตัวตนสำเร็จแล้ว ไม่สามารถส่งซ้ำได้'
          : 'ຢືນຢັນຕົວຕົນສຳເລັດແລ້ວ ບໍ່ສາມາດສົ່ງຊ້ຳໄດ້'
      );
      return;
    }
    const nowStr = new Date().toLocaleString('lo-LA');
    // Submit KYC into Admin Dashboard Pending Approval Queue (bank account locks upon Admin approval)
    const updatedCustomer: CustomerProfile = {
      ...currentCustomer,
      fullName: kycData.fullName || currentCustomer.fullName,
      kyc: {
        ...kycData,
        status: 'pending',
        locked: false,
        submittedAt: nowStr,
        rejectionReason: undefined,
      },
    };
    setRegisteredCustomers((prev) =>
      prev.map((c) =>
        c.customerId === currentCustomer.customerId ? updatedCustomer : c
      )
    );
    syncProfileMutation(updatedCustomer);
    void notifyKycSubmittedWebhook({
      customerName: kycData.fullName || currentCustomer.fullName,
      customerId: currentCustomer.customerId,
      phone: currentCustomer.phone,
      docType: kycData.docType,
    });
    showToast('ສົ່ງຄຳຂໍຢືນຢັນຕົວຕົນ (KYC) ຮຽບຮ້ອຍແລ້ວ · ລໍຖ້າແອັດມິນກວດສອບອະນຸມັດ');
  };

  const handleSubmitPublicShopApplication = useCallback(
    async (
      payload: SubmitShopApplicationPayload
    ): Promise<ShopApplicationRecord> => {
      const created = await submitPublicShopApplicationOnServer(payload);
      setShopApplications((prev) => {
        const next = [created, ...prev.filter((a) => a.id !== created.id)];
        broadcastLiveUpdate({
          type: 'shop_applications_updated',
          shopApplications: next,
        });
        return next;
      });
      void notifyShopApplicationWebhook({
        applicationId: created.id,
        storeName: payload.storeName,
        ownerFullName: payload.ownerFullName,
        phone: payload.phone,
        province: payload.province,
        district: payload.district,
        village: payload.village,
        email: payload.email,
        productCategoryText: payload.productCategoryText,
        shopType: payload.shopType,
      });
      showToast(
        language === 'th'
          ? 'ส่งคำขอสมัครเปิดร้านค้าเรียบร้อยแล้ว · รอแอดมินตรวจสอบอนุมัติ'
          : language === 'en'
          ? 'Shop application submitted · Waiting for admin approval'
          : language === 'zh'
          ? '开店申请已提交 · 等待管理员审核'
          : 'ສົ່ງຄຳຂໍສະໝັກເປີດຮ້ານຄ້າຮຽບຮ້ອຍແລ້ວ · ລໍຖ້າແອັດມິນກວດສອບອະນຸມັດ'
      );
      return created;
    },
    [broadcastLiveUpdate, language, showToast]
  );

  const handleAdminUpdateShopApplication = useCallback(
    async (
      applicationId: string,
      updates: Partial<ShopApplicationRecord>
    ): Promise<void> => {
      const updated = await adminUpdateShopApplicationOnServer(
        applicationId,
        updates
      );
      setShopApplications((prev) => {
        const next = prev.map((a) => (a.id === updated.id ? updated : a));
        broadcastLiveUpdate({
          type: 'shop_applications_updated',
          shopApplications: next,
        });
        return next;
      });
      showToast('ບັນທຶກການແກ້ໄຂຂໍ້ມູນຮ້ານຄ້າສຳເລັດແລ້ວ');
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleAdminRejectShopApplication = useCallback(
    async (
      applicationId: string,
      rejectedFields: ShopApplicationFieldRejection[],
      adminNote?: string
    ): Promise<void> => {
      const updated = await adminRejectShopApplicationOnServer(applicationId, {
        rejectedFields,
        adminNote,
      });
      setShopApplications((prev) => {
        const next = prev.map((a) => (a.id === updated.id ? updated : a));
        broadcastLiveUpdate({
          type: 'shop_applications_updated',
          shopApplications: next,
        });
        return next;
      });
      showToast('ປະຕິເສດຄຳຂໍ ແລະ ແຈ້ງເຕືອນລູກຄ້າແລ້ວ');
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleAdminApproveShopApplication = useCallback(
    async (
      applicationId: string,
      payload: { shopCode?: string; password: string; adminNote?: string }
    ): Promise<{ shopCode: string }> => {
      const res = await adminApproveShopApplicationOnServer(applicationId, {
        shopCode: payload.shopCode,
        password: payload.password,
      });
      // Always persist the approved store locally first so cold serverless snapshots can never hide it
      saveStoreProfile(res.store);
      const mergedStores =
        Array.isArray(res.stores) && res.stores.length > 0
          ? applyRemoteStores(res.stores)
          : saveStoreProfile(res.store);
      setStores(mergedStores);
      void syncAdminStorefrontToServer({ stores: mergedStores });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveStoreToCloud(res.store).catch(() => {});
      }

      // Cache newly approved shop owner account locally so Admin Roles Manager shows it immediately
      if (res.account) {
        try {
          const cached = readStorage<ManagedAdminAccount[]>(
            'minishop_managed_admins_cache_v1',
            []
          );
          const nextCached = [
            res.account,
            ...cached.filter(
              (a) =>
                a.id !== res.account.id &&
                (!res.account.storeId || a.storeId !== res.account.storeId)
            ),
          ];
          safeWriteStorage('minishop_managed_admins_cache_v1', nextCached, 400_000);
        } catch {
          // ignore storage errors
        }
      }

      setShopApplications((prev) => {
        const next = prev.map((a) =>
          a.id === res.application.id ? res.application : a
        );
        broadcastLiveUpdate({
          type: 'shop_applications_updated',
          shopApplications: next,
          stores: mergedStores,
        });
        return next;
      });
      showToast(
        `ອະນຸມັດຮ້ານ "${res.store.name}" ສຳເລັດແລ້ວ · ລະຫັດຮ້ານ: ${
          res.application.approvedShopCode || res.account.shopCode || res.account.phone
        }`
      );
      return {
        shopCode:
          res.application.approvedShopCode ||
          res.account.shopCode ||
          res.account.phone ||
          payload.shopCode ||
          '',
      };
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleAdminFullShopOwnerCreated = useCallback(
    (payload: {
      account: ManagedAdminAccount;
      store: StoreProfile;
      application: ShopApplicationRecord;
    }) => {
      const mergedStores = saveStoreProfile(payload.store);
      setStores(mergedStores);
      void syncAdminStorefrontToServer({ stores: mergedStores });
      if (isAppAdminUser(firebaseUserRef.current)) {
        saveStoreToCloud(payload.store).catch(() => {});
      }
      if (payload.account) {
        try {
          const cached = readStorage<ManagedAdminAccount[]>(
            'minishop_managed_admins_cache_v1',
            []
          );
          const nextCached = [
            payload.account,
            ...cached.filter(
              (a) =>
                a.id !== payload.account.id &&
                (!payload.account.storeId || a.storeId !== payload.account.storeId)
            ),
          ];
          safeWriteStorage('minishop_managed_admins_cache_v1', nextCached, 400_000);
        } catch {
          // ignore storage errors
        }
      }
      setShopApplications((prev) => {
        const next = [
          payload.application,
          ...prev.filter((a) => a.id !== payload.application.id),
        ];
        broadcastLiveUpdate({
          type: 'shop_applications_updated',
          shopApplications: next,
          stores: mergedStores,
        });
        return next;
      });
      showToast(
        `ສ້າງບັນຊີເຈົ້າຂອງຮ້ານ "${payload.store.name}" ສຳເລັດແລ້ວ`
      );
    },
    [broadcastLiveUpdate, showToast]
  );

  // Customer submits transfer slip proof -> remains Pending Payment until separate Admin site verifies
  const handleSubmitPaymentProof = useCallback(
    (orderId: string, proof: { slipUrl: string; slipNote?: string }) => {
      const targetOrder = orders.find((o) => o.orderId === orderId);
      if (!targetOrder) return;

      const updatedSlipOrder: OrderRecord = {
        ...targetOrder,
        paymentSlipUrl: proof.slipUrl,
        paymentSlipNote: proof.slipNote || targetOrder.paymentSlipNote,
        paymentStatus: 'ລໍຖ້າຊຳລະ',
        paymentApprovalState: 'waiting',
        paymentRejectedAt: undefined,
        fulfillmentStage: 'pending_payment',
      };

      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === orderId ? updatedSlipOrder : order
        )
      );

      if (hasServerCustomerSessionRef.current) {
        void upsertCustomerOrderOnServer(updatedSlipOrder);
      }
      if (isEligibleFirebaseCustomer(firebaseUserRef.current) && firebaseUserRef.current) {
        saveOrderToCloud(firebaseUserRef.current.uid, updatedSlipOrder).catch(() => {});
      }

      if (targetOrder.cartItemKeys && targetOrder.cartItemKeys.length > 0) {
        const orderedKeySet = new Set(targetOrder.cartItemKeys);
        setCart((prev) =>
          prev.filter((item) => !orderedKeySet.has(getCartItemKey(item)))
        );
      }

      setPendingPaymentOrderId(null);
      setCartHubTab('payment');
      pushNotification({
        groupKey: `order-slip-${orderId}`,
        type: 'order_status',
        title: {
          th: `ส่งหลักฐานการโอนเงินแล้ว #${orderId}`,
          lo: `ສົ່ງຫຼັກຖານການໂອນເງິນແລ້ວ #${orderId}`,
          en: `Payment Proof Submitted #${orderId}`,
          zh: `已提交转账凭证 #${orderId}`,
        },
        body: {
          th: 'กำลังรอแอดมินตรวจสอบยอดเงิน แตะเพื่อดูสถานะการชำระเงิน',
          lo: 'ກຳລັງລໍຖ້າແອັດມິນກວດສອບຍອດເງິນ ແຕະເພື່ອເບິ່ງສະຖານະການຊຳລະເງິນ',
          en: 'Awaiting store verification. Tap to check payment status.',
          zh: '正在等待管理员核验付款，点击查看付款状态。',
        },
        target: { kind: 'cart_tab', tab: 'payment', orderId },
      });

      showToast(
        `ສົ່ງຫຼັກຖານໂອນເງິນ #${orderId} ແລ້ວ · ລໍຖ້າແອັດມິນກວດສອບຍອດເງິນ`
      );
    },
    [orders, pushNotification, showToast]
  );

  const handleCancelExpiredOrder = useCallback(
    (orderId: string, isAutoExpired = false) => {
      const existsUnpaid = ordersRef.current.some(
        (o) => o.orderId === orderId && o.paymentStatus !== 'ຈ່າຍແລ້ວ'
      );
      setPendingPaymentOrderId((prevId) => (prevId === orderId ? null : prevId));
      if (!existsUnpaid) return;

      setOrders((prev) => {
        const next = prev.filter(
          (o) => !(o.orderId === orderId && o.paymentStatus !== 'ຈ່າຍແລ້ວ')
        );
        ordersRef.current = next;
        return next;
      });
      if (hasServerCustomerSessionRef.current) {
        void deleteUnpaidOrderOnServer(orderId);
      }
      if (isEligibleFirebaseCustomer(firebaseUserRef.current)) {
        deleteOrderFromCloud(orderId).catch(() => {});
      }
      if (existsUnpaid) {
        pushNotification({
          groupKey: isAutoExpired
            ? 'order-cancelled-auto-expired'
            : 'order-cancelled-manual',
          type: 'order_cancelled',
          title: isAutoExpired
            ? {
                th: 'ออเดอร์ถูกยกเลิกอัตโนมัติ (เกิน 5 นาที)',
                lo: 'ອໍເດີ້ຖືກຍົກເລີກອັດຕະໂນມັດ (ເກີນ 5 ນາທີ)',
                en: 'Order Auto-Cancelled (5-Min Timeout)',
                zh: '订单已自动取消（超过5分钟未付款）',
              }
            : {
                th: 'ยกเลิกคำสั่งซื้อแล้ว',
                lo: 'ຍົກເລີກຄຳສັ່ງຊື້ແລ້ວ',
                en: 'Order Cancelled',
                zh: '订单已取消',
              },
          body: isAutoExpired
            ? {
                th: `ออเดอร์ #${orderId} ไม่มีการชำระเงินภายใน 5 นาที จึงถูกลบออกอัตโนมัติ`,
                lo: `ອໍເດີ້ #${orderId} ບໍ່ມີການຊຳລະເງິນພາຍໃນ 5 ນາທີ ຈຶ່ງຖືກລຶບອອກອັດຕະໂນມັດ`,
                en: `Order #${orderId} expired after 5 minutes without payment.`,
                zh: `订单 #${orderId} 超过5分钟未支付已自动移除。`,
              }
            : {
                th: `ยกเลิกการชำระเงินออเดอร์ #${orderId} เรียบร้อยแล้ว แตะเพื่อกลับไปที่ตะกร้า`,
                lo: `ຍົກເລີກການຊຳລະເງິນອໍເດີ້ #${orderId} ຮຽບຮ້ອຍແລ້ວ ແຕະເພື່ອກັບໄປກະຕ່າ`,
                en: `Cancelled pending payment for #${orderId}. Tap to open cart.`,
                zh: `已取消订单 #${orderId} 的待付款，点击返回购物车。`,
              },
          target: { kind: 'cart_tab', tab: 'cart' },
        });
      }
      showToast(
        isAutoExpired
          ? 'ໝົດເວລາ 5 ນາທີ ອໍເດີ້ທີ່ຍັງບໍ່ຊຳລະຖືກລຶບອັດຕະໂນມັດແລ້ວ'
          : 'ຍົກເລີກການຊຳລະເງິນແລ້ວ'
      );
    },
    [pushNotification, showToast]
  );

  const handlePaymentCompletedRedirect = useCallback((orderId: string) => {
    setPendingPaymentOrderId(null);
    setActiveTrackingOrderId(orderId);
    setCartHubTab('payment');
    setIsCartOpen(true);
    setReceiptOrderId(orderId);
  }, []);

  const handleConfirmOrderReceived = useCallback(
    (orderId: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const deliveredAt = new Date().toLocaleString('lo-LA');
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            fulfillmentStage: 'delivered',
            trackingStatus: 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ',
            deliveredAt,
          }
        : null;
      setOrders((prev) => {
        const next = prev.map((order) =>
          order.orderId === orderId && updatedOrder ? updatedOrder : order
        );
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });
      if (updatedOrder) {
        if (hasServerCustomerSessionRef.current) {
          void upsertCustomerOrderOnServer(updatedOrder);
        }
        if (firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
        void notifyOrderStatusChangedWebhook({
          eventType: 'order_received',
          orderId: updatedOrder.orderId,
          customerName: updatedOrder.customerName,
          customerId: updatedOrder.customerId,
          customerPhone: updatedOrder.customerPhone,
          itemsSummary: updatedOrder.itemsSummary,
          total: updatedOrder.total,
          statusLabelLao: 'ລູກຄ້າຢືນຢັນໄດ້ຮັບສິນຄ້າແລ້ວ',
          shippingBranch: updatedOrder.shippingBranch,
          paymentMethodLabel: updatedOrder.paymentMethodLabel,
        });
      }
      setCartHubTab('history');
      showToast(`ຢືນຢັນໄດ້ຮັບສິນຄ້າ #${orderId} ແລ້ວ! ໃຫ້ຄະແນນດາວ ແລະ ຣີວິວໄດ້ເລີຍ`);
    },
    [broadcastLiveUpdate, showToast]
  );

  const handleSubmitOrderReview = useCallback(
    (orderId: string, rating: number, comment: string, photos?: string[]) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      // Lock: prevent duplicate review submission once already reviewed
      if (targetOrder?.review) {
        return;
      }
      const reviewedAt = new Date().toLocaleString('lo-LA');
      const reviewerName = currentCustomer?.fullName || 'Mini Shop Customer';
      const cleanedPhotos = Array.isArray(photos)
        ? photos.filter((u) => typeof u === 'string' && u.length > 0).slice(0, 3)
        : undefined;
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            review: {
              rating,
              comment,
              photos:
                cleanedPhotos && cleanedPhotos.length > 0
                  ? cleanedPhotos
                  : undefined,
              reviewedAt,
              reviewerName,
            },
          }
        : null;
      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === orderId && updatedOrder ? updatedOrder : order
        )
      );
      if (updatedOrder) {
        if (hasServerCustomerSessionRef.current) {
          void upsertCustomerOrderOnServer(updatedOrder);
        }
        if (isEligibleFirebaseCustomer(firebaseUserRef.current) && firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
      }
      pushNotification({
        groupKey: 'review-order-feedback',
        type: 'review_comment',
        title: {
          th: 'บันทึกรีวิวและคอมเมนต์ออเดอร์แล้ว',
          lo: 'ບັນທຶກຣີວິວ ແລະ ຄອມເມັ້ນອໍເດີ້ແລ້ວ',
          en: 'Order Review Posted',
          zh: '订单评价已发布',
        },
        body: {
          th: `ออเดอร์ #${orderId}${rating > 0 ? ` (${rating} ★)` : ''}${comment ? `: "${comment}"` : ''}`,
          lo: `ອໍເດີ້ #${orderId}${rating > 0 ? ` (${rating} ★)` : ''}${comment ? `: "${comment}"` : ''}`,
          en: `Order #${orderId}${rating > 0 ? ` (${rating} ★)` : ''}${comment ? `: "${comment}"` : ''}`,
          zh: `订单 #${orderId}${rating > 0 ? ` (${rating} ★)` : ''}${comment ? `: "${comment}"` : ''}`,
        },
        target: { kind: 'cart_tab', tab: 'history', orderId },
      });
      showToast(
        language === 'th'
          ? 'รีวิวสินค้าสำเร็จแล้ว ขอบคุณสำหรับความคิดเห็น!'
          : language === 'en'
          ? 'Product review submitted. Thank you!'
          : language === 'zh'
          ? '商品评价已提交，感谢您的反馈！'
          : 'ຣີວິວສິນຄ້າສຳເລັດແລ້ວ ຂອບໃຈສຳລັບຄວາມຄິດເຫັນ!'
      );
    },
    [currentCustomer?.fullName, language, pushNotification, showToast]
  );

  const isPlatformAdmin = Boolean(
    isValidWhitelistedAdminSession(adminSession) &&
      getEffectiveSessionRole(adminSession) !== 'shop_owner'
  );
  const isShopOwnerSession = Boolean(
    isValidWhitelistedAdminSession(adminSession) &&
      getEffectiveSessionRole(adminSession) === 'shop_owner' &&
      Boolean(adminSession.storeId)
  );

  // Silently keep already-granted phone push subscriptions synced with server across logins & cold starts
  useEffect(() => {
    if (isRiderPortal && isValidRiderSession(riderSession)) {
      void syncExistingPushSubscription({
        customerId: riderSession.riderId,
        phone: riderSession.phone,
        role: 'rider',
      });
      return;
    }
    if (!currentCustomer?.customerId && !isPlatformAdmin && !isShopOwnerSession) return;
    if (isPlatformAdmin) {
      void syncExistingPushSubscription({
        customerId: adminSession.adminId,
        phone: adminSession.phone,
        role: 'admin',
      });
      return;
    }
    if (isShopOwnerSession) {
      void syncExistingPushSubscription({
        customerId: adminSession.adminId,
        phone: adminSession.phone,
        role: 'shop_owner',
      });
      return;
    }
    void syncExistingPushSubscription({
      customerId: currentCustomer?.customerId,
      phone: currentCustomer?.phone,
      role: 'customer',
    });
  }, [
    adminSession.adminId,
    adminSession.phone,
    currentCustomer?.customerId,
    currentCustomer?.phone,
    isPlatformAdmin,
    isRiderPortal,
    isShopOwnerSession,
    riderSession,
  ]);

  const activePortalScope: PushPortalScope = isAdminPortal
    ? 'admin'
    : isShopPortal
    ? 'shop'
    : isRiderPortal
    ? 'rider'
    : 'customer';

  // Report live foreground/background visibility to Server + Service Worker across ALL 4 portals:
  // - Actively viewing webpage -> in-app notification box ONLY (no OS phone banner)
  // - Minimized / swiped closed -> OS phone push notification on lock screen / notification bar
  useEffect(() => {
    return startPushPresenceSync(activePortalScope);
  }, [activePortalScope]);

  // Handle tapping or receiving a phone push notification
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const msgType = event.data && event.data.type;
      if (msgType === 'MINISHOP_BACKGROUND_PUSH_SHOWN') {
        // OS phone notification was already delivered while app was backgrounded/closed ->
        // claim dedup key silently so returning to the app won't re-pop duplicate in-app banners.
        const pushPayload = event.data.payload || {};
        const rawTag = String(
          pushPayload.canonicalTag || pushPayload.tag || pushPayload.title || ''
        );
        if (rawTag) {
          claimNotificationEventOnce(rawTag);
        }
        return;
      }
      if (msgType === 'MINISHOP_FOREGROUND_PUSH' || msgType === 'MINISHOP_PUSH_RECEIVED') {
        const pushPayload = event.data.payload || {};
        const rawTag = String(
          pushPayload.canonicalTag || pushPayload.tag || pushPayload.title || ''
        );
        if (!isAppCurrentlyVisibleInForeground()) return;
        if (!rawTag || claimNotificationEventOnce(rawTag)) {
          playIphoneNotificationSound();
          const titleText = String(pushPayload.title || 'Mini Shop');
          const bodyText = String(pushPayload.body || '');
          const now = Date.now();
          const timeLabel = formatNowTimeLabel();
          setBannerNotification({
            id: `fg-push-${now}-${Math.random().toString(36).slice(2, 6)}`,
            groupKey: rawTag || `fg-push-${now}`,
            type: 'order_status',
            title: { th: titleText, lo: titleText, en: titleText, zh: titleText },
            body: { th: bodyText, lo: bodyText, en: bodyText, zh: bodyText },
            count: 1,
            unreadCount: 1,
            createdAt: now,
            updatedAt: now,
            timeLabel,
            read: false,
            target: { kind: 'cart_tab', tab: 'history' },
          });
        }
        return;
      }
      if (msgType === 'MINISHOP_PUSH_CLICK') {
        const pushData = event.data.data || {};
        if (pushData.tab && (isPlatformAdmin || isShopOwnerSession)) {
          setActiveView('admin');
        } else {
          setActiveView('notifications');
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [isAdminPortal, isPlatformAdmin, isShopOwnerSession, isShopPortal]);

  // Real-time Customer Incoming Chat Phone Notification Watcher
  // Pops up phone notification + TikTok Tri-tone sound for EVERY incoming message
  // from Store, Admin, or Support Center (including the VERY FIRST message!)
  useEffect(() => {
    const cid = currentCustomer?.customerId;
    if (!cid) return;
    const SEEN_CHAT_KEY = `minishop_seen_cust_chat_msgs_v1_${cid}`;
    let seenIds = new Set<string>();
    let hasPersistedSeed = false;
    try {
      const raw = localStorage.getItem(SEEN_CHAT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          seenIds = new Set(parsed.filter((x): x is string => typeof x === 'string'));
          hasPersistedSeed = true;
        }
      }
    } catch {
      // ignore
    }

    const persistSeen = () => {
      try {
        const arr = Array.from(seenIds).slice(-300);
        localStorage.setItem(SEEN_CHAT_KEY, JSON.stringify(arr));
      } catch {
        // ignore
      }
    };

    const checkIncomingCustomerChats = (isInitialSeed: boolean) => {
      const sessions = readSupportSessions();
      const uid = firebaseUserRef.current?.uid;
      let dirty = false;

      for (const session of sessions) {
        const belongsToCustomer =
          session.customerId === cid || (Boolean(uid) && session.ownerUid === uid);
        if (!belongsToCustomer) continue;

        for (const msg of session.messages || []) {
          if (msg.sender !== 'store') continue;
          if (seenIds.has(msg.id)) continue;

          seenIds.add(msg.id);
          dirty = true;

          // On very first boot with no prior storage, only notify messages from the last 90 seconds
          // so old historical chats don't spam, while brand-new first messages ALWAYS pop up!
          const isRecent = Date.now() - (msg.timestamp || 0) <= 90_000;
          if (isInitialSeed && !hasPersistedSeed && !isRecent) {
            continue;
          }
          if (activeViewRef.current === 'admin') {
            continue;
          }

          const senderTitle =
            session.channel === 'store'
              ? session.storeName || msg.storeName || 'ຮ້ານຄ້າ'
              : msg.senderRole === 'ai'
              ? 'ສູນບໍລິການ Mini Shop'
              : 'ແອັດມິນ Mini Shop';
          const previewText =
            (msg.text || '').trim() ||
            (msg.attachmentName ? `ສົ່ງໄຟລ໌: ${msg.attachmentName}` : 'ມີຂໍ້ຄວາມໃໝ່');

          pushNotification({
            groupKey: `incoming-chat-${session.sessionId}-${msg.id}`,
            type: 'store_chat',
            title: {
              th: `💬 ข้อความใหม่จาก ${senderTitle}`,
              lo: `💬 ຂໍ້ຄວາມໃໝ່ຈາກ ${senderTitle}`,
              en: `💬 New message from ${senderTitle}`,
              zh: `💬 来自 ${senderTitle} 的新消息`,
            },
            body: {
              th: previewText,
              lo: previewText,
              en: previewText,
              zh: previewText,
            },
            target: { kind: 'support_chat' },
          });
        }
      }

      if (dirty) {
        persistSeen();
      }
    };

    checkIncomingCustomerChats(true);

    const onChatsUpdated = () => checkIncomingCustomerChats(false);
    window.addEventListener(SUPPORT_CHAT_UPDATED_EVENT, onChatsUpdated);

    // Lightweight background check so phone-authenticated customers receive chat replies & order updates in real time
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && activeViewRef.current !== 'admin') {
        void hydrateSupportSessionsFromServer('customer').catch(() => {});
      }
    }, 6000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncExistingPushSubscription({
          customerId: currentCustomer.customerId,
          phone: currentCustomer.phone,
          role: isPlatformAdmin ? 'admin' : 'customer',
        });
        if (activeViewRef.current !== 'admin') {
          void hydrateSupportSessionsFromServer('customer').catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener(SUPPORT_CHAT_UPDATED_EVENT, onChatsUpdated);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentCustomer?.customerId, currentCustomer?.phone, isPlatformAdmin, pushNotification]);

  // Real-time two-way sync for Admin & Shop Owner dashboard (keeps Website & Gmail Approve/Reject always in sync)
  useEffect(() => {
    if (!adminSession.authenticated || activeView !== 'admin') return;
    const syncAdminNow = () => {
      if (document.visibilityState === 'visible') {
        void hydrateAdminFullSnapshot();
      }
    };
    const timer = window.setInterval(syncAdminNow, 8000);
    window.addEventListener('focus', syncAdminNow);
    document.addEventListener('visibilitychange', syncAdminNow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncAdminNow);
      document.removeEventListener('visibilitychange', syncAdminNow);
    };
  }, [adminSession.authenticated, activeView, hydrateAdminFullSnapshot]);

  // Keep realShopMetrics snapshot synchronized with live orders & products so zero mockup data ever renders
  syncRealShopMetricsSnapshot(orders, products);

  const handleAdminDeleteReview = useCallback(
    (params: { reviewId: string; productId?: string; orderId?: string }) => {
      // Strictly restricted to Platform Admin ONLY (customers and shop owners cannot delete reviews)
      if (!isPlatformAdmin) return;
      deleteRealReviewByAdmin({
        reviewId: params.reviewId,
        productId: params.productId,
      });
      if (params.orderId) {
        const existingOrder = orders.find((ord) => ord.orderId === params.orderId);
        let clearedOrder: OrderRecord | null = null;
        if (existingOrder) {
          const nextOrd: OrderRecord = { ...existingOrder };
          delete nextOrd.review;
          clearedOrder = nextOrd;
        }
        setOrders((prev) =>
          prev.map((ord) => {
            if (ord.orderId !== params.orderId) return ord;
            const nextOrd: OrderRecord = { ...ord };
            delete nextOrd.review;
            return nextOrd;
          })
        );
        if (clearedOrder) {
          if (firebaseUserRef.current) {
            saveOrderToCloud(firebaseUserRef.current.uid, clearedOrder).catch(() => {});
          }
          void syncAdminOrderToServer(clearedOrder);
        }
      }
      showToast(
        language === 'th'
          ? 'ลบรีวิวเรียบร้อยแล้ว'
          : language === 'en'
          ? 'Review deleted'
          : 'ລຶບຣີວິວສຳເລັດແລ້ວ'
      );
    },
    [isPlatformAdmin, language, orders, showToast]
  );

  const handleProductReviewPosted = useCallback(
    (product: Product, rating: number, comment: string) => {
      pushNotification({
        groupKey: `review-product-${product.id}`,
        type: 'review_comment',
        title: {
          th: `รีวิวคอมเมนต์สินค้า · ${product.nameTh || product.name}`,
          lo: `ຣີວິວຄອມເມັ້ນສິນຄ້າ · ${product.name}`,
          en: `Product Review · ${product.nameEn}`,
          zh: `商品评价 · ${product.nameZh || product.nameEn}`,
        },
        body: {
          th: `${rating > 0 ? `${rating} ดาว ` : ''}${comment || 'ขอบคุณสำหรับคะแนนรีวิว'}`,
          lo: `${rating > 0 ? `${rating} ດາວ ` : ''}${comment || 'ຂອບໃຈສຳລັບຄະແນນຣີວິວ'}`,
          en: `${rating > 0 ? `${rating} stars ` : ''}${comment || 'Thanks for your rating'}`,
          zh: `${rating > 0 ? `${rating} 星 ` : ''}${comment || '感谢您的评分'}`,
        },
        target: { kind: 'product', productId: product.id },
      });
    },
    [pushNotification]
  );

  const handleStoreChatReply = useCallback(
    (replyText: Record<AppLanguage, string>) => {
      pushNotification({
        groupKey: 'store-chat-messages',
        type: 'store_chat',
        title: {
          th: 'ข้อความใหม่จากแชตร้าน Mini Shop',
          lo: 'ຂໍ້ຄວາມໃໝ່ຈາກແຊັດຮ້ານ Mini Shop',
          en: 'New Message from Mini Shop Chat',
          zh: '来自 Mini Shop 客服的新消息',
        },
        body: replyText,
        target: { kind: 'support_chat' },
      });
    },
    [pushNotification]
  );

  const handleOpenNotification = useCallback(
    (notification: AppNotification) => {
      setBannerNotification(null);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, read: true, unreadCount: 0 } : n
        )
      );

      const { target } = notification;
      if (target.kind === 'cart_tab') {
        if (target.orderId) {
          setActiveTrackingOrderId(target.orderId);
        }
        setCartHubTab(target.tab);
        setCartInitialStep('cart');
        setIsCartOpen(true);
        if (target.openReceipt && target.orderId) {
          const foundOrder = orders.find((o) => o.orderId === target.orderId);
          if (
            foundOrder &&
            (foundOrder.paymentStatus === 'ຈ່າຍແລ້ວ' ||
              Boolean(foundOrder.shippingBillImageUrl))
          ) {
            setReceiptOrderId(foundOrder.orderId);
          }
        }
        return;
      }

      if (target.kind === 'kyc') {
        navigateTo('kyc');
        return;
      }

      if (target.kind === 'shop_registration') {
        navigateTo('notifications');
        return;
      }

      if (target.kind === 'product') {
        const foundProduct = products.find((p) => p.id === target.productId);
        if (foundProduct) {
          setSelectedProduct(foundProduct);
        } else {
          navigateTo('categories');
        }
        return;
      }

      if (target.kind === 'support_chat') {
        navigateTo('support');
        return;
      }

      if (target.kind === 'promotions') {
        setCatalogCollection('promotion');
        setCatalogCategory('all');
        setCatalogSearchQuery('');
        navigateTo('categories');
      }
    },
    [orders, products, navigateTo]
  );

  const handleToggleNotificationSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setNotificationSoundEnabled(next);
      if (next) {
        playIphoneNotificationSound(true);
      }
      return next;
    });
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, read: true, unreadCount: 0 }))
    );
  }, []);

  const handleDeleteNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Execute Confirmed Mutations via ConfirmDialog
  const handleConfirmExecution = async () => {
    if (!pendingConfirm) return;
    setIsConfirmProcessing(true);

    try {
      const token = getAccessToken();

      if (pendingConfirm.kind === 'save-customer') {
        if (!token) {
          throw new Error('ກະລຸນາເຊື່ອມຕໍ່ Google ກ່ອນ');
        }
        let targetSheetId = workspaceConfig.spreadsheetId;
        if (!targetSheetId) {
          const meta = await createMiniShopSpreadsheet(token);
          targetSheetId = meta.spreadsheetId;
          setWorkspaceConfig((prev) => ({
            ...prev,
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
          }));
        }
        await appendCustomerToSheet(token, targetSheetId, pendingConfirm.customer);
        await refreshSheetData(token, targetSheetId);
        setPendingConfirm(null);
        return;
      }

      if (pendingConfirm.kind === 'sync-products') {
        if (!token) {
          throw new Error('ກະລຸນາເຊື່ອມຕໍ່ Google ກ່ອນ');
        }
        let targetSheetId = workspaceConfig.spreadsheetId;
        if (!targetSheetId) {
          const meta = await createMiniShopSpreadsheet(token);
          targetSheetId = meta.spreadsheetId;
          setWorkspaceConfig((prev) => ({
            ...prev,
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
          }));
        }
        await writeProductsToSheet(token, targetSheetId, products);
        showToast('ບັນທຶກສິນຄ້າຂຶ້ນ Google Sheets ແລ້ວ');
        setPendingConfirm(null);
        return;
      }

      if (pendingConfirm.kind === 'create-order') {
        const { draft } = pendingConfirm;
        let savedNewAddress: SavedAddress | null = null;
        if (currentCustomer && draft.saveAddress && currentCustomer.addresses.length < 3) {
          savedNewAddress = {
            label: draft.addressLabel,
            carrierId: draft.carrierId,
            province: draft.province,
            village: draft.village,
            district: draft.district,
            branchName: draft.branchName,
            addressDetail: draft.addressDetail,
            shippingBranch: draft.shippingBranch,
            id: `ADR-${Math.floor(1000 + Math.random() * 9000)}`,
          };
          const addressUpdatedCustomer: CustomerProfile = {
            ...currentCustomer,
            addresses: [...currentCustomer.addresses, savedNewAddress].slice(0, 3),
          };
          setRegisteredCustomers((prev) =>
            prev.map((c) =>
              c.customerId === currentCustomer.customerId && c.addresses.length < 3
                ? { ...c, addresses: [...c.addresses, savedNewAddress!] }
                : c
            )
          );
          if (hasServerCustomerSessionRef.current) {
            void syncCustomerAccountToServer({ profile: addressUpdatedCustomer });
          }
          if (
            isEligibleFirebaseCustomer(firebaseUserRef.current) &&
            firebaseUserRef.current
          ) {
            await saveUserProfileToCloud(
              firebaseUserRef.current.uid,
              addressUpdatedCustomer
            ).catch(() => {});
          }
          if (token && workspaceConfig.spreadsheetId) {
            appendAddressToSheet(
              token,
              workspaceConfig.spreadsheetId,
              currentCustomer.customerId,
              addressUpdatedCustomer.phone,
              savedNewAddress
            ).catch(() => {});
          }
        }

        const checkoutItems =
          draft.selectedItems.length > 0 ? draft.selectedItems : cart;
        const totals = calculateCheckoutTotals(checkoutItems, activeDiscountRate);

        const normalizedVoucherCode = (draft.voucherCodeUsed || '').trim();
        const usedVoucherSet = new Set(
          (currentCustomer?.usedVoucherCodes || []).map((c) => c.toLowerCase())
        );
        const matchedVoucher = normalizedVoucherCode
          ? vouchers.find(
              (v) =>
                v.code.toLowerCase() === normalizedVoucherCode.toLowerCase() &&
                isVoucherValidNow(v) &&
                !usedVoucherSet.has(v.code.toLowerCase())
            ) || null
          : null;
        const voucherDiscount = matchedVoucher
          ? Math.max(0, Math.min(totals.total, matchedVoucher.discountAmount || 0))
          : 0;
        const redeemedVoucherCode =
          voucherDiscount > 0 && matchedVoucher ? matchedVoucher.code : undefined;

        const afterVoucher = Math.max(0, totals.total - voucherDiscount);
        const availableCredit = Math.max(
          0,
          currentCustomer?.storeCreditBalance || 0
        );
        const creditUsed = Math.max(
          0,
          Math.min(availableCredit, afterVoucher, draft.storeCreditUsed || 0)
        );
        const finalTotal = Math.max(0, afterVoucher - creditUsed);
        const isFullyCoveredByCreditOrVoucher = finalTotal === 0;

        const orderId = generateUniqueMiniShopOrderId(orders);
        const receiptVerifyCode = generateReceiptVerifyCode(orderId);
        const orderDate = new Date().toLocaleString('lo-LA');
        const formatCustomOptText = (opts?: Record<string, string>) => {
          if (!opts) return '';
          const entries = Object.entries(opts).filter(([, val]) => Boolean(val));
          return entries.length > 0
            ? entries.map(([k, val]) => `${k}: ${val}`).join(' · ')
            : '';
        };

        const itemsSummary = checkoutItems
          .map((i) => {
            const customText = formatCustomOptText(i.selectedCustomOptions);
            return `${i.product.name} (${i.variant.label}${
              i.selectedSize ? ` · ${i.selectedSize.label}` : ''
            }${i.selectedBrand ? ` · ${i.selectedBrand}` : ''}${
              customText ? ` · ${customText}` : ''
            }) x${i.quantity}`;
          })
          .join(', ');

        const selectedAdminBank = findAdminBankAccountById(
          bankSettings,
          draft.paymentMethod
        );
        const resolvedBankId = selectedAdminBank?.bankId || draft.paymentMethod;
        const resolvedBankName =
          selectedAdminBank?.bankName || bankSettings.bankName || 'BCEL One';
        const paymentAccountUsed =
          selectedAdminBank?.accountName && selectedAdminBank?.accountNumber
            ? `${resolvedBankName} · ${selectedAdminBank.accountName} (${selectedAdminBank.accountNumber})`
            : bankSettings.accountName && bankSettings.accountNumber
            ? `${bankSettings.bankName} · ${bankSettings.accountName} (${bankSettings.accountNumber})`
            : `${resolvedBankName} · ${OFFICIAL_RECEIVING_ACCOUNT_NAME} (${OFFICIAL_RECEIVING_ACCOUNT_NUMBER})`;

        const noteParts: string[] = [];
        if (draft.note) noteParts.push(draft.note);
        if (totals.discountAmount > 0) {
          noteParts.push(
            `WELCOME15 (-₭${totals.discountAmount.toLocaleString('en-US')})`
          );
        }
        if (voucherDiscount > 0 && redeemedVoucherCode) {
          noteParts.push(
            `ບັດສ່ວນຫຼຸດ ${redeemedVoucherCode} (-₭${voucherDiscount.toLocaleString('en-US')})`
          );
        }
        if (creditUsed > 0) {
          noteParts.push(
            `ໃຊ້ຍອດສະສົມ (-₭${creditUsed.toLocaleString('en-US')})`
          );
        }
        const noteWithCoupon = noteParts.join(' · ');

        const cartKeysForOrder =
          draft.selectedKeys.length > 0
            ? draft.selectedKeys
            : checkoutItems.map((i) => getCartItemKey(i));

        const orderItemsWithCost = checkoutItems.map((i) => {
          const storeMeta = getProductStoreMeta(i.product, language, stores);
          const customText = formatCustomOptText(i.selectedCustomOptions);
          const unitCost = Math.max(0, Number(i.product.costPrice || 0));
          return {
            productId: i.product.id,
            sku: i.product.sku,
            name: i.product.name,
            variant: `${i.variant.label}${
              i.selectedSize ? ` · ${i.selectedSize.label}` : ''
            }${i.selectedBrand ? ` · ${i.selectedBrand}` : ''}${
              customText ? ` · ${customText}` : ''
            }`,
            selectedCustomOptions: i.selectedCustomOptions,
            quantity: i.quantity,
            unitPrice:
              i.product.price +
              (i.selectedSize?.priceDelta || 0) +
              (i.customOptionsPriceDelta || 0),
            unitCost,
            image: i.variant.image || i.product.image,
            storeId: storeMeta.store.id,
            storeName: storeMeta.storeName,
          };
        });
        const orderTotalCost = orderItemsWithCost.reduce(
          (sum, it) => sum + (it.unitCost || 0) * it.quantity,
          0
        );
        const orderNetProfit = finalTotal - orderTotalCost - totals.shippingFee;
        const orderNowTs = Date.now();

        const newOrder: OrderRecord = {
          orderId,
          orderDate,
          orderTimestamp: orderNowTs,
          customerId: currentCustomer?.customerId || 'GUEST',
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          carrierId: draft.carrierId,
          province: draft.province,
          village: draft.village,
          district: draft.district,
          branchName: draft.branchName,
          addressDetail: draft.addressDetail,
          shippingBranch: draft.shippingBranch,
          note: noteWithCoupon,
          itemsSummary,
          items: orderItemsWithCost,
          subtotal: totals.discountedSubtotal,
          totalCost: orderTotalCost,
          netProfit: orderNetProfit,
          systemFee: totals.systemFee,
          shippingFee: totals.shippingFee,
          storeCreditUsed: creditUsed > 0 ? creditUsed : undefined,
          voucherCodeUsed: redeemedVoucherCode,
          voucherDiscountAmount:
            voucherDiscount > 0 ? voucherDiscount : undefined,
          total: finalTotal,
          cartItemKeys: cartKeysForOrder,
          paymentMethod: resolvedBankId,
          paymentMethodLabel: getPaymentMethodLabel(resolvedBankId),
          paymentAccountUsed,
          paymentStatus: isFullyCoveredByCreditOrVoucher
            ? 'ຈ່າຍແລ້ວ'
            : 'ລໍຖ້າຊຳລະ',
          paymentApprovalState: isFullyCoveredByCreditOrVoucher
            ? 'approved'
            : 'waiting',
          paidAt: isFullyCoveredByCreditOrVoucher ? orderDate : undefined,
          paidAtTimestamp: isFullyCoveredByCreditOrVoucher
            ? orderNowTs
            : undefined,
          paymentExpiresAt: isFullyCoveredByCreditOrVoucher
            ? undefined
            : orderNowTs + UNPAID_EXPIRE_MS,
          fulfillmentStage: isFullyCoveredByCreditOrVoucher
            ? 'paid'
            : 'pending_payment',
          trackingStatus: 'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ',
          receiptVerifyCode,
        };

        // Atomically deduct Store Credit and mark redeemed Voucher as used (removed from savedVoucherCodes + added to usedVoucherCodes)
        if (currentCustomer && (creditUsed > 0 || redeemedVoucherCode)) {
          const nextStoreCreditBalance =
            creditUsed > 0
              ? Math.max(0, (currentCustomer.storeCreditBalance || 0) - creditUsed)
              : currentCustomer.storeCreditBalance || 0;
          const deductTx: StoreCreditTransaction | null =
            creditUsed > 0
              ? {
                  id: `CRED-USE-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
                  type: 'order_deduct',
                  amount: -creditUsed,
                  orderId,
                  note: `ໃຊ້ຍອດສະສົມຫັກຫຼຸດໃນຄຳສັ່ງຊື້ #${orderId}`,
                  createdAt: new Date().toLocaleString('lo-LA'),
                  timestamp: Date.now(),
                }
              : null;
          const nextStoreCreditHistory = deductTx
            ? [deductTx, ...(currentCustomer.storeCreditHistory || [])]
            : currentCustomer.storeCreditHistory || [];

          const redeemedLower = redeemedVoucherCode?.toLowerCase();
          const nextSavedVoucherCodes = redeemedLower
            ? (currentCustomer.savedVoucherCodes || []).filter(
                (c) => c.toLowerCase() !== redeemedLower
              )
            : currentCustomer.savedVoucherCodes || [];
          const prevUsedCodes = currentCustomer.usedVoucherCodes || [];
          const nextUsedVoucherCodes =
            redeemedVoucherCode &&
            !prevUsedCodes.some((c) => c.toLowerCase() === redeemedLower)
              ? [redeemedVoucherCode, ...prevUsedCodes]
              : prevUsedCodes;

          const updatedAddresses = savedNewAddress
            ? [...currentCustomer.addresses, savedNewAddress].slice(0, 3)
            : currentCustomer.addresses;

          const updatedCustomer: CustomerProfile = {
            ...currentCustomer,
            addresses: updatedAddresses,
            storeCreditBalance: nextStoreCreditBalance,
            storeCreditHistory: nextStoreCreditHistory,
            savedVoucherCodes: nextSavedVoucherCodes,
            usedVoucherCodes: nextUsedVoucherCodes,
          };

          setRegisteredCustomers((prev) =>
            prev.map((c) =>
              c.customerId === currentCustomer.customerId
                ? {
                    ...c,
                    storeCreditBalance: nextStoreCreditBalance,
                    storeCreditHistory: nextStoreCreditHistory,
                    savedVoucherCodes: nextSavedVoucherCodes,
                    usedVoucherCodes: nextUsedVoucherCodes,
                  }
                : c
            )
          );

          if (hasServerCustomerSessionRef.current) {
            void syncCustomerAccountToServer({ profile: updatedCustomer });
          }
          if (
            isEligibleFirebaseCustomer(firebaseUserRef.current) &&
            firebaseUserRef.current
          ) {
            await deductCustomerCheckoutBenefitsInCloud(
              firebaseUserRef.current.uid,
              {
                storeCreditDeducted: creditUsed,
                nextStoreCreditBalance:
                  creditUsed > 0 ? nextStoreCreditBalance : undefined,
                nextStoreCreditHistory:
                  creditUsed > 0 ? nextStoreCreditHistory : undefined,
                nextSavedVoucherCodes: redeemedVoucherCode
                  ? nextSavedVoucherCodes
                  : undefined,
                nextUsedVoucherCodes: redeemedVoucherCode
                  ? nextUsedVoucherCodes
                  : undefined,
              }
            ).catch(() => {});
          }
        }

        // Atomically increment global voucher usage count + record customer/order tracking
        if (redeemedVoucherCode && matchedVoucher) {
          const usedCodeLower = redeemedVoucherCode.toLowerCase();
          const usageRecord: VoucherUsageRecord = {
            customerId: currentCustomer?.customerId || 'GUEST',
            customerName: currentCustomer?.fullName || draft.customerName,
            customerPhone: currentCustomer?.phone || draft.customerPhone,
            customerAvatarUrl: currentCustomer?.avatarUrl,
            orderId,
            usedAt: orderDate,
            usedTimestamp: Date.now(),
            discountApplied: voucherDiscount,
          };
          const nextVouchers = vouchersRef.current.map((v) =>
            v.code.toLowerCase() === usedCodeLower
              ? {
                  ...v,
                  usedCount: v.usedCount + 1,
                  usedBy: [usageRecord, ...(v.usedBy || [])],
                }
              : v
          );
          setVouchers(nextVouchers);
          broadcastLiveUpdate({ type: 'vouchers_updated', vouchers: nextVouchers });
          if (hasServerCustomerSessionRef.current) {
            void syncCustomerVoucherEventOnServer({
              action: 'use',
              code: redeemedVoucherCode,
              orderId,
              discountApplied: voucherDiscount,
            });
          }
          if (
            isEligibleFirebaseCustomer(firebaseUserRef.current) &&
            firebaseUserRef.current
          ) {
            redeemVoucherInCloud(matchedVoucher.id).catch(() => {});
          }
        }

        setOrders((prev) => {
          const next = [newOrder, ...prev];
          broadcastLiveUpdate({ type: 'orders_updated', orders: next });
          return next;
        });

        if (isFullyCoveredByCreditOrVoucher) {
          const orderedKeySet = new Set(cartKeysForOrder);
          setCart((prev) =>
            prev.filter((item) => !orderedKeySet.has(getCartItemKey(item)))
          );
        }

        void (async () => {
          if (
            !hasServerCustomerSessionRef.current &&
            currentCustomer?.phone &&
            currentCustomer?.password
          ) {
            try {
              const migrated = await loginCustomerOnServer({
                phone: currentCustomer.phone,
                password: currentCustomer.password,
                localFallbackProfile: currentCustomer,
                localFallbackState: {
                  cart: cartRef.current,
                  welcomeCouponClaimed: welcomeCouponClaimedRef.current,
                  language: languageRef.current,
                  notifications: notificationsRef.current,
                },
                localFallbackOrders: [newOrder],
              });
              if (migrated.authenticated) {
                hasServerCustomerSessionRef.current = true;
              }
            } catch {
              // fallback below
            }
          }
          await upsertCustomerOrderOnServer(newOrder);
        })();
        if (isEligibleFirebaseCustomer(firebaseUserRef.current) && firebaseUserRef.current) {
          saveOrderToCloud(firebaseUserRef.current.uid, newOrder).catch(() => {});
        }

        if (isFullyCoveredByCreditOrVoucher) {
          setPendingPaymentOrderId(null);
          setCartHubTab('packing');
          setReceiptOrderId(orderId);
          showToast(`ຊຳລະດ້ວຍຍອດສະສົມ/ບັດສ່ວນຫຼຸດຄົບຍອດແລ້ວ (#${orderId})`);
        } else {
          setPendingPaymentOrderId(orderId);
          setCartHubTab('payment');
        }
        setPendingConfirm(null);
        return;
      }

      if (pendingConfirm.kind === 'resume-order-qr') {
        setPendingPaymentOrderId(pendingConfirm.orderId);
        setCartHubTab('payment');
        setPendingConfirm(null);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'ເກີດຂໍ້ຜິດພາດໃນການດຳເນີນການ';
      showToast(msg);
      setPendingConfirm(null);
    } finally {
      setIsConfirmProcessing(false);
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartQuantityByProductId = cart.reduce<Record<string, number>>((acc, item) => {
    const pid = item.product.id;
    acc[pid] = (acc[pid] || 0) + item.quantity;
    return acc;
  }, {});
  const handleConfirmThemeMode = (mode: AppThemeMode) => {
    setThemeMode(mode);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', mode);
    }
    try {
      localStorage.setItem('minishop_theme_mode_v1', mode);
    } catch {
      // ignore storage errors
    }
    showToast(
      mode === 'dark'
        ? 'ປ່ຽນເປັນໂໝດມືດຮຽບຮ້ອຍແລ້ວ'
        : 'ປ່ຽນເປັນໂໝດສະຫວ່າງຮຽບຮ້ອຍແລ້ວ'
    );
  };
  const activeOrderCount = orders.filter((order) => {
    const st = resolveOrderStage(order);
    return st !== 'delivered' && st !== 'cancelled';
  }).length;

  const confirmDialogConfig = (() => {
    if (!pendingConfirm) return null;

    if (pendingConfirm.kind === 'save-customer') {
      return {
        title: 'ຢືນຢັນບັນທຶກຂໍ້ມູນລູກຄ້າລົງ Google Sheets',
        description: 'ຂໍ້ມູນສະມາຊິກຈະຖືກບັນທຶກລົງແທັບ Customers ໃນ Google Sheets ຂອງທ່ານ',
        details: [
          `ຊື່ລູກຄ້າ: ${pendingConfirm.customer.fullName}`,
          `ເບີໂທ: ${pendingConfirm.customer.phone}`,
          `ສະເປຣດຊີດ: ${workspaceConfig.spreadsheetTitle || 'Mini Shop - ລູກຄ້າ ສິນຄ້າ ແລະ ຄຳສັ່ງຊື້'}`,
        ],
        confirmLabel: 'ຢືນຢັນບັນທຶກ',
      };
    }

    if (pendingConfirm.kind === 'sync-products') {
      return {
        title: 'ຢືນຢັນອັບເດດສິນຄ້າລົງ Google Sheets',
        description: 'ຂໍ້ມູນຊື່ ລາຄາ ໂປຣໂມຊັນ ແລະ ສະຕັອກສິນຄ້າຈະຖືກຂຽນລົງແທັບ Products',
        details: [
          `ຈຳນວນສິນຄ້າທັງໝົດ: ${products.length} ລາຍການ`,
          `ສະເປຣດຊີດ: ${workspaceConfig.spreadsheetTitle || 'Mini Shop - ລູກຄ້າ ສິນຄ້າ ແລະ ຄຳສັ່ງຊື້'}`,
        ],
        confirmLabel: 'ຢືນຢັນບັນທຶກສິນຄ້າ',
      };
    }

    return null;
  })();

  const paymentAcceptSummary: PaymentAcceptSummary | null = (() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.kind === 'create-order') {
      const { draft } = pendingConfirm;
      const checkoutItems =
        draft.selectedItems.length > 0 ? draft.selectedItems : cart;
      const totals = calculateCheckoutTotals(checkoutItems, activeDiscountRate);
      const voucherDiscount = Math.max(
        0,
        Math.min(totals.total, draft.voucherDiscountAmount || 0)
      );
      const afterVoucher = Math.max(0, totals.total - voucherDiscount);
      const creditUsed = Math.max(
        0,
        Math.min(
          currentCustomer?.storeCreditBalance || 0,
          afterVoucher,
          draft.storeCreditUsed || 0
        )
      );
      const finalAmount = Math.max(0, afterVoucher - creditUsed);
      return {
        amount: finalAmount,
        subtotal: totals.discountedSubtotal,
        systemFee: totals.systemFee,
        shippingFee: totals.shippingFee,
        discountAmount: totals.discountAmount + voucherDiscount + creditUsed,
        itemCount: totals.totalUnits,
        paymentMethod: draft.paymentMethod,
        shippingSummary: [
          draft.shippingBranch,
          draft.province,
          draft.district,
          draft.branchName,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    if (pendingConfirm.kind === 'resume-order-qr') {
      const targetOrder = orders.find(
        (o) => o.orderId === pendingConfirm.orderId
      );
      if (!targetOrder) return null;
      const itemCount = targetOrder.items.reduce(
        (sum, i) => sum + i.quantity,
        0
      );
      return {
        amount: targetOrder.total,
        subtotal: targetOrder.subtotal,
        systemFee: targetOrder.systemFee ?? itemCount * 1000,
        shippingFee: targetOrder.shippingFee,
        itemCount,
        paymentMethod: targetOrder.paymentMethod,
        shippingSummary: targetOrder.shippingBranch,
      };
    }
    return null;
  })();

  const pageLoaderOverlay = pageLoader.active ? (
    <MiniShopPreloader
      key={pageLoader.runId}
      fading={pageLoader.fading}
      variant={
        !isAdminPortal && !isShopPortal && !isRiderPortal
          ? 'customer-kinetic'
          : 'droplet'
      }
      logoSrc={
        isAdminPortal ? '/assets/clean/logo_admin_mshop.png?v=2027admin6' : undefined
      }
      onComplete={() => {
        clearPageLoaderTimers();
        setPageLoader((prev) => ({ ...prev, active: false, fading: false }));
      }}
    />
  ) : null;

  // Shared in-app top notification box across ALL 4 portals (Customer, Admin, Shop, Rider)
  // Shown ONLY when user is actively inside the webpage in foreground (no phone OS popup)
  const topNotificationBannerNode = bannerNotification ? (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-1.5rem)] max-w-md animate-cart-pop">
      <SwipeableToast
        onDismiss={() => setBannerNotification(null)}
        showCloseButton={true}
        className="px-3 py-2 rounded-2xl bg-slate-900/95 text-white backdrop-blur-md shadow-2xl border border-white/15"
      >
        <button
          type="button"
          onClick={() => {
            if (isAdminPortal || isShopPortal || isRiderPortal) {
              setBannerNotification(null);
            } else {
              handleOpenNotification(bannerNotification);
            }
          }}
          className="w-full text-left flex items-center gap-3 hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="relative w-9 h-9 rounded-xl shrink-0 shadow-sm">
            <img
              src="/assets/notification_envelope_icon.png"
              alt="Notification"
              className="w-full h-full rounded-xl object-cover select-none"
              draggable={false}
            />
            {bannerNotification.count > 1 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center border border-slate-900">
                {bannerNotification.count}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-white truncate">
                {bannerNotification.title[language]}
              </p>
              <span className="text-[10px] text-slate-400 font-mono-tabular shrink-0">
                {bannerNotification.timeLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">
              {bannerNotification.body[language]}
            </p>
          </div>
        </button>
      </SwipeableToast>
    </div>
  ) : null;

  // =========================================================================
  // DEDICATED ADMIN PORTAL (admin.minishoplaos.net / /admin / ?portal=admin)
  // Isolated from Customer storefront — strictly super_admin & admin only
  // =========================================================================
  if (isAdminPortal) {
    if (isCheckingAdminPortalSession) {
      return (
        <div
          data-admin-portal="true"
          role="status"
          aria-live="polite"
          aria-label="Loading Mini Shop Admin Portal"
          className="w-full min-h-screen relative bg-transparent"
        >
          <AmbientGlassBackground variant="admin" />
          {pageLoaderOverlay}
        </div>
      );
    }

    const toggleAdminPortalTheme = () => {
      handleConfirmThemeMode(themeMode === 'dark' ? 'light' : 'dark');
    };

    if (!isPlatformAdmin) {
      const wrongRoleSession =
        isValidWhitelistedAdminSession(adminSession) &&
        getEffectiveSessionRole(adminSession) === 'shop_owner'
          ? adminSession
          : null;
      return (
        <>
          <AdminPortalLoginScreen
            language={language}
            onChangeLanguage={setLanguage}
            themeMode={themeMode}
            onToggleThemeMode={toggleAdminPortalTheme}
            onSuccess={handleAdminLoginSuccess}
            onOpenShopRegistration={() => setIsAdminShopRegOpen(true)}
            gameTopUpStoreCount={
              stores.filter((s) => s.shopType === 'game_topup').length
            }
            wrongRoleSession={wrongRoleSession}
            onLogoutWrongRole={handleLogoutAdminMode}
          />
          <SafeSection
            name="AdminLoginShopRegistrationModal"
            variant="inline"
            resetKey={isAdminShopRegOpen}
          >
            <ShopRegistrationModal
              isOpen={isAdminShopRegOpen}
              onClose={() => setIsAdminShopRegOpen(false)}
              currentCustomer={null}
              allowPublicSubmission={true}
              language={language}
              onChangeLanguage={setLanguage}
              themeMode={themeMode}
              onRequireLogin={() => setIsAdminShopRegOpen(false)}
              onSubmitApplication={handleSubmitPublicShopApplication}
            />
          </SafeSection>
          {toastMessage && (
            <SwipeableToast
              onDismiss={() => setToastMessage(null)}
              className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#063242] text-white text-sm font-medium shadow-lg border border-cyan-400/40 max-w-sm"
            >
              {toastMessage}
            </SwipeableToast>
          )}
          {pageLoaderOverlay}
        </>
      );
    }

    const activeReceiptOrder = receiptOrderId
      ? orders.find((o) => o.orderId === receiptOrderId) || null
      : null;
    const effectiveAdminRole = getEffectiveSessionRole(adminSession);
    const isDarkPortal = themeMode === 'dark';
    const adminPortalRoleLabel =
      effectiveAdminRole === 'super_admin'
        ? language === 'th'
          ? 'แอดมินหลัก (Super Admin)'
          : language === 'en'
          ? 'Super Admin'
          : language === 'zh'
          ? '超级管理员 (Super Admin)'
          : 'ແອັດມິນຫຼັກ (Super Admin)'
        : language === 'th'
        ? 'แอดมิน (Admin)'
        : language === 'en'
        ? 'Admin'
        : language === 'zh'
        ? '管理员 (Admin)'
        : 'ແອັດມິນ (Admin)';

    return (
      <div
        data-admin-portal="true"
        data-admin-dashboard="true"
        className={`w-full min-h-screen flex flex-col relative ${
          isDarkPortal
            ? 'bg-[#051222] text-slate-100'
            : 'bg-transparent text-[#0B2533]'
        }`}
      >
        <AmbientGlassBackground variant="admin" />
        <AdminTopHeader
          language={language}
          onChangeLanguage={setLanguage}
          themeMode={themeMode}
          onToggleThemeMode={toggleAdminPortalTheme}
          roleLabel={adminPortalRoleLabel}
          displayName={adminSession.displayName || 'Admin'}
          adminId={adminSession.adminId || OWNER_ADMIN_ID}
          isRefreshing={isRefreshingPage}
          onRefresh={() => void handleSoftRefreshCurrentPage()}
          onLogout={handleLogoutAdminMode}
        />

        <main className="relative flex-1 glass-surface-scope pb-12">
          <SafeSection
            name="DedicatedAdminPortalBackend"
            resetKey={adminSession.adminId}
          >
            <AdminBackendSection
              language={language}
              adminDisplayName={
                adminSession.displayName ||
                adminSession.adminId ||
                OWNER_ADMIN_ID
              }
              adminRole={effectiveAdminRole}
              adminShopType={adminSession.shopType}
              assignedStoreId={adminSession.storeId}
              assignedStoreName={adminSession.storeName}
              stores={stores}
              onSaveStore={handleSaveStore}
              onDeleteStore={handleDeleteStore}
              onRecoverMissingStores={handleRecoverMissingStores}
              isCloudFirestoreConnected={Boolean(firebaseUser)}
              isConnectingCloudFirestore={isConnectingCloudFirestore}
              onConnectCloudFirestore={handleConnectCloudFirestore}
              products={products}
              onSaveProductEdit={handleSaveProductEdit}
              onAddProductToStore={handleAddProductToStore}
              onDeleteProduct={handleDeleteProduct}
              onAdminDeleteReview={handleAdminDeleteReview}
              vouchers={vouchers}
              onSaveVoucher={handleSaveVoucher}
              onDeleteVoucher={handleDeleteVoucher}
              gameTopUps={gameTopUps}
              onSaveGameTopUp={handleSaveGameTopUp}
              onDeleteGameTopUp={handleDeleteGameTopUp}
              promoAds={promoAds}
              onPromoAdsChange={setPromoAds}
              registeredCustomers={registeredCustomers}
              onCustomersBulkUpdated={() => {
                void hydrateAdminFullSnapshot();
              }}
              onResetCustomerPassword={handleResetCustomerPassword}
              onAdminUpdateCustomerKyc={handleAdminUpdateCustomerKyc}
              onApproveCustomerKyc={handleApproveCustomerKyc}
              onRejectCustomerKyc={handleRejectCustomerKyc}
              onAdminCreateCustomer={handleAdminCreateCustomer}
              onAdminUpdateCustomer={handleAdminUpdateCustomer}
              onToggleBlockCustomer={handleToggleBlockCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onBulkDeleteCustomers={handleBulkDeleteCustomers}
              orders={orders}
              onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
              onConfirmBankPaymentReceived={handleConfirmBankPaymentReceived}
              onRejectBankPayment={handleRejectBankPayment}
              onUpdateOrderTrackingStatus={handleUpdateOrderTrackingStatus}
              onAdminUpdateOrderStage={handleAdminUpdateOrderStage}
              shopApplications={shopApplications}
              onUpdateShopApplication={handleAdminUpdateShopApplication}
              onRejectShopApplication={handleAdminRejectShopApplication}
              onApproveShopApplication={handleAdminApproveShopApplication}
              onAdminFullShopOwnerCreated={handleAdminFullShopOwnerCreated}
              pendingRiders={adminRiders.filter((r) => r.status === 'pending_approval')}
              onApproveRider={handleApprovePendingRider}
              onAdminSetOrderOutcome={handleAdminSetOrderOutcome}
              onMarkOrderOutOfStockRefund={handleMarkOrderOutOfStockRefund}
              onUploadShippingBill={handleUploadShippingBill}
              onClearAllOrders={handleClearAllOrders}
              bankSettings={bankSettings}
              onSaveBankSettings={handleSaveBankSettings}
              adminExpenses={adminExpenses}
              onAddAdminExpense={handleAddAdminExpense}
              onUpdateAdminExpense={handleUpdateAdminExpense}
              onDeleteAdminExpense={handleDeleteAdminExpense}
              onExportFinanceReportToGoogleSheets={
                handleExportFinanceReportToGoogleSheets
              }
              onRequestSyncProductsToSheet={() =>
                setPendingConfirm({ kind: 'sync-products' })
              }
              onPullProductsFromSheet={handlePullProductsFromSheet}
              googleUser={googleUser}
              needsGoogleAuth={!googleUser || !getAccessToken()}
              isLoggingInGoogle={isLoggingInGoogle}
              onGoogleLogin={handleGoogleLogin}
              onGoogleLogout={handleGoogleLogout}
              workspaceConfig={workspaceConfig}
              onUpdateNotifyEmail={(email) =>
                setWorkspaceConfig((prev) => ({ ...prev, notifyEmail: email }))
              }
              onCreateNewSheet={handleCreateNewSheet}
              onConnectExistingSheet={handleConnectExistingSheet}
              isSheetBusy={isSheetBusy}
              sheetCustomers={sheetCustomers}
              onRefreshSheetData={handleRefreshSheetData}
              workspaceFeedback={workspaceFeedback}
              initialAdminTab={
                (emailDeepLink?.tab as
                  | 'orders'
                  | 'stores'
                  | 'shop_apps'
                  | 'customers'
                  | 'payments'
                  | 'vouchers'
                  | 'game_topup'
                  | 'ads'
                  | 'reviews'
                  | 'chats'
                  | 'admins'
                  | 'workspace'
                  | undefined) || 'orders'
              }
              initialFocusOrderId={emailDeepLink?.orderId}
              shippingNotifyByOrder={shippingNotifyByOrder}
            />
          </SafeSection>
        </main>

        {activeReceiptOrder && (
          <SafeSection
            name="AdminPortalReceiptModal"
            variant="inline"
            resetKey={receiptOrderId}
          >
            <StoreReceiptModal
              order={activeReceiptOrder}
              language={language}
              onClose={() => setReceiptOrderId(null)}
            />
          </SafeSection>
        )}

        <ConfirmDialog
          open={Boolean(confirmDialogConfig)}
          title={confirmDialogConfig?.title || ''}
          description={confirmDialogConfig?.description || ''}
          details={confirmDialogConfig?.details || []}
          confirmLabel={confirmDialogConfig?.confirmLabel || 'ຢືນຢັນ'}
          isProcessing={isConfirmProcessing}
          onConfirm={handleConfirmExecution}
          onCancel={() => {
            if (!isConfirmProcessing) setPendingConfirm(null);
          }}
        />

        {pendingAdminApproval && (
          <SafeSection
            name="AdminPortalEmailApprovalModal"
            variant="inline"
            resetKey={pendingAdminApproval.token}
          >
            <AdminEmailApprovalModal
              approvalToken={pendingAdminApproval.token}
              approvalRequestId={pendingAdminApproval.requestId || null}
              language={language}
              workspaceConfig={workspaceConfig}
              onUpdateWorkspaceSheet={(meta) =>
                setWorkspaceConfig((prev) => ({
                  ...prev,
                  spreadsheetId: meta.spreadsheetId,
                  spreadsheetTitle: meta.title,
                  spreadsheetUrl: meta.spreadsheetUrl,
                }))
              }
              onApprovedSession={handleAdminEmailApprovalSuccess}
              onClose={() => setPendingAdminApproval(null)}
            />
          </SafeSection>
        )}

        {!activeReceiptOrder && !pendingConfirm && !pendingAdminApproval && (
          <PushNotificationPrompt
            language={language}
            customerId={adminSession.adminId}
            phone={adminSession.phone}
            role="admin"
            onEnabled={(msg) => showToast(msg)}
          />
        )}

        {topNotificationBannerNode}
        {toastMessage && (
          <SwipeableToast
            onDismiss={() => setToastMessage(null)}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#063242] text-white text-sm font-medium shadow-lg border border-cyan-400/40 max-w-sm"
          >
            {toastMessage}
          </SwipeableToast>
        )}
        {pageLoaderOverlay}
      </div>
    );
  }

  // =========================================================================
  // DEDICATED MERCHANT / SHOP PORTAL (shop.minishoplaos.net / /shop / ?portal=shop)
  // Isolated from Customer storefront & Admin Portal — strictly shop_owner only
  // =========================================================================
  if (isShopPortal) {
    if (isCheckingShopPortalSession) {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading Mini Shop Merchant Portal"
          className="w-full min-h-screen relative bg-transparent"
        >
          <AmbientGlassBackground />
          {pageLoaderOverlay}
        </div>
      );
    }

    const toggleShopPortalTheme = () => {
      handleConfirmThemeMode(themeMode === 'dark' ? 'light' : 'dark');
    };

    if (!isShopOwnerSession) {
      const wrongRoleSession =
        isValidWhitelistedAdminSession(adminSession) &&
        getEffectiveSessionRole(adminSession) !== 'shop_owner'
          ? adminSession
          : null;
      return (
        <>
          <ShopPortalLoginScreen
            language={language}
            onChangeLanguage={setLanguage}
            themeMode={themeMode}
            onToggleThemeMode={toggleShopPortalTheme}
            onSuccess={handleAdminLoginSuccess}
            wrongRoleSession={wrongRoleSession}
            onLogoutWrongRole={handleLogoutAdminMode}
          />
          {toastMessage && (
            <SwipeableToast
              onDismiss={() => setToastMessage(null)}
              className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-amber-950 text-white text-sm font-medium shadow-lg border border-amber-700 max-w-sm"
            >
              {toastMessage}
            </SwipeableToast>
          )}
          {pageLoaderOverlay}
        </>
      );
    }

    const activeReceiptOrder = receiptOrderId
      ? orders.find((o) => o.orderId === receiptOrderId) || null
      : null;
    const isDarkPortal = themeMode === 'dark';
    const storefrontOrigin = getCustomerStorefrontUrl().replace(/\/+$/, '');
    const myStorefrontUrl = adminSession.storeId
      ? `${storefrontOrigin}/store/${encodeURIComponent(adminSession.storeId)}`
      : `${storefrontOrigin}/`;
    const activeShopStore = adminSession.storeId
      ? stores.find((s) => s.id === adminSession.storeId)
      : undefined;
    const isGameTopUpMerchant =
      adminSession.shopType === 'game_topup' ||
      activeShopStore?.shopType === 'game_topup';
    const shopPortalTypeLabel = isGameTopUpMerchant
      ? language === 'th'
        ? 'ร้านเติมเกม (Game Top-Up)'
        : language === 'en'
        ? 'Game Top-Up Store'
        : language === 'zh'
        ? '游戏充值店'
        : 'ຮ້ານເຕີມເກມ'
      : language === 'th'
      ? 'เจ้าของร้านค้า (Shop Owner)'
      : language === 'en'
      ? 'Shop Owner'
      : language === 'zh'
      ? '商家店铺 (Shop Owner)'
      : 'ເຈົ້າຂອງຮ້ານ (Shop Owner)';
    const merchantStoreTitle =
      activeShopStore?.name || adminSession.storeName || 'Mini Shop Merchant';
    const merchantHeaderLogo =
      activeShopStore?.logoUrl || '/assets/clean/logo_shop_portal.png?v=2027shop2';

    return (
      <div
        className={`w-full min-h-screen flex flex-col relative ${
          isDarkPortal
            ? 'bg-[#170E07] text-amber-50'
            : 'bg-transparent text-[#2B1707]'
        }`}
      >
        <AmbientGlassBackground />
        <header
          className={`sticky top-0 z-30 w-full backdrop-blur-2xl border-b transition-colors ${
            isDarkPortal
              ? 'bg-[#22140A]/94 border-amber-500/25 shadow-[0_8px_28px_-10px_rgba(12,6,2,0.78)]'
              : 'bg-gradient-to-r from-white/94 via-[#FFFBEB]/92 to-[#FEF3C7]/90 border-amber-200/80 shadow-[0_8px_28px_-10px_rgba(180,83,9,0.16)]'
          }`}
        >
          <div className="w-full px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            {/* Brand + Store Identity */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-white via-[#F0FAFF] to-[#DFF5FF] border border-sky-200/80 shadow-xs flex items-center justify-center p-1">
                <img
                  src="/assets/clean/logo_shop_portal.png?v=2027shop2"
                  alt="Mini Shop Merchant"
                  className="w-full h-full object-contain"
                />
              </div>
              {activeShopStore?.logoUrl && (
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center p-1 shrink-0">
                  <img
                    src={merchantHeaderLogo}
                    alt={merchantStoreTitle}
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = '1';
                        target.src = '/assets/clean/logo_shop_portal.png?v=2027shop2';
                      }
                    }}
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p
                    className={`font-display text-sm sm:text-base font-extrabold leading-tight truncate ${
                      isDarkPortal ? 'text-white' : 'text-[#451A03]'
                    }`}
                  >
                    {merchantStoreTitle}
                  </p>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0 ${
                      isGameTopUpMerchant ? 'bg-indigo-600' : 'bg-amber-600'
                    }`}
                  >
                    {shopPortalTypeLabel}
                  </span>
                </div>
                <p
                  className={`text-[11px] font-mono-tabular truncate ${
                    isDarkPortal ? 'text-amber-200/80' : 'text-[#78350F]'
                  }`}
                >
                  {adminSession.displayName || 'Shop Owner'} · ID:{' '}
                  {adminSession.adminId || adminSession.storeId || ''}
                </p>
              </div>
            </div>

            {/* Utility Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
              <div
                className={`hidden md:inline-flex items-center gap-0.5 p-0.5 rounded-full border ${
                  isDarkPortal
                    ? 'bg-stone-900/85 border-amber-500/30'
                    : 'bg-white/90 border-amber-200'
                }`}
              >
                {(['lo', 'th', 'en', 'zh'] as const).map((langCode) => (
                  <button
                    key={langCode}
                    type="button"
                    onClick={() => setLanguage(langCode)}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      language === langCode
                        ? 'bg-amber-600 text-white'
                        : isDarkPortal
                        ? 'text-amber-100/80 hover:text-white'
                        : 'text-amber-900/75 hover:text-amber-950'
                    }`}
                  >
                    {langCode === 'lo'
                      ? 'ລາວ'
                      : langCode === 'th'
                      ? 'ไทย'
                      : langCode === 'en'
                      ? 'EN'
                      : '中文'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={toggleShopPortalTheme}
                title={isDarkPortal ? 'Light Mode' : 'Dark Mode'}
                aria-label={isDarkPortal ? 'Light Mode' : 'Dark Mode'}
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-[0.95] cursor-pointer ${
                  isDarkPortal
                    ? 'bg-stone-900/90 border-amber-500/35 text-amber-300 hover:bg-stone-800'
                    : 'bg-white border-amber-200 text-amber-700 hover:bg-amber-50 shadow-xs'
                }`}
              >
                {isDarkPortal ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <a
                href={myStorefrontUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={myStorefrontUrl}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-full border transition-all cursor-pointer ${
                  isDarkPortal
                    ? 'bg-stone-900/85 border-amber-500/35 text-amber-200 hover:bg-stone-800'
                    : 'bg-white/95 border-amber-200 text-[#451A03] hover:bg-white shadow-xs'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">
                  {language === 'th'
                    ? 'ดูหน้าร้านของฉัน'
                    : language === 'en'
                    ? 'My Storefront'
                    : language === 'zh'
                    ? '查看我的店铺'
                    : 'ເບິ່ງໜ້າຮ້ານຂອງຂ້ອຍ'}
                </span>
              </a>

              <button
                type="button"
                onClick={() => void handleSoftRefreshCurrentPage()}
                disabled={isRefreshingPage}
                title="ໂຫຼດຂໍ້ມູນໃໝ່"
                aria-label="ໂຫຼດຂໍ້ມູນໃໝ່"
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-[0.95] disabled:opacity-70 shrink-0 cursor-pointer ${
                  isDarkPortal
                    ? 'bg-stone-900/90 border-amber-500/35 text-amber-300 hover:bg-stone-800'
                    : 'bg-gradient-to-br from-white via-[#FFFBEB] to-[#FEF3C7] border-white ring-1 ring-amber-200/90 text-[#B45309] shadow-xs'
                }`}
              >
                <RefreshCw
                  className={`w-4 h-4 stroke-[2.5] ${
                    isRefreshingPage ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={handleLogoutAdminMode}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-bold text-white btn-3d-red rounded-full shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {language === 'th'
                    ? 'ออกจากระบบ'
                    : language === 'en'
                    ? 'Logout'
                    : language === 'zh'
                    ? '退出登录'
                    : 'ອອກຈາກລະບົບ'}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="relative flex-1 glass-surface-scope pb-12">
          <SafeSection
            name="DedicatedShopPortalBackend"
            resetKey={adminSession.storeId || adminSession.adminId}
          >
            <AdminBackendSection
              language={language}
              adminDisplayName={
                adminSession.displayName || adminSession.adminId || 'Shop Owner'
              }
              adminRole="shop_owner"
              adminShopType={
                adminSession.shopType || activeShopStore?.shopType
              }
              assignedStoreId={adminSession.storeId}
              assignedStoreName={
                activeShopStore?.name || adminSession.storeName
              }
              stores={stores}
              onSaveStore={handleSaveStore}
              onRecoverMissingStores={handleRecoverMissingStores}
              isCloudFirestoreConnected={Boolean(firebaseUser)}
              isConnectingCloudFirestore={isConnectingCloudFirestore}
              onConnectCloudFirestore={handleConnectCloudFirestore}
              products={products}
              onSaveProductEdit={handleSaveProductEdit}
              onAddProductToStore={handleAddProductToStore}
              onDeleteProduct={handleDeleteProduct}
              vouchers={vouchers}
              onSaveVoucher={handleSaveVoucher}
              onDeleteVoucher={handleDeleteVoucher}
              gameTopUps={gameTopUps}
              onSaveGameTopUp={handleSaveGameTopUp}
              onDeleteGameTopUp={handleDeleteGameTopUp}
              promoAds={promoAds}
              onPromoAdsChange={setPromoAds}
              registeredCustomers={registeredCustomers}
              onResetCustomerPassword={handleResetCustomerPassword}
              orders={orders}
              onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
              onConfirmBankPaymentReceived={handleConfirmBankPaymentReceived}
              onRejectBankPayment={handleRejectBankPayment}
              onUpdateOrderTrackingStatus={handleUpdateOrderTrackingStatus}
              onAdminUpdateOrderStage={handleAdminUpdateOrderStage}
              onAdminSetOrderOutcome={handleAdminSetOrderOutcome}
              onUploadShippingBill={handleUploadShippingBill}
              bankSettings={bankSettings}
              onSaveBankSettings={handleSaveBankSettings}
              adminExpenses={adminExpenses}
              onAddAdminExpense={handleAddAdminExpense}
              onUpdateAdminExpense={handleUpdateAdminExpense}
              onDeleteAdminExpense={handleDeleteAdminExpense}
              onRequestSyncProductsToSheet={() => {}}
              onPullProductsFromSheet={async () => {}}
              googleUser={null}
              needsGoogleAuth={false}
              isLoggingInGoogle={false}
              onGoogleLogin={() => {}}
              onGoogleLogout={() => {}}
              workspaceConfig={workspaceConfig}
              onUpdateNotifyEmail={() => {}}
              onCreateNewSheet={async () => {}}
              onConnectExistingSheet={async () => {}}
              isSheetBusy={false}
              sheetCustomers={[]}
              onRefreshSheetData={async () => {}}
              workspaceFeedback={null}
              initialAdminTab={
                (emailDeepLink?.tab as
                  | 'orders'
                  | 'stores'
                  | 'payments'
                  | 'game_topup'
                  | 'ads'
                  | 'chats'
                  | undefined) || (isGameTopUpMerchant ? 'game_topup' : 'orders')
              }
              initialFocusOrderId={emailDeepLink?.orderId}
              shippingNotifyByOrder={shippingNotifyByOrder}
            />
          </SafeSection>
        </main>

        {activeReceiptOrder && (
          <SafeSection
            name="ShopPortalReceiptModal"
            variant="inline"
            resetKey={receiptOrderId}
          >
            <StoreReceiptModal
              order={activeReceiptOrder}
              language={language}
              onClose={() => setReceiptOrderId(null)}
            />
          </SafeSection>
        )}

        <ConfirmDialog
          open={Boolean(confirmDialogConfig)}
          title={confirmDialogConfig?.title || ''}
          description={confirmDialogConfig?.description || ''}
          details={confirmDialogConfig?.details || []}
          confirmLabel={confirmDialogConfig?.confirmLabel || 'ຢືນຢັນ'}
          isProcessing={isConfirmProcessing}
          onConfirm={handleConfirmExecution}
          onCancel={() => {
            if (!isConfirmProcessing) setPendingConfirm(null);
          }}
        />

        {!activeReceiptOrder && !pendingConfirm && (
          <PushNotificationPrompt
            language={language}
            customerId={adminSession.adminId}
            phone={adminSession.phone}
            role="shop_owner"
            onEnabled={(msg) => showToast(msg)}
          />
        )}

        {topNotificationBannerNode}
        {toastMessage && (
          <SwipeableToast
            onDismiss={() => setToastMessage(null)}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-amber-950 text-white text-sm font-medium shadow-lg border border-amber-700 max-w-sm"
          >
            {toastMessage}
          </SwipeableToast>
        )}
        {pageLoaderOverlay}
      </div>
    );
  }

  // =========================================================================
  // DEDICATED RIDER PORTAL (rider.minishoplaos.net / /rider / ?portal=rider)
  // Isolated mobile-first delivery app — strictly verified rider sessions only
  // =========================================================================
  if (isRiderPortal) {
    if (isCheckingRiderPortalSession) {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading Mini Shop Rider Portal"
          className="w-full min-h-screen relative bg-transparent"
        >
          <AmbientGlassBackground />
          {pageLoaderOverlay}
        </div>
      );
    }

    const toggleRiderPortalTheme = () => {
      handleConfirmThemeMode(themeMode === 'dark' ? 'light' : 'dark');
    };

    if (!isValidRiderSession(riderSession)) {
      return (
        <>
          <RiderPortalLoginScreen
            language={language}
            onChangeLanguage={setLanguage}
            themeMode={themeMode}
            onToggleThemeMode={toggleRiderPortalTheme}
            onSuccess={handleRiderLoginSuccess}
          />
          {toastMessage && (
            <SwipeableToast
              onDismiss={() => setToastMessage(null)}
              className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-950 text-white text-sm font-medium shadow-lg border border-emerald-700 max-w-sm"
            >
              {toastMessage}
            </SwipeableToast>
          )}
          {pageLoaderOverlay}
        </>
      );
    }

    const isDarkRiderPortal = themeMode === 'dark';
    const storefrontOrigin = getCustomerStorefrontUrl();
    const riderBadgeLabel =
      language === 'th'
        ? 'ไรเดอร์จัดส่ง'
        : language === 'en'
        ? 'Express Rider'
        : language === 'zh'
        ? '配送骑手'
        : 'ໄຣເດີ້ຈັດສົ່ງ';

    return (
      <div
        className={`w-full min-h-screen flex flex-col relative ${
          isDarkRiderPortal
            ? 'bg-[#031A14] text-emerald-50'
            : 'bg-gradient-to-b from-[#ECFDF5] via-[#F7FEFA] to-[#ECFDF5] text-[#064E3B]'
        }`}
      >
        <header
          className={`sticky top-0 z-30 w-full backdrop-blur-2xl border-b transition-colors ${
            isDarkRiderPortal
              ? 'bg-[#05241C]/94 border-emerald-500/25 shadow-[0_8px_28px_-10px_rgba(2,12,8,0.82)]'
              : 'bg-gradient-to-r from-white/94 via-[#ECFDF5]/92 to-[#D1FAE5]/88 border-emerald-200/80 shadow-[0_8px_28px_-10px_rgba(5,150,105,0.16)]'
          }`}
        >
          <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            {/* Brand + Rider Identity */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 shrink-0 flex items-center justify-center overflow-visible">
                <img
                  src="/assets/clean/logo_rider_portal.png?v=2027rider2"
                  alt="Mini Shop Rider"
                  className="w-11 h-11 object-contain drop-shadow-[0_2px_6px_rgba(14,194,200,0.28)]"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p
                    className={`font-display text-sm sm:text-base font-extrabold leading-tight truncate ${
                      isDarkRiderPortal ? 'text-white' : 'text-[#064E3B]'
                    }`}
                  >
                    {riderSession.displayName || 'Mini Shop Rider'}
                  </p>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shrink-0">
                    {riderBadgeLabel}
                  </span>
                </div>
                <p
                  className={`text-[11px] font-mono truncate ${
                    isDarkRiderPortal ? 'text-emerald-200/80' : 'text-[#047857]'
                  }`}
                >
                  ID: {riderSession.riderId} · {riderSession.phone}
                </p>
              </div>
            </div>

            {/* Utility Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div
                className={`hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-full border ${
                  isDarkRiderPortal
                    ? 'bg-emerald-950/90 border-emerald-500/30'
                    : 'bg-white/90 border-emerald-200'
                }`}
              >
                {(['lo', 'th', 'en', 'zh'] as const).map((langCode) => (
                  <button
                    key={langCode}
                    type="button"
                    onClick={() => setLanguage(langCode)}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      language === langCode
                        ? 'bg-emerald-600 text-white'
                        : isDarkRiderPortal
                        ? 'text-emerald-100/80 hover:text-white'
                        : 'text-emerald-900/75 hover:text-emerald-950'
                    }`}
                  >
                    {langCode === 'lo'
                      ? 'ລາວ'
                      : langCode === 'th'
                      ? 'ไทย'
                      : langCode === 'en'
                      ? 'EN'
                      : '中文'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={toggleRiderPortalTheme}
                title={isDarkRiderPortal ? 'Light Mode' : 'Dark Mode'}
                aria-label={isDarkRiderPortal ? 'Light Mode' : 'Dark Mode'}
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-[0.95] cursor-pointer ${
                  isDarkRiderPortal
                    ? 'bg-emerald-950/90 border-emerald-500/35 text-emerald-300 hover:bg-emerald-900'
                    : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50 shadow-xs'
                }`}
              >
                {isDarkRiderPortal ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <a
                href={storefrontOrigin}
                target="_blank"
                rel="noopener noreferrer"
                title={storefrontOrigin}
                className={`hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-full border transition-all ${
                  isDarkRiderPortal
                    ? 'bg-emerald-950/85 border-emerald-500/35 text-emerald-200 hover:bg-emerald-900'
                    : 'bg-white/95 border-emerald-200 text-[#064E3B] hover:bg-white shadow-xs'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {language === 'th'
                    ? 'หน้าร้าน'
                    : language === 'en'
                    ? 'Store'
                    : language === 'zh'
                    ? '商城'
                    : 'ໜ້າຮ້ານ'}
                </span>
              </a>

              <button
                type="button"
                onClick={() => void handleLogoutRider()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition-all active:scale-[0.97] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {language === 'th'
                    ? 'ออก'
                    : language === 'en'
                    ? 'Sign Out'
                    : language === 'zh'
                    ? '退出'
                    : 'ອອກ'}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full relative z-10">
          <SafeSection name="RiderPortalDashboard" variant="section">
            <RiderPortalDashboard
              language={language}
              themeMode={themeMode}
              session={riderSession}
              onSessionUpdated={setRiderSession}
              onOrderSynced={(updatedOrder) => {
                setOrders((prev) => {
                  const exists = prev.some((o) => o.orderId === updatedOrder.orderId);
                  return exists
                    ? prev.map((o) =>
                        o.orderId === updatedOrder.orderId ? updatedOrder : o
                      )
                    : [updatedOrder, ...prev];
                });
                if (firebaseUserRef.current) {
                  saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(
                    () => {}
                  );
                }
              }}
              onNotify={(msg) => showToast(msg)}
            />
          </SafeSection>
        </main>

        <PushNotificationPrompt
          language={language}
          customerId={riderSession.riderId}
          phone={riderSession.phone}
          role="rider"
          onEnabled={(msg) => showToast(msg)}
        />

        {topNotificationBannerNode}
        {toastMessage && (
          <SwipeableToast
            onDismiss={() => setToastMessage(null)}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-950 text-white text-sm font-medium shadow-lg border border-emerald-600 max-w-sm"
          >
            {toastMessage}
          </SwipeableToast>
        )}
        {pageLoaderOverlay}
      </div>
    );
  }

  // Wait cleanly on ambient background only while restoring an uncached session
  // (The transparent Blue Water Droplet Swirl Preloader plays smoothly on top of the live site)
  if (!currentCustomer && isRestoringSession) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading Mini Shop"
        className="w-full min-h-screen relative bg-transparent"
      >
        <AmbientGlassBackground />
      </div>
    );
  }

  // Direct Admin Auto-Login entry (e.g. clicking Magic Link / Approve / Reject from Gmail without prior customer login)
  if (!currentCustomer && adminSession.authenticated && activeView === 'admin') {
    const activeReceiptOrder = receiptOrderId
      ? orders.find((o) => o.orderId === receiptOrderId) || null
      : null;
    const standaloneRole = getEffectiveSessionRole(adminSession);
    const isStandaloneAdmin = standaloneRole !== 'shop_owner';
    const standaloneAdminRoleLabel =
      standaloneRole === 'super_admin'
        ? language === 'th'
          ? 'แอดมินหลัก (Super Admin)'
          : language === 'en'
          ? 'Super Admin'
          : language === 'zh'
          ? '超级管理员 (Super Admin)'
          : 'ແອັດມິນຫຼັກ (Super Admin)'
        : language === 'th'
        ? 'แอดมิน (Admin)'
        : language === 'en'
        ? 'Admin'
        : language === 'zh'
        ? '管理员 (Admin)'
        : 'ແອັດມິນ (Admin)';
    return (
      <div
        data-admin-portal={isStandaloneAdmin ? 'true' : undefined}
        data-admin-dashboard={isStandaloneAdmin ? 'true' : undefined}
        className={`w-full min-h-screen flex flex-col relative ${
          isStandaloneAdmin && themeMode === 'dark'
            ? 'bg-[#051222] text-slate-100'
            : 'bg-transparent text-[#0B2533]'
        }`}
      >
        <AmbientGlassBackground variant={isStandaloneAdmin ? 'admin' : 'default'} />
        {isStandaloneAdmin ? (
          <AdminTopHeader
            language={language}
            onChangeLanguage={setLanguage}
            themeMode={themeMode}
            onToggleThemeMode={() =>
              handleConfirmThemeMode(themeMode === 'dark' ? 'light' : 'dark')
            }
            roleLabel={standaloneAdminRoleLabel}
            displayName={adminSession.displayName || 'Admin'}
            adminId={adminSession.adminId || OWNER_ADMIN_ID}
            isRefreshing={isRefreshingPage}
            onRefresh={() => void handleSoftRefreshCurrentPage()}
            onLogout={handleLogoutAdminMode}
          />
        ) : (
          <header className="sticky top-0 z-30 w-full h-16 bg-gradient-to-r from-white/86 via-[#EDF6FF]/86 to-[#DCF0FF]/86 backdrop-blur-2xl border-b border-white/90 shadow-[0_8px_28px_-10px_rgba(10,52,99,0.18)]">
            <div className="w-full h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-extrabold text-[#0A2540] truncate">
                    {`Mini Shop · ${adminSession.storeName || 'ໂໝດເຈົ້າຂອງຮ້ານ'}`}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#3C5675] truncate">
                    ID: {adminSession.adminId || OWNER_ADMIN_ID} · ໂທ {adminSession.phone || '02097315462'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleLogoutAdminMode}
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-bold text-white btn-3d-red rounded-full shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>ອອກຈາກແອັດມິນ</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSoftRefreshCurrentPage()}
                  disabled={isRefreshingPage}
                  title="ໂຫຼດຂໍ້ມູນໃໝ່"
                  aria-label="ໂຫຼດຂໍ້ມູນໃໝ່"
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-white via-[#EEF7FF] to-[#D4EAFF] hover:from-white hover:to-[#C0E2FF] border border-white ring-1 ring-sky-200/80 shadow-[0_6px_16px_-4px_rgba(2,132,199,0.34)] flex items-center justify-center text-[#0369A1] transition-all active:scale-[0.95] disabled:opacity-70 shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 stroke-[2.5] ${isRefreshingPage ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>
            </div>
          </header>
        )}
        <main className="relative flex-1 glass-surface-scope">
          <SafeSection name="StandaloneAdminBackend" resetKey={adminSession.adminId}>
            <AdminBackendSection
              language={language}
              adminDisplayName={adminSession.displayName || adminSession.adminId || OWNER_ADMIN_ID}
              adminRole={getEffectiveSessionRole(adminSession)}
              adminShopType={adminSession.shopType}
              assignedStoreId={adminSession.storeId}
              assignedStoreName={adminSession.storeName}
              stores={stores}
              onSaveStore={handleSaveStore}
              onDeleteStore={handleDeleteStore}
              onRecoverMissingStores={handleRecoverMissingStores}
              isCloudFirestoreConnected={Boolean(firebaseUser)}
              isConnectingCloudFirestore={isConnectingCloudFirestore}
              onConnectCloudFirestore={handleConnectCloudFirestore}
              products={products}
              onSaveProductEdit={handleSaveProductEdit}
              onAddProductToStore={handleAddProductToStore}
              onDeleteProduct={handleDeleteProduct}
              vouchers={vouchers}
              onSaveVoucher={handleSaveVoucher}
              onDeleteVoucher={handleDeleteVoucher}
              gameTopUps={gameTopUps}
              onSaveGameTopUp={handleSaveGameTopUp}
              onDeleteGameTopUp={handleDeleteGameTopUp}
              promoAds={promoAds}
              onPromoAdsChange={setPromoAds}
              registeredCustomers={registeredCustomers}
              onCustomersBulkUpdated={() => {
                void hydrateAdminFullSnapshot();
              }}
              onResetCustomerPassword={handleResetCustomerPassword}
              onAdminUpdateCustomerKyc={handleAdminUpdateCustomerKyc}
              onApproveCustomerKyc={handleApproveCustomerKyc}
              onRejectCustomerKyc={handleRejectCustomerKyc}
              onAdminCreateCustomer={handleAdminCreateCustomer}
              onAdminUpdateCustomer={handleAdminUpdateCustomer}
              onToggleBlockCustomer={handleToggleBlockCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onBulkDeleteCustomers={handleBulkDeleteCustomers}
              orders={orders}
              onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
              onConfirmBankPaymentReceived={handleConfirmBankPaymentReceived}
              onRejectBankPayment={handleRejectBankPayment}
              onUpdateOrderTrackingStatus={handleUpdateOrderTrackingStatus}
              onAdminUpdateOrderStage={handleAdminUpdateOrderStage}
              shopApplications={shopApplications}
              onUpdateShopApplication={handleAdminUpdateShopApplication}
              onRejectShopApplication={handleAdminRejectShopApplication}
              onApproveShopApplication={handleAdminApproveShopApplication}
              onAdminFullShopOwnerCreated={handleAdminFullShopOwnerCreated}
              onAdminSetOrderOutcome={handleAdminSetOrderOutcome}
              onMarkOrderOutOfStockRefund={handleMarkOrderOutOfStockRefund}
              onUploadShippingBill={handleUploadShippingBill}
              onClearAllOrders={handleClearAllOrders}
              bankSettings={bankSettings}
              onSaveBankSettings={handleSaveBankSettings}
              adminExpenses={adminExpenses}
              onAddAdminExpense={handleAddAdminExpense}
              onUpdateAdminExpense={handleUpdateAdminExpense}
              onDeleteAdminExpense={handleDeleteAdminExpense}
              onExportFinanceReportToGoogleSheets={handleExportFinanceReportToGoogleSheets}
              onRequestSyncProductsToSheet={() => setPendingConfirm({ kind: 'sync-products' })}
              onPullProductsFromSheet={handlePullProductsFromSheet}
              googleUser={googleUser}
              needsGoogleAuth={!googleUser || !getAccessToken()}
              isLoggingInGoogle={isLoggingInGoogle}
              onGoogleLogin={handleGoogleLogin}
              onGoogleLogout={handleGoogleLogout}
              workspaceConfig={workspaceConfig}
              onUpdateNotifyEmail={(email) =>
                setWorkspaceConfig((prev) => ({ ...prev, notifyEmail: email }))
              }
              onCreateNewSheet={handleCreateNewSheet}
              onConnectExistingSheet={handleConnectExistingSheet}
              isSheetBusy={isSheetBusy}
              sheetCustomers={sheetCustomers}
              onRefreshSheetData={handleRefreshSheetData}
              workspaceFeedback={workspaceFeedback}
              initialAdminTab={
                (emailDeepLink?.tab as
                  | 'orders'
                  | 'stores'
                  | 'shop_apps'
                  | 'customers'
                  | 'payments'
                  | 'vouchers'
                  | 'game_topup'
                  | 'ads'
                  | 'chats'
                  | 'admins'
                  | 'workspace'
                  | undefined) || 'orders'
              }
              initialFocusOrderId={emailDeepLink?.orderId}
              shippingNotifyByOrder={shippingNotifyByOrder}
            />
          </SafeSection>
        </main>
        {activeReceiptOrder && (
          <SafeSection name="StandaloneReceiptModal" variant="inline" resetKey={receiptOrderId}>
            <StoreReceiptModal
              order={activeReceiptOrder}
              language={language}
              onClose={() => setReceiptOrderId(null)}
            />
          </SafeSection>
        )}
        {toastMessage && (
          <SwipeableToast
            onDismiss={() => setToastMessage(null)}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800 max-w-sm"
          >
            {toastMessage}
          </SwipeableToast>
        )}
        {pageLoaderOverlay}
      </div>
    );
  }

  // STRICT AUTH GATE: Unauthenticated visitors see Contact Channels + Login/Register + Direct Admin Login
  // Unauthenticated users strictly see the Customer Login / Register Gate ONLY (Admin entry lives exclusively inside Profile)
  if (!currentCustomer) {
    const sharedStoreForBanner = pendingSharedStoreId
      ? stores.find(
          (s) =>
            s.id.toLowerCase() === pendingSharedStoreId.toLowerCase() ||
            (s.shopCode &&
              s.shopCode.toLowerCase() === pendingSharedStoreId.toLowerCase())
        )?.name || pendingSharedStoreId
      : null;
    return (
      <>
        <UnauthGateView
          language={language}
          onChangeLanguage={setLanguage}
          onOpenLogin={() => {
            setAuthGateMode('login');
            setShowAuthGate(true);
          }}
          onOpenRegister={() => {
            setAuthGateMode('register');
            setShowAuthGate(true);
          }}
          onGoogleCustomerSignIn={handleGoogleCustomerSignIn}
          onCopyContact={handleCopyContact}
          supportEmail={workspaceConfig.notifyEmail || googleUser?.email || undefined}
          onRefresh={() => void handleSoftRefreshCurrentPage()}
          isRefreshing={isRefreshingPage}
          sharedStoreBannerName={sharedStoreForBanner}
          blockedNotice={blockedAuthNotice}
          onClearBlockedNotice={() => setBlockedAuthNotice(null)}
        />

        <AuthGateModal
          open={showAuthGate}
          initialMode={authGateMode}
          language={language}
          registeredCustomers={registeredCustomers}
          onLoginSuccess={handleLoginSuccess}
          onLoginWithCredentials={handleLoginWithCredentials}
          onCompleteRegistration={handleCompleteRegistration}
          onGoogleCustomerSignIn={handleGoogleCustomerSignIn}
          getKnownRegisteredPhoneProfile={handleGetKnownRegisteredPhoneProfile}
          onForgotPasswordResetSuccess={handleForgotPasswordResetSuccess}
          blockedNotice={blockedAuthNotice}
          onClearBlockedNotice={() => setBlockedAuthNotice(null)}
          onClose={() => setShowAuthGate(false)}
        />

        {toastMessage && (
          <SwipeableToast
            onDismiss={() => setToastMessage(null)}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800 max-w-sm"
          >
            {toastMessage}
          </SwipeableToast>
        )}
        {pageLoaderOverlay}
      </>
    );
  }

  // AUTHENTICATED VIEW: Reference App Menu & Full Store Services
  const notificationBadgeCount = notifications.reduce(
    (sum, n) => sum + (n.read ? 0 : Math.max(1, n.unreadCount)),
    0
  );

  return (
    <WishlistProvider
      customerKey={currentCustomer.customerId || currentCustomer.phone}
      onNotify={showToast}
    >
    <div
      data-customer-portal="true"
      className="w-full max-w-full overflow-x-clip min-h-screen flex flex-col bg-transparent text-[#0B2239] relative"
    >
      {/* Site-wide 3D Glassmorphism Fluid Gradient & Flowing Curves Backdrop (Customer #0284C7 sky-blue theme) */}
      <AmbientGlassBackground variant="customer" />

      {/* Global SVG Filters to Recolor Product Objects Only (Keep Studio White Crisp) */}
      <ProductColorFiltersSvg />

      {/* iPhone-style Top Notification Banner (Swipe Up / Left / Right to Dismiss Visually Without Deleting) */}
      {topNotificationBannerNode}

      <Navbar
        cartCount={cartCount}
        activeOrderCount={activeOrderCount}
        unreadNotificationCount={notificationBadgeCount}
        cartPulseKey={cartPulseKey}
        lastCartAddedQty={lastCartAddedQty}
        language={language}
        activeView={activeView}
        onNavigateView={(view) => {
          if (view === 'categories') {
            setCatalogStoreFilter(null);
            if (window.location.pathname.startsWith('/store/')) {
              window.history.replaceState({}, '', '/');
            }
          }
          navigateTo(view);
        }}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onGoHome={() => navigateTo('home')}
        onGoBack={handleGoBack}
        onOpenCart={() => {
          setCartFocusItemKey(null);
          setCartHubTab('cart');
          setCartInitialStep('cart');
          setIsCartOpen(true);
        }}
        onRefresh={() => void handleSoftRefreshCurrentPage()}
        isRefreshing={isRefreshingPage}
        customerName={currentCustomer.fullName}
      />

      <SideMenuDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        language={language}
        onSelectSection={(section: DrawerSection) => {
          navigateTo(section);
        }}
        onSwitchAccount={handleSwitchAccount}
        onLogout={handleLogoutCustomer}
        customerName={currentCustomer.fullName}
        customerPhone={currentCustomer.phone}
        customerAvatarUrl={currentCustomer.avatarUrl}
        customerAvatarFrameColor={currentCustomer.avatarFrameColor}
        storeCreditBalance={currentCustomer.storeCreditBalance || 0}
        savedVoucherCount={(currentCustomer.savedVoucherCodes || []).length}
        isKycVerified={currentCustomer.kyc?.status === 'verified'}
        notificationCount={notificationBadgeCount}
      />

      {(activeView === 'home' || activeView === 'categories') && (
        <SafeSection name="TopSearchBar" variant="inline" resetKey={activeView}>
          <TopSearchBar
            products={products}
            stores={stores}
            language={language}
            searchQuery={catalogSearchQuery}
            onSearchChange={setCatalogSearchQuery}
            onSubmitSearch={(overrideQuery) => {
              if (typeof overrideQuery === 'string') {
                setCatalogSearchQuery(overrideQuery);
              }
              setCatalogStoreFilter(null);
              setCatalogCategory('all');
              setCatalogCollection('all');
              navigateTo('categories');
            }}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onSelectStore={(store) => {
              setCatalogStoreFilter(store);
              setCatalogSearchQuery('');
              setCatalogCategory('all');
              setCatalogCollection('all');
              navigateTo('categories');
            }}
            onOpenImageScan={() => setIsScanModalOpen(true)}
          />
        </SafeSection>
      )}

      <main
        className={`relative flex-1 glass-surface-scope ${
          activeView !== 'admin' ? 'pb-24' : ''
        }`}
      >
        <div
          key={`route-bar-${activeView}-${selectedGameTopUp?.id || 'root'}-${catalogStoreFilter?.id || 'all'}-${catalogCollection}`}
          aria-hidden="true"
          className="animate-route-progress fixed top-16 left-0 right-0 h-[3px] z-[35] pointer-events-none bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] shadow-[0_0_10px_rgba(14,165,233,0.65)]"
        />
        <div
          key={`page-enter-${activeView}-${selectedGameTopUp?.id || 'root'}-${catalogStoreFilter?.id || 'all'}-${catalogCollection}`}
          className="animate-page-enter"
        >
        <SafeSection name={`MainView:${activeView}`} resetKey={activeView}>
        {activeView === 'home' && (
          <PostLoginHomeView
            products={products}
            stores={stores}
            gameTopUps={gameTopUps}
            generalBannerAds={promoAds.filter(
              (a) => a.adType === 'banner' && a.shopType === 'general'
            )}
            gameBannerAds={promoAds.filter(
              (a) => a.adType === 'banner' && a.shopType === 'game_topup'
            )}
            language={language}
            couponClaimed={welcomeCouponClaimed}
            couponUsed={couponUsed}
            onClaimCoupon={handleClaimCoupon}
            onSelectCollectionShortcut={(col) => {
              setCatalogStoreFilter(null);
              setCatalogCollection(col);
              setCatalogCategory('all');
              navigateTo('categories');
            }}
            onOpenGameTopUpHub={() => {
              setSelectedGameTopUp(null);
              navigateTo('game-topup');
            }}
            onSelectGameTopUp={(game) => {
              setSelectedGameTopUp(game);
              navigateTo('game-topup');
            }}
            onViewAllProducts={() => {
              setCatalogStoreFilter(null);
              setCatalogCollection('all');
              setCatalogCategory('all');
              setCatalogSearchQuery('');
              navigateTo('categories');
            }}
            onSelectProduct={(p) => setSelectedProduct(p)}
            cartQuantityByProductId={cartQuantityByProductId}
            onQuickAdd={(p, v, size, rect, brand) =>
              addToCart(p, v, 1, size, rect, false, brand)
            }
            onBuyNow={(p, v, size, brand) =>
              handleBuyNow(p, v, 1, size, brand)
            }
          />
        )}

        {activeView === 'categories' && (
          <div className="pb-12">
            <ProductCatalog
              products={products}
              stores={stores}
              orders={orders}
              isAdmin={isPlatformAdmin}
              onAdminDeleteReview={handleAdminDeleteReview}
              selectedStore={catalogStoreFilter}
              onClearStore={() => {
                setCatalogStoreFilter(null);
                if (window.location.pathname.startsWith('/store/')) {
                  window.history.replaceState({}, '', '/');
                }
              }}
              onShareStore={handleShareStoreLink}
              language={language}
              onBack={() => {
                if (catalogStoreFilter) {
                  setCatalogStoreFilter(null);
                  if (window.location.pathname.startsWith('/store/')) {
                    window.history.replaceState({}, '', '/');
                  }
                  return;
                }
                handleGoBack();
              }}
              onGoHome={() => {
                setCatalogStoreFilter(null);
                if (window.location.pathname.startsWith('/store/')) {
                  window.history.replaceState({}, '', '/');
                }
                navigateTo('home');
              }}
              selectedCategory={catalogCategory}
              onSelectCategory={setCatalogCategory}
              selectedCollection={catalogCollection}
              onSelectCollection={setCatalogCollection}
              searchQuery={catalogSearchQuery}
              onSearchChange={setCatalogSearchQuery}
              cartQuantityByProductId={cartQuantityByProductId}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onQuickAdd={(p, v, size, rect) => addToCart(p, v, 1, size, rect)}
              onBuyNow={(p, v, size) => handleBuyNow(p, v, 1, size)}
            />
          </div>
        )}

        {activeView === 'credit' && (
          <StoreCreditView
            currentCustomer={currentCustomer}
            language={language}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
            onOpenCart={() => {
              setCartHubTab('cart');
              setCartInitialStep('cart');
              setIsCartOpen(true);
            }}
          />
        )}

        {activeView === 'vouchers' && (
          <VouchersView
            currentCustomer={currentCustomer}
            vouchers={vouchers}
            language={language}
            onClaimVoucher={handleClaimVoucher}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
            onOpenCart={() => {
              setCartHubTab('cart');
              setCartInitialStep('cart');
              setIsCartOpen(true);
            }}
          />
        )}

        {activeView === 'kyc' && (
          <KycVerificationView
            currentCustomer={currentCustomer}
            language={language}
            onSubmitKyc={handleSubmitKyc}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'game-topup' && (
          <GameTopUpComingSoonView
            game={selectedGameTopUp}
            games={gameTopUps}
            stores={storesWithOwnerEmail}
            fallbackBankSettings={bankSettings}
            currentCustomer={currentCustomer}
            onSelectGame={(nextGame) => setSelectedGameTopUp(nextGame)}
            onOpenStoreChat={(store) => setActiveStoreChat({ store })}
            onSubmitGameTopUpOrder={({
              orderId: draftOrderId,
              game,
              store,
              pkg,
              customFields,
              amount,
              slipUrl,
            }: {
              orderId?: string;
              game: GameTopUpItem;
              store?: StoreProfile;
              pkg?: GameTopUpPackage;
              customFields: Record<string, string>;
              amount: number;
              slipUrl?: string;
            }) => {
              const orderId =
                draftOrderId ||
                `GAME-${Date.now().toString(36).toUpperCase().slice(-6)}`;
              const fieldsSummary = Object.entries(customFields)
                .filter(([, v]) => Boolean(v))
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ');
              const pkgText = pkg ? `${pkg.name} (${pkg.amountLabel})` : game.currencyName;
              const costAmount = pkg?.costPrice || 0;
              const newGameOrder: OrderRecord = {
                orderId,
                orderDate: new Date().toLocaleString('lo-LA'),
                orderTimestamp: Date.now(),
                customerId: currentCustomer.customerId,
                customerName: currentCustomer.fullName || 'ລູກຄ້າເຕີມເກມ',
                customerPhone: currentCustomer.phone || '-',
                province: store?.city?.lo || 'ນະຄອນຫຼວງວຽງຈັນ',
                shippingBranch: 'ເຕີມເກມອອນລາຍ (Digital Top-Up)',
                note: fieldsSummary || 'ເຕີມເກມອອນລາຍ',
                itemsSummary: `[ເຕີມເກມ] ${game.name} - ${pkgText}${
                  fieldsSummary ? ` (${fieldsSummary})` : ''
                }`,
                items: [
                  {
                    productId: game.id,
                    sku: pkg?.id || game.id,
                    name: `${game.name} - ${pkgText}`,
                    variant: store?.name || game.storeName || 'ຮ້ານເຕີມເກມ',
                    quantity: 1,
                    unitPrice: amount,
                    unitCost: costAmount > 0 ? costAmount : undefined,
                    image: pkg?.imageUrl || game.logoUrl || game.image,
                    storeId: store?.id || game.storeId,
                    storeName: store?.name || game.storeName,
                  },
                ],
                subtotal: amount,
                totalCost: costAmount > 0 ? costAmount : undefined,
                netProfit: costAmount > 0 ? amount - costAmount : undefined,
                shippingFee: 0,
                total: amount,
                paymentMethod: 'bcel_one',
                paymentMethodLabel: store?.gamePaymentConfig?.bankName || 'QR ໂອນເງິນເຕີມເກມ',
                paymentStatus: 'ລໍຖ້າຊຳລະ',
                paymentApprovalState: 'waiting',
                paymentAccountUsed: store?.gamePaymentConfig
                  ? `${store.gamePaymentConfig.bankName} · ${store.gamePaymentConfig.accountNumber}`
                  : `${bankSettings.bankName} · ${bankSettings.accountNumber}`,
                paymentSlipUrl: slipUrl,
                trackingStatus: 'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ',
                fulfillmentStage: 'pending_payment',
                orderType: 'game_topup',
                gameTopUpMeta: {
                  gameId: game.id,
                  gameName: game.name,
                  storeId: store?.id || game.storeId,
                  storeName: store?.name || game.storeName,
                  packageId: pkg?.id,
                  packageName: pkg?.name || game.name,
                  amountLabel: pkg?.amountLabel || game.currencyName,
                  customFields,
                },
              };
              setOrders((prev) => [newGameOrder, ...prev]);
              void upsertCustomerOrderOnServer(newGameOrder);
              showToast(`ສົ່ງຄຳສັ່ງເຕີມເກມ #${orderId} ຮຽບຮ້ອຍແລ້ວ`);
            }}
            language={language}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            language={language}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleNotificationSound}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
            onOpenNotification={handleOpenNotification}
            onMarkAllRead={handleMarkAllNotificationsRead}
            onDeleteNotification={handleDeleteNotification}
          />
        )}

        {activeView === 'chats' && (
          <CustomerChatInboxView
            language={language}
            customerId={currentCustomer.customerId}
            customerPhone={currentCustomer.phone}
            stores={storesWithOwnerEmail}
            onOpenStoreChat={(store) => setActiveStoreChat({ store })}
            onOpenSupportCenter={() => navigateTo('support')}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'support' && (
          <SupportCenterView
            language={language}
            customerId={currentCustomer.customerId}
            customerName={currentCustomer.fullName}
            customerPhone={currentCustomer.phone}
            orders={orders}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
            onStoreChatReply={handleStoreChatReply}
          />
        )}

        {activeView === 'wishlist' && (
          <WishlistView
            products={products}
            stores={stores}
            language={language}
            cartQuantityByProductId={cartQuantityByProductId}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onQuickAdd={(p, v, size, rect, brand) =>
              addToCart(p, v, 1, size, rect, false, brand)
            }
            onOpenCart={() => {
              setCartFocusItemKey(null);
              setCartHubTab('cart');
              setCartInitialStep('cart');
              setIsCartOpen(true);
            }}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            language={language}
            themeMode={themeMode}
            customerId={currentCustomer?.customerId}
            customerPhone={currentCustomer?.phone}
            pushRole={isPlatformAdmin ? 'admin' : 'customer'}
            onConfirmThemeMode={handleConfirmThemeMode}
            onOpenLanguageCurrency={() => navigateTo('language')}
            onSwitchAccount={handleSwitchAccount}
            onLogout={handleLogoutCustomer}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'language' && (
          <LanguageCurrencyView
            language={language}
            onChangeLanguage={setLanguage}
            onConfirmGoHome={() => {
              navigateTo('home');
            }}
            onBack={handleGoBack}
            onGoHome={() => navigateTo('home')}
          />
        )}

        {activeView === 'terms' && (
          <TermsOfServiceView
            language={language}
            onBack={handleGoBack}
          />
        )}

        {activeView === 'profile' && (() => {
          const isCurrentUserAdmin = Boolean(
            isAdminPhoneNumber(currentCustomer.phone) ||
              (isValidWhitelistedAdminSession(adminSession) &&
                getEffectiveSessionRole(adminSession) === 'super_admin')
          );
          return (
            <div className="pb-12">
              <CustomerProfileSection
                currentCustomer={currentCustomer}
                registeredCustomers={registeredCustomers}
                language={language}
                isAdminAccount={isCurrentUserAdmin}
                onBack={handleGoBack}
                onGoHome={() => navigateTo('home')}
                onOpenAuth={() => {
                  setAuthGateMode('choice');
                  setShowAuthGate(true);
                }}
                onOpenStoreCredit={() => navigateTo('credit')}
                onOpenVouchers={() => navigateTo('vouchers')}
                onOpenKyc={() => navigateTo('kyc')}
                onUpdateAvatar={handleUpdateCustomerAvatar}
                onUpdateAvatarFrame={handleUpdateCustomerAvatarFrame}
                onUpdateFullName={handleUpdateCustomerFullName}
                onUpdatePhone={handleUpdateCustomerPhone}
                onAddAddress={(addr) => {
                  addAddressToCustomer(currentCustomer.customerId, addr);
                  if (returnToCheckoutAfterAddressSave) {
                    setReturnToCheckoutAfterAddressSave(false);
                    setCartHubTab('cart');
                    setCartInitialStep('checkout');
                    setIsCartOpen(true);
                  }
                }}
                onDeleteAddress={deleteCustomerAddress}
                onAddBankAccount={handleAddCustomerBankAccount}
                onDeleteBankAccount={handleDeleteCustomerBankAccount}
                autoOpenAddressForm={autoOpenProfileAddressForm}
                onConsumedAutoOpenAddressForm={() =>
                  setAutoOpenProfileAddressForm(false)
                }
                returnToCheckoutNotice={returnToCheckoutAfterAddressSave}
              />
            </div>
          );
        })()}
        </SafeSection>
        </div>
      </main>

      {/* Product Detail Modal */}
      <SafeSection
        name="ProductDetailModal"
        variant="inline"
        resetKey={selectedProduct?.id || 'closed'}
      >
        <ProductDetailModal
          product={selectedProduct}
          allProducts={products}
          stores={storesWithOwnerEmail}
          orders={orders}
          isAdmin={isPlatformAdmin}
          onAdminDeleteReview={handleAdminDeleteReview}
          language={language}
          cartQuantityByProductId={cartQuantityByProductId}
          cartCount={cartCount}
          activeOrderCount={activeOrderCount}
          cartPulseKey={cartPulseKey}
          lastCartAddedQty={lastCartAddedQty}
          onOpenCart={() => {
            setCartFocusItemKey(null);
            setCartHubTab('cart');
            setCartInitialStep('cart');
            setIsCartOpen(true);
          }}
          currentCustomerName={currentCustomer.fullName}
          onClose={() => setSelectedProduct(null)}
          onGoHome={() => {
            setSelectedProduct(null);
            navigateTo('home');
          }}
          onSelectProduct={(p) => setSelectedProduct(p)}
          onOpenStoreChat={(store, product) =>
            setActiveStoreChat({ store, product })
          }
          onViewStoreProducts={(store) => {
            setSelectedProduct(null);
            setCatalogStoreFilter(store);
            setCatalogSearchQuery('');
            setCatalogCategory('all');
            setCatalogCollection('all');
            navigateTo('categories');
          }}
          onAddToCart={(p, v, qty, size, rect, brand, customOpts, customDelta) =>
            addToCart(p, v, qty, size, rect, false, brand, customOpts, customDelta)
          }
          onBuyNow={(p, v, qty, size, brand, customOpts, customDelta) =>
            handleBuyNow(p, v, qty, size, brand, customOpts, customDelta)
          }
          onProductReviewPosted={handleProductReviewPosted}
        />
      </SafeSection>

      {/* Store Live Chat Modal */}
      {activeStoreChat && (
        <SafeSection
          name="StoreChatModal"
          variant="inline"
          resetKey={activeStoreChat.store.id}
        >
          <StoreChatModal
            store={
              storesWithOwnerEmail.find((s) => s.id === activeStoreChat.store.id) ||
              activeStoreChat.store
            }
            product={activeStoreChat.product}
            language={language}
            customerId={currentCustomer.customerId}
            customerName={currentCustomer.fullName}
            customerPhone={currentCustomer.phone}
            onClose={() => setActiveStoreChat(null)}
          />
        </SafeSection>
      )}

      {/* Product Image Scan Modal */}
      <SafeSection
        name="ProductImageScanModal"
        variant="silent"
        resetKey={isScanModalOpen}
      >
        <ProductImageScanModal
          open={isScanModalOpen}
          products={products}
          language={language}
          onClose={() => setIsScanModalOpen(false)}
          onSelectProduct={(p) => {
            setIsScanModalOpen(false);
            setSelectedProduct(p);
          }}
          onAddToCart={(p, v, size) => addToCart(p, v, 1, size)}
          onBuyNow={(p, v, size) => handleBuyNow(p, v, 1, size)}
        />
      </SafeSection>

      {/* Cart, 5-Menu Order Tracking Hub, Lao Shipping, 4-Bank QR Payment */}
      <SafeSection
        name="CartCheckoutDrawer"
        variant="section"
        resetKey={isCartOpen}
      >
        <CartCheckoutDrawer
          open={isCartOpen}
          language={language}
          activeTab={cartHubTab}
          onChangeTab={setCartHubTab}
          initialStep={cartInitialStep}
          focusItemKey={cartFocusItemKey}
          onClose={() => {
            setIsCartOpen(false);
            setCartFocusItemKey(null);
          }}
          onGoHome={() => {
            setIsCartOpen(false);
            setCartFocusItemKey(null);
            navigateTo('home');
          }}
          cart={cart}
          orders={orders}
          stores={storesWithOwnerEmail}
          vouchers={vouchers}
          onClaimVoucher={handleClaimVoucher}
          onUpdateQuantity={updateCartQuantity}
          onUpdateCartItemVariant={handleUpdateCartItemVariant}
          onRemoveItem={removeCartItem}
          currentCustomer={currentCustomer}
          bankSettings={bankSettings}
          pendingOrder={pendingPaymentOrder}
          discountRate={activeDiscountRate}
          onRequireLogin={() => {
            setIsCartOpen(false);
            setAuthGateMode('choice');
            setShowAuthGate(true);
          }}
          onCreatePendingOrder={(draft) =>
            setPendingConfirm({ kind: 'create-order', draft })
          }
          onCancelExpiredOrder={handleCancelExpiredOrder}
          onResumePendingOrder={(orderId) => {
            setPendingConfirm({ kind: 'resume-order-qr', orderId });
          }}
          onConfirmOrderReceived={handleConfirmOrderReceived}
          onSubmitOrderReview={handleSubmitOrderReview}
          onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
          onSubmitPaymentProof={handleSubmitPaymentProof}
          onReRequestPaymentApproval={handleReRequestPaymentApproval}
          onPaymentCompletedRedirect={handlePaymentCompletedRedirect}
          onGoToProfileAddress={() => {
            setReturnToCheckoutAfterAddressSave(true);
            setAutoOpenProfileAddressForm(true);
            setIsCartOpen(false);
            setCartFocusItemKey(null);
            setActiveView('profile');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </SafeSection>

      {/* Pre-QR Payment Acceptance Confirmation Modal (Blue Accept / Red Decline) */}
      <SafeSection
        name="PaymentAcceptModal"
        variant="inline"
        resetKey={Boolean(paymentAcceptSummary)}
      >
        <PaymentAcceptModal
          open={Boolean(paymentAcceptSummary)}
          language={language}
          summary={paymentAcceptSummary}
          isProcessing={isConfirmProcessing}
          onAccept={handleConfirmExecution}
          onDecline={() => {
            if (!isConfirmProcessing) setPendingConfirm(null);
          }}
        />
      </SafeSection>

      {/* Explicit Confirmation Dialog for Workspace sync actions */}
      <ConfirmDialog
        open={Boolean(confirmDialogConfig)}
        title={confirmDialogConfig?.title || ''}
        description={confirmDialogConfig?.description || ''}
        details={confirmDialogConfig?.details || []}
        confirmLabel={confirmDialogConfig?.confirmLabel || 'ຢືນຢັນ'}
        isProcessing={isConfirmProcessing}
        onConfirm={handleConfirmExecution}
        onCancel={() => {
          if (!isConfirmProcessing) setPendingConfirm(null);
        }}
      />

      {/* Auth Gate Modal for Switch Account (Phone + Password / Register Only) */}
      <SafeSection name="AuthGateModal" variant="inline" resetKey={showAuthGate}>
        <AuthGateModal
          open={showAuthGate}
          initialMode={authGateMode}
          language={language}
          registeredCustomers={registeredCustomers}
          onLoginSuccess={handleLoginSuccess}
          onLoginWithCredentials={handleLoginWithCredentials}
          onCompleteRegistration={handleCompleteRegistration}
          onGoogleCustomerSignIn={handleGoogleCustomerSignIn}
          getKnownRegisteredPhoneProfile={handleGetKnownRegisteredPhoneProfile}
          onForgotPasswordResetSuccess={handleForgotPasswordResetSuccess}
          blockedNotice={blockedAuthNotice}
          onClearBlockedNotice={() => setBlockedAuthNotice(null)}
          onClose={() => setShowAuthGate(false)}
        />
      </SafeSection>

      {/* Owner Email Approval Confirmation Modal (?admin_approve=token&req=requestId) */}
      <SafeSection
        name="AdminEmailApprovalModal"
        variant="inline"
        resetKey={pendingAdminApproval?.requestId || 'none'}
      >
        <AdminEmailApprovalModal
          approvalToken={pendingAdminApproval?.token || null}
          approvalRequestId={pendingAdminApproval?.requestId || null}
          language={language}
          workspaceConfig={workspaceConfig}
          onUpdateWorkspaceSheet={(meta) =>
            setWorkspaceConfig((prev) => ({
              ...prev,
              spreadsheetId: meta.spreadsheetId,
              spreadsheetTitle: meta.title,
              spreadsheetUrl: meta.spreadsheetUrl,
            }))
          }
          onApprovedSession={handleAdminEmailApprovalSuccess}
          onClose={() => setPendingAdminApproval(null)}
        />
      </SafeSection>

      {/* Mandatory Post-Login Terms & Policy Gate (Must Check Both Boxes Before Permissions / Promo Popup) */}
      <SafeSection
        name="PostLoginTermsModal"
        variant="inline"
        resetKey={showPostLoginTerms}
      >
        <PostLoginTermsModal
          open={showPostLoginTerms}
          sessionKey={termsSessionKey}
          language={language}
          onAcceptAll={handleAcceptPostLoginTerms}
        />
      </SafeSection>

      {/* First-Login Permissions Modal (Camera & Notifications — Shown Strictly Once for New Customers) */}
      <SafeSection
        name="NewCustomerPermissionsModal"
        variant="inline"
        resetKey={showFirstLoginPermissions}
      >
        <NewCustomerPermissionsModal
          open={showFirstLoginPermissions}
          language={language}
          customerId={currentCustomer?.customerId}
          customerPhone={currentCustomer?.phone}
          onComplete={() => {
            setShowFirstLoginPermissions(false);
            setSplashAdKey((k) => k + 1);
            setShowSplashAd(true);
          }}
        />
      </SafeSection>

      {/* 3-Card Real-Time Promotional Ad Popup (Rotates Every 5 Minutes Endlessly) */}
      <SafeSection name="SplashAdModal" variant="silent" resetKey={splashAdKey}>
        <SplashAdModal
          open={showSplashAd}
          sessionKey={splashAdKey}
          language={language}
          popupAds={promoAds.filter((a) => a.adType === 'popup')}
          products={products}
          gameTopUps={gameTopUps}
          onClose={handleCloseSplashAd}
          onSelectProduct={(productId) => {
            const found = products.find((p) => p.id === productId);
            if (found) setSelectedProduct(found);
          }}
          onSelectGame={(gm) => {
            setSelectedGameTopUp(gm);
            navigateTo('game-topup');
          }}
          onViewPromotions={() => {
            setShowSplashAd(false);
            setCatalogCollection('promotion');
            setCatalogCategory('all');
            navigateTo('categories');
          }}
        />
      </SafeSection>

      {/* Official Store Receipt Modal (Shown Immediately After Payment & Accessible in Order Tracking) */}
      <SafeSection
        name="StoreReceiptModal"
        variant="inline"
        resetKey={receiptOrderId || 'none'}
      >
        <StoreReceiptModal
          order={activeReceiptOrder}
          language={language}
          onClose={() => setReceiptOrderId(null)}
          onGoHome={() => {
            setReceiptOrderId(null);
            navigateTo('home');
          }}
          onViewTracking={(orderId) => {
            const target = orders.find((o) => o.orderId === orderId);
            const stage = target ? resolveOrderStage(target) : 'paid';
            const nextTab: CartHubTab =
              stage === 'delivered'
                ? 'history'
                : stage === 'shipping'
                ? 'shipping'
                : stage === 'packing'
                ? 'packing'
                : 'payment';
            setReceiptOrderId(null);
            setActiveTrackingOrderId(orderId);
            setCartHubTab(nextTab);
            setIsCartOpen(true);
          }}
        />
      </SafeSection>

      {/* Fly-to-Cart Animated Thumbnail Overlay */}
      <SafeSection name="FlyToCartOverlay" variant="silent">
        <FlyToCartOverlay items={flyingCartItems} />
      </SafeSection>

      {/* Soft Light-Blue Floating Pill Bottom Navigation Bar (5 Tabs: Home, Search, Notifications, Chat, Profile) */}
      {activeView !== 'admin' && !hasOpenOverlay && (
        <FloatingBottomNav
          activeTab={
            activeView === 'categories'
              ? 'search'
              : activeView === 'notifications'
              ? 'notifications'
              : activeView === 'chats'
              ? 'chat'
              : activeView === 'profile' ||
                activeView === 'credit' ||
                activeView === 'vouchers' ||
                activeView === 'kyc' ||
                activeView === 'settings' ||
                activeView === 'wishlist'
              ? 'profile'
              : 'home'
          }
          language={language}
          notificationCount={notificationBadgeCount}
          unreadChatCount={unreadChatCount}
          onSelectTab={(tab: FloatingNavTab) => {
            if (tab === 'home') {
              navigateTo('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            if (tab === 'search') {
              setCatalogStoreFilter(null);
              if (window.location.pathname.startsWith('/store/')) {
                window.history.replaceState({}, '', '/');
              }
              navigateTo('categories');
              window.setTimeout(() => {
                const searchInput = document.querySelector<HTMLInputElement>(
                  'input[type="search"], input[aria-label*="search" i], input[placeholder*="ຄົ້ນຫາ"], input[placeholder*="ค้นหา"], input[placeholder*="Search"]'
                );
                if (searchInput) {
                  searchInput.focus();
                }
              }, 80);
              return;
            }
            if (tab === 'notifications') {
              navigateTo('notifications');
              return;
            }
            if (tab === 'chat') {
              navigateTo('chats');
              return;
            }
            if (tab === 'profile') {
              navigateTo('profile');
            }
          }}
        />
      )}

      {currentCustomer && !hasOpenOverlay && (
        <PushNotificationPrompt
          language={language}
          customerId={currentCustomer.customerId}
          phone={currentCustomer.phone}
          role={isPlatformAdmin ? 'admin' : 'customer'}
          onEnabled={(msg) => showToast(msg)}
        />
      )}

      {toastMessage && (
        <SwipeableToast
          onDismiss={() => setToastMessage(null)}
          className={`fixed right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800 max-w-sm ${
            activeView !== 'admin' && !hasOpenOverlay ? 'bottom-28' : 'bottom-5'
          }`}
        >
          {toastMessage}
        </SwipeableToast>
      )}
      {pageLoaderOverlay}
    </div>
    </WishlistProvider>
  );
}
