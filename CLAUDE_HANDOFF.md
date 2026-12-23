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
- Bump `STORAGE_VERSION` in `src/utils/projectStore.ts` (currently 24, gives `ritstudio_projects_v24` / `ritstudio_active_id_v24`) when editing `PRESET_PROJECTS[0]`. Projects the user has edited are carried over from the latest older version (`loadOlderProjects`).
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
- Keep `DISABLE_HMR` WebSocket fix in `server.ts`. No `window.alert`/`window.open` or `backdrop-filter` over WebGL.
- Verify Plan 1 & Plan 2 have zero room overlaps and zero out-of-bounds openings, then run `npm run build` and `npm run lint`.

## Current State of Villa Björkhagen (v24)
- Plan 1 (8 rooms): `vb-living` (SE corner stair `vb-stair` `x:15.0..17.2, y:11.8..14.4` rotated 180 deg, `op-1` east window `offset:1.6, width:2.4`, corner stove `vb-hornkamin` in NE corner `x:16.18..17.08, y:7.82..8.72`), `vb-kitchen`, `vb-hall` (2.1m open arch `op-8b` east to kitchen, welcoming `Huvudentré` south), `vb-laundry` (Tvätt/Teknik merged, no ext door), `vb-bed3` (120cm bed), `vb-passage`, `vb-bath` (shower, no guest WC), `vb-bed2` (120cm bed).
- Plan 2 (10 rooms): `vb2-wic` (`x:0..2.4, y:8.9..14.4`), `vb2-master` (`x:2.4..6.4, y:8.9..14.4`), `vb2-sauna` (`x:0..2.2, y:5.6..8.9`, glass east wall/door), `vb2-bath` (`x:2.2..6.4, y:5.6..8.9`, glass west wall, north sliding door), `vb2-bath-hall` (`x:6.4..7.7, y:7.7..10.6`, direct door `op2-hall-bath`), `vb2-loft-w` (`Passage`), `vb2-loft` (`2.3x3.8`), `vb2-corridor` (`5.0x1.2`), `vb2-room2` (`Kontor / Bibliotek`, `5.0x2.6`, bookshelves + reading corner + 2 desks), `vb2-stairs` (`Trapphall`, `2.2x1.2`, glass railing north, open west/south, east window), `vb2-void` (`7.7..17.2, 7.7..10.6`, open to ridge), `vb2-veranda` (`Balkong med jacuzzi`, `0..6.4, 2.4..5.6`, projects 1.2m north).
- Removed per user request (do NOT re-add): hallway built-in wardrobe/bench, under-stair storage, old living room wood stove.
