import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  Maximize2,
  Plus,
  Ruler,
  Sofa,
  Trees,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { HouseProject, Opening, Room, WallSide } from '../types/architecture';
import {
  calcRoomArea,
  getBounds,
  getFloorRooms,
  getBalconyRails,
  getDiningSet,
  getGlassPanels,
  getGlassPillars,
  getPocketDepth,
  getPocketSpan,
  getVoidWindows,
  getExteriorRuns,
  getFireplaceShape,
  getMediaLayout,
  getPorch,
  getRoomMediaWalls,
  getScreenSize,
  getShellRooms,
  getStoveChairs,
  getVoidGlazing,
  hasDiningArea,
  isTerraceSouth,
  getOpeningWorldSegment,
  getRoomFillColor,
  hasSecondFloor,
  isExteriorSide,
  isMediaWallFreestanding,
  MEDIA_WALL_THICK,
  PORCH_DEPTH,
  SIDE_NORMAL,
  getFirstFlight,
  FLOOR_SLAB_H,
  getRiserCount,
  getStairPlatforms,
  getStairwell,
  getStairwellWalls,
  snap,
} from '../utils/geometry';
import { getFurnishings } from '../utils/furnishings';
import { GardenPlan } from './GardenPlan';
import { TerraceStairsPlan } from './TerraceStairsPlan';
import { getJacuzzi, getTerraceStairs } from '../utils/terraceStairs';
import { FurnishingSymbol } from './FurnishingSymbol';

export interface FloorPlan2DHandle {
  getSvgMarkup: () => string | null;
}

interface FloorPlan2DProps {
  project: HouseProject;
  activeFloor: 1 | 2;
  onChangeFloor: (floor: 1 | 2) => void;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string | null) => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>, commitHistory?: boolean) => void;
  onAddRoom: () => void;
  onMirrorHorizontal: () => void;
  onMirrorVertical: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

type DragState = {
  mode: 'move' | 'resize';
  roomId: string;
  startX: number;
  startY: number;
  orig: Pick<Room, 'x' | 'y' | 'width' | 'depth'>;
  /** Set once the room has really changed, so a drag becomes one single undo step */
  changed: boolean;
} | null;

/** Zoom level and centre offset (in drawing units) relative to the fitted plan */
interface View {
  zoom: number;
  dx: number;
  dy: number;
}

const FIT_VIEW: View = { zoom: 1, dx: 0, dy: 0 };
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 6;
/** Pointer travel (px) below which a press counts as a tap */
const TAP_SLOP = 6;

interface LabelSpot {
  x: number;
  y: number;
  showSize: boolean;
}

const SCALE = 44; // px per meter in SVG logical space

