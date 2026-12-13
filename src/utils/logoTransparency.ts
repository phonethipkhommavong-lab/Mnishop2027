/**
 * Client-side logo background remover.
 * Strips uniform solid outer backgrounds (white, light gray, black, or uniform corner color)
 * into a crisp transparent PNG so uploaded store/banner logos never sit inside solid boxes.
 */
export async function convertLogoFileToTransparentPngDataUrl(
  file: File,
  maxDimension = 512
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Failed to read image'));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  return removeSolidBackgroundToTransparentPng(dataUrl, maxDimension);
}

export async function removeSolidBackgroundToTransparentPng(
  srcDataUrl: string,
  maxDimension = 512
): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return srcDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode logo image'));
    el.src = srcDataUrl;
  });

  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return srcDataUrl;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const getPx = (x: number, y: number): [number, number, number, number] => {
    const i = (y * w + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };

  const corners = [
    getPx(0, 0),
    getPx(w - 1, 0),
    getPx(0, h - 1),
    getPx(w - 1, h - 1),
  ];

  // If image already has transparent corners, keep its transparency and trim cleanly
  const alreadyTransparent = corners.filter((c) => c[3] < 20).length >= 3;

  if (!alreadyTransparent) {
    const colorDist = (
      a: [number, number, number, number],
      b: [number, number, number]
    ) =>
      Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

    const avgBg: [number, number, number] = [
      Math.round((corners[0][0] + corners[1][0] + corners[2][0] + corners[3][0]) / 4),
      Math.round((corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) / 4),
      Math.round((corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) / 4),
    ];

    const tolerance = 44;
    const uniformCorners = corners.filter((c) => colorDist(c, avgBg) <= tolerance).length;

    if (uniformCorners >= 3) {
      const visited = new Uint8Array(w * h);
      const queueX = new Int32Array(w * h);
      const queueY = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const trySeed = (x: number, y: number) => {
        const idx = y * w + x;
        if (visited[idx]) return;
        const px = getPx(x, y);
        if (px[3] < 20 || colorDist(px, avgBg) <= tolerance) {
          visited[idx] = 1;
          queueX[tail] = x;
          queueY[tail] = y;
          tail++;
        }
      };

      for (let x = 0; x < w; x++) {
        trySeed(x, 0);
        trySeed(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        trySeed(0, y);
        trySeed(w - 1, y);
      }

      while (head < tail) {
        const x = queueX[head];
        const y = queueY[head];
        head++;
        const i = (y * w + x) * 4;
        data[i + 3] = 0;

        if (x + 1 < w) trySeed(x + 1, y);
        if (x - 1 >= 0) trySeed(x - 1, y);
        if (y + 1 < h) trySeed(x, y + 1);
        if (y - 1 >= 0) trySeed(x, y - 1);
      }

      // Feather 1px anti-alias fringe touching removed background
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          if (data[i + 3] === 0) continue;
          const dist = Math.hypot(
            data[i] - avgBg[0],
            data[i + 1] - avgBg[1],
            data[i + 2] - avgBg[2]
          );
          if (dist < tolerance * 1.6) {
            let clearNeighbors = 0;
            if (data[((y - 1) * w + x) * 4 + 3] === 0) clearNeighbors++;
            if (data[((y + 1) * w + x) * 4 + 3] === 0) clearNeighbors++;
            if (data[(y * w + (x - 1)) * 4 + 3] === 0) clearNeighbors++;
            if (data[(y * w + (x + 1)) * 4 + 3] === 0) clearNeighbors++;
            if (clearNeighbors >= 2) {
              data[i + 3] = Math.round(data[i + 3] * 0.35);
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);
    }
  }

  // Tight-crop transparent margins with small 4px breathing pad
  const croppedData = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (croppedData[(y * w + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX >= minX && maxY >= minY) {
    const pad = 4;
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = cw + pad * 2;
    outCanvas.height = ch + pad * 2;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      outCtx.drawImage(canvas, minX, minY, cw, ch, pad, pad, cw, ch);
      return outCanvas.toDataURL('image/png');
    }
  }

  return canvas.toDataURL('image/png');
}
