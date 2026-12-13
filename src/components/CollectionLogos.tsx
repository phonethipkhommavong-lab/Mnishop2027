import React from 'react';

export const PromoCollectionLogo: React.FC<{ className?: string }> = ({
  className = 'w-11 h-11',
}) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="promoGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFF1F2" />
        <stop offset="1" stopColor="#FFE4E6" />
      </linearGradient>
      <linearGradient id="promoTag" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F43F5E" />
        <stop offset="1" stopColor="#E11D48" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#promoGrad)" stroke="#FECDD3" strokeWidth="1.5" />
    <path
      d="M14 17.5A3.5 3.5 0 0 1 17.5 14h6.8a3 3 0 0 1 2.1.9l9.7 9.7a2.8 2.8 0 0 1 0 4l-7.5 7.5a2.8 2.8 0 0 1-4 0l-9.7-9.7a3 3 0 0 1-.9-2.1v-6.8Z"
      fill="url(#promoTag)"
    />
    <circle cx="19.5" cy="19.5" r="2" fill="#FFFFFF" />
    <circle cx="25" cy="24.2" r="1.4" fill="#FFFFFF" />
    <circle cx="29.5" cy="28.7" r="1.4" fill="#FFFFFF" />
    <path
      d="m30 23.7-5.5 5.5"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M35.5 11.5 36.4 13.6 38.5 14.5 36.4 15.4 35.5 17.5 34.6 15.4 32.5 14.5 34.6 13.6 35.5 11.5Z"
      fill="#FB7185"
    />
  </svg>
);

export const BestSellerCollectionLogo: React.FC<{ className?: string }> = ({
  className = 'w-11 h-11',
}) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="bestGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FEF9C3" />
        <stop offset="1" stopColor="#FEF08A" />
      </linearGradient>
      <linearGradient id="crownGrad" x1="12" y1="14" x2="36" y2="34" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F59E0B" />
        <stop offset="1" stopColor="#D97706" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#bestGrad)" stroke="#FDE047" strokeWidth="1.5" />
    <path
      d="M12.5 18.5 18 24l6-9.5L30 24l5.5-5.5-2.2 13.5H14.7l-2.2-13.5Z"
      fill="url(#crownGrad)"
      stroke="#B45309"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="14.5" y="33.5" width="19" height="3" rx="1.5" fill="#D97706" />
    <circle cx="24" cy="12" r="1.8" fill="#F59E0B" />
    <circle cx="12" cy="16" r="1.4" fill="#F59E0B" />
    <circle cx="36" cy="16" r="1.4" fill="#F59E0B" />
  </svg>
);

export const TrendingCollectionLogo: React.FC<{ className?: string }> = ({
  className = 'w-11 h-11',
}) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="hotGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFEDD5" />
        <stop offset="1" stopColor="#E0F2FE" />
      </linearGradient>
      <linearGradient id="flameGrad" x1="16" y1="11" x2="32" y2="37" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F97316" />
        <stop offset="1" stopColor="#EA580C" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#hotGrad)" stroke="#FDBA74" strokeWidth="1.5" />
    <path
      d="M25.5 11.5c.8 4.4-1.5 6.8-3.2 8.7-1.5 1.7-2.3 3.3-2.3 5.3a4.5 4.5 0 0 0 9 0c0-2.7-1.6-4.7-3.5-6.9 3.9 1 7 4.7 7 9.4a8.5 8.5 0 1 1-17 0c0-5 3.6-8.4 6.1-11.1 1.6-1.7 3-3.3 3.9-5.4Z"
      fill="url(#flameGrad)"
    />
    <path
      d="M24.2 23.2c1.4 1.3 2.3 2.8 2.3 4.5a2.5 2.5 0 0 1-5 0c0-1.6 1.1-3.1 2.7-4.5Z"
      fill="#FEF3C7"
    />
  </svg>
);

export const NewArrivalCollectionLogo: React.FC<{ className?: string }> = ({
  className = 'w-11 h-11',
}) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="newGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#CCFBF1" />
        <stop offset="1" stopColor="#D1FAE5" />
      </linearGradient>
      <linearGradient id="boxGrad" x1="14" y1="14" x2="34" y2="36" gradientUnits="userSpaceOnUse">
        <stop stopColor="#0D9488" />
        <stop offset="1" stopColor="#059669" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="22" fill="url(#newGrad)" stroke="#99F6E4" strokeWidth="1.5" />
    <path
      d="m24 12 10 5.3v13.4L24 36l-10-5.3V17.3L24 12Z"
      fill="url(#boxGrad)"
    />
    <path
      d="M14 17.3 24 22.6l10-5.3M24 22.6V36"
      stroke="#FFFFFF"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="m19.2 14.5 9.8 5.3"
      stroke="#A7F3D0"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M36 10.5 37 12.6 39 13.5 37 14.4 36 16.5 35 14.4 33 13.5 35 12.6 36 10.5Z"
      fill="#10B981"
    />
  </svg>
);