function renderStandardFurniture(room: Room, sx: number, sy: number, sw: number, sd: number) {
  const stroke = '#7A818C';
  const fill = 'rgba(255,255,255,0.78)';
  const softFill = 'rgba(130, 140, 155, 0.14)';
  const elements: React.ReactNode[] = [];

  if (room.type === 'living') {
    const isMainLiving = room.width >= 4.8 && room.depth >= 5.5;
    const sofaW = Math.min(isMainLiving ? sw * 0.48 : sw * 0.62, 2.4 * SCALE);
    const sofaD = Math.min(sd * 0.22, 0.88 * SCALE);
    // Keep north sliding door & east staircase bay completely clear
    const ox = isMainLiving ? sx + 16 : sx + (sw - sofaW) / 2;
    const oy = isMainLiving ? sy + sd * 0.56 : sy + sd * 0.34;
    elements.push(
      <g key="living" opacity="0.88">
        {/* Rug */}
        <rect
          x={ox - 10}
          y={oy - 8}
          width={sofaW + 20}
          height={Math.min(sd * 0.36, 2.1 * SCALE)}
          fill={softFill}
          stroke="#B3B9C2"
          strokeWidth={0.8}
          strokeDasharray="3 2"
        />
        {/* Sofa */}
        <rect x={ox} y={oy + sofaD * 0.45} width={sofaW} height={sofaD} rx={3} fill={fill} stroke={stroke} strokeWidth={1.1} />
        <rect x={ox} y={oy + sofaD * 1.15} width={sofaW} height={sofaD * 0.3} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.9} />
        {/* Coffee table */}
        <rect
          x={ox + sofaW * 0.2}
          y={oy - 4}
          width={sofaW * 0.6}
          height={Math.min(sd * 0.12, 0.58 * SCALE)}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={1}
        />
      </g>
    );
  } else if (room.type === 'kitchen') {
    // South-wall kitchen cabinetry + central island so north sliding door stays 100% open!
    const counterD = 0.65 * SCALE;
    const cy = sy + sd - counterD - 4;
    elements.push(
      <g key="kitchen" opacity="0.9">
        <rect x={sx + 10} y={cy} width={sw - 20} height={counterD} fill={fill} stroke={stroke} strokeWidth={1} />
        {/* Stove rings */}
        <circle cx={sx + sw * 0.28} cy={cy + counterD * 0.48} r={4.5} fill="none" stroke={stroke} strokeWidth={0.9} />
        <circle cx={sx + sw * 0.28 + 13} cy={cy + counterD * 0.48} r={3.8} fill="none" stroke={stroke} strokeWidth={0.9} />
        {/* Sink */}
        <rect x={sx + sw * 0.62} y={cy + 6} width={22} height={15} rx={1.5} fill="none" stroke={stroke} strokeWidth={0.9} />
        {/* Kitchen island in middle-south zone */}
        {sd > 3.5 * SCALE && sw > 2.6 * SCALE && (
          <rect
            x={sx + sw * 0.2}
            y={cy - 1.0 * SCALE - 38}
            width={sw * 0.62}
            height={0.9 * SCALE}
            rx={2}
            fill={fill}
            stroke={stroke}
            strokeWidth={1}
          />
        )}
      </g>
    );
    if (hasDiningArea(room)) {
      const set = getDiningSet(room);
      const tw = set.length * SCALE;
      const td = set.depth * SCALE;
      const tx = sx + set.x * SCALE - tw / 2;
      const ty = sy + set.y * SCALE - td / 2;
      const chair = { width: 18, height: 18, rx: 3, fill, stroke, strokeWidth: 0.9 };
      elements.push(
        <g key="kitchen-dining" opacity="0.9">
          {Array.from({ length: set.perSide }, (_, k) => {
            const cx = tx + (tw * (k + 0.5)) / set.perSide - 9;
            return (
              <React.Fragment key={k}>
                <rect x={cx} y={ty - 15} {...chair} />
                <rect x={cx} y={ty + td - 3} {...chair} />
              </React.Fragment>
            );
          })}
          {set.ends && (
            <>
              <rect x={tx - 15} y={ty + td / 2 - 9} {...chair} />
              <rect x={tx + tw - 3} y={ty + td / 2 - 9} {...chair} />
            </>
          )}
          <rect x={tx} y={ty} width={tw} height={td} rx={3} fill="#FFFFFF" stroke={stroke} strokeWidth={1.1} />
        </g>
      );
    }
  } else if (room.type === 'dining') {
    const tw = Math.min(sw * 0.56, 2.0 * SCALE);
    const td = Math.min(sd * 0.36, 1.0 * SCALE);
    const tx = sx + (sw - tw) / 2;
    const ty = sy + (sd - td) / 2;
    elements.push(
      <g key="dining" opacity="0.88">
        <rect x={tx} y={ty} width={tw} height={td} rx={3} fill={fill} stroke={stroke} strokeWidth={1.1} />
        {[0.2, 0.5, 0.8].map((t) => (
          <React.Fragment key={t}>
            <rect x={tx + tw * t - 7} y={ty - 8} width={14} height={6} rx={1} fill={fill} stroke={stroke} strokeWidth={0.8} />
            <rect x={tx + tw * t - 7} y={ty + td + 2} width={14} height={6} rx={1} fill={fill} stroke={stroke} strokeWidth={0.8} />
          </React.Fragment>
        ))}
      </g>
    );
  } else if (room.type === 'master') {
    // Serene king bed against west wall (zero doors near headboard), reading chair NW
    const bw = Math.min(sw * 0.52, 2.0 * SCALE);
    const bd = Math.min(sd * 0.42, 1.85 * SCALE);
    const bx = sx + 8;
    const by = sy + sd - bd - 0.6 * SCALE;
    elements.push(
      <g key="master" opacity="0.9">
        {/* Soft area rug */}
        <rect
          x={bx - 2}
          y={by - 18}
          width={Math.min(sw - 34, bw + 34)}
          height={bd + 36}
          rx={2}
          fill={softFill}
          stroke="#B3B9C2"
          strokeWidth={0.75}
          strokeDasharray="3 2"
        />
        {/* Headboard + King bed */}
        <rect x={bx} y={by} width={bw} height={bd} rx={2.5} fill={fill} stroke={stroke} strokeWidth={1.1} />
        <rect x={bx} y={by - 1} width={6} height={bd + 2} rx={1} fill="#8C7E6C" stroke={stroke} strokeWidth={0.7} />
        <rect x={bx + 9} y={by + 7} width={15} height={bd * 0.37} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
        <rect x={bx + 9} y={by + bd - bd * 0.37 - 7} width={15} height={bd * 0.37} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
        <line x1={bx + bw * 0.34} y1={by} x2={bx + bw * 0.34} y2={by + bd} stroke={stroke} strokeWidth={0.8} />
        {/* Nightstands */}
        <rect x={bx + 2} y={by - 16} width={14} height={12} rx={1} fill={fill} stroke={stroke} strokeWidth={0.8} />
        <rect x={bx + 2} y={by + bd + 4} width={14} height={12} rx={1} fill={fill} stroke={stroke} strokeWidth={0.8} />
        {/* Cozy reading armchair in quiet NE corner clear of doors */}
        {sd > 4.2 * SCALE && (
          <g>
            <circle cx={sx + sw - 38} cy={sy + 38} r={13} fill={fill} stroke={stroke} strokeWidth={0.9} />
            <circle cx={sx + sw - 38} cy={sy + 38} r={8.5} fill={softFill} stroke={stroke} strokeWidth={0.6} />
          </g>
        )}
      </g>
    );
  } else if (room.type === 'bedroom') {
    const hasNorthDoor = room.openings.some((o) => o.side === 'north' && o.type === 'door');
    const hasNorthWin = room.openings.some((o) => o.side === 'north' && o.type === 'window');
    const hasEastWin = room.openings.some((o) => o.side === 'east' && o.type === 'window');
    // 120 × 200 cm bed placed strictly clear of all doors & windows
    if (hasNorthDoor && hasEastWin) {
      // Wide upper bedroom (e.g. Sovrum 4): horizontal 120cm bed in quiet west-south corner
      const bw = Math.min(sw * 0.34, 2.0 * SCALE);
      const bd = Math.min(sd * 0.52, 1.2 * SCALE);
      const bx = sx + 8;
      const by = sy + sd - bd - 8;
      elements.push(
        <g key="bedroom" opacity="0.9">
          <rect x={bx} y={by} width={bw} height={bd} rx={2} fill={fill} stroke={stroke} strokeWidth={1.0} />
          <rect x={bx + 5} y={by + 5} width={14} height={bd - 10} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
          <line x1={bx + bw * 0.3} y1={by} x2={bx + bw * 0.3} y2={by + bd} stroke={stroke} strokeWidth={0.7} />
        </g>
      );
    } else if (!hasNorthDoor && !hasNorthWin) {
      // Lower bedroom (Sovrum 3): 120 × 200 cm bed tucked cleanly against solid north-west wall
      const bw = Math.min(sw * 0.62, 2.0 * SCALE);
      const bd = Math.min(sd * 0.45, 1.2 * SCALE);
      const bx = sx + 8;
      const by = sy + 8;
      elements.push(
        <g key="bedroom" opacity="0.9">
          <rect x={bx} y={by} width={bw} height={bd} rx={2} fill={fill} stroke={stroke} strokeWidth={1.0} />
          <rect x={bx + 5} y={by + 5} width={14} height={bd - 10} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
          <line x1={bx + bw * 0.3} y1={by} x2={bx + bw * 0.3} y2={by + bd} stroke={stroke} strokeWidth={0.7} />
        </g>
      );
    } else if (!hasNorthDoor && hasNorthWin) {
      // North bedroom (Sovrum 2): 120 × 200 cm bed tucked cleanly in south-west corner
      const bw = Math.min(sw * 0.52, 2.0 * SCALE);
      const bd = Math.min(sd * 0.4, 1.2 * SCALE);
      const bx = sx + 8;
      const by = sy + sd - bd - 8;
      elements.push(
        <g key="bedroom" opacity="0.9">
          <rect x={bx} y={by} width={bw} height={bd} rx={2} fill={fill} stroke={stroke} strokeWidth={1.0} />
          <rect x={bx + 5} y={by + 5} width={14} height={bd - 10} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
          <line x1={bx + bw * 0.3} y1={by} x2={bx + bw * 0.3} y2={by + bd} stroke={stroke} strokeWidth={0.7} />
        </g>
      );
    } else {
      const bw = Math.min(sw * 0.4, 1.2 * SCALE);
      const bd = Math.min(sd * 0.58, 1.95 * SCALE);
      const bx = sx + sw - bw - 10;
      const by = sy + sd - bd - 8;
      elements.push(
        <g key="bedroom" opacity="0.88">
          <rect x={bx} y={by} width={bw} height={bd} rx={2} fill={fill} stroke={stroke} strokeWidth={1.0} />
          <rect x={bx + 4} y={by + bd - 16} width={bw - 8} height={12} rx={2} fill={softFill} stroke={stroke} strokeWidth={0.8} />
          <line x1={bx} y1={by + bd * 0.68} x2={bx + bw} y2={by + bd * 0.68} stroke={stroke} strokeWidth={0.7} />
        </g>
      );
    }
  } else if (room.type === 'bathroom') {
    const hasNorthSlide = room.openings.some((o) => o.side === 'north' && o.type === 'sliding-door');
    const showerS = Math.min(sw * 0.24, sd * 0.42, 0.92 * SCALE);
    if (hasNorthSlide) {
      // Spa master bath: walk-in glass shower NE, double vanity SW, WC SE — clear path WIC -> veranda & sauna!
      elements.push(
        <g key="bathroom" opacity="0.9">
          {/* Walk-in shower NE */}
          <rect x={sx + sw - showerS - 6} y={sy + 6} width={showerS} height={showerS} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + sw - showerS - 6} y1={sy + 6} x2={sx + sw - 6} y2={sy + 6 + showerS} stroke="#A4AEB8" strokeWidth={0.7} />
          <line x1={sx + sw - 6} y1={sy + 6} x2={sx + sw - showerS - 6} y2={sy + 6 + showerS} stroke="#A4AEB8" strokeWidth={0.7} />
          {/* Double vanity SW */}
          <rect x={sx + 10} y={sy + sd - 25} width={Math.min(1.55 * SCALE, sw * 0.38)} height={20} rx={2} fill={fill} stroke={stroke} strokeWidth={0.9} />
          <circle cx={sx + 26} cy={sy + sd - 15} r={5.5} fill="none" stroke={stroke} strokeWidth={0.8} />
          <circle cx={sx + 56} cy={sy + sd - 15} r={5.5} fill="none" stroke={stroke} strokeWidth={0.8} />
          {/* WC south-east clear of east Spa-hall doorway */}
          <ellipse cx={sx + sw * 0.68} cy={sy + sd - 22} rx={7.5} ry={10} fill={fill} stroke={stroke} strokeWidth={0.9} />
        </g>
      );
    } else {
      elements.push(
        <g key="bathroom" opacity="0.88">
          <rect x={sx + 8} y={sy + sd - showerS - 8} width={showerS} height={showerS} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + 8} y1={sy + sd - showerS - 8} x2={sx + 8 + showerS} y2={sy + sd - 8} stroke="#A4AEB8" strokeWidth={0.7} />
          <rect x={sx + sw * 0.44} y={sy + sd - 24} width={34} height={16} rx={2} fill={fill} stroke={stroke} strokeWidth={0.9} />
          <ellipse cx={sx + sw - 26} cy={sy + sd - 20} rx={8} ry={10} fill={fill} stroke={stroke} strokeWidth={0.9} />
        </g>
      );
    }
  } else if (room.type === 'wc') {
    const hasNorthDoor = room.openings.some((o) => o.side === 'north' && o.type === 'door');
    elements.push(
      <g key="wc" opacity="0.88">
        <ellipse
          cx={hasNorthDoor ? sx + sw * 0.3 : sx + sw * 0.28}
          cy={sy + sd - 22}
          rx={7}
          ry={9.5}
          fill={fill}
          stroke={stroke}
          strokeWidth={0.9}
        />
        <rect
          x={sx + sw - 28}
          y={sy + sd - 24}
          width={20}
          height={13}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={0.9}
        />
      </g>
    );
  } else if (room.type === 'sauna') {
    // Benches along south wall so north glass window stays wide open
    const b1 = Math.min(sd * 0.26, 24);
    const b2 = Math.min(sd * 0.2, 18);
    elements.push(
      <g key="sauna" opacity="0.9">
        <rect x={sx + 6} y={sy + sd - b1 - 6} width={sw - 12} height={b1} fill="#E2CCB0" stroke="#9A7D56" strokeWidth={0.9} />
        <rect x={sx + 6} y={sy + sd - b1 - b2 - 8} width={sw - 12} height={b2} fill="#EBDBC4" stroke="#9A7D56" strokeWidth={0.8} />
        <circle cx={sx + sw - 18} cy={sy + 20} r={8.5} fill="#5E636B" stroke="#36393F" strokeWidth={1} />
      </g>
    );
  } else if (room.type === 'laundry') {
    // Washer, dryer, folding sink + teknikskåp along north wall clear of west/south windows & east door
    elements.push(
      <g key="laundry" opacity="0.9">
        <rect x={sx + 10} y={sy + 8} width={26} height={26} rx={2} fill={fill} stroke={stroke} strokeWidth={0.9} />
        <circle cx={sx + 23} cy={sy + 21} r={7.5} fill="none" stroke={stroke} strokeWidth={0.8} />
        <rect x={sx + 40} y={sy + 8} width={26} height={26} rx={2} fill={fill} stroke={stroke} strokeWidth={0.9} />
        <rect x={sx + 70} y={sy + 8} width={34} height={24} rx={1.5} fill={softFill} stroke={stroke} strokeWidth={0.8} />
        {/* Värmepump / teknikmodul */}
        <rect x={sx + 108} y={sy + 8} width={28} height={26} rx={2} fill="#DFE4EA" stroke={stroke} strokeWidth={0.9} />
        <line x1={sx + 114} y1={sy + 14} x2={sx + 130} y2={sy + 14} stroke={stroke} strokeWidth={0.8} />
        <line x1={sx + 114} y1={sy + 20} x2={sx + 130} y2={sy + 20} stroke={stroke} strokeWidth={0.8} />
      </g>
    );
  } else if (room.type === 'office') {
    if (room.width >= 4.5) {
      // Wide Kontor / Bibliotek: scales cleanly for both 5.0m and 6.6m widths
      const shelfD = 0.36 * SCALE;
      const nStartX = Math.min(room.width - 1.2, 2.5);
      const nLenPx = Math.max(1.1 * SCALE, (room.width - nStartX - 0.15) * SCALE);
      const loungeW = Math.min(1.7, room.width * 0.32) * SCALE;
      const loungeCx = sx + 0.46 * SCALE + loungeW / 2;
      const armOff = Math.min(0.48, (loungeW / SCALE) * 0.29) * SCALE;
      const deskW = Math.min(1.48, (room.width - 2.46) / 2) * SCALE;
      const deskD = 0.6 * SCALE;
      const dGap = 0.1 * SCALE;
      const d2x = sx + room.width * SCALE - 0.12 * SCALE - deskW;
      const d1x = d2x - deskW - dGap;
      const deskY = sy + sd - deskD - 4;
      elements.push(
        <g key="office" opacity="0.92">
          {/* West floor-to-ceiling library bookshelf */}
          <rect x={sx + 4} y={sy + 6} width={shelfD} height={sd - 12} fill="#E6D8C5" stroke="#8C7152" strokeWidth={0.9} />
          {Array.from({ length: 7 }).map((_, idx) => (
            <line
              key={`wb-${idx}`}
              x1={sx + 6}
              y1={sy + 14 + idx * ((sd - 28) / 6)}
              x2={sx + 2 + shelfD}
              y2={sy + 14 + idx * ((sd - 28) / 6)}
              stroke="#9A7E5E"
              strokeWidth={0.75}
            />
          ))}

          {/* North library wall bookshelf (clear of north door) */}
          <rect x={sx + nStartX * SCALE} y={sy + 4} width={nLenPx} height={shelfD} fill="#E6D8C5" stroke="#8C7152" strokeWidth={0.9} />
          {Array.from({ length: 7 }).map((_, idx) => {
            const bx = sx + nStartX * SCALE + 4 + idx * ((nLenPx - 8) / 6);
            return (
              <line key={`nb-${idx}`} x1={bx} y1={sy + 6} x2={bx} y2={sy + 2 + shelfD} stroke="#9A7E5E" strokeWidth={0.75} />
            );
          })}

          {/* Cozy SW reading lounge rug + 2 armchairs + round side table */}
          <rect
            x={loungeCx - loungeW / 2}
            y={sy + sd - 1.08 * SCALE}
            width={loungeW}
            height={0.96 * SCALE}
            rx={2}
            fill={softFill}
            stroke="#B3B9C2"
            strokeWidth={0.75}
            strokeDasharray="3 2"
          />
          {/* Left armchair */}
          <circle cx={loungeCx - armOff} cy={sy + sd - 0.58 * SCALE} r={11.5} fill={fill} stroke={stroke} strokeWidth={0.95} />
          <circle cx={loungeCx - armOff} cy={sy + sd - 0.58 * SCALE} r={7.2} fill={softFill} stroke={stroke} strokeWidth={0.6} />
          {/* Round side table */}
          <circle cx={loungeCx} cy={sy + sd - 0.45 * SCALE} r={7} fill="#EFE7DA" stroke="#8C7152" strokeWidth={0.9} />
          {/* Right armchair */}
          <circle cx={loungeCx + armOff} cy={sy + sd - 0.58 * SCALE} r={11.5} fill={fill} stroke={stroke} strokeWidth={0.95} />
          <circle cx={loungeCx + armOff} cy={sy + sd - 0.58 * SCALE} r={7.2} fill={softFill} stroke={stroke} strokeWidth={0.6} />

          {/* Dual workstations along sunny south window wall */}
          {[d1x, d2x].map((dx, i) => (
            <g key={`desk-${i}`}>
              <rect x={dx} y={deskY} width={deskW} height={deskD} rx={2} fill={fill} stroke={stroke} strokeWidth={1.0} />
              {/* Monitor */}
              <rect x={dx + deskW / 2 - 11} y={deskY + deskD - 9} width={22} height={4} rx={1} fill="#5B6370" />
              {/* Keyboard */}
              <rect x={dx + deskW / 2 - 9} y={deskY + 7} width={18} height={6} rx={1} fill={softFill} stroke={stroke} strokeWidth={0.65} />
              {/* Ergonomic desk chair */}
              <circle cx={dx + deskW / 2} cy={deskY - 12} r={8} fill={softFill} stroke={stroke} strokeWidth={0.9} />
            </g>
          ))}
        </g>
      );
    } else {
      elements.push(
        <g key="office" opacity="0.88">
          <rect x={sx + 10} y={sy + 10} width={Math.min(sw - 20, 1.6 * SCALE)} height={0.65 * SCALE} rx={2} fill={fill} stroke={stroke} strokeWidth={1} />
          <circle cx={sx + Math.min(sw - 20, 1.6 * SCALE) / 2 + 10} cy={sy + 10 + 0.65 * SCALE + 12} r={8} fill={softFill} stroke={stroke} strokeWidth={0.9} />
        </g>
      );
    }
  } else if (room.type === 'storage' && room.name.toLowerCase().includes('walk-in')) {
    const bankD = Math.min(0.56 * SCALE, sw * 0.25);
    const isVertical = room.depth > room.width;
    if (isVertical) {
      elements.push(
        <g key="wic" opacity="0.9">
          {/* West wall split cleanly around west daylight window */}
          <rect x={sx + 5} y={sy + 6} width={bankD} height={sd * 0.34} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + 5 + bankD / 2} y1={sy + 12} x2={sx + 5 + bankD / 2} y2={sy + sd * 0.34} stroke={stroke} strokeWidth={0.7} strokeDasharray="4 3" />
          <rect x={sx + 5} y={sy + sd * 0.65} width={bankD} height={sd * 0.31} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + 5 + bankD / 2} y1={sy + sd * 0.68} x2={sx + 5 + bankD / 2} y2={sy + sd * 0.93} stroke={stroke} strokeWidth={0.7} strokeDasharray="4 3" />
          {/* Continuous east wall wardrobe stopping cleanly south of Master corner door */}
          <rect x={sx + sw - bankD - 5} y={sy + sd * 0.31} width={bankD} height={sd * 0.65} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + sw - bankD / 2 - 5} y1={sy + sd * 0.35} x2={sx + sw - bankD / 2 - 5} y2={sy + sd * 0.93} stroke={stroke} strokeWidth={0.7} strokeDasharray="4 3" />
          {/* Dressing pouf under south daylight window */}
          <circle cx={sx + sw * 0.5} cy={sy + sd - 34} r={10} fill={fill} stroke={stroke} strokeWidth={0.85} />
        </g>
      );
    } else {
      const bankW = Math.min(sw * 0.35, 2.1 * SCALE);
      elements.push(
        <g key="wic" opacity="0.9">
          <rect x={sx + 5} y={sy + 6} width={bankW} height={sd - 12} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + 10} y1={sy + 16} x2={sx + bankW} y2={sy + 16} stroke={stroke} strokeWidth={0.7} strokeDasharray="3 2" />
          <line x1={sx + 10} y1={sy + sd - 16} x2={sx + bankW} y2={sy + sd - 16} stroke={stroke} strokeWidth={0.7} strokeDasharray="3 2" />
          <rect x={sx + sw - bankW - 5} y={sy + 6} width={bankW} height={sd - 12} fill={softFill} stroke={stroke} strokeWidth={0.9} />
          <line x1={sx + sw - bankW} y1={sy + 16} x2={sx + sw - 10} y2={sy + 16} stroke={stroke} strokeWidth={0.7} strokeDasharray="3 2" />
          <line x1={sx + sw - bankW} y1={sy + sd - 16} x2={sx + sw - 10} y2={sy + sd - 16} stroke={stroke} strokeWidth={0.7} strokeDasharray="3 2" />
        </g>
      );
    }
  }
  return elements;
}

