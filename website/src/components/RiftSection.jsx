import React, { useEffect, useRef, useState } from 'react';
import TiltFrame3D from './TiltFrame3D';

/**
 * Scroll-driven Rift Transition with Small-Pixel Disintegration.
 * As the user scrolls through the section, small 7px pixels along the incoming/outgoing
 * rift wave fracture, scatter with velocity & rotation, and dissolve to reveal the content.
 */
export default function RiftSection({
  section,
  theme,
  themeId,
  isFirst = false,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [progress, setProgress] = useState(0); // 0 -> entering, 0.5 -> settled, 1 -> exiting

  const accentColor = section.accentType === 'secondary' ? theme.secondary : theme.accent;

  // Compute scroll progress through this section [0, 1]
  useEffect(() => {
    let raf = 0;
    const update = () => {
      const el = containerRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight;
        // 0 when top hits bottom of viewport, 1 when bottom leaves top
        const raw = (vh - rect.top) / (rect.height + vh);
        const clamped = Math.max(0, Math.min(1, raw));
        setProgress(clamped);
      }
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Draw small-pixel disintegration rift along top & bottom edges based on scroll progress
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = canvas.offsetWidth || 1280);
    const h = (canvas.height = canvas.offsetHeight || 220);
    ctx.clearRect(0, 0, w, h);

    // Reveal intensity: strongest when entering (progress < 0.38)
    const enterT = Math.max(0, Math.min(1, (0.36 - progress) / 0.28));
    if (enterT <= 0.01) return;

    const pxSize = 7; // Small pixels as requested
    const cols = Math.ceil(w / pxSize);
    const rows = Math.ceil(h / pxSize);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Deterministic pseudo-random per pixel cell
        const seed = Math.sin(r * 19.37 + c * 43.17) * 43758.5453;
        const rnd = seed - Math.floor(seed);
        const waveThreshold = (r / rows) * 0.72 + rnd * 0.28;

        if (enterT > waveThreshold * 0.45) {
          const scatter = Math.max(0, enterT - waveThreshold * 0.35);
          const dx = (rnd - 0.5) * 42 * scatter;
          const dy = -scatter * (36 + rnd * 64);
          const s = Math.max(1.5, pxSize * (1 - scatter * 0.65));
          const alpha = Math.max(0, (1 - scatter * 1.15) * 0.92);
          if (alpha <= 0.02) continue;

          ctx.globalAlpha = alpha;
          ctx.fillStyle = rnd > 0.85 ? theme.riftAccent : rnd > 0.72 ? theme.secondary : theme.riftBase;
          ctx.fillRect(c * pxSize + dx, r * pxSize + dy, s, s);
        }
      }
    }
    ctx.globalAlpha = 1;
  }, [progress, theme]);

  // Subtle depth reveal transform as section enters viewport
  const revealT = Math.min(1, Math.max(0, (progress - 0.1) / 0.26));
  const contentScale = 0.95 + revealT * 0.05;
  const contentY = (1 - revealT) * 28;
  const contentOpacity = Math.min(1, revealT * 1.15);

  return (
    <section
      id={section.id}
      ref={containerRef}
      className="relative z-10 flex min-h-screen items-center border-t py-24"
      style={{ borderColor: theme.border }}
    >
      {/* Small-pixel disintegration rift overlay at top seam */}
      {!isFirst && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-20 h-52 w-full"
        />
      )}

      <div
        className="mx-auto grid w-full max-w-[1340px] grid-cols-1 items-center gap-12 px-6 transition-opacity duration-150 lg:grid-cols-12 lg:px-12"
        style={{
          transform: `translate3d(0, ${contentY}px, 0) scale(${contentScale})`,
          opacity: contentOpacity,
        }}
      >
        {/* Left: 2-Column Split Copy */}
        <div className="lg:col-span-4">
          <p
            className="font-mono-tabular mb-3 text-xs tracking-wide"
            style={{ color: accentColor }}
          >
            {section.eyebrow}
          </p>
          <h2
            className="mb-4 text-3xl font-medium tracking-tight sm:text-4xl"
            style={{ color: theme.ink, lineHeight: 1.12 }}
          >
            {section.title}
          </h2>
          <p className="text-sm leading-relaxed sm:text-base" style={{ color: theme.muted }}>
            {section.description}
          </p>
        </div>

        {/* Right: Real App.jsx Screenshot with 3D Mouse Tilt */}
        <div className="lg:col-span-8">
          <TiltFrame3D
            className="overflow-hidden border"
            borderColor={themeId === 'cyberpunk' ? 'rgba(252, 238, 10, 0.35)' : theme.border}
            glowColor={accentColor}
          >
            <div
              className={themeId === 'cyberpunk' ? 'rounded-none' : 'rounded-xl'}
              style={{
                backgroundColor: theme.surface,
                overflow: 'hidden',
              }}
            >
              <img
                src={`/screenshots/${themeId}-${section.screenshotKey}.png`}
                alt={section.caption}
                loading="lazy"
                className="block h-auto w-full select-none object-cover"
              />
            </div>
          </TiltFrame3D>
          <p
            className="font-mono-tabular mt-3 text-center text-xs"
            style={{ color: theme.muted }}
          >
            {section.caption}
          </p>
        </div>
      </div>
    </section>
  );
}
