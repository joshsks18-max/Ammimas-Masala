/**
 * A procedural pulli kolam: a dot grid with a single looping line woven around the dots,
 * the pattern drawn at the threshold of Tamil homes each morning.
 */
export function Kolam({ n = 5, className = "", stroke = "currentColor" }: { n?: number; className?: string; stroke?: string }) {
  const gap = 40;
  const size = (n + 1) * gap;
  const dots: [number, number][] = [];
  for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) dots.push([i * gap, j * gap]);
  const c = size / 2;
  const loops = dots.map(([x, y]) => {
    const r = gap * 0.5;
    // diamond loop with rounded corners, rotated 45°, around every dot
    return `M ${x} ${y - r} Q ${x + r} ${y - r} ${x + r} ${y} Q ${x + r} ${y + r} ${x} ${y + r} Q ${x - r} ${y + r} ${x - r} ${y} Q ${x - r} ${y - r} ${x} ${y - r} Z`;
  });
  const outer = `M ${c} ${gap * 0.15} Q ${size - gap * 0.15} ${gap * 0.15} ${size - gap * 0.15} ${c} Q ${size - gap * 0.15} ${size - gap * 0.15} ${c} ${size - gap * 0.15} Q ${gap * 0.15} ${size - gap * 0.15} ${gap * 0.15} ${c} Q ${gap * 0.15} ${gap * 0.15} ${c} ${gap * 0.15} Z`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} aria-hidden="true" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round">
      <path d={outer} opacity={0.9} />
      {loops.map((d, i) => (
        <path key={i} d={d} opacity={0.75} />
      ))}
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3.2} fill={stroke} stroke="none" />
      ))}
    </svg>
  );
}
