import ExcelJS from 'exceljs';

export interface StyledFinanceProductSaleRow {
  name: string;
  qtySold: number;
  cancelledQty: number;
  revenue: number;
  imageUrl?: string;
}

export interface StyledFinanceExcelInput {
  fileName: string;
  sheetTabName: string;
  reportTitle: string;
  subtitleLeft: string;
  subtitleRight?: string;
  exportedAtLabel?: string;
  headers: string[];
  rows: (string | number)[][];
  rowStatuses?: Array<'completed' | 'cancelled' | 'expense'>;
  grandTotalsRow?: (string | number)[];
  summaryTitle?: string;
  summaryRows: (string | number)[][];
  productSalesRows?: StyledFinanceProductSaleRow[];
  bankColIndex?: number;
  incomeColIndex?: number;
  costColIndex?: number;
  expenseColIndex?: number;
  cancelledColIndex?: number;
  profitColIndex?: number;
}

const FONT_NAME = 'Noto Sans Lao';

const COLOR = {
  bannerBg: 'FF0369A1', // Matches ดูยอดรวม finance report blue banner
  bannerText: 'FFFFFFFF',
  subtitleBg: 'FFECFEFF', // Ice cyan
  subtitleText: 'FF0C4A6E',
  headerBg: 'FF0F172A', // Crisp dark navy header matching ดูยอดรวม report
  headerText: 'FFFFFFFF',
  zebraBg: 'FFF8FAFC',
  white: 'FFFFFFFF',
  bodyText: 'FF0F172A',
  mutedText: 'FF475569',
  borderThin: 'FFCBD5E1',
  borderHeader: 'FF0C4A6E',
  // Semantic status rows
  cancelledBg: 'FFFFF1F2',
  cancelledText: 'FF9F1239',
  expenseBg: 'FFFFF7ED',
  expenseText: 'FFC2410C',
  // Numeric column accents
  incomeText: 'FF047857', // Emerald
  costText: 'FFB45309', // Amber
  bankText: 'FF0369A1', // Sky
  profitPosText: 'FF3730A3', // Indigo
  profitNegText: 'FFBE123C', // Rose
  // Totals & summary
  totalsBg: 'FF0C4A6E',
  totalsText: 'FFFFFFFF',
  summaryHeaderBg: 'FF0369A1',
  summaryLabelBg: 'FFE0F2FE',
  summaryLabelText: 'FF0C4A6E',
  summaryNetPosBg: 'FFD1FAE5',
  summaryNetPosText: 'FF065F46',
  summaryNetNegBg: 'FFFFE4E6',
  summaryNetNegText: 'FF9F1239',
};

function sanitizeWorksheetName(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || fallback;
  return base.length > 31 ? base.slice(0, 31) : base;
}

function thinBorder(): Partial<ExcelJS.Borders> {
  return {
    top: { style: 'thin', color: { argb: COLOR.borderThin } },
    bottom: { style: 'thin', color: { argb: COLOR.borderThin } },
    left: { style: 'thin', color: { argb: COLOR.borderThin } },
    right: { style: 'thin', color: { argb: COLOR.borderThin } },
  };
}

function headerBorder(): Partial<ExcelJS.Borders> {
  return {
    top: { style: 'medium', color: { argb: COLOR.borderHeader } },
    bottom: { style: 'medium', color: { argb: COLOR.borderHeader } },
    left: { style: 'thin', color: { argb: COLOR.borderHeader } },
    right: { style: 'thin', color: { argb: COLOR.borderHeader } },
  };
}

function parseNumericIfPossible(val: string | number): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.includes('%') || trimmed.includes(':')) return null;
  const stripped = trimmed.replace(/[₭,\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(stripped)) return null;
  const n = Number(stripped);
  return Number.isFinite(n) ? n : null;
}

async function fetchImageAsPngBase64(
  url: string,
  size = 96,
  timeoutMs = 2500
): Promise<string | null> {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return null;
  if (!/^https?:\/\//i.test(cleanUrl) && !/^data:image\//i.test(cleanUrl)) {
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        const ratio = Math.max(size / (img.naturalWidth || 1), size / (img.naturalHeight || 1));
        const dw = (img.naturalWidth || size) * ratio;
        const dh = (img.naturalHeight || size) * ratio;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
        finish(base64 || null);
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = cleanUrl;
  });
}

