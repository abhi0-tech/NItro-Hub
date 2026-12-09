import React, { useState, useEffect, useRef, useMemo } from 'react';
import imgPerformance from './assets/performance.png';
import imgBalanced from './assets/balanced.png';
import imgQuiet from './assets/quiet.png';
import imgLogo from './assets/logo.png';
import imgNvidia from './assets/nvidia.png';
import imgPortfolioFavicon from './assets/portfolio-favicon.png';
import CircularGauge from './components/CircularGauge';
import FilledSlider from './components/FilledSlider';
import KeyboardPreview, { computeEffectZoneColors, CUSTOM_SOFTWARE_EFFECTS, rgbToHex } from './components/KeyboardPreview';
import CurveGraphEditorModal from './components/CurveGraphEditorModal';
import NitroLogoSvg from './components/NitroLogoSvg';
import FanRotor from './components/FanRotor';
import { getScenarioPalette } from './scenarioThemes';
import ProfileTile3D, { LauncherBadge, LauncherIcon } from './components/ProfileTile3D';
import ThemeCard3D from './components/ThemeCard3D';
import { makeModeIcon } from './components/ModeSvgIcon';
import TempSvgIcon from './components/TempSvgIcon';
import {
  Zap, Wind, Activity, Settings, Keyboard,
  RefreshCw, Layers, Sparkles, X,
  Monitor, ChevronRight, Battery, Minus, Square,
  Upload, CheckCircle, AlertTriangle, Fan, LayoutDashboard, Copy, Shield, Palette,
  Leaf, Gauge, Flame, User, Cpu, Plus, Download, Trash2, Pencil,
  HardDrive, MemoryStick, ShieldCheck, Wrench, Info, Check
} from 'lucide-react';

// --- CONSTANTS ---

const DEFAULT_CPU_CURVE = [
  { temperature: 88, percent: 0 },
  { temperature: 94, percent: 100 },
];
const DEFAULT_GPU_CURVE = [
  { temperature: 81, percent: 0 },
  { temperature: 87, percent: 100 },
];

const ACCENT_PRESETS = [
  { name: 'Cyan', hex: '#00e5ff' },
  { name: 'Nitro Orange', hex: '#ff5500' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Crimson', hex: '#ff2244' },
  { name: 'Violet', hex: '#a855f7' },
  { name: 'Gold', hex: '#f59e0b' },
];

const CYBERPUNK_PALETTES = [
  { name: 'Cyber Yellow', hex: '#fcee09' },
  { name: 'Crimson Red', hex: '#ff003c' },
  { name: 'Amber Overdrive', hex: '#ff9e00' },
  { name: 'Acid Volt', hex: '#b8ff00' },
  { name: 'Hot Magenta', hex: '#ff2a85' },
];

function hexToRgbTuple(hex) {
  const clean = String(hex || '#00e5ff').replace('#', '');
  if (clean.length !== 6) return '0, 229, 255';
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `${r}, ${g}, ${b}`;
}

const OPERATING_MODE_META = {
  Quiet: { label: 'Quiet', desc: 'Silent & Efficient', img: imgQuiet, glow: getScenarioPalette('Quiet').accent, icon: makeModeIcon('Quiet') },
  Eco: { label: 'Eco', desc: 'Maximum Battery', img: imgQuiet, glow: getScenarioPalette('Eco').accent, icon: makeModeIcon('Eco') },
  Balanced: { label: 'Balanced', desc: 'Balanced Performance', img: imgBalanced, glow: getScenarioPalette('Balanced').accent, icon: makeModeIcon('Balanced') },
  Performance: { label: 'Performance', desc: 'High Performance', img: imgPerformance, glow: getScenarioPalette('Performance').accent, icon: makeModeIcon('Performance') },
  Turbo: { label: 'Turbo', desc: 'Maximum Overclock', img: imgPerformance, glow: getScenarioPalette('Turbo').accent, icon: makeModeIcon('Turbo') },
};

const SINGLE_COLOR_EFFECTS = new Set([
  'Breathing', 'Shifting', 'Zoom', 'Meteor', 'Twinkling', 'DualPulse', 'DualComet',
]);

const POWER_LIMIT_TEXT = {
  Battery: 'On Battery — Performance/Turbo limited',
  LowBattery: 'Low Battery — Quiet/Balanced only',
  Adapter: 'Weak Adapter — Quiet/Balanced only',
};

const EFFECT_META = {
  Static: { name: 'Static', icon: Zap },
  Breathing: { name: 'Breathing', icon: Activity },
  Neon: { name: 'Neon', icon: Sparkles },
  Wave: { name: 'Wave', icon: Wind },
  Shifting: { name: 'Shifting', icon: Layers },
  Zoom: { name: 'Zoom', icon: Sparkles },
  Meteor: { name: 'Meteor', icon: Zap },
  Twinkling: { name: 'Twinkling', icon: Sparkles },
  Aurora: { name: 'Aurora', icon: Wind },
  DualPulse: { name: 'Dual Pulse', icon: Activity },
  SpectrumFlow: { name: 'Spectrum', icon: Sparkles },
  DualComet: { name: 'Dual Comet', icon: Zap },
};

const ToggleSwitch = ({ checked, disabled = false, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={Boolean(checked)}
    disabled={disabled}
    onClick={(e) => {
      e.stopPropagation();
      if (!disabled) onChange?.(!checked);
    }}
    className={`cyber-toggle-track relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-all duration-200 ${
      disabled
        ? 'opacity-40 cursor-not-allowed'
        : 'cursor-pointer hover:brightness-110 hover:ring-2 hover:ring-[rgba(var(--accent-rgb),0.45)]'
    }`}
    style={{
      backgroundColor: checked ? 'var(--accent)' : 'rgba(255,255,255,0.10)',
      borderColor: checked ? 'var(--accent)' : 'rgba(255,255,255,0.18)',
      boxShadow: checked ? '0 0 14px rgba(var(--accent-rgb), 0.45)' : 'none',
    }}
  >
    <span
      className="cyber-toggle-thumb inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200"
      style={{ transform: checked ? 'translateX(22px)' : 'translateX(3px)' }}
    />
  </button>
);

function formatHealthBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  const decimals = idx >= 3 ? (val >= 100 ? 0 : 1) : 2;
  return `${val.toFixed(decimals)} ${units[idx]}`;
}

function formatCheckTimestamp(dateValue) {
  if (!dateValue) return '—';
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function computeAcerSnid(serial) {
  const s = String(serial || '').trim();
  if (s.length !== 22) return null;
  const mid = parseInt(s.slice(13, 18), 16);
  if (Number.isNaN(mid)) return null;
  const ch = s[19].toUpperCase();
  const last = ch >= 'A' && ch <= 'Z' ? (ch.charCodeAt(0) - 55) : parseInt(ch, 10);
  if (Number.isNaN(last)) return null;
  return `${s.slice(10, 13)}${String(mid).padStart(6, '0')}${String(last).padStart(2, '0')}`;
}

function formatTotalStorage(gb) {
  if (!Number.isFinite(gb) || gb <= 0) return '—';
  if (gb > 999) {
    const tb = Math.round((gb / 1000) * 10) / 10;
    const tbText = Number.isInteger(tb) ? String(tb) : tb.toFixed(1);
    return `${tbText} TB Total`;
  }
  return `${Math.round(gb)} GB Total`;
}

const ToggleWidget = ({ checked, disabled = false, onChange, className = 'p-4', children }) => (
  <div
    role="button"
    tabIndex={disabled ? -1 : 0}
    aria-pressed={Boolean(checked)}
    onClick={() => !disabled && onChange?.(!checked)}
    onKeyDown={(e) => {
      if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        onChange?.(!checked);
      }
    }}
    className={`flex items-center justify-between bg-black/40 rounded-xl border border-white/10 transition-all duration-200 ${
      disabled
        ? 'opacity-50 cursor-not-allowed'
        : 'cursor-pointer hover:border-[rgba(var(--accent-rgb),0.55)] hover:bg-white/[0.03] hover:shadow-[0_4px_20px_rgba(var(--accent-rgb),0.1)]'
    } ${className}`}
  >
    {children}
  </div>
);

function formatCpuName(raw) {
  if (!raw) return '—';
  const s = String(raw)
    .replace(/\(R\)|\(TM\)|\(C\)|CPU|Processor|with Radeon Graphics/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const intelGen = /(\d+(?:st|nd|rd|th))\s+Gen\s+Intel\s+(Core(?:\s+Ultra)?\s+i?\d+)/i.exec(s);
  if (intelGen) return `${intelGen[2]} ${intelGen[1]} gen`;
  const intelCore = /Intel\s+(Core(?:\s+Ultra)?\s+i?\d+)[-\s](\d{4,5}[A-Z]*)/i.exec(s);
  if (intelCore) return `${intelCore[1]} ${intelCore[2]}`;
  const amd = /AMD\s+(Ryzen\s+\d+\s+\S+)/i.exec(s);
  if (amd) return amd[1];
  return s.replace(/^Intel\s+|^AMD\s+/i, '');
}

function formatGpuName(raw) {
  if (!raw) return '—';
  return String(raw)
    .replace(/\(R\)|\(TM\)|\bLaptop\s+GPU\b|\bLaptop\b|\bMax-Q\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^NVIDIA\s+GeForce\s+/i, 'Nvidia ')
    .replace(/^NVIDIA\s+/i, 'Nvidia ')
    .replace(/^AMD\s+Radeon\s+/i, 'Radeon ');
}

const quantize10 = (v) => Math.round(Math.max(0, Math.min(100, Number(v) || 0)) / 10) * 10;

// Match model name against catalog.json
function findModelArtwork(deviceName, catalog) {
  if (!Array.isArray(catalog) || catalog.length === 0) return null;
  const match = /\b((?:AN|PH|PT|NL)[A-Z0-9]*?\d{2,3}S?)[-\s]?(\d{2}[A-Z]?)\b/i.exec(deviceName || '');
  if (!match) return null;
  const code = `${match[1]}-${match[2]}`.toUpperCase();
  const exact = catalog.find(e => e.Models?.some(m => m.toUpperCase() === code));
  if (exact) return exact;
  let best = null;
  let bestLen = 0;
  for (const entry of catalog) {
    for (const prefix of entry.Prefixes || []) {
      if (code.startsWith(prefix.toUpperCase() + '-') && prefix.length > bestLen) {
        best = entry;
        bestLen = prefix.length;
      }
    }
  }
  return best;
}

// --- POINT-SPIKE TELEMETRY GRAPH ---
const MiniGraph = ({ data, color, height = 40, showGrid = false, showAxes = false, timeLabels = null }) => {
  const wrapRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(440);
  const [hoverIndex, setHoverIndex] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const update = () => {
      const w = Math.round(el.clientWidth);
      if (w > 40) setBoxWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!data || data.length < 2) {
    return <div ref={wrapRef} className="w-full bg-black/40 rounded-lg" style={{ height }} />;
  }

  const w = boxWidth;
  const h = height;
  const padX = 6;
  const padT = 8;
  const padB = 8;
  const plotW = Math.max(20, w - padX * 2);
  const plotH = Math.max(12, h - padT - padB);

  const pts = data.map((v, i) => {
    const val = Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
    return {
      val,
      x: padX + (i / (data.length - 1)) * plotW,
      y: padT + (1 - val / 100) * plotH,
    };
  });

  const polylinePoints = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const baselineY = (padT + plotH).toFixed(1);
  const polygonPoints = `${first.x.toFixed(1)},${baselineY} ${polylinePoints} ${last.x.toFixed(1)},${baselineY}`;
  const gradId = `spike-grad-${String(color).replace(/[^a-zA-Z0-9]/g, '')}-${h}`;
  const hovered = hoverIndex !== null && pts[hoverIndex] ? pts[hoverIndex] : null;

  const handleMouseMove = (e) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, (relX - padX) / plotW));
    const idx = Math.round(ratio * (pts.length - 1));
    setHoverIndex(idx);
  };

  return (
    <div className="w-full">
      <div className="flex items-stretch gap-2">
        {showAxes && (
          <div className="flex flex-col justify-between text-[10px] font-semibold text-slate-400 tabular-nums py-1 shrink-0 w-8 text-right select-none" style={{ height }}>
            <span>100%</span>
            <span>75%</span>
            <span>50%</span>
            <span>25%</span>
            <span>0%</span>
          </div>
        )}
        <div
          ref={wrapRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(null)}
          className="relative flex-1 overflow-hidden rounded-lg bg-black/35 border border-white/5 cursor-crosshair"
          style={{ height }}
        >
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full block">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.38" />
                <stop offset="70%" stopColor={color} stopOpacity="0.08" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {showGrid && [0, 0.25, 0.5, 0.75, 1].map((r, idx) => (
              <line
                key={`h-${idx}`}
                x1={padX}
                y1={padT + r * plotH}
                x2={w - padX}
                y2={padT + r * plotH}
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            ))}
            {showGrid && [0.25, 0.5, 0.75].map((r, idx) => (
              <line
                key={`v-${idx}`}
                x1={padX + r * plotW}
                y1={padT}
                x2={padX + r * plotW}
                y2={padT + plotH}
                stroke="rgba(255,255,255,0.04)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            ))}
            <polygon points={polygonPoints} fill={`url(#${gradId})`} />
            <polyline
              points={polylinePoints}
              fill="none"
              stroke={color}
              strokeWidth="1.9"
              strokeLinecap="butt"
              strokeLinejoin="miter"
              strokeMiterlimit="10"
            />
            {hovered && (
              <>
                <line
                  x1={hovered.x}
                  y1={padT}
                  x2={hovered.x}
                  y2={padT + plotH}
                  stroke="rgba(255,255,255,0.45)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle cx={hovered.x} cy={hovered.y} r="6.5" fill={color} opacity="0.28" />
                <circle cx={hovered.x} cy={hovered.y} r="3.2" fill="#ffffff" stroke={color} strokeWidth="1.6" />
              </>
            )}
            <circle cx={last.x} cy={last.y} r="5.5" fill={color} opacity="0.25" />
            <circle cx={last.x} cy={last.y} r="2.8" fill="#ffffff" stroke={color} strokeWidth="1.5" />
          </svg>
          {hovered && (
            <div
              className="pointer-events-none absolute top-1.5 px-2 py-0.5 rounded bg-black/85 border border-white/20 text-[11px] font-bold text-white tabular-nums shadow-lg"
              style={{
                left: Math.max(6, Math.min(w - 46, hovered.x - 18)),
                color: '#ffffff',
              }}
            >
              {hovered.val}%
            </div>
          )}
        </div>
      </div>
      {Array.isArray(timeLabels) && timeLabels.length > 0 && (
        <div className={`flex justify-between items-center mt-1.5 text-[10px] font-semibold text-slate-400 ${showAxes ? 'pl-10 pr-1' : 'px-1'}`}>
          {timeLabels.map((lbl, idx) => (
            <span key={idx}>{lbl}</span>
          ))}
        </div>
      )}
    </div>
  );
};

// --- MODAL TRANSITION HOOK (Enter + Exit animations) ---
function useModalTransition(isOpen, duration = 180) {
  const [mounted, setMounted] = useState(isOpen);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => { setMounted(false); setClosing(false); }, duration);
      return () => clearTimeout(t);
    }
  }, [isOpen, mounted, duration]);

  return { mounted, closing };
}

