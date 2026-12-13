import React from 'react';

export const BackReturnLogo: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient
        id="backReturnGrad"
        x1="2"
        y1="2"
        x2="26"
        y2="26"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#E0F2FE" />
        <stop offset="1" stopColor="#BAE6FD" />
      </linearGradient>
    </defs>
    <rect
      x="1.5"
      y="1.5"
      width="25"
      height="25"
      rx="8"
      fill="url(#backReturnGrad)"
      stroke="#7DD3FC"
      strokeWidth="1.5"
    />
    <path
      d="M11.5 9.5 7 14l4.5 4.5"
      stroke="#0369A1"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 14h9.2a4.3 4.3 0 0 1 0 8.6h-2.2"
      stroke="#0284C7"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

interface BackReturnButtonProps {
  onClick: () => void;
  label: string;
  compact?: boolean;
  className?: string;
}

export const BackReturnButton: React.FC<BackReturnButtonProps> = ({
  onClick,
  label,
  compact = false,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={`inline-flex items-center gap-1.5 rounded-xl bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-sky-200 text-[#0369A1] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600 ${
      compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs sm:text-sm'
    } ${className}`}
  >
    <BackReturnLogo className={compact ? 'w-5 h-5 shrink-0' : 'w-5 h-5 shrink-0'} />
    <span>{label}</span>
  </button>
);
