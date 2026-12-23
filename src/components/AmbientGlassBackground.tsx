import React from 'react';

interface AmbientGlassBackgroundProps {
  variant?: 'default' | 'customer' | 'admin';
}

const ADMIN_SPARKLE_STARS: Array<{
  className: string;
  size: number;
  delay: string;
  duration: string;
}> = [
  { className: 'top-[9%] left-[12%]', size: 14, delay: '0s', duration: '3.6s' },
  { className: 'top-[16%] right-[14%]', size: 12, delay: '0.9s', duration: '4.1s' },
  { className: 'top-[42%] right-[6%]', size: 16, delay: '1.7s', duration: '4.5s' },
  { className: 'bottom-[22%] left-[8%]', size: 11, delay: '0.5s', duration: '3.4s' },
  { className: 'bottom-[12%] right-[22%]', size: 15, delay: '2.1s', duration: '4.8s' },
  { className: 'top-[62%] left-[20%]', size: 10, delay: '1.3s', duration: '3.2s' },
];

/**
 * Site-wide fluid 3D Glassmorphism atmospheric backdrop.
 * Blends icy white, luminous cyan, and subtle edge washes with
 * faint flowing curved ribbons and organic ambient glows.
 * Customer portal uses variant="customer" for the unified #0284C7 sky-blue theme.
 * Admin portal uses variant="admin" for the unified Stitch Aqua-Cyan theme.
 */
