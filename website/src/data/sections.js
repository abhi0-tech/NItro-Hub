export const THEMES = {
  default: {
    id: 'default',
    name: 'Nitro Hub',
    subtitle: 'Clean dark obsidian interface with customizable accent colors.',
    badge: 'Stealth Dark',
    bg: '#0B0D10',
    surface: '#14171C',
    surfaceMuted: '#1E232B',
    ink: '#F2F2EE',
    muted: '#8B929E',
    accent: '#FF3B1D',
    secondary: '#2EE6D6',
    border: 'rgba(255, 255, 255, 0.08)',
    ctaBg: '#F2F2EE',
    ctaText: '#0B0D10',
    particleColors: ['#FF3B1D', '#2EE6D6', '#8B929E'],
    riftAccent: '#FF3B1D',
    riftBase: '#0B0D10',
  },
  cyberpunk: {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    subtitle: 'High-contrast black, yellow, and red tactical HUD.',
    badge: '2077 HUD',
    bg: '#08060F',
    surface: '#110D1E',
    surfaceMuted: '#1A1330',
    ink: '#F2F2EE',
    muted: '#9A94B2',
    accent: '#FCEE0A',
    secondary: '#00F0FF',
    border: 'rgba(252, 238, 10, 0.28)',
    ctaBg: '#FCEE0A',
    ctaText: '#08060F',
    particleColors: ['#FCEE0A', '#FF2A85', '#00F0FF'],
    riftAccent: '#FF2A85',
    riftBase: '#08060F',
  },
};

export const ACCENT_SWATCHES = [
  { name: 'Signal Crimson', hex: '#FF3B1D' },
  { name: 'Coolant Cyan', hex: '#00E5FF' },
  { name: 'Cyber Yellow', hex: '#FCEE0A' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Nitro Orange', hex: '#FF5500' },
  { name: 'Hyper Magenta', hex: '#FF2A85' },
];

export const HOME_MODES = [
  { id: 'quiet', label: 'Quiet', suffix: '-home-quiet', color: '#10B981' },
  { id: 'balanced', label: 'Balanced', suffix: '-home', color: '#00E5FF' },
  { id: 'performance', label: 'Performance', suffix: '-home-perf', color: '#FF3B1D' },
];

export const APP_PAGES = [
  {
    id: 'app-home',
    eyebrow: '01 / 07 // Home Dashboard',
    title: 'My Rig overview with mode-synced Nitro artwork.',
    description:
      'Live CPU, GPU, and system temperatures alongside CPU/GPU utilization curves and quick Windows Update checks.',
    caption: 'Nitro Hub — Home Dashboard',
    screenshotKey: 'home',
    isHomeSlideshow: true,
    imageLeft: true,
    accentType: 'accent',
  },
  {
    id: 'scenario',
    eyebrow: '02 / 07 // Scenario & Fan Control',
    title: 'Quiet to Turbo modes with custom EC fan curves.',
    description:
      'Switch operating profiles on AC or battery, tune per-fan curves, and toggle CoolBoost or Dust Defender.',
    caption: 'Nitro Hub — Scenario & Fan Control',
    screenshotKey: 'scenario',
    imageLeft: false,
    accentType: 'accent',
  },
  {
    id: 'games',
    eyebrow: '03 / 07 // Games Profile',
    title: 'Per-game power, fan, and lighting profiles.',
    description:
      'Automatically switch performance modes and keyboard presets when launching detected Steam or local games.',
    caption: 'Nitro Hub — Games Profile',
    screenshotKey: 'games',
    imageLeft: true,
    accentType: 'secondary',
  },
  {
    id: 'lighting',
    eyebrow: '04 / 07 // Lighting & Keyboard RGB',
    title: 'Live 4-zone ANSI preview with built-in & custom effects.',
    description:
      'Paint per-zone static colors or run Wave, Aurora, Meteor, and Dual Comet with brightness and Fn Lock.',
    caption: 'Nitro Hub — 4-Zone Keyboard RGB',
    screenshotKey: 'lighting',
    imageLeft: false,
    accentType: 'secondary',
  },
  {
    id: 'power',
    eyebrow: '05 / 07 // Power, MUX & Boot',
    title: 'Direct firmware switches and HackBGRT EFI boot logos.',
    description:
      'Cap battery charge at 80%, switch GPU MUX mode, auto-adjust refresh rate, and customize your boot splash.',
    caption: 'Nitro Hub — Power & Boot',
    screenshotKey: 'power',
    imageLeft: true,
    accentType: 'accent',
  },
  {
    id: 'monitoring',
    eyebrow: '06 / 07 // Live Monitoring',
    title: 'Real-time CPU, GPU, and thermal telemetry.',
    description:
      'Track per-core clocks, power draw, temperatures, and fan speeds without background overhead.',
    caption: 'Nitro Hub — Monitoring',
    screenshotKey: 'monitoring',
    imageLeft: false,
    accentType: 'secondary',
  },
  {
    id: 'settings',
    eyebrow: '07 / 07 // Settings & UI Themes',
    title: 'Customize UI themes, startup behavior, and updates.',
    description:
      'Switch built-in Nitro Hub or Cyberpunk themes, browse online community themes, and configure startup options.',
    caption: 'Nitro Hub — Settings',
    screenshotKey: 'settings',
    imageLeft: true,
    accentType: 'accent',
  },
];
