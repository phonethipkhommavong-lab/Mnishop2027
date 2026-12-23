import React, { useMemo, useState } from 'react';
import { sanitizeSafeHref } from '../utils/safeImage';
import { createPortal } from 'react-dom';
import {
  Printer,
  CheckCircle2,
  Truck,
  FileImage,
  Receipt,
  Download,
  Loader2,
  Phone,
} from 'lucide-react';
import { AppLanguage, OrderRecord } from '../types/shop';
import { getCarrierInfoByNameOrId } from '../data/laoShipping';
import { CUSTOMER_BANK_OPTIONS } from './BankLogos';
import { SYSTEM_FEE_PER_ITEM } from '../data/pricing';
import { PageNavBar } from './PageNavBar';
import { useCurrency } from '../context/CurrencyContext';
import { getCode128SvgData } from '../utils/code128Barcode';
import {
  downloadReceiptImage,
  FIXED_STORE_OWNER_NAME,
  getCleanBillCode,
  RECEIPT_FACEBOOK_NAME,
  RECEIPT_I18N,
  RECEIPT_PAID_STAMP_URL,
  RECEIPT_STORE_LOGO_URL,
  RECEIPT_WHATSAPP_PHONE,
  resolveReceiptDateTime,
} from '../utils/receiptCanvasExport';

export { RECEIPT_STORE_LOGO_URL, RECEIPT_PAID_STAMP_URL };

interface StoreReceiptModalProps {
  order: OrderRecord | null;
  language: AppLanguage;
  onClose: () => void;
  onGoHome?: () => void;
  onViewTracking?: (orderId: string) => void;
}

