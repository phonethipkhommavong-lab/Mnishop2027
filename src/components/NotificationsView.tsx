import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  MessageCircle,
  Package,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  AppNotification,
  AppNotificationType,
} from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { BackReturnButton } from './BackReturnButton';

type FilterTab = 'all' | 'orders' | 'chat' | 'reviews' | 'promos';

interface NotificationsViewProps {
  notifications: AppNotification[];
  language: AppLanguage;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onTestSound: () => void;
  onBack: () => void;
  onOpenNotification: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (id: string) => void;
}

const UI_COPY: Record<
  AppLanguage,
  {
    title: string;
    soundOn: string;
    soundOff: string;
    testSound: string;
    markAllRead: string;
    emptyTitle: string;
    emptyDesc: string;
    timesUnit: string;
    newBadge: string;
    viewHistory: string;
    hideHistory: string;
    tabs: Record<FilterTab, string>;
    goLabel: Record<AppNotificationType, string>;
  }
> = {
  th: {
    title: 'การแจ้งเตือน',
    soundOn: 'เสียง iPhone เปิด',
    soundOff: 'เสียงปิด',
    testSound: 'ทดสอบเสียง',
    markAllRead: 'อ่านทั้งหมด',
    emptyTitle: 'ยังไม่มีข้อความแจ้งเตือน',
    emptyDesc:
      'การชำระเงิน อัปเดตสถานะสินค้า แชตกับร้าน รีวิว ออเดอร์ยกเลิก และโปรโมชั่นรายวันจะแสดงที่นี่',
    timesUnit: 'ข้อความ',
    newBadge: 'ใหม่',
    viewHistory: 'ดูประวัติ',
    hideHistory: 'ซ่อน',
    tabs: {
      all: 'ทั้งหมด',
      orders: 'ออเดอร์',
      chat: 'แชตร้าน',
      reviews: 'รีวิว',
      promos: 'โปรโมชั่น',
    },
    goLabel: {
      payment_success: 'ดูการชำระเงิน',
      order_status: 'ดูสถานะสินค้า',
      order_cancelled: 'ดูตะกร้า',
      review_comment: 'ดูรีวิว',
      store_chat: 'เปิดแชตร้าน',
      daily_promo: 'ดูโปรโมชั่น',
    },
  },
  lo: {
    title: 'ການແຈ້ງເຕືອນ',
    soundOn: 'ສຽງ iPhone ເປີດ',
    soundOff: 'ປິດສຽງ',
    testSound: 'ທົດສອບສຽງ',
    markAllRead: 'ອ່ານທັງໝົດ',
    emptyTitle: 'ຍັງບໍ່ມີຂໍ້ຄວາມແຈ້ງເຕືອນ',
    emptyDesc:
      'ການຊຳລະເງິນ ອັບເດດສະຖານະສິນຄ້າ ແຊັດກັບຮ້ານ ຣີວິວ ອໍເດີ້ຍົກເລີກ ແລະ ໂປຣໂມຊັນປະຈຳວັນຈະສະແດງທີ່ນີ້',
    timesUnit: 'ຂໍ້ຄວາມ',
    newBadge: 'ໃໝ່',
    viewHistory: 'ເບິ່ງປະຫວັດ',
    hideHistory: 'ເຊື່ອງ',
    tabs: {
      all: 'ທັງໝົດ',
      orders: 'ອໍເດີ້',
      chat: 'ແຊັດຮ້ານ',
      reviews: 'ຣີວິວ',
      promos: 'ໂປຣໂມຊັນ',
    },
    goLabel: {
      payment_success: 'ເບິ່ງການຊຳລະ',
      order_status: 'ເບິ່ງສະຖານະ',
      order_cancelled: 'ໄປກະຕ່າ',
      review_comment: 'ເບິ່ງຣີວິວ',
      store_chat: 'ເປີດແຊັດຮ້ານ',
      daily_promo: 'ເບິ່ງໂປຣໂມຊັນ',
    },
  },
  en: {
    title: 'Notifications',
    soundOn: 'iPhone Sound ON',
    soundOff: 'Sound OFF',
    testSound: 'Test Sound',
    markAllRead: 'Mark all read',
    emptyTitle: 'No notifications yet',
    emptyDesc:
      'Payments, order status updates, store chat, reviews, cancelled orders, and daily promos appear here.',
    timesUnit: 'msgs',
    newBadge: 'New',
    viewHistory: 'History',
    hideHistory: 'Hide',
    tabs: {
      all: 'All',
      orders: 'Orders',
      chat: 'Chat',
      reviews: 'Reviews',
      promos: 'Promos',
    },
    goLabel: {
      payment_success: 'View payment',
      order_status: 'Track order',
      order_cancelled: 'Open cart',
      review_comment: 'View review',
      store_chat: 'Open chat',
      daily_promo: 'View promo',
    },
  },
  zh: {
    title: '消息通知',
    soundOn: 'iPhone 提示音开',
    soundOff: '静音',
    testSound: '试听',
    markAllRead: '全部已读',
    emptyTitle: '暂无通知消息',
    emptyDesc:
      '付款成功、订单状态更新、店铺聊天、评价、取消订单及每日优惠通知都将显示在此处',
    timesUnit: '条消息',
    newBadge: '新',
    viewHistory: '查看记录',
    hideHistory: '收起',
    tabs: {
      all: '全部',
      orders: '订单',
      chat: '聊天',
      reviews: '评价',
      promos: '优惠',
    },
    goLabel: {
      payment_success: '查看付款',
      order_status: '查看状态',
      order_cancelled: '查看购物车',
      review_comment: '查看评价',
      store_chat: '进入聊天',
      daily_promo: '查看优惠',
    },
  },
};

