/**
 * Pure TypeScript ISO/IEC 15417 Code-128B Encoder, SVG/Canvas Renderer,
 * and Multi-Scanline Decoder (supports live camera & bill screenshots
 * across all browsers including iOS Safari and Firefox where BarcodeDetector
 * may be unavailable).
 */

// Complete ISO/IEC 15417 Code-128 pattern table (indices 0..106)
// Indices 0..105 have 6 alternating bar/space widths summing to 11 modules.
// Index 106 (STOP) has 7 alternating bar/space widths summing to 13 modules.
export const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', // 0-7
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', // 8-15
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', // 16-23
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', // 24-31
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 32-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', // 40-47
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', // 48-55
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', // 56-63
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', // 64-71
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 72-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', // 80-87
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', // 88-95
  '114311', '411113', '411311', '113141', '114131', '311141', '411131',           // 96-102
  '211412', // 103 START A
  '211214', // 104 START B
  '211232', // 105 START C
  '2331112', // 106 STOP
];

const PATTERN_TO_VALUE = new Map<string, number>();
for (let i = 0; i <= 105; i += 1) {
  PATTERN_TO_VALUE.set(CODE128_PATTERNS[i], i);
}

const STOP_PATTERN = CODE128_PATTERNS[106];

function sanitizeCode128Text(rawText: string): string {
  const cleaned = String(rawText || '')
    .replace(/^#+/, '')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
  return cleaned || 'minishop0000000';
}

/**
 * Encodes printable ASCII text into alternating bar/space module widths
 * using Code-128 Subset B with exact modulo-103 check symbol.
 * First width is always a bar; last width is always the 2-module trailing stop bar.
 */
export function encodeCode128B(rawText: string): number[] {
  const text = sanitizeCode128Text(rawText);
  const START_B = 104;
  const values: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i) - 32;
    values.push(code);
    checksum += code * (i + 1);
  }

  values.push(checksum % 103);
  values.push(106); // STOP

  const modules: number[] = [];
  for (const val of values) {
    const pattern = CODE128_PATTERNS[val];
    for (let j = 0; j < pattern.length; j += 1) {
      modules.push(pattern.charCodeAt(j) - 48);
    }
  }
  return modules;
}

export function getCode128SvgData(rawText: string): {
  totalModules: number;
  bars: Array<{ x: number; w: number }>;
} {
  const widths = encodeCode128B(rawText);
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 0;
  for (let i = 0; i < widths.length; i += 1) {
    const w = widths[i];
    if (i % 2 === 0) {
      bars.push({ x: cursor, w });
    }
    cursor += w;
  }
  return { totalModules: cursor, bars };
}

export function drawCode128OnCanvas(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  width: number,
  height: number,
  quietZoneModules = 10
): void {
  const { totalModules, bars } = getCode128SvgData(rawText);
  const fullModules = totalModules + quietZoneModules * 2;
  const modulePx = width / fullModules;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = '#000000';
  for (const bar of bars) {
    const bx = x + (quietZoneModules + bar.x) * modulePx;
    // Slight ceil on width avoids faint white hairline gaps between bars
    const bw = Math.max(1, bar.w * modulePx);
    ctx.fillRect(bx, y, bw, height);
  }
  ctx.restore();
}

function quantizeSixRunsToPattern(runs: number[], startIdx: number): string | null {
  let sum = 0;
  for (let i = 0; i < 6; i += 1) {
    sum += runs[startIdx + i];
  }
  if (sum <= 0) return null;
  const unit = sum / 11;
  let pattern = '';
  let quantizedSum = 0;
  for (let i = 0; i < 6; i += 1) {
    const q = Math.round(runs[startIdx + i] / unit);
    if (q < 1 || q > 4) return null;
    pattern += String(q);
    quantizedSum += q;
  }
  return quantizedSum === 11 ? pattern : null;
}

function matchStopPattern(runs: number[], startIdx: number): boolean {
  if (startIdx + 6 >= runs.length) return false;
  let sum = 0;
  for (let i = 0; i < 7; i += 1) {
    sum += runs[startIdx + i];
  }
  if (sum <= 0) return false;
  const unit = sum / 13;
  let pattern = '';
  for (let i = 0; i < 7; i += 1) {
    const q = Math.round(runs[startIdx + i] / unit);
    if (q < 1 || q > 4) return false;
    pattern += String(q);
  }
  return pattern === STOP_PATTERN;
}

