# Ritstudio / Villa Björkhagen — Handoff for Claude

## Language & Style
- Respond in natural, concise Swedish (unless the user switches to English).
- All UI copy, room labels, and messages must stay in Swedish.

## Stack & Commands
- Frontend: React 19, TypeScript 7, Vite 8, Tailwind CSS v4, Three.js (0.187.0), lucide-react
- Backend: Express (`server.ts`) mounting Vite middleware in dev (`tsx server.ts`), server-side `@google/genai` for `/api/architect`
- Commands: `npm install`, `npm run dev` (port 3000), `npm run build`, `npm run lint` (`tsc --noEmit`)
- Env vars: see `.env.example` (`GEMINI_API_KEY`, `APP_URL`). Never expose API keys client-side.

## Technical Conventions
- Coordinate system: `x` = east, `y` = south (meters). Every `Opening` uses `{ id, side, type, offset, width }`.
- LocalStorage cache busting in `src/App.tsx`: currently `ritstudio_projects_v23` / `ritstudio_active_id_v23`. Bump both when editing `PRESET_PROJECTS[0]`.
- `OpeningType` includes `'arch'` (`Öppet valv`) split across shared walls via `archCuts` in `HouseViewer3D.tsx`.
- `Room.glassWallSides?: WallSide[]` renders a floor-to-ceiling frameless glass partition with outward-swinging glass door and vertical aspen handles (`vb2-sauna` <-> `vb2-bath`).
- Partially shared interior walls auto-clad exposed exterior segments in `HouseViewer3D.tsx`.
- Upper projecting balconies auto-render dark-steel fascia, soffit, beams, and corner columns down to ground footings.
- U-turn staircases rotate 180 degrees cleanly when `startSide === 'north'`. Stairwells outside F2 rooms/voids get upper exterior walls + east window and are included in `roofRooms`.
- `getRoofWings` in `src/utils/geometry.ts` uses `yCut - b.minY >= 0.8` and inclusive seam tolerance (`-0.01 / +0.01`).
- Keep `DISABLE_HMR` WebSocket fix in `server.ts`. No `window.alert`/`window.open` or `backdrop-filter` over WebGL.
- Verify Plan 1 & Plan 2 have zero room overlaps and zero out-of-bounds openings, then run `npm run build` and `npm run lint`.

## Current State of Villa Björkhagen (v23)
- Plan 1 (8 rooms): `vb-living` (SE corner stair `vb-stair` `x:15.0..17.2, y:11.8..14.4` rotated 180 deg, `op-1` east window `offset:0.9, width:2.4`), `vb-kitchen`, `vb-hall` (2.1m open arch `op-8b` east to kitchen, welcoming `Huvudentré` south), `vb-laundry` (Tvätt/Teknik merged, no ext door), `vb-bed3` (120cm bed), `vb-passage`, `vb-bath` (shower, no guest WC), `vb-bed2` (120cm bed).
- Plan 2 (10 rooms): `vb2-wic` (`x:0..2.4, y:8.9..14.4`), `vb2-master` (`x:2.4..6.4, y:8.9..14.4`), `vb2-sauna` (`x:0..2.2, y:5.6..8.9`, glass east wall/door), `vb2-bath` (`x:2.2..6.4, y:5.6..8.9`, glass west wall, north sliding door), `vb2-bath-hall` (`x:6.4..7.7, y:7.7..10.6`, direct door `op2-hall-bath`), `vb2-loft-w` (`Passage`), `vb2-loft` (`2.3x3.8`), `vb2-corridor` (`5.0x1.2`), `vb2-room2` (`Kontor / Bibliotek`, `5.0x2.6`, bookshelves + reading corner + 2 desks), `vb2-stairs` (`Trapphall`, `2.2x1.2`, glass railing north, open west/south, east window), `vb2-void` (`7.7..17.2, 7.7..10.6`, open to ridge), `vb2-veranda` (`Balkong med jacuzzi`, `0..6.4, 2.4..5.6`, projects 1.2m north).
- Removed per user request (do NOT re-add): hallway built-in wardrobe/bench, under-stair storage, old living room wood stove.

## Pending Next Task
User requested: "sen i nordöstra hörnet i vardagsrummet kan vi ha en hörnkamin, justera fönstren för det"
Add a corner wood-burning stove (`hörnkamin`) in the NE corner of `vb-living` (`x ≈ 16.5..17.1, y ≈ 7.8..8.4`) in both 2D and 3D with hearth, glowing firebox, and flue pipe up through the `ryggåstak`, and adjust `op-1` (east window) + check clearance with north void glazing/mullions. Bump `localStorage` keys to `v24`, verify geometry, and run `npm run build` + `npm run lint`.
