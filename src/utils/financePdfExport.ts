import { RECEIPT_STORE_LOGO_URL } from './receiptCanvasExport';

export interface FinancePdfExportPayload {
  storeTitle: string;
  logoUrl?: string;
  dateRangeLabel: string;
  categoryLabel: string;
  headers: string[];
  rows: (string | number)[][];
  summaryRows: (string | number)[][];
  ownerName?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openFinancePdfPrintReport(payload: FinancePdfExportPayload): void {
  const {
    storeTitle,
    logoUrl,
    dateRangeLabel,
    categoryLabel,
    headers,
    rows,
    summaryRows,
    ownerName,
  } = payload;

  const safeLogo = escapeHtml(logoUrl || RECEIPT_STORE_LOGO_URL);
  const safeStoreTitle = escapeHtml(storeTitle || 'MINISHOP 2027');
  const safeRange = escapeHtml(dateRangeLabel || '-');
  const safeCategory = escapeHtml(categoryLabel || '-');
  const safeOwner = escapeHtml(ownerName || 'Admin-2005');
  const downloadTime = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const summaryHtml = summaryRows
    .map(
      (r) => `
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(r[0])}</div>
        <div class="summary-value">${escapeHtml(r[1])}</div>
      </div>`
    )
    .join('');

  const headHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyHtml = rows.length
    ? rows
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
        )
        .join('')
    : `<tr><td colspan="${Math.max(headers.length, 1)}" style="text-align:center;color:#64748b;padding:24px;">No records in selected range</td></tr>`;

  const html = `<!doctype html>
<html lang="lo">
<head>
  <meta charset="utf-8" />
  <title>${safeStoreTitle} - Finance Report</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: 'Noto Sans Lao', 'Noto Sans Thai', system-ui, -apple-system, sans-serif;
      background: #ffffff;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 18px;
      gap: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand img {
      width: 52px;
      height: 52px;
      object-fit: contain;
      border-radius: 10px;
    }
    .brand h1 {
      margin: 0;
      font-size: 20px;
      color: #0a2540;
    }
    .brand p {
      margin: 2px 0 0;
      font-size: 12px;
      color: #475569;
    }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #334155;
      line-height: 1.5;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .summary-card {
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .summary-label {
      font-size: 11px;
      color: #475569;
      margin-bottom: 4px;
    }
    .summary-value {
      font-size: 15px;
      font-weight: 700;
      color: #0369a1;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      margin-bottom: 32px;
    }
    th {
      background: #0284c7;
      color: #ffffff;
      text-align: left;
      padding: 8px 10px;
      border: 1px solid #0284c7;
      font-weight: 700;
    }
    td {
      padding: 7px 10px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .signature-section {
      display: flex;
      justify-content: flex-end;
      margin-top: 36px;
      page-break-inside: avoid;
    }
    .signature-box {
      width: 240px;
      text-align: center;
    }
    .signature-line {
      border-bottom: 1.5px solid #334155;
      padding-bottom: 4px;
      margin-bottom: 6px;
      min-height: 54px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .signature-label {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }
    .signature-sub {
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
    }
    @media print {
      body { padding: 12mm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <img src="${safeLogo}" alt="${safeStoreTitle}" />
      <div>
        <h1>${safeStoreTitle}</h1>
        <p>ລາຍງານລາຍຮັບ-ລາຍຈ່າຍ · ${safeCategory}</p>
      </div>
    </div>
    <div class="meta">
      <div><strong>ຊ່ວງວັນທີ:</strong> ${safeRange}</div>
      <div><strong>ວັນທີ ແລະ ເວລາດາວໂຫຼດ:</strong> ${escapeHtml(downloadTime)}</div>
    </div>
  </div>

  <div class="summary-grid">${summaryHtml}</div>

  <table>
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>

  <div class="signature-section">
    <div class="signature-box">
      <div class="signature-line">
        <svg viewBox="0 0 220 56" width="180" height="46" aria-label="Owner Signature">
          <path d="M18 40 C 32 10, 44 10, 50 38 C 56 22, 68 18, 76 36 C 84 26, 94 24, 102 36 C 118 32, 134 22, 152 34 C 166 26, 182 28, 202 30" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <div class="signature-label">ລາຍເຊັນເຈົ້າຂອງຮ້ານ</div>
      <div class="signature-sub">${safeOwner}</div>
    </div>
  </div>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=960,height=720');
  if (!printWin) {
    throw new Error('Popup blocked — please allow popups to download PDF');
  }
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();
  window.setTimeout(() => {
    try {
      printWin.print();
    } catch {
      // ignore print cancel
    }
  }, 350);
}
