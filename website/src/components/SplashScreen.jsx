import React, { useEffect, useState } from 'react';

export default function SplashScreen({ visible, theme, label }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!visible) {
      setProgress(0);
      return;
    }
    setProgress(12);
    const t1 = setTimeout(() => setProgress(68), 120);
    const t2 = setTimeout(() => setProgress(100), 420);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [visible, label]);

  if (!visible) return null;

  const isCyber = theme.id === 'cyberpunk';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center transition-opacity duration-300"
      style={{ backgroundColor: theme.bg }}
    >
      <div className="w-full max-w-sm px-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-block h-2.5 w-2.5 ${isCyber ? 'rounded-none' : 'rounded-xs'}`}
              style={{ backgroundColor: theme.accent }}
            />
            <span
              className="text-sm font-medium tracking-tight"
              style={{ color: theme.ink }}
            >
              Nitro Hub
            </span>
          </div>
          <span
            className="font-mono-tabular text-xs"
            style={{ color: theme.muted }}
          >
            v1.3.1
          </span>
        </div>

        {/* Pixelated progress bar */}
        <div
          className={`h-1.5 w-full overflow-hidden ${isCyber ? 'rounded-none' : 'rounded-full'}`}
          style={{ backgroundColor: theme.surfaceMuted }}
        >
          <div
            className="h-full transition-all duration-300 ease-out"
            style={{
              width: `${progress}%`,
              backgroundColor: theme.accent,
            }}
          />
        </div>

        <p
          className="font-mono-tabular mt-3 text-xs"
          style={{ color: theme.muted }}
        >
          {label}
        </p>
      </div>
    </div>
  );
}
