import React, { useEffect, useRef } from 'react';

export default function ParticleField3D({ colors }) {
  const canvasRef = useRef(null);
  const colorsRef = useRef(colors);
  colorsRef.current = colors;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0, active: false };
    const COUNT = prefersReduced ? 45 : 110;
    const FOCAL = 480;

    const particles = Array.from({ length: COUNT }, (_, i) => ({
      x: (Math.random() - 0.5) * width * 1.6,
      y: (Math.random() - 0.5) * height * 1.6,
      z: Math.random() * 900 + 80,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      vz: -(Math.random() * 0.45 + 0.15),
      size: Math.random() * 2.2 + 0.9,
      colorIdx: i % 3,
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    const onMove = (e) => {
      mouse.tx = (e.clientX / width - 0.5) * 2;
      mouse.ty = (e.clientY / height - 0.5) * 2;
      mouse.active = true;
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;

      const palette = colorsRef.current;
      const cx = width * 0.5;
      const cy = height * 0.5;

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          p.z += p.vz;

          if (p.z < 40) {
            p.z = 960;
            p.x = (Math.random() - 0.5) * width * 1.6;
            p.y = (Math.random() - 0.5) * height * 1.6;
          }
        }

        // 3D perspective projection with mouse parallax + subtle repulsion
        const camX = mouse.x * 90;
        const camY = mouse.y * 65;
        const scale = FOCAL / (FOCAL + p.z);
        let sx = cx + (p.x - camX) * scale;
        let sy = cy + (p.y - camY) * scale;

        if (mouse.active && !prefersReduced) {
          const mx = cx + mouse.tx * cx;
          const my = cy + mouse.ty * cy;
          const dx = sx - mx;
          const dy = sy - my;
          const dist = Math.hypot(dx, dy);
          if (dist < 150 && dist > 1) {
            const force = ((150 - dist) / 150) * 18 * scale;
            sx += (dx / dist) * force;
            sy += (dy / dist) * force;
          }
        }

        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

        const r = Math.max(0.7, p.size * scale * 1.6);
        const alpha = Math.min(0.65, Math.max(0.08, (1 - p.z / 980) * 0.6));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = palette[p.colorIdx % palette.length];
        ctx.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
