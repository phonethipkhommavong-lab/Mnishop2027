import { getAdminAuthHeaders } from './adminAuthService';

export const GMAIL_WEBHOOK_ENDPOINT = '/api/notifications/gmail-webhook';

export interface StoreEmailTarget {
  storeId?: string;
  storeName?: string;
  ownerEmail?: string;
  shopCode?: string;
  shopType?: 'general' | 'game_topup';
}

export interface GmailWebhookPayload {
  subject: string;
  message: string;
  eventType?: string;
  recipientRole?: 'customer' | 'admin' | 'shop_owner';
  recipientEmail?: string;
  orderId?: string;
  applicationId?: string;
  sessionId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  itemsSummary?: string;
  shippingBranch?: string;
  paymentMethodLabel?: string;
  paymentAccountUsed?: string;
  storeId?: string;
  storeName?: string;
  storeOwnerEmail?: string;
  shopCode?: string;
  shopType?: 'general' | 'game_topup';
  storeTargets?: StoreEmailTarget[];
  total?: number;
  paymentStatus?: string;
  timestamp?: string;
}

/**
 * Sends a fire-and-forget notification via the server-side relay.
 * Policy: NEVER emails Admin Gmail (Admin receives in-app real-time alerts & Web Push only).
 * Customer approval emails (recipientRole: 'customer') are delivered to the customer's Gmail.
 */
