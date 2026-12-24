import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  MapPin,
  CheckCircle2,
  Loader2,
  Check,
  QrCode,
  Clock,
  Upload,
  FileImage,
  AlertTriangle,
  RotateCcw,
  Receipt,
  UserRound,
  X,
  XCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  Pencil,
  Download,
} from 'lucide-react';
import { CreditCardCheckIcon } from './ChatAndPayIcons';
import {
  AppLanguage,
  BankAccountSettings,
  CartHubTab,
  CartItem,
  CustomerProfile,
  DiscountVoucher,
  OrderRecord,
  PaymentMethod,
  ProductSize,
  ProductVariant,
  SavedAddress,
  StoreProfile,
} from '../types/shop';
import {
  TRANSLATIONS,
  getLocalizedColorLabel,
  getLocalizedProductName,
} from '../i18n/translations';
import { PageNavBar } from './PageNavBar';
import { AmbientGlassBackground } from './AmbientGlassBackground';
import { getDefaultSizesForCategory } from '../data/products';
import { isVoucherValidNow } from './VouchersView';
import {
  getCarrierInfoByNameOrId,
  ShippingCarrierId,
} from '../data/laoShipping';
import { BankLogo, CUSTOMER_BANK_OPTIONS } from './BankLogos';
import {
  calculateCheckoutTotals,
  getCartItemKey,
  getProductUnitShippingFee,
  getShippingSizeTier,
  SYSTEM_FEE_PER_ITEM,
} from '../data/pricing';
import {
  CartHubTabsBar,
  CartOrderStatusPanels,
  resolveOrderStage,
} from './CartOrderStatusPanels';
import { useCurrency } from '../context/CurrencyContext';
import { DEFAULT_ADMIN_QR_IMAGE } from './admin/AdminPaymentsTab';
import {
  compressImageFileToDataUrl,
  sanitizeImageUrl,
} from '../utils/safeImage';
import { LOGO_STORE_CREDIT_URL, LOGO_VOUCHER_URL } from '../data/brandLogos';
import { notifyQrPaymentOpenedWebhook } from '../services/gmailWebhookService';
import { downloadQrPaymentCardPng } from '../utils/qrPaymentDownload';
import {
  findAdminBankAccountById,
  getBoundAdminBankAccounts,
} from '../utils/adminBankAccounts';

export const OFFICIAL_RECEIVING_ACCOUNT_NAME = 'PHONETHIP KHAMMAVONG MR';
export const OFFICIAL_RECEIVING_ACCOUNT_NUMBER = '0191213197000';

export interface CheckoutOrderDraft {
  customerName: string;
  customerPhone: string;
  carrierId?: ShippingCarrierId;
  province: string;
  village: string;
  district: string;
  branchName: string;
  addressDetail: string;
  shippingBranch: string;
  note: string;
  paymentMethod: PaymentMethod;
  saveAddress: boolean;
  addressLabel: string;
  selectedItems: CartItem[];
  selectedKeys: string[];
  storeCreditUsed?: number;
  voucherCodeUsed?: string;
  voucherDiscountAmount?: number;
}

