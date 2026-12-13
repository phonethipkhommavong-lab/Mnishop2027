import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  FileCheck2,
  Headphones,
  ShieldCheck,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';

export interface StorePolicyLocaleContent {
  badge: string;
  title: string;
  subtitle: string;
  clauses: Array<{
    number: string;
    heading: string;
    body: string;
  }>;
  supportHeading: string;
  supportBody: string;
  supportHours: string;
  checkReadLabel: string;
  checkAcceptLabel: string;
  mustCheckHint: string;
  continueBtn: string;
}

export const STORE_POLICY_CONTENT: Record<AppLanguage, StorePolicyLocaleContent> = {
  th: {
    badge: 'ข้อตกลงและนโยบายการใช้บริการ',
    title: 'เงื่อนไขการใช้บริการเว็บไซต์ Mini Shop',
    subtitle:
      'กรุณาอ่านรายละเอียดนโยบายการใช้บริการให้ครบถ้วนและยืนยันการยอมรับก่อนเข้าสู่หน้าโปรโมชั่นและเลือกซื้อสินค้า',
    clauses: [
      {
        number: 'ข้อที่ 1',
        heading: 'การเก็บรวบรวมข้อมูลที่อยู่และข้อมูลผู้รับสินค้า',
        body: 'เว็บไซต์ซื้อขายสินค้าออนไลน์ Mini Shop ขอสงวนสิทธิ์ในการขอข้อมูลที่อยู่และรายละเอียดการติดต่อของลูกค้า เพื่อใช้ในการดำเนินการสั่งซื้อ การจัดส่งสินค้า และการทำธุรกรรมผ่านทุกช่องทางให้สำเร็จสมบูรณ์อย่างถูกต้องและปลอดภัย',
      },
      {
        number: 'ข้อที่ 2',
        heading: 'นโยบายการยกเลิกคำสั่งซื้อหลังชำระเงิน',
        body: 'เมื่อลูกค้าได้ดำเนินการชำระเงินค่าสินค้าเรียบร้อยแล้ว ทางร้านขอสงวนสิทธิ์ไม่อนุญาตให้ยกเลิกคำสั่งซื้อหรือเปลี่ยนแปลงรายการได้ในทุกกรณี กรุณาตรวจสอบรายละเอียดสินค้าและยอดชำระให้ถี่ถ้วนก่อนยืนยัน',
      },
      {
        number: 'ข้อที่ 3',
        heading: 'เงื่อนไขการชำระเงินก่อนการจัดส่งสินค้า',
        body: 'เว็บไซต์ Mini Shop ดำเนินการเรียกเก็บชำระเงินค่าสินค้าและค่าบริการล่วงหน้าก่อนเริ่มขั้นตอนการแพ็คและจัดส่งสินค้าให้แก่ลูกค้าทุกคำสั่งซื้อ',
      },
    ],
    supportHeading: 'ช่องทางแจ้งปัญหาและฝ่ายบริการลูกค้า',
    supportBody:
      'หากพบปัญหาเกี่ยวกับการสั่งซื้อ การชำระเงิน หรือการจัดส่งสินค้า กรุณาแจ้งให้ทราบและติดต่อฝ่ายบริการลูกค้าทันที',
    supportHours: 'เวลาทำการ: 08:00 น. – 20:00 น. (8 โมงเช้า ถึง 8 โมงเย็น)',
    checkReadLabel: 'ฉันได้อ่านเงื่อนไขทั้งหมดแล้ว',
    checkAcceptLabel: 'ฉันยอมรับเงื่อนไขทั้งหมดจากทางเว็บไซต์ที่ได้กำหนดมา',
    mustCheckHint: 'กรุณาติ๊กถูกทั้ง 2 ช่องด้านบนเพื่อยืนยันและดำเนินการต่อ',
    continueBtn: 'ยอมรับและดำเนินการต่อ',
  },
  lo: {
    badge: 'ຂໍ້ກຳນົດ ແລະ ນະໂຍບາຍການໃຊ້ບໍລິການ',
    title: 'ເງື່ອນໄຂການໃຊ້ບໍລິການເວັບໄຊ Mini Shop',
    subtitle:
      'ກະລຸນາອ່ານລາຍລະອຽດນະໂຍບາຍໃຫ້ຄົບຖ້ວນ ແລະ ກົດຢືນຢັນການຍອມຮັບກ່ອນເຂົ້າສູ່ໜ້າໂປຣໂມຊັນ ແລະ ຊື້ສິນຄ້າ',
    clauses: [
      {
        number: 'ຂໍ້ທີ 1',
        heading: 'ການຂໍຂໍ້ມູນທີ່ຢູ່ ແລະ ຂໍ້ມູນການຕິດຕໍ່ລູກຄ້າ',
        body: 'ເວັບໄຊຂາຍສິນຄ້າອອນລາຍ Mini Shop ຂໍສະຫງວນສິດໃນການຂໍຂໍ້ມູນທີ່ຢູ່ ແລະ ລາຍລະອຽດການຕິດຕໍ່ຂອງລູກຄ້າ ເພື່ອໃຊ້ໃນການດຳເນີນທຸລະກຳ ແລະ ການຈັດສົ່ງສິນຄ້າຜ່ານທຸກຊ່ອງທາງໃຫ້ສຳເລັດສົມບູນແບບ.',
      },
      {
        number: 'ຂໍ້ທີ 2',
        heading: 'ນະໂຍບາຍການຍົກເລີກສິນຄ້າຫຼັງຊຳລະເງິນ',
        body: 'ທ່ານບໍ່ສາມາດຍົກເລີກສິນຄ້າ ຫຼື ຄຳສັ່ງຊື້ໄດ້ໃນທຸກກໍລະນີເມື່ອທ່ານໄດ້ດຳເນີນການຊຳລະເງິນໄປແລ້ວ. ກະລຸນາກວດສອບລາຍການ ແລະ ຍອດເງິນໃຫ້ລະອຽດກ່ອນຊຳລະ.',
      },
      {
        number: 'ຂໍ້ທີ 3',
        heading: 'ເງື່ອນໄຂການຮຽກເກັບເງິນກ່ອນຈັດສົ່ງສິນຄ້າ',
        body: 'ທາງເວັບໄຊ Mini Shop ຈະທຳການຮຽກເກັບຊຳລະເງິນຄ່າສິນຄ້າ ແລະ ຄ່າບໍລິການກ່ອນທີ່ຈະເລີ່ມຂັ້ນຕອນການແພັກ ແລະ ຈັດສົ່ງສິນຄ້າໃຫ້ແກ່ລູກຄ້າ.',
      },
    ],
    supportHeading: 'ແຈ້ງບັນຫາ ແລະ ຕິດຕໍ່ຝ່າຍບໍລິການລູກຄ້າ',
    supportBody:
      'ຫາກທ່ານພົບບັນຫາກ່ຽວກັບການສັ່ງຊື້ ການຊຳລະເງິນ ຫຼື ການຈັດສົ່ງ ໂປຣດແຈ້ງໃຫ້ຊາບ ແລະ ຮີບຕິດຕໍ່ຝ່າຍບໍລິການລູກຄ້າທັນທີ.',
    supportHours: 'ເວລາທຳການ: 08:00 ໂມງເຊົ້າ – 20:00 ໂມງແລງ',
    checkReadLabel: 'ຂ້ອຍໄດ້ອ່ານເງື່ອນໄຂທັງໝົດແລ້ວ',
    checkAcceptLabel: 'ຂ້ອຍຍອມຮັບເງື່ອນໄຂທັງໝົດຈາກທາງເວັບໄຊທີ່ໄດ້ກຳນົດມາ',
    mustCheckHint: 'ກະລຸນາຕິ๊กຖືກທັງ 2 ຊ່ອງດ້ານເທິງເພື່ອກົດຍອມຮັບ ແລະ ໄປໜ້າຕໍ່ໄປ',
    continueBtn: 'ຍອມຮັບ ແລະ ດຳເນີນການຕໍ່',
  },
  en: {
    badge: 'Terms & Service Policy',
    title: 'Mini Shop Terms of Service',
    subtitle:
      'Please read our service policy carefully and confirm both checkboxes below before proceeding to promotions and shopping.',
    clauses: [
      {
        number: 'Clause 1',
        heading: 'Collection of Customer Address & Delivery Information',
        body: 'Mini Shop reserves the right to request accurate customer shipping addresses and contact details in order to fulfill orders and complete transactions seamlessly across all channels.',
      },
      {
        number: 'Clause 2',
        heading: 'Non-Cancellation Policy After Payment',
        body: 'Once payment has been completed, orders cannot be cancelled under any circumstances. Please carefully verify all items, sizes, and totals prior to payment.',
      },
      {
        number: 'Clause 3',
        heading: 'Pre-Payment Prior to Dispatch',
        body: 'Mini Shop collects full payment for all products and applicable fees before packing and dispatching any shipment.',
      },
    ],
    supportHeading: 'Customer Support & Issue Reporting',
    supportBody:
      'If you encounter any issue with your order, payment, or shipment, please notify and contact our customer support team immediately.',
    supportHours: 'Operating Hours: 08:00 AM – 08:00 PM (Daily)',
    checkReadLabel: 'I have read all the terms and conditions',
    checkAcceptLabel: 'I accept all terms and conditions established by this website',
    mustCheckHint: 'Please tick both checkboxes above to accept and continue',
    continueBtn: 'Accept & Continue',
  },
  zh: {
    badge: '服务条款与使用政策',
    title: 'Mini Shop 网站服务条款',
    subtitle: '进入促销页面和购物前，请仔细阅读并勾选确认以下全部服务条款。',
    clauses: [
      {
        number: '第一条',
        heading: '收货地址及联系信息收集',
        body: 'Mini Shop 网上商城保留收集客户准确收货地址与联系方式的权利，以确保各渠道交易与商品配送顺利完成。',
      },
      {
        number: '第二条',
        heading: '付款后不可取消订单政策',
        body: '客户完成付款后，在任何情况下均不可取消订单。付款前请务必仔细核对商品、尺码及金额。',
      },
      {
        number: '第三条',
        heading: '先付款后发货规则',
        body: '本网站所有订单均采取先收取全额款项，随后再进行商品打包与物流发货的流程。',
      },
    ],
    supportHeading: '问题反馈与客户服务',
    supportBody: '如您在使用过程中遇到任何订单、支付或配送问题，请立即联系我们的客服团队处理。',
    supportHours: '服务时间：每天 08:00 – 20:00（早8点至晚8点）',
    checkReadLabel: '我已完整阅读全部条款与条件',
    checkAcceptLabel: '我接受本网站规定的全部条款与条件',
    mustCheckHint: '请勾选上方全部两项确认框后再点击同意继续',
    continueBtn: '同意并继续',
  },
};

