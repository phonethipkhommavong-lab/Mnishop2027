import { AppLanguage, OrderRecord } from '../types/shop';
import { getCarrierInfoByNameOrId } from '../data/laoShipping';
import { CUSTOMER_BANK_OPTIONS } from '../components/BankLogos';
import { drawCode128OnCanvas } from './code128Barcode';

export const RECEIPT_STORE_LOGO_URL =
  '/assets/clean/minishop_logo_2027.png?v=2027mn3';
export const RECEIPT_PAID_STAMP_URL =
  '/assets/clean/receipt_paid_stamp.png';
export const FIXED_STORE_OWNER_NAME = '(ທ້າວ ພອນທິບ ຄຳມະວົງ)';
export const RECEIPT_FACEBOOK_NAME = 'Mini Shop';
export const RECEIPT_WHATSAPP_PHONE = '02097315462';

export function getCleanBillCode(orderId: string): string {
  return String(orderId || '')
    .replace(/^#+/, '')
    .trim();
}

export interface ReceiptDateTimeInfo {
  paidDateDot: string; // e.g. 23.12.2026
  paidDateSlash: string; // e.g. 23/12/2026
  paidTimeHm: string; // e.g. 22:45
  paidDateTimeDisplay: string; // e.g. 23.12.2026 · 22:45
  watermarkText: string; // e.g. Mini Shop pay Time 23/12/2026 22:45
}

function parseDateCandidate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try native parse first (ISO or US format)
  const native = new Date(trimmed);
  if (!Number.isNaN(native.getTime()) && native.getFullYear() >= 2020) {
    return native;
  }

  // Try DD/MM/YYYY [HH:MM[:SS]] or DD.MM.YYYY [HH:MM[:SS]]
  const m = trimmed.match(
    /(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year > 2400) year -= 543; // Buddhist Era -> Gregorian
    const hour = m[4] ? Number(m[4]) : 0;
    const minute = m[5] ? Number(m[5]) : 0;
    const second = m[6] ? Number(m[6]) : 0;
    const d = new Date(year, month - 1, day, hour, minute, second);
    if (!Number.isNaN(d.getTime())) return d;
  }

  return null;
}

export function resolveReceiptDateTime(order: OrderRecord): ReceiptDateTimeInfo {
  let d: Date | null = null;
  if (typeof order.paidAtTimestamp === 'number' && order.paidAtTimestamp > 0) {
    d = new Date(order.paidAtTimestamp);
  }
  if (!d || Number.isNaN(d.getTime())) {
    d = parseDateCandidate(order.paidAt);
  }
  if (!d && typeof order.orderTimestamp === 'number' && order.orderTimestamp > 0) {
    d = new Date(order.orderTimestamp);
  }
  if (!d) {
    d = parseDateCandidate(order.orderDate);
  }
  if (!d || Number.isNaN(d.getTime())) {
    d = new Date();
  }

  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');

  const paidDateDot = `${dd}.${mm}.${yyyy}`;
  const paidDateSlash = `${dd}/${mm}/${yyyy}`;
  const paidTimeHm = `${hh}:${min}`;
  return {
    paidDateDot,
    paidDateSlash,
    paidTimeHm,
    paidDateTimeDisplay: `${paidDateDot} · ${paidTimeHm}`,
    watermarkText: `Mini Shop pay Time ${paidDateSlash} ${paidTimeHm}`,
  };
}

export interface ReceiptCopy {
  modalTitle: string;
  tabStoreBill: string;
  tabShippingBill: string;
  billTitle: string;
  billCodeLabel: string;
  customerInfoTitle: string;
  dateLabel: string;
  customerNameLabel: string;
  phoneLabel: string;
  addressLabel: string;
  branchLabel: string;
  paidViaLabel: string;
  colNo: string;
  colItem: string;
  colQty: string;
  colPrice: string;
  colTotal: string;
  subtotalLabel: string;
  systemFeeLabel: string;
  shippingFeeLabel: string;
  discountLabel: string;
  storeCreditLabel: string;
  grandTotalLabel: string;
  paymentChannelHeading: string;
  ownerRoleLabel: string;
  paidAccountPrefix: string;
  notePrefix: string;
  legalNoteBody: string;
  downloadBtn: string;
  downloadingBtn: string;
  printBtn: string;
  trackBtn: string;
  cancelledStamp: string;
  refundedStamp: string;
  emptyShippingTitle: string;
  emptyShippingDesc: string;
  packingProofLabel: string;
  shippingBillProofLabel: string;
  deliveryProofLabel: string;
  pdfBillLabel: string;
  openPdfBtn: string;
  downloadSuccess: string;
  downloadError: string;
}

