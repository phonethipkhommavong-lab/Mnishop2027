import React, { useState } from 'react';
import { Bell, Camera, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { subscribeCurrentDeviceToWebPush } from '../services/webPushService';

const PERMISSIONS_PROMPTED_KEY = 'minishop_permissions_prompted_v1';

function buildPromptKeys(customerId?: string, phone?: string): string[] {
  const keys: string[] = [];
  if (customerId && customerId.trim()) keys.push(`id:${customerId.trim()}`);
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length >= 8) keys.push(`phone:${digits.slice(-8)}`);
  return keys;
}

export function hasCustomerPermissionsPrompted(
  customerId?: string,
  phone?: string
): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(PERMISSIONS_PROMPTED_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    const keys = buildPromptKeys(customerId, phone);
    if (keys.length === 0) return Boolean(parsed.__default__);
    return keys.some((k) => Boolean(parsed[k]));
  } catch {
    return false;
  }
}

export function markCustomerPermissionsPrompted(
  customerId?: string,
  phone?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(PERMISSIONS_PROMPTED_KEY);
    const parsed: Record<string, boolean> = raw ? JSON.parse(raw) : {};
    const keys = buildPromptKeys(customerId, phone);
    if (keys.length === 0) {
      parsed.__default__ = true;
    } else {
      keys.forEach((k) => {
        parsed[k] = true;
      });
    }
    window.localStorage.setItem(PERMISSIONS_PROMPTED_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

interface NewCustomerPermissionsModalProps {
  open: boolean;
  language: AppLanguage;
  customerId?: string;
  customerPhone?: string;
  onComplete: () => void;
}

const PERM_I18N: Record<
  AppLanguage,
  {
    badge: string;
    title: string;
    subtitle: string;
    cameraTitle: string;
    cameraDesc: string;
    notifTitle: string;
    notifDesc: string;
    allowBtn: string;
    allowingBtn: string;
    skipBtn: string;
    onceNote: string;
    grantedLabel: string;
  }
> = {
  lo: {
    badge: 'ຕັ້ງຄ່າຄັ້ງທຳອິດ',
    title: 'ຂໍອະນຸຍາດການໃຊ້ງານ',
    subtitle: 'ເພື່ອຄວາມສະດວກໃນການສະແກນສິນຄ້າ ແລະ ຮັບການແຈ້ງເຕືອນສະຖານະອໍເດີ້ແບບ Real-Time',
    cameraTitle: 'ກ້ອງຖ່າຍຮູບ (Camera)',
    cameraDesc: 'ໃຊ້ສຳລັບຖ່າຍຮູບສະແກນຄົ້ນຫາສິນຄ້າ ແລະ ແນບຫຼັກຖານການຊຳລະເງິນ',
    notifTitle: 'ການແຈ້ງເຕືອນ (Notifications)',
    notifDesc: 'ແຈ້ງເຕືອນທັນທີເມື່ອອໍເດີ້ອັບເດດ, ມີຂໍ້ຄວາມແຊັດ ຫຼື ໂປຣໂມຊັນໃໝ່',
    allowBtn: 'ອະນຸຍາດການໃຊ້ງານ',
    allowingBtn: 'ກຳລັງຂໍອະນຸຍາດ...',
    skipBtn: 'ຂ້າມໄປກ່ອນ',
    onceNote: 'ໜ້າຕ່າງນີ້ຈະສະແດງພຽງຄັ້ງດຽວຫຼັງເຂົ້າສູ່ລະບົບຄັ້ງທຳອິດ',
    grantedLabel: 'ອະນຸຍາດແລ້ວ',
  },
  th: {
    badge: 'ตั้งค่าครั้งแรก',
    title: 'ขออนุญาตการใช้งาน',
    subtitle: 'เพื่อความสะดวกในการสแกนสินค้าและรับแจ้งเตือนสถานะออเดอร์แบบเรียลไทม์',
    cameraTitle: 'กล้องถ่ายรูป (Camera)',
    cameraDesc: 'ใช้สำหรับถ่ายรูปสแกนค้นหาสินค้า และแนบหลักฐานการชำระเงิน',
    notifTitle: 'การแจ้งเตือน (Notifications)',
    notifDesc: 'แจ้งเตือนทันทีเมื่อออเดอร์อัปเดต มีข้อความแชต หรือโปรโมชันใหม่',
    allowBtn: 'อนุญาตการใช้งาน (กล้อง & การแจ้งเตือน)',
    allowingBtn: 'กำลังขออนุญาต...',
    skipBtn: 'ข้ามไปก่อน',
    onceNote: 'หน้าต่างนี้จะแสดงเพียงครั้งเดียวหลังเข้าสู่ระบบครั้งแรกเท่านั้น',
    grantedLabel: 'อนุญาตแล้ว',
  },
  en: {
    badge: 'First-Time Setup',
    title: 'Enable Permissions',
    subtitle: 'Enjoy quick visual product scanning and real-time order updates',
    cameraTitle: 'Camera',
    cameraDesc: 'Used to scan products and attach payment or support photos',
    notifTitle: 'Notifications',
    notifDesc: 'Instant alerts for order status changes, chat replies, and promos',
    allowBtn: 'Allow Camera & Notifications',
    allowingBtn: 'Requesting...',
    skipBtn: 'Skip for now',
    onceNote: 'This prompt appears only once after your first login.',
    grantedLabel: 'Allowed',
  },
  zh: {
    badge: '首次登录设置',
    title: '开启应用权限',
    subtitle: '方便您使用拍照识图搜商品并实时接收订单状态通知',
    cameraTitle: '相机权限 (Camera)',
    cameraDesc: '用于拍照搜索相似商品及上传付款凭证',
    notifTitle: '消息通知 (Notifications)',
    notifDesc: '订单更新、客服消息及优惠活动第一时间推送提醒',
    allowBtn: '允许使用（相机与通知）',
    allowingBtn: '正在请求权限...',
    skipBtn: '暂不开启',
    onceNote: '此窗口仅在首次登录后显示一次。',
    grantedLabel: '已允许',
  },
};

export const NewCustomerPermissionsModal: React.FC<NewCustomerPermissionsModalProps> = ({
  open,
  language,
  customerId,
  customerPhone,
  onComplete,
}) => {
  const c = PERM_I18N[language] || PERM_I18N.lo;
  const [isRequesting, setIsRequesting] = useState(false);
  const [cameraGranted, setCameraGranted] = useState(false);
  const [notifGranted, setNotifGranted] = useState(
    () => typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  if (!open) return null;

  const handleAllowBoth = async () => {
    if (isRequesting) return;
    setIsRequesting(true);

    try {
      // 1. Request Camera permission and immediately stop tracks so camera stays off
      if (
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices &&
        navigator.mediaDevices.getUserMedia
      ) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
          stream.getTracks().forEach((track) => track.stop());
          setCameraGranted(true);
        } catch {
          // User declined or device has no camera — continue gracefully
        }
      }

      // 2. Request Notifications & subscribe to Web Push
      try {
        const res = await subscribeCurrentDeviceToWebPush({
          customerId,
          phone: customerPhone,
          role: 'customer',
        });
        if (res.permission === 'granted') {
          setNotifGranted(true);
        }
      } catch {
        // Ignore if unsupported / denied
      }
    } finally {
      markCustomerPermissionsPrompted(customerId, customerPhone);
      setIsRequesting(false);
      onComplete();
    }
  };

  const handleSkip = () => {
    markCustomerPermissionsPrompted(customerId, customerPhone);
    onComplete();
  };

  return (
    <div
      data-customer-portal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0F172A]/55 backdrop-blur-xs p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={c.title}
    >
      <div className="w-full max-w-md bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] text-white space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10.5px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{c.badge}</span>
          </span>
          <h2 className="font-display text-lg sm:text-xl font-extrabold">
            {c.title}
          </h2>
          <p className="text-xs text-sky-50 leading-relaxed">
            {c.subtitle}
          </p>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-3.5">
          <div
            data-checkout-block="true"
            className="p-3.5 rounded-2xl bg-[#F0F7FF] border border-sky-200 flex items-start gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-sky-200 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 ms-status-icon" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0A2540]">
                  {c.cameraTitle}
                </p>
                {cameraGranted && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0284C7]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{c.grantedLabel}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {c.cameraDesc}
              </p>
            </div>
          </div>

          <div
            data-checkout-block="true"
            className="p-3.5 rounded-2xl bg-[#F0F7FF] border border-sky-200 flex items-start gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-sky-200 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 ms-status-icon" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0A2540]">
                  {c.notifTitle}
                </p>
                {notifGranted && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0284C7]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{c.grantedLabel}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {c.notifDesc}
              </p>
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={isRequesting}
              onClick={() => void handleAllowBoth()}
              className="ms-customer-cta w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-sm font-bold shadow-[0_8px_22px_-6px_rgba(2,132,199,0.5)] transition-all cursor-pointer"
            >
              {isRequesting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{isRequesting ? c.allowingBtn : c.allowBtn}</span>
            </button>

            <button
              type="button"
              disabled={isRequesting}
              onClick={handleSkip}
              className="w-full py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
            >
              {c.skipBtn}
            </button>
          </div>

          <p className="text-[11px] text-center text-slate-400">
            {c.onceNote}
          </p>
        </div>
      </div>
    </div>
  );
};
