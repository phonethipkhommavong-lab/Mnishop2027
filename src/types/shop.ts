export type AppLanguage = 'lo' | 'th' | 'en' | 'zh';

export type AppCurrency = 'LAK' | 'THB' | 'USD' | 'CNY';

export type ProductCategory =
  | 'all'
  | 'clothing'
  | 'drinkware'
  | 'audio-tech'
  | 'bags'
  | 'home-living';

export type CollectionFilter =
  | 'all'
  | 'promotion'
  | 'best-seller'
  | 'trending'
  | 'new-arrival';

export type ColorKey = 'sky' | 'black' | 'red' | 'white' | 'mint';

export interface ProductVariant {
  id: string;
  colorKey?: ColorKey;
  label: string;
  colorHex: string;
  image?: string;
  imageFilter?: string;
  tintColor?: string;
}

export interface ProductSize {
  id: string;
  label: string;
  dimensionText: string;
  priceDelta: number;
  scaleFactor: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  nameEn: string;
  nameTh?: string;
  nameZh?: string;
  category: Exclude<ProductCategory, 'all'>;
  categoryLabel: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  isBuyOneGetOne?: boolean;
  soldCount?: number;
  collectionTags?: Array<Exclude<CollectionFilter, 'all'>>;
  stock: number;
  promotion: string;
  image: string;
  extraImages?: string[];
  storeId?: string;
  description: string;
  specs: string;
  variants: ProductVariant[];
  sizes?: ProductSize[];
}

export interface StorePromotion {
  title: string;
  discountPercent?: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface StoreProfile {
  id: string;
  name: string;
  city: Record<AppLanguage, string>;
  logoUrl?: string;
  promotion?: StorePromotion;
}

export interface StoreChatMessage {
  id: string;
  sender: 'customer' | 'store';
  text: string;
  timeLabel: string;
  timestamp?: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  storeName?: string;
  orderId?: string;
}

export interface CartItem {
  product: Product;
  variant: ProductVariant;
  selectedSize?: ProductSize;
  quantity: number;
}

export type PaymentMethod = 'bcel_one' | 'ldb' | 'jdb' | 'indochina';

export type OrderTrackingStatus =
  | 'ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ'
  | 'ກຳລັງກຽມອໍເດີ້'
  | 'ຝາກອໍເດີ້ແລ້ວ'
  | 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ'
  | 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ';

export type OrderFulfillmentStage =
  | 'pending_payment'
  | 'paid'
  | 'packing'
  | 'shipping'
  | 'delivered'
  | 'cancelled';

export type CartHubTab =
  | 'cart'
  | 'payment'
  | 'packing'
  | 'shipping'
  | 'history';

export interface OrderReview {
  rating: number;
  comment: string;
  reviewedAt: string;
  reviewerName: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  carrierId?: 'hal' | 'anousith';
  province: string;
  village?: string;
  district?: string;
  branchName?: string;
  addressDetail?: string;
  shippingBranch: string;
}

export type CustomerBankId = 'bcel_one' | 'ldb' | 'jdb' | 'indochina';

export interface SavedBankAccount {
  id: string;
  bankId: CustomerBankId;
  bankName: string;
  accountName: string;
  accountNumber: string;
  createdAt: string;
}

export interface CustomerProfile {
  customerId: string;
  fullName: string;
  phone: string;
  password: string;
  avatarUrl?: string;
  avatarFrameColor?: string;
  otpVerified: boolean;
  termsAccepted?: boolean;
  termsAcceptedAt?: string;
  registeredAt: string;
  addresses: SavedAddress[];
  bankAccounts?: SavedBankAccount[];
}

export interface OrderRecord {
  orderId: string;
  orderDate: string;
  orderTimestamp?: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  carrierId?: 'hal' | 'anousith';
  province: string;
  village?: string;
  district?: string;
  branchName?: string;
  addressDetail?: string;
  shippingBranch: string;
  note: string;
  itemsSummary: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    variant: string;
    quantity: number;
    unitPrice: number;
    image?: string;
    storeId?: string;
    storeName?: string;
  }>;
  subtotal: number;
  systemFee?: number;
  shippingFee: number;
  total: number;
  cartItemKeys?: string[];
  paymentMethod: PaymentMethod;
  paymentMethodLabel: string;
  paymentAccountUsed: string;
  paymentStatus: 'ລໍຖ້າຊຳລະ' | 'ຈ່າຍແລ້ວ' | 'ຍົກເລີກແລ້ວ';
  paymentApprovalState?: 'waiting' | 'approved' | 'rejected';
  paymentRejectedAt?: string;
  paymentExpiresAt?: number;
  fulfillmentStage?: OrderFulfillmentStage;
  paidAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  adminStatusNote?: string;
  receiptVerifyCode?: string;
  paymentSlipUrl?: string;
  paymentSlipNote?: string;
  review?: OrderReview;
  trackingStatus: OrderTrackingStatus;
  syncedToSheet?: boolean;
  gmailAlertSent?: boolean;
}

export type AppNotificationType =
  | 'payment_success'
  | 'order_status'
  | 'order_cancelled'
  | 'review_comment'
  | 'store_chat'
  | 'daily_promo';

export type AppNotificationTarget =
  | {
      kind: 'cart_tab';
      tab: CartHubTab;
      orderId?: string;
      openReceipt?: boolean;
    }
  | {
      kind: 'product';
      productId: string;
    }
  | {
      kind: 'support_chat';
    }
  | {
      kind: 'promotions';
    };

export interface AppNotificationHistoryEntry {
  body: Record<AppLanguage, string>;
  timeLabel: string;
  timestamp: number;
}

export interface AppNotification {
  id: string;
  groupKey: string;
  type: AppNotificationType;
  title: Record<AppLanguage, string>;
  body: Record<AppLanguage, string>;
  count: number;
  unreadCount: number;
  createdAt: number;
  updatedAt: number;
  timeLabel: string;
  read: boolean;
  target: AppNotificationTarget;
  history?: AppNotificationHistoryEntry[];
}

export interface BankAccountSettings {
  bankId: CustomerBankId;
  bankName: string;
  accountName: string;
  accountNumber: string;
  qrCodeImageUrl: string;
  isConfigured?: boolean;
  updatedAt?: string;
  // Legacy fields retained as optional for smooth migration from older localStorage
  bcelAccountName?: string;
  bcelAccountNumber?: string;
  ldbAccountName?: string;
  ldbAccountNumber?: string;
}

export type AdminExpenseCategory =
  | 'shipping'
  | 'supplier'
  | 'packaging'
  | 'marketing'
  | 'other';

export interface AdminExpenseRecord {
  id: string;
  title: string;
  category: AdminExpenseCategory;
  amount: number;
  note?: string;
  createdAt: string;
  timestamp: number;
  relatedOrderId?: string;
}

export interface WorkspaceConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  notifyEmail: string;
}
