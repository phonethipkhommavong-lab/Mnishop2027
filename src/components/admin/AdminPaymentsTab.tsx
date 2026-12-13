import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  Lock,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  AdminExpenseCategory,
  AdminExpenseRecord,
  AppLanguage,
  BankAccountSettings,
  CustomerBankId,
  OrderRecord,
  OrderTrackingStatus,
} from '../../types/shop';
import { BankLogo, CUSTOMER_BANK_OPTIONS } from '../BankLogos';
import { ADMIN_I18N } from '../../i18n/adminTranslations';
import {
  compressImageFileToDataUrl,
  sanitizeImageUrl,
} from '../../utils/safeImage';
import { verifyAdminPassword } from '../../services/adminAuthService';

export const DEFAULT_ADMIN_QR_IMAGE =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_08.01.45_043ab09f.jpeg';

interface AdminPaymentsTabProps {
  language: AppLanguage;
  bankSettings: BankAccountSettings;
  onSaveBankSettings: (settings: BankAccountSettings) => void;
  orders: OrderRecord[];
  adminExpenses: AdminExpenseRecord[];
  onAddAdminExpense: (expense: AdminExpenseRecord) => void;
  onDeleteAdminExpense: (expenseId: string) => void;
  onConfirmBankPaymentReceived: (orderId: string) => void;
  onRejectBankPayment: (orderId: string) => void;
  onUpdateOrderTrackingStatus: (orderId: string, status: OrderTrackingStatus) => void;
  onOpenReceipt: (order: OrderRecord) => void;
}

type BankEditStep = 'view' | 'pick-bank' | 'enter-details';
type LedgerFilter = 'all' | 'income' | 'expense';

const LEGACY_SAMPLE_NAMES = new Set(['MINI SHOP LIFESTYLE', 'MINI SHOP']);
const LEGACY_SAMPLE_NUMBERS = new Set(['010120001234567001']);

function isRealBankConfigured(settings: BankAccountSettings): boolean {
  const cleanName = (settings.accountName || '').trim();
  const cleanNum = (settings.accountNumber || '').replace(/[^0-9]/g, '');
  if (!cleanName || cleanNum.length < 6) return false;
  if (
    LEGACY_SAMPLE_NAMES.has(cleanName.toUpperCase()) ||
    LEGACY_SAMPLE_NUMBERS.has(cleanNum)
  ) {
    return false;
  }
  return true;
}