// --- CLOSE / TRAY CONFIRMATION MODAL ---
const CloseActionModal = ({ isOpen, onClose, onMinimizeToTray, onExitApp }) => {
  const { mounted, closing } = useModalTransition(isOpen, 180);
  if (!mounted) return null;
  return (
    <div className={`fixed inset-0 z-[9999] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md ${closing ? 'modal-overlay-exit' : 'modal-overlay'}`} onClick={onClose}>
      <div className={`bg-[rgba(var(--surface-rgb),1)] border border-white/15 rounded-2xl p-7 max-w-md w-full shadow-[0_0_80px_rgba(var(--accent-rgb),0.18)] ${closing ? 'modal-card-exit' : 'modal-card'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.12)] border border-[rgba(var(--accent-rgb),0.3)] flex items-center justify-center">
            <Monitor size={18} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <div className="text-base font-black text-white tracking-widest">Close Nitro Hub</div>
            <div className="text-[10px] tracking-widest mt-0.5" style={{ color: 'var(--accent)' }}>Choose Close Behavior</div>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white"><X size={15} /></button>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed mb-3">
          Keeping <span className="text-white font-bold">Nitro Hub</span> running in the system tray makes it faster to reopen and keeps your custom fan curves and lighting active.
        </p>
        <p className="text-[11px] text-slate-400 leading-relaxed mb-6">
          You can change this preference anytime in <span className="text-white font-semibold">Settings</span>.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={onMinimizeToTray}
            className="py-3 px-4 rounded-xl text-black text-xs font-semibold tracking-widest transition-all hover:brightness-110"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Minimize to Tray
          </button>
          <button
            onClick={onExitApp}
            className="py-3 px-4 rounded-xl bg-white/5 border border-white/15 text-slate-200 text-xs font-semibold tracking-widest hover:border-red-500/60 hover:bg-red-950/30 hover:text-red-300 transition-all"
          >
            Exit on Close
          </button>
        </div>
      </div>
    </div>
  );
};

// --- HACKBGRT SECURE BOOT INSTRUCTIONS MODAL ---
const BootLogoInstructionsModal = ({ isOpen, onClose, checked, onToggleChecked }) => {
  const { mounted, closing } = useModalTransition(isOpen, 180);
  if (!mounted) return null;
  return (
    <div className={`fixed inset-0 z-[9999] flex items-center justify-center p-6 bg-black/85 backdrop-blur-md ${closing ? 'modal-overlay-exit' : 'modal-overlay'}`} onClick={onClose}>
      <div className={`bg-[rgba(var(--surface-rgb),1)] border border-white/15 w-full max-w-3xl rounded-2xl shadow-[0_0_80px_rgba(var(--accent-rgb),0.2)] flex flex-col max-h-[90vh] overflow-hidden ${closing ? 'modal-card-exit' : 'modal-card'}`} onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h3 className="text-base font-black text-white tracking-wide">Secure Boot verification instructions</h3>
              <p className="text-xs text-red-300 font-semibold mt-0.5">
                If you get a "Secure Boot verification failed" error on restart, do this:
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-slate-300 hover:text-white"><X size={16} /></button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Step 1 */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-black text-white">1. Verification failed screen</div>
              <div className="bg-[#0b1324] border border-blue-400/30 rounded-lg p-3 font-mono text-[11px] text-slate-200 space-y-1">
                <div className="text-red-400 font-bold">Verification failed: (0x1A) Security Violation</div>
                <div className="inline-block px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-bold">OK</div>
                <div className="text-slate-400 pt-1 border-t border-white/10">Press any key to perform MOK management (5s)</div>
              </div>
              <p className="text-xs text-slate-300">
                Press <span className="text-white font-bold">Enter</span> on <span className="text-white font-bold">OK</span>, then quickly press <span className="text-white font-bold">any key</span> within 5 seconds.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-black text-white">2. MOK management menu</div>
              <div className="bg-[#0b1324] border border-blue-400/30 rounded-lg p-3 font-mono text-[11px] space-y-1">
                <div className="text-slate-400">Perform MOK management</div>
                <div className="text-slate-400 pl-2">Continue to boot</div>
                <div className="text-slate-400 pl-2">Enroll key from disk</div>
                <div className="bg-blue-600 text-white px-2 py-0.5 rounded font-bold">&gt; Enroll hash from disk</div>
              </div>
              <p className="text-xs text-slate-300">
                Use arrow keys to highlight <span className="text-white font-bold">Enroll hash from disk</span> and press <span className="text-white font-bold">Enter</span>.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-black text-white">3. Select HackBGRT binary</div>
              <div className="bg-[#0b1324] border border-blue-400/30 rounded-lg p-3 font-mono text-[11px] space-y-1">
                <div className="text-slate-300">Your Disk &rarr; EFI/ &rarr; HackBGRT/</div>
                <div className="bg-blue-600 text-white px-2 py-0.5 rounded font-bold">&gt; grubx64.efi</div>
                <div className="text-slate-500 pl-2">splash.bmp · config.txt</div>
              </div>
              <p className="text-xs text-slate-300">
                Open your disk, then <span className="text-white font-bold">EFI/</span> &rarr; <span className="text-white font-bold">HackBGRT/</span> &rarr; select <span className="text-white font-bold">grubx64.efi</span>.
              </p>
            </div>

            {/* Step 4 */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-black text-white">4. Confirm &amp; reboot</div>
              <div className="bg-[#0b1324] border border-blue-400/30 rounded-lg p-3 font-mono text-[11px] space-y-1">
                <div className="text-slate-300">[Enroll MOK] &rarr; <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold">Continue</span></div>
                <div className="text-slate-300">Enroll the key(s)? &rarr; <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold">Yes</span></div>
                <div className="text-slate-300">Finished &rarr; <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold">Reboot</span></div>
              </div>
              <p className="text-xs text-slate-300">
                Select <span className="text-white font-bold">Continue</span>, then <span className="text-white font-bold">Yes</span>, then <span className="text-white font-bold">Reboot</span>.
              </p>
            </div>
          </div>

          <div className="bg-amber-500/10 border border-amber-400/40 rounded-xl p-4 text-center space-y-1">
            <div className="text-base font-black text-amber-300">
              Take a picture of these instructions before restarting
            </div>
            <div className="text-xs font-bold text-slate-200">
              This only has to be done once.
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 bg-black/40">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => onToggleChecked(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
            />
            <span className="text-xs font-bold text-white">I have read the instructions</span>
          </label>
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl text-black text-xs font-semibold tracking-wide transition-all hover:brightness-110"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {checked ? 'Continue to apply' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- ABOUT / ENGINE INFO MODAL ---
const AboutModal = ({ isOpen, onClose, snapshot, serviceConnected }) => {
  const { mounted, closing } = useModalTransition(isOpen, 180);
  if (!mounted) return null;
  const caps = snapshot?.capabilities;
  return (
    <div className={`fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-md ${closing ? 'modal-overlay-exit' : 'modal-overlay'}`} onClick={onClose}>
      <div className={`bg-[rgba(var(--surface-rgb),1)] border border-white/10 rounded-2xl p-8 max-w-lg w-full mx-4 shadow-[0_0_80px_rgba(var(--accent-rgb),0.15)] ${closing ? 'modal-card-exit' : 'modal-card'}`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.1)] border border-[rgba(var(--accent-rgb),0.3)] flex items-center justify-center">
            <Shield size={18} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <div className="text-lg font-black text-white tracking-widest">System Information</div>
            <div className="text-[10px] tracking-widest mt-0.5" style={{ color: 'var(--accent)' }}>Hardware &amp; Firmware Details</div>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white"><X size={15} /></button>
        </div>
        <div className="space-y-2.5 text-[12px] bg-black/40 border border-white/10 rounded-xl p-4 mb-5">
          <div className="flex justify-between"><span className="text-slate-400">Service</span><span className="font-bold text-white">{serviceConnected ? 'Connected (LocalSystem)' : 'Disconnected'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Engine State</span><span className="font-bold" style={{ color: 'var(--accent)' }}>{snapshot?.state || 'Starting'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Model</span><span className="font-bold text-white">{snapshot?.deviceName || 'Detecting...'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">BIOS</span><span className="font-bold text-white">{snapshot?.biosVersion || '—'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">CPU</span><span className="font-bold text-white truncate max-w-[240px]">{snapshot?.cpuName || '—'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">GPU</span><span className="font-bold text-white truncate max-w-[240px]">{snapshot?.gpuName || '—'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Detected Modes</span><span className="font-bold text-white">{caps?.operatingModes?.join(', ') || 'None'}</span></div>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed mb-5">
          Hardware control uses firmware capability probing. Not affiliated with Acer Inc. Fan percentages in Custom mode represent boost over the firmware Auto curve (0% = Auto, 100% = Max).
        </p>
        <button onClick={onClose} className="w-full py-3 rounded-xl text-black text-[12px] font-semibold tracking-widest transition-all hover:brightness-110"
          style={{ backgroundColor: 'var(--accent)' }}>
          Close
        </button>
      </div>
    </div>
  );
};

// --- DEBUG / DIAGNOSTICS WINDOW MODAL ---
const DebugModal = ({
  isOpen,
  onClose,
  snapshot,
  serviceConnected,
  debugInfo,
  logs,
  onRefresh,
  onRetry,
  onInstallService,
  brandOverride = 'auto',
  detectedBrand = 'nitro',
  onBrandOverrideChange,
}) => {
  const [copied, setCopied] = useState(false);
  const { mounted, closing } = useModalTransition(isOpen, 180);
  if (!mounted) return null;
  const caps = snapshot?.capabilities;

  const copyAll = async () => {
    const diagRes = await window.nitro?.getDiagnostics().catch(() => null);
    const report = [
      '=== NITRO HUB DEBUG REPORT ===',
      `Service Connected: ${serviceConnected}`,
      `Engine State: ${snapshot?.state || 'Unknown'}`,
      `Engine Error: ${snapshot?.error || 'None'}`,
      `Last IPC Error: ${debugInfo?.lastError || 'None'}`,
      `Packaged: ${debugInfo?.packaged}`,
      `Install Dir: ${debugInfo?.installDir || '—'}`,
      `Model: ${snapshot?.deviceName || '—'} | BIOS: ${snapshot?.biosVersion || '—'}`,
      `SCM Query:\n${debugInfo?.scmStatus || '—'}`,
      '\n=== LOGS ===',
      ...(logs || []).map(l => `[${l.timestamp}] [${l.level}] [${l.category}] ${l.message}`),
      diagRes?.diagnostics ? `\n=== FIRMWARE DIAGNOSTICS ===\n${diagRes.diagnostics}` : '',
    ].join('\n');
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`fixed inset-0 z-[9999] flex items-center justify-center p-6 bg-black/85 backdrop-blur-md ${closing ? 'modal-overlay-exit' : 'modal-overlay'}`} onClick={onClose}>
      <div className={`bg-[rgba(var(--surface-rgb),1)] border border-white/15 w-full max-w-4xl rounded-2xl shadow-[0_0_80px_rgba(var(--accent-rgb),0.2)] flex flex-col max-h-[88vh] overflow-hidden ${closing ? 'modal-card-exit' : 'modal-card'}`} onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-black text-white tracking-widest flex items-center gap-2">
              <Activity size={18} style={{ color: 'var(--accent)' }} /> Hardware &amp; Service Debugger
            </h3>
            <p className="text-[10px] text-slate-400 font-bold tracking-widest mt-0.5">
              Live SCM, Firmware Probe &amp; Service Logs
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-slate-400 hover:text-white"><X size={16} /></button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-[11px]">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-black/40 border border-white/10 rounded-xl p-4 space-y-1.5">
              <div className="text-[10px] font-black tracking-widest mb-2" style={{ color: 'var(--accent)' }}>Service &amp; Engine</div>
              <div className="flex justify-between"><span className="text-slate-400">TCP Bridge (127.0.0.1:47631)</span><span className={`font-bold ${serviceConnected ? 'text-emerald-400' : 'text-red-400'}`}>{serviceConnected ? 'Connected' : 'Disconnected'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Engine State</span><span className="font-bold text-white">{snapshot?.state || 'Starting'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Packaged App</span><span className="font-bold text-white">{debugInfo?.packaged ? 'Yes' : 'Dev Mode'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Install Dir</span><span className="font-bold text-white truncate max-w-[210px]" title={debugInfo?.installDir}>{debugInfo?.installDir || '—'}</span></div>
              {(snapshot?.error || debugInfo?.lastError) && (
                <div className="mt-2 p-2 rounded bg-red-950/50 border border-red-700/40 text-red-300 text-[10px] break-all">
                  {snapshot?.error || debugInfo?.lastError}
                </div>
              )}
            </div>

            <div className="bg-black/40 border border-white/10 rounded-xl p-4 space-y-1.5">
              <div className="text-[10px] font-black tracking-widest mb-2" style={{ color: 'var(--accent)' }}>Firmware Probe</div>
              <div className="flex justify-between"><span className="text-slate-400">Firmware Present</span><span className="font-bold text-white">{caps ? String(caps.firmwarePresent) : '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Fans Detected</span><span className="font-bold text-white">{caps?.fans?.map(f => f.id).join(', ') || 'None'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Operating Modes</span><span className="font-bold text-white">{caps?.operatingModes?.join(', ') || 'None'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Sensors</span><span className="font-bold text-white truncate max-w-[210px]">{caps?.sensors?.length ?? 0} active</span></div>
              <div className="flex justify-between"><span className="text-slate-400">CoolBoost / MUX / Dust</span><span className="font-bold text-white">{caps ? `${caps.coolBoost}/${caps.gpuModeSwitch}/${caps.dustDefender}` : '—'}</span></div>
            </div>
          </div>

          <div className="bg-black/40 border border-white/10 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-black tracking-widest" style={{ color: 'var(--accent)' }}>Hardware Brand Logo (Test Switcher)</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Detected: <span className="text-white font-bold uppercase">{detectedBrand}</span> · Switch between Nitro and Predator logo on Home and Startup screens.
              </div>
            </div>
            <div className="inline-flex rounded-lg border border-white/10 bg-black/60 p-1 gap-1 shrink-0">
              {[
                { id: 'auto', label: 'Auto' },
                { id: 'nitro', label: 'Nitro' },
                { id: 'predator', label: 'Predator' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onBrandOverrideChange?.(opt.id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium tracking-wider transition-all ${
                    brandOverride === opt.id
                      ? 'bg-[rgba(var(--accent-rgb),0.2)] border border-[var(--accent)] text-white'
                      : 'border border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-black/40 border border-white/10 rounded-xl p-4">
            <div className="text-[10px] font-black tracking-widest mb-1.5" style={{ color: 'var(--accent)' }}>Windows SCM Status (sc.exe query NitroHubService)</div>
            <pre className="text-[10px] text-slate-300 font-mono whitespace-pre-wrap">{debugInfo?.scmStatus || 'Querying...'}</pre>
          </div>

          <div className="bg-black/60 border border-white/10 rounded-xl p-4">
            <div className="text-[10px] font-black tracking-widest mb-2" style={{ color: 'var(--accent)' }}>Live Logs ({logs?.length || 0})</div>
            <div className="max-h-56 overflow-y-auto font-mono text-[10px] space-y-1">
              {(!logs || logs.length === 0) ? (
                <div className="text-slate-500">No logs captured yet.</div>
              ) : logs.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-slate-500 shrink-0">{l.timestamp}</span>
                  <span className={`shrink-0 font-bold ${l.level === 'Error' || l.level === 'Critical' ? 'text-red-400' : l.level === 'Warning' ? 'text-amber-400' : 'text-cyan-400'}`}>[{l.level}]</span>
                  <span className="text-slate-400 shrink-0">[{l.category}]</span>
                  <span className="text-white/90 break-all">{l.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 flex items-center gap-3">
          <button onClick={onInstallService} className="px-4 py-2 rounded-lg bg-[rgba(var(--accent-rgb),0.15)] border border-[var(--accent)] text-white text-xs font-semibold tracking-widest hover:brightness-110">
            Install / Repair Service
          </button>
          <button onClick={onRetry} className="px-4 py-2 rounded-lg bg-white/5 border border-white/15 text-slate-200 text-xs font-medium tracking-widest hover:bg-white/10">
            Retry Service
          </button>
          <button onClick={onRefresh} className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-slate-400 hover:text-white text-xs font-medium tracking-widest">
            Refresh
          </button>
          <button onClick={copyAll} className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold tracking-widest flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
            <Copy size={12} /> {copied ? 'Copied!' : 'Copy Full Report'}
          </button>
          <div className="flex-1" />
          <button onClick={onClose} className="px-6 py-2 rounded-lg text-black text-xs font-semibold tracking-widest hover:brightness-110" style={{ backgroundColor: 'var(--accent)' }}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// --- NAV TAB ---
const NavTab = ({ id, label, activeTab, onSelect }) => (
  <button
    onClick={() => onSelect(id)}
    className={`px-4 py-4 text-[12px] font-medium tracking-wider transition-colors duration-150 relative whitespace-nowrap ${
      activeTab === id ? 'text-white' : 'text-slate-400 hover:text-slate-200'
    }`}
  >
    {label}
    <div
      className="absolute bottom-0 left-0 right-0 h-[2px] origin-left"
      style={{
        backgroundColor: 'var(--accent)',
        boxShadow: activeTab === id ? '0 0 12px var(--accent)' : 'none',
        transform: activeTab === id ? 'scaleX(1)' : 'scaleX(0)',
        transition: 'transform 180ms cubic-bezier(0.4,0,0.2,1)',
      }}
    />
  </button>
);

const DEFAULT_LIGHTING = {
  effect: 'Static',
  brightness: 100,
  speed: 5,
  direction: 'Right',
  effectColor: '#00e5ff',
  randomColor: false,
  zones: [
    { on: true, color: '#00e5ff' },
    { on: true, color: '#00e5ff' },
    { on: true, color: '#00e5ff' },
    { on: true, color: '#00e5ff' },
  ],
};

const ZONE_NAMES = ['Left', 'Center', 'Right', 'Numpad'];

const App = () => {
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setSplashFading(true), 1700);
    const t2 = setTimeout(() => setSplashVisible(false), 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const [accentColor, setAccentColor] = useState(() => localStorage.getItem('nitro-accent-color') || '#00e5ff');
  const [scenarioAdaptive, setScenarioAdaptive] = useState(() => {
    try { return localStorage.getItem('nitro-scenario-theme') === 'true'; } catch { return false; }
  });
  const [cyberAccent, setCyberAccent] = useState(() => {
    try { return localStorage.getItem('nitro-cyber-accent') || '#fcee09'; } catch { return '#fcee09'; }
  });
  const cyberAccentRgb = useMemo(() => hexToRgbTuple(cyberAccent), [cyberAccent]);
  const [uiTheme, setUiTheme] = useState(() => {
    try { return localStorage.getItem('nitro-ui-theme') || 'default'; } catch { return 'default'; }
  });
  const [overlayThemeOverride, setOverlayThemeOverride] = useState(() => {
    try { return localStorage.getItem('nitro-overlay-theme') || 'match'; } catch { return 'match'; }
  });
  const [customThemeMixes, setCustomThemeMixes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nitro-custom-theme-mixes') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [activeMixId, setActiveMixId] = useState(() => {
    try { return localStorage.getItem('nitro-active-mix-id') || null; } catch { return null; }
  });
  const [isThemeMixOpen, setIsThemeMixOpen] = useState(false);
  const [editingMixId, setEditingMixId] = useState(null);
  const [mixName, setMixName] = useState('');
  const [mixAppTheme, setMixAppTheme] = useState('default');
  const [mixOverlayTheme, setMixOverlayTheme] = useState('match');
  const [installedCustomThemes, setInstalledCustomThemes] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('nitro-installed-themes-cache') || '[]');
      return Array.isArray(cached) ? cached : [];
    } catch {
      return [];
    }
  });
  const [customThemeAccents, setCustomThemeAccents] = useState(() => {
    try { return JSON.parse(localStorage.getItem('nitro-custom-theme-accents') || '{}') || {}; } catch { return {}; }
  });
  const [themesSubTab, setThemesSubTab] = useState('installed');
  const [browseThemes, setBrowseThemes] = useState([]);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState(null);
  const [browseFilter, setBrowseFilter] = useState('newest');
  const [downloadingThemeId, setDownloadingThemeId] = useState(null);

  const isCyberpunk = uiTheme === 'cyberpunk';
  const activeCustomTheme = useMemo(() => {
    if (uiTheme === 'default' || uiTheme === 'cyberpunk') return null;
    return installedCustomThemes.find(t => t.id === uiTheme) || null;
  }, [uiTheme, installedCustomThemes]);

  const compareThemeVersions = (a, b) => {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
  };

  useEffect(() => {
    window.electron?.invoke('themes:list-installed')
      .then((res) => {
        if (res?.ok && Array.isArray(res.themes)) {
          setInstalledCustomThemes(res.themes);
          try { localStorage.setItem('nitro-installed-themes-cache', JSON.stringify(res.themes)); } catch {}
          if (uiTheme !== 'default' && uiTheme !== 'cyberpunk' && !res.themes.some(t => t.id === uiTheme)) {
            try { localStorage.setItem('nitro-ui-theme', 'default'); } catch {}
            setUiTheme('default');
          }
        }
      })
      .catch(() => {});
  }, []);

  const THEMES_REPO_BASE = 'https://raw.githubusercontent.com/abhi0-tech/nitro-hub-themes/main';

  const fetchBrowseThemes = async () => {
    setBrowseLoading(true);
    setBrowseError(null);
    try {
      if (window.electron?.invoke) {
        const res = await window.electron.invoke('themes:browse');
        if (res?.ok) {
          setBrowseThemes(res.themes || []);
        } else {
          setBrowseThemes([]);
          setBrowseError(res?.error || 'Could not reach GitHub themes catalog.');
        }
      } else {
        const res = await fetch(`${THEMES_REPO_BASE}/catalog.json`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const list = Array.isArray(data) ? data : (Array.isArray(data?.themes) ? data.themes : []);
        const themes = list
          .filter(t => t && t.id && t.id !== 'default' && t.id !== 'cyberpunk')
          .map(t => ({ ...t, id: String(t.id).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') }));
        setBrowseThemes(themes);
      }
    } catch (err) {
      setBrowseThemes([]);
      setBrowseError(err?.message || 'Failed to fetch themes.');
    } finally {
      setBrowseLoading(false);
    }
  };

  const handleDownloadTheme = async (theme) => {
    if (!theme?.id) return;
    setDownloadingThemeId(theme.id);
    try {
      if (window.electron?.invoke) {
        const res = await window.electron.invoke('themes:download', { theme });
        if (res?.ok && Array.isArray(res.installed)) {
          setInstalledCustomThemes(res.installed);
          try { localStorage.setItem('nitro-installed-themes-cache', JSON.stringify(res.installed)); } catch {}
          setNotice({ type: 'success', text: `Theme "${theme.name || theme.id}" downloaded for offline use.` });
        } else {
          setNotice({ type: 'error', text: res?.error || 'Failed to download theme.' });
        }
      } else {
        const safeId = String(theme.id).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
        let meta = { ...theme, id: safeId };
        try {
          const jsonRes = await fetch(`${THEMES_REPO_BASE}/themes/${safeId}/theme.json`, { cache: 'no-store' });
          if (jsonRes.ok) {
            const fetchedMeta = await jsonRes.json();
            if (fetchedMeta && typeof fetchedMeta === 'object') meta = { ...meta, ...fetchedMeta, id: safeId };
          }
        } catch {}
        let cssText = typeof meta.css === 'string' ? meta.css : '';
        try {
          const cssRes = await fetch(`${THEMES_REPO_BASE}/themes/${safeId}/theme.css`, { cache: 'no-store' });
          if (cssRes.ok) cssText = await cssRes.text();
        } catch {}
        const saved = { ...meta, css: cssText, installed: true, builtIn: false, installedAt: new Date().toISOString() };
        setInstalledCustomThemes(prev => {
          const next = [...prev.filter(t => t.id !== safeId), saved];
          try { localStorage.setItem('nitro-installed-themes-cache', JSON.stringify(next)); } catch {}
          return next;
        });
        setNotice({ type: 'success', text: `Theme "${theme.name || theme.id}" downloaded for offline use.` });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Failed to download theme.' });
    } finally {
      setDownloadingThemeId(null);
    }
  };

  const handleDeleteTheme = async (theme) => {
    if (!theme?.id) return;
    try {
      if (window.electron?.invoke) {
        const res = await window.electron.invoke('themes:delete', theme.id);
        if (res?.ok && Array.isArray(res.installed)) {
          setInstalledCustomThemes(res.installed);
          try { localStorage.setItem('nitro-installed-themes-cache', JSON.stringify(res.installed)); } catch {}
          if (uiTheme === theme.id) {
            try { localStorage.setItem('nitro-ui-theme', 'default'); } catch {}
            window.location.reload();
          }
        }
      } else {
        setInstalledCustomThemes(prev => {
          const next = prev.filter(t => t.id !== theme.id);
          try { localStorage.setItem('nitro-installed-themes-cache', JSON.stringify(next)); } catch {}
          return next;
        });
        if (uiTheme === theme.id) {
          try { localStorage.setItem('nitro-ui-theme', 'default'); } catch {}
          window.location.reload();
        }
      }
    } catch {}
  };

  const handleCustomAccentChange = (themeId, hex) => {
    setCustomThemeAccents(prev => {
      const next = { ...prev, [themeId]: hex };
      try { localStorage.setItem('nitro-custom-theme-accents', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handleCyberAccentChange = (hex) => {
    setCyberAccent(hex);
    try { localStorage.setItem('nitro-cyber-accent', hex); } catch {}
  };

  const handleUiThemeChange = (nextTheme) => {
    if (nextTheme === uiTheme && !activeMixId) return;
    try {
      localStorage.setItem('nitro-ui-theme', nextTheme);
      localStorage.removeItem('nitro-active-mix-id');
      localStorage.setItem('nitro-overlay-theme', 'match');
    } catch {}
    setActiveMixId(null);
    setOverlayThemeOverride('match');
    if (nextTheme !== uiTheme) {
      window.location.reload();
    }
  };

  const handleApplyMix = (mix) => {
    if (!mix) return;
    try {
      localStorage.setItem('nitro-active-mix-id', mix.id);
      localStorage.setItem('nitro-overlay-theme', mix.overlayThemeId || 'match');
      if (mix.appThemeId) localStorage.setItem('nitro-ui-theme', mix.appThemeId);
    } catch {}
    window.location.reload();
  };

  const handleDeleteMix = (mixId) => {
    setCustomThemeMixes(prev => {
      const next = prev.filter(m => m.id !== mixId);
      try { localStorage.setItem('nitro-custom-theme-mixes', JSON.stringify(next)); } catch {}
      return next;
    });
    if (activeMixId === mixId) {
      try {
        localStorage.removeItem('nitro-active-mix-id');
        localStorage.setItem('nitro-overlay-theme', 'match');
      } catch {}
      setActiveMixId(null);
      setOverlayThemeOverride('match');
    }
  };

  const handleAccentChange = (hex) => {
    setAccentColor(hex);
    localStorage.setItem('nitro-accent-color', hex);
  };

  const handleScenarioAdaptiveChange = (enabled) => {
    setScenarioAdaptive(enabled);
    try { localStorage.setItem('nitro-scenario-theme', String(enabled)); } catch {}
  };

  const [activeTab, setActiveTab] = useState('home');
  const [hoveredThemeId, setHoveredThemeId] = useState(null);
  const [sidebarDrop, setSidebarDrop] = useState(null);
  const [isCurveEditorOpen, setIsCurveEditorOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isClosePromptOpen, setIsClosePromptOpen] = useState(false);
  const [showDebugButton, setShowDebugButton] = useState(() => {
    try { return localStorage.getItem('nitro-show-debug-btn') === 'true'; } catch { return false; }
  });
  const [debugShortcut, setDebugShortcut] = useState(() => {
    try { return localStorage.getItem('nitro-debug-shortcut') || 'Shift+F12'; } catch { return 'Shift+F12'; }
  });
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [closeBehavior, setCloseBehavior] = useState(() => {
    try { return localStorage.getItem('nitro-close-behavior') || 'ask'; } catch { return 'ask'; }
  });
  const [debugInfo, setDebugInfo] = useState(null);
  const [debugLogs, setDebugLogs] = useState([]);
  const [modelCatalog, setModelCatalog] = useState([]);

  // Hardware engine state
  const [serviceConnected, setServiceConnected] = useState(false);
  const [snapshot, setSnapshot] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [notice, setNotice] = useState(null);
  const [usageHistory, setUsageHistory] = useState({
    cpu: Array(60).fill(0),
    gpu: Array(60).fill(0),
  });
  const [telemetryWindow, setTelemetryWindow] = useState('60s');
  const [diagnosticsCopied, setDiagnosticsCopied] = useState(false);

  const [profile, setProfile] = useState({
    mode: 'Auto',
    operatingMode: (() => {
      try { return localStorage.getItem('nitro-last-operating-mode') || 'Balanced'; } catch { return 'Balanced'; }
    })(),
    batteryOperatingMode: null,
    coolBoost: null,
    fanTable: null,
    manual: {
      Cpu: { percent: 30, useCurve: false },
      Gpu: { percent: 30, useCurve: false },
    },
    curves: {
      Cpu: { curve: { points: DEFAULT_CPU_CURVE } },
      Gpu: { curve: { points: DEFAULT_GPU_CURVE } },
    },
  });
  const [lightingConfig, setLightingConfig] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nitro-kb-lighting') || 'null');
      if (saved?.devices && Object.keys(saved.devices).length > 0) return saved;
    } catch {}
    return { devices: { Keyboard: DEFAULT_LIGHTING } };
  });
  const [speedByEffect, setSpeedByEffect] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('nitro-rgb-speeds') || '{}');
    } catch {
      return {};
    }
  });
  const [keyboardSettings, setKeyboardSettings] = useState({});
  const [powerSettings, setPowerSettings] = useState({});
  const [syncAll, setSyncAll] = useState(false);
  const [rgbPanelTab, setRgbPanelTab] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nitro-kb-lighting') || 'null');
      const dev = saved?.devices ? Object.values(saved.devices)[0] : null;
      return dev?.effect && dev.effect !== 'Static' ? 'animated' : 'static';
    } catch {
      return 'static';
    }
  });
  const [lastAnimatedEffect, setLastAnimatedEffect] = useState(() => {
    try { return localStorage.getItem('nitro-last-animated-effect') || 'Wave'; } catch { return 'Wave'; }
  });
  const customEffectActiveRef = useRef((() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nitro-kb-lighting') || 'null');
      const dev = saved?.devices ? Object.values(saved.devices)[0] : null;
      return Boolean(dev?.effect && CUSTOM_SOFTWARE_EFFECTS.has(dev.effect));
    } catch {
      return false;
    }
  })());
  const [autoStartEnabled, setAutoStartEnabled] = useState(true);
  const [senseKeyOverride, setSenseKeyOverride] = useState(false);
  const [modeSwitchHotkeyEnabled, setModeSwitchHotkeyEnabled] = useState(true);
  const [lockKeysOsdEnabled, setLockKeysOsdEnabled] = useState(true);
  const [senseKeySingleAction, setSenseKeySingleAction] = useState('open');
  const [refreshRateConfig, setRefreshRateConfig] = useState({ enabled: false, batteryRefreshHz: 60, currentHz: null, supportedHz: [] });
  const [bluelightConfig, setBluelightConfig] = useState({ enabled: false, level: 35 });
  const [cpuBoostDisabled, setCpuBoostDisabled] = useState(false);
  const [appProfiles, setAppProfiles] = useState(() => {
    if (typeof window !== 'undefined' && !window.electron) {
      return [
        {
          exe: 'Cyberpunk2077.exe',
          exePath: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe',
          name: 'Cyberpunk 2077',
          launcher: 'Steam',
          coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/library_600x900.jpg',
          fallbackCoverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg',
          operatingMode: 'Performance',
          fanMode: 'Custom',
          manual: { Cpu: { percent: 70, useCurve: false }, Gpu: { percent: 80, useCurve: false } },
          curves: { Cpu: { curve: { points: DEFAULT_CPU_CURVE } }, Gpu: { curve: { points: DEFAULT_GPU_CURVE } } },
          enabled: true,
        },
        {
          exe: 'Phasmophobia.exe',
          exePath: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Phasmophobia\\Phasmophobia.exe',
          name: 'Phasmophobia',
          launcher: 'Steam',
          coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/739630/library_600x900.jpg',
          fallbackCoverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/739630/header.jpg',
          operatingMode: 'Performance',
          fanMode: 'Auto',
          manual: { Cpu: { percent: 50, useCurve: false }, Gpu: { percent: 50, useCurve: false } },
          curves: { Cpu: { curve: { points: DEFAULT_CPU_CURVE } }, Gpu: { curve: { points: DEFAULT_GPU_CURVE } } },
          enabled: true,
        },
      ];
    }
    return [];
  });
  const [activeAppProfile, setActiveAppProfile] = useState(null);
  const [runningApps, setRunningApps] = useState([]);
  const [showRunningPicker, setShowRunningPicker] = useState(false);
  const [scannedGames, setScannedGames] = useState([]);
  const [scanningGames, setScanningGames] = useState(false);
  const [showScannedPicker, setShowScannedPicker] = useState(false);
  const [profileSelectMode, setProfileSelectMode] = useState(false);
  const [selectedProfileExes, setSelectedProfileExes] = useState([]);
  const [curveTargetExe, setCurveTargetExe] = useState(null);
  const [brandOverride, setBrandOverride] = useState(() => {
    try { return localStorage.getItem('nitro-brand-override') || 'auto'; } catch { return 'auto'; }
  });
  const [systemSpecs, setSystemSpecs] = useState(null);

  // Component Health / Checkup state
  const [healthBattery, setHealthBattery] = useState(null);
  const [healthStorageRam, setHealthStorageRam] = useState(null);
  const [healthTimestamps, setHealthTimestamps] = useState({ battery: null, disks: {}, ram: null, calibration: null });
  const [healthChecking, setHealthChecking] = useState({ all: false, battery: false, diskId: null, ram: false, cleanup: false });
  const [batteryUsageOpen, setBatteryUsageOpen] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [calibrationState, setCalibrationState] = useState({ running: false, statusText: null, error: null });
  const [calibrationInfoOpen, setCalibrationInfoOpen] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState(null);
  useEffect(() => {
    if (!cleanupNotice) return;
    const timer = setTimeout(() => setCleanupNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [cleanupNotice]);
  const [cleanupSettingsOpen, setCleanupSettingsOpen] = useState(false);
  const [cleanupOptions, setCleanupOptions] = useState({
    userTemp: true,
    windowsTemp: true,
    shaderCache: false,
    recycleBin: false,
  });

  // Windows Update & Nitro Hub Update & HackBGRT state
  const [wuStatus, setWuStatus] = useState('idle');
  const [wuResult, setWuResult] = useState(null);
  const [gpuModeStatus, setGpuModeStatus] = useState({ applying: false, pendingRestartMode: null, error: null });
  const [appUpdate, setAppUpdate] = useState({ checking: false, result: null });
  const [hackbgrtInfo, setHackbgrtInfo] = useState(null);
  const [hackbgrtUpdate, setHackbgrtUpdate] = useState({ checking: false, currentVersion: '2.6.0' });
  const [bootFile, setBootFile] = useState(null);
  const [bootPreview, setBootPreview] = useState(null);
  const [bootStatus, setBootStatus] = useState('idle');
  const [bootMsg, setBootMsg] = useState('');
  const [isBootInstructionsOpen, setIsBootInstructionsOpen] = useState(false);
  const [bootInstructionsRead, setBootInstructionsRead] = useState(false);
  const [bootRestartNotice, setBootRestartNotice] = useState(false);
  const bootInputRef = useRef(null);
  const [hackbgrtMissing, setHackbgrtMissing] = useState(false);
  const [hackbgrtInstallStatus, setHackbgrtInstallStatus] = useState('idle');
  const [hackbgrtInstallMsg, setHackbgrtInstallMsg] = useState('');
  const [bootCustomEnabled, setBootCustomEnabled] = useState(() => {
    try { return localStorage.getItem('nitro-boot-custom-enabled') === 'true'; } catch { return false; }
  });
  const [bootBitlockerBlocked, setBootBitlockerBlocked] = useState(false);
  const [hackbgrtUninstallStatus, setHackbgrtUninstallStatus] = useState('idle');
  const [hackbgrtUninstallMsg, setHackbgrtUninstallMsg] = useState('');

  const lightingDebounceRef = useRef(null);

  const refreshHackbgrtStatus = () => {
    window.electron?.invoke('hackbgrt-status')
      .then(res => { if (res) setHackbgrtInfo(res); })
      .catch(() => {});
  };

  const checkHackbgrtUpdate = async () => {
    setHackbgrtUpdate(prev => ({ ...prev, checking: true, error: null }));
    try {
      const res = await window.electron?.invoke('hackbgrt-check-update');
      if (res) setHackbgrtUpdate({ ...res, checking: false });
      else setHackbgrtUpdate(prev => ({ ...prev, checking: false }));
    } catch {
      setHackbgrtUpdate(prev => ({ ...prev, checking: false, ok: false, error: 'Could not check for HackBGRT updates. (Error NH-BGRT04)' }));
    }
  };

  useEffect(() => {
    fetch('./models/catalog.json')
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setModelCatalog(data); })
      .catch(() => {});
    refreshHackbgrtStatus();
    checkHackbgrtUpdate();
    window.electron?.invoke('get-system-specs')
      .then(res => { if (res) setSystemSpecs(res); })
      .catch(() => {});
    window.electron?.invoke('get-auto-start')
      .then(res => { if (res && typeof res.openAtLogin === 'boolean') setAutoStartEnabled(res.openAtLogin); })
      .catch(() => {});
    window.electron?.invoke('get-sense-key-override')
      .then(res => { if (res && typeof res.enabled === 'boolean') setSenseKeyOverride(res.enabled); })
      .catch(() => {});
    window.electron?.invoke('get-hotkey-config')
      .then(res => {
        if (res?.ok) {
          if (typeof res.modeSwitchHotkeyEnabled === 'boolean') setModeSwitchHotkeyEnabled(res.modeSwitchHotkeyEnabled);
          if (typeof res.lockKeysOsdEnabled === 'boolean') setLockKeysOsdEnabled(res.lockKeysOsdEnabled);
          if (res.senseKeySingleAction === 'cycle' || res.senseKeySingleAction === 'open') setSenseKeySingleAction(res.senseKeySingleAction);
        }
      })
      .catch(() => {});
    window.electron?.invoke('get-refresh-rate-config')
      .then(res => { if (res) setRefreshRateConfig(res); })
      .catch(() => {});
    window.electron?.invoke('get-bluelight-config')
      .then(res => { if (res && typeof res.enabled === 'boolean') setBluelightConfig({ enabled: res.enabled, level: res.level ?? 35 }); })
      .catch(() => {});
    window.electron?.invoke('get-cpu-boost-config')
      .then(res => { if (res && typeof res.disabled === 'boolean') setCpuBoostDisabled(res.disabled); })
      .catch(() => {});
    window.electron?.invoke('get-app-profiles')
      .then(res => {
        if (res?.profiles) setAppProfiles(res.profiles);
        if (res?.activeExe) setActiveAppProfile({ exe: res.activeExe, name: res.activeExe });
      })
      .catch(() => {});
    const unsubAppUpdate = window.electron?.onAppUpdate?.((res) => {
      if (res) setAppUpdate({ checking: false, result: res });
    });
    const unsubActiveApp = window.electron?.onActiveAppProfile?.((info) => {
      setActiveAppProfile(info || null);
    });
    const unsubProfilesUpdated = window.electron?.onAppProfilesUpdated?.((list) => {
      if (Array.isArray(list)) setAppProfiles(list);
    });
    return () => {
      if (typeof unsubAppUpdate === 'function') unsubAppUpdate();
      if (typeof unsubActiveApp === 'function') unsubActiveApp();
      if (typeof unsubProfilesUpdated === 'function') unsubProfilesUpdated();
    };
  }, []);

  useEffect(() => {
    if (!bootRestartNotice) return undefined;
    const t = setTimeout(() => setBootRestartNotice(false), 7000);
    return () => clearTimeout(t);
  }, [bootRestartNotice]);

  useEffect(() => {
    if (serviceConnected) {
      refreshHackbgrtStatus();
    }
  }, [serviceConnected]);

  const applySnapshotToState = (snap) => {
    if (!snap) return;
    setSnapshot(snap);
    if (snap.latest) setTelemetry(prev => ({ ...prev, ...snap.latest }));
    if (snap.settings?.profile) {
      setProfile(prev => ({ ...prev, ...snap.settings.profile }));
    }
    if (!customEffectActiveRef.current) {
      const incoming = (snap.settings?.lighting?.devices && Object.keys(snap.settings.lighting.devices).length > 0)
        ? snap.settings.lighting
        : (snap.lighting && Object.keys(snap.lighting).length > 0 ? { devices: snap.lighting } : null);
      if (incoming) {
        setLightingConfig(incoming);
        const firstDev = Object.values(incoming.devices || {})[0];
        if (firstDev?.effect) {
          setRgbPanelTab(firstDev.effect === 'Static' ? 'static' : 'animated');
          if (firstDev.effect !== 'Static') setLastAnimatedEffect(firstDev.effect);
        }
      }
    }
    if (snap.settings?.keyboard) setKeyboardSettings(snap.settings.keyboard);
    if (snap.settings?.power) setPowerSettings(snap.settings.power);
  };

  useEffect(() => {
    const api = window.nitro;
    if (!api) {
      // Browser dev-server demo telemetry (only active when running Vite outside Electron)
      setServiceConnected(true);
      setSnapshot({
        state: 'Ready',
        model: 'Nitro AN515-58 (Dev Demo)',
        capabilities: {
          operatingModes: ['Quiet', 'Balanced', 'Performance'],
          coolBoost: true,
          fanTable: true,
          dustDefender: true,
          gpuModeSwitch: true,
          keyboard: { rgbBacklight: true, fnLock: true },
          lights: [
            {
              id: 'Keyboard',
              zones: 4,
              effects: [
                { effect: 'Static' },
                { effect: 'Breathing' },
                { effect: 'Neon' },
                { effect: 'Wave' },
                { effect: 'Shifting' },
                { effect: 'Zoom' },
                { effect: 'Meteor' },
                { effect: 'Twinkling' },
              ],
            },
          ],
        },
        firmware: {
          operatingMode: 'Performance',
          gpuMode: 'Hybrid',
          chargeLimit: true,
          usbCharging: { on: true, floor: 30 },
        },
      });
      let tick = 0;
      const emitDemo = () => {
        tick += 1;
        const p = demoProfileRef.current;
        const opMode = p?.operatingMode || 'Balanced';
        const fMode = p?.mode || 'Auto';
        const wave = Math.sin(tick * 0.7);
        const modeBase = opMode === 'Quiet' ? 2100 : opMode === 'Performance' ? 3700 : 2850;
        const calcFan = (id) => {
          if (fMode === 'Max') return { rpm: Math.round(5750 + wave * 120), boost: 100 };
          if (fMode === 'Custom') {
            const pct = Number(p?.manual?.[id]?.percent ?? 50);
            return { rpm: Math.round(1800 + (pct / 100) * 4000 + wave * 80), boost: pct };
          }
          const rpm = Math.round(modeBase + (id === 'Gpu' ? 250 : 0) + wave * 280);
          return { rpm, boost: Math.min(100, Math.round((rpm / 6000) * 100)) };
        };
        const cpuFan = calcFan('Cpu');
        const gpuFan = calcFan('Gpu');
        const cpuBase = opMode === 'Performance' ? 54 : opMode === 'Quiet' ? 22 : 38;
        const gpuBase = opMode === 'Performance' ? 66 : opMode === 'Quiet' ? 18 : 44;
        const cpuLoadVal = Math.max(4, Math.min(98, Math.round(cpuBase + (Math.random() - 0.5) * 26)));
        const gpuLoadVal = Math.max(4, Math.min(98, Math.round(gpuBase + (Math.random() - 0.5) * 24)));
        setTelemetry({
          onAcPower: true,
          powerLimit: 'None',
          controlConfirmed: true,
          requestedMode: fMode,
          effectiveMode: fMode,
          operatingMode: opMode,
          cpuLoad: cpuLoadVal,
          gpuLoad: gpuLoadVal,
          ramUsage: 48,
          cpuMhz: opMode === 'Quiet' ? 2800 : opMode === 'Performance' ? 4450 : 3700,
          gpuMhz: opMode === 'Quiet' ? 1150 : opMode === 'Performance' ? 2150 : 1680,
          gpuAsleep: false,
          cpuTemperature: Math.round((opMode === 'Performance' ? 68 : opMode === 'Quiet' ? 52 : 60) + wave * 3),
          gpuTemperature: Math.round((opMode === 'Performance' ? 63 : opMode === 'Quiet' ? 47 : 55) - wave * 2),
          systemTemperature: 41,
          fans: [
            { id: 'Cpu', rpm: cpuFan.rpm, boostPercent: cpuFan.boost },
            { id: 'Gpu', rpm: gpuFan.rpm, boostPercent: gpuFan.boost },
          ],
        });
        setUsageHistory(prev => ({
          cpu: [...prev.cpu, cpuLoadVal].slice(-300),
          gpu: [...prev.gpu, gpuLoadVal].slice(-300),
        }));
      };
      emitDemo();
      const demoTimer = setInterval(emitDemo, 1200);
      return () => clearInterval(demoTimer);
    }

    api.getSnapshot().then(res => {
      if (res?.ok && res.snapshot) {
        setServiceConnected(true);
        applySnapshotToState(res.snapshot);
      }
    }).catch(() => {});

    const unsubStatus = api.onServiceStatus(st => setServiceConnected(Boolean(st?.connected)));
    const unsubLogsInit = api.onLogsInit?.(logs => {
      if (Array.isArray(logs)) setDebugLogs(logs);
    });
    const unsubLog = api.onLog?.(entry => {
      if (entry) setDebugLogs(prev => [...prev, entry].slice(-250));
    });
    const unsubSnap = api.onSnapshot(snap => {
      setServiceConnected(true);
      applySnapshotToState(snap);
    });
    const unsubSettings = api.onSettings(settings => {
      if (settings?.profile) setProfile(prev => ({ ...prev, ...settings.profile }));
      if (settings?.lighting && !customEffectActiveRef.current) setLightingConfig(settings.lighting);
      if (settings?.keyboard) setKeyboardSettings(settings.keyboard);
      if (settings?.power) setPowerSettings(settings.power);
    });
    const unsubNotice = api.onNotice(n => {
      setNotice(n);
      if (n?.kind === 'CalibrationFinished') {
        setCalibrationState({ running: false, statusText: 'Battery calibration completed.', error: null });
      } else if (n?.kind === 'CalibrationInterrupted') {
        setCalibrationState({ running: false, statusText: null, error: 'Calibration interrupted (sleep or shutdown).' });
      } else if (n?.kind === 'CalibrationStoppedUnplugged') {
        setCalibrationState({ running: false, statusText: null, error: 'Calibration stopped: AC adapter unplugged.' });
      }
      setTimeout(() => setNotice(prev => (prev === n ? null : prev)), 5000);
    });
    const unsubTelemetry = api.onTelemetry(t => {
      if (!t) return;
      setServiceConnected(true);
      setTelemetry(t);
      setUsageHistory(prev => ({
        cpu: [...prev.cpu, Math.round(t.cpuLoad || 0)].slice(-300),
        gpu: [...prev.gpu, Math.round(t.gpuLoad || 0)].slice(-300),
      }));
    });

    return () => {
      unsubStatus?.();
      unsubLogsInit?.();
      unsubLog?.();
      unsubSnap?.();
      unsubSettings?.();
      unsubNotice?.();
      unsubTelemetry?.();
    };
  }, []);

  // --- Derived capabilities & telemetry ---
  const caps = snapshot?.capabilities;
  const supportedModes = caps?.operatingModes?.length
    ? caps.operatingModes
    : ['Quiet', 'Balanced', 'Performance'];

  const powerLimit = telemetry?.powerLimit || 'None';
  const allowedModes = useMemo(() => {
    if (powerLimit === 'None') return supportedModes;
    if (powerLimit === 'Battery') return supportedModes.filter(m => ['Eco', 'Quiet', 'Balanced'].includes(m));
    return supportedModes.filter(m => ['Quiet', 'Balanced'].includes(m));
  }, [supportedModes, powerLimit]);

  const activeOperatingMode = telemetry?.operatingMode || profile.operatingMode || 'Balanced';
  const activeModeMeta = OPERATING_MODE_META[activeOperatingMode] || OPERATING_MODE_META.Balanced;

  // Scenario-driven palette: the default theme follows Quiet/Eco (green),
  // Balanced (blue), Performance/Turbo (red), matching the Nitro logo.
  const scenarioPalette = getScenarioPalette(activeOperatingMode);
  const scenarioThemeActive = !isCyberpunk && !activeCustomTheme && scenarioAdaptive;
  const defaultThemeAccent = scenarioAdaptive ? scenarioPalette.accent : accentColor;
  const defaultThemeSecondary = scenarioAdaptive ? scenarioPalette.secondary : accentColor;
  const defaultThemeBg = scenarioAdaptive ? scenarioPalette.bg : '#030508';
  const effectiveAccent = isCyberpunk
    ? cyberAccent
    : (activeCustomTheme
        ? (customThemeAccents[activeCustomTheme.id] || activeCustomTheme.accent || '#00e5ff')
        : defaultThemeAccent);
  const effectiveAccentRgb = hexToRgbTuple(effectiveAccent);
  const effectiveBg = isCyberpunk ? '#040406' : (activeCustomTheme?.bg || defaultThemeBg);
  const effectiveSurfaceRgb = scenarioThemeActive ? scenarioPalette.surfaceRgb : '7, 11, 18';
  const effectiveSecondaryAccent = isCyberpunk
    ? '#ff003c'
    : (activeCustomTheme?.secondaryAccent || (scenarioThemeActive ? scenarioPalette.secondary : effectiveAccent));

  useEffect(() => {
    const resolvedId = overlayThemeOverride === 'match' ? uiTheme : overlayThemeOverride;
    let payload;
    if (resolvedId === 'cyberpunk') {
      payload = {
        uiTheme: 'cyberpunk',
        accent: cyberAccent,
        secondaryAccent: '#ff003c',
        isCyberpunk: true,
        isGlitch: true,
        isMono: true,
        isSquare: true,
      };
    } else if (resolvedId === 'default') {
      payload = {
        uiTheme: 'default',
        accent: defaultThemeAccent,
        secondaryAccent: defaultThemeSecondary,
        isCyberpunk: false,
        isGlitch: false,
        isMono: false,
        isSquare: false,
      };
    } else {
      const customOverlay = installedCustomThemes.find(t => t.id === resolvedId);
      if (customOverlay) {
        const cAccent = customThemeAccents[customOverlay.id] || customOverlay.accent || '#00e5ff';
        payload = {
          uiTheme: customOverlay.id,
          accent: cAccent,
          secondaryAccent: customOverlay.secondaryAccent || cAccent,
          isCyberpunk: false,
          isGlitch: customOverlay.logoEffect === 'glitch',
          isMono: customOverlay.font === 'mono',
          isSquare: customOverlay.radius === 'square',
        };
      } else {
        payload = {
          uiTheme,
          accent: effectiveAccent,
          secondaryAccent: effectiveSecondaryAccent,
          isCyberpunk,
          isGlitch: isCyberpunk || activeCustomTheme?.logoEffect === 'glitch',
          isMono: isCyberpunk || activeCustomTheme?.font === 'mono',
          isSquare: isCyberpunk || activeCustomTheme?.radius === 'square',
        };
      }
    }
    window.electron?.invoke('osd:set-theme', payload).catch(() => {});
  }, [
    uiTheme,
    overlayThemeOverride,
    cyberAccent,
    defaultThemeAccent,
    defaultThemeSecondary,
    installedCustomThemes,
    customThemeAccents,
    effectiveAccent,
    effectiveSecondaryAccent,
    isCyberpunk,
    activeCustomTheme,
  ]);

  const fanMode = (telemetry?.effectiveMode || profile.mode || 'Auto').toLowerCase();
  const cpuFanTelemetry = telemetry?.fans?.find(f => f.id === 'Cpu');
  const gpuFanTelemetry = telemetry?.fans?.find(f => f.id === 'Gpu');
  const sysFanTelemetry = telemetry?.fans?.find(f => f.id === 'System');

  const cpuTemp = telemetry?.cpuTemperature != null ? Math.round(telemetry.cpuTemperature) : 0;
  const gpuTemp = telemetry?.gpuTemperature != null ? Math.round(telemetry.gpuTemperature) : 0;
  const sysTemp = telemetry?.systemTemperature != null ? Math.round(telemetry.systemTemperature) : 0;
  const cpuLimit = telemetry?.limits?.cpu || 100;
  const gpuLimit = telemetry?.limits?.gpu || 87;
  const cpuLoad = Math.round(telemetry?.cpuLoad || 0);
  const gpuLoad = Math.round(telemetry?.gpuLoad || 0);

  const matchedModel = useMemo(
    () => findModelArtwork(snapshot?.deviceName, modelCatalog),
    [snapshot?.deviceName, modelCatalog]
  );
  const modelImageSrc = matchedModel?.File ? `./models/${matchedModel.File}` : './models/AN515-58.png';
  const detectedBrand = snapshot?.deviceName
    ? (/predator|helios|phn|ph\d|pt\d/i.test(snapshot.deviceName) ? 'predator' : 'nitro')
    : (() => {
        try { return localStorage.getItem('nitro-detected-brand') || 'nitro'; } catch { return 'nitro'; }
      })();
  const activeBrand = brandOverride === 'auto' ? detectedBrand : brandOverride;

  useEffect(() => {
    if (activeOperatingMode) {
      try { localStorage.setItem('nitro-last-operating-mode', activeOperatingMode); } catch {}
    }
  }, [activeOperatingMode]);

  useEffect(() => {
    if (snapshot?.deviceName) {
      const b = /predator|helios|phn|ph\d|pt\d/i.test(snapshot.deviceName) ? 'predator' : 'nitro';
      try { localStorage.setItem('nitro-detected-brand', b); } catch {}
    }
  }, [snapshot?.deviceName]);

  const keyboardLightInfo = caps?.lights?.find(l => l.id === 'Keyboard') || caps?.lights?.[0];
  const lightId = keyboardLightInfo?.id || 'Keyboard';
  const hasRgbKeyboard = Boolean(caps?.keyboard?.rgbBacklight ?? (keyboardLightInfo?.zones ?? 0) > 0) && (keyboardLightInfo?.zones ?? 0) > 0;
  const kbLighting = lightingConfig?.devices?.[lightId]
    || Object.values(lightingConfig?.devices || {})[0]
    || DEFAULT_LIGHTING;
  const baseEffects = keyboardLightInfo?.effects?.length
    ? keyboardLightInfo.effects.map(e => e.effect)
    : ['Static', 'Breathing', 'Neon', 'Wave', 'Shifting', 'Zoom', 'Meteor', 'Twinkling'];
  const supportedEffects = [...baseEffects, ...CUSTOM_SOFTWARE_EFFECTS];

  // Drive custom software effects (Aurora, DualPulse, SpectrumFlow, DualComet) onto EC hardware as Static zone frames
  useEffect(() => {
    const isCustom = hasRgbKeyboard && CUSTOM_SOFTWARE_EFFECTS.has(kbLighting.effect);
    customEffectActiveRef.current = isCustom;
    if (!isCustom) return undefined;
    const start = performance.now();
    const timer = setInterval(() => {
      const elapsedSec = (performance.now() - start) / 1000;
      const zoneColors = computeEffectZoneColors(kbLighting, elapsedSec);
      window.nitro?.setLighting({
        devices: {
          [lightId]: {
            ...kbLighting,
            effect: 'Static',
            zones: zoneColors.map(c => ({ on: true, color: rgbToHex(c) })),
          },
        },
      }).catch(() => {});
    }, 200);
    return () => clearInterval(timer);
  }, [kbLighting.effect, kbLighting.speed, kbLighting.brightness, kbLighting.effectColor, lightId]);

  // --- Mutators ---
  const demoProfileRef = useRef(profile);
  useEffect(() => {
    demoProfileRef.current = profile;
  }, [profile]);

  const pushProfile = (updater) => {
    setProfile(prev => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      demoProfileRef.current = next;
      if (window.nitro?.setProfile) {
        window.nitro.setProfile(next).catch(() => {});
      } else {
        setTelemetry(t => t ? {
          ...t,
          operatingMode: next.operatingMode || t.operatingMode,
          requestedMode: next.mode || t.requestedMode,
          effectiveMode: next.mode || t.effectiveMode,
        } : t);
      }
      return next;
    });
  };

  const handleOperatingModeChange = (mode) => {
    if (!allowedModes.includes(mode)) return;
    if (powerLimit === 'Battery') {
      pushProfile(p => ({ ...p, batteryOperatingMode: mode }));
    } else {
      pushProfile(p => ({ ...p, operatingMode: mode }));
    }
  };

  const handleFanModeChange = (m) => {
    const modePascal = m === 'max' ? 'Max' : m === 'custom' ? 'Custom' : 'Auto';
    pushProfile(p => ({ ...p, mode: modePascal }));
  };

  const handleFanPercentChange = (fanId, val) => {
    const q = quantize10(val);
    pushProfile(p => ({
      ...p,
      manual: {
        ...p.manual,
        [fanId]: { ...(p.manual?.[fanId] || {}), percent: q },
      },
    }));
  };

  const handleFanUseCurveSet = (fanId, useCurve) => {
    pushProfile(p => ({
      ...p,
      manual: {
        ...p.manual,
        [fanId]: { ...(p.manual?.[fanId] || {}), useCurve: Boolean(useCurve) },
      },
    }));
  };

  const handleSaveCurves = (newCurves) => {
    pushProfile(p => ({
      ...p,
      curves: { ...p.curves, ...newCurves },
    }));
  };

  const pushLighting = (nextDeviceLighting, immediate = false) => {
    const nextConfig = {
      devices: {
        ...(lightingConfig?.devices || {}),
        [lightId]: nextDeviceLighting,
      },
    };
    setLightingConfig(nextConfig);
    try { localStorage.setItem('nitro-kb-lighting', JSON.stringify(nextConfig)); } catch {}
    if (CUSTOM_SOFTWARE_EFFECTS.has(nextDeviceLighting.effect)) {
      return; // software driver effect handles hardware frames
    }
    if (lightingDebounceRef.current) clearTimeout(lightingDebounceRef.current);
    if (immediate) {
      window.nitro?.setLighting(nextConfig).catch(() => {});
    } else {
      lightingDebounceRef.current = setTimeout(() => {
        window.nitro?.setLighting(nextConfig).catch(() => {});
      }, 90);
    }
  };

  const selectLightingEffect = (eff) => {
    if (eff !== 'Static') {
      setLastAnimatedEffect(eff);
      try { localStorage.setItem('nitro-last-animated-effect', eff); } catch {}
    }
    const savedSpeed = speedByEffect[eff] ?? kbLighting.speed ?? 5;
    pushLighting({ ...kbLighting, effect: eff, speed: savedSpeed }, true);
  };

  const updateEffectSpeed = (newSpeed) => {
    const eff = kbLighting.effect || 'Static';
    const nextMap = { ...speedByEffect, [eff]: newSpeed };
    setSpeedByEffect(nextMap);
    try { localStorage.setItem('nitro-rgb-speeds', JSON.stringify(nextMap)); } catch {}
    pushLighting({ ...kbLighting, speed: newSpeed });
  };

  const updateZoneColor = (idx, color) => {
    const zones = (kbLighting.zones || DEFAULT_LIGHTING.zones).map((z, i) =>
      (syncAll || i === idx) ? { ...z, color } : z
    );
    pushLighting({ ...kbLighting, effectColor: color, zones }, false);
  };

  const toggleZoneOn = (idx) => {
    const zones = (kbLighting.zones || DEFAULT_LIGHTING.zones).map((z, i) =>
      i === idx ? { ...z, on: !z.on } : z
    );
    pushLighting({ ...kbLighting, zones }, true);
  };

  const updateKeyboardSetting = (key, value) => {
    const next = { ...keyboardSettings, [key]: value };
    setKeyboardSettings(next);
    window.nitro?.setKeyboard(next).catch(() => {});
  };

  const updatePowerSetting = (patch) => {
    const next = { ...powerSettings, ...patch };
    setPowerSettings(next);
    window.nitro?.setPower(next).catch(() => {});
  };

  const DEFAULT_RGB_PROFILES = [
    ['#00e5ff', '#00e5ff', '#00e5ff', '#00e5ff'],
    ['#ff3300', '#ff3300', '#ff3300', '#ff3300'],
    ['#10b981', '#10b981', '#10b981', '#10b981'],
    ['#a855f7', '#a855f7', '#a855f7', '#a855f7'],
    ['#ffffff', '#ffffff', '#ffffff', '#ffffff'],
  ];

  const [rgbProfiles, setRgbProfiles] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nitro-rgb-presets') || 'null');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch {}
    return DEFAULT_RGB_PROFILES;
  });
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [newPresetColor, setNewPresetColor] = useState('#00e5ff');

  const addRgbPreset = (hex) => {
    const next = [...rgbProfiles, [hex, hex, hex, hex]];
    setRgbProfiles(next);
    try { localStorage.setItem('nitro-rgb-presets', JSON.stringify(next)); } catch {}
    setShowAddPreset(false);
  };

  const deleteRgbPreset = (idx) => {
    if (rgbProfiles.length <= 1) return;
    const next = rgbProfiles.filter((_, i) => i !== idx);
    setRgbProfiles(next);
    try { localStorage.setItem('nitro-rgb-presets', JSON.stringify(next)); } catch {}
  };

  // HackBGRT handlers
  const handleBootFileChange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setBootFile(f);
    if (bootPreview) URL.revokeObjectURL(bootPreview);
    setBootPreview(URL.createObjectURL(f));
    setBootStatus('idle');
    setBootMsg('');
    setBootInstructionsRead(false);
    setBootRestartNotice(false);
    setIsBootInstructionsOpen(true);
  };

  const BITLOCKER_LEARN_URL = 'https://pureinfotech.com/disable-suspend-bitlocker-windows-11/#:~:text=on%20Windows%2011-,Disable%20BitLocker%20permanently%20on%20Windows%2011,-If%20you%20want';

  const handleBootApply = async () => {
    if (!bootFile || !bootInstructionsRead) return;
    setBootStatus('applying');
    setBootMsg('');
    setHackbgrtMissing(false);
    setBootBitlockerBlocked(false);
    try {
      // Decode any image format (PNG, JPG, BMP) via browser bitmap + canvas -> PNG for Electron nativeImage
      const bitmap = await createImageBitmap(bootFile);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const buf = await pngBlob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const dataBase64 = btoa(binary);
      const res = await window.electron?.invoke('hackbgrt-apply', { dataBase64, name: bootFile.name });
      if (res?.ok) {
        setBootStatus('success');
        setBootMsg(res.msg || 'Boot logo applied! Restart to apply changes.');
        setBootRestartNotice(true);
        refreshHackbgrtStatus();
      } else {
        setBootStatus('error');
        setBootMsg(res?.msg || 'Unknown error');
        if (res?.bitlockerBlocked) setBootBitlockerBlocked(true);
        if (res?.notInstalled) setHackbgrtMissing(true);
      }
    } catch {
      setBootStatus('error'); setBootMsg('Could not apply the custom boot logo. (Error NH-BGRT02)');
    }
  };

  const handleHackbgrtInstall = async () => {
    setHackbgrtInstallStatus('installing');
    setHackbgrtInstallMsg('');
    setBootBitlockerBlocked(false);
    try {
      const res = await window.electron?.invoke('install-hackbgrt');
      if (res?.ok) {
        setHackbgrtInstallStatus('done');
        setHackbgrtInstallMsg(res.msg);
        setHackbgrtMissing(false);
        refreshHackbgrtStatus();
      } else {
        setHackbgrtInstallStatus('error');
        setHackbgrtInstallMsg(res?.msg || 'Unknown error');
        if (res?.bitlockerBlocked) setBootBitlockerBlocked(true);
      }
    } catch {
      setHackbgrtInstallStatus('error');
      setHackbgrtInstallMsg('Could not install the boot logo tool. (Error NH-BGRT02)');
    }
  };

  const handleHackbgrtUninstall = async () => {
    setHackbgrtUninstallStatus('uninstalling');
    setHackbgrtUninstallMsg('');
    try {
      const res = await window.electron?.invoke('uninstall-hackbgrt');
      if (res?.ok) {
        setHackbgrtUninstallStatus('done');
        setHackbgrtUninstallMsg(res.msg || 'HackBGRT uninstalled and default boot manager restored.');
        setBootStatus('idle');
        setBootMsg('');
        setBootRestartNotice(true);
        refreshHackbgrtStatus();
      } else {
        setHackbgrtUninstallStatus('error');
        setHackbgrtUninstallMsg(res?.msg || 'Uninstall failed.');
      }
    } catch {
      setHackbgrtUninstallStatus('error');
      setHackbgrtUninstallMsg('Could not remove the custom boot logo. (Error NH-BGRT03)');
    }
  };

  const refreshDebugInfo = async () => {
    const info = await window.nitro?.getDebugInfo?.().catch(() => null);
    if (info) {
      setDebugInfo(info);
      if (Array.isArray(info.logs)) setDebugLogs(info.logs);
    }
  };

  const openDebugModal = () => {
    setIsDebugOpen(true);
    refreshDebugInfo();
  };

  const handleCloseAction = () => {
    if (closeBehavior === 'tray') {
      window.electron?.send('window-close-tray');
    } else if (closeBehavior === 'exit') {
      window.electron?.send('app-quit');
    } else {
      setIsClosePromptOpen(true);
    }
  };

  useEffect(() => {
    const unsubClose = window.electron?.onRequestClose?.(() => {
      handleCloseAction();
    });
    return () => { if (typeof unsubClose === 'function') unsubClose(); };
  });

  useEffect(() => {
    const formatCombo = (e) => {
      const parts = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.shiftKey) parts.push('Shift');
      if (e.altKey) parts.push('Alt');
      if (e.metaKey) parts.push('Meta');
      const k = e.key;
      if (!['Control', 'Shift', 'Alt', 'Meta'].includes(k)) {
        parts.push(k.length === 1 ? k.toUpperCase() : k);
        return parts.join('+');
      }
      return null;
    };

    const onKeyDown = (e) => {
      if (recordingShortcut) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setRecordingShortcut(false);
          return;
        }
        const combo = formatCombo(e);
        if (combo) {
          e.preventDefault();
          setDebugShortcut(combo);
          try { localStorage.setItem('nitro-debug-shortcut', combo); } catch {}
          setRecordingShortcut(false);
        }
        return;
      }

      const combo = formatCombo(e);
      if (combo && combo.toLowerCase() === String(debugShortcut || 'Shift+F12').toLowerCase()) {
        e.preventDefault();
        setIsDebugOpen(prev => {
          const next = !prev;
          if (next) refreshDebugInfo();
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recordingShortcut, debugShortcut]);

  /* ======== TAB PANELS ======== */

  const homePanelJSX = (
    <div className="flex flex-1 overflow-hidden">
      {/* LEFT: My Rig + Usage graphs */}
      <div className="w-[280px] shrink-0 border-r border-white/10 p-5 flex flex-col gap-4 overflow-y-auto bg-black/30">
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-xl p-4 border border-white/10">
          {(() => {
            const rigSerial = snapshot?.serialNumber || systemSpecs?.serialNumber || (!window.electron ? 'NHQFHSI001234567893400' : '—');
            const rigSnid = snapshot?.snid || computeAcerSnid(rigSerial);
            const rigRows = [
              { label: 'System', value: matchedModel?.Title || snapshot?.deviceName || systemSpecs?.model || (!window.electron ? 'Nitro AN515-58' : 'Detecting...') },
              { label: 'Processor', value: snapshot?.cpuName ? formatCpuName(snapshot.cpuName) : (!window.electron ? 'Core i7-12700H' : formatCpuName(snapshot?.cpuName)) },
              { label: 'Graphics', value: snapshot?.gpuName ? formatGpuName(snapshot.gpuName) : (!window.electron ? 'Nvidia RTX 4060' : formatGpuName(snapshot?.gpuName)) },
              { label: 'Memory', value: systemSpecs?.totalRamGb ? `${systemSpecs.totalRamGb} GB RAM` : (!window.electron ? '16 GB RAM' : '—') },
              { label: 'Storage', value: systemSpecs?.totalStorageGb ? formatTotalStorage(systemSpecs.totalStorageGb) : (!window.electron ? formatTotalStorage(1536) : '—') },
              { label: 'Windows', value: systemSpecs?.windowsName || (!window.electron ? 'Windows 11 Home' : 'Windows') },
              { label: 'BIOS', value: snapshot?.biosVersion || systemSpecs?.biosVersion || (!window.electron ? 'V2.14' : '—') },
              { label: 'Serial Number', value: rigSerial, stacked: true },
              ...(rigSnid ? [{ label: 'SNID', value: rigSnid, stacked: true }] : []),
            ];
            const copyAllText = rigRows
              .filter(r => r.value && r.value !== '—' && r.value !== 'Detecting...')
              .map(r => `${r.label}: ${r.value}`)
              .join('\n');
            const allCopied = copiedField === 'rig-all';
            return (
              <>
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Cpu size={14} style={{ color: 'var(--accent)' }} />
                    <span className="text-xs font-black text-white tracking-wide">My rig</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('rig-all', copyAllText)}
                    title="Copy all system info"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-semibold text-slate-300 hover:text-white transition-colors"
                  >
                    {allCopied ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                    <span>{allCopied ? 'Copied' : 'Copy All'}</span>
                  </button>
                </div>
                <div className="space-y-2.5">
                  {rigRows.map((row, idx) => {
                    const copyKey = `rig-${row.label}`;
                    const isCopied = copiedField === copyKey;
                    const copyBtn = row.value && row.value !== '—' && row.value !== 'Detecting...' && (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(copyKey, row.value)}
                        title={`Copy ${row.label}`}
                        className={`p-0.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-opacity shrink-0 ${
                          isCopied ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isCopied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                      </button>
                    );
                    if (row.stacked) {
                      return (
                        <div key={idx} className="group flex flex-col gap-0.5 text-[11px] border-b border-white/5 pb-1.5 last:border-b-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400 font-semibold">{row.label}</span>
                            {copyBtn}
                          </div>
                          <span className="text-white font-semibold leading-tight break-all select-text">{row.value}</span>
                        </div>
                      );
                    }
                    return (
                      <div key={idx} className="group flex items-center justify-between gap-2 text-[11px] border-b border-white/5 pb-1.5 last:border-b-0 last:pb-0">
                        <span className="text-slate-400 font-semibold shrink-0">{row.label}</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-white font-semibold text-right leading-tight truncate">{row.value}</span>
                          {copyBtn}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>

        <div className="space-y-3 mt-auto">
          <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-xl p-4 border border-white/10">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-200 tracking-wider">GPU Usage</span>
              <span className="text-base font-black text-white tabular-nums">{gpuLoad}%</span>
            </div>
            <MiniGraph data={usageHistory.gpu} color={effectiveAccent} height={44} showGrid />
          </div>
          <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-xl p-4 border border-white/10">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-200 tracking-wider">CPU Usage</span>
              <span className="text-base font-black text-white tabular-nums">{cpuLoad}%</span>
            </div>
            <MiniGraph data={usageHistory.cpu} color={effectiveAccent} height={44} showGrid />
          </div>
        </div>
      </div>

      {/* CENTER: System mode + Side-by-Side Nitro Logo (breathing glow) & Laptop Model Picture */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className="text-center pt-5 relative z-10">
          <div className="text-[11px] font-bold text-slate-400 tracking-[0.4em]">System Mode</div>
          <div className="text-2xl font-black text-white tracking-wider mt-1">{activeModeMeta.label}</div>
          {POWER_LIMIT_TEXT[powerLimit] && (
            <div className="text-[10px] font-bold tracking-widest mt-1" style={{ color: 'var(--accent)' }}>
              {POWER_LIMIT_TEXT[powerLimit]}
            </div>
          )}
        </div>

        {/* Side-by-side Model Picture + Auto-Rescaling Nitro Logo */}
        <div className="flex-1 flex items-center justify-center gap-12 px-8 relative z-10">
          {/* Left: Laptop Model Picture */}
          <div className="flex flex-col items-center justify-center flex-1 max-w-[420px]">
            <div className="relative flex items-center justify-center">
              <div
                className="absolute rounded-full pointer-events-none"
                style={{
                  width: '85%',
                  height: '85%',
                  background: `radial-gradient(ellipse at 50% 55%, rgba(var(--accent-rgb), 0.22) 0%, transparent 70%)`,
                                  }}
              />
              <img
                src={modelImageSrc}
                alt={matchedModel?.Title || snapshot?.deviceName || 'Acer Nitro'}
                className="relative z-10 w-auto object-contain"
                style={{
                  maxHeight: 'clamp(210px, 38vh, 380px)',
                  filter: `drop-shadow(0 14px 30px rgba(0,0,0,0.88)) drop-shadow(0 0 20px rgba(var(--accent-rgb), 0.28))`,
                }}
              />
            </div>
            <div className="mt-3 text-center">
              <div className="text-xs font-black text-white tracking-[0.2em]">
                {matchedModel?.Title || snapshot?.deviceName || 'Acer Nitro'}
              </div>
              <div className="text-[9px] font-bold text-slate-500 tracking-widest mt-0.5">
                {snapshot?.deviceName || 'Detected Hardware'}
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="h-[34vh] min-h-[160px] max-h-[280px] w-px bg-gradient-to-b from-transparent via-white/15 to-transparent" />

          {/* Right: Auto-rescaling Nitro/Predator Logo with seamless moving gradient & edge glow */}
          <div className="flex flex-col items-center justify-center flex-1 max-w-[320px]">
            <NitroLogoSvg
              mode={activeOperatingMode}
              brand={activeBrand}
              style={{ height: 'clamp(210px, 35vh, 360px)' }}
            />
          </div>
        </div>

        {/* Bottom-Center Branding */}
        <div className="pb-5 text-center relative z-10">
          <div className="text-[26px] leading-none tracking-[0.30em] font-extralight text-white">
            NITRO<span className="font-black" style={{ color: 'var(--accent)' }}>HUB</span>
          </div>
          <div className="text-[9px] font-bold text-slate-500 tracking-[0.42em] mt-1.5">
            PERFORMANCE CONTROL
          </div>
        </div>

        <div className={`absolute right-0 top-0 bottom-0 w-9 flex items-center justify-center border-l ${isCyberpunk ? 'border-[#fcee09]/25 bg-black/40' : 'border-white/10'}`}>
          <span
            className={`tracking-[0.45em] ${
              isCyberpunk
                ? 'text-xs font-mono font-normal text-[#ff003c]'
                : 'text-xs font-black uppercase text-slate-500'
            }`}
            style={{
              writingMode: 'vertical-rl',
              textOrientation: 'mixed',
              transform: 'rotate(180deg)',
              ...(isCyberpunk ? { textShadow: '0 0 8px rgba(255,0,60,0.45)' } : {}),
            }}
          >
            {isCyberpunk ? '// Thermals' : 'Temperature'}
          </span>
        </div>
      </div>

      {/* RIGHT: Temperature gauges */}
      <div className={`nitro-gauges w-[240px] shrink-0 border-l flex flex-col items-center justify-around py-4 px-3 overflow-y-auto ${
        isCyberpunk ? 'border-[#fcee09]/25 bg-[#050508]/85 cyber-scanlines cyber-gauges' : 'border-white/10 bg-black/30'
      }`}>
        <div className="flex flex-col items-center">
          <CircularGauge
            value={telemetry?.gpuAsleep ? '—' : gpuTemp}
            max={gpuLimit}
            size={176}
            strokeWidth={12}
            label={isCyberpunk ? 'GPU_CORE' : 'GPU'}
            unit="°C"
            sublabel={isCyberpunk ? `LIM ${gpuLimit}°C` : `Limit ${gpuLimit}°C`}
          />
          <div className={`text-[10px] font-bold tabular-nums mt-1 ${isCyberpunk ? 'font-mono text-[#ff003c]' : 'text-slate-400'}`}>
            {telemetry?.gpuAsleep ? (isCyberpunk ? 'DORMANT' : 'Asleep') : `${telemetry?.gpuMhz || 0} MHz`}
          </div>
        </div>
        <div className={`w-4/5 h-px bg-gradient-to-r from-transparent to-transparent ${isCyberpunk ? 'via-[#fcee09]/25' : 'via-white/10'}`} />
        <div className="flex flex-col items-center">
          <CircularGauge
            value={cpuTemp}
            max={cpuLimit}
            size={176}
            strokeWidth={12}
            label={isCyberpunk ? 'CPU_CORE' : 'CPU'}
            unit="°C"
            sublabel={isCyberpunk ? `LIM ${cpuLimit}°C` : `Limit ${cpuLimit}°C`}
          />
          <div className={`text-[10px] font-bold tabular-nums mt-1 ${isCyberpunk ? 'font-mono text-[#fcee09]' : 'text-slate-400'}`}>
            {telemetry?.cpuMhz ? `${telemetry.cpuMhz} MHz` : '—'}
          </div>
        </div>
        <div className={`w-4/5 h-px bg-gradient-to-r from-transparent to-transparent ${isCyberpunk ? 'via-[#ff003c]/30' : 'via-white/10'}`} />
        <CircularGauge value={sysTemp} max={100} size={176} strokeWidth={12} label={isCyberpunk ? 'SYS_NODE' : 'System'} unit="°C" />
      </div>
    </div>
  );

  const scenarioPanelJSX = isCyberpunk ? (
    <div className="flex-1 p-6 overflow-y-auto cyber-scanlines">
      <div className="w-full space-y-5">
        {/* Tactical HUD Header Strip */}
        <div className="cyber-chamfer bg-[#080b12]/90 border border-[#fcee09]/35 px-5 py-3 flex flex-wrap items-center justify-between gap-3 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#fcee09]" />
          <div className="flex items-center gap-3 pl-2">
            <span className="text-[10px] font-mono font-bold tracking-[0.22em] text-[#ff003c]">// SCENARIO_MATRIX</span>
            <span className="text-xs font-black tracking-[0.18em] text-white uppercase">Thermal &amp; Power Control</span>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-mono">
            <span className="px-2.5 py-1 bg-[#fcee09]/10 border border-[#fcee09]/40 text-[#fcee09] font-bold">
              MODE: {activeModeMeta.label.toUpperCase()}
            </span>
            <span className="px-2.5 py-1 bg-[#ff003c]/10 border border-[#ff003c]/40 text-[#ff003c] font-bold">
              FAN: {fanMode.toUpperCase()}
            </span>
            <span className={`px-2.5 py-1 border font-bold ${telemetry?.onAcPower === false ? 'bg-[#ff003c]/15 border-[#ff003c]/50 text-[#ff003c]' : 'bg-[#fcee09]/10 border-[#fcee09]/40 text-[#fcee09]'}`}>
              {telemetry?.onAcPower === false ? 'PWR: BATTERY' : 'PWR: AC_ONLINE'}
            </span>
          </div>
        </div>

        {notice && (
          <div className="cyber-chamfer bg-[#ff003c]/10 border border-[#ff003c]/50 p-4 flex items-center gap-3 text-xs font-mono font-bold text-white">
            <AlertTriangle size={16} className="text-[#ff003c] shrink-0" />
            <span>{notice.message || notice.title || String(notice)}</span>
          </div>
        )}

        {/* Operating Mode (Cyberpunk Tactical Cards) */}
        <div className="cyber-chamfer bg-[#070a11]/90 border border-white/15 p-6 relative">
          <div className="flex justify-between items-center mb-5">
            <div>
              <h3 className="text-xs font-mono font-black text-[#fcee09] tracking-[0.2em] flex items-center gap-2 uppercase">
                <Zap size={15} className="text-[#fcee09]" /> Operating Mode // Select Profile
              </h3>
              {POWER_LIMIT_TEXT[powerLimit] && (
                <p className="text-[11px] font-mono font-bold tracking-wider mt-1 text-[#ff003c]">{POWER_LIMIT_TEXT[powerLimit]}</p>
              )}
            </div>
            <span className="text-[11px] font-mono font-bold px-3 py-1 bg-[#fcee09]/15 border border-[#fcee09]/50 text-[#fcee09] tracking-widest uppercase">
              [{activeModeMeta.label}]
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {supportedModes.map((modeKey, idx) => {
              const meta = OPERATING_MODE_META[modeKey] || { label: modeKey, desc: '', icon: Zap };
              const ModeIcon = meta.icon || Zap;
              const allowed = allowedModes.includes(modeKey);
              const active = activeOperatingMode === modeKey;
              return (
                <button
                  key={modeKey}
                  onClick={() => handleOperatingModeChange(modeKey)}
                  disabled={!allowed}
                  className={`cyber-chamfer-sm relative p-5 min-h-[120px] border text-left flex flex-col justify-between gap-3 transition-all ${
                    active
                      ? 'bg-gradient-to-br from-[#fcee09]/18 via-[#0a0a0d] to-[#ff003c]/15 border-[#fcee09] shadow-[0_0_24px_rgba(252,238,9,0.2)]'
                      : allowed
                        ? 'bg-black/60 border-white/15 hover:border-[#ff003c]/70 hover:bg-[#ff003c]/[0.05]'
                        : 'bg-black/25 border-white/5 opacity-40 cursor-not-allowed'
                  }`}
                >
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${active ? 'bg-[#fcee09]' : 'bg-[#ff003c]/40'}`} />
                  <div className="flex items-center justify-between w-full pl-1">
                    <ModeIcon size={20} style={{ color: active ? '#fcee09' : allowed ? '#ff003c' : '#64748b' }} />
                    <span className={`text-[10px] font-mono font-bold tracking-widest ${active ? 'text-[#fcee09]' : 'text-slate-500'}`}>
                      0{idx + 1}
                    </span>
                  </div>
                  <div className="pl-1">
                    <div className={`font-bold text-sm tracking-wide uppercase ${active ? 'text-white' : 'text-slate-200'}`}>{meta.label}</div>
                    <div className={`text-xs font-medium mt-1 ${active ? 'text-[#fcee09]/90' : 'text-slate-400'}`}>
                      {allowed ? meta.desc : 'LOCKED // POWER_LIMIT'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cooling Fans Telemetry Deck */}
        <div className="cyber-chamfer bg-[#07070a]/95 border border-white/15 p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-xs font-mono font-black text-[#ff003c] tracking-[0.2em] flex items-center gap-2 uppercase">
              <Fan size={15} className="text-[#ff003c]" /> Cooling Fans // Live Telemetry
            </h3>
            <span className="text-[10px] font-mono text-[#fcee09]/80 tracking-widest uppercase">
              THERMAL_ARRAY_ONLINE
            </span>
          </div>
          <div className={`grid gap-5 ${sysFanTelemetry ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {[
              { code: 'FAN_01', sub: 'CPU_COOLER', label: 'CPU Fan', rpm: cpuFanTelemetry?.rpm ?? 0, boost: cpuFanTelemetry?.boostPercent ?? 0, tempText: `${cpuTemp}°C` },
              { code: 'FAN_02', sub: 'GPU_COOLER', label: 'GPU Fan', rpm: gpuFanTelemetry?.rpm ?? 0, boost: gpuFanTelemetry?.boostPercent ?? 0, tempText: telemetry?.gpuAsleep ? 'ASLEEP' : `${gpuTemp}°C` },
              ...(sysFanTelemetry ? [{ code: 'FAN_03', sub: 'SYS_COOLER', label: 'System Fan', rpm: sysFanTelemetry.rpm ?? 0, boost: 0, tempText: `${sysTemp}°C` }] : []),
            ].map((fan, i) => {
              const rpmPct = Math.min(100, Math.round((fan.rpm / 6000) * 100));
              const litSegments = Math.max(fan.rpm > 0 ? 1 : 0, Math.round((rpmPct / 100) * 10));
              return (
                <div key={i} className="cyber-chamfer-sm relative bg-black/70 p-5 border border-white/15 hover:border-[#fcee09]/60 transition-colors flex flex-col justify-between gap-4 overflow-hidden">
                  {/* Corner reticles */}
                  <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 border-[#fcee09]/60 pointer-events-none" />
                  <span className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 border-[#ff003c]/60 pointer-events-none" />

                  <div className="w-full flex items-center justify-between text-[10px] font-mono">
                    <div>
                      <span className="text-[#ff003c] font-bold tracking-widest">{fan.code}</span>
                      <span className="text-slate-500 ml-1.5">// {fan.sub}</span>
                    </div>
                    <span className="px-2 py-0.5 bg-[#fcee09]/10 border border-[#fcee09]/35 text-[#fcee09] font-bold tabular-nums">
                      {fan.tempText}
                    </span>
                  </div>

                  {/* Tactical HUD Rotor Frame */}
                  <div className="relative flex items-center justify-center py-1">
                    <svg
                      viewBox="0 0 160 160"
                      className="w-[148px] h-[148px] pointer-events-none"
                      style={{
                        animation: 'cyber-ring-spin 10s linear infinite',
                        animationPlayState: fan.rpm > 0 ? 'running' : 'paused',
                      }}
                    >
                      <circle cx="80" cy="80" r="74" fill="none" stroke="rgba(252,238,9,0.22)" strokeWidth="1.5" strokeDasharray="12 6 4 6" />
                      <circle cx="80" cy="80" r="66" fill="none" stroke="rgba(255,0,60,0.35)" strokeWidth="1" strokeDasharray="3 9" />
                      <path d="M 80 4 A 76 76 0 0 1 134 26" fill="none" stroke="#fcee09" strokeWidth="2.5" />
                      <path d="M 80 156 A 76 76 0 0 1 26 134" fill="none" stroke="#ff003c" strokeWidth="2.5" />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <FanRotor rpm={fan.rpm} boost={fan.boost} size={106} />
                    </div>
                    <span className="absolute bottom-0 right-1 text-[9px] font-mono font-bold px-1.5 py-0.5 bg-black/85 border border-[#ff003c]/40 text-[#ff003c] tabular-nums">
                      BOOST {fan.boost}%
                    </span>
                  </div>

                  {/* Readout + 10-segment LED duty bar */}
                  <div className="w-full space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[11px] font-mono font-bold text-slate-300 tracking-wider uppercase">{fan.label}</span>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-mono font-black tabular-nums text-[#fcee09]">{fan.rpm}</span>
                        <span className="text-[10px] font-mono text-[#ff003c] font-bold">RPM</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-10 gap-1">
                      {Array.from({ length: 10 }, (_, idx) => {
                        const lit = idx < litSegments;
                        const segColor = idx >= 7 ? '#ff003c' : '#fcee09';
                        return (
                          <div
                            key={idx}
                            className="h-2 transition-colors duration-200"
                            style={{
                              backgroundColor: lit ? segColor : 'rgba(255,255,255,0.08)',
                              boxShadow: lit ? `0 0 6px ${segColor}80` : 'none',
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Row: Fan Control + Power & Status Matrix */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          <div className="col-span-8 cyber-chamfer bg-[#070a11]/90 border border-white/15 p-6 min-h-[260px] flex flex-col justify-between">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-xs font-mono font-black text-[#fcee09] tracking-[0.2em] flex items-center gap-2 uppercase">
                  <Wind size={15} className="text-[#fcee09]" /> Fan Control // Duty Matrix
                </h3>
                {telemetry?.fanLock && (
                  <p className="text-[10px] font-mono font-bold tracking-wider mt-1 text-[#fcee09]">
                    LOCKED_TO_AUTO ({telemetry.fanLock})
                  </p>
                )}
                {telemetry?.failsafe && (
                  <p className="text-[10px] font-mono text-[#ff003c] font-bold tracking-wider mt-1">
                    FAILSAFE_ACTIVE — CPU TEMP MISSING, FANS RESTORED TO AUTO
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {caps?.coolBoost && (
                  <>
                    <button
                      onClick={() => pushProfile(p => ({ ...p, coolBoost: !(p.coolBoost ?? telemetry?.coolBoost) }))}
                      className={`px-3 py-1.5 border font-mono text-xs tracking-wider transition-all ${
                        (profile.coolBoost ?? telemetry?.coolBoost)
                          ? 'bg-[#ff003c]/15 border-[#ff003c] text-[#ff003c] font-semibold'
                          : 'bg-black/45 border-white/15 text-slate-400 font-medium hover:text-white'
                      }`}
                    >
                      CoolBoost: {(profile.coolBoost ?? telemetry?.coolBoost) ? 'ON' : 'OFF'}
                    </button>
                    <span className="text-white/20 text-xs select-none">|</span>
                  </>
                )}
                {caps?.dustDefender && (
                  <>
                    <button
                      onClick={() => window.nitro?.startDustDefender()}
                      disabled={telemetry?.dustDefenderRunning}
                      className="px-3 py-1.5 border border-[#ff003c]/50 bg-[#ff003c]/10 font-mono text-xs font-semibold tracking-wider text-[#ff003c] hover:bg-[#ff003c]/20 disabled:opacity-50"
                    >
                      {telemetry?.dustDefenderRunning ? 'DUST_DEFENDER // RUNNING' : 'Dust Defender'}
                    </button>
                    <span className="text-white/20 text-xs select-none">|</span>
                  </>
                )}
                <button
                  onClick={() => setIsCurveEditorOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-mono font-semibold tracking-wider px-3 py-1.5 border border-[#ff003c]/50 bg-[#ff003c]/10 text-[#ff003c] hover:bg-[#ff003c]/20 transition-all"
                >
                  <Settings size={12} /> Curve Editor
                </button>
                <span className="text-[11px] font-mono font-bold px-3 py-1 border border-[#fcee09]/45 bg-[#fcee09]/10 text-[#fcee09] uppercase">
                  {fanMode}
                </span>
              </div>
            </div>

            <div className="flex gap-3 mb-4">
              {['auto', 'max', 'custom'].map(m => (
                <button
                  key={m}
                  onClick={() => handleFanModeChange(m)}
                  className={`cyber-chamfer-sm flex-1 py-2.5 border font-mono text-xs tracking-[0.2em] uppercase transition-all ${
                    fanMode === m
                      ? 'bg-[#fcee09]/15 border-[#fcee09] text-[#fcee09] font-semibold shadow-[0_0_16px_rgba(252,238,9,0.16)]'
                      : 'bg-black/50 border-white/15 text-slate-400 font-medium hover:border-[#ff003c]/60 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className={`grid grid-cols-2 gap-5 transition-all ${fanMode === 'custom' ? 'opacity-100' : 'opacity-30 pointer-events-none'}`}>
              {[
                { id: 'Cpu', label: 'CPU Boost', rpm: cpuFanTelemetry?.rpm, liveBoost: cpuFanTelemetry?.boostPercent },
                { id: 'Gpu', label: 'GPU Boost', rpm: gpuFanTelemetry?.rpm, liveBoost: gpuFanTelemetry?.boostPercent },
              ].map(f => {
                const setting = profile.manual?.[f.id] || { percent: 30, useCurve: false };
                return (
                  <div key={f.id} className="bg-black/45 border border-white/10 p-3.5">
                    <div className="flex justify-between items-center mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#ff003c] tracking-widest uppercase">{f.label}</span>
                        <div className="inline-flex border border-white/15 bg-black/70 p-0.5 gap-1">
                          <button
                            type="button"
                            onClick={() => handleFanUseCurveSet(f.id, false)}
                            className={`px-2.5 py-0.5 text-[11px] font-mono transition-all ${
                              !setting.useCurve
                                ? 'bg-[#fcee09]/20 border border-[#fcee09] text-[#fcee09] font-semibold'
                                : 'border border-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            Fixed
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFanUseCurveSet(f.id, true)}
                            className={`px-2.5 py-0.5 text-[11px] font-mono transition-all ${
                              setting.useCurve
                                ? 'bg-[#fcee09]/20 border border-[#fcee09] text-[#fcee09] font-semibold'
                                : 'border border-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            Curve
                          </button>
                        </div>
                      </div>
                      <span className="text-sm font-mono font-black text-[#fcee09] tabular-nums">
                        {setting.useCurve ? `${f.liveBoost ?? 0}%` : `${setting.percent}%`}
                      </span>
                    </div>
                    <FilledSlider
                      min={0}
                      max={100}
                      step={10}
                      disabled={setting.useCurve}
                      value={setting.percent}
                      onChange={(e) => handleFanPercentChange(f.id, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>

            {caps?.fanTable && (
              <div className="mt-5 pt-4 border-t border-white/10 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-slate-400 tracking-widest">EC_CURVE:</span>
                  {['Standard', 'Faster', 'Fastest'].map(t => (
                    <button
                      key={t}
                      onClick={() => pushProfile(p => ({ ...p, fanTable: t }))}
                      className={`px-2.5 py-1.5 border font-mono text-xs ${
                        profile.fanTable === t
                          ? 'bg-[#fcee09]/15 border-[#fcee09] text-[#fcee09] font-semibold'
                          : 'bg-black/45 border-white/15 text-slate-400 font-medium hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] font-mono text-slate-400">
                  Hardware EC auto-fan ramp: Standard (quieter), Faster (balanced cooling), or Fastest (maximum cooling).
                </p>
              </div>
            )}
          </div>

          <div className="col-span-4 cyber-chamfer bg-[#07070a]/95 border border-white/15 p-6 space-y-3 min-h-[260px]">
            <h3 className="text-xs font-mono font-black text-[#ff003c] tracking-[0.2em] flex items-center gap-2 mb-3 uppercase">
              <Shield size={15} className="text-[#ff003c]" /> System Status
            </h3>
            <div className="space-y-2 text-[11px] font-mono">
              <div className="flex justify-between bg-black/50 p-3 border border-white/10">
                <span className="text-slate-400">PWR_SRC</span>
                <span className="font-bold text-white">{telemetry?.onAcPower === false ? 'BATTERY' : 'AC_ADAPTER'}</span>
              </div>
              <div className="flex justify-between bg-black/50 p-3 border border-white/10">
                <span className="text-slate-400">POLICY_LIMIT</span>
                <span className="font-bold text-[#fcee09]">{powerLimit}</span>
              </div>
              <div className="flex justify-between bg-black/50 p-3 border border-white/10">
                <span className="text-slate-400">REQ / EFF</span>
                <span className="font-bold text-white">{telemetry?.requestedMode || 'Auto'} / {telemetry?.effectiveMode || 'Auto'}</span>
              </div>
              <div className="flex justify-between bg-black/50 p-3 border border-white/10">
                <span className="text-slate-400">FW_SYNC</span>
                <span className={`font-bold ${telemetry?.controlConfirmed ? 'text-[#fcee09]' : 'text-[#ff003c]'}`}>
                  {telemetry?.controlConfirmed ? 'CONFIRMED' : 'PENDING'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="w-full space-y-6">
        {notice && (
          <div className="bg-[rgba(var(--accent-rgb),0.1)] border border-[rgba(var(--accent-rgb),0.4)] rounded-xl p-4 flex items-center gap-3 text-xs font-bold text-white">
            <AlertTriangle size={16} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <span>{notice.message || notice.title || String(notice)}</span>
          </div>
        )}

        {/* Operating Mode (Full Width) */}
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6">
          <div className="flex justify-between items-center mb-5">
            <div>
              <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                <Zap size={16} style={{ color: 'var(--accent)' }} /> Operating Mode
              </h3>
              {POWER_LIMIT_TEXT[powerLimit] && (
                <p className="text-[10px] font-bold tracking-wider mt-1" style={{ color: 'var(--accent)' }}>{POWER_LIMIT_TEXT[powerLimit]}</p>
              )}
            </div>
            <span className="text-[11px] font-bold px-3.5 py-1.5 rounded-full border border-[rgba(var(--accent-rgb),0.3)] bg-[rgba(var(--accent-rgb),0.1)]" style={{ color: 'var(--accent)' }}>
              {activeModeMeta.label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {supportedModes.map(modeKey => {
              const meta = OPERATING_MODE_META[modeKey] || { label: modeKey, desc: '', icon: Zap };
              const ModeIcon = meta.icon || Zap;
              const allowed = allowedModes.includes(modeKey);
              const active = activeOperatingMode === modeKey;
              return (
                <button key={modeKey} onClick={() => handleOperatingModeChange(modeKey)} disabled={!allowed}
                  className={`p-5 min-h-[116px] rounded-xl border-2 text-left flex flex-col justify-between gap-2 transition-all ${
                    active ? 'bg-[rgba(var(--accent-rgb),0.12)] border-[var(--accent)] shadow-[0_0_24px_rgba(var(--accent-rgb),0.18)]'
                      : allowed ? 'bg-black/40 border-white/10 hover:border-white/25'
                        : 'bg-black/20 border-white/5 opacity-40 cursor-not-allowed'
                  }`}>
                  <ModeIcon size={22} style={{ color: active ? 'var(--accent)' : `${meta.glow || '#64748b'}cc` }} />
                  <div>
                    <div className={`font-semibold text-sm ${active ? 'text-white' : 'text-slate-300'}`}>{meta.label}</div>
                    <div className={`text-xs font-semibold tracking-wide mt-1 ${active ? 'text-slate-200' : 'text-slate-400'}`}>
                      {allowed ? meta.desc : 'Blocked by power limit'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cooling Fans Widget (Big Spinning Fans with Readings Below & Temp in Top-Right) */}
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6">
          <h3 className="text-sm font-black text-white tracking-widest mb-5 flex items-center gap-2">
            <Fan size={16} style={{ color: 'var(--accent)' }} /> Cooling fans
          </h3>
          <div className={`grid gap-5 ${sysFanTelemetry ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {[
              { label: 'CPU fan', rpm: cpuFanTelemetry?.rpm ?? 0, boost: cpuFanTelemetry?.boostPercent ?? 0, tempText: `${cpuTemp}°C` },
              { label: 'GPU fan', rpm: gpuFanTelemetry?.rpm ?? 0, boost: gpuFanTelemetry?.boostPercent ?? 0, tempText: telemetry?.gpuAsleep ? 'Asleep' : `${gpuTemp}°C` },
              ...(sysFanTelemetry ? [{ label: 'System fan', rpm: sysFanTelemetry.rpm ?? 0, boost: 0, tempText: `${sysTemp}°C` }] : []),
            ].map((fan, i) => (
              <div key={i} className="relative bg-black/40 rounded-xl p-6 border border-white/10 flex flex-col items-center justify-center gap-4">
                <div className="absolute top-3.5 right-4 flex items-baseline gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold">Temp</span>
                  <span className="font-black text-white tabular-nums">{fan.tempText}</span>
                </div>
                <FanRotor rpm={fan.rpm} boost={fan.boost} size={116} />
                <div className="text-center">
                  <div className="text-xs font-bold text-slate-300 tracking-wide mb-1">{fan.label}</div>
                  <div className="flex items-baseline justify-center gap-1.5">
                    <span className="text-3xl font-black tabular-nums" style={{ color: 'var(--accent)' }}>{fan.rpm}</span>
                    <span className="text-xs text-slate-400 font-bold">RPM</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Row: Fan Control + Thermal & Power Policy */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          <div className="col-span-8 bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6 min-h-[260px] flex flex-col justify-between">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                  <Wind size={16} style={{ color: 'var(--accent)' }} /> Fan Control
                </h3>
                {telemetry?.fanLock && (
                  <p className="text-[10px] font-bold tracking-wider mt-1" style={{ color: 'var(--accent)' }}>
                    Locked to Auto ({telemetry.fanLock})
                  </p>
                )}
                {telemetry?.failsafe && (
                  <p className="text-[10px] text-red-400 font-bold tracking-wider mt-1">
                    Failsafe Active — CPU temperature missing, fans restored to Auto
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {caps?.coolBoost && (
                  <>
                    <button onClick={() => pushProfile(p => ({ ...p, coolBoost: !(p.coolBoost ?? telemetry?.coolBoost) }))}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium tracking-wider transition-all ${
                        (profile.coolBoost ?? telemetry?.coolBoost)
                          ? 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white'
                          : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                      }`}>
                      CoolBoost: {(profile.coolBoost ?? telemetry?.coolBoost) ? 'ON' : 'OFF'}
                    </button>
                    <span className="text-white/20 text-xs select-none">|</span>
                  </>
                )}
                {caps?.dustDefender && (
                  <>
                    <button onClick={() => window.nitro?.startDustDefender()}
                      disabled={telemetry?.dustDefenderRunning}
                      className="px-3 py-1.5 rounded-lg border border-white/10 bg-black/40 text-xs font-semibold tracking-wider text-slate-300 hover:border-[var(--accent)] hover:text-white disabled:opacity-50 transition-all">
                      {telemetry?.dustDefenderRunning ? 'Dust Defender Running...' : 'Dust Defender'}
                    </button>
                    <span className="text-white/20 text-xs select-none">|</span>
                  </>
                )}
                <button onClick={() => setIsCurveEditorOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold tracking-widest px-3 py-1.5 rounded-lg border border-white/10 bg-black/40 text-slate-300 hover:text-white hover:border-[var(--accent)] transition-all">
                  <Settings size={12} /> Curve Editor
                </button>
                <span className="text-[11px] font-bold px-3 py-1 rounded-full border border-[rgba(var(--accent-rgb),0.3)] bg-[rgba(var(--accent-rgb),0.1)]" style={{ color: 'var(--accent)' }}>
                  {fanMode}
                </span>
              </div>
            </div>

            <div className="flex gap-3 mb-4">
              {['auto', 'max', 'custom'].map(m => (
                <button key={m} onClick={() => handleFanModeChange(m)}
                  className={`flex-1 py-2.5 rounded-xl border font-medium text-xs tracking-widest transition-all ${
                    fanMode === m
                      ? 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white'
                      : 'bg-black/40 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200'
                  }`}>
                  {m}
                </button>
              ))}
            </div>

            <div className={`grid grid-cols-2 gap-5 transition-all ${fanMode === 'custom' ? 'opacity-100' : 'opacity-30 pointer-events-none'}`}>
              {[
                { id: 'Cpu', label: 'CPU Boost over Auto', rpm: cpuFanTelemetry?.rpm, liveBoost: cpuFanTelemetry?.boostPercent },
                { id: 'Gpu', label: 'GPU Boost over Auto', rpm: gpuFanTelemetry?.rpm, liveBoost: gpuFanTelemetry?.boostPercent },
              ].map(f => {
                const setting = profile.manual?.[f.id] || { percent: 30, useCurve: false };
                return (
                  <div key={f.id}>
                    <div className="flex justify-between items-center mb-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[10px] font-bold text-slate-400 tracking-widest">{f.label}</span>
                        <div className="inline-flex rounded-lg border border-white/10 bg-black/50 p-0.5 gap-1">
                          <button
                            type="button"
                            onClick={() => handleFanUseCurveSet(f.id, false)}
                            className={`px-3 py-1 rounded-md text-xs font-medium tracking-wider transition-all ${
                              !setting.useCurve
                                ? 'bg-[rgba(var(--accent-rgb),0.2)] border border-[var(--accent)] text-white'
                                : 'border border-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            Fixed
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFanUseCurveSet(f.id, true)}
                            className={`px-3 py-1 rounded-md text-xs font-medium tracking-wider transition-all ${
                              setting.useCurve
                                ? 'bg-[rgba(var(--accent-rgb),0.2)] border border-[var(--accent)] text-white'
                                : 'border border-transparent text-slate-400 hover:text-white'
                            }`}
                          >
                            Curve
                          </button>
                        </div>
                      </div>
                      <span className="text-sm font-black" style={{ color: 'var(--accent)' }}>
                        {setting.useCurve ? `${f.liveBoost ?? 0}%` : `${setting.percent}%`}
                      </span>
                    </div>
                    <FilledSlider
                      min={0}
                      max={100}
                      step={10}
                      disabled={setting.useCurve}
                      value={setting.percent}
                      onChange={(e) => handleFanPercentChange(f.id, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>

            {caps?.fanTable && (
              <div className="mt-5 pt-4 border-t border-white/10 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-200 tracking-wider">EC Curve:</span>
                  {['Standard', 'Faster', 'Fastest'].map(t => (
                    <button key={t} onClick={() => pushProfile(p => ({ ...p, fanTable: t }))}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium tracking-wider ${
                        profile.fanTable === t ? 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white' : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                      }`}>
                      {t}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">
                  Hardware EC auto-fan ramp: Standard (quieter), Faster (balanced cooling), or Fastest (maximum cooling).
                </p>
              </div>
            )}
          </div>

          <div className="col-span-4 bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6 space-y-3 min-h-[260px]">
            <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2 mb-3">
              <Shield size={16} style={{ color: 'var(--accent)' }} /> Power &amp; Status
            </h3>
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between bg-black/40 rounded-xl p-3 border border-white/10">
                <span className="text-slate-400">Power Source</span>
                <span className="font-bold text-white">{telemetry?.onAcPower === false ? 'Battery' : 'AC Adapter'}</span>
              </div>
              <div className="flex justify-between bg-black/40 rounded-xl p-3 border border-white/10">
                <span className="text-slate-400">Policy Limit</span>
                <span className="font-bold" style={{ color: 'var(--accent)' }}>{powerLimit}</span>
              </div>
              <div className="flex justify-between bg-black/40 rounded-xl p-3 border border-white/10">
                <span className="text-slate-400">Requested / Effective</span>
                <span className="font-bold text-white">{telemetry?.requestedMode || 'Auto'} / {telemetry?.effectiveMode || 'Auto'}</span>
              </div>
              <div className="flex justify-between bg-black/40 rounded-xl p-3 border border-white/10">
                <span className="text-slate-400">Firmware Sync</span>
                <span className={`font-bold ${telemetry?.controlConfirmed ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {telemetry?.controlConfirmed ? 'Confirmed' : 'Pending'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const saveAppProfiles = (next) => {
    setAppProfiles(next);
    window.electron?.invoke('set-app-profiles', next).catch(() => {});
  };

  const addAppProfileRule = (item) => {
    if (!item?.exe) return;
    if (appProfiles.some(p => p.exe.toLowerCase() === item.exe.toLowerCase())) return;
    const next = [
      ...appProfiles,
      {
        exe: item.exe,
        exePath: item.exePath || null,
        name: item.name || item.exe.replace(/\.exe$/i, ''),
        launcher: item.launcher || 'App',
        steamAppId: item.steamAppId || (String(item.id || '').startsWith('steam-') ? String(item.id).slice(6) : null),
        epicAppName: item.epicAppName || null,
        xboxAumid: item.xboxAumid || null,
        riotProduct: item.riotProduct || null,
        riotPatchline: item.riotPatchline || null,
        bnetProductCode: item.bnetProductCode || null,
        ubisoftGameId: item.ubisoftGameId || null,
        gogGameId: item.gogGameId || null,
        iconDataUrl: item.iconDataUrl || null,
        coverUrl: item.coverUrl || null,
        fallbackCoverUrl: item.fallbackCoverUrl || null,
        operatingMode: 'Performance',
        fanMode: 'Auto',
        manual: {
          Cpu: { percent: 50, useCurve: false },
          Gpu: { percent: 50, useCurve: false },
        },
        curves: JSON.parse(JSON.stringify(profile.curves)),
        enabled: true,
      },
    ];
    saveAppProfiles(next);
  };

  const profilesPanelJSX = (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="w-full space-y-5">
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                <Zap size={16} style={{ color: 'var(--accent)' }} /> Games Profile
              </h3>
              <p className="text-xs font-medium text-slate-300 mt-1">
                Automatically apply System Mode, Fan Speeds, or Custom Curves when a game launches, and update live while playing.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {activeAppProfile && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300">
                  Active: {activeAppProfile.exe}
                </span>
              )}
              <button
                type="button"
                disabled={scanningGames}
                onClick={async () => {
                  setScanningGames(true);
                  if (!window.electron) {
                    setScannedGames([
                      {
                        id: 'steam-1091500',
                        name: 'Cyberpunk 2077',
                        exe: 'Cyberpunk2077.exe',
                        launcher: 'Steam',
                        coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/library_600x900.jpg',
                      },
                      {
                        id: 'steam-1245620',
                        name: 'ELDEN RING',
                        exe: 'eldenring.exe',
                        launcher: 'Steam',
                        coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg',
                      },
                      {
                        id: 'xbox-forza',
                        name: 'Forza Horizon 5',
                        exe: 'ForzaHorizon5.exe',
                        launcher: 'Xbox',
                        coverUrl: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1551360/library_600x900.jpg',
                      },
                      {
                        id: 'riot-valorant',
                        name: 'VALORANT',
                        exe: 'VALORANT-Win64-Shipping.exe',
                        launcher: 'Riot Games',
                      },
                    ]);
                    setScanningGames(false);
                    setShowScannedPicker(true);
                    return;
                  }
                  const res = await window.electron?.invoke('scan-installed-games').catch(() => null);
                  setScannedGames(res?.games || []);
                  setScanningGames(false);
                  setShowScannedPicker(true);
                }}
                className="px-4 py-2 rounded-lg text-black text-xs font-semibold tracking-wider transition-all hover:brightness-110 disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {scanningGames ? 'Scanning Games…' : 'Scan Installed Games'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await window.electron?.invoke('pick-app-exe').catch(() => null);
                  if (res?.ok) addAppProfileRule(res);
                }}
                className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold tracking-wider text-white hover:border-[var(--accent)] transition-colors flex items-center gap-1.5"
              >
                <Plus size={14} /> Add .exe
              </button>
              {appProfiles.length > 0 && !profileSelectMode && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileSelectMode(true);
                    setSelectedProfileExes([]);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 text-xs font-medium tracking-wider text-slate-200 hover:border-red-400/70 hover:text-red-300 transition-colors"
                >
                  Bulk Delete
                </button>
              )}
              {profileSelectMode && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedProfileExes.length === appProfiles.length) {
                        setSelectedProfileExes([]);
                      } else {
                        setSelectedProfileExes(appProfiles.map(p => p.exe.toLowerCase()));
                      }
                    }}
                    className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold tracking-wider text-white hover:border-[var(--accent)] transition-colors"
                  >
                    {selectedProfileExes.length === appProfiles.length ? 'Deselect All' : 'Select All'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedProfileExes.length === 0}
                    onClick={() => {
                      const delSet = new Set(selectedProfileExes);
                      saveAppProfiles(appProfiles.filter(p => !delSet.has(p.exe.toLowerCase())));
                      setSelectedProfileExes([]);
                      setProfileSelectMode(false);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-red-600/85 hover:bg-red-500 border border-red-400/60 text-xs font-semibold tracking-wider text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Delete Selected ({selectedProfileExes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileSelectMode(false);
                      setSelectedProfileExes([]);
                    }}
                    className="px-3 py-2 rounded-lg border border-white/15 bg-black/40 text-xs font-medium tracking-wider text-slate-300 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Scanned Installed Games Picker */}
          {showScannedPicker && (
            <div className="bg-black/60 border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-white tracking-wider">
                  Installed Games Found ({scannedGames.length})
                </span>
                <div className="flex items-center gap-2">
                  {scannedGames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const existing = new Set(appProfiles.map(p => p.exe.toLowerCase()));
                        const additions = scannedGames
                          .filter(g => !existing.has(g.exe.toLowerCase()))
                          .map(g => ({
                            exe: g.exe,
                            exePath: g.exePath || null,
                            name: g.name,
                            launcher: g.launcher || 'App',
                            steamAppId: g.steamAppId || (String(g.id || '').startsWith('steam-') ? String(g.id).slice(6) : null),
                            epicAppName: g.epicAppName || null,
                            xboxAumid: g.xboxAumid || null,
                            riotProduct: g.riotProduct || null,
                            riotPatchline: g.riotPatchline || null,
                            bnetProductCode: g.bnetProductCode || null,
                            ubisoftGameId: g.ubisoftGameId || null,
                            gogGameId: g.gogGameId || null,
                            iconDataUrl: g.iconDataUrl || null,
                            coverUrl: g.coverUrl || null,
                            fallbackCoverUrl: g.fallbackCoverUrl || null,
                            operatingMode: 'Performance',
                            fanMode: 'Auto',
                            manual: { Cpu: { percent: 50, useCurve: false }, Gpu: { percent: 50, useCurve: false } },
                            curves: JSON.parse(JSON.stringify(profile.curves)),
                            enabled: true,
                          }));
                        if (additions.length) saveAppProfiles([...appProfiles, ...additions]);
                        setShowScannedPicker(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-white hover:border-[var(--accent)]"
                    >
                      Add All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowScannedPicker(false)}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              {scannedGames.length === 0 ? (
                <div className="text-xs font-medium text-slate-300 text-center py-4">
                  No installed Steam, Epic, Xbox, Ubisoft, Battle.net, EA, GOG, or Riot games detected. Use &ldquo;Add .exe&rdquo; to add manually.
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto space-y-4 pr-1">
                  {Object.entries(
                    scannedGames.reduce((acc, g) => {
                      const key = g.launcher || 'Other';
                      if (!acc[key]) acc[key] = [];
                      acc[key].push(g);
                      return acc;
                    }, {})
                  ).map(([launcherName, launcherGames]) => (
                    <div key={launcherName} className="space-y-2">
                      <div className="flex items-center gap-2 px-1 py-1 border-b border-white/10">
                        <LauncherIcon launcher={launcherName} sizeClass="w-4 h-4" />
                        <span className="text-xs font-black text-white tracking-wider">{launcherName}</span>
                        <span className="text-xs font-bold text-slate-400">({launcherGames.length})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {launcherGames.map(g => {
                          const added = appProfiles.some(p => p.exe.toLowerCase() === g.exe.toLowerCase());
                          const thumbSrc = g.coverUrl || g.fallbackCoverUrl || g.iconDataUrl;
                          return (
                            <button
                              key={g.id || g.exe}
                              type="button"
                              disabled={added}
                              onClick={() => addAppProfileRule(g)}
                              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-[var(--accent)] disabled:opacity-45 text-left transition-colors"
                            >
                              <div className="w-11 h-14 rounded-lg bg-black/60 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                                {thumbSrc ? (
                                  <img
                                    src={thumbSrc}
                                    alt={g.name}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      if (g.fallbackCoverUrl && e.currentTarget.src !== g.fallbackCoverUrl) {
                                        e.currentTarget.src = g.fallbackCoverUrl;
                                      } else if (g.iconDataUrl && e.currentTarget.src !== g.iconDataUrl) {
                                        e.currentTarget.src = g.iconDataUrl;
                                        e.currentTarget.className = 'w-7 h-7 object-contain';
                                      } else {
                                        e.currentTarget.style.display = 'none';
                                      }
                                    }}
                                  />
                                ) : (
                                  <Zap size={16} className="text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium text-white truncate">{g.name}</div>
                              </div>
                              <span className="text-xs font-medium text-slate-200 shrink-0">{added ? 'Added' : '+ Add'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* 3D Profile Tiles Grid */}
        {appProfiles.length === 0 ? (
          <div className="bg-[rgba(var(--surface-rgb),0.6)] rounded-2xl border border-white/10 p-10 text-center text-xs font-medium text-slate-300">
            No game profiles yet. Scan your installed games or click &ldquo;Add .exe&rdquo; above.
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,305px))] gap-5">
            {appProfiles.map((rule, idx) => (
              <ProfileTile3D
                key={rule.exe}
                rule={rule}
                isActive={activeAppProfile?.exe?.toLowerCase() === rule.exe.toLowerCase()}
                supportedModes={supportedModes}
                selectionMode={profileSelectMode}
                selected={selectedProfileExes.includes(rule.exe.toLowerCase())}
                onToggleSelect={() => {
                  const key = rule.exe.toLowerCase();
                  setSelectedProfileExes(prev =>
                    prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]
                  );
                }}
                onUpdate={(patch) => {
                  const next = appProfiles.map((r, i) => i === idx ? { ...r, ...patch } : r);
                  saveAppProfiles(next);
                }}
                onDelete={() => {
                  const next = appProfiles.filter((_, i) => i !== idx);
                  saveAppProfiles(next);
                }}
                onOpenCurveEditor={() => {
                  setCurveTargetExe(rule.exe);
                  setIsCurveEditorOpen(true);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const singleColorPreviewLighting = {
    effect: 'Static',
    brightness: kbLighting?.brightness ?? 100,
    zones: Array.from({ length: 4 }, () => ({
      on: (kbLighting?.brightness ?? 100) > 0,
      color: '#ff6a00',
    })),
  };

  const personalPanelJSX = (
    <div className="flex-1 p-5 overflow-y-auto">
      <div className="w-full space-y-4">
        {/* TOP BANNER */}
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-white tracking-wider flex items-center gap-2">
              <Keyboard size={18} style={{ color: 'var(--accent)' }} /> Keyboard Lighting
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">Customize your keyboard lighting effects.</p>
          </div>
          <div className="flex items-center gap-2">
            {hasRgbKeyboard && rgbPanelTab === 'static' && (
              <button onClick={() => setSyncAll(!syncAll)}
                className={`flex items-center gap-1 text-xs font-semibold tracking-wider px-2.5 py-1 rounded-lg border transition-all ${syncAll ? 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white' : 'border-white/10 text-slate-400 hover:border-white/25'}`}>
                <Layers size={10} /> Sync All
              </button>
            )}
            <span className="text-[10px] font-bold tracking-widest px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">
              {hasRgbKeyboard ? kbLighting.effect : 'Single-Color Backlight'} · {kbLighting.brightness ?? 100}%
            </span>
            {hasRgbKeyboard && (
              <button onClick={() => { setRgbPanelTab('static'); pushLighting(DEFAULT_LIGHTING, true); }} title="Reset Lighting" className="p-2 hover:bg-white/5 rounded-lg border border-white/10" style={{ color: 'var(--accent)' }}>
                <RefreshCw size={14} />
              </button>
            )}
          </div>
        </div>

        {/* MAIN 2-COLUMN LAYOUT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT: Live Keyboard Preview + Effect Settings */}
          <div className={`${hasRgbKeyboard ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
            {/* Live Keyboard Preview */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-black text-white tracking-widest flex items-center gap-2">
                  <Keyboard size={18} style={{ color: 'var(--accent)' }} /> Live Keyboard Preview
                </h3>
              </div>

              <KeyboardPreview
                lighting={hasRgbKeyboard ? kbLighting : singleColorPreviewLighting}
                interactive={hasRgbKeyboard && rgbPanelTab === 'static'}
                brand={activeBrand}
                onZoneClick={(zoneIdx) => {
                  if (hasRgbKeyboard && rgbPanelTab === 'static' && kbLighting.effect === 'Static') {
                    toggleZoneOn(zoneIdx);
                  }
                }}
              />

              {/* Zonal RGB Color Changer — Static Page Only */}
              {hasRgbKeyboard && rgbPanelTab === 'static' && (
                <div className="grid grid-cols-4 gap-3 pt-1">
                  {(kbLighting.zones || DEFAULT_LIGHTING.zones).map((z, idx) => (
                    <div key={idx} className="bg-black/40 rounded-xl px-3.5 py-2.5 border border-white/10 flex items-center justify-between">
                      <button onClick={() => toggleZoneOn(idx)} className={`text-xs font-medium ${z.on ? 'text-slate-200' : 'text-slate-600 line-through'}`}>
                        {ZONE_NAMES[idx] || `Z${idx + 1}`}
                      </button>
                      <label className="relative cursor-pointer">
                        <div className="w-6 h-6 rounded-lg border border-white/20" style={{ backgroundColor: z.color, opacity: z.on ? 1 : 0.3 }}>
                          <input type="color" value={z.color} onChange={(e) => updateZoneColor(idx, e.target.value)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                        </div>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Effect Settings */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 space-y-4">
              {!hasRgbKeyboard ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-white tracking-wider">Keyboard Backlight Brightness</div>
                      <div className="text-[10px] text-slate-400">Single-color backlight detected (RGB zones are not supported on this model)</div>
                    </div>
                    <span className="text-xs font-black" style={{ color: 'var(--accent)' }}>{kbLighting.brightness ?? 100}%</span>
                  </div>
                  <FilledSlider
                    min={0}
                    max={100}
                    step={25}
                    value={kbLighting.brightness ?? 100}
                    onChange={(e) => pushLighting({ ...kbLighting, brightness: parseInt(e.target.value, 10) })}
                  />
                </div>
              ) : rgbPanelTab === 'static' ? (
                <div className="grid grid-cols-12 gap-5 items-center">
                  <div className="col-span-6">
                    <label className="text-xs font-bold text-slate-200 tracking-wider block mb-2">Color presets</label>
                    <div className="flex gap-2.5 flex-wrap items-center">
                      {rgbProfiles.map((p, idx) => (
                        <div key={idx} className="relative group">
                          <button
                            onClick={() => pushLighting({
                              ...kbLighting,
                              effect: 'Static',
                              effectColor: p[0],
                              zones: p.map(color => ({ on: true, color })),
                            }, true)}
                            className={`w-9 h-9 rounded-lg border-2 overflow-hidden flex flex-wrap transition-all hover:scale-110 ${(kbLighting.zones?.[0]?.color || '') === p[0] ? 'border-white scale-105' : 'border-transparent'}`}
                            style={{ boxShadow: `0 0 10px ${p[0]}40` }}
                          >
                            {p.map((c, i) => <div key={i} className="w-1/2 h-1/2" style={{ backgroundColor: c }} />)}
                          </button>
                          {rgbProfiles.length > 1 && (
                            <button
                              type="button"
                              title="Delete preset"
                              onClick={(e) => { e.stopPropagation(); deleteRgbPreset(idx); }}
                              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black border border-white/30 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 hover:border-red-400"
                            >
                              <X size={9} />
                            </button>
                          )}
                        </div>
                      ))}

                      {showAddPreset ? (
                        <div className="flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-lg px-2 py-1">
                          <input
                            type="color"
                            value={newPresetColor}
                            onChange={(e) => setNewPresetColor(e.target.value)}
                            className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                          />
                          <button
                            type="button"
                            onClick={() => addRgbPreset(newPresetColor)}
                            className="px-2.5 py-1 rounded text-xs font-semibold text-black"
                            style={{ backgroundColor: 'var(--accent)' }}
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddPreset(false)}
                            className="p-0.5 text-slate-400 hover:text-white"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Add color preset"
                          onClick={() => setShowAddPreset(true)}
                          className="w-9 h-9 rounded-lg border border-dashed border-white/25 bg-black/40 hover:border-[var(--accent)] text-slate-300 hover:text-white flex items-center justify-center transition-all"
                        >
                          <Plus size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="col-span-6">
                    <div className="flex justify-between mb-2">
                      <label className="text-xs font-bold text-slate-200 tracking-wider">Brightness</label>
                      <span className="text-xs font-black" style={{ color: 'var(--accent)' }}>{kbLighting.brightness}%</span>
                    </div>
                    <FilledSlider min={0} max={100} step={25} value={kbLighting.brightness} onChange={(e) => pushLighting({ ...kbLighting, effect: 'Static', brightness: parseInt(e.target.value, 10) })} />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs font-black text-white tracking-wider">Effect Settings</div>
                  <div className="grid grid-cols-12 gap-5 items-end">
                    <div className="col-span-5">
                      <div className="flex justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-200 tracking-wider">
                          Speed ({EFFECT_META[kbLighting.effect]?.name || kbLighting.effect})
                        </label>
                        <span className="text-xs font-black" style={{ color: 'var(--accent)' }}>LVL {kbLighting.speed}</span>
                      </div>
                      <FilledSlider
                        min={1}
                        max={9}
                        step={1}
                        value={kbLighting.speed}
                        onChange={(e) => updateEffectSpeed(parseInt(e.target.value, 10))}
                      />
                    </div>
                    <div className="col-span-4">
                      <div className="flex justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-200 tracking-wider">Brightness</label>
                        <span className="text-xs font-black" style={{ color: 'var(--accent)' }}>{kbLighting.brightness}%</span>
                      </div>
                      <FilledSlider min={0} max={100} step={25} value={kbLighting.brightness} onChange={(e) => pushLighting({ ...kbLighting, brightness: parseInt(e.target.value, 10) })} />
                    </div>
                    <div className="col-span-3 flex items-end justify-end gap-3">
                      {SINGLE_COLOR_EFFECTS.has(kbLighting.effect) && (
                        <div>
                          <label className="text-xs font-bold text-slate-200 tracking-wider block mb-1.5">Color</label>
                          <label className="relative cursor-pointer block">
                            <div className="w-7 h-7 rounded-lg border border-white/25" style={{ backgroundColor: kbLighting.effectColor || '#00e5ff' }}>
                              <input type="color" value={kbLighting.effectColor || '#00e5ff'} onChange={(e) => pushLighting({ ...kbLighting, effectColor: e.target.value }, false)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                            </div>
                          </label>
                        </div>
                      )}
                      {(kbLighting.effect === 'Wave' || kbLighting.effect === 'Shifting' || kbLighting.effect === 'Meteor') && (
                        <div>
                          <label className="text-xs font-bold text-slate-200 tracking-wider block mb-1.5">Direction</label>
                          <div className="flex items-center gap-1.5">
                            {['Left', 'Right'].map(dir => (
                              <button key={dir} onClick={() => pushLighting({ ...kbLighting, direction: dir }, true)}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                  kbLighting.direction === dir ? 'bg-[rgba(var(--accent-rgb),0.2)] border-[var(--accent)] text-white' : 'bg-black/40 border-white/15 text-slate-200 hover:text-white hover:border-white/30'
                                }`}>
                                {dir}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {caps?.keyboard?.backlightAutoOff && (
                <div className="pt-3 border-t border-white/10">
                  <ToggleWidget
                    checked={Boolean(keyboardSettings.backlightAutoOff ?? snapshot?.keyboard?.backlightAutoOff)}
                    onChange={(val) => updateKeyboardSetting('backlightAutoOff', val)}
                    className="px-4 py-2.5"
                  >
                    <span className="text-xs font-bold text-slate-200 tracking-wider">Backlight Auto-Off</span>
                    <ToggleSwitch
                      checked={Boolean(keyboardSettings.backlightAutoOff ?? snapshot?.keyboard?.backlightAutoOff)}
                      onChange={(val) => updateKeyboardSetting('backlightAutoOff', val)}
                    />
                  </ToggleWidget>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Lighting Effects Panel */}
          {hasRgbKeyboard && (
            <div className="lg:col-span-4 bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 flex flex-col gap-4 h-full">
              <div className="text-xs font-black text-white tracking-wider">Lighting Effects</div>

              <div className="flex bg-black/50 p-1 rounded-xl border border-white/10">
                {[
                  { id: 'static', label: 'Static' },
                  { id: 'animated', label: 'Animated' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setRgbPanelTab(tab.id);
                      if (tab.id === 'static' && kbLighting.effect !== 'Static') {
                        setLastAnimatedEffect(kbLighting.effect);
                        try { localStorage.setItem('nitro-last-animated-effect', kbLighting.effect); } catch {}
                        selectLightingEffect('Static');
                      } else if (tab.id === 'animated' && kbLighting.effect === 'Static') {
                        selectLightingEffect(lastAnimatedEffect || 'Wave');
                      }
                    }}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium tracking-wider transition-all ${
                      rgbPanelTab === tab.id ? 'text-black shadow' : 'text-slate-400 hover:text-white'
                    }`}
                    style={rgbPanelTab === tab.id ? { backgroundColor: 'var(--accent)' } : undefined}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 grid grid-cols-2 auto-rows-fr gap-2.5">
                {(() => {
                  const visibleEffects = supportedEffects.filter(e => e !== 'Static').slice(0, 12);
                  return visibleEffects.map((eff, idx) => {
                    const meta = EFFECT_META[eff] || { name: eff, icon: Sparkles };
                    const IconComp = meta.icon;
                    const active = kbLighting.effect === eff;
                    const isOddLast = visibleEffects.length % 2 === 1 && idx === visibleEffects.length - 1;
                    return (
                      <button key={eff} onClick={() => { setRgbPanelTab('animated'); selectLightingEffect(eff); }}
                        className={`h-full px-3 py-3 rounded-xl border flex items-center justify-center gap-2.5 transition-all ${isOddLast ? 'col-span-2' : ''} ${
                          active ? 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white' : 'bg-black/40 border-white/10 text-slate-200 hover:text-white hover:border-white/25'
                        }`}>
                        <IconComp size={18} style={{ color: active ? 'var(--accent)' : undefined }} />
                        <span className="text-[13px] font-medium truncate">{meta.name}</span>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const powerBootPanelJSX = (
    <div className="flex-1 p-5 overflow-y-auto">
      <div className="w-full space-y-4">
        {/* TOP BANNER */}
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-white tracking-wider flex items-center gap-2">
              <Battery size={16} style={{ color: 'var(--accent)' }} /> Power &amp; Boot
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Manage power, display, and boot settings.</p>
          </div>
          <span className="text-[11px] font-bold tracking-wider px-3 py-1 rounded-full bg-white/5 border border-white/10 text-emerald-400">
            {telemetry?.onAcPower === false ? 'On Battery' : 'AC Connected'}
            {telemetry?.battery?.percent != null ? ` · ${telemetry.battery.percent}%` : ''}
          </span>
        </div>

        {/* MAIN 2-COLUMN LAYOUT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT: Power & GPU Routing + Display Settings */}
          <div className="lg:col-span-7 space-y-4">
            {/* Power & GPU Routing */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                <Battery size={16} style={{ color: 'var(--accent)' }} /> Power &amp; GPU Routing
              </h3>

              <ToggleWidget
                disabled={!caps?.usbCharging}
                checked={Boolean((powerSettings.usbCharging ?? snapshot?.firmware?.usbCharging)?.on)}
                onChange={(val) => updatePowerSetting({
                  usbCharging: {
                    on: val,
                    floor: (powerSettings.usbCharging ?? snapshot?.firmware?.usbCharging)?.floor || 30,
                  },
                })}
              >
                <div>
                  <div className="text-xs font-bold text-white">Power-off USB Charging</div>
                  <div className="text-xs font-medium text-slate-300 mt-0.5">
                    {caps?.usbCharging
                      ? `Charge devices over USB while off (floor: ${(powerSettings.usbCharging ?? snapshot?.firmware?.usbCharging)?.floor || 30}%)`
                      : 'Not reported by current firmware probe'}
                  </div>
                </div>
                <ToggleSwitch
                  disabled={!caps?.usbCharging}
                  checked={Boolean((powerSettings.usbCharging ?? snapshot?.firmware?.usbCharging)?.on)}
                  onChange={(val) => updatePowerSetting({
                    usbCharging: {
                      on: val,
                      floor: (powerSettings.usbCharging ?? snapshot?.firmware?.usbCharging)?.floor || 30,
                    },
                  })}
                />
              </ToggleWidget>

              <div className="bg-black/40 rounded-xl p-4 border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">GPU MUX Mode</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                        Requires reboot
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-300 mt-0.5">
                      {caps?.gpuModeSwitch ? 'Switch display routing between Hybrid and Discrete GPU' : 'MUX switch not detected on this model'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {['Hybrid', 'Discrete', ...(caps?.gpuModeAutomatic ? ['Automatic'] : [])].map(m => {
                      const active = (gpuModeStatus.pendingRestartMode || snapshot?.firmware?.gpuMode) === m;
                      return (
                        <button
                          key={m}
                          disabled={!caps?.gpuModeSwitch || gpuModeStatus.applying}
                          onClick={async () => {
                            setGpuModeStatus({ applying: true, pendingRestartMode: null, error: null });
                            try {
                              const res = await window.nitro?.setGpuMode(m);
                              if (res?.snapshot) setSnapshot(res.snapshot);
                              const applied = res?.ok && (!res?.appliedMode || res.appliedMode === m);
                              if (applied) {
                                setGpuModeStatus({ applying: false, pendingRestartMode: m, error: null });
                              } else {
                                setGpuModeStatus({
                                  applying: false,
                                  pendingRestartMode: null,
                                  error: res?.error || `Failed to apply ${m} mode in firmware.`,
                                });
                              }
                            } catch {
                              setGpuModeStatus({
                                applying: false,
                                pendingRestartMode: null,
                                error: `Could not switch GPU mode to ${m}. Your laptop may not support this feature. (Error NH-GPU01)`,
                              });
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs border disabled:opacity-40 transition-colors ${
                            active ? 'bg-[rgba(var(--accent-rgb),0.2)] border-[var(--accent)] text-white font-semibold' : 'border-white/10 text-slate-400 font-medium hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {gpuModeStatus.pendingRestartMode && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[rgba(var(--accent-rgb),0.12)] border border-[rgba(var(--accent-rgb),0.4)]">
                    <span className="text-xs font-medium text-white">
                      GPU mode set to <span className="font-semibold">{gpuModeStatus.pendingRestartMode}</span>. Please restart your PC for it to take effect.
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => window.electron?.invoke('restart-pc').catch(() => {})}
                        className="px-3 py-1 rounded-md bg-[var(--accent)] text-white text-xs font-semibold hover:brightness-110 transition-all"
                      >
                        Restart Now
                      </button>
                      <button
                        type="button"
                        onClick={() => setGpuModeStatus(s => ({ ...s, pendingRestartMode: null }))}
                        className="px-2.5 py-1 rounded-md border border-white/15 bg-white/5 text-slate-300 hover:text-white text-xs font-medium transition-colors"
                      >
                        Later
                      </button>
                    </div>
                  </div>
                )}

                {gpuModeStatus.error && (
                  <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/35 text-xs font-medium text-red-300">
                    {gpuModeStatus.error}
                  </div>
                )}
              </div>

              <ToggleWidget
                checked={cpuBoostDisabled}
                onChange={async (val) => {
                  setCpuBoostDisabled(val);
                  const res = await window.electron?.invoke('set-cpu-boost-config', val).catch(() => null);
                  if (res && typeof res.disabled === 'boolean') setCpuBoostDisabled(res.disabled);
                }}
              >
                <div>
                  <div className="text-xs font-bold text-white">Disable Processor Boost (Cooler Temps)</div>
                  <div className="text-xs font-medium text-slate-300 mt-0.5">
                    Limits CPU to its base clock frequency for lower temperatures and quieter fans (off by default).
                  </div>
                </div>
                <ToggleSwitch
                  checked={cpuBoostDisabled}
                  onChange={async (val) => {
                    setCpuBoostDisabled(val);
                    const res = await window.electron?.invoke('set-cpu-boost-config', val).catch(() => null);
                    if (res && typeof res.disabled === 'boolean') setCpuBoostDisabled(res.disabled);
                  }}
                />
              </ToggleWidget>
            </div>

            {/* Display Settings */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                <Monitor size={16} style={{ color: 'var(--accent)' }} /> Display Settings
              </h3>

              <div className="bg-black/40 rounded-xl border border-white/10 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={Boolean(refreshRateConfig.enabled)}
                  onClick={async () => {
                    const val = !refreshRateConfig.enabled;
                    const targetHz = refreshRateConfig.batteryRefreshHz || refreshRateConfig.supportedHz?.[0] || 60;
                    setRefreshRateConfig(prev => ({ ...prev, enabled: val, batteryRefreshHz: targetHz }));
                    await window.electron?.invoke('set-refresh-rate-config', { enabled: val, batteryRefreshHz: targetHz }).catch(() => {});
                    const refreshed = await window.electron?.invoke('get-refresh-rate-config').catch(() => null);
                    if (refreshed) setRefreshRateConfig(refreshed);
                  }}
                  className="flex items-center justify-between p-4 cursor-pointer transition-colors hover:bg-white/[0.03]"
                >
                  <div>
                    <div className="text-xs font-bold text-white">Auto Refresh Rate on Battery</div>
                    <div className="text-xs font-medium text-slate-300 mt-0.5">
                      Switch monitor refresh rate automatically when unplugged, and restore on AC
                      {refreshRateConfig.currentHz ? ` (Current: ${refreshRateConfig.currentHz} Hz)` : ''}.
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(refreshRateConfig.enabled)}
                    onChange={async (val) => {
                      const targetHz = refreshRateConfig.batteryRefreshHz || refreshRateConfig.supportedHz?.[0] || 60;
                      setRefreshRateConfig(prev => ({ ...prev, enabled: val, batteryRefreshHz: targetHz }));
                      await window.electron?.invoke('set-refresh-rate-config', { enabled: val, batteryRefreshHz: targetHz }).catch(() => {});
                      const refreshed = await window.electron?.invoke('get-refresh-rate-config').catch(() => null);
                      if (refreshed) setRefreshRateConfig(refreshed);
                    }}
                  />
                </div>
                {refreshRateConfig.supportedHz?.length > 0 && (
                  <div className="flex items-center justify-between px-4 pb-4 pt-2.5 border-t border-white/10 gap-3 flex-wrap">
                    <span className="text-xs font-bold text-slate-200 tracking-wider">Battery Refresh Rate</span>
                    <div className="flex gap-1.5 flex-wrap">
                      {refreshRateConfig.supportedHz.map(hz => (
                        <button
                          key={hz}
                          type="button"
                          onClick={async () => {
                            setRefreshRateConfig(prev => ({ ...prev, batteryRefreshHz: hz }));
                            await window.electron?.invoke('set-refresh-rate-config', { enabled: refreshRateConfig.enabled, batteryRefreshHz: hz }).catch(() => {});
                            const refreshed = await window.electron?.invoke('get-refresh-rate-config').catch(() => null);
                            if (refreshed) setRefreshRateConfig(refreshed);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            refreshRateConfig.batteryRefreshHz === hz
                              ? 'bg-[rgba(var(--accent-rgb),0.2)] border-[var(--accent)] text-white'
                              : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {hz} Hz
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Bluelight Shield */}
              <div className="bg-black/40 rounded-xl border border-white/10 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={Boolean(bluelightConfig.enabled)}
                  onClick={async () => {
                    const val = !bluelightConfig.enabled;
                    setBluelightConfig(prev => ({ ...prev, enabled: val }));
                    await window.electron?.invoke('set-bluelight-config', { enabled: val, level: bluelightConfig.level }).catch(() => {});
                  }}
                  className="flex items-center justify-between p-4 cursor-pointer transition-colors hover:bg-white/[0.03]"
                >
                  <div>
                    <div className="text-xs font-bold text-white">Bluelight Shield</div>
                    <div className="text-xs font-medium text-slate-300 mt-0.5">
                      Reduce blue light emission across all connected displays ({bluelightConfig.enabled ? `${bluelightConfig.level}%` : 'Off'}).
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(bluelightConfig.enabled)}
                    onChange={async (val) => {
                      setBluelightConfig(prev => ({ ...prev, enabled: val }));
                      await window.electron?.invoke('set-bluelight-config', { enabled: val, level: bluelightConfig.level }).catch(() => {});
                    }}
                  />
                </div>

                <div className={`px-4 pb-4 pt-2.5 border-t border-white/10 space-y-3 transition-opacity ${bluelightConfig.enabled ? 'opacity-100' : 'opacity-40'}`}>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-xs font-bold text-slate-200 tracking-wider">Reduction Level</span>
                    <div className="flex gap-1.5 flex-wrap">
                      {[
                        { label: 'Low', level: 20 },
                        { label: 'Medium', level: 35 },
                        { label: 'High', level: 50 },
                        { label: 'Long Hour', level: 65 },
                      ].map(preset => {
                        const active = bluelightConfig.enabled && bluelightConfig.level === preset.level;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={async () => {
                              setBluelightConfig({ enabled: true, level: preset.level });
                              await window.electron?.invoke('set-bluelight-config', { enabled: true, level: preset.level }).catch(() => {});
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                              active
                                ? 'bg-[rgba(var(--accent-rgb),0.2)] border-[var(--accent)] text-white'
                                : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <FilledSlider
                        min={10}
                        max={80}
                        step={5}
                        value={bluelightConfig.level}
                        onChange={async (e) => {
                          const val = Number(e.target.value);
                          setBluelightConfig({ enabled: true, level: val });
                          await window.electron?.invoke('set-bluelight-config', { enabled: true, level: val }).catch(() => {});
                        }}
                      />
                    </div>
                    <span className="text-xs font-bold text-white tabular-nums w-10 text-right">{bluelightConfig.level}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Boot Customization (HackBGRT) */}
          <div className="lg:col-span-5 bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 flex flex-col gap-4 h-full">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
                <Monitor size={16} style={{ color: 'var(--accent)' }} /> Boot Customization
              </h3>
              <ToggleSwitch
                checked={bootCustomEnabled}
                onChange={(val) => {
                  setBootCustomEnabled(val);
                  try { localStorage.setItem('nitro-boot-custom-enabled', String(val)); } catch {}
                  if (val) refreshHackbgrtStatus();
                }}
              />
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/45 flex items-center gap-2.5 text-red-300">
              <AlertTriangle size={15} className="shrink-0 text-red-400" />
              <span className="text-xs font-black tracking-wide">Advanced (proceed with caution)</span>
            </div>

            {!bootCustomEnabled ? (
              <div className="flex-1 flex flex-col justify-center items-center text-center p-6 rounded-xl bg-black/30 border border-white/10 space-y-2">
                <Monitor size={28} className="text-slate-500" />
                <div className="text-xs font-bold text-slate-300">Boot Customization is Off</div>
                <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                  Enable the toggle above to customize your UEFI boot splash logo via HackBGRT.
                </p>
              </div>
            ) : (
              <>

                {(hackbgrtInfo?.bitlockerEnabled || bootBitlockerBlocked) && (
                  <div className="px-3.5 py-3 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-200 space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 font-black text-amber-300">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>BitLocker Detected — Action Blocked</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-100/90">
                      HackBGRT is not compatible with BitLocker. Please disable BitLocker before installing or applying a boot logo.{' '}
                      <button
                        type="button"
                        onClick={() => window.electron?.send('open-external', BITLOCKER_LEARN_URL)}
                        className="underline font-bold text-white hover:text-amber-300"
                      >
                        Click here to learn
                      </button>
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-white tracking-wide">Boot logo</span>
                  <span className={`ml-auto text-[10px] font-bold px-2.5 py-0.5 rounded-full tracking-wide border ${
                    hackbgrtInfo?.installed
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-black/40 border-white/15 text-slate-200'
                  }`}>
                    {hackbgrtInfo?.installed
                      ? (hackbgrtInfo.bgrtEntry ? 'HackBGRT installed · BGRT entry active' : 'HackBGRT found in EFI')
                      : 'Auto-installs silently on apply'}
                  </span>
                </div>

                <div
                  onClick={() => bootInputRef.current?.click()}
                  className="w-full flex-1 min-h-[200px] rounded-xl border-2 border-dashed border-white/25 hover:border-[var(--accent)] hover:bg-black/40 transition-all cursor-pointer flex flex-col items-center justify-center relative overflow-hidden p-3"
                >
                  {(bootPreview || hackbgrtInfo?.splashDataUrl) ? (
                    <>
                      <img src={bootPreview || hackbgrtInfo.splashDataUrl} alt="Preview" className="w-full h-full object-contain" />
                      {!bootPreview && hackbgrtInfo?.splashDataUrl && (
                        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-black tracking-wide bg-black/85 px-2 py-0.5 rounded text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
                          Active EFI logo
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <Upload size={26} className="text-slate-300 mb-2" />
                      <span className="text-xs font-bold text-slate-200 text-center px-3">Select image</span>
                      <span className="text-[11px] text-slate-400 mt-1">
                        {bootFile ? `${bootFile.name} (${Math.round(bootFile.size / 1024)} KB)` : 'No image uploaded yet'}
                      </span>
                    </>
                  )}
                  <input ref={bootInputRef} type="file" accept="image/png,image/jpeg,image/bmp" className="hidden" onChange={handleBootFileChange} />
                </div>

                <div className="text-[11px] text-slate-300 bg-black/30 border border-white/10 rounded-lg px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span>Recommended size: <strong className="text-white">500 × 500 px max</strong></span>
                    <span className="text-slate-400">PNG / JPG / BMP</span>
                  </div>
                  <div className="text-slate-400">Keep the background color black for better blending.</div>
                </div>

                {bootFile && (
                  <div className="text-xs text-slate-200 flex items-center gap-2">
                    <span className="font-black text-white truncate">{bootFile.name}</span>
                    <span className="text-slate-300 shrink-0">({Math.round(bootFile.size / 1024)} KB)</span>
                    <button
                      onClick={() => {
                        setBootFile(null);
                        setBootPreview(null);
                        setBootStatus('idle');
                        setBootMsg('');
                        setBootInstructionsRead(false);
                      }}
                      className="ml-auto text-slate-300 hover:text-red-400 transition-all"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                {bootStatus === 'success' && (
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <CheckCircle size={15} /> {bootMsg}
                  </div>
                )}
                {bootStatus === 'error' && (
                  <div className="text-xs font-bold text-red-400 leading-snug">{bootMsg}</div>
                )}
                {hackbgrtUninstallStatus === 'done' && (
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <CheckCircle size={15} /> {hackbgrtUninstallMsg}
                  </div>
                )}
                {hackbgrtUninstallStatus === 'error' && (
                  <div className="text-xs font-bold text-red-400 leading-snug">{hackbgrtUninstallMsg}</div>
                )}

                <div className="flex flex-col gap-2">
                  {bootFile && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => setIsBootInstructionsOpen(true)}
                        className="flex-1 px-3 py-2.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white hover:border-[var(--accent)] transition-all"
                      >
                        {bootInstructionsRead ? 'Instructions read' : 'Read Secure Boot instructions'}
                      </button>
                      <button
                        onClick={handleBootApply}
                        disabled={!bootInstructionsRead || bootStatus === 'applying' || Boolean(hackbgrtInfo?.bitlockerEnabled)}
                        className="flex-1 px-4 py-2.5 rounded-xl text-black text-xs font-semibold tracking-wide hover:brightness-110 transition-all disabled:opacity-40 disabled:pointer-events-none"
                        style={{ backgroundColor: 'var(--accent)', boxShadow: '0 0 20px rgba(var(--accent-rgb), 0.3)' }}
                      >
                        {bootStatus === 'applying' ? 'Applying…' : 'Apply boot logo'}
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={checkHackbgrtUpdate}
                      disabled={hackbgrtUpdate.checking}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 border border-white/20 text-xs font-semibold text-slate-200 hover:border-[var(--accent)] transition-all disabled:opacity-50"
                    >
                      {hackbgrtUpdate.checking ? 'Checking…' : 'Check for update'}
                    </button>
                    {hackbgrtInfo?.installed && (
                      <button
                        type="button"
                        onClick={handleHackbgrtUninstall}
                        disabled={hackbgrtUninstallStatus === 'uninstalling'}
                        className="px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs font-semibold text-red-300 hover:bg-red-500/25 transition-all disabled:opacity-50"
                      >
                        {hackbgrtUninstallStatus === 'uninstalling' ? 'Uninstalling…' : 'Uninstall HackBGRT'}
                      </button>
                    )}
                  </div>
                </div>

                {hackbgrtUpdate.ok === true && (
                  <div className="text-xs font-semibold flex items-center gap-2">
                    {hackbgrtUpdate.updateAvailable ? (
                      <>
                        <span className="text-amber-300">
                          Update available: v{hackbgrtUpdate.latestVersion} (bundled v{hackbgrtUpdate.currentVersion})
                        </span>
                        <button
                          onClick={() => window.electron?.send('open-external', hackbgrtUpdate.releaseUrl)}
                          className="underline font-medium"
                          style={{ color: 'var(--accent)' }}
                        >
                          Download
                        </button>
                      </>
                    ) : (
                      <span className="text-emerald-300">
                        HackBGRT is up to date (v{hackbgrtUpdate.currentVersion})
                      </span>
                    )}
                  </div>
                )}
                {hackbgrtUpdate.ok === false && hackbgrtUpdate.error && (
                  <div className="text-xs text-slate-300">Update check skipped: {hackbgrtUpdate.error}</div>
                )}

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Image is converted to 24-bit BMP and written to <span className="text-white font-semibold">\EFI\HackBGRT\splash.bmp</span>.
                </p>

                {hackbgrtMissing && (
                  <div className="mt-auto p-4 rounded-xl border border-[rgba(var(--accent-rgb),0.3)] bg-[rgba(var(--accent-rgb),0.06)]">
                    <div className="flex items-center gap-3 mb-2">
                      <AlertTriangle size={14} style={{ color: 'var(--accent)' }} />
                      <span className="text-[11px] font-black tracking-widest" style={{ color: 'var(--accent)' }}>HackBGRT Not Installed</span>
                    </div>
                    <p className="text-xs font-medium text-slate-300 mb-3">HackBGRT was not found on your EFI partition. Click below to install it silently.</p>
                    {hackbgrtInstallStatus === 'done' && (
                      <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-400 mb-2">
                        <CheckCircle size={14} /> {hackbgrtInstallMsg}
                      </div>
                    )}
                    {hackbgrtInstallStatus === 'error' && (
                      <div className="text-[11px] font-bold text-red-400 mb-2">{hackbgrtInstallMsg}</div>
                    )}
                    <button
                      onClick={handleHackbgrtInstall}
                      disabled={hackbgrtInstallStatus === 'installing' || Boolean(hackbgrtInfo?.bitlockerEnabled)}
                      className="px-6 py-2.5 rounded-xl bg-black/50 border border-[var(--accent)] text-xs font-semibold tracking-widest hover:bg-white/10 transition-all disabled:opacity-40 disabled:pointer-events-none"
                      style={{ color: 'var(--accent)' }}
                    >
                      {hackbgrtInstallStatus === 'installing' ? 'Installing HackBGRT…' : 'Install HackBGRT'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const monitoringPanelJSX = (
    <div className="flex-1 p-5 overflow-y-auto">
      <div className="w-full space-y-4">
        {/* TOP BANNER */}
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-white tracking-wider flex items-center gap-2">
              <Activity size={16} style={{ color: 'var(--accent)' }} /> System Monitoring
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">Real-time hardware performance and temperatures.</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-bold tracking-wider px-3 py-1 rounded-full bg-white/5 border border-white/10 text-emerald-400">
              {telemetry?.onAcPower === false ? 'On Battery' : 'AC Connected'}
              {telemetry?.battery?.percent != null ? ` · ${telemetry.battery.percent}%` : ''}
            </span>
            <button
              onClick={async () => {
                const res = await window.nitro?.getDiagnostics();
                if (res?.diagnostics) {
                  await navigator.clipboard.writeText(res.diagnostics);
                  setDiagnosticsCopied(true);
                  setTimeout(() => setDiagnosticsCopied(false), 2500);
                }
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/15 hover:border-[var(--accent)] text-xs font-semibold tracking-wider transition-all"
              style={{ color: 'var(--accent)' }}
            >
              <Copy size={13} /> {diagnosticsCopied ? 'Copied Diagnostics!' : 'Copy Diagnostics'}
            </button>
          </div>
        </div>

        {/* MIDDLE ROW: 4 Gauge Cards (CPU, GPU, System, RAM) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'CPU',
              value: cpuTemp,
              max: cpuLimit,
              unit: '°C',
              primarySub: `${cpuLoad}% utilization`,
              secondarySub: `Limit ${cpuLimit}°C`,
            },
            {
              title: 'GPU',
              value: telemetry?.gpuAsleep ? 0 : gpuTemp,
              max: gpuLimit,
              unit: '°C',
              primarySub: telemetry?.gpuAsleep ? 'Asleep' : `${gpuLoad}% utilization`,
              secondarySub: `Limit ${gpuLimit}°C`,
            },
            {
              title: 'System',
              value: sysTemp,
              max: 100,
              unit: '°C',
              primarySub: 'System temperature',
              secondarySub: 'Limit 100°C',
            },
            {
              title: 'RAM',
              value: telemetry?.ramUsage || 0,
              max: 100,
              unit: '%',
              primarySub: `${telemetry?.ramUsage || 0}% utilization`,
              secondarySub: systemSpecs?.totalRamGb
                ? `${((systemSpecs.totalRamGb * ((telemetry?.ramUsage || 0) / 100))).toFixed(1)} / ${systemSpecs.totalRamGb} GB used`
                : 'Memory utilization',
            },
          ].map((g) => (
            <div key={g.title} className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-4 flex flex-col items-center gap-1">
              <div className="w-full flex items-center gap-2 text-xs font-black text-slate-200 tracking-wider">
                <TempSvgIcon kind={g.title} size={22} style={{ color: 'var(--accent)' }} />
                <span>{g.title}</span>
              </div>
              <CircularGauge value={g.value} max={g.max} size={162} strokeWidth={11} label="" unit={g.unit} showTicks={false} />
              <div className="text-center space-y-0.5 -mt-1">
                <div className="text-xs font-bold text-white">{g.primarySub}</div>
                <div className="text-xs text-slate-300">{g.secondarySub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* BOTTOM ROW: Two Separate Utilization Graph Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(() => {
            const sampleCount = telemetryWindow === '30s' ? 15 : telemetryWindow === '5m' ? 150 : 30;
            const xAxisLabels = telemetryWindow === '30s'
              ? ['30s ago', '22s', '15s', '8s', 'Now']
              : telemetryWindow === '5m'
              ? ['5m ago', '4m', '2m', '1m', 'Now']
              : ['60s ago', '45s', '30s', '15s', 'Now'];
            return [
              { title: 'CPU Utilization', current: cpuLoad, data: usageHistory.cpu.slice(-sampleCount) },
              { title: 'GPU Utilization', current: gpuLoad, data: usageHistory.gpu.slice(-sampleCount) },
            ].map((chart) => (
              <div key={chart.title} className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-black text-white tracking-wider">{chart.title}</h3>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Live
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-4 text-xs font-bold">
                    <span className="text-slate-300">
                      Current: <span className="tabular-nums" style={{ color: 'var(--accent)' }}>{chart.current}%</span>
                    </span>
                    <span className="text-slate-300">
                      Peak: <span className="text-white tabular-nums">{Math.max(...chart.data, 0)}%</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10">
                    {['30s', '60s', '5m'].map(win => (
                      <button
                        key={win}
                        type="button"
                        onClick={() => setTelemetryWindow(win)}
                        className={`px-2 py-0.5 rounded text-xs font-semibold transition-colors ${
                          telemetryWindow === win
                            ? 'bg-[rgba(var(--accent-rgb),0.2)] border border-[var(--accent)] text-white'
                            : 'text-slate-300 hover:text-white border border-transparent'
                        }`}
                      >
                        {win}
                      </button>
                    ))}
                  </div>
                </div>

                <MiniGraph data={chart.data} color={effectiveAccent} height={140} showGrid showAxes timeLabels={xAxisLabels} />
              </div>
            ));
          })()}
        </div>
      </div>
    </div>
  );

  const copyToClipboard = async (field, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedField(field);
      setTimeout(() => setCopiedField(prev => (prev === field ? null : prev)), 1800);
    } catch {}
  };

  const checkBatteryHealth = async () => {
    setHealthChecking(prev => ({ ...prev, battery: true }));
    try {
      const res = window.nitro?.readBatteryHealth
        ? await window.nitro.readBatteryHealth()
        : {
            health: {
              designCapacity: 57488,
              fullChargeCapacity: 52890,
              percent: 92,
              cycleCount: 118,
              temperatureC: 34,
              manufacturer: 'SMP',
              name: 'AP18E7M',
            },
          };
      const h = res?.health || res;
      if (h && (h.designCapacity > 0 || h.fullChargeCapacity > 0 || typeof h.percent === 'number')) {
        const wearPct = typeof h.percent === 'number'
          ? h.percent
          : (h.designCapacity > 0 ? Math.round((h.fullChargeCapacity / h.designCapacity) * 100) : 100);
        const status = wearPct >= 75 ? 'Good' : wearPct >= 50 ? 'Fair' : 'Replace';
        setHealthBattery({
          ...h,
          healthPercent: wearPct,
          status,
        });
      }
      setHealthTimestamps(prev => ({ ...prev, battery: new Date() }));
    } catch {}
    setHealthChecking(prev => ({ ...prev, battery: false }));
  };

  const checkStorageAndRam = async (target = 'all', diskId = null) => {
    setHealthChecking(prev => ({
      ...prev,
      diskId: target === 'disk' ? diskId : prev.diskId,
      ram: target === 'ram' || target === 'all' ? true : prev.ram,
    }));
    try {
      const res = window.electron?.invoke
        ? await window.electron.invoke('health:get-storage-ram')
        : {
            disks: [
              {
                id: '0',
                name: 'FORESEE XP2100F512G',
                mediaType: 'SSD',
                busType: 'NVMe',
                healthStatus: 'Healthy',
                isSystem: true,
                temperatureC: 41,
                sizeBytes: 512110190592,
                volumes: [
                  { letter: 'C:', label: 'Windows', freeBytes: 395136991232, totalBytes: 489626271744 },
                  { letter: 'D:', label: 'Recovery', freeBytes: 18468359372, totalBytes: 20937965568 },
                ],
              },
              {
                id: '1',
                name: 'KXG60ZNV1T02 NVMe KIOXIA 1024GB',
                mediaType: 'SSD',
                busType: 'NVMe',
                healthStatus: 'Healthy',
                isSystem: false,
                temperatureC: 44,
                sizeBytes: 1024209543168,
                volumes: [
                  { letter: 'E:', label: 'Games', freeBytes: 434865438720, totalBytes: 1024349585408 },
                ],
              },
            ],
            ram: {
              totalBytes: 17179869184,
              freeBytes: 2302169088,
              usedBytes: 14877700096,
              usedPercent: 86.6,
              speedMhz: 4800,
              status: 'Good',
            },
            cleanup: {
              releasableBytes: 1572864,
            },
          };
      if (res) {
        let memScan = res.ram?.scanResult || null;
        if (target === 'ram' || target === 'all') {
          if (window.electron?.invoke) {
            memScan = await window.electron.invoke('health:run-memcheck').catch(() => null);
          } else {
            const t0 = performance.now();
            const testedMb = 16;
            const view = new Uint32Array((testedMb * 1024 * 1024) >>> 2);
            let errors = 0;
            for (let i = 0; i < view.length; i++) view[i] = (i & 1) === 0 ? 0xAAAAAAAA : 0x55555555;
            for (let i = 0; i < view.length; i++) {
              if (view[i] !== ((i & 1) === 0 ? 0xAAAAAAAA : 0x55555555)) errors++;
            }
            memScan = {
              ok: errors === 0,
              status: errors === 0 ? 'Good' : 'Attention',
              testedMb,
              errors,
              durationMs: Math.max(1, Math.round(performance.now() - t0)),
            };
          }
        }
        setHealthStorageRam(prev => ({
          ...res,
          ram: {
            ...res.ram,
            status: memScan?.status || res.ram?.status || 'Good',
            scanResult: memScan || prev?.ram?.scanResult || null,
          },
        }));
        const now = new Date();
        setHealthTimestamps(prev => {
          const nextDisks = { ...prev.disks };
          if (target === 'disk' && diskId != null) {
            nextDisks[diskId] = now;
          } else if (target === 'all' && Array.isArray(res.disks)) {
            res.disks.forEach(d => { nextDisks[d.id] = now; });
          }
          return {
            ...prev,
            disks: nextDisks,
            ram: (target === 'ram' || target === 'all') ? now : prev.ram,
          };
        });
      }
    } catch {}
    setHealthChecking(prev => ({
      ...prev,
      diskId: target === 'disk' ? null : prev.diskId,
      ram: target === 'ram' || target === 'all' ? false : prev.ram,
    }));
  };

  const runCheckupAll = async () => {
    setHealthChecking(prev => ({ ...prev, all: true }));
    await Promise.all([checkBatteryHealth(), checkStorageAndRam('all')]);
    setHealthChecking(prev => ({ ...prev, all: false }));
  };

  const runQuickCleanup = async (overrideOpts = null) => {
    const opts = overrideOpts && typeof overrideOpts === 'object' ? overrideOpts : cleanupOptions;
    setHealthChecking(prev => ({ ...prev, cleanup: true }));
    setCleanupNotice(null);
    try {
      const res = window.electron?.invoke
        ? await window.electron.invoke('health:quick-cleanup', opts)
        : { ok: true, freedBytes: healthStorageRam?.cleanup?.releasableBytes ?? 1572864, remainingReleasableBytes: 0 };
      if (res?.ok) {
        setHealthStorageRam(prev => prev ? { ...prev, cleanup: { releasableBytes: res.remainingReleasableBytes ?? 0 } } : prev);
        setCleanupNotice(`Freed ${formatHealthBytes(res.freedBytes || 0)} of temporary files.`);
      }
    } catch {}
    setHealthChecking(prev => ({ ...prev, cleanup: false }));
  };

  const openAdvancedCleanup = () => {
    window.electron?.invoke('health:open-advanced-cleanup').catch(() => {});
  };

  const toggleBatteryCalibration = async () => {
    if (calibrationState.running) {
      await window.nitro?.stopBatteryCalibration?.().catch(() => {});
      setCalibrationState({ running: false, statusText: 'Calibration stopped.', error: null });
      return;
    }
    if (!window.nitro?.startBatteryCalibration) {
      setCalibrationState({
        running: true,
        statusText: 'Calibration running (dev preview). Keep AC adapter plugged in until complete.',
        error: null,
      });
      setHealthTimestamps(prev => ({ ...prev, calibration: new Date() }));
      return;
    }
    try {
      const res = await window.nitro.startBatteryCalibration();
      if (res?.ok) {
        setCalibrationState({
          running: true,
          statusText: 'Calibration running. Keep AC adapter plugged in until complete.',
          error: null,
        });
        setHealthTimestamps(prev => ({ ...prev, calibration: new Date() }));
      } else {
        const msg = res?.result === 'NeedAdapter'
          ? 'Plug in the AC adapter before starting Battery Calibration.'
          : res?.result === 'Unsupported'
          ? 'Battery Calibration is not supported by this laptop’s firmware.'
          : `Unable to start calibration (${res?.result || 'unavailable'}).`;
        setCalibrationState({ running: false, statusText: null, error: msg });
      }
    } catch {
      setCalibrationState({ running: false, statusText: null, error: 'Could not start battery calibration. Make sure AC power is connected. (Error NH-CAL01)' });
    }
  };

  useEffect(() => {
    if (activeTab === 'health' && !healthBattery && !healthStorageRam && !healthChecking.all) {
      runCheckupAll();
    }
  }, [activeTab]);

  const healthPanelJSX = (() => {
    const batPct = telemetry?.battery?.percent ?? (!window.electron && healthBattery ? 100 : (healthBattery ? healthBattery.healthPercent : null));
    const batStatus = healthBattery?.status || (telemetry?.battery ? 'Good' : '—');
    const batStatusColor = batStatus === 'Good' ? 'text-emerald-400' : batStatus === 'Fair' ? 'text-amber-400' : batStatus === 'Replace' ? 'text-red-400' : 'text-slate-300';
    const disks = healthStorageRam?.disks || [];
    const ram = healthStorageRam?.ram;
    const releasableBytes = healthStorageRam?.cleanup?.releasableBytes ?? 0;
    const overallStatus = batStatus === 'Replace' || disks.some(d => d.healthStatus && d.healthStatus !== 'Healthy')
      ? 'Attention'
      : (healthChecking.all ? 'Checking...' : 'Good');
    const lastChecked = healthTimestamps.battery || healthTimestamps.ram;
    const cardRadius = isCyberpunk ? 'rounded-none' : 'rounded-2xl';
    const pillRadius = isCyberpunk ? 'rounded-none' : 'rounded-full';
    const btnRadius = isCyberpunk ? 'rounded-none' : 'rounded-xl';
    const barRadius = isCyberpunk ? 'rounded-none' : 'rounded-full';
    const cardSurface = isCyberpunk
      ? 'bg-[#050508]/90 border-[#fcee09]/30 cyber-scanlines'
      : 'bg-[rgba(var(--surface-rgb),0.9)] border-white/10';
    const innerBox = isCyberpunk
      ? 'bg-black/60 border-[#fcee09]/20'
      : 'bg-black/40 border-white/15';

    const StatusPill = ({ status }) => {
      const isGood = status === 'Good' || status === 'Healthy';
      const isWarn = status === 'Fair' || status === 'Warning' || status === 'Attention';
      return (
        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold border ${pillRadius} ${isCyberpunk ? 'font-mono uppercase tracking-wider' : ''} ${
          isGood
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
            : isWarn
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
            : 'border-white/15 bg-white/5 text-slate-300'
        }`}>
          {isGood && <CheckCircle size={11} />}
          <span>{status}</span>
        </span>
      );
    };

    return (
      <div className={`flex-1 p-5 overflow-y-auto ${isCyberpunk ? 'font-mono' : ''}`}>
        <div className="w-full space-y-4">
          {/* Top Full-Width Header Banner */}
          <div className={`border p-5 flex flex-wrap items-center justify-between gap-4 ${cardSurface} ${cardRadius}`}>
            <div className="flex items-center gap-3.5">
              <div className={`w-10 h-10 flex items-center justify-center border ${
                isCyberpunk ? 'border-[#ff003c]/60 bg-[#ff003c]/10' : 'border-[var(--accent)]/40 bg-[rgba(var(--accent-rgb),0.12)]'
              } ${btnRadius}`}>
                <ShieldCheck size={20} style={{ color: isCyberpunk ? '#fcee09' : 'var(--accent)' }} className={healthChecking.all ? 'animate-pulse' : ''} />
              </div>
              <div>
                <div className={`text-lg font-black text-white tracking-tight ${isCyberpunk ? 'cyber-text-glitch tracking-wider uppercase' : ''}`}>
                  {isCyberpunk ? '// SYSTEM_CHECKUP' : 'System Checkup'}
                </div>
                <div className={`text-xs ${isCyberpunk ? 'text-[#fcee09]/70' : 'text-slate-300'}`}>
                  Check the health of your PC including battery, storage, and RAM.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 flex-wrap">
              <div className="text-left">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <CheckCircle size={14} className={overallStatus === 'Good' ? 'text-emerald-400' : 'text-amber-400'} />
                  <span>{isCyberpunk ? 'SYS_STATUS:' : 'System Status:'}</span>
                  <span className={overallStatus === 'Good' ? 'text-emerald-400' : 'text-amber-400'}>{overallStatus}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Last checked: {formatCheckTimestamp(lastChecked)}
                </div>
              </div>

              <button
                type="button"
                disabled={healthChecking.all}
                onClick={runCheckupAll}
                className={`flex items-center gap-2 px-5 py-2.5 border font-bold text-xs tracking-wider transition-all ${btnRadius} ${
                  isCyberpunk
                    ? 'border-[#fcee09]/70 bg-[#fcee09]/15 text-[#fcee09] hover:bg-[#fcee09]/25 uppercase'
                    : 'border-[var(--accent)]/50 bg-[rgba(var(--accent-rgb),0.16)] text-white hover:bg-[rgba(var(--accent-rgb),0.26)]'
                } disabled:opacity-50`}
              >
                <RefreshCw size={14} className={healthChecking.all ? 'animate-spin' : ''} style={{ color: 'var(--accent)' }} />
                <span>{healthChecking.all ? 'Running...' : (isCyberpunk ? 'RUN_FULL_CHECKUP' : 'Run Full Checkup')}</span>
              </button>
            </div>
          </div>

          {/* Main Layout: 2/3 Left (2-Col Component Grid) + 1/3 Right (Optimization Card) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: 2-Column Component Cards */}
            <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Battery Card */}
              <div className={`border p-5 flex flex-col gap-4 ${cardSurface} ${cardRadius}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Battery size={16} style={{ color: 'var(--accent)' }} />
                    <span>{isCyberpunk ? '// BATTERY' : 'Battery'}</span>
                  </div>
                  <StatusPill status={healthChecking.battery ? 'Checking...' : batStatus} />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Battery Power</span>
                    <span className="text-white font-black tabular-nums">{batPct != null ? `${batPct}%` : '—'}</span>
                  </div>
                  <div className={`h-2 ${barRadius} bg-white/10 overflow-hidden`}>
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${Math.max(0, Math.min(100, batPct ?? 0))}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                </div>

                <div className={`grid grid-cols-3 gap-2 pt-2 border-t ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                  <div>
                    <div className="text-[11px] text-slate-400">Temperature</div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      {(healthBattery?.temperatureC ?? telemetry?.battery?.temperatureC) != null
                        ? `${healthBattery?.temperatureC ?? telemetry?.battery?.temperatureC}°C`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Cycle Count</div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      {healthBattery?.cycleCount != null ? healthBattery.cycleCount : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Status</div>
                    <div className={`text-xs font-bold mt-0.5 ${batStatusColor}`}>
                      {batStatus === 'Good' ? 'Healthy' : batStatus}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setBatteryUsageOpen(v => !v)}
                  className="flex items-center gap-1 text-xs font-semibold hover:underline w-fit"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>Check Battery Usage</span>
                  <ChevronRight size={13} className={`transition-transform ${batteryUsageOpen ? 'rotate-90' : ''}`} />
                </button>

                {batteryUsageOpen && healthBattery && (
                  <div className={`p-3 border grid grid-cols-2 gap-2 text-[11px] ${innerBox} ${btnRadius}`}>
                    <div>
                      <div className="text-slate-400">Design Capacity</div>
                      <div className="text-white font-bold">{healthBattery.designCapacity ? `${healthBattery.designCapacity} mWh` : '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Full Charge Capacity</div>
                      <div className="text-white font-bold">{healthBattery.fullChargeCapacity ? `${healthBattery.fullChargeCapacity} mWh` : '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Battery Health</div>
                      <div className="text-white font-bold">{healthBattery.healthPercent != null ? `${healthBattery.healthPercent}%` : '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Manufacturer</div>
                      <div className="text-white font-bold truncate">{healthBattery.manufacturer || healthBattery.name || '—'}</div>
                    </div>
                  </div>
                )}

                <div className={`mt-auto flex items-center justify-between gap-2 pt-2.5 border-t ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                  <div className="text-[11px] text-slate-400">
                    Last checked: {formatCheckTimestamp(healthTimestamps.battery)}
                  </div>
                  <button
                    type="button"
                    disabled={healthChecking.battery}
                    onClick={checkBatteryHealth}
                    className={`px-5 py-2 border bg-white/5 hover:border-[var(--accent)] text-xs font-semibold tracking-wider text-white transition-all disabled:opacity-50 ${
                      isCyberpunk ? 'border-[#fcee09]/30 rounded-none' : 'border-white/10 rounded-lg'
                    }`}
                  >
                    {healthChecking.battery ? 'Checking...' : 'Check'}
                  </button>
                </div>
              </div>

              {/* Storage Drive Cards */}
              {disks.map((disk, idx) => {
                const isCheckingDisk = healthChecking.all || healthChecking.diskId === disk.id;
                const dHealth = disk.healthStatus === 'Healthy' ? 'Good' : (disk.healthStatus || 'Good');
                const isHdd = String(disk.mediaType || '').toUpperCase() === 'HDD';
                const ssdCountBefore = disks.slice(0, idx).filter(d => String(d.mediaType || '').toUpperCase() !== 'HDD').length;
                const hddCountBefore = disks.slice(0, idx).filter(d => String(d.mediaType || '').toUpperCase() === 'HDD').length;
                const driveHeading = isHdd
                  ? (hddCountBefore === 0
                      ? (isCyberpunk ? '// HARD_DRIVE' : 'Hard Drive')
                      : (isCyberpunk ? `// HARD_DRIVE_${hddCountBefore + 1}` : `Hard Drive ${hddCountBefore + 1}`))
                  : (ssdCountBefore === 0
                      ? (isCyberpunk ? '// MAIN_SSD' : 'Main SSD')
                      : ssdCountBefore === 1
                      ? (isCyberpunk ? '// SECONDARY_SSD' : 'Secondary SSD')
                      : (isCyberpunk ? `// SSD_${ssdCountBefore + 1}` : `SSD ${ssdCountBefore + 1}`));
                return (
                  <div key={disk.id} className={`border p-5 flex flex-col gap-4 ${cardSurface} ${cardRadius}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <HardDrive size={16} style={{ color: 'var(--accent)' }} className="shrink-0" />
                          <span>{driveHeading}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-slate-400 truncate">{disk.name || `Disk ${disk.id}`}</span>
                          {(disk.busType || disk.mediaType) && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 bg-white/5 border text-slate-300 shrink-0 ${
                              isCyberpunk ? 'rounded-none border-[#fcee09]/30 text-[#fcee09]' : 'rounded border-white/10'
                            }`}>
                              {disk.busType || disk.mediaType}
                            </span>
                          )}
                        </div>
                      </div>
                      <StatusPill status={isCheckingDisk ? 'Checking...' : dHealth} />
                    </div>

                    <div className="space-y-2.5">
                      {disk.volumes?.length > 0 ? disk.volumes.map((vol) => {
                        const used = Math.max(0, (vol.totalBytes || 0) - (vol.freeBytes || 0));
                        const usedPct = vol.totalBytes > 0 ? Math.round((used / vol.totalBytes) * 100) : 0;
                        const freePct = vol.totalBytes > 0 ? ((vol.freeBytes / vol.totalBytes) * 100).toFixed(1) : '0.0';
                        return (
                          <div key={vol.letter} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-white">
                                {vol.letter}\{vol.label ? <span className="font-normal text-slate-300 ml-1.5">({vol.label})</span> : null}
                              </span>
                              <span className="text-white font-bold tabular-nums">{formatHealthBytes(vol.totalBytes)}</span>
                            </div>
                            <div className={`h-2 ${barRadius} bg-white/10 overflow-hidden`}>
                              <div
                                className="h-full transition-all duration-300"
                                style={{ width: `${usedPct}%`, backgroundColor: 'var(--accent)' }}
                              />
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {formatHealthBytes(vol.freeBytes)} remaining ({freePct}%)
                            </div>
                          </div>
                        );
                      }) : (
                        <div className="text-xs text-slate-400">
                          Capacity: {disk.sizeBytes > 0 ? formatHealthBytes(disk.sizeBytes) : '—'}
                        </div>
                      )}
                    </div>

                    <div className={`flex items-center gap-2 text-xs pt-2 border-t ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                      <span className="text-[11px] text-slate-400">Temperature</span>
                      <span className="font-bold text-white tabular-nums">
                        {disk.temperatureC != null ? `${disk.temperatureC}°C` : '—'}
                      </span>
                    </div>

                    <div className={`mt-auto flex items-center justify-between gap-2 pt-2.5 border-t ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                      <div className="text-[11px] text-slate-400">
                        Last checked: {formatCheckTimestamp(healthTimestamps.disks[disk.id])}
                      </div>
                      <button
                        type="button"
                        disabled={isCheckingDisk}
                        onClick={() => checkStorageAndRam('disk', disk.id)}
                        className={`px-5 py-2 border bg-white/5 hover:border-[var(--accent)] text-xs font-semibold tracking-wider text-white transition-all disabled:opacity-50 ${
                          isCyberpunk ? 'border-[#fcee09]/30 rounded-none' : 'border-white/10 rounded-lg'
                        }`}
                      >
                        {isCheckingDisk ? 'Checking...' : 'Check'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* RAM Card */}
              <div className={`border p-5 flex flex-col gap-4 ${cardSurface} ${cardRadius}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <MemoryStick size={16} style={{ color: 'var(--accent)' }} />
                    <span>{isCyberpunk ? '// RAM_MODULE' : 'RAM'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {ram?.speedMhz && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 bg-white/5 border text-slate-300 ${
                        isCyberpunk ? 'rounded-none border-[#fcee09]/30 text-[#fcee09]' : 'rounded border-white/10'
                      }`}>
                        {ram.speedMhz} MHz
                      </span>
                    )}
                    <StatusPill status={healthChecking.ram ? 'Checking...' : (ram?.status || 'Good')} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">RAM Usage</span>
                    <span className="text-white font-black tabular-nums">
                      {ram?.usedPercent != null ? `${ram.usedPercent}%` : '—'}
                    </span>
                  </div>
                  <div className={`h-2 ${barRadius} bg-white/10 overflow-hidden`}>
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${Math.max(0, Math.min(100, ram?.usedPercent ?? 0))}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                  {ram?.totalBytes > 0 && (
                    <div className="text-[11px] text-slate-400">
                      {formatHealthBytes(ram.usedBytes)} used / {formatHealthBytes(ram.totalBytes)} total
                    </div>
                  )}
                  {ram?.scanResult && (
                    <div className={`text-[11px] font-medium ${ram.scanResult.errors === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      Quick MemCheck: {ram.scanResult.testedMb} MB {ram.scanResult.errors === 0 ? 'passed' : 'failed'} • {ram.scanResult.errors} errors ({ram.scanResult.durationMs} ms)
                    </div>
                  )}
                </div>

                <div className={`mt-auto flex items-center justify-between gap-2 pt-2.5 border-t ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                  <div className="text-[11px] text-slate-400">
                    Last checked: {formatCheckTimestamp(healthTimestamps.ram)}
                  </div>
                  <button
                    type="button"
                    disabled={healthChecking.ram}
                    onClick={() => checkStorageAndRam('ram')}
                    className={`px-5 py-2 border bg-white/5 hover:border-[var(--accent)] text-xs font-semibold tracking-wider text-white transition-all disabled:opacity-50 ${
                      isCyberpunk ? 'border-[#fcee09]/30 rounded-none' : 'border-white/10 rounded-lg'
                    }`}
                  >
                    {healthChecking.ram ? 'Scanning...' : 'Check'}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Unified Optimization Card */}
            <div className="lg:col-span-4">
              <div className={`border p-5 space-y-3.5 ${cardSurface} ${cardRadius}`}>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Zap size={16} style={{ color: isCyberpunk ? '#ff003c' : 'var(--accent)' }} />
                  <span>{isCyberpunk ? '// OPTIMIZATION' : 'Optimization'}</span>
                </div>

                {/* Battery Calibration Row */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleBatteryCalibration}
                    className={`flex-1 flex items-center justify-between px-3.5 py-2.5 border text-xs font-bold transition-all ${btnRadius} ${
                      calibrationState.running
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : `${innerBox} text-white hover:border-[var(--accent)]/60`
                    }`}
                  >
                    <span>{calibrationState.running ? 'Stop Calibration' : 'Battery Calibration'}</span>
                    <ChevronRight size={14} className="text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalibrationInfoOpen(v => !v)}
                    title="Battery Calibration Info"
                    className={`p-2 border transition-colors ${btnRadius} ${
                      calibrationInfoOpen
                        ? 'border-[var(--accent)]/60 bg-[rgba(var(--accent-rgb),0.12)] text-white'
                        : `${innerBox} text-slate-400 hover:text-white`
                    }`}
                  >
                    <Info size={15} />
                  </button>
                </div>

                {calibrationInfoOpen && (
                  <div className={`p-3 border text-[11px] text-slate-300 space-y-1.5 leading-relaxed ${innerBox} ${btnRadius}`}>
                    <div className="font-bold text-white">How Battery Calibration works</div>
                    <p>
                      Charges the battery to 100%, performs a full discharge cycle, and recharges back to 100% so Windows reports accurate battery capacity and percentage.
                    </p>
                    <p className="text-amber-300/90">
                      Keep the AC adapter plugged in and avoid sleeping or shutting down until calibration finishes.
                    </p>
                  </div>
                )}

                {calibrationState.statusText && (
                  <div className={`text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 ${btnRadius}`}>
                    {calibrationState.statusText}
                  </div>
                )}
                {calibrationState.error && (
                  <div className={`text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 ${btnRadius}`}>
                    {calibrationState.error}
                  </div>
                )}

                {/* Charge Limit (80%) Toggle Row */}
                <ToggleWidget
                  disabled={!caps?.battery?.chargeLimit && Boolean(window.electron)}
                  checked={Boolean(powerSettings.chargeLimit ?? snapshot?.firmware?.chargeLimit)}
                  onChange={(val) => updatePowerSetting({ chargeLimit: val })}
                  className="px-3.5 py-2.5"
                >
                  <div className="pr-2">
                    <div className="text-xs font-bold text-white">Battery Charge Limit (80%)</div>
                  </div>
                  <ToggleSwitch
                    disabled={!caps?.battery?.chargeLimit && Boolean(window.electron)}
                    checked={Boolean(powerSettings.chargeLimit ?? snapshot?.firmware?.chargeLimit)}
                    onChange={(val) => updatePowerSetting({ chargeLimit: val })}
                  />
                </ToggleWidget>

                <div className={`border-t pt-3 space-y-3 ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
                  {/* Quick Cleanup Row */}
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      disabled={healthChecking.cleanup}
                      onClick={() => runQuickCleanup()}
                      className={`flex-1 flex items-center justify-between gap-2 px-3.5 py-2.5 border hover:border-[var(--accent)]/60 text-left transition-all disabled:opacity-50 ${innerBox} ${btnRadius}`}
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          {healthChecking.cleanup ? 'Cleaning...' : 'Quick Cleanup'}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Free up temporary and cache files ({formatHealthBytes(releasableBytes)})
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-slate-400 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCleanupSettingsOpen(v => !v)}
                      title="Cleanup Settings"
                      className={`p-2 border transition-colors ${btnRadius} ${
                        cleanupSettingsOpen
                          ? 'border-[var(--accent)]/60 bg-[rgba(var(--accent-rgb),0.12)] text-white'
                          : `${innerBox} text-slate-400 hover:text-white`
                      }`}
                    >
                      <Wrench size={15} />
                    </button>
                  </div>

                  {cleanupSettingsOpen && (
                    <div className={`p-3 border space-y-2 text-[11px] ${innerBox} ${btnRadius}`}>
                      <div className="font-bold text-white">Quick Cleanup Targets</div>
                      {[
                        { key: 'userTemp', label: 'User Temporary Files (%TEMP%)' },
                        { key: 'windowsTemp', label: 'Windows Temp (C:\\Windows\\Temp)' },
                        { key: 'shaderCache', label: 'DirectX Shader Cache' },
                        { key: 'recycleBin', label: 'Empty Recycle Bin' },
                      ].map(opt => (
                        <label key={opt.key} className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(cleanupOptions[opt.key])}
                            onChange={(e) => setCleanupOptions(prev => ({ ...prev, [opt.key]: e.target.checked }))}
                            className="accent-[var(--accent)]"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {cleanupNotice && (
                    <div className={`flex items-center gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 ${btnRadius}`}>
                      <CheckCircle size={13} className="shrink-0" />
                      <span>{cleanupNotice}</span>
                    </div>
                  )}

                  {/* Advanced Cleanup Button (opens classic cleanmgr.exe) */}
                  <button
                    type="button"
                    onClick={openAdvancedCleanup}
                    className={`w-full py-2 px-3.5 border text-xs font-bold text-white transition-all text-center ${
                      isCyberpunk
                        ? 'border-[#fcee09]/40 bg-[#fcee09]/10 hover:bg-[#fcee09]/20 text-[#fcee09]'
                        : 'border-[var(--accent)]/40 bg-[rgba(var(--accent-rgb),0.1)] hover:bg-[rgba(var(--accent-rgb),0.2)]'
                    } ${btnRadius}`}
                  >
                    Advanced Cleanup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  })();

  const settingsPanelJSX = (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* UI Themes */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveTab('themes')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('themes');
            }
          }}
          className="bg-[rgba(var(--surface-rgb),0.9)] rounded-2xl border border-white/10 p-6 flex items-center justify-between gap-4 cursor-pointer transition-all duration-200 hover:border-[rgba(var(--accent-rgb),0.55)] hover:bg-white/[0.03] hover:shadow-[0_4px_20px_rgba(var(--accent-rgb),0.1)]"
        >
          <div>
            <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
              <Palette size={16} style={{ color: 'var(--accent)' }} /> UI Themes
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Choose any theme you like for Nitro Hub.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[rgba(var(--accent-rgb),0.35)] bg-[rgba(var(--accent-rgb),0.1)]" style={{ color: 'var(--accent)' }}>
              Active: {uiTheme === 'cyberpunk' ? 'Cyberpunk' : (activeCustomTheme?.name || 'Nitro Hub')}
            </span>
            <ChevronRight size={16} className="text-slate-300" />
          </div>
        </div>

        {/* Window & System Tray Behavior */}
        <div className="bg-[rgba(var(--surface-rgb),0.9)] rounded-2xl border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
              <Monitor size={16} style={{ color: 'var(--accent)' }} /> Window &amp; System Tray
            </h3>
            <span className="text-xs font-bold text-slate-200 tracking-wider">Close Behavior</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Choose what happens when you close Nitro Hub. Keeping it in the system tray allows instant reopening and keeps custom fan curves active.
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'tray', label: 'Minimize to Tray', desc: 'Keep running in background' },
              { id: 'exit', label: 'Exit on Close', desc: 'Close app completely' },
              { id: 'ask', label: 'Ask Every Time', desc: 'Prompt when closing' },
            ].map(opt => {
              const active = closeBehavior === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    setCloseBehavior(opt.id);
                    try { localStorage.setItem('nitro-close-behavior', opt.id); } catch {}
                  }}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    active
                      ? 'bg-[rgba(var(--accent-rgb),0.12)] border-[var(--accent)] text-white'
                      : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-medium tracking-wider">{opt.label}</div>
                  <div className="text-xs font-medium text-slate-300 mt-1">{opt.desc}</div>
                </button>
              );
            })}
          </div>
          <ToggleWidget
            checked={autoStartEnabled}
            onChange={async (val) => {
              setAutoStartEnabled(val);
              await window.electron?.invoke('set-auto-start', val).catch(() => {});
            }}
          >
            <div>
              <div className="text-xs font-bold text-white">Start with Windows</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Launch Nitro Hub minimized to the system tray when Windows starts.
              </div>
            </div>
            <ToggleSwitch
              checked={autoStartEnabled}
              onChange={async (val) => {
                setAutoStartEnabled(val);
                await window.electron?.invoke('set-auto-start', val).catch(() => {});
              }}
            />
          </ToggleWidget>
        </div>

        {/* Keyboard & Hotkeys */}
        <div className="bg-[rgba(var(--surface-rgb),0.9)] rounded-2xl border border-white/10 p-6 space-y-4">
          <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
            <Keyboard size={16} style={{ color: 'var(--accent)' }} /> Keyboard &amp; Hotkeys
          </h3>

          <ToggleWidget
            checked={senseKeyOverride}
            onChange={async (val) => {
              setSenseKeyOverride(val);
              const res = await window.electron?.invoke('set-sense-key-override', val).catch(() => null);
              if (res && typeof res.enabled === 'boolean') setSenseKeyOverride(res.enabled);
            }}
          >
            <div>
              <div className="text-xs font-bold text-white">
                Override {activeBrand === 'predator' ? 'PredatorSense' : 'NitroSense'} Key
              </div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Redirect the dedicated {activeBrand === 'predator' ? 'PredatorSense' : 'NitroSense'} key to launch or focus Nitro Hub instead.
              </div>
            </div>
            <ToggleSwitch
              checked={senseKeyOverride}
              onChange={async (val) => {
                setSenseKeyOverride(val);
                const res = await window.electron?.invoke('set-sense-key-override', val).catch(() => null);
                if (res && typeof res.enabled === 'boolean') setSenseKeyOverride(res.enabled);
              }}
            />
          </ToggleWidget>

          <div className="bg-black/40 rounded-xl border border-white/10 overflow-hidden">
            <div
              role="button"
              tabIndex={0}
              onClick={async () => {
                const val = !modeSwitchHotkeyEnabled;
                setModeSwitchHotkeyEnabled(val);
                await window.electron?.invoke('set-hotkey-config', {
                  modeSwitchHotkeyEnabled: val,
                  lockKeysOsdEnabled,
                  senseKeySingleAction,
                }).catch(() => null);
              }}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  const val = !modeSwitchHotkeyEnabled;
                  setModeSwitchHotkeyEnabled(val);
                  await window.electron?.invoke('set-hotkey-config', {
                    modeSwitchHotkeyEnabled: val,
                    lockKeysOsdEnabled,
                    senseKeySingleAction,
                  }).catch(() => null);
                }
              }}
              className="flex items-center justify-between gap-4 p-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
            >
              <div>
                <div className="text-xs font-bold text-white">
                  {caps?.modeKey || activeBrand === 'predator'
                    ? 'Mode Switch Key & Hotkey (with On-Screen Indicator)'
                    : `Quick Mode Switch (${activeBrand === 'predator' ? 'Shift + PredatorSense' : 'Shift + NitroSense'})`}
                </div>
                <div className="text-xs font-medium text-slate-300 mt-0.5">
                  {caps?.modeKey || activeBrand === 'predator'
                    ? 'Cycle operating modes using the dedicated Mode Switch key (or Left/Right Shift + PredatorSense) and show the topmost on-screen mode indicator.'
                    : 'Press Left or Right Shift + NitroSense to cycle operating modes and show the topmost on-screen mode indicator.'}
                </div>
              </div>
              <ToggleSwitch
                checked={modeSwitchHotkeyEnabled}
                onChange={async (val) => {
                  setModeSwitchHotkeyEnabled(val);
                  await window.electron?.invoke('set-hotkey-config', {
                    modeSwitchHotkeyEnabled: val,
                    lockKeysOsdEnabled,
                    senseKeySingleAction,
                  }).catch(() => null);
                }}
              />
            </div>

            {!caps?.modeKey && (
              <div
                className={`flex items-center justify-between gap-4 px-4 py-3.5 border-t border-white/10 bg-black/25 transition-opacity ${
                  modeSwitchHotkeyEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">
                    {activeBrand === 'predator' ? 'PredatorSense' : 'NitroSense'} Single-Press Action
                  </div>
                  <div className="text-xs font-medium text-slate-300 mt-0.5">
                    {modeSwitchHotkeyEnabled
                      ? 'Choose what a single press does on models without a dedicated Mode Switch key (Shift + Sense key always cycles modes).'
                      : 'Disabled while Quick Mode Switch is turned off.'}
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-white/10 bg-black/60 p-1 gap-1 shrink-0">
                  {[
                    { id: 'open', label: 'Open Nitro Hub' },
                    { id: 'cycle', label: 'Cycle Mode' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!modeSwitchHotkeyEnabled}
                      onClick={async () => {
                        setSenseKeySingleAction(opt.id);
                        await window.electron?.invoke('set-hotkey-config', {
                          modeSwitchHotkeyEnabled,
                          lockKeysOsdEnabled,
                          senseKeySingleAction: opt.id,
                        }).catch(() => null);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                        senseKeySingleAction === opt.id
                          ? 'bg-[rgba(var(--accent-rgb),0.2)] border border-[var(--accent)] text-white'
                          : 'border border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <ToggleWidget
            checked={lockKeysOsdEnabled}
            onChange={async (val) => {
              setLockKeysOsdEnabled(val);
              await window.electron?.invoke('set-hotkey-config', {
                modeSwitchHotkeyEnabled,
                lockKeysOsdEnabled: val,
                senseKeySingleAction,
              }).catch(() => null);
            }}
          >
            <div>
              <div className="text-xs font-bold text-white">Lock Key On-Screen Indicators</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Show themed on-screen indicators when Caps Lock, Num Lock, or Scroll Lock is toggled ON or OFF.
              </div>
            </div>
            <ToggleSwitch
              checked={lockKeysOsdEnabled}
              onChange={async (val) => {
                setLockKeysOsdEnabled(val);
                await window.electron?.invoke('set-hotkey-config', {
                  modeSwitchHotkeyEnabled,
                  lockKeysOsdEnabled: val,
                  senseKeySingleAction,
                }).catch(() => null);
              }}
            />
          </ToggleWidget>

          <ToggleWidget
            disabled={!caps?.keyboard?.fnLock}
            checked={Boolean(keyboardSettings.fnLock ?? snapshot?.keyboard?.fnLock)}
            onChange={(val) => updateKeyboardSetting('fnLock', val)}
          >
            <div>
              <div className="text-xs font-bold text-white">Fn Lock</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                {caps?.keyboard?.fnLock
                  ? 'Keep F1–F12 media/hotkey functions active without holding Fn.'
                  : 'Not reported as supported by this model’s firmware.'}
              </div>
            </div>
            {caps?.keyboard?.fnLock ? (
              <ToggleSwitch
                checked={Boolean(keyboardSettings.fnLock ?? snapshot?.keyboard?.fnLock)}
                onChange={(val) => updateKeyboardSetting('fnLock', val)}
              />
            ) : (
              <span className="text-xs font-bold text-slate-300 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                Unsupported
              </span>
            )}
          </ToggleWidget>
        </div>

        {/* Debug & Shortcut Settings */}
        <div className="bg-[rgba(var(--surface-rgb),0.9)] rounded-2xl border border-white/10 p-6 space-y-4">
          <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
            <Activity size={16} style={{ color: 'var(--accent)' }} /> Debug Window &amp; Shortcuts
          </h3>

          <ToggleWidget
            checked={showDebugButton}
            onChange={(val) => {
              setShowDebugButton(val);
              try { localStorage.setItem('nitro-show-debug-btn', String(val)); } catch {}
            }}
          >
            <div>
              <div className="text-xs font-bold text-white">Show Debug Button in Toolbar</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                When disabled, use the keyboard shortcut to open the hardware &amp; service debugger.
              </div>
            </div>
            <ToggleSwitch
              checked={showDebugButton}
              onChange={(val) => {
                setShowDebugButton(val);
                try { localStorage.setItem('nitro-show-debug-btn', String(val)); } catch {}
              }}
            />
          </ToggleWidget>

          <div className="flex items-center justify-between bg-black/40 rounded-xl p-4 border border-white/10">
            <div>
              <div className="text-xs font-bold text-white">Debug Window Shortcut</div>
              <div className="text-xs font-medium text-slate-300 mt-0.5">
                Press this key combination anywhere in Nitro Hub to toggle the Debug window.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRecordingShortcut(true)}
                className={`px-4 py-2 rounded-lg border text-xs font-medium tracking-widest transition-all ${
                  recordingShortcut
                    ? 'bg-[rgba(var(--accent-rgb),0.18)] border-[var(--accent)] text-white animate-pulse'
                    : 'bg-white/5 border-white/15 text-white hover:border-[var(--accent)]'
                }`}
              >
                {recordingShortcut ? 'Press Keys... (Esc)' : debugShortcut}
              </button>
              <button
                onClick={() => {
                  setRecordingShortcut(false);
                  setDebugShortcut('Shift+F12');
                  try { localStorage.setItem('nitro-debug-shortcut', 'Shift+F12'); } catch {}
                }}
                className="px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-xs font-medium tracking-wider text-slate-300 hover:text-white hover:border-white/25 transition-all"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Contact Section */}
        <div className="bg-[rgba(var(--surface-rgb),0.9)] rounded-2xl border border-white/10 p-6 space-y-4">
          <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
            <User size={16} style={{ color: 'var(--accent)' }} /> Contact
          </h3>
          <div className="grid grid-cols-3 gap-4">
            <button
              onClick={() => window.electron?.send('open-external', 'https://github.com/abhi0-tech')}
              className="flex items-center justify-center gap-3 p-4 rounded-xl bg-black/40 border border-white/10 hover:border-white/30 hover:bg-white/[0.04] transition-all"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white shrink-0" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              <span className="text-xs font-medium text-white tracking-wider">GitHub</span>
            </button>

            <button
              onClick={() => window.electron?.send('open-external', 'https://discord.gg/HjNtGhg5DA')}
              className="flex items-center justify-center gap-3 p-4 rounded-xl bg-black/40 border border-white/10 hover:border-white/30 hover:bg-white/[0.04] transition-all"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white shrink-0" aria-hidden="true">
                <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
              </svg>
              <span className="text-xs font-medium text-white tracking-wider">Discord</span>
            </button>

            <button
              onClick={() => window.electron?.send('open-external', 'https://abhi0-tech.github.io/')}
              className="flex items-center justify-center gap-3 p-4 rounded-xl bg-black/40 border border-white/10 hover:border-white/30 hover:bg-white/[0.04] transition-all"
            >
              <img src={imgPortfolioFavicon} alt="Portfolio" className="w-5 h-5 object-contain rounded-sm shrink-0" />
              <span className="text-xs font-medium text-white tracking-wider">Portfolio</span>
            </button>
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-white">Credits</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Acer Crate — for Acer hardware config reference</div>
            </div>
            <button
              onClick={() => window.electron?.send('open-external', 'https://github.com/vergulesmatvey-oss/Acer-Crate')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 hover:border-white/30 hover:bg-white/[0.04] transition-all shrink-0"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white shrink-0" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              <span className="text-xs font-medium text-white tracking-wider">GitHub</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const builtInThemes = [
    {
      id: 'default',
      name: 'Nitro Hub',
      tag: scenarioAdaptive ? 'Scenario Adaptive' : 'Stealth Dark',
      desc: scenarioAdaptive
        ? 'Dark glass interface that shifts with your scenario mode and Nitro logo.'
        : 'Clean dark glass interface with customizable accent colors.',
      builtIn: true,
      radius: 'rounded',
      font: 'sans',
      logoEffect: 'breathe',
      accent: defaultThemeAccent,
      secondaryAccent: defaultThemeSecondary,
      logoMode: scenarioAdaptive ? activeOperatingMode : 'Balanced',
      bg: defaultThemeBg,
      subtitle: 'PERFORMANCE CONTROL',
    },
    {
      id: 'cyberpunk',
      name: 'Cyberpunk',
      tag: '2077 HUD',
      desc: 'High-contrast black, yellow, and red tactical HUD.',
      builtIn: true,
      radius: 'square',
      font: 'mono',
      logoEffect: 'glitch',
      accent: cyberAccent,
      secondaryAccent: '#ff003c',
      bg: '#040406',
      subtitle: '// PERFORMANCE_CONTROL',
    },
  ];

  const allInstalledThemes = [
    ...builtInThemes,
    ...installedCustomThemes.map(t => ({ ...t, builtIn: false })),
  ];

  const mixThemeCards = customThemeMixes.map(mix => {
    const appBase = allInstalledThemes.find(t => t.id === mix.appThemeId) || builtInThemes[0];
    const overlayBase = mix.overlayThemeId === 'match'
      ? appBase
      : (allInstalledThemes.find(t => t.id === mix.overlayThemeId) || appBase);
    return {
      ...appBase,
      id: mix.id,
      baseThemeId: appBase.id,
      name: mix.name,
      tag: 'Custom Mix',
      desc: `App: ${appBase.name} · Overlay: ${overlayBase.name}`,
      builtIn: false,
      isMix: true,
      mixData: mix,
    };
  });

  const installedDisplayThemes = [...allInstalledThemes, ...mixThemeCards].sort((a, b) => {
    const aActive = activeMixId ? a.id === activeMixId : (!a.isMix && a.id === uiTheme);
    const bActive = activeMixId ? b.id === activeMixId : (!b.isMix && b.id === uiTheme);
    return aActive ? -1 : bActive ? 1 : 0;
  });

  const sortedBrowseThemes = [...browseThemes].sort((a, b) => {
    if (browseFilter === 'downloads') return (b.downloads || 0) - (a.downloads || 0);
    if (browseFilter === 'updated') {
      return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
    }
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });

  const renderThemeCard = (theme, listMode = 'installed') => {
    const isActive = listMode === 'installed'
      ? (activeMixId ? theme.id === activeMixId : (!theme.isMix && uiTheme === theme.id))
      : uiTheme === theme.id;
    const visualId = theme.baseThemeId || theme.id;
    const isCyberCard = visualId === 'cyberpunk';
    const isSquareCard = theme.radius === 'square' || isCyberCard;
    const isGlitchCard = theme.logoEffect === 'glitch' || isCyberCard;
    const isMonoCard = theme.font === 'mono' || isCyberCard;
    const cardAccent = isCyberCard
      ? cyberAccent
      : visualId === 'default'
      ? defaultThemeAccent
      : (customThemeAccents[visualId] || theme.accent || '#00e5ff');
    const cardAccentRgb = hexToRgbTuple(cardAccent);
    const cardSecondary = isCyberCard ? '#ff003c' : (theme.secondaryAccent || cardAccent);
    const cardBg = isCyberCard
      ? '#040406'
      : visualId === 'default'
      ? defaultThemeBg
      : (theme.bg || '#030508');
    const isHovered = hoveredThemeId === `${listMode}:${theme.id}`;
    const previewSquare = isHovered && isSquareCard;
    const previewRounded = isHovered && !isSquareCard;

    const installedMatch = installedCustomThemes.find(t => t.id === theme.id);
    const isInstalled = theme.builtIn || Boolean(installedMatch);
    const hasUpdate = Boolean(
      listMode === 'browse' &&
      installedMatch &&
      theme.version &&
      compareThemeVersions(theme.version, installedMatch.version) > 0
    );
    const isDownloading = downloadingThemeId === theme.id;

    return (
      <ThemeCard3D
        key={`${listMode}:${theme.id}`}
        isActive={isActive}
        onMouseEnter={() => setHoveredThemeId(`${listMode}:${theme.id}`)}
        onMouseLeave={() => setHoveredThemeId(prev => (prev === `${listMode}:${theme.id}` ? null : prev))}
        glowRgb={cardAccentRgb}
        className={previewSquare ? 'theme-preview-cyber' : previewRounded ? 'theme-preview-default' : ''}
        style={
          previewSquare
            ? {
                borderRadius: '3px',
                borderColor: cardAccent,
                backgroundColor: 'rgba(7, 7, 10, 0.96)',
                boxShadow: `0 0 24px rgba(${cardAccentRgb}, 0.25), 2px 0 0 ${cardSecondary}88`,
              }
            : previewRounded
            ? {
                borderRadius: '16px',
                borderColor: cardAccent,
                backgroundColor: 'rgba(7, 11, 18, 0.96)',
                boxShadow: `0 0 24px rgba(${cardAccentRgb}, 0.25)`,
              }
            : undefined
        }
      >
        {/* Startup Animation Snapshot Preview */}
        <div
          className="relative h-64 w-full border-b border-white/10 flex flex-col items-center justify-center overflow-hidden p-4"
          style={{ backgroundColor: cardBg }}
        >
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: isSquareCard
                ? `linear-gradient(rgba(${cardAccentRgb},0.18) 1px, transparent 1px), linear-gradient(90deg, ${cardSecondary}2e 1px, transparent 1px)`
                : `linear-gradient(rgba(${cardAccentRgb},0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(${cardAccentRgb},0.22) 1px, transparent 1px)`,
              backgroundSize: '28px 28px',
            }}
          />

          <span
            className={`absolute top-3 left-3 z-20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider border ${
              isSquareCard
                ? 'font-mono'
                : 'rounded-full bg-black/75 border-white/20 text-slate-200'
            }`}
            style={
              isSquareCard
                ? {
                    backgroundColor: `rgba(${cardAccentRgb}, 0.14)`,
                    borderColor: `rgba(${cardAccentRgb}, 0.5)`,
                    color: cardAccent,
                  }
                : undefined
            }
          >
            {theme.tag || (theme.version ? `v${theme.version}` : 'Theme')}
          </span>

          {listMode === 'browse' && typeof theme.downloads === 'number' && (
            <span className="absolute top-3 right-3 z-20 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-medium text-slate-300 flex items-center gap-1">
              <Download size={10} /> {theme.downloads}
            </span>
          )}

          <div className="relative z-10 flex flex-col items-center pointer-events-none">
            {isGlitchCard ? (
              <div className="relative flex items-center justify-center px-8 py-2 overflow-visible" style={{ height: 112 }}>
                <div className="cyber-disintegrate-base h-full flex items-center justify-center">
                  <NitroLogoSvg mode={theme.logoMode || 'Performance'} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                <div className="cyber-glitch-slice-red absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
                  <NitroLogoSvg mode={theme.logoMode || 'Performance'} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                <div className="cyber-glitch-slice-yellow absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
                  <NitroLogoSvg mode={theme.logoMode || 'Performance'} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                {[
                  { top: '16%', left: '14%', w: 6, h: 3, dx: '-18px', dy: '-10px', c: cardAccent, d: '0.1s' },
                  { top: '24%', right: '12%', w: 7, h: 2, dx: '20px', dy: '-8px', c: cardSecondary, d: '0.15s' },
                  { top: '42%', left: '6%', w: 8, h: 3, dx: '-24px', dy: '3px', c: cardSecondary, d: '0.25s' },
                  { top: '48%', right: '6%', w: 5, h: 5, dx: '22px', dy: '4px', c: cardAccent, d: '0.2s' },
                  { top: '66%', left: '14%', w: 5, h: 5, dx: '-16px', dy: '12px', c: cardAccent, d: '0.35s' },
                  { top: '72%', right: '16%', w: 9, h: 2, dx: '18px', dy: '14px', c: cardSecondary, d: '0.3s' },
                ].map((s, idx) => (
                  <span
                    key={idx}
                    className="cyber-shard absolute pointer-events-none"
                    style={{
                      top: s.top,
                      left: s.left,
                      right: s.right,
                      width: s.w,
                      height: s.h,
                      backgroundColor: s.c,
                      '--dx': s.dx,
                      '--dy': s.dy,
                      animationDelay: s.d,
                    }}
                  />
                ))}
              </div>
            ) : (
              <div style={{ height: 96 }}>
                <NitroLogoSvg mode={theme.logoMode || 'Balanced'} brand={activeBrand} style={{ height: '100%' }} />
              </div>
            )}

            <div className="mt-3 text-center">
              <div
                className={`text-lg leading-none tracking-[0.28em] font-extralight text-white ${isMonoCard ? 'font-mono' : ''}`}
                style={isGlitchCard ? { textShadow: `2px 0 0 ${cardSecondary}, -2px 0 0 ${cardAccent}` } : undefined}
              >
                NITRO<span className="font-black" style={{ color: cardAccent }}>HUB</span>
              </div>
              <div
                className={`text-[8px] tracking-[0.36em] mt-1 font-bold ${isMonoCard ? 'font-mono' : 'text-slate-400'}`}
                style={isMonoCard ? { color: cardSecondary } : undefined}
              >
                {theme.subtitle || (isMonoCard ? '// PERFORMANCE_CONTROL' : 'PERFORMANCE CONTROL')}
              </div>
            </div>

            <div className="mt-3 w-28 h-1 bg-white/10 overflow-hidden rounded-full">
              <div
                className="h-full w-3/4"
                style={{
                  background: isSquareCard ? `linear-gradient(90deg, ${cardSecondary} 0%, ${cardAccent} 100%)` : cardAccent,
                }}
              />
            </div>
          </div>
        </div>

        {/* Card Body */}
        <div className="relative z-10 p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h4
                className={`text-sm font-bold truncate ${isMonoCard && isHovered ? 'font-mono' : 'text-white'}`}
                style={previewSquare ? { color: cardAccent } : undefined}
              >
                {theme.name}
              </h4>
              {theme.author && (
                <span className="text-[10px] text-slate-500 shrink-0">by {theme.author}</span>
              )}
            </div>
            <p className={`text-xs mt-1 leading-relaxed ${previewSquare ? 'text-slate-300 font-mono' : 'text-slate-400'}`}>
              {theme.desc}
            </p>
          </div>

          <div className={`flex items-center gap-2 pt-2 border-t ${previewSquare ? 'border-white/15' : 'border-white/10'}`}>
            {listMode === 'installed' ? (
              <>
                <button
                  type="button"
                  disabled
                  className={`flex-1 py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    previewSquare
                      ? isActive
                        ? 'font-mono'
                        : 'font-mono'
                      : isActive
                      ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                      : 'bg-white/[0.02] border-white/10 text-slate-500'
                  }`}
                  style={
                    previewSquare
                      ? isActive
                        ? { backgroundColor: `rgba(${cardAccentRgb}, 0.15)`, borderColor: cardAccent, color: cardAccent }
                        : { backgroundColor: `${cardSecondary}1a`, borderColor: `${cardSecondary}77`, color: cardSecondary }
                      : undefined
                  }
                >
                  {isActive ? 'Active' : 'Inactive'}
                </button>
                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => (theme.isMix ? handleApplyMix(theme.mixData) : handleUiThemeChange(theme.id))}
                  className={`flex-1 py-2 px-2.5 rounded-lg border text-xs font-semibold transition-all ${
                    previewSquare
                      ? isActive
                        ? 'font-mono cursor-not-allowed'
                        : 'font-mono text-white hover:brightness-110'
                      : isActive
                      ? 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                      : 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white hover:brightness-110'
                  }`}
                  style={
                    previewSquare
                      ? isActive
                        ? { backgroundColor: `rgba(${cardAccentRgb}, 0.1)`, borderColor: `rgba(${cardAccentRgb}, 0.35)`, color: cardAccent, opacity: 0.7 }
                        : { backgroundColor: `rgba(${cardAccentRgb}, 0.16)`, borderColor: cardAccent, color: cardAccent, boxShadow: `2px 0 0 ${cardSecondary}aa` }
                      : previewRounded && !isActive
                      ? { backgroundColor: `rgba(${cardAccentRgb}, 0.16)`, borderColor: cardAccent }
                      : undefined
                  }
                >
                  {isActive ? 'Applied' : 'Apply'}
                </button>
                {!theme.builtIn && (
                  <>
                    {theme.isMix && (
                      <button
                        type="button"
                        title="Edit Custom Theme"
                        onClick={() => {
                          setEditingMixId(theme.id);
                          setMixName(theme.mixData?.name || theme.name || '');
                          setMixAppTheme(theme.mixData?.appThemeId || 'default');
                          setMixOverlayTheme(theme.mixData?.overlayThemeId || 'match');
                          setIsThemeMixOpen(true);
                        }}
                        className="p-2 rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 hover:border-[var(--accent)] hover:text-white transition-all shrink-0"
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      title={theme.isMix ? 'Delete Custom Theme' : 'Uninstall Theme'}
                      onClick={() => (theme.isMix ? handleDeleteMix(theme.id) : handleDeleteTheme(theme))}
                      className="p-2 rounded-lg border border-white/10 bg-white/[0.03] text-slate-400 hover:border-red-500/60 hover:text-red-400 transition-all shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  className="flex-1 py-2 px-2.5 rounded-lg border border-white/10 bg-white/[0.02] text-xs font-semibold text-slate-400 flex items-center justify-center gap-1.5"
                >
                  {hasUpdate ? 'Update Ready' : isInstalled ? 'Downloaded' : `v${theme.version || '1.0.0'}`}
                </button>
                {hasUpdate || !isInstalled ? (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => handleDownloadTheme(theme)}
                    className="flex-1 py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white hover:brightness-110 disabled:opacity-60"
                  >
                    <Download size={13} />
                    {isDownloading ? 'Saving...' : hasUpdate ? 'Update' : 'Download'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isActive}
                    onClick={() => handleUiThemeChange(theme.id)}
                    className={`flex-1 py-2 px-2.5 rounded-lg border text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                        : 'bg-[rgba(var(--accent-rgb),0.15)] border-[var(--accent)] text-white hover:brightness-110'
                    }`}
                  >
                    {isActive ? 'Applied' : 'Apply'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </ThemeCard3D>
    );
  };

  const themesPanelJSX = (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="w-full space-y-5">
        <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 p-6 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-black text-white tracking-widest flex items-center gap-2">
              <Palette size={16} style={{ color: 'var(--accent)' }} /> Themes
            </h3>
            <p className="text-xs font-medium text-slate-300 mt-1">
              Choose any theme you like from the options below.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex rounded-xl bg-black/50 border border-white/10 p-1 gap-1">
              <button
                type="button"
                onClick={() => setThemesSubTab('installed')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wider transition-all ${
                  themesSubTab === 'installed'
                    ? 'bg-[rgba(var(--accent-rgb),0.18)] border border-[var(--accent)] text-white'
                    : 'border border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Installed ({installedDisplayThemes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setThemesSubTab('browse');
                  fetchBrowseThemes();
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wider transition-all ${
                  themesSubTab === 'browse'
                    ? 'bg-[rgba(var(--accent-rgb),0.18)] border border-[var(--accent)] text-white'
                    : 'border border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Browse
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMixId(null);
                setMixName('');
                setMixAppTheme(uiTheme);
                setMixOverlayTheme(overlayThemeOverride);
                setIsThemeMixOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:border-[var(--accent)] text-xs font-semibold text-white tracking-wider transition-all flex items-center gap-1.5"
            >
              <Plus size={13} style={{ color: 'var(--accent)' }} />
              Create
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:border-[var(--accent)] text-xs font-semibold text-white tracking-wider transition-all"
            >
              Back to Settings
            </button>
          </div>
        </div>

        {themesSubTab === 'installed' ? (
          <>
            {/* Interface Accent Color */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 px-5 py-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <Palette size={16} style={{ color: 'var(--accent)' }} />
                <div>
                  <h3 className="text-xs font-black text-white tracking-widest">
                    {!isCyberpunk && !activeCustomTheme && scenarioAdaptive ? 'Scenario Adaptive Theme' : 'Interface Accent Color'}
                  </h3>
                  <p className="text-xs font-medium text-slate-300 tracking-wide">
                    {isCyberpunk
                      ? 'Select a Cyberpunk HUD accent palette'
                      : activeCustomTheme
                      ? `Customize accent color for ${activeCustomTheme.name}`
                      : scenarioAdaptive
                      ? `Following ${activeModeMeta.label} mode — green Quiet/Eco, blue Balanced, red Performance/Turbo.`
                      : 'Customize gauges, sliders, and ambient glow'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {isCyberpunk ? (
                  <>
                    {CYBERPUNK_PALETTES.map(p => {
                      const selected = cyberAccent.toLowerCase() === p.hex.toLowerCase();
                      return (
                        <button
                          key={p.hex}
                          type="button"
                          title={p.name}
                          onClick={() => handleCyberAccentChange(p.hex)}
                          className={`w-6 h-6 border-2 transition-transform hover:scale-110 ${selected ? 'border-white scale-110' : 'border-white/25'}`}
                          style={{
                            backgroundColor: p.hex,
                            boxShadow: selected ? `0 0 10px ${p.hex}` : 'none',
                          }}
                        />
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleCyberAccentChange('#fcee09')}
                      className="ml-1 px-2.5 py-1 bg-black/50 border border-white/20 text-[10px] font-mono font-medium tracking-wider text-white hover:border-[#fcee09]"
                    >
                      Default
                    </button>
                  </>
                ) : activeCustomTheme ? (
                  <>
                    {(activeCustomTheme.palettes?.length ? activeCustomTheme.palettes : ACCENT_PRESETS).map(p => {
                      const currentHex = customThemeAccents[activeCustomTheme.id] || activeCustomTheme.accent || '#00e5ff';
                      const selected = currentHex.toLowerCase() === p.hex.toLowerCase();
                      return (
                        <button
                          key={p.hex}
                          type="button"
                          title={p.name}
                          onClick={() => handleCustomAccentChange(activeCustomTheme.id, p.hex)}
                          className={`w-6 h-6 ${activeCustomTheme.radius === 'square' ? '' : 'rounded-full'} border-2 transition-transform hover:scale-110 ${selected ? 'border-white scale-110' : 'border-white/20'}`}
                          style={{ backgroundColor: p.hex, boxShadow: selected ? `0 0 10px ${p.hex}` : 'none' }}
                        />
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleCustomAccentChange(activeCustomTheme.id, activeCustomTheme.accent || '#00e5ff')}
                      className="ml-1 px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-[10px] font-medium tracking-wider text-white hover:border-white/40"
                    >
                      Default
                    </button>
                    {activeCustomTheme.allowCustomColor !== false && (
                      <label className="relative cursor-pointer" title="Custom Color">
                        <div className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-[10px] font-medium tracking-wider text-white hover:border-white/40">
                          Custom
                        </div>
                        <input
                          type="color"
                          value={customThemeAccents[activeCustomTheme.id] || activeCustomTheme.accent || '#00e5ff'}
                          onChange={(e) => handleCustomAccentChange(activeCustomTheme.id, e.target.value)}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                      </label>
                    )}
                  </>
                ) : (
                  <>
                    {!scenarioAdaptive && (
                      <>
                        {ACCENT_PRESETS.map(p => (
                          <button
                            key={p.hex}
                            type="button"
                            title={p.name}
                            onClick={() => handleAccentChange(p.hex)}
                            className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${accentColor.toLowerCase() === p.hex.toLowerCase() ? 'border-white scale-110' : 'border-white/20'}`}
                            style={{ backgroundColor: p.hex, boxShadow: accentColor.toLowerCase() === p.hex.toLowerCase() ? `0 0 10px ${p.hex}` : 'none' }}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAccentChange('#00e5ff')}
                          className="ml-1 px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-[10px] font-medium tracking-wider text-white hover:border-white/40"
                        >
                          Default
                        </button>
                        <label className="relative cursor-pointer" title="Custom Color">
                          <div className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/15 text-[10px] font-medium tracking-wider text-white hover:border-white/40">
                            Custom
                          </div>
                          <input type="color" value={accentColor} onChange={(e) => handleAccentChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                        </label>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleScenarioAdaptiveChange(!scenarioAdaptive)}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold tracking-wider flex items-center gap-1.5 transition-all ${
                        scenarioAdaptive
                          ? 'bg-[rgba(var(--accent-rgb),0.18)] border-[var(--accent)] text-white'
                          : 'bg-black/40 border-white/15 text-slate-300 hover:text-white hover:border-white/40'
                      }`}
                    >
                      <Sparkles size={11} />
                      {scenarioAdaptive ? 'Adaptive ON' : 'Adaptive OFF'}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,305px))] gap-5">
              {installedDisplayThemes.map(theme => renderThemeCard(theme, 'installed'))}
            </div>
          </>
        ) : (
          <>
            {/* Browse Filters */}
            <div className="bg-[rgba(var(--surface-rgb),0.8)] rounded-2xl border border-white/10 px-5 py-3.5 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-slate-400 tracking-wider mr-1">Sort by:</span>
                {[
                  { id: 'newest', label: 'Newest' },
                  { id: 'updated', label: 'Last Updated' },
                  { id: 'downloads', label: 'Most Downloaded' },
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBrowseFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                      browseFilter === f.id
                        ? 'bg-[rgba(var(--accent-rgb),0.18)] border-[var(--accent)] text-white'
                        : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={browseLoading}
                onClick={fetchBrowseThemes}
                className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:border-[var(--accent)] text-xs font-semibold text-white flex items-center gap-1.5 transition-all disabled:opacity-60"
              >
                <RefreshCw size={12} className={browseLoading ? 'animate-spin' : ''} />
                {browseLoading ? 'Fetching...' : 'Refresh'}
              </button>
            </div>

            {browseLoading ? (
              <div className="bg-[rgba(var(--surface-rgb),0.7)] rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                Fetching themes from GitHub...
              </div>
            ) : browseError ? (
              <div className="bg-[rgba(var(--surface-rgb),0.7)] rounded-2xl border border-white/10 p-8 text-center space-y-3">
                <p className="text-xs text-slate-300">
                  Could not load online themes ({browseError}). Installed themes remain available offline.
                </p>
                <button
                  type="button"
                  onClick={fetchBrowseThemes}
                  className="px-4 py-2 rounded-lg border border-[var(--accent)] bg-[rgba(var(--accent-rgb),0.15)] text-xs font-semibold text-white hover:brightness-110"
                >
                  Retry
                </button>
              </div>
            ) : sortedBrowseThemes.length === 0 ? (
              <div className="bg-[rgba(var(--surface-rgb),0.7)] rounded-2xl border border-white/10 p-10 text-center text-xs text-slate-400">
                No themes found in the GitHub catalog yet.
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,305px))] gap-5">
                {sortedBrowseThemes.map(theme => renderThemeCard(theme, 'browse'))}
              </div>
            )}
          </>
        )}

        {isThemeMixOpen && (
          <div
            className="fixed inset-0 z-[9995] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md modal-overlay"
            onClick={() => setIsThemeMixOpen(false)}
          >
            <div
              className="bg-[rgba(var(--surface-rgb),1)] border border-white/15 w-full max-w-lg rounded-2xl shadow-[0_0_60px_rgba(var(--accent-rgb),0.18)] overflow-hidden modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {editingMixId ? (
                    <Pencil size={16} style={{ color: 'var(--accent)' }} />
                  ) : (
                    <Plus size={16} style={{ color: 'var(--accent)' }} />
                  )}
                  <div>
                    <h3 className="text-sm font-black text-white tracking-wider">
                      {editingMixId ? 'Edit Custom Theme' : 'Create Custom Theme'}
                    </h3>
                    <p className="text-xs text-slate-400">Name your theme and mix any app theme with any overlay theme.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsThemeMixOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="p-5 space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white flex items-center gap-1">
                    Theme Name <span className="text-[10px] font-semibold text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={mixName}
                    onChange={(e) => setMixName(e.target.value)}
                    placeholder="Enter a theme name (e.g. Cyber Acrylic)"
                    maxLength={32}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 focus:border-[var(--accent)] outline-none text-xs font-medium text-white placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Global App Theme</div>
                  <div className="grid grid-cols-2 gap-2">
                    {allInstalledThemes.map(t => (
                      <button
                        key={`mix-app-${t.id}`}
                        type="button"
                        onClick={() => setMixAppTheme(t.id)}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                          mixAppTheme === t.id
                            ? 'bg-[rgba(var(--accent-rgb),0.16)] border-[var(--accent)] text-white'
                            : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{t.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{t.tag || 'Theme'}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Overlay Indicator Theme</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMixOverlayTheme('match')}
                      className={`px-3 py-2.5 rounded-xl border text-left transition-all col-span-2 ${
                        mixOverlayTheme === 'match'
                          ? 'bg-[rgba(var(--accent-rgb),0.16)] border-[var(--accent)] text-white'
                          : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold">Match Global App Theme</div>
                      <div className="text-[10px] text-slate-400">Automatically follows whichever app theme is active</div>
                    </button>
                    {allInstalledThemes.map(t => (
                      <button
                        key={`mix-osd-${t.id}`}
                        type="button"
                        onClick={() => setMixOverlayTheme(t.id)}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                          mixOverlayTheme === t.id
                            ? 'bg-[rgba(var(--accent-rgb),0.16)] border-[var(--accent)] text-white'
                            : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold truncate">{t.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {t.logoEffect === 'glitch' || t.id === 'cyberpunk' ? 'Glitch HUD overlay' : 'Acrylic overlay'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 border-t border-white/10 flex items-center justify-end gap-2 bg-black/30">
                <button
                  type="button"
                  onClick={() => setIsThemeMixOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-white/10 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!mixName.trim()}
                  onClick={() => {
                    const finalName = mixName.trim();
                    if (!finalName) return;
                    const updatedMix = {
                      id: editingMixId || `mix-${Date.now()}`,
                      name: finalName,
                      appThemeId: mixAppTheme,
                      overlayThemeId: mixOverlayTheme,
                    };
                    setCustomThemeMixes(prev => {
                      const next = editingMixId
                        ? prev.map(m => (m.id === editingMixId ? updatedMix : m))
                        : [...prev, updatedMix];
                      try { localStorage.setItem('nitro-custom-theme-mixes', JSON.stringify(next)); } catch {}
                      return next;
                    });
                    setIsThemeMixOpen(false);
                    setEditingMixId(null);
                    setThemesSubTab('installed');
                    handleApplyMix(updatedMix);
                  }}
                  className="px-4 py-2 rounded-lg border border-[var(--accent)] bg-[rgba(var(--accent-rgb),0.18)] text-xs font-semibold text-white hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100"
                >
                  {editingMixId ? 'Save & Apply' : 'Create & Apply'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const tabContent = {
    home: homePanelJSX,
    scenario: scenarioPanelJSX,
    profiles: profilesPanelJSX,
    personal: personalPanelJSX,
    powerboot: powerBootPanelJSX,
    monitoring: monitoringPanelJSX,
    health: healthPanelJSX,
    settings: settingsPanelJSX,
    themes: themesPanelJSX,
  };

  return (
    <div
      data-theme={uiTheme}
      data-scenario={activeOperatingMode}
      className={`h-screen w-full bg-[#030508] text-white flex flex-col select-none overflow-hidden relative ${activeCustomTheme?.font === 'mono' ? 'font-mono' : 'font-sans'}`}
      style={{
        '--accent': effectiveAccent,
        '--accent-rgb': effectiveAccentRgb,
        '--app-bg': effectiveBg,
        '--surface-rgb': effectiveSurfaceRgb,
        backgroundColor: effectiveBg,
      }}
    >
      {/* FUTURISTIC AMBIENT BACKGROUND (zero-cost radial gradients, no heavy GPU blur) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="bg-grid absolute inset-0 opacity-[0.06]" />
        <div
          className="orb-float-1 absolute rounded-full"
          style={{
            width: 560, height: 560, top: '-14%', left: '14%',
            background: `radial-gradient(circle, rgba(var(--accent-rgb), 0.14) 0%, transparent 65%)`,
          }}
        />
        <div
          className="orb-float-2 absolute rounded-full"
          style={{
            width: 500, height: 500, bottom: '-16%', right: '8%',
            background: `radial-gradient(circle, rgba(var(--accent-rgb), 0.12) 0%, transparent 65%)`,
          }}
        />
        <div
          className="orb-float-3 absolute rounded-full"
          style={{
            width: 400, height: 400, top: '36%', left: '46%',
            background: isCyberpunk
              ? 'radial-gradient(circle, rgba(255, 0, 60, 0.11) 0%, transparent 65%)'
              : 'radial-gradient(circle, rgba(var(--accent-rgb), 0.08) 0%, transparent 65%)',
          }}
        />
      </div>

      {/* ── SPLASH SCREEN ── */}
      {splashVisible && (
        <div className="nitro-splash" style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: effectiveBg,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          opacity: splashFading ? 0 : 1,
          transition: 'opacity 0.55s cubic-bezier(0.4, 0, 0.2, 1)',
          pointerEvents: splashFading ? 'none' : 'all',
        }}>
          <div className="bg-grid absolute inset-0 opacity-[0.06]" />
          <div className="relative z-10 flex flex-col items-center splash-reveal">
            {(isCyberpunk || activeCustomTheme?.logoEffect === 'glitch') ? (
              <div className="relative flex items-center justify-center px-10 py-6 overflow-visible" style={{ height: 'clamp(170px, 28vh, 250px)' }}>
                {/* Base logo (no clip-path on rest frames so glow isn't boxed) */}
                <div className="cyber-disintegrate-base h-full flex items-center justify-center">
                  <NitroLogoSvg mode={activeCustomTheme?.logoMode || activeOperatingMode} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                {/* Red horizontal slice glitch layer */}
                <div className="cyber-glitch-slice-red absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
                  <NitroLogoSvg mode={activeCustomTheme?.logoMode || activeOperatingMode} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                {/* Yellow horizontal slice glitch layer */}
                <div className="cyber-glitch-slice-yellow absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
                  <NitroLogoSvg mode={activeCustomTheme?.logoMode || activeOperatingMode} brand={activeBrand} style={{ height: '100%' }} animated={false} />
                </div>
                {/* Disintegrating pixel shards */}
                {[
                  { top: '18%', left: '22%', w: 10, h: 4, dx: '-28px', dy: '-14px', c: effectiveAccent, d: '0.1s' },
                  { top: '28%', right: '18%', w: 12, h: 3, dx: '32px', dy: '-10px', c: effectiveSecondaryAccent, d: '0.15s' },
                  { top: '42%', left: '12%', w: 14, h: 5, dx: '-38px', dy: '4px', c: effectiveSecondaryAccent, d: '0.25s' },
                  { top: '48%', right: '10%', w: 9, h: 9, dx: '36px', dy: '6px', c: effectiveAccent, d: '0.2s' },
                  { top: '62%', left: '20%', w: 8, h: 8, dx: '-24px', dy: '18px', c: effectiveAccent, d: '0.35s' },
                  { top: '68%', right: '24%', w: 16, h: 3, dx: '28px', dy: '22px', c: effectiveSecondaryAccent, d: '0.3s' },
                  { top: '34%', left: '44%', w: 7, h: 7, dx: '-18px', dy: '-26px', c: effectiveAccent, d: '0.45s' },
                  { top: '56%', left: '52%', w: 11, h: 4, dx: '22px', dy: '26px', c: effectiveSecondaryAccent, d: '0.5s' },
                  { top: '22%', left: '55%', w: 6, h: 6, dx: '18px', dy: '-22px', c: effectiveSecondaryAccent, d: '0.6s' },
                  { top: '74%', left: '38%', w: 12, h: 4, dx: '-20px', dy: '28px', c: effectiveAccent, d: '0.55s' },
                ].map((s, idx) => (
                  <span
                    key={idx}
                    className="cyber-shard absolute pointer-events-none"
                    style={{
                      top: s.top,
                      left: s.left,
                      right: s.right,
                      width: s.w,
                      height: s.h,
                      backgroundColor: s.c,
                      '--dx': s.dx,
                      '--dy': s.dy,
                      animationDelay: s.d,
                    }}
                  />
                ))}
              </div>
            ) : (
              <NitroLogoSvg mode={activeCustomTheme?.logoMode || activeOperatingMode} brand={activeBrand} style={{ height: 'clamp(140px, 24vh, 220px)' }} />
            )}
            <div className="mt-7 text-center">
              <div className={`text-[36px] leading-none tracking-[0.34em] font-extralight text-white ${(isCyberpunk || activeCustomTheme?.font === 'mono') ? 'font-mono cyber-text-glitch' : ''}`}>
                NITRO<span className="font-black" style={{ color: 'var(--accent)' }}>HUB</span>
              </div>
              <div
                className={`text-[10px] tracking-[0.46em] mt-2 font-bold ${(isCyberpunk || activeCustomTheme?.font === 'mono') ? 'font-mono cyber-subtext-glitch' : 'text-slate-400'}`}
                style={isCyberpunk ? { color: '#ff003c' } : (activeCustomTheme?.secondaryAccent ? { color: activeCustomTheme.secondaryAccent } : undefined)}
              >
                {activeCustomTheme?.subtitle || (isCyberpunk ? '// PERFORMANCE_CONTROL' : 'PERFORMANCE CONTROL')}
              </div>
            </div>
            <div className="mt-7 w-48 h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full splash-bar"
                style={{
                  background: isCyberpunk
                    ? 'linear-gradient(90deg, #ff003c 0%, #fcee09 100%)'
                    : activeCustomTheme?.secondaryAccent
                    ? `linear-gradient(90deg, ${activeCustomTheme.secondaryAccent} 0%, var(--accent) 100%)`
                    : 'var(--accent)',
                  boxShadow: isCyberpunk ? '0 0 14px rgba(252,238,9,0.75)' : '0 0 12px var(--accent)',
                }}
              />
            </div>
          </div>
        </div>
      )}

      <BootLogoInstructionsModal
        isOpen={isBootInstructionsOpen}
        onClose={() => setIsBootInstructionsOpen(false)}
        checked={bootInstructionsRead}
        onToggleChecked={setBootInstructionsRead}
      />
      {bootRestartNotice && (
        <div className="group fixed bottom-5 right-5 z-[9995] bg-[rgba(var(--surface-rgb),1)] border border-emerald-500/50 rounded-xl px-4 py-3 shadow-[0_0_30px_rgba(16,185,129,0.25)] flex items-center gap-3 modal-card">
          <CheckCircle size={16} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-white">Restart to apply changes</span>
          <button
            onClick={() => setBootRestartNotice(false)}
            className="text-slate-400 hover:text-white ml-2 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <CloseActionModal
        isOpen={isClosePromptOpen}
        onClose={() => setIsClosePromptOpen(false)}
        onMinimizeToTray={() => {
          setCloseBehavior('tray');
          try { localStorage.setItem('nitro-close-behavior', 'tray'); } catch {}
          setIsClosePromptOpen(false);
          setTimeout(() => window.electron?.send('window-close-tray'), 180);
        }}
        onExitApp={() => {
          setCloseBehavior('exit');
          try { localStorage.setItem('nitro-close-behavior', 'exit'); } catch {}
          setIsClosePromptOpen(false);
          setTimeout(() => window.electron?.send('app-quit'), 180);
        }}
      />
      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} snapshot={snapshot} serviceConnected={serviceConnected} />
      <DebugModal
        isOpen={isDebugOpen}
        onClose={() => setIsDebugOpen(false)}
        snapshot={snapshot}
        serviceConnected={serviceConnected}
        debugInfo={debugInfo}
        logs={debugLogs}
        onRefresh={refreshDebugInfo}
        onRetry={async () => {
          await window.nitro?.retryService?.();
          setTimeout(refreshDebugInfo, 800);
        }}
        onInstallService={async () => {
          await window.nitro?.installService?.();
          setTimeout(refreshDebugInfo, 1200);
        }}
        brandOverride={brandOverride}
        detectedBrand={detectedBrand}
        onBrandOverrideChange={(next) => {
          setBrandOverride(next);
          try { localStorage.setItem('nitro-brand-override', next); } catch {}
        }}
      />
      <CurveGraphEditorModal
        isOpen={isCurveEditorOpen}
        onClose={() => { setIsCurveEditorOpen(false); setCurveTargetExe(null); }}
        curves={curveTargetExe
          ? (appProfiles.find(r => r.exe.toLowerCase() === curveTargetExe.toLowerCase())?.curves || profile.curves)
          : profile.curves}
        limits={telemetry?.limits}
        currentCpuTemp={cpuTemp}
        currentGpuTemp={gpuTemp}
        onSave={(newCurves) => {
          if (curveTargetExe) {
            const next = appProfiles.map(r =>
              r.exe.toLowerCase() === curveTargetExe.toLowerCase()
                ? { ...r, curves: { ...(r.curves || {}), ...newCurves } }
                : r
            );
            saveAppProfiles(next);
          } else {
            handleSaveCurves(newCurves);
          }
        }}
      />

      {/* TOP NAV / TITLE BAR */}
      <div className={`nitro-header relative z-10 border-b flex items-stretch shrink-0 ${isCyberpunk ? 'bg-[#050508]/95 border-[#fcee09]/25' : 'bg-[rgba(var(--surface-rgb),0.9)] border-white/10'}`} style={{ minHeight: 50, WebkitAppRegion: 'drag' }}>
        <div className={`flex items-center px-4 border-r shrink-0 ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`} style={{ WebkitAppRegion: 'no-drag' }}>
          <NitroLogoSvg mode={activeOperatingMode} brand={activeBrand} height={28} animated={false} />
        </div>
        <nav className="flex items-stretch" style={{ WebkitAppRegion: 'no-drag' }}>
          {[
            { id: 'home', label: 'Home' },
            { id: 'scenario', label: 'Scenario' },
            { id: 'profiles', label: 'Games Profile' },
            { id: 'personal', label: 'Lighting' },
            { id: 'powerboot', label: 'Power & boot' },
            { id: 'monitoring', label: 'Monitoring' },
            { id: 'health', label: 'Checkup' },
            { id: 'settings', label: 'Settings' },
          ].map(t => (
            <NavTab key={t.id} id={t.id} label={t.label} activeTab={activeTab} onSelect={setActiveTab} />
          ))}
          <div className={`flex items-center gap-2 px-4 border-l ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
            <button onClick={() => window.electron?.send('launch-nvidia')} title="Open NVIDIA App"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-950/30 hover:border-emerald-400/60 transition-all">
              <img src={imgNvidia} alt="NVIDIA App" className="h-4 w-auto object-contain" />
              <span className="text-[9px] font-medium tracking-widest whitespace-nowrap text-emerald-400">NVIDIA App</span>
            </button>
            {showDebugButton && (
              <button onClick={openDebugModal} title="Open Hardware & Service Debugger"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:border-[var(--accent)] transition-all"
                style={{ color: 'var(--accent)' }}>
                <Activity size={12} />
                <span className="text-[9px] font-medium tracking-widest whitespace-nowrap">Debug</span>
              </button>
            )}
          </div>
        </nav>
        <div className={`nitro-window-controls no-cyber-glitch ml-auto flex items-center gap-1.5 px-3 border-l ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`} style={{ WebkitAppRegion: 'no-drag' }}>
          <button
            onClick={() => window.electron?.send('window-minimize')}
            title="Minimize"
            className={isCyberpunk
              ? 'cyber-win-btn p-1.5 border border-[#fcee09]/35 bg-black/80 text-[#fcee09] hover:border-[#fcee09] hover:bg-[#fcee09]/15 transition-all'
              : 'p-1.5 rounded-lg border border-white/10 bg-white/5 hover:border-[var(--accent)] transition-all text-slate-300 hover:text-white'}
          >
            <Minus size={13} />
          </button>
          <button
            onClick={() => window.electron?.send('window-maximize')}
            title="Maximize"
            className={isCyberpunk
              ? 'cyber-win-btn p-1.5 border border-[#fcee09]/35 bg-black/80 text-[#fcee09] hover:border-[#fcee09] hover:bg-[#fcee09]/15 transition-all'
              : 'p-1.5 rounded-lg border border-white/10 bg-white/5 hover:border-[var(--accent)] transition-all text-slate-300 hover:text-white'}
          >
            <Square size={11} />
          </button>
          <button
            onClick={handleCloseAction}
            title="Close"
            className={isCyberpunk
              ? 'cyber-win-btn p-1.5 border border-[#ff003c]/60 bg-[#ff003c]/15 text-[#ff003c] hover:border-[#ff003c] hover:bg-[#ff003c]/30 transition-all'
              : 'p-1.5 rounded-lg border border-red-900/50 bg-white/5 hover:border-red-500 hover:bg-red-700/30 transition-all text-red-400'}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* MAIN */}
      <div className="nitro-main relative z-10 flex flex-1 overflow-hidden">
        <div key={activeTab} className="flex-1 flex overflow-hidden" style={{ animation: 'page-enter 180ms ease both' }}>
          {tabContent[activeTab] ?? homePanelJSX}
        </div>

        {/* RIGHT SIDEBAR */}
        <div className={`nitro-sidebar cyber-sidebar w-[210px] shrink-0 border-l flex flex-col overflow-y-auto overflow-x-hidden ${isCyberpunk ? 'border-[#fcee09]/25 bg-[#050508]/90' : 'border-white/10 bg-[rgba(var(--surface-rgb),0.8)]'}`}>
          {/* Mode dropdown */}
          <div className={`border-b ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
            <button onClick={() => setSidebarDrop(v => v === 'mode' ? null : 'mode')}
              className={`px-4 py-3.5 flex items-center justify-between w-full transition-all ${isCyberpunk ? 'hover:bg-[#fcee09]/[0.08] border-l-2 border-transparent hover:border-[#fcee09]' : 'hover:bg-white/5'}`}>
              <div className="flex items-center gap-2 text-xs font-medium text-white tracking-wider">
                <LayoutDashboard size={14} style={{ color: 'var(--accent)' }} /> Mode
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                {activeModeMeta.label}
                <ChevronRight size={13} className={`transition-transform ${sidebarDrop === 'mode' ? 'rotate-90' : ''}`} />
              </div>
            </button>
            {sidebarDrop === 'mode' && (
              <div className="bg-black/60 border-t border-white/10 py-1">
                {supportedModes.map(m => {
                  const allowed = allowedModes.includes(m);
                  return (
                    <button key={m} disabled={!allowed} onClick={() => { handleOperatingModeChange(m); setSidebarDrop(null); }}
                      className={`w-full px-5 py-2.5 text-left text-xs font-medium tracking-wider transition-all flex items-center justify-between ${
                        activeOperatingMode === m ? 'text-white bg-[rgba(var(--accent-rgb),0.1)]'
                          : allowed ? 'text-slate-400 hover:text-white hover:bg-white/5'
                            : 'text-slate-700 cursor-not-allowed'
                      }`}>
                      {m}
                      {activeOperatingMode === m && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />}
                    </button>
                  );
                })}
                <div className="border-t border-white/10 mt-1" />
                <button onClick={() => { setSidebarDrop(null); setActiveTab('scenario'); }}
                  className="w-full px-5 py-2 text-left text-xs font-medium text-slate-400 hover:text-white tracking-wider transition-all flex items-center gap-1.5">
                  <ChevronRight size={10} /> Full Settings
                </button>
              </div>
            )}
          </div>

          {/* Fan dropdown */}
          <div className={`border-b ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
            <button onClick={() => setSidebarDrop(v => v === 'fan' ? null : 'fan')}
              className={`px-4 py-3.5 flex items-center justify-between w-full transition-all ${isCyberpunk ? 'hover:bg-[#ff003c]/[0.08] border-l-2 border-transparent hover:border-[#ff003c]' : 'hover:bg-white/5'}`}>
              <div className="flex items-center gap-2 text-xs font-medium text-white tracking-wider">
                <Fan size={14} style={{ color: 'var(--accent)' }} /> Fan
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold capitalize" style={{ color: 'var(--accent)' }}>
                {fanMode}
                <ChevronRight size={13} className={`transition-transform ${sidebarDrop === 'fan' ? 'rotate-90' : ''}`} />
              </div>
            </button>
            {sidebarDrop === 'fan' && (
              <div className="bg-black/60 border-t border-white/10 py-1">
                {['auto', 'max', 'custom'].map(m => (
                  <button key={m} onClick={() => { handleFanModeChange(m); setSidebarDrop(null); }}
                    className={`w-full px-5 py-2 text-left text-xs font-semibold tracking-wider transition-all flex items-center justify-between ${
                      fanMode === m ? 'text-white bg-[rgba(var(--accent-rgb),0.1)]' : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}>
                    {m}
                    {fanMode === m && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />}
                  </button>
                ))}
                <div className="border-t border-white/10 mt-1" />
                <button onClick={() => { setSidebarDrop(null); setActiveTab('scenario'); }}
                  className="w-full px-5 py-2 text-left text-xs font-medium text-slate-400 hover:text-white tracking-wider transition-all flex items-center gap-1.5">
                  <ChevronRight size={9} /> Full Settings
                </button>
              </div>
            )}
          </div>

          {/* Monitoring mini stats */}
          <div className={`border-b p-4 ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
            <div className="flex items-center justify-between mb-3">
              <span className={`text-[11px] font-black tracking-widest ${isCyberpunk ? 'font-mono text-[#ff003c]' : 'text-white'}`}>
                {isCyberpunk ? '// TELEMETRY' : 'Monitoring'}
              </span>
              <Settings size={11} className="text-slate-500" />
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[
                { label: isCyberpunk ? 'GPU_USE' : 'GPU', value: gpuLoad, unit: '%' },
                { label: isCyberpunk ? 'GPU_TMP' : 'GPU', value: telemetry?.gpuAsleep ? '—' : gpuTemp, unit: '°C' },
                { label: isCyberpunk ? 'CPU_USE' : 'CPU', value: cpuLoad, unit: '%' },
                { label: isCyberpunk ? 'CPU_TMP' : 'CPU', value: cpuTemp, unit: '°C' },
                { label: isCyberpunk ? 'SYS_TMP' : 'System', value: sysTemp, unit: '°C' },
                { label: isCyberpunk ? 'MEM_USE' : 'RAM', value: telemetry?.ramUsage || 0, unit: '%' },
              ].map((item, i) => (
                <div key={i} className={`bg-black/40 rounded-lg p-2 border ${isCyberpunk ? 'border-white/15 font-mono' : 'border-white/10'}`}>
                  <div className="text-[17px] font-black text-white leading-none tabular-nums">{item.value}</div>
                  <div className="text-[11px] font-bold mt-0.5" style={{ color: 'var(--accent)' }}>{item.unit}</div>
                  <div className="text-[9px] text-slate-400 mt-px whitespace-nowrap overflow-hidden tracking-tight">{item.label}</div>
                </div>
              ))}
            </div>
            <button onClick={() => setActiveTab('monitoring')} className={`w-full mt-2 py-1 flex items-center justify-end text-xs text-slate-300 hover:text-white font-medium tracking-wider gap-1 ${isCyberpunk ? 'font-mono' : ''}`}>
              {isCyberpunk ? 'INSPECT' : 'Details'} <ChevronRight size={9} />
            </button>
          </div>

          {/* Windows Update */}
          <div className="border-b border-white/10 p-4">
            <div className="text-[11px] font-black text-white tracking-widest mb-3">Windows Update</div>
            {wuStatus === 'idle' && <div className="text-[10px] text-slate-400 font-bold text-center py-1">Press Check Now to scan</div>}
            {wuStatus === 'checking' && <div className="text-[10px] font-bold text-center py-1 animate-pulse" style={{ color: 'var(--accent)' }}>Scanning for updates…</div>}
            {wuStatus === 'done' && wuResult && (
              <div className="space-y-1.5 mb-2">
                {wuResult.error ? (
                  <div className="text-[9px] text-red-400 font-bold text-center py-1">{wuResult.error}</div>
                ) : wuResult.count === 0 ? (
                  <div className="flex items-center gap-1.5 justify-center py-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_5px_#10b981]" />
                    <span className="text-[10px] text-emerald-400 font-bold">Up to date</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 justify-center py-1">
                      <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
                      <span className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>{wuResult.count} update{wuResult.count !== 1 ? 's' : ''} available</span>
                    </div>
                    <div className="max-h-20 overflow-y-auto space-y-0.5">
                      {wuResult.updates.map((t, i) => (
                        <div key={i} className="text-[8px] text-slate-300 bg-black/40 rounded px-2 py-0.5 truncate border border-white/10" title={t}>{t}</div>
                      ))}
                    </div>
                    <button onClick={() => window.electron?.send('open-windows-update')}
                      className="w-full mt-1 py-1.5 rounded-lg bg-[rgba(var(--accent-rgb),0.15)] border border-[rgba(var(--accent-rgb),0.4)] text-xs font-medium tracking-wider hover:brightness-110 transition-all"
                      style={{ color: 'var(--accent)' }}>
                      Open Windows Update
                    </button>
                  </>
                )}
              </div>
            )}
            <button
              onClick={async () => {
                setWuStatus('checking');
                setWuResult(null);
                try {
                  const res = await window.electron?.invoke('check-windows-updates');
                  setWuResult(res);
                } catch {
                  setWuResult({ count: 0, updates: [], error: 'Could not check for Windows Updates right now. (Error NH-WU02)' });
                } finally {
                  setWuStatus('done');
                }
              }}
              disabled={wuStatus === 'checking'}
              className="w-full mt-1 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-white tracking-wider hover:border-[var(--accent)] transition-all disabled:opacity-50"
            >
              {wuStatus === 'checking' ? 'Checking…' : 'Check Now'}
            </button>
          </div>

          {/* Nitro Hub Update */}
          <div className="border-b border-white/10 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[11px] font-black text-white tracking-widest">Nitro Hub Update</div>
              {appUpdate.result?.currentVersion && (
                <span className="text-[9px] font-bold text-slate-400">v{appUpdate.result.currentVersion}</span>
              )}
            </div>
            {appUpdate.checking && (
              <div className="text-[10px] font-bold text-center py-1 animate-pulse" style={{ color: 'var(--accent)' }}>
                Checking GitHub…
              </div>
            )}
            {!appUpdate.checking && !appUpdate.result && (
              <div className="text-[10px] text-slate-400 font-bold text-center py-1">Check for new release</div>
            )}
            {!appUpdate.checking && appUpdate.result && (
              <div className="space-y-1.5 mb-2">
                {!appUpdate.result.ok ? (
                  <div className="text-[9px] text-red-400 font-bold text-center py-1">{appUpdate.result.error || 'Update check failed'}</div>
                ) : appUpdate.result.updateAvailable ? (
                  <>
                    <div className="flex items-center gap-1.5 justify-center py-1">
                      <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
                      <span className="text-[10px] font-bold" style={{ color: 'var(--accent)' }}>
                        v{appUpdate.result.latestVersion} available
                      </span>
                    </div>
                    <button
                      onClick={() => window.electron?.send('open-external', appUpdate.result.downloadUrl)}
                      className="w-full py-1.5 rounded-lg bg-[rgba(var(--accent-rgb),0.15)] border border-[rgba(var(--accent-rgb),0.4)] text-xs font-medium tracking-wider hover:brightness-110 transition-all"
                      style={{ color: 'var(--accent)' }}
                    >
                      Download v{appUpdate.result.latestVersion}
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 justify-center py-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_5px_#10b981]" />
                    <span className="text-[10px] text-emerald-400 font-bold">Up to date</span>
                  </div>
                )}
              </div>
            )}
            <button
              onClick={async () => {
                setAppUpdate(prev => ({ ...prev, checking: true }));
                try {
                  const res = await window.electron?.invoke('check-app-update');
                  setAppUpdate({ checking: false, result: res });
                } catch {
                  setAppUpdate({ checking: false, result: { ok: false, error: 'Could not check for app updates. Check your internet connection. (Error NH-UP01)' } });
                }
              }}
              disabled={appUpdate.checking}
              className="w-full mt-1 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-white tracking-wider hover:border-[var(--accent)] transition-all disabled:opacity-50"
            >
              {appUpdate.checking ? 'Checking…' : 'Check for Updates'}
            </button>
          </div>

          {/* Discord Community */}
          <div className="border-b border-white/10 p-4">
            <div className="text-[11px] font-black text-white tracking-widest mb-3">For Issues &amp; Updates</div>
            <button
              onClick={() => window.electron?.send('open-external', 'https://discord.gg/HjNtGhg5DA')}
              className="w-full py-2 px-3 rounded-lg bg-[#5865F2]/20 border border-[#5865F2]/50 hover:bg-[#5865F2]/30 hover:border-[#5865F2] text-xs font-semibold text-white tracking-wide transition-all flex items-center justify-center gap-2"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-[#7289da] shrink-0" aria-hidden="true">
                <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
              </svg>
              <span>Join Discord Server</span>
            </button>
          </div>

          {/* Status */}
          <div className={`mt-auto p-3 border-t w-full flex items-center justify-between ${isCyberpunk ? 'border-[#fcee09]/20' : 'border-white/10'}`}>
            <div className="flex items-center gap-2">
              <div className={`w-1.5 h-1.5 rounded-full ${serviceConnected ? (isCyberpunk ? 'bg-[#fcee09] shadow-[0_0_8px_#fcee09]' : 'bg-emerald-400 shadow-[0_0_6px_#34d399]') : 'bg-[#ff003c] shadow-[0_0_8px_#ff003c]'}`} />
              <span className={`text-[8px] font-bold tracking-widest ${isCyberpunk ? 'font-mono text-[#fcee09]' : 'text-white'}`}>
                {serviceConnected ? (isCyberpunk ? 'SVC // ONLINE' : 'Service Connected') : (isCyberpunk ? 'SVC // OFFLINE' : 'Service Offline')}
              </span>
            </div>
            {showDebugButton && (
              <button onClick={openDebugModal} className="text-[11px] font-semibold tracking-wider hover:underline" style={{ color: 'var(--accent)' }}>
                Debug
              </button>
            )}
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: var(--app-bg, #030508); }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: var(--accent); }
        input[type="range"].nitro-slider { -webkit-appearance: none; height: 6px; border-radius: 999px; outline: none; }
        input[type="range"].nitro-slider::-webkit-slider-thumb {
          -webkit-appearance: none; height: 16px; width: 16px; border-radius: 50%;
          background: #ffffff; cursor: pointer; border: 2.5px solid var(--accent);
          box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.85); transition: transform 0.15s ease;
        }
        input[type="range"].nitro-slider:active::-webkit-slider-thumb { transform: scale(1.22); }
        @keyframes nitro-breathe {
          0%, 100% { transform: scale(1); opacity: 0.94; }
          50% { transform: scale(1.04); opacity: 1; }
        }
        .nitro-logo-breathe { animation: nitro-breathe 3.8s ease-in-out infinite; will-change: transform, opacity; }
        @keyframes splash-reveal-kf {
          from { opacity: 0; transform: scale(0.92) translateY(8px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        .splash-reveal { animation: splash-reveal-kf 650ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes splash-bar-kf {
          0% { width: 0%; }
          100% { width: 100%; }
        }
        .splash-bar { animation: splash-bar-kf 1.65s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes orb-drift-1 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(60px, 40px) scale(1.12); }
        }
        @keyframes orb-drift-2 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-55px, -35px) scale(1.15); }
        }
        @keyframes orb-drift-3 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(35px, -50px) scale(0.92); }
        }
        .orb-float-1 { animation: orb-drift-1 14s ease-in-out infinite; }
        .orb-float-2 { animation: orb-drift-2 18s ease-in-out infinite; }
        .orb-float-3 { animation: orb-drift-3 12s ease-in-out infinite; }
        .bg-grid {
          background-image: linear-gradient(rgba(var(--accent-rgb), 0.25) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(var(--accent-rgb), 0.25) 1px, transparent 1px);
          background-size: 48px 48px;
          mask-image: radial-gradient(ellipse at center, black 35%, transparent 85%);
        }
        @keyframes page-enter { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
        @keyframes modal-enter { from { opacity:0; transform:scale(0.92) translateY(14px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes modal-exit { from { opacity:1; transform:scale(1) translateY(0); } to { opacity:0; transform:scale(0.94) translateY(10px); } }
        @keyframes overlay-enter { from { opacity:0; } to { opacity:1; } }
        @keyframes overlay-exit { from { opacity:1; } to { opacity:0; } }
        .modal-overlay { animation: overlay-enter 180ms ease-out both; }
        .modal-overlay-exit { animation: overlay-exit 180ms ease-in both; pointer-events: none; }
        .modal-card { animation: modal-enter 240ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .modal-card-exit { animation: modal-exit 180ms cubic-bezier(0.4, 0, 1, 1) both; }
        button:not(:disabled):active { transform: scale(0.97) !important; transition: transform 60ms ease !important; }
        .cyber-chamfer {
          clip-path: polygon(16px 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%, 0 16px);
        }
        .cyber-chamfer-sm {
          clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
        }
        .cyber-scanlines {
          background-image: repeating-linear-gradient(
            0deg,
            rgba(252, 238, 9, 0.018) 0px,
            rgba(252, 238, 9, 0.018) 1px,
            transparent 1px,
            transparent 4px
          );
        }
        @keyframes cyber-ring-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .cyber-win-btn {
          clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
        }
        @keyframes cyber-disintegrate-base-kf {
          0% { opacity: 1; transform: translate(0, 0) skewX(0deg); clip-path: none; }
          8% { opacity: 1; transform: scale(1) translate(3px, -1px); clip-path: polygon(-40px -40px, calc(100% + 40px) -40px, calc(100% + 40px) 34%, -40px 34%, -40px 42%, calc(100% + 40px) 42%, calc(100% + 40px) calc(100% + 40px), -40px calc(100% + 40px)); }
          14% { transform: translate(-2px, 1px); clip-path: none; }
          28% { transform: translate(0, 0); clip-path: none; }
          32% { transform: translate(4px, 0) skewX(-4deg); clip-path: polygon(-40px -40px, calc(100% + 40px) -40px, calc(100% + 40px) 60%, -40px 60%, -40px 68%, calc(100% + 40px) 68%, calc(100% + 40px) calc(100% + 40px), -40px calc(100% + 40px)); }
          37% { transform: translate(-3px, 0) skewX(3deg); clip-path: none; }
          42% { transform: translate(0, 0); clip-path: none; }
          68% { transform: translate(0, 0); clip-path: none; }
          71% { transform: translate(-4px, 1px) skewX(3deg); clip-path: inset(12% -40px 12% -40px); }
          76% { transform: translate(2px, -1px); clip-path: none; }
          100% { opacity: 1; transform: translate(0, 0) skewX(0deg); clip-path: none; }
        }
        @keyframes cyber-slice-red-kf {
          0%, 26%, 40%, 66%, 78%, 100% { opacity: 0; transform: translate(0, 0); }
          6% { opacity: 0.9; transform: translate(-10px, 0); clip-path: inset(16% -40px 58% -40px); filter: drop-shadow(3px 0 0 #ff003c); }
          12% { opacity: 0.85; transform: translate(8px, -2px); clip-path: inset(56% -40px 18% -40px); filter: drop-shadow(-3px 0 0 #ff003c); }
          31% { opacity: 0.95; transform: translate(-12px, 1px); clip-path: inset(30% -40px 42% -40px); filter: drop-shadow(4px 0 0 #ff003c); }
          70% { opacity: 0.9; transform: translate(9px, 0); clip-path: inset(64% -40px 12% -40px); filter: drop-shadow(-3px 0 0 #ff003c); }
        }
        @keyframes cyber-slice-yellow-kf {
          0%, 24%, 42%, 64%, 80%, 100% { opacity: 0; transform: translate(0, 0); }
          9% { opacity: 0.85; transform: translate(10px, 1px); clip-path: inset(38% -40px 36% -40px); filter: drop-shadow(-3px 0 0 #fcee09) hue-rotate(48deg) brightness(1.3); }
          34% { opacity: 0.9; transform: translate(11px, -1px); clip-path: inset(12% -40px 66% -40px); filter: drop-shadow(3px 0 0 #fcee09) hue-rotate(48deg) brightness(1.3); }
          73% { opacity: 0.85; transform: translate(-9px, 1px); clip-path: inset(44% -40px 30% -40px); filter: drop-shadow(3px 0 0 #fcee09) hue-rotate(48deg) brightness(1.3); }
        }
        @keyframes cyber-shard-kf {
          0% { opacity: 0; transform: translate(0, 0) scale(0.4); }
          15% { opacity: 1; transform: translate(calc(var(--dx) * 0.4), calc(var(--dy) * 0.4)) scale(1.1); }
          45% { opacity: 0.9; transform: translate(var(--dx), var(--dy)) scale(0.8); }
          75% { opacity: 0.6; transform: translate(calc(var(--dx) * 1.3), calc(var(--dy) * 1.3)) scale(0.3); }
          100% { opacity: 0; transform: translate(calc(var(--dx) * 1.5), calc(var(--dy) * 1.5)) scale(0); }
        }
        .cyber-disintegrate-base {
          animation: cyber-disintegrate-base-kf 2.4s steps(1, end) infinite;
          will-change: transform, clip-path, opacity;
        }
        .cyber-glitch-slice-red {
          animation: cyber-slice-red-kf 2.4s steps(1, end) infinite;
          will-change: transform, clip-path, opacity;
        }
        .cyber-glitch-slice-yellow {
          animation: cyber-slice-yellow-kf 2.4s steps(1, end) infinite;
          will-change: transform, clip-path, opacity;
        }
        .cyber-shard {
          animation: cyber-shard-kf 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          will-change: transform, opacity;
        }
        @keyframes cyber-text-glitch-kf {
          0%, 100% { transform: translate(0, 0); text-shadow: 0 0 10px rgba(252,238,9,0.25); }
          10% { transform: translate(-2px, 0) skewX(-4deg); text-shadow: 3px 0 0 #ff003c, -3px 0 0 #fcee09; }
          13% { transform: translate(2px, 0) skewX(3deg); text-shadow: -3px 0 0 #ff003c, 3px 0 0 #fcee09; }
          16% { transform: translate(0, 0); text-shadow: none; }
          48% { transform: translate(0, 0); }
          50% { transform: translate(3px, 1px) skewX(5deg); text-shadow: -3px 0 0 #ff003c, 2px 0 0 #fcee09; }
          53% { transform: translate(-2px, -1px) skewX(-3deg); text-shadow: 2px 0 0 #ff003c; }
          56% { transform: translate(0, 0); text-shadow: 0 0 10px rgba(252,238,9,0.25); }
          82% { transform: translate(-1px, 0); text-shadow: 2px 0 0 #ff003c, -2px 0 0 #fcee09; }
          85% { transform: translate(0, 0); text-shadow: 0 0 10px rgba(252,238,9,0.25); }
        }
        @keyframes cyber-status-flicker-kf {
          0%, 44%, 48%, 52%, 86%, 90%, 100% { opacity: 1; }
          46% { opacity: 0.35; }
          50% { opacity: 0.7; }
          88% { opacity: 0.45; }
        }
        .cyber-text-glitch {
          animation: cyber-text-glitch-kf 1.65s steps(1, end) both;
          will-change: transform;
        }
        .cyber-subtext-glitch {
          animation: cyber-status-flicker-kf 1.65s steps(1, end) both;
        }
        .cyber-status-flicker {
          animation: cyber-status-flicker-kf 4.2s steps(1, end) infinite;
          will-change: opacity;
        }
        @keyframes cyber-btn-glitch-kf {
          0% { transform: translate(0, 0); box-shadow: 0 0 0 transparent; }
          25% { transform: translate(-1.5px, 0.5px); box-shadow: 2px 0 0 rgba(255, 0, 60, 0.7), -2px 0 0 rgba(252, 238, 9, 0.7); }
          50% { transform: translate(1.5px, -0.5px); box-shadow: -2px 0 0 rgba(255, 0, 60, 0.7), 2px 0 0 rgba(252, 238, 9, 0.7); }
          75% { transform: translate(-1px, 0); box-shadow: 1px 0 0 rgba(252, 238, 9, 0.5); }
          100% { transform: translate(0, 0); }
        }
        [data-theme="cyberpunk"] {
          background-color: #040406 !important;
        }
        [data-theme="cyberpunk"] .rounded-2xl {
          border-radius: 3px !important;
          border-color: rgba(252, 238, 9, 0.22) !important;
          background-color: rgba(7, 7, 10, 0.92) !important;
        }
        [data-theme="cyberpunk"] .rounded-xl {
          border-radius: 2px !important;
        }
        [data-theme="cyberpunk"] .rounded-lg {
          border-radius: 2px !important;
        }
        [data-theme="cyberpunk"] .cyber-toggle-track {
          border-radius: 2px !important;
        }
        [data-theme="cyberpunk"] .cyber-toggle-thumb {
          border-radius: 1px !important;
          background-color: #09090d !important;
          border: 1px solid rgba(255, 255, 255, 0.6);
        }
        @keyframes cyber-sidebar-glitch-kf {
          0%, 100% { text-shadow: none; }
          30% { text-shadow: 2px 0 0 rgba(255, 0, 60, 0.8), -2px 0 0 rgba(252, 238, 9, 0.8); }
          60% { text-shadow: -2px 0 0 rgba(255, 0, 60, 0.8), 2px 0 0 rgba(252, 238, 9, 0.8); }
        }
        [data-theme="cyberpunk"] button:not(:disabled):hover {
          animation: cyber-btn-glitch-kf 220ms steps(2, end) 1;
        }
        [data-theme="cyberpunk"] .cyber-sidebar button:not(:disabled):hover {
          animation: cyber-sidebar-glitch-kf 220ms steps(2, end) 1;
        }
        [data-theme="cyberpunk"] .no-cyber-glitch button:not(:disabled):hover {
          animation: none !important;
        }
        [data-theme="cyberpunk"] .cyber-gauges span {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }
        [data-theme="cyberpunk"] ::-webkit-scrollbar-thumb {
          background: rgba(252, 238, 9, 0.35);
          border-radius: 0px;
        }
        [data-theme="cyberpunk"] ::-webkit-scrollbar-thumb:hover {
          background: #ff003c;
        }
        .theme-preview-cyber,
        [data-theme="cyberpunk"] .theme-preview-cyber.rounded-2xl {
          border-radius: 3px !important;
          border-color: #fcee09 !important;
          background-color: rgba(7, 7, 10, 0.96) !important;
        }
        .theme-preview-cyber .rounded-lg {
          border-radius: 2px !important;
        }
        .theme-preview-default,
        [data-theme="cyberpunk"] .theme-preview-default.rounded-2xl {
          border-radius: 16px !important;
          background-color: rgba(7, 11, 18, 0.96) !important;
        }
        .theme-preview-default .rounded-lg,
        [data-theme="cyberpunk"] .theme-preview-default .rounded-lg {
          border-radius: 8px !important;
        }
        [data-theme="cyberpunk"] .theme-preview-default button:not(:disabled):hover {
          animation: none !important;
        }
        ${activeCustomTheme ? `
          [data-theme="${activeCustomTheme.id}"] {
            background-color: ${activeCustomTheme.bg || '#030508'} !important;
          }
          ${activeCustomTheme.radius === 'square' ? `
            [data-theme="${activeCustomTheme.id}"] .rounded-2xl {
              border-radius: 3px !important;
              ${activeCustomTheme.surface ? `background-color: ${activeCustomTheme.surface} !important;` : ''}
            }
            [data-theme="${activeCustomTheme.id}"] .rounded-xl,
            [data-theme="${activeCustomTheme.id}"] .rounded-lg {
              border-radius: 2px !important;
            }
          ` : ''}
          ${activeCustomTheme.css || ''}
        ` : ''}
      ` }} />
    </div>
  );
};
export default App;
