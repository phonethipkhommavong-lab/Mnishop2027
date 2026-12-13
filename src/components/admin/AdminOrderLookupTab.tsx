import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Package,
  ReceiptText,
  RotateCcw,
  Search,
  Send,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  OrderFulfillmentStage,
  OrderRecord,
  OrderTrackingStatus,
  Product,
  StoreChatMessage,
  StoreProfile,
} from '../../types/shop';
import { ORDER_TRACKING_STEPS } from '../../data/products';
import { getProductStoreMeta } from '../../data/storeReviews';
import { ADMIN_I18N } from '../../i18n/adminTranslations';
import { resolveOrderStage } from '../CartOrderStatusPanels';
import { useCurrency } from '../../context/CurrencyContext';
import {
  appendStoreChatMessage,
  formatChatTimeLabel,
  readStoreChatMessages,
  STORE_CHAT_UPDATED_EVENT,
} from '../../utils/storeChatStorage';

interface AdminOrderLookupTabProps {
  language: AppLanguage;
  orders: OrderRecord[];
  products: Product[];
  stores: StoreProfile[];
  initialSearchQuery?: string;
  onOpenReceipt: (order: OrderRecord) => void;
  onUpdateOrderTrackingStatus: (orderId: string, status: OrderTrackingStatus) => void;
  onAdminSetOrderOutcome: (
    orderId: string,
    outcome: 'completed' | 'cancelled',
    note?: string
  ) => void;
  onConfirmBankPaymentReceived: (orderId: string) => void;
}

type StatusFilter = 'all' | 'pending' | 'active' | 'completed' | 'cancelled';

