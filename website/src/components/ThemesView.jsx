import React from 'react';
import TiltFrame3D from './TiltFrame3D';

const SWATCHES = [
  { name: 'Signal Crimson', hex: '#FF3B1D' },
  { name: 'Coolant Cyan', hex: '#00E5FF' },
  { name: 'Cyber Yellow', hex: '#FCEE0A' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Nitro Orange', hex: '#FF5500' },
  { name: 'Hyper Magenta', hex: '#FF2A85' },
];

export default function ThemesView({
  themeId,
  theme,
  customAccent,
  onSelectTheme,
  onSelectAccent,
}) {
  const isCyber = themeId === 'cyberpunk';
  const activeAccent = customAccent || theme.accent;

  return (
    <main className="relative z-10 mx-auto min-h-screen max-w-[1280px] px-6 pt-28 pb-20 lg:px-12">
      {/* 1. Themes Header Bar */}
      <div
        className={`mb-5 flex flex-wrap items-center justify-between gap-4 border px-6 py-5 ${
          isCyber ? 'rounded-none' : 'rounded-xl'
        }`}
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div>
          <h1 className="text-xl font-medium tracking-tight sm:text-2xl" style={{ color: theme.ink }}>
            Themes
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: theme.muted }}>
            Choose any theme you like — updates the website and every Nitro Hub screen live.
          </p>
        </div>
        <span
          className={`font-mono-tabular border px-3 py-1 text-xs ${
            isCyber ? 'rounded-none' : 'rounded-full'
          }`}
          style={{ borderColor: activeAccent, color: activeAccent }}
        >
          Active: {theme.name}
        </span>
      </div>

      {/* 2. Interface Accent Color Bar */}
      <div
        className={`mb-8 flex flex-wrap items-center justify-between gap-4 border px-6 py-4 ${
          isCyber ? 'rounded-none' : 'rounded-xl'
        }`}
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div>
          <p className="text-sm font-medium" style={{ color: theme.ink }}>
            Interface Accent Color
          </p>
          <p className="text-xs" style={{ color: theme.muted }}>
            Customize active indicators, rift pixels, and highlights
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {SWATCHES.map((s) => {
            const selected = activeAccent.toLowerCase() === s.hex.toLowerCase();
            return (
              <button
                key={s.hex}
                type="button"
                aria-label={s.name}
                title={s.name}
                onClick={() => onSelectAccent(s.hex)}
                className={`h-7 w-7 cursor-pointer transition-transform duration-150 hover:scale-110 active:scale-90 ${
                  isCyber ? 'rounded-none' : 'rounded-full'
                }`}
                style={{
                  backgroundColor: s.hex,
                  boxShadow: selected ? `0 0 0 2px ${theme.bg}, 0 0 0 4px ${s.hex}` : 'none',
                }}
              />
            );
          })}
          {customAccent && (
            <button
              type="button"
              onClick={() => onSelectAccent(null)}
              className={`ml-2 cursor-pointer border px-3 py-1 text-xs transition-all duration-150 hover:-translate-y-0.5 active:scale-95 ${
                isCyber ? 'rounded-none' : 'rounded-md'
              }`}
              style={{ borderColor: theme.border, color: theme.muted }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 3. Theme Cards ONLY (3D Mouse-Reactive, Zero Glow) */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Card 1: Nitro Hub (Default) */}
        <TiltFrame3D
          className={`border p-6 ${isCyber ? 'rounded-none' : 'rounded-xl'}`}
          borderColor={!isCyber ? activeAccent : theme.border}
          style={{ backgroundColor: theme.surface }}
        >
          <div className="mb-4 flex items-center justify-between">
            <span
              className="font-mono-tabular border px-2.5 py-0.5 text-[11px]"
              style={{ borderColor: theme.border, color: theme.muted }}
            >
              Stealth Dark
            </span>
            <span
              className="font-mono-tabular text-[11px]"
              style={{ color: !isCyber ? activeAccent : theme.muted }}
            >
              {!isCyber ? 'ACTIVE' : 'AVAILABLE'}
            </span>
          </div>

          <div
            className={`mb-5 flex h-44 flex-col items-center justify-center border ${
              isCyber ? 'rounded-none' : 'rounded-lg'
            }`}
            style={{ backgroundColor: '#0B0D10', borderColor: 'rgba(255,255,255,0.08)' }}
          >
            <span className="text-3xl font-bold tracking-tight text-[#F2F2EE]">NITRO HUB</span>
            <span className="font-mono-tabular mt-1 text-[11px] tracking-widest text-[#2EE6D6]">
              PERFORMANCE CONTROL
            </span>
            <div className="mt-4 h-1 w-24 rounded-full bg-[#1E232B]">
              <div className="h-full w-14 rounded-full bg-[#FF3B1D]" />
            </div>
          </div>

          <h2 className="mb-1 text-xl font-medium" style={{ color: theme.ink }}>
            Nitro Hub
          </h2>
          <p className="mb-5 text-sm" style={{ color: theme.muted }}>
            Clean dark obsidian interface with rounded floating navbar and customizable accent colors.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectTheme('default')}
              className={`flex-1 cursor-pointer border px-4 py-2.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                isCyber ? 'rounded-none' : 'rounded-lg'
              }`}
              style={{
                backgroundColor: !isCyber ? activeAccent : theme.bg,
                borderColor: !isCyber ? activeAccent : theme.border,
                color: !isCyber ? '#0B0D10' : theme.ink,
              }}
            >
              {!isCyber ? 'Applied' : 'Apply Nitro Hub'}
            </button>
          </div>
        </TiltFrame3D>

        {/* Card 2: Cyberpunk */}
        <TiltFrame3D
          className={`border p-6 ${isCyber ? 'rounded-none' : 'rounded-xl'}`}
          borderColor={isCyber ? activeAccent : theme.border}
          style={{ backgroundColor: theme.surface }}
        >
          <div className="mb-4 flex items-center justify-between">
            <span
              className="font-mono-tabular border px-2.5 py-0.5 text-[11px]"
              style={{ borderColor: 'rgba(252,238,10,0.4)', color: '#FCEE0A' }}
            >
              2077 HUD
            </span>
            <span
              className="font-mono-tabular text-[11px]"
              style={{ color: isCyber ? activeAccent : theme.muted }}
            >
              {isCyber ? 'ACTIVE' : 'AVAILABLE'}
            </span>
          </div>

          <div
            className={`mb-5 flex h-44 flex-col items-center justify-center border ${
              isCyber ? 'rounded-none' : 'rounded-lg'
            }`}
            style={{ backgroundColor: '#08060F', borderColor: 'rgba(252,238,10,0.28)' }}
          >
            <span className="text-3xl font-bold tracking-tight text-[#FCEE0A]">NITRO HUB</span>
            <span className="font-mono-tabular mt-1 text-[11px] tracking-widest text-[#FF2A85]">
              // PERFORMANCE_CONTROL
            </span>
            <div className="mt-4 h-1 w-24 bg-[#1A1330]">
              <div className="h-full w-16 bg-[#FCEE0A]" />
            </div>
          </div>

          <h2 className="mb-1 text-xl font-medium" style={{ color: theme.ink }}>
            Cyberpunk
          </h2>
          <p className="mb-5 text-sm" style={{ color: theme.muted }}>
            High-contrast black, yellow, and magenta HUD with squared floating navbar and matching app screens.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectTheme('cyberpunk')}
              className={`flex-1 cursor-pointer border px-4 py-2.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] ${
                isCyber ? 'rounded-none' : 'rounded-lg'
              }`}
              style={{
                backgroundColor: isCyber ? activeAccent : theme.bg,
                borderColor: isCyber ? activeAccent : 'rgba(252,238,10,0.4)',
                color: isCyber ? '#08060F' : '#FCEE0A',
              }}
            >
              {isCyber ? 'Applied' : 'Apply Cyberpunk'}
            </button>
          </div>
        </TiltFrame3D>
      </div>
    </main>
  );
}
