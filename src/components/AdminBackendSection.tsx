import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  Landmark,
  LogOut,
  Mail,
  RefreshCw,
  Store,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminExpenseRecord,
  AppLanguage,
  BankAccountSettings,
  CustomerProfile,
  OrderRecord,
  OrderTrackingStatus,
  Product,
  StoreProfile,
  WorkspaceConfig,
} from '../types/shop';
import { ADMIN_I18N } from '../i18n/adminTranslations';
import { GoogleSignInButton } from './GoogleSignInButton';
import { AdminOrderLookupTab } from './admin/AdminOrderLookupTab';
import { AdminStoreManagerTab } from './admin/AdminStoreManagerTab';
import { AdminCustomersTab } from './admin/AdminCustomersTab';
import { AdminPaymentsTab } from './admin/AdminPaymentsTab';

type AdminTabId = 'orders' | 'stores' | 'customers' | 'payments' | 'workspace';

interface AdminBackendSectionProps {
  language: AppLanguage;
  // Stores & Products
  stores: StoreProfile[];
  onSaveStore: (store: StoreProfile) => void;
  products: Product[];
  onSaveProductEdit: (product: Product) => void;
  onAddProductToStore: (product: Product) => void;
  // Customers
  registeredCustomers: CustomerProfile[];
  onResetCustomerPassword: (customerId: string, newPassword: string) => void;
  // Orders & Bills
  orders: OrderRecord[];
  onOpenReceipt: (order: OrderRecord) => void;
  onConfirmBankPaymentReceived: (orderId: string) => void;
  onRejectBankPayment: (orderId: string) => void;
  onUpdateOrderTrackingStatus: (orderId: string, status: OrderTrackingStatus) => void;
  onAdminSetOrderOutcome: (
    orderId: string,
    outcome: 'completed' | 'cancelled',
    note?: string
  ) => void;
  // Bank, Income/Expense & Payment Monitor
  bankSettings: BankAccountSettings;
  onSaveBankSettings: (settings: BankAccountSettings) => void;
  adminExpenses: AdminExpenseRecord[];
  onAddAdminExpense: (expense: AdminExpenseRecord) => void;
  onDeleteAdminExpense: (expenseId: string) => void;
  // Google Workspace
  onRequestSyncProductsToSheet: () => void;
  onPullProductsFromSheet: () => Promise<void>;
  googleUser: User | null;
  needsGoogleAuth: boolean;
  isLoggingInGoogle: boolean;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  workspaceConfig: WorkspaceConfig;
  onUpdateNotifyEmail: (email: string) => void;
  onCreateNewSheet: () => Promise<void>;
  onConnectExistingSheet: (rawInput: string) => Promise<void>;
  isSheetBusy: boolean;
  sheetCustomers: Array<{
    customerId: string;
    registeredAt: string;
    fullName: string;
    phone: string;
    otpStatus: string;
  }>;
  onRefreshSheetData: () => Promise<void>;
  workspaceFeedback: { type: 'success' | 'error'; message: string } | null;
}

