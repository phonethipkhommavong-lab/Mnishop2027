import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Loader2,
  Search,
  ShoppingCart,
  AlertCircle,
  Image as ImageIcon,
  Images,
  ChevronLeft,
  ChevronUp,
  RefreshCw,
  Plus,
  X,
  History,
  Sparkles,
} from 'lucide-react';
import { CreditCardCheckIcon } from './ChatAndPayIcons';
import { AppLanguage, Product, ProductSize, ProductVariant } from '../types/shop';
import {
  getLocalizedCategoryLabel,
  getLocalizedProductName,
} from '../i18n/translations';
import { RedDiscountBadge } from './RedDiscountBadge';
import { useCurrency } from '../context/CurrencyContext';

interface ScanMatchResult {
  productId: string;
  similarityScore: number;
  reasonLao: string;
}

interface ScanApiResponse {
  detectedItem: string;
  keywords: string[];
  matches: ScanMatchResult[];
  error?: string;
}

interface RecentScanPhoto {
  id: string;
  dataUrl: string;
  label?: string;
  isScanHistory?: boolean;
  createdAt: number;
}

interface ProductImageScanModalProps {
  open: boolean;
  products: Product[];
  language: AppLanguage;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (
    product: Product,
    variant: ProductVariant,
    selectedSize?: ProductSize
  ) => void;
  onBuyNow: (
    product: Product,
    variant: ProductVariant,
    selectedSize?: ProductSize
  ) => void;
}

const RECENT_PHOTOS_STORAGE_KEY = 'minishop_visual_scan_recent_v1';
const MAX_RECENT_PHOTOS = 24;

const SCAN_I18N: Record<
  AppLanguage,
  {
    helperHint: string;
    cameraUnavailable: string;
    tapToSnapFallback: string;
    tabRecent: string;
    tabHistory: string;
    albumBtn: string;
    allPhotosTitle: string;
    deviceGalleryBtn: string;
    pickFromDeviceTile: string;
    emptyHistory: string;
    scanNewBtn: string;
    analyzingText: string;
    scanResultTitle: string;
    keywordsLabel: string;
    similarTitle: string;
    similarityLabel: string;
    noMatchText: string;
    addToCartBtn: string;
    buyNowBtn: string;
    flipCameraAria: string;
    closeAria: string;
    backAria: string;
    albumAria: string;
    shutterAria: string;
    readImageErr: string;
    invalidImageErr: string;
    scanFailErr: string;
    devicePhotosHint: string;
  }
