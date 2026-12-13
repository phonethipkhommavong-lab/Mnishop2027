import React, { useState } from 'react';
import { Package } from 'lucide-react';
import { AppLanguage, ColorKey, ProductSize, ProductVariant } from '../types/shop';
import { TRANSLATIONS, getLocalizedColorLabel } from '../i18n/translations';

interface ProductVisualPreviewProps {
  image: string;
  alt: string;
  variant: ProductVariant;
  selectedSize?: ProductSize;
  isBuyOneGetOne?: boolean;
  language: AppLanguage;
  className?: string;
}

function resolveColorFilter(variant: ProductVariant): string {
  const key: ColorKey | undefined =
    variant.colorKey ||
    (variant.id === 'matte-black'
      ? 'black'
      : variant.id === 'crimson-red'
      ? 'red'
      : variant.id === 'pearl-white'
      ? 'white'
      : variant.id === 'mint-green'
      ? 'mint'
      : variant.id === 'sky-blue'
      ? 'sky'
      : undefined);

  switch (key) {
    case 'black':
      return 'url(#ms-recolor-black)';
    case 'red':
      return 'url(#ms-recolor-red)';
    case 'white':
      return 'url(#ms-recolor-white)';
    case 'mint':
      return 'url(#ms-recolor-mint)';
    default:
      return variant.imageFilter || 'none';
  }
}

export const ProductVisualPreview: React.FC<ProductVisualPreviewProps> = ({
  image,
  alt,
  variant,
  selectedSize,
  isBuyOneGetOne = false,
  language,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const t = TRANSLATIONS[language];

  const activeSrc = (
    (typeof variant.image === 'string' && variant.image.trim()) ||
    (typeof image === 'string' && image.trim()) ||
    ''
  );
  const svgColorFilter = resolveColorFilter(variant);
  const localizedColor = getLocalizedColorLabel(variant, language);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const ratio = naturalWidth / naturalHeight;
    // Square and standard product photos (between ~2:3 and ~3:2) fill the frame edge-to-edge;
    // only extreme panoramic/ultra-tall images use contain so important details are never clipped.
    setFitMode(ratio >= 0.68 && ratio <= 1.5 ? 'cover' : 'contain');
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-slate-50/70 border border-sky-100 flex items-center justify-center ${className}`}
    >
      {!imgError && activeSrc ? (
        <div className="w-full h-full flex items-center justify-center">
          {isBuyOneGetOne ? (
            <div className="relative w-full h-full flex items-center justify-center p-2">
              <img
                src={activeSrc}
                alt={`${alt} - ${localizedColor} (1)`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-[64%] h-[88%] object-cover rounded-xl -translate-x-[13%] -rotate-3 transition-all duration-300 shadow-sm"
                style={{ filter: svgColorFilter }}
              />
              <img
                src={activeSrc}
                alt={`${alt} - ${localizedColor} (2)`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-[64%] h-[88%] object-cover rounded-xl translate-x-[13%] translate-y-[3%] rotate-3 transition-all duration-300 shadow-md"
                style={{ filter: svgColorFilter }}
              />
            </div>
          ) : (
            <img
              src={activeSrc}
              alt={`${alt} - ${localizedColor}`}
              referrerPolicy="no-referrer"
              onLoad={handleImageLoad}
              onError={() => setImgError(true)}
              className={`w-full h-full transition-all duration-300 ${
                fitMode === 'cover' ? 'object-cover object-center' : 'object-contain'
              }`}
              style={{ filter: svgColorFilter }}
            />
          )}
        </div>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-slate-400">
          <Package className="w-10 h-10 mb-2" />
          <span className="text-xs font-medium">{alt}</span>
        </div>
      )}

      {/* Active Color & Size Visual Indicator */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-slate-200 shadow-xs text-[11px] font-semibold text-slate-800">
          <span
            className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
            style={{ backgroundColor: variant.colorHex }}
          />
          <span>{localizedColor}</span>
        </div>

        {selectedSize && (
          <div className="px-2.5 py-1 rounded-lg bg-sky-950/90 backdrop-blur-xs text-white text-[11px] font-mono-tabular font-semibold shadow-xs">
            {t.sizeVisualLabel}: {selectedSize.label}
          </div>
        )}
      </div>
    </div>
  );
};