function renderOpeningSymbol(room: Room, op: Opening, isExterior: boolean) {
  const seg = getOpeningWorldSegment(room, op);
  const x1 = seg.x1 * SCALE;
  const y1 = seg.y1 * SCALE;
  const x2 = seg.x2 * SCALE;
  const y2 = seg.y2 * SCALE;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const wallStroke = isExterior ? 10 : 5;

  if (op.type === 'window') {
    return (
      <g key={op.id}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FBFCFD" strokeWidth={wallStroke + 1.5} />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#274C77" strokeWidth={2.2} />
        {seg.horizontal ? (
          <>
            <line x1={x1} y1={y1 - 3.5} x2={x2} y2={y2 - 3.5} stroke="#274C77" strokeWidth={1} />
            <line x1={x1} y1={y1 + 3.5} x2={x2} y2={y2 + 3.5} stroke="#274C77" strokeWidth={1} />
          </>
        ) : (
          <>
            <line x1={x1 - 3.5} y1={y1} x2={x2 - 3.5} y2={y2} stroke="#274C77" strokeWidth={1} />
            <line x1={x1 + 3.5} y1={y1} x2={x2 + 3.5} y2={y2} stroke="#274C77" strokeWidth={1} />
          </>
        )}
      </g>
    );
  }

  if (op.type === 'arch') {
    return (
      <g key={op.id}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FBFCFD" strokeWidth={wallStroke + 3} />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8A93A1" strokeWidth={1.1} strokeDasharray="4 3" />
        {seg.horizontal ? (
          <>
            <line x1={x1} y1={y1 - 4.5} x2={x1} y2={y1 + 4.5} stroke="#2C313A" strokeWidth={1.8} />
            <line x1={x2} y1={y2 - 4.5} x2={x2} y2={y2 + 4.5} stroke="#2C313A" strokeWidth={1.8} />
          </>
        ) : (
          <>
            <line x1={x1 - 4.5} y1={y1} x2={x1 + 4.5} y2={y1} stroke="#2C313A" strokeWidth={1.8} />
            <line x1={x2 - 4.5} y1={y2} x2={x2 + 4.5} y2={y2} stroke="#2C313A" strokeWidth={1.8} />
          </>
        )}
      </g>
    );
  }

  if (op.type === 'sliding-door') {
    return (
      <g key={op.id}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FBFCFD" strokeWidth={wallStroke + 2} />
        {seg.horizontal ? (
          <>
            <line x1={x1} y1={y1 - 2.5} x2={(x1 + x2) / 2 + 4} y2={y2 - 2.5} stroke="#274C77" strokeWidth={2.4} />
            <line x1={(x1 + x2) / 2 - 4} y1={y1 + 2.5} x2={x2} y2={y2 + 2.5} stroke="#274C77" strokeWidth={2.4} />
          </>
        ) : (
          <>
            <line x1={x1 - 2.5} y1={y1} x2={x2 - 2.5} y2={(y1 + y2) / 2 + 4} stroke="#274C77" strokeWidth={2.4} />
            <line x1={x1 + 2.5} y1={(y1 + y2) / 2 - 4} x2={x2 + 2.5} y2={y2} stroke="#274C77" strokeWidth={2.4} />
          </>
        )}
      </g>
    );
  }

  // Standard door, front-door, or glass sauna door with 90° swing arc
  const isGlassDoor = room.glassWallSides?.includes(op.side) ?? false;
  // Sauna glass doors always swing outward (toward bathroom) per Swedish safety practice
  const swingDir = isGlassDoor
    ? op.side === 'east' || op.side === 'south'
      ? 1
      : -1
    : op.side === 'north' || op.side === 'west'
    ? 1
    : -1;
  const r = Math.min(len, 42);
  let doorPath = '';
  let arcPath = '';
  if (seg.horizontal) {
    doorPath = `M ${x1} ${y1} L ${x1} ${y1 + swingDir * r}`;
    arcPath = `M ${x1} ${y1 + swingDir * r} A ${r} ${r} 0 0 ${swingDir > 0 ? 0 : 1} ${x1 + r} ${y1}`;
  } else {
    doorPath = `M ${x1} ${y1} L ${x1 + swingDir * r} ${y1}`;
    arcPath = `M ${x1 + swingDir * r} ${y1} A ${r} ${r} 0 0 ${swingDir > 0 ? 1 : 0} ${x1} ${y1 + r}`;
  }

  return (
    <g key={op.id}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FBFCFD" strokeWidth={wallStroke + 2} />
      <path
        d={arcPath}
        fill="none"
        stroke={isGlassDoor ? '#4B82A0' : '#858E9B'}
        strokeWidth={isGlassDoor ? 0.95 : 0.9}
        strokeDasharray="3 2"
      />
      <path
        d={doorPath}
        fill="none"
        stroke={isGlassDoor ? '#3B7A9E' : op.type === 'front-door' ? '#274C77' : '#30343B'}
        strokeWidth={op.type === 'front-door' ? 2.6 : isGlassDoor ? 2.1 : 1.8}
      />
    </g>
  );
}

function isCompactRoom(room: Room): boolean {
  const nameTooWide = room.name.length * 6.6 > room.width * SCALE - 10;
  return room.width < 2.2 || room.depth < 2.0 || nameTooWide;
}

