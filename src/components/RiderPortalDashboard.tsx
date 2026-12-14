import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  MapPin,
  Navigation,
  Package,
  Phone,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Truck,
  User,
} from 'lucide-react';
import {
  AppLanguage,
  OrderRecord,
  RiderSessionState,
  RiderVehicleType,
} from '../types/shop';
import { AppThemeMode } from './SettingsView';
import { LiveCameraCaptureModal } from './LiveCameraCaptureModal';
import { ImageLightboxModal, LightboxImageItem } from './ImageLightboxModal';
import { PushNotificationPrompt } from './PushNotificationPrompt';
import {
  acceptRiderOrder,
  deliverRiderOrderWithProof,
  fetchRiderOrdersSnapshot,
  RiderOrdersSnapshot,
  updateRiderDutyProfile,
} from '../services/riderAuthService';
import { subscribeRiderCloudData } from '../services/riderFirestoreService';
import { subscribeRealtimeEvents } from '../services/realtimeSyncService';
import { claimNotificationEventOnce } from '../utils/notificationDedup';
import { playIphoneNotificationSound } from '../utils/iphoneSound';

interface RiderPortalDashboardProps {
  language: AppLanguage;
  themeMode: AppThemeMode;
  session: RiderSessionState;
  onSessionUpdated: (session: RiderSessionState) => void;
  onOrderSynced?: (order: OrderRecord) => void;
  onNotify: (message: string) => void;
}

type RiderTab = 'available' | 'active' | 'completed';

function formatKip(amount: number): string {
  return `₭${Math.max(0, Math.round(amount || 0)).toLocaleString('en-US')}`;
}

