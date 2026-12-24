import React from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  FLOOR_FINISH_LABELS,
  OPENING_TYPE_LABELS,
  ROOM_TYPE_LABELS,
  WALL_SIDE_LABELS,
  type FloorFinish,
  type Opening,
  type OpeningType,
  type Room,
  type RoomType,
  type WallSide,
} from '../types/architecture';
import { calcRoomArea, getDoorPocket, getOpeningHeights, makeId } from '../utils/geometry';

/** Openings between rooms, which can be swapped for each other */
const INNER_OPENINGS: OpeningType[] = ['door', 'pocket-door', 'arch'];

interface RoomInspectorProps {
  room: Room;
  onUpdate: (patch: Partial<Room>, commitHistory?: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function RoomInspector({
  room,
  onUpdate,
  onDelete,
  onClose,
}: RoomInspectorProps) {
  function handleAddOpening(side: WallSide, type: OpeningType) {
    const wallLen = side === 'north' || side === 'south' ? room.width : room.depth;
    const width =
      type === 'sliding-door'
        ? Math.min(2.4, wallLen - 0.5)
        : type === 'window'
        ? Math.min(1.4, wallLen - 0.5)
        : Math.min(0.9, wallLen - 0.4);
    const offset = Math.max(0.15, (wallLen - width) / 2);
    const next: Opening = {
      id: makeId('op'),
      side,
      type,
      offset: Number(offset.toFixed(2)),
      width: Number(Math.max(0.5, width).toFixed(2)),
    };
    onUpdate({ openings: [...room.openings, next] }, true);
  }

  function handleRemoveOpening(opId: string) {
    onUpdate({ openings: room.openings.filter((o) => o.id !== opId) }, true);
  }

  /** Keeps the opening inside its wall whatever is typed */
  function handleChangeOpening(op: Opening, patch: Partial<Opening>) {
    const next = { ...op, ...patch };
    const wallLen = next.side === 'north' || next.side === 'south' ? room.width : room.depth;
    const width = Math.min(wallLen - 0.3, Math.max(0.5, next.width || 0.5));
    const offset = Math.min(wallLen - width - 0.1, Math.max(0.15, next.offset || 0.15));
    const cm = (n: number) => Math.round(n * 100) / 100;
    if (next.sill !== undefined) next.sill = cm(Math.min(2, Math.max(0, next.sill || 0)));
    if (next.head !== undefined) next.head = cm(Math.min(2.6, Math.max((next.sill ?? 0.83) + 0.3, next.head || 0)));
    onUpdate(
      {
        openings: room.openings.map((o) =>
          o.id === op.id ? { ...next, width: cm(width), offset: cm(offset) } : o
        ),
      },
      true
    );
  }

  return (
    <div className="no-print border-t border-[#DADDE2] bg-white px-4 py-3">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#17191D]">Redigera rum</h3>
          <p className="text-xs text-[#555B66] font-mono-tabular">
            {calcRoomArea(room).toFixed(1).replace('.', ',')} m² · Plan {room.floor}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onDelete}
            title="Ta bort rum"
            className="p-1.5 text-[#9B2C2C] hover:bg-[#FEECEC] rounded-md cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Stäng"
            className="p-1.5 text-[#555B66] hover:bg-[#F4F5F7] rounded-md cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <label className="col-span-2 block">
          <span className="text-[#555B66] block mb-1">Rumsnamn</span>
          <input
            type="text"
            value={room.name}
            onChange={(e) => onUpdate({ name: e.target.value }, true)}
            className="w-full px-2.5 py-1.5 bg-[#F4F5F7] border border-[#DADDE2] rounded-md text-[#17191D] focus:outline-none focus:border-[#274C77]"
          />
        </label>

        <label className="block">
          <span className="text-[#555B66] block mb-1">Funktion</span>
          <select
            value={room.type}
            onChange={(e) => onUpdate({ type: e.target.value as RoomType }, true)}
            className="w-full px-2 py-1.5 bg-[#F4F5F7] border border-[#DADDE2] rounded-md text-[#17191D] focus:outline-none focus:border-[#274C77]"
          >
            {(Object.keys(ROOM_TYPE_LABELS) as RoomType[]).map((t) => (
              <option key={t} value={t}>
                {ROOM_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[#555B66] block mb-1">Golv</span>
          <select
            value={room.floorFinish}
            onChange={(e) =>
              onUpdate({ floorFinish: e.target.value as FloorFinish }, true)
            }
            className="w-full px-2 py-1.5 bg-[#F4F5F7] border border-[#DADDE2] rounded-md text-[#17191D] focus:outline-none focus:border-[#274C77]"
          >
            {(Object.keys(FLOOR_FINISH_LABELS) as FloorFinish[]).map((f) => (
              <option key={f} value={f}>
                {FLOOR_FINISH_LABELS[f]}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[#555B66] block mb-1">Bredd (m)</span>
          <input
            type="number"
            step={0.1}
            min={1.2}
            max={20}
            value={room.width}
            onChange={(e) =>
              onUpdate({ width: Math.max(1.2, Number(e.target.value) || 1.2) }, true)
            }
            className="w-full px-2.5 py-1.5 bg-[#F4F5F7] border border-[#DADDE2] rounded-md font-mono-tabular text-[#17191D] focus:outline-none focus:border-[#274C77]"
          />
        </label>

        <label className="block">
          <span className="text-[#555B66] block mb-1">Djup (m)</span>
          <input
            type="number"
            step={0.1}
            min={1.2}
            max={20}
            value={room.depth}
            onChange={(e) =>
              onUpdate({ depth: Math.max(1.2, Number(e.target.value) || 1.2) }, true)
            }
            className="w-full px-2.5 py-1.5 bg-[#F4F5F7] border border-[#DADDE2] rounded-md font-mono-tabular text-[#17191D] focus:outline-none focus:border-[#274C77]"
          />
        </label>

        <label className="col-span-2 block">
          <span className="text-[#555B66] block mb-1">Våningsplan</span>
          <div className="flex gap-1 p-0.5 bg-[#EBEDF0] rounded-md">
            {([1, 2] as const).map((fl) => (
              <button
                key={fl}
                onClick={() => onUpdate({ floor: fl }, true)}
                className={`flex-1 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  room.floor === fl
                    ? 'bg-white text-[#17191D] shadow-xs'
                    : 'text-[#555B66] hover:text-[#17191D]'
                }`}
              >
                Plan {fl}
              </button>
            ))}
          </div>
        </label>
      </div>

      {/* Openings section */}
      <div className="mt-3 pt-3 border-t border-[#EBEDF0]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-[#17191D]">Fönster & dörrar</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => handleAddOpening('south', 'window')}
              className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded text-[#17191D] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Fönster
            </button>
            <button
              onClick={() => handleAddOpening('east', 'door')}
              className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded text-[#17191D] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Dörr
            </button>
          </div>
        </div>

        {room.openings.length === 0 ? (
          <p className="text-[11px] text-[#7A818C]">Inga öppningar inlagda ännu.</p>
        ) : (
          <div className="space-y-1 max-h-52 overflow-auto">
            {room.openings.map((op) => {
              const wallLen = op.side === 'north' || op.side === 'south' ? room.width : room.depth;
              return (
                <div key={op.id} className="px-2 py-1.5 bg-[#F7F8FA] rounded text-[11px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#17191D]">{OPENING_TYPE_LABELS[op.type]}</span>
                    <button
                      onClick={() => handleRemoveOpening(op.id)}
                      className="p-1 -m-1 text-[#7A818C] hover:text-[#9B2C2C] cursor-pointer"
                      title="Ta bort"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label>
                      <span className="block text-[#555B66]">Vägg</span>
                      <select
                        value={op.side}
                        onChange={(e) => handleChangeOpening(op, { side: e.target.value as WallSide })}
                        className="w-full px-1 py-1 bg-white border border-[#DADDE2] rounded text-[#17191D]"
                      >
                        {(Object.keys(WALL_SIDE_LABELS) as WallSide[]).map((side) => (
                          <option key={side} value={side}>
                            {WALL_SIDE_LABELS[side]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label title={`Avstånd från väggens ${op.side === 'north' || op.side === 'south' ? 'västra' : 'norra'} ände`}>
                      <span className="block text-[#555B66]">Läge (m)</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0.15}
                        max={wallLen}
                        value={op.offset}
                        onChange={(e) => handleChangeOpening(op, { offset: Number(e.target.value) })}
                        className="w-full px-1.5 py-1 bg-white border border-[#DADDE2] rounded font-mono-tabular text-[#17191D]"
                      />
                    </label>
                    <label>
                      <span className="block text-[#555B66]">Bredd (m)</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0.5}
                        max={wallLen}
                        value={op.width}
                        onChange={(e) => handleChangeOpening(op, { width: Number(e.target.value) })}
                        className="w-full px-1.5 py-1 bg-white border border-[#DADDE2] rounded font-mono-tabular text-[#17191D]"
                      />
                    </label>
                    {INNER_OPENINGS.includes(op.type) && (
                      <label className={op.type === 'pocket-door' ? 'col-span-2' : 'col-span-3'}>
                        <span className="block text-[#555B66]">Typ</span>
                        <select
                          value={op.type}
                          onChange={(e) => handleChangeOpening(op, { type: e.target.value as OpeningType })}
                          className="w-full px-1 py-1 bg-white border border-[#DADDE2] rounded text-[#17191D]"
                        >
                          {INNER_OPENINGS.map((type) => (
                            <option key={type} value={type}>
                              {OPENING_TYPE_LABELS[type]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {op.type === 'pocket-door' && (
                      <label title="Väggen måste vara fri minst lika långt som dörren är bred">
                        <span className="block text-[#555B66]">Skjuts åt</span>
                        <select
                          value={getDoorPocket(room, op).dir < 0 ? 'start' : 'end'}
                          onChange={(e) => handleChangeOpening(op, { pocket: e.target.value as Opening['pocket'] })}
                          className="w-full px-1 py-1 bg-white border border-[#DADDE2] rounded text-[#17191D]"
                        >
                          <option value="start">{op.side === 'north' || op.side === 'south' ? 'Väster' : 'Norr'}</option>
                          <option value="end">{op.side === 'north' || op.side === 'south' ? 'Öster' : 'Söder'}</option>
                        </select>
                      </label>
                    )}
                    {op.type === 'window' &&
                      ([
                        ['sill', 'Underkant (m)'],
                        ['head', 'Överkant (m)'],
                      ] as const).map(([key, label]) => (
                        <label key={key} title="Höjd över golvet">
                          <span className="block text-[#555B66]">{label}</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={2.6}
                            value={getOpeningHeights(op)[key]}
                            onChange={(e) => handleChangeOpening(op, { [key]: Number(e.target.value) })}
                            className="w-full px-1.5 py-1 bg-white border border-[#DADDE2] rounded font-mono-tabular text-[#17191D]"
                          />
                        </label>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