function decodeValuesToAscii(values: number[]): string | null {
  if (values.length < 3) return null;
  const start = values[0];
  if (start !== 103 && start !== 104 && start !== 105) return null;

  const dataValues = values.slice(1, -1);
  const checkSymbol = values[values.length - 1];
  let sum = start;
  for (let i = 0; i < dataValues.length; i += 1) {
    sum += dataValues[i] * (i + 1);
  }
  if (sum % 103 !== checkSymbol) return null;

  let mode: 'A' | 'B' | 'C' = start === 103 ? 'A' : start === 104 ? 'B' : 'C';
  let result = '';

  for (let i = 0; i < dataValues.length; i += 1) {
    const v = dataValues[i];
    if (mode === 'C') {
      if (v === 100) {
        mode = 'B';
      } else if (v === 101) {
        mode = 'A';
      } else if (v === 102) {
        continue;
      } else if (v >= 0 && v <= 99) {
        result += String(v).padStart(2, '0');
      } else {
        return null;
      }
      continue;
    }

    if (v === 99) {
      mode = 'C';
      continue;
    }
    if (v === 100 && mode === 'A') {
      mode = 'B';
      continue;
    }
    if (v === 101 && mode === 'B') {
      mode = 'A';
      continue;
    }
    if (v === 102 || v === 98 || v === 96 || v === 97) {
      continue;
    }
    if (mode === 'B') {
      if (v >= 0 && v <= 95) {
        result += String.fromCharCode(v + 32);
      } else {
        return null;
      }
    } else {
      // Subset A
      if (v >= 0 && v <= 63) {
        result += String.fromCharCode(v + 32);
      } else if (v >= 64 && v <= 95) {
        result += String.fromCharCode(v - 64);
      } else {
        return null;
      }
    }
  }

  return result.trim() || null;
}

function tryDecodeRunSequence(runs: number[], isBarStart: boolean): string | null {
  const startOffset = isBarStart ? 0 : 1;
  for (let s = startOffset; s + 19 < runs.length; s += 2) {
    const startPattern = quantizeSixRunsToPattern(runs, s);
    if (!startPattern) continue;
    const startVal = PATTERN_TO_VALUE.get(startPattern);
    if (startVal !== 103 && startVal !== 104 && startVal !== 105) continue;

    const values: number[] = [startVal];
    let pos = s + 6;
    let valid = true;

    while (pos + 6 < runs.length && values.length < 64) {
      if (matchStopPattern(runs, pos)) {
        const decoded = decodeValuesToAscii(values);
        if (decoded) return decoded;
        valid = false;
        break;
      }
      const nextPattern = quantizeSixRunsToPattern(runs, pos);
      if (!nextPattern) {
        valid = false;
        break;
      }
      const nextVal = PATTERN_TO_VALUE.get(nextPattern);
      if (typeof nextVal !== 'number' || nextVal > 102) {
        valid = false;
        break;
      }
      values.push(nextVal);
      pos += 6;
    }

    if (!valid) continue;
  }
  return null;
}

function extractRuns(luma: Float32Array, threshold: number): {
  runs: number[];
  firstIsBar: boolean;
} {
  const runs: number[] = [];
  if (luma.length === 0) return { runs, firstIsBar: false };
  let currIsBar = luma[0] < threshold;
  const firstIsBar = currIsBar;
  let count = 1;

  for (let i = 1; i < luma.length; i += 1) {
    const isBar = luma[i] < threshold;
    if (isBar === currIsBar) {
      count += 1;
    } else {
      runs.push(count);
      currIsBar = isBar;
      count = 1;
    }
  }
  runs.push(count);
  return { runs, firstIsBar };
}

/**
 * Decodes a Code-128 barcode directly from ImageData.
 * Samples 11 horizontal scanlines across the middle 70% height, tests 3
 * adaptive thresholds per scanline, and checks both forward & reversed order
 * so upside-down or rotated handheld scans work smoothly.
 */
export function decodeCode128FromImageData(imageData: ImageData): string | null {
  const { width, height, data } = imageData;
  if (width < 40 || height < 8) return null;

  const luma = new Float32Array(width);
  const scanCount = 11;

  for (let band = 0; band < scanCount; band += 1) {
    const frac = 0.15 + (band / (scanCount - 1)) * 0.7;
    const y = Math.min(height - 1, Math.max(0, Math.round(height * frac)));
    const rowOffset = y * width * 4;

    let minL = 255;
    let maxL = 0;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x * 4;
      const v = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      luma[x] = v;
      if (v < minL) minL = v;
      if (v > maxL) maxL = v;
    }

    const contrast = maxL - minL;
    if (contrast < 35) continue;

    const thresholds = [
      minL + contrast * 0.5,
      minL + contrast * 0.42,
      minL + contrast * 0.58,
    ];

    for (const threshold of thresholds) {
      const { runs, firstIsBar } = extractRuns(luma, threshold);
      if (runs.length < 25) continue;

      const forward = tryDecodeRunSequence(runs, firstIsBar);
      if (forward) return forward;

      // Also check reversed scanline (upside-down barcode)
      const reversedRuns = [...runs].reverse();
      const lastIsBar = (runs.length % 2 === 1) ? firstIsBar : !firstIsBar;
      const backward = tryDecodeRunSequence(reversedRuns, lastIsBar);
      if (backward) return backward;
    }
  }

  return null;
}
