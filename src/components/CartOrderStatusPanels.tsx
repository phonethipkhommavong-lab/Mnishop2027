import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Package,
  QrCode,
  ReceiptText,
  Send,
  Star,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  CartHubTab,
  OrderFulfillmentStage,
  OrderRecord,
} from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { getCarrierInfoByNameOrId } from '../data/laoShipping';
import { SYSTEM_FEE_PER_ITEM } from '../data/pricing';
import { BankLogo, CUSTOMER_BANK_OPTIONS } from './BankLogos';
import { useCurrency } from '../context/CurrencyContext';

export function resolveOrderStage(order: OrderRecord): OrderFulfillmentStage {
  if (order.fulfillmentStage) return order.fulfillmentStage;
  if (order.paymentStatus === 'ຍົກເລີກແລ້ວ') return 'cancelled';
  if (order.paymentStatus !== 'ຈ່າຍແລ້ວ') return 'pending_payment';
  if (order.trackingStatus === 'ອໍເດີ້ເຖິງປາຍທາງແລ້ວ') return 'delivered';
  if (order.trackingStatus === 'ກຳລັງຢູ່ໃນການຈັດສົ່ງ') return 'shipping';
  if (
    order.trackingStatus === 'ກຳລັງກຽມອໍເດີ້' ||
    order.trackingStatus === 'ຝາກອໍເດີ້ແລ້ວ'
  ) {
    return 'packing';
  }
  return 'paid';
}

/**
 * Custom-designed professional vector logos for the 5 Cart & Order Tracking menus:
 * 1. ตะกร้า (Cart)
 * 2. การชำระเงิน (Payment)
 * 3. การแพ็คของ (Packing)
 * 4. อยู่ในการจัดส่ง (In Delivery)
 * 5. ประวัติการสั่งซื้อ (Order History)
 */