export const AdminBackendSection: React.FC<AdminBackendSectionProps> = ({
  language,
  stores,
  onSaveStore,
  products,
  onSaveProductEdit,
  onAddProductToStore,
  registeredCustomers,
  onResetCustomerPassword,
  orders,
  onOpenReceipt,
  onConfirmBankPaymentReceived,
  onRejectBankPayment,
  onUpdateOrderTrackingStatus,
  onAdminSetOrderOutcome,
  bankSettings,
  onSaveBankSettings,
  adminExpenses,
  onAddAdminExpense,
  onDeleteAdminExpense,
  onRequestSyncProductsToSheet,
  onPullProductsFromSheet,
  googleUser,
  needsGoogleAuth,
  isLoggingInGoogle,
  onGoogleLogin,
  onGoogleLogout,
  workspaceConfig,
  onUpdateNotifyEmail,
  onCreateNewSheet,
  onConnectExistingSheet,
  isSheetBusy,
  sheetCustomers,
  onRefreshSheetData,
  workspaceFeedback,
}) => {
  const t = ADMIN_I18N[language] || ADMIN_I18N.lo;
  const pendingOrders = orders.filter((o) => o.paymentStatus === 'ລໍຖ້າຊຳລະ');
  const awaitingApprovalOrders = pendingOrders.filter(
    (o) => o.paymentApprovalState !== 'rejected'
  );
  const [activeTab, setActiveTab] = useState<AdminTabId>(() =>
    awaitingApprovalOrders.length > 0 ? 'payments' : 'orders'
  );
  const [orderLookupInitialQuery, setOrderLookupInitialQuery] = useState('');

  // Google Sheet Form
  const [sheetInput, setSheetInput] = useState('');
  const [notifyInput, setNotifyInput] = useState(workspaceConfig.notifyEmail);

  useEffect(() => {
    setNotifyInput(workspaceConfig.notifyEmail);
  }, [workspaceConfig.notifyEmail]);

  const handleJumpToCustomerOrders = (customerQuery: string) => {
    setOrderLookupInitialQuery(customerQuery);
    setActiveTab('orders');
  };

  const adminTabs: Array<{
    id: AdminTabId;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }> = [
    {
      id: 'orders',
      label: t.tabOrders,
      count: orders.length,
      icon: <ClipboardList className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'stores',
      label: t.tabStores,
      count: stores.length,
      icon: <Store className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'customers',
      label: t.tabCustomers,
      count: registeredCustomers.length,
      icon: <Users className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'payments',
      label: t.tabPayments,
      count: pendingOrders.length,
      icon: <Landmark className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'workspace',
      label: t.tabWorkspace,
      icon: <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  return (
    <section id="admin" className="py-8 sm:py-10 bg-[#F6FBFE]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Admin Header + Primary Choice Switcher */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-sky-700 mb-1">
                {t.controlCenterLabel}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-sky-950 tracking-tight">
                {t.controlCenterTitle}
              </h2>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600 font-mono-tabular">
              <span>
                {t.statOrders}: {orders.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.statStores}: {stores.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.statProducts}: {products.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.statMembers}: {registeredCustomers.length}
              </span>
            </div>
          </div>

          {/* Segmented Admin Choice Bar */}
          <div className="flex items-center gap-1.5 p-1.5 bg-[#EAF5FC] border border-sky-200 rounded-2xl overflow-x-auto">
            {adminTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const hasUrgentApprovals =
                tab.id === 'payments' && awaitingApprovalOrders.length > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-sky-950 shadow-xs border border-sky-200'
                      : hasUrgentApprovals
                      ? 'bg-amber-100/90 text-amber-950 border border-amber-300 hover:bg-amber-100'
                      : 'text-slate-600 hover:text-sky-950 hover:bg-white/60'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {hasUrgentApprovals ? (
                    <span className="font-mono-tabular text-[11px] font-extrabold px-1.5 py-0.5 rounded-md bg-rose-600 text-white animate-pulse">
                      {awaitingApprovalOrders.length}
                    </span>
                  ) : (
                    typeof tab.count === 'number' && (
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        ({tab.count})
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* LIVE REAL-TIME ADMIN APPROVAL ALERT BANNER (Visible across ALL Admin tabs whenever a customer opens QR to pay) */}
        {awaitingApprovalOrders.length > 0 && activeTab !== 'payments' && (
          <div
            role="alert"
            className="rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-[#FFFDF4] to-amber-50 p-4 sm:p-5 shadow-sm space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-200/80">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs animate-pulse">
                  <BellRing className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-amber-950 flex flex-wrap items-center gap-2">
                    <span>{t.approvalAlertBannerTitle}</span>
                    <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-500 text-white">
                      {awaitingApprovalOrders.length}
                    </span>
                  </h3>
                  <p className="text-xs text-amber-900/90 mt-0.5 leading-relaxed">
                    {t.approvalAlertBannerSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className="px-3.5 py-2 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap self-start sm:self-center shrink-0"
              >
                {t.openFinanceApprovalTabBtn} →
              </button>
            </div>

            <div className="space-y-2.5">
              {awaitingApprovalOrders.map((order) => (
                <div
                  key={order.orderId}
                  className="bg-white rounded-xl border border-amber-200 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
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
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300">
                        {order.paymentSlipUrl
                          ? t.slipAttachedBadge
                          : t.waitingAdminApprovalBadge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1">
                      {order.itemsSummary}
                    </p>
                    <p className="text-xs text-slate-700">
                      {order.paymentAccountUsed} · {t.amountLabel}:{' '}
                      <strong className="font-mono-tabular text-base text-sky-800">
                        ₭{order.total.toLocaleString('en-US')}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onConfirmBankPaymentReceived(order.orderId)}
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t.approvePaymentBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRejectBankPayment(order.orderId)}
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border-2 border-rose-300 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{t.rejectPaymentBtn}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {workspaceFeedback && (
          <div
            className={`text-xs px-4 py-3 rounded-xl border ${
              workspaceFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {workspaceFeedback.message}
          </div>
        )}

        {/* TAB 1: Product SKU & Customer Order History + Bills + Store Chat + Retroactive Status */}
        {activeTab === 'orders' && (
          <AdminOrderLookupTab
            language={language}
            orders={orders}
            products={products}
            stores={stores}
            initialSearchQuery={orderLookupInitialQuery}
            onOpenReceipt={onOpenReceipt}
            onUpdateOrderTrackingStatus={onUpdateOrderTrackingStatus}
            onAdminSetOrderOutcome={onAdminSetOrderOutcome}
            onConfirmBankPaymentReceived={onConfirmBankPaymentReceived}
          />
        )}

        {/* TAB 2: Store Search + Name/Logo/Promotion Dates + Products/Sizes/Price/Stock/Photos */}
        {activeTab === 'stores' && (
          <AdminStoreManagerTab
            language={language}
            stores={stores}
            products={products}
            onSaveStore={onSaveStore}
            onSaveProductEdit={onSaveProductEdit}
            onAddProductToStore={onAddProductToStore}
          />
        )}

        {/* TAB 3: Registered Customers Directory */}
        {activeTab === 'customers' && (
          <AdminCustomersTab
            language={language}
            customers={registeredCustomers}
            sheetCustomers={sheetCustomers}
            orders={orders}
            onResetCustomerPassword={onResetCustomerPassword}
            onInspectCustomerOrders={handleJumpToCustomerOrders}
          />
        )}

        {/* TAB 4: Income/Expense Summary + Live QR Approval Alerts + Single Receiving Bank Account (1/1) */}
        {activeTab === 'payments' && (
          <AdminPaymentsTab
            language={language}
            bankSettings={bankSettings}
            onSaveBankSettings={onSaveBankSettings}
            orders={orders}
            adminExpenses={adminExpenses}
            onAddAdminExpense={onAddAdminExpense}
            onDeleteAdminExpense={onDeleteAdminExpense}
            onConfirmBankPaymentReceived={onConfirmBankPaymentReceived}
            onRejectBankPayment={onRejectBankPayment}
            onUpdateOrderTrackingStatus={onUpdateOrderTrackingStatus}
            onOpenReceipt={onOpenReceipt}
          />
        )}

        {/* TAB 5: Google Sheets & Gmail Connection */}
        {activeTab === 'workspace' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 bg-white border border-sky-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-sky-100">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {t.workspaceTitle}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {t.workspaceSubtitle}
                  </p>
                </div>
                {!needsGoogleAuth && googleUser && (
                  <button
                    type="button"
                    onClick={onGoogleLogout}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 border border-slate-200 rounded-lg"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.logoutShortBtn}</span>
                  </button>
                )}
              </div>

              {needsGoogleAuth || !googleUser ? (
                <div className="p-5 rounded-2xl bg-[#F6FBFE] border border-sky-100 space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {t.workspaceConnectHint}
                  </p>
                  <GoogleSignInButton
                    onClick={onGoogleLogin}
                    disabled={isLoggingInGoogle}
                    label={isLoggingInGoogle ? t.connectingGoogle : t.signInWithGoogle}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
                    <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="truncate">
                      {t.connectedAs} <strong>{googleUser.email}</strong>
                    </span>
                  </div>

                  {workspaceConfig.spreadsheetId && (
                    <div className="p-3.5 rounded-xl bg-[#F8FCFF] border border-sky-200 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {workspaceConfig.spreadsheetTitle}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-tabular truncate">
                          {workspaceConfig.spreadsheetId}
                        </p>
                      </div>
                      {workspaceConfig.spreadsheetUrl && (
                        <a
                          href={workspaceConfig.spreadsheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          <span>{t.openSheetBtn}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isSheetBusy || needsGoogleAuth || !workspaceConfig.spreadsheetId}
                      onClick={onPullProductsFromSheet}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-900 bg-white hover:bg-sky-50 border border-sky-200 disabled:opacity-50 rounded-xl"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSheetBusy ? 'animate-spin' : ''}`} />
                      <span>{t.pullProductsBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSheetBusy}
                      onClick={onRequestSyncProductsToSheet}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>{t.pushProductsBtn}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={onCreateNewSheet}
                      disabled={isSheetBusy}
                      className="px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-xl whitespace-nowrap"
                    >
                      {isSheetBusy ? t.creatingSheet : t.createNewSheetBtn}
                    </button>

                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        value={sheetInput}
                        onChange={(e) => setSheetInput(e.target.value)}
                        placeholder={t.sheetUrlPlaceholder}
                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-sky-200 rounded-xl"
                      />
                      <button
                        type="button"
                        disabled={isSheetBusy || !sheetInput.trim()}
                        onClick={() => {
                          onConnectExistingSheet(sheetInput);
                          setSheetInput('');
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl"
                      >
                        {t.connectBtn}
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-sky-100 space-y-2">
                    <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-sky-600" />
                      <span>{t.gmailNotifyLabel}</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={notifyInput}
                        onChange={(e) => setNotifyInput(e.target.value)}
                        placeholder={googleUser.email || 'owner@gmail.com'}
                        className="flex-1 px-3 py-2 text-sm bg-white border border-sky-200 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateNotifyEmail(notifyInput.trim())}
                        className="px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl"
                      >
                        {t.saveBtn}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-sky-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {t.sheetCustomersTitle} ({sheetCustomers.length})
                </h3>
                {workspaceConfig.spreadsheetId && !needsGoogleAuth && (
                  <button
                    type="button"
                    onClick={onRefreshSheetData}
                    disabled={isSheetBusy}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSheetBusy ? 'animate-spin' : ''}`} />
                    <span>{t.reloadBtn}</span>
                  </button>
                )}
              </div>

              {sheetCustomers.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  {t.noSheetCustomers}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6FBFE] text-slate-600 border-b border-sky-100">
                      <tr>
                        <th className="px-3 py-2.5">{t.colCode}</th>
                        <th className="px-3 py-2.5">{t.colCustomerName}</th>
                        <th className="px-3 py-2.5">{t.colPhone}</th>
                        <th className="px-3 py-2.5">{t.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-50">
                      {sheetCustomers.map((c, idx) => (
                        <tr key={`${c.customerId}-${idx}`}>
                          <td className="px-3 py-2.5 font-mono-tabular font-semibold text-sky-800">
                            {c.customerId}
                          </td>
                          <td className="px-3 py-2.5 text-slate-900">{c.fullName}</td>
                          <td className="px-3 py-2.5 font-mono-tabular text-slate-700">
                            {c.phone}
                          </td>
                          <td className="px-3 py-2.5 text-emerald-700">{c.otpStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
