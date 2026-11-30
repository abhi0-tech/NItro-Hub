import React, { useEffect, useRef, useState } from 'react';
import { Settings, Trash2, Gamepad2, Monitor, MoreVertical, FolderOpen, Check } from 'lucide-react';
import FilledSlider from './FilledSlider';
import ThemedSelect from './ThemedSelect';
import iconSteam from '../assets/launchers/steam.svg';
import iconEpic from '../assets/launchers/epic.svg';
import iconXbox from '../assets/launchers/xbox.svg';
import iconUbisoft from '../assets/launchers/ubisoft.svg';
import iconBattlenet from '../assets/launchers/battlenet.svg';
import iconEa from '../assets/launchers/ea.svg';
import iconGog from '../assets/launchers/gog.svg';
import iconRiot from '../assets/launchers/riot.svg';

export const LauncherIcon = ({ launcher = 'App', sizeClass = 'w-4 h-4' }) => {
  const l = String(launcher || 'App').toLowerCase();
  let src = null;
  if (l.includes('steam')) src = iconSteam;
  else if (l.includes('xbox')) src = iconXbox;
  else if (l.includes('epic')) src = iconEpic;
  else if (l.includes('ubisoft')) src = iconUbisoft;
  else if (l.includes('battle')) src = iconBattlenet;
  else if (l === 'ea' || l.includes('ea app')) src = iconEa;
  else if (l.includes('gog')) src = iconGog;
  else if (l.includes('riot')) src = iconRiot;

  if (src) {
    return <img src={src} alt={launcher} className={`${sizeClass} shrink-0 object-contain`} />;
  }
  if (l === 'app') return <Monitor size={14} className="shrink-0 text-slate-300" />;
  return <Gamepad2 size={14} className="shrink-0 text-slate-300" />;
};

export const LauncherBadge = ({ launcher = 'App' }) => {
  const l = String(launcher || 'App').toLowerCase();
  let color = 'text-slate-100 border-white/25 bg-black/80';
  if (l.includes('steam')) color = 'text-sky-200 border-sky-400/50 bg-sky-950/85';
  else if (l.includes('epic')) color = 'text-slate-100 border-white/40 bg-zinc-900/90';
  else if (l.includes('xbox')) color = 'text-emerald-200 border-emerald-400/50 bg-emerald-950/85';
  else if (l.includes('ubisoft')) color = 'text-blue-200 border-blue-400/50 bg-blue-950/85';
  else if (l.includes('battle')) color = 'text-cyan-200 border-cyan-400/50 bg-cyan-950/85';
  else if (l === 'ea' || l.includes('ea app')) color = 'text-red-200 border-red-400/50 bg-red-950/85';
  else if (l.includes('gog')) color = 'text-purple-200 border-purple-400/50 bg-purple-950/85';
  else if (l.includes('riot')) color = 'text-rose-200 border-rose-400/50 bg-rose-950/85';

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold tracking-wide backdrop-blur-md ${color}`}>
      <LauncherIcon launcher={launcher} sizeClass="w-3.5 h-3.5" />
      {launcher}
    </span>
  );
};

const TogglePill = ({ checked, onChange }) => (
  <button
    type="button"
    title={checked ? 'Disable profile' : 'Enable profile'}
    onClick={() => onChange(!checked)}
    className={`w-10 h-5 rounded-full relative transition-all border hover:brightness-110 hover:ring-2 hover:ring-[rgba(var(--accent-rgb),0.45)] ${
      checked ? 'border-[var(--accent)]' : 'border-white/25 bg-black/70'
    }`}
    style={{
      backgroundColor: checked ? 'var(--accent)' : undefined,
      boxShadow: checked ? '0 0 12px rgba(var(--accent-rgb), 0.45)' : 'none',
    }}
  >
    <span
      className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
        checked ? 'left-[21px]' : 'left-0.5'
      }`}
    />
  </button>
);