export const RECEIPT_I18N: Record<AppLanguage, ReceiptCopy> = {
  lo: {
    modalTitle: 'ໃບບິນຮ້ານ Mini Shop',
    tabStoreBill: 'ບິນຈາກທາງຮ້ານ',
    tabShippingBill: 'ບິນຈາກຂົນສົ່ງ',
    billTitle: 'ໃບບິນຮ້ານ Minishop',
    billCodeLabel: 'ເລກໃບບິນຮ້ານ :',
    customerInfoTitle: 'ຂໍ້ມູນລູກຄ້າ',
    dateLabel: 'ວັນທີ',
    customerNameLabel: 'ຊື່ ລູກຄ້າ',
    phoneLabel: 'ເບີຕິດຕໍ່',
    addressLabel: 'ທີ່ຢູ່',
    branchLabel: 'ສາຂາ ທີ່ຝາກ',
    paidViaLabel: 'ຊຳລະຜ່ານ',
    colNo: 'ລຳດັບ',
    colItem: 'ລາຍການສິນຄ້າ',
    colQty: 'ຈຳນວນ',
    colPrice: 'ລາຄາ',
    colTotal: 'ລາຄາລວມ',
    subtotalLabel: 'ລາຄາລວມ',
    systemFeeLabel: 'ຄ່າທຳນຽມລະບົບ',
    shippingFeeLabel: 'ຄ່າຈັດສົ່ງ',
    discountLabel: 'ສ່ວນຫຼຸດ',
    storeCreditLabel: 'ຍອດສະສົມທີ່ໃຊ້',
    grandTotalLabel: 'ລາຄາລວມທັງໝົດ',
    paymentChannelHeading: 'ຊ່ອງທາງການຈ່າຍເງິນ',
    ownerRoleLabel: 'ເຈົ້າຂອງຮ້ານ',
    paidAccountPrefix: 'ບັນຊີທີ່ຊຳລະ',
    notePrefix: 'ໝາຍເຫດ:',
    legalNoteBody:
      'ບິນນີ້ໃຊ້ສະເພາະການທຸລະກຳສຳເລັດໃນແອັບ Minishop ເທົ່ານັ້ນ ຖ້າຫາກພົບເຫັນການແອບອ້າງໃບບິນໂດຍພະລະການຈະຖືກດຳເນີນຄະດີເຖິງທີ່ສຸດໂດຍບໍ່ມີຂໍ້ຍົກເວັ້ນ ອີງຕາມປະມວນກົດໝາຍອາຍາ ມາດຕາ 374 ການປອມແປງເອກະສານ ຫຼື ໃຊ້ເອກະສານປອມ ແມ່ນມີຄວາມຜິດທາງອາຍາ.',
    downloadBtn: 'ດາວໂຫຼດຮູບໃບບິນ',
    downloadingBtn: 'ກຳລັງສ້າງຮູບ...',
    printBtn: 'ພິມໃບບິນ',
    trackBtn: 'ຕິດຕາມພັດສະດຸ',
    cancelledStamp: 'ຍົກເລີກແລ້ວ',
    refundedStamp: 'ຄືນເງິນແລ້ວ',
    emptyShippingTitle: 'ຍັງບໍ່ມີຮູບພາບບິນຈາກຂົນສົ່ງ',
    emptyShippingDesc:
      'ເມື່ອຮ້ານຄ້າແພັກສິນຄ້າ ແລະ ສົ່ງມອບໃຫ້ຂົນສົ່ງແລ້ວ ແອັດມິນຈະອັບໂຫຼດຮູບພາບບິນຈາກຂົນສົ່ງໃຫ້ສະແດງຢູ່ບ່ອນນີ້ພ້ອມແຈ້ງເຕືອນທັນທີ',
    packingProofLabel: 'ຫຼັກຖານກ່ອນການຈັດສົ່ງ / ແພັກສິນຄ້າ',
    shippingBillProofLabel: 'ຮູບພາບຫຼັກຖານ / ບິນຈາກຂົນສົ່ງ',
    deliveryProofLabel: 'ຫຼັກຖານການຈັດສົ່ງເຖິງມືລູກຄ້າ',
    pdfBillLabel: 'ໄຟລ໌ບິນຂົນສົ່ງ (PDF)',
    openPdfBtn: 'ເປີດ / ດາວໂຫຼດບິນຂົນສົ່ງ (PDF)',
    downloadSuccess: 'ດາວໂຫຼດຮູບໃບບິນສຳເລັດແລ້ວ',
    downloadError: 'ບໍ່ສາມາດສ້າງຮູບໃບບິນໄດ້ ກະລຸນາລອງໃໝ່',
  },
  th: {
    modalTitle: 'ใบบิลร้าน Mini Shop',
    tabStoreBill: 'บิลจากทางร้าน',
    tabShippingBill: 'บิลจากขนส่ง',
    billTitle: 'ใบบิลร้าน Minishop',
    billCodeLabel: 'เลขใบบิลร้าน :',
    customerInfoTitle: 'ข้อมูลลูกค้า',
    dateLabel: 'วันที่',
    customerNameLabel: 'ชื่อลูกค้า',
    phoneLabel: 'เบอร์ติดต่อ',
    addressLabel: 'ที่อยู่',
    branchLabel: 'สาขาที่ฝากส่ง',
    paidViaLabel: 'ชำระผ่าน',
    colNo: 'ลำดับ',
    colItem: 'รายการสินค้า',
    colQty: 'จำนวน',
    colPrice: 'ราคา',
    colTotal: 'ราคารวม',
    subtotalLabel: 'ราคารวม',
    systemFeeLabel: 'ค่าธรรมเนียมระบบ',
    shippingFeeLabel: 'ค่าจัดส่ง',
    discountLabel: 'ส่วนลด',
    storeCreditLabel: 'ยอดเครดิตที่ใช้',
    grandTotalLabel: 'ราคารวมทั้งหมด',
    paymentChannelHeading: 'ช่องทางการจ่ายเงิน',
    ownerRoleLabel: 'เจ้าของร้าน',
    paidAccountPrefix: 'บัญชีที่ชำระ',
    notePrefix: 'หมายเหตุ:',
    legalNoteBody:
      'บิลนี้ใช้เฉพาะธุรกรรมที่สำเร็จในแอป Minishop เท่านั้น หากพบการแอบอ้างหรือปลอมแปลงใบบิลโดยพลการจะถูกดำเนินคดีถึงที่สุดโดยไม่มีข้อยกเว้น ตามประมวลกฎหมายอาญา มาตรา 374 การปลอมแปลงเอกสารหรือใช้เอกสารปลอมมีความผิดทางอาญา',
    downloadBtn: 'ดาวน์โหลดรูปใบบิล',
    downloadingBtn: 'กำลังสร้างรูป...',
    printBtn: 'พิมพ์ใบบิล',
    trackBtn: 'ติดตามพัสดุ',
    cancelledStamp: 'ยกเลิกแล้ว',
    refundedStamp: 'คืนเงินแล้ว',
    emptyShippingTitle: 'ยังไม่มีรูปภาพบิลจากขนส่ง',
    emptyShippingDesc:
      'เมื่อร้านค้าแพ็กสินค้าและส่งมอบให้ขนส่งแล้ว แอดมินจะอัปโหลดรูปภาพบิลจากขนส่งมาแสดงที่นี่พร้อมแจ้งเตือนทันที',
    packingProofLabel: 'หลักฐานก่อนการจัดส่ง / แพ็กสินค้า',
    shippingBillProofLabel: 'รูปภาพหลักฐาน / บิลจากขนส่ง',
    deliveryProofLabel: 'หลักฐานการจัดส่งถึงมือลูกค้า',
    pdfBillLabel: 'ไฟล์บิลขนส่ง (PDF)',
    openPdfBtn: 'เปิด / ดาวน์โหลดบิลขนส่ง (PDF)',
    downloadSuccess: 'ดาวน์โหลดรูปใบบิลสำเร็จแล้ว',
    downloadError: 'ไม่สามารถสร้างรูปใบบิลได้ กรุณาลองใหม่',
  },
  en: {
    modalTitle: 'Mini Shop Official Receipt',
    tabStoreBill: 'Store Receipt',
    tabShippingBill: 'Shipping Bill',
    billTitle: 'Minishop Store Receipt',
    billCodeLabel: 'Receipt No. :',
    customerInfoTitle: 'Customer Info',
    dateLabel: 'Date',
    customerNameLabel: 'Customer',
    phoneLabel: 'Phone',
    addressLabel: 'Address',
    branchLabel: 'Shipping Branch',
    paidViaLabel: 'Paid Via',
    colNo: 'No.',
    colItem: 'Item',
    colQty: 'Qty',
    colPrice: 'Price',
    colTotal: 'Total',
    subtotalLabel: 'Subtotal',
    systemFeeLabel: 'System Fee',
    shippingFeeLabel: 'Shipping Fee',
    discountLabel: 'Discount',
    storeCreditLabel: 'Store Credit',
    grandTotalLabel: 'Grand Total',
    paymentChannelHeading: 'Payment Channel',
    ownerRoleLabel: 'Store Owner',
    paidAccountPrefix: 'Paid Account',
    notePrefix: 'Note:',
    legalNoteBody:
      'This receipt is valid solely for completed transactions inside the Minishop app. Any unauthorized use, alteration, or forgery of this receipt will be prosecuted to the fullest extent of the law under Criminal Code Article 374.',
    downloadBtn: 'Download Receipt Image',
    downloadingBtn: 'Generating...',
    printBtn: 'Print Receipt',
    trackBtn: 'Track Order',
    cancelledStamp: 'CANCELLED',
    refundedStamp: 'REFUNDED',
    emptyShippingTitle: 'No shipping bill uploaded yet',
    emptyShippingDesc:
      'Once the store packs and hands the parcel over to the courier, the shipping bill image will appear here with instant notification.',
    packingProofLabel: 'Pre-Shipping / Packing Evidence',
    shippingBillProofLabel: 'Shipping Bill / Courier Receipt',
    deliveryProofLabel: 'Delivery Confirmation Evidence',
    pdfBillLabel: 'Shipping Bill File (PDF)',
    openPdfBtn: 'Open / Download Shipping Bill (PDF)',
    downloadSuccess: 'Receipt image downloaded.',
    downloadError: 'Failed to generate receipt image. Please try again.',
  },
  zh: {
    modalTitle: 'Mini Shop 官方账单',
    tabStoreBill: '商店账单',
    tabShippingBill: '物流运单',
    billTitle: 'Minishop 商店账单',
    billCodeLabel: '账单编号 :',
    customerInfoTitle: '客户信息',
    dateLabel: '日期',
    customerNameLabel: '客户姓名',
    phoneLabel: '联系电话',
    addressLabel: '收货地址',
    branchLabel: '寄送网点',
    paidViaLabel: '支付方式',
    colNo: '序号',
    colItem: '商品名称',
    colQty: '数量',
    colPrice: '单价',
    colTotal: '小计',
    subtotalLabel: '商品合计',
    systemFeeLabel: '系统服务费',
    shippingFeeLabel: '运费',
    discountLabel: '优惠折扣',
    storeCreditLabel: '账户余额抵扣',
    grandTotalLabel: '实付总额',
    paymentChannelHeading: '付款方式',
    ownerRoleLabel: '店主',
    paidAccountPrefix: '付款账户',
    notePrefix: '备注：',
    legalNoteBody:
      '本账单仅适用于 Minishop 应用内已完成的真实交易。如擅自冒用、篡改或伪造本账单，依据《刑法》第 374 条伪造文件或使用伪造文件罪，将依法追究刑事责任，绝不姑息。',
    downloadBtn: '下载账单图片',
    downloadingBtn: '正在生成...',
    printBtn: '打印账单',
    trackBtn: '追踪物流',
    cancelledStamp: '已取消',
    refundedStamp: '已退款',
    emptyShippingTitle: '暂未上传物流运单',
    emptyShippingDesc:
      '商家打包并交付物流后，管理员将在此上传物流运单凭证并立即通知您。',
    packingProofLabel: '发货前打包凭证',
    shippingBillProofLabel: '物流运单 / 发货凭证',
    deliveryProofLabel: '送达签收凭证',
    pdfBillLabel: '物流运单文件 (PDF)',
    openPdfBtn: '打开 / 下载物流运单 (PDF)',
    downloadSuccess: '账单图片已下载',
    downloadError: '无法生成账单图片，请重试',
  },
};