export const AdminOrderLookupTab: React.FC<AdminOrderLookupTabProps> = ({
  language,
  orders,
  products,
  stores,
  initialSearchQuery = '',
  onOpenReceipt,
  onUpdateOrderTrackingStatus,
  onAdminSetOrderOutcome,
  onConfirmBankPaymentReceived,
}) => {
  const t = ADMIN_I18N[language] || ADMIN_I18N.lo;
  const { formatPrice } = useCurrency();
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [chatMessages, setChatMessages] = useState<StoreChatMessage[]>(readStoreChatMessages);
  const [activeChatOrder, setActiveChatOrder] = useState<OrderRecord | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    const syncChats = () => setChatMessages(readStoreChatMessages());
    window.addEventListener(STORE_CHAT_UPDATED_EVENT, syncChats);
    window.addEventListener('storage', syncChats);
    return () => {
      window.removeEventListener(STORE_CHAT_UPDATED_EVENT, syncChats);
      window.removeEventListener('storage', syncChats);
    };
  }, []);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const resolveOrderStoreNames = (order: OrderRecord): string[] => {
    const names = new Set<string>();
    order.items.forEach((item) => {
      if (item.storeName) {
        names.add(item.storeName);
        return;
      }
      const matchedProduct =
        productMap.get(item.productId) ||
        products.find((p) => p.sku.toLowerCase() === item.sku.toLowerCase());
      if (matchedProduct) {
        const meta = getProductStoreMeta(matchedProduct, language, stores);
        names.add(meta.storeName);
      } else {
        names.add('Mini Shop');
      }
    });
    return names.size > 0 ? Array.from(names) : ['Mini Shop'];
  };

  const getMessagesForOrder = (order: OrderRecord): StoreChatMessage[] => {
    const cleanPhone = order.customerPhone.replace(/\D/g, '');
    return chatMessages.filter((msg) => {
      if (msg.orderId && msg.orderId === order.orderId) return true;
      if (msg.customerId && msg.customerId === order.customerId) return true;
      if (msg.customerPhone && cleanPhone && msg.customerPhone.replace(/\D/g, '') === cleanPhone) {
        return true;
      }
      if (!msg.customerId && !msg.customerPhone && !msg.orderId) return true;
      return false;
    });
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => (b.orderTimestamp || 0) - (a.orderTimestamp || 0))
      .filter((order) => {
        const stage: OrderFulfillmentStage = resolveOrderStage(order);
        if (statusFilter === 'pending' && stage !== 'pending_payment') return false;
        if (
          statusFilter === 'active' &&
          stage !== 'paid' &&
          stage !== 'packing' &&
          stage !== 'shipping'
        ) {
          return false;
        }
        if (statusFilter === 'completed' && stage !== 'delivered') return false;
        if (statusFilter === 'cancelled' && stage !== 'cancelled') return false;

        if (!q) return true;
        const storeNames = resolveOrderStoreNames(order).join(' ').toLowerCase();
        const itemMatch = order.items.some(
          (item) =>
            item.sku.toLowerCase().includes(q) ||
            item.productId.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q)
        );
        return (
          itemMatch ||
          order.orderId.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.customerId.toLowerCase().includes(q) ||
          storeNames.includes(q)
        );
      });
  }, [orders, searchQuery, statusFilter, products, stores, language]);

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    orders.forEach((o) => {
      const st = resolveOrderStage(o);
      if (st === 'pending_payment') pending += 1;
      else if (st === 'delivered') completed += 1;
      else if (st === 'cancelled') cancelled += 1;
      else active += 1;
    });
    return { all: orders.length, pending, active, completed, cancelled };
  }, [orders]);

  const handleSendAdminChatReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatOrder) return;
    const trimmed = adminReplyText.trim();
    if (!trimmed) return;
    const primaryStore = resolveOrderStoreNames(activeChatOrder)[0] || 'Mini Shop Admin';
    const nextMsg: StoreChatMessage = {
      id: `chat-${Date.now()}-admin`,
      sender: 'store',
      text: trimmed,
      timeLabel: formatChatTimeLabel(),
      timestamp: Date.now(),
      customerId: activeChatOrder.customerId,
      customerName: activeChatOrder.customerName,
      customerPhone: activeChatOrder.customerPhone,
      storeName: primaryStore,
      orderId: activeChatOrder.orderId,
    };
    const updated = appendStoreChatMessage(nextMsg);
    setChatMessages(updated);
    setAdminReplyText('');
  };

  const renderStageText = (stage: OrderFulfillmentStage) => {
    switch (stage) {
      case 'pending_payment':
        return { label: t.stagePending, cls: 'text-amber-700 bg-amber-50 border-amber-200' };
      case 'paid':
        return { label: t.stagePaid, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
      case 'packing':
        return { label: t.stagePacking, cls: 'text-indigo-700 bg-indigo-50 border-indigo-200' };
      case 'shipping':
        return { label: t.stageShipping, cls: 'text-orange-700 bg-orange-50 border-orange-200' };
      case 'delivered':
        return { label: t.stageDelivered, cls: 'text-emerald-800 bg-emerald-50 border-emerald-300' };
      case 'cancelled':
        return { label: t.stageCancelled, cls: 'text-rose-800 bg-rose-50 border-rose-300' };
    }
  };

  const activeChatList = activeChatOrder ? getMessagesForOrder(activeChatOrder) : [];

  return (
    <div className="space-y-6">
      {/* Search & Status Filters Bar */}
      <div className="bg-white border border-sky-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t.orderSearchTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.orderSearchSubtitle}
            </p>
          </div>

          <div className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap shrink-0">
            {t.orderSummaryAll} {orders.length} · {t.orderSummaryDone} {counts.completed} ·{' '}
            {t.orderSummaryCancelled} {counts.cancelled}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.orderSearchPlaceholder}
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-[#F8FCFF] border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearchAria}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Segmented Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto shrink-0">
            {(
              [
                { id: 'all', label: `${t.filterAll} (${counts.all})` },
                { id: 'pending', label: `${t.filterPending} (${counts.pending})` },
                { id: 'active', label: `${t.filterActive} (${counts.active})` },
                { id: 'completed', label: `${t.filterCompleted} (${counts.completed})` },
                { id: 'cancelled', label: `${t.filterCancelled} (${counts.cancelled})` },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-sky-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-sky-100 rounded-2xl p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-sky-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            {orders.length === 0 ? t.noOrdersYet : t.noOrdersMatched}
          </p>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.showAllOrdersBtn}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const stage = resolveOrderStage(order);
            const stageInfo = renderStageText(stage);
            const storeNames = resolveOrderStoreNames(order);
            const totalQty = order.items.reduce((sum, i) => sum + i.quantity, 0);
            const orderChats = getMessagesForOrder(order);
            const noteVal = noteInputs[order.orderId] ?? order.adminStatusNote ?? '';

            return (
              <div
                key={order.orderId}
                className="bg-white border border-sky-200 rounded-2xl overflow-hidden"
              >
                {/* Header Summary Row */}
                <div className="px-5 py-3.5 bg-[#F8FCFF] border-b border-sky-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    <span className="font-mono-tabular text-sm font-extrabold text-sky-950">
                      #{order.orderId}
                    </span>
                    <span className="text-xs text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-semibold text-slate-800">
                      {order.customerName}
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-600">
                      ({order.customerPhone} · ID: {order.customerId})
                    </span>
                    <span className="text-xs text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-mono-tabular">
                      <Clock className="w-3.5 h-3.5 text-sky-600" />
                      {order.paidAt || order.orderDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${stageInfo.cls}`}
                    >
                      {stageInfo.label}
                    </span>
                    <span className="font-mono-tabular text-sm font-extrabold text-sky-900">
                      {formatPrice(order.total)}
                    </span>
                  </div>
                </div>

                {/* Body: Store Name + Itemized Products with SKU & Qty */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Store className="w-4 h-4 text-sky-600 shrink-0" />
                      <span className="font-semibold text-slate-800">{t.storeLabel}</span>
                      <span className="font-bold text-sky-900">
                        {storeNames.join(' / ')}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span>
                        {t.totalQtyLabel}{' '}
                        <strong className="font-mono-tabular text-slate-900">
                          {totalQty} {t.piecesUnit}
                        </strong>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span>
                        {t.carrierLabel}{' '}
                        <strong className="text-slate-800">{order.shippingBranch}</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        <span>{t.viewReceiptBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveChatOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>
                          {t.viewChatBtn} ({orderChats.length})
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-500 border-b border-slate-100">
                        <tr>
                          <th className="py-2 pr-3 font-semibold">{t.colSku}</th>
                          <th className="py-2 pr-3 font-semibold">{t.colProductOption}</th>
                          <th className="py-2 pr-3 font-semibold">{t.colStore}</th>
                          <th className="py-2 px-3 font-semibold text-right">{t.colQty}</th>
                          <th className="py-2 pl-3 font-semibold text-right">{t.colTotal}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {order.items.map((item, idx) => {
                          const matchedProd = productMap.get(item.productId);
                          const itemStore =
                            item.storeName ||
                            (matchedProd
                              ? getProductStoreMeta(matchedProd, language, stores).storeName
                              : storeNames[0]);
                          return (
                            <tr key={`${order.orderId}-${item.sku}-${idx}`}>
                              <td className="py-2.5 pr-3 font-mono-tabular font-bold text-sky-800 whitespace-nowrap">
                                {item.sku}
                              </td>
                              <td className="py-2.5 pr-3">
                                <p className="font-semibold text-slate-900">{item.name}</p>
                                <p className="text-[11px] text-slate-500">{item.variant}</p>
                              </td>
                              <td className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">
                                {itemStore}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                                {item.quantity}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                                {formatPrice(item.unitPrice * item.quantity)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Retroactive Admin Status Controls */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setNoteInputs((prev) => ({
                            ...prev,
                            [order.orderId]: e.target.value,
                          }))
                        }
                        placeholder={t.adminNotePlaceholder}
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500"
                      />

                      <select
                        value={order.trackingStatus}
                        onChange={(e) =>
                          onUpdateOrderTrackingStatus(
                            order.orderId,
                            e.target.value as OrderTrackingStatus
                          )
                        }
                        aria-label={`${t.shippingStatusAriaPrefix} ${order.orderId}`}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500"
                      >
                        {ORDER_TRACKING_STEPS.map((step) => (
                          <option key={step} value={step}>
                            {step}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {stage === 'pending_payment' && (
                        <button
                          type="button"
                          onClick={() => onConfirmBankPaymentReceived(order.orderId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.confirmPaidShortBtn}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onAdminSetOrderOutcome(
                            order.orderId,
                            'completed',
                            noteVal.trim() || undefined
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                          stage === 'delivered'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t.markCompletedRetroBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onAdminSetOrderOutcome(
                            order.orderId,
                            'cancelled',
                            noteVal.trim() || undefined
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                          stage === 'cancelled'
                            ? 'bg-rose-700 text-white'
                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t.markCancelledRetroBtn}</span>
                      </button>
                    </div>
                  </div>

                  {(order.deliveredAt || order.cancelledAt || order.adminStatusNote) && (
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                      {order.deliveredAt && (
                        <span className="text-emerald-700 font-medium">
                          {t.markedCompletedAt} {order.deliveredAt}
                        </span>
                      )}
                      {order.cancelledAt && (
                        <span className="text-rose-700 font-medium">
                          {t.markedCancelledAt} {order.cancelledAt}
                        </span>
                      )}
                      {order.adminStatusNote && (
                        <span className="text-slate-600">
                          {t.adminNoteLabel} {order.adminStatusNote}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Store <-> Customer Chat Viewer Modal */}
      {activeChatOrder && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveChatOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white border border-sky-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="px-5 py-3.5 bg-sky-950 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {t.chatHeaderPrefix} {activeChatOrder.customerName}
                </p>
                <p className="text-[11px] text-sky-300 font-mono-tabular truncate">
                  {t.chatBillLabel} #{activeChatOrder.orderId} · {t.storeLabel}{' '}
                  {resolveOrderStoreNames(activeChatOrder).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveChatOrder(null)}
                aria-label={t.closeChatAria}
                className="p-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-[#F8FCFF] space-y-3 min-h-[260px]">
              {activeChatList.length === 0 ? (
                <div className="h-52 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                  <MessageSquare className="w-7 h-7 text-sky-300" />
                  <p className="text-xs">{t.noChatYet}</p>
                  <p className="text-[11px] text-slate-400">{t.noChatHint}</p>
                </div>
              ) : (
                activeChatList.map((msg) => {
                  const isStore = msg.sender === 'store';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isStore ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] text-slate-400 mb-0.5 px-1">
                        {isStore
                          ? msg.storeName || t.storeAdminSenderFallback
                          : msg.customerName || activeChatOrder.customerName}{' '}
                        · {msg.timeLabel}
                      </span>
                      <div
                        className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm leading-relaxed break-words ${
                          isStore
                            ? 'bg-sky-700 text-white rounded-br-sm'
                            : 'bg-white text-slate-800 border border-sky-200 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendAdminChatReply}
              className="p-3 bg-white border-t border-sky-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={adminReplyText}
                onChange={(e) => setAdminReplyText(e.target.value)}
                placeholder={t.chatReplyPlaceholder}
                className="flex-1 min-w-0 px-3.5 py-2 text-xs sm:text-sm border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={!adminReplyText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 rounded-xl transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.sendMessageBtn}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