const ProfileTile3D = ({
  rule,
  isActive,
  supportedModes,
  onUpdate,
  onDelete,
  onOpenCurveEditor,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}) => {
  const tileRef = useRef(null);
  const menuRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  const [coverIdx, setCoverIdx] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const handleMouseMove = (e) => {
    const el = tileRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 10,
      ry: (x - 0.5) * 10,
      gx: x * 100,
      gy: y * 100,
      hovering: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  };

  const fanMode = rule.fanMode || 'Auto';
  const cpuPct = rule.manual?.Cpu?.percent ?? 50;
  const gpuPct = rule.manual?.Gpu?.percent ?? 50;
  const cpuUseCurve = Boolean(rule.manual?.Cpu?.useCurve);
  const gpuUseCurve = Boolean(rule.manual?.Gpu?.useCurve);

  const coverCandidates = [rule.coverUrl, rule.fallbackCoverUrl].filter(Boolean);
  const coverSrc = coverCandidates[coverIdx] || null;
  const iconSrc = rule.iconDataUrl || null;
  const launcherName = rule.launcher || 'App';
  const addedFromLabel = launcherName.toLowerCase() === 'app' ? 'Added from .exe' : `Added from ${launcherName}`;

  return (
    <div
      ref={tileRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={() => {
        if (selectionMode) onToggleSelect?.();
      }}
      className={`relative rounded-2xl border bg-[#070b12]/95 flex flex-col transition-[border-color,box-shadow] ${
        selectionMode ? 'cursor-pointer ' : ''
      }${
        selectionMode && selected
          ? 'border-red-400/90 shadow-[0_0_24px_rgba(248,113,113,0.28)]'
          : isActive
            ? 'border-emerald-400/75 shadow-[0_0_26px_rgba(52,211,153,0.22)]'
            : rule.enabled
              ? 'border-white/15 hover:border-[rgba(var(--accent-rgb),0.6)]'
              : 'border-white/10 opacity-75'
      }`}
      style={{
        transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(${tilt.hovering ? '6px' : '0px'})`,
        transition: tilt.hovering ? 'transform 80ms ease-out, border-color 180ms ease, box-shadow 180ms ease' : 'transform 300ms cubic-bezier(0.22,1,0.36,1), border-color 180ms ease, box-shadow 180ms ease',
        transformStyle: 'preserve-3d',
        backfaceVisibility: 'hidden',
        outline: '1px solid transparent',
        willChange: 'transform',
      }}
    >
      {/* Full-card smooth anti-aliased mouse-tracking glow */}
      <div
        className={`pointer-events-none absolute inset-0 rounded-2xl z-10 transition-opacity duration-300 ease-out ${
          tilt.hovering ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: `radial-gradient(360px circle at ${tilt.gx}% ${tilt.gy}%, rgba(var(--accent-rgb), 0.16) 0%, rgba(var(--accent-rgb), 0.08) 32%, rgba(var(--accent-rgb), 0.02) 64%, transparent 100%)`,
          mixBlendMode: 'screen',
        }}
      />
      {/* Full Portrait Cover Header (fills down to description section) */}
      <div className="relative h-64 w-full rounded-t-2xl overflow-hidden bg-gradient-to-b from-[#0d1526] to-[#05080f] border-b border-white/10">
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={rule.name || rule.exe}
            className="w-full h-full object-cover object-center pointer-events-none"
            onError={() => setCoverIdx(i => i + 1)}
          />
        ) : iconSrc ? (
          <div className="relative w-full h-full overflow-hidden pointer-events-none">
            <img
              src={iconSrc}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover scale-125 blur-xl opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-[#070b12]/80" />
            <div className="absolute inset-0 flex items-center justify-center">
              <img src={iconSrc} alt={rule.name || rule.exe} className="w-28 h-28 object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]" />
            </div>
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(var(--accent-rgb),0.16),transparent_70%)] pointer-events-none">
            <Gamepad2 size={56} className="text-slate-500" />
          </div>
        )}

        {/* Bottom gradient fade for readability */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070b12] via-[#070b12]/75 to-transparent pointer-events-none" />

        {/* Top overlay: Launcher Badge + Activator/Select + 3-dots menu */}
        <div
          className="absolute top-3 inset-x-3 z-30 flex items-center justify-between gap-2"
          style={{ transform: 'translateZ(2px)' }}
        >
          <LauncherBadge launcher={launcherName} />
          {selectionMode ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect?.();
              }}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
                selected
                  ? 'bg-red-500 border-red-400 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                  : 'bg-black/75 border-white/30 text-transparent hover:border-white/60'
              }`}
              title={selected ? 'Deselect' : 'Select for deletion'}
            >
              <Check size={14} />
            </button>
          ) : (
            <div ref={menuRef} className="relative flex items-center gap-1.5 bg-black/75 backdrop-blur-md px-2 py-1 rounded-full border border-white/15">
              <TogglePill checked={Boolean(rule.enabled)} onChange={(val) => onUpdate({ enabled: val })} />
              <button
                type="button"
                title="More options"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(v => !v);
                }}
                className="p-0.5 rounded-full text-slate-200 hover:text-white transition-colors"
              >
                <MoreVertical size={15} />
              </button>

              {menuOpen && (
                <div
                  onMouseDown={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 w-48 z-50 rounded-xl bg-[#070b12] border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.9)] py-1.5"
                >
                  <button
                    type="button"
                    disabled={!rule.exePath}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      if (rule.exePath) {
                        await window.electron?.invoke('open-file-location', rule.exePath).catch(() => {});
                      }
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 transition-colors"
                  >
                    <FolderOpen size={14} className="shrink-0" />
                    <span>{rule.exePath ? 'Open File Location' : 'Location Unavailable'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onDelete();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/15 hover:text-red-300 flex items-center gap-2 transition-colors"
                  >
                    <Trash2 size={14} className="shrink-0" />
                    <span>Remove Game</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom overlay: Game icon + Title + Running pill */}
        <div className="absolute bottom-3 inset-x-3 flex items-end gap-2.5">
          {coverSrc && iconSrc && (
            <img
              src={iconSrc}
              alt=""
              className="w-9 h-9 rounded-lg border border-white/20 bg-black/80 object-contain shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-white truncate drop-shadow">{(rule.name || rule.exe || '').replace(/\.exe$/i, '')}</h4>
              {isActive && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 shrink-0">
                  Running
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Controls Body */}
      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
        {/* Game Origin Description with Original Launcher Icon */}
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/10">
          <LauncherIcon launcher={launcherName} sizeClass="w-4 h-4" />
          <span className="text-xs font-semibold text-slate-200 truncate">{addedFromLabel}</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-xs font-bold text-slate-300 tracking-wide block mb-1">System Mode</label>
            <ThemedSelect
              value={rule.operatingMode || 'Performance'}
              options={supportedModes}
              onChange={(val) => onUpdate({ operatingMode: val })}
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-300 tracking-wide block mb-1">Fan Mode</label>
            <ThemedSelect
              value={fanMode}
              options={['Auto', 'Max', 'Custom']}
              onChange={(val) => onUpdate({ fanMode: val })}
            />
          </div>
        </div>

        <div className={`pt-2.5 border-t border-white/10 space-y-2.5 transition-opacity ${fanMode === 'Custom' ? '' : 'opacity-40 pointer-events-none select-none'}`}>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'Cpu', label: 'CPU Fan', pct: cpuPct, useCurve: cpuUseCurve },
              { id: 'Gpu', label: 'GPU Fan', pct: gpuPct, useCurve: gpuUseCurve },
            ].map(f => (
              <div key={f.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">{f.label}</span>
                  <button
                    type="button"
                    disabled={fanMode !== 'Custom'}
                    onClick={() => onUpdate({
                      manual: {
                        ...(rule.manual || {}),
                        [f.id]: { percent: f.pct, useCurve: !f.useCurve },
                      },
                    })}
                    className={`px-2 py-0.5 rounded text-xs font-medium border disabled:cursor-not-allowed ${
                      f.useCurve
                        ? 'bg-[rgba(var(--accent-rgb),0.2)] border-[var(--accent)] text-white'
                        : 'bg-black/50 border-white/15 text-slate-200 hover:text-white'
                    }`}
                  >
                    {f.useCurve ? 'Curve' : `${f.pct}%`}
                  </button>
                </div>
                <FilledSlider
                  min={0}
                  max={100}
                  step={10}
                  disabled={fanMode !== 'Custom' || f.useCurve}
                  value={f.pct}
                  onChange={(e) => onUpdate({
                    manual: {
                      ...(rule.manual || {}),
                      [f.id]: { percent: parseInt(e.target.value, 10), useCurve: false },
                    },
                  })}
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={fanMode !== 'Custom'}
              onClick={() => {
                const nextCurve = !(cpuUseCurve || gpuUseCurve);
                onUpdate({
                  manual: {
                    Cpu: { percent: cpuPct, useCurve: nextCurve },
                    Gpu: { percent: gpuPct, useCurve: nextCurve },
                  },
                });
              }}
              className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 disabled:cursor-not-allowed ${
                (cpuUseCurve || gpuUseCurve)
                  ? 'bg-[rgba(var(--accent-rgb),0.22)] border-[var(--accent)] text-white'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:border-[var(--accent)] hover:text-white'
              }`}
            >
              {(cpuUseCurve || gpuUseCurve) ? 'Curve: Enabled' : 'Enable Curve'}
            </button>
            <button
              type="button"
              disabled={fanMode !== 'Custom'}
              onClick={onOpenCurveEditor}
              className="py-2 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:border-[var(--accent)] text-xs font-semibold text-slate-100 hover:text-white transition-colors flex items-center justify-center gap-1.5 disabled:cursor-not-allowed"
            >
              <Settings size={13} /> Curve Editor
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileTile3D;
