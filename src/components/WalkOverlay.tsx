import React, { useRef, useState } from 'react';
import { DoorClosed, DoorOpen, X } from 'lucide-react';
import type { WalkPlace } from '../utils/walk';

const REACH = 40;

/** Round thumb stick. Gives -1 to 1 to the right and forwards, and 0 when it is let go. */
function ThumbStick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);

  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - box.left - box.width / 2;
    const dy = e.clientY - box.top - box.height / 2;
    const k = Math.min(1, REACH / (Math.hypot(dx, dy) || 1));
    setKnob({ x: dx * k, y: dy * k });
    onChange((dx * k) / REACH, (-dy * k) / REACH);
  };
  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      role="application"
      aria-label="Styrspak för att gå"
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        follow(e);
      }}
      onPointerMove={(e) => pointer.current === e.pointerId && follow(e)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-[124px] w-[124px] touch-none select-none rounded-full border border-white/60 bg-[#17191D]/35 cursor-pointer"
      style={{ WebkitTouchCallout: 'none' }}
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white shadow-md"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

interface WalkOverlayProps {
  places: WalkPlace[];
  place?: WalkPlace;
  /** What the door ahead is called, and whether it is open */
  door?: { label: string; open: boolean };
  showHint: boolean;
  onGoTo: (place: WalkPlace) => void;
  onDoor: () => void;
  onStick: (x: number, y: number) => void;
  onLeave: () => void;
}

/** Controls on top of the 3D view while someone walks around in the house */
export function WalkOverlay({ places, place, door, showHint, onGoTo, onDoor, onStick, onLeave }: WalkOverlayProps) {
  const groups = [...new Set(places.map((p) => p.group))];
  const [touch] = useState(() => window.matchMedia('(any-pointer: coarse)').matches);
  return (
    <>
      <div className="pointer-events-none absolute inset-x-4 top-4 z-20 flex items-center justify-between gap-3">
        <select
          value={place?.id ?? ''}
          onChange={(e) => {
            const next = places.find((p) => p.id === e.target.value);
            if (next) onGoTo(next);
            e.target.blur();
          }}
          aria-label="Gå till ett rum"
          className="pointer-events-auto h-11 min-w-0 max-w-[260px] truncate rounded-lg border border-[#DADDE2] bg-white px-3 text-base font-medium text-[#17191D] shadow-sm cursor-pointer"
        >
          {!place && <option value="">Gå till ett rum</option>}
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {places
                .filter((p) => p.group === g)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <button
          onClick={onLeave}
          className="pointer-events-auto inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#17191D] px-3.5 text-sm font-medium text-white shadow-sm hover:bg-[#2B2F36] cursor-pointer"
        >
          <X className="h-4 w-4" />
          Avsluta
        </button>
      </div>

      <div className="pointer-events-none absolute inset-x-5 bottom-5 z-20 flex flex-col gap-3">
        {showHint && (
          <p className="self-center rounded-xl bg-[#17191D]/90 px-4 py-2.5 text-center text-sm text-white shadow-lg">
            {touch
              ? 'Gå med spaken. Dra i bilden för att titta runt. Tryck på en dörr för att öppna den.'
              : 'Gå med W A S D eller piltangenterna. Dra i bilden för att titta runt. Klicka på en dörr eller tryck E för att öppna den.'}
          </p>
        )}
        <div className="flex h-[124px] items-end justify-between gap-4">
          <div className="pointer-events-auto">
            {touch && <ThumbStick onChange={onStick} />}
          </div>
          {door && (
            <button
              onClick={onDoor}
              className="pointer-events-auto inline-flex h-12 items-center gap-2 rounded-xl bg-[#274C77] px-4 text-sm font-semibold text-white shadow-lg hover:bg-[#1E3B5C] cursor-pointer"
            >
              {door.open ? <DoorClosed className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}
              {door.open ? 'Stäng' : 'Öppna'} {door.label}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