export async function sendGmailWebhookNotification(
  subject: string,
  message: string,
  meta?: Omit<GmailWebhookPayload, 'subject' | 'message'>
): Promise<boolean> {
  const cleanSubject = subject.trim();
  const cleanMessage = message.trim();
  if (!cleanSubject || !cleanMessage) return false;

  try {
    const requiresAdminAuth =
      meta?.eventType === 'customer_approval_email' ||
      meta?.recipientRole === 'customer';
    const headers: HeadersInit = requiresAdminAuth
      ? getAdminAuthHeaders(true)
      : {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
    const res = await fetch(GMAIL_WEBHOOK_ENDPOINT, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        subject: cleanSubject,
        message: cleanMessage,
        ...meta,
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { forwarded?: boolean } | null;
    return Boolean(data?.forwarded);
  } catch {
    // Non-blocking: webhook errors must never disrupt customer UX
    return false;
  }
}

/**
 * Sends an official Gmail approval result email strictly to the CUSTOMER/APPLICANT
 * (Rider / Shop / Game Top-Up / Customer KYC approval). Never sent to Admin Gmail.
 */
export function notifyCustomerApprovalEmail(params: {
  recipientEmail: string;
  applicantType: 'rider' | 'shop' | 'game_topup' | 'kyc';
  customerName: string;
  customerId?: string;
  customerPhone?: string;
  accountCode?: string;
  storeName?: string;
  portalUrl?: string;
  extraNote?: string;
}): Promise<boolean> {
  const cleanEmail = (params.recipientEmail || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return Promise.resolve(false);
  }
  const timeStr = new Date().toLocaleString('lo-LA');
  const labelMap: Record<typeof params.applicantType, string> = {
    rider: 'ໄຣເດີ້ (Rider)',
    shop: 'ຮ້ານຄ້າທົ່ວໄປ',
    game_topup: 'ຮ້ານເຕີມເກມ',
    kyc: 'ຢືນຢັນຕົວຕົນບັນຊີລູກຄ້າ (KYC)',
  };
  const typeLabel = labelMap[params.applicantType];
  const subject = `✅ [Mini Shop] ອະນຸມັດຄຳຂໍ${typeLabel}ສຳເລັດແລ້ວ`;
  const lines = [
    `ຍິນດີດ້ວຍ ${params.customerName}!`,
    `ຄຳຂໍ${typeLabel}ຂອງທ່ານໄດ້ຮັບການອະນຸມັດຈາກແອັດມິນ Mini Shop ຮຽບຮ້ອຍແລ້ວ`,
    ...(params.storeName ? [`ຊື່ຮ້ານ: ${params.storeName}`] : []),
    ...(params.accountCode ? [`ລະຫັດເຂົ້າລະບົບ: ${params.accountCode}`] : []),
    ...(params.customerPhone ? [`ເບີໂທລະສັບ: ${params.customerPhone}`] : []),
    ...(params.extraNote ? [`ລາຍລະອຽດເພີ່ມເຕີມ: ${params.extraNote}`] : []),
    ...(params.portalUrl ? [`ລິ້ງເຂົ້າໃຊ້ງານ: ${params.portalUrl}`] : []),
    `ເວລາອະນຸມັດ: ${timeStr}`,
  ];
  return sendGmailWebhookNotification(subject, lines.join('\n'), {
    eventType: 'customer_approval_email',
    recipientRole: 'customer',
    recipientEmail: cleanEmail,
    customerId: params.customerId,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    storeName: params.storeName,
    shopCode: params.accountCode,
    timestamp: timeStr,
  });
}

// Disabled: Admin Gmail alerts are permanently turned off (in-app real-time only)
export function notifySupportContactWebhook(_params: {
  customerName?: string;
  customerId?: string;
  phone?: string;
  topic?: string;
}): Promise<boolean> {
  return Promise.resolve(false);
}

// Disabled: Admin & Shop Owner chat emails are turned off (chat works via in-app real-time only)
export function notifyStoreChatWebhook(_params: {
  storeId: string;
  storeName: string;
  storeOwnerEmail?: string;
  shopCode?: string;
  shopType?: 'general' | 'game_topup';
  sessionId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  messageText?: string;
  productName?: string;
}): Promise<boolean> {
  return Promise.resolve(false);
}

/**
 * Triggers instant real-time Admin in-app alert + Admin Web Push when a customer opens QR payment.
 * Server never emails Admin Gmail.
 */
export function notifyQrPaymentOpenedWebhook(params: {
  orderId: string;
  itemsSummary: string;
  total: number;
  customerName: string;
  customerId?: string;
  customerPhone: string;
  shippingBranch?: string;
  paymentMethodLabel?: string;
  paymentAccountUsed?: string;
  mode?: 'store' | 'game_topup';
  storeId?: string;
  storeName?: string;
  storeOwnerEmail?: string;
  shopCode?: string;
  shopType?: 'general' | 'game_topup';
  storeTargets?: StoreEmailTarget[];
}): Promise<boolean> {
  const timeStr = new Date().toLocaleString('lo-LA');
  const isGame = params.mode === 'game_topup';
  const modeLabel = isGame ? 'ເຕີມເກມ (Game Top-Up)' : 'ຮ້ານຄ້າທົ່ວໄປ';
  const formattedTotal = `₭${Math.round(params.total || 0).toLocaleString('en-US')}`;
  const lines = [
    `💳 ລູກຄ້າເປີດໜ້າ QR ຊຳລະເງິນ (${modeLabel}) — ${formattedTotal}`,
    `ລູກຄ້າ: ${params.customerName} (${params.customerPhone}) · #${params.orderId}`,
    `ລາຍການ: ${params.itemsSummary}`,
  ];
  return sendGmailWebhookNotification(
    isGame
      ? `💳 ລູກຄ້າເປີດ QR ເຕີມເກມ ${formattedTotal} #${params.orderId}`
      : `💳 ລູກຄ້າເປີດ QR ຊຳລະເງິນ ${formattedTotal} #${params.orderId}`,
    lines.join('\n'),
    {
      eventType: isGame ? 'qr_payment_game_topup' : 'qr_payment_opened',
      orderId: params.orderId,
      customerId: params.customerId,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      itemsSummary: params.itemsSummary,
      shippingBranch: params.shippingBranch,
      paymentMethodLabel: params.paymentMethodLabel,
      paymentAccountUsed: params.paymentAccountUsed,
      storeId: params.storeId,
      storeName: params.storeName,
      storeOwnerEmail: params.storeOwnerEmail,
      shopCode: params.shopCode,
      shopType: isGame ? 'game_topup' : 'general',
      storeTargets: params.storeTargets,
      total: params.total,
      paymentStatus: 'ລໍຖ້າກວດສອບການຊຳລະເງິນ',
      timestamp: timeStr,
    }
  );
}

/**
 * Triggers instant real-time Admin in-app alert + Admin Web Push when a Shop / Game Top-Up application is submitted.
 * Server never emails Admin Gmail.
 */
export function notifyShopApplicationWebhook(params: {
  applicationId?: string;
  storeName: string;
  ownerFullName: string;
  phone: string;
  province: string;
  district: string;
  village: string;
  email?: string;
  productCategoryText?: string;
  shopType?: 'general' | 'game_topup';
}): Promise<boolean> {
  const timeStr = new Date().toLocaleString('lo-LA');
  const shopTypeLabel =
    params.shopType === 'game_topup' ? 'ຮ້ານເຕີມເກມ' : 'ຮ້ານຄ້າທົ່ວໄປ';
  const lines = [
    `🏪 ຄຳຂໍສະໝັກເປີດ${shopTypeLabel}ໃໝ່: ${params.storeName} (${params.ownerFullName})`,
    `ເບີໂທ: ${params.phone} · ${params.district}, ${params.province}`,
  ];
  return sendGmailWebhookNotification(
    `🏪 ຄຳຂໍສະໝັກເປີດ${shopTypeLabel}ໃໝ່ — ${params.storeName}`,
    lines.join('\n'),
    {
      eventType: 'shop_application',
      applicationId: params.applicationId,
      orderId: params.applicationId,
      storeName: params.storeName,
      shopType: params.shopType || 'general',
      customerName: params.ownerFullName,
      customerPhone: params.phone,
      shippingBranch: `${params.village}, ${params.district}, ${params.province}`,
      timestamp: timeStr,
    }
  );
}

/**
 * Triggers instant real-time Admin in-app alert + Admin Web Push when a Customer submits KYC verification.
 * Server never emails Admin Gmail.
 */
export function notifyKycSubmittedWebhook(params: {
  customerName: string;
  customerId: string;
  phone: string;
  docType?: string;
}): Promise<boolean> {
  const timeStr = new Date().toLocaleString('lo-LA');
  const lines = [
    `🪪 ຄຳຂໍຢືນຢັນຕົວຕົນ KYC ໃໝ່: ${params.customerName} (${params.customerId})`,
    `ເບີໂທ: ${params.phone}`,
  ];
  return sendGmailWebhookNotification(
    `🪪 ຄຳຂໍຢືນຢັນຕົວຕົນ KYC ໃໝ່ — ${params.customerName}`,
    lines.join('\n'),
    {
      eventType: 'kyc_submitted',
      customerId: params.customerId,
      customerName: params.customerName,
      customerPhone: params.phone,
      timestamp: timeStr,
    }
  );
}

// Disabled: Admin status updates must NOT trigger Admin Gmail or Admin re-notifications
export function notifyOrderStatusChangedWebhook(_params: {
  eventType:
    | 'payment_approved'
    | 'payment_rejected'
    | 'order_stage_updated'
    | 'order_received';
  orderId: string;
  customerName: string;
  customerId?: string;
  customerPhone: string;
  itemsSummary: string;
  total: number;
  statusLabelLao: string;
  shippingBranch?: string;
  paymentMethodLabel?: string;
  note?: string;
}): Promise<boolean> {
  return Promise.resolve(false);
}

// Disabled for Admin Gmail (customer approval email uses notifyCustomerApprovalEmail)
export function notifyKycStatusChangedWebhook(_params: {
  status: 'approved' | 'rejected';
  customerId: string;
  customerName: string;
  phone: string;
  reason?: string;
}): Promise<boolean> {
  return Promise.resolve(false);
}
