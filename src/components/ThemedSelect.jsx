import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const ThemedSelect = ({ value, options, onChange, formatOption }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const display = formatOption ? formatOption(value) : value;

  return (
    <div ref={rootRef} className={`relative ${open ? 'z-30' : ''}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`w-full flex items-center justify-between gap-2 bg-black/70 border rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer ${
          open ? 'border-[var(--accent)]' : 'border-white/15 hover:border-white/30 hover:bg-white/5'
        }`}
      >
        <span className="truncate pointer-events-none">{display}</span>
        <ChevronDown size={13} className={`shrink-0 text-slate-400 transition-transform pointer-events-none ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 mt-1 z-50 rounded-xl bg-[rgba(var(--surface-rgb),1)] border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.85)] py-1 max-h-44 overflow-y-auto"
          style={{ backdropFilter: 'blur(12px)' }}
        >
          {options.map(opt => {
            const selected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-1.5 text-xs font-semibold transition-colors flex items-center justify-between ${
                  selected
                    ? 'bg-[rgba(var(--accent-rgb),0.18)] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="truncate">{formatOption ? formatOption(opt) : opt}</span>
                {selected && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ThemedSelect;
