import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  FACADE_META,
  FLOOR_FINISH_LABELS,
  ROOF_TYPE_LABELS,
  ROOM_TYPE_LABELS,
  type BuildStandard,
  type HouseProject,
} from '../types/architecture';
import {
  calcRoomArea,
  calcTotalArea,
  estimateBuildCostSEK,
  formatSEK,
} from '../utils/geometry';
import { getSolarTotals } from '../utils/solar';

interface AreaScheduleProps {
  project: HouseProject;
  onSelectRoomAndOpenPlan: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onAddRoom: () => void;
}

export function AreaSchedule({
  project,
  onSelectRoomAndOpenPlan,
  onDeleteRoom,
  onAddRoom,
}: AreaScheduleProps) {
  const [standard, setStandard] = useState<BuildStandard>('standard');
  const stats = useMemo(() => calcTotalArea(project), [project]);
  const solar = useMemo(() => getSolarTotals(project), [project]);
  const cost = useMemo(
    () => estimateBuildCostSEK(stats.boa, stats.terraceArea, standard),
    [stats.boa, stats.terraceArea, standard]
  );

  const sortedRooms = useMemo(
    () =>
      [...project.rooms].sort((a, b) =>
        a.floor !== b.floor ? a.floor - b.floor : b.width * b.depth - a.width * a.depth
      ),
    [project.rooms]
  );

  return (
    <div className="h-full overflow-auto p-4 sm:p-6 bg-[#F4F5F7]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#17191D]">
              Rumsbeskrivning & ytkalkyl
            </h2>
            <p className="text-sm text-[#555B66] mt-1">
              {project.name} · {project.style} · {FACADE_META[project.facadeMaterial].label} ·{' '}
              {ROOF_TYPE_LABELS[project.roofType]}
            </p>
          </div>
          <button
            onClick={onAddRoom}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#274C77] hover:bg-[#1E3B5C] rounded-md cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Lägg till rum
          </button>
        </div>

        {/* Clean 4-column summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DADDE2] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#EBEDF0]">
          <div className="p-4">
            <div className="text-xs text-[#555B66]">Boarea (BOA)</div>
            <div className="text-2xl font-display font-semibold tabular-nums text-[#17191D] mt-1">
              {stats.boa} m²
            </div>
            <div className="text-[11px] text-[#7A818C] mt-0.5 tabular-nums">
              {stats.floor2Area > 0
                ? `Plan 1: ${stats.floor1Area} m² · Plan 2: ${stats.floor2Area} m²`
                : `${project.rooms.length} rum/utrymmen`}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#555B66]">Byggarea (BYA)</div>
            <div className="text-2xl font-display font-semibold tabular-nums text-[#17191D] mt-1">
              {stats.bya} m²
            </div>
            <div className="text-[11px] text-[#7A818C] mt-0.5 tabular-nums">
              Inkl. ytterväggar · Altaner {stats.terraceArea} m²
              {stats.carportArea > 0 && ` · Carport ${stats.carportArea} m² tillkommer`}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#555B66]">Nockhöjd</div>
            <div className="text-2xl font-display font-semibold tabular-nums text-[#17191D] mt-1">
              {stats.ridgeHeight.toFixed(1).replace('.', ',')} m
            </div>
            <div className="text-[11px] text-[#7A818C] mt-0.5 tabular-nums">
              Takhöjd {project.ceilingHeight.toFixed(2).replace('.', ',')} m inne
              {solar.count > 0 && ` · ${solar.count} solpaneler, ${solar.kw.toFixed(1).replace('.', ',')} kW`}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#555B66]">Riktkostnad byggnation</div>
            <div className="text-xl font-display font-semibold tabular-nums text-[#17191D] mt-1.5">
              {formatSEK(cost.total)}
            </div>
            <div className="text-[11px] text-[#7A818C] mt-0.5 tabular-nums">
              ca {cost.perSqm.toLocaleString('sv-SE')} kr/m². {[
                'Tomt',
                ...(solar.count > 0 ? ['solpaneler'] : []),
                ...(project.garden ? ['pool', 'trädgård', 'carport'] : []),
              ].join(', ').replace(/, ([^,]*)$/, ' och $1')}{' '}
              ingår inte
            </div>
          </div>
        </div>

        {/* Standard tier selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DADDE2] rounded-lg px-4 py-3">
          <div className="text-xs text-[#555B66]">
            Välj utförandestandard för kostnadsuppskattningen (inkl. normal svensk entreprenad)
          </div>
          <div className="flex items-center p-0.5 bg-[#EBEDF0] rounded-md">
            {(
              [
                ['bas', 'Bas'],
                ['standard', 'Standard'],
                ['architect', 'Arkitektritat'],
              ] as [BuildStandard, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStandard(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer transition-colors ${
                  standard === key
                    ? 'bg-white text-[#17191D] shadow-xs'
                    : 'text-[#555B66] hover:text-[#17191D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Room Schedule Table */}
        <div className="bg-white border border-[#DADDE2] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DADDE2] bg-[#F8F9FA] text-xs font-medium text-[#555B66]">
                  <th className="py-2.5 px-4">Rum</th>
                  <th className="py-2.5 px-4">Funktion</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4 text-right">Mått (m)</th>
                  <th className="py-2.5 px-4 text-right">Yta</th>
                  <th className="py-2.5 px-4">Golv</th>
                  <th className="py-2.5 px-4 text-right">Öppningar</th>
                  <th className="py-2.5 px-4 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEDF0] text-sm">
                {sortedRooms.map((room) => (
                  <tr
                    key={room.id}
                    className="hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                    onClick={() => onSelectRoomAndOpenPlan(room.id)}
                  >
                    <td className="py-2.5 px-4 font-medium text-[#17191D]">
                      {room.name}
                    </td>
                    <td className="py-2.5 px-4 text-[#555B66] text-xs">
                      {ROOM_TYPE_LABELS[room.type]}
                    </td>
                    <td className="py-2.5 px-4 text-[#555B66] font-mono-tabular text-xs">
                      {room.floor}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#555B66] font-mono-tabular text-xs">
                      {room.width.toFixed(1).replace('.', ',')} ×{' '}
                      {room.depth.toFixed(1).replace('.', ',')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-medium text-[#17191D]">
                      {calcRoomArea(room).toFixed(1).replace('.', ',')} m²
                    </td>
                    <td className="py-2.5 px-4 text-[#555B66] text-xs">
                      {FLOOR_FINISH_LABELS[room.floorFinish]}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#555B66] font-mono-tabular text-xs">
                      {room.openings.length}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteRoom(room.id);
                        }}
                        title="Ta bort rum"
                        className="p-1 text-[#7A818C] hover:text-[#9B2C2C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-[#7A818C] leading-relaxed">
          Riktkostnaden är en översiktlig kalkyl baserad på svensk nyproduktionsnivå för nyckelfärdigt hus (exklusive tomt, anslutningsavgifter, markarbeten utöver normal grund samt bygglovsavgifter). Klicka på en rad för att redigera rummet direkt i planritningen.
        </p>
      </div>
    </div>
  );
}
