"use client";

import india from "@svg-maps/india";
import { useRef, useState } from "react";

// Approximate city positions in the map's 612×696 viewBox.
const CHENNAI = { x: 247, y: 560 };
const CITIES = [
  { name: "Delhi", x: 186, y: 210 },
  { name: "Mumbai", x: 100, y: 433 },
  { name: "Bengaluru", x: 196, y: 562 },
  { name: "Hyderabad", x: 226, y: 458 },
  { name: "Kolkata", x: 418, y: 352 },
  { name: "Kochi", x: 160, y: 618 },
  { name: "Ahmedabad", x: 80, y: 345 },
  { name: "Jaipur", x: 150, y: 245 },
  { name: "Lucknow", x: 268, y: 242 },
  { name: "Guwahati", x: 505, y: 262 },
  { name: "Pune", x: 118, y: 452 },
  { name: "Bhubaneswar", x: 372, y: 405 },
  { name: "Coimbatore", x: 182, y: 610 },
  { name: "Chandigarh", x: 180, y: 160 },
];

function arc(to: { x: number; y: number }) {
  const mx = (CHENNAI.x + to.x) / 2;
  const my = (CHENNAI.y + to.y) / 2;
  const dx = to.x - CHENNAI.x;
  const dy = to.y - CHENNAI.y;
  const len = Math.hypot(dx, dy);
  const lift = Math.min(90, len * 0.28);
  // bend the route to the left of travel so arcs fan out like flight paths
  return `M ${CHENNAI.x} ${CHENNAI.y} Q ${mx - (dy / len) * lift} ${my + (dx / len) * lift} ${to.x} ${to.y}`;
}

type MapData = { viewBox: string; locations: { id: string; name: string; path: string }[] };

export function IndiaMap() {
  const data = india as unknown as MapData;
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  return (
    <div
      ref={wrap}
      className="relative mx-auto w-full max-w-[34rem] [perspective:1100px]"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = wrap.current!.getBoundingClientRect();
        setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -8, y: ((e.clientX - r.left) / r.width - 0.5) * 10 });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <svg
        viewBox={data.viewBox}
        role="img"
        aria-label="Map of India with delivery routes from Chennai to cities across the country"
        className="block w-full transition-transform duration-500 ease-out [transform-style:preserve-3d] motion-reduce:transition-none"
        style={{ transform: `rotateX(${22 + tilt.x}deg) rotateY(${tilt.y}deg) rotateZ(-3deg)` }}
      >
        <defs>
          <filter id="map-shadow" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="14" stdDeviation="10" floodColor="#1b1222" floodOpacity="0.55" />
          </filter>
        </defs>
        <g filter="url(#map-shadow)">
          {data.locations.map((l) => (
            <path
              key={l.id}
              d={l.path}
              fill={l.id === "tn" ? "#c8b6e2" : "#4a3459"}
              stroke="#a69aaf"
              strokeWidth={0.8}
              strokeLinejoin="round"
            />
          ))}
        </g>
        <g fill="none" strokeLinecap="round">
          {CITIES.map((c, i) => (
            <path
              key={c.name}
              d={arc(c)}
              stroke={hover === c.name ? "#e5ac26" : "#e3d9f0"}
              strokeWidth={hover === c.name ? 2.4 : 1.4}
              pathLength={1}
              className="route"
              style={{ animationDelay: `${i * 0.35}s` }}
            />
          ))}
        </g>
        {CITIES.map((c) => (
          <g key={c.name} onPointerEnter={() => setHover(c.name)} onPointerLeave={() => setHover(null)} className="cursor-default">
            <circle cx={c.x} cy={c.y} r={10} fill="transparent" />
            <circle cx={c.x} cy={c.y} r={3.4} fill={hover === c.name ? "#e5ac26" : "#f0edf4"} />
            {hover === c.name && (
              <text x={c.x} y={c.y - 10} textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">
                {c.name}
              </text>
            )}
          </g>
        ))}
        <circle cx={CHENNAI.x} cy={CHENNAI.y} r={14} fill="#a62020" opacity={0.35} className="pulse" />
        <circle cx={CHENNAI.x} cy={CHENNAI.y} r={6} fill="#a62020" stroke="#fff5e5" strokeWidth={2} />
        <text x={CHENNAI.x + 12} y={CHENNAI.y + 22} fontSize="17" fontWeight="700" fill="#fff5e5">
          Chennai
        </text>
      </svg>
      <style>{`
        .route { stroke-dasharray: 0.18 1; stroke-dashoffset: 1.18; animation: route 5s cubic-bezier(.45,0,.2,1) infinite; }
        @keyframes route { to { stroke-dashoffset: 0; } }
        .pulse { transform-origin: ${CHENNAI.x}px ${CHENNAI.y}px; animation: pulse 2.4s ease-out infinite; }
        @keyframes pulse { 0% { transform: scale(.6); opacity: .6 } 100% { transform: scale(2.2); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .route { animation: none; stroke-dasharray: none; } .pulse { animation: none; } }
      `}</style>
    </div>
  );
}
