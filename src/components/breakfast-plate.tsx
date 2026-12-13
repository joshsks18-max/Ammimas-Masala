// Original drawn stand-in for the warm breakfast photograph (not supplied yet): a banana leaf on a
// steel plate with idli, a brass katori of ghee and a heap of curry leaf podi. Decorative only;
// the interactive controls are real buttons layered on top by <BreakfastPair>.
export function BreakfastPlate() {
  const speckles = [
    [96, 250, 2.2], [110, 262, 1.6], [128, 248, 2], [140, 268, 1.8], [104, 276, 1.5], [122, 284, 2.1], [150, 254, 1.4], [134, 236, 1.7],
    [88, 266, 1.3], [116, 240, 1.2], [146, 280, 1.5], [158, 266, 1.2], [100, 290, 1.1], [130, 296, 1.3],
  ];
  return (
    <svg viewBox="0 0 400 400" role="presentation" aria-hidden="true" className="h-full w-full">
      <defs>
        <radialGradient id="plate" cx="45%" cy="40%" r="65%">
          <stop offset="0" stopColor="#f4f1e8" />
          <stop offset="0.85" stopColor="#d9d4c4" />
          <stop offset="1" stopColor="#bdb6a2" />
        </radialGradient>
        <radialGradient id="idli" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset="1" stopColor="#e8e0c9" />
        </radialGradient>
        <radialGradient id="ghee" cx="38%" cy="35%" r="70%">
          <stop offset="0" stopColor="#f7d47e" />
          <stop offset="0.7" stopColor="#e0ae45" />
          <stop offset="1" stopColor="#c48a2a" />
        </radialGradient>
        <radialGradient id="katori" cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor="#e2c07a" />
          <stop offset="1" stopColor="#9c7430" />
        </radialGradient>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#3b2a10" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* steel plate */}
      <circle cx="200" cy="200" r="190" fill="url(#plate)" />
      <circle cx="200" cy="200" r="168" fill="none" stroke="#c9c2ad" strokeWidth="1.5" />

      {/* banana leaf */}
      <g transform="rotate(-28 200 200)">
        <path d="M30 200 C 60 112, 340 108, 372 196 C 344 288, 62 292, 30 200 Z" fill="#4c7a39" />
        <path d="M30 200 C 60 112, 340 108, 372 196 L 30 200 Z" fill="#5a8a44" />
        <path d="M34 200 L 370 197" stroke="#c5d49a" strokeWidth="3" strokeLinecap="round" />
        {[70, 110, 150, 190, 230, 270, 310].map((x) => (
          <g key={x} stroke="#3e6a2e" strokeWidth="1" opacity="0.55">
            <path d={`M${x} 199 C ${x + 10} 170, ${x + 22} 150, ${x + 30} 136`} fill="none" />
            <path d={`M${x} 199 C ${x + 10} 228, ${x + 22} 248, ${x + 30} 262`} fill="none" />
          </g>
        ))}
      </g>

      {/* idli */}
      {[
        [232, 238, 44],
        [292, 282, 40],
        [214, 316, 38],
      ].map(([cx, cy, r]) => (
        <g key={`${cx}`} filter="url(#soft)">
          <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.86} fill="url(#idli)" />
          <ellipse cx={cx - r * 0.1} cy={cy - r * 0.12} rx={r * 0.55} ry={r * 0.42} fill="#fffef9" opacity="0.6" />
        </g>
      ))}

      {/* brass katori with ghee */}
      <g filter="url(#soft)">
        <circle cx="284" cy="132" r="52" fill="url(#katori)" />
        <circle cx="284" cy="132" r="44" fill="#8a6526" />
      </g>
      <g className="plate-ghee">
        <circle cx="284" cy="133" r="40" fill="url(#ghee)" />
        <ellipse cx="270" cy="120" rx="14" ry="7" fill="#fff3cf" opacity="0.7" />
      </g>

      {/* curry leaf podi heap */}
      <g className="plate-podi" filter="url(#soft)">
        <path d="M70 272 C 74 236, 104 214, 126 222 C 150 216, 176 238, 172 270 C 170 296, 140 306, 118 302 C 92 304, 68 296, 70 272 Z" fill="#5e3a22" />
        <path d="M84 262 C 92 238, 116 228, 132 236 C 150 236, 162 252, 156 270 C 140 262, 110 258, 84 262 Z" fill="#7a4c2b" />
        {speckles.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={i % 3 === 0 ? "#3b2414" : i % 3 === 1 ? "#a3743f" : "#4f6b2c"} />
        ))}
      </g>

      {/* curry leaves */}
      <g fill="#2f5a26">
        <path d="M150 140 c 14 -18, 34 -18, 40 -6 c -12 12, -28 14, -40 6 z" />
        <path d="M128 160 c 10 -20, 30 -24, 38 -14 c -10 14, -26 18, -38 14 z" />
        <path d="M120 186 c 8 -20, 28 -26, 36 -18 c -8 14, -24 20, -36 18 z" />
        <path d="M160 132 L 112 196" stroke="#2a4a22" strokeWidth="1.6" fill="none" />
      </g>
    </svg>
  );
}
