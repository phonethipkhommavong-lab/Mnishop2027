import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  Loader2,
  ScanBarcode,
  X,
} from 'lucide-react';
import { AppLanguage } from '../../types/shop';
import { decodeCode128FromImageData } from '../../utils/code128Barcode';

interface BarcodeScannerModalProps {
  open: boolean;
  language: AppLanguage;
  onDetected: (code: string) => void;
  onClose: () => void;
}

type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  language,
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectedRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState<
    'starting' | 'active' | 'error'
  >('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [isScanningFile, setIsScanningFile] = useState(false);

  const copy =
    language === 'th'
      ? {
          title: 'สแกนบาร์โค้ดค้นหาบิล',
          hint: 'หันกล้องให้บาร์โค้ดอยู่ในกรอบสีฟ้า เพื่อค้นหาคำสั่งซื้ออัตโนมัติ',
          starting: 'กำลังเปิดกล้อง...',
          cameraError:
            'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตสิทธิ์การใช้กล้อง หรือเลือกสแกนจากรูปภาพ/แคปหน้าจอบิลด้านล่าง',
          uploadBtn: 'สแกนจากรูปภาพ / แคปหน้าจอบิล',
          scanningFile: 'กำลังอ่านบาร์โค้ดจากรูปภาพ...',
          notFoundInFile:
            'ไม่พบบาร์โค้ดในรูปภาพนี้ กรุณาใช้รูปใบบิลที่คมชัดขึ้น',
          close: 'ปิด',
        }
      : language === 'en'
      ? {
          title: 'Scan Barcode to Find Order',
          hint: 'Align the bill barcode inside the cyan frame for automatic lookup.',
          starting: 'Starting camera...',
          cameraError:
            'Unable to access camera. Allow camera permission or upload a bill screenshot below.',
          uploadBtn: 'Scan from Image / Bill Screenshot',
          scanningFile: 'Reading barcode from image...',
          notFoundInFile:
            'No readable barcode found in this image. Please try a clearer bill photo.',
          close: 'Close',
        }
      : language === 'zh'
      ? {
          title: '扫描条码查找订单',
          hint: '请将账单条码对准青色扫描框以自动查询订单。',
          starting: '正在开启摄像头...',
          cameraError: '无法打开摄像头，请允许摄像头权限或点击下方从账单截图识别。',
          uploadBtn: '从图片 / 账单截图扫描',
          scanningFile: '正在识别图片中的条码...',
          notFoundInFile: '未在图片中识别到有效条码，请使用更清晰的账单图片。',
          close: '关闭',
        }
      : {
          title: 'ສະແກນບາໂຄດຄົ້ນຫາບິນ',
          hint: 'ຫັນກ້ອງໃຫ້ບາໂຄດຢູ່ໃນກອບສີຟ້າ ເພື່ອຄົ້ນຫາຄຳສັ່ງຊື້ອັດຕະໂນມັດ',
          starting: 'ກຳລັງເປີດກ້ອງ...',
          cameraError:
            'ບໍ່ສາມາດເປີດກ້ອງໄດ້ ກະລຸນາອະນຸຍາດສິດກ້ອງ ຫຼື ເລືອກສະແກນຈາກຮູບພາບ/ແຄັບໜ້າຈໍບິນດ້ານລຸ່ມ',
          uploadBtn: 'ສະແກນຈາກຮູບພາບ / ແຄັບໜ້າຈໍບິນ',
          scanningFile: 'ກຳລັງອ່ານບາໂຄດຈາກຮູບພາບ...',
          notFoundInFile:
            'ບໍ່ພົບບາໂຄດໃນຮູບພາບນີ້ ກະລຸນາໃຊ້ຮູບໃບບິນທີ່ແຈ້ງຂຶ້ນ',
          close: 'ປິດ',
        };

  const stopCamera = () => {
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
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    detectedRef.current = false;
    setCameraStatus('starting');
    setErrorMsg('');

    let cancelled = false;
    let intervalId: number | null = null;

    // Optional native BarcodeDetector (Android Chrome / modern Edge)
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

    const emitDetected = (raw: string) => {
      if (detectedRef.current || cancelled) return;
      const clean = raw.replace(/^#+/, '').trim();
      if (!clean) return;
      detectedRef.current = true;
      if (intervalId !== null) window.clearInterval(intervalId);
      stopCamera();
      onDetected(clean);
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
            facingMode: { ideal: 'environment' },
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

          // Crop center horizontal guide band for sharper/faster Code-128 decoding
          const sx = Math.round(vw * 0.08);
          const sw = Math.round(vw * 0.84);
          const sy = Math.round(vh * 0.25);
          const sh = Math.round(vh * 0.5);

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
                emitDetected(val);
                return;
              }
            } catch {
              // Fall through to pure-TS decoder
            }
          }

          try {
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const code = decodeCode128FromImageData(imgData);
            if (code) {
              emitDetected(code);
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
  }, [open]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsScanningFile(true);
    setErrorMsg('');
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      const maxW = 1400;
      const scale = img.width > maxW ? maxW / img.width : 1;
      canvas.width = Math.max(100, Math.round(img.width * scale));
      canvas.height = Math.max(60, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas failed');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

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
            URL.revokeObjectURL(objectUrl);
            stopCamera();
            onDetected(hit.replace(/^#+/, '').trim());
            return;
          }
        } catch {
          // continue to pure-TS decoder
        }
      }

      // 2) Try pure-TS Code-128 decoder across full image AND top-right bill quadrant
      const fullData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const directHit = decodeCode128FromImageData(fullData);
      if (directHit) {
        URL.revokeObjectURL(objectUrl);
        stopCamera();
        onDetected(directHit.replace(/^#+/, '').trim());
        return;
      }

      // Top-right region (where Mini Shop receipt barcode is positioned)
      const qx = Math.round(canvas.width * 0.45);
      const qy = Math.round(canvas.height * 0.08);
      const qw = Math.max(80, canvas.width - qx);
      const qh = Math.max(40, Math.round(canvas.height * 0.35));
      const quadData = ctx.getImageData(qx, qy, qw, qh);
      const quadHit = decodeCode128FromImageData(quadData);
      if (quadHit) {
        URL.revokeObjectURL(objectUrl);
        stopCamera();
        onDetected(quadHit.replace(/^#+/, '').trim());
        return;
      }

      // Also scan every horizontal 8% strip across the whole screenshot
      const stripCount = 12;
      for (let i = 0; i < stripCount; i += 1) {
        const sy = Math.round((i / stripCount) * canvas.height * 0.85);
        const sh = Math.min(
          canvas.height - sy,
          Math.max(30, Math.round(canvas.height * 0.18))
        );
        const stripData = ctx.getImageData(0, sy, canvas.width, sh);
        const stripHit = decodeCode128FromImageData(stripData);
        if (stripHit) {
          URL.revokeObjectURL(objectUrl);
          stopCamera();
          onDetected(stripHit.replace(/^#+/, '').trim());
          return;
        }
      }

      URL.revokeObjectURL(objectUrl);
      setErrorMsg(copy.notFoundInFile);
    } catch {
      setErrorMsg(copy.notFoundInFile);
    } finally {
      setIsScanningFile(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-cyan-200 overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#083344] via-[#0E7490] to-[#29B1C7] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <h3 className="font-display text-sm sm:text-base font-extrabold truncate">
              {copy.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 space-y-3.5">
          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-cyan-200 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${
                cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraStatus === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-cyan-200 text-xs font-semibold">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span>{copy.starting}</span>
              </div>
            )}

            {cameraStatus === 'error' && (
              <div className="absolute inset-0 p-5 flex flex-col items-center justify-center gap-2.5 text-center text-white">
                <Camera className="w-8 h-8 text-cyan-300" />
                <p className="text-xs leading-relaxed text-slate-200">
                  {errorMsg || copy.cameraError}
                </p>
              </div>
            )}

            {cameraStatus === 'active' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="relative w-[84%] h-[42%] rounded-xl border-2 border-cyan-300 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] overflow-hidden">
                  {/* GPU-only animated laser guide line */}
                  <div
                    className="absolute inset-x-0 top-1/2 h-0.5 bg-cyan-300/95"
                    style={{
                      transform: 'translate3d(0, 0, 0)',
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-600 text-center leading-relaxed">
            {copy.hint}
          </p>

          {errorMsg && cameraStatus === 'active' && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center">
              {errorMsg}
            </div>
          )}

          {/* Upload Screenshot / Image Fallback */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isScanningFile}
            onClick={() => fileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-300 text-[#083344] text-xs sm:text-sm font-bold disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isScanningFile ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <ImageIcon className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isScanningFile ? copy.scanningFile : copy.uploadBtn}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
