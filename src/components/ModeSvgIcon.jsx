import React from 'react';
import quietRaw from '../assets/icons/quiet.svg?raw';
import ecoRaw from '../assets/icons/icons8-eco.svg?raw';
import balancedRaw from '../assets/icons/balanced.svg?raw';
import perfRaw from '../assets/icons/icons8-performance.svg?raw';
import turboRaw from '../assets/icons/turbo.svg?raw';

function normalizeSvg(raw) {
  return String(raw || '')
    .replace(/<\?xml[^>]*\?>/i, '')
    .replace(/stop-color="#000000"/gi, 'stop-color="currentColor"')
    .replace(/stop-color="#ffffff"/gi, 'stop-color="#ffffff" stop-opacity="0.22"')
    .replace(/<svg\b([^>]*)>/i, (_m, attrs) => {
      const cleaned = attrs.replace(/\s+(width|height)="[^"]*"/gi, '').trim();
      return `<svg ${cleaned} width="100%" height="100%" fill="currentColor">`;
    });
}

const MODE_SVGS = {
  Quiet: normalizeSvg(quietRaw),
  Eco: normalizeSvg(ecoRaw),
  Balanced: normalizeSvg(balancedRaw),
  Performance: normalizeSvg(perfRaw),
  Turbo: normalizeSvg(turboRaw),
};

export const makeModeIcon = (mode) => {
  const html = MODE_SVGS[mode] || MODE_SVGS.Balanced;
  const ModeIcon = ({ size = 22, className = '', style = {} }) => (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size, ...style }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
  return ModeIcon;
};
