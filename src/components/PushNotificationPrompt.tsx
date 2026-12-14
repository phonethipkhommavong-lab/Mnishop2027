import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Share, Smartphone, X } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import {
  dismissPushPromptForDays,
  getWebPushPermissionStatus,
  hasActiveDevicePushSubscription,
  isIosBrowserNeedsHomeScreen,
  isPushPromptDismissed,
  isWebPushSupported,
  sendTestPushToCurrentDevice,
  subscribeCurrentDeviceToWebPush,
} from '../services/webPushService';

interface PushNotificationPromptProps {
  language: AppLanguage;
  customerId?: string;
  phone?: string;
  role: 'customer' | 'admin' | 'shop_owner' | 'rider';
  onEnabled?: (message: string) => void;
}

export const PushNotificationPrompt: React.FC<PushNotificationPromptProps> = ({
  language,
  customerId,
  phone,
  role,
  onEnabled,
}) => {
  const [visible, setVisible] = useState(false);
  const [iosNeedsHomeScreen, setIosNeedsHomeScreen] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isPushPromptDismissed()) return;

    if (isIosBrowserNeedsHomeScreen()) {
      setIosNeedsHomeScreen(true);
      setVisible(true);
      return;
    }

    if (!isWebPushSupported()) return;
    const perm = getWebPushPermissionStatus();
    if (perm === 'denied') return;

    void hasActiveDevicePushSubscription().then((active) => {
      if (!active) {
        setVisible(true);
      }
    });
  }, [customerId, role]);

  if (!visible) return null;

  const handleDismiss = () => {
    dismissPushPromptForDays(3);
    setVisible(false);
  };

  const handleEnable = async () => {
    setIsSubscribing(true);
    const result = await subscribeCurrentDeviceToWebPush({
      customerId,
      phone,
      role,
    });
    setIsSubscribing(false);

    if (result.ok) {
      const msg =
        language === 'th'
          ? 'เปิดการแจ้งเตือนบนมือถือเรียบร้อยแล้ว!'
          : language === 'en'
          ? 'Phone notifications enabled!'
          : 'ເປີດການແຈ້ງເຕືອນເທິງມືຖືສຳເລັດແລ້ວ!';
      setDoneMessage(msg);
      onEnabled?.(msg);
      void sendTestPushToCurrentDevice(language);
      window.setTimeout(() => setVisible(false), 2600);
    } else if (result.permission === 'denied') {
      dismissPushPromptForDays(7);
      setVisible(false);
    }
  };

  return (
    <div className="fixed bottom-[104px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-md pointer-events-auto">
      <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-sky-200 dark:border-sky-800 shadow-[0_14px_34px_-10px_rgba(2,132,199,0.35)] px-3.5 py-3 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0284C7] to-[#38BDF8] text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
          {doneMessage ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : iosNeedsHomeScreen ? (
            <Smartphone className="w-5 h-5" />
          ) : (
            <BellRing className="w-5 h-5" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          {doneMessage ? (
            <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {doneMessage}
            </p>
          ) : iosNeedsHomeScreen ? (
            <>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                {language === 'th'
                  ? 'รับแจ้งเตือนเด้งขึ้นหน้าจอ iPhone โดยตรง'
                  : language === 'en'
                  ? 'Get Direct iPhone Lock-Screen Alerts'
                  : 'ຮັບແຈ້ງເຕືອນເດັ້ງຂຶ້ນໜ້າຈໍ iPhone ໂດຍກົງ'}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed flex flex-wrap items-center gap-1">
                <span>
                  {language === 'th'
                    ? 'แตะปุ่ม แชร์'
                    : language === 'en'
                    ? 'Tap Share'
                    : 'ແຕະປຸ່ມ ແຊຣ໌'}
                </span>
                <Share className="w-3.5 h-3.5 text-sky-600 inline shrink-0" />
                <span>
                  {language === 'th'
                    ? '→ เลือก "เพิ่มไปยังหน้าจอโฮม" แล้วเปิดจากไอคอน Mini Shop'
                    : language === 'en'
                    ? '→ "Add to Home Screen", then open Mini Shop icon'
                    : '→ ເລືອກ "ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ (Add to Home Screen)" ແລ້ວເປີດຈາກໄອຄອນ Mini Shop'}
                </span>
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                {language === 'th'
                  ? 'เปิดรับแจ้งเตือนบนมือถือโดยตรง'
                  : language === 'en'
                  ? 'Enable Direct Phone Notifications'
                  : 'ເປີດຮັບແຈ້ງເຕືອນເທິງມືຖືໂດຍກົງ'}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                {role === 'admin'
                  ? language === 'th'
                    ? 'แจ้งเตือนออเดอร์ใหม่และแชตลูกค้าเด้งเข้ามือถือทันที ไม่ต้องเปิดอีเมล'
                    : 'ແຈ້ງເຕືອນອໍເດີ້ໃໝ່ ແລະ ແຊັດລູກຄ້າເດັ້ງເຂົ້າມືຖືທັນທີ ບໍ່ຕ້ອງຜ່ານອີເມວ'
                  : language === 'th'
                  ? 'แจ้งเตือนสถานะจัดส่ง เงินคืน และข้อความร้านเด้งเข้ามือถือทันที ไม่ต้องผ่านเมล'
                  : 'ແຈ້ງເຕືອນສະຖານະຈັດສົ່ງ, ເງິນຄືນ ແລະ ຂໍ້ຄວາມຮ້ານເດັ້ງເຂົ້າມືຖືທັນທີ ບໍ່ຕ້ອງຜ່ານອີເມວ'}
              </p>
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubscribing}
                  onClick={handleEnable}
                  className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:from-[#0369A1] hover:to-[#0284C7] text-white text-[11px] font-extrabold shadow-xs disabled:opacity-60 cursor-pointer transition-all"
                >
                  {isSubscribing
                    ? language === 'th'
                      ? 'กำลังเปิด...'
                      : 'ກຳລັງເປີດ...'
                    : language === 'th'
                    ? 'เปิดแจ้งเตือนเลย'
                    : language === 'en'
                    ? 'Enable Now'
                    : 'ເປີດແຈ້ງເຕືອນເລີຍ'}
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  {language === 'th' ? 'ไว้ทีหลัง' : language === 'en' ? 'Later' : 'ໄວ້ພາຍຫຼັງ'}
                </button>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
