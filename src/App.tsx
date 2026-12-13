import { useEffect, useState, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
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
  CustomerProfile,
  OrderFulfillmentStage,
  OrderRecord,
  OrderTrackingStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductSize,
  ProductVariant,
  SavedAddress,
  SavedBankAccount,
  StoreProfile,
  WorkspaceConfig,
} from './types/shop';
import {
  isNotificationSoundEnabled,
  playIphoneNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from './utils/iphoneSound';
import { DEFAULT_PRODUCTS } from './data/products';
import {
  applyRemoteStores,
  getAllStores,
  getProductStoreMeta,
  saveStoreProfile,
  STORES_UPDATED_EVENT,
} from './data/storeReviews';
import {
  calculateCheckoutTotals,
  getCartItemKey,
} from './data/pricing';
import {
  initAuth,
  getAccessToken,
  googleCustomerSignIn,
  googleSignIn,
  logoutGoogle,
  observeFirebaseAuth,
} from './services/firebaseAuth';
import {
  deleteOrderFromCloud,
  ensureAndLoadUserCloudAccount,
  isVerifiedBootstrappedAdmin,
  saveBankSettingsToCloud,
  saveOrderToCloud,
  saveProductToCloud,
  saveStoreToCloud,
  saveUserProfileToCloud,
  saveUserWorkspaceToCloud,
  subscribeCloudRealtime,
} from './services/firebaseDb';
import {
  CustomerSessionSnapshot,
  SharedStorefrontSnapshot,
  addAdminExpenseOnServer,
  deleteAdminExpenseOnServer,
  deleteUnpaidOrderOnServer,
  fetchAdminFullSyncSnapshot,
  fetchCustomerSessionSnapshot,
  loginCustomerOnServer,
  logoutCustomerOnServer,
  registerCustomerOnServer,
  resetCustomerPasswordOnServer,
  syncAdminOrderToServer,
  syncAdminStorefrontToServer,
  syncCustomerAccountToServer,
  upsertCustomerOrderOnServer,
} from './services/accountSyncService';
import {
  createMiniShopSpreadsheet,
  appendCustomerToSheet,
  appendAddressToSheet,
  ensureMiniShopStructure,
  fetchCustomersFromSheet,
  fetchProductsFromSheet,
  parseSpreadsheetId,
  sendOrderGmailAlert,
  updateOrderTrackingInSheet,
  writeProductsToSheet,
} from './services/googleWorkspace';
import {
  AdminSessionState,
  fetchAdminSession,
  logoutAdminAccount,
} from './services/adminAuthService';
import { ADMIN_I18N } from './i18n/adminTranslations';
import { Navbar } from './components/Navbar';
import { TopSearchBar } from './components/TopSearchBar';
import { ProductImageScanModal } from './components/ProductImageScanModal';
import { AuthGateModal } from './components/AuthGateModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminEmailApprovalModal } from './components/AdminEmailApprovalModal';
import { UnauthGateView } from './components/UnauthGateView';
import { PostLoginHomeView } from './components/PostLoginHomeView';
import { ProductCatalog } from './components/ProductCatalog';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  CartCheckoutDrawer,
  CheckoutOrderDraft,
} from './components/CartCheckoutDrawer';
import { NotificationsView } from './components/NotificationsView';
import { CustomerProfileSection } from './components/CustomerProfileSection';
import { AdminBackendSection } from './components/AdminBackendSection';
import { SupportCenterView } from './components/SupportCenterView';
import { TermsOfServiceView } from './components/TermsOfServiceView';
import { SideMenuDrawer, DrawerSection } from './components/SideMenuDrawer';
import { ProductColorFiltersSvg } from './components/ProductColorFiltersSvg';
import { PaymentWalletSection } from './components/PaymentWalletSection';
import { SplashAdModal } from './components/SplashAdModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { FlyToCartOverlay, FlyingCartItem } from './components/FlyToCartOverlay';
import { StoreReceiptModal } from './components/StoreReceiptModal';
import { resolveOrderStage } from './components/CartOrderStatusPanels';
import {
  PaymentAcceptModal,
  PaymentAcceptSummary,
} from './components/PaymentAcceptModal';
import { PostLoginTermsModal } from './components/PostLoginTermsModal';
import { LanguageCurrencyView } from './components/LanguageCurrencyView';
import { DEFAULT_ADMIN_QR_IMAGE } from './components/admin/AdminPaymentsTab';
import { sanitizeImageUrl } from './utils/safeImage';

type PostLoginView =
  | 'home'
  | 'categories'
  | 'profile'
  | 'admin'
  | 'notifications'
  | 'support'
  | 'language'
  | 'terms';

const STORAGE_KEYS = {
  PRODUCTS: 'minishop_products_v4',
  CART: 'minishop_cart_v4',
  CUSTOMERS: 'minishop_customers_v2',
  CURRENT_CUSTOMER_ID: 'minishop_current_customer_id_v2',
  AUTH_SESSION_EXPIRES_AT: 'minishop_auth_session_expires_at_v1',
  TERMS_ACCEPTED_IDS: 'minishop_terms_accepted_ids_v1',
  OWNER_ID_MIGRATED: 'minishop_owner_id_migrated_admin2005_v1',
  ORDERS: 'minishop_orders_v4_clean',
  BANK_SETTINGS: 'minishop_bank_settings_v3',
  WORKSPACE_CONFIG: 'minishop_workspace_config_v2',
  COUPON_CLAIMED: 'minishop_coupon_claimed_v3',
  LANGUAGE: 'minishop_language_v1',
  NOTIFICATIONS: 'minishop_notifications_v2',
  DAILY_PROMO_DATE: 'minishop_daily_promo_date_v1',
  ADMIN_EXPENSES: 'minishop_admin_expenses_v1',
};