interface CartCheckoutDrawerProps {
  open: boolean;
  language: AppLanguage;
  activeTab: CartHubTab;
  onChangeTab: (tab: CartHubTab) => void;
  initialStep?: 'cart' | 'checkout';
  focusItemKey?: string | null;
  onClose: () => void;
  onGoHome?: () => void;
  cart: CartItem[];
  orders: OrderRecord[];
  stores?: StoreProfile[];
  vouchers?: DiscountVoucher[];
  onClaimVoucher?: (code: string) => { ok: boolean; message: string; voucher?: DiscountVoucher };
  onUpdateQuantity: (
    productId: string,
    variantId: string,
    sizeId: string | undefined,
    delta: number,
    selectedBrand?: string
  ) => void;
  onUpdateCartItemVariant?: (
    oldKey: string,
    updates: {
      variant?: ProductVariant;
      selectedSize?: ProductSize;
      selectedBrand?: string;
    }
  ) => void;
  onRemoveItem: (
    productId: string,
    variantId: string,
    sizeId?: string,
    selectedBrand?: string
  ) => void;
  currentCustomer: CustomerProfile | null;
  bankSettings: BankAccountSettings;
  pendingOrder: OrderRecord | null;
  onRequireLogin: () => void;
  onCreatePendingOrder: (draft: CheckoutOrderDraft) => void;
  onCancelExpiredOrder: (orderId: string, isAutoExpired?: boolean) => void;
  onResumePendingOrder: (orderId: string) => void;
  onConfirmOrderReceived: (orderId: string) => void;
  onSubmitOrderReview: (
    orderId: string,
    rating: number,
    comment: string,
    photos?: string[]
  ) => void;
  onOpenReceipt: (order: OrderRecord) => void;
  onSubmitPaymentProof: (
    orderId: string,
    proof: { slipUrl: string; slipNote?: string }
  ) => void;
  onReRequestPaymentApproval?: (orderId: string) => void;
  onPaymentCompletedRedirect: (orderId: string) => void;
  onGoToProfileAddress?: () => void;
  discountRate?: number;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  language,
  activeTab,
  onChangeTab,
  initialStep = 'cart',
  focusItemKey = null,
  onClose,
  onGoHome,
  cart,
  orders,
  stores = [],
  vouchers = [],
  onClaimVoucher,
  onUpdateQuantity,
  onUpdateCartItemVariant,
  onRemoveItem,
  currentCustomer,
  bankSettings,
  pendingOrder,
  onRequireLogin,
  onCreatePendingOrder,
  onCancelExpiredOrder,
  onResumePendingOrder,
  onConfirmOrderReceived,
  onSubmitOrderReview,
  onOpenReceipt,
  onSubmitPaymentProof,
  onReRequestPaymentApproval,
  onPaymentCompletedRedirect,
  onGoToProfileAddress,
  discountRate = 0,
}) => {
  const t = TRANSLATIONS[language];
  const { formatPrice } = useCurrency();
  const [step, setStep] = useState<'cart' | 'checkout' | 'payment-qr'>(() =>
    initialStep === 'checkout' ? 'checkout' : 'cart'
  );
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [editingCartKey, setEditingCartKey] = useState<string | null>(null);
  const [useStoreCredit, setUseStoreCredit] = useState<boolean>(false);
  const [creditMode, setCreditMode] = useState<'all' | 'custom'>('all');
  const [customCreditInput, setCustomCreditInput] = useState<string>('');
  const [confirmedCreditAmount, setConfirmedCreditAmount] = useState<number>(0);
  const [creditFeedback, setCreditFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [stagedVoucherCode, setStagedVoucherCode] = useState<string>('');
  const [selectedVoucherCode, setSelectedVoucherCode] = useState<string>('');
  const [voucherInput, setVoucherInput] = useState<string>('');
  const [voucherFeedback, setVoucherFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const knownCartKeysRef = useRef<Set<string>>(new Set());

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [carrierId, setCarrierId] = useState<ShippingCarrierId | undefined>(undefined);
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [branchName, setBranchName] = useState('');
  const [shippingBranch, setShippingBranch] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bcel_one');
  const [formError, setFormError] = useState<string | null>(null);

  // Single-use 5-minute (300s) QR timer & Payment Proof Tab state
  const [paymentTab, setPaymentTab] = useState<'qr' | 'proof'>('qr');
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(300);
  const [slipImageUrl, setSlipImageUrl] = useState<string>('');
  const [slipNote, setSlipNote] = useState<string>('');
  const [slipError, setSlipError] = useState<string | null>(null);
  const slipFileInputRef = useRef<HTMLInputElement | null>(null);
  const slipGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const slipCameraInputRef = useRef<HTMLInputElement | null>(null);
  const notifiedQrOrdersRef = useRef<Set<string>>(new Set());
  const [isDesktopItemsExpanded, setIsDesktopItemsExpanded] = useState(false);
  const [copiedBankAccount, setCopiedBankAccount] = useState(false);
  const [isAddressDropdownOpen, setIsAddressDropdownOpen] = useState(false);
  const [showStoreBankDetails, setShowStoreBankDetails] = useState(false);
  const addressDropdownRef = useRef<HTMLDivElement | null>(null);

  // Reset desktop >5 items expansion when drawer closes or cart drops to <= 5 items
  useEffect(() => {
    if (!open || cart.length <= 5) {
      setIsDesktopItemsExpanded(false);
    }
  }, [open, cart.length]);

  // Close address dropdown on click-outside or Escape
  useEffect(() => {
    if (!isAddressDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        addressDropdownRef.current &&
        !addressDropdownRef.current.contains(e.target as Node)
      ) {
        setIsAddressDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAddressDropdownOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isAddressDropdownOpen]);

  // Sync selected keys when items are added/removed from cart; newly added items default to checked
  useEffect(() => {
    const currentKeys = cart.map((item) => getCartItemKey(item));
    const currentKeySet = new Set(currentKeys);

    setSelectedKeys((prev) => {
      const stillValid = prev.filter((k) => currentKeySet.has(k));
      const newlyAdded = currentKeys.filter((k) => !knownCartKeysRef.current.has(k));
      const merged = Array.from(new Set([...stillValid, ...newlyAdded]));
      knownCartKeysRef.current = currentKeySet;
      return merged;
    });
  }, [cart]);

  // Reset to Cart or Checkout step depending on entry trigger (Buy Now / Address Return -> checkout; Cart icon -> cart)
  useEffect(() => {
    if (open && !pendingOrder) {
      setStep(initialStep === 'checkout' ? 'checkout' : 'cart');
      setFormError(null);
      setIsAddressDropdownOpen(false);
      setShowStoreBankDetails(false);
      if (focusItemKey) {
        setSelectedKeys([focusItemKey]);
      }
    }
  }, [open, initialStep, pendingOrder, focusItemKey]);

  const prevAddressCountRef = useRef<number>(
    currentCustomer?.addresses?.length || 0
  );

  // Sync customer contact & strictly select from saved Profile addresses only
  useEffect(() => {
    if (!currentCustomer) {
      prevAddressCountRef.current = 0;
      setSelectedAddressId('');
      setCarrierId(undefined);
      setProvince('');
      setDistrict('');
      setBranchName('');
      setShippingBranch('');
      return;
    }
    setCustomerName(currentCustomer.fullName);
    setCustomerPhone(currentCustomer.phone);

    const profileAddresses = currentCustomer.addresses || [];
    const prevCount = prevAddressCountRef.current;
    prevAddressCountRef.current = profileAddresses.length;

    if (profileAddresses.length === 0) {
      setSelectedAddressId('');
      setCarrierId(undefined);
      setProvince('');
      setDistrict('');
      setBranchName('');
      setShippingBranch('');
      return;
    }

    // If customer just added a new address (e.g. returned from Profile), select the newest one immediately
    const justAddedNewAddress = profileAddresses.length > prevCount;
    const activeSaved = justAddedNewAddress
      ? profileAddresses[profileAddresses.length - 1]
      : profileAddresses.find((a) => a.id === selectedAddressId) ||
        profileAddresses[0];
    const inferredCarrier = getCarrierInfoByNameOrId(
      activeSaved.carrierId,
      activeSaved.shippingBranch
    );
    setSelectedAddressId(activeSaved.id);
    setCarrierId(inferredCarrier?.id);
    setProvince(activeSaved.province);
    setDistrict(activeSaved.district || '');
    setBranchName(activeSaved.branchName || activeSaved.addressDetail || '');
    setShippingBranch(activeSaved.shippingBranch);
  }, [currentCustomer, selectedAddressId]);

  // Switch to QR screen and sync remaining 5-minute countdown from real expiresAt timestamp
  const pendingOrderId = pendingOrder?.orderId || null;
  const pendingOrderStatus = pendingOrder?.paymentStatus || null;
  const pendingOrderExpiresAt =
    pendingOrder?.paymentExpiresAt ||
    (pendingOrder?.orderTimestamp
      ? pendingOrder.orderTimestamp + 5 * 60 * 1000
      : null);

  useEffect(() => {
    if (pendingOrderId) {
      setStep('payment-qr');
      setPaymentTab('qr');
      const remaining = pendingOrderExpiresAt
        ? Math.max(0, Math.ceil((pendingOrderExpiresAt - Date.now()) / 1000))
        : 300;
      setQrSecondsLeft(remaining);
      setSlipImageUrl('');
      setSlipNote('');
      setSlipError(null);
      onChangeTab('payment');
    }
  }, [pendingOrderId, pendingOrderExpiresAt, onChangeTab]);

  // Automatic Gmail Webhook when QR payment screen is displayed to the customer
  useEffect(() => {
    if (
      !open ||
      step !== 'payment-qr' ||
      !pendingOrder ||
      pendingOrder.paymentStatus === 'ຈ່າຍແລ້ວ' ||
      notifiedQrOrdersRef.current.has(pendingOrder.orderId)
    ) {
      return;
    }
    notifiedQrOrdersRef.current.add(pendingOrder.orderId);
    const storeTargetsMap = new Map<
      string,
      { storeId?: string; storeName?: string; ownerEmail?: string; shopCode?: string }
    >();
    for (const item of pendingOrder.items || []) {
      const matchedStore = stores.find(
        (s) =>
          (item.storeId && s.id === item.storeId) ||
          (item.storeName &&
            s.name.trim().toLowerCase() === item.storeName.trim().toLowerCase())
      );
      const resolvedStoreId = matchedStore?.id || item.storeId || '';
      const resolvedStoreName = matchedStore?.name || item.storeName || '';
      const resolvedOwnerEmail = matchedStore?.ownerEmail || '';
      const resolvedShopCode = matchedStore?.shopCode || '';
      const key =
        resolvedStoreId || resolvedStoreName.toLowerCase() || resolvedOwnerEmail.toLowerCase();
      if (!key) continue;
      if (!storeTargetsMap.has(key)) {
        storeTargetsMap.set(key, {
          storeId: resolvedStoreId || undefined,
          storeName: resolvedStoreName || undefined,
          ownerEmail: resolvedOwnerEmail || undefined,
          shopCode: resolvedShopCode || undefined,
        });
      }
    }
    const storeTargets = Array.from(storeTargetsMap.values());
    const primaryTarget = storeTargets[0];

    void notifyQrPaymentOpenedWebhook({
      orderId: pendingOrder.orderId,
      itemsSummary: pendingOrder.itemsSummary,
      total: pendingOrder.total,
      customerName: pendingOrder.customerName,
      customerId: currentCustomer?.customerId || pendingOrder.customerId,
      customerPhone: pendingOrder.customerPhone,
      shippingBranch: pendingOrder.province
        ? `${pendingOrder.province} · ${pendingOrder.shippingBranch}`
        : pendingOrder.shippingBranch,
      paymentMethodLabel: pendingOrder.paymentMethodLabel,
      paymentAccountUsed: pendingOrder.paymentAccountUsed,
      mode: 'store',
      storeId: primaryTarget?.storeId,
      storeName: primaryTarget?.storeName,
      storeOwnerEmail: primaryTarget?.ownerEmail,
      shopCode: primaryTarget?.shopCode,
      shopType: 'general',
      storeTargets: storeTargets.length > 0 ? storeTargets : undefined,
    });
  }, [open, step, pendingOrder, currentCustomer?.customerId, stores]);

  // 5-minute (300s) single-use QR countdown timer — pauses when paid, slip attached, or rejected by Admin
  useEffect(() => {
    if (
      !pendingOrderId ||
      pendingOrderStatus === 'ຈ່າຍແລ້ວ' ||
      pendingOrder?.paymentSlipUrl ||
      pendingOrder?.paymentApprovalState === 'rejected'
    ) {
      return;
    }

    const expiresAt = pendingOrderExpiresAt || Date.now() + 5 * 60 * 1000;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setQrSecondsLeft(remaining);
      if (remaining <= 0) {
        onCancelExpiredOrder(pendingOrderId, true);
        setStep('checkout');
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [
    pendingOrderId,
    pendingOrderStatus,
    pendingOrder?.paymentSlipUrl,
    pendingOrder?.paymentApprovalState,
    pendingOrderExpiresAt,
    onCancelExpiredOrder,
  ]);

  // Auto-advance immediately to Official Store Receipt when Admin approves payment
  useEffect(() => {
    if (pendingOrder && pendingOrder.paymentStatus === 'ຈ່າຍແລ້ວ') {
      const timer = window.setTimeout(() => {
        onPaymentCompletedRedirect(pendingOrder.orderId);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [pendingOrder, onPaymentCompletedRedirect]);

  const boundAdminBanks = useMemo(
    () => getBoundAdminBankAccounts(bankSettings),
    [bankSettings]
  );

  useEffect(() => {
    if (
      boundAdminBanks.length > 0 &&
      !boundAdminBanks.some((acc) => acc.bankId === paymentMethod)
    ) {
      setPaymentMethod(boundAdminBanks[0].bankId);
    }
  }, [boundAdminBanks, paymentMethod]);

  const adminReceivingBank = useMemo(() => {
    const targetBankId = pendingOrder?.paymentMethod || paymentMethod;
    const matchedBound = findAdminBankAccountById(bankSettings, targetBankId);
    if (!matchedBound) {
      const opt = CUSTOMER_BANK_OPTIONS[0];
      return {
        bankId: opt.id,
        bankShortName: opt.shortName,
        bankFullName: opt.fullName[language],
        accountName: '',
        accountNumber: '',
        isConfigured: false,
        qrImageUrl: '',
      };
    }
    const opt =
      CUSTOMER_BANK_OPTIONS.find((b) => b.id === matchedBound.bankId) ||
      CUSTOMER_BANK_OPTIONS[0];
    return {
      bankId: opt.id,
      bankShortName: matchedBound.bankName || opt.shortName,
      bankFullName: opt.fullName[language],
      accountName: matchedBound.accountName,
      accountNumber: matchedBound.accountNumber,
      isConfigured: true,
      qrImageUrl: sanitizeImageUrl(
        matchedBound.qrCodeImageUrl,
        DEFAULT_ADMIN_QR_IMAGE
      ),
    };
  }, [bankSettings, language, paymentMethod, pendingOrder?.paymentMethod]);

  const selectedItems = useMemo(
    () => cart.filter((item) => selectedKeys.includes(getCartItemKey(item))),
    [cart, selectedKeys]
  );

  const totals = useMemo(
    () => calculateCheckoutTotals(selectedItems, discountRate),
    [selectedItems, discountRate]
  );

  // Store Credit & Discount Voucher calculations
  const availableStoreCredit = Math.max(
    0,
    currentCustomer?.storeCreditBalance || 0
  );
  const usedVoucherSet = useMemo(
    () =>
      new Set(
        (currentCustomer?.usedVoucherCodes || []).map((c) => c.toLowerCase())
      ),
    [currentCustomer]
  );
  const savedValidVouchers = useMemo(() => {
    const savedSet = new Set(
      (currentCustomer?.savedVoucherCodes || []).map((c) => c.toLowerCase())
    );
    return vouchers.filter(
      (v) =>
        savedSet.has(v.code.toLowerCase()) &&
        !usedVoucherSet.has(v.code.toLowerCase()) &&
        isVoucherValidNow(v)
    );
  }, [vouchers, currentCustomer, usedVoucherSet]);

  const activeVoucher = useMemo(() => {
    if (!selectedVoucherCode) return null;
    if (usedVoucherSet.has(selectedVoucherCode.toLowerCase())) return null;
    const found = vouchers.find(
      (v) =>
        v.code.toLowerCase() === selectedVoucherCode.toLowerCase() &&
        isVoucherValidNow(v)
    );
    return found || null;
  }, [vouchers, selectedVoucherCode, usedVoucherSet]);

  const voucherDeduction = activeVoucher
    ? Math.min(totals.total, Math.max(0, activeVoucher.discountAmount))
    : 0;
  const totalAfterVoucher = Math.max(0, totals.total - voucherDeduction);
  const maxUsableCredit = Math.min(availableStoreCredit, totalAfterVoucher);
  const storeCreditDeduction =
    useStoreCredit && availableStoreCredit > 0 && confirmedCreditAmount > 0
      ? Math.min(confirmedCreditAmount, maxUsableCredit)
      : 0;
  const finalPayableTotal = Math.max(0, totalAfterVoucher - storeCreditDeduction);
  const remainingCreditAfterOrder = Math.max(
    0,
    availableStoreCredit - storeCreditDeduction
  );

  const tabCounts = useMemo<Record<CartHubTab, number>>(() => {
    const cartTotalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
    let payment = 0;
    let packing = 0;
    let shipping = 0;
    let history = 0;
    orders.forEach((order) => {
      const st = resolveOrderStage(order);
      if (st === 'pending_payment' || st === 'paid') payment += 1;
      else if (st === 'packing') packing += 1;
      else if (st === 'shipping') shipping += 1;
      else if (st === 'delivered') history += 1;
    });
    return {
      cart: cartTotalUnits,
      payment,
      packing,
      shipping,
      history,
    };
  }, [cart, orders]);

  if (!open) return null;

  const allSelected = cart.length > 0 && selectedItems.length === cart.length;
  const savedAddresses = currentCustomer?.addresses || [];
  const selectedSavedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) || null;

  const hasConfirmedShipping = Boolean(
    selectedSavedAddress && province && shippingBranch
  );
  const activeCarrierInfo = getCarrierInfoByNameOrId(carrierId, shippingBranch);

  const toggleSelectItem = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    setFormError(null);
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(cart.map((item) => getCartItemKey(item)));
    }
    setFormError(null);
  };

  const handleSelectSavedAddress = (addr: SavedAddress) => {
    const inferredCarrier = getCarrierInfoByNameOrId(
      addr.carrierId,
      addr.shippingBranch
    );
    setSelectedAddressId(addr.id);
    setCarrierId(inferredCarrier?.id);
    setProvince(addr.province);
    setDistrict(addr.district || '');
    setBranchName(addr.branchName || addr.addressDetail || '');
    setShippingBranch(addr.shippingBranch);
    setFormError(null);
  };

  const handleConfirmSinglePageCheckout = () => {
    setFormError(null);

    if (selectedItems.length === 0) {
      setFormError(t.selectItemToPayHint);
      return;
    }

    if (!hasConfirmedShipping) {
      setFormError(
        language === 'th'
          ? 'กรุณาเลือกที่ตั้งจัดส่งที่บันทึกไว้ในโปรไฟล์ก่อนดำเนินการต่อ (ไม่สามารถเพิ่มที่ตั้งในหน้าชำระเงินได้)'
          : language === 'en'
          ? 'Please select a shipping address saved in your Profile before continuing.'
          : language === 'zh'
          ? '请先选择您在个人资料中保存的收货地址后再继续。'
          : 'ກະລຸນາເລືອກທີ່ຕັ້ງຈັດສົ່ງທີ່ບັນທຶກໄວ້ໃນໂປຣໄຟລ໌ກ່ອນດຳເນີນການຕໍ່ (ບໍ່ສາມາດເພີ່ມທີ່ຕັ້ງໃນໜ້າຊຳລະເງິນໄດ້)'
      );
      return;
    }

    if (!customerName.trim() || !customerPhone.trim()) {
      setFormError(
        language === 'th'
          ? 'กรุณากรอกชื่อผู้รับและเบอร์โทรศัพท์ให้ครบถ้วน'
          : language === 'en'
          ? 'Please enter recipient name and phone number.'
          : language === 'zh'
          ? '请填写收件人姓名和手机号码。'
          : 'ກະລຸນາປ້ອນຊື່ຜູ້ຮັບ ແລະ ເບີໂທລະສັບໃຫ້ຄົບຖ້ວນ'
      );
      return;
    }

    if (finalPayableTotal > 0 && boundAdminBanks.length === 0) {
      setFormError(
        language === 'th'
          ? 'แอดมินยังไม่ได้ผูกบัญชีธนาคารรับเงิน กรุณาติดต่อร้านค้าก่อนชำระเงิน'
          : language === 'en'
          ? 'No receiving bank account is bound yet. Please contact the store.'
          : language === 'zh'
          ? '管理员尚未绑定收款银行账户，请联系客服后再付款。'
          : 'ແອັດມິນຍັງບໍ່ໄດ້ຜູກບັນຊີທະນາຄານຮັບເງິນ ກະລຸນາຕິດຕໍ່ຮ້ານຄ້າກ່ອນຊຳລະເງິນ'
      );
      return;
    }

    onCreatePendingOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      carrierId,
      province,
      village: '',
      district,
      branchName: branchName.trim(),
      addressDetail: branchName.trim(),
      shippingBranch,
      note: note.trim(),
      paymentMethod,
      saveAddress: false,
      addressLabel: `${province}${district ? ` · ${district}` : ''}`,
      selectedItems,
      selectedKeys: selectedItems.map((i) => getCartItemKey(i)),
      storeCreditUsed: storeCreditDeduction,
      voucherCodeUsed: activeVoucher?.code,
      voucherDiscountAmount: voucherDeduction,
    });
    setUseStoreCredit(false);
    setCreditMode('all');
    setCustomCreditInput('');
    setConfirmedCreditAmount(0);
    setCreditFeedback(null);
    setStagedVoucherCode('');
    setSelectedVoucherCode('');
    setVoucherInput('');
    setVoucherFeedback(null);
  };

  const getHeaderTitle = () => {
    if (activeTab === 'payment') {
      return step === 'payment-qr' && pendingOrder ? t.scanQrTitle : t.tabPayment;
    }
    if (activeTab === 'packing') return t.tabPacking;
    if (activeTab === 'shipping') return t.tabShipping;
    if (activeTab === 'history') return t.tabHistory;
    if (step === 'payment-qr') return t.scanQrTitle;
    if (step === 'checkout') {
      return language === 'th'
        ? 'การชำระเงิน'
        : language === 'en'
        ? 'Checkout'
        : language === 'zh'
        ? '结算支付'
        : 'ການຊຳລະເງິນ';
    }
    return t.myCartTitle;
  };

  const handleTabChange = (nextTab: CartHubTab) => {
    onChangeTab(nextTab);
    if (nextTab === 'cart') {
      setStep('cart');
      setFormError(null);
    }
  };

  const handleBackNavigation = () => {
    if (activeTab === 'cart' && step === 'checkout' && initialStep === 'cart') {
      setStep('cart');
      setFormError(null);
      return;
    }
    onClose();
  };

  const isCheckoutView =
    activeTab === 'cart' && step === 'checkout' && cart.length > 0;
  const isPaymentQrView = step === 'payment-qr' && Boolean(pendingOrder);
  const hasMoreThanFiveItems = cart.length > 5;

  const handleCopyBankAccount = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(adminReceivingBank.accountNumber).catch(() => {});
    }
    setCopiedBankAccount(true);
    window.setTimeout(() => setCopiedBankAccount(false), 1500);
  };

  const renderFeeSummary = () => (
    <div className="space-y-2 md:space-y-1 text-sm md:text-xs">
      <div className="flex items-center justify-between text-slate-600">
        <span>
          {t.subtotalLabel} ({totals.totalUnits} {t.itemsUnit})
        </span>
        <span className="font-mono-tabular font-medium text-slate-900">
          {formatPrice(totals.subtotal)}
        </span>
      </div>

      {totals.discountAmount > 0 && (
        <div className="flex items-center justify-between text-emerald-700 font-medium">
          <span>{t.discount15Label}</span>
          <span className="font-mono-tabular">
            -{formatPrice(totals.discountAmount)}
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-2 text-slate-600">
        <div>
          <p className="leading-snug">{t.systemFeeLabel}</p>
          <p className="text-[11px] md:text-[10px] text-slate-400 font-mono-tabular">
            {formatPrice(SYSTEM_FEE_PER_ITEM)} / {t.itemsUnit}
            {totals.totalUnits > 0 ? ` × ${totals.totalUnits}` : ''}
          </p>
        </div>
        <span className="font-mono-tabular font-medium text-slate-900 shrink-0">
          {formatPrice(totals.systemFee)}
        </span>
      </div>

      <div className="flex items-start justify-between gap-2 text-slate-600">
        <div>
          <p className="leading-snug">{t.shippingSizeFeeLabel}</p>
          <p className="text-[11px] md:text-[10px] text-slate-400 font-mono-tabular">
            S {formatPrice(7000)} · M {formatPrice(10000)} · L+ {formatPrice(15000)}
          </p>
        </div>
        <span className="font-mono-tabular font-medium text-slate-900 shrink-0">
          {formatPrice(totals.shippingFee)}
        </span>
      </div>

      {voucherDeduction > 0 && activeVoucher && (
        <div className="flex items-center justify-between text-rose-600 font-semibold">
          <span>ບັດສ່ວນຫຼຸດ ({activeVoucher.code})</span>
          <span className="font-mono-tabular">-{formatPrice(voucherDeduction)}</span>
        </div>
      )}

      {storeCreditDeduction > 0 && (
        <div className="flex items-center justify-between text-emerald-700 font-semibold">
          <span>ຫັກຍອດສະສົມ (ເຫຼືອ {formatPrice(remainingCreditAfterOrder)})</span>
          <span className="font-mono-tabular">
            -{formatPrice(storeCreditDeduction)}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between text-base md:text-sm font-bold text-sky-950 pt-2.5 md:pt-1.5 border-t border-sky-200">
        <span>{t.grandTotalLabel}</span>
        <span className="font-mono-tabular text-lg md:text-xl text-[#0284C7]">
          {formatPrice(finalPayableTotal)}
        </span>
      </div>
    </div>
  );

  return (
    <div
      data-fullscreen-dialog="true"
      className={`fixed inset-0 z-40 w-full h-[100dvh] overflow-y-auto overscroll-contain touch-pan-y bg-transparent ${
        isCheckoutView ? 'md:overflow-hidden' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={t.myCartTitle}
    >
      <AmbientGlassBackground variant="customer" />
      <div
        className={`relative z-10 w-full min-h-full flex flex-col glass-surface-scope ${
          isCheckoutView ? 'md:h-full md:min-h-0' : ''
        }`}
      >
        {/* Top #0284C7 Accent Bar (Desktop/iPad & Mobile Cart/Checkout) */}
        {(isCheckoutView || (activeTab === 'cart' && step === 'cart')) && (
          <div
            aria-hidden="true"
            className="w-full h-1 bg-gradient-to-r from-[#38BDF8] via-[#0284C7] to-[#0369A1] shrink-0"
          />
        )}

        {/* Top Header — Frosted Translucent Glass */}
        <header className="w-full shrink-0 bg-white/74 backdrop-blur-2xl border-b border-white/85 shadow-[0_6px_24px_-12px_rgba(7,37,79,0.2)]">
          <div
            className={`w-full flex items-center justify-between gap-2.5 sm:gap-4 ${
              isCheckoutView
                ? 'md:max-w-[1440px] md:mx-auto px-3 sm:px-5 md:px-5 lg:px-6 xl:px-8 py-2.5 sm:py-3 md:py-2.5 lg:py-3'
                : 'max-w-none px-3 sm:px-6 lg:px-8 xl:px-12 py-2.5 sm:py-4'
            }`}
          >
            <div className="min-w-0">
              <h2
                className={`font-display font-extrabold text-[#0A2540] truncate ${
                  isCheckoutView ? 'text-base sm:text-lg md:text-lg lg:text-xl' : 'text-base sm:text-lg md:text-xl'
                }`}
              >
                {getHeaderTitle()}
              </h2>
              {isCheckoutView && (
                <p className="text-[11px] leading-snug text-[#3C5675] mt-0.5 line-clamp-1 md:truncate">
                  {language === 'th'
                    ? 'ตรวจสอบรายการสินค้า เลือกที่ตั้งจัดส่ง ใช้โค้ดส่วนลด/พอยต์ และสรุปยอดชำระในหน้าเดียว'
                    : language === 'en'
                    ? 'Review items, select delivery address, apply vouchers/credits & pay all in one page'
                    : language === 'zh'
                    ? '单页顺畅结算：核对商品、选择收货地址、使用优惠券/积分并完成支付'
                    : 'ກວດສອບລາຍການສິນຄ້າ ເລືອກທີ່ຕັ້ງຈັດສົ່ງ ໃຊ້ສ່ວນຫຼຸດ/ຍອດສະສົມ ແລະ ສະຫຼຸບຍອດຊຳລະໃນໜ້າດຽວ'}
                </p>
              )}
            </div>

            <PageNavBar
              compact
              language={language}
              onBack={handleBackNavigation}
              onGoHome={() => {
                onClose();
                onGoHome?.();
              }}
            />
          </div>
        </header>

        {/* 5-Menu Order Tracking Hub Bar — Hidden on QR Payment screen so only QR & proof remain */}
        {!isPaymentQrView && (
          <div
            className={`w-full shrink-0 px-2.5 pt-2 pb-1 sm:px-4 md:px-6 lg:px-8 xl:px-12 ${
              isCheckoutView ? 'md:hidden' : ''
            }`}
          >
            <div
              data-checkout-block="true"
              className="w-full bg-[#F0F7FF] border border-sky-200 rounded-2xl p-1 sm:p-1.5 shadow-xs"
            >
              <CartHubTabsBar
                activeTab={activeTab}
                onChangeTab={handleTabChange}
                language={language}
                counts={tabCounts}
                orders={orders}
              />
            </div>
          </div>
        )}

        {/* Full-Screen Main Content (Fit-to-Screen on Desktop/iPad Checkout) */}
        <div
          className={
            isCheckoutView
              ? 'w-full md:max-w-[1440px] md:mx-auto px-3 sm:px-5 md:px-4 lg:px-6 xl:px-8 py-3 pb-24 md:py-2.5 lg:py-3 md:pb-3 md:flex-1 md:min-h-0 md:overflow-hidden'
              : 'w-full max-w-none px-3 sm:px-6 lg:px-8 xl:px-12 py-3 sm:py-6 pb-24 md:pb-16'
          }
        >
          {activeTab !== 'cart' && !(activeTab === 'payment' && step === 'payment-qr' && pendingOrder) ? (
            <CartOrderStatusPanels
              activeTab={activeTab}
              orders={orders}
              stores={stores}
              language={language}
              onResumePendingOrder={(orderId) => {
                onResumePendingOrder(orderId);
              }}
              onCancelPendingOrder={onCancelExpiredOrder}
              onConfirmOrderReceived={onConfirmOrderReceived}
              onSubmitOrderReview={onSubmitOrderReview}
              onOpenReceipt={onOpenReceipt}
              onGoToCart={() => {
                onChangeTab('cart');
                setStep('cart');
              }}
            />
          ) : step === 'payment-qr' && pendingOrder ? (
            (() => {
              const pendingSystemFee =
                pendingOrder.systemFee ??
                pendingOrder.items.reduce((sum, i) => sum + i.quantity, 0) *
                  SYSTEM_FEE_PER_ITEM;
              const isPaid = pendingOrder.paymentStatus === 'ຈ່າຍແລ້ວ';
              const isRejected =
                !isPaid && pendingOrder.paymentApprovalState === 'rejected';
              const isExpired = !isPaid && !isRejected && qrSecondsLeft <= 0;
              const mins = String(Math.floor(qrSecondsLeft / 60)).padStart(2, '0');
              const secs = String(qrSecondsLeft % 60).padStart(2, '0');
              const isUrgent = qrSecondsLeft > 0 && qrSecondsLeft <= 60;

              const handleSlipFileChange = async (
                e: React.ChangeEvent<HTMLInputElement>
              ) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const dataUrl = await compressImageFileToDataUrl(file, 900, 0.85);
                  setSlipImageUrl(dataUrl);
                  setSlipError(null);
                } catch (err) {
                  setSlipError(
                    err instanceof Error ? err.message : t.slipRequiredError
                  );
                }
              };

              const handleSubmitProof = (e: React.FormEvent) => {
                e.preventDefault();
                if (!slipImageUrl) {
                  setSlipError(t.slipRequiredError);
                  return;
                }
                setSlipError(null);
                onSubmitPaymentProof(pendingOrder.orderId, {
                  slipUrl: slipImageUrl,
                  slipNote: slipNote.trim(),
                });
                setStep('checkout');
              };

              const paidHeadline =
                language === 'th'
                  ? 'อนุมัติแล้ว · ได้รับยอดเงินเรียบร้อย!'
                  : language === 'en'
                  ? 'Approved · Payment Received!'
                  : language === 'zh'
                  ? '已批准 · 收款成功！'
                  : 'ອະນຸມັດແລ້ວ · ໄດ້ຮັບຍອດເງິນຮຽບຮ້ອຍ!';

              const paidSubtext =
                language === 'th'
                  ? 'แอดมินอนุมัติยอดโอนเรียบร้อยแล้ว กำลังเปิดบิลใบเสร็จ...'
                  : language === 'en'
                  ? 'Admin approved your transfer. Opening your official receipt...'
                  : language === 'zh'
                  ? '管理员已批准收款，正在打开正式电子账单...'
                  : 'ແອັດມິນອະນຸມັດຍອດໂອນຮຽບຮ້ອຍແລ້ວ ກຳລັງເປີດບິນໃບເສັດ...';

              const openBillBtnLabel =
                language === 'th'
                  ? 'เปิดดูบิลใบเสร็จทันที'
                  : language === 'en'
                  ? 'Open Official Receipt'
                  : language === 'zh'
                  ? '立即查看电子账单'
                  : 'ເປີດເບິ່ງບິນໃບເສັດທັນທີ';

              return (
                <div className="max-w-2xl md:max-w-[1360px] md:w-full mx-auto space-y-4">
                  {/* Paid Success Banner — Appears Immediately When Admin Approves */}
                  {isPaid ? (
                    <div className="rounded-3xl p-6 border-2 border-emerald-300 bg-emerald-50/80 text-center space-y-4">
                      <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white mx-auto flex items-center justify-center shadow-sm">
                        <CheckCircle2 className="w-9 h-9" />
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-lg font-bold text-emerald-950">
                          {paidHeadline}
                        </p>
                        <p className="font-mono-tabular text-sm font-bold text-emerald-800">
                          #{pendingOrder.orderId} · {formatPrice(pendingOrder.total)}
                        </p>
                        <p className="text-xs text-emerald-700">{paidSubtext}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onPaymentCompletedRedirect(pendingOrder.orderId)
                        }
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                      >
                        <Receipt className="w-4 h-4 shrink-0" />
                        <span>{openBillBtnLabel}</span>
                      </button>
                    </div>
                  ) : isExpired ? (
                    /* Expired after 5 minutes — QR Code removed, must pay again */
                    <div className="rounded-3xl p-6 border-2 border-rose-200 bg-rose-50/60 text-center space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 mx-auto flex items-center justify-center">
                        <AlertTriangle className="w-7 h-7" />
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-base font-bold text-rose-950">
                          {t.qrExpiredTitle}
                        </h3>
                        <p className="text-xs text-rose-800 leading-relaxed max-w-sm mx-auto">
                          {t.qrExpiredDesc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onCancelExpiredOrder(pendingOrder.orderId);
                          setStep('checkout');
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>{t.retryPaymentBtn}</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Prominent Admin Rejection Notice: Payment Not Received Yet */}
                      {isRejected ? (
                        <div
                          role="alert"
                          className="rounded-2xl p-4 border-2 border-rose-400 bg-rose-50 space-y-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                              <XCircle className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-extrabold text-rose-950">
                                {language === 'th'
                                  ? 'ยังไม่ได้รับยอดเงิน'
                                  : language === 'en'
                                  ? 'Payment Not Received Yet'
                                  : language === 'zh'
                                  ? '尚未收到款项'
                                  : 'ຍັງບໍ່ໄດ້ຮັບຍອດເງິນ'}
                              </p>
                              <p className="text-xs text-rose-800 leading-relaxed">
                                {language === 'th'
                                  ? `แอดมินตรวจสอบแล้วพบว่ายังไม่ได้รับยอดโอนสำหรับบิล #${pendingOrder.orderId} (${formatPrice(pendingOrder.total)}) กรุณาโอนเงินผ่าน QR ด้านล่าง หรือแนบสลิปโอนเงินเพื่อยืนยันอีกครั้ง`
                                  : language === 'en'
                                  ? `Admin checked and has not received payment for #${pendingOrder.orderId} (${formatPrice(pendingOrder.total)}) yet. Please transfer via the QR below or attach your payment slip.`
                                  : language === 'zh'
                                  ? `管理员核对后暂未收到订单 #${pendingOrder.orderId}（${formatPrice(pendingOrder.total)}）的转账，请扫码支付或上传转账凭证重新提交。`
                                  : `ແອັດມິນກວດສອບແລ້ວພົບວ່າຍັງບໍ່ໄດ້ຮັບຍອດໂອນສຳລັບບິນ #${pendingOrder.orderId} (${formatPrice(pendingOrder.total)}) ກະລຸນາໂອນເງິນຜ່ານ QR ດ້ານລຸ່ມ ຫຼື ແນບສະລິບໂອນເງິນເພື່ອຢືນຢັນອີກຄັ້ງ`}
                              </p>
                              {pendingOrder.paymentRejectedAt && (
                                <p className="text-[11px] font-mono-tabular text-rose-700">
                                  {pendingOrder.paymentRejectedAt}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setPaymentTab('proof')}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors"
                            >
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.attachProofTabLabel}</span>
                            </button>
                            {onReRequestPaymentApproval && (
                              <button
                                type="button"
                                onClick={() =>
                                  onReRequestPaymentApproval(pendingOrder.orderId)
                                }
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-800 bg-white hover:bg-rose-100 border border-rose-300 rounded-xl transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {language === 'th'
                                    ? 'แจ้งแอดมินตรวจสอบอีกครั้ง'
                                    : language === 'en'
                                    ? 'Notify Admin Again'
                                    : language === 'zh'
                                    ? '重新通知管理员核对'
                                    : 'ແຈ້ງແອັດມິນກວດສອບອີກຄັ້ງ'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* 5-Minute Single-Use Countdown Banner */
                        <div
                          className={`md:hidden px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-xs ${
                            isUrgent
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
                            <Clock className="w-4 h-4 shrink-0" />
                            <span className="break-words">{t.oneTimeScanBadge}</span>
                          </span>
                          <span
                            className={`font-mono-tabular text-sm font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                              isUrgent
                                ? 'bg-rose-600 text-white animate-pulse'
                                : 'bg-amber-500 text-white'
                            }`}
                          >
                            {mins}:{secs}
                          </span>
                        </div>
                      )}

                      <div className="md:hidden space-y-4">
                      {/* 2-Tab Bar: QR Code | Attach Payment Proof (Mobile only) */}
                      <div
                        data-checkout-block="true"
                        className="grid grid-cols-2 gap-1.5 p-1 bg-[#F0F7FF] border border-sky-200 rounded-xl md:hidden"
                        role="tablist"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={paymentTab === 'qr'}
                          onClick={() => setPaymentTab('qr')}
                          className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            paymentTab === 'qr'
                              ? 'bg-[#0284C7] text-white shadow-xs'
                              : 'text-[#0A2540] hover:bg-white/70'
                          }`}
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.qrTabLabel}</span>
                        </button>

                        <button
                          type="button"
                          role="tab"
                          aria-selected={paymentTab === 'proof'}
                          onClick={() => setPaymentTab('proof')}
                          className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            paymentTab === 'proof'
                              ? 'bg-[#0284C7] text-white shadow-xs'
                              : 'text-[#0A2540] hover:bg-white/70'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.attachProofTabLabel}</span>
                          {slipImageUrl && (
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                          )}
                        </button>
                      </div>

                      <div className="md:grid md:grid-cols-2 md:gap-5 lg:gap-6 md:items-start space-y-4 md:space-y-0">
                        <div
                          data-checkout-block="true"
                          className={`rounded-2xl p-4 sm:p-5 border border-sky-200 bg-[#F0F7FF] text-center space-y-3.5 ${
                            paymentTab === 'qr' ? 'block' : 'hidden md:block'
                          }`}
                        >
                          {/* Store's Official Linked Bank Header */}
                          <div className="flex flex-col items-center gap-1.5">
                            <BankLogo
                              bankId={adminReceivingBank.bankId}
                              className="w-12 h-12 shadow-xs"
                            />
                            <p className="text-sm font-bold text-slate-900">
                              {adminReceivingBank.bankFullName}
                            </p>
                            <p className="font-mono-tabular text-xs font-semibold text-sky-700">
                              #{pendingOrder.orderId} · {t.qrTimeRemainingLabel}: {mins}:{secs}
                            </p>
                          </div>

                          {/* Universal Admin-Bound Official LAO QR Code Image */}
                          <div className="mx-auto w-56 h-56 bg-white p-3 rounded-2xl border-2 border-sky-200 shadow-sm flex items-center justify-center">
                            {adminReceivingBank.qrImageUrl?.trim() ? (
                              <img
                                src={adminReceivingBank.qrImageUrl.trim()}
                                alt="Official Store Payment QR Code"
                                className="w-full h-full object-contain rounded-lg"
                              />
                            ) : (
                              <QrCode className="w-16 h-16 text-sky-400" />
                            )}
                          </div>

                          {/* Download QR Code with Amount & Order Details */}
                          <button
                            type="button"
                            onClick={() => {
                              downloadQrPaymentCardPng({
                                order: pendingOrder,
                                bankFullName: adminReceivingBank.bankFullName,
                                bankShortName: adminReceivingBank.bankShortName,
                                accountName: adminReceivingBank.accountName,
                                accountNumber: adminReceivingBank.accountNumber,
                                qrImageUrl: adminReceivingBank.qrImageUrl,
                                formattedTotal: formatPrice(pendingOrder.total),
                                formattedSubtotal: formatPrice(pendingOrder.subtotal),
                                formattedSystemFee: formatPrice(pendingSystemFee),
                                formattedShippingFee: formatPrice(pendingOrder.shippingFee),
                              }).catch(() => {});
                            }}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-sky-800 bg-white hover:bg-sky-50 border border-sky-300 shadow-xs transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {language === 'th'
                                ? 'ดาวน์โหลด QR Code (พร้อมยอดเงินและรายละเอียด)'
                                : language === 'en'
                                ? 'Download QR Code (with Amount & Details)'
                                : language === 'zh'
                                ? '下载收款二维码（含金额与订单详情）'
                                : 'ດາວໂຫຼດ QR Code (ພ້ອມຍອດເງິນ ແລະ ລາຍລະອຽດ)'}
                            </span>
                          </button>

                          {/* Exact Amount & Admin Linked Receiving Account Details */}
                          <div className="space-y-2.5 bg-white rounded-2xl p-4 border border-sky-100 text-left">
                            <div className="text-center pb-2.5 border-b border-sky-100">
                              <p className="text-xs font-semibold text-slate-500">
                                {t.grandTotalLabel}
                              </p>
                              <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-sky-700 mt-0.5">
                                {formatPrice(pendingOrder.total)}
                              </p>
                            </div>

                            {/* Linked Admin Bank Account Card (Strictly Admin-Bound Only — Zero Sample Fallbacks) */}
                            {adminReceivingBank.isConfigured ? (
                              <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100 text-xs text-slate-700 space-y-1 text-center">
                                <p className="font-bold text-sky-950">
                                  {adminReceivingBank.bankShortName}
                                </p>
                                <p className="break-words">
                                  {t.bankAccountNameLabel.split('(')[0].trim()}:{' '}
                                  <strong className="text-slate-950">
                                    {adminReceivingBank.accountName}
                                  </strong>
                                </p>
                                <p className="font-mono-tabular">
                                  {t.bankAccountNumberLabel.split('(')[0].trim()}:{' '}
                                  <strong className="text-slate-950 text-sm">
                                    {adminReceivingBank.accountNumber}
                                  </strong>
                                </p>
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 text-center space-y-1">
                                <p className="font-bold">
                                  {language === 'th'
                                    ? 'แอดมินยังไม่ได้ผูกบัญชีธนาคารรับยอด'
                                    : language === 'en'
                                    ? 'Admin Receiving Bank Account Not Bound Yet'
                                    : language === 'zh'
                                    ? '管理员尚未绑定收款银行账户'
                                    : 'ແອັດມິນຍັງບໍ່ໄດ້ຜູກບັນຊີທະນາຄານຮັບຍອດ'}
                                </p>
                                <p className="text-[11px] text-amber-800">
                                  {language === 'th'
                                    ? 'กรุณาให้แอดมินผูกชื่อบัญชีและเลขบัญชีจริงในเมนู รายรับ-รายจ่าย & อนุมัติยอด หลังบ้านก่อน'
                                    : language === 'en'
                                    ? 'Admin needs to bind the real receiving account name & number in Admin Mode first.'
                                    : language === 'zh'
                                    ? '请先在管理员后台的“收支与审批”页面绑定真实收款账户。'
                                    : 'ກະລຸນາໃຫ້ແອັດມິນຜູກຊື່ບັນຊີ ແລະ ເລກບັນຊີຈິງໃນເມນູ ລາຍຮັບ-ລາຍຈ່າຍ ຫຼັງບ້ານກ່ອນ'}
                                </p>
                              </div>
                            )}

                            <div className="space-y-1 text-xs text-slate-600 pt-1">
                              <div className="flex justify-between gap-2">
                                <span>{t.subtotalLabel}</span>
                                <span className="font-mono-tabular font-semibold text-slate-900">
                                  {formatPrice(pendingOrder.subtotal)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span>{t.systemFeeLabel}</span>
                                <span className="font-mono-tabular font-semibold text-slate-900">
                                  {formatPrice(pendingSystemFee)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span>{t.shippingFeeLabel}</span>
                                <span className="font-mono-tabular font-semibold text-slate-900">
                                  {formatPrice(pendingOrder.shippingFee)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Actions: Switch to Proof Tab & Awaiting Admin Verification */}
                          <div className="space-y-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setPaymentTab('proof')}
                              className="ms-customer-cta w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors cursor-pointer"
                            >
                              <Upload className="w-4 h-4 shrink-0" />
                              <span>{t.attachProofTabLabel}</span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </button>

                            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
                              <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-sky-900">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                                <span>
                                  {language === 'th'
                                    ? 'แจ้งเตือนแอดมินแล้ว — รอแอดมินกดอนุมัติยอดเงินเข้า'
                                    : language === 'lo'
                                    ? 'ແຈ້ງເຕືອນແອັດມິນແລ້ວ — ລໍຖ້າແອັດມິນກົດອະນຸມັດຍອດເງິນເຂົ້າ'
                                    : language === 'zh'
                                    ? '已通知管理员 — 等待管理员确认收款并开具账单'
                                    : 'Admin notified — awaiting payment confirmation'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* Tab 2: Attach Payment Proof / Transfer Slip */
                        <form
                          data-checkout-block="true"
                          onSubmit={handleSubmitProof}
                          className="rounded-2xl p-4 sm:p-5 border border-sky-200 bg-[#F0F7FF] space-y-3.5"
                        >
                          <div className="flex items-center justify-between gap-3 pb-3 border-b border-sky-100">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <BankLogo
                                bankId={adminReceivingBank.bankId}
                                className="w-10 h-10"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {adminReceivingBank.isConfigured
                                    ? `${adminReceivingBank.bankShortName} · ${adminReceivingBank.accountName}`
                                    : adminReceivingBank.bankShortName}
                                </p>
                                <p className="text-[11px] font-mono-tabular text-slate-500">
                                  #{pendingOrder.orderId}
                                  {adminReceivingBank.isConfigured
                                    ? ` · ${adminReceivingBank.accountNumber}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-[10px] text-slate-500">
                                {t.grandTotalLabel}
                              </p>
                              <p className="font-mono-tabular text-base font-bold text-sky-700">
                                {formatPrice(pendingOrder.total)}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-slate-900">
                              {t.uploadSlipTitle} *
                            </label>

                            <input
                              ref={slipFileInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleSlipFileChange}
                              className="hidden"
                            />

                            {slipImageUrl ? (
                              <div className="relative rounded-2xl border-2 border-emerald-400 bg-slate-50 p-2.5">
                                <img
                                  src={slipImageUrl}
                                  alt={t.attachedProofLabel}
                                  className="w-full max-h-60 object-contain rounded-xl bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSlipImageUrl('');
                                    if (slipFileInputRef.current) {
                                      slipFileInputRef.current.value = '';
                                    }
                                  }}
                                  aria-label="Remove slip"
                                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => slipFileInputRef.current?.click()}
                                className="w-full py-8 px-4 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 hover:bg-sky-50 hover:border-sky-500 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                              >
                                <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                                  <FileImage className="w-5 h-5" />
                                </div>
                                <p className="text-xs font-bold text-sky-950">
                                  {t.uploadSlipTitle}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {t.uploadSlipHint}
                                </p>
                              </button>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {t.slipNoteLabel}
                            </label>
                            <input
                              type="text"
                              value={slipNote}
                              onChange={(e) => setSlipNote(e.target.value)}
                              placeholder="Ref / 123456789"
                              className="w-full px-3.5 py-2 text-xs sm:text-sm border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                            />
                          </div>

                          {slipError && (
                            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                              {slipError}
                            </p>
                          )}

                          <button
                            type="submit"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{t.submitSlipBtn}</span>
                          </button>
                        </form>
                      </div>

                      {/* Bottom Navigation Controls: Back & Cancel Payment */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={handleBackNavigation}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
                        >
                          <RotateCcw className="w-4 h-4 shrink-0" />
                          <span>
                            {language === 'th'
                              ? 'ย้อนกลับ'
                              : language === 'en'
                              ? 'Back'
                              : language === 'zh'
                              ? '返回'
                              : 'ຍ້ອນກັບ'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCancelExpiredOrder(pendingOrder.orderId);
                            onChangeTab('cart');
                            setStep('checkout');
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors"
                        >
                          <X className="w-4 h-4 shrink-0" />
                          <span>{t.cancelPaymentBtn}</span>
                        </button>
                      </div>
                      </div>

                      {/* iPad / Desktop: Stitch-style 2-card layout (Mobile unchanged above) */}
                      <div className="hidden md:grid md:grid-cols-2 gap-6 lg:gap-8 xl:gap-10 items-stretch md:px-2 lg:px-6 xl:px-10 md:py-3">
                        {/* Left card: bank header + QR + account */}
                        <div
                          data-checkout-block="true"
                          className="rounded-[28px] border border-sky-200 bg-white/95 shadow-[0_18px_50px_-24px_rgba(2,132,199,0.35)] p-6 lg:p-8 xl:p-10 flex flex-col min-h-[640px]"
                        >
                          <div className="flex items-center justify-between gap-3 pb-4 border-b border-sky-100">
                            <div className="flex items-center gap-3 min-w-0">
                              <BankLogo
                                bankId={adminReceivingBank.bankId}
                                className="w-14 h-14 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm lg:text-base font-bold text-slate-900 leading-snug">
                                  {adminReceivingBank.bankFullName}
                                </p>
                                <p className="text-xs text-slate-500 leading-snug">
                                  {adminReceivingBank.bankShortName} · {t.oneTimeScanBadge}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`font-mono-tabular text-xs font-bold px-3 py-1.5 rounded-full shrink-0 ${
                                isUrgent ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                              }`}
                            >
                              {mins}:{secs}
                            </span>
                          </div>

                          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-6">
                            <div className="w-72 h-72 lg:w-[26rem] lg:h-[26rem] xl:w-[30rem] xl:h-[30rem] bg-white p-5 rounded-[28px] border-2 border-sky-200 shadow-sm flex items-center justify-center">
                              {adminReceivingBank.qrImageUrl?.trim() ? (
                                <img
                                  src={adminReceivingBank.qrImageUrl.trim()}
                                  alt="Official Store Payment QR Code"
                                  className="w-full h-full object-contain rounded-lg"
                                />
                              ) : (
                                <QrCode className="w-20 h-20 text-sky-400" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 text-center">
                              {language === 'th'
                                ? `สแกนด้วยแอป ${adminReceivingBank.bankShortName} หรือแอปธนาคารที่รองรับ`
                                : language === 'en'
                                ? `Scan with ${adminReceivingBank.bankShortName} or any supported banking app`
                                : language === 'zh'
                                ? `使用 ${adminReceivingBank.bankShortName} 或支持的银行应用扫码`
                                : `ສະແກນດ້ວຍແອັບ ${adminReceivingBank.bankShortName} ຫຼື ແອັບທະນາຄານທີ່ຮອງຮັບ`}
                            </p>
                          </div>

                          <div className="flex flex-col gap-3 p-5 rounded-2xl bg-sky-50/80 border border-sky-100">
                            <div className="min-w-0 text-left">
                              {adminReceivingBank.isConfigured ? (
                                <>
                                  <p className="text-[11px] text-slate-500">
                                    {t.bankAccountNameLabel.split('(')[0].trim()}:{' '}
                                    <strong className="text-slate-900">
                                      {adminReceivingBank.accountName}
                                    </strong>
                                  </p>
                                  <p className="font-mono-tabular text-2xl lg:text-3xl font-bold text-slate-950 tracking-wide">
                                    {adminReceivingBank.accountNumber}
                                  </p>
                                </>
                              ) : (
                                <p className="text-xs font-semibold text-amber-800">
                                  {language === 'th'
                                    ? 'แอดมินยังไม่ได้ผูกบัญชีธนาคารรับยอด'
                                    : language === 'en'
                                    ? 'Admin receiving bank not bound yet'
                                    : language === 'zh'
                                    ? '管理员尚未绑定收款银行账户'
                                    : 'ແອັດມິນຍັງບໍ່ໄດ້ຜູກບັນຊີທະນາຄານຮັບຍອດ'}
                                </p>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  downloadQrPaymentCardPng({
                                    order: pendingOrder,
                                    bankFullName: adminReceivingBank.bankFullName,
                                    bankShortName: adminReceivingBank.bankShortName,
                                    accountName: adminReceivingBank.accountName,
                                    accountNumber: adminReceivingBank.accountNumber,
                                    qrImageUrl: adminReceivingBank.qrImageUrl,
                                    formattedTotal: formatPrice(pendingOrder.total),
                                    formattedSubtotal: formatPrice(pendingOrder.subtotal),
                                    formattedSystemFee: formatPrice(pendingSystemFee),
                                    formattedShippingFee: formatPrice(pendingOrder.shippingFee),
                                  }).catch(() => {});
                                }}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-sky-800 bg-white hover:bg-sky-50 border border-sky-300 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {language === 'th'
                                    ? 'ดาวน์โหลด QR'
                                    : language === 'en'
                                    ? 'Download QR'
                                    : language === 'zh'
                                    ? '下载二维码'
                                    : 'ດາວໂຫຼດ QR'}
                                </span>
                              </button>
                              {adminReceivingBank.isConfigured && (
                                <button
                                  type="button"
                                  onClick={handleCopyBankAccount}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-sky-800 bg-white hover:bg-sky-50 border border-sky-300 transition-colors cursor-pointer"
                                >
                                  {copiedBankAccount ? (
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>
                                    {language === 'th'
                                      ? 'คัดลอกเลขบัญชี'
                                      : language === 'en'
                                      ? 'Copy account'
                                      : language === 'zh'
                                      ? '复制账号'
                                      : 'ຄັດລອກເລກບັນຊີ'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right card: total + fees + slip upload */}
                        <form
                          data-checkout-block="true"
                          onSubmit={handleSubmitProof}
                          className="rounded-[28px] border border-sky-200 bg-white/95 shadow-[0_18px_50px_-24px_rgba(2,132,199,0.35)] p-6 lg:p-8 xl:p-10 flex flex-col gap-5 min-h-[640px]"
                        >
                          <div className="rounded-2xl bg-sky-50 border border-sky-100 text-center py-7 px-4">
                            <p className="text-xs font-semibold text-slate-500">
                              {t.grandTotalLabel}
                            </p>
                            <p className="font-mono-tabular text-5xl lg:text-6xl font-bold text-sky-700 mt-1">
                              {formatPrice(pendingOrder.total)}
                            </p>
                            <p className="font-mono-tabular text-[11px] font-semibold text-sky-800 mt-1">
                              ORDER #{pendingOrder.orderId}
                            </p>
                          </div>

                          <div className="space-y-2.5 text-sm lg:text-base text-slate-600">
                            <div className="flex justify-between gap-2">
                              <span>{t.subtotalLabel}</span>
                              <span className="font-mono-tabular font-semibold text-slate-900">
                                {formatPrice(pendingOrder.subtotal)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span>{t.systemFeeLabel}</span>
                              <span className="font-mono-tabular font-semibold text-slate-900">
                                {formatPrice(pendingSystemFee)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span>{t.shippingFeeLabel}</span>
                              <span className="font-mono-tabular font-semibold text-slate-900">
                                {formatPrice(pendingOrder.shippingFee)}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <p className="text-xs font-bold text-slate-900">
                              {t.uploadSlipTitle} *
                            </p>
                            <input
                              ref={slipGalleryInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleSlipFileChange}
                              className="hidden"
                            />
                            <input
                              ref={slipCameraInputRef}
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={handleSlipFileChange}
                              className="hidden"
                            />
                            {slipImageUrl ? (
                              <div className="relative rounded-2xl border-2 border-emerald-400 bg-slate-50 p-2.5">
                                <img
                                  src={slipImageUrl}
                                  alt={t.attachedProofLabel}
                                  className="w-full max-h-44 object-contain rounded-xl bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => setSlipImageUrl('')}
                                  aria-label="Remove slip"
                                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-3">
                                <button
                                  type="button"
                                  onClick={() => slipGalleryInputRef.current?.click()}
                                  className="flex items-center gap-2.5 p-3 rounded-2xl border border-sky-200 bg-sky-50/70 hover:bg-sky-50 text-left transition-colors cursor-pointer"
                                >
                                  <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                                    <FileImage className="w-4 h-4" />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-xs font-bold text-slate-900">
                                      {language === 'th'
                                        ? 'เลือกรูปภาพ'
                                        : language === 'en'
                                        ? 'Choose image'
                                        : language === 'zh'
                                        ? '选择图片'
                                        : 'ເລືອກຮູບພາບ'}
                                    </span>
                                    <span className="block text-[10px] text-slate-500 truncate">
                                      {t.uploadSlipHint}
                                    </span>
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => slipCameraInputRef.current?.click()}
                                  className="flex items-center gap-2.5 p-3 rounded-2xl border border-sky-200 bg-sky-50/70 hover:bg-sky-50 text-left transition-colors cursor-pointer"
                                >
                                  <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                                    <Upload className="w-4 h-4" />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block text-xs font-bold text-slate-900">
                                      {language === 'th'
                                        ? 'ถ่ายรูปสลิป'
                                        : language === 'en'
                                        ? 'Take photo'
                                        : language === 'zh'
                                        ? '拍摄凭证'
                                        : 'ຖ່າຍຮູບສະລິບ'}
                                    </span>
                                    <span className="block text-[10px] text-slate-500 truncate">
                                      {language === 'th'
                                        ? 'เปิดกล้องถ่ายทันที'
                                        : language === 'en'
                                        ? 'Open camera'
                                        : language === 'zh'
                                        ? '打开相机'
                                        : 'ເປີດກ້ອງຖ່າຍທັນທີ'}
                                    </span>
                                  </span>
                                </button>
                              </div>
                            )}
                            <input
                              type="text"
                              value={slipNote}
                              onChange={(e) => setSlipNote(e.target.value)}
                              placeholder="Ref / 123456789"
                              className="w-full px-3.5 py-2 text-sm border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                            />
                            {slipError && (
                              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                                {slipError}
                              </p>
                            )}
                          </div>

                          <div className="mt-auto space-y-2.5">
                            <button
                              type="submit"
                              className="ms-customer-cta w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-full transition-colors cursor-pointer"
                            >
                              <Upload className="w-4 h-4 shrink-0" />
                              <span>{t.submitSlipBtn}</span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </button>
                            <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-sky-50 border border-sky-100 text-[11px] font-semibold text-sky-900">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />
                              <span>
                                {language === 'th'
                                  ? 'แจ้งเตือนแอดมินแล้ว — รอแอดมินกดอนุมัติยอดเงินเข้า'
                                  : language === 'lo'
                                  ? 'ແຈ້ງເຕືອນແອັດມິນແລ້ວ — ລໍຖ້າແອັດມິນກົດອະນຸມັດຍອດເງິນເຂົ້າ'
                                  : language === 'zh'
                                  ? '已通知管理员 — 等待管理员确认收款'
                                  : 'Admin notified — awaiting payment confirmation'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onCancelExpiredOrder(pendingOrder.orderId);
                                onChangeTab('cart');
                                setStep('checkout');
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-full transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4 shrink-0" />
                              <span>{t.cancelPaymentBtn}</span>
                            </button>
                          </div>
                        </form>
                      </div>
                    </>
                  )}
                </div>
              );
            })()
          ) : cart.length === 0 ? (
            <div
              data-checkout-block="true"
              className="max-w-lg mx-auto rounded-2xl bg-[#F0F7FF] border border-sky-200 flex flex-col items-center justify-center text-center py-12 px-5 my-4 shadow-xs"
            >
              <div className="w-14 h-14 rounded-2xl bg-white/90 border border-sky-200 flex items-center justify-center mb-3.5">
                <ShoppingBag className="w-7 h-7 ms-status-icon" />
              </div>
              <p className="text-base font-bold text-slate-900">
                {t.emptyCartTitle}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 mb-5">
                {t.emptyCartSubtitle}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="ms-customer-cta px-6 py-2.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors cursor-pointer"
              >
                {t.browseProductsBtn}
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="max-w-4xl mx-auto space-y-3 sm:space-y-4 pb-24 md:pb-4">
              {/* Separated Cart Items Review Page */}
              <section
                data-checkout-block="true"
                className="bg-[#F0F7FF] border border-sky-200 rounded-2xl p-3 sm:p-5 shadow-xs space-y-2.5 sm:space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-sky-200/80">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="inline-flex items-center gap-2 text-sm font-bold text-[#0A2540] cursor-pointer"
                  >
                    <span
                      className={`w-4.5 h-4.5 rounded border flex items-center justify-center transition-colors ${
                        allSelected
                          ? 'bg-[#0284C7] border-[#0284C7] text-white'
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span>{t.selectAllItems}</span>
                  </button>
                  <span className="text-xs font-bold text-[#0284C7] bg-white/90 border border-sky-200 px-3 py-1 rounded-full font-mono-tabular">
                    {t.selectedItemsLabel}: {selectedItems.length}/{cart.length} ({totals.totalUnits} {t.itemsUnit})
                  </span>
                </div>

                <div className="flex flex-col space-y-2.5">
                  {cart.map((item) => {
                    const key = getCartItemKey(item);
                    const isChecked = selectedKeys.includes(key);
                    const unitPrice =
                      item.product.price +
                      (item.selectedSize?.priceDelta || 0) +
                      (item.customOptionsPriceDelta || 0);
                    const sizeId = item.selectedSize?.id;
                    const sizeTier = getShippingSizeTier(item.selectedSize);
                    const sizeShippingUnit = getProductUnitShippingFee(
                      item.product,
                      item.selectedSize
                    );

                    return (
                      <div
                        key={`cart-page-${key}`}
                        className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border transition-colors ${
                          isChecked
                            ? 'bg-white border-[#0284C7]/70 shadow-2xs'
                            : 'bg-white/75 border-sky-100 hover:border-sky-300'
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleSelectItem(key)}
                            aria-pressed={isChecked}
                            aria-label={getLocalizedProductName(item.product, language)}
                            className={`mt-1 sm:mt-0 w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                : 'bg-white border-slate-300 text-transparent hover:border-[#0284C7]'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </button>

                          <div
                            onClick={() => toggleSelectItem(key)}
                            className="w-14 h-14 sm:w-18 sm:h-18 rounded-xl bg-[#F0F7FF] border border-sky-100 p-1 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {item.product.image?.trim() ? (
                              <img
                                src={item.product.image.trim()}
                                alt={getLocalizedProductName(item.product, language)}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            ) : null}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <button
                              type="button"
                              onClick={() => toggleSelectItem(key)}
                              className="text-left block w-full cursor-pointer"
                            >
                              <h3 className="text-xs sm:text-sm font-bold text-[#0A2540] leading-snug break-words">
                                {getLocalizedProductName(item.product, language)}
                              </h3>
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F7FF] border border-sky-100">
                                <span
                                  className="w-2 h-2 rounded-full border border-slate-300 shrink-0"
                                  style={{ backgroundColor: item.variant.colorHex }}
                                />
                                <span>{getLocalizedColorLabel(item.variant, language)}</span>
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[#F0F7FF] border border-sky-200 text-[#0A2540] font-semibold">
                                {t.sizeLabel}: {item.selectedSize?.label || 'M'}
                              </span>
                              {item.selectedBrand && (
                                <span className="px-2 py-0.5 rounded-md bg-[#F0F7FF] border border-sky-200 text-[#0369A1] font-semibold">
                                  {item.selectedBrand}
                                </span>
                              )}
                              <span className="text-[10.5px] text-slate-500 font-mono-tabular">
                                ({sizeTier} {formatPrice(sizeShippingUnit)})
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Inline Edit Variant */}
                        {editingCartKey === key && onUpdateCartItemVariant && (
                          <div className="mt-3 p-3 rounded-xl bg-[#F0F7FF] border border-sky-200 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] font-bold text-[#0A2540]">
                                ແກ້ໄຂສີ / ຂະໜາດ / ແບຣນກ່ອນຊຳລະເງິນ
                              </p>
                              <button
                                type="button"
                                onClick={() => setEditingCartKey(null)}
                                className="text-[11px] font-bold text-[#0284C7] hover:underline cursor-pointer"
                              >
                                ສຳເລັດ
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {item.product.variants.map((v) => {
                                const isActive = v.id === item.variant.id;
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => {
                                      onUpdateCartItemVariant(key, { variant: v });
                                      const nextKey = getCartItemKey({ ...item, variant: v });
                                      setEditingCartKey(nextKey);
                                      setSelectedKeys((prev) =>
                                        prev.map((k) => (k === key ? nextKey : k))
                                      );
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      isActive
                                        ? 'border-[#0284C7] bg-white text-[#0284C7]'
                                        : 'border-sky-200 bg-white/70 text-slate-700'
                                    }`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-slate-300"
                                      style={{ backgroundColor: v.colorHex }}
                                    />
                                    <span>{getLocalizedColorLabel(v, language)}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(item.product.sizes?.length
                                ? item.product.sizes
                                : getDefaultSizesForCategory(item.product.category)
                              ).map((sz) => {
                                const isActive = sz.id === item.selectedSize?.id;
                                return (
                                  <button
                                    key={sz.id}
                                    type="button"
                                    onClick={() => {
                                      onUpdateCartItemVariant(key, { selectedSize: sz });
                                      const nextKey = getCartItemKey({ ...item, selectedSize: sz });
                                      setEditingCartKey(nextKey);
                                      setSelectedKeys((prev) =>
                                        prev.map((k) => (k === key ? nextKey : k))
                                      );
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      isActive
                                        ? 'border-[#0284C7] bg-white text-[#0284C7]'
                                        : 'border-sky-200 bg-white/70 text-slate-700'
                                    }`}
                                  >
                                    {sz.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="mt-2 pt-2 border-t border-sky-100 flex items-center justify-between gap-1.5 flex-nowrap sm:flex-wrap">
                          <div className="flex items-center gap-1.5 flex-nowrap">
                            <div className="inline-flex items-center border border-sky-200 rounded-lg bg-white h-7">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(
                                    item.product.id,
                                    item.variant.id,
                                    sizeId,
                                    -1,
                                    item.selectedBrand
                                  )
                                }
                                className="px-2 h-full text-slate-700 hover:bg-[#F0F7FF] rounded-l-lg flex items-center justify-center cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-bold font-mono-tabular text-[#0A2540]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(
                                    item.product.id,
                                    item.variant.id,
                                    sizeId,
                                    1,
                                    item.selectedBrand
                                  )
                                }
                                className="px-2 h-full text-slate-700 hover:bg-[#F0F7FF] rounded-r-lg flex items-center justify-center cursor-pointer"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {onUpdateCartItemVariant && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCartKey((prev) => (prev === key ? null : key))
                                }
                                title="ແກ້ໄຂຕົວເລືອກ"
                                aria-label="ແກ້ໄຂຕົວເລືອກ"
                                className="inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 h-7 text-[11px] font-semibold text-slate-900 bg-[#F0F7FF] hover:bg-[#E0F2FE] border border-sky-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Pencil className="w-3 h-3 ms-status-icon shrink-0" />
                                <span className="hidden sm:inline">ແກ້ໄຂຕົວເລືອກ</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onRemoveItem(
                                  item.product.id,
                                  item.variant.id,
                                  sizeId,
                                  item.selectedBrand
                                )
                              }
                         aria-label={t.deleteItemBtn}
                              className="inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 h-7 text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span className="hidden sm:inline">{t.deleteItemBtn}</span>
                            </button>
                          </div>

                          <div className="text-right ml-auto">
                            <p className="font-mono-tabular text-sm font-bold text-[#0284C7] whitespace-nowrap">
                              {formatPrice(unitPrice * item.quantity)}
                            </p>
                            <p className="text-[10.5px] text-slate-500 font-mono-tabular whitespace-nowrap">
                              {formatPrice(unitPrice)} × {item.quantity}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Separated Cart Footer CTA -> Sticky on Mobile for effortless access, static on Desktop/iPad */}
              <div
                data-checkout-block="true"
                className="sticky bottom-2 z-20 md:static bg-[#F0F7FF]/95 backdrop-blur-md border border-sky-200 rounded-2xl px-3.5 py-3 sm:p-5 flex flex-row items-center justify-between gap-3 shadow-[0_10px_28px_-8px_rgba(2,132,199,0.35)] md:shadow-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                    {t.selectedItemsLabel}: {selectedItems.length}/{cart.length} ({totals.totalUnits} {t.itemsUnit})
                  </p>
                  <p className="font-mono-tabular text-base sm:text-xl font-extrabold text-[#0284C7] leading-tight">
                    {formatPrice(totals.subtotal)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => {
                    setFormError(null);
                    setStep('checkout');
                  }}
                  className="ms-customer-cta inline-flex items-center justify-center gap-1.5 sm:gap-2 px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-base font-bold shadow-[0_8px_22px_-6px_rgba(2,132,199,0.48)] transition-all shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <CreditCardCheckIcon className="w-5 h-5 shrink-0" />
                  <span>
                    {language === 'th'
                      ? 'ชำระเงิน'
                      : language === 'en'
                      ? 'Proceed to Checkout'
                      : language === 'zh'
                      ? '去结算'
                      : 'ຊຳລະເງິນ'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5 md:space-y-0 md:grid md:grid-cols-12 md:gap-3 lg:gap-4 xl:gap-5 md:h-full md:min-h-0 md:items-stretch">
              {/* LEFT COLUMN: 5-Step Status Card (Desktop/iPad) + Section 1 (Items) + Section 2 (Delivery Address) */}
              <div className="space-y-3.5 md:space-y-0 md:col-span-7 md:flex md:flex-col md:gap-2.5 lg:gap-3 md:min-h-0 md:h-full md:overflow-y-auto md:pr-0.5 ms-checkout-scroll">
                {/* Desktop/iPad 5-Step Status Card (all 5 existing 3D icons preserved) */}
                <div data-checkout-block="true" className="hidden md:block bg-[#F0F7FF] border border-sky-200 rounded-2xl p-2 shadow-xs shrink-0">
                  <CartHubTabsBar
                    compact
                    activeTab={activeTab}
                    onChangeTab={handleTabChange}
                    language={language}
                    counts={tabCounts}
                    orders={orders}
                  />
                </div>

                {/* SECTION 1: Ordered Items List */}
                <section data-checkout-block="true" className="bg-[#F0F7FF] border border-sky-200 rounded-2xl p-3 sm:p-4 md:p-3 lg:p-3.5 shadow-xs space-y-2.5 md:space-y-2 md:shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 md:pb-2 border-b border-sky-200/80">
                    <div className="flex items-center gap-2.5 md:gap-2">
                      <span className="w-7 h-7 md:w-6 md:h-6 rounded-xl md:rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <h3 className="font-display text-sm sm:text-base md:text-sm font-bold text-slate-900">
                        {language === 'th'
                          ? 'รายการสินค้าที่สั่งซื้อ'
                          : language === 'en'
                          ? 'Ordered Items'
                          : language === 'zh'
                          ? '订购商品清单'
                          : 'ລາຍການສິນຄ້າທີ່ສັ່ງຊື້'}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2.5 md:gap-3">
                      <span className="text-[11px] font-semibold text-[#0284C7] bg-white/90 border border-sky-200 px-2 py-0.5 rounded-full md:bg-[#F0F7FF] md:border-[#7DD3FC]/70 font-mono-tabular">
                        {t.selectedItemsLabel}: {selectedItems.length}/{cart.length} ({totals.totalUnits} {t.itemsUnit})
                      </span>
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 hover:text-[#0284C7] cursor-pointer transition-colors"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            allSelected
                              ? 'bg-[#0284C7] border-[#0284C7] text-white'
                              : 'bg-white border-slate-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                        <span>{t.selectAllItems}</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Select All Row (Mobile only; Desktop/iPad uses inline header toggle above) Mobile only; Desktop/iPad uses inline header toggle above) */}
                  <div className="flex md:hidden items-center justify-between px-2.5 py-2 rounded-xl bg-white/90 border border-sky-200">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                          allSelected
                            ? 'bg-[#0284C7] border-[#0284C7] text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span>{t.selectAllItems}</span>
                    </button>
                    <span className="text-[11px] font-semibold text-[#0284C7] font-mono-tabular">
                      {t.selectedItemsLabel}: {selectedItems.length}/{cart.length}
                    </span>
                  </div>

                  {/* Product List: <=5 normal flow; >5 shows first 5 + "ดูเพิ่มเติม" button opening internal scroll box (Mobile, Tablet & Desktop) */}
                  <div
                    className={`flex flex-col space-y-2 md:space-y-1.5 ${
                      hasMoreThanFiveItems && isDesktopItemsExpanded
                        ? 'max-h-[300px] overflow-y-auto overscroll-contain pr-1 rounded-xl border border-sky-200/80 bg-white/60 p-1.5 md:max-h-[260px] lg:max-h-[295px] xl:max-h-[340px] md:pr-1.5 md:border-sky-100 md:bg-sky-50/25 ms-checkout-scroll'
                        : ''
                    }`}
                  >
                    {cart.map((item, idx) => {
                      const key = getCartItemKey(item);
                      const isChecked = selectedKeys.includes(key);
                      const hiddenOnCollapsedDesktop =
                        hasMoreThanFiveItems && !isDesktopItemsExpanded && idx >= 5;
                      const unitPrice =
                        item.product.price +
                        (item.selectedSize?.priceDelta || 0) +
                        (item.customOptionsPriceDelta || 0);
                      const sizeId = item.selectedSize?.id;
                      const sizeTier = getShippingSizeTier(item.selectedSize);
                      const sizeShippingUnit = getProductUnitShippingFee(
                        item.product,
                        item.selectedSize
                      );

                      return (
                        <div
                          key={key}
                          className={`p-2.5 md:p-2 rounded-xl border transition-colors ${
                            hiddenOnCollapsedDesktop ? 'hidden' : ''
                          } ${
                            isChecked
                              ? 'bg-sky-50/45 border-[#0284C7]/65'
                              : 'bg-white border-slate-200 hover:border-sky-200'
                          }`}
                        >
                          {/* Responsive Row: Stacked on Mobile, Compact Single-Row on Desktop/iPad */}
                          <div className="md:flex md:items-center md:justify-between md:gap-2.5">
                            {/* Checkbox + Uncropped Thumbnail + Full Title & Specs */}
                            <div className="flex items-start md:items-center gap-2.5 md:gap-2 min-w-0 md:flex-1">
                              <button
                                type="button"
                                onClick={() => toggleSelectItem(key)}
                                aria-pressed={isChecked}
                                aria-label={getLocalizedProductName(item.product, language)}
                                className={`mt-1 md:mt-0 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                  isChecked
                                    ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                    : 'bg-white border-slate-300 text-transparent hover:border-sky-400'
                                }`}
                              >
                                <Check className="w-3 h-3 stroke-[3]" />
                              </button>

                              {/* Uncropped Product Thumbnail */}
                              <div
                                onClick={() => toggleSelectItem(key)}
                                className="w-12 h-12 sm:w-14 sm:h-14 md:w-11 md:h-11 lg:w-12 lg:h-12 rounded-lg bg-[#F4F9FD] border border-sky-100 p-1 flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                {item.product.image?.trim() ? (
                                  <img
                                    src={item.product.image.trim()}
                                    alt={getLocalizedProductName(item.product, language)}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-contain"
                                  />
                                ) : null}
                              </div>

                              {/* Product Title & Metadata */}
                              <div className="flex-1 min-w-0 space-y-1 md:space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => toggleSelectItem(key)}
                                  className="text-left block w-full cursor-pointer"
                                >
                                  <h3 className="text-xs font-bold text-slate-900 leading-snug break-words md:truncate">
                                    {getLocalizedProductName(item.product, language)}
                                  </h3>
                                </button>

                                <div className="flex flex-wrap items-center gap-1 text-[11px] md:text-[10px] text-slate-600">
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 md:py-0 rounded bg-white border border-slate-200">
                                    <span
                                      className="w-2 h-2 rounded-full border border-slate-300 shrink-0"
                                      style={{ backgroundColor: item.variant.colorHex }}
                                    />
                                    <span>{getLocalizedColorLabel(item.variant, language)}</span>
                                  </span>
                                  <span className="px-1.5 py-0.5 md:py-0 rounded bg-white border border-sky-200 text-sky-900 font-semibold">
                                    {t.sizeLabel}: {item.selectedSize?.label || 'M'}
                                  </span>
                                  {item.selectedBrand && (
                                    <span className="px-1.5 py-0.5 md:py-0 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
                                      {item.selectedBrand}
                                    </span>
                                  )}
                                  {item.selectedCustomOptions &&
                                    Object.entries(item.selectedCustomOptions).map(
                                      ([groupName, choiceLabel]) => (
                                        <span
                                          key={`${groupName}-${choiceLabel}`}
                                          className="px-1.5 py-0.5 md:py-0 rounded bg-violet-50 border border-violet-200 text-violet-800 font-semibold"
                                        >
                                          {groupName}: {choiceLabel}
                                        </span>
                                      )
                                    )}
                                  <span className="text-[10px] text-slate-500 font-mono-tabular">
                                    ({sizeTier} {formatPrice(sizeShippingUnit)})
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Bottom Row on Mobile / Right Controls & Price on Desktop/iPad */}
                            <div className="mt-2 pt-2 border-t border-sky-100/80 md:mt-0 md:pt-0 md:border-t-0 flex flex-nowrap items-center justify-between md:justify-end gap-1.5 md:gap-2 shrink-0">
                              <div className="flex items-center gap-1.5 flex-nowrap">
                                <div className="inline-flex items-center border border-sky-200 rounded-lg bg-white h-7 md:h-6">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateQuantity(
                                        item.product.id,
                                        item.variant.id,
                                        sizeId,
                                        -1,
                                        item.selectedBrand
                                      )
                                    }
                                    className="px-2 md:px-1.5 h-full text-slate-600 hover:bg-sky-50 rounded-l-lg flex items-center justify-center cursor-pointer"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="px-2.5 md:px-2 text-xs md:text-[11px] font-bold font-mono-tabular text-slate-900">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateQuantity(
                                        item.product.id,
                                        item.variant.id,
                                        sizeId,
                                        1,
                                        item.selectedBrand
                                      )
                                    }
                                    className="px-2 md:px-1.5 h-full text-slate-600 hover:bg-sky-50 rounded-r-lg flex items-center justify-center cursor-pointer"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>

                                {onUpdateCartItemVariant && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingCartKey((prev) => (prev === key ? null : key))
                                    }
                                    className="inline-flex items-center gap-1 px-2 md:px-1.5 h-7 md:h-6 text-[11px] md:text-[10.5px] font-semibold text-slate-900 bg-[#F0F7FF] hover:bg-[#E0F2FE] border border-sky-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                    title="ແກ້ໄຂຕົວເລືອກ"
                                  >
                                    <Pencil className="w-3 h-3 ms-status-icon shrink-0" />
                                    <span className="hidden sm:inline md:hidden lg:inline">ແກ້ໄຂຕົວເລືອກ</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    onRemoveItem(
                                      item.product.id,
                                      item.variant.id,
                                      sizeId,
                                      item.selectedBrand
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 md:px-1.5 h-7 md:h-6 text-[11px] md:text-[10.5px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  aria-label={`${t.deleteItemBtn} ${getLocalizedProductName(item.product, language)}`}
                                  title={t.deleteItemBtn}
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span className="hidden sm:inline md:hidden lg:inline">{t.deleteItemBtn}</span>
                                </button>
                              </div>

                              <div className="text-right ml-auto md:ml-1 md:min-w-[78px]">
                                <p className="font-mono-tabular text-xs sm:text-sm md:text-xs font-bold text-[#0284C7] whitespace-nowrap">
                                  {formatPrice(unitPrice * item.quantity)}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono-tabular whitespace-nowrap">
                                  {formatPrice(unitPrice)} × {item.quantity}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Inline Edit Variant (Color / Size / Brand) inside Cart */}
                          {editingCartKey === key && onUpdateCartItemVariant && (
                            <div className="mt-2.5 p-3 rounded-xl bg-white border border-sky-200 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <p className="text-[11px] font-bold text-sky-950">
                                  ແກ້ໄຂສີ / ຂະໜາດ / ແບຣນກ່ອນຊຳລະເງິນ
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setEditingCartKey(null)}
                                  className="text-[11px] font-bold text-sky-700 hover:underline"
                                >
                                  ສຳເລັດ
                                </button>
                              </div>

                              {/* Color */}
                              <div className="space-y-1">
                                <p className="text-[10px] font-semibold text-slate-500">ສີສິນຄ້າ:</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {item.product.variants.map((v) => {
                                    const isActive = v.id === item.variant.id;
                                    return (
                                      <button
                                        key={v.id}
                                        type="button"
                                        onClick={() => {
                                          onUpdateCartItemVariant(key, { variant: v });
                                          const nextKey = getCartItemKey({ ...item, variant: v });
                                          setEditingCartKey(nextKey);
                                          setSelectedKeys((prev) =>
                                            prev.map((k) => (k === key ? nextKey : k))
                                          );
                                        }}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                                          isActive
                                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                                            : 'border-slate-200 bg-white text-slate-700'
                                        }`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-slate-300"
                                          style={{ backgroundColor: v.colorHex }}
                                        />
                                        <span>{getLocalizedColorLabel(v, language)}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Size */}
                              <div className="space-y-1">
                                <p className="text-[10px] font-semibold text-slate-500">ຂະໜາດ:</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {(item.product.sizes?.length
                                    ? item.product.sizes
                                    : getDefaultSizesForCategory(item.product.category)
                                  ).map((sz) => {
                                    const isActive = sz.id === item.selectedSize?.id;
                                    return (
                                      <button
                                        key={sz.id}
                                        type="button"
                                        onClick={() => {
                                          onUpdateCartItemVariant(key, { selectedSize: sz });
                                          const nextKey = getCartItemKey({ ...item, selectedSize: sz });
                                          setEditingCartKey(nextKey);
                                          setSelectedKeys((prev) =>
                                            prev.map((k) => (k === key ? nextKey : k))
                                          );
                                        }}
                                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                                          isActive
                                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                                            : 'border-slate-200 bg-white text-slate-700'
                                        }`}
                                      >
                                        {sz.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Brand */}
                              {item.product.brandOptions && item.product.brandOptions.length > 0 && (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-semibold text-slate-500">ແບຣນ:</p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {item.product.brandOptions.map((br) => {
                                      const isActive =
                                        (item.selectedBrand || item.product.brandOptions?.[0]) === br;
                                      return (
                                        <button
                                          key={br}
                                          type="button"
                                          onClick={() => {
                                            onUpdateCartItemVariant(key, { selectedBrand: br });
                                            const nextKey = getCartItemKey({ ...item, selectedBrand: br });
                                            setEditingCartKey(nextKey);
                                            setSelectedKeys((prev) =>
                                              prev.map((k) => (k === key ? nextKey : k))
                                            );
                                          }}
                                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                                            isActive
                                              ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                                              : 'border-slate-200 bg-white text-slate-700'
                                          }`}
                                        >
                                          {br}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* "ดูเพิ่มเติม" / "ย่อรายการ" toggle ONLY when cart has > 5 items (Mobile, Tablet & Desktop) */}
                  {hasMoreThanFiveItems && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setIsDesktopItemsExpanded((prev) => !prev)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#F0F7FF] hover:bg-[#E0F2FE] text-[#0284C7] border border-[#7DD3FC]/80 rounded-xl py-1.5 px-3 text-xs font-bold cursor-pointer transition-colors"
                      >
                        {isDesktopItemsExpanded ? (
                          <>
                            <ChevronUp className="w-4 h-4 shrink-0" />
                            <span>
                              {language === 'th'
                                ? 'ย่อรายการสินค้า'
                                : language === 'en'
                                ? 'Show Less'
                                : language === 'zh'
                                ? '收起列表'
                                : 'ຫຍໍ້ລາຍການສິນຄ້າ'}
                            </span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-4 h-4 shrink-0" />
                            <span>
                              {language === 'th'
                                ? `ดูเพิ่มเติม (อีก ${cart.length - 5} รายการ · ทั้งหมด ${cart.length} รายการ)`
                                : language === 'en'
                                ? `View More (+${cart.length - 5} more · ${cart.length} items)`
                                : language === 'zh'
                                ? `查看更多 (+${cart.length - 5} 件 · 共 ${cart.length} 件)`
                                : `ເບິ່ງເພີ່ມເຕີມ (ອີກ ${cart.length - 5} ລາຍການ · ທັງໝົດ ${cart.length} ລາຍການ)`}
                            </span>
                          </>
                        )}
                      </button>
                      {isDesktopItemsExpanded && (
                        <span className="hidden sm:inline text-[10.5px] font-semibold text-slate-500 whitespace-nowrap shrink-0">
                          {language === 'th'
                            ? 'เลื่อนดูทั้งหมดภายในกล่องนี้'
                            : language === 'en'
                            ? 'Scroll inside box'
                            : language === 'zh'
                            ? '框内滚动查看'
                            : 'ເລື່ອນເບິ່ງພາຍໃນກ່ອງນີ້'}
                        </span>
                      )}
                    </div>
                  )}

                  {selectedItems.length === 0 && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-center font-medium">
                      {t.selectItemToPayHint}
                    </p>
                  )}
                </section>

              {/* SECTION 2: Shipping Location Dropdown & Recipient Contact */}
              <section
                data-checkout-block="true"
                className="bg-[#F0F7FF] border border-sky-200 rounded-2xl p-3 sm:p-4 md:p-3 lg:p-3.5 shadow-xs space-y-3 md:space-y-2.5 md:shrink-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 md:pb-2 border-b border-sky-200/80">
                  <div className="flex items-center gap-2.5 md:gap-2">
                    <span className="w-7 h-7 md:w-6 md:h-6 rounded-xl md:rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h3 className="font-display text-sm sm:text-base md:text-sm font-bold text-slate-900">
                      {t.confirmAddressStepTitle} ({savedAddresses.length}/3)
                    </h3>
                  </div>
                  {onGoToProfileAddress && currentCustomer && savedAddresses.length < 3 && (
                    <button
                      type="button"
                      onClick={onGoToProfileAddress}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>
                        {language === 'th'
                          ? 'เพิ่มที่อยู่ใหม่'
                          : language === 'en'
                          ? 'Add Address'
                          : language === 'zh'
                          ? '新增地址'
                          : 'ເພີ່ມທີ່ຢູ່ໃໝ່'}
                      </span>
                    </button>
                  )}
                </div>

                {!currentCustomer && (
                  <div className="p-3 md:p-2.5 rounded-xl bg-white/80 border border-sky-200 flex items-center justify-between gap-3 text-xs">
                    <span className="text-sky-900">
                      ເຂົ້າສູ່ລະບົບເພື່ອໃຊ້ທີ່ຢູ່ທີ່ບັນທຶກໄວ້
                    </span>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="px-3 py-1.5 font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      ເຂົ້າສູ່ລະບົບ
                    </button>
                  </div>
                )}

                {/* Shipping Address Dropdown — click to expand saved rows, collapse to show only selected */}
                <div className="space-y-2">
                  {currentCustomer && savedAddresses.length > 0 ? (
                    <div ref={addressDropdownRef} className="relative">
                      {(() => {
                        const activeAddr = selectedSavedAddress || savedAddresses[0];
                        const activeInfo = activeAddr
                          ? getCarrierInfoByNameOrId(
                              activeAddr.carrierId,
                              activeAddr.shippingBranch
                            )
                          : null;
                        const activeBranchDisplay =
                          activeAddr?.branchName || activeAddr?.addressDetail || '';
                        return (
                          <button
                            type="button"
                            onClick={() => setIsAddressDropdownOpen((prev) => !prev)}
                            aria-expanded={isAddressDropdownOpen}
                            aria-haspopup="listbox"
                            className={`w-full px-3 py-2.5 md:py-2 rounded-xl border text-left text-xs transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                              isAddressDropdownOpen
                                ? 'border-[#0284C7] bg-white shadow-sm'
                                : 'border-sky-200 bg-white/90 hover:border-[#0284C7]/70'
                            }`}
                          >
                            {activeAddr ? (
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                {activeInfo ? (
                                  <img
                                    src={activeInfo.logoUrl}
                                    alt={activeInfo.labels[language]}
                                    className="w-9 h-9 md:w-8 md:h-8 rounded-lg bg-white p-0.5 border border-sky-200 object-contain shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 md:w-8 md:h-8 rounded-lg bg-[#F0F7FF] border border-sky-200 flex items-center justify-center shrink-0">
                                    <MapPin className="w-4 h-4 ms-status-icon" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-xs text-slate-900 truncate">
                                    {activeInfo
                                      ? activeInfo.labels[language]
                                      : activeAddr.shippingBranch}
                                    <span className="font-normal text-slate-600">
                                      {' · '}
                                      {activeAddr.province}
                                      {activeAddr.district ? ` · ${activeAddr.district}` : ''}
                                    </span>
                                  </p>
                                  {activeBranchDisplay && (
                                    <p className="text-[11px] md:text-[10.5px] text-[#0284C7] font-semibold truncate mt-0.5">
                                      {t.branchNameLabel}: {activeBranchDisplay}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-500 font-medium">
                                {language === 'th'
                                  ? 'เลือกที่อยู่ / สาขาจัดส่ง'
                                  : language === 'en'
                                  ? 'Select shipping address / branch'
                                  : language === 'zh'
                                  ? '选择收货地址 / 网点'
                                  : 'ເລືອກທີ່ຢູ່ / ສາຂາຈັດສົ່ງ'}
                              </span>
                            )}
                            <span className="w-7 h-7 rounded-lg bg-[#F0F7FF] border border-sky-200 flex items-center justify-center shrink-0">
                              <ChevronDown
                                className={`w-4 h-4 ms-status-icon transition-transform duration-150 ${
                                  isAddressDropdownOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </span>
                          </button>
                        );
                      })()}

                      {isAddressDropdownOpen && (
                        <div
                          role="listbox"
                          className="mt-1.5 w-full rounded-xl bg-white border border-sky-200 shadow-lg overflow-hidden divide-y divide-sky-100 max-h-60 overflow-y-auto ms-checkout-scroll z-30 relative"
                        >
                          {savedAddresses.map((addr) => {
                            const isSelected = selectedAddressId === addr.id;
                            const cInfo = getCarrierInfoByNameOrId(
                              addr.carrierId,
                              addr.shippingBranch
                            );
                            const branchDisplay =
                              addr.branchName || addr.addressDetail || '';
                            return (
                              <button
                                key={addr.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  handleSelectSavedAddress(addr);
                                  setIsAddressDropdownOpen(false);
                                }}
                                className={`w-full px-3 py-2.5 text-left text-xs transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#F0F7FF] text-slate-900'
                                    : 'bg-white text-slate-700 hover:bg-sky-50/70'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {cInfo ? (
                                    <img
                                      src={cInfo.logoUrl}
                                      alt={cInfo.labels[language]}
                                      className="w-8 h-8 rounded-lg bg-white p-0.5 border border-sky-200 object-contain shrink-0"
                                    />
                                  ) : (
                                    <MapPin className="w-4 h-4 ms-status-icon shrink-0" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="font-bold text-xs text-slate-900 truncate">
                                      {cInfo
                                        ? cInfo.labels[language]
                                        : addr.shippingBranch}
                                      <span className="font-normal text-slate-600">
                                        {' · '}
                                        {addr.province}
                                        {addr.district ? ` · ${addr.district}` : ''}
                                      </span>
                                    </p>
                                    {branchDisplay && (
                                      <p className="text-[10.5px] text-[#0284C7] font-semibold truncate mt-0.5">
                                        {t.branchNameLabel}: {branchDisplay}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? 'border-[#0284C7] bg-[#0284C7] text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3.5 md:p-2.5 rounded-xl bg-white/80 border border-sky-200 text-center md:text-left space-y-2.5 md:space-y-0 md:flex md:items-center md:justify-between md:gap-3">
                      <div className="space-y-2 md:space-y-0 md:flex md:items-center md:gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#F0F7FF] border border-sky-200 mx-auto md:mx-0 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4 ms-status-icon" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">
                            {language === 'th'
                              ? 'ยังไม่มีที่ตั้งจัดส่งที่บันทึกไว้ในโปรไฟล์'
                              : language === 'en'
                              ? 'No Saved Shipping Address in Profile'
                              : language === 'zh'
                              ? '个人资料中尚未保存收货地址'
                              : 'ຍັງບໍ່ມີທີ່ຕັ້ງຈັດສົ່ງທີ່ບັນທຶກໄວ້ໃນໂປຣໄຟລ໌'}
                          </p>
                        </div>
                      </div>
                      {onGoToProfileAddress && (
                        <button
                          type="button"
                          onClick={onGoToProfileAddress}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors shadow-xs shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          <UserRound className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {language === 'th'
                              ? 'ไปเพิ่มที่ตั้งจัดส่งในโปรไฟล์'
                              : language === 'en'
                              ? 'Add Address in Profile'
                              : language === 'zh'
                              ? '前往个人资料添加地址'
                              : 'ໄປເພີ່ມທີ່ຕັ້ງຈັດສົ່ງໃນໂປຣໄຟລ໌'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Customer Contact */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-sky-200/80">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      {t.recipientLabel} *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t.recipientLabel}
                      className="w-full px-3 py-1.5 text-sm md:text-xs bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      {t.newPhoneLabel
                        .replace('ໃໝ່ ', '')
                        .replace('ใหม่ ', '')
                        .replace('New ', '')
                        .replace('新', '')}
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="020xxxxxxxx"
                      className="w-full px-3 py-1.5 text-sm md:text-xs font-mono-tabular bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    ລາຍລະອຽດການຈັດສົ່ງ
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="ເຊັ່ນ ໂທແຈ້ງກ່ອນສົ່ງ ຫຼື ລາຍລະອຽດເພີ່ມເຕີມສຳລັບການຈັດສົ່ງ"
                    className="w-full px-3 py-1.5 text-sm md:text-xs bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </section>
              </div>

              {/* RIGHT COLUMN: Section 3 (Discounts & Points) + Section 4 (Bank Selection & Order Summary) */}
              <div className="space-y-3.5 md:space-y-0 md:col-span-5 md:flex md:flex-col md:gap-2.5 lg:gap-3 md:min-h-0 md:h-full md:overflow-y-auto md:pr-0.5 ms-checkout-scroll">
              {/* SECTION 3: Compact Vertical Store Credit & Discount Voucher */}
              <section
                data-checkout-block="true"
                className="bg-[#F0F7FF] border border-sky-200 rounded-2xl p-3 sm:p-4 md:p-3 shadow-xs space-y-2 md:shrink-0"
              >
                <div className="flex items-center gap-2 pb-2 border-b border-sky-200/80">
                  <span className="w-6 h-6 rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {language === 'th'
                      ? 'ยอดสะสมและบัตรส่วนลด'
                      : language === 'en'
                      ? 'Store Credit & Voucher'
                      : language === 'zh'
                      ? '累计余额与优惠券'
                      : 'ຍອດສະສົມ ແລະ ບັດສ່ວນຫຼຸດ'}
                  </h3>
                </div>

                <div className="flex flex-col gap-1.5">
                  {/* 1. Compact Store Credit Row */}
                  <div className="px-2.5 py-2 rounded-xl bg-white/80 border border-sky-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-white border border-sky-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={LOGO_STORE_CREDIT_URL}
                            alt="ຍອດສະສົມ"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {language === 'th'
                              ? 'ยอดเงินสะสม'
                              : language === 'en'
                              ? 'Store Credit'
                              : language === 'zh'
                              ? '累计余额'
                              : 'ຍອດເງິນສະສົມ'}
                          </p>
                          <span className="font-mono-tabular text-xs font-extrabold text-[#0284C7]">
                            {formatPrice(availableStoreCredit)}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setUseStoreCredit(false);
                            setConfirmedCreditAmount(0);
                            setCreditFeedback(null);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            !useStoreCredit
                              ? 'bg-slate-800 text-white border-slate-800'
                              : 'bg-white text-slate-600 border-sky-200 hover:bg-sky-50'
                          }`}
                        >
                          {language === 'th'
                            ? 'ไม่ใช้'
                            : language === 'en'
                            ? 'Off'
                            : language === 'zh'
                            ? '不用'
                            : 'ບໍ່ໃຊ້'}
                        </button>
                        <button
                          type="button"
                          disabled={availableStoreCredit <= 0}
                          onClick={() => {
                            setUseStoreCredit(true);
                            setCreditMode('all');
                            setCustomCreditInput(String(maxUsableCredit));
                            setCreditFeedback(null);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                            useStoreCredit
                              ? 'bg-[#0284C7] text-white border-[#0284C7]'
                              : 'bg-white text-[#0284C7] border-sky-300 hover:bg-sky-50'
                          }`}
                        >
                          {language === 'th'
                            ? 'ใช้'
                            : language === 'en'
                            ? 'Use'
                            : language === 'zh'
                            ? '使用'
                            : 'ໃຊ້'}
                        </button>
                      </div>
                    </div>

                    {availableStoreCredit > 0 && useStoreCredit && (
                      <div className="pt-1.5 border-t border-sky-100 space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCreditMode('all');
                              setCustomCreditInput(String(maxUsableCredit));
                              setCreditFeedback(null);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border text-left transition-all cursor-pointer ${
                              creditMode === 'all'
                                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                                : 'bg-white text-slate-800 border-sky-200 hover:bg-sky-50'
                            }`}
                          >
                            {language === 'th'
                              ? `ทั้งหมด (${formatPrice(maxUsableCredit)})`
                              : language === 'en'
                              ? `All (${formatPrice(maxUsableCredit)})`
                              : language === 'zh'
                              ? `全部 (${formatPrice(maxUsableCredit)})`
                              : `ທັງໝົດ (${formatPrice(maxUsableCredit)})`}
                          </button>
                          <button
           onClick={() => {
                              setCreditMode('custom');
                              if (!customCreditInput) {
                                setCustomCreditInput(String(maxUsableCredit));
                              }
                              setCreditFeedback(null);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border text-left transition-all cursor-pointer ${
                              creditMode === 'custom'
                                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                                : 'bg-white text-slate-800 border-sky-200 hover:bg-sky-50'
                            }`}
                          >
                            {language === 'th'
                              ? 'ระบุจำนวนเอง'
                              : language === 'en'
                              ? 'Custom'
                              : language === 'zh'
                              ? '自定义'
                              : 'ລະບຸເອງ'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#0284C7] font-mono-tabular">
                              ₭
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={maxUsableCredit}
                              step={1000}
                              disabled={creditMode === 'all'}
                              value={
                                creditMode === 'all'
                                  ? String(maxUsableCredit)
                                  : customCreditInput
                              }
                              onChange={(e) => {
                                setCreditMode('custom');
                                setCustomCreditInput(e.target.value);
                                setCreditFeedback(null);
                              }}
                              placeholder={String(maxUsableCredit)}
                              className="w-full pl-6 pr-2.5 py-1.5 text-xs font-mono-tabular font-bold bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-[#0284C7] disabled:bg-sky-50/70 disabled:text-slate-800"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const requested =
                                creditMode === 'all'
                                  ? maxUsableCredit
                                  : Math.round(Number(customCreditInput) || 0);
                              if (requested <= 0) {
                                setConfirmedCreditAmount(0);
                                setCreditFeedback({
                                  ok: false,
                                  text:
                                    language === 'th'
                                      ? 'กรุณาระบุจำนวนยอดสะสมมากกว่า 0'
                                      : language === 'en'
                                      ? 'Please enter an amount greater than 0.'
                                      : language === 'zh'
                                      ? '请输入大于 0 的抵扣金额。'
                                      : 'ກະລຸນາລະບຸຈຳນວນຫຼາຍກວ່າ 0',
                                });
                                return;
                              }
                              if (requested > availableStoreCredit) {
                                setCreditFeedback({
                                  ok: false,
                                  text:
                                    language === 'th'
                                      ? `เกินยอดสะสมที่มีอยู่ (สูงสุด ${formatPrice(availableStoreCredit)})`
                                      : language === 'en'
                                      ? `Exceeds balance (max ${formatPrice(availableStoreCredit)}).`
                                      : language === 'zh'
                                      ? `超过可用余额（最高 ${formatPrice(availableStoreCredit)}）。`
                                      : `ເກີນຍອດທີ່ມີຢູ່ (ສູງສຸດ ${formatPrice(availableStoreCredit)})`,
                                });
                                return;
                              }
                              const applied = Math.min(requested, maxUsableCredit);
                              setConfirmedCreditAmount(applied);
                              setCustomCreditInput(String(applied));
                              const remainAfter = Math.max(
                                0,
                                availableStoreCredit - applied
                              );
                              setCreditFeedback({
                                ok: true,
                                text:
                                  language === 'th'
                                    ? `หัก -${formatPrice(applied)} · คงเหลือ ${formatPrice(remainAfter)}`
                                    : language === 'en'
                                    ? `-${formatPrice(applied)} · Left: ${formatPrice(remainAfter)}`
                                    : language === 'zh'
                                    ? `抵扣 -${formatPrice(applied)} · 余额 ${formatPrice(remainAfter)}`
                                    : `ຫັກ -${formatPrice(applied)} · ຄົງເຫຼືອ ${formatPrice(remainAfter)}`,
                              });
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {language === 'th'
                              ? 'ยืนยัน'
                              : language === 'en'
                              ? 'Confirm'
                              : language === 'zh'
                              ? '确认'
                              : 'ຢືນຢັນ'}
                          </button>
                        </div>

                        {creditFeedback && (
                          <p
                            className={`text-[10.5px] font-bold ${
                              creditFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {creditFeedback.text}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 2. Compact Discount Voucher Row — keep ONLY the important red text */}
                  <div className="px-2.5 py-2 rounded-xl bg-white/80 border border-sky-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-white border border-sky-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={LOGO_VOUCHER_URL}
                            alt="ບັດສ່ວນຫຼຸດ"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                            {language === 'th'
                              ? 'บัตรส่วนลด / คูปอง'
                              : language === 'en'
                              ? 'Discount Voucher'
                              : language === 'zh'
                              ? '优惠券 / 折扣码'
                              : 'ບັດສ່ວນຫຼຸດ / ຄູປອງ'}
                          </p>
                          <p className="text-[10px] font-bold text-rose-600 leading-tight">
                            {language === 'th'
                              ? 'ใช้ได้สูงสุด 1 ใบต่อ 1 ออเดอร์'
                              : language === 'en'
                              ? 'Max 1 voucher per order'
                              : language === 'zh'
                              ? '每单限用 1 张优惠券'
                              : 'ໃຊ້ໄດ້ສູງສຸດ 1 ໃບຕໍ່ 1 ອໍເດີ'}
                          </p>
                        </div>
                      </div>
                      {activeVoucher && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVoucherCode('');
                            setStagedVoucherCode('');
                            setVoucherFeedback(null);
                          }}
                          className="text-[10.5px] font-bold text-rose-600 hover:underline shrink-0 cursor-pointer"
                        >
                          {language === 'th'
                            ? 'ยกเลิก'
                            : language === 'en'
                            ? 'Remove'
                            : language === 'zh'
                            ? '取消'
                            : 'ຍົກເລີກ'}
                        </button>
                      )}
                    </div>

                    {savedValidVouchers.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {savedValidVouchers.map((v) => {
                          const isConfirmed =
                            activeVoucher?.code.toLowerCase() === v.code.toLowerCase();
                          const isStaged =
                            !isConfirmed &&
                            stagedVoucherCode.toLowerCase() === v.code.toLowerCase();
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => {
                                setStagedVoucherCode(v.code);
                                setVoucherInput('');
                                setVoucherFeedback(null);
                              }}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-all font-mono-tabular cursor-pointer ${
                                isConfirmed
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : isStaged
                                  ? 'bg-[#0284C7] text-white border-[#0284C7]'
                                  : 'bg-white text-slate-800 border-sky-200 hover:bg-sky-50'
                              }`}
                            >
                              {isConfirmed ? '✓ ' : ''}
                              {v.code} (-{formatPrice(v.discountAmount)})
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value);
                          if (e.target.value.trim()) {
                            setStagedVoucherCode('');
                          }
                          setVoucherFeedback(null);
                        }}
                        placeholder="#minishop..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-[#0284C7]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const candidate = (
                            voucherInput.trim() || stagedVoucherCode.trim()
                          ).trim();
                          if (!candidate) {
                            setVoucherFeedback({
                              ok: false,
                              text:
                                language === 'th'
                                  ? 'กรุณาเลือกหรือกรอกรหัสส่วนลด'
                                  : language === 'en'
                                  ? 'Select or enter a code'
                                  : language === 'zh'
                                  ? '请选择或输入折扣码'
                                  : 'ກະລຸນາເລືອກ ຫຼື ພິມລະຫັດ',
                            });
                            return;
                          }
                          const normalizedWithHash = candidate.startsWith('#')
                            ? candidate
                            : `#${candidate}`;
                          const matchedAny = vouchers.find(
                            (v) =>
                              v.code.toLowerCase() === candidate.toLowerCase() ||
                              v.code.toLowerCase() === normalizedWithHash.toLowerCase()
                          );
                          if (!matchedAny) {
                            setVoucherFeedback({
                              ok: false,
                              text:
                                language === 'th'
                                  ? 'ไม่พบรหัสส่วนลดนี้'
                                  : language === 'en'
                                  ? 'Voucher code not found'
                                  : language === 'zh'
                                  ? '未找到该折扣码'
                                  : 'ບໍ່ພົບລະຫັດບັດສ່ວນຫຼຸດນີ້',
                            });
                            return;
                          }
                          if (usedVoucherSet.has(matchedAny.code.toLowerCase())) {
                            setVoucherFeedback({
                              ok: false,
                              text:
                                language === 'th'
                                  ? `ใช้ ${matchedAny.code} ไปแล้ว`
                                  : language === 'en'
                                  ? `Already redeemed ${matchedAny.code}`
                                  : language === 'zh'
                                  ? `已使用过 ${matchedAny.code}`
                                  : `ໃຊ້ ${matchedAny.code} ໄປແລ້ວ`,
                            });
                            return;
                          }
                          if (!isVoucherValidNow(matchedAny)) {
                            setVoucherFeedback({
                              ok: false,
                              text:
                                language === 'th'
                                  ? 'บัตรส่วนลดหมดอายุหรือสิทธิ์เต็มแล้ว'
                                  : language === 'en'
                                  ? 'Voucher expired or full'
                                  : language === 'zh'
                                  ? '优惠券已过期或已领完'
                                  : 'ບັດສ່ວນຫຼຸດໝົດອາຍຸ ຫຼື ສິດເຕັມແລ້ວ',
                            });
                            return;
                          }
                          setSelectedVoucherCode(matchedAny.code);
                          setStagedVoucherCode(matchedAny.code);
                          setVoucherInput('');
                          setVoucherFeedback({
                            ok: true,
                            text:
                              language === 'th'
                                ? `ใช้ ${matchedAny.code} (-${formatPrice(matchedAny.discountAmount)})`
                                : language === 'en'
                                ? `Applied ${matchedAny.code} (-${formatPrice(matchedAny.discountAmount)})`
                                : language === 'zh'
                                ? `已用 ${matchedAny.code} (-${formatPrice(matchedAny.discountAmount)})`
                                : `ໃຊ້ ${matchedAny.code} (-${formatPrice(matchedAny.discountAmount)})`,
                          });
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {language === 'th'
                          ? 'ยืนยัน'
                          : language === 'en'
                          ? 'Confirm'
                          : language === 'zh'
                          ? '确认'
                          : 'ຢືນຢັນ'}
                      </button>
                    </div>

                    {voucherFeedback && (
                      <p
                        className={`text-[10.5px] font-bold ${
                          voucherFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {voucherFeedback.text}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* SECTION 4: Payment Bank Selection & Grand Total Summary */}
              <section
                data-checkout-block="true"
                className="bg-[#F0F7FF] border border-sky-200 rounded-2xl p-3 sm:p-4 md:p-3 lg:p-3.5 shadow-xs space-y-3 md:space-y-2.5 md:flex-1 md:flex md:flex-col md:justify-between"
              >
                <div className="space-y-3 md:space-y-2">
                  <div className="flex items-center gap-2.5 md:gap-2 pb-2.5 md:pb-2 border-b border-sky-200/80">
                    <span className="w-7 h-7 md:w-6 md:h-6 rounded-xl md:rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      4
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm sm:text-base md:text-sm font-bold text-slate-900">
                        {t.selectBankStepTitle}
                      </h3>
                      <p className="text-[11px] text-slate-600 md:truncate">
                        {t.selectBankStepSubtitle}
                      </p>
                    </div>
                  </div>

                  {/* Show ONLY Admin-bound receiving banks (max 4, clean layout with zero unbound clutter) */}
                  {boundAdminBanks.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 text-center space-y-1">
                      <p className="font-bold">
                        {language === 'th'
                          ? 'แอดมินยังไม่ได้ผูกบัญชีธนาคารรับเงิน'
                          : language === 'en'
                          ? 'No Receiving Bank Account Configured'
                          : language === 'zh'
                          ? '管理员尚未绑定收款银行账户'
                          : 'ແອັດມິນຍັງບໍ່ໄດ້ຜູກບັນຊີທະນາຄານຮັບເງິນ'}
                      </p>
                      <p className="text-[11px] text-amber-800">
                        {language === 'th'
                          ? 'กรุณาให้แอดมินผูกบัญชีธนาคารในหลังบ้านก่อน จึงจะแสดงช่องทางชำระเงินที่นี่'
                          : language === 'en'
                          ? 'Admin must bind a receiving bank account in the backend before checkout payment options appear.'
                          : language === 'zh'
                          ? '请先在管理员后台绑定收款银行账户后再进行支付。'
                          : 'ກະລຸນາໃຫ້ແອັດມິນຜູກບັນຊີທະນາຄານໃນຫຼັງບ້ານກ່ອນ ຈຶ່ງຈະສະແດງຊ່ອງທາງຊຳລະເງິນຢູ່ບ່ອນນີ້'}
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`grid gap-2 md:gap-1.5 lg:gap-2 ${
                        boundAdminBanks.length === 1
                          ? 'grid-cols-1'
                          : boundAdminBanks.length === 2
                          ? 'grid-cols-2'
                          : boundAdminBanks.length === 3
                          ? 'grid-cols-2 lg:grid-cols-3'
                          : 'grid-cols-2 lg:grid-cols-4'
                      }`}
                    >
                      {boundAdminBanks.map((boundAcc) => {
                        const bank =
                          CUSTOMER_BANK_OPTIONS.find(
                            (b) => b.id === boundAcc.bankId
                          ) || CUSTOMER_BANK_OPTIONS[0];
                        const isSelected = paymentMethod === bank.id;
                        const linkedAcc = currentCustomer?.bankAccounts?.find(
                          (b) => b.bankId === bank.id
                        );

                        return (
                          <button
                            key={bank.id}
                            type="button"
                            onClick={() => setPaymentMethod(bank.id)}
                            className={`relative w-full p-2.5 md:p-2 rounded-xl border-2 text-left ${
                              boundAdminBanks.length >= 3 ? 'lg:text-center' : ''
                            } transition-colors flex ${
                              boundAdminBanks.length >= 3 ? 'lg:flex-col lg:justify-center' : 'justify-start'
                            } items-center gap-2 md:gap-1.5 lg:gap-1 cursor-pointer min-w-0 ${
                              isSelected
                                ? 'border-[#0284C7] bg-sky-100/80'
                                : 'border-sky-200 bg-white hover:border-[#0284C7]/60'
                            }`}
                          >
                            <div
                              className={`flex ${
                                boundAdminBanks.length >= 3 ? 'lg:flex-col lg:w-full lg:pr-0' : ''
                              } items-center gap-2 md:gap-1.5 lg:gap-1 min-w-0 pr-5`}
                            >
                              <BankLogo
                                bankId={bank.id}
                                className="w-8 h-8 md:w-8 md:h-8 lg:w-9 lg:h-9 shrink-0"
                              />
                              <div className={`min-w-0 ${boundAdminBanks.length >= 3 ? 'lg:w-full' : ''}`}>
                                <div
                                  className={`flex flex-wrap ${
                                    boundAdminBanks.length >= 3 ? 'lg:justify-center' : ''
                                  } items-center gap-1`}
                                >
                                  <p className="text-[11.5px] sm:text-xs font-bold text-slate-900 truncate max-w-full">
                                    {boundAcc.bankName || bank.shortName}
                                  </p>
                                  {linkedAcc && (
                                    <span className="hidden sm:inline-flex lg:hidden text-[9.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                                      {t.linkedAccountBadge}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className={`text-[10.5px] text-slate-600 truncate mt-0.5 ${
                                    boundAdminBanks.length === 1
                                      ? 'block'
                                      : 'hidden sm:block lg:hidden'
                                  }`}
                                >
                                  {boundAcc.accountName} · {boundAcc.accountNumber}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`absolute top-1.5 right-1.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-[#0284C7] bg-[#0284C7] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* On-demand toggle for Store Receiving Bank Account (hidden by default) */}
                  <div className="space-y-2">
                    <div className="rounded-xl bg-white/80 border border-sky-200 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowStoreBankDetails((prev) => !prev)}
                        aria-expanded={showStoreBankDetails}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-bold text-slate-900 hover:bg-sky-50/70 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#0284C7] text-white font-mono-tabular text-[10px] font-bold shrink-0">
                            {adminReceivingBank.bankShortName}
                          </span>
                          <span className="truncate">
                            {language === 'th'
                              ? 'ดูข้อมูลบัญชีธนาคารร้านค้า'
                              : language === 'en'
                              ? 'View store bank account'
                              : language === 'zh'
                              ? '查看店铺收款账号'
                              : 'ເບິ່ງຂໍ້ມູນບັນຊີທະນາຄານຮ້ານ'}
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 ms-status-icon shrink-0 transition-transform duration-150 ${
                            showStoreBankDetails ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {showStoreBankDetails && (
                        <div className="px-3 pb-2.5 pt-1.5 border-t border-sky-100 space-y-1 text-xs md:text-[11px]">
                          <p className="text-slate-700 truncate">
                            ຊື່ບັນຊີ:{' '}
                            <strong className="text-slate-950">
                              {adminReceivingBank.accountName}
                            </strong>
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-slate-700 font-mono-tabular truncate">
                              ເລກບັນຊີ:{' '}
                              <strong className="text-[#0284C7] text-sm md:text-xs">
                                {adminReceivingBank.accountNumber}
                              </strong>
                            </p>
                            <button
                              type="button"
                              onClick={handleCopyBankAccount}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F0F7FF] hover:bg-sky-100 border border-sky-200 text-[#0284C7] text-[10.5px] font-bold shrink-0 transition-colors cursor-pointer"
                            >
                              {copiedBankAccount ? (
                                <>
                                  <Check className="w-3 h-3 shrink-0" />
                                  <span>
                                    {language === 'th'
                                      ? 'คัดลอกแล้ว'
                                      : language === 'en'
                                      ? 'Copied'
                                      : language === 'zh'
                                      ? '已复制'
                                      : 'ສຳເນົາແລ້ວ'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 shrink-0" />
                                  <span>
                                    {language === 'th'
                                      ? 'คัดลอก'
                                      : language === 'en'
                                      ? 'Copy'
                                      : language === 'zh'
                                      ? '复制'
                                      : 'ສຳເນົາ'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {hasConfirmedShipping && (
                      <div className="p-2.5 rounded-xl bg-white/80 border border-sky-200 flex items-center gap-2.5">
                        {activeCarrierInfo ? (
                          <img
                            src={activeCarrierInfo.logoUrl}
                            alt={activeCarrierInfo.labels[language]}
                            className="w-8 h-8 rounded-lg bg-white p-0.5 border border-sky-200 object-contain shrink-0"
                          />
                        ) : (
                          <MapPin className="w-4 h-4 ms-status-icon shrink-0" />
                        )}
                        <div className="text-[11px] min-w-0">
                          <p className="font-bold text-slate-900 truncate">
                            {customerName} · {customerPhone}
                          </p>
                          <p className="text-slate-600 truncate mt-0.5">
                            {activeCarrierInfo
                              ? activeCarrierInfo.labels[language]
                              : shippingBranch}{' '}
                            · {province}
                            {district ? ` · ${district}` : ''}
                            {branchName ? ` (${branchName})` : ''}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Grand Total Summary */}
                <div className="p-3.5 rounded-xl bg-white/90 border border-sky-200 space-y-2.5">
                  {renderFeeSummary()}

                  {formError && (
                    <p
                      role="alert"
                      className="text-xs md:text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 md:px-3 py-2.5 md:py-1.5"
                    >
                      {formError}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={selectedItems.length === 0}
                    onClick={handleConfirmSinglePageCheckout}
                    className="ms-customer-cta w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 md:py-2.5 text-sm sm:text-base md:text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] disabled:bg-slate-300 disabled:from-slate-300 disabled:to-slate-300 disabled:cursor-not-allowed rounded-xl transition-all shadow-[0_8px_22px_-6px_rgba(2,132,199,0.45)] cursor-pointer"
                  >
                    <CreditCardCheckIcon className="w-5 h-5 shrink-0" />
                    <span>ຢືນຢັນການຊຳລະ</span>
                  </button>
                </div>
              </section>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