function matchesFilter(type: AppNotificationType, tab: FilterTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'orders') {
    return (
      type === 'payment_success' ||
      type === 'order_status' ||
      type === 'order_cancelled'
    );
  }
  if (tab === 'chat') return type === 'store_chat';
  if (tab === 'reviews') return type === 'review_comment';
  return type === 'daily_promo';
}

function getTypeStyle(type: AppNotificationType): {
  icon: React.ReactNode;
  boxClass: string;
  badgeClass: string;
  linkClass: string;
} {
  switch (type) {
    case 'payment_success':
      return {
        icon: <CheckCircle2 className="w-4 h-4" />,
        boxClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        badgeClass: 'bg-emerald-600 text-white',
        linkClass: 'text-emerald-700',
      };
    case 'order_status':
      return {
        icon: <Package className="w-4 h-4" />,
        boxClass: 'bg-sky-50 text-sky-700 border-sky-200',
        badgeClass: 'bg-sky-600 text-white',
        linkClass: 'text-sky-700',
      };
    case 'order_cancelled':
      return {
        icon: <XCircle className="w-4 h-4" />,
        boxClass: 'bg-rose-50 text-rose-700 border-rose-200',
        badgeClass: 'bg-rose-600 text-white',
        linkClass: 'text-rose-700',
      };
    case 'review_comment':
      return {
        icon: <Star className="w-4 h-4 fill-amber-400 text-amber-500" />,
        boxClass: 'bg-amber-50 text-amber-700 border-amber-200',
        badgeClass: 'bg-amber-500 text-white',
        linkClass: 'text-amber-700',
      };
    case 'store_chat':
      return {
        icon: <MessageCircle className="w-4 h-4" />,
        boxClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        badgeClass: 'bg-indigo-600 text-white',
        linkClass: 'text-indigo-700',
      };
    case 'daily_promo':
    default:
      return {
        icon: <Sparkles className="w-4 h-4" />,
        boxClass: 'bg-orange-50 text-orange-700 border-orange-200',
        badgeClass: 'bg-orange-500 text-white',
        linkClass: 'text-orange-700',
      };
  }
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  language,
  soundEnabled,
  onToggleSound,
  onTestSound,
  onBack,
  onOpenNotification,
  onMarkAllRead,
  onDeleteNotification,
}) => {
  const t = TRANSLATIONS[language];
  const c = UI_COPY[language];
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const sorted = useMemo(
    () => [...notifications].sort((a, b) => b.updatedAt - a.updatedAt),
    [notifications]
  );

  const filtered = useMemo(
    () => sorted.filter((n) => matchesFilter(n.type, activeFilter)),
    [sorted, activeFilter]
  );

  const totalUnread = useMemo(
    () =>
      notifications.reduce(
        (sum, n) => sum + (n.read ? 0 : Math.max(1, n.unreadCount)),
        0
      ),
    [notifications]
  );

  const countUnreadForTab = (tab: FilterTab) =>
    notifications
      .filter((n) => matchesFilter(n.type, tab) && !n.read)
      .reduce((sum, n) => sum + Math.max(1, n.unreadCount), 0);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="max-w-3xl mx-auto px-3 sm:px-6 pt-4 pb-16 min-h-[65vh] space-y-3">
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Bell className="w-4 h-4" />
            {totalUnread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center border border-white">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-sky-950 truncate">
              {c.title}
            </h1>
            <p className="text-[11px] text-slate-500 font-mono-tabular">
              {notifications.length} {c.timesUnit}
            </p>
          </div>
        </div>

        <BackReturnButton compact onClick={onBack} label={t.backBtn} />
      </div>

      {/* Sound Controls (iPhone Mode) + Mark All Read */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-sky-100">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
              soundEnabled
                ? 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span>{soundEnabled ? c.soundOn : c.soundOff}</span>
          </button>

          <button
            type="button"
            onClick={onTestSound}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 transition-colors"
          >
            <span>🔔 {c.testSound}</span>
          </button>
        </div>

        {totalUnread > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{c.markAllRead}</span>
          </button>
        )}
      </div>

      {/* Horizontal Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {(['all', 'orders', 'chat', 'reviews', 'promos'] as FilterTab[]).map(
          (tab) => {
            const isActive = activeFilter === tab;
            const tabUnread = countUnreadForTab(tab);
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveFilter(tab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white text-slate-700 border-sky-100 hover:bg-sky-50'
                }`}
              >
                <span>{c.tabs[tab]}</span>
                {tabUnread > 0 && (
                  <span
                    className={`min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono-tabular flex items-center justify-center ${
                      isActive
                        ? 'bg-white text-sky-700'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {tabUnread}
                  </span>
                )}
              </button>
            );
          }
        )}
      </div>

      {/* Slim Stacked Notification Rows (Compact List, NOT Large Bulky Blocks) */}
      {filtered.length === 0 ? (
        <div className="py-12 px-5 rounded-2xl bg-white border border-sky-100 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-400 mx-auto flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-800">{c.emptyTitle}</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            {c.emptyDesc}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-sky-100 divide-y divide-sky-100 overflow-hidden shadow-xs">
          {filtered.map((item) => {
            const style = getTypeStyle(item.type);
            const hasHistory =
              item.count > 1 && item.history && item.history.length > 1;
            const isExpanded = Boolean(expandedIds[item.id]);

            return (
              <div
                key={item.id}
                className={`transition-colors ${
                  item.read ? 'bg-white hover:bg-slate-50/70' : 'bg-sky-50/45 hover:bg-sky-50/80'
                }`}
              >
                <div className="flex items-start gap-2.5 px-3 py-2.5">
                  {/* Clickable Main Row Content -> Links Directly to Target Menu */}
                  <button
                    type="button"
                    onClick={() => onOpenNotification(item)}
                    className="flex-1 min-w-0 flex items-start gap-3 text-left group"
                  >
                    {/* Left Icon with Top-Right Numeric Count Badge */}
                    <div className="relative shrink-0 mt-0.5">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center ${style.boxClass}`}
                      >
                        {style.icon}
                      </div>
                      {/* Always show numeric count badge on top when count >= 1 */}
                      <span
                        title={`${item.count} ${c.timesUnit}`}
                        className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold font-mono-tabular flex items-center justify-center border border-white shadow-xs ${
                          !item.read ? 'bg-rose-500 text-white' : style.badgeClass
                        }`}
                      >
                        {item.count > 99 ? '99+' : item.count}
                      </span>
                    </div>

                    {/* Row Text Content */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!item.read && (
                            <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" />
                          )}
                          <p
                            className={`text-xs sm:text-[13px] leading-snug truncate ${
                              item.read
                                ? 'font-semibold text-slate-800'
                                : 'font-extrabold text-slate-950'
                            }`}
                          >
                            {item.title[language]}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono-tabular text-slate-400 whitespace-nowrap shrink-0">
                          {item.timeLabel}
                        </span>
                      </div>

                      <p className="text-[11px] sm:text-xs text-slate-600 leading-snug line-clamp-2 break-words">
                        {item.body[language]}
                      </p>

                      {/* Bottom Compact Meta Strip: Repeat Count + Deep-link Hint */}
                      <div className="flex items-center flex-wrap gap-2 pt-0.5">
                        {item.count > 1 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono-tabular text-[10px] font-bold">
                            ×{item.count} {c.timesUnit}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-0.5 text-[10px] font-bold group-hover:underline ${style.linkClass}`}
                        >
                          <span>{c.goLabel[item.type]}</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Right Compact Action Controls (Expand Group History / Delete) */}
                  <div className="flex flex-col items-end gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onDeleteNotification(item.id)}
                      aria-label="Delete notification"
                      className="p-1 text-slate-300 hover:text-rose-500 rounded-md transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    {hasHistory && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.id)}
                        aria-label={isExpanded ? c.hideHistory : c.viewHistory}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 text-[10px] font-bold transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Grouped Message Log when repeated count > 1 */}
                {hasHistory && isExpanded && (
                  <div className="px-4 pb-2.5 pl-14 space-y-1 bg-slate-50/70 border-t border-sky-50">
                    {item.history!.slice(0, 8).map((entry, idx) => (
                      <div
                        key={`${item.id}-hist-${idx}`}
                        className="flex items-start justify-between gap-2 text-[11px] text-slate-600 pt-1.5"
                      >
                        <span className="break-words leading-snug">
                          • {entry.body[language]}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                          {entry.timeLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
