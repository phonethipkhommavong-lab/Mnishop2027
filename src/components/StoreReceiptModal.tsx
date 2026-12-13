import React from 'react';
import {
  Printer,
  CheckCircle2,
  MapPin,
  Phone,
  Clock,
  Truck,
  ShieldCheck,
  Package,
} from 'lucide-react';
import { AppLanguage, OrderRecord } from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { getCarrierInfoByNameOrId } from '../data/laoShipping';
import { BankLogo, CUSTOMER_BANK_OPTIONS } from './BankLogos';
import { SYSTEM_FEE_PER_ITEM } from '../data/pricing';
import { BackReturnButton } from './BackReturnButton';
import { useCurrency } from '../context/CurrencyContext';

export const RECEIPT_STORE_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_00.43.25_66a5e496.jpeg';
export const RECEIPT_PAID_STAMP_URL = '/assets/aistudio/image_9378a63e.png';

interface StoreReceiptModalProps {
  order: OrderRecord | null;
  language: AppLanguage;
  onClose: () => void;
  onViewTracking?: (orderId: string) => void;
}

export const StoreReceiptModal: React.FC<StoreReceiptModalProps> = ({
  order,
  language,
  onClose,
  onViewTracking,
}) => {
  const { formatPrice } = useCurrency();
  if (!order) return null;

  const t = TRANSLATIONS[language];
  const carrierInfo = getCarrierInfoByNameOrId(
    order.carrierId,
    order.shippingBranch
  );
  const bankInfo = CUSTOMER_BANK_OPTIONS.find(
    (b) => b.id === order.paymentMethod
  );
  const computedSystemFee =
    typeof order.systemFee === 'number'
      ? order.systemFee
      : order.items.reduce((sum, i) => sum + i.quantity, 0) *
        SYSTEM_FEE_PER_ITEM;

  const fullAddress = [
    order.province,
    order.district,
    order.branchName || order.addressDetail,
  ]
    .filter(Boolean)
    .join(' · ');

  const displayBillNumber = order.orderId.startsWith('#')
    ? order.orderId
    : `#${order.orderId}`;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0C4A6E]/45 backdrop-blur-xs p-3 sm:p-5 touch-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.storeReceiptTitle}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-sky-200 max-h-[92vh] flex flex-col overflow-hidden touch-auto"
      >
        {/* Top Action Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-sky-100 bg-[#F6FBFE] flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs sm:text-sm min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.storeReceiptTitle}</span>
          </div>
          <BackReturnButton compact label={t.backBtn} onClick={onClose} />
        </div>

        {/* Scrollable Official Bill Paper */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 bg-white">
          <div className="border-2 border-sky-200 rounded-2xl p-4 sm:p-6 space-y-5 bg-white relative overflow-hidden">
            {/* Store Logo + Official Header */}
            <div className="flex flex-col items-center text-center pb-4 border-b-2 border-dashed border-sky-200 space-y-2">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-sky-200 shadow-xs bg-white p-0.5">
                <img
                  src={RECEIPT_STORE_LOGO_URL}
                  alt="Mini Shop Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-sky-950 tracking-tight">
                  MINI SHOP
                </h2>
                <p className="text-xs font-semibold text-sky-700">
                  {t.storeReceiptTitle}
                </p>
              </div>

              {/* Unique Tamper-Resistant Bill ID */}
              <div className="inline-flex flex-col items-center gap-1 px-4 py-2 rounded-xl bg-sky-50 border border-sky-200">
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  {t.billNumberLabel}
                </span>
                <span className="font-mono-tabular text-base sm:text-lg font-extrabold text-sky-900 tracking-wide">
                  {displayBillNumber}
                </span>
                {order.receiptVerifyCode && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-tabular text-emerald-700">
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span>VERIFIED · {order.receiptVerifyCode}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Metadata: Payment Time, Shipping Carrier, Delivery Address, Customer Phone */}
            <div className="space-y-2.5 text-xs bg-[#F8FCFF] rounded-xl p-3.5 border border-sky-100">
              {/* Paid Timestamp */}
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                  <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{t.paidAtLabel}:</span>
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900 text-right">
                  {order.paidAt || order.orderDate}
                </span>
              </div>

              {/* Selected Shipping Carrier (with Official Carrier Logo) */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-sky-100/80">
                <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                  <Truck className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>{t.shippingCarrierLabel}:</span>
                </span>
                <div className="inline-flex items-center gap-1.5 font-bold text-red-800 text-right">
                  {carrierInfo && (
                    <img
                      src={carrierInfo.logoUrl}
                      alt={carrierInfo.labels[language]}
                      className="w-6 h-6 rounded bg-white p-0.5 border border-red-200 object-contain shrink-0"
                    />
                  )}
                  <span>
                    {carrierInfo
                      ? carrierInfo.labels[language]
                      : order.shippingBranch}
                  </span>
                </div>
              </div>

              {/* Delivery Location / Branch */}
              <div className="flex items-start justify-between gap-3 pt-2 border-t border-sky-100/80">
                <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                  <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>{t.addressLabel}:</span>
                </span>
                <span className="font-semibold text-slate-900 text-right break-words">
                  {fullAddress || order.shippingBranch}
                </span>
              </div>

              {/* Customer Name & Phone */}
              <div className="flex items-start justify-between gap-3 pt-2 border-t border-sky-100/80">
                <span className="inline-flex items-center gap-1.5 text-slate-500 shrink-0">
                  <Phone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{t.customerPhoneLabel}:</span>
                </span>
                <span className="font-semibold text-slate-900 text-right">
                  {order.customerName} ·{' '}
                  <span className="font-mono-tabular">{order.customerPhone}</span>
                </span>
              </div>

              {/* Payment Bank */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-sky-100/80">
                <span className="text-slate-500 shrink-0">
                  {t.choosePaymentChannel.split('(')[0].trim()}:
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <BankLogo bankId={order.paymentMethod} className="w-5 h-5" />
                  <span>{bankInfo?.shortName || order.paymentMethodLabel}</span>
                </span>
              </div>
            </div>

            {/* Purchased Product Items List */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Package className="w-3.5 h-3.5 text-sky-600" />
                <span>{t.orderDetailsTitle}</span>
              </div>

              <div className="divide-y divide-sky-100 border border-sky-100 rounded-xl overflow-hidden">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="p-2.5 sm:p-3 bg-white flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-slate-900 leading-snug break-words">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.variant} · {t.qtyLabel}: {item.quantity} ×{' '}
                        {formatPrice(item.unitPrice)}
                      </p>
                    </div>
                    <span className="font-mono-tabular font-bold text-slate-900 whitespace-nowrap shrink-0">
                      {formatPrice(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Complete Totals Breakdown (Subtotal + System Fee + Shipping Fee = Grand Total) */}
            <div className="space-y-1.5 pt-3 border-t-2 border-dashed border-sky-200 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-600">
                <span>{t.subtotalLabel}</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatPrice(order.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t.systemFeeLabel}</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatPrice(computedSystemFee)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t.shippingFeeLabel}</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatPrice(order.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between items-center text-base font-extrabold text-sky-950 pt-2.5 border-t border-sky-200">
                <span>{t.grandTotalLabel}</span>
                <span className="font-mono-tabular text-lg text-sky-700">
                  {formatPrice(order.total)}
                </span>
              </div>
            </div>

            {/* Official Store PAID Stamp or Retroactive Cancelled Notice */}
            {order.fulfillmentStage === 'cancelled' ||
            order.paymentStatus === 'ຍົກເລີກແລ້ວ' ? (
              <div className="pt-3 border-t border-rose-200 flex flex-col items-center justify-center text-center space-y-1.5">
                <div className="px-5 py-2 rounded-xl border-2 border-rose-500 text-rose-700 font-display font-extrabold text-base tracking-wide">
                  {language === 'th'
                    ? 'ยกเลิกออเดอร์แล้ว (CANCELLED)'
                    : language === 'en'
                    ? 'ORDER CANCELLED'
                    : language === 'zh'
                    ? '订单已取消 (CANCELLED)'
                    : 'ຍົກເລີກອໍເດີ້ແລ້ວ (CANCELLED)'}
                </div>
                {order.cancelledAt && (
                  <p className="text-[11px] font-mono-tabular text-rose-600">
                    {order.cancelledAt}
                  </p>
                )}
                {order.adminStatusNote && (
                  <p className="text-[11px] text-slate-500">
                    {order.adminStatusNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="pt-3 border-t border-sky-100 flex flex-col items-center justify-center text-center space-y-1.5">
                <img
                  src={RECEIPT_PAID_STAMP_URL}
                  alt="Mini Shop Paid Stamp and Signature"
                  referrerPolicy="no-referrer"
                  className="w-60 sm:w-64 h-auto object-contain mix-blend-multiply select-none"
                />
                <p className="text-[10px] text-slate-400">
                  {t.receiptVerifiedNote}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-sky-100 bg-[#F8FCFF] flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>{t.printReceiptBtn}</span>
          </button>

          {onViewTracking && (
            <button
              type="button"
              onClick={() => onViewTracking(order.orderId)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span>{t.goToTrackingBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