interface PostLoginTermsModalProps {
  open: boolean;
  sessionKey: number;
  language: AppLanguage;
  onAcceptAll: () => void;
}

export const PostLoginTermsModal: React.FC<PostLoginTermsModalProps> = ({
  open,
  sessionKey,
  language,
  onAcceptAll,
}) => {
  const [hasReadAll, setHasReadAll] = useState(false);
  const [hasAcceptedAll, setHasAcceptedAll] = useState(false);

  // Reset both checkboxes every time a customer logs in or switches account
  useEffect(() => {
    if (open) {
      setHasReadAll(false);
      setHasAcceptedAll(false);
    }
  }, [open, sessionKey]);

  if (!open) return null;

  const content = STORE_POLICY_CONTENT[language];
  const canProceed = hasReadAll && hasAcceptedAll;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5 touch-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-login-terms-title"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-sky-200 max-h-[92vh] flex flex-col overflow-hidden touch-auto">
        {/* Official Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0284C7] via-[#0369A1] to-[#0C4A6E] text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-sky-100">
                {content.badge}
              </p>
              <h2
                id="post-login-terms-title"
                className="font-display text-base sm:text-lg font-bold leading-snug"
              >
                {content.title}
              </h2>
            </div>
          </div>
          <p className="text-xs text-sky-100/90 mt-2 leading-relaxed">
            {content.subtitle}
          </p>
        </div>

        {/* Scrollable Clauses */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3 bg-[#F8FCFF]">
          {content.clauses.map((clause, index) => (
            <div
              key={clause.number}
              className="p-3.5 rounded-2xl bg-white border border-sky-100 shadow-2xs space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-extrabold bg-sky-100 text-sky-800 shrink-0">
                  {clause.number}
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                  {clause.heading}
                </h3>
              </div>
              <p
                className={`text-xs leading-relaxed ${
                  index === 1 ? 'text-rose-800 font-medium' : 'text-slate-600'
                }`}
              >
                {clause.body}
              </p>
            </div>
          ))}

          {/* Customer Support Hours Box */}
          <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Headphones className="w-4 h-4" />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-sky-950">
                {content.supportHeading}
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                {content.supportBody}
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 bg-white border border-sky-200 px-2.5 py-1 rounded-lg mt-1">
                <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>{content.supportHours}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Mandatory Dual Checkboxes + Accept Action Footer */}
        <div className="px-4 sm:px-5 py-4 bg-white border-t border-sky-100 space-y-3 shrink-0">
          <div className="space-y-2">
            {/* Checkbox 1: Read all terms */}
            <button
              type="button"
              role="checkbox"
              aria-checked={hasReadAll}
              onClick={() => setHasReadAll((prev) => !prev)}
              className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                hasReadAll
                  ? 'bg-blue-50/70 border-blue-400'
                  : 'bg-slate-50 border-slate-200 hover:border-sky-300'
              }`}
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                  hasReadAll
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                {content.checkReadLabel}
              </span>
            </button>

            {/* Checkbox 2: Accept all website terms */}
            <button
              type="button"
              role="checkbox"
              aria-checked={hasAcceptedAll}
              onClick={() => setHasAcceptedAll((prev) => !prev)}
              className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                hasAcceptedAll
                  ? 'bg-blue-50/70 border-blue-400'
                  : 'bg-slate-50 border-slate-200 hover:border-sky-300'
              }`}
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                  hasAcceptedAll
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                {content.checkAcceptLabel}
              </span>
            </button>
          </div>

          {!canProceed && (
            <p className="text-[11px] font-medium text-amber-700 text-center">
              {content.mustCheckHint}
            </p>
          )}

          <button
            type="button"
            disabled={!canProceed}
            onClick={onAcceptAll}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-xl shadow-xs transition-colors"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{content.continueBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
