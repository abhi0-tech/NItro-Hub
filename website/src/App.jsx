import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, APP_PAGES } from './data/sections';
import ParticleField3D from './components/ParticleField3D';
import SplashScreen from './components/SplashScreen';
import Navbar from './components/Navbar';
import RiftDeck from './components/RiftDeck';
import ThemesView from './components/ThemesView';

export default function App() {
  const [themeId, setThemeId] = useState('default');
  const [customAccent, setCustomAccent] = useState(null);
  const [activePage, setActivePage] = useState('home');
  const [scrolled, setScrolled] = useState(false);
  const [splash, setSplash] = useState({ visible: true, label: 'NITRO HUB // INITIALIZING TELEMETRY' });

  const deckRef = useRef(null);

  const baseTheme = THEMES[themeId];
  const activeAccent = customAccent || baseTheme.accent;
  const theme = useMemo(
    () => ({
      ...baseTheme,
      accent: activeAccent,
      riftAccent: activeAccent,
      particleColors: [activeAccent, baseTheme.secondary, baseTheme.muted],
    }),
    [baseTheme, activeAccent]
  );

  // Opening splash screen
  useEffect(() => {
    const t = setTimeout(() => {
      setSplash((s) => ({ ...s, visible: false }));
    }, 760);
    return () => clearTimeout(t);
  }, []);

  // Track scroll for detached floating navbar
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelectTheme = (nextTheme) => {
    if (nextTheme === themeId) return;
    setSplash({
      visible: true,
      label:
        nextTheme === 'cyberpunk'
          ? 'THEME SHIFT // LOADING CYBERPUNK HUD'
          : 'THEME SHIFT // RESTORING NITRO HUB DEFAULT',
    });
    setTimeout(() => {
      setThemeId(nextTheme);
      setCustomAccent(null);
    }, 260);
    setTimeout(() => {
      setSplash((s) => ({ ...s, visible: false }));
    }, 800);
  };

  const scrollToStop = useCallback((stopIndex) => {
    const totalStops = 1 + APP_PAGES.length + 1; // 9 stops (0..8)
    const el = deckRef.current;
    if (!el) return;
    const scrollable = el.offsetHeight - window.innerHeight;
    const targetY = (stopIndex / (totalStops - 1)) * scrollable;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }, []);

  const handleNavigate = (target) => {
    if (target === 'themes') {
      setActivePage('themes');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const wasThemes = activePage === 'themes';
    setActivePage(target);

    const runScroll = () => {
      if (target === 'home') scrollToStop(0);
      else if (target === 'features') scrollToStop(1); // First scroll page = App Home Dashboard
      else if (target === 'download') scrollToStop(1 + APP_PAGES.length); // Final Download stop
    };

    if (wasThemes) {
      setTimeout(runScroll, 60);
    } else {
      runScroll();
    }
  };

  return (
    <div
      className="relative min-h-screen transition-colors duration-300"
      style={{ backgroundColor: theme.bg, color: theme.ink }}
    >
      <SplashScreen visible={splash.visible} theme={theme} label={splash.label} />
      <ParticleField3D colors={theme.particleColors} />

      <Navbar
        theme={theme}
        activePage={activePage}
        scrolled={scrolled}
        onNavigate={handleNavigate}
      />

      {activePage === 'themes' ? (
        <ThemesView
          themeId={themeId}
          theme={theme}
          customAccent={customAccent}
          onSelectTheme={handleSelectTheme}
          onSelectAccent={setCustomAccent}
        />
      ) : (
        <RiftDeck
          pages={APP_PAGES}
          theme={theme}
          themeId={themeId}
          activeAccent={activeAccent}
          deckRef={deckRef}
          onSectionChange={setActivePage}
          onNavigate={handleNavigate}
        />
      )}
    </div>
  );
}
