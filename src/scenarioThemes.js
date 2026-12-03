// Shared scenario palettes. The logo, chrome, cards, and splash all pull from
// this map so every surface stays in sync with the active operating mode.
export const SCENARIO_PALETTES = {
  Quiet: {
    label: 'Quiet',
    accent: '#10b981',
    secondary: '#6ee7b7',
    bg: '#030806',
    surfaceRgb: '6, 18, 13',
    c0: '#047857',
    c1: '#10b981',
    c2: '#6ee7b7',
    glow: 'rgba(16, 185, 129, 0.78)',
    glowSoft: 'rgba(16, 185, 129, 0.35)',
  },
  Eco: {
    label: 'Eco',
    accent: '#22c55e',
    secondary: '#86efac',
    bg: '#030904',
    surfaceRgb: '7, 19, 11',
    c0: '#15803d',
    c1: '#22c55e',
    c2: '#86efac',
    glow: 'rgba(34, 197, 94, 0.78)',
    glowSoft: 'rgba(34, 197, 94, 0.35)',
  },
  Balanced: {
    label: 'Balanced',
    accent: '#00e5ff',
    secondary: '#a5f3fc',
    bg: '#030508',
    surfaceRgb: '7, 11, 18',
    c0: '#0369a1',
    c1: '#00e5ff',
    c2: '#a5f3fc',
    glow: 'rgba(0, 229, 255, 0.80)',
    glowSoft: 'rgba(56, 189, 248, 0.38)',
  },
  Performance: {
    label: 'Performance',
    accent: '#ff2244',
    secondary: '#fda4af',
    bg: '#080304',
    surfaceRgb: '18, 7, 10',
    c0: '#991b1b',
    c1: '#ff2244',
    c2: '#fda4af',
    glow: 'rgba(255, 34, 68, 0.82)',
    glowSoft: 'rgba(239, 68, 68, 0.38)',
  },
  Turbo: {
    label: 'Turbo',
    accent: '#ff0055',
    secondary: '#ff8a65',
    bg: '#090306',
    surfaceRgb: '20, 6, 13',
    c0: '#881337',
    c1: '#ff0055',
    c2: '#ff8a65',
    glow: 'rgba(255, 0, 85, 0.85)',
    glowSoft: 'rgba(255, 107, 53, 0.42)',
  },
};

export const SCENARIO_PALETTE_ORDER = ['Quiet', 'Eco', 'Balanced', 'Performance', 'Turbo'];

export const getScenarioPalette = (mode) => SCENARIO_PALETTES[mode] || SCENARIO_PALETTES.Balanced;
