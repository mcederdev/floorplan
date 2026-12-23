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
import { calcRoomArea, makeId } from '../utils/geometry';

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
            step={0.25}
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
            step={0.25}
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
          <div className="space-y-1 max-h-28 overflow-auto">
            {room.openings.map((op) => (
              <div
                key={op.id}
                className="flex items-center justify-between px-2 py-1 bg-[#F7F8FA] rounded text-[11px]"
              >
                <span className="text-[#17191D]">
                  {OPENING_TYPE_LABELS[op.type]} · {WALL_SIDE_LABELS[op.side]} ({op.width.toFixed(1).replace('.', ',')} m)
                </span>
                <button
                  onClick={() => handleRemoveOpening(op.id)}
                  className="text-[#7A818C] hover:text-[#9B2C2C] cursor-pointer"
                  title="Ta bort"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
