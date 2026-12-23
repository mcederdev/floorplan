import React, { useMemo } from 'react';
import {
  FACADE_META,
  ROOF_TYPE_LABELS,
  type HouseProject,
  type WallSide,
} from '../types/architecture';
import {
  calcTotalArea,
  getBounds,
  getFloorRooms,
  hasSecondFloor,
  isExteriorSide,
} from '../utils/geometry';

interface ElevationViewProps {
  project: HouseProject;
}

const DIRECTIONS: { side: WallSide; title: string; subtitle: string }[] = [
  { side: 'south', title: 'Söderfasad', subtitle: 'Mot trädgård & sol' },
  { side: 'north', title: 'Norrfasad', subtitle: 'Entrésida' },
  { side: 'east', title: 'Österfasad', subtitle: 'Morgonsol' },
  { side: 'west', title: 'Västerfasad', subtitle: 'Kvällssol' },
];

export function ElevationView({ project }: ElevationViewProps) {
  const facade = FACADE_META[project.facadeMaterial];
  const stats = useMemo(() => calcTotalArea(project), [project]);
  const f1Rooms = useMemo(() => getFloorRooms(project, 1), [project]);
  const f2Rooms = useMemo(() => getFloorRooms(project, 2), [project]);
  const twoStory = hasSecondFloor(project);
  const f1Bounds = useMemo(() => getBounds(f1Rooms), [f1Rooms]);

  const wallH = twoStory
    ? project.ceilingHeight * 2 + 0.3
    : project.ceilingHeight;
  const plinthH = 0.38;
  const eaveY = plinthH + wallH;
  const ridgeH = stats.ridgeHeight;

  return (
    <div className="h-full overflow-auto p-6 bg-[#F4F5F7]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#17191D]">
              Fasadritningar
            </h2>
            <p className="text-sm text-[#555B66] mt-1">
              {project.name} · {facade.label} · {ROOF_TYPE_LABELS[project.roofType]} ({project.roofPitchDeg}°) · Nockhöjd {ridgeH.toFixed(2).replace('.', ',')} m
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#555B66] font-mono-tabular">
            <span>Sockel +0,00</span>
            <span>·</span>
            <span>Takfot +{eaveY.toFixed(2).replace('.', ',')}</span>
            <span>·</span>
            <span>Nock +{ridgeH.toFixed(2).replace('.', ',')}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {DIRECTIONS.map(({ side, title, subtitle }) => {
            const isFrontBack = side === 'south' || side === 'north';
            const span = isFrontBack ? f1Bounds.width : f1Bounds.depth;
            const scale = Math.min(34, 420 / Math.max(span + 2.4, 10));
            const svgW = (span + 3.4) * scale;
            const svgH = (ridgeH + 2.2) * scale;
            const groundY = svgH - 0.9 * scale;
            const baseX = 1.7 * scale;
            const houseW = span * scale;
            const overhang = project.roofType === 'flat' ? 0.15 * scale : 0.45 * scale;
            const roofPeakPx = (ridgeH - eaveY) * scale;

            // Gather openings facing this side across floors
            const drawOpenings = (rooms: HouseProject['rooms'], floorIdx: 1 | 2) => {
              const floorBaseY =
                groundY -
                (plinthH + (floorIdx === 2 ? project.ceilingHeight + 0.3 : 0)) * scale;

              return rooms.flatMap((room) => {
                if (!isExteriorSide(room, side, rooms)) return [];
                return room.openings
                  .filter((op) => op.side === side)
                  .map((op) => {
                    let posAlong = 0;
                    if (side === 'south') {
                      posAlong = room.x - f1Bounds.minX + op.offset;
                    } else if (side === 'north') {
                      posAlong = f1Bounds.maxX - (room.x + op.offset + op.width);
                    } else if (side === 'east') {
                      posAlong = room.y - f1Bounds.minY + op.offset;
                    } else {
                      posAlong = f1Bounds.maxY - (room.y + op.offset + op.width);
                    }
                    const ox = baseX + posAlong * scale;
                    const ow = op.width * scale;
                    const isDoor = op.type === 'door' || op.type === 'front-door';
                    const isSliding = op.type === 'sliding-door';
                    const oh = (isDoor || isSliding ? 2.1 : 1.35) * scale;
                    const oy =
                      isDoor || isSliding
                        ? floorBaseY - oh
                        : floorBaseY - 2.15 * scale;

                    return (
                      <g key={op.id}>
                        <rect
                          x={ox}
                          y={oy}
                          width={ow}
                          height={oh}
                          fill={isDoor ? '#4B5058' : '#C9DCEB'}
                          stroke={project.trimColor}
                          strokeWidth={1.6}
                        />
                        {!isDoor && (
                          <>
                            <line
                              x1={ox + ow / 2}
                              y1={oy}
                              x2={ox + ow / 2}
                              y2={oy + oh}
                              stroke={project.trimColor}
                              strokeWidth={1}
                            />
                            <line
                              x1={ox}
                              y1={oy + oh * 0.25}
                              x2={ox + ow * 0.35}
                              y2={oy}
                              stroke="#FFFFFF"
                              strokeOpacity={0.65}
                              strokeWidth={1}
                            />
                          </>
                        )}
                      </g>
                    );
                  });
              });
            };

            // Roof polygon
            let roofPoints = '';
            if (project.roofType === 'flat') {
              roofPoints = `${baseX - overhang},${groundY - eaveY * scale - 0.35 * scale} ${baseX + houseW + overhang},${groundY - eaveY * scale - 0.35 * scale} ${baseX + houseW + overhang},${groundY - eaveY * scale} ${baseX - overhang},${groundY - eaveY * scale}`;
            } else if (project.roofType === 'shed') {
              const highLeft = side === 'south' || side === 'east';
              const lY = groundY - (highLeft ? ridgeH : eaveY) * scale;
              const rY = groundY - (highLeft ? eaveY : ridgeH) * scale;
              roofPoints = `${baseX - overhang},${lY} ${baseX + houseW + overhang},${rY} ${baseX + houseW + overhang},${rY + 0.22 * scale} ${baseX - overhang},${lY + 0.22 * scale}`;
            } else if (project.roofType === 'hip') {
              const inset = Math.min(houseW * 0.22, roofPeakPx * 1.1);
              roofPoints = `${baseX - overhang},${groundY - eaveY * scale} ${baseX + inset},${groundY - ridgeH * scale} ${baseX + houseW - inset},${groundY - ridgeH * scale} ${baseX + houseW + overhang},${groundY - eaveY * scale}`;
            } else {
              // Gable
              if (isFrontBack) {
                roofPoints = `${baseX - overhang},${groundY - eaveY * scale} ${baseX - overhang},${groundY - ridgeH * scale} ${baseX + houseW + overhang},${groundY - ridgeH * scale} ${baseX + houseW + overhang},${groundY - eaveY * scale}`;
              } else {
                roofPoints = `${baseX - overhang},${groundY - eaveY * scale} ${baseX + houseW / 2},${groundY - ridgeH * scale} ${baseX + houseW + overhang},${groundY - eaveY * scale}`;
              }
            }

            return (
              <div
                key={side}
                className="bg-white border border-[#DADDE2] rounded-lg overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#EBEDF0] flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#17191D]">{title}</h3>
                    <p className="text-xs text-[#555B66]">{subtitle}</p>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#555B66]">
                    Bredd {span.toFixed(1).replace('.', ',')} m
                  </span>
                </div>

                <div className="p-4 bg-[#FBFCFD] flex items-center justify-center">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-auto max-h-[260px]"
                  >
                    <defs>
                      <pattern
                        id={`cladding-${side}`}
                        width={6}
                        height={10}
                        patternUnits="userSpaceOnUse"
                      >
                        <rect width="6" height="10" fill={facade.hex} />
                        {project.facadeMaterial !== 'plaster' && (
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="10"
                            stroke={facade.secondaryHex}
                            strokeWidth="1"
                          />
                        )}
                      </pattern>
                    </defs>

                    {/* Subtle sky gradient backdrop */}
                    <rect x={0} y={0} width={svgW} height={groundY} fill="#F4F6F9" />
                    {/* Ground hatch */}
                    <rect x={0} y={groundY} width={svgW} height={svgH - groundY} fill="#E7EAE6" />
                    <line x1={0} y1={groundY} x2={svgW} y2={groundY} stroke="#17191D" strokeWidth={1.6} />

                    {/* Foundation plinth */}
                    <rect
                      x={baseX}
                      y={groundY - plinthH * scale}
                      width={houseW}
                      height={plinthH * scale}
                      fill="#B4B8BE"
                      stroke="#4D525B"
                      strokeWidth={0.9}
                    />

                    {/* Main wall body */}
                    <rect
                      x={baseX}
                      y={groundY - eaveY * scale}
                      width={houseW}
                      height={wallH * scale}
                      fill={`url(#cladding-${side})`}
                      stroke={project.trimColor}
                      strokeWidth={1.1}
                    />

                    {/* Gable triangle wall fill on side elevations */}
                    {project.roofType === 'gable' && !isFrontBack && (
                      <polygon
                        points={`${baseX},${groundY - eaveY * scale} ${baseX + houseW / 2},${groundY - ridgeH * scale + 0.1 * scale} ${baseX + houseW},${groundY - eaveY * scale}`}
                        fill={`url(#cladding-${side})`}
                        stroke={project.trimColor}
                        strokeWidth={1}
                      />
                    )}

                    {/* Shed high wall fill */}
                    {project.roofType === 'shed' && (
                      <polygon
                        points={
                          side === 'south' || side === 'east'
                            ? `${baseX},${groundY - ridgeH * scale} ${baseX + houseW},${groundY - eaveY * scale} ${baseX},${groundY - eaveY * scale}`
                            : `${baseX},${groundY - eaveY * scale} ${baseX + houseW},${groundY - ridgeH * scale} ${baseX + houseW},${groundY - eaveY * scale}`
                        }
                        fill={`url(#cladding-${side})`}
                      />
                    )}

                    {/* Floor divider line if 2 stories */}
                    {twoStory && (
                      <line
                        x1={baseX}
                        y1={groundY - (plinthH + project.ceilingHeight + 0.15) * scale}
                        x2={baseX + houseW}
                        y2={groundY - (plinthH + project.ceilingHeight + 0.15) * scale}
                        stroke={project.trimColor}
                        strokeWidth={0.8}
                        strokeOpacity={0.35}
                      />
                    )}

                    {/* Windows & Doors */}
                    {drawOpenings(f1Rooms, 1)}
                    {twoStory && drawOpenings(f2Rooms, 2)}

                    {/* Roof */}
                    <polygon
                      points={roofPoints}
                      fill={project.roofColor}
                      stroke="#17191D"
                      strokeWidth={1.1}
                    />

                    {/* Datum height marker */}
                    <g fontFamily="JetBrains Mono, monospace" fontSize={8.5} fill="#555B66">
                      <line
                        x1={baseX + houseW + overhang + 6}
                        y1={groundY - ridgeH * scale}
                        x2={baseX + houseW + overhang + 16}
                        y2={groundY - ridgeH * scale}
                        stroke="#8A919C"
                        strokeWidth={0.8}
                      />
                      <text
                        x={baseX + houseW + overhang + 19}
                        y={groundY - ridgeH * scale + 3}
                      >
                        +{ridgeH.toFixed(1).replace('.', ',')}
                      </text>
                      <line
                        x1={baseX + houseW + overhang + 6}
                        y1={groundY - eaveY * scale}
                        x2={baseX + houseW + overhang + 16}
                        y2={groundY - eaveY * scale}
                        stroke="#8A919C"
                        strokeWidth={0.8}
                      />
                      <text
                        x={baseX + houseW + overhang + 19}
                        y={groundY - eaveY * scale + 3}
                      >
                        +{eaveY.toFixed(1).replace('.', ',')}
                      </text>
                    </g>
                  </svg>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
