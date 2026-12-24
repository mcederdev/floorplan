import React from 'react';
import { FURNISHINGS, getLadder, getSeats, type PlacedFurnishing } from '../utils/furnishings';

const STROKE = '#7A818C';
const FILL = 'rgba(255,255,255,0.86)';
const SOFT = 'rgba(130,140,155,0.18)';
const WOOD = '#EBDFCD';
const WOOD_LINE = '#8C7152';
const GREEN = '#A9C09A';
const GREEN_LINE = '#5E7B50';

const TURN = { south: 0, west: 90, north: 180, east: 270 } as const;

/** Letters used for appliances on Swedish floor plans */
const LETTERS: Partial<Record<PlacedFurnishing['kind'], string>> = {
  fridge: 'K',
  freezer: 'F',
  'oven-tower': 'U/M',
  dishwasher: 'DM',
  'wine-fridge': 'VIN',
  washer: 'TM',
  dryer: 'TT',
  'heat-pump': 'VP',
  wardrobe: 'G',
};

/** A piece of furniture seen from above. Its back is up and its front down until it is turned. */
export const FurnishingSymbol: React.FC<{ item: PlacedFurnishing; scale: number }> = ({ item, scale }) => {
  const w = item.width * scale;
  const d = item.depth * scale;
  const turn = TURN[item.facing];
  const l = -w / 2;
  const t = -d / 2;
  const line = { stroke: STROKE, strokeWidth: 0.8, fill: 'none' };
  const body = (fill = FILL, stroke = STROKE, rx = 1.5) => (
    <rect x={l} y={t} width={w} height={d} rx={rx} fill={fill} stroke={stroke} strokeWidth={0.95} />
  );
  const letter = LETTERS[item.kind];

  const draw = () => {
    switch (item.kind) {
      case 'rug':
        return (
          <rect x={l} y={t} width={w} height={d} rx={2} fill={item.color ?? '#D8CBB6'} fillOpacity={0.3} stroke="#B3A78F" strokeWidth={0.75} strokeDasharray="3 2" />
        );
      case 'round-rug':
        return (
          <ellipse rx={w / 2} ry={d / 2} fill={item.color ?? '#D8CBB6'} fillOpacity={0.3} stroke="#B3A78F" strokeWidth={0.75} strokeDasharray="3 2" />
        );
      case 'pendant':
        return (
          <ellipse rx={w / 2} ry={Math.min(w, 0.3 * scale) / 2} fill="none" stroke="#B98E45" strokeWidth={0.8} strokeDasharray="2 2" />
        );
      case 'picture':
      case 'mirror':
        return <rect x={l} y={-1.2} width={w} height={2.4} fill={item.kind === 'mirror' ? '#8FB4CC' : item.color ?? WOOD_LINE} />;
      case 'curtain':
        return (
          <>
            {[l, w / 2 - w * 0.14].map((x) => (
              <rect key={x} x={x} y={-1.5} width={w * 0.14} height={3} rx={1.5} fill={item.color ?? '#C9C4BA'} stroke={STROKE} strokeWidth={0.5} />
            ))}
          </>
        );
      case 'blind':
        return <line x1={l} y1={0} x2={w / 2} y2={0} stroke={STROKE} strokeWidth={0.7} strokeDasharray="2 2" />;
      case 'wall-cabinet':
        return <rect x={l} y={t} width={w} height={d} fill="none" stroke={STROKE} strokeWidth={0.7} strokeDasharray="4 2.5" />;
      case 'worktop':
        return body('#F4F2EE');
      case 'cabinet-end':
      case 'tall-panel':
        return body('#F4F2EE');
      case 'cabinet':
        return <line x1={l} y1={d / 2} x2={w / 2} y2={d / 2} {...line} strokeWidth={0.5} />;
      case 'sink':
        return (
          <>
            <rect x={l + w * 0.12} y={t + d * 0.2} width={w * 0.44} height={d * 0.58} rx={2} {...line} fill={SOFT} />
            <rect x={l + w * 0.61} y={t + d * 0.2} width={w * 0.27} height={d * 0.58} rx={2} {...line} />
            <circle cx={l + w * 0.34} cy={t + d * 0.1} r={1.4} fill={STROKE} />
          </>
        );
      case 'hob':
        return (
          <>
            <rect x={l + w * 0.06} y={t + d * 0.1} width={w * 0.88} height={d * 0.8} rx={2} fill="#4A5058" />
            {[-0.24, 0.24].flatMap((x) =>
              [-0.2, 0.2].map((y) => (
                <circle key={`${x}${y}`} cx={w * x} cy={d * y} r={d * (x === y ? 0.15 : 0.12)} fill="none" stroke="#E3E6EA" strokeWidth={0.8} />
              ))
            )}
          </>
        );
      case 'dining-table': {
        const { perSide, ends } = getSeats(item.width);
        const c = 0.42 * scale;
        const chair = { width: c, height: c, rx: 3, fill: FILL, stroke: STROKE, strokeWidth: 0.9 };
        return (
          <>
            {Array.from({ length: perSide }, (_, i) => {
              const x = l + (w * (i + 0.5)) / perSide - c / 2;
              return (
                <React.Fragment key={i}>
                  <rect x={x} y={t - c * 0.8} {...chair} />
                  <rect x={x} y={-t - c * 0.2} {...chair} />
                </React.Fragment>
              );
            })}
            {ends && (
              <>
                <rect x={l - c * 0.8} y={-c / 2} {...chair} />
                <rect x={-l - c * 0.2} y={-c / 2} {...chair} />
              </>
            )}
            {body('#FFFFFF', STROKE, 3)}
          </>
        );
      }
      case 'sofa-bed': {
        const back = 0.24 * scale;
        // Dashed: the bed when it is unfolded
        return (
          <>
            <rect x={l} y={-t} width={w} height={1.05 * scale} fill="none" stroke={STROKE} strokeWidth={0.8} strokeDasharray="4 3" />
            {body(FILL, STROKE, 4)}
            <rect x={l} y={t} width={w} height={back} rx={3} fill={SOFT} stroke={STROKE} strokeWidth={0.8} />
            <line x1={0} y1={t + back} x2={0} y2={-t} {...line} />
          </>
        );
      }
      case 'sofa':
      case 'outdoor-sofa': {
        const arm = 0.17 * scale;
        const back = 0.24 * scale;
        const seats = item.width > 2 ? 3 : 2;
        return (
          <>
            {body(FILL, STROKE, 4)}
            <rect x={l} y={t} width={w} height={back} rx={3} fill={SOFT} {...{ stroke: STROKE, strokeWidth: 0.8 }} />
            <rect x={l} y={t} width={arm} height={d} rx={3} fill={SOFT} stroke={STROKE} strokeWidth={0.8} />
            <rect x={-l - arm} y={t} width={arm} height={d} rx={3} fill={SOFT} stroke={STROKE} strokeWidth={0.8} />
            {Array.from({ length: seats - 1 }, (_, i) => {
              const x = l + arm + ((w - 2 * arm) * (i + 1)) / seats;
              return <line key={i} x1={x} y1={t + back} x2={x} y2={-t} {...line} />;
            })}
          </>
        );
      }
      case 'armchair':
      case 'outdoor-chair':
        return (
          <>
            {body(FILL, STROKE, 5)}
            <path
              d={`M${l + w * 0.18} ${-t} V${t + d * 0.28} H${-l - w * 0.18} V${-t}`}
              {...line}
            />
          </>
        );
      case 'barstool':
      case 'pouf':
      case 'side-table':
      case 'floor-lamp':
      case 'bucket':
        return (
          <>
            <circle r={w / 2} fill={item.kind === 'side-table' ? WOOD : FILL} stroke={STROKE} strokeWidth={0.9} />
            {item.kind !== 'side-table' && <circle r={w * 0.28} fill={item.kind === 'floor-lamp' ? '#F2D9A0' : SOFT} stroke={STROKE} strokeWidth={0.6} />}
          </>
        );
      case 'desk-chair':
        return (
          <>
            <circle r={w * 0.4} fill={SOFT} stroke={STROKE} strokeWidth={0.9} />
            <path d={`M${-w * 0.32} ${t + d * 0.2} Q0 ${t - d * 0.08} ${w * 0.32} ${t + d * 0.2}`} {...line} strokeWidth={2} />
          </>
        );
      case 'desk':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            <rect x={-w * 0.17} y={t + 3} width={w * 0.34} height={3} fill="#5B6370" />
            <rect x={-w * 0.13} y={t + d * 0.52} width={w * 0.26} height={d * 0.24} rx={1} {...line} />
          </>
        );
      case 'bed': {
        const pillows = item.width > 1.35 ? 2 : 1;
        const pw = w / pillows;
        return (
          <>
            {body(FILL, STROKE, 2.5)}
            <rect x={l} y={t} width={w} height={0.09 * scale} fill="#B79F80" stroke={WOOD_LINE} strokeWidth={0.6} />
            {Array.from({ length: pillows }, (_, i) => (
              <rect key={i} x={l + pw * i + 4} y={t + 0.15 * scale} width={pw - 8} height={0.38 * scale} rx={3} fill="#FFFFFF" stroke={STROKE} strokeWidth={0.8} />
            ))}
            <rect x={l + 1} y={t + 0.68 * scale} width={w - 2} height={d - 0.68 * scale - 1} rx={2} fill={item.color ?? '#A9ABA8'} fillOpacity={0.35} stroke={STROKE} strokeWidth={0.7} />
          </>
        );
      }
      case 'library':
      case 'bookcase':
      case 'open-wardrobe': {
        const n = Math.max(3, Math.round(item.width / 0.28));
        const ladder = item.kind === 'library' ? getLadder(item) : undefined;
        return (
          <>
            {body(item.kind !== 'open-wardrobe' ? WOOD : FILL, WOOD_LINE)}
            {Array.from({ length: n - 1 }, (_, i) => {
              const x = l + (w * (i + 1)) / n;
              return <line key={i} x1={x} y1={t + 2} x2={x} y2={-t - 2} stroke={WOOD_LINE} strokeWidth={0.6} />;
            })}
            {ladder && (
              <g stroke={WOOD_LINE} fill="none">
                <line x1={l + 2} y1={-t + 0.07 * scale} x2={-l - 2} y2={-t + 0.07 * scale} strokeWidth={0.8} />
                <rect
                  x={(ladder.x - ladder.width / 2) * scale}
                  y={-t + 0.07 * scale}
                  width={ladder.width * scale}
                  height={(ladder.reach - 0.07) * scale}
                  fill={WOOD}
                  fillOpacity={0.6}
                  strokeWidth={0.9}
                />
                {[0.25, 0.5, 0.75].map((k) => (
                  <line
                    key={k}
                    x1={(ladder.x - ladder.width / 2) * scale}
                    x2={(ladder.x + ladder.width / 2) * scale}
                    y1={-t + (0.07 + (ladder.reach - 0.07) * k) * scale}
                    y2={-t + (0.07 + (ladder.reach - 0.07) * k) * scale}
                    strokeWidth={0.6}
                  />
                ))}
              </g>
            )}
          </>
        );
      }
      case 'desk-screen':
        return <rect x={l} y={t} width={w} height={d} rx={1} fill="#6E7F78" />;
      case 'wardrobe':
      case 'dresser':
      case 'sideboard':
      case 'console':
        return (
          <>
            {body(item.kind === 'wardrobe' ? FILL : WOOD, item.kind === 'wardrobe' ? STROKE : WOOD_LINE)}
            <line x1={0} y1={-t - 3.5} x2={0} y2={-t} {...line} />
            {item.kind === 'wardrobe' && <line x1={l} y1={-t - 3} x2={-l} y2={-t - 3} {...line} strokeWidth={0.5} />}
          </>
        );
      case 'toilet':
        return (
          <>
            <rect x={l} y={t} width={w} height={d * 0.27} rx={2} fill={FILL} stroke={STROKE} strokeWidth={0.9} />
            <ellipse cx={0} cy={d * 0.13} rx={w * 0.45} ry={d * 0.36} fill={FILL} stroke={STROKE} strokeWidth={0.9} />
          </>
        );
      case 'vanity': {
        const sinks = item.width > 1.3 ? 2 : 1;
        return (
          <>
            {body()}
            {Array.from({ length: sinks }, (_, i) => (
              <ellipse key={i} cx={l + (w * (i + 0.5)) / sinks} cy={d * 0.06} rx={0.19 * scale} ry={0.14 * scale} {...line} fill={SOFT} />
            ))}
            <line x1={l + 3} y1={t + 1.5} x2={-l - 3} y2={t + 1.5} stroke="#8FB4CC" strokeWidth={2} />
          </>
        );
      }
      case 'shower':
        return (
          <>
            {body('rgba(191,224,240,0.35)', '#7FA9C2', 0)}
            <path d={`M${l} ${t} L${-l} ${-t} M${-l} ${t} L${l} ${-t}`} stroke="#9DB9C9" strokeWidth={0.7} />
            <circle r={3} fill="#FFFFFF" stroke="#7FA9C2" strokeWidth={0.8} />
          </>
        );
      case 'bathtub':
        return (
          <>
            {body(FILL, STROKE, 3)}
            <rect x={l + 0.07 * scale} y={t + 0.07 * scale} width={w - 0.14 * scale} height={d - 0.14 * scale} rx={0.2 * scale} fill="rgba(191,224,240,0.45)" stroke="#7FA9C2" strokeWidth={0.8} />
            <circle cx={0} cy={t + 0.14 * scale} r={1.8} fill="#FFFFFF" stroke="#7FA9C2" strokeWidth={0.7} />
          </>
        );
      case 'corner-bath': {
        // The same outline as in 3D, with the corner of the room to the back and left
        const outline = (by: number) => {
          const [x0, y0, x1, y1] = [l + by, t + by, -l - by, -t - by];
          const [cx, cy] = [x0 + (x1 - x0) * 0.52, y0 + (y1 - y0) * 0.52];
          return `M${x0} ${y0} H${x1} V${cy} C${x1} ${cy + 0.2 * d} ${cx + 0.2 * w} ${y1} ${cx} ${y1} H${x0} Z`;
        };
        return (
          <>
            <path d={outline(0)} fill={FILL} stroke={STROKE} strokeWidth={1} strokeLinejoin="round" />
            <path d={outline(0.12 * scale)} fill="rgba(191,224,240,0.45)" stroke="#7FA9C2" strokeWidth={0.8} strokeLinejoin="round" />
            <circle cx={l + 0.2 * scale} cy={t + 0.2 * scale} r={1.8} fill="#FFFFFF" stroke="#7FA9C2" strokeWidth={0.7} />
          </>
        );
      }
      case 'bath-shower':
        return (
          <>
            <line x1={0} y1={t} x2={0} y2={0} stroke="#7FA9C2" strokeWidth={1.2} />
            <rect x={-0.13 * scale} y={t} width={0.26 * scale} height={0.05 * scale} fill="#FFFFFF" stroke="#7FA9C2" strokeWidth={0.7} />
            <circle r={0.13 * scale} fill="#FFFFFF" stroke="#7FA9C2" strokeWidth={0.8} />
          </>
        );
      case 'shower-screen':
        return <line x1={l} y1={0} x2={-l} y2={0} stroke="#4F88A8" strokeWidth={2.2} />;
      case 'sauna-bench':
        return (
          <>
            <rect x={l} y={t} width={w} height={d * 0.52} fill="#E2CCB0" stroke="#9A7D56" strokeWidth={0.9} />
            <rect x={l} y={t + d * 0.54} width={w} height={d * 0.42} fill="#EBDBC4" stroke="#9A7D56" strokeWidth={0.8} />
            {[0.13, 0.26, 0.39, 0.67, 0.81].map((k) => (
              <line key={k} x1={l} y1={t + d * k} x2={-l} y2={t + d * k} stroke="#9A7D56" strokeWidth={0.45} />
            ))}
          </>
        );
      case 'sauna-heater':
        return (
          <>
            {body('#5E636B', '#36393F')}
            {[-0.22, 0.02, 0.24].map((x, i) => (
              <circle key={x} cx={w * x} cy={d * (i === 1 ? -0.14 : 0.12)} r={3} fill="#9AA0A8" />
            ))}
          </>
        );
      case 'plant':
      case 'tree':
        return (
          <>
            {Array.from({ length: 7 }, (_, i) => (
              <ellipse key={i} cx={0} cy={-w * 0.3} rx={w * 0.14} ry={w * 0.27} transform={`rotate(${(i * 360) / 7})`} fill={GREEN} stroke={GREEN_LINE} strokeWidth={0.6} />
            ))}
            <circle r={w * 0.13} fill={GREEN_LINE} />
          </>
        );
      case 'planter':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            {Array.from({ length: Math.max(2, Math.round(item.width / 0.28)) }, (_, i, n = Math.max(2, Math.round(item.width / 0.28))) => (
              <circle key={i} cx={l + (w * (i + 0.5)) / n} cy={0} r={d * 0.33} fill={GREEN} stroke={GREEN_LINE} strokeWidth={0.6} />
            ))}
          </>
        );
      case 'lounger':
        return (
          <>
            {body(FILL, STROKE, 3)}
            <rect x={l + 3} y={t + 3} width={w - 6} height={d * 0.32} rx={2} fill={SOFT} stroke={STROKE} strokeWidth={0.7} />
          </>
        );
      case 'grill':
        return (
          <>
            {body('#D9DCE0')}
            <rect x={-w * 0.26} y={t + 3} width={w * 0.52} height={d - 6} rx={3} fill="#4A5058" />
            {[-0.1, 0, 0.1].map((x) => (
              <line key={x} x1={w * x} y1={t + 6} x2={w * x} y2={-t - 6} stroke="#B9BEC5" strokeWidth={0.7} />
            ))}
          </>
        );
      case 'outdoor-kitchen': {
        const gx = -w * 0.2;
        return (
          <>
            {body('#E4DED3', '#7A746A')}
            <rect x={gx - 0.46 * scale} y={t + 3} width={0.92 * scale} height={d - 6} rx={2} fill="#4A5058" />
            {[-0.24, -0.08, 0.08, 0.24].map((x) => (
              <line key={x} x1={gx + x * scale} y1={t + 6} x2={gx + x * scale} y2={-t - 6} stroke="#B9BEC5" strokeWidth={0.7} />
            ))}
            <rect x={w * 0.13 - 0.22 * scale} y={t + d * 0.25} width={0.44 * scale} height={d * 0.5} rx={2} fill="#FFFFFF" stroke={STROKE} strokeWidth={0.8} />
            <circle cx={-l - 0.42 * scale} r={0.3 * scale} fill="#D9A989" stroke="#8C5E41" strokeWidth={0.9} />
          </>
        );
      }
      case 'parasol':
        return (
          <>
            <polygon
              points={Array.from({ length: 8 }, (_, i) => `${Math.sin((i * Math.PI) / 4) * (w / 2)},${Math.cos((i * Math.PI) / 4) * (w / 2)}`).join(' ')}
              fill="#D9CBB2"
              fillOpacity={0.45}
              stroke="#A08F70"
              strokeWidth={0.9}
            />
            {[0, 45, 90, 135].map((a) => (
              <line key={a} x1={0} y1={l} x2={0} y2={-l} transform={`rotate(${a})`} stroke="#A08F70" strokeWidth={0.5} />
            ))}
          </>
        );
      case 'outdoor-shower':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            <circle cy={-d * 0.05} r={w * 0.15} fill="#DCEAF0" stroke={STROKE} strokeWidth={0.8} />
          </>
        );
      case 'pool-ladder':
        return (
          <>
            {[-0.42, 0.42].map((x) => (
              <line key={x} x1={w * x} y1={t} x2={w * x} y2={-t} stroke="#59626D" strokeWidth={1.4} />
            ))}
            <line x1={w * -0.42} y1={d * 0.3} x2={w * 0.42} y2={d * 0.3} stroke="#59626D" strokeWidth={1} />
          </>
        );
      case 'fire-pit':
        return (
          <>
            <circle r={w / 2} fill="#6E5A4B" stroke="#4A3B30" strokeWidth={1} />
            <circle r={w * 0.28} fill="#E8A04C" />
          </>
        );
      case 'deck-step':
        return body(WOOD, WOOD_LINE);
      case 'stepping-stones': {
        const count = Math.max(2, Math.round(item.depth / 0.72));
        return (
          <>
            {Array.from({ length: count }, (_, i) => (
              <rect key={i} x={l + ((i % 2) - 0.5) * 0.06 * scale} y={t + (d * (i + 0.11)) / count} width={w} height={(d / count) * 0.78} rx={1.5} fill="#D5D4CF" stroke="#A3A29C" strokeWidth={0.6} />
            ))}
          </>
        );
      }
      case 'garden-light':
        return <circle r={2.4} fill="#F2C65F" stroke="#A9812C" strokeWidth={0.7} />;
      case 'boulder':
        return <ellipse rx={w / 2} ry={d * 0.42} fill="#C2C0B9" stroke="#8C8A83" strokeWidth={0.8} />;
      case 'workbench':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            <rect x={l + w * 0.1} y={d / 2} width={w * 0.09} height={3} fill={STROKE} />
          </>
        );
      case 'tool-wall':
        return <rect x={l} y={t} width={w} height={d} fill={WOOD_LINE} />;
      case 'table-saw':
        return (
          <>
            {body('#E3E6E8')}
            <line x1={0} y1={-d * 0.3} x2={0} y2={d * 0.3} stroke="#B23A2E" strokeWidth={1.4} />
            <line x1={w * 0.24} y1={t} x2={w * 0.24} y2={d / 2} {...line} />
          </>
        );
      case 'timber-rack':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            {[-0.25, 0, 0.25].map((k) => (
              <line key={k} x1={l} y1={d * k} x2={w / 2} y2={d * k} stroke={WOOD_LINE} strokeWidth={0.6} />
            ))}
          </>
        );
      case 'dust-extractor':
        return <circle r={w * 0.4} fill="#D5E0D6" stroke={STROKE} strokeWidth={0.9} />;
      case 'storage-shelf':
        return (
          <>
            {body()}
            <path d={`M${l} ${t}L${-l} ${-t}M${l} ${-t}L${-l} ${t}`} {...line} strokeWidth={0.5} />
          </>
        );
      case 'bicycle':
        return (
          <>
            <line x1={0} y1={t} x2={0} y2={-t} stroke={STROKE} strokeWidth={1.6} />
            <line x1={l} y1={d * 0.2} x2={-l} y2={d * 0.2} stroke={STROKE} strokeWidth={1.1} />
            <ellipse cy={-d * 0.13} rx={w * 0.15} ry={d * 0.08} fill={STROKE} />
          </>
        );
      case 'tire-rack': {
        const count = Math.floor((item.width - 0.1) / 0.3);
        return (
          <>
            {Array.from({ length: count }, (_, i) => (
              <rect key={i} x={l + (w * (i + 0.5)) / count - 0.1 * scale} y={t} width={0.2 * scale} height={d} rx={1.5} fill="#8C9298" stroke={STROKE} strokeWidth={0.7} />
            ))}
          </>
        );
      }
      case 'lawn-mower':
        return (
          <>
            <rect x={l} y={-d * 0.1} width={w} height={d * 0.55} rx={2} fill="#D5E0D6" stroke={STROKE} strokeWidth={0.9} />
            <path d={`M${l * 0.7} ${-d * 0.1}V${t}H${-l * 0.7}V${-d * 0.1}`} {...line} />
          </>
        );
      case 'garden-tools':
        return <rect x={l} y={t} width={w} height={d} fill={WOOD_LINE} />;
      case 'car':
        return (
          <>
            <rect x={l} y={t} width={w} height={d} rx={w * 0.26} fill="#F2F3F4" stroke={STROKE} strokeWidth={0.95} />
            <path d={`M${-w * 0.36} ${d * 0.24}Q0 ${d * 0.33} ${w * 0.36} ${d * 0.24}L${w * 0.3} ${d * 0.1}L${-w * 0.3} ${d * 0.1}Z`} fill={SOFT} stroke={STROKE} strokeWidth={0.7} />
            <path d={`M${-w * 0.33} ${-d * 0.36}H${w * 0.33}L${w * 0.28} ${-d * 0.25}H${-w * 0.28}Z`} fill={SOFT} stroke={STROKE} strokeWidth={0.7} />
            <rect x={-w * 0.3} y={-d * 0.23} width={w * 0.6} height={d * 0.31} rx={3} {...line} strokeWidth={0.6} />
          </>
        );
      case 'hedge':
        return (
          <>
            {body('#9DB68C', GREEN_LINE, 5)}
            <line x1={l + 4} y1={0} x2={-l - 4} y2={0} stroke={GREEN_LINE} strokeWidth={0.6} strokeDasharray="2 5" />
          </>
        );
      case 'birch':
      case 'pine':
      case 'fruit-tree':
      case 'cherry':
      case 'maple': {
        const [fill, edge] = {
          birch: ['#B4CC9B', '#6F8F55'],
          pine: ['#8FAE93', '#4C6B53'],
          'fruit-tree': ['#A5C28A', '#64854A'],
          cherry: ['#EFC4D0', '#B9788E'],
          maple: ['#D99A8D', '#94483B'],
        }[item.kind];
        const lobes = item.kind === 'pine' ? 14 : 10;
        const r = w / 2;
        const at = (i: number, k: number) => {
          const a = (i * Math.PI * 2) / lobes;
          return `${(Math.cos(a) * r * k).toFixed(1)} ${(Math.sin(a) * r * k).toFixed(1)}`;
        };
        return (
          <>
            <path
              d={`M${at(0, 0.88)}${Array.from({ length: lobes }, (_, i) => `Q${at(i + 0.5, 1.12)} ${at(i + 1, 0.88)}`).join('')}Z`}
              fill={fill}
              fillOpacity={0.6}
              stroke={edge}
              strokeWidth={0.9}
            />
            {Array.from({ length: lobes / 2 }, (_, i) => (
              <path key={i} d={`M0 0L${at(i * 2 + 0.4, 0.6)}`} stroke={edge} strokeWidth={0.6} opacity={0.6} />
            ))}
            <circle r={2.6} fill={edge} />
          </>
        );
      }
      case 'coat-rack':
        return (
          <>
            <line x1={l} y1={t + 1} x2={-l} y2={t + 1} stroke={WOOD_LINE} strokeWidth={2} />
            {[-0.3, 0, 0.3].map((x) => (
              <ellipse key={x} cx={w * x} cy={0} rx={w * 0.13} ry={d * 0.35} {...line} fill={SOFT} />
            ))}
          </>
        );
      case 'towel-rail':
        return <rect x={l} y={t} width={w} height={d * 0.6} rx={1} fill={SOFT} stroke={STROKE} strokeWidth={0.8} />;
      case 'washer':
      case 'dryer':
        return (
          <>
            {body()}
            <circle r={w * 0.34} {...line} />
          </>
        );
      case 'basket':
        return body(WOOD, WOOD_LINE, 4);
      case 'nightstand':
        return (
          <>
            {body(WOOD, WOOD_LINE)}
            <circle r={d * 0.24} fill="#F2D9A0" stroke={WOOD_LINE} strokeWidth={0.6} />
          </>
        );
      case 'coffee-table':
      case 'bench':
        return body(WOOD, WOOD_LINE, 3);
      default:
        return body();
    }
  };

  return (
    <g transform={`translate(${item.x * scale} ${item.y * scale})`}>
      <title>{FURNISHINGS[item.kind].label}</title>
      <g transform={`rotate(${turn})`}>{draw()}</g>
      {letter && (
        <text
          y={2.6}
          textAnchor="middle"
          fontSize={letter.length > 2 ? 6.5 : 8}
          fontWeight={600}
          fill="#424750"
          fontFamily="DM Sans, sans-serif"
        >
          {letter}
        </text>
      )}
    </g>
  );
};
