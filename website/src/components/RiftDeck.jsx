import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, Download } from 'lucide-react';
import TiltFrame3D from './TiltFrame3D';
import { HOME_MODES } from '../data/sections';

/**
 * Full-Viewport Scroll-Driven Rift Deck (like masonobegi.com/demos/rift-transition)
 * with small-pixel disintegration tearing apart the outgoing page to reveal the next page underneath.
 */
export default function RiftDeck({
  pages,
  theme,
  themeId,
  activeAccent,
  deckRef,
  onSectionChange,
  onNavigate,
}) {
  const canvasRef = useRef(null);
  // Total stops = 1 (Hero) + pages.length (7 App Pages) + 1 (Download) = 9 stops
  const totalStops = 1 + pages.length + 1;
  const [scrollPos, setScrollPos] = useState(0); // continuous [0, totalStops - 1]
  const [homeModeIdx, setHomeModeIdx] = useState(1); // 0=Quiet, 1=Balanced, 2=Performance

  // Auto-cycle Home slideshow modes every 2.8s
  useEffect(() => {
    const id = setInterval(() => {
      setHomeModeIdx((m) => (m + 1) % HOME_MODES.length);
    }, 2800);
    return () => clearInterval(id);
  }, []);

  // Measure continuous scroll progress through the sticky deck
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      const el = deckRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = el.offsetHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const raw = Math.max(0, Math.min(1, -rect.top / scrollable));
      const pos = raw * (totalStops - 1);
      setScrollPos(pos);

      const idx = Math.round(pos);
      if (idx === 0) onSectionChange('home');
      else if (idx === totalStops - 1) onSectionChange('download');
      else onSectionChange('features');
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [deckRef, totalStops, onSectionChange]);

  const activeIdx = Math.min(totalStops - 1, Math.floor(scrollPos));
  const nextIdx = Math.min(totalStops - 1, activeIdx + 1);
  const t = scrollPos - activeIdx; // [0, 1] transition progress between activeIdx and nextIdx

  // Full-viewport small-pixel disintegration tear canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    ctx.clearRect(0, 0, w, h);

    if (t <= 0.02 || t >= 0.98 || activeIdx === nextIdx) return;

    const pxSize = 8; // Small pixels tearing across the entire viewport
    const cols = Math.ceil(w / pxSize);
    const rows = Math.ceil(h / pxSize);
    const cy = h * 0.5;

    for (let r = 0; r < rows; r++) {
      const py = r * pxSize;
      // Distance from horizontal center seam [0..1]
      const distNorm = Math.abs(py - cy) / cy;
      // Pixels tear from the center rift seam outward as t increases
      const tearStart = distNorm * 0.55;
      if (t < tearStart) continue;

      const localT = Math.min(1, (t - tearStart) / 0.45);
      // Only draw the active tearing band so performance stays locked at 60/120fps
      if (localT >= 0.98) continue;

      for (let c = 0; c < cols; c++) {
        const seed = Math.sin(r * 17.13 + c * 41.79) * 43758.5453;
        const rnd = seed - Math.floor(seed);
        if (rnd < 0.25 && localT > 0.35) continue;

        const dir = py < cy ? -1 : 1;
        const scatter = localT * localT;
        const dx = (rnd - 0.5) * 68 * scatter;
        const dy = dir * scatter * (55 + rnd * 120);
        const s = Math.max(1.5, pxSize * (1 - localT * 0.72));
        const alpha = Math.max(0, (1 - localT) * 0.95);

        ctx.globalAlpha = alpha;
        ctx.fillStyle =
          rnd > 0.88 ? activeAccent : rnd > 0.76 ? theme.secondary : theme.riftBase;
        ctx.fillRect(c * pxSize + dx, py + dy, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }, [t, activeIdx, nextIdx, activeAccent, theme.secondary, theme.riftBase]);

  const isCyber = themeId === 'cyberpunk';

  const renderSlide = (idx) => {
    // Stop 0: Hero Intro
    if (idx === 0) {
      return (
        <div className="mx-auto flex h-full w-full max-w-[1460px] flex-col items-center justify-center px-6 text-center lg:px-14">
          <p
            className="font-mono-tabular mb-4 text-xs tracking-widest uppercase"
            style={{ color: activeAccent }}
          >
            Open-source hardware control for Acer Nitro
          </p>
          <div className="mb-4 flex items-baseline justify-center gap-3">
            <h1
              className="text-6xl font-bold tracking-tight sm:text-8xl"
              style={{ color: theme.ink, letterSpacing: '-0.035em' }}
            >
              Nitro Hub
            </h1>
            <span className="font-mono-tabular text-base sm:text-lg" style={{ color: theme.muted }}>
              v1.3.1
            </span>
          </div>
          <p
            className="mb-8 max-w-2xl text-xl font-medium tracking-tight sm:text-3xl"
            style={{ color: '#D0D4DC' }}
          >
            Control thermals, fans, and RGB without bloat.
          </p>

          <div className="mb-14 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('download')}
              className={`inline-flex cursor-pointer items-center gap-2 px-6 py-3.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                isCyber ? 'rounded-none' : 'rounded-lg'
              }`}
              style={{ backgroundColor: theme.ctaBg, color: theme.ctaText }}
            >
              <Download className="h-4 w-4" />
              Download v1.3.1
            </button>
            <button
              type="button"
              onClick={() => onNavigate('features')}
              className={`inline-flex cursor-pointer items-center gap-2 border px-6 py-3.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                isCyber ? 'rounded-none' : 'rounded-lg'
              }`}
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.ink,
              }}
            >
              Explore app
            </button>
          </div>

          {/* Quiet "scroll" + small animated downward arrow */}
          <button
            type="button"
            onClick={() => onNavigate('features')}
            className="flex cursor-pointer flex-col items-center gap-1.5 transition-opacity hover:opacity-80"
            style={{ color: theme.muted }}
          >
            <span className="font-mono-tabular text-[11px] tracking-widest">scroll</span>
            <ArrowDown
              className="h-4 w-4 animate-bounce"
              style={{ color: activeAccent }}
            />
          </button>
        </div>
      );
    }

    // Last Stop: Download
    if (idx === totalStops - 1) {
      return (
        <div className="mx-auto grid h-full w-full max-w-[1460px] grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:px-14">
          <div className="lg:col-span-6">
            <p className="font-mono-tabular mb-3 text-xs" style={{ color: activeAccent }}>
              Latest Windows x64 Release
            </p>
            <h2
              className="mb-4 text-4xl font-medium tracking-tight sm:text-5xl"
              style={{ color: theme.ink }}
            >
              Download Nitro Hub 1.3.1
            </h2>
            <p className="mb-6 max-w-lg text-base leading-relaxed sm:text-lg" style={{ color: theme.muted }}>
              Includes the Electron desktop UI and the self-contained NitroHubService background
              Windows service for direct EC/WMI telemetry.
            </p>
            <ul className="font-mono-tabular space-y-2 text-xs" style={{ color: theme.muted }}>
              <li>Target: Windows 10 / 11 (x64)</li>
              <li>Installer: Nitro.Hub.1.3.1.x64.exe (NSIS)</li>
              <li>Source: github.com/abhi0-tech/NItro-Hub</li>
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div
              className={`border p-8 sm:p-10 ${isCyber ? 'rounded-none' : 'rounded-xl'}`}
              style={{
                backgroundColor: theme.surface,
                borderColor: isCyber ? 'rgba(252, 238, 10, 0.35)' : theme.border,
              }}
            >
              <p className="font-mono-tabular mb-2 text-lg font-medium" style={{ color: theme.ink }}>
                Nitro.Hub.1.3.1.x64.exe
              </p>
              <p className="mb-6 text-sm" style={{ color: theme.muted }}>
                Built with Electron, React, and .NET NitroHubService.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="https://github.com/abhi0-tech/NItro-Hub/releases/latest/download/Nitro.Hub.1.3.1.x64.exe"
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                    isCyber ? 'rounded-none' : 'rounded-lg'
                  }`}
                  style={{ backgroundColor: theme.ctaBg, color: theme.ctaText }}
                >
                  <Download className="h-4 w-4" />
                  Download Windows x64 Installer
                </a>
                <a
                  href="https://github.com/abhi0-tech/NItro-Hub/releases/latest"
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 border px-5 py-3 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                    isCyber ? 'rounded-none' : 'rounded-lg'
                  }`}
                  style={{
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.ink,
                  }}
                >
                  View release on GitHub
                  <ArrowUpRight className="h-4 w-4" style={{ color: theme.muted }} />
                </a>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Stops 1..7: Alternating App Pages (01 Home Slideshow -> 07 Settings)
    const sec = pages[idx - 1];
    const secAccent = sec.accentType === 'secondary' ? theme.secondary : activeAccent;
    const currentMode = HOME_MODES[homeModeIdx];
    const imgSrc = sec.isHomeSlideshow
      ? `/screenshots/${themeId}${currentMode.suffix}.png`
      : `/screenshots/${themeId}-${sec.screenshotKey}.png`;

    const imageBlock = (
      <div className={`lg:col-span-8 ${sec.imageLeft ? 'lg:order-1' : 'lg:order-2'}`}>
        <TiltFrame3D
          className={`overflow-hidden border ${isCyber ? 'rounded-none' : 'rounded-xl'}`}
          borderColor={isCyber ? 'rgba(252, 238, 10, 0.35)' : theme.border}
          style={{ backgroundColor: theme.surface }}
        >
          <img
            src={imgSrc}
            alt={sec.caption}
            className="block h-auto w-full select-none object-cover transition-opacity duration-300"
          />
        </TiltFrame3D>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="font-mono-tabular text-xs" style={{ color: theme.muted }}>
            {sec.caption}
          </p>
          {sec.isHomeSlideshow && (
            <div className="flex items-center gap-2">
              {HOME_MODES.map((m, mIdx) => {
                const isAct = mIdx === homeModeIdx;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setHomeModeIdx(mIdx)}
                    className={`font-mono-tabular cursor-pointer border px-2.5 py-1 text-[11px] transition-all duration-150 active:scale-95 ${
                      isCyber ? 'rounded-none' : 'rounded-md'
                    }`}
                    style={{
                      backgroundColor: isAct ? theme.surface : 'transparent',
                      borderColor: isAct ? m.color : theme.border,
                      color: isAct ? m.color : theme.muted,
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );

    const textBlock = (
      <div className={`lg:col-span-4 ${sec.imageLeft ? 'lg:order-2' : 'lg:order-1'}`}>
        <p className="font-mono-tabular mb-3 text-xs tracking-wide" style={{ color: secAccent }}>
          {sec.eyebrow}
        </p>
        <h2
          className="mb-5 text-4xl font-medium tracking-tight sm:text-5xl"
          style={{ color: theme.ink, lineHeight: 1.08 }}
        >
          {sec.title}
        </h2>
        <p className="text-base leading-relaxed sm:text-lg" style={{ color: theme.muted }}>
          {sec.description}
        </p>
      </div>
    );

    return (
      <div className="mx-auto grid h-full w-full max-w-[1460px] grid-cols-1 items-center gap-10 px-6 lg:grid-cols-12 lg:gap-12 lg:px-14">
        {imageBlock}
        {textBlock}
      </div>
    );
  };

  // Outgoing layer clip-path splits horizontally from center seam as t grows
  const gapPct = Math.min(50, t * 56);
  const incomingScale = 0.96 + t * 0.04;

  return (
    <div
      ref={deckRef}
      style={{ height: `${totalStops * 100}vh` }}
      className="relative z-10 w-full"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Incoming Page (seated underneath in Z-depth) */}
        {activeIdx !== nextIdx && (
          <div
            className="absolute inset-0 z-10 flex items-center pt-14"
            style={{
              backgroundColor: theme.bg,
              transform: `scale(${incomingScale})`,
              opacity: Math.min(1, 0.25 + t * 0.9),
            }}
          >
            {renderSlide(nextIdx)}
          </div>
        )}

        {/* Outgoing Page (tearing apart from center seam) */}
        <div
          className="absolute inset-0 z-20 flex items-center pt-14"
          style={{
            backgroundColor: theme.bg,
            clipPath:
              t > 0.02 && activeIdx !== nextIdx
                ? `polygon(0% 0%, 100% 0%, 100% ${50 - gapPct}%, 0% ${50 - gapPct}%, 0% ${50 + gapPct}%, 100% ${50 + gapPct}%, 100% 100%, 0% 100%)`
                : 'none',
            opacity: t > 0.85 && activeIdx !== nextIdx ? Math.max(0, (1 - t) * 6.5) : 1,
          }}
        >
          {renderSlide(activeIdx)}
        </div>

        {/* Full-Viewport Small-Pixel Disintegration Overlay */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 h-full w-full"
        />
      </div>
    </div>
  );
}