const OWNER_ADMIN_ID = 'Admin-2005';
const DEFAULT_NOTIFY_EMAIL = 'phonethipkhommavong@gmail.com';
const UNPAID_EXPIRE_MS = 5 * 60 * 1000;
const AUTH_SESSION_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function normalizeBankSettings(
  raw: Partial<BankAccountSettings> | null | undefined
): BankAccountSettings {
  const validBankIds = new Set(['bcel_one', 'ldb', 'jdb', 'indochina']);
  const bankId =
    raw?.bankId && validBankIds.has(raw.bankId) ? raw.bankId : 'bcel_one';
  const defaultBankName =
    bankId === 'ldb'
      ? 'LDB'
      : bankId === 'jdb'
      ? 'JDB'
      : bankId === 'indochina'
      ? 'INDOCHINA'
      : 'BCEL One';

  const rawName = (raw?.accountName || raw?.bcelAccountName || '').trim();
  const rawNum = (raw?.accountNumber || raw?.bcelAccountNumber || '').replace(
    /[^0-9]/g,
    ''
  );
  const isLegacySample =
    rawName.toUpperCase() === 'MINI SHOP LIFESTYLE' ||
    rawName.toUpperCase() === 'MINI SHOP' ||
    rawNum === '010120001234567001';

  const accountName = isLegacySample ? '' : rawName;
  const accountNumber = isLegacySample ? '' : rawNum;

  return {
    bankId,
    bankName: raw?.bankName || defaultBankName,
    accountName,
    accountNumber,
    isConfigured: Boolean(accountName && accountNumber.length >= 6),
    qrCodeImageUrl: sanitizeImageUrl(
      raw?.qrCodeImageUrl,
      DEFAULT_ADMIN_QR_IMAGE
    ),
    updatedAt: raw?.updatedAt,
  };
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
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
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

function migrateOwnerAdminIdOnce(): void {
  // Disabled: Every registered customer account keeps its own globally unique ID
  // and must never be overwritten to a shared Admin ID.
}

export default function App() {
  // Auth Gate Modal, Admin Login Modal, Mandatory Post-Login Terms Gate & 3-Second Promo Splash Ad State
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [authGateMode, setAuthGateMode] = useState<'choice' | 'login' | 'register'>('choice');
  const [adminSession, setAdminSession] = useState<AdminSessionState>({
    authenticated: false,
  });
  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);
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
  const [termsSessionKey, setTermsSessionKey] = useState(0);
  const [showSplashAd, setShowSplashAd] = useState(false);
  const [splashAdKey, setSplashAdKey] = useState(0);

  // Language & Post-login Navigation & Coupon State
  const [language, setLanguage] = useState<AppLanguage>(() =>
    readStorage<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'lo')
  );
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
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [welcomeCouponClaimed, setWelcomeCouponClaimed] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.COUPON_CLAIMED, false)
  );

  // Products, Stores & Cart State
  const [stores, setStores] = useState<StoreProfile[]>(() => getAllStores());
  const [products, setProducts] = useState<Product[]>(() =>
    readStorage<Product[]>(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS)
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>(STORAGE_KEYS.CART, [])
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartHubTab, setCartHubTab] = useState<CartHubTab>('cart');
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [cartFocusItemKey, setCartFocusItemKey] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Customer Accounts & 3-Day Auth Session State
  const [registeredCustomers, setRegisteredCustomers] = useState<CustomerProfile[]>(() => {
    migrateOwnerAdminIdOnce();
    return readStorage<CustomerProfile[]>(STORAGE_KEYS.CUSTOMERS, []);
  });
  const [termsAcceptedCustomerIds, setTermsAcceptedCustomerIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.TERMS_ACCEPTED_IDS, [])
  );
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(() => {
    const savedId = readStorage<string | null>(STORAGE_KEYS.CURRENT_CUSTOMER_ID, null);
    if (!savedId) return null;
    const savedExpiry = readStorage<number | null>(
      STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT,
      null
    );
    if (typeof savedExpiry === 'number' && Number.isFinite(savedExpiry)) {
      return savedExpiry > Date.now() ? savedExpiry : null;
    }
    return Date.now() + AUTH_SESSION_DURATION_MS;
  });
  const [currentCustomerId, setCurrentCustomerId] = useState<string | null>(() => {
    const savedId = readStorage<string | null>(STORAGE_KEYS.CURRENT_CUSTOMER_ID, null);
    if (!savedId) return null;
    const savedExpiry = readStorage<number | null>(
      STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT,
      null
    );
    if (
      typeof savedExpiry === 'number' &&
      Number.isFinite(savedExpiry) &&
      savedExpiry <= Date.now()
    ) {
      return null;
    }
    return savedId;
  });

  // Orders & Active Payment / Tracking State (Purge all prior test orders/bills)
  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      LEGACY_TEST_ORDER_KEYS.forEach((legacyKey) => {
        localStorage.removeItem(legacyKey);
      });
    } catch {
      // ignore storage errors
    }
    return readStorage<OrderRecord[]>(STORAGE_KEYS.ORDERS, []);
  });
  const [pendingPaymentOrderId, setPendingPaymentOrderId] = useState<string | null>(null);
  const [activeTrackingOrderId, setActiveTrackingOrderId] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [flyingCartItems, setFlyingCartItems] = useState<FlyingCartItem[]>([]);
  const [cartPulseKey, setCartPulseKey] = useState(0);

  // Notifications Center State & iPhone Sound Mode
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    readStorage<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])
  );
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
  const isHydratingRemoteRef = useRef<boolean>(false);
  const hasHydratedSessionRef = useRef<boolean>(false);
  const hasServerCustomerSessionRef = useRef<boolean>(false);
  const isPushingLocalSyncRef = useRef<boolean>(false);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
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

  // Persist non-sensitive shop data
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(registeredCustomers));
  }, [registeredCustomers]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.CURRENT_CUSTOMER_ID,
      JSON.stringify(currentCustomerId)
    );
  }, [currentCustomerId]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.AUTH_SESSION_EXPIRES_AT,
      JSON.stringify(sessionExpiresAt)
    );
  }, [sessionExpiresAt]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.TERMS_ACCEPTED_IDS,
      JSON.stringify(termsAcceptedCustomerIds)
    );
  }, [termsAcceptedCustomerIds]);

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
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.BANK_SETTINGS, JSON.stringify(bankSettings));
  }, [bankSettings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ADMIN_EXPENSES, JSON.stringify(adminExpenses));
  }, [adminExpenses]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.WORKSPACE_CONFIG,
      JSON.stringify(workspaceConfig)
    );
  }, [workspaceConfig]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.COUPON_CLAIMED,
      JSON.stringify(welcomeCouponClaimed)
    );
  }, [welcomeCouponClaimed]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, JSON.stringify(language));
  }, [language]);

  const notificationsRef = useRef<AppNotification[]>(notifications);
  const ordersRef = useRef<OrderRecord[]>(orders);
  const registeredCustomersRef = useRef<CustomerProfile[]>(registeredCustomers);
  const currentCustomerIdRef = useRef<string | null>(currentCustomerId);
  const cartRef = useRef<CartItem[]>(cart);
  const welcomeCouponClaimedRef = useRef<boolean>(welcomeCouponClaimed);
  const languageRef = useRef<AppLanguage>(language);
  const productsRef = useRef<Product[]>(products);
  const adminAuthenticatedRef = useRef<boolean>(adminSession.authenticated);

  useEffect(() => {
    notificationsRef.current = notifications;
    localStorage.setItem(
      STORAGE_KEYS.NOTIFICATIONS,
      JSON.stringify(notifications)
    );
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

  const applySharedStorefrontSnapshot = useCallback(
    (shared?: SharedStorefrontSnapshot) => {
      if (!shared) return;
      if (Array.isArray(shared.stores) && shared.stores.length > 0) {
        const mergedStores = applyRemoteStores(shared.stores);
        setStores(mergedStores);
      }
      if (Array.isArray(shared.products) && shared.products.length > 0) {
        setProducts(shared.products);
      }
      if (shared.bankSettings) {
        setBankSettings(normalizeBankSettings(shared.bankSettings));
      }
    },
    []
  );

  const hydrateCustomerSessionSnapshot = useCallback(
    (
      snapshot: CustomerSessionSnapshot,
      options?: { isExplicitLogin?: boolean; isBackgroundPoll?: boolean }
    ) => {
      applySharedStorefrontSnapshot(snapshot.shared);

      if (!snapshot.authenticated || !snapshot.profile) {
        return;
      }

      const remoteProfile = snapshot.profile;
      hasServerCustomerSessionRef.current = true;
      isHydratingRemoteRef.current = true;

      setRegisteredCustomers((prev) => {
        const remotePhoneCanon = normalizePhoneCanonical(remoteProfile.phone);
        const matchedIndex = prev.findIndex(
          (c) =>
            c.customerId === remoteProfile.customerId ||
            (remotePhoneCanon &&
              normalizePhoneCanonical(c.phone) === remotePhoneCanon)
        );
        if (matchedIndex !== -1) {
          return prev.map((c, idx) =>
            idx === matchedIndex
              ? {
                  ...c,
                  ...remoteProfile,
                  password: remoteProfile.password || c.password || '',
                }
              : c
          );
        }
        return [remoteProfile, ...prev];
      });

      if (remoteProfile.termsAccepted) {
        setTermsAcceptedCustomerIds((prev) =>
          prev.includes(remoteProfile.customerId)
            ? prev
            : [...prev, remoteProfile.customerId]
        );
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
        if (Array.isArray(st.notifications)) {
          setNotifications(st.notifications);
        }
      }

      if (Array.isArray(snapshot.orders)) {
        if (options?.isExplicitLogin || !adminAuthenticatedRef.current) {
          setOrders(snapshot.orders);
        } else {
          setOrders((prev) => {
            const byId = new Map<string, OrderRecord>();
            prev.forEach((o) => byId.set(o.orderId, o));
            snapshot.orders!.forEach((o) => byId.set(o.orderId, o));
            return Array.from(byId.values()).sort(
              (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
            );
          });
        }
      }

      window.setTimeout(() => {
        isHydratingRemoteRef.current = false;
      }, 60);
    },
    [applySharedStorefrontSnapshot]
  );

  const hydrateAdminFullSnapshot = useCallback(async () => {
    const snap = await fetchAdminFullSyncSnapshot();
    if (!snap) return;
    applySharedStorefrontSnapshot(snap.shared);
    if (Array.isArray(snap.customers) && snap.customers.length > 0) {
      setRegisteredCustomers((prev) => {
        const byId = new Map<string, CustomerProfile>();
        prev.forEach((c) => byId.set(c.customerId, c));
        snap.customers.forEach((remote) => {
          const existing = byId.get(remote.customerId);
          byId.set(remote.customerId, {
            ...remote,
            password: existing?.password || '',
          });
        });
        return Array.from(byId.values());
      });
    }
    if (Array.isArray(snap.orders)) {
      setOrders((prev) => {
        const byId = new Map<string, OrderRecord>();
        prev.forEach((o) => byId.set(o.orderId, o));
        snap.orders.forEach((o) => byId.set(o.orderId, o));
        return Array.from(byId.values()).sort(
          (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
        );
      });
    }
    if (Array.isArray(snap.adminExpenses)) {
      setAdminExpenses(snap.adminExpenses);
    }
  }, [applySharedStorefrontSnapshot]);

  const broadcastLiveUpdate = useCallback(
    (payload: {
      type: 'orders_updated' | 'bank_updated' | 'expenses_updated';
      orders?: OrderRecord[];
      bankSettings?: BankAccountSettings;
      adminExpenses?: AdminExpenseRecord[];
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
    if (fbUser?.emailVerified) {
      saveUserProfileToCloud(fbUser.uid, updatedProfile).catch(() => {});
    }
  }, []);

  // Initial cross-device server hydration on mount + adaptive fast polling (2s for Admin/active QR, 8s idle)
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
      } catch {
        // ignore transient network issues
      } finally {
        if (isInitial) {
          hasHydratedSessionRef.current = true;
        }
      }
      if (active && adminAuthenticatedRef.current) {
        await hydrateAdminFullSnapshot().catch(() => {});
      }
    };

    void pullFromServer(true);
    const pollDelayMs =
      adminSession.authenticated || Boolean(pendingPaymentOrderId) ? 2000 : 8000;
    const pollInterval = window.setInterval(() => {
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
    pendingPaymentOrderId,
    hydrateAdminFullSnapshot,
    hydrateCustomerSessionSnapshot,
  ]);

  // Immediately pull all customers, orders & expenses from server when Admin Mode authenticates
  useEffect(() => {
    if (adminSession.authenticated) {
      void hydrateAdminFullSnapshot();
    }
  }, [adminSession.authenticated, hydrateAdminFullSnapshot]);

  // Observe Firebase Auth & attach real-time Firestore cloud sync listeners across devices
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = observeFirebaseAuth((user) => {
      setFirebaseUser(user);
      firebaseUserRef.current = user;
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }
      if (!user || !user.emailVerified) return;

      const existingLocal = registeredCustomersRef.current.find(
        (c) => c.customerId === currentCustomerIdRef.current
      );
      const fallbackProfile: CustomerProfile = existingLocal || {
        customerId: `CUS-${user.uid.slice(0, 10).toUpperCase()}`,
        fullName: user.displayName || user.email?.split('@')[0] || 'Mini Shop Member',
        phone: '0200000000',
        password: '',
        avatarUrl: user.photoURL || undefined,
        otpVerified: true,
        termsAccepted: true,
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

      void ensureAndLoadUserCloudAccount(user, fallbackProfile, fallbackWorkspace)
        .then(({ profile, workspace }) => {
          if (!hasServerCustomerSessionRef.current) {
            isHydratingRemoteRef.current = true;
            setRegisteredCustomers((prev) => {
              const exists = prev.some((c) => c.customerId === profile.customerId);
              return exists
                ? prev.map((c) =>
                    c.customerId === profile.customerId ? { ...c, ...profile } : c
                  )
                : [profile, ...prev];
            });
            setCurrentCustomerId(profile.customerId);
            setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
            if (profile.termsAccepted) {
              setTermsAcceptedCustomerIds((prev) =>
                prev.includes(profile.customerId)
                  ? prev
                  : [...prev, profile.customerId]
              );
            }
            setCart(workspace.cart);
            setWelcomeCouponClaimed(workspace.welcomeCouponClaimed);
            setLanguage(workspace.language);
            setNotifications(workspace.notifications);
            window.setTimeout(() => {
              isHydratingRemoteRef.current = false;
            }, 60);
          }

          unsubCloud = subscribeCloudRealtime(user, {
            onPrivateProfile: (partialProfile) => {
              if (hasServerCustomerSessionRef.current) return;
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
                        addresses: partialProfile.addresses ?? c.addresses,
                        bankAccounts: partialProfile.bankAccounts ?? c.bankAccounts,
                      }
                    : c
                )
              );
              window.setTimeout(() => {
                isHydratingRemoteRef.current = false;
              }, 60);
            },
            onWorkspaceState: (ws) => {
              if (hasServerCustomerSessionRef.current || isPushingLocalSyncRef.current) {
                return;
              }
              isHydratingRemoteRef.current = true;
              setCart(ws.cart);
              setWelcomeCouponClaimed(ws.welcomeCouponClaimed);
              setNotifications(ws.notifications);
              window.setTimeout(() => {
                isHydratingRemoteRef.current = false;
              }, 60);
            },
            onOrders: (cloudOrders) => {
              if (cloudOrders.length === 0) return;
              setOrders((prev) => {
                const byId = new Map<string, OrderRecord>();
                prev.forEach((o) => byId.set(o.orderId, o));
                cloudOrders.forEach((o) => byId.set(o.orderId, o));
                return Array.from(byId.values()).sort(
                  (a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0)
                );
              });
            },
            onStores: (cloudStores) => {
              const merged = applyRemoteStores(cloudStores);
              setStores(merged);
            },
            onProducts: (cloudProducts) => {
              if (cloudProducts.length > 0) {
                setProducts(cloudProducts);
              }
            },
            onBankSettings: (cloudBank) => {
              setBankSettings(normalizeBankSettings(cloudBank));
            },
          });
        })
        .catch(() => {
          // Firestore errors are logged by handleFirestoreError
        });
    });

    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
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
      if (fbUser?.emailVerified) {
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

      if (!params.silent) {
        playIphoneNotificationSound();
        if (activeViewRef.current !== 'notifications') {
          setBannerNotification(nextEntry);
        }
      }
    },
    []
  );

  // Listen for instant live order, receiving bank & expense updates across tabs (localStorage + BroadcastChannel)
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.ORDERS && e.newValue) {
        try {
          const remoteOrders = JSON.parse(e.newValue) as OrderRecord[];
          if (Array.isArray(remoteOrders)) {
            setOrders(remoteOrders);
          }
        } catch {
          // ignore parse error
        }
      }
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
          };
          if (msg?.type === 'orders_updated' && Array.isArray(msg.orders)) {
            setOrders(msg.orders);
          } else if (msg?.type === 'bank_updated' && msg.bankSettings) {
            setBankSettings(normalizeBankSettings(msg.bankSettings));
          } else if (
            msg?.type === 'expenses_updated' &&
            Array.isArray(msg.adminExpenses)
          ) {
            setAdminExpenses(msg.adminExpenses);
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
        if (firebaseUserRef.current?.emailVerified) {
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

    orders.forEach((order) => {
      const prev = prevOrderMetaRef.current[order.orderId];
      const curr = nextMap[order.orderId];

      // New pending payment synced from another tab -> alert Admin immediately
      if (!prev) {
        if (curr.stage === 'pending_payment' && curr.approvalState === 'waiting') {
          pushNotification({
            groupKey: `checkout-pending-${order.orderId}`,
            type: 'order_status',
            title: {
              th: `กำลังรอการอนุมัติชำระเงินจากคุณ #${order.orderId}`,
              lo: `ກຳລັງລໍຖ້າການອະນຸມັດຊຳລະເງິນຈາກທ່ານ #${order.orderId}`,
              en: `Awaiting Your Payment Approval #${order.orderId}`,
              zh: `等待您的付款审批 #${order.orderId}`,
            },
            body: {
              th: `${order.customerName} (${order.customerPhone}) ยอดโอน ₭${order.total.toLocaleString('en-US')} — กดอนุมัติหรือปฏิเสธในโหมดแอดมิน`,
              lo: `${order.customerName} (${order.customerPhone}) ຍອດໂອນ ₭${order.total.toLocaleString('en-US')} — ກົດອະນຸມັດ ຫຼື ປະຕິເສດໃນໂໝດແອັດມິນ`,
              en: `${order.customerName} (${order.customerPhone}) · ₭${order.total.toLocaleString('en-US')} — approve or reject in Admin Mode.`,
              zh: `${order.customerName}（${order.customerPhone}）应付 ₭${order.total.toLocaleString('en-US')} — 请在后台批准或拒绝。`,
            },
            target: { kind: 'cart_tab', tab: 'payment', orderId: order.orderId },
          });
        }
        return;
      }

      // Customer re-requested verification or re-uploaded slip after rejection -> alert Admin again
      if (
        prev.approvalState === 'rejected' &&
        curr.approvalState === 'waiting' &&
        curr.stage === 'pending_payment'
      ) {
        pushNotification({
          groupKey: `checkout-pending-${order.orderId}`,
          type: 'order_status',
          title: {
            th: `กำลังรอการอนุมัติชำระเงินจากคุณอีกครั้ง #${order.orderId}`,
            lo: `ກຳລັງລໍຖ້າການອະນຸມັດຊຳລະເງິນຈາກທ່ານອີກຄັ້ງ #${order.orderId}`,
            en: `Payment Approval Re-Requested #${order.orderId}`,
            zh: `客户已重新提交付款待您审批 #${order.orderId}`,
          },
          body: {
            th: `${order.customerName} (${order.customerPhone}) ยอดโอน ₭${order.total.toLocaleString('en-US')} — กดอนุมัติหรือปฏิเสธในโหมดแอดมิน`,
            lo: `${order.customerName} (${order.customerPhone}) ຍອດໂອນ ₭${order.total.toLocaleString('en-US')} — ກົດອະນຸມັດ ຫຼື ປະຕິເສດໃນໂໝດແອັດມິນ`,
            en: `${order.customerName} (${order.customerPhone}) · ₭${order.total.toLocaleString('en-US')} — approve or reject in Admin Mode.`,
            zh: `${order.customerName}（${order.customerPhone}）应付 ₭${order.total.toLocaleString('en-US')} — 请在后台批准或拒绝。`,
          },
          target: { kind: 'cart_tab', tab: 'payment', orderId: order.orderId },
        });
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
        } else if (curr.stage === 'packing') {
          pushNotification({
            groupKey: `order-packing-${order.orderId}`,
            type: 'order_status',
            title: {
              th: `กำลังแพ็คสินค้า #${order.orderId}`,
              lo: `ກຳລັງແພັກສິນຄ້າ #${order.orderId}`,
              en: `Packing Your Order #${order.orderId}`,
              zh: `商品打包中 #${order.orderId}`,
            },
            body: {
              th: `ร้านค้ากำลังเตรียมและแพ็คสินค้าของคุณ แตะเพื่อติดตามสถานะ`,
              lo: `ຮ້ານຄ້າກຳລັງກຽມ ແລະ ແພັກສິນຄ້າຂອງທ່ານ ແຕະເພື່ອຕິດຕາມສະຖານະ`,
              en: `The store is packing your items. Tap to check packing progress.`,
              zh: `商家正在为您打包商品，点击查看最新状态。`,
            },
            target: { kind: 'cart_tab', tab: 'packing', orderId: order.orderId },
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
        }
      }
    });

    prevOrderMetaRef.current = nextMap;
  }, [orders, pushNotification]);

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
      if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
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
      const paidAt = new Date().toLocaleString(locale);
      const nextStatus: OrderTrackingStatus = 'ກຳລັງກຽມອໍເດີ້';
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            paymentStatus: 'ຈ່າຍແລ້ວ',
            paymentApprovalState: 'approved',
            paymentRejectedAt: undefined,
            fulfillmentStage: 'paid',
            paidAt,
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
                trackingStatus: nextStatus,
              }
            : o
        );
        broadcastLiveUpdate({ type: 'orders_updated', orders: next });
        return next;
      });

      if (updatedOrder) {
        void syncAdminOrderToServer(updatedOrder);
        if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
          saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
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
      const targetEmail =
        workspaceConfig.notifyEmail?.trim() ||
        googleUser?.email ||
        DEFAULT_NOTIFY_EMAIL;
      if (token && targetEmail && updatedOrder) {
        sendOrderGmailAlert(
          token,
          targetEmail,
          updatedOrder,
          'payment_approved'
        ).catch(() => {
          // ignore background gmail error
        });
      }

      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastPaymentConfirmed(orderId)
      );
    },
    [
      broadcastLiveUpdate,
      googleUser?.email,
      language,
      showToast,
      workspaceConfig.notifyEmail,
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
        if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
          saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
        }
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastPaymentRejected(orderId)
      );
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
        if (firebaseUserRef.current?.emailVerified) {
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

  const handleUpdateOrderTrackingStatus = useCallback(
    (orderId: string, status: OrderTrackingStatus) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const updatedOrder: OrderRecord | null = targetOrder
        ? { ...targetOrder, trackingStatus: status }
        : null;
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === orderId ? { ...o, trackingStatus: status } : o
        )
      );
      if (updatedOrder) {
        void syncAdminOrderToServer(updatedOrder);
        if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
          saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
        }
      }
      const token = getAccessToken();
      if (token && workspaceConfig.spreadsheetId) {
        updateOrderTrackingInSheet(
          token,
          workspaceConfig.spreadsheetId,
          orderId,
          status
        ).catch(() => {
          // ignore sheet sync error
        });
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastOrderStatusUpdated(orderId, status)
      );
    },
    [language, showToast, workspaceConfig.spreadsheetId]
  );

  const handleSaveStore = useCallback(
    (updatedStore: StoreProfile) => {
      const nextStores = saveStoreProfile(updatedStore);
      setStores(nextStores);
      void syncAdminStorefrontToServer({ stores: nextStores });
      if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
        saveStoreToCloud(updatedStore).catch(() => {});
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastStoreSaved(updatedStore.name)
      );
    },
    [language, showToast]
  );

  const handleSaveProductEdit = useCallback(
    (updated: Product) => {
      const nextProducts = productsRef.current.map((p) =>
        p.id === updated.id ? updated : p
      );
      setProducts(nextProducts);
      void syncAdminStorefrontToServer({ products: nextProducts });
      if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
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
      if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
        saveProductToCloud(newProduct).catch(() => {});
      }
      showToast(
        (ADMIN_I18N[language] || ADMIN_I18N.lo).toastProductAdded(newProduct.name)
      );
    },
    [language, showToast]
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
        if (isVerifiedBootstrappedAdmin(firebaseUserRef.current)) {
          saveOrderToCloud(firebaseUserRef.current!.uid, updatedOrder).catch(() => {});
        }
      }

      if (outcome === 'cancelled') {
        pushNotification({
          groupKey: `order-cancelled-admin-${orderId}`,
          type: 'order_cancelled',
          title: {
            th: `ออเดอร์ #${orderId} ถูกยกเลิกโดยแอดมิน`,
            lo: `ອໍເດີ້ #${orderId} ຖືກຍົກເລີກໂດຍແອັດມິນ`,
            en: `Order #${orderId} Cancelled by Admin`,
            zh: `订单 #${orderId} 已被管理员取消`,
          },
          body: {
            th: note
              ? `สถานะถูกแก้ไขเป็นยกเลิกย้อนหลัง (${note})`
              : `สถานะคำสั่งซื้อถูกแก้ไขเป็นยกเลิกเรียบร้อยแล้ว`,
            lo: note
              ? `ສະຖານະຖືກແກ້ໄຂເປັນຍົກເລີກຍ້ອນຫຼັງ (${note})`
              : `ສະຖານະຄຳສັ່ງຊື້ຖືກແກ້ໄຂເປັນຍົກເລີກແລ້ວ`,
            en: note
              ? `Order status updated to cancelled (${note}).`
              : `Order status has been updated to cancelled.`,
            zh: note
              ? `订单状态已更正为已取消（${note}）。`
              : `订单状态已更正为已取消。`,
          },
          target: { kind: 'cart_tab', tab: 'history', orderId },
        });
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

      const adminT = ADMIN_I18N[language] || ADMIN_I18N.lo;
      showToast(
        outcome === 'completed'
          ? adminT.toastOrderCompleted(orderId)
          : adminT.toastOrderCancelled(orderId)
      );
    },
    [language, pushNotification, showToast, workspaceConfig.spreadsheetId]
  );

  const handleResetCustomerPassword = useCallback(
    (customerId: string, newPassword: string) => {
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
    [language, showToast]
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

  // Restore 7-day server-verified Admin Mode session on load
  useEffect(() => {
    fetchAdminSession().then(setAdminSession);
  }, []);

  // Enforce 7-day (1 week) Admin Mode session expiration
  useEffect(() => {
    if (!adminSession.authenticated || !adminSession.expiresAt) return;

    const handleAdminExpired = () => {
      logoutAdminAccount();
      setAdminSession({ authenticated: false });
      if (activeViewRef.current === 'admin') {
        setActiveView('profile');
        setShowAdminLoginModal(true);
      }
      setToastMessage(
        language === 'th'
          ? 'ครบกำหนดโหมดแอดมิน 1 สัปดาห์แล้ว กรุณาเข้าสู่ระบบแอดมินใหม่อีกครั้ง'
          : language === 'en'
          ? 'Your 1-week Admin Mode session has expired. Please sign in again.'
          : language === 'zh'
          ? '管理员模式已满 1 周，请重新登录验证'
          : 'ຄົບກຳນົດໂໝດແອັດມິນ 1 ອາທິດແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບແອັດມິນໃໝ່ອີກຄັ້ງ'
      );
    };

    const checkExpiry = () => {
      if (adminSession.expiresAt && Date.now() >= adminSession.expiresAt) {
        handleAdminExpired();
      }
    };

    const revalidateWithServer = async () => {
      if (adminSession.expiresAt && Date.now() >= adminSession.expiresAt) {
        handleAdminExpired();
        return;
      }
      const fresh = await fetchAdminSession();
      if (!fresh.authenticated) {
        setAdminSession({ authenticated: false });
        if (activeViewRef.current === 'admin') {
          setActiveView('profile');
          setShowAdminLoginModal(true);
        }
      } else {
        setAdminSession(fresh);
      }
    };

    checkExpiry();
    const intervalId = window.setInterval(checkExpiry, 30 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        revalidateWithServer();
      }
    };
    window.addEventListener('focus', revalidateWithServer);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', revalidateWithServer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [adminSession.authenticated, adminSession.expiresAt, language]);

  // Strict guard: never allow rendering Admin view without valid server-verified session
  useEffect(() => {
    if (activeView === 'admin' && !adminSession.authenticated) {
      setActiveView('profile');
      setShowAdminLoginModal(true);
    }
  }, [activeView, adminSession.authenticated]);

  const handleRequestSwitchToAdminMode = useCallback(async () => {
    const fresh = await fetchAdminSession();
    setAdminSession(fresh);
    if (
      fresh.authenticated &&
      fresh.expiresAt &&
      Date.now() < fresh.expiresAt
    ) {
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setShowAdminLoginModal(true);
  }, []);

  const handleAdminLoginSuccess = useCallback(
    (session: AdminSessionState) => {
      setAdminSession(session);
      setShowAdminLoginModal(false);
      setViewHistory((prev) => [...prev, activeViewRef.current]);
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        language === 'th'
          ? `เข้าสู่โหมดแอดมินสำเร็จ (${session.adminId || ''})`
          : language === 'en'
          ? `Signed in to Admin Mode (${session.adminId || ''})`
          : language === 'zh'
          ? `已进入管理员模式 (${session.adminId || ''})`
          : `ເຂົ້າສູ່ໂໝດແອັດມິນສຳເລັດ (${session.adminId || ''})`
      );
    },
    [language, showToast]
  );

  const handleLogoutAdminMode = useCallback(async () => {
    await logoutAdminAccount();
    setAdminSession({ authenticated: false });
    setActiveView('profile');
    showToast(
      language === 'th'
        ? 'ออกจากโหมดแอดมินแล้ว'
        : language === 'en'
        ? 'Signed out of Admin Mode'
        : language === 'zh'
        ? '已退出管理员模式'
        : 'ອອກຈາກໂໝດແອັດມິນແລ້ວ'
    );
  }, [language, showToast]);

  const handleAdminEmailApprovalSuccess = useCallback(
    (
      session: AdminSessionState,
      summary: { gmailSent: boolean; sheetSaved: boolean; spreadsheetUrl?: string }
    ) => {
      setPendingAdminApproval(null);
      setShowAdminLoginModal(false);
      setAdminSession(session);
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const extra =
        summary.sheetSaved && summary.gmailSent
          ? ' (บันทึก Gmail + Google Sheets แล้ว)'
          : summary.sheetSaved
            ? ' (บันทึก Google Sheets แล้ว)'
            : summary.gmailSent
              ? ' (บันทึก Gmail แล้ว)'
              : '';
      showToast(`อนุมัติสิทธิ์แอดมิน ${session.adminId || ''} เรียบร้อยแล้ว${extra}`);
    },
    [showToast]
  );

  // Strict body scroll lock whenever any menu, cart drawer, or modal is open
  // Prevents background main page from scrolling when touching/swiping inside overlays
  const hasOpenOverlay =
    isDrawerOpen ||
    isCartOpen ||
    Boolean(selectedProduct) ||
    Boolean(receiptOrderId) ||
    isScanModalOpen ||
    showAuthGate ||
    showAdminLoginModal ||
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

    const prevBodyStyle = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
      overscrollBehavior: document.body.style.overscrollBehavior,
    };
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const viewWhenLocked = activeViewRef.current;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${currentScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.position = prevBodyStyle.position;
      document.body.style.top = prevBodyStyle.top;
      document.body.style.left = prevBodyStyle.left;
      document.body.style.right = prevBodyStyle.right;
      document.body.style.width = prevBodyStyle.width;
      document.body.style.overflow = prevBodyStyle.overflow;
      document.body.style.overscrollBehavior = prevBodyStyle.overscrollBehavior;
      isBodyLockedRef.current = false;

      if (activeViewRef.current === viewWhenLocked) {
        window.scrollTo(0, currentScrollY);
      } else if (activeViewRef.current === 'home') {
        window.scrollTo(0, homeScrollYRef.current);
      } else {
        window.scrollTo(0, 0);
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
    skipFlyAnimation = false
  ) => {
    if (!currentCustomer || product.stock <= 0) return;
    const resolvedSize =
      selectedSize || product.sizes?.[1] || product.sizes?.[0];
    setPendingPaymentOrderId(null);
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          item.product.id === product.id &&
          item.variant.id === variant.id &&
          item.selectedSize?.id === resolvedSize?.id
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
          quantity: Math.min(product.stock, quantity),
        },
      ];
    });

    if (!skipFlyAnimation && typeof window !== 'undefined') {
      const cartBtnRect = document
        .getElementById('navbar-cart-button')
        ?.getBoundingClientRect();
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
        },
      ]);

      window.setTimeout(() => {
        setCartPulseKey((k) => k + 1);
      }, 500);

      window.setTimeout(() => {
        setFlyingCartItems((prev) => prev.filter((item) => item.id !== flyId));
      }, 640);
    }

    showToast(`ເພີ່ມ "${product.name}" ໃສ່ກະຕ່າແລ້ວ`);
  };

  const handleBuyNow = (
    product: Product,
    variant: ProductVariant,
    quantity = 1,
    selectedSize?: ProductSize
  ) => {
    if (!currentCustomer) return;
    const resolvedSize =
      selectedSize || product.sizes?.[1] || product.sizes?.[0];
    addToCart(product, variant, quantity, resolvedSize, undefined, true);
    setPendingPaymentOrderId(null);
    setCartFocusItemKey(
      getCartItemKey({ product, variant, selectedSize: resolvedSize })
    );
    setCartHubTab('cart');
    setCartInitialStep('checkout');
    setIsCartOpen(true);
  };

  const updateCartQuantity = (
    productId: string,
    variantId: string,
    sizeId: string | undefined,
    delta: number
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.product.id === productId &&
            item.variant.id === variantId &&
            item.selectedSize?.id === sizeId
          ) {
            const nextQty = Math.min(item.product.stock, item.quantity + delta);
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const removeCartItem = (
    productId: string,
    variantId: string,
    sizeId?: string
  ) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.product.id === productId &&
            item.variant.id === variantId &&
            item.selectedSize?.id === sizeId
          )
      )
    );
  };

  const hasCustomerAcceptedTerms = useCallback(
    (customer: CustomerProfile) => {
      if (termsAcceptedCustomerIds.includes(customer.customerId)) return true;
      // Legacy accounts registered before one-time flag existed are treated as already accepted;
      // only newly created accounts with termsAccepted === false must accept once.
      return customer.termsAccepted !== false;
    },
    [termsAcceptedCustomerIds]
  );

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

  // Customer Auth & Address Handlers (Instant Mobile-Safe Local Auth + Best-Effort Server Sync)
  const handleCompleteRegistration = async (data: {
    fullName: string;
    phone: string;
    password: string;
    avatarUrl?: string;
  }) => {
    const cleanPhone = normalizePhoneCanonical(data.phone);
    const cleanPassword = data.password.trim();
    const cleanName = data.fullName.trim();

    const localDuplicate = registeredCustomersRef.current.find(
      (c) => normalizePhoneCanonical(c.phone) === cleanPhone
    );
    if (localDuplicate) {
      throw new Error('ເບີໂທລະສັບນີ້ຖືກລົງທະບຽນແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບ');
    }

    const localPasswordHash = await hashLocalPassword(cleanPassword);

    // Best-effort server registration (never blocks mobile registration if server is offline/restarting)
    let serverSnapshot: Awaited<ReturnType<typeof registerCustomerOnServer>> | null = null;
    try {
      serverSnapshot = await withShortTimeout(
        registerCustomerOnServer({
          fullName: cleanName,
          phone: cleanPhone,
          password: cleanPassword,
          avatarUrl: data.avatarUrl,
          language,
        }),
        4500
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('ຖືກລົງທະບຽນແລ້ວ') || msg.includes('ลงทะเบียนแล้ว')) {
        throw err;
      }
      // Otherwise fall back cleanly to local registration just like the original flow
      serverSnapshot = null;
    }

    let profile: CustomerProfile;
    if (serverSnapshot?.authenticated && serverSnapshot.profile) {
      profile = {
        ...serverSnapshot.profile,
        password: localPasswordHash,
      };
      hydrateCustomerSessionSnapshot(
        { ...serverSnapshot, profile },
        { isExplicitLogin: true }
      );
    } else {
      const existingIds = new Set<string>([
        OWNER_ADMIN_ID,
        ...registeredCustomersRef.current.map((c) => c.customerId),
        ...ordersRef.current.map((o) => o.customerId),
      ]);
      const createUniqueId = () => {
        const timeTail = String(Date.now()).slice(-4);
        let randNum = Math.floor(10000 + Math.random() * 90000);
        if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
          const arr = new Uint32Array(1);
          window.crypto.getRandomValues(arr);
          randNum = 10000 + (arr[0] % 90000);
        }
        return `CUS-${timeTail}${randNum}`;
      };
      let generatedId = createUniqueId();
      while (existingIds.has(generatedId)) {
        generatedId = createUniqueId();
      }
      profile = {
        customerId: generatedId,
        fullName: cleanName,
        phone: cleanPhone,
        password: localPasswordHash,
        avatarUrl: data.avatarUrl,
        otpVerified: true,
        termsAccepted: false,
        registeredAt: new Date().toLocaleString('lo-LA'),
        addresses: [],
        bankAccounts: [],
      };
      setRegisteredCustomers((prev) => [profile, ...prev]);
      setCurrentCustomerId(profile.customerId);
      setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
    }

    setViewHistory([]);
    setActiveView('home');
    setIsDrawerOpen(false);
    setShowAuthGate(false);
    setShowSplashAd(false);

    if (!profile.termsAccepted) {
      setTermsSessionKey((k) => k + 1);
      setShowPostLoginTerms(true);
    } else {
      setShowPostLoginTerms(false);
    }
    showToast(`ລົງທະບຽນສຳເລັດ! ຍິນດີຕ້ອນຮັບ ${profile.fullName}`);

    if (getAccessToken() && googleUser) {
      setPendingConfirm({ kind: 'save-customer', customer: profile });
    }
  };

  const handleLoginWithCredentials = async (phone: string, password: string) => {
    const cleanPhone = normalizePhoneCanonical(phone);
    const cleanPassword = password.trim();

    const localCandidate = registeredCustomersRef.current.find(
      (c) => normalizePhoneCanonical(c.phone) === cleanPhone
    );
    const localPasswordOk = localCandidate
      ? await verifyLocalPassword(localCandidate.password, cleanPassword)
      : false;

    const localFallbackProfile = localPasswordOk ? localCandidate : undefined;

    // Try server login first for cross-device sync, with automatic fallback to local auth
    let snapshot: Awaited<ReturnType<typeof loginCustomerOnServer>> | null = null;
    try {
      snapshot = await withShortTimeout(
        loginCustomerOnServer({
          phone: cleanPhone,
          password: cleanPassword,
          localFallbackProfile: localFallbackProfile
            ? { ...localFallbackProfile, password: cleanPassword }
            : undefined,
          localFallbackState: localFallbackProfile
            ? {
                cart: cartRef.current,
                welcomeCouponClaimed: welcomeCouponClaimedRef.current,
                language: languageRef.current,
                notifications: notificationsRef.current,
              }
            : undefined,
          localFallbackOrders: localFallbackProfile
            ? ordersRef.current.filter(
                (o) => o.customerId === localFallbackProfile.customerId
              )
            : undefined,
        }),
        4500
      );
    } catch {
      snapshot = null;
    }

    if (snapshot?.authenticated && snapshot.profile) {
      const localHash = await hashLocalPassword(cleanPassword);
      const customer: CustomerProfile = {
        ...snapshot.profile,
        password: localHash,
      };
      if (
        adminSession.authenticated &&
        adminSession.adminId &&
        customer.customerId !== adminSession.adminId
      ) {
        void logoutAdminAccount();
        setAdminSession({ authenticated: false });
      }

      hydrateCustomerSessionSnapshot(
        { ...snapshot, profile: customer },
        { isExplicitLogin: true }
      );
      setViewHistory([]);
      setActiveView('home');
      setIsDrawerOpen(false);
      setShowAuthGate(false);
      setShowSplashAd(false);

      if (
        !customer.termsAccepted &&
        !termsAcceptedCustomerIds.includes(customer.customerId)
      ) {
        setTermsSessionKey((k) => k + 1);
        setShowPostLoginTerms(true);
      } else {
        setShowPostLoginTerms(false);
      }
      showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${customer.fullName})`);
      return;
    }

    // Fallback to original instant local login if account exists on this device
    if (localFallbackProfile) {
      handleLoginSuccess(localFallbackProfile);
      return;
    }

    throw new Error(
      'ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບ ຫຼື ລົງທະບຽນໃໝ່'
    );
  };

  const handleGoogleCustomerSignIn = useCallback(async () => {
    const user = await googleCustomerSignIn();
    hasServerCustomerSessionRef.current = false;
    await logoutCustomerOnServer();

    const fallbackProfile: CustomerProfile = {
      customerId: `CUS-${user.uid.slice(0, 10).toUpperCase()}`,
      fullName: user.displayName || user.email?.split('@')[0] || 'Mini Shop Member',
      phone: '0200000000',
      password: '',
      avatarUrl: user.photoURL || undefined,
      otpVerified: true,
      termsAccepted: true,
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

    isHydratingRemoteRef.current = true;
    setRegisteredCustomers((prev) => {
      const exists = prev.some((c) => c.customerId === profile.customerId);
      return exists
        ? prev.map((c) =>
            c.customerId === profile.customerId ? { ...c, ...profile } : c
          )
        : [profile, ...prev];
    });
    setCurrentCustomerId(profile.customerId);
    setSessionExpiresAt(Date.now() + AUTH_SESSION_DURATION_MS);
    setTermsAcceptedCustomerIds((prev) =>
      prev.includes(profile.customerId) ? prev : [...prev, profile.customerId]
    );
    setCart(workspace.cart);
    setWelcomeCouponClaimed(workspace.welcomeCouponClaimed);
    setLanguage(workspace.language);
    setNotifications(workspace.notifications);
    setViewHistory([]);
    setActiveView('home');
    setIsDrawerOpen(false);
    setShowAuthGate(false);
    setShowPostLoginTerms(false);
    setShowSplashAd(false);
    window.setTimeout(() => {
      isHydratingRemoteRef.current = false;
    }, 60);
    showToast(`ເຂົ້າສູ່ລະບົບດ້ວຍ Google ສຳເລັດ (${profile.fullName})`);
  }, [showToast]);

  const handleLoginSuccess = (customer: CustomerProfile) => {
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
      setShowPostLoginTerms(false);
    }
    showToast(`ເຂົ້າສູ່ລະບົບສຳເລັດ (${customer.fullName})`);
  };

  const handleAcceptPostLoginTerms = useCallback(() => {
    if (currentCustomerId) {
      const acceptedAt = new Date().toISOString();
      const target = registeredCustomersRef.current.find(
        (c) => c.customerId === currentCustomerId
      );
      const updated = target
        ? { ...target, termsAccepted: true, termsAcceptedAt: acceptedAt }
        : null;
      setRegisteredCustomers((prev) =>
        prev.map((c) =>
          c.customerId === currentCustomerId
            ? { ...c, termsAccepted: true, termsAcceptedAt: acceptedAt }
            : c
        )
      );
      setTermsAcceptedCustomerIds((prev) =>
        prev.includes(currentCustomerId) ? prev : [...prev, currentCustomerId]
      );
      if (updated) {
        syncProfileMutation(updated);
      }
    }
    setShowPostLoginTerms(false);
    setSplashAdKey((k) => k + 1);
    setShowSplashAd(true);
  }, [currentCustomerId, syncProfileMutation]);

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
    void logoutCustomerOnServer();
    if (firebaseUser) {
      void logoutGoogle().catch(() => {});
    }
    isHydratingRemoteRef.current = true;
    setCurrentCustomerId(null);
    setSessionExpiresAt(null);
    setCart([]);
    setOrders([]);
    setNotifications([]);
    setWelcomeCouponClaimed(false);
    setIsCartOpen(false);
    setSelectedProduct(null);
    setIsDrawerOpen(false);
    setShowAdminLoginModal(false);
    setShowPostLoginTerms(false);
    setShowSplashAd(false);
    setViewHistory([]);
    setActiveView('home');
    setAuthGateMode('login');
    setShowAuthGate(true);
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
      if (firebaseUserRef.current?.emailVerified) {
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

      const token = getAccessToken();
      const targetEmail =
        workspaceConfig.notifyEmail?.trim() ||
        googleUser?.email ||
        DEFAULT_NOTIFY_EMAIL;
      if (token && targetEmail) {
        sendOrderGmailAlert(
          token,
          targetEmail,
          updatedSlipOrder,
          'slip_submitted'
        )
          .then(() => {
            setOrders((prev) =>
              prev.map((o) =>
                o.orderId === orderId ? { ...o, gmailAlertSent: true } : o
              )
            );
          })
          .catch(() => {
            // ignore background gmail error
          });
      }

      showToast(
        `ສົ່ງຫຼັກຖານໂອນເງິນ #${orderId} ແລ້ວ · ລໍຖ້າແອັດມິນກວດສອບຍອດເງິນ`
      );
    },
    [
      googleUser?.email,
      orders,
      pushNotification,
      showToast,
      workspaceConfig.notifyEmail,
    ]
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
      if (firebaseUserRef.current?.emailVerified) {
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
      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === orderId && updatedOrder ? updatedOrder : order
        )
      );
      if (updatedOrder) {
        if (hasServerCustomerSessionRef.current) {
          void upsertCustomerOrderOnServer(updatedOrder);
        }
        if (firebaseUserRef.current?.emailVerified) {
          saveOrderToCloud(firebaseUserRef.current.uid, updatedOrder).catch(() => {});
        }
      }
      setCartHubTab('history');
      showToast(`ຢືນຢັນໄດ້ຮັບສິນຄ້າ #${orderId} ແລ້ວ! ໃຫ້ຄະແນນດາວ ແລະ ຣີວິວໄດ້ເລີຍ`);
    },
    [showToast]
  );

  const handleSubmitOrderReview = useCallback(
    (orderId: string, rating: number, comment: string) => {
      const targetOrder = ordersRef.current.find((o) => o.orderId === orderId);
      const reviewedAt = new Date().toLocaleString('lo-LA');
      const reviewerName = currentCustomer?.fullName || 'Mini Shop Customer';
      const updatedOrder: OrderRecord | null = targetOrder
        ? {
            ...targetOrder,
            review: {
              rating,
              comment,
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
        if (firebaseUserRef.current?.emailVerified) {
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
        rating > 0
          ? `ຂອບໃຈສຳລັບການຣີວິວ ${rating} ດາວ!`
          : 'ຂອບໃຈສຳລັບຄວາມຄິດເຫັນຂອງທ່ານ!'
      );
    },
    [currentCustomer?.fullName, pushNotification, showToast]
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
          if (foundOrder && foundOrder.paymentStatus === 'ຈ່າຍແລ້ວ') {
            setReceiptOrderId(foundOrder.orderId);
          }
        }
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

  const handleTestNotificationSound = useCallback(() => {
    playIphoneNotificationSound(true);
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
        if (currentCustomer && draft.saveAddress) {
          addAddressToCustomer(currentCustomer.customerId, {
            label: draft.addressLabel,
            carrierId: draft.carrierId,
            province: draft.province,
            village: draft.village,
            district: draft.district,
            branchName: draft.branchName,
            addressDetail: draft.addressDetail,
            shippingBranch: draft.shippingBranch,
          });
        }

        const checkoutItems =
          draft.selectedItems.length > 0 ? draft.selectedItems : cart;
        const totals = calculateCheckoutTotals(checkoutItems, activeDiscountRate);

        const orderId = generateUniqueMiniShopOrderId(orders);
        const receiptVerifyCode = generateReceiptVerifyCode(orderId);
        const orderDate = new Date().toLocaleString('lo-LA');
        const itemsSummary = checkoutItems
          .map(
            (i) =>
              `${i.product.name} (${i.variant.label}${
                i.selectedSize ? ` · ${i.selectedSize.label}` : ''
              }) x${i.quantity}`
          )
          .join(', ');

        const paymentAccountUsed =
          bankSettings.accountName && bankSettings.accountNumber
            ? `${bankSettings.bankName} · ${bankSettings.accountName} (${bankSettings.accountNumber})`
            : bankSettings.bankName;

        const noteWithCoupon =
          totals.discountAmount > 0
            ? `${draft.note ? `${draft.note} · ` : ''}ໃຊ້ຄູປອງ WELCOME15 (-₭${totals.discountAmount.toLocaleString('en-US')})`
            : draft.note;

        const newOrder: OrderRecord = {
          orderId,
          orderDate,
          orderTimestamp: Date.now(),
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
          items: checkoutItems.map((i) => {
            const storeMeta = getProductStoreMeta(i.product, language, stores);
            return {
              productId: i.product.id,
              sku: i.product.sku,
              name: i.product.name,
              variant: `${i.variant.label}${
                i.selectedSize ? ` · ${i.selectedSize.label}` : ''
              }`,
              quantity: i.quantity,
              unitPrice: i.product.price + (i.selectedSize?.priceDelta || 0),
              image: i.variant.image || i.product.image,
              storeId: storeMeta.store.id,
              storeName: storeMeta.storeName,
            };
          }),
          subtotal: totals.discountedSubtotal,
          systemFee: totals.systemFee,
          shippingFee: totals.shippingFee,
          total: totals.total,
          cartItemKeys:
            draft.selectedKeys.length > 0
              ? draft.selectedKeys
              : checkoutItems.map((i) => getCartItemKey(i)),
          paymentMethod: bankSettings.bankId,
          paymentMethodLabel: getPaymentMethodLabel(bankSettings.bankId),
          paymentAccountUsed,
          paymentStatus: 'ລໍຖ້າຊຳລະ',
          paymentApprovalState: 'waiting',
          paymentExpiresAt: Date.now() + UNPAID_EXPIRE_MS,
          fulfillmentStage: 'pending_payment',
          trackingStatus: 'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ',
          receiptVerifyCode,
        };

        setOrders((prev) => {
          const next = [newOrder, ...prev];
          broadcastLiveUpdate({ type: 'orders_updated', orders: next });
          return next;
        });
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
        if (firebaseUserRef.current?.emailVerified) {
          saveOrderToCloud(firebaseUserRef.current.uid, newOrder).catch(() => {});
        }
        setPendingPaymentOrderId(orderId);
        setCartHubTab('payment');
        setPendingConfirm(null);

        // Automatic real-time Gmail alert if Google Workspace OAuth session is active
        const targetNotifyEmail =
          workspaceConfig.notifyEmail?.trim() ||
          googleUser?.email ||
          DEFAULT_NOTIFY_EMAIL;
        if (token && targetNotifyEmail) {
          sendOrderGmailAlert(
            token,
            targetNotifyEmail,
            newOrder,
            'checkout_pending'
          )
            .then(() => {
              setOrders((prev) =>
                prev.map((o) =>
                  o.orderId === orderId ? { ...o, gmailAlertSent: true } : o
                )
              );
            })
            .catch(() => {
              // ignore background gmail alert error so checkout stays instant
            });
        }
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
      return {
        amount: totals.total,
        subtotal: totals.discountedSubtotal,
        systemFee: totals.systemFee,
        shippingFee: totals.shippingFee,
        discountAmount: totals.discountAmount,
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

  // STRICT AUTH GATE: Unauthenticated visitors see Contact Channels + Login/Register + Direct Admin Login
  // If authenticated directly as Admin from the login screen, open Admin Mode immediately without requiring a customer login.
  if (!currentCustomer) {
    if (adminSession.authenticated && activeView === 'admin') {
      return (
        <div className="min-h-screen flex flex-col bg-[#F6FBFE] text-slate-900">
          <div className="bg-sky-950 text-white border-b border-sky-800 sticky top-0 z-30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-sky-300/60 overflow-hidden flex items-center justify-center p-0.5 shrink-0">
                  <img
                    src="/assets/aistudio/images__2__27efdbd2.jpg"
                    alt="Admin Mode Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold tracking-tight">
                    {language === 'th'
                      ? 'โหมดแอดมิน (Admin Mode)'
                      : language === 'en'
                        ? 'Admin Mode'
                        : language === 'zh'
                          ? '管理员模式 (Admin Mode)'
                          : 'ໂໝດແອັດມິນ (Admin Mode)'}
                  </p>
                  <p className="text-[11px] text-sky-300 font-mono-tabular">
                    ID: {adminSession.adminId || OWNER_ADMIN_ID}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('home')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-950 bg-white hover:bg-sky-50 rounded-xl transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>กลับหน้าเข้าสู่ระบบ</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogoutAdminMode}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-100 bg-rose-600/80 hover:bg-rose-600 rounded-xl transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>ออกจากแอดมิน</span>
                </button>
              </div>
            </div>
          </div>

          <main className="flex-1 pb-12">
            <AdminBackendSection
              language={language}
              stores={stores}
              onSaveStore={handleSaveStore}
              products={products}
              onSaveProductEdit={handleSaveProductEdit}
              onAddProductToStore={handleAddProductToStore}
              registeredCustomers={registeredCustomers}
              onResetCustomerPassword={handleResetCustomerPassword}
              orders={orders}
              onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
              onConfirmBankPaymentReceived={handleConfirmBankPaymentReceived}
              onRejectBankPayment={handleRejectBankPayment}
              onUpdateOrderTrackingStatus={handleUpdateOrderTrackingStatus}
              onAdminSetOrderOutcome={handleAdminSetOrderOutcome}
              bankSettings={bankSettings}
              onSaveBankSettings={handleSaveBankSettings}
              adminExpenses={adminExpenses}
              onAddAdminExpense={handleAddAdminExpense}
              onDeleteAdminExpense={handleDeleteAdminExpense}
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
            />
          </main>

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

          <StoreReceiptModal
            order={activeReceiptOrder}
            language={language}
            onClose={() => setReceiptOrderId(null)}
            onViewTracking={() => setReceiptOrderId(null)}
          />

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

          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800"
            >
              {toastMessage}
            </div>
          )}
        </div>
      );
    }

    return (
      <>
        <UnauthGateView
          onOpenLogin={() => {
            setAuthGateMode('login');
            setShowAuthGate(true);
          }}
          onOpenRegister={() => {
            setAuthGateMode('register');
            setShowAuthGate(true);
          }}
          onOpenAdminLogin={() => {
            void handleRequestSwitchToAdminMode();
          }}
          onGoogleCustomerSignIn={handleGoogleCustomerSignIn}
          onCopyContact={handleCopyContact}
          supportEmail={workspaceConfig.notifyEmail || googleUser?.email || undefined}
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
          onOpenAdminLogin={() => {
            void handleRequestSwitchToAdminMode();
          }}
          onClose={() => setShowAuthGate(false)}
        />

        <AdminLoginModal
          open={showAdminLoginModal}
          language={language}
          onSuccess={handleAdminLoginSuccess}
          onOpenEmailApproval={(token, requestId) => {
            setShowAdminLoginModal(false);
            setPendingAdminApproval({ token, requestId: requestId || null });
          }}
          onClose={() => setShowAdminLoginModal(false)}
        />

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

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  // AUTHENTICATED VIEW: Reference App Menu & Full Store Services
  const notificationBadgeCount = notifications.reduce(
    (sum, n) => sum + (n.read ? 0 : Math.max(1, n.unreadCount)),
    0
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F6FBFE] text-slate-900 relative">
      {/* Global SVG Filters to Recolor Product Objects Only (Keep Studio White Crisp) */}
      <ProductColorFiltersSvg />

      {/* iPhone-style Top Notification Banner (Click to Jump Straight to Destination) */}
      {bannerNotification && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-1.5rem)] max-w-md animate-cart-pop">
          <button
            type="button"
            onClick={() => handleOpenNotification(bannerNotification)}
            className="w-full text-left px-3.5 py-2.5 rounded-2xl bg-slate-900/95 text-white backdrop-blur-md shadow-2xl border border-white/15 flex items-center gap-3 hover:bg-slate-900 transition-colors"
          >
            <div className="relative w-9 h-9 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0 font-bold text-sm">
              <span>🔔</span>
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
        </div>
      )}

      <Navbar
        cartCount={cartCount}
        activeOrderCount={activeOrderCount}
        unreadNotificationCount={notificationBadgeCount}
        cartPulseKey={cartPulseKey}
        language={language}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onGoHome={() => navigateTo('home')}
        onGoBack={handleGoBack}
        onOpenCart={() => {
          setCartFocusItemKey(null);
          setCartHubTab('cart');
          setCartInitialStep('cart');
          setIsCartOpen(true);
        }}
        customerName={currentCustomer.fullName}
      />

      <SideMenuDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        language={language}
        onSelectSection={(section: DrawerSection) => navigateTo(section)}
        onSwitchAccount={handleSwitchAccount}
        onLogout={handleLogoutCustomer}
        customerName={currentCustomer.fullName}
        customerPhone={currentCustomer.phone}
        customerAvatarUrl={currentCustomer.avatarUrl}
        customerAvatarFrameColor={currentCustomer.avatarFrameColor}
        notificationCount={notificationBadgeCount}
      />

      {(activeView === 'home' || activeView === 'categories') && (
        <TopSearchBar
          products={products}
          language={language}
          searchQuery={catalogSearchQuery}
          onSearchChange={setCatalogSearchQuery}
          onSubmitSearch={() => {
            setCatalogCategory('all');
            setCatalogCollection('all');
            navigateTo('categories');
          }}
          onSelectProduct={(p) => setSelectedProduct(p)}
          onOpenImageScan={() => setIsScanModalOpen(true)}
        />
      )}

      <main className="flex-1">
        {activeView === 'home' && (
          <PostLoginHomeView
            products={products}
            stores={stores}
            language={language}
            couponClaimed={welcomeCouponClaimed}
            couponUsed={couponUsed}
            onClaimCoupon={handleClaimCoupon}
            onSelectCollectionShortcut={(col) => {
              setCatalogCollection(col);
              setCatalogCategory('all');
              navigateTo('categories');
            }}
            onViewAllProducts={() => {
              setCatalogCollection('all');
              setCatalogCategory('all');
              setCatalogSearchQuery('');
              navigateTo('categories');
            }}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onQuickAdd={(p, v, size, rect) => addToCart(p, v, 1, size, rect)}
            onBuyNow={(p, v, size) => handleBuyNow(p, v, 1, size)}
          />
        )}

        {activeView === 'categories' && (
          <div className="pb-12">
            <ProductCatalog
              products={products}
              language={language}
              onBack={handleGoBack}
              selectedCategory={catalogCategory}
              onSelectCategory={setCatalogCategory}
              selectedCollection={catalogCollection}
              onSelectCollection={setCatalogCollection}
              searchQuery={catalogSearchQuery}
              onSearchChange={setCatalogSearchQuery}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onQuickAdd={(p, v, size, rect) => addToCart(p, v, 1, size, rect)}
              onBuyNow={(p, v, size) => handleBuyNow(p, v, 1, size)}
            />
          </div>
        )}

        {activeView === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            language={language}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleNotificationSound}
            onTestSound={handleTestNotificationSound}
            onBack={handleGoBack}
            onOpenNotification={handleOpenNotification}
            onMarkAllRead={handleMarkAllNotificationsRead}
            onDeleteNotification={handleDeleteNotification}
          />
        )}

        {activeView === 'support' && (
          <SupportCenterView
            language={language}
            customerId={currentCustomer.customerId}
            customerName={currentCustomer.fullName}
            customerPhone={currentCustomer.phone}
            onBack={handleGoBack}
            onCopyContact={handleCopyContact}
            onStoreChatReply={handleStoreChatReply}
            supportEmail={workspaceConfig.notifyEmail || googleUser?.email || undefined}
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
          />
        )}

        {activeView === 'terms' && (
          <TermsOfServiceView language={language} onBack={handleGoBack} />
        )}

        {activeView === 'profile' && (
          <div className="pb-12">
            <CustomerProfileSection
              currentCustomer={currentCustomer}
              registeredCustomers={registeredCustomers}
              language={language}
              onBack={handleGoBack}
              onOpenAuth={() => {
                setAuthGateMode('choice');
                setShowAuthGate(true);
              }}
              onUpdateAvatar={handleUpdateCustomerAvatar}
              onUpdateAvatarFrame={handleUpdateCustomerAvatarFrame}
              onUpdateFullName={handleUpdateCustomerFullName}
              onUpdatePhone={handleUpdateCustomerPhone}
              onAddAddress={(addr) => {
                addAddressToCustomer(currentCustomer.customerId, addr);
              }}
              onDeleteAddress={deleteCustomerAddress}
              onSwitchToAdminMode={handleRequestSwitchToAdminMode}
            />

            <PaymentWalletSection
              currentCustomer={currentCustomer}
              language={language}
              onAddBankAccount={handleAddCustomerBankAccount}
              onDeleteBankAccount={handleDeleteCustomerBankAccount}
            />
          </div>
        )}

        {activeView === 'admin' && adminSession.authenticated && (
          <div className="pb-12">
            <div className="bg-sky-950 text-white border-b border-sky-800">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white border border-sky-300/60 overflow-hidden flex items-center justify-center p-0.5 shrink-0">
                    <img
                      src="/assets/aistudio/images__2__27efdbd2.jpg"
                      alt="Admin Mode Logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-tight">
                      {language === 'th'
                        ? 'โหมดแอดมิน (Admin Mode)'
                        : language === 'en'
                        ? 'Admin Mode'
                        : language === 'zh'
                        ? '管理员模式 (Admin Mode)'
                        : 'ໂໝດແອັດມິນ (Admin Mode)'}
                    </p>
                    <p className="text-[11px] text-sky-300 font-mono-tabular">
                      ID: {adminSession.adminId || currentCustomer.customerId}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('profile')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-950 bg-white hover:bg-sky-50 rounded-xl transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>
                      {language === 'th'
                        ? 'สลับกลับโหมดลูกค้า'
                        : language === 'en'
                        ? 'Back to Customer Mode'
                        : language === 'zh'
                        ? '返回客户模式'
                        : 'ສະຫຼັບກັບໂໝດລູກຄ້າ'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogoutAdminMode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-100 bg-rose-600/80 hover:bg-rose-600 rounded-xl transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {language === 'th'
                        ? 'ออกจากแอดมิน'
                        : language === 'en'
                        ? 'Admin Logout'
                        : language === 'zh'
                        ? '退出管理'
                        : 'ອອກຈາກແອັດມິນ'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <AdminBackendSection
              language={language}
              stores={stores}
              onSaveStore={handleSaveStore}
              products={products}
              onSaveProductEdit={handleSaveProductEdit}
              onAddProductToStore={handleAddProductToStore}
              registeredCustomers={registeredCustomers}
              onResetCustomerPassword={handleResetCustomerPassword}
              orders={orders}
              onOpenReceipt={(order) => setReceiptOrderId(order.orderId)}
              onConfirmBankPaymentReceived={handleConfirmBankPaymentReceived}
              onRejectBankPayment={handleRejectBankPayment}
              onUpdateOrderTrackingStatus={handleUpdateOrderTrackingStatus}
              onAdminSetOrderOutcome={handleAdminSetOrderOutcome}
              bankSettings={bankSettings}
              onSaveBankSettings={handleSaveBankSettings}
              adminExpenses={adminExpenses}
              onAddAdminExpense={handleAddAdminExpense}
              onDeleteAdminExpense={handleDeleteAdminExpense}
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
            />
          </div>
        )}
      </main>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        language={language}
        currentCustomerName={currentCustomer.fullName}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(p, v, qty, size, rect) => addToCart(p, v, qty, size, rect)}
        onBuyNow={(p, v, qty, size) => handleBuyNow(p, v, qty, size)}
        onProductReviewPosted={handleProductReviewPosted}
      />

      {/* Product Image Scan Modal */}
      <ProductImageScanModal
        open={isScanModalOpen}
        products={products}
        language={language}
        onClose={() => setIsScanModalOpen(false)}
        onSelectProduct={(p) => setSelectedProduct(p)}
        onAddToCart={(p, v, size) => addToCart(p, v, 1, size)}
        onBuyNow={(p, v, size) => handleBuyNow(p, v, 1, size)}
      />

      {/* Cart, 5-Menu Order Tracking Hub, Lao Shipping, 4-Bank QR Payment */}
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
        cart={cart}
        orders={orders}
        onUpdateQuantity={updateCartQuantity}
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
          setIsCartOpen(false);
          setCartFocusItemKey(null);
          setActiveView('profile');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Pre-QR Payment Acceptance Confirmation Modal (Blue Accept / Red Decline) */}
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

      {/* Auth Gate Modal for Switch Account (Phone + Password / Register / Admin Login) */}
      <AuthGateModal
        open={showAuthGate}
        initialMode={authGateMode}
        language={language}
        registeredCustomers={registeredCustomers}
        onLoginSuccess={handleLoginSuccess}
        onLoginWithCredentials={handleLoginWithCredentials}
        onCompleteRegistration={handleCompleteRegistration}
        onGoogleCustomerSignIn={handleGoogleCustomerSignIn}
        onOpenAdminLogin={() => {
          void handleRequestSwitchToAdminMode();
        }}
        onClose={() => setShowAuthGate(false)}
      />

      {/* Admin Mode Login Modal (Login by Admin ID or Phone + Password, or Email Approval -> Gmail & Sheets) */}
      <AdminLoginModal
        open={showAdminLoginModal}
        language={language}
        onSuccess={handleAdminLoginSuccess}
        onOpenEmailApproval={(token, requestId) => {
          setShowAdminLoginModal(false);
          setPendingAdminApproval({ token, requestId: requestId || null });
        }}
        onClose={() => setShowAdminLoginModal(false)}
      />

      {/* Owner Email Approval Confirmation Modal (?admin_approve=token&req=requestId) */}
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

      {/* Mandatory Post-Login Terms & Policy Gate (Must Check Both Boxes Before 3-Second Promo Popup) */}
      <PostLoginTermsModal
        open={showPostLoginTerms}
        sessionKey={termsSessionKey}
        language={language}
        onAcceptAll={handleAcceptPostLoginTerms}
      />

      {/* 3-Second Promotional Ad Popup Shown Right After Accepting Terms */}
      <SplashAdModal
        open={showSplashAd}
        sessionKey={splashAdKey}
        language={language}
        onClose={handleCloseSplashAd}
        onViewPromotions={() => {
          setShowSplashAd(false);
          setCatalogCollection('promotion');
          setCatalogCategory('all');
          navigateTo('categories');
        }}
      />

      {/* Official Store Receipt Modal (Shown Immediately After Payment & Accessible in Order Tracking) */}
      <StoreReceiptModal
        order={activeReceiptOrder}
        language={language}
        onClose={() => setReceiptOrderId(null)}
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

      {/* Fly-to-Cart Animated Thumbnail Overlay */}
      <FlyToCartOverlay items={flyingCartItems} />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-sky-950 text-white text-sm font-medium shadow-lg border border-sky-800"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
