import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Search,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import { AppLanguage, OrderRecord, Product, StoreProfile } from '../../types/shop';
import { getStoreIdForProduct } from '../../data/storeReviews';
import {
  buildAllUnifiedRealReviews,
  computeAverageRating,
  REAL_REVIEWS_UPDATED_EVENT,
  UnifiedRealReview,
} from '../../utils/realShopMetrics';
import { ImageLightboxModal, LightboxImageItem } from '../ImageLightboxModal';

interface AdminReviewsTabProps {
  language: AppLanguage;
  stores: StoreProfile[];
  products: Product[];
  orders: OrderRecord[];
  canDeleteReviews: boolean;
  onAdminDeleteReview: (params: {
    reviewId: string;
    productId?: string;
    orderId?: string;
  }) => void;
}

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({
  language,
  stores,
  products,
  orders,
  canDeleteReviews,
  onAdminDeleteReview,
}) => {
  const [selectedStoreFilter, setSelectedStoreFilter] = useState<string>('all');
  const [selectedStarFilter, setSelectedStarFilter] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewTick, setReviewTick] = useState(0);
  const [lightboxState, setLightboxState] = useState<{
    images: LightboxImageItem[];
    index: number;
  } | null>(null);

  useEffect(() => {
    const onUpdated = () => setReviewTick((t) => t + 1);
    window.addEventListener(REAL_REVIEWS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(REAL_REVIEWS_UPDATED_EVENT, onUpdated);
  }, []);

  const allReviews = useMemo<UnifiedRealReview[]>(() => {
    void reviewTick;
    return buildAllUnifiedRealReviews({
      products,
      stores,
      orders,
      resolveStoreIdForProduct: getStoreIdForProduct,
    });
  }, [products, stores, orders, reviewTick]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allReviews.filter((rev) => {
      if (selectedStoreFilter !== 'all' && rev.storeId !== selectedStoreFilter) {
        return false;
      }
      if (selectedStarFilter > 0 && Math.round(rev.rating) !== selectedStarFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rev.reviewerName.toLowerCase().includes(q) ||
        rev.productName.toLowerCase().includes(q) ||
        rev.storeName.toLowerCase().includes(q) ||
        rev.comment.toLowerCase().includes(q) ||
        (rev.orderId || '').toLowerCase().includes(q)
      );
    });
  }, [allReviews, selectedStoreFilter, selectedStarFilter, searchQuery]);

  const avgRating = useMemo(
    () => computeAverageRating(filteredReviews),
    [filteredReviews]
  );

  const handleDeleteClick = (rev: UnifiedRealReview) => {
    if (!canDeleteReviews) return;
    const confirmMsg =
      language === 'th'
        ? `ยืนยันลบรีวิวของ "${rev.reviewerName}" สำหรับสินค้า "${rev.productName}"?`
        : language === 'en'
        ? `Delete review by "${rev.reviewerName}" for "${rev.productName}"?`
        : `ຢືນຢັນລຶບຣີວິວຂອງ "${rev.reviewerName}" ສຳລັບສິນຄ້າ "${rev.productName}" ບໍ່?`;
    if (!window.confirm(confirmMsg)) return;
    onAdminDeleteReview({
      reviewId: rev.id,
      productId: rev.productId,
      orderId: rev.orderId,
    });
    setReviewTick((t) => t + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header & Real Summary */}
      <div className="bg-white border border-sky-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-extrabold text-slate-900">
              {language === 'th'
                ? 'จัดการรีวิวสินค้าและร้านค้าทั้งหมด (เฉพาะแอดมิน)'
                : language === 'en'
                ? 'All Store & Product Reviews (Admin Only)'
                : 'ຈັດການຣີວິວສິນຄ້າ ແລະ ຮ້ານຄ້າທັງໝົດ (ສະເພາະແອັດມິນ)'}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'th'
                ? 'แสดงเฉพาะรีวิวจากผู้ใช้งานจริงเท่านั้น · แอดมินสามารถตรวจสอบและลบรีวิวที่ไม่เหมาะสมได้'
                : language === 'en'
                ? 'Showing 100% real user reviews only · Only Admins can view all store reviews and delete reviews'
                : 'ສະແດງສະເພາະຣີວິວຈາກຜູ້ໃຊ້ງານຕົວຈິງເທົ່ານັ້ນ · ສະເພາະແອັດມິນເທົ່ານັ້ນທີ່ສາມາດເບິ່ງທັງໝົດ ແລະ ລຶບຣີວິວໄດ້'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            <span className="font-mono-tabular text-lg font-extrabold text-amber-800">
              {avgRating.toFixed(1)}
            </span>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900 font-mono-tabular">
            {filteredReviews.length} / {allReviews.length}{' '}
            {language === 'th' ? 'รีวิว' : language === 'en' ? 'reviews' : 'ຣີວິວ'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-sky-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'th'
                ? 'ค้นหาชื่อลูกค้า, ชื่อสินค้า, ร้านค้า, คอมเมนต์...'
                : 'ຄົ້ນຫາຊື່ລູກຄ້າ, ສິນຄ້າ, ຮ້ານຄ້າ, ຄອມເມັ້ນ...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-500"
          />
        </div>

        <div className="md:col-span-4">
          <select
            value={selectedStoreFilter}
            onChange={(e) => setSelectedStoreFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-500"
          >
            <option value="all">
              {language === 'th' ? 'ทุกร้านค้า' : 'ທຸກຮ້ານຄ້າ'} ({stores.length})
            </option>
            {stores.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={selectedStarFilter}
            onChange={(e) => setSelectedStarFilter(Number(e.target.value))}
            className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-500"
          >
            <option value={0}>
              {language === 'th' ? 'ทุกคะแนนดาว' : 'ທຸກຄະແນນດາວ'}
            </option>
            {[5, 4, 3, 2, 1].map((s) => (
              <option key={s} value={s}>
                {s} ★
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Review List */}
      {filteredReviews.length === 0 ? (
        <div className="bg-white border border-sky-200 rounded-2xl p-10 text-center space-y-2">
          <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            {language === 'th'
              ? 'ยังไม่มีรีวิวจากผู้ใช้งานจริงในเงื่อนไขนี้'
              : language === 'en'
              ? 'No real customer reviews found'
              : 'ຍັງບໍ່ມີຣີວິວຈາກຜູ້ໃຊ້ງານຕົວຈິງໃນເງື່ອນໄຂນີ້'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReviews.map((rev) => (
            <div
              key={rev.id}
              className="bg-white border border-sky-100 rounded-2xl p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">
                      {rev.reviewerName}
                    </span>
                    {rev.verified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          {rev.orderId
                            ? `Order #${rev.orderId}`
                            : language === 'th'
                            ? 'ผู้ซื้อจริง'
                            : 'ຜູ້ຊື້ຕົວຈິງ'}
                        </span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                      <Store className="w-3 h-3" />
                      <span>{rev.storeName}</span>
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-slate-700">
                    {rev.productName}
                    {rev.variantBought ? (
                      <span className="text-slate-400 font-normal">
                        {' '}
                        · {rev.variantBought}
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-slate-400">{rev.dateLabel}</span>
                  {canDeleteReviews && (
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(rev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {language === 'th'
                          ? 'ลบรีวิว'
                          : language === 'en'
                          ? 'Delete'
                          : 'ລຶບຣີວິວ'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {rev.rating > 0 && (
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= rev.rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-200'
                      }`}
                    />
                  ))}
                  <span className="ml-1.5 text-xs font-bold text-amber-700 font-mono-tabular">
                    {rev.rating.toFixed(1)}
                  </span>
                </div>
              )}

              {rev.comment && (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {rev.comment}
                </p>
              )}

              {rev.photos && rev.photos.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.photos.map((photoUrl, pIdx) => (
                    <button
                      key={`${rev.id}-p-${pIdx}`}
                      type="button"
                      onClick={() =>
                        setLightboxState({
                          images: (rev.photos || []).map((url, idx) => ({
                            url,
                            caption: `${rev.productName} · ${rev.reviewerName} (#${idx + 1})`,
                          })),
                          index: pIdx,
                        })
                      }
                      className="w-16 h-16 rounded-xl overflow-hidden border border-sky-200 hover:ring-2 hover:ring-sky-400 transition-all cursor-pointer"
                    >
                      <img
                        src={photoUrl}
                        alt={rev.productName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {lightboxState && (
        <ImageLightboxModal
          isOpen
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
};