export const StoreReceiptModal: React.FC<StoreReceiptModalProps> = ({
  order,
  language,
  onClose,
  onGoHome,
  onViewTracking,
}) => {
  const { formatPrice } = useCurrency();
  const [billTab, setBillTab] = useState<'store' | 'shipping'>('store');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const cleanBillCode = useMemo(
    () => (order ? getCleanBillCode(order.orderId) : ''),
    [order]
  );

  const barcodeSvg = useMemo(
    () => (cleanBillCode ? getCode128SvgData(cleanBillCode) : null),
    [cleanBillCode]
  );

  if (!order) return null;

  const copy = RECEIPT_I18N[language] || RECEIPT_I18N.lo;
  const dt = resolveReceiptDateTime(order);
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

  const paidAccountDisplay =
    order.paymentAccountUsed || bankInfo?.shortName || order.paymentMethodLabel;
  const ownerAccountShort =
    bankInfo?.shortName || order.paymentMethodLabel || order.paymentAccountUsed;

  const quietZone = 10;
  const totalSvgModules = barcodeSvg
    ? barcodeSvg.totalModules + quietZone * 2
    : 100;

  // Build repeating diagonal watermark text rows (light cyan matching reference)
  const watermarkRows = Array.from({ length: 16 });

  const handleDownloadImage = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadMsg(null);
    try {
      await downloadReceiptImage({
        order,
        language,
        formatPrice,
        computedSystemFee,
      });
      setDownloadMsg({ type: 'ok', text: copy.downloadSuccess });
      window.setTimeout(() => setDownloadMsg(null), 3000);
    } catch {
      setDownloadMsg({ type: 'err', text: copy.downloadError });
      window.setTimeout(() => setDownloadMsg(null), 3500);
    } finally {
      setIsDownloading(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-[#083344]/60 backdrop-blur-xs p-2.5 sm:p-5 overflow-y-auto overscroll-contain light"
      style={{ colorScheme: 'light' }}
      data-force-light="true"
      role="dialog"
      aria-modal="true"
      aria-label={copy.modalTitle}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ colorScheme: 'light' }}
        className="w-full max-w-2xl bg-white text-slate-900 rounded-3xl shadow-2xl border border-cyan-200 max-h-[calc(100dvh-1.25rem)] sm:max-h-[94dvh] flex flex-col overflow-hidden my-auto"
      >
        {/* Top Action Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-cyan-100 bg-[#F1FAFC] flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs sm:text-sm min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{copy.modalTitle}</span>
          </div>
          <PageNavBar
            compact
            language={language}
            onBack={onClose}
            onGoHome={() => {
              onClose();
              onGoHome?.();
            }}
          />
        </div>

        {/* Dual Bill Switcher (Store Receipt | Shipping Bill) — 100% live localized */}
        <div className="px-4 sm:px-5 pt-3 pb-2 bg-white border-b border-cyan-100 print:hidden shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-cyan-50 border border-cyan-100">
            <button
              type="button"
              onClick={() => setBillTab('store')}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                billTab === 'store'
                  ? 'bg-[#0E8AA6] text-white shadow-xs'
                  : 'text-[#083344] hover:bg-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{copy.tabStoreBill}</span>
            </button>
            <button
              type="button"
              onClick={() => setBillTab('shipping')}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                billTab === 'shipping'
                  ? 'bg-[#0E8AA6] text-white shadow-xs'
                  : 'text-[#083344] hover:bg-white'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>{copy.tabShippingBill}</span>
              {(order.shippingBillImageUrl ||
                order.packingProofImageUrl ||
                order.deliveryProofImageUrl) && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Bill Viewer */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 bg-[#EAF6F9]">
          {billTab === 'shipping' ? (
            <div className="border-2 border-cyan-200 rounded-2xl p-5 bg-white space-y-4 text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-cyan-50 text-[#083344] text-xs font-bold border border-cyan-200">
                <Truck className="w-4 h-4 text-[#0E8AA6]" />
                <span>
                  {copy.tabShippingBill} · {cleanBillCode}
                </span>
              </div>

              {order.shippingBillImageUrl ||
              order.packingProofImageUrl ||
              order.deliveryProofImageUrl ? (
                <div className="space-y-4">
                  {order.packingProofImageUrl && (
                    <div className="space-y-1.5 text-left">
                      <p className="text-xs font-bold text-[#083344] flex items-center justify-between">
                        <span>{copy.packingProofLabel}</span>
                        {order.packingProofAt && (
                          <span className="text-[11px] font-mono-tabular text-slate-500">
                            {order.packingProofAt}
                          </span>
                        )}
                      </p>
                      <div className="rounded-2xl overflow-hidden border border-cyan-200 bg-white p-2 shadow-xs">
                        <img
                          src={order.packingProofImageUrl}
                          alt={`Packing Proof ${cleanBillCode}`}
                          className="w-full max-h-[360px] object-contain rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  {order.shippingBillImageUrl && (
                    <div className="space-y-1.5 text-left">
                      <p className="text-xs font-bold text-[#083344] flex items-center justify-between">
                        <span>{copy.shippingBillProofLabel}</span>
                        {order.shippingBillUploadedAt && (
                          <span className="text-[11px] font-mono-tabular text-slate-500">
                            {order.shippingBillUploadedAt}
                          </span>
                        )}
                      </p>
                      <div className="rounded-2xl overflow-hidden border border-cyan-200 bg-white p-2 shadow-xs text-center">
                        {order.shippingBillImageUrl.startsWith(
                          'data:application/pdf'
                        ) ? (
                          <div className="py-8 px-4 space-y-3">
                            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center font-bold text-sm">
                              PDF
                            </div>
                            <p className="text-sm font-bold text-slate-800">
                              {copy.pdfBillLabel} · {cleanBillCode}
                            </p>
                            <a
                              href={sanitizeSafeHref(order.shippingBillImageUrl)}
                              rel="noopener noreferrer"
                              download={`shipping-bill-${cleanBillCode}.pdf`}
                              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E8AA6] hover:bg-[#0E7C94] text-white text-xs font-bold"
                            >
                              {copy.openPdfBtn}
                            </a>
                          </div>
                        ) : (
                          <img
                            src={order.shippingBillImageUrl}
                            alt={`Shipping Bill ${cleanBillCode}`}
                            className="w-full max-h-[420px] object-contain rounded-xl"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {order.deliveryProofImageUrl && (
                    <div className="space-y-1.5 text-left">
                      <p className="text-xs font-bold text-emerald-900 flex items-center justify-between">
                        <span>{copy.deliveryProofLabel}</span>
                        {order.deliveryProofAt && (
                          <span className="text-[11px] font-mono-tabular text-slate-500">
                            {order.deliveryProofAt}
                          </span>
                        )}
                      </p>
                      <div className="rounded-2xl overflow-hidden border border-emerald-200 bg-white p-2 shadow-xs">
                        <img
                          src={order.deliveryProofImageUrl}
                          alt={`Delivery Proof ${cleanBillCode}`}
                          className="w-full max-h-[360px] object-contain rounded-xl"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-10 px-4 space-y-2.5">
                  <div className="w-14 h-14 rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-500 mx-auto flex items-center justify-center">
                    <FileImage className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-slate-800">
                    {copy.emptyShippingTitle}
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    {copy.emptyShippingDesc}
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* Unified Official Bill Template (Matches mini_shop_bill_(1).png identically) */
            <div
              data-receipt-paper="true"
              className="relative bg-white text-[#0F172A] rounded-2xl border border-cyan-200/90 shadow-lg overflow-hidden select-text"
            >
              {/* Repeating Diagonal Anti-Forgery Watermark Layer */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none"
              >
                <div
                  className="absolute -inset-[45%] flex flex-col justify-center gap-6"
                  style={{ transform: 'rotate(-32deg)' }}
                >
                  {watermarkRows.map((_, rowIdx) => (
                    <div
                      key={rowIdx}
                      className="whitespace-nowrap text-[13px] font-semibold tracking-wide text-[#38C4E0]/[0.20]"
                      style={{
                        transform:
                          rowIdx % 2 === 1 ? 'translateX(68px)' : undefined,
                      }}
                    >
                      {`${dt.watermarkText}     `.repeat(6)}
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Decorative Aqua-Cyan Corner Waves */}
              <svg
                aria-hidden="true"
                viewBox="0 0 800 90"
                preserveAspectRatio="none"
                className="pointer-events-none absolute top-0 left-0 w-full h-14 sm:h-16 z-0"
              >
                <path d="M0 0 L205 0 Q130 52 0 84 Z" fill="#48D1EC" />
                <path d="M800 0 L595 0 Q670 52 800 84 Z" fill="#48D1EC" />
              </svg>

              {/* Main Receipt Content */}
              <div className="relative z-10 px-4 sm:px-7 pt-7 sm:pt-9 pb-5 space-y-5">
                {/* Centered Bold Cyan Bill Title + Horizontal Cyan Rule */}
                <div className="text-center pb-3.5 border-b-2 border-[#53D4EE]">
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#18C4E5]">
                    {copy.billTitle}
                  </h2>
                </div>

                {/* 2-Column Header: Left Customer Info | Right Bill Code (no #) + Scannable Code-128 Barcode */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Left: Customer & Payment Metadata */}
                  <div className="md:col-span-7 space-y-1.5 text-xs sm:text-[13px]">
                    <p className="text-sm sm:text-base font-extrabold text-[#0F172A] mb-1.5">
                      {copy.customerInfoTitle}
                    </p>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-start gap-x-1">
                      <span className="font-bold text-[#0F172A]">{copy.dateLabel}</span>
                      <span className="font-bold">:</span>
                      <span className="font-mono-tabular font-semibold text-[#1E293B]">
                        {dt.paidDateTimeDisplay}
                      </span>
                    </div>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-start gap-x-1">
                      <span className="font-bold text-[#0F172A]">
                        {copy.customerNameLabel}
                      </span>
                      <span className="font-bold">:</span>
                      <span className="font-semibold text-[#1E293B] break-words">
                        {order.customerName}
                      </span>
                    </div>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-start gap-x-1">
                      <span className="font-bold text-[#0F172A]">{copy.phoneLabel}</span>
                      <span className="font-bold">:</span>
                      <span className="font-mono-tabular font-semibold text-[#1E293B]">
                        {order.customerPhone}
                      </span>
                    </div>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-start gap-x-1">
                      <span className="font-bold text-[#0F172A]">
                        {copy.addressLabel}
                      </span>
                      <span className="font-bold">:</span>
                      <span className="font-semibold text-[#1E293B] break-words">
                        {fullAddress || order.shippingBranch}
                      </span>
                    </div>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-center gap-x-1">
                      <span className="font-bold text-[#0F172A]">{copy.branchLabel}</span>
                      <span className="font-bold">:</span>
                      <div className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[#1E293B]">
                        {carrierInfo && (
                          <span className="w-6 h-6 rounded-md bg-[#DC2626] p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                            <img
                              src={carrierInfo.logoUrl}
                              alt={carrierInfo.labels[language]}
                              className="w-full h-full object-contain rounded-[3px]"
                            />
                          </span>
                        )}
                        <span className="truncate">
                          {carrierInfo
                            ? carrierInfo.labels[language]
                            : order.shippingBranch}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-[96px_12px_1fr] sm:grid-cols-[118px_12px_1fr] items-center gap-x-1">
                      <span className="font-bold text-[#0F172A]">
                        {copy.paidViaLabel}
                      </span>
                      <span className="font-bold">:</span>
                      <div className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[#1E293B]">
                        {bankInfo && (
                          <span className="w-6 h-6 rounded-md bg-[#DC2626] p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                            <img
                              src={bankInfo.logoUrl}
                              alt={bankInfo.shortName}
                              className="w-full h-full object-contain rounded-[3px]"
                            />
                          </span>
                        )}
                        <span className="break-words min-w-0">
                          {paidAccountDisplay}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Bill Code (NO '#') + Real Scannable Code-128 Barcode */}
                  <div className="md:col-span-5 flex flex-col items-start md:items-end gap-1.5">
                    <div className="text-xs sm:text-sm font-bold text-[#0F172A] md:text-right">
                      <span>{copy.billCodeLabel} </span>
                      <span className="font-mono-tabular text-[#DC2626] font-extrabold tracking-wide">
                        {cleanBillCode}
                      </span>
                    </div>

                    {barcodeSvg && (
                      <div
                        className="w-full max-w-[260px] bg-white p-1.5 rounded-md border border-slate-200/80 shadow-2xs"
                        aria-label={`Barcode ${cleanBillCode}`}
                      >
                        <svg
                          viewBox={`0 0 ${totalSvgModules} 52`}
                          preserveAspectRatio="none"
                          className="w-full h-16 sm:h-[72px] block"
                          role="img"
                          aria-label={cleanBillCode}
                        >
                          <rect
                            x={0}
                            y={0}
                            width={totalSvgModules}
                            height={52}
                            fill="#FFFFFF"
                          />
                          {barcodeSvg.bars.map((bar, idx) => (
                            <rect
                              key={idx}
                              x={quietZone + bar.x}
                              y={0}
                              width={bar.w}
                              height={52}
                              fill="#000000"
                            />
                          ))}
                        </svg>
                      </div>
                    )}
                  </div>
                </div>

                {/* 5-Column Cyan-Ruled Items Table */}
                <div className="overflow-x-auto -mx-1 px-1">
                  <table className="w-full text-left border-collapse text-xs sm:text-[13px] min-w-[440px]">
                    <thead>
                      <tr className="border-b-2 border-[#53D4EE] text-[#14B8D4]">
                        <th className="py-2 px-1.5 font-extrabold text-center w-12">
                          {copy.colNo}
                        </th>
                        <th className="py-2 px-1.5 font-extrabold">
                          {copy.colItem}
                        </th>
                        <th className="py-2 px-1.5 font-extrabold text-center w-16">
                          {copy.colQty}
                        </th>
                        <th className="py-2 px-1.5 font-extrabold text-right w-24">
                          {copy.colPrice}
                        </th>
                        <th className="py-2 px-1.5 font-extrabold text-right w-28">
                          {copy.colTotal}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#53D4EE]/35">
                      {order.items.map((item, idx) => (
                        <tr key={`${item.productId}-${idx}`}>
                          <td className="py-2 px-1.5 text-center font-mono-tabular text-[#334155] align-top">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-1.5 align-top">
                            <p className="font-semibold text-[#0F172A] leading-snug break-words">
                              {item.name}
                            </p>
                            {item.variant && (
                              <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                                {item.variant}
                              </p>
                            )}
                          </td>
                          <td className="py-2 px-1.5 text-center font-mono-tabular font-semibold text-[#0F172A] align-top">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono-tabular text-[#0F172A] whitespace-nowrap align-top">
                            {formatPrice(item.unitPrice)}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono-tabular font-bold text-[#0F172A] whitespace-nowrap align-top">
                            {formatPrice(item.unitPrice * item.quantity)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Right-Aligned Totals Summary */}
                <div className="flex justify-end pt-1">
                  <div className="w-full max-w-[270px] space-y-1 text-xs sm:text-[13px]">
                    <div className="grid grid-cols-[1fr_10px_auto] gap-x-1 font-bold text-[#0F172A]">
                      <span className="text-right">{copy.subtotalLabel}</span>
                      <span className="text-center">:</span>
                      <span className="font-mono-tabular text-right min-w-[82px]">
                        {formatPrice(order.subtotal)}
                      </span>
                    </div>
                    {computedSystemFee > 0 && (
                      <div className="grid grid-cols-[1fr_10px_auto] gap-x-1 font-semibold text-[#334155]">
                        <span className="text-right">{copy.systemFeeLabel}</span>
                        <span className="text-center">:</span>
                        <span className="font-mono-tabular text-right min-w-[82px]">
                          {formatPrice(computedSystemFee)}
                        </span>
                      </div>
                    )}
                    {order.shippingFee > 0 && (
                      <div className="grid grid-cols-[1fr_10px_auto] gap-x-1 font-semibold text-[#334155]">
                        <span className="text-right">{copy.shippingFeeLabel}</span>
                        <span className="text-center">:</span>
                        <span className="font-mono-tabular text-right min-w-[82px]">
                          {formatPrice(order.shippingFee)}
                        </span>
                      </div>
                    )}
                    {order.storeCreditUsed && order.storeCreditUsed > 0 && (
                      <div className="grid grid-cols-[1fr_10px_auto] gap-x-1 font-semibold text-emerald-700">
                        <span className="text-right">{copy.storeCreditLabel}</span>
                        <span className="text-center">:</span>
                        <span className="font-mono-tabular text-right min-w-[82px]">
                          -{formatPrice(order.storeCreditUsed)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`grid grid-cols-[1fr_10px_auto] gap-x-1 font-semibold ${
                        order.voucherDiscountAmount &&
                        order.voucherDiscountAmount > 0
                          ? 'text-[#DC2626]'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      <span className="text-right">{copy.discountLabel}</span>
                      <span className="text-center">:</span>
                      <span className="font-mono-tabular text-right min-w-[82px]">
                        {order.voucherDiscountAmount &&
                        order.voucherDiscountAmount > 0
                          ? `-${formatPrice(order.voucherDiscountAmount)}`
                          : '0'}
                      </span>
                    </div>
                    <div className="grid grid-cols-[1fr_10px_auto] gap-x-1 font-extrabold text-sm sm:text-base text-[#0E7490] pt-1 border-t border-[#53D4EE]/60">
                      <span className="text-right">{copy.grandTotalLabel}</span>
                      <span className="text-center">:</span>
                      <span className="font-mono-tabular text-right min-w-[82px]">
                        {formatPrice(order.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Stamp + Signature (Left) & Fixed Owner Info (Right) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end pt-3">
                  <div className="sm:col-span-6 space-y-1">
                    <p className="text-sm font-extrabold text-[#0F172A]">
                      {copy.paymentChannelHeading}
                    </p>
                    {order.outOfStockRefunded ? (
                      <div className="inline-flex px-4 py-2 rounded-xl border-2 border-emerald-500 text-emerald-700 font-display font-extrabold text-sm">
                        {copy.refundedStamp} (
                        {formatPrice(order.outOfStockRefundAmount || order.total)}
                        )
                      </div>
                    ) : order.fulfillmentStage === 'cancelled' ||
                      order.paymentStatus === 'ຍົກເລີກແລ້ວ' ? (
                      <div className="space-y-1">
                        <div className="inline-flex px-5 py-2 rounded-xl border-2 border-[#DC2626] text-[#DC2626] font-display font-extrabold text-base tracking-wide">
                          {copy.cancelledStamp}
                        </div>
                        {order.cancelledAt && (
                          <p className="text-[11px] font-mono-tabular text-rose-600">
                            {order.cancelledAt}
                          </p>
                        )}
                      </div>
                    ) : (
                      <img
                        src={RECEIPT_PAID_STAMP_URL}
                        alt="Mini Shop Paid Stamp and Signature"
                        referrerPolicy="no-referrer"
                        className="w-52 sm:w-60 h-auto object-contain select-none"
                      />
                    )}
                  </div>

                  {/* Right: FIXED Owner Name, dynamic paid date & account */}
                  <div className="sm:col-span-6 text-center sm:pb-3 space-y-0.5">
                    <p className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                      {FIXED_STORE_OWNER_NAME}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-[#334155]">
                      {copy.ownerRoleLabel}
                    </p>
                    <p className="text-xs sm:text-sm font-mono-tabular font-semibold text-[#0F172A]">
                      {dt.paidDateDot}
                    </p>
                    <p className="text-[11px] font-semibold text-[#0E7490] break-words">
                      {copy.paidAccountPrefix}: {ownerAccountShort}
                    </p>
                  </div>
                </div>

                {/* Bottom Divider + Contact Row + App Store / Google Play Badges + Legal Note */}
                <div className="pt-3 border-t-2 border-[#53D4EE] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left Contact Info */}
                    <div className="flex items-center gap-2.5">
                      <img
                        src={RECEIPT_STORE_LOGO_URL}
                        alt="Mini Shop"
                        className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                      />
                      <div className="space-y-1">
                        <p className="font-display text-sm sm:text-base font-extrabold text-[#38BDF8] leading-none">
                          Mini shop
                        </p>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                          <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                            f
                          </span>
                          <span>{RECEIPT_FACEBOOK_NAME}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-mono-tabular font-bold text-[#0F172A]">
                          <span className="w-4 h-4 rounded-full bg-[#22C55E] text-white flex items-center justify-center shrink-0">
                            <Phone className="w-2.5 h-2.5" />
                          </span>
                          <span>{RECEIPT_WHATSAPP_PHONE}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right Store Badges */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#0A0A0A] border border-slate-700 text-white leading-tight min-w-[92px] text-center">
                        <span className="block text-[7.5px] text-slate-300">
                          Download on the
                        </span>
                        <span className="block text-[11px] font-bold">
                          App Store
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#0A0A0A] border border-slate-700 text-white leading-tight min-w-[92px] text-center">
                        <span className="block text-[7.5px] text-slate-300">
                          GET IT ON
                        </span>
                        <span className="block text-[11px] font-bold">
                          Google Play
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Legal Disclaimer */}
                  <p className="text-[10px] sm:text-[10.5px] leading-relaxed text-[#0F172A] font-semibold">
                    <strong className="text-[#DC2626] font-extrabold">
                      {copy.notePrefix}{' '}
                    </strong>
                    {copy.legalNoteBody}
                  </p>
                </div>
              </div>

              {/* Bottom Aqua Accent Bar */}
              <div className="h-2 w-full bg-[#48D1EC]" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Download feedback toast inside modal */}
        {downloadMsg && (
          <div
            className={`mx-4 sm:mx-5 mt-2 px-3 py-2 rounded-xl text-xs font-bold text-center border shrink-0 print:hidden ${
              downloadMsg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {downloadMsg.text}
          </div>
        )}

        {/* Footer Buttons: ALWAYS show Download Bill Image (Customer & Admin/Shop) */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-cyan-100 bg-[#F8FCFD] flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownloadImage()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#0E8AA6] to-[#2EB3C9] hover:from-[#0B738C] hover:to-[#0E8AA6] disabled:opacity-60 rounded-xl shadow-xs transition-all whitespace-nowrap cursor-pointer"
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isDownloading ? copy.downloadingBtn : copy.downloadBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#083344] bg-white hover:bg-cyan-50 border border-cyan-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>{copy.printBtn}</span>
          </button>

          {onViewTracking && (
            <button
              type="button"
              onClick={() => onViewTracking(order.orderId)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#083344] hover:bg-[#0A4D5E] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span>{copy.trackBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
