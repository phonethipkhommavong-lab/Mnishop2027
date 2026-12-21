import React, { useEffect, useRef } from 'react';

export interface FlyingCartItem {
  id: string;
  image: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  quantity?: number;
}

interface FlyToCartOverlayProps {
  items: FlyingCartItem[];
}

const FLY_DURATION_MS = 720;

const FlyingParticle: React.FC<{ item: FlyingCartItem }> = ({ item }) => {
  const elRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      el.style.opacity = '0';
      return;
    }

    const sx = item.startX;
    const sy = item.startY;
    const tx = item.endX;
    const ty = item.endY;
    const cx = (sx + tx) / 2 - 60;
    const cy = Math.min(sy, ty) - 110;
    const start = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / FLY_DURATION_MS);
      const ease = 1 - Math.pow(1 - t, 3);

      const x =
        (1 - ease) * (1 - ease) * sx +
        2 * (1 - ease) * ease * cx +
        ease * ease * tx;
      const y =
        (1 - ease) * (1 - ease) * sy +
        2 * (1 - ease) * ease * cy +
        ease * ease * ty;

      const dx = x - sx;
      const dy = y - sy;
      const scale = t < 0.18 ? 1 + t * 1.2 : 1.2 - ease * 0.9;
      const rotY = ease * 360;
      const rotZ = ease * 25;

      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) perspective(400px) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg) scale3d(${scale.toFixed(3)}, ${scale.toFixed(3)}, 1)`;
      el.style.opacity =
        t > 0.88 ? String(Math.max(0, (1 - t) / 0.12)) : '1';

      if (t < 1) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [item.startX, item.startY, item.endX, item.endY]);

  return (
    <div
      ref={elRef}
      style={{
        left: `${item.startX - 32}px`,
        top: `${item.startY - 32}px`,
        transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
        opacity: 1,
        willChange: 'transform, opacity',
        backfaceVisibility: 'hidden',
        contain: 'layout style',
      }}
      className="fixed z-[80] pointer-events-none w-16 h-16 rounded-2xl bg-white border-2 border-[#0284C7] shadow-[0_14px_30px_rgba(2,132,199,0.35)] p-1 flex items-center justify-center"
    >
      {item.image?.trim() ? (
        <img
          src={item.image.trim()}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain rounded-xl"
        />
      ) : null}
      <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-gradient-to-br from-rose-500 to-orange-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
        +{item.quantity || 1}
      </span>
    </div>
  );
};

export const FlyToCartOverlay: React.FC<FlyToCartOverlayProps> = ({ items }) => {
  if (items.length === 0) return null;

  return (
    <div aria-hidden="true" className="fixed inset-0 z-[80] pointer-events-none overflow-hidden">
      {items.map((item) => (
        <FlyingParticle key={item.id} item={item} />
      ))}
    </div>
  );
};
