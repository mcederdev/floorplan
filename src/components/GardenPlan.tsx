import React from 'react';
import type { Garden, GardenArea, GardenFence } from '../types/architecture';
import { getCarportLayout } from '../utils/carport';
import { getCarportPanels } from '../utils/solar';
import { getFenceParts, isFenceAlongX } from '../utils/fence';
import { FURNISHINGS, getFurnishings } from '../utils/furnishings';
import { getBedPlants, getCarportParts, type PlantKind } from '../utils/garden';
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

const Carport: React.FC<{ carport: GardenArea; scale: number }> = ({ carport, scale }) => {
  const { storage, parking } = getCarportParts(carport);
  const { rooms, walls } = getCarportLayout(carport);
  const m = (n: number) => n * scale;
  const north = carport.facing === 'north';
  const east = carport.screen === 'east';
  const right = carport.x + carport.width;
  const front = north ? carport.y : carport.y + carport.depth;
  const post = 0.16;
  const openX = east ? carport.x : right - post;
  const slatX = east ? right - 0.05 : carport.x + 0.05;
  return (
    <>
      <rect x={m(parking.x)} y={m(parking.y)} width={m(parking.width)} height={m(parking.depth)} fill="#EFEFED" />
      {storage.depth > 0 && <rect x={m(storage.x)} y={m(storage.y)} width={m(storage.width)} height={m(storage.depth)} fill="#FFFFFF" />}
      {rooms.garage && <rect x={m(rooms.garage.x)} y={m(rooms.garage.y)} width={m(rooms.garage.width)} height={m(rooms.garage.depth)} fill="#F7F7F6" />}
      {walls.map((wall, i) => {
        const strip = (from: number, to: number) =>
          wall.across
            ? { x: m(from), y: m(wall.line - wall.thick / 2), width: m(to - from), height: m(wall.thick) }
            : { x: m(wall.line - wall.thick / 2), y: m(from), width: m(wall.thick), height: m(to - from) };
        return (
          <g key={i}>
            <rect {...strip(wall.from, wall.to)} fill="#2F343B" />
            {wall.openings.map((o) => (
              <rect key={o.from} {...strip(o.from, o.to)} fill={o.kind === 'window' ? '#CFE3EE' : '#FFFFFF'} stroke="#2F343B" strokeWidth={0.9} strokeDasharray={o.kind === 'port' ? '5 3' : undefined} />
            ))}
          </g>
        );
      })}
      {!rooms.garage && (
        <>
          <line x1={m(slatX)} y1={m(parking.y)} x2={m(slatX)} y2={m(parking.y + parking.depth)} stroke="#2F343B" strokeWidth={m(0.1)} strokeDasharray={`${m(0.08)} ${m(0.07)}`} />
          <rect x={m(east ? right - post : carport.x)} y={m(front + (north ? 0 : -post))} width={m(post)} height={m(post)} fill="#2F343B" />
        </>
      )}
      {[front + (north ? 0 : -post), parking.y + parking.depth / 2].map((y) => (
        <rect key={y} x={m(openX)} y={m(y)} width={m(post)} height={m(post)} fill="#2F343B" />
      ))}
      {carport.solar &&
        getCarportPanels(carport).panels.map((p) => (
          <rect key={`${p.x} ${p.y}`} x={m(p.x)} y={m(p.y)} width={m(p.width)} height={m(p.depth)} fill="none" stroke="#4F6A94" strokeOpacity={0.4} strokeWidth={0.7} strokeDasharray="4 3" />
        ))}
      <rect x={m(carport.x - 0.25)} y={m(carport.y - 0.25)} width={m(carport.width + 0.5)} height={m(carport.depth + 0.5)} fill="none" stroke="#6C7480" strokeWidth={0.9} strokeDasharray="7 4" />
    </>
  );
};

/** Fixed glass as a thin line, gates with the swing of the door */
const Fence: React.FC<{ fence: GardenFence; scale: number }> = ({ fence, scale }) => (
  <g transform={`translate(${fence.x * scale} ${fence.y * scale})${isFenceAlongX(fence) ? '' : ' rotate(90)'}`} fill="none" stroke="#2F7F8C">
    {getFenceParts(fence).map(({ gate, from, to }) => {
      const a = from * scale;
      const b = to * scale;
      const r = b - a;
      return gate ? (
        <g key={from}>
          <path d={`M${b} 0A${r} ${r} 0 0 1 ${a} ${r}`} strokeWidth={0.9} strokeDasharray="3 2" />
          <line x1={a} y1={0} x2={a} y2={r} strokeWidth={1.8} />
          <circle cx={a} r={2.2} fill="#2F7F8C" stroke="none" />
          <circle cx={b} r={2.2} fill="#2F7F8C" stroke="none" />
        </g>
      ) : (
        <line key={from} x1={a} x2={b} strokeWidth={2.4} />
      );
    })}
  </g>
);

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
      {of('paving').map((a) => (
        <rect key={a.id} x={a.x * scale} y={a.y * scale} width={a.width * scale} height={a.depth * scale} fill="#DEDDD9" stroke="#ABA9A3" strokeWidth={0.9} />
      ))}
      {of('carport').map((a) => (
        <Carport key={a.id} carport={a} scale={scale} />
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
      {garden.fences?.map((f) => (
        <Fence key={f.id} fence={f} scale={scale} />
      ))}
      {of('pool').map((a) => label(a, a.depth / 2 + 0.1))}
      {of('deck').map((a) => a.label && label(a, 0.8))}
      {of('paving').map((a) => a.label && label(a, a.depth / 2 + 0.1))}
      {of('carport').map((a) => {
        const { rooms } = getCarportLayout(a);
        const north = a.facing === 'north';
        const named: [typeof rooms.garage, string][] = [
          [rooms.workshop, a.storageLabel ?? 'Förråd'],
          [rooms.storeroom, 'Förråd'],
          [rooms.garage, 'Garage'],
        ];
        return (
          <React.Fragment key={a.id}>
            {a.label && label({ ...a, ...rooms.bay }, north ? 0.45 : rooms.bay.depth - 0.25)}
            {named.map(([room, name]) => {
              if (!room) return null;
              const size = Math.round(room.width * room.depth);
              const dy = name === 'Garage' ? (north ? 0.45 : room.depth - 0.15) : room.depth * (north ? 0.36 : 0.7);
              return label({ ...a, ...room, id: `${a.id}-${name}`, label: `${name} ${size} m²` }, dy);
            })}
          </React.Fragment>
        );
      })}
      {of('gravel').map((a) => a.label && label(a, a.depth - 0.3))}
    </g>
  );
};
