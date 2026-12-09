import React from 'react';
import cpuTempRaw from '../../icons/cputemp.svg?raw';
import gpuTempRaw from '../../icons/gputemp.svg?raw';
import systemTempRaw from '../../icons/systemtemp.svg?raw';
import ramTempRaw from '../../icons/ramtemp.svg?raw';

function normalizeSvg(raw) {
  return String(raw || '')
    .replace(/<\?xml[^>]*\?>/i, '')
    .replace(/<svg\b([^>]*)>/i, (_m, attrs) => {
      const cleaned = attrs.replace(/\s+(width|height)="[^"]*"/gi, '').trim();
      return `<svg ${cleaned} width="100%" height="100%" fill="currentColor">`;
    });
}

const TEMP_SVGS = {
  CPU: normalizeSvg(cpuTempRaw),
  GPU: normalizeSvg(gpuTempRaw),
  System: normalizeSvg(systemTempRaw),
  RAM: normalizeSvg(ramTempRaw),
};

const TempSvgIcon = ({ kind = 'CPU', size = 16, className = '', style = {} }) => {
  const html = TEMP_SVGS[kind] || TEMP_SVGS.CPU;
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size, ...style }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default TempSvgIcon;
