import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  ChevronLeft,
  ChevronUp,
  History,
  Image as ImageIcon,
  Images,
  Loader2,
  Plus,
  RefreshCw,
  ScanBarcode,
  X,
} from 'lucide-react';
import { AppLanguage, OrderRecord } from '../../types/shop';
import { decodeCode128FromImageData } from '../../utils/code128Barcode';

interface BarcodeScannerModalProps {
  open: boolean;
  language: AppLanguage;
  orders?: OrderRecord[];
  onDetected: (code: string) => void;
  onClose: () => void;
}

type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

interface RecentBarcodePhoto {
  id: string;
  dataUrl: string;
  detectedCode?: string;
  label?: string;
  createdAt: number;
}

const BARCODE_RECENT_STORAGE_KEY = 'minishop_barcode_recent_photos_v1';
const MAX_RECENT_BARCODE_PHOTOS = 16;

function readRecentBarcodePhotos(): RecentBarcodePhoto[] {
  try {
    const raw = localStorage.getItem(BARCODE_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.id === 'string' && typeof x.dataUrl === 'string')
      .slice(0, MAX_RECENT_BARCODE_PHOTOS);
  } catch {
    return [];
  }
}

function saveRecentBarcodePhotos(items: RecentBarcodePhoto[]): void {
  try {
    localStorage.setItem(
      BARCODE_RECENT_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_RECENT_BARCODE_PHOTOS))
    );
  } catch {
    // ignore quota errors
  }
}