export const AdminPaymentsTab: React.FC<AdminPaymentsTabProps> = ({
  language,
  bankSettings,
  onSaveBankSettings,
  orders,
  adminExpenses,
  onAddAdminExpense,
  onDeleteAdminExpense,
  onConfirmBankPaymentReceived,
  onRejectBankPayment,
  onUpdateOrderTrackingStatus,
  onOpenReceipt,
}) => {
  const t = ADMIN_I18N[language] || ADMIN_I18N.lo;
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  const bankIsBound = isRealBankConfigured(bankSettings);

  // Single primary Admin receiving account editor state
  const [editStep, setEditStep] = useState<BankEditStep>('view');
  const [selectedBankId, setSelectedBankId] = useState<CustomerBankId>(
    bankSettings.bankId || 'bcel_one'
  );
  const [accountName, setAccountName] = useState(
    bankIsBound ? bankSettings.accountName : ''
  );
  const [accountNumber, setAccountNumber] = useState(
    bankIsBound ? bankSettings.accountNumber : ''
  );
  const [qrCodeImageUrl, setQrCodeImageUrl] = useState(
    sanitizeImageUrl(bankSettings.qrCodeImageUrl, DEFAULT_ADMIN_QR_IMAGE)
  );
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [passwordVerified, setPasswordVerified] = useState(false);
  const [formError, setFormError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  // Income / Expense Ledger state
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] =
    useState<AdminExpenseCategory>('supplier');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [expenseError, setExpenseError] = useState('');
  const [expenseSavedMsg, setExpenseSavedMsg] = useState('');

  const activeBankOption =
    CUSTOMER_BANK_OPTIONS.find((b) => b.id === bankSettings.bankId) ||
    CUSTOMER_BANK_OPTIONS[0];
  const editingBankOption =
    CUSTOMER_BANK_OPTIONS.find((b) => b.id === selectedBankId) ||
    CUSTOMER_BANK_OPTIONS[0];

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'ລໍຖ້າຊຳລະ'),
    [orders]
  );
  const awaitingApprovalOrders = useMemo(
    () => pendingOrders.filter((o) => o.paymentApprovalState !== 'rejected'),
    [pendingOrders]
  );
  const paidOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'ຈ່າຍແລ້ວ'),
    [orders]
  );

  // Automatic Real-Time Financial Summary (Income from Approved Orders vs Expenses)
  const financialTotals = useMemo(() => {
    let totalIncome = 0;
    let totalProductSales = 0;
    let totalSystemFee = 0;
    let totalShippingFee = 0;

    paidOrders.forEach((order) => {
      totalIncome += Number(order.total || 0);
      totalProductSales += Number(order.subtotal || 0);
      totalSystemFee += Number(order.systemFee || 0);
      totalShippingFee += Number(order.shippingFee || 0);
    });

    const totalExpenses = adminExpenses.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0
    );
    const netBalance = totalIncome - totalExpenses;

    return {
      totalIncome,
      totalProductSales,
      totalSystemFee,
      totalShippingFee,
      totalExpenses,
      netBalance,
    };
  }, [paidOrders, adminExpenses]);

  const categoryLabels: Record<AdminExpenseCategory, string> = {
    shipping: t.expenseCatShipping,
    supplier: t.expenseCatSupplier,
    packaging: t.expenseCatPackaging,
    marketing: t.expenseCatMarketing,
    other: t.expenseCatOther,
  };

  type LedgerRow =
    | {
        kind: 'income';
        id: string;
        timestamp: number;
        dateLabel: string;
        amount: number;
        order: OrderRecord;
      }
    | {
        kind: 'expense';
        id: string;
        timestamp: number;
        dateLabel: string;
        amount: number;
        expense: AdminExpenseRecord;
      };

  const ledgerRows = useMemo<LedgerRow[]>(() => {
    const incomeRows: LedgerRow[] = paidOrders.map((order) => ({
      kind: 'income',
      id: `inc-${order.orderId}`,
      timestamp: order.orderTimestamp || 0,
      dateLabel: order.paidAt || order.orderDate,
      amount: Number(order.total || 0),
      order,
    }));

    const expenseRows: LedgerRow[] = adminExpenses.map((expense) => ({
      kind: 'expense',
      id: `exp-${expense.id}`,
      timestamp: expense.timestamp || 0,
      dateLabel: expense.createdAt,
      amount: Number(expense.amount || 0),
      expense,
    }));

    const combined =
      ledgerFilter === 'income'
        ? incomeRows
        : ledgerFilter === 'expense'
        ? expenseRows
        : [...incomeRows, ...expenseRows];

    return combined.sort((a, b) => b.timestamp - a.timestamp);
  }, [paidOrders, adminExpenses, ledgerFilter]);

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseError('');
    setExpenseSavedMsg('');

    const cleanTitle = expenseTitle.trim();
    const numericAmount = Number(expenseAmount.replace(/[^0-9.]/g, ''));
    if (!cleanTitle || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setExpenseError(t.expenseValidationError);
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

    const newExpense: AdminExpenseRecord = {
      id: `EXP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: cleanTitle,
      category: expenseCategory,
      amount: Math.round(numericAmount),
      note: expenseNote.trim() || undefined,
      createdAt: new Date().toLocaleString(locale),
      timestamp: Date.now(),
    };

    onAddAdminExpense(newExpense);
    setExpenseTitle('');
    setExpenseAmount('');
    setExpenseNote('');
    setExpenseSavedMsg(t.expenseAddedSuccess);
    window.setTimeout(() => setExpenseSavedMsg(''), 3000);
  };

  const openBankEditor = () => {
    setSelectedBankId(bankSettings.bankId || 'bcel_one');
    setAccountName(bankIsBound ? bankSettings.accountName : '');
    setAccountNumber(bankIsBound ? bankSettings.accountNumber : '');
    setQrCodeImageUrl(
      sanitizeImageUrl(bankSettings.qrCodeImageUrl, DEFAULT_ADMIN_QR_IMAGE)
    );
    setAdminPassword('');
    setPasswordVerified(false);
    setFormError('');
    setSaveMessage('');
    setEditStep('pick-bank');
  };

  const handleChooseBank = (bankId: CustomerBankId) => {
    setSelectedBankId(bankId);
    setFormError('');
    setPasswordVerified(false);
    setAdminPassword('');
    setEditStep('enter-details');
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 900, 0.9);
      setQrCodeImageUrl(dataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t.qrUploadError);
    } finally {
      e.target.value = '';
    }
  };

  const handleVerifyAdminPassword = async (): Promise<boolean> => {
    const cleanPass = adminPassword.trim();
    if (!cleanPass) {
      setFormError(t.adminPasswordPlaceholder);
      return false;
    }
    setIsVerifyingPassword(true);
    setFormError('');
    try {
      await verifyAdminPassword(cleanPass);
      setPasswordVerified(true);
      return true;
    } catch (err) {
      setPasswordVerified(false);
      setFormError(err instanceof Error ? err.message : t.adminPasswordPlaceholder);
      return false;
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  const handleSubmitBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaveMessage('');

    const cleanName = accountName.trim();
    const cleanNumber = accountNumber.replace(/[^0-9]/g, '');

    if (!cleanName || /\d/.test(cleanName)) {
      setFormError(t.accountNameNoDigitsError);
      return;
    }
    if (cleanNumber.length < 6) {
      setFormError(t.accountNumberMinLengthError);
      return;
    }
    if (!qrCodeImageUrl) {
      setFormError(t.qrRequiredError);
      return;
    }

    // Always re-verify Admin password on the server before saving
    let isVerified = passwordVerified;
    if (!isVerified) {
      isVerified = await handleVerifyAdminPassword();
    }
    if (!isVerified) return;

    const locale =
      language === 'th'
        ? 'th-TH'
        : language === 'en'
        ? 'en-US'
        : language === 'zh'
        ? 'zh-CN'
        : 'lo-LA';

    onSaveBankSettings({
      bankId: editingBankOption.id,
      bankName: editingBankOption.shortName,
      accountName: cleanName,
      accountNumber: cleanNumber,
      qrCodeImageUrl: sanitizeImageUrl(qrCodeImageUrl, DEFAULT_ADMIN_QR_IMAGE),
      isConfigured: true,
      updatedAt: new Date().toLocaleString(locale),
    });

    setAdminPassword('');
    setPasswordVerified(false);
    setEditStep('view');
    setSaveMessage(t.bankSavedSuccess);
    window.setTimeout(() => setSaveMessage(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* =====================================================================
          SECTION 1: INSTANT LIVE QR PAYMENT APPROVAL QUEUE (TOP OF TAB)
          ===================================================================== */}
      <div
        className={`rounded-2xl p-5 sm:p-6 border-2 transition-colors space-y-4 ${
          awaitingApprovalOrders.length > 0
            ? 'bg-gradient-to-br from-amber-50 via-white to-amber-50/70 border-amber-400 shadow-sm'
            : 'bg-white border-sky-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/70">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                awaitingApprovalOrders.length > 0
                  ? 'bg-amber-500 text-white animate-pulse shadow-xs'
                  : 'bg-sky-50 text-sky-600 border border-sky-200'
              }`}
            >
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
                <span>{t.pendingPaymentsTitle}</span>
                {awaitingApprovalOrders.length > 0 && (
                  <span className="font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-lg bg-rose-600 text-white animate-pulse">
                    {awaitingApprovalOrders.length}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {t.pendingPaymentsSubtitle}
              </p>
            </div>
          </div>

          <span className="font-mono-tabular text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 self-start sm:self-center shrink-0">
            {pendingOrders.length} {t.billsUnit}
          </span>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="py-6 text-center rounded-xl bg-sky-50/50 border border-dashed border-sky-200">
            <p className="text-sm font-semibold text-slate-600">
              {t.noPendingPayments}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingOrders.map((order) => {
              const isRejected = order.paymentApprovalState === 'rejected';
              return (
                <div
                  key={order.orderId}
                  className={`p-4 rounded-2xl border-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isRejected
                      ? 'bg-rose-50/70 border-rose-300'
                      : 'bg-white border-amber-300 shadow-xs'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-sm font-extrabold text-sky-950">
                        #{order.orderId}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        · {order.customerName}
                      </span>
                      <span className="text-xs font-mono-tabular text-slate-600">
                        ({order.customerPhone})
                      </span>

                      {isRejected ? (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-rose-600 text-white">
                          {t.rejectedNotReceivedBadge}
                        </span>
                      ) : order.paymentSlipUrl ? (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300">
                          {t.slipAttachedBadge} · {t.waitingAdminApprovalBadge}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-amber-500 text-white">
                          {t.waitingAdminApprovalBadge}
                        </span>
                      )}

                      {order.gmailAlertSent && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {t.gmailAlertSentBadge}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">
                      {order.itemsSummary}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>{order.paymentAccountUsed}</span>
                      <span>
                        {t.amountLabel}:{' '}
                        <strong className="font-mono-tabular text-base text-sky-800">
                          ₭{order.total.toLocaleString('en-US')}
                        </strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({t.incomeProductSalesLabel}: ₭
                        {order.subtotal.toLocaleString('en-US')} ·{' '}
                        {t.incomeSystemFeeLabel}: ₭
                        {(order.systemFee || 0).toLocaleString('en-US')} ·{' '}
                        {t.incomeShippingFeeLabel}: ₭
                        {order.shippingFee.toLocaleString('en-US')})
                      </span>
                    </div>

                    {order.paymentSlipUrl && (
                      <div className="pt-1 flex items-center gap-3">
                        <a
                          href={order.paymentSlipUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 transition-colors"
                        >
                          <img
                            src={order.paymentSlipUrl}
                            alt="Transfer slip"
                            className="w-10 h-10 object-cover rounded-lg border border-sky-200 bg-white"
                          />
                          <span className="text-[11px] font-bold text-sky-900">
                            {t.slipAttachedBadge}
                            {order.paymentSlipNote
                              ? ` · ${order.paymentSlipNote}`
                              : ''}
                          </span>
                        </a>
                      </div>
                    )}

                    {isRejected && order.paymentRejectedAt && (
                      <p className="text-[11px] text-rose-700 font-medium">
                        {t.rejectedAtPrefix} {order.paymentRejectedAt}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onConfirmBankPaymentReceived(order.orderId)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t.approvePaymentBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRejectBankPayment(order.orderId)}
                      className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap border-2 ${
                        isRejected
                          ? 'text-rose-800 bg-rose-100 border-rose-300'
                          : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-300'
                      }`}
                    >
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{t.rejectPaymentBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================================================
          SECTION 2: AUTOMATIC INCOME & EXPENSE SUMMARY + ADD EXPENSE + LEDGER
          ===================================================================== */}
      <div className="bg-white border border-sky-200 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="pb-4 border-b border-sky-100">
          <h3 className="font-display text-lg font-extrabold text-sky-950 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-sky-600 shrink-0" />
            <span>{t.financeSummaryTitle}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {t.financeSummarySubtitle}
          </p>
        </div>

        {/* 4 Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
            <div className="flex items-center justify-between text-emerald-800">
              <span className="text-xs font-bold">{t.totalIncomeLabel}</span>
              <TrendingUp className="w-4 h-4 shrink-0" />
            </div>
            <p className="font-mono-tabular text-2xl font-extrabold text-emerald-950">
              +₭{financialTotals.totalIncome.toLocaleString('en-US')}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
            <div className="flex items-center justify-between text-rose-800">
              <span className="text-xs font-bold">{t.totalExpenseLabel}</span>
              <TrendingDown className="w-4 h-4 shrink-0" />
            </div>
            <p className="font-mono-tabular text-2xl font-extrabold text-rose-950">
              -₭{financialTotals.totalExpenses.toLocaleString('en-US')}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-1.5">
            <div className="flex items-center justify-between text-sky-900">
              <span className="text-xs font-bold">{t.netBalanceLabel}</span>
              <Wallet className="w-4 h-4 shrink-0" />
            </div>
            <p
              className={`font-mono-tabular text-2xl font-extrabold ${
                financialTotals.netBalance >= 0 ? 'text-sky-950' : 'text-rose-700'
              }`}
            >
              {financialTotals.netBalance >= 0 ? '+' : '-'}₭
              {Math.abs(financialTotals.netBalance).toLocaleString('en-US')}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-slate-700">
              <span className="text-xs font-bold">{t.approvedBillsCountLabel}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <p className="font-mono-tabular text-2xl font-extrabold text-slate-900">
              {paidOrders.length}{' '}
              <span className="text-sm font-semibold text-slate-500">
                {t.billsUnit}
              </span>
            </p>
          </div>
        </div>

        {/* Automatic Income Breakdown Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#F6FBFE] border border-sky-100 text-xs">
          <div className="flex items-center justify-between sm:block sm:space-y-0.5">
            <span className="text-slate-600 font-medium">
              {t.incomeProductSalesLabel}
            </span>
            <p className="font-mono-tabular text-sm font-bold text-slate-900">
              ₭{financialTotals.totalProductSales.toLocaleString('en-US')}
            </p>
          </div>
          <div className="flex items-center justify-between sm:block sm:space-y-0.5 sm:border-l sm:border-sky-200 sm:pl-3">
            <span className="text-slate-600 font-medium">
              {t.incomeSystemFeeLabel}
            </span>
            <p className="font-mono-tabular text-sm font-bold text-sky-800">
              ₭{financialTotals.totalSystemFee.toLocaleString('en-US')}
            </p>
          </div>
          <div className="flex items-center justify-between sm:block sm:space-y-0.5 sm:border-l sm:border-sky-200 sm:pl-3">
            <span className="text-slate-600 font-medium">
              {t.incomeShippingFeeLabel}
            </span>
            <p className="font-mono-tabular text-sm font-bold text-slate-900">
              ₭{financialTotals.totalShippingFee.toLocaleString('en-US')}
            </p>
          </div>
        </div>

        {/* Record Admin Expense Form */}
        <form
          onSubmit={handleAddExpenseSubmit}
          className="p-4 rounded-2xl bg-rose-50/40 border border-rose-200/80 space-y-3"
        >
          <p className="text-xs font-extrabold text-rose-950 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{t.addExpenseTitle}</span>
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={expenseTitle}
              onChange={(e) => setExpenseTitle(e.target.value)}
              placeholder={t.expenseTitlePlaceholder}
              className="sm:col-span-5 px-3 py-2 text-xs sm:text-sm bg-white border border-rose-200 rounded-xl focus:outline-none focus:border-rose-500"
            />
            <select
              value={expenseCategory}
              onChange={(e) =>
                setExpenseCategory(e.target.value as AdminExpenseCategory)
              }
              aria-label={t.expenseCategoryLabel}
              className="sm:col-span-3 px-3 py-2 text-xs sm:text-sm bg-white border border-rose-200 rounded-xl focus:outline-none focus:border-rose-500"
            >
              <option value="supplier">{t.expenseCatSupplier}</option>
              <option value="shipping">{t.expenseCatShipping}</option>
              <option value="packaging">{t.expenseCatPackaging}</option>
              <option value="marketing">{t.expenseCatMarketing}</option>
              <option value="other">{t.expenseCatOther}</option>
            </select>
            <input
              type="number"
              min={1}
              step={1000}
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              placeholder={t.expenseAmountPlaceholder}
              className="sm:col-span-2 px-3 py-2 text-xs sm:text-sm font-mono-tabular bg-white border border-rose-200 rounded-xl focus:outline-none focus:border-rose-500"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{t.addExpenseBtn}</span>
            </button>
          </div>

          <input
            type="text"
            value={expenseNote}
            onChange={(e) => setExpenseNote(e.target.value)}
            placeholder={t.expenseNotePlaceholder}
            className="w-full px-3 py-2 text-xs bg-white border border-rose-200/80 rounded-xl focus:outline-none focus:border-rose-400"
          />

          {expenseError && (
            <p className="text-xs font-semibold text-rose-700">{expenseError}</p>
          )}
          {expenseSavedMsg && (
            <p className="text-xs font-semibold text-emerald-700">
              {expenseSavedMsg}
            </p>
          )}
        </form>

        {/* Unified Income & Expense Ledger Table */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h4 className="font-display text-sm sm:text-base font-bold text-slate-900">
              {t.ledgerTitle} ({ledgerRows.length})
            </h4>

            <div className="inline-flex items-center gap-1 p-1 bg-sky-50 border border-sky-200 rounded-xl self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: t.ledgerFilterAll },
                  { id: 'income', label: t.ledgerFilterIncome },
                  { id: 'expense', label: t.ledgerFilterExpense },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                    ledgerFilter === tab.id
                      ? 'bg-white text-sky-950 shadow-xs border border-sky-200'
                      : 'text-slate-600 hover:text-sky-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {ledgerRows.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center rounded-xl bg-slate-50 border border-slate-200">
              {t.ledgerEmpty}
            </p>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {ledgerRows.map((row) =>
                row.kind === 'income' ? (
                  <div
                    key={row.id}
                    className="p-3.5 rounded-xl bg-emerald-50/40 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                        <ArrowDownLeft className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                            {t.ledgerIncomeTag}
                          </span>
                          <span className="font-mono-tabular text-xs font-extrabold text-sky-950">
                            #{row.order.orderId}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            · {row.order.customerName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {row.order.itemsSummary}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.dateLabel} · {t.incomeProductSalesLabel} ₭
                          {row.order.subtotal.toLocaleString('en-US')} +{' '}
                          {t.incomeSystemFeeLabel} ₭
                          {(row.order.systemFee || 0).toLocaleString('en-US')} +{' '}
                          {t.incomeShippingFeeLabel} ₭
                          {row.order.shippingFee.toLocaleString('en-US')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <span className="font-mono-tabular text-base font-extrabold text-emerald-700 whitespace-nowrap">
                        +₭{row.amount.toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(row.order)}
                        className="p-1.5 text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors"
                        title={t.viewReceiptBtn}
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={row.id}
                    className="p-3.5 rounded-xl bg-rose-50/40 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                        <ArrowUpRight className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-600 text-white">
                            {t.ledgerExpenseTag}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-rose-800 border border-rose-200">
                            {categoryLabels[row.expense.category] ||
                              t.expenseCatOther}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {row.expense.title}
                          </span>
                        </div>
                        {row.expense.note && (
                          <p className="text-xs text-slate-600">
                            {row.expense.note}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500">
                          {row.dateLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <span className="font-mono-tabular text-base font-extrabold text-rose-700 whitespace-nowrap">
                        -₭{row.amount.toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteAdminExpense(row.expense.id)}
                        aria-label={t.deleteExpenseAria}
                        title={t.deleteExpenseAria}
                        className="p-1.5 text-rose-600 bg-white hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          SECTION 3: SINGLE PRIMARY ADMIN RECEIVING BANK (1/1) + PAID DELIVERY LIST
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Single Primary Admin Receiving Bank Account (1/1) + QR Upload */}
        <div className="lg:col-span-5 bg-white border border-sky-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-sky-100">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Landmark className="w-5 h-5 text-sky-600 shrink-0" />
                <span>{t.bankConnectTitle}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {t.bankConnectSubtitle}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg whitespace-nowrap shrink-0 border ${
                bankIsBound
                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                  : 'bg-amber-50 text-amber-900 border-amber-300'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>
                {bankIsBound ? t.singleAccountLimitBadge : t.bankNotBoundBadge}
              </span>
            </span>
          </div>

          {saveMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{saveMessage}</span>
            </div>
          )}

          {editStep === 'view' ? (
            <div className="space-y-4">
              {!bankIsBound ? (
                <div className="p-4 rounded-2xl border-2 border-amber-300 bg-amber-50/80 space-y-2">
                  <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{t.bankNotBoundBadge}</span>
                  </p>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {t.bankNotBoundWarning}
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl border border-sky-200 bg-gradient-to-b from-[#F4FAFF] to-white space-y-4">
                  <div className="flex items-center gap-3">
                    <BankLogo bankId={activeBankOption.id} className="w-12 h-12" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {bankSettings.bankName || activeBankOption.shortName}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {activeBankOption.fullName[language]}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-sky-100 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">
                        {t.accountNameLabel.split('(')[0].trim()}
                      </span>
                      <span className="font-bold text-slate-900 text-right break-words">
                        {bankSettings.accountName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">
                        {t.accountNumberLabel.split('(')[0].trim()}
                      </span>
                      <span className="font-mono-tabular font-bold text-sky-900">
                        {bankSettings.accountNumber}
                      </span>
                    </div>
                  </div>

                  {/* Active Receiving QR Code Preview */}
                  <div className="space-y-2 text-center">
                    <p className="text-[11px] font-semibold text-sky-900 flex items-center justify-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-sky-600" />
                      <span>{t.activeQrPreviewLabel}</span>
                    </p>
                    <div className="mx-auto w-44 h-44 bg-white p-2.5 rounded-2xl border border-sky-200 shadow-xs flex items-center justify-center">
                      <img
                        src={sanitizeImageUrl(
                          bankSettings.qrCodeImageUrl,
                          DEFAULT_ADMIN_QR_IMAGE
                        )}
                        alt="Admin Receiving QR Code"
                        className="w-full h-full object-contain rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{t.singleAccountLimitNotice}</span>
              </div>

              <button
                type="button"
                onClick={openBankEditor}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>{t.editReceivingAccountBtn}</span>
              </button>
            </div>
          ) : editStep === 'pick-bank' ? (
            /* Step 1: Choose Bank to Link (Same 4 Lao Banks as Customer Profile) */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-sky-950">
                  {t.selectBankStepTitle}
                </p>
                <button
                  type="button"
                  onClick={() => setEditStep('view')}
                  className="text-xs font-semibold text-slate-600 hover:text-sky-700"
                >
                  {t.backBtn}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {CUSTOMER_BANK_OPTIONS.map((bank) => {
                  const isCurrent = bank.id === bankSettings.bankId && bankIsBound;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => handleChooseBank(bank.id)}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-sky-500 bg-sky-50/70'
                          : 'border-sky-200 bg-white hover:border-sky-400 hover:bg-sky-50/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <BankLogo bankId={bank.id} className="w-11 h-11" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {bank.shortName}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {bank.fullName[language]}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-sky-700 shrink-0">
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Step 2-4: Account Name, Account Number, QR Upload + Admin Password Verification */
            <form onSubmit={handleSubmitBankAccount} className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-sky-50 border border-sky-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BankLogo bankId={editingBankOption.id} className="w-10 h-10" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      {editingBankOption.shortName}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {editingBankOption.fullName[language]}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditStep('pick-bank')}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-900 shrink-0"
                >
                  {t.backBtn}
                </button>
              </div>

              {/* Account Holder Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  {t.accountNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/\d/.test(val)) {
                      setFormError(t.accountNameNoDigitsError);
                      return;
                    }
                    setFormError('');
                    setAccountName(val);
                  }}
                  placeholder={t.accountNamePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Account Number */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  {t.accountNumberLabel}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={accountNumber}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/[^0-9]/.test(val)) {
                      setFormError(t.accountNumberDigitsOnlyError);
                      return;
                    }
                    setFormError('');
                    setAccountNumber(val);
                  }}
                  placeholder={t.accountNumberPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Step 3: Upload Receiving QR Code */}
              <div className="p-3.5 rounded-xl bg-[#F6FBFE] border border-sky-200 space-y-3">
                <div>
                  <p className="text-xs font-bold text-sky-950 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-sky-600" />
                    <span>{t.qrStepTitle}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {t.qrStepSubtitle}
                  </p>
                </div>

                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileChange}
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="w-28 h-28 rounded-xl bg-white border border-sky-200 p-1.5 flex items-center justify-center shrink-0">
                    <img
                      src={sanitizeImageUrl(qrCodeImageUrl, DEFAULT_ADMIN_QR_IMAGE)}
                      alt="Uploaded QR Preview"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <button
                      type="button"
                      onClick={() => qrInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-sky-800 bg-white hover:bg-sky-50 border border-sky-300 rounded-xl transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.uploadQrBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrCodeImageUrl(DEFAULT_ADMIN_QR_IMAGE)}
                      className="w-full px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-sky-800 bg-slate-50 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors"
                    >
                      {t.useDefaultQrBtn}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 4: Mandatory Admin Password Re-Verification */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                <div>
                  <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{t.adminPasswordStepTitle}</span>
                  </p>
                  <p className="text-[11px] text-amber-900/90 mt-0.5">
                    {t.adminPasswordStepSubtitle}
                  </p>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      value={adminPassword}
                      onChange={(e) => {
                        setAdminPassword(e.target.value);
                        setPasswordVerified(false);
                        setFormError('');
                      }}
                      placeholder={t.adminPasswordPlaceholder}
                      className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={
                        showAdminPassword
                          ? t.hidePasswordTitle
                          : t.showPasswordTitle
                      }
                    >
                      {showAdminPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isVerifyingPassword || !adminPassword.trim()}
                    onClick={() => {
                      void handleVerifyAdminPassword();
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300 disabled:opacity-50 rounded-xl whitespace-nowrap transition-colors"
                  >
                    {isVerifyingPassword
                      ? t.verifyingPasswordBtn
                      : t.verifyAdminPasswordBtn}
                  </button>
                </div>

                {passwordVerified && (
                  <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminPasswordVerifiedOk}</span>
                  </p>
                )}
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditStep('view')}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingPassword}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-xl transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t.confirmSaveAccountBtn}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Paid Orders & Delivery Status Updater */}
        <div className="lg:col-span-7 bg-white border border-sky-200 rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-slate-900">
            {t.paidOrdersTitle} ({paidOrders.length})
          </h3>

          {paidOrders.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              {t.noPaidOrders}
            </p>
          ) : (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {paidOrders.map((order) => (
                <div
                  key={order.orderId}
                  className="p-3.5 rounded-xl bg-[#F6FBFE] border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs min-w-0">
                    <p className="font-semibold text-slate-900">
                      <span className="font-mono-tabular text-sky-800">
                        #{order.orderId}
                      </span>{' '}
                      · {order.customerName} ({order.customerPhone})
                    </p>
                    <p className="text-slate-600 line-clamp-1">
                      {order.itemsSummary}
                    </p>
                    <p className="text-slate-500">
                      {order.shippingBranch} ·{' '}
                      <strong className="font-mono-tabular text-slate-900">
                        ₭{order.total.toLocaleString('en-US')}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`${t.updateOrderAriaPrefix} ${order.orderId}`}
                      value={order.trackingStatus}
                      onChange={(e) =>
                        onUpdateOrderTrackingStatus(
                          order.orderId,
                          e.target.value as OrderTrackingStatus
                        )
                      }
                      className="px-3 py-2 text-xs font-medium bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                    >
                      <option value="ຮ້ານຄ້າຮັບອໍເດີ້ແລ້ວ">
                        {t.stagePaid}
                      </option>
                      <option value="ກຳລັງກຽມອໍເດີ້">{t.stagePacking}</option>
                      <option value="ກຳລັງຈັດສົ່ງ">{t.stageShipping}</option>
                      <option value="ອໍເດີ້ເຖິງປາຍທາງແລ້ວ">
                        {t.stageDelivered}
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(order)}
                      className="p-2 text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors"
                      title={t.viewReceiptBtn}
                    >
                      <FileText className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
