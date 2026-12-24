import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { HouseProject } from '../types/architecture';
import { calcTotalArea, getBounds, getFloorRooms } from '../utils/geometry';

interface HouseSwitcherProps {
  houses: HouseProject[];
  activeId: string;
  onSelect: (house: HouseProject) => void;
  /** Opens the dialog with templates, copies and files */
  onMore: () => void;
}

/** The ground floor as a small picture, to tell the houses apart */
function MiniPlan({ house }: { house: HouseProject }) {
  const rooms = getFloorRooms(house, 1);
  const { minX, minY, maxX, maxY } = getBounds(rooms);
  return (
    <svg
      viewBox={`${minX - 0.3} ${minY - 0.3} ${maxX - minX + 0.6} ${maxY - minY + 0.6}`}
      className="w-14 h-11 shrink-0"
      aria-hidden
    >
      {rooms.map((r) => (
        <rect key={r.id} x={r.x} y={r.y} width={r.width} height={r.depth} fill="#EEF2F7" stroke="#274C77" strokeWidth={0.22} />
      ))}
    </svg>
  );
}

/** Names the open house in the top bar and lists the others */
export function HouseSwitcher({ houses, activeId, onSelect, onMore }: HouseSwitcherProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const active = houses.find((h) => h.id === activeId);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative min-w-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Byt hus, ${active?.name ?? ''} är öppet`}
        className="flex items-center gap-1.5 max-w-full px-3 py-2 text-xs font-medium text-[#17191D] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded-md cursor-pointer"
      >
        <span className="truncate">{active?.name}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[#555B66] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="fixed left-3 right-3 top-[60px] sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-80 z-50 max-h-[70dvh] overflow-y-auto bg-white border border-[#DADDE2] rounded-lg shadow-xl">
          <div className="px-3.5 pt-3 pb-1.5 text-xs font-medium text-[#555B66]">Välj hus</div>
          {houses.map((h) => (
            <button
              key={h.id}
              onClick={() => {
                setOpen(false);
                if (h.id !== activeId) onSelect(h);
              }}
              aria-current={h.id === activeId}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left cursor-pointer ${
                h.id === activeId ? 'bg-[#F0F4F9]' : 'hover:bg-[#FAFBFD]'
              }`}
            >
              <MiniPlan house={h} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-[#17191D] truncate">{h.name}</span>
                <span className="block text-xs text-[#7A818C] tabular-nums">
                  {calcTotalArea(h).boa} m² · {h.rooms.some((r) => r.floor === 2) ? '2 plan' : '1 plan'}
                </span>
              </span>
              {h.id === activeId && <Check className="w-4 h-4 shrink-0 text-[#274C77]" />}
            </button>
          ))}
          <button
            onClick={() => {
              setOpen(false);
              onMore();
            }}
            className="w-full px-3.5 py-3 text-left text-xs font-medium text-[#274C77] border-t border-[#EBEDF0] hover:bg-[#FAFBFD] cursor-pointer"
          >
            Mallar, kopior och filer
          </button>
        </div>
      )}
    </div>
  );
}