function createSmallThumbnailDataUrl(source: HTMLCanvasElement, maxDim = 220): string {
  try {
    const w = source.width || 1;
    const h = source.height || 1;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(24, Math.round(w * scale));
    thumb.height = Math.max(24, Math.round(h * scale));
    const ctx = thumb.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(source, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/jpeg', 0.65);
  } catch {
    return '';
  }
}

function decodeBarcodeFromCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): string | null {
  const fullData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const directHit = decodeCode128FromImageData(fullData);
  if (directHit) return directHit;

  // Top-right region (where Mini Shop receipt barcode is positioned)
  const qx = Math.round(canvas.width * 0.45);
  const qy = Math.round(canvas.height * 0.08);
  const qw = Math.max(80, canvas.width - qx);
  const qh = Math.max(40, Math.round(canvas.height * 0.35));
  const quadData = ctx.getImageData(qx, qy, qw, qh);
  const quadHit = decodeCode128FromImageData(quadData);
  if (quadHit) return quadHit;

  // Sweep horizontal strips across the full frame/screenshot
  const stripCount = 12;
  for (let i = 0; i < stripCount; i += 1) {
    const sy = Math.round((i / stripCount) * canvas.height * 0.85);
    const sh = Math.min(
      canvas.height - sy,
      Math.max(30, Math.round(canvas.height * 0.18))
    );
    const stripData = ctx.getImageData(0, sy, canvas.width, sh);
    const stripHit = decodeCode128FromImageData(stripData);
    if (stripHit) return stripHit;
  }
  return null;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  language,
  orders = [],
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectedRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'error'>(
    'starting'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [isScanningFile, setIsScanningFile] = useState(false);
  const [sheetTab, setSheetTab] = useState<'recent' | 'history'>('recent');
  const [showFullAlbum, setShowFullAlbum] = useState(false);
  const [recentPhotos, setRecentPhotos] = useState<RecentBarcodePhoto[]>(() =>
    readRecentBarcodePhotos()
  );

  const copy =
    language === 'th'
      ? {
          title: 'สแกนบาร์โค้ดค้นหาบิล',
          hint: 'หันกล้องให้บาร์โค้ดอยู่ในกรอบสีฟ้า หรือแตะรูปด้านล่างได้ทันที',
          starting: 'กำลังเปิดกล้อง...',
          cameraError:
            'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตสิทธิ์กล้อง หรือแตะเลือกรูปด้านล่าง',
          tabRecent: 'รูปภาพ & บิลล่าสุด',
          tabHistory: 'ประวัติการสแกน',
          viewAll: 'ดูทั้งหมด',
          pickFromAlbum: 'เลือกจากอัลบั้ม',
          pickFromDeviceBtn: 'เลือกจากอัลบั้มเครื่อง',
          scanningFile: 'กำลังอ่านบาร์โค้ดจากรูปภาพ...',
          notFoundInFile:
            'ไม่พบบาร์โค้ดในรูปภาพนี้ กรุณาใช้รูปใบบิลที่คมชัดขึ้น',
          emptyHistory: 'ยังไม่มีประวัติการสแกนบาร์โค้ด',
          flipCamera: 'สลับกล้อง',
          close: 'ปิด',
          back: 'กลับไปกล้อง',
        }
      : language === 'en'
      ? {
          title: 'Scan Barcode to Find Order',
          hint: 'Align the barcode inside the frame or tap a photo/order below immediately.',
          starting: 'Starting camera...',
          cameraError: 'Camera unavailable. Allow permission or pick a photo below.',
          tabRecent: 'Recent & Orders',
          tabHistory: 'Scan History',
          viewAll: 'View all',
          pickFromAlbum: 'Pick album',
          pickFromDeviceBtn: 'Pick from device album',
          scanningFile: 'Reading barcode from image...',
          notFoundInFile:
            'No readable barcode found in this image. Please try a clearer bill photo.',
          emptyHistory: 'No barcode scan history yet.',
          flipCamera: 'Flip camera',
          close: 'Close',
          back: 'Back to camera',
        }
      : language === 'zh'
      ? {
          title: '扫描条码查找订单',
          hint: '请将账单条码对准扫描框，或直接点击下方图片/订单。',
          starting: '正在开启摄像头...',
          cameraError: '无法打开摄像头，请允许权限或直接点击下方图片。',
          tabRecent: '最近图片与订单',
          tabHistory: '扫描记录',
          viewAll: '查看全部',
          pickFromAlbum: '从相册选择',
          pickFromDeviceBtn: '打开手机相册',
          scanningFile: '正在识别图片中的条码...',
          notFoundInFile: '未在图片中识别到有效条码，请使用更清晰的账单图片。',
          emptyHistory: '暂无条码扫描记录',
          flipCamera: '切换镜头',
          close: '关闭',
          back: '返回相机',
        }
      : {
          title: 'ສະແກນບາໂຄດຄົ້ນຫາບິນ',
          hint: 'ຫັນກ້ອງໃຫ້ບາໂຄດຢູ່ໃນກອບສີຟ້າ ຫຼື ແຕະຮູບ/ບິນດ້ານລຸ່ມໄດ້ທັນທີ',
          starting: 'ກຳລັງເປີດກ້ອງ...',
          cameraError:
            'ບໍ່ສາມາດເປີດກ້ອງໄດ້ ກະລຸນາອະນຸຍາດສິດກ້ອງ ຫຼື ແຕະເລືອກຮູບດ້ານລຸ່ມ',
          tabRecent: 'ຮູບພາບ & ບິນລ່າສຸດ',
          tabHistory: 'ປະຫວັດການສະແກນ',
          viewAll: 'ເບິ່ງທັງໝົດ',
          pickFromAlbum: 'ເລືອກຈາກອາລະບຳ',
          pickFromDeviceBtn: 'ເລືອກຈາກອາລະບຳເຄື່ອງ',
          scanningFile: 'ກຳລັງອ່ານບາໂຄດຈາກຮູບພາບ...',
          notFoundInFile:
            'ບໍ່ພົບບາໂຄດໃນຮູບພາບນີ້ ກະລຸນາໃຊ້ຮູບໃບບິນທີ່ແຈ້ງຂຶ້ນ',
          emptyHistory: 'ຍັງບໍ່ມີປະຫວັດການສະແກນບາໂຄດ',
          flipCamera: 'ສະຫຼັບກ້ອງ',
          close: 'ປິດ',
          back: 'ກັບໄປກ້ອງ',
        };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const persistRecentPhoto = useCallback(
    (dataUrl: string, detectedCode?: string, label?: string) => {
      if (!dataUrl) return;
      setRecentPhotos((prev) => {
        const deduped = prev.filter((p) => p.dataUrl !== dataUrl);
        const next: RecentBarcodePhoto[] = [
          {
            id: `bc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            dataUrl,
            detectedCode,
            label: label || detectedCode,
            createdAt: Date.now(),
          },
          ...deduped,
        ].slice(0, MAX_RECENT_BARCODE_PHOTOS);
        saveRecentBarcodePhotos(next);
        return next;
      });
    },
    []
  );

  const orderGalleryItems = useMemo(() => {
    return orders
      .map((order) => {
        const imageUrl =
          order.paymentSlipUrl ||
          order.shippingBillImageUrl ||
          order.items?.find((it) => Boolean(it?.image))?.image ||
          '';
        if (!imageUrl) return null;
        return {
          orderId: order.orderId,
          customerName: order.customerName,
          imageUrl,
        };
      })
      .filter(
        (x): x is { orderId: string; customerName: string; imageUrl: string } =>
          x !== null
      );
  }, [orders]);

  const historyItems = useMemo(
    () => recentPhotos.filter((p) => Boolean(p.detectedCode)),
    [recentPhotos]
  );

  const emitCode = useCallback(
    (rawCode: string, thumbUrl?: string) => {
      const clean = rawCode.replace(/^#+/, '').trim();
      if (!clean) return;
      if (thumbUrl) {
        persistRecentPhoto(thumbUrl, clean, `#${clean}`);
      }
      detectedRef.current = true;
      stopCamera();
      setShowFullAlbum(false);
      onDetected(clean);
    },
    [onDetected, persistRecentPhoto, stopCamera]
  );

  useEffect(() => {
    if (!open || showFullAlbum) {
      stopCamera();
      return;
    }

    detectedRef.current = false;
    setCameraStatus('starting');
    setErrorMsg('');

    let cancelled = false;
    let intervalId: number | null = null;

    let detector: NativeBarcodeDetector | null = null;
    const win = window as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector;
    };
    if (typeof win.BarcodeDetector === 'function') {
      try {
        detector = new win.BarcodeDetector({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'],
        });
      } catch {
        detector = null;
      }
    }

    const handleLiveHit = (raw: string) => {
      if (detectedRef.current || cancelled) return;
      const clean = raw.replace(/^#+/, '').trim();
      if (!clean) return;
      if (intervalId !== null) window.clearInterval(intervalId);
      const c = canvasRef.current;
      const thumb = c ? createSmallThumbnailDataUrl(c, 220) : '';
      emitCode(clean, thumb);
    };

    const startStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraStatus('error');
          setErrorMsg(copy.cameraError);
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        if (!cancelled) {
          setCameraStatus('active');
        }

        // Poll every 180ms with dual engine (native BarcodeDetector + pure-TS Code-128)
        intervalId = window.setInterval(async () => {
          if (detectedRef.current || cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || v.readyState < 2 || v.videoWidth < 60) return;

          const vw = v.videoWidth;
          const vh = v.videoHeight;
          const sx = Math.round(vw * 0.06);
          const sw = Math.round(vw * 0.88);
          const sy = Math.round(vh * 0.2);
          const sh = Math.round(vh * 0.6);

          c.width = Math.min(960, sw);
          c.height = Math.round((sh / sw) * c.width);
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);

          if (detector) {
            try {
              const found = await detector.detect(c);
              const val = found.find((f) => f.rawValue)?.rawValue;
              if (val) {
                handleLiveHit(val);
                return;
              }
            } catch {
              // continue to pure-TS decoder
            }
          }

          try {
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const code = decodeCode128FromImageData(imgData);
            if (code) {
              handleLiveHit(code);
            }
          } catch {
            // ignore transient frame read error
          }
        }, 180);
      } catch {
        if (!cancelled) {
          setCameraStatus('error');
          setErrorMsg(copy.cameraError);
        }
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      if (intervalId !== null) window.clearInterval(intervalId);
      stopCamera();
    };
  }, [open, showFullAlbum, facingMode, copy.cameraError, emitCode, stopCamera]);

  const scanImageSource = async (
    srcUrl: string,
    options?: { revokeAfter?: boolean; fallbackCode?: string }
  ) => {
    setIsScanningFile(true);
    setErrorMsg('');
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = srcUrl;
      });

      const canvas = document.createElement('canvas');
      const maxW = 1400;
      const scale = img.width > maxW ? maxW / img.width : 1;
      canvas.width = Math.max(100, Math.round(img.width * scale));
      canvas.height = Math.max(60, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas failed');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const thumbDataUrl = createSmallThumbnailDataUrl(canvas, 220);

      // 1) Try native BarcodeDetector first
      const win = window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector;
      };
      if (typeof win.BarcodeDetector === 'function') {
        try {
          const detector = new win.BarcodeDetector({
            formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'],
          });
          const res = await detector.detect(canvas);
          const hit = res.find((r) => r.rawValue)?.rawValue;
          if (hit) {
            if (options?.revokeAfter) URL.revokeObjectURL(srcUrl);
            emitCode(hit, thumbDataUrl);
            return;
          }
        } catch {
          // continue to pure-TS decoder
        }
      }

      // 2) Full-frame + quadrant + horizontal strip Code-128 scan
      const codeHit = decodeBarcodeFromCanvas(canvas, ctx);
      if (codeHit) {
        if (options?.revokeAfter) URL.revokeObjectURL(srcUrl);
        emitCode(codeHit, thumbDataUrl);
        return;
      }

      if (thumbDataUrl) {
        persistRecentPhoto(thumbDataUrl, options?.fallbackCode, options?.fallbackCode);
      }
      if (options?.revokeAfter) URL.revokeObjectURL(srcUrl);

      if (options?.fallbackCode) {
        emitCode(options.fallbackCode);
        return;
      }
      setErrorMsg(copy.notFoundInFile);
    } catch {
      if (options?.revokeAfter) URL.revokeObjectURL(srcUrl);
      if (options?.fallbackCode) {
        emitCode(options.fallbackCode);
        return;
      }
      setErrorMsg(copy.notFoundInFile);
    } finally {
      setIsScanningFile(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    await scanImageSource(objectUrl, { revokeAfter: true });
  };

  const handleShutterCapture = async () => {
    const video = videoRef.current;
    if (cameraStatus !== 'active' || !video || video.videoWidth < 60) {
      fileInputRef.current?.click();
      return;
    }
    const canvas = document.createElement('canvas');
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.max(100, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(60, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    await scanImageSource(dataUrl);
  };

  const handleClose = () => {
    stopCamera();
    setShowFullAlbum(false);
    setErrorMsg('');
    onClose();
  };

  if (!open) return null;

  const modalContent = (
    <div
      data-fullscreen-dialog="true"
      className="fixed inset-0 z-[9980] bg-[#070B12] text-white h-[100dvh] w-full flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      {/* Hidden device album picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileUpload(e)}
        className="hidden"
      />

      {!showFullAlbum ? (
        <>
          {/* TOP: Live Camera Viewfinder */}
          <div className="relative flex-1 min-h-0 bg-black overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
              } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Fallback ambient background when camera starting/unavailable */}
            {cameraStatus !== 'active' && (
              <div className="absolute inset-0 bg-gradient-to-b from-[#0D1B2A] via-[#09121E] to-[#070B12] flex flex-col items-center justify-center px-6 text-center gap-3">
                {cameraStatus === 'starting' ? (
                  <>
                    <Loader2 className="w-8 h-8 text-[#38BDF8] animate-spin" />
                    <p className="text-xs sm:text-sm font-semibold text-cyan-100">
                      {copy.starting}
                    </p>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-16 h-16 rounded-2xl bg-[#0284C7]/20 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] hover:bg-[#0284C7]/30 transition-colors cursor-pointer"
                    >
                      <Camera className="w-8 h-8" />
                    </button>
                    <p className="text-xs sm:text-sm font-medium text-sky-100/90 max-w-xs leading-relaxed">
                      {errorMsg || copy.cameraError}
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Subtle top/bottom vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
            />

            {/* Corner Scan Reticle & GPU Beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center pb-14"
            >
              <div className="relative w-[82%] max-w-[340px] h-36 sm:h-44">
                <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#38BDF8] rounded-tl-xl" />
                <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#38BDF8] rounded-tr-xl" />
                <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#38BDF8] rounded-bl-xl" />
                <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#38BDF8] rounded-br-xl" />
                {cameraStatus === 'active' && (
                  <span className="ms-scan-beam absolute inset-x-2 top-2 h-0.5 bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent rounded-full" />
                )}
              </div>
            </div>

            {/* Top Floating Bar */}
            <div className="absolute top-0 inset-x-0 px-4 pt-4 pb-2 flex items-center justify-between gap-3 z-10">
              <button
                type="button"
                onClick={handleClose}
                aria-label={copy.close}
                className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-md text-xs font-bold text-white">
                <ScanBarcode className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span className="truncate max-w-[180px]">{copy.title}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFullAlbum(true)}
                  aria-label={copy.viewAll}
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <Images className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === 'environment' ? 'user' : 'environment'
                    )
                  }
                  aria-label={copy.flipCamera}
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scanning / Error Floating Banner */}
            {(isScanningFile || (errorMsg && cameraStatus === 'active')) && (
              <div className="absolute top-16 inset-x-4 z-20 flex justify-center">
                <div
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold shadow-lg backdrop-blur-md ${
                    isScanningFile
                      ? 'bg-[#0284C7]/90 text-white'
                      : 'bg-rose-600/90 text-white'
                  }`}
                >
                  {isScanningFile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isScanningFile ? copy.scanningFile : errorMsg}</span>
                  {!isScanningFile && (
                    <button
                      type="button"
                      onClick={() => setErrorMsg('')}
                      aria-label={copy.close}
                      className="ml-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Camera Controls */}
            <div className="absolute bottom-0 inset-x-0 px-6 pb-4 pt-2 flex flex-col items-center gap-3 z-10">
              <p className="text-xs sm:text-[13px] font-semibold text-white/95 text-center drop-shadow max-w-sm">
                {copy.hint}
              </p>

              <div className="w-full max-w-xs flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={copy.pickFromDeviceBtn}
                  className="w-12 h-12 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  disabled={isScanningFile}
                  onClick={() => void handleShutterCapture()}
                  aria-label={copy.title}
                  className="w-[70px] h-[70px] rounded-full p-1.5 bg-white/20 border-2 border-white/85 backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-[0_8px_28px_rgba(2,132,199,0.55)] disabled:opacity-60"
                >
                  <span className="w-full h-full rounded-full bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] flex items-center justify-center text-white shadow-inner">
                    {isScanningFile ? (
                      <Loader2 className="w-6 h-6 animate-spin" />
                    ) : (
                      <Camera className="w-6 h-6" />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === 'environment' ? 'user' : 'environment'
                    )
                  }
                  aria-label={copy.flipCamera}
                  className="w-12 h-12 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM: Always-Visible Scrollable Gallery & Orders Sheet */}
          <div className="h-[38dvh] min-h-[240px] max-h-[360px] bg-[#0E131D] rounded-t-3xl border-t border-white/12 flex flex-col shrink-0">
            <div className="px-4 pt-2.5 pb-2 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => setSheetTab('recent')}
                  className={`relative pb-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    sheetTab === 'recent'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{copy.tabRecent}</span>
                  {sheetTab === 'recent' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#38BDF8]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab('history')}
                  className={`relative pb-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    sheetTab === 'history'
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{copy.tabHistory}</span>
                  {sheetTab === 'history' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#38BDF8]" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowFullAlbum(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <span>{copy.viewAll}</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 ms-checkout-scroll">
              {sheetTab === 'recent' ? (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                  {/* First Tile: Pick Any Photo From Device Album */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-square rounded-xl bg-white/8 hover:bg-white/15 border border-dashed border-[#38BDF8]/65 flex flex-col items-center justify-center gap-1 p-1 text-center text-[#7DD3FC] transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[9.5px] font-bold leading-tight line-clamp-2">
                      {copy.pickFromAlbum}
                    </span>
                  </button>

                  {/* Recent Captured/Uploaded Barcode Photos */}
                  {recentPhotos.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.detectedCode) {
                          emitCode(item.detectedCode);
                        } else {
                          void scanImageSource(item.dataUrl);
                        }
                      }}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label || 'Barcode'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {item.detectedCode && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] font-mono-tabular font-bold text-cyan-200 px-1 py-0.5 truncate">
                          #{item.detectedCode}
                        </span>
                      )}
                    </button>
                  ))}

                  {/* Recent Order / Bill Thumbnails */}
                  {orderGalleryItems.slice(0, 20).map((item) => (
                    <button
                      key={item.orderId}
                      type="button"
                      onClick={() => emitCode(item.orderId)}
                      title={`#${item.orderId} · ${item.customerName}`}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.orderId}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] font-mono-tabular font-bold text-white px-1 py-0.5 truncate">
                        #{item.orderId}
                      </span>
                    </button>
                  ))}
                </div>
              ) : historyItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400 px-4">
                  <History className="w-7 h-7 text-slate-500" />
                  <p className="text-xs font-medium">{copy.emptyHistory}</p>
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                  {historyItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => item.detectedCode && emitCode(item.detectedCode)}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label || 'History'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {item.detectedCode && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[9px] font-mono-tabular font-bold text-cyan-200 px-1 py-0.5 truncate">
                          #{item.detectedCode}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* FULL ALBUM OVERLAY ("ເບິ່ງທັງໝົດ") */
        <div className="flex-1 min-h-0 flex flex-col bg-[#0B111C]">
          <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowFullAlbum(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{copy.back}</span>
            </button>

            <h3 className="text-sm font-extrabold truncate">{copy.tabRecent}</h3>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-xs font-bold text-white cursor-pointer shrink-0"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{copy.pickFromDeviceBtn}</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 ms-checkout-scroll">
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="aspect-square rounded-2xl bg-white/8 hover:bg-white/15 border border-dashed border-[#38BDF8]/70 flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[#7DD3FC] cursor-pointer"
              >
                <Plus className="w-6 h-6" />
                <span className="text-[11px] font-bold leading-tight">
                  {copy.pickFromAlbum}
                </span>
              </button>

              {recentPhotos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.detectedCode) {
                      emitCode(item.detectedCode);
                    } else {
                      setShowFullAlbum(false);
                      void scanImageSource(item.dataUrl);
                    }
                  }}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] cursor-pointer group"
                >
                  <img
                    src={item.dataUrl}
                    alt={item.label || 'Recent'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  {item.detectedCode && (
                    <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-mono-tabular font-bold text-cyan-200 px-1.5 py-1 truncate">
                      #{item.detectedCode}
                    </span>
                  )}
                </button>
              ))}

              {orderGalleryItems.map((item) => (
                <button
                  key={item.orderId}
                  type="button"
                  onClick={() => emitCode(item.orderId)}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] cursor-pointer group"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.orderId}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-black/75 text-[10px] font-mono-tabular font-bold text-white px-1.5 py-1 truncate">
                    #{item.orderId} · {item.customerName}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
