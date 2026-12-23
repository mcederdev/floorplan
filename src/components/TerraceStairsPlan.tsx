import React from 'react';
import type { PlacedStairs } from '../utils/terraceStairs';

/** Outdoor stairs to a balcony seen from above, with an arrow pointing up the stairs */
export const TerraceStairsPlan: React.FC<{ stairs: PlacedStairs; scale: number; floor: 1 | 2 }> = ({ stairs: s, scale, floor }) => {
  const m = (n: number) => n * scale;
  const start = s.down > 0 ? s.flight.y : s.flight.y + s.flight.depth;
  const cx = m(s.x + s.width / 2);
  const foot = m(start + s.down * (s.flight.depth - 0.15));
  const head = m(start + s.down * 0.35);
  const line = { stroke: '#4B4238', strokeWidth: 0.9 };
  return (
    <g pointerEvents="none">
      <rect x={m(s.x)} y={m(s.y)} width={m(s.width)} height={m(s.depth)} fill="#EFE3D0" stroke="#2F343B" strokeWidth={1.6} />
      {Array.from({ length: s.risers }, (_, i) => {
        const y = m(start + s.down * s.going * i);
        return <line key={i} x1={m(s.x)} x2={m(s.x + s.width)} y1={y} y2={y} {...line} />;
      })}
      <path d={`M${cx} ${foot}V${head}m${-m(0.12)} ${s.down * m(0.2)}L${cx} ${head}l${m(0.12)} ${s.down * m(0.2)}`} fill="none" stroke="#274C77" strokeWidth={1.4} />
      <text
        x={cx}
        y={m(s.landing.y + s.landing.depth / 2) + 3.5}
        textAnchor="middle"
        fontSize={9.5}
        fontWeight={600}
        fill="#274C77"
        fontFamily="DM Sans, sans-serif"
      >
        {floor === 1 ? 'Upp' : 'Ner'}
      </text>
    </g>
  );
};
