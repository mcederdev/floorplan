# Ritstudio / Villa Björkhagen — Handoff for Claude

## Language & Style
- Respond in natural, concise Swedish (unless the user switches to English).
- All UI copy, room labels, and messages must stay in Swedish.

## Stack & Commands
- Frontend: React 19, TypeScript 7, Vite 8, Tailwind CSS v4, Three.js (0.187.0), lucide-react
- No backend and no API keys. `server.ts` only serves the app (Vite middleware in dev). Magnus wants no Gemini and no other AI key.
- The app is published as a private page in Claude (`npm run build:page` -> `dist-page/index.html`). `src/utils/claudeHost.ts` wraps the viewer's `sample` (AI architect), `db` (projects synced between devices, collection `projects`) and `downloads`.
- Commands: `npm install`, `npm run dev` (port 3000), `npm run build`, `npm run lint` (`tsc --noEmit`)

## Technical Conventions
- Coordinate system: `x` = east, `y` = south (meters). Every `Opening` uses `{ id, side, type, offset, width }`.
- Bump `STORAGE_VERSION` in `src/utils/projectStore.ts` (currently 25, gives `ritstudio_projects_v25` / `ritstudio_active_id_v25`) when editing `PRESET_PROJECTS[0]`. Projects the user has edited are carried over from the latest older version (`loadOlderProjects`).
- Every view reads the house shape from `src/utils/geometry.ts` (`getShellRooms`, `getExteriorRuns`, `getRoofModel`, `getVoidGlazing`). Change the shape there, not in a single view.
- 3D roof and furniture live in `src/utils/roof3d.ts` and `src/utils/furniture3d.ts`.
- `src/utils/architectProject.ts` validates AI replies. Lists the AI leaves out (stairs, voids, stoves, terraces) are kept from the current house, and measurements keep centimeter precision.
- In the plan, a drag moves a room only if it is already selected. One drag is one undo step.
- `OpeningType` includes `'arch'` (`Öppet valv`) split across shared walls via `archCuts` in `HouseViewer3D.tsx`.
- `Room.glassWallSides?: WallSide[]` renders a floor-to-ceiling frameless glass partition with outward-swinging glass door and vertical aspen handles (`vb2-sauna` <-> `vb2-bath`).
- Partially shared interior walls auto-clad exposed exterior segments in `HouseViewer3D.tsx`.
- Upper projecting balconies auto-render dark-steel fascia, soffit, beams, and corner columns down to ground footings.
- U-turn staircases rotate 180 degrees cleanly when `startSide === 'north'`. Stairwells outside F2 rooms/voids get upper exterior walls + east window and are included in `roofRooms`.
- `getRoofWings` in `src/utils/geometry.ts` uses `yCut - b.minY >= 0.8` and inclusive seam tolerance (`-0.01 / +0.01`).
- `HouseProject.fireplaces?: Fireplace[]` places corner stoves; `getFireplaceShape` in `geometry.ts` gives the outline for both 2D and 3D. Glazing in a void with a north-wall stove stops 0.18 m short of the hearth.
- `HouseProject.mediaWalls?: MediaWall[]` places a windowless TV wall; `x`/`y` is the middle of the wall face. `getMediaLayout` gives sofa and 5.1 speaker positions for both 2D and 3D, and replaces the default sofa in that room.
- A floor-2 terrace may lie on the roof of a projecting ground floor. `getBalconyRails` puts railings only on edges that face neither the house nor another balcony.
- `getChimney` handles stoves outside the upper floor (flue through the low roof). `getPorch` narrows the entrance porch beside a projecting wing.
- Keep `DISABLE_HMR` WebSocket fix in `server.ts`. No `window.alert`/`window.open` or `backdrop-filter` over WebGL.
- Verify Plan 1 & Plan 2 have zero room overlaps and zero out-of-bounds openings, then run `npm run build` and `npm run lint`.

## Current State of Villa Björkhagen (v25)
- Plan 1 (8 rooms): `vb-living` (`x:11.6..19.0, y:7.7..16.2`) and `vb-kitchen` (`x:6.4..11.6, y:7.7..16.2`) project 1.8 m south and east of the upper floor. Corner stove `vb-hornkamin` in the NE corner (`x:17.98, y:7.82`). Stair `vb-stair` (`x:15.0..17.2, y:11.1..14.4`, U-turn, starts north). TV wall `vb-tv` along the west side of the stair (`x:14.88`, facing west, 75 inches, 5.1). `vb-hall` (2.1 m open arch `op-8b` to kitchen, `Huvudentré` south), `vb-laundry`, `vb-bed3`, `vb-passage`, `vb-bath`, `vb-bed2` unchanged.
- Plan 2 (10 rooms, footprint unchanged `x:0..17.2, y:5.6..14.4`): `vb2-wic`, `vb2-master`, `vb2-sauna`, `vb2-bath` unchanged. The gallery row starts at `y:9.9`: `vb2-bath-hall` (`6.4..7.7, 7.7..9.9`), `vb2-loft-w`, `vb2-loft` (`y:9.9..14.4`, sliding door south to the balcony), `vb2-corridor` (`10.0..15.0, 9.9..11.1`), `vb2-stairs` (`15.0..17.2, 9.9..11.1`, glass door east to the balcony), `vb2-room2` (`10.0..15.0, 11.1..14.4`). `vb2-void` (`7.7..17.2, 7.7..9.9`).
- Balconies: `vb2-balcony-s` (`6.4..19.0, 14.4..16.2`) and `vb2-balcony-e` (`17.2..19.0, 7.7..14.4`) wrap the corner; `vb2-veranda` (jacuzzi) unchanged.
- Removed per user request (do NOT re-add): hallway built-in wardrobe/bench, under-stair storage, old living room wood stove.