> = {
  lo: {
    helperHint: 'ກົດຖ່າຍຮູບ ຫຼື ເລືອກຮູບດ້ານລຸ່ມເພື່ອຄົ້ນຫາສິນຄ້າທີ່ໃກ້ຄຽງ',
    cameraUnavailable: 'ບໍ່ສາມາດເປີດກ້ອງສົດໄດ້ — ກົດປຸ່ມກ້ອງເພື່ອຖ່າຍ ຫຼື ເລືອກຮູບດ້ານລຸ່ມ',
    tapToSnapFallback: 'ກົດປຸ່ມກ້ອງເພື່ອຖ່າຍຮູບ',
    tabRecent: 'ຮູບຫຼ້າສຸດ',
    tabHistory: 'ປະຫວັດການຄົ້ນຫາ',
    albumBtn: 'ອັລບັ້ມ',
    allPhotosTitle: 'ອັລບັ້ມຮູບພາບທັງໝົດ',
    deviceGalleryBtn: 'ເລືອກຈາກຄັງຮູບ',
    pickFromDeviceTile: 'ເພີ່ມຮູບຈາກເຄື່ອງ',
    emptyHistory: 'ຍັງບໍ່ມີປະຫວັດການສະແກນຮູບພາບ',
    scanNewBtn: 'ຖ່າຍ / ສະແກນໃໝ່',
    analyzingText: 'ກຳລັງວິເຄາະຮູບ ແລະ ຊອກຫາສິນຄ້າທີ່ໃກ້ຄຽງ...',
    scanResultTitle: 'ຜົນການສະແກນຮູບພາບ',
    keywordsLabel: 'ຄຳສຳຄັນ',
    similarTitle: 'ສິນຄ້າທີ່ໃກ້ຄຽງໃນຮ້ານ',
    similarityLabel: 'ຄວາມຄ້າຍຄື',
    noMatchText: 'ບໍ່ພົບສິນຄ້າທີ່ໃກ້ຄຽງໃນຮ້ານ ລອງຖ່າຍໃໝ່ຫຼືເລືອກຮູບອື່ນ',
    addToCartBtn: 'ໃສ່ກະຕ່າ',
    buyNowBtn: 'ຊື້ເລີຍ',
    flipCameraAria: 'ສະຫຼັບກ້ອງໜ້າ/ຫຼັງ',
    closeAria: 'ປິດໜ້າຕ່າງສະແກນ',
    backAria: 'ກັບຄືນ',
    albumAria: 'ເປີດອັລບັ້ມຮູບທັງໝົດ',
    shutterAria: 'ຖ່າຍຮູບ ແລະ ສະແກນ',
    readImageErr: 'ບໍ່ສາມາດອ່ານໄຟລ໌ຮູບພາບໄດ້',
    invalidImageErr: 'ຮູບແບບຮູບພາບບໍ່ຖືກຕ້ອງ',
    scanFailErr: 'ບໍ່ສາມາດສະແກນຮູບສິນຄ້າໄດ້',
    devicePhotosHint: 'ກົດປຸ່ມ "ເລືອກຈາກຄັງຮູບ" ເພື່ອເປີດຮູບທັງໝົດໃນເຄື່ອງຂອງທ່ານ',
  },
  th: {
    helperHint: 'กดถ่ายรูปหรือเลือกรูปด้านล่างเพื่อค้นหาสินค้าที่คล้ายกัน',
    cameraUnavailable: 'ไม่สามารถเปิดกล้องสดได้ — กดปุ่มกล้องเพื่อถ่าย หรือเลือกรูปด้านล่าง',
    tapToSnapFallback: 'กดปุ่มกล้องเพื่อถ่ายรูป',
    tabRecent: 'รูปล่าสุด',
    tabHistory: 'ประวัติการค้นหา',
    albumBtn: 'อัลบั้ม',
    allPhotosTitle: 'คลังรูปภาพทั้งหมด',
    deviceGalleryBtn: 'เลือกจากเครื่อง',
    pickFromDeviceTile: 'เพิ่มรูปจากเครื่อง',
    emptyHistory: 'ยังไม่มีประวัติการสแกนรูปภาพ',
    scanNewBtn: 'ถ่าย / สแกนใหม่',
    analyzingText: 'กำลังวิเคราะห์รูปและค้นหาสินค้าที่ใกล้เคียง...',
    scanResultTitle: 'ผลการสแกนรูปภาพ',
    keywordsLabel: 'คำสำคัญ',
    similarTitle: 'สินค้าที่ใกล้เคียงในร้าน',
    similarityLabel: 'ความคล้ายคลึง',
    noMatchText: 'ไม่พบสินค้าที่ใกล้เคียง ลองถ่ายใหม่หรือเลือกรูปอื่น',
    addToCartBtn: 'ใส่ตะกร้า',
    buyNowBtn: 'ซื้อเลย',
    flipCameraAria: 'สลับกล้องหน้า/หลัง',
    closeAria: 'ปิดหน้าต่างสแกน',
    backAria: 'ย้อนกลับ',
    albumAria: 'เปิดอัลบั้มรูปทั้งหมด',
    shutterAria: 'ถ่ายรูปและสแกน',
    readImageErr: 'ไม่สามารถอ่านไฟล์รูปภาพได้',
    invalidImageErr: 'รูปแบบรูปภาพไม่ถูกต้อง',
    scanFailErr: 'ไม่สามารถสแกนรูปสินค้าได้',
    devicePhotosHint: 'กดปุ่ม "เลือกจากเครื่อง" เพื่อเปิดคลังรูปภาพทั้งหมดบนอุปกรณ์ของคุณ',
  },
  en: {
    helperHint: 'Tap shutter or pick a photo below to find similar products',
    cameraUnavailable: 'Live camera unavailable — tap shutter or choose a photo below',
    tapToSnapFallback: 'Tap shutter to take a photo',
    tabRecent: 'Recent',
    tabHistory: 'History',
    albumBtn: 'Album',
    allPhotosTitle: 'All Photos',
    deviceGalleryBtn: 'Device Gallery',
    pickFromDeviceTile: 'From Device',
    emptyHistory: 'No scan history yet',
    scanNewBtn: 'Scan Again',
    analyzingText: 'Analyzing image and matching similar products...',
    scanResultTitle: 'Visual Scan Result',
    keywordsLabel: 'Keywords',
    similarTitle: 'Similar Products in Store',
    similarityLabel: 'Match',
    noMatchText: 'No similar products found. Try another angle or photo.',
    addToCartBtn: 'Add to Cart',
    buyNowBtn: 'Buy Now',
    flipCameraAria: 'Flip camera',
    closeAria: 'Close scanner',
    backAria: 'Back',
    albumAria: 'Open full album',
    shutterAria: 'Capture and scan',
    readImageErr: 'Could not read image file',
    invalidImageErr: 'Invalid image format',
    scanFailErr: 'Unable to scan product image',
    devicePhotosHint: 'Tap "Device Gallery" to browse all photos stored on your device',
  },
  zh: {
    helperHint: '点击拍照或选择下方图片搜索相似商品',
    cameraUnavailable: '无法启动实时相机 — 点击快门或选择下方图片',
    tapToSnapFallback: '点击相机按钮拍照',
    tabRecent: '最近图片',
    tabHistory: '搜索历史',
    albumBtn: '相册',
    allPhotosTitle: '全部相册',
    deviceGalleryBtn: '手机相册',
    pickFromDeviceTile: '从设备选择',
    emptyHistory: '暂无扫描历史记录',
    scanNewBtn: '重新拍摄/扫描',
    analyzingText: '正在分析图片并匹配相似商品...',
    scanResultTitle: '识图搜索结果',
    keywordsLabel: '关键词',
    similarTitle: '店内相似商品',
    similarityLabel: '相似度',
    noMatchText: '未找到相似商品，请换个角度或图片重试',
    addToCartBtn: '加入购物车',
    buyNowBtn: '立即购买',
    flipCameraAria: '切换前后摄像头',
    closeAria: '关闭扫描窗口',
    backAria: '返回',
    albumAria: '打开全部相册',
    shutterAria: '拍照并识图',
    readImageErr: '无法读取图片文件',
    invalidImageErr: '图片格式无效',
    scanFailErr: '无法识别商品图片',
    devicePhotosHint: '点击“手机相册”即可浏览您设备上的全部照片',
  },
};