function triggerWorkbookDownload(buffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadStyledFinanceExcel(
  input: StyledFinanceExcelInput
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Mini Shop 2027 Admin';
  workbook.created = new Date();
  workbook.modified = new Date();

  const exportedAt = input.exportedAtLabel || new Date().toLocaleString('lo-LA');
  const colCount = Math.max(input.headers.length, 6);
  const mainTabName = sanitizeWorksheetName(input.sheetTabName, 'ລາຍງານການເງິນ');

  // =========================================================================
  // SHEET 1: Main Finance Report
  // =========================================================================
  const ws = workbook.addWorksheet(mainTabName, {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  // Column widths
  const defaultWidths = [22, 18, 13, 20, 26, 36, 30, 17, 17, 17, 17, 18];
  ws.columns = Array.from({ length: colCount }, (_, idx) => ({
    width: defaultWidths[idx] || 18,
  }));

  // Row 1: Deep cyan-navy title banner
  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = input.reportTitle;
  titleCell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR.bannerText } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.bannerBg } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 38;

  // Row 2: Ice cyan subtitle / metadata bar
  ws.mergeCells(2, 1, 2, colCount);
  const subtitleParts = [
    input.subtitleLeft,
    input.subtitleRight,
    `ສົ່ງອອກເມື່ອ: ${exportedAt}`,
  ].filter(Boolean);
  const subCell = ws.getCell(2, 1);
  subCell.value = subtitleParts.join('   |   ');
  subCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.subtitleText } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.subtitleBg } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 24;

  // Row 3: Spacer
  ws.getRow(3).height = 10;

  // Row 4: Aqua-cyan Table Headers
  const headerRow = ws.getRow(4);
  headerRow.height = 34;
  input.headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.headerText } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.headerBg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder();
  });

  // AutoFilter across header row
  if (input.rows.length > 0) {
    ws.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4 + input.rows.length, column: colCount },
    };
  }

  // Data rows (Row 5+)
  const bankIdx = input.bankColIndex ?? 4;
  const incomeIdx = input.incomeColIndex;
  const costIdx = input.costColIndex;
  const expenseIdx = input.expenseColIndex;
  const cancelledIdx = input.cancelledColIndex;
  const profitIdx = input.profitColIndex;

  let currentRowNum = 5;
  input.rows.forEach((rowVals, rIdx) => {
    const row = ws.getRow(currentRowNum);
    row.height = 26;
    const status = input.rowStatuses?.[rIdx];
    const rowBg =
      status === 'cancelled'
        ? COLOR.cancelledBg
        : status === 'expense'
        ? COLOR.expenseBg
        : rIdx % 2 === 1
        ? COLOR.zebraBg
        : COLOR.white;

    const baseTextColor =
      status === 'cancelled'
        ? COLOR.cancelledText
        : status === 'expense'
        ? COLOR.expenseText
        : COLOR.bodyText;

    for (let c = 0; c < colCount; c += 1) {
      const cell = row.getCell(c + 1);
      const rawVal = rowVals[c] ?? '';
      const isCurrencyCol = c >= 7;
      cell.value = rawVal;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.border = thinBorder();

      let fontColor = baseTextColor;
      let isBold = c === 2 || c === profitIdx || c === bankIdx;
      let horiz: ExcelJS.Alignment['horizontal'] = 'left';

      if (c === 2) {
        horiz = 'center';
      } else if (c === 3) {
        horiz = 'center';
      } else if (isCurrencyCol) {
        horiz = 'right';
        cell.numFmt = '#,##0';
        const numVal = typeof rawVal === 'number' ? rawVal : parseNumericIfPossible(rawVal);
        if (numVal !== null) {
          cell.value = numVal;
          if (c === incomeIdx && numVal > 0) {
            fontColor = COLOR.incomeText;
            isBold = true;
          } else if (c === costIdx && numVal > 0) {
            fontColor = COLOR.costText;
          } else if (c === expenseIdx && numVal > 0) {
            fontColor = COLOR.expenseText;
            isBold = true;
          } else if (c === cancelledIdx && numVal > 0) {
            fontColor = COLOR.cancelledText;
            isBold = true;
          } else if (c === profitIdx) {
            fontColor = numVal < 0 ? COLOR.profitNegText : COLOR.profitPosText;
            isBold = true;
          }
        }
      } else if (c === bankIdx && String(rawVal).trim() && String(rawVal).trim() !== '-') {
        fontColor = COLOR.bankText;
      }

      cell.font = { name: FONT_NAME, size: 10, bold: isBold, color: { argb: fontColor } };
      cell.alignment = { vertical: 'middle', horizontal: horiz, wrapText: c === 4 || c === 5 || c === 6 };
    }
    currentRowNum += 1;
  });

  // Optional Grand Totals Row
  if (input.grandTotalsRow && input.grandTotalsRow.length > 0) {
    const totalsRow = ws.getRow(currentRowNum);
    totalsRow.height = 30;
    for (let c = 0; c < colCount; c += 1) {
      const cell = totalsRow.getCell(c + 1);
      const rawVal = input.grandTotalsRow[c] ?? '';
      cell.value = rawVal;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.totalsBg } };
      cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.totalsText } };
      cell.border = headerBorder();
      if (c >= 7 && typeof rawVal === 'number') {
        cell.numFmt = '#,##0';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: c === 0 ? 'left' : 'center', indent: c === 0 ? 1 : 0 };
      }
    }
    currentRowNum += 1;
  }

  // Summary Box
  if (input.summaryRows.length > 0) {
    currentRowNum += 1; // Blank separator row
    const sumHeaderRow = ws.getRow(currentRowNum);
    sumHeaderRow.height = 28;
    ws.mergeCells(currentRowNum, 1, currentRowNum, 2);
    const shLabel = sumHeaderRow.getCell(1);
    shLabel.value = input.summaryTitle || 'ສະຫຼຸບພາບລວມການເງິນ (Summary)';
    shLabel.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: COLOR.headerText } };
    shLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.summaryHeaderBg } };
    shLabel.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    shLabel.border = headerBorder();
    const shVal = sumHeaderRow.getCell(3);
    shVal.value = 'ມູນຄ່າ / ຈຳນວນ';
    shVal.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.headerText } };
    shVal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.summaryHeaderBg } };
    shVal.alignment = { vertical: 'middle', horizontal: 'right' };
    shVal.border = headerBorder();
    sumHeaderRow.getCell(2).border = headerBorder();
    currentRowNum += 1;

    input.summaryRows.forEach((sr) => {
      const label = String(sr[0] ?? '');
      const rawVal = sr[1] ?? '';
      const numericVal = parseNumericIfPossible(rawVal);
      const isNetProfit = /ກຳໄລ|ຂາດທຶນ/.test(label) && !/ອັດຕາ|%/.test(label);
      const isCancelled = /ຍົກເລີກ/.test(label);
      const isBank = /ທະນາຄານ|ໂອນຜ່ານ/.test(label);

      let labelBg = COLOR.summaryLabelBg;
      let valBg = COLOR.white;
      let valColor = COLOR.subtitleText;
      if (isNetProfit) {
        const negative = numericVal !== null ? numericVal < 0 : String(rawVal).includes('-');
        labelBg = negative ? COLOR.summaryNetNegBg : COLOR.summaryNetPosBg;
        valBg = labelBg;
        valColor = negative ? COLOR.summaryNetNegText : COLOR.summaryNetPosText;
      } else if (isCancelled) {
        labelBg = COLOR.cancelledBg;
        valBg = COLOR.cancelledBg;
        valColor = COLOR.cancelledText;
      } else if (isBank) {
        labelBg = COLOR.subtitleBg;
        valColor = COLOR.bankText;
      }

      const row = ws.getRow(currentRowNum);
      row.height = 25;
      ws.mergeCells(currentRowNum, 1, currentRowNum, 2);
      const lCell = row.getCell(1);
      lCell.value = label;
      lCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: isNetProfit ? valColor : COLOR.summaryLabelText } };
      lCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: labelBg } };
      lCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      lCell.border = thinBorder();
      row.getCell(2).border = thinBorder();

      const vCell = row.getCell(3);
      if (numericVal !== null) {
        vCell.value = numericVal;
        vCell.numFmt = '#,##0';
      } else {
        vCell.value = rawVal;
      }
      vCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: valColor } };
      vCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: valBg } };
      vCell.alignment = { vertical: 'middle', horizontal: 'right' };
      vCell.border = thinBorder();
      currentRowNum += 1;
    });
  }

  // =========================================================================
  // SHEET 2: Per-Product Sales Summary with Real Embedded PNG Thumbnails
  // =========================================================================
  const productRows = input.productSalesRows || [];
  if (productRows.length > 0) {
    const wsProd = workbook.addWorksheet(
      sanitizeWorksheetName('ສະຫຼຸບຍອດຂາຍສິນຄ້າ', 'Product Sales'),
      {
        views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
        pageSetup: {
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      }
    );

    const pCols = 5;
    wsProd.columns = [
      { width: 13 }, // Image thumbnail
      { width: 38 }, // Product Name
      { width: 20 }, // Qty Sold
      { width: 20 }, // Cancelled Qty
      { width: 22 }, // Total Revenue
    ];

    wsProd.mergeCells(1, 1, 1, pCols);
    const pt = wsProd.getCell(1, 1);
    pt.value = 'ສະຫຼຸບຍອດຂາຍລາຍສິນຄ້າ (Product Sales Summary)';
    pt.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR.bannerText } };
    pt.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.bannerBg } };
    pt.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsProd.getRow(1).height = 38;

    wsProd.mergeCells(2, 1, 2, pCols);
    const ps = wsProd.getCell(2, 1);
    ps.value = `${input.subtitleLeft}   |   ຈຳນວນສິນຄ້າ: ${productRows.length} ລາຍການ   |   ສົ່ງອອກເມື່ອ: ${exportedAt}`;
    ps.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.subtitleText } };
    ps.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.subtitleBg } };
    ps.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsProd.getRow(2).height = 24;

    wsProd.getRow(3).height = 10;

    const pHeaderRow = wsProd.getRow(4);
    pHeaderRow.height = 34;
    [
      'ຮູບສິນຄ້າ',
      'ຊື່ສິນຄ້າ',
      'ຈຳນວນຂາຍໄດ້ (ຊິ້ນ)',
      'ຈຳນວນຍົກເລີກ (ຊິ້ນ)',
      'ຍອດຂາຍລວມ (ກີບ)',
    ].forEach((h, idx) => {
      const cell = pHeaderRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.headerText } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.headerBg } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = headerBorder();
    });

    // Fetch up to 40 product thumbnails concurrently (with 2.5s timeout each)
    const maxEmbedImages = Math.min(productRows.length, 40);
    const thumbResults = await Promise.all(
      productRows
        .slice(0, maxEmbedImages)
        .map((p) => (p.imageUrl ? fetchImageAsPngBase64(p.imageUrl, 96, 2500) : Promise.resolve(null)))
    );

    let totalQtySold = 0;
    let totalCancelledQty = 0;
    let totalRevenue = 0;

    productRows.forEach((p, idx) => {
      const rowNum = 5 + idx;
      const row = wsProd.getRow(rowNum);
      row.height = 54;
      const bg = idx % 2 === 1 ? COLOR.zebraBg : COLOR.white;

      totalQtySold += p.qtySold;
      totalCancelledQty += p.cancelledQty;
      totalRevenue += p.revenue;

      const imgCell = row.getCell(1);
      imgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      imgCell.alignment = { vertical: 'middle', horizontal: 'center' };
      imgCell.border = thinBorder();

      const pngBase64 = idx < thumbResults.length ? thumbResults[idx] : null;
      if (pngBase64) {
        const imgId = workbook.addImage({
          base64: pngBase64,
          extension: 'png',
        });
        wsProd.addImage(imgId, {
          tl: { col: 0.16, row: rowNum - 1 + 0.1 },
          ext: { width: 58, height: 58 },
          editAs: 'oneCell',
        });
      } else {
        imgCell.value = '—';
        imgCell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.mutedText } };
      }

      const nameCell = row.getCell(2);
      nameCell.value = p.name;
      nameCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.bodyText } };
      nameCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      nameCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      nameCell.border = thinBorder();

      const qtyCell = row.getCell(3);
      qtyCell.value = p.qtySold;
      qtyCell.numFmt = '#,##0';
      qtyCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.incomeText } };
      qtyCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      qtyCell.alignment = { vertical: 'middle', horizontal: 'right' };
      qtyCell.border = thinBorder();

      const cancelCell = row.getCell(4);
      cancelCell.value = p.cancelledQty;
      cancelCell.numFmt = '#,##0';
      cancelCell.font = {
        name: FONT_NAME,
        size: 10.5,
        bold: p.cancelledQty > 0,
        color: { argb: p.cancelledQty > 0 ? COLOR.cancelledText : COLOR.mutedText },
      };
      cancelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cancelCell.alignment = { vertical: 'middle', horizontal: 'right' };
      cancelCell.border = thinBorder();

      const revCell = row.getCell(5);
      revCell.value = p.revenue;
      revCell.numFmt = '#,##0';
      revCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.profitPosText } };
      revCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      revCell.alignment = { vertical: 'middle', horizontal: 'right' };
      revCell.border = thinBorder();
    });

    // Totals row on Sheet 2
    const prodTotalRow = wsProd.getRow(5 + productRows.length);
    prodTotalRow.height = 30;
    const labelTotal = prodTotalRow.getCell(1);
    wsProd.mergeCells(5 + productRows.length, 1, 5 + productRows.length, 2);
    labelTotal.value = 'ລວມທັງໝົດ';
    labelTotal.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.totalsText } };
    labelTotal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.totalsBg } };
    labelTotal.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    labelTotal.border = headerBorder();
    prodTotalRow.getCell(2).border = headerBorder();

    [totalQtySold, totalCancelledQty, totalRevenue].forEach((val, idx) => {
      const c = prodTotalRow.getCell(3 + idx);
      c.value = val;
      c.numFmt = '#,##0';
      c.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.totalsText } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.totalsBg } };
      c.alignment = { vertical: 'middle', horizontal: 'right' };
      c.border = headerBorder();
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  triggerWorkbookDownload(buffer as ArrayBuffer, input.fileName);
}