export const OrderTabLogo: React.FC<{
  tab: CartHubTab;
  active: boolean;
}> = ({ tab, active }) => {
  if (tab === 'cart') {
    return (
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-xs ${
          active
            ? 'bg-gradient-to-br from-sky-500 to-blue-600 text-white ring-2 ring-sky-200'
            : 'bg-sky-50 text-sky-700 border border-sky-200'
        }`}
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
          <path
            d="M4.5 6.5H7.2L9.6 17.2C9.8 18.1 10.6 18.8 11.5 18.8H20.8C21.7 18.8 22.5 18.2 22.7 17.3L24.2 10.5H8.3"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="22.5" r="1.75" fill="currentColor" />
          <circle cx="20.2" cy="22.5" r="1.75" fill="currentColor" />
          <path
            d="M14.2 13.8H18.4"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      </span>
    );
  }

  if (tab === 'payment') {
    return (
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-xs ${
          active
            ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white ring-2 ring-emerald-200'
            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
        }`}
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="6.5"
            width="20"
            height="15"
            rx="3.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M4.5 11.2H23.5" stroke="currentColor" strokeWidth="2" />
          <rect
            x="7.5"
            y="14.5"
            width="5"
            height="3.2"
            rx="0.9"
            fill="currentColor"
            opacity="0.9"
          />
          <circle cx="19.2" cy="16.2" r="2.2" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M18.3 16.2L19 16.9L20.3 15.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (tab === 'packing') {
    return (
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-xs ${
          active
            ? 'bg-gradient-to-br from-indigo-500 to-sky-600 text-white ring-2 ring-indigo-200'
            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
        }`}
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
          <path
            d="M14 4.2L22.5 8.8V19.2L14 23.8L5.5 19.2V8.8L14 4.2Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M5.8 9L14 13.5L22.2 9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M14 13.5V23.4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M9.7 6.6L18.2 11.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      </span>
    );
  }

  if (tab === 'shipping') {
    return (
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-xs ${
          active
            ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white ring-2 ring-orange-200'
            : 'bg-orange-50 text-orange-700 border border-orange-200'
        }`}
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
          <path
            d="M4.5 8.5H16.5V18.5H4.5V8.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M16.5 11.5H20.8L23.5 14.5V18.5H16.5V11.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="8.8" cy="20.2" r="2.2" fill="white" stroke="currentColor" strokeWidth="2" />
          <circle cx="20" cy="20.2" r="2.2" fill="white" stroke="currentColor" strokeWidth="2" />
          <path
            d="M2.5 12H6.5M3.5 15H6"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shadow-xs ${
        active
          ? 'bg-gradient-to-br from-slate-700 to-sky-800 text-white ring-2 ring-sky-200'
          : 'bg-slate-100 text-slate-700 border border-slate-200'
      }`}
    >
      <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
        <path
          d="M7 4.8H18.5L21 7.3V23.2L18.4 21.5L15.8 23.2L13.2 21.5L10.6 23.2L7 21.5V4.8Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M10.2 10.5H17.5M10.2 14H15.2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M10.2 17.5L12 19.1L15.6 15.8"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

interface CartHubTabsBarProps {
  activeTab: CartHubTab;
  onChangeTab: (tab: CartHubTab) => void;
  language: AppLanguage;
  counts: Record<CartHubTab, number>;
}

export const CartHubTabsBar: React.FC<CartHubTabsBarProps> = ({
  activeTab,
  onChangeTab,
  language,
  counts,
}) => {
  const t = TRANSLATIONS[language];
  const tabs: Array<{ id: CartHubTab; label: string }> = [
    { id: 'cart', label: t.tabCart },
    { id: 'payment', label: t.tabPayment },
    { id: 'packing', label: t.tabPacking },
    { id: 'shipping', label: t.tabShipping },
    { id: 'history', label: t.tabHistory },
  ];

  return (
    <div
      className="px-2.5 sm:px-4 py-2.5 border-b border-sky-100 bg-gradient-to-b from-[#F4FAFF] to-white shrink-0"
      role="tablist"
      aria-label="Cart and order tracking navigation"
    >
      <div className="grid grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const badgeCount = counts[tab.id] || 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeTab(tab.id)}
              className={`relative flex flex-col items-center justify-start gap-1 py-1.5 px-1 rounded-xl transition-all ${
                isActive
                  ? 'bg-sky-100/80 shadow-xs'
                  : 'hover:bg-sky-50/70'
              }`}
            >
              <div className="relative">
                <OrderTabLogo tab={tab.id} active={isActive} />
                {badgeCount > 0 && (
                  <span
                    key={`${tab.id}-${badgeCount}`}
                    className={`absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow-xs border border-white animate-cart-pop ${
                      tab.id === 'shipping'
                        ? 'bg-orange-500 text-white'
                        : tab.id === 'history'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-tight text-center font-bold line-clamp-2 ${
                  isActive ? 'text-sky-900' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </span>
              {isActive && (
                <span className="w-6 h-0.5 rounded-full bg-sky-600 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OrderStatusBadgeProps {
  stage: OrderFulfillmentStage;
  language: AppLanguage;
  paymentApprovalState?: 'waiting' | 'approved' | 'rejected';
}

/**
 * Mandatory Color-Coded Status Badges:
 * 1. pending_payment -> Yellow (รอการชำระ) or Rose-Red if rejected (ยังไม่ได้รับยอด)
 * 2. paid / packing  -> Green (ชำระสำเร็จ) [+ packing sub-tag when packing]
 * 3. shipping        -> Orange (อยู่ในการจัดส่ง)
 * 4. delivered       -> Green (การจัดส่งสำเร็จ)
 */
const OrderStatusBadge: React.FC<OrderStatusBadgeProps> = ({
  stage,
  language,
  paymentApprovalState,
}) => {
  const t = TRANSLATIONS[language];

  if (stage === 'pending_payment') {
    if (paymentApprovalState === 'rejected') {
      const notReceivedText =
        language === 'th'
          ? 'ยังไม่ได้รับยอด'
          : language === 'en'
          ? 'Not Received'
          : language === 'zh'
          ? '未收到款'
          : 'ຍັງບໍ່ໄດ້ຮັບຍອດ';
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shrink-0">
          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>{notReceivedText}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
        <span>{t.statusPendingPayment}</span>
      </span>
    );
  }

  if (stage === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
        <span className="w-2 h-2 rounded-full bg-emerald-500" />
        <span>{t.statusPaidSuccess}</span>
      </span>
    );
  }

  if (stage === 'packing') {
    return (
      <div className="inline-flex flex-wrap items-center justify-end gap-1">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>{t.statusPaidSuccess}</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 shrink-0">
          <Package className="w-3 h-3 shrink-0" />
          <span>{t.statusPackingSub}</span>
        </span>
      </div>
    );
  }

  if (stage === 'shipping') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-orange-100 text-orange-800 border border-orange-300 shrink-0">
        <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
        <span>{t.statusInDelivery}</span>
      </span>
    );
  }

  if (stage === 'cancelled') {
    const cancelText =
      language === 'th'
        ? 'ยกเลิกแล้ว'
        : language === 'en'
        ? 'Cancelled'
        : language === 'zh'
        ? '已取消'
        : 'ຍົກເລີກແລ້ວ';
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shrink-0">
        <X className="w-3.5 h-3.5 text-rose-600 shrink-0" />
        <span>{cancelText}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      <span>{t.statusDeliveredSuccess}</span>
    </span>
  );
};

interface CartOrderStatusPanelsProps {
  activeTab: Exclude<CartHubTab, 'cart'>;
  orders: OrderRecord[];
  language: AppLanguage;
  onResumePendingOrder: (orderId: string) => void;
  onCancelPendingOrder: (orderId: string) => void;
  onConfirmOrderReceived: (orderId: string) => void;
  onSubmitOrderReview: (orderId: string, rating: number, comment: string) => void;
  onOpenReceipt: (order: OrderRecord) => void;
  onGoToCart: () => void;
}

function getOrderEpochMs(order: OrderRecord): number {
  if (typeof order.orderTimestamp === 'number' && !Number.isNaN(order.orderTimestamp)) {
    return order.orderTimestamp;
  }
  const parsed = Date.parse(order.orderDate);
  if (!Number.isNaN(parsed)) return parsed;
  return Date.now();
}

function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CartOrderStatusPanels: React.FC<CartOrderStatusPanelsProps> = ({
  activeTab,
  orders,
  language,
  onResumePendingOrder,
  onCancelPendingOrder,
  onConfirmOrderReceived,
  onSubmitOrderReview,
  onOpenReceipt,
  onGoToCart,
}) => {
  const t = TRANSLATIONS[language];
  const { formatPrice } = useCurrency();
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<string, { rating: number; comment: string }>
  >({});

  // History date range filter state
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [activePreset, setActivePreset] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (activeTab !== 'payment') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  const stageOrders = useMemo(() => {
    return orders.filter((order) => {
      const st = resolveOrderStage(order);
      if (activeTab === 'payment') {
        return st === 'pending_payment' || st === 'paid';
      }
      if (activeTab === 'packing') return st === 'packing';
      if (activeTab === 'shipping') return st === 'shipping';
      return st === 'delivered' || st === 'cancelled';
    });
  }, [orders, activeTab]);

  const filteredHistoryOrders = useMemo(() => {
    if (activeTab !== 'history') return stageOrders;
    return stageOrders.filter((order) => {
      const ts = getOrderEpochMs(order);
      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00`).getTime();
        if (!Number.isNaN(start) && ts < start) return false;
      }
      if (toDate) {
        const end = new Date(`${toDate}T23:59:59.999`).getTime();
        if (!Number.isNaN(end) && ts > end) return false;
      }
      return true;
    });
  }, [activeTab, stageOrders, fromDate, toDate]);

  const displayedOrders =
    activeTab === 'history' ? filteredHistoryOrders : stageOrders;

  const applyDatePreset = (preset: 'all' | 'today' | '7d' | '30d') => {
    setActivePreset(preset);
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      return;
    }
    const now = new Date();
    const todayStr = toLocalDateInputValue(now);
    if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
      return;
    }
    const past = new Date(now);
    past.setDate(now.getDate() - (preset === '7d' ? 6 : 29));
    setFromDate(toLocalDateInputValue(past));
    setToDate(todayStr);
  };

  const toggleExpanded = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const getDraft = (orderId: string) =>
    reviewDrafts[orderId] || { rating: 0, comment: '' };

  const setDraftRating = (orderId: string, star: number) => {
    setReviewDrafts((prev) => {
      const current = prev[orderId] || { rating: 0, comment: '' };
      return {
        ...prev,
        [orderId]: {
          ...current,
          rating: current.rating === star ? 0 : star,
        },
      };
    });
  };

  const setDraftComment = (orderId: string, comment: string) => {
    setReviewDrafts((prev) => ({
      ...prev,
      [orderId]: { ...(prev[orderId] || { rating: 0, comment: '' }), comment },
    }));
  };

  const emptyLabel =
    activeTab === 'payment'
      ? t.emptyPaymentTab
      : activeTab === 'packing'
      ? t.emptyPackingTab
      : activeTab === 'shipping'
      ? t.emptyShippingTab
      : t.emptyHistoryTab;

  return (
    <div className="space-y-3">
      {/* Date Range Filter for Order History (Permanent Archive) */}
      {activeTab === 'history' && (
        <div className="p-3 rounded-2xl bg-[#F4FAFF] border border-sky-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-950">
              <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>{t.tabHistory}</span>
              <span className="font-mono-tabular text-[11px] font-semibold text-sky-700 bg-white border border-sky-200 px-2 py-0.5 rounded-md">
                {filteredHistoryOrders.length}/{stageOrders.length}
              </span>
            </div>

            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => applyDatePreset('all')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
              >
                <X className="w-3 h-3" />
                <span>{t.historyClearFilter}</span>
              </button>
            )}
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: t.historyFilterAll },
                { id: 'today', label: t.historyFilterToday },
                { id: '7d', label: t.historyFilter7Days },
                { id: '30d', label: t.historyFilter30Days },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyDatePreset(p.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  activePreset === p.id
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Exact From Date -> To Date Picker */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[10px] font-semibold text-slate-500 mb-1">
                {t.historyFilterFrom}
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setActivePreset('custom');
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="block">
              <span className="block text-[10px] font-semibold text-slate-500 mb-1">
                {t.historyFilterTo}
              </span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setActivePreset('custom');
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-sky-200 rounded-lg focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>
        </div>
      )}

      {/* Empty State */}
      {displayedOrders.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl bg-[#F8FCFF] border border-sky-100 text-center space-y-3">
          <div className="mx-auto w-12 h-12 flex items-center justify-center">
            <OrderTabLogo tab={activeTab} active={false} />
          </div>
          <p className="text-sm font-bold text-slate-800">{emptyLabel}</p>
          <button
            type="button"
            onClick={onGoToCart}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors"
          >
            <span>{t.tabCart}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col space-y-3">
          {displayedOrders.map((order) => {
            const stage = resolveOrderStage(order);
            const carrierInfo = getCarrierInfoByNameOrId(
              order.carrierId,
              order.shippingBranch
            );
            const bankInfo = CUSTOMER_BANK_OPTIONS.find(
              (b) => b.id === order.paymentMethod
            );
            const isExpanded = Boolean(expandedOrderIds[order.orderId]);
            const totalUnits = order.items.reduce(
              (sum, item) => sum + item.quantity,
              0
            );
            const computedSystemFee =
              typeof order.systemFee === 'number'
                ? order.systemFee
                : totalUnits * SYSTEM_FEE_PER_ITEM;
            const fullAddress = [
              order.province,
              order.district,
              order.branchName || order.addressDetail,
            ]
              .filter(Boolean)
              .join(' · ');

            const draft = getDraft(order.orderId);

            return (
              <div
                key={order.orderId}
                className="rounded-2xl border border-sky-200 bg-white overflow-hidden shadow-xs"
              >
                {/* Row Header: Bill ID + Time + Mandatory Color Status Badge */}
                <div className="px-3 py-2.5 bg-[#F8FCFF] border-b border-sky-100 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-tabular text-xs font-extrabold text-sky-950">
                        #{order.orderId}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono-tabular">
                        · {totalUnits} {t.itemsUnit}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-sky-500 shrink-0" />
                      <span>{order.paidAt || order.orderDate}</span>
                    </p>
                  </div>

                  <OrderStatusBadge
                    stage={stage}
                    language={language}
                    paymentApprovalState={order.paymentApprovalState}
                  />
                </div>

                {/* Compact Vertical Product Rows (Uncropped Thumbnails + Full Visibility) */}
                <div className="divide-y divide-slate-100 px-3">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.orderId}-${item.productId}-${idx}`}
                      className="py-2 flex items-center gap-2.5"
                    >
                      <div className="w-11 h-11 rounded-lg bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-sky-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 leading-snug break-words">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-snug break-words">
                          {item.variant} · ×{item.quantity}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-slate-900 whitespace-nowrap shrink-0">
                        {formatPrice(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Shipping + Total Summary Strip */}
                <div className="px-3 py-2 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 text-slate-600">
                    {carrierInfo ? (
                      <>
                        <img
                          src={carrierInfo.logoUrl}
                          alt={carrierInfo.labels[language]}
                          className="w-5 h-5 rounded bg-white p-0.5 border border-red-100 object-contain shrink-0"
                        />
                        <span className="text-[11px] font-semibold text-red-800 truncate">
                          {carrierInfo.labels[language]}
                        </span>
                      </>
                    ) : (
                      <>
                        <Truck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="text-[11px] truncate">
                          {order.shippingBranch}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-500 mr-1.5">
                      {t.grandTotalLabel}
                    </span>
                    <span className="font-mono-tabular text-sm font-extrabold text-sky-700">
                      {formatPrice(order.total)}
                    </span>
                  </div>
                </div>

                {/* Expandable Full Permanent Order & Bill Details (especially rich in History) */}
                {isExpanded && (
                  <div className="px-3 py-2.5 bg-[#F8FCFF] border-t border-sky-100 space-y-2 text-[11px] text-slate-700">
                    <div className="grid grid-cols-1 gap-1">
                      <p>
                        <strong className="text-slate-900">{t.orderTimeLabel}:</strong>{' '}
                        <span className="font-mono-tabular">{order.orderDate}</span>
                      </p>
                      {order.paidAt && (
                        <p>
                          <strong className="text-slate-900">{t.paidAtLabel}:</strong>{' '}
                          <span className="font-mono-tabular">{order.paidAt}</span>
                        </p>
                      )}
                      {order.deliveredAt && (
                        <p>
                          <strong className="text-emerald-800">{t.deliveredAtLabel}:</strong>{' '}
                          <span className="font-mono-tabular text-emerald-900">
                            {order.deliveredAt}
                          </span>
                        </p>
                      )}
                      <p className="flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-slate-900">{t.addressLabel}:</strong>{' '}
                          {fullAddress || order.shippingBranch}
                        </span>
                      </p>
                      <p>
                        <strong className="text-slate-900">{t.recipientLabel}:</strong>{' '}
                        {order.customerName} ({order.customerPhone})
                      </p>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <BankLogo bankId={order.paymentMethod} className="w-4 h-4" />
                        <span className="font-semibold text-slate-800">
                          {bankInfo?.shortName || order.paymentMethodLabel}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-sky-100 space-y-0.5">
                      <div className="flex justify-between">
                        <span>{t.subtotalLabel}</span>
                        <span className="font-mono-tabular">
                          {formatPrice(order.subtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t.systemFeeLabel}</span>
                        <span className="font-mono-tabular">
                          {formatPrice(computedSystemFee)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t.shippingFeeLabel}</span>
                        <span className="font-mono-tabular">
                          {formatPrice(order.shippingFee)}
                        </span>
                      </div>
                      <div className="flex justify-between font-bold text-sky-950 pt-1 border-t border-sky-100">
                        <span>{t.grandTotalLabel}</span>
                        <span className="font-mono-tabular text-sky-700">
                          {formatPrice(order.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Stage-Specific Actions (Strictly Customer-Allowed Actions Only) */}
                <div className="px-3 py-2.5 border-t border-sky-100 bg-white space-y-2.5">
                  {stage === 'pending_payment' && (
                    <div className="space-y-2">
                      {order.paymentApprovalState === 'rejected' ? (
                        <div
                          role="alert"
                          className="px-3 py-2.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-xs text-rose-900 space-y-0.5"
                        >
                          <p className="font-extrabold flex items-center gap-1.5 text-rose-950">
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>
                              {language === 'th'
                                ? 'ยังไม่ได้รับยอดเงิน'
                                : language === 'en'
                                ? 'Payment Not Received Yet'
                                : language === 'zh'
                                ? '尚未收到付款金额'
                                : 'ຍັງບໍ່ໄດ້ຮັບຍອດເງິນ'}
                            </span>
                          </p>
                          <p className="text-[11px] text-rose-800 leading-relaxed">
                            {language === 'th'
                              ? 'แอดมินตรวจสอบแล้วพบว่ายังไม่ได้รับยอดโอน กรุณากดเปิด QR เพื่อโอนเงินหรือแนบสลิปยืนยันอีกครั้ง'
                              : language === 'en'
                              ? 'Admin checked and has not received your transfer yet. Open QR to pay or attach your slip.'
                              : language === 'zh'
                              ? '管理员核验暂未收到您的转账，请打开二维码重新支付或上传转账凭证。'
                              : 'ແອັດມິນກວດສອບແລ້ວພົບວ່າຍັງບໍ່ໄດ້ຮັບຍອດໂອນ ກະລຸນາກົດເປີດ QR ເພື່ອໂອນເງິນ ຫຼື ແນບສະລິບຢືນຢັນອີກຄັ້ງ'}
                          </p>
                        </div>
                      ) : !order.paymentSlipUrl ? (
                        (() => {
                          const expiresAt =
                            order.paymentExpiresAt ||
                            (order.orderTimestamp
                              ? order.orderTimestamp + 5 * 60 * 1000
                              : nowMs + 5 * 60 * 1000);
                          const secsLeft = Math.max(
                            0,
                            Math.ceil((expiresAt - nowMs) / 1000)
                          );
                          const mm = String(Math.floor(secsLeft / 60)).padStart(2, '0');
                          const ss = String(secsLeft % 60).padStart(2, '0');
                          return (
                            <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>
                                  {language === 'th'
                                    ? 'หากไม่ชำระภายใน 5 นาที ออเดอร์จะหายอัตโนมัติ'
                                    : language === 'lo'
                                    ? 'ຫາກບໍ່ຊຳລະພາຍໃນ 5 ນາທີ ອໍເດີ້ຈະຫາຍອັດຕະໂນມັດ'
                                    : language === 'zh'
                                    ? '若 5 分钟内未付款订单将自动取消'
                                    : 'Auto-cancels if unpaid within 5 min'}
                                </span>
                              </span>
                              <span
                                className={`font-mono-tabular font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                                  secsLeft <= 60
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {mm}:{ss}
                              </span>
                            </div>
                          );
                        })()
                      ) : (
                        <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-center justify-between gap-2">
                          <span>
                            {language === 'th'
                              ? 'ส่งหลักฐานโอนเงินแล้ว · รอแอดมินตรวจสอบยอดเงิน'
                              : language === 'lo'
                              ? 'ສົ່ງຫຼັກຖານໂອນເງິນແລ້ວ · ລໍຖ້າແອັດມິນກວດສອບຍອດເງິນ'
                              : language === 'zh'
                              ? '已上传转账凭证 · 等待管理员核验'
                              : 'Payment slip submitted · Awaiting store verification'}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onResumePendingOrder(order.orderId)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 rounded-xl transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.continuePayBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelPendingOrder(order.orderId)}
                          className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors"
                        >
                          {t.cancelPaymentBtn}
                        </button>
                      </div>
                    </div>
                  )}

                  {stage === 'paid' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-emerald-800">
                        {language === 'th'
                          ? 'ชำระเงินเรียบร้อย · รอร้านค้าดำเนินการแพ็คสินค้า'
                          : language === 'lo'
                          ? 'ຊຳລະເງິນສຳເລັດ · ລໍຖ້າຮ້ານຄ້າດຳເນີນການແພັກສິນຄ້າ'
                          : language === 'zh'
                          ? '已付款成功 · 等待商家打包发货'
                          : 'Paid · Waiting for store to pack your order'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors shrink-0"
                      >
                        <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.viewReceiptBtn}</span>
                      </button>
                    </div>
                  )}

                  {stage === 'packing' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-indigo-800">
                        {language === 'th'
                          ? 'ร้านค้ากำลังแพ็คสินค้าและเตรียมส่งมอบให้ขนส่ง'
                          : language === 'lo'
                          ? 'ຮ້ານຄ້າກຳລັງແພັກສິນຄ້າ ແລະ ກຽມສົ່ງມອບໃຫ້ຂົນສົ່ງ'
                          : language === 'zh'
                          ? '商家正在打包商品并准备交付物流'
                          : 'Store is packing your items for shipment'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors shrink-0"
                      >
                        <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.viewReceiptBtn}</span>
                      </button>
                    </div>
                  )}

                  {stage === 'shipping' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="px-3 py-2 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.viewReceiptBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirmOrderReceived(order.orderId)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{t.confirmReceivedBtn}</span>
                      </button>
                    </div>
                  )}

                  {stage === 'delivered' && (
                    <div className="space-y-2.5">
                      {/* Permanent Details Toggle + Official Bill Button */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleExpanded(order.orderId)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.hideDetailsBtn}</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.viewBillDetailsBtn}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                        >
                          <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.viewReceiptBtn}</span>
                        </button>
                      </div>

                      {/* Optional Flexible Star Rating (0-5) & Optional Comment Review */}
                      {order.review ? (
                        <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {order.review.rating > 0 && (
                                <div className="flex items-center gap-0.5 mr-1">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      className={`w-3.5 h-3.5 ${
                                        star <= order.review!.rating
                                          ? 'text-amber-400 fill-amber-400'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  ))}
                                </div>
                              )}
                              <span className="text-[11px] font-bold text-emerald-800">
                                {t.reviewedBadge}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono-tabular">
                              {order.review.reviewedAt}
                            </span>
                          </div>
                          {order.review.comment && (
                            <p className="text-xs text-slate-700 leading-relaxed break-words">
                              “{order.review.comment}”
                            </p>
                          )}
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const trimmed = draft.comment.trim();
                            if (draft.rating === 0 && !trimmed) return;
                            onSubmitOrderReview(
                              order.orderId,
                              draft.rating,
                              trimmed
                            );
                          }}
                          className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-amber-950">
                              {t.rateAndReviewTitle}
                            </span>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setDraftRating(order.orderId, star)}
                                  aria-label={`${star} stars`}
                                  className="p-0.5 hover:scale-110 transition-transform"
                                >
                                  <Star
                                    className={`w-4 h-4 ${
                                      star <= draft.rating
                                        ? 'text-amber-400 fill-amber-400'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draft.comment}
                              onChange={(e) =>
                                setDraftComment(order.orderId, e.target.value)
                              }
                              placeholder={t.reviewPlaceholder}
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-amber-200 rounded-lg focus:outline-none focus:border-amber-500"
                            />
                            <button
                              type="submit"
                              disabled={draft.rating === 0 && !draft.comment.trim()}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors shrink-0"
                            >
                              <Send className="w-3 h-3" />
                              <span>{t.submitReviewBtn}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
