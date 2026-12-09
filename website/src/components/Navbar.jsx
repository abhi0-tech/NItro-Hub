import React from 'react';
import { ArrowUpRight, Download } from 'lucide-react';

export default function Navbar({
  theme,
  activePage,
  scrolled,
  onNavigate,
}) {
  const isCyber = theme.id === 'cyberpunk';
  const detached = scrolled || activePage === 'themes';

  const navLinks = [
    { id: 'home', label: 'Home' },
    { id: 'features', label: 'Features' },
    { id: 'themes', label: 'Themes' },
    { id: 'download', label: 'Download' },
  ];

  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-40 flex justify-center transition-all duration-300">
      <nav
        aria-label="Primary"
        className={`pointer-events-auto flex items-center justify-between border transition-all duration-300 ${
          detached
            ? `mt-4 w-[calc(100%-2rem)] max-w-[1120px] px-6 py-2.5 backdrop-blur-xl ${
                isCyber ? 'rounded-none' : 'rounded-full'
              }`
            : 'w-full rounded-none border-x-0 border-t-0 px-6 py-4 lg:px-16'
        }`}
        style={{
          backgroundColor: detached
            ? isCyber
              ? 'rgba(17, 13, 30, 0.78)'
              : 'rgba(20, 23, 28, 0.76)'
            : isCyber
            ? 'rgba(8, 6, 15, 0.92)'
            : 'rgba(11, 13, 16, 0.92)',
          borderColor: detached
            ? isCyber
              ? 'rgba(252, 238, 10, 0.4)'
              : 'rgba(255, 255, 255, 0.14)'
            : theme.border,
        }}
      >
        {/* Left: Brand */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex cursor-pointer items-center gap-2.5 text-left"
        >
          <span
            className={`inline-block h-2.5 w-2.5 ${isCyber ? 'rounded-none' : 'rounded-xs'}`}
            style={{ backgroundColor: theme.accent }}
          />
          <span
            className="text-base font-medium tracking-tight"
            style={{ color: theme.ink }}
          >
            Nitro Hub
          </span>
          <span
            className="font-mono-tabular hidden text-xs sm:inline"
            style={{ color: theme.muted }}
          >
            v1.3.1
          </span>
        </button>

        {/* Center: Page Links */}
        <div className="flex items-center gap-5 sm:gap-7">
          {navLinks.map((link) => {
            const isActive = activePage === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className="relative cursor-pointer py-1 text-sm transition-colors"
                style={{
                  color: isActive ? theme.ink : theme.muted,
                  fontWeight: isActive ? 500 : 400,
                }}
              >
                {link.label}
                {isActive && (
                  <span
                    className="absolute right-0 -bottom-0.5 left-0 mx-auto h-0.5 w-4"
                    style={{ backgroundColor: theme.accent }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Top Right: GitHub Repo + Download */}
        <div className="flex items-center gap-2.5">
          <a
            href="https://github.com/abhi0-tech/NItro-Hub"
            target="_blank"
            rel="noreferrer"
            className={`hidden items-center gap-1.5 border px-3.5 py-2 text-xs font-medium transition-colors sm:inline-flex ${
              isCyber ? 'rounded-none' : 'rounded-md'
            }`}
            style={{
              backgroundColor: theme.surface,
              borderColor: isCyber ? 'rgba(0, 240, 255, 0.35)' : 'rgba(255, 255, 255, 0.12)',
              color: theme.ink,
            }}
          >
            GitHub
            <ArrowUpRight className="h-3.5 w-3.5" style={{ color: theme.muted }} />
          </a>
          <button
            type="button"
            onClick={() => onNavigate('download')}
            className={`inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90 ${
              isCyber ? 'rounded-none' : 'rounded-md'
            }`}
            style={{
              backgroundColor: theme.ctaBg,
              color: theme.ctaText,
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </nav>
    </header>
  );
}
