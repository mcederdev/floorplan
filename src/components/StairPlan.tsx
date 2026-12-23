import React from 'react';
import type { Staircase, WallSide } from '../types/architecture';
import { getStairwell } from '../utils/geometry';
import { getStairLayout } from '../utils/stairs';

interface StairPlanProps {
  stair: Staircase;
  /** Height between the floors */
  rise: number;
  scale: number;
  floor: 1 | 2;
  /** Outer walls round the opening upstairs */
  walls: WallSide[];
}

/** Lowest height of a step you can walk under */
const HEADROOM = 2.2;

/** Straight or spiral stairs seen from above. Upstairs only what the opening shows is drawn. */
export const StairPlan: React.FC<StairPlanProps> = ({ stair, rise, scale, floor, walls }) => {
  const { steps, rails, path, column } = getStairLayout(stair, rise);
  const list = (points: number[][]) => points.map(([x, y]) => `${x * scale},${y * scale}`).join(' ');
  const well = getStairwell(stair);
  const [x0, y0, x1, y1] = [well.x, well.y, well.x + well.width, well.y + well.depth].map((n) => n * scale);
  const end = path[path.length - 1];
  const before = path[path.length - 2];
  const angle = (Math.atan2(end[1] - before[1], end[0] - before[0]) * 180) / Math.PI;
  // The label stands at the end where the stairs are entered
  const label = floor === 1 ? path[stair.shape === 'spiral' ? 1 : path.length - 2] : end;
  const inwards = floor === 1 ? 0.45 : stair.shape === 'spiral' ? 0 : -0.62;
  const along = [Math.cos((angle * Math.PI) / 180) * inwards, Math.sin((angle * Math.PI) / 180) * inwards];
  const spiral = stair.shape === 'spiral';
  return (
    <g pointerEvents="none" data-obstacle>
      {floor === 2 && (
        <clipPath id={`trapphal-${stair.id}`}>
          <rect x={x0 - 3} y={y0 - 3} width={x1 - x0 + 6} height={y1 - y0 + 6} />
        </clipPath>
      )}
      <g clipPath={floor === 2 ? `url(#trapphal-${stair.id})` : undefined}>
        {steps.map((s, i) => {
          const above = floor === 1 && !s.solid && s.top > HEADROOM;
          return (
            <polygon
              key={i}
              points={list(s.points)}
              fill={s.solid ? ['#F7F1E7', '#F1E7D8', '#EADCC8'][i % 3] : above ? '#FFFFFF' : '#F5EFE6'}
              fillOpacity={above ? 0.6 : 1}
              stroke={above ? '#8C7E6C' : '#7C7163'}
              strokeWidth={0.9}
              strokeDasharray={above ? '4 3' : undefined}
            />
          );
        })}
        {rails.map((r, i) => (
          <polyline key={i} points={list(r)} fill="none" stroke="#274C77" strokeWidth={2} />
        ))}
        {column && <circle cx={column.x * scale} cy={column.y * scale} r={column.radius * scale + 1} fill="#274C77" />}
        <polyline points={list(path)} fill="none" stroke="#274C77" strokeWidth={1.5} />
        <path
          d="M-6 -5L0 0L-6 5"
          transform={`translate(${end[0] * scale} ${end[1] * scale}) rotate(${angle})`}
          fill="none"
          stroke="#274C77"
          strokeWidth={1.5}
        />
        <text
          x={(label[0] + (spiral ? 0 : along[0])) * scale}
          y={(label[1] + (spiral ? 0 : along[1])) * scale + 3}
          textAnchor="middle"
          fontSize={8.5}
          fontWeight={600}
          fill="#1E3B5C"
          stroke="#F5EFE6"
          strokeWidth={5}
          style={{ paintOrder: 'stroke' }}
          fontFamily="DM Sans, sans-serif"
        >
          {floor === 1 ? 'Upp' : 'Ner'}
        </text>
      </g>
      {floor === 2 &&
        walls.map((side) => (
          <line
            key={side}
            x1={side === 'east' ? x1 : x0}
            y1={side === 'south' ? y1 : y0}
            x2={side === 'west' ? x0 : x1}
            y2={side === 'north' ? y0 : y1}
            stroke="#1D2025"
            strokeWidth={9}
            strokeLinecap="square"
          />
        ))}
    </g>
  );
};
