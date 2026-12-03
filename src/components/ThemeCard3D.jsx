import React, { useRef, useState } from 'react';

const ThemeCard3D = ({
  isActive,
  className = '',
  style = {},
  glowRgb = 'var(--accent-rgb)',
  onMouseEnter,
  onMouseLeave,
  children,
}) => {
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 10,
      ry: (x - 0.5) * 10,
      gx: x * 100,
      gy: y * 100,
      hovering: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
    if (onMouseLeave) onMouseLeave();
  };

  return (
    <div
      ref={cardRef}
      onMouseEnter={onMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative rounded-2xl border bg-[rgba(var(--surface-rgb),0.95)] flex flex-col overflow-hidden transition-[border-color,box-shadow,border-radius,background-color] ${
        isActive
          ? 'border-[var(--accent)] shadow-[0_0_24px_rgba(var(--accent-rgb),0.22)]'
          : 'border-white/15 hover:border-[rgba(var(--accent-rgb),0.6)]'
      } ${className}`}
      style={{
        transform: tilt.hovering
          ? `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(6px)`
          : 'none',
        transition: tilt.hovering
          ? 'transform 80ms ease-out, border-color 180ms ease, box-shadow 180ms ease, border-radius 180ms ease, background-color 180ms ease'
          : 'transform 300ms cubic-bezier(0.22,1,0.36,1), border-color 180ms ease, box-shadow 180ms ease, border-radius 180ms ease, background-color 180ms ease',
        outline: '1px solid transparent',
        backfaceVisibility: 'hidden',
        WebkitFontSmoothing: 'antialiased',
        willChange: tilt.hovering ? 'transform' : 'auto',
        ...style,
      }}
    >
      <div
        className={`pointer-events-none absolute inset-0 rounded-[inherit] z-20 transition-opacity duration-300 ease-out ${
          tilt.hovering ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: `radial-gradient(360px circle at ${tilt.gx}% ${tilt.gy}%, rgba(${glowRgb}, 0.16) 0%, rgba(${glowRgb}, 0.08) 32%, rgba(${glowRgb}, 0.02) 64%, transparent 100%)`,
          mixBlendMode: 'screen',
        }}
      />
      {children}
    </div>
  );
};

export default ThemeCard3D;
