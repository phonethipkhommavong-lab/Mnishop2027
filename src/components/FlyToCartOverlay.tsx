import React, { useEffect, useState } from 'react';

export interface FlyingCartItem {
  id: string;
  image: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface FlyToCartOverlayProps {
  items: FlyingCartItem[];
}

const FlyingParticle: React.FC<{ item: FlyingCartItem }> = ({ item }) => {
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    const raf1 = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setLaunched(true);
      });
    });
    return () => window.cancelAnimationFrame(raf1);
  }, []);

  const dx = item.endX - item.startX;
  const dy = item.endY - item.startY;

  return (
    <div
      style={{
        left: `${item.startX - 28}px`,
        top: `${item.startY - 28}px`,
        transform: launched
          ? `translate3d(${dx}px, ${dy}px, 0) scale(0.32)`
          : 'translate3d(0, 0, 0) scale(1)',
        opacity: launched ? 0.25 : 1,
        transition:
          'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 560ms ease-in',
      }}
      className="fixed z-[80] pointer-events-none w-14 h-14 rounded-2xl bg-white border-2 border-sky-500 shadow-xl p-1 flex items-center justify-center"
    >
      <img
        src={item.image}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain rounded-xl"
      />
      <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
        +1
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
