import { correction, generate } from 'lean-qr';
import { useMemo } from 'react';

const QUIET_ZONE = 4;

/** Draws the code as one SVG path. Nothing leaves the browser, and no data: URL is needed. */
export function Qr({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = generate(value, { minCorrectionLevel: correction.M });
    let d = '';
    for (let y = 0; y < code.size; y++) {
      for (let x = 0; x < code.size; x++) {
        if (code.get(x, y)) d += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
      }
    }
    return { size: code.size + 2 * QUIET_ZONE, path: d };
  }, [value]);

  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#1E2452" />
    </svg>
  );
}