export const FloorPlan2D = forwardRef<FloorPlan2DHandle, FloorPlan2DProps>(
  function FloorPlan2D(
    {
      project,
      activeFloor,
      onChangeFloor,
      selectedRoomId,
      onSelectRoom,
      onUpdateRoom,
      onAddRoom,
      onMirrorHorizontal,
      onMirrorVertical,
      onUndo,
      onRedo,
      canUndo,
      canRedo,
    },
    ref
  ) {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [showGrid, setShowGrid] = useState(true);
    const [showFurniture, setShowFurniture] = useState(true);
    const [showDimensions, setShowDimensions] = useState(true);
    const [showPlot, setShowPlot] = useState(false);
    const [view, setView] = useState<View>(FIT_VIEW);
    const [drag, setDrag] = useState<DragState>(null);
    const [labelSpots, setLabelSpots] = useState<Record<string, LabelSpot>>({});

    const floorRooms = useMemo(() => getFloorRooms(project, activeFloor), [project, activeFloor]);
    const twoStory = hasSecondFloor(project);

    const activeTerraces = useMemo(
      () => project.terraces.filter((t) => (t.floor ?? 1) === activeFloor),
      [project.terraces, activeFloor]
    );

    const terraceStairs = useMemo(
      () => project.terraces.flatMap((t) => getTerraceStairs(project, t) ?? []),
      [project]
    );
    const garden = activeFloor === 1 ? project.garden : undefined;
    const bounds = useMemo(
      () => (showPlot && garden ? getBounds(floorRooms, [garden]) : getBounds(floorRooms, [...activeTerraces, ...(activeFloor === 2 ? terraceStairs : [])])),
      [floorRooms, activeTerraces, showPlot, garden, activeFloor, terraceStairs]
    );

    const pad = showPlot && garden ? 0.8 : 1.9; // meters around plan
    // The frame stays put while a room is dragged; otherwise the drawing slides under the pointer
    const frameRef = useRef(bounds);
    if (!drag) frameRef.current = bounds;
    const frame = frameRef.current;
    const fitX = (frame.minX - pad) * SCALE;
    // The width is written on the side away from the terrace
    const houseMidY = getBounds(floorRooms).minY + getBounds(floorRooms).depth / 2;
    const terraceNorth =
      !activeTerraces.length ||
      activeTerraces.some((t) => t.y + t.depth / 2 < houseMidY);
    const extra = garden && !showPlot ? 0.5 : 0;
    const fitY = (frame.minY - pad - (terraceNorth ? 0 : extra)) * SCALE;
    const fitW = (frame.width + pad * 2) * SCALE;
    // Room for the dimension line beyond the beds
    const fitH = (frame.depth + pad * 2 + extra) * SCALE;
    const viewW = fitW / view.zoom;
    const viewH = fitH / view.zoom;
    const viewX = fitX + (fitW - viewW) / 2 + view.dx;
    const viewY = fitY + (fitH - viewH) / 2 + view.dy;

    useImperativeHandle(ref, () => ({
      getSvgMarkup: () => {
        if (!svgRef.current) return null;
        const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('viewBox', `${fitX} ${fitY} ${fitW} ${fitH}`);
        clone.removeAttribute('class');
        clone.setAttribute('width', String(Math.round(fitW)));
        clone.setAttribute('height', String(Math.round(fitH)));
        return new XMLSerializer().serializeToString(clone);
      },
    }));

    function clientToMeters(clientX: number, clientY: number) {
      if (!svgRef.current) return { x: 0, y: 0 };
      const pt = svgRef.current.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const ctm = svgRef.current.getScreenCTM();
      if (!ctm) return { x: 0, y: 0 };
      const loc = pt.matrixTransform(ctm.inverse());
      return { x: loc.x / SCALE, y: loc.y / SCALE };
    }

    /** Active pointers on the canvas, plus where the current pan/pinch started */
    const pointersRef = useRef(new Map<number, { x: number; y: number }>());
    const gestureRef = useRef<{
      view: View;
      unitsPerPx: number;
      mid: { x: number; y: number };
      dist: number;
      travelled: boolean;
      tapRoomId: string | null;
    } | null>(null);

    function pointerSummary() {
      const pts = [...pointersRef.current.values()].slice(0, 2);
      const mid = {
        x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
        y: pts.reduce((a, p) => a + p.y, 0) / pts.length,
      };
      const dist = pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
      return { mid, dist };
    }

    function beginGesture(tapRoomId: string | null, travelled: boolean) {
      const ctm = svgRef.current?.getScreenCTM();
      if (!ctm) return;
      gestureRef.current = {
        view,
        unitsPerPx: 1 / ctm.a,
        ...pointerSummary(),
        travelled,
        tapRoomId,
      };
    }

    /** View that keeps the drawing point under `from` (screen px) under `to` at the new zoom */
    function zoomedView(
      base: View,
      unitsPerPx: number,
      zoom: number,
      from: { x: number; y: number },
      to: { x: number; y: number }
    ): View {
      const rect = svgRef.current!.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
      const nextUnits = (unitsPerPx * base.zoom) / next;
      const limitX = fitW / 2;
      const limitY = fitH / 2;
      const dx = base.dx + (from.x - cx) * unitsPerPx - (to.x - cx) * nextUnits;
      const dy = base.dy + (from.y - cy) * unitsPerPx - (to.y - cy) * nextUnits;
      return {
        zoom: next,
        dx: Math.min(limitX, Math.max(-limitX, dx)),
        dy: Math.min(limitY, Math.max(-limitY, dy)),
      };
    }

    function stepZoom(factor: number) {
      setView((v) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
        return { ...v, zoom };
      });
    }

    function handlePointerDown(e: React.PointerEvent, roomId: string | null) {
      e.stopPropagation();
      if (e.button !== 0) return;
      svgRef.current?.setPointerCapture?.(e.pointerId);
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // A second finger always means pinch zoom, never moving a room
      if (pointersRef.current.size > 1) {
        setDrag(null);
        beginGesture(null, true);
        return;
      }
      // Only an already selected room can be dragged, so panning never moves walls by accident
      const room = project.rooms.find((r) => r.id === roomId);
      if (room && room.id === selectedRoomId) startDrag(e, room, 'move');
      else beginGesture(roomId, false);
    }

    function startDrag(e: React.PointerEvent, room: Room, mode: 'move' | 'resize') {
      const p = clientToMeters(e.clientX, e.clientY);
      const { x, y, width, depth } = room;
      setDrag({
        mode,
        roomId: room.id,
        startX: p.x,
        startY: p.y,
        orig: { x, y, width, depth },
        changed: false,
      });
    }

    function handlePointerDownResize(e: React.PointerEvent, room: Room) {
      e.stopPropagation();
      svgRef.current?.setPointerCapture?.(e.pointerId);
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startDrag(e, room, 'resize');
    }

    function handlePointerMove(e: React.PointerEvent) {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (drag) {
        const p = clientToMeters(e.clientX, e.clientY);
        // Snap the movement, not the position, so exact measurements survive a drag
        const dx = snap(p.x - drag.startX, 0.1);
        const dy = snap(p.y - drag.startY, 0.1);
        const { orig } = drag;
        const cm = (n: number) => Math.round(n * 100) / 100;
        const patch =
          drag.mode === 'move'
            ? { x: cm(orig.x + dx), y: cm(orig.y + dy) }
            : {
                width: Math.max(1.2, cm(orig.width + dx)),
                depth: Math.max(1.2, cm(orig.depth + dy)),
              };
        const room = project.rooms.find((r) => r.id === drag.roomId);
        if (!room) return;
        const same = (Object.keys(patch) as (keyof typeof patch)[]).every(
          (k) => room[k] === patch[k]
        );
        if (same) return;
        onUpdateRoom(drag.roomId, patch, !drag.changed);
        if (!drag.changed) setDrag({ ...drag, changed: true });
        return;
      }

      const g = gestureRef.current;
      if (!g) return;
      const { mid, dist } = pointerSummary();
      if (!g.travelled && Math.hypot(mid.x - g.mid.x, mid.y - g.mid.y) < TAP_SLOP) return;
      g.travelled = true;
      const zoom = g.dist > 0 && dist > 0 ? g.view.zoom * (dist / g.dist) : g.view.zoom;
      setView(zoomedView(g.view, g.unitsPerPx, zoom, g.mid, mid));
    }

    function handlePointerUp(e: React.PointerEvent) {
      if (!pointersRef.current.delete(e.pointerId)) return;
      const g = gestureRef.current;
      if (pointersRef.current.size > 0) {
        // One finger left after a pinch: keep panning from here
        beginGesture(null, true);
        return;
      }
      if (g && !g.travelled && e.type === 'pointerup') onSelectRoom(g.tapRoomId);
      gestureRef.current = null;
      setDrag(null);
    }

    // Wheel and trackpad zoom around the cursor (needs a non-passive listener)
    const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
    wheelRef.current = (e) => {
      e.preventDefault();
      const ctm = svgRef.current?.getScreenCTM();
      if (!ctm) return;
      const at = { x: e.clientX, y: e.clientY };
      const factor = Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006);
      setView(zoomedView(view, 1 / ctm.a, view.zoom * factor, at, at));
    };
    useEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const onWheel = (e: WheelEvent) => wheelRef.current(e);
      svg.addEventListener('wheel', onWheel, { passive: false });
      return () => svg.removeEventListener('wheel', onWheel);
    }, []);

    // Place every room label where it covers as little furniture and door swing as possible
    useLayoutEffect(() => {
      const svg = svgRef.current;
      if (!svg) return;
      const obstacles = [
        ...svg.querySelectorAll<SVGGraphicsElement>(
          '[data-obstacle] :is(rect, circle, ellipse, path, polygon, text)'
        ),
      ]
        .filter((el) => el.tagName === 'path' || !el.getAttribute('stroke-dasharray'))
        .map((el) => {
          // Turned pieces, such as the sofa by a TV wall, need their place in the drawing
          const box = el.getBBox();
          const own = el.getScreenCTM();
          const base = svg.getScreenCTM();
          if (!own || !base) return box;
          const m = base.inverse().multiply(own);
          const pts = [
            [box.x, box.y],
            [box.x + box.width, box.y + box.height],
            [box.x + box.width, box.y],
            [box.x, box.y + box.height],
          ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
          const xs = pts.map((p) => p.x);
          const ys = pts.map((p) => p.y);
          const x = Math.min(...xs);
          const y = Math.min(...ys);
          return new DOMRect(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
        });

      const spots: Record<string, LabelSpot> = {};
      for (const room of floorRooms) {
        const compact = isCompactRoom(room);
        const rx = room.x * SCALE;
        const ry = room.y * SCALE;
        const rw = room.width * SCALE;
        const rh = room.depth * SCALE;
        const near = obstacles.filter(
          (o) => o.x < rx + rw && o.x + o.width > rx && o.y < ry + rh && o.y + o.height > ry
        );
        const w = Math.max(room.name.length * (compact ? 5.4 : 6.6), 46);
        const midX = rx + rw / 2;
        const midY = ry + rh / 2;

        let best: (LabelSpot & { cost: number }) | null = null;
        for (const showSize of compact ? [false] : [true, false]) {
          const up = compact ? 11 : 16;
          const down = showSize ? 25 : 13;
          const freeX = Math.max(0, (rw - w) / 2 - 7);
          const y0 = ry + up + 7;
          const y1 = Math.max(y0, ry + rh - down - 7);
          for (let x = midX - freeX; x <= midX + freeX + 0.1; x += Math.max(4, freeX / 12)) {
            for (let y = y0; y <= y1 + 0.1; y += 5) {
              let covered = 0;
              for (const o of near) {
                const ox = Math.min(o.x + o.width, x + w / 2 + 3) - Math.max(o.x, x - w / 2 - 3);
                const oy = Math.min(o.y + o.height, y + down) - Math.max(o.y, y - up);
                if (ox > 0 && oy > 0) covered += ox * oy;
              }
              const cost =
                covered * 4 + Math.hypot(x - midX, y - midY) + (showSize || compact ? 0 : 60);
              if (!best || cost < best.cost) best = { x, y, showSize, cost };
            }
          }
        }
        if (best) spots[room.id] = { x: best.x, y: best.y, showSize: best.showSize };
      }
      setLabelSpots(spots);
    }, [project, floorRooms, showFurniture]);

    const houseBounds = useMemo(() => getBounds(floorRooms), [floorRooms]);
    // Dimension lines stand clear of the pool and the beds in a garden
    const dimX = garden
      ? houseBounds.minX - 1.6
      : Math.min(houseBounds.minX, ...terraceStairs.map((s) => s.x)) - 0.95;
    const dimY = !garden
      ? bounds.minY - 0.95
      : terraceNorth
        ? houseBounds.maxY + 1.65
        : houseBounds.minY - 1.65;

    return (
      <div className="flex flex-col h-full w-full bg-[#FBFCFD] relative select-none">
        {/* Quiet drafting toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-white border-b border-[#DADDE2]">
          <div className="flex items-center gap-2">
            {twoStory && (
              <div className="flex items-center p-0.5 bg-[#EBEDF0] rounded-md mr-2">
                {([1, 2] as const).map((fl) => (
                  <button
                    key={fl}
                    onClick={() => onChangeFloor(fl)}
                    className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeFloor === fl
                        ? 'bg-white text-[#17191D] shadow-xs'
                        : 'text-[#555B66] hover:text-[#17191D]'
                    }`}
                  >
                    Plan {fl}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={onAddRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#17191D] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lägg till rum</span>
              <span className="sm:hidden">Rum</span>
            </button>
            <button
              onClick={onMirrorHorizontal}
              title="Spegelvänd huset i sidled"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#17191D] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Spegelvänd</span>
            </button>
            <button
              onClick={onMirrorVertical}
              title="Vänd huset norr/söder"
              className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] border border-transparent hover:border-[#DADDE2] rounded-md cursor-pointer transition-colors"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-px bg-[#DADDE2] mx-1 hidden sm:block" />
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="Ångra"
              className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] disabled:opacity-35 rounded-md cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="Gör om"
              className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] disabled:opacity-35 rounded-md cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowGrid((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showGrid
                  ? 'bg-[#274C77]/10 text-[#274C77]'
                  : 'text-[#555B66] hover:bg-[#F4F5F7]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              Rutnät
            </button>
            <button
              onClick={() => setShowFurniture((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showFurniture
                  ? 'bg-[#274C77]/10 text-[#274C77]'
                  : 'text-[#555B66] hover:bg-[#F4F5F7]'
              }`}
            >
              <Sofa className="w-3.5 h-3.5" />
              Möbler
            </button>
            {garden && (
              <button
                onClick={() => {
                  setShowPlot((v) => !v);
                  setView(FIT_VIEW);
                }}
                title="Visa hela tomten"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  showPlot
                    ? 'bg-[#274C77]/10 text-[#274C77]'
                    : 'text-[#555B66] hover:bg-[#F4F5F7]'
                }`}
              >
                <Trees className="w-3.5 h-3.5" />
                Trädgård
              </button>
            )}
            <button
              onClick={() => setShowDimensions((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showDimensions
                  ? 'bg-[#274C77]/10 text-[#274C77]'
                  : 'text-[#555B66] hover:bg-[#F4F5F7]'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              Mått
            </button>
            <div className="h-4 w-px bg-[#DADDE2] mx-1 hidden sm:block" />
            <div className="flex items-center gap-1">
              <button
                onClick={() => stepZoom(1 / 1.25)}
                title="Zooma ut"
                className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] rounded-md cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono-tabular text-[#555B66] w-9 text-center">
                {Math.round(view.zoom * 100)}%
              </span>
              <button
                onClick={() => stepZoom(1.25)}
                title="Zooma in"
                className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] rounded-md cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setView(FIT_VIEW)}
                title="Återställ zoom"
                className="p-1.5 text-[#555B66] hover:text-[#17191D] hover:bg-[#F4F5F7] rounded-md cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* SVG Blueprint Canvas */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <svg
            ref={svgRef}
            viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
            className="w-full h-full block touch-none cursor-grab"
            onPointerDown={(e) => handlePointerDown(e, null)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <pattern
                id="grid-minor"
                width={SCALE / 2}
                height={SCALE / 2}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${SCALE / 2} 0 L 0 0 0 ${SCALE / 2}`}
                  fill="none"
                  stroke="#EBEEF2"
                  strokeWidth="0.6"
                />
              </pattern>
              <pattern
                id="grid-major"
                width={SCALE}
                height={SCALE}
                patternUnits="userSpaceOnUse"
              >
                <rect width={SCALE} height={SCALE} fill="url(#grid-minor)" />
                <path
                  d={`M ${SCALE} 0 L 0 0 0 ${SCALE}`}
                  fill="none"
                  stroke="#DDE2E8"
                  strokeWidth="1"
                />
              </pattern>
              <pattern
                id="deck-pattern"
                width={8}
                height={8}
                patternUnits="userSpaceOnUse"
              >
                <rect width="8" height="8" fill="#EFE7DA" />
                <line x1="0" y1="0" x2="0" y2="8" stroke="#D8C9B2" strokeWidth="1" />
              </pattern>
              <pattern
                id="tile-pattern"
                width={12}
                height={12}
                patternUnits="userSpaceOnUse"
              >
                <rect width="12" height="12" fill="#E9F0F4" />
                <path
                  d="M 12 0 L 0 0 0 12"
                  fill="none"
                  stroke="#D3DEE6"
                  strokeWidth="0.6"
                />
              </pattern>
            </defs>

            {/* Paper background */}
            <rect
              x={fitX - fitW}
              y={fitY - fitH}
              width={fitW * 3}
              height={fitH * 3}
              fill={showGrid ? 'url(#grid-major)' : '#FBFCFD'}
            />

            {garden && <GardenPlan garden={garden} scale={SCALE} showFurniture={showFurniture} layer="ground" />}
            {terraceStairs.map((s, i) => (
              <TerraceStairsPlan key={i} stairs={s} scale={SCALE} floor={activeFloor === 2 ? 2 : 1} />
            ))}

            {/* Terraces / Verandas on active floor */}
            {activeTerraces.map((t) => (
                <g key={t.id}>
                  <rect
                    x={t.x * SCALE}
                    y={t.y * SCALE}
                    width={t.width * SCALE}
                    height={t.depth * SCALE}
                    fill="url(#deck-pattern)"
                    stroke="#A6957D"
                    strokeWidth={1.2}
                    strokeDasharray="6 3"
                  />
                  {t.hasPergola &&
                    Array.from({ length: Math.max(2, Math.floor(t.width / 0.8)) }).map(
                      (_, i) => (
                        <line
                          key={i}
                          x1={(t.x + i * 0.8 + 0.3) * SCALE}
                          y1={t.y * SCALE}
                          x2={(t.x + i * 0.8 + 0.3) * SCALE}
                          y2={(t.y + t.depth) * SCALE}
                          stroke="#8E795E"
                          strokeWidth={1}
                          opacity={0.45}
                        />
                      )
                    )}
                  {t.hasJacuzzi && (() => {
                    const tub = getJacuzzi(project, t);
                    const jSize = tub.size * SCALE;
                    const jx = tub.x * SCALE;
                    const jy = tub.y * SCALE;
                    const cx = jx + jSize / 2;
                    const cy = jy + jSize / 2;
                    return (
                      <g pointerEvents="none">
                        {/* Cedar surround deck housing */}
                        <rect
                          x={jx}
                          y={jy}
                          width={jSize}
                          height={jSize}
                          rx={6}
                          fill="#A9825A"
                          stroke="#6B4F33"
                          strokeWidth={1.3}
                        />
                        {/* Outer acrylic shell */}
                        <rect
                          x={jx + 7}
                          y={jy + 7}
                          width={jSize - 14}
                          height={jSize - 14}
                          rx={14}
                          fill="#F5F7F9"
                          stroke="#99AAB8"
                          strokeWidth={0.9}
                        />
                        {/* Glowing warm turquoise water */}
                        <rect
                          x={jx + 13}
                          y={jy + 13}
                          width={jSize - 26}
                          height={jSize - 26}
                          rx={12}
                          fill="#7BC4CE"
                          fillOpacity={0.85}
                          stroke="#4C9BA8"
                          strokeWidth={0.9}
                        />
                        {/* Sculpted inner seating contour & jets */}
                        <circle cx={cx} cy={cy} r={jSize * 0.22} fill="none" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1} strokeDasharray="3 2" />
                        <circle cx={jx + 22} cy={jy + 22} r={2} fill="#FFFFFF" opacity={0.9} />
                        <circle cx={jx + jSize - 22} cy={jy + 22} r={2} fill="#FFFFFF" opacity={0.9} />
                        <circle cx={jx + 22} cy={jy + jSize - 22} r={2} fill="#FFFFFF" opacity={0.9} />
                        <circle cx={jx + jSize - 22} cy={jy + jSize - 22} r={2} fill="#FFFFFF" opacity={0.9} />
                        {/* Entry step facing bathroom sliding door */}
                        <rect
                          x={tub.step > 0 ? jx + jSize + 2 : jx - 12}
                          y={cy - 18}
                          width={10}
                          height={36}
                          rx={1.5}
                          fill="#C7A37B"
                          stroke="#6B4F33"
                          strokeWidth={0.9}
                        />
                        <text
                          x={cx}
                          y={cy + 3.5}
                          textAnchor="middle"
                          fontSize={8.5}
                          fontWeight={600}
                          fill="#12424B"
                          fontFamily="DM Sans, sans-serif"
                        >
                          Jacuzzi
                        </text>
                      </g>
                    );
                  })()}
                  {showFurniture && (
                    <g pointerEvents="none">
                      {getFurnishings(t).map((item, k) => (
                        <FurnishingSymbol key={k} item={item} scale={SCALE} />
                      ))}
                    </g>
                  )}
                  <text
                    x={(t.x + t.width * (!t.hasJacuzzi || t.stairs ? 0.5 : t.jacuzziEnd === 'east' ? 0.27 : 0.73)) * SCALE}
                    y={(t.y + t.depth * (t.stairs ? (isTerraceSouth(project, t) ? 0.13 : 0.87) : t.hasJacuzzi && t.furniture ? 0.86 : 0.5)) * SCALE + 4}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={500}
                    fill="#6E5D46"
                    fontFamily="DM Sans, sans-serif"
                    transform={
                      t.width < 2.6 && t.depth > t.width
                        ? `rotate(-90 ${(t.x + t.width / 2) * SCALE} ${(t.y + t.depth / 2) * SCALE})`
                        : undefined
                    }
                  >
                    {t.label} · {(t.width * t.depth).toFixed(0)} m²
                  </text>
                  {(t.floor ?? 1) === 2 &&
                    getBalconyRails(project, t).map((rail) => {
                      const alongX = rail.side === 'north' || rail.side === 'south';
                      const c = rail.coord * SCALE;
                      const a = rail.from * SCALE;
                      const b = rail.to * SCALE;
                      const line = alongX ? { x1: a, y1: c, x2: b, y2: c } : { x1: c, y1: a, x2: c, y2: b };
                      return (
                        <g key={`${rail.side}-${a}`} stroke="#274C77" pointerEvents="none">
                          <line {...line} strokeWidth={4} strokeOpacity={0.22} />
                          <line {...line} strokeWidth={1.6} />
                        </g>
                      );
                    })}
                  {(t.floor ?? 1) === 2 && (() => {
                    const f1Under = getFloorRooms(project, 1).filter(
                      (r) =>
                        r.x < t.x + t.width - 0.1 &&
                        r.x + r.width > t.x + 0.1 &&
                        r.y < t.y + t.depth - 0.1 &&
                        r.y + r.depth > t.y + 0.1
                    );
                    if (f1Under.length === 0) return null;
                    const south = isTerraceSouth(project, t);
                    const overhang = south
                      ? t.y + t.depth - Math.max(...f1Under.map((r) => r.y + r.depth))
                      : Math.min(...f1Under.map((r) => r.y)) - t.y;
                    if (overhang <= 0.15) return null;
                    const postY = south ? (t.y + t.depth - 0.08) * SCALE - 7 : (t.y + 0.08) * SCALE;
                    const textY = (south ? t.y + t.depth - overhang * 0.48 : t.y + overhang * 0.52) * SCALE + 3;
                    return (
                      <g pointerEvents="none">
                        <rect
                          x={(t.x + 0.08) * SCALE}
                          y={postY}
                          width={7}
                          height={7}
                          fill="#2B2E33"
                          rx={1}
                        />
                        <rect
                          x={(t.x + t.width - 0.08) * SCALE - 7}
                          y={postY}
                          width={7}
                          height={7}
                          fill="#2B2E33"
                          rx={1}
                        />
{!(showFurniture && t.furniture) && (
                        <text
                          x={(t.x + t.width * (!t.hasJacuzzi ? 0.5 : t.jacuzziEnd === 'east' ? 0.27 : 0.73)) * SCALE}
                          y={textY}
                          textAnchor="middle"
                          fontSize={8.5}
                          fontWeight={500}
                          fill="#7A6A54"
                          fontFamily="DM Sans, sans-serif"
                        >
                          Utstickande balkong · {overhang.toFixed(1).replace('.', ',')} m
                        </text>
)}
                      </g>
                    );
                  })()}
                </g>
              ))}

            {/* Ghost footprint of Floor 1 when editing Floor 2 */}
            {activeFloor === 2 &&
              getFloorRooms(project, 1).map((r) => (
                <rect
                  key={`ghost-${r.id}`}
                  x={r.x * SCALE}
                  y={r.y * SCALE}
                  width={r.width * SCALE}
                  height={r.depth * SCALE}
                  fill="none"
                  stroke="#B8C0CC"
                  strokeWidth={1}
                  strokeDasharray="5 4"
                />
              ))}

            {/* Double-height voids / open-to-ridge areas on Floor 2 */}
            {activeFloor === 2 &&
              (project.voids ?? []).map((v) => {
                const vx = v.x * SCALE;
                const vy = v.y * SCALE;
                const vw = v.width * SCALE;
                const vd = v.depth * SCALE;
                const area = (v.width * v.depth).toFixed(1).replace('.', ',');
                // Skylights over the void leave room for the label along the outer wall
                const hasSkylights = (project.skylights ?? []).some(
                  (s) => s.x < v.x + v.width && s.x + s.width > v.x && s.y < v.y + v.depth && s.y + s.depth > v.y
                );
                const labelY = !hasSkylights
                  ? vy + vd / 2
                  : getVoidGlazing(project, v).side === 'north'
                  ? vy + 19
                  : vy + vd - 19;
                return (
                  <g key={v.id} pointerEvents="none">
                    <rect
                      x={vx}
                      y={vy}
                      width={vw}
                      height={vd}
                      fill="#EEF4FA"
                      fillOpacity={0.78}
                      stroke="#274C77"
                      strokeWidth={1.2}
                      strokeDasharray="6 4"
                    />
                    <line
                      x1={vx}
                      y1={vy}
                      x2={vx + vw}
                      y2={vy + vd}
                      stroke="#8FA8C4"
                      strokeWidth={0.9}
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={vx + vw}
                      y1={vy}
                      x2={vx}
                      y2={vy + vd}
                      stroke="#8FA8C4"
                      strokeWidth={0.9}
                      strokeDasharray="4 4"
                    />
                    {/* Tall glazing with solid wall beside a corner stove, and the outer end walls */}
                    {(() => {
                      const { side, x0, x1 } = getVoidGlazing(project, v);
                      const gy = side === 'north' ? vy : vy + vd;
                      const wall = { stroke: '#1D2025', strokeWidth: 9, strokeLinecap: 'square' as const };
                      const small = getVoidWindows(v, x0, x1);
                      const panes = small.length > 0 ? small : [[x0, x1]];
                      const touches = (edge: number, own: (r: Room) => number) =>
                        floorRooms.some(
                          (r) => Math.abs(own(r) - edge) < 0.2 && r.y < v.y + v.depth && r.y + r.depth > v.y
                        );
                      return (
                        <>
                          {x0 > v.x + 0.05 && <line x1={vx} y1={gy} x2={x0 * SCALE} y2={gy} {...wall} />}
                          {x1 < v.x + v.width - 0.05 && (
                            <line x1={x1 * SCALE} y1={gy} x2={vx + vw} y2={gy} {...wall} />
                          )}
                          {small.length > 0 && <line x1={vx} y1={gy} x2={vx + vw} y2={gy} {...wall} />}
                          {panes.map(([p0, p1]) => (
                            <g key={p0}>
                              {small.length > 0 && (
                                <rect x={p0 * SCALE} y={gy - 5} width={(p1 - p0) * SCALE} height={10} fill="#FFFFFF" />
                              )}
                              {[-3.5, 0, 3.5].map((o) => (
                                <line
                                  key={o}
                                  x1={p0 * SCALE}
                                  y1={gy + o}
                                  x2={p1 * SCALE}
                                  y2={gy + o}
                                  stroke="#274C77"
                                  strokeWidth={o === 0 ? 1.8 : 1}
                                />
                              ))}
                            </g>
                          ))}
                          {!touches(v.x + v.width, (r) => r.x) && (
                            <line x1={vx + vw} y1={vy} x2={vx + vw} y2={vy + vd} {...wall} />
                          )}
                          {!touches(v.x, (r) => r.x + r.width) && (
                            <line x1={vx} y1={vy} x2={vx} y2={vy + vd} {...wall} />
                          )}
                        </>
                      );
                    })()}
                    <rect
                      x={vx + vw / 2 - 118}
                      y={labelY - 12}
                      width={236}
                      height={24}
                      rx={3}
                      fill="#FFFFFF"
                      fillOpacity={0.92}
                      stroke="#C3D3E3"
                      strokeWidth={0.8}
                    />
                    <text
                      x={vx + vw / 2}
                      y={labelY + 4}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={600}
                      fill="#1E3B5C"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {v.label} · {area} m²
                    </text>
                  </g>
                );
              })}

            {/* Rooms fill + furniture */}
            {floorRooms.map((room) => {
              const sx = room.x * SCALE;
              const sy = room.y * SCALE;
              const sw = room.width * SCALE;
              const sd = room.depth * SCALE;
              const isSelected = room.id === selectedRoomId;
              const fillUrl =
                room.floorFinish === 'tile'
                  ? 'url(#tile-pattern)'
                  : getRoomFillColor(room.type);

              return (
                <g
                  key={room.id}
                  onPointerDown={(e) => handlePointerDown(e, room.id)}
                  className={isSelected ? 'cursor-move' : 'cursor-pointer'}
                >
                  <rect
                    x={sx}
                    y={sy}
                    width={sw}
                    height={sd}
                    fill={fillUrl}
                    stroke={isSelected ? '#274C77' : 'none'}
                    strokeWidth={isSelected ? 2 : 0}
                  />
                  {showFurniture && (
                    <g data-obstacle>
                      {room.furniture
                        ? getFurnishings(room).map((item, i) => (
                            <FurnishingSymbol key={i} item={item} scale={SCALE} />
                          ))
                        : !(room.type === 'living' && getRoomMediaWalls(project, room).length > 0) &&
                          renderStandardFurniture(room, sx, sy, sw, sd)}
                    </g>
                  )}
                  {isSelected && (
                    <rect
                      x={sx + 1}
                      y={sy + 1}
                      width={sw - 2}
                      height={sd - 2}
                      fill="#274C77"
                      fillOpacity={0.07}
                      pointerEvents="none"
                    />
                  )}
                </g>
              );
            })}

            {/* Interior & Exterior Walls (+ Gallery Balustrades for openSides) */}
            {floorRooms.map((room) => {
              const x0 = room.x * SCALE;
              const y0 = room.y * SCALE;
              const x1 = (room.x + room.width) * SCALE;
              const y1 = (room.y + room.depth) * SCALE;
              const sides: { side: WallSide; ax: number; ay: number; bx: number; by: number }[] = [
                { side: 'north', ax: x0, ay: y0, bx: x1, by: y0 },
                { side: 'south', ax: x0, ay: y1, bx: x1, by: y1 },
                { side: 'west', ax: x0, ay: y0, bx: x0, by: y1 },
                { side: 'east', ax: x1, ay: y0, bx: x1, by: y1 },
              ];
              return (
                <g key={`walls-${room.id}`} pointerEvents="none">
                  {sides.map(({ side, ax, ay, bx, by }) => {
                    if (room.openPlanSides?.includes(side)) {
                      return (
                        <line
                          key={side}
                          x1={ax}
                          y1={ay}
                          x2={bx}
                          y2={by}
                          stroke="#C5CCD6"
                          strokeWidth={1.1}
                          strokeDasharray="6 6"
                        />
                      );
                    }
                    const isOpenRailing = room.openSides?.includes(side);
                    if (isOpenRailing) {
                      const horizontal = side === 'north' || side === 'south';
                      const length = Math.hypot(bx - ax, by - ay);
                      const posts = Math.max(2, Math.round(length / (1.8 * SCALE)));
                      return (
                        <g key={side}>
                          <line
                            x1={ax}
                            y1={ay}
                            x2={bx}
                            y2={by}
                            stroke="#274C77"
                            strokeWidth={4}
                            strokeOpacity={0.22}
                          />
                          <line
                            x1={ax}
                            y1={ay}
                            x2={bx}
                            y2={by}
                            stroke="#274C77"
                            strokeWidth={1.6}
                          />
                          {Array.from({ length: posts + 1 }).map((_, idx) => {
                            const t = idx / posts;
                            const px = ax + (bx - ax) * t;
                            const py = ay + (by - ay) * t;
                            return (
                              <rect
                                key={idx}
                                x={px - (horizontal ? 2.2 : 2.2)}
                                y={py - (horizontal ? 2.2 : 2.2)}
                                width={4.4}
                                height={4.4}
                                fill="#274C77"
                              />
                            );
                          })}
                        </g>
                      );
                    }
                    if (room.glassWallSides?.includes(side)) {
                      return (
                        <g key={side}>
                          <line
                            x1={ax}
                            y1={ay}
                            x2={bx}
                            y2={by}
                            stroke="#BFE0F0"
                            strokeWidth={5.2}
                            strokeOpacity={0.8}
                          />
                          <line
                            x1={ax}
                            y1={ay}
                            x2={bx}
                            y2={by}
                            stroke="#3B7A9E"
                            strokeWidth={1.6}
                          />
                          <rect x={ax - 2.4} y={ay - 2.4} width={4.8} height={4.8} fill="#2B2E33" />
                          <rect x={bx - 2.4} y={by - 2.4} width={4.8} height={4.8} fill="#2B2E33" />
                        </g>
                      );
                    }
                    const ext = isExteriorSide(
                      room,
                      side,
                      activeFloor === 2 ? getShellRooms(project) : floorRooms
                    );
                    return (
                      <line
                        key={side}
                        x1={ax}
                        y1={ay}
                        x2={bx}
                        y2={by}
                        stroke={ext ? '#1D2025' : '#424750'}
                        strokeWidth={ext ? 9 : 4}
                        strokeLinecap="square"
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Outer walls where a room is only partly exposed, e.g. beside a projecting wing */}
            {activeFloor === 1 && (
              <g pointerEvents="none" stroke="#1D2025" strokeWidth={9} strokeLinecap="square">
                {(['north', 'south', 'east', 'west'] as WallSide[]).flatMap((side) =>
                  getExteriorRuns(floorRooms, side).map((run) => {
                    const c = run.coord * SCALE;
                    const a = run.from * SCALE;
                    const b = run.to * SCALE;
                    return side === 'north' || side === 'south' ? (
                      <line key={`${side}-${c}-${a}`} x1={a} y1={c} x2={b} y2={c} />
                    ) : (
                      <line key={`${side}-${c}-${a}`} x1={c} y1={a} x2={c} y2={b} />
                    );
                  })
                )}
              </g>
            )}

            {/* Welcoming Entrance Porch indicator on Plan 1 */}
            {activeFloor === 1 &&
              [getPorch(project)]
                .filter((porch) => porch !== null)
                .filter((porch) => porch.door.side === 'south')
                .map((porch) => {
                  const ex = porch.x0 * SCALE;
                  const ey = porch.wall * SCALE;
                  const ew = (porch.x1 - porch.x0) * SCALE;
                  const ed = PORCH_DEPTH * SCALE;
                  return (
                    <g key={`porch-${porch.room.id}`} pointerEvents="none">
                      <rect
                        x={ex}
                        y={ey}
                        width={ew}
                        height={ed}
                        fill="url(#deck-pattern)"
                        stroke="#8E795E"
                        strokeWidth={1.1}
                        strokeDasharray="5 3"
                      />
                      {[ed - 12, ed - 6].map((dy) => (
                        <line key={dy} x1={ex + 10} y1={ey + dy} x2={ex + ew - 10} y2={ey + dy} stroke="#8E795E" strokeWidth={0.9} />
                      ))}
                      <text
                        x={ex + ew / 2}
                        y={ey + ed / 2 - 2}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={600}
                        fill="#6E5D46"
                        fontFamily="DM Sans, sans-serif"
                      >
                        Entréveranda
                      </text>
                    </g>
                  );
                })}

            {showFurniture &&
              getStoveChairs(project)
                .filter((c) => c.floor === activeFloor)
                .map((c) => {
                  const angle = (Math.atan2(c.toX - c.x, c.y - c.toY) * 180) / Math.PI;
                  return (
                    <g
                      key={`${c.x}-${c.y}`}
                      transform={`translate(${c.x * SCALE} ${c.y * SCALE}) rotate(${angle})`}
                      fill="rgba(255,255,255,0.85)"
                      stroke="#7A818C"
                      pointerEvents="none"
                      data-obstacle
                    >
                      <rect x={-18} y={-16} width={36} height={32} rx={4} />
                      <rect x={-18} y={9} width={36} height={8} rx={3} />
                    </g>
                  );
                })}

            {/* Corner stoves: full stove on their own floor, only the flue pipe on the floor above */}
            {(project.fireplaces ?? []).map((fp) => {
              if (fp.floor > activeFloor) return null;
              const shape = getFireplaceShape(fp);
              const toPoints = (pts: { x: number; y: number }[]) =>
                pts.map((p) => `${p.x * SCALE},${p.y * SCALE}`).join(' ');
              const fx = shape.flue.x * SCALE;
              const fy = shape.flue.y * SCALE;
              const isOwnFloor = fp.floor === activeFloor;
              // The label stands inside the room when a sliding glass wall fills the space beside the stove
              const besideGlass =
                isOwnFloor &&
                fp.floor === 1 &&
                (project.glassWalls ?? []).some((w) => Math.abs(w.y - shape.cornerY) < 0.6);
              const labelX = !isOwnFloor
                ? fx
                : (shape.cornerX + shape.dirX * (besideGlass ? 0.08 : fp.width + 0.14)) * SCALE;
              const labelY = !isOwnFloor
                ? fy + shape.dirY * 18 + 3
                : besideGlass
                ? (shape.cornerY + shape.dirY * (fp.depth + 0.2)) * SCALE + 3
                : (fp.y + fp.depth / 2) * SCALE + 3;
              const [, , doorA, doorB] = shape.body;
              return (
                <g key={fp.id} pointerEvents="none" data-obstacle>
                  {isOwnFloor && (
                    <>
                      <polygon points={toPoints(shape.hearth)} fill="#D9DDE2" stroke="#8A919C" strokeWidth={0.9} />
                      <polygon points={toPoints(shape.body)} fill="#4A4F57" stroke="#1D2025" strokeWidth={1.1} />
                      {/* Glowing fire door on the diagonal front */}
                      <line
                        x1={doorA.x * SCALE}
                        y1={doorA.y * SCALE}
                        x2={doorB.x * SCALE}
                        y2={doorB.y * SCALE}
                        stroke="#F08A2C"
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  <circle cx={fx} cy={fy} r={0.1 * SCALE} fill="#FFFFFF" stroke="#1D2025" strokeWidth={1.2} />
                  <circle cx={fx} cy={fy} r={0.045 * SCALE} fill="#1D2025" />
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={!isOwnFloor ? 'middle' : shape.dirX < 0 ? 'end' : 'start'}
                    fontSize={8.5}
                    fontWeight={600}
                    fill="#5B5349"
                    fontFamily="DM Sans, sans-serif"
                  >
                    {isOwnFloor ? fp.label : 'Rökrör'}
                  </text>
                </g>
              );
            })}

            {/* Staircases (straight or roomy U-turn with mid-landing & glass balustrade) */}
            {(project.staircases ?? []).map((st) => {
              const sx = st.x * SCALE;
              const sy = st.y * SCALE;
              const sw = st.width * SCALE;
              const sd = st.depth * SCALE;

              if (st.shape === 'u-turn') {
                const landH = sd * 0.34;
                const runH = sd - landH;
                const flightW = (sw - 4) / 2;
                const steps = 8;
                const isRot = st.startSide === 'north';
                const firstFlight = getFirstFlight(st);
                const mirrored = firstFlight !== (isRot ? 'east' : 'west');
                // Open side in the unrotated drawing: flight 1 is to the left, flight 2 to the right
                const railX = st.glassRailingSide === firstFlight ? sx : sx + sw;
                const cxS = sx + sw / 2;
                const cyS = sy + sd / 2;
                const outer = activeFloor === 2 ? getStairwellWalls(project, st) : [];
                return (
                  <g key={st.id} pointerEvents="none" data-obstacle>
                    <g
                      transform={
                        [isRot && `rotate(180 ${cxS} ${cyS})`, mirrored && `translate(${cxS * 2} 0) scale(-1 1)`]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                    >
                      {/* Background base */}
                      <rect x={sx} y={sy} width={sw} height={sd} fill="#F5EFE6" stroke="#5B5349" strokeWidth={1.1} />
                      {/* Mid-landing */}
                      <rect x={sx} y={sy} width={sw} height={landH} fill="#EDE3D4" stroke="#8C7E6C" strokeWidth={0.9} />
                      {/* Center stringer divider */}
                      <line x1={sx + sw / 2} y1={sy + landH} x2={sx + sw / 2} y2={sy + sd} stroke="#274C77" strokeWidth={2} />
                      {/* Flight 1 treads */}
                      {Array.from({ length: steps - 1 }).map((_, i) => {
                        const ly = sy + landH + ((i + 1) / steps) * runH;
                        return (
                          <line key={`f1-${i}`} x1={sx} y1={ly} x2={sx + flightW} y2={ly} stroke="#9B8E7E" strokeWidth={0.85} />
                        );
                      })}
                      {/* Flight 2 treads */}
                      {Array.from({ length: steps - 1 }).map((_, i) => {
                        const ly = sy + landH + ((i + 1) / steps) * runH;
                        return (
                          <line key={`f2-${i}`} x1={sx + sw - flightW} y1={ly} x2={sx + sw} y2={ly} stroke="#9B8E7E" strokeWidth={0.85} />
                        );
                      })}
                      {/* Continuous glass railing lines: outer flight edge + landing */}
                      <line x1={railX} y1={sy} x2={railX} y2={sy + sd} stroke="#274C77" strokeWidth={3.5} strokeOpacity={0.22} />
                      <line x1={railX} y1={sy} x2={railX} y2={sy + sd} stroke="#274C77" strokeWidth={1.6} />
                      <line x1={sx} y1={sy} x2={sx + sw} y2={sy} stroke="#274C77" strokeWidth={1.6} />
                      {/* Flight 1 arrow */}
                      <line x1={sx + flightW / 2} y1={sy + sd - 8} x2={sx + flightW / 2} y2={sy + landH + 10} stroke="#274C77" strokeWidth={1.4} />
                      <polyline
                        points={`${sx + flightW / 2 - 4},${sy + landH + 16} ${sx + flightW / 2},${sy + landH + 10} ${sx + flightW / 2 + 4},${sy + landH + 16}`}
                        fill="none"
                        stroke="#274C77"
                        strokeWidth={1.4}
                      />
                      {/* Flight 2 arrow */}
                      <line x1={sx + sw - flightW / 2} y1={sy + landH + 8} x2={sx + sw - flightW / 2} y2={sy + sd - 10} stroke="#274C77" strokeWidth={1.4} />
                      <polyline
                        points={`${sx + sw - flightW / 2 - 4},${sy + sd - 16} ${sx + sw - flightW / 2},${sy + sd - 10} ${sx + sw - flightW / 2 + 4},${sy + sd - 16}`}
                        fill="none"
                        stroke="#274C77"
                        strokeWidth={1.4}
                      />
                    </g>
                    {/* Upright readable labels */}
                    <text
                      x={sx + sw / 2}
                      y={isRot ? sy + sd - landH / 2 + 3 : sy + landH / 2 + 3}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={500}
                      fill="#5B5349"
                      fontFamily="DM Sans, sans-serif"
                    >
                      Vilplan
                    </text>
                    <text
                      // Up starts on the first flight, down on the second
                      x={(firstFlight === 'east') === (activeFloor === 1) ? sx + sw - flightW / 2 : sx + flightW / 2}
                      y={isRot ? sy + 16 : sy + sd - 14}
                      textAnchor="middle"
                      fontSize={8}
                      fontWeight={600}
                      fill="#1E3B5C"
                      stroke="#F5EFE6"
                      strokeWidth={5}
                      style={{ paintOrder: 'stroke' }}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {activeFloor === 1 ? 'Upp' : 'Ner'}
                    </text>
                    {/* Exterior corner walls enclosing stairwell on Plan 2 */}
                    {outer.map((side) => (
                      <line
                        key={side}
                        x1={side === 'east' ? sx + sw : sx}
                        y1={side === 'south' ? sy + sd : sy}
                        x2={side === 'west' ? sx : sx + sw}
                        y2={side === 'north' ? sy : sy + sd}
                        stroke="#1D2025"
                        strokeWidth={9}
                        strokeLinecap="square"
                      />
                    ))}
                  </g>
                );
              }

              const platforms = getStairPlatforms(st);
              const top = platforms[platforms.length - 1];
              const steps = getRiserCount(project.ceilingHeight + FLOOR_SLAB_H) - platforms.length - 1;
              // Upstairs only the opening is seen; downstairs the top of the stairs is open floor with headroom
              const well = getStairwell(st);
              const verticalRun = st.startSide === 'north' || st.startSide === 'south';
              const goesDownScreen = st.startSide === 'north';
              const railX = st.glassRailingSide === 'west' ? sx : st.glassRailingSide === 'east' ? sx + sw : null;

              const outer = activeFloor === 2 ? getStairwellWalls(project, st) : [];
              const [wx, wy, ww, wd] = [well.x, well.y, well.width, well.depth].map((n) => n * SCALE);
              const clear = 0.24;
              return (
                <g key={st.id} pointerEvents="none" data-obstacle>
                 {activeFloor === 2 && (
                   <clipPath id={`trapphal-${st.id}`}>
                     <rect x={wx - 3} y={wy - 1} width={ww + 6} height={wd + 2} />
                   </clipPath>
                 )}
                  {activeFloor === 1 &&
                    platforms.map((r, i) => (
                      <rect
                        key={i}
                        x={r.x * SCALE}
                        y={r.y * SCALE}
                        width={r.width * SCALE}
                        height={r.depth * SCALE}
                        fill={['#F7F1E7', '#F1E7D8', '#EADCC8'][i % 3]}
                        stroke="#8C7E6C"
                        strokeWidth={1}
                      />
                    ))}
                 <g clipPath={activeFloor === 2 ? `url(#trapphal-${st.id})` : undefined}>
                  <rect
                    x={sx}
                    y={sy}
                    width={sw}
                    height={sd}
                    fill="#F5EFE6"
                    fillOpacity={activeFloor === 2 ? 0.94 : 0.88}
                    stroke="#5B5349"
                    strokeWidth={1.1}
                  />
                  {activeFloor === 1 && verticalRun && (
                    <rect
                      x={sx + 1}
                      y={goesDownScreen ? sy + sd * (1 - clear) : sy}
                      width={sw - 2}
                      height={sd * clear}
                      fill="#FFFFFF"
                      fillOpacity={0.75}
                      stroke="#5B5349"
                      strokeWidth={0.9}
                      strokeDasharray="4 3"
                    />
                  )}
                  {Array.from({ length: steps - 1 }).map((_, i) => {
                    const t = (i + 1) / steps;
                    if (verticalRun) {
                      const ly = sy + t * sd;
                      return <line key={i} x1={sx} y1={ly} x2={sx + sw} y2={ly} stroke="#9B8E7E" strokeWidth={0.85} />;
                    }
                    const lx = sx + t * sw;
                    return <line key={i} x1={lx} y1={sy} x2={lx} y2={sy + sd} stroke="#9B8E7E" strokeWidth={0.85} />;
                  })}
                  {/* Sloping glass balustrade line */}
                  {railX !== null && verticalRun && (
                    <g>
                      <line x1={railX} y1={sy} x2={railX} y2={sy + sd} stroke="#274C77" strokeWidth={4} strokeOpacity={0.22} />
                      <line x1={railX} y1={sy} x2={railX} y2={sy + sd} stroke="#274C77" strokeWidth={1.8} />
                      {[0, 0.33, 0.67, 1].map((t, idx) => (
                        <rect key={idx} x={railX - 2.2} y={sy + t * sd - 2.2} width={4.4} height={4.4} fill="#274C77" />
                      ))}
                    </g>
                  )}
                  {/* Direction arrow */}
                  {verticalRun && (
                    <g>
                      {activeFloor === 1 && top && (
                        <polyline
                          points={`${(st.platforms?.turn === 'west' ? platforms[0].x + 0.2 : platforms[0].x + platforms[0].width - 0.2) * SCALE},${(top.y + top.depth / 2) * SCALE} ${sx + sw / 2},${(top.y + top.depth / 2) * SCALE} ${sx + sw / 2},${goesDownScreen ? sy + 10 : sy + sd - 10}`}
                          fill="none"
                          stroke="#274C77"
                          strokeWidth={1.5}
                        />
                      )}
                      <line
                        x1={sx + sw / 2}
                        y1={goesDownScreen ? sy + 10 : sy + sd - 10}
                        x2={sx + sw / 2}
                        y2={goesDownScreen ? sy + sd - 12 : sy + 12}
                        stroke="#274C77"
                        strokeWidth={1.5}
                      />
                      <polyline
                        points={
                          goesDownScreen
                            ? `${sx + sw / 2 - 5},${sy + sd - 18} ${sx + sw / 2},${sy + sd - 12} ${sx + sw / 2 + 5},${sy + sd - 18}`
                            : `${sx + sw / 2 - 5},${sy + 18} ${sx + sw / 2},${sy + 12} ${sx + sw / 2 + 5},${sy + 18}`
                        }
                        fill="none"
                        stroke="#274C77"
                        strokeWidth={1.5}
                      />
                      <text
                        x={sx + sw / 2}
                        y={
                          activeFloor === 1
                            ? goesDownScreen ? sy + 24 : sy + sd - 16
                            : goesDownScreen ? sy + sd - 26 : sy + 34
                        }
                        textAnchor="middle"
                        fontSize={8.5}
                        fontWeight={600}
                        fill="#1E3B5C"
                        stroke="#F5EFE6"
                        strokeWidth={5}
                        style={{ paintOrder: 'stroke' }}
                        fontFamily="DM Sans, sans-serif"
                      >
                        {activeFloor === 1 ? 'Upp' : 'Ner'}
                      </text>
                    </g>
                  )}
                 </g>
                  {/* Outer walls round the opening upstairs */}
                  {outer.map((side) => (
                    <line
                      key={side}
                      x1={side === 'east' ? wx + ww : wx}
                      y1={side === 'south' ? wy + wd : wy}
                      x2={side === 'west' ? wx : wx + ww}
                      y2={side === 'north' ? wy : wy + wd}
                      stroke="#1D2025"
                      strokeWidth={9}
                      strokeLinecap="square"
                    />
                  ))}
                </g>
              );
            })}

            {/* TV walls, above any stairs they hang under: a freestanding wall is always drawn, speakers and sofa follow the furniture setting */}
            {(project.mediaWalls ?? [])
              .filter((m) => m.floor === activeFloor)
              .map((m) => {
                const n = SIDE_NORMAL[m.facing];
                const layout = getMediaLayout(m);
                const angle = (Math.atan2(-n.x, n.y) * 180) / Math.PI;
                const half = (m.length / 2) * SCALE;
                const thick = MEDIA_WALL_THICK * SCALE;
                const tv = getScreenSize(m.screenInches).width * SCALE;
                const sofaW = layout.sofaWidth * SCALE;
                const seat = m.seatDistance * SCALE;
                const speaker = { fill: '#2B2E33', rx: 1.5 };
                // The label stands clear of stairs above the TV
                const stair = (project.staircases ?? []).find(
                  (st) => m.x > st.x && m.x < st.x + st.width && m.y > st.y && m.y < st.y + st.depth
                );
                const labelAt = stair ? (n.x !== 0 ? stair.width : stair.depth) + 0.12 : 0.62;
                const soft = { fill: 'rgba(255,255,255,0.85)', stroke: '#7A818C', strokeWidth: 1 };
                return (
                  <g key={m.id} pointerEvents="none" data-obstacle>
                    <g transform={`translate(${m.x * SCALE} ${m.y * SCALE}) rotate(${angle})`}>
                      {isMediaWallFreestanding(project, m) && (
                        <rect x={-half} y={-thick} width={half * 2} height={thick} fill="#424750" />
                      )}
                      {showFurniture && (
                        <>
                          <rect
                            x={-sofaW / 2 - 9}
                            y={seat - 1.7 * SCALE}
                            width={sofaW + 18}
                            height={1.9 * SCALE}
                            fill="rgba(130, 140, 155, 0.14)"
                            stroke="#B3B9C2"
                            strokeWidth={0.8}
                            strokeDasharray="3 2"
                          />
                          <rect x={-sofaW / 2} y={seat - 0.46 * SCALE} width={sofaW} height={0.92 * SCALE} rx={3} {...soft} />
                          <rect x={-sofaW / 2} y={seat + 0.22 * SCALE} width={sofaW} height={0.24 * SCALE} rx={2} {...soft} />
                          <rect x={-0.55 * SCALE} y={seat - 1.4 * SCALE} width={1.1 * SCALE} height={0.6 * SCALE} rx={2} {...soft} />
                          <rect
                            x={(-layout.benchWidth / 2) * SCALE}
                            y={0}
                            width={layout.benchWidth * SCALE}
                            height={0.4 * SCALE}
                            {...soft}
                          />
                          {m.surround && (
                            <>
                              {layout.fronts.map(({ u, v }) => (
                                <rect key={u} x={u * SCALE - 5} y={v * SCALE - 6.5} width={10} height={13} {...speaker} />
                              ))}
                              <rect x={-13} y={0.13 * SCALE} width={26} height={9} {...speaker} />
                              <rect x={layout.sub.u * SCALE - 8} y={layout.sub.v * SCALE - 8} width={16} height={16} {...speaker} />
                              {layout.rears.map(({ u, v }) => (
                                <rect key={u} x={u * SCALE - 4} y={v * SCALE - 4} width={8} height={8} {...speaker} />
                              ))}
                            </>
                          )}
                        </>
                      )}
                      <rect x={-tv / 2} y={0} width={tv} height={4} fill="#274C77" />
                    </g>
                    <text
                      x={(m.x + n.x * labelAt) * SCALE}
                      y={(m.y + n.y * labelAt) * SCALE}
                      transform={n.x !== 0 ? `rotate(-90 ${(m.x + n.x * labelAt) * SCALE} ${m.y * SCALE})` : undefined}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={8.5}
                      fontWeight={600}
                      fill="#1E3B5C"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {m.label} · {m.screenInches}″
                    </text>
                  </g>
                );
              })}
            {/* Sliding glass walls: closed panels on their tracks and the pocket they slide into */}
            {activeFloor === 1 &&
              (project.glassWalls ?? []).map((w) => {
                const depth = getPocketDepth(w) * SCALE;
                const top = w.facing === 'north' ? w.y * SCALE : w.y * SCALE - depth;
                const [p0, p1] = getPocketSpan(w);
                const inner = w.facing === 'north' ? top + depth : top;
                // A stove in front of the pocket hides part of it, so the label moves towards the glass
                const stove = (project.fireplaces ?? []).some(
                  (f) => f.floor === 1 && f.x < p1 && f.x + f.width > p0 && Math.abs(f.y + f.depth / 2 - w.y) < 1.2
                );
                const pocketLabel = !stove
                  ? { x: (p0 + p1) / 2, anchor: 'middle' as const }
                  : w.pocket === 'west'
                  ? { x: p1 - 0.6, anchor: 'start' as const }
                  : { x: p0 + 0.6, anchor: 'end' as const };
                return (
                  <g key={w.id} pointerEvents="none" data-obstacle>
                    <rect x={w.x * SCALE} y={w.y * SCALE - 5} width={w.width * SCALE} height={10} fill="#FFFFFF" />
                    {project.shading?.glassWalls && (
                      <line
                        x1={w.x * SCALE}
                        x2={(w.x + w.width) * SCALE}
                        y1={w.y * SCALE + (w.facing === 'north' ? -9 : 9)}
                        y2={w.y * SCALE + (w.facing === 'north' ? -9 : 9)}
                        stroke="#6B7280"
                        strokeWidth={1.4}
                        strokeDasharray="7 3 1.5 3"
                      />
                    )}
                    <rect x={w.x * SCALE} y={top} width={w.width * SCALE} height={depth} fill="#EEF4FA" />
                    {getGlassPanels(w, 0).map((p) => (
                      <line key={p.x} x1={p.x * SCALE} y1={p.y * SCALE} x2={(p.x + p.width) * SCALE} y2={p.y * SCALE} stroke="#274C77" strokeWidth={2.4} />
                    ))}
                    {getGlassPanels(w, 1).map((p) => (
                      <line key={p.y} x1={p.x * SCALE} y1={p.y * SCALE} x2={(p.x + p.width) * SCALE} y2={p.y * SCALE} stroke="#274C77" strokeWidth={0.9} strokeDasharray="4 3" />
                    ))}
                    <polyline
                      points={
                        w.pocket === 'west'
                          ? `${p0 * SCALE},${inner} ${p1 * SCALE},${inner}`
                          : `${p1 * SCALE},${inner} ${p0 * SCALE},${inner}`
                      }
                      fill="none"
                      stroke="#424750"
                      strokeWidth={4}
                    />
                    <text
                      x={pocketLabel.x * SCALE}
                      y={w.facing === 'north' ? inner + 12 : inner - 6}
                      textAnchor={pocketLabel.anchor}
                      fontSize={8.5}
                      fontWeight={600}
                      fill="#1E3B5C"
                      fontFamily="DM Sans, sans-serif"
                    >
                      Väggficka
                    </text>
                    <text
                      x={(w.x + w.width * (w.pocket === 'west' ? 0.55 : 0.4)) * SCALE}
                      y={w.facing === 'north' ? inner + 12 : inner - 6}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={600}
                      fill="#1E3B5C"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {w.label} · öppningsbar {w.width.toFixed(1).replace('.', ',')} m
                    </text>
                  </g>
                );
              })}

            {activeFloor === 1 &&
              getGlassPillars(project).map((p) => (
                <rect
                  key={p.x}
                  x={p.x * SCALE}
                  y={(p.facing === 'north' ? p.y - 0.12 : p.y - p.depth) * SCALE}
                  width={p.width * SCALE}
                  height={(p.depth + 0.12) * SCALE}
                  fill="#1D2025"
                  pointerEvents="none"
                  data-obstacle
                />
              ))}

            {/* Skylights above the top floor */}
            {(activeFloor === 2 || !hasSecondFloor(project)) &&
              (project.skylights ?? []).map((s) => {
                const x = s.x * SCALE;
                const y = s.y * SCALE;
                const w = s.width * SCALE;
                const d = s.depth * SCALE;
                return (
                  <g key={s.id} pointerEvents="none" stroke="#3B7A9E" fill="none">
                    <title>Takfönster</title>
                    <rect x={x} y={y} width={w} height={d} fill="#BFE0F0" fillOpacity={0.35} strokeWidth={1.2} strokeDasharray="4 3" />
                    <path d={`M${x} ${y} L${x + w} ${y + d} M${x + w} ${y} L${x} ${y + d}`} strokeWidth={0.6} strokeDasharray="4 3" />
                  </g>
                );
              })}

            {/* Openings (windows & doors) */}
            {floorRooms.map((room) => (
              <g key={`openings-${room.id}`} pointerEvents="none" data-obstacle>
                {room.openings.map((op) =>
                  renderOpeningSymbol(room, op, isExteriorSide(room, op.side, floorRooms))
                )}
              </g>
            ))}

            {/* Room labels + resize handle */}
            {floorRooms.map((room) => {
              const spot = labelSpots[room.id];
              const cx = spot?.x ?? (room.x + room.width / 2) * SCALE;
              const cy = spot?.y ?? (room.y + room.depth / 2) * SCALE;
              const isSelected = room.id === selectedRoomId;
              const area = calcRoomArea(room);
              const compact = isCompactRoom(room);

              return (
                <g key={`label-${room.id}`}>
                  <g
                    pointerEvents="none"
                    stroke="#FFFFFF"
                    strokeWidth={3}
                    strokeOpacity={0.85}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    <text
                      x={cx}
                      y={cy - (compact ? 2 : 5)}
                      textAnchor="middle"
                      fontSize={compact ? 9.5 : 11.5}
                      fontWeight={600}
                      fill={isSelected ? '#1E3B5C' : '#17191D'}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {room.name}
                    </text>
                    <text
                      x={cx}
                      y={cy + (compact ? 10 : 10)}
                      textAnchor="middle"
                      fontSize={compact ? 8.5 : 9.8}
                      fill="#555B66"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {area.toFixed(1).replace('.', ',')} m²
                    </text>
                    {!compact && (spot?.showSize ?? true) && (
                      <text
                        x={cx}
                        y={cy + 22}
                        textAnchor="middle"
                        fontSize={8.5}
                        fill="#7A818C"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {room.width.toFixed(1).replace('.', ',')}×
                        {room.depth.toFixed(1).replace('.', ',')} m
                      </text>
                    )}
                  </g>

                  {isSelected && (
                    <g
                      onPointerDown={(e) => handlePointerDownResize(e, room)}
                      className="cursor-nwse-resize"
                    >
                      <rect
                        x={(room.x + room.width) * SCALE - 7}
                        y={(room.y + room.depth) * SCALE - 7}
                        width={14}
                        height={14}
                        rx={3}
                        fill="#274C77"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {garden && <GardenPlan garden={garden} scale={SCALE} showFurniture={showFurniture} layer="trees" />}

            {/* Exterior Overall Dimension Lines */}
            {showDimensions && floorRooms.length > 0 && (
              <g pointerEvents="none" stroke="#555B66" strokeWidth={0.9}>
                {/* Top total width */}
                <line
                  x1={houseBounds.minX * SCALE}
                  y1={dimY * SCALE}
                  x2={houseBounds.maxX * SCALE}
                  y2={dimY * SCALE}
                />
                <line
                  x1={houseBounds.minX * SCALE}
                  y1={(dimY - 0.2) * SCALE}
                  x2={houseBounds.minX * SCALE}
                  y2={(dimY + 0.4) * SCALE}
                />
                <line
                  x1={houseBounds.maxX * SCALE}
                  y1={(dimY - 0.2) * SCALE}
                  x2={houseBounds.maxX * SCALE}
                  y2={(dimY + 0.4) * SCALE}
                />
                <text
                  x={((houseBounds.minX + houseBounds.maxX) / 2) * SCALE}
                  y={(dimY - 0.17) * SCALE}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={500}
                  stroke="none"
                  fill="#17191D"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {houseBounds.width.toFixed(1).replace('.', ',')} m
                </text>

                {/* Left total depth */}
                <line
                  x1={dimX * SCALE}
                  y1={houseBounds.minY * SCALE}
                  x2={dimX * SCALE}
                  y2={houseBounds.maxY * SCALE}
                />
                <line
                  x1={(dimX - 0.2) * SCALE}
                  y1={houseBounds.minY * SCALE}
                  x2={(dimX + 0.4) * SCALE}
                  y2={houseBounds.minY * SCALE}
                />
                <line
                  x1={(dimX - 0.2) * SCALE}
                  y1={houseBounds.maxY * SCALE}
                  x2={(dimX + 0.4) * SCALE}
                  y2={houseBounds.maxY * SCALE}
                />
                <text
                  x={(dimX - 0.23) * SCALE}
                  y={((houseBounds.minY + houseBounds.maxY) / 2) * SCALE}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={500}
                  stroke="none"
                  fill="#17191D"
                  fontFamily="JetBrains Mono, monospace"
                  transform={`rotate(-90 ${(dimX - 0.23) * SCALE} ${((houseBounds.minY + houseBounds.maxY) / 2) * SCALE})`}
                >
                  {houseBounds.depth.toFixed(1).replace('.', ',')} m
                </text>
              </g>
            )}

            {/* North Compass Rose */}
            <g
              transform={`translate(${fitX + fitW - 34}, ${fitY + 46})`}
              pointerEvents="none"
            >
              <circle cx={0} cy={0} r={18} fill="#FFFFFF" stroke="#CFD4DC" strokeWidth={1} />
              <polygon points="0,-13 5,2 0,-1 -5,2" fill="#17191D" />
              <polygon points="0,13 5,2 0,-1 -5,2" fill="#BFC6D1" />
              <text
                x={0}
                y={-22}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={600}
                fill="#17191D"
                fontFamily="Outfit, sans-serif"
              >
                N
              </text>
            </g>

            {/* Scale Bar */}
            <g
              transform={`translate(${fitX + 26}, ${fitY + fitH - 22})`}
              pointerEvents="none"
            >
              <rect x={0} y={0} width={SCALE} height={5} fill="#17191D" />
              <rect x={SCALE} y={0} width={SCALE} height={5} fill="#FFFFFF" stroke="#17191D" strokeWidth={0.8} />
              <rect x={SCALE * 2} y={0} width={SCALE} height={5} fill="#17191D" />
              <text x={0} y={-4} fontSize={8.5} fill="#555B66" fontFamily="JetBrains Mono, monospace">
                0
              </text>
              <text x={SCALE} y={-4} textAnchor="middle" fontSize={8.5} fill="#555B66" fontFamily="JetBrains Mono, monospace">
                1
              </text>
              <text x={SCALE * 3} y={-4} textAnchor="end" fontSize={8.5} fill="#555B66" fontFamily="JetBrains Mono, monospace">
                3 m
              </text>
            </g>
          </svg>
        </div>

        {/* Quiet bottom hint */}
        <div className="no-print px-4 py-1.5 border-t border-[#DADDE2] bg-white flex items-center justify-between text-[11px] text-[#555B66]">
          <span>
            {project.name} · Plan {activeFloor} · Tryck på ett rum för att välja det, dra det sedan för att flytta. Nyp eller scrolla för att zooma
          </span>
          <span className="font-mono-tabular hidden sm:inline">Skala 1:100</span>
        </div>
      </div>
    );
  }
);