export const AmbientGlassBackground: React.FC<AmbientGlassBackgroundProps> = ({
  variant = 'default',
}) => {
  const isCustomer = variant === 'customer';
  const isAdmin = variant === 'admin';
  const washTopRight = isAdmin
    ? 'radial-gradient(circle, rgba(117, 213, 227, 0.34) 0%, rgba(158, 231, 237, 0.14) 46%, rgba(158, 231, 237, 0) 74%)'
    : isCustomer
    ? 'radial-gradient(circle, rgba(2, 132, 199, 0.14) 0%, rgba(14, 165, 233, 0.09) 44%, rgba(14, 165, 233, 0) 72%)'
    : 'radial-gradient(circle, rgba(29, 78, 216, 0.16) 0%, rgba(14, 165, 233, 0.11) 42%, rgba(14, 165, 233, 0) 72%)';
  const washLeft = isAdmin
    ? 'radial-gradient(circle, rgba(158, 231, 237, 0.42) 0%, rgba(117, 213, 227, 0.16) 46%, rgba(158, 231, 237, 0) 74%)'
    : isCustomer
    ? 'radial-gradient(circle, rgba(56, 189, 248, 0.16) 0%, rgba(125, 211, 252, 0.14) 44%, rgba(125, 211, 252, 0) 72%)'
    : 'radial-gradient(circle, rgba(56, 189, 248, 0.18) 0%, rgba(186, 230, 253, 0.18) 44%, rgba(186, 230, 253, 0) 72%)';
  const washBottomRight = isAdmin
    ? 'radial-gradient(circle, rgba(46, 179, 201, 0.20) 0%, rgba(117, 213, 227, 0.10) 46%, rgba(46, 179, 201, 0) 74%)'
    : isCustomer
    ? 'radial-gradient(circle, rgba(2, 132, 199, 0.13) 0%, rgba(56, 189, 248, 0.08) 44%, rgba(2, 132, 199, 0) 72%)'
    : 'radial-gradient(circle, rgba(12, 74, 110, 0.15) 0%, rgba(2, 132, 199, 0.1) 42%, rgba(2, 132, 199, 0) 72%)';

  return (
    <div
      aria-hidden="true"
      data-ambient-bg="true"
      data-ambient-variant={variant}
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${
        isAdmin
          ? ''
          : isCustomer
          ? 'bg-gradient-to-br from-[#F0F7FF] via-[#F8FCFF] to-[#E0F2FE]'
          : 'bg-gradient-to-br from-[#F4FAFF] via-[#E5F2FF] to-[#CFE4FF]'
      }`}
      style={{
        contain: 'strict',
        transform: 'translate3d(0, 0, 0)',
        backfaceVisibility: 'hidden',
        ...(isAdmin
          ? {
              background:
                'radial-gradient(58% 62% at 18% 36%, rgba(117, 213, 227, 0.34) 0%, rgba(117, 213, 227, 0.08) 54%, rgba(245, 250, 251, 0) 100%), radial-gradient(46% 52% at 82% 72%, rgba(117, 213, 227, 0.24) 0%, rgba(117, 213, 227, 0) 100%), linear-gradient(180deg, #EAF8FA 0%, #F5FAFB 100%)',
            }
          : {}),
      }}
    >
      {/* Pure radial-gradient atmospheric corner washes (zero GPU blur passes, locked 60fps on all devices) */}
      <div
        className={`${
          isAdmin ? 'admin-gate-ambient-a block' : 'hidden md:block'
        } absolute -top-28 -right-28 w-[38rem] h-[38rem] rounded-full`}
        style={{ background: washTopRight }}
      />
      <div
        className={`${
          isAdmin ? 'admin-gate-ambient-b block' : 'hidden md:block'
        } absolute top-[26%] -left-32 w-[34rem] h-[34rem] rounded-full`}
        style={{ background: washLeft }}
      />
      <div
        className="hidden md:block absolute -bottom-32 right-[10%] w-[40rem] h-[40rem] rounded-full"
        style={{ background: washBottomRight }}
      />
      <div
        className="hidden md:block absolute bottom-[16%] left-[36%] w-[28rem] h-[28rem] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 255, 255, 0.56) 0%, rgba(255, 255, 255, 0) 70%)',
        }}
      />

      {/* Faint flowing curved ribbons for dimensional depth */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-75"
      >
        <defs>
          <linearGradient id="ambientCurveA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop
              offset="50%"
              stopColor={isAdmin ? '#9EE7ED' : '#7DD3FC'}
              stopOpacity={isAdmin ? '0.42' : '0.34'}
            />
            <stop
              offset="100%"
              stopColor={isAdmin ? '#0E8AA6' : isCustomer ? '#0284C7' : '#1D4ED8'}
              stopOpacity={isAdmin ? '0.20' : '0.16'}
            />
          </linearGradient>
          <linearGradient id="ambientCurveB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop
              offset="0%"
              stopColor={isAdmin ? '#2EB3C9' : '#38BDF8'}
              stopOpacity={isAdmin ? '0.30' : '0.28'}
            />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop
              offset="100%"
              stopColor={isAdmin ? '#0E8AA6' : isCustomer ? '#0EA5E9' : '#0C4A6E'}
              stopOpacity={isAdmin ? '0.18' : '0.14'}
            />
          </linearGradient>
        </defs>

        <path
          d="M-60 170 C 260 60, 560 290, 920 155 C 1170 60, 1340 120, 1500 60"
          fill="none"
          stroke="url(#ambientCurveA)"
          strokeWidth="2"
        />
        <path
          d="M-60 198 C 280 95, 575 315, 935 182 C 1185 90, 1345 148, 1500 92"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.6"
          strokeWidth="1.2"
        />
        <path
          d="M-80 540 C 240 430, 580 650, 960 510 C 1210 420, 1370 505, 1520 450"
          fill="none"
          stroke="url(#ambientCurveB)"
          strokeWidth="1.8"
        />
        <path
          d="M-60 760 C 310 660, 680 860, 1080 710 C 1280 635, 1410 700, 1510 660"
          fill="none"
          stroke="url(#ambientCurveA)"
          strokeWidth="2"
        />
        <path
          d="M960 -40 C 1030 160, 1210 260, 1480 300"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
      </svg>

      {/* Lightweight GPU-only peripheral 4-point crystal sparkles (Admin Portal only) */}
      {isAdmin &&
        ADMIN_SPARKLE_STARS.map((star, idx) => (
          <span
            key={idx}
            className={`admin-sparkle-star absolute ${star.className}`}
            style={{
              width: `${star.size}px`,
              height: `${star.size}px`,
              animationDelay: star.delay,
              animationDuration: star.duration,
            }}
          />
        ))}
    </div>
  );
};
