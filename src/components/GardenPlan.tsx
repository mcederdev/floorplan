import React from 'react';
import type { Garden, GardenArea } from '../types/architecture';
import { FURNISHINGS, getFurnishings } from '../utils/furnishings';
import { getBedPlants, type PlantKind } from '../utils/garden';
import { FurnishingSymbol } from './FurnishingSymbol';

const PLANTS: Record<PlantKind, [fill: string, line: string]> = {
  grass: ['#C9C68F', '#8F8C55'],
  lavender: ['#B9A8D8', '#7B66A6'],
  shrub: ['#9FBC8C', '#5E7B50'],
  flower: ['#E9AFC0', '#A86A80'],
};

const Bed: React.FC<{ bed: GardenArea; scale: number }> = ({ bed, scale }) => (
  <>
    <rect x={bed.x * scale} y={bed.y * scale} width={bed.width * scale} height={bed.depth * scale} rx={2} fill="#E3D9CB" stroke="#A08D77" strokeWidth={0.8} />
    {getBedPlants(bed).map((p, i) => {
      const [fill, line] = PLANTS[p.kind];
      const r = 0.25 * p.size * scale;
      return (
        <g key={i} transform={`translate(${p.x * scale} ${p.y * scale})`}>
          <circle r={r} fill={fill} stroke={line} strokeWidth={0.6} />
          <circle r={r * 0.3} fill={line} opacity={0.6} />
        </g>
      );
    })}
  </>
);

const Pool: React.FC<{ pool: GardenArea; scale: number }> = ({ pool, scale }) => {
  const x = pool.x * scale;
  const y = pool.y * scale;
  const w = pool.width * scale;
  const h = pool.depth * scale;
  const rim = 0.32 * scale;
  return (
    <>
      <rect x={x - rim} y={y - rim} width={w + rim * 2} height={h + rim * 2} fill="#EFEBE2" stroke="#A9A294" strokeWidth={0.9} />
      <rect x={x} y={y} width={w} height={h} fill="#A9DCE4" stroke="#4C9BA8" strokeWidth={1.2} />
      {[1, 2, 3, 4].map((i) => (
        <line key={i} x1={x + i * 0.34 * scale} y1={y} x2={x + i * 0.34 * scale} y2={y + h} stroke="#6FB4C0" strokeWidth={0.8} />
      ))}
      {[0.22, 0.5, 0.78].map((k, i) => {
        const wx = x + w * (0.3 + i * 0.2);
        return <path key={k} d={`M${wx} ${y + h * k}q9 -6 18 0t18 0`} fill="none" stroke="#FFFFFF" strokeWidth={1.2} opacity={0.8} />;
      })}
    </>
  );
};

interface GardenPlanProps {
  garden: Garden;
  scale: number;
  showFurniture: boolean;
  /** Trees and parasols are drawn last, above the house and the terrace */
  layer: 'ground' | 'trees';
}

/** The plot seen from above */
export const GardenPlan: React.FC<GardenPlanProps> = ({ garden, scale, showFurniture, layer }) => {
  const items = getFurnishings(garden).filter(
    (f) => (FURNISHINGS[f.kind].layer === 'ceiling') === (layer === 'trees')
  );
  const symbols = showFurniture &&
    items.map((f, i) => (
      <FurnishingSymbol key={i} item={f} scale={scale} />
    ));
  if (layer === 'trees') return <g pointerEvents="none">{symbols}</g>;
  const label = (a: GardenArea, dy = 0) => (
    <text
      key={`${a.id}-text`}
      x={(a.x + a.width / 2) * scale}
      y={(a.y + dy) * scale}
      textAnchor="middle"
      fontSize={11}
      fontWeight={600}
      fill="#3E4650"
      stroke="#FFFFFF"
      strokeWidth={3}
      strokeOpacity={0.75}
      paintOrder="stroke"
      fontFamily="Outfit, sans-serif"
    >
      {a.label}
      {a.kind === 'pool' && ` ${a.width.toFixed(1).replace('.', ',')} × ${a.depth.toFixed(1).replace('.', ',')} m`}
    </text>
  );
  const of = (kind: GardenArea['kind']) => garden.areas.filter((a) => a.kind === kind);
  return (
    <g pointerEvents="none">
      <rect x={garden.x * scale} y={garden.y * scale} width={garden.width * scale} height={garden.depth * scale} fill="#E9F0E1" stroke="#9DB08C" strokeWidth={1.2} />
      {of('gravel').map((a) => (
        <rect key={a.id} x={a.x * scale} y={a.y * scale} width={a.width * scale} height={a.depth * scale} rx={3} fill="#E5DFD3" stroke="#B4AA98" strokeWidth={0.9} />
      ))}
      {of('deck').map((a) => (
        <rect key={a.id} x={a.x * scale} y={a.y * scale} width={a.width * scale} height={a.depth * scale} fill="url(#deck-pattern)" stroke="#A6957D" strokeWidth={1.2} />
      ))}
      {of('pool').map((a) => (
        <Pool key={a.id} pool={a} scale={scale} />
      ))}
      {of('bed').map((a) => (
        <Bed key={a.id} bed={a} scale={scale} />
      ))}
      {symbols}
      {of('pool').map((a) => label(a, a.depth / 2 + 0.1))}
      {of('deck').map((a) => a.label && label(a, 0.8))}
      {of('gravel').map((a) => a.label && label(a, a.depth - 0.3))}
    </g>
  );
};