function readRecentPhotos(): RecentScanPhoto[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PHOTOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.dataUrl === 'string' && item.dataUrl.startsWith('data:image/'))
      .slice(0, MAX_RECENT_PHOTOS);
  } catch {
    return [];
  }
}

function saveRecentPhotos(items: RecentScanPhoto[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      RECENT_PHOTOS_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_RECENT_PHOTOS))
    );
  } catch {
    // Gracefully ignore storage quota errors
  }
}

async function resizeDataUrl(
  dataUrl: string,
  maxDim: number,
  quality: number,
  invalidErr = 'Invalid image format'
): Promise<{ base64: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error(invalidErr));
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          dataUrl,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const outUrl = canvas.toDataURL('image/jpeg', quality);
      resolve({
        base64: outUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        dataUrl: outUrl,
      });
    };
    img.src = dataUrl;
  });
}

async function fileToResizedBase64(
  file: File,
  readErr: string,
  invalidErr: string
): Promise<{ base64: string; mimeType: string; previewUrl: string; thumbUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(readErr));
    reader.onload = async () => {
      try {
        const rawUrl = String(reader.result || '');
        const full = await resizeDataUrl(rawUrl, 900, 0.85, invalidErr);
        const thumb = await resizeDataUrl(rawUrl, 240, 0.68, invalidErr);
        resolve({
          base64: full.base64,
          mimeType: full.mimeType,
          previewUrl: full.dataUrl,
          thumbUrl: thumb.dataUrl,
        });
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}

async function imageUrlToResizedBase64(
  url: string,
  readErr: string,
  invalidErr: string
): Promise<{ base64: string; mimeType: string; previewUrl: string; thumbUrl: string }> {
  if (url.startsWith('data:')) {
    const full = await resizeDataUrl(url, 900, 0.85, invalidErr);
    const thumb = await resizeDataUrl(url, 240, 0.68, invalidErr);
    return {
      base64: full.base64,
      mimeType: full.mimeType,
      previewUrl: full.dataUrl,
      thumbUrl: thumb.dataUrl,
    };
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(readErr);
  const blob = await resp.blob();
  const file = new File([blob], 'scan-photo.jpg', { type: blob.type || 'image/jpeg' });
  return fileToResizedBase64(file, readErr, invalidErr);
}

export const ProductImageScanModal: React.FC<ProductImageScanModalProps> = ({
  open,
  products,
  language,
  onClose,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
}) => {
  const c = SCAN_I18N[language] || SCAN_I18N.lo;
  const { formatPrice } = useCurrency();

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const [sheetTab, setSheetTab] = useState<'recent' | 'history'>('recent');
  const [showFullAlbum, setShowFullAlbum] = useState(false);
  const [recentPhotos, setRecentPhotos] = useState<RecentScanPhoto[]>(() => readRecentPhotos());

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanApiResponse | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  // Reload recent photos when opening; reset transient views on close
  useEffect(() => {
    if (open) {
      setRecentPhotos(readRecentPhotos());
    } else {
      stopCameraStream();
      setShowFullAlbum(false);
      setPreviewUrl(null);
      setScanResult(null);
      setScanError(null);
      setIsScanning(false);
      setCameraError(false);
    }
  }, [open, stopCameraStream]);

  // Start / stop live camera preview when in camera + gallery view
  useEffect(() => {
    const shouldRunCamera = open && !previewUrl && !showFullAlbum;
    if (!shouldRunCamera) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) setCameraError(true);
        return;
      }

      stopCameraStream();
      setCameraError(false);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (!cancelled) {
          setCameraReady(true);
          setCameraError(false);
        }
      } catch {
        if (!cancelled) {
          setCameraReady(false);
          setCameraError(true);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [open, previewUrl, showFullAlbum, facingMode, stopCameraStream]);

  const productGalleryItems = useMemo(
    () =>
      products
        .filter((p) => Boolean(p.image && p.image.trim()))
        .map((p) => ({
          id: `prod-${p.id}`,
          imageUrl: p.image.trim(),
          label: getLocalizedProductName(p, language),
          product: p,
        })),
    [products, language]
  );

  const historyItems = useMemo(
    () => recentPhotos.filter((item) => item.isScanHistory),
    [recentPhotos]
  );

  const persistPhoto = useCallback(
    (thumbUrl: string, label?: string, isScanHistory = false) => {
      setRecentPhotos((prev) => {
        const deduped = prev.filter((p) => p.dataUrl !== thumbUrl);
        const next: RecentScanPhoto[] = [
          {
            id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            dataUrl: thumbUrl,
            label,
            isScanHistory,
            createdAt: Date.now(),
          },
          ...deduped,
        ].slice(0, MAX_RECENT_PHOTOS);
        saveRecentPhotos(next);
        return next;
      });
    },
    []
  );

  const runScanWithPayload = useCallback(
    async (payload: {
      base64: string;
      mimeType: string;
      previewUrl: string;
      thumbUrl: string;
      fallbackLabel?: string;
    }) => {
      setShowFullAlbum(false);
      setScanError(null);
      setScanResult(null);
      setPreviewUrl(payload.previewUrl);
      setIsScanning(true);

      // Save immediately to recent photos
      persistPhoto(payload.thumbUrl, payload.fallbackLabel, false);

      try {
        const response = await fetch('/api/gemini', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            action: 'scan-product',
            imageBase64: payload.base64,
            mimeType: payload.mimeType,
            products: products.map((p) => ({
              id: p.id,
              name: p.name,
              nameEn: p.nameEn,
              categoryLabel: p.categoryLabel,
              description: p.description,
              specs: p.specs,
              price: p.price,
            })),
          }),
        });

        const data = (await response.json()) as ScanApiResponse;
        if (!response.ok || data.error) {
          throw new Error(data.error || c.scanFailErr);
        }

        setScanResult(data);
        persistPhoto(payload.thumbUrl, data.detectedItem || payload.fallbackLabel, true);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : c.scanFailErr);
      } finally {
        setIsScanning(false);
      }
    },
    [products, c.scanFailErr, persistPhoto]
  );

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const prepared = await fileToResizedBase64(file, c.readImageErr, c.invalidImageErr);
      await runScanWithPayload(prepared);
    } catch (err) {
      setShowFullAlbum(false);
      setPreviewUrl(null);
      setScanError(err instanceof Error ? err.message : c.readImageErr);
    }
  };

  const handleSelectUrlToScan = async (url: string, label?: string) => {
    setShowFullAlbum(false);
    setScanError(null);
    setScanResult(null);
    setPreviewUrl(url);
    setIsScanning(true);

    try {
      const prepared = await imageUrlToResizedBase64(url, c.readImageErr, c.invalidImageErr);
      await runScanWithPayload({ ...prepared, fallbackLabel: label });
    } catch (err) {
      setIsScanning(false);
      setScanError(err instanceof Error ? err.message : c.scanFailErr);
    }
  };

  const handleShutterCapture = async () => {
    const video = videoRef.current;
    if (!cameraReady || !video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const maxDim = 900;
      let width = video.videoWidth;
      let height = video.videoHeight;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cameraInputRef.current?.click();
        return;
      }
      if (facingMode === 'user') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, width, height);
      const outUrl = canvas.toDataURL('image/jpeg', 0.85);
      const thumb = await resizeDataUrl(outUrl, 240, 0.68, c.invalidImageErr);
      await runScanWithPayload({
        base64: outUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        previewUrl: outUrl,
        thumbUrl: thumb.dataUrl,
      });
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const handleResetToCamera = () => {
    setPreviewUrl(null);
    setScanResult(null);
    setScanError(null);
    setIsScanning(false);
    setShowFullAlbum(false);
  };

  const handleClose = () => {
    stopCameraStream();
    setShowFullAlbum(false);
    setPreviewUrl(null);
    setScanResult(null);
    setScanError(null);
    setIsScanning(false);
    onClose();
  };

  if (!open) return null;

  const matchedProducts = (scanResult?.matches || [])
    .map((m) => {
      const product = products.find((p) => p.id === m.productId);
      return product ? { ...m, product } : null;
    })
    .filter(
      (item): item is ScanMatchResult & { product: Product } => item !== null
    );

  return (
    <div
      data-fullscreen-dialog="true"
      className="fixed inset-0 z-50 bg-[#070B12] text-white h-[100dvh] w-full flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={c.scanResultTitle}
    >
      {/* Hidden File Inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleFilePicked}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilePicked}
        className="hidden"
      />

      {/* VIEW 1: LIVE CAMERA + BOTTOM GALLERY GRID (Single Screen) */}
      {!previewUrl && !showFullAlbum && (
        <>
          {/* Top Camera Viewfinder */}
          <div className="relative flex-1 min-h-0 bg-black overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                cameraReady ? 'opacity-100' : 'opacity-0'
              } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />

            {/* Fallback ambient background when camera permission denied or no webcam */}
            {!cameraReady && (
              <div className="absolute inset-0 bg-gradient-to-b from-[#0D1B2A] via-[#09121E] to-[#070B12] flex flex-col items-center justify-center px-6 text-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-16 h-16 rounded-2xl bg-[#0284C7]/20 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] hover:bg-[#0284C7]/30 transition-colors cursor-pointer"
                >
                  <Camera className="w-8 h-8" />
                </button>
                <p className="text-xs sm:text-sm font-medium text-sky-100/90 max-w-xs leading-relaxed">
                  {cameraError ? c.cameraUnavailable : c.tapToSnapFallback}
                </p>
              </div>
            )}

            {/* Subtle top/bottom vignette for control legibility */}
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
              <div className="relative w-52 h-52 sm:w-64 sm:h-64 max-w-[66vw] max-h-[34dvh]">
                <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#38BDF8] rounded-tl-xl" />
                <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#38BDF8] rounded-tr-xl" />
                <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#38BDF8] rounded-bl-xl" />
                <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#38BDF8] rounded-br-xl" />
                {cameraReady && (
                  <span className="ms-scan-beam absolute inset-x-2 top-2 h-0.5 bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent rounded-full" />
                )}
              </div>
            </div>

            {/* Top Floating Bar */}
            <div className="absolute top-0 inset-x-0 px-4 pt-4 pb-2 flex items-center justify-between gap-3 z-10">
              <button
                type="button"
                onClick={handleClose}
                aria-label={c.backAria}
                className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFullAlbum(true)}
                  aria-label={c.albumAria}
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <Images className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  aria-label={c.flipCameraAria}
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 backdrop-blur-md flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bottom Camera Controls */}
            <div className="absolute bottom-0 inset-x-0 px-6 pb-4 pt-2 flex flex-col items-center gap-3 z-10">
              <p className="text-xs sm:text-[13px] font-semibold text-white/95 text-center drop-shadow max-w-xs">
                {c.helperHint}
              </p>

              <div className="w-full max-w-xs flex items-center justify-between">
                {/* Left: Quick OS Gallery Picker */}
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  aria-label={c.deviceGalleryBtn}
                  className="w-12 h-12 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                {/* Center: #0284C7 Glowing Shutter Button */}
                <button
                  type="button"
                  onClick={() => void handleShutterCapture()}
                  aria-label={c.shutterAria}
                  className="w-[70px] h-[70px] rounded-full p-1.5 bg-white/20 border-2 border-white/85 backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-[0_8px_28px_rgba(2,132,199,0.55)]"
                >
                  <span className="w-full h-full rounded-full bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] flex items-center justify-center text-white shadow-inner">
                    <Camera className="w-6 h-6" />
                  </span>
                </button>

                {/* Right: Flip Camera */}
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  aria-label={c.flipCameraAria}
                  className="w-12 h-12 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md flex items-center justify-center text-white transition-transform active:scale-95 cursor-pointer"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Gallery Grid Sheet (Always visible on the same screen!) */}
          <div className="h-[38dvh] min-h-[240px] max-h-[360px] bg-[#0E131D] rounded-t-3xl border-t border-white/12 flex flex-col shrink-0">
            {/* Sheet Tabs */}
            <div className="px-4 pt-2.5 pb-2 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => setSheetTab('recent')}
                  className={`relative pb-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    sheetTab === 'recent' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{c.tabRecent}</span>
                  {sheetTab === 'recent' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#38BDF8]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab('history')}
                  className={`relative pb-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    sheetTab === 'history' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{c.tabHistory}</span>
                  {sheetTab === 'history' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#38BDF8]" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowFullAlbum(true)}
                aria-label={c.albumAria}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>

            {/* Thumbnail Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 ms-checkout-scroll">
              {sheetTab === 'recent' ? (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                  {/* First Tile: Pick Any Photo From Device */}
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="aspect-square rounded-xl bg-white/8 hover:bg-white/15 border border-dashed border-[#38BDF8]/65 flex flex-col items-center justify-center gap-1 p-1 text-center text-[#7DD3FC] transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[9.5px] font-bold leading-tight line-clamp-2">
                      {c.pickFromDeviceTile}
                    </span>
                  </button>

                  {/* User's Recent Captured/Picked Photos */}
                  {recentPhotos.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectUrlToScan(item.dataUrl, item.label)}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label || 'Recent'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ))}

                  {/* Store Product Thumbnails so grid is always populated and 1-tap scannable */}
                  {productGalleryItems.slice(0, 16).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectUrlToScan(item.imageUrl, item.label)}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ))}
                </div>
              ) : historyItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400 px-4">
                  <History className="w-7 h-7 text-slate-500" />
                  <p className="text-xs font-medium">{c.emptyHistory}</p>
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                  {historyItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectUrlToScan(item.dataUrl, item.label)}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label || 'History'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {item.label && (
                        <span className="absolute inset-x-0 bottom-0 px-1 py-0.5 bg-black/70 text-[9px] font-semibold text-white truncate">
                          {item.label}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Prominent Bottom "อัลบั้ม" (Album) Button */}
            <div className="px-3 py-2.5 border-t border-white/10 bg-[#0B1018] shrink-0">
              <button
                type="button"
                onClick={() => setShowFullAlbum(true)}
                className="w-full py-2.5 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_6px_18px_-6px_rgba(2,132,199,0.65)] cursor-pointer"
              >
                <Images className="w-4 h-4 shrink-0" />
                <span>{c.albumBtn}</span>
                <ChevronUp className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* VIEW 2: FULL-SCREEN ALBUM */}
      {!previewUrl && showFullAlbum && (
        <div className="fixed inset-0 z-10 bg-[#0B1018] text-white flex flex-col h-[100dvh]">
          <div className="px-4 py-3.5 bg-[#0E1522] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowFullAlbum(false)}
                aria-label={c.backAria}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                {c.allPhotosTitle}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{c.deviceGalleryBtn}</span>
            </button>
          </div>

          <div className="px-4 py-2 bg-[#0284C7]/12 border-b border-[#38BDF8]/20 text-[11px] font-medium text-[#7DD3FC] shrink-0">
            {c.devicePhotosHint}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 ms-checkout-scroll">
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="aspect-square rounded-2xl bg-[#0284C7]/15 hover:bg-[#0284C7]/25 border-2 border-dashed border-[#38BDF8]/75 flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[#7DD3FC] transition-colors cursor-pointer"
              >
                <Plus className="w-6 h-6" />
                <span className="text-[11px] font-bold leading-tight">
                  {c.pickFromDeviceTile}
                </span>
              </button>

              {recentPhotos.map((item) => (
                <button
                  key={`album-recent-${item.id}`}
                  type="button"
                  onClick={() => void handleSelectUrlToScan(item.dataUrl, item.label)}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                >
                  <img
                    src={item.dataUrl}
                    alt={item.label || 'Photo'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  {item.label && (
                    <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[10px] font-semibold text-white truncate">
                      {item.label}
                    </span>
                  )}
                </button>
              ))}

              {productGalleryItems.map((item) => (
                <button
                  key={`album-${item.id}`}
                  type="button"
                  onClick={() => void handleSelectUrlToScan(item.imageUrl, item.label)}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-slate-800 border border-white/10 hover:border-[#38BDF8] transition-all cursor-pointer group"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: SCANNING & MATCHED RESULTS */}
      {previewUrl && (
        <div className="flex flex-col h-[100dvh] bg-[#F8FCFF] text-slate-900">
          {/* Header */}
          <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-sky-100 flex items-center justify-between gap-3 shrink-0 shadow-xs">
            <button
              type="button"
              onClick={handleResetToCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0F7FF] hover:bg-[#E0F2FE] border border-[#7DD3FC]/75 text-[#0284C7] text-xs font-bold cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>{c.scanNewBtn}</span>
            </button>

            <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0A2540] truncate">
              {c.scanResultTitle}
            </h2>

            <button
              type="button"
              onClick={handleClose}
              aria-label={c.closeAria}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              {/* Preview Card */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-white border border-sky-100 shadow-xs">
                <div className="relative w-28 h-28 rounded-xl overflow-hidden border border-sky-200 shrink-0 bg-slate-900">
                  <img
                    src={previewUrl}
                    alt={c.scanResultTitle}
                    className="w-full h-full object-cover"
                  />
                  {isScanning && (
                    <div className="absolute inset-0 bg-[#0284C7]/25 flex items-center justify-center">
                      <Loader2 className="w-7 h-7 animate-spin text-white drop-shadow" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
                  {isScanning ? (
                    <div className="flex items-center justify-center sm:justify-start gap-2 text-sm font-bold text-[#0284C7]">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>{c.analyzingText}</span>
                    </div>
                  ) : scanResult ? (
                    <>
                      <p className="text-xs font-bold text-[#0284C7]">
                        {c.scanResultTitle}
                      </p>
                      <p className="text-base font-extrabold text-[#0A2540]">
                        {scanResult.detectedItem}
                      </p>
                      {scanResult.keywords.length > 0 && (
                        <p className="text-xs text-slate-500">
                          {c.keywordsLabel}: {scanResult.keywords.join(' · ')}
                        </p>
                      )}
                    </>
                  ) : null}
                </div>
              </div>

              {scanError && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Matched Products */}
              {scanResult && !isScanning && (
                <div className="space-y-3">
                  <h3 className="text-sm font-extrabold text-[#0A2540] flex items-center gap-1.5">
                    <Search className="w-4 h-4 text-[#0284C7]" />
                    <span>
                      {c.similarTitle} ({matchedProducts.length})
                    </span>
                  </h3>

                  {matchedProducts.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-white border border-sky-100 text-center text-xs sm:text-sm text-slate-500 space-y-3">
                      <p>{c.noMatchText}</p>
                      <button
                        type="button"
                        onClick={handleResetToCamera}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>{c.scanNewBtn}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {matchedProducts.map(({ product, similarityScore, reasonLao }) => {
                        const isOutOfStock = product.stock <= 0;
                        const localizedName = getLocalizedProductName(product, language);
                        return (
                          <div
                            key={product.id}
                            className="p-3.5 rounded-2xl bg-white border border-sky-100 hover:border-[#0284C7]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors shadow-xs"
                          >
                            <div className="flex items-start gap-3.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  handleClose();
                                  onSelectProduct(product);
                                }}
                                className="w-20 h-20 rounded-xl bg-[#EEF2F6] overflow-hidden shrink-0 border border-sky-100 cursor-pointer"
                              >
                                <img
                                  src={product.image}
                                  alt={localizedName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>

                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-mono-tabular font-bold text-[#0284C7]">
                                    {c.similarityLabel} {similarityScore}%
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span className="text-slate-500 truncate">
                                    {getLocalizedCategoryLabel(
                                      product.category,
                                      language,
                                      product.categoryLabel
                                    )}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    handleClose();
                                    onSelectProduct(product);
                                  }}
                                  className="text-left block cursor-pointer"
                                >
                                  <h4 className="text-sm font-bold text-slate-900 hover:text-[#0284C7] line-clamp-1">
                                    {localizedName}
                                  </h4>
                                </button>

                                <p className="text-xs text-slate-600 line-clamp-2">
                                  {reasonLao}
                                </p>

                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-mono-tabular text-sm font-bold text-[#0284C7]">
                                    {formatPrice(product.price)}
                                  </p>
                                  <RedDiscountBadge discountPercent={product.discountPercent} />
                                </div>
                              </div>
                            </div>

                            <div className="flex sm:flex-col gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => {
                                  onAddToCart(
                                    product,
                                    product.variants[0],
                                    product.sizes?.[1] || product.sizes?.[0]
                                  );
                                }}
                                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0284C7] bg-[#F0F7FF] hover:bg-[#E0F2FE] border border-[#7DD3FC]/80 disabled:opacity-50 rounded-xl whitespace-nowrap cursor-pointer"
                              >
                                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                                <span>{c.addToCartBtn}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => {
                                  handleClose();
                                  onBuyNow(
                                    product,
                                    product.variants[0],
                                    product.sizes?.[1] || product.sizes?.[0]
                                  );
                                }}
                                className="ms-customer-cta flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 rounded-xl whitespace-nowrap cursor-pointer"
                              >
                                <CreditCardCheckIcon className="w-4 h-4 shrink-0" />
                                <span>{c.buyNowBtn}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