function loadImageSafe(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      // Break super long CJK/Lao/continuous tokens cleanly
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        line = chunk;
      } else {
        line = word;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

export interface DownloadReceiptImageParams {
  order: OrderRecord;
  language: AppLanguage;
  formatPrice: (amount: number) => string;
  computedSystemFee: number;
}

export async function downloadReceiptImage({
  order,
  language,
  formatPrice,
  computedSystemFee,
}: DownloadReceiptImageParams): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas unavailable');
  }

  // Wait briefly for web fonts so Lao/Thai glyphs render crisply
  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  }

  const copy = RECEIPT_I18N[language] || RECEIPT_I18N.lo;
  const cleanBillCode = getCleanBillCode(order.orderId);
  const dt = resolveReceiptDateTime(order);
  const carrierInfo = getCarrierInfoByNameOrId(
    order.carrierId,
    order.shippingBranch
  );
  const bankInfo = CUSTOMER_BANK_OPTIONS.find(
    (b) => b.id === order.paymentMethod
  );

  const [stampImg, storeLogoImg, carrierLogoImg, bankLogoImg] =
    await Promise.all([
      loadImageSafe(RECEIPT_PAID_STAMP_URL),
      loadImageSafe(RECEIPT_STORE_LOGO_URL),
      loadImageSafe(carrierInfo?.logoUrl),
      loadImageSafe(bankInfo?.logoUrl),
    ]);

  const W = 1200;
  const PAD = 64;
  const FONT = '"Noto Sans Lao", "Noto Sans Thai", "Noto Sans SC", system-ui, sans-serif';

  // Calculate dynamic height based on item count & wrapped item lines
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Could not initialize canvas context');
  mctx.font = `600 22px ${FONT}`;

  const itemRowHeights = order.items.map((item) => {
    const titleLines = wrapTextLines(mctx, item.name, 480);
    const hasVariant = Boolean(item.variant && item.variant.trim());
    return Math.max(54, titleLines.length * 29 + (hasVariant ? 22 : 0) + 18);
  });
  const totalItemsHeight = Math.max(
    180,
    itemRowHeights.reduce((a, b) => a + b, 0)
  );
  const extraFeeRows =
    (computedSystemFee > 0 ? 1 : 0) +
    (order.shippingFee > 0 ? 1 : 0) +
    (order.storeCreditUsed && order.storeCreditUsed > 0 ? 1 : 0) +
    (order.voucherDiscountAmount && order.voucherDiscountAmount > 0 ? 1 : 0);

  const H = Math.max(1620, 990 + totalItemsHeight + extraFeeRows * 38);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create canvas 2d context');

  // 1. Crisp White Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // 2. Repeating Diagonal Light-Cyan Watermarks: "Mini Shop pay Time DD/MM/YYYY HH:MM"
  ctx.save();
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = 'rgba(72, 202, 228, 0.19)';
  ctx.translate(W / 2, H / 2);
  ctx.rotate((-32 * Math.PI) / 180);
  const spanX = W * 1.65;
  const spanY = H * 1.45;
  const wmUnit = `${dt.watermarkText}     `;
  const stepX = Math.max(420, ctx.measureText(wmUnit).width);
  for (let wy = -spanY; wy <= spanY; wy += 62) {
    const offset = ((Math.round(wy / 62) % 2) * stepX) / 2;
    for (let wx = -spanX; wx <= spanX; wx += stepX) {
      ctx.fillText(dt.watermarkText, wx + offset, wy);
    }
  }
  ctx.restore();

  // 3. Top Aqua-Cyan Corner Waves (matches reference bill)
  ctx.save();
  ctx.fillStyle = '#48D1EC';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(295, 0);
  ctx.quadraticCurveTo(185, 78, 0, 125);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 295, 0);
  ctx.quadraticCurveTo(W - 185, 78, W, 125);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. Centered Bold Cyan Title & Divider
  ctx.fillStyle = '#18C4E5';
  ctx.font = `800 58px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(copy.billTitle, W / 2, 118);

  ctx.strokeStyle = '#53D4EE';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 178);
  ctx.lineTo(W - PAD, 178);
  ctx.stroke();

  // 5. Left Column: Customer Info
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let ly = 262;
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText(copy.customerInfoTitle, PAD, ly);
  ly += 42;

  const fullAddress = [
    order.province,
    order.district,
    order.branchName || order.addressDetail,
  ]
    .filter(Boolean)
    .join(' · ');

  const infoLabelX = PAD;
  const infoColonX = PAD + 175;
  const infoValueX = PAD + 198;

  const drawInfoRow = (
    label: string,
    value: string,
    logoImg?: HTMLImageElement | null,
    redBadge?: boolean
  ) => {
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(label, infoLabelX, ly);
    ctx.fillText(':', infoColonX, ly);

    let vx = infoValueX;
    if (logoImg && redBadge) {
      ctx.save();
      drawRoundedRect(ctx, vx, ly - 24, 34, 34, 8);
      ctx.fillStyle = '#DC2626';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(logoImg, vx + 3, ly - 21, 28, 28);
      ctx.restore();
      vx += 44;
    }

    ctx.fillStyle = '#1E293B';
    ctx.font = `600 21px ${FONT}`;
    const wrapped = wrapTextLines(ctx, value || '-', 420 - (vx - infoValueX));
    wrapped.slice(0, 2).forEach((ln, i) => {
      ctx.fillText(ln, vx, ly + i * 26);
    });
    ly += Math.max(40, wrapped.slice(0, 2).length * 26 + 14);
  };

  drawInfoRow(copy.dateLabel, dt.paidDateTimeDisplay);
  drawInfoRow(copy.customerNameLabel, order.customerName);
  drawInfoRow(copy.phoneLabel, order.customerPhone);
  drawInfoRow(copy.addressLabel, fullAddress || order.shippingBranch);
  drawInfoRow(
    copy.branchLabel,
    carrierInfo ? carrierInfo.labels[language] : order.shippingBranch,
    carrierLogoImg,
    true
  );
  drawInfoRow(
    copy.paidViaLabel,
    order.paymentAccountUsed || bankInfo?.shortName || order.paymentMethodLabel,
    bankLogoImg,
    true
  );

  // 6. Right Column: Bill Code (NO '#') + Real Scannable Code-128 Barcode
  const bcRight = W - PAD;
  const bcWidth = 420;
  const bcX = bcRight - bcWidth;
  ctx.textAlign = 'right';
  ctx.font = `700 24px ${FONT}`;
  const codeTextW = ctx.measureText(cleanBillCode).width;
  ctx.fillStyle = '#DC2626';
  ctx.fillText(cleanBillCode, bcRight, 266);
  ctx.fillStyle = '#0F172A';
  ctx.fillText(`${copy.billCodeLabel} `, bcRight - codeTextW - 6, 266);

  drawCode128OnCanvas(ctx, cleanBillCode, bcX, 282, bcWidth, 128, 10);

  // 7. Items Table (5 columns: No | Item | Qty | Price | Total)
  const tableTop = Math.max(ly + 24, 520);
  const colNoX = PAD;
  const colItemX = PAD + 88;
  const colQtyX = W - PAD - 340;
  const colPriceX = W - PAD - 185;
  const colTotalX = W - PAD;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#14B8D4';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(copy.colNo, colNoX, tableTop);
  ctx.fillText(copy.colItem, colItemX, tableTop);
  ctx.textAlign = 'center';
  ctx.fillText(copy.colQty, colQtyX, tableTop);
  ctx.textAlign = 'right';
  ctx.fillText(copy.colPrice, colPriceX, tableTop);
  ctx.fillText(copy.colTotal, colTotalX, tableTop);

  ctx.strokeStyle = '#53D4EE';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, tableTop + 14);
  ctx.lineTo(W - PAD, tableTop + 14);
  ctx.stroke();

  let rowY = tableTop + 48;
  order.items.forEach((item, idx) => {
    const rh = itemRowHeights[idx];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText(String(idx + 1), colNoX + 28, rowY);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 21px ${FONT}`;
    const lines = wrapTextLines(ctx, item.name, 480);
    lines.forEach((ln, li) => {
      ctx.fillText(ln, colItemX, rowY + li * 28);
    });
    if (item.variant && item.variant.trim()) {
      ctx.fillStyle = '#64748B';
      ctx.font = `500 17px ${FONT}`;
      ctx.fillText(item.variant.slice(0, 56), colItemX, rowY + lines.length * 28 - 4);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText(String(item.quantity), colQtyX, rowY);

    ctx.textAlign = 'right';
    ctx.fillText(formatPrice(item.unitPrice), colPriceX, rowY);
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText(formatPrice(item.unitPrice * item.quantity), colTotalX, rowY);

    rowY += rh;
    ctx.strokeStyle = 'rgba(83, 212, 238, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, rowY - 18);
    ctx.lineTo(W - PAD, rowY - 18);
    ctx.stroke();
  });

  // 8. Totals Breakdown (Right aligned)
  let ty = Math.max(rowY + 18, tableTop + 210);
  const sumLabelX = W - PAD - 220;
  const sumColonX = W - PAD - 195;

  const drawSumRow = (
    label: string,
    val: string,
    color = '#0F172A',
    bold = false
  ) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = `${bold ? '800' : '700'} ${bold ? '25' : '22'}px ${FONT}`;
    ctx.fillText(label, sumLabelX, ty);
    ctx.textAlign = 'center';
    ctx.fillText(':', sumColonX, ty);
    ctx.textAlign = 'right';
    ctx.fillText(val, colTotalX, ty);
    ty += bold ? 42 : 34;
  };

  drawSumRow(copy.subtotalLabel, formatPrice(order.subtotal));
  if (computedSystemFee > 0) {
    drawSumRow(copy.systemFeeLabel, formatPrice(computedSystemFee), '#334155');
  }
  if (order.shippingFee > 0) {
    drawSumRow(copy.shippingFeeLabel, formatPrice(order.shippingFee), '#334155');
  }
  if (order.storeCreditUsed && order.storeCreditUsed > 0) {
    drawSumRow(
      copy.storeCreditLabel,
      `-${formatPrice(order.storeCreditUsed)}`,
      '#047857'
    );
  }
  const hasVoucherDiscount =
    typeof order.voucherDiscountAmount === 'number' &&
    order.voucherDiscountAmount > 0;
  drawSumRow(
    copy.discountLabel,
    hasVoucherDiscount ? `-${formatPrice(order.voucherDiscountAmount!)}` : '0',
    hasVoucherDiscount ? '#DC2626' : '#0F172A'
  );
  drawSumRow(copy.grandTotalLabel, formatPrice(order.total), '#0E7490', true);

  // 9. Paid Stamp + Signature (Left) & Fixed Owner Info (Right)
  const footerStampTop = Math.max(ty + 48, H - 520);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(copy.paymentChannelHeading, PAD, footerStampTop);

  if (order.outOfStockRefunded) {
    ctx.save();
    drawRoundedRect(ctx, PAD, footerStampTop + 26, 320, 72, 16);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#047857';
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(copy.refundedStamp, PAD + 160, footerStampTop + 72);
    ctx.restore();
  } else if (
    order.fulfillmentStage === 'cancelled' ||
    order.paymentStatus === 'ຍົກເລີກແລ້ວ'
  ) {
    ctx.save();
    drawRoundedRect(ctx, PAD, footerStampTop + 26, 320, 72, 16);
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(copy.cancelledStamp, PAD + 160, footerStampTop + 72);
    ctx.restore();
  } else if (stampImg) {
    const sw = 340;
    const sh = Math.round((stampImg.height / stampImg.width) * sw);
    ctx.drawImage(stampImg, PAD - 6, footerStampTop + 16, sw, sh);
  }

  // Right Owner Block (FIXED owner name, dynamic paid date & account)
  const ownerX = W - PAD - 190;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText(FIXED_STORE_OWNER_NAME, ownerX, footerStampTop + 86);
  ctx.fillStyle = '#334155';
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText(copy.ownerRoleLabel, ownerX, footerStampTop + 120);
  ctx.fillStyle = '#0F172A';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(dt.paidDateDot, ownerX, footerStampTop + 152);
  ctx.fillStyle = '#0E7490';
  ctx.font = `600 17px ${FONT}`;
  const acctText =
    bankInfo?.shortName || order.paymentMethodLabel || order.paymentAccountUsed;
  ctx.fillText(
    `${copy.paidAccountPrefix}: ${acctText}`.slice(0, 42),
    ownerX,
    footerStampTop + 180
  );

  // Divider above contact footer
  const contactTop = footerStampTop + 236;
  ctx.strokeStyle = '#53D4EE';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, contactTop);
  ctx.lineTo(W - PAD, contactTop);
  ctx.stroke();

  // 10. Mini Shop Contact Row (Left) + App Store / Google Play Badges (Right)
  if (storeLogoImg) {
    ctx.drawImage(storeLogoImg, PAD, contactTop + 20, 96, 96);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#38BDF8';
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText('Mini shop', PAD + 114, contactTop + 48);

  // Facebook icon circle
  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(PAD + 128, contactTop + 76, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 18px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('f', PAD + 128, contactTop + 82);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(RECEIPT_FACEBOOK_NAME, PAD + 150, contactTop + 83);

  // WhatsApp / phone icon circle
  ctx.fillStyle = '#22C55E';
  ctx.beginPath();
  ctx.arc(PAD + 128, contactTop + 110, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('✆', PAD + 128, contactTop + 115);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(RECEIPT_WHATSAPP_PHONE, PAD + 150, contactTop + 117);

  // App Store & Google Play stylized badges on right
  const drawStoreBadge = (
    bx: number,
    by: number,
    topLabel: string,
    mainLabel: string
  ) => {
    drawRoundedRect(ctx, bx, by, 188, 56, 10);
    ctx.fillStyle = '#0A0A0A';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `500 11px ${FONT}`;
    ctx.fillText(topLabel, bx + 94, by + 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText(mainLabel, bx + 94, by + 44);
  };
  drawStoreBadge(W - PAD - 392, contactTop + 98, 'Download on the', 'App Store');
  drawStoreBadge(W - PAD - 188, contactTop + 98, 'GET IT ON', 'Google Play');

  // 11. Legal Disclaimer at bottom
  const noteY = contactTop + 152;
  ctx.textAlign = 'left';
  ctx.font = `800 15px ${FONT}`;
  ctx.fillStyle = '#DC2626';
  ctx.fillText(copy.notePrefix, PAD, noteY);
  const prefixW = ctx.measureText(copy.notePrefix).width + 8;

  ctx.fillStyle = '#0F172A';
  ctx.font = `600 15px ${FONT}`;
  const noteLines = wrapTextLines(
    ctx,
    copy.legalNoteBody,
    W - PAD * 2 - 420
  );
  noteLines.slice(0, 4).forEach((ln, idx) => {
    ctx.fillText(ln, idx === 0 ? PAD + prefixW : PAD, noteY + idx * 22);
  });

  // Bottom corner cyan strip accent
  ctx.fillStyle = '#48D1EC';
  ctx.fillRect(0, H - 10, W, 10);

  // Trigger instant PNG download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `minishop-bill-${cleanBillCode}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
