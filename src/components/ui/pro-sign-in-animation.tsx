import React, { useEffect, useRef } from 'react';

interface OrbitalRingSpec {
  size: number;
  duration: number;
  delay: number;
  reverse?: boolean;
  tone: 'cyan' | 'indigo' | 'sky';
}

const ORBITAL_RINGS: OrbitalRingSpec[] = [
  { size: 320, duration: 28, delay: -4, tone: 'cyan' },
  { size: 440, duration: 38, delay: -11, reverse: true, tone: 'sky' },
  { size: 580, duration: 48, delay: -19, tone: 'indigo' },
  { size: 740, duration: 60, delay: -27, reverse: true, tone: 'cyan' },
  { size: 920, duration: 74, delay: -36, tone: 'sky' },
  { size: 1120, duration: 90, delay: -48, reverse: true, tone: 'indigo' },
];

export interface ProSignInBackdropProps {
  isDark: boolean;
  isHoveringPrimary?: boolean;
  children: React.ReactNode;
}

/**
 * 60fps GPU-composited orbital-ring, radar-wave & idle-sleeping pointer-parallax backdrop
 * for the Admin Portal Login screen.
 *
 * Key performance guarantees (eliminates mobile/desktop stutter & white compositor tile tearing):
 * - Zero giant animated SVG rasterization: uses pure CSS border circles rotating on GPU compositor.
 * - Zero root CSS-variable thrashing: parallax mutates only an isolated background transform layer
 *   and auto-sleeps rAF immediately once settled (0% idle CPU on desktop, 0% JS work on mobile touch).
 * - Isolated `contain: strict` fixed layer behind foreground content.
 */
export const ProSignInBackdrop: React.FC<ProSignInBackdropProps> = ({
  isDark,
  isHoveringPrimary = false,
  children,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof window === 'undefined') return;

    const reducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const finePointer = window.matchMedia?.(
      '(hover: hover) and (pointer: fine)'
    ).matches;
    if (reducedMotion || !finePointer) return;

    let frame = 0;
    let px = 0;
    let py = 0;
    let targetX = 0;
    let targetY = 0;

    const animate = () => {
      px += (targetX - px) * 0.08;
      py += (targetY - py) * 0.08;

      stage.style.transform = `translate3d(${(px * -12).toFixed(2)}px, ${(
        py * -9
      ).toFixed(2)}px, 0)`;

      if (Math.abs(targetX - px) > 0.002 || Math.abs(targetY - py) > 0.002) {
        frame = window.requestAnimationFrame(animate);
      } else {
        frame = 0;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      targetX = (event.clientX / window.innerWidth) * 2 - 1;
      targetY = (event.clientY / window.innerHeight) * 2 - 1;
      if (!frame) {
        frame = window.requestAnimationFrame(animate);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      className={`admin-pro-signin ${isDark ? 'is-dark' : 'is-light'} ${
        isHoveringPrimary ? 'is-hovering' : ''
      }`}
    >
      {/* Isolated GPU-only fixed backdrop (zero reflow, zero white-tile clipping) */}
      <div className="admin-pro-bg-layer" aria-hidden="true">
        <div className="admin-pro-glow" />

        <div ref={stageRef} className="admin-pro-rings-stage">
          <div className="admin-pro-wave" />
          <div className="admin-pro-wave admin-pro-wave-b" />

          {ORBITAL_RINGS.map((ring) => (
            <React.Fragment key={ring.size}>
              <div
                className="admin-pro-ring-track"
                style={{
                  width: `${ring.size}px`,
                  height: `${ring.size}px`,
                }}
              />
              <div
                className={`admin-pro-ring-arc admin-pro-tone-${ring.tone} ${
                  ring.reverse ? 'reverse' : ''
                }`}
                style={
                  {
                    width: `${ring.size}px`,
                    height: `${ring.size}px`,
                    '--duration': `${ring.duration}s`,
                    animationDelay: `${ring.delay}s`,
                  } as React.CSSProperties
                }
              />
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Foreground interactive content */}
      <div className="relative z-10 flex flex-col min-h-[100dvh] w-full">
        {children}
      </div>
    </div>
  );
};
