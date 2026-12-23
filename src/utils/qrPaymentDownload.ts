import { OrderRecord } from '../types/shop';

export interface QrDownloadParams {
  order: OrderRecord;
  bankFullName: string;
  bankShortName: string;
  accountName: string;
  accountNumber: string;
  qrImageUrl?: string;
  formattedTotal: string;
  formattedSubtotal: string;
  formattedSystemFee: string;
  formattedShippingFee: string;
}

function loadImage(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function downloadQrPaymentCardPng(params: QrDownloadParams): Promise<void> {
  const {
    order,
    bankFullName,
    bankShortName,
    accountName,
    accountNumber,
    qrImageUrl,
    formattedTotal,
    formattedSubtotal,
    formattedSystemFee,
    formattedShippingFee,
  } = params;

  const itemLines = order.items.slice(0, 8);
  const extraItemsCount = Math.max(0, order.items.length - itemLines.length);

  const width = 900;
  const headerH = 148;
  const qrBoxSize = 420;
  const itemsBlockH = 88 + itemLines.length * 36 + (extraItemsCount > 0 ? 32 : 0);
  const height = headerH + qrBoxSize + 340 + itemsBlockH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Background — always clean light mode
  ctx.fillStyle = '#F0F7FF';
  ctx.fillRect(0, 0, width, height);

  // Main Card
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 36, 36, width - 72, height - 72, 32);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#BAE6FD';
  ctx.stroke();

  // Header Accent Bar
  ctx.fillStyle = '#0284C7';
  roundRect(ctx, 36, 36, width - 72, 112, 32);
  ctx.fill();
  ctx.fillRect(36, 108, width - 72, 40);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('MINISHOP 2027', width / 2, 90);
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#E0F2FE';
  ctx.fillText(bankFullName || bankShortName || 'QR Payment', width / 2, 128);

  // QR Container
  const qrX = (width - qrBoxSize) / 2;
  const qrY = 184;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 24);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#7DD3FC';
  ctx.stroke();

  let drewQr = false;
  if (qrImageUrl && qrImageUrl.trim()) {
    const cleanUrl = qrImageUrl.trim();
    const isDataUrl = cleanUrl.startsWith('data:');
    try {
      const qrImg = await loadImage(cleanUrl, isDataUrl ? undefined : 'anonymous');
      const pad = 22;
      ctx.drawImage(qrImg, qrX + pad, qrY + pad, qrBoxSize - pad * 2, qrBoxSize - pad * 2);
      drewQr = true;
    } catch {
      drewQr = false;
    }
  }
  if (!drewQr) {
    ctx.fillStyle = '#0284C7';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('QR PAYMENT', width / 2, qrY + qrBoxSize / 2 - 8);
    ctx.fillStyle = '#64748B';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText('Open app to scan official QR', width / 2, qrY + qrBoxSize / 2 + 28);
  }

  // Grand Total Box
  let cursorY = qrY + qrBoxSize + 36;
  ctx.fillStyle = '#F0F9FF';
  roundRect(ctx, 76, cursorY, width - 152, 112, 20);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#BAE6FD';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`#${order.orderId} · Total Amount`, width / 2, cursorY + 38);
  ctx.fillStyle = '#0369A1';
  ctx.font = 'bold 46px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formattedTotal, width / 2, cursorY + 90);

  // Bank Account Info
  cursorY += 136;
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  const accountLine = accountNumber
    ? `${bankShortName} · ${accountName} (${accountNumber})`
    : bankShortName;
  ctx.fillText(accountLine, width / 2, cursorY + 28);

  const nowStr = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillStyle = '#64748B';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Date: ${nowStr}`, width / 2, cursorY + 60);

  // Divider
  cursorY += 86;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, cursorY);
  ctx.lineTo(width - 76, cursorY);
  ctx.stroke();

  // Order Details
  cursorY += 36;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Order Details', 84, cursorY);

  cursorY += 34;
  ctx.font = '19px system-ui, -apple-system, sans-serif';
  for (const item of itemLines) {
    const title = `${item.name} × ${item.quantity}`;
    const trimmed = title.length > 42 ? `${title.slice(0, 41)}…` : title;
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'left';
    ctx.fillText(trimmed, 84, cursorY);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${Math.round(item.unitPrice * item.quantity).toLocaleString()} KIP`, width - 84, cursorY);
    ctx.font = '19px system-ui, -apple-system, sans-serif';
    cursorY += 36;
  }

  if (extraItemsCount > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.fillText(`+ ${extraItemsCount} more item(s)`, 84, cursorY);
    cursorY += 32;
  }

  // Fee Breakdown Footer
  cursorY += 16;
  ctx.fillStyle = '#475569';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Subtotal: ${formattedSubtotal}  ·  System: ${formattedSystemFee}  ·  Shipping: ${formattedShippingFee}`, 84, cursorY);

  // Trigger download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `minishop-qr-${order.orderId}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
