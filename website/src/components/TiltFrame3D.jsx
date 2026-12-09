import React, { useRef, useState } from 'react';

export default function TiltFrame3D({ children, className = '', borderColor, style = {} }) {
  const ref = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });

  const handleMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 12;
    const rx = (0.5 - py) * 10;
    setTilt({ rx, ry, hovering: true });
  };

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0, hovering: false });
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative transition-transform duration-200 ease-out will-change-transform ${className}`}
      style={{
        transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale3d(${
          tilt.hovering ? 1.018 : 1
        }, ${tilt.hovering ? 1.018 : 1}, 1)`,
        borderColor,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