function buildMapsQueryUrl(order: OrderRecord): string {
  const parts = [
    order.branchName || order.shippingBranch,
    order.addressDetail,
    order.village,
    order.district,
    order.province,
    'Laos',
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  const query = parts.join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query || 'Vientiane Laos'
  )}`;
}

function getCarrierBadgeLabel(carrierId?: 'hal' | 'anousith'): string {
  if (carrierId === 'hal') return 'HAL Logistics';
  if (carrierId === 'anousith') return 'Anousith Express';
  return 'Mini Shop Express';
}

function isSameLocalDay(ts?: number): boolean {
  if (!ts || !Number.isFinite(ts)) return false;
  const d = new Date(ts);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export const RiderPortalDashboard: React.FC<RiderPortalDashboardProps> = ({
  language,
  themeMode,
  session,
  onSessionUpdated,
  onOrderSynced,
  onNotify,
}) => {
  const isDark = themeMode === 'dark';
  const [activeTab, setActiveTab] = useState<RiderTab>('available');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [stores, setStores] = useState<RiderOrdersSnapshot['stores']>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [togglingDuty, setTogglingDuty] = useState(false);
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [deliveringOrderId, setDeliveringOrderId] = useState<string | null>(null);
  const [cameraOrderTarget, setCameraOrderTarget] = useState<OrderRecord | null>(
    null
  );
  const [deliveryNotes, setDeliveryNotes] = useState<Record<string, string>>({});
  const [copiedPhoneOrderId, setCopiedPhoneOrderId] = useState<string | null>(null);
  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([]);

  const knownAvailableIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedOnceRef = useRef(false);
  const isOnlineRef = useRef<boolean>(session.isOnline !== false);
  isOnlineRef.current = session.isOnline !== false;

  const copy = useMemo(() => {
    if (language === 'th') {
      return {
        dutyOnline: 'ออนไลน์ · พร้อมรับงาน',
        dutyOffline: 'ออฟไลน์ · พักงานชั่วคราว',
        toggleDutyHint: 'แตะเพื่อสลับสถานะรับงาน',
        statAvailable: 'งานพร้อมรับ',
        statActive: 'กำลังจัดส่งของฉัน',
        statDeliveredToday: 'ส่งสำเร็จวันนี้',
        statDeliveredTotal: 'ส่งสำเร็จสะสม',
        tabAvailable: 'งานพร้อมรับ',
        tabActive: 'กำลังจัดส่ง',
        tabCompleted: 'ประวัติส่งสำเร็จ',
        searchPlaceholder: 'ค้นหารหัสออเดอร์, ชื่อลูกค้า, เบอร์โทร, แขวง...',
        refresh: 'รีเฟรชงาน',
        emptyAvailable: 'ยังไม่มีออเดอร์รอไรเดอร์ในขณะนี้',
        emptyActive: 'คุณยังไม่มีออเดอร์ที่กำลังจัดส่ง — กดรับงานจากแท็บ "งานพร้อมรับ"',
        emptyCompleted: 'ยังไม่มีประวัติการจัดส่งสำเร็จของคุณ',
        pickupStore: 'จุดรับสินค้า (ร้านค้า)',
        dropoffCustomer: 'ปลายทางจัดส่ง (ลูกค้า)',
        itemsLabel: 'รายการสินค้า',
        shippingFeeLabel: 'ค่าจัดส่ง',
        totalLabel: 'ยอดรวมออเดอร์',
        paidBadge: 'ชำระเงินแล้ว',
        packingBadge: 'แพ็กเสร็จพร้อมรับ',
        shippingBadge: 'กำลังจัดส่ง',
        deliveredBadge: 'จัดส่งสำเร็จแล้ว',
        acceptBtn: 'รับงานจัดส่ง (เริ่มส่ง)',
        acceptingBtn: 'กำลังรับงาน...',
        callCustomer: 'โทรหาลูกค้า',
        callStore: 'โทรหาร้าน',
        navigateMaps: 'นำทาง Google Maps',
        copyPhone: 'คัดลอกเบอร์',
        copied: 'คัดลอกแล้ว',
        notePlaceholder: 'หมายเหตุจัดส่ง (ไม่บังคับ) เช่น ส่งถึงมือผู้รับ / ฝากไว้ที่ป้อมยาม...',
        deliverCameraBtn: 'ถ่ายรูปยืนยันและปิดงานจัดส่งสำเร็จ (กล้องสด)',
        deliveringBtn: 'กำลังบันทึกและปิดงาน...',
        cameraTitle: 'ถ่ายรูปหลักฐานการจัดส่ง (กล้องสดเท่านั้น)',
        cameraInstruction:
          'ถ่ายภาพพัสดุ ณ จุดส่งมอบให้เห็นชัดเจน — กดยืนยันแล้วจะล็อกรูปหลักฐานถาวร',
        proofLocked: 'ล็อกหลักฐานส่งมอบถาวรแล้ว',
        viewProof: 'ดูรูปหลักฐานจัดส่ง',
        newJobToast: 'มีงานจัดส่งใหม่พร้อมรับแล้ว!',
        acceptedToast: 'รับงานจัดส่งเรียบร้อยแล้ว — กำลังอัปเดตให้ลูกค้าทราบ',
        deliveredToast: 'ปิดงานจัดส่งสำเร็จพร้อมรูปหลักฐานแล้ว!',
        noBackwardHint: 'ระบบเดินหน้าสถานะทางเดียว · ล็อกรูปหลักฐานถาวรหลังส่งสำเร็จ',
      };
    }
    if (language === 'en') {
      return {
        dutyOnline: 'Online · Ready for Jobs',
        dutyOffline: 'Offline · On Break',
        toggleDutyHint: 'Tap to switch duty status',
        statAvailable: 'Available Jobs',
        statActive: 'My Active',
        statDeliveredToday: 'Delivered Today',
        statDeliveredTotal: 'Total Delivered',
        tabAvailable: 'Available',
        tabActive: 'In Delivery',
        tabCompleted: 'Completed',
        searchPlaceholder: 'Search order ID, customer, phone, province...',
        refresh: 'Refresh',
        emptyAvailable: 'No delivery orders waiting for pickup right now.',
        emptyActive: 'No active deliveries yet — accept a job from Available.',
        emptyCompleted: 'You have not completed any deliveries yet.',
        pickupStore: 'Pickup Store',
        dropoffCustomer: 'Customer Drop-off',
        itemsLabel: 'Items',
        shippingFeeLabel: 'Shipping Fee',
        totalLabel: 'Order Total',
        paidBadge: 'Paid',
        packingBadge: 'Ready for Pickup',
        shippingBadge: 'In Transit',
        deliveredBadge: 'Delivered',
        acceptBtn: 'Accept & Start Delivery',
        acceptingBtn: 'Accepting...',
        callCustomer: 'Call Customer',
        callStore: 'Call Store',
        navigateMaps: 'Navigate (Maps)',
        copyPhone: 'Copy Phone',
        copied: 'Copied',
        notePlaceholder: 'Optional delivery note (e.g. handed to recipient)...',
        deliverCameraBtn: 'Capture Live Proof & Complete Delivery',
        deliveringBtn: 'Completing delivery...',
        cameraTitle: 'Live Delivery Proof Camera (Camera Only)',
        cameraInstruction:
          'Capture a clear photo of the parcel at drop-off — permanently locked once confirmed.',
        proofLocked: 'Delivery proof permanently locked',
        viewProof: 'View Delivery Proof',
        newJobToast: 'New delivery order is ready for pickup!',
        acceptedToast: 'Delivery accepted — customer notified!',
        deliveredToast: 'Delivery completed with live photo proof!',
        noBackwardHint: 'Strict one-way progression · Proof permanently locked on completion',
      };
    }
    if (language === 'zh') {
      return {
        dutyOnline: '在线 · 可接单',
        dutyOffline: '离线 · 休息中',
        toggleDutyHint: '点击切换接单状态',
        statAvailable: '待接单',
        statActive: '配送中',
        statDeliveredToday: '今日送达',
        statDeliveredTotal: '累计送达',
        tabAvailable: '待接单',
        tabActive: '配送中',
        tabCompleted: '已完成',
        searchPlaceholder: '搜索订单号、客户姓名、手机号、省份...',
        refresh: '刷新',
        emptyAvailable: '当前暂无待取货配送的订单',
        emptyActive: '您目前没有配送中的订单，请前往“待接单”接单',
        emptyCompleted: '暂无已送达的订单记录',
        pickupStore: '取货商家',
        dropoffCustomer: '客户收货地址',
        itemsLabel: '商品清单',
        shippingFeeLabel: '运费',
        totalLabel: '订单总额',
        paidBadge: '已支付',
        packingBadge: '待取货',
        shippingBadge: '配送中',
        deliveredBadge: '已送达',
        acceptBtn: '接单并开始配送',
        acceptingBtn: '正在接单...',
        callCustomer: '致电客户',
        callStore: '致电商家',
        navigateMaps: '谷歌地图导航',
        copyPhone: '复制号码',
        copied: '已复制',
        notePlaceholder: '配送备注（选填）例如：已交至本人手中...',
        deliverCameraBtn: '实时拍照确认并完成配送（仅限相机）',
        deliveringBtn: '正在保存凭证...',
        cameraTitle: '拍摄送达凭证（仅限实时相机）',
        cameraInstruction: '请清晰拍摄送达包裹照片，确认后将永久锁定无法更改',
        proofLocked: '送达凭证已永久锁定',
        viewProof: '查看送达凭证',
        newJobToast: '有新的待配送订单！',
        acceptedToast: '接单成功，已通知客户！',
        deliveredToast: '已完成配送并上传实时拍照凭证！',
        noBackwardHint: '单向状态流转 · 送达后凭证永久锁定',
      };
    }
    return {
      dutyOnline: 'ອອນລາຍ · ພ້ອມຮັບງານ',
      dutyOffline: 'ອອຟລາຍ · ພັກງານຊົ່ວຄາວ',
      toggleDutyHint: 'ແຕະເພື່ອສະຫຼັບສະຖານະຮັບງານ',
      statAvailable: 'ງານພ້ອມຮັບ',
      statActive: 'ກຳລັງຈັດສົ່ງ',
      statDeliveredToday: 'ສົ່ງສຳເລັດມື້ນີ້',
      statDeliveredTotal: 'ສົ່ງສຳເລັດທັງໝົດ',
      tabAvailable: 'ງານພ້ອມຮັບ',
      tabActive: 'ກຳລັງຈັດສົ່ງ',
      tabCompleted: 'ປະຫວັດສົ່ງສຳເລັດ',
      searchPlaceholder: 'ຄົ້ນຫາລະຫັດອໍເດີ້, ຊື່ລູກຄ້າ, ເບີໂທ, ແຂວງ...',
      refresh: 'ໂຫຼດໃໝ່',
      emptyAvailable: 'ຍັງບໍ່ມີອໍເດີ້ລໍຖ້າໄຣເດີ້ໃນຂະນະນີ້',
      emptyActive: 'ທ່ານຍັງບໍ່ມີງານທີ່ກຳລັງຈັດສົ່ງ — ກົດຮັບງານຈາກແຖບ "ງານພ້ອມຮັບ"',
      emptyCompleted: 'ຍັງບໍ່ມີປະຫວັດການຈັດສົ່ງສຳເລັດຂອງທ່ານ',
      pickupStore: 'ຈຸດຮັບສິນຄ້າ (ຮ້ານຄ້າ)',
      dropoffCustomer: 'ປາຍທາງຈັດສົ່ງ (ລູກຄ້າ)',
      itemsLabel: 'ລາຍການສິນຄ້າ',
      shippingFeeLabel: 'ຄ່າຈັດສົ່ງ',
      totalLabel: 'ຍອດລວມອໍເດີ້',
      paidBadge: 'ຊຳລະເງິນແລ້ວ',
      packingBadge: 'ກຽມພ້ອມຮັບສົ່ງ',
      shippingBadge: 'ກຳລັງຈັດສົ່ງ',
      deliveredBadge: 'ຈັດສົ່ງສຳເລັດແລ້ວ',
      acceptBtn: 'ຮັບງານຈັດສົ່ງ (ເລີ່ມສົ່ງ)',
      acceptingBtn: 'ກຳລັງຮັບງານ...',
      callCustomer: 'ໂທຫາລູກຄ້າ',
      callStore: 'ໂທຫາຮ້ານ',
      navigateMaps: 'ນຳທາງ Google Maps',
      copyPhone: 'ຄັດລອກເບີ',
      copied: 'ຄັດລອກແລ້ວ',
      notePlaceholder: 'ໝາຍເຫດການຈັດສົ່ງ (ຖ້າມີ) ເຊັ່ນ: ສົ່ງເຖິງມືຜູ້ຮັບແລ້ວ...',
      deliverCameraBtn: 'ຖ່າຍຮູບຢືນຢັນ ແລະ ປິດງານຈັດສົ່ງສຳເລັດ (ກ້ອງສົດ)',
      deliveringBtn: 'ກຳລັງບັນທຶກ ແລະ ປິດງານ...',
      cameraTitle: 'ຖ່າຍຮູບຫຼັກຖານການຈັດສົ່ງ (ກ້ອງສົດເທົ່ານັ້ນ)',
      cameraInstruction:
        'ຖ່າຍຮູບພັດສະດຸຢູ່ຈຸດສົ່ງມອບໃຫ້ຊັດເຈນ — ກົດຢືນຢັນແລ້ວຈະລັອກຮູບຫຼັກຖານຖາວອນ',
      proofLocked: 'ລັອກຮູບຫຼັກຖານຖາວອນແລ້ວ',
      viewProof: 'ເບິ່ງຮູບຫຼັກຖານຈັດສົ່ງ',
      newJobToast: 'ມີງານຈັດສົ່ງໃໝ່ພ້ອມຮັບແລ້ວ!',
      acceptedToast: 'ຮັບງານຈັດສົ່ງສຳເລັດ — ແຈ້ງເຕືອນລູກຄ້າແລ້ວ',
      deliveredToast: 'ປິດງານຈັດສົ່ງສຳເລັດພ້ອມຮູບຫຼັກຖານແລ້ວ!',
      noBackwardHint: 'ສະຖານະເດີນໜ້າທາງດຽວ · ລັອກຮູບຫຼັກຖານຖາວອນຫຼັງສົ່ງສຳເລັດ',
    };
  }, [language]);

  const mergeOrdersList = useCallback((incoming: OrderRecord[]) => {
    setOrders((prev) => {
      const byId = new Map<string, OrderRecord>();
      prev.forEach((o) => byId.set(o.orderId, o));
      incoming.forEach((remote) => {
        const existing = byId.get(remote.orderId);
        if (!existing) {
          byId.set(remote.orderId, remote);
          return;
        }
        const stageRank = (s?: string) =>
          s === 'delivered' ? 4 : s === 'shipping' ? 3 : s === 'packing' ? 2 : 1;
        if (stageRank(remote.fulfillmentStage) >= stageRank(existing.fulfillmentStage)) {
          byId.set(remote.orderId, {
            ...existing,
            ...remote,
            deliveryProofImageUrl:
              remote.deliveryProofImageUrl || existing.deliveryProofImageUrl,
          });
        }
      });
      return Array.from(byId.values()).sort(
        (a, b) => Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0)
      );
    });
  }, []);

  const notifyIfNewReadyJob = useCallback(
    (list: OrderRecord[]) => {
      const readyIds = new Set(
        list
          .filter(
            (o) =>
              (o.fulfillmentStage === 'paid' ||
                o.fulfillmentStage === 'packing' ||
                (o.fulfillmentStage === 'shipping' && !o.riderId)) &&
              !o.riderId
          )
          .map((o) => o.orderId)
      );

      if (hasLoadedOnceRef.current && isOnlineRef.current) {
        for (const oid of readyIds) {
          if (!knownAvailableIdsRef.current.has(oid)) {
            if (claimNotificationEventOnce(`rider-new-job-${oid}`)) {
              playIphoneNotificationSound();
              onNotify(`${copy.newJobToast} (#${oid})`);
            }
            break;
          }
        }
      }
      knownAvailableIdsRef.current = readyIds;
      hasLoadedOnceRef.current = true;
    },
    [copy.newJobToast, onNotify]
  );

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const snapshot = await fetchRiderOrdersSnapshot();
        mergeOrdersList(snapshot.orders);
        if (snapshot.stores.length > 0) {
          setStores((prev) => {
            const map = new Map<string, RiderOrdersSnapshot['stores'][number]>();
            prev.forEach((s) => map.set(s.id, s));
            snapshot.stores.forEach((s) => map.set(s.id, { ...map.get(s.id), ...s }));
            return Array.from(map.values());
          });
        }
        setLastSyncedAt(
          new Date().toLocaleTimeString(
            language === 'th' ? 'th-TH' : language === 'en' ? 'en-US' : 'lo-LA',
            { hour: '2-digit', minute: '2-digit', second: '2-digit' }
          )
        );
        notifyIfNewReadyJob(snapshot.orders);
      } catch (err) {
        if (!silent) {
          onNotify(
            err instanceof Error
              ? err.message
              : 'ບໍ່ສາມາດໂຫຼດລາຍການງານຈັດສົ່ງໄດ້'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [language, mergeOrdersList, notifyIfNewReadyJob, onNotify]
  );

  useEffect(() => {
    void loadOrders(false);
    const unsubCloud = subscribeRiderCloudData({
      onOrders: (cloudOrders) => {
        mergeOrdersList(cloudOrders);
        notifyIfNewReadyJob(cloudOrders);
        setLoading(false);
      },
      onStores: (cloudStores) => {
        if (cloudStores.length === 0) return;
        setStores((prev) => {
          const map = new Map<string, RiderOrdersSnapshot['stores'][number]>();
          prev.forEach((s) => map.set(s.id, s));
          cloudStores.forEach((s) => map.set(s.id, { ...map.get(s.id), ...s }));
          return Array.from(map.values());
        });
      },
    });
    const unsub = subscribeRealtimeEvents((evt) => {
      if (evt.type === 'orders_updated' || evt.type === 'storefront_updated') {
        void loadOrders(true);
      }
    });
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOrders(true);
      }
    }, 15_000);
    return () => {
      unsubCloud();
      unsub();
      window.clearInterval(pollId);
    };
  }, [loadOrders, mergeOrdersList, notifyIfNewReadyJob]);

  const storeById = useMemo(() => {
    const map = new Map<string, RiderOrdersSnapshot['stores'][number]>();
    stores.forEach((s) => {
      if (s.id) map.set(s.id, s);
    });
    return map;
  }, [stores]);

  const myRiderId = (session.riderId || '').trim();

  const { availableOrders, activeOrders, completedOrders, deliveredTodayCount } =
    useMemo(() => {
      const available: OrderRecord[] = [];
      const active: OrderRecord[] = [];
      const completed: OrderRecord[] = [];
      let todayCount = 0;

      for (const order of orders) {
        const stage = order.fulfillmentStage;
        const assignedToMe =
          Boolean(myRiderId) &&
          String(order.riderId || '').trim().toUpperCase() ===
            myRiderId.toUpperCase();
        const unassigned = !String(order.riderId || '').trim();

        if (stage === 'delivered') {
          if (assignedToMe) {
            completed.push(order);
            if (isSameLocalDay(order.orderTimestamp)) {
              todayCount += 1;
            }
          }
        } else if (stage === 'shipping') {
          if (assignedToMe) {
            active.push(order);
          } else if (unassigned) {
            available.push(order);
          }
        } else if ((stage === 'packing' || stage === 'paid') && unassigned) {
          available.push(order);
        }
      }

      // Prioritize packing orders above newly paid orders in available queue
      available.sort((a, b) => {
        const rank = (s?: string) => (s === 'shipping' ? 0 : s === 'packing' ? 1 : 2);
        const diff = rank(a.fulfillmentStage) - rank(b.fulfillmentStage);
        if (diff !== 0) return diff;
        return Number(b.orderTimestamp || 0) - Number(a.orderTimestamp || 0);
      });

      return {
        availableOrders: available,
        activeOrders: active,
        completedOrders: completed,
        deliveredTodayCount: todayCount,
      };
    }, [orders, myRiderId]);

  const visibleOrders = useMemo(() => {
    const list =
      activeTab === 'available'
        ? availableOrders
        : activeTab === 'active'
        ? activeOrders
        : completedOrders;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((o) => {
      const haystack = [
        o.orderId,
        o.customerName,
        o.customerPhone,
        o.province,
        o.district,
        o.branchName,
        o.shippingBranch,
        o.itemsSummary,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeTab, availableOrders, activeOrders, completedOrders, searchQuery]);

  const handleToggleDuty = async () => {
    if (togglingDuty) return;
    setTogglingDuty(true);
    try {
      const nextOnline = !(session.isOnline !== false);
      const updated = await updateRiderDutyProfile({ isOnline: nextOnline });
      onSessionUpdated(updated);
      onNotify(nextOnline ? copy.dutyOnline : copy.dutyOffline);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດສະຫຼັບສະຖານະໄດ້'
      );
    } finally {
      setTogglingDuty(false);
    }
  };

  const handleAcceptOrder = async (order: OrderRecord) => {
    if (acceptingOrderId) return;
    setAcceptingOrderId(order.orderId);
    try {
      const updated = await acceptRiderOrder(order.orderId, '', order, session);
      setOrders((prev) =>
        prev.map((o) => (o.orderId === updated.orderId ? updated : o))
      );
      onOrderSynced?.(updated);
      setActiveTab('active');
      onNotify(`${copy.acceptedToast} (#${updated.orderId})`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດຮັບງານຈັດສົ່ງນີ້ໄດ້'
      );
      void loadOrders(true);
    } finally {
      setAcceptingOrderId(null);
    }
  };

  const handleLiveProofCaptured = async (dataUrl: string) => {
    const target = cameraOrderTarget;
    setCameraOrderTarget(null);
    if (!target) return;
    setDeliveringOrderId(target.orderId);
    try {
      const note = deliveryNotes[target.orderId] || '';
      const updated = await deliverRiderOrderWithProof(
        target.orderId,
        {
          deliveryProofImageUrl: dataUrl,
          note,
        },
        target,
        session
      );
      setOrders((prev) =>
        prev.map((o) => (o.orderId === updated.orderId ? updated : o))
      );
      setDeliveryNotes((prev) => {
        const next = { ...prev };
        delete next[target.orderId];
        return next;
      });
      onOrderSynced?.(updated);
      setActiveTab('completed');
      onNotify(`${copy.deliveredToast} (#${updated.orderId})`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'ບໍ່ສາມາດຢືນຢັນການຈັດສົ່ງສຳເລັດໄດ້'
      );
    } finally {
      setDeliveringOrderId(null);
    }
  };

  const handleCopyPhone = async (orderId: string, phoneNumber: string) => {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      setCopiedPhoneOrderId(orderId);
      window.setTimeout(() => setCopiedPhoneOrderId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const renderVehicleIcon = (type?: RiderVehicleType) => {
    if (type === 'car') return <Car className="w-4 h-4" />;
    if (type === 'van' || type === 'tuk_tuk') return <Truck className="w-4 h-4" />;
    return <Bike className="w-4 h-4" />;
  };

  const isOnline = session.isOnline !== false;

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 pt-4 pb-12 space-y-4">
      {/* Web Push Prompt specifically scoped to Rider role */}
      <PushNotificationPrompt
        language={language}
        customerId={session.riderId}
        phone={session.phone}
        role="rider"
        onEnabled={onNotify}
      />

      {/* Duty Status Banner + Vehicle Info */}
      <div
        className={`rounded-3xl border p-4 sm:p-5 shadow-md transition-colors ${
          isDark
            ? 'bg-[#082B21]/90 border-emerald-500/30'
            : 'bg-white/95 border-emerald-200/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                isOnline
                  ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-400/40'
                  : 'bg-slate-500/20 text-slate-400 border border-slate-400/30'
              }`}
            >
              {renderVehicleIcon(session.vehicleType)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold ${
                    isOnline
                      ? isDark
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : isDark
                      ? 'text-slate-300'
                      : 'text-slate-600'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  {isOnline ? copy.dutyOnline : copy.dutyOffline}
                </span>
              </div>
              <p
                className={`text-xs mt-0.5 truncate ${
                  isDark ? 'text-emerald-200/80' : 'text-emerald-900/70'
                }`}
              >
                {session.riderId}
                {session.plateNumber ? ` · ${session.plateNumber}` : ''}
                {session.serviceProvince ? ` · ${session.serviceProvince}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={togglingDuty}
            onClick={() => void handleToggleDuty()}
            title={copy.toggleDutyHint}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition-all active:scale-[0.97] cursor-pointer ${
              isOnline
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/30'
                : isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
          </button>
        </div>

        {/* Real Metrics Strip (100% live order counts, zero fake data) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          <button
            type="button"
            onClick={() => setActiveTab('available')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'available'
                ? 'bg-amber-500/15 border-amber-400/60'
                : isDark
                ? 'bg-emerald-950/60 border-emerald-500/20 hover:border-emerald-400/40'
                : 'bg-emerald-50/70 border-emerald-100 hover:border-emerald-300'
            }`}
          >
            <p className="text-[11px] font-bold opacity-80">{copy.statAvailable}</p>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-amber-500 mt-0.5">
              {availableOrders.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'active'
                ? 'bg-emerald-500/20 border-emerald-400/70'
                : isDark
                ? 'bg-emerald-950/60 border-emerald-500/20 hover:border-emerald-400/40'
                : 'bg-emerald-50/70 border-emerald-100 hover:border-emerald-300'
            }`}
          >
            <p className="text-[11px] font-bold opacity-80">{copy.statActive}</p>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-emerald-500 mt-0.5">
              {activeOrders.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'completed'
                ? 'bg-sky-500/15 border-sky-400/60'
                : isDark
                ? 'bg-emerald-950/60 border-emerald-500/20 hover:border-emerald-400/40'
                : 'bg-emerald-50/70 border-emerald-100 hover:border-emerald-300'
            }`}
          >
            <p className="text-[11px] font-bold opacity-80">
              {copy.statDeliveredToday}
            </p>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-sky-500 mt-0.5">
              {deliveredTodayCount}
            </p>
          </button>

          <div
            className={`p-3 rounded-2xl border text-left ${
              isDark
                ? 'bg-emerald-950/60 border-emerald-500/20'
                : 'bg-emerald-50/70 border-emerald-100'
            }`}
          >
            <p className="text-[11px] font-bold opacity-80">
              {copy.statDeliveredTotal}
            </p>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-teal-500 mt-0.5">
              {completedOrders.length}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Tabs + Search & Refresh */}
      <div className="space-y-2.5">
        <div
          className={`grid grid-cols-3 p-1 rounded-2xl border ${
            isDark
              ? 'bg-[#07231B]/95 border-emerald-500/25'
              : 'bg-white/90 border-emerald-200 shadow-xs'
          }`}
        >
          {(
            [
              { key: 'available', label: copy.tabAvailable, count: availableOrders.length },
              { key: 'active', label: copy.tabActive, count: activeOrders.length },
              { key: 'completed', label: copy.tabCompleted, count: completedOrders.length },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === t.key
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : isDark
                  ? 'text-emerald-200/80 hover:text-white'
                  : 'text-emerald-900/75 hover:text-emerald-950'
              }`}
            >
              <span className="truncate">{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === t.key
                    ? 'bg-white/20 text-white'
                    : isDark
                    ? 'bg-emerald-900/90 text-emerald-300'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className={`w-full pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                isDark
                  ? 'bg-[#07231B]/90 border-emerald-500/25 text-white placeholder:text-emerald-300/50'
                  : 'bg-white/95 border-emerald-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadOrders(false)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border text-xs font-extrabold transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'bg-[#07231B]/90 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900/80'
                : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50 shadow-xs'
            }`}
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">{copy.refresh}</span>
          </button>
        </div>

        <div className="flex items-center justify-between px-1 text-[11px] opacity-75">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            {copy.noBackwardHint}
          </span>
          {lastSyncedAt && (
            <span className="font-mono inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {lastSyncedAt}
            </span>
          )}
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className={`h-44 rounded-3xl border animate-pulse ${
                isDark
                  ? 'bg-emerald-950/50 border-emerald-500/20'
                  : 'bg-white/70 border-emerald-100'
              }`}
            />
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div
          className={`rounded-3xl border p-8 sm:p-10 text-center space-y-2.5 ${
            isDark
              ? 'bg-[#07231B]/85 border-emerald-500/25'
              : 'bg-white/90 border-emerald-200/80'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 mx-auto flex items-center justify-center">
            <Package className="w-7 h-7" />
          </div>
          <p className="text-sm font-bold opacity-85">
            {activeTab === 'available'
              ? copy.emptyAvailable
              : activeTab === 'active'
              ? copy.emptyActive
              : copy.emptyCompleted}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleOrders.map((order) => {
            const firstItemStoreId = order.items?.[0]?.storeId || '';
            const storeInfo = firstItemStoreId
              ? storeById.get(firstItemStoreId)
              : undefined;
            const storeName =
              storeInfo?.name || order.items?.[0]?.storeName || 'Mini Shop';
            const storeLocation = [
              storeInfo?.village,
              storeInfo?.district,
              storeInfo?.province,
            ]
              .filter(Boolean)
              .join(', ');
            const destinationAddress = [
              order.branchName || order.shippingBranch,
              order.addressDetail,
              order.village,
              order.district,
              order.province,
            ]
              .filter(Boolean)
              .join(' · ');
            const totalQty = (order.items || []).reduce(
              (acc, it) => acc + Math.max(1, Number(it.quantity) || 1),
              0
            );
            const mapsUrl = buildMapsQueryUrl(order);
            const isAccepting = acceptingOrderId === order.orderId;
            const isDelivering = deliveringOrderId === order.orderId;

            return (
              <article
                key={order.orderId}
                className={`rounded-3xl border shadow-sm overflow-hidden transition-all ${
                  isDark
                    ? 'bg-[#07231B]/95 border-emerald-500/30'
                    : 'bg-white border-emerald-200/90'
                }`}
              >
                {/* Order Card Header */}
                <div
                  className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
                    isDark
                      ? 'bg-emerald-950/70 border-emerald-500/20'
                      : 'bg-emerald-50/75 border-emerald-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-mono text-sm sm:text-base font-extrabold">
                      #{order.orderId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                      {getCarrierBadgeLabel(order.carrierId)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        order.fulfillmentStage === 'delivered'
                          ? 'bg-sky-600 text-white'
                          : order.fulfillmentStage === 'shipping'
                          ? 'bg-teal-600 text-white'
                          : order.fulfillmentStage === 'packing'
                          ? 'bg-amber-500 text-white'
                          : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                      }`}
                    >
                      {order.fulfillmentStage === 'delivered'
                        ? copy.deliveredBadge
                        : order.fulfillmentStage === 'shipping'
                        ? copy.shippingBadge
                        : order.fulfillmentStage === 'packing'
                        ? copy.packingBadge
                        : copy.paidBadge}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono opacity-75">
                    {order.orderDate}
                  </span>
                </div>

                {/* Order Card Body */}
                <div className="p-4 space-y-3.5">
                  {/* Pickup Store & Drop-off Customer */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Store Pickup Box */}
                    <div
                      className={`p-3 rounded-2xl border space-y-1.5 ${
                        isDark
                          ? 'bg-emerald-950/50 border-emerald-500/20'
                          : 'bg-amber-50/60 border-amber-200/70'
                      }`}
                    >
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5" />
                        <span>{copy.pickupStore}</span>
                      </p>
                      <p className="text-sm font-extrabold">{storeName}</p>
                      {storeLocation && (
                        <p className="text-xs opacity-80 leading-relaxed">
                          {storeLocation}
                        </p>
                      )}
                      {storeInfo?.phone && (
                        <a
                          href={`tel:${storeInfo.phone}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300 hover:underline pt-0.5"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            {copy.callStore}: {storeInfo.phone}
                          </span>
                        </a>
                      )}
                    </div>

                    {/* Customer Drop-off Box */}
                    <div
                      className={`p-3 rounded-2xl border space-y-1.5 ${
                        isDark
                          ? 'bg-emerald-950/60 border-emerald-500/25'
                          : 'bg-emerald-50/60 border-emerald-200/80'
                      }`}
                    >
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{copy.dropoffCustomer}</span>
                      </p>
                      <p className="text-sm font-extrabold flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{order.customerName}</span>
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold">
                          {order.customerPhone}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyPhone(order.orderId, order.customerPhone)
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                            isDark
                              ? 'bg-emerald-900 text-emerald-200 hover:bg-emerald-800'
                              : 'bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {copiedPhoneOrderId === order.orderId ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>
                            {copiedPhoneOrderId === order.orderId
                              ? copy.copied
                              : copy.copyPhone}
                          </span>
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed opacity-90">
                        {destinationAddress || order.province}
                      </p>
                      {order.note && (
                        <p className="text-xs italic text-amber-600 dark:text-amber-300">
                          Note: {order.note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Items & Totals Summary */}
                  <div
                    className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isDark
                        ? 'bg-emerald-950/40 border-emerald-500/20'
                        : 'bg-slate-50/90 border-slate-200/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-extrabold">
                        {copy.itemsLabel} ({totalQty}):{' '}
                      </span>
                      <span className="opacity-90">{order.itemsSummary}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono">
                      <div>
                        <span className="opacity-70">{copy.shippingFeeLabel}: </span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-300">
                          {formatKip(order.shippingFee)}
                        </span>
                      </div>
                      <div>
                        <span className="opacity-70">{copy.totalLabel}: </span>
                        <span className="font-extrabold">
                          {formatKip(order.total)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Controls per Tab */}
                  {activeTab === 'available' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl border text-xs font-extrabold transition-colors ${
                          isDark
                            ? 'bg-emerald-950 border-emerald-500/35 text-emerald-200 hover:bg-emerald-900'
                            : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        <Navigation className="w-4 h-4 text-emerald-500" />
                        <span>{copy.navigateMaps}</span>
                      </a>
                      <button
                        type="button"
                        disabled={isAccepting || Boolean(acceptingOrderId)}
                        onClick={() => void handleAcceptOrder(order)}
                        className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-400 disabled:to-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Bike className="w-4 h-4" />
                        <span>
                          {isAccepting ? copy.acceptingBtn : copy.acceptBtn}
                        </span>
                      </button>
                    </div>
                  )}

                  {activeTab === 'active' && (
                    <div className="space-y-2.5 pt-1">
                      {/* Quick Call & Maps Row */}
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="inline-flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors"
                        >
                          <Phone className="w-4 h-4" />
                          <span>{copy.callCustomer}</span>
                        </a>
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-extrabold transition-colors ${
                            isDark
                              ? 'bg-emerald-950 border-emerald-400/40 text-emerald-200 hover:bg-emerald-900'
                              : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                          }`}
                        >
                          <Navigation className="w-4 h-4 text-emerald-500" />
                          <span>{copy.navigateMaps}</span>
                        </a>
                      </div>

                      {/* Optional Delivery Note */}
                      <input
                        type="text"
                        value={deliveryNotes[order.orderId] || ''}
                        onChange={(e) =>
                          setDeliveryNotes((prev) => ({
                            ...prev,
                            [order.orderId]: e.target.value,
                          }))
                        }
                        placeholder={copy.notePlaceholder}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                          isDark
                            ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-300/50'
                            : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />

                      {/* Mandatory Live Camera Delivery Proof CTA */}
                      <button
                        type="button"
                        disabled={isDelivering || Boolean(deliveringOrderId)}
                        onClick={() => setCameraOrderTarget(order)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-400 disabled:to-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold shadow-lg shadow-emerald-600/25 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Camera className="w-5 h-5" />
                        <span>
                          {isDelivering
                            ? copy.deliveringBtn
                            : copy.deliverCameraBtn}
                        </span>
                      </button>
                    </div>
                  )}

                  {activeTab === 'completed' && (
                    <div
                      className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                        isDark
                          ? 'bg-emerald-950/60 border-emerald-500/25'
                          : 'bg-emerald-50/70 border-emerald-200/80'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{copy.deliveredBadge}</span>
                          {order.deliveredAt && (
                            <span className="font-mono opacity-80">
                              · {order.deliveredAt}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] opacity-80 flex items-center gap-1">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>{copy.proofLocked}</span>
                        </p>
                      </div>

                      {order.deliveryProofImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImages([
                              {
                                url: order.deliveryProofImageUrl!,
                                caption: `${copy.viewProof} #${order.orderId}`,
                                subcaption: order.deliveryProofAt || order.deliveredAt,
                              },
                            ])
                          }
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                        >
                          <img
                            src={order.deliveryProofImageUrl}
                            alt={`Proof #${order.orderId}`}
                            className="w-8 h-8 rounded-lg object-cover border border-white/40"
                          />
                          <span>{copy.viewProof}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mandatory Live-Camera-Only Delivery Proof Modal (allowFileUpload STRICTLY false!) */}
      <LiveCameraCaptureModal
        isOpen={Boolean(cameraOrderTarget)}
        title={
          cameraOrderTarget
            ? `${copy.cameraTitle} · #${cameraOrderTarget.orderId}`
            : copy.cameraTitle
        }
        instructionText={copy.cameraInstruction}
        guideType="proof"
        initialFacingMode="environment"
        allowCameraSwitch={true}
        allowFileUpload={false}
        onCapture={(dataUrl) => void handleLiveProofCaptured(dataUrl)}
        onClose={() => setCameraOrderTarget(null)}
      />

      {/* Lightbox for Viewing Permanently Locked Delivery Proof Photos */}
      <ImageLightboxModal
        isOpen={lightboxImages.length > 0}
        images={lightboxImages}
        initialIndex={0}
        onClose={() => setLightboxImages([])}
      />
    </div>
  );
};
