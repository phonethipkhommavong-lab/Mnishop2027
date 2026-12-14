import React, { useEffect, useRef } from 'react';

const RING_SIZES = [300, 372, 452, 542, 644, 758, 884, 1000];

export interface ProSignInBackdropProps {
  isDark: boolean;
  isHoveringPrimary?: boolean;
  children: React.ReactNode;
}

/**
 * Continuously animated orbital-ring, radar-wave & pointer-parallax backdrop
 * adapted from pro-sign-in-animation for the Admin Portal Login screen.
 * Supports both Light Mode & Dark Mode and respects prefers-reduced-motion.
 */
export const ProSignInBackdrop: React.FC<ProSignInBackdropProps> = ({
  isDark,
  isHoveringPrimary = false,
  children,
}) => {
  const portalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const portal = portalRef.current;
    if (!portal) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let frame = 0;
    let px = 0;
    let py = 0;
    let targetX = 0;
    let targetY = 0;

    const handlePointerMove = (event: PointerEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      targetX = (event.clientX / window.innerWidth) * 2 - 1;
      targetY = (event.clientY / window.innerHeight) * 2 - 1;
    };

    const animate = () => {
      px += (targetX - px) * 0.05;
      py += (targetY - py) * 0.05;

      portal.style.setProperty('--tx', `${(px * -14).toFixed(2)}px`);
      portal.style.setProperty('--ty', `${(py * -10).toFixed(2)}px`);

      frame = window.requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={portalRef}
      className={`admin-pro-signin ${isDark ? 'is-dark' : 'is-light'} ${
        isHoveringPrimary ? 'is-hovering' : ''
      }`}
    >
      {/* Ambient radial portal glow */}
      <div className="admin-pro-glow" aria-hidden="true" />

      {/* Continuously orbiting concentric rings & expanding pulse waves */}
      <svg
        className="admin-pro-rings"
        viewBox="0 0 2000 2000"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="admin-pro-arc-gradient"
            gradientUnits="userSpaceOnUse"
            x1="300"
            y1="300"
            x2="1700"
            y2="1700"
          >
            <stop stopColor="#02EEFF" />
            <stop offset="0.55" stopColor="#7FA0FF" />
            <stop offset="1" stopColor="#4B64BF" />
          </linearGradient>
        </defs>

        <circle className="admin-pro-wave" cx="1000" cy="1000" r="300" />
        <circle
          className="admin-pro-wave admin-pro-wave-b"
          cx="1000"
          cy="1000"
          r="300"
        />

        {RING_SIZES.map((radius, index) => {
          const length = 9 + (index % 3) * 5;
          return (
            <React.Fragment key={radius}>
              <circle
                className="admin-pro-base"
                cx="1000"
                cy="1000"
                r={radius}
              />
              <circle
                className={`admin-pro-arc ${index % 2 ? 'reverse' : ''}`}
                cx="1000"
                cy="1000"
                r={radius}
                pathLength={100}
                strokeDasharray={`${length} ${100 - length}`}
                style={
                  {
                    '--duration': `${34 + index * 11}s`,
                    animationDelay: `${-index * 6.8}s`,
                  } as React.CSSProperties
                }
              />
            </React.Fragment>
          );
        })}
      </svg>

      {/* Foreground interactive content */}
      <div className="relative z-10 flex flex-col min-h-[100dvh] w-full">
        {children}
      </div>
    </div>
  );
};
