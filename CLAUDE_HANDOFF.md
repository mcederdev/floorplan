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
- Bump `STORAGE_VERSION` in `src/utils/projectStore.ts` (currently 49, gives `ritstudio_projects_v49` / `ritstudio_active_id_v49`) when editing `PRESET_PROJECTS[0]`. Projects the user has edited are carried over from the latest older version (`loadOlderProjects`).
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
- `HouseProject.mediaWalls?: MediaWall[]` places a TV wall; `x`/`y` is the middle of the wall face. No extra wall is drawn when it hangs on an outer wall (`isMediaWallFreestanding`). `getMediaLayout` gives sofa, soundbar and 5.1 speaker positions (`surround: false` is a soundbar) for both 2D and 3D, and replaces the default sofa in that room.
- `HouseProject.glassWalls?: GlassWall[]` is a ground-floor facade of sliding panels that all park in a wall pocket. `getGlassPanels(wall, open)` gives panel positions (0 closed, 1 open); the 3D view has a slider for it, plan and facades draw it closed. The pocket must be wider than one panel. `getGlassPillars` gives the pillar between two walls on the same line.
- `getStairLayout` in `stairs.ts` gives steps, railings and walking line of straight and spiral stairs for both the plan (`StairPlan.tsx`) and 3D (`stairs3d.ts`): `platforms`, `winders`, `floating`, `railings: 'both'`, `shape: 'spiral'`. `getRailingSpan` leaves a gap in a gallery railing where stairs arrive.
- `Opening.sill` / `head` set the height of a window (`getOpeningHeights`, used by 3D and facades). Windows and sliding doors in exterior walls are real holes with clear glass (`cuts` in `HouseViewer3D.tsx`).
- Inner doors are pocket doors at the user's request (`pocket-door`, `Opening.pocket` is the end it slides into). `getDoorPocket` gives the piece of wall that hides the door: no other opening there, and nothing hung on it from either side. The 3D view has a switch for them (`userData.pocketSlide`). Only the sauna keeps a hinged glass door that opens outwards. `op-8` between hall and family room is an arch.
- Straight stairs: `Staircase.wellLength` makes the opening upstairs shorter than the stairs; use `getStairwell` for the opening. `firstFlight` picks the half with the first flight of a U-turn staircase.
- `HouseProject.shading` adds outdoor screens and an awning (`shading3d.ts`). Parts marked with `markShade` only show while the Solskydd switch is down.
- `Garden.fences` are straight glass fences with gates (`fence.ts` for plan and 3D, `fence3d.ts`). Keep climbable furniture a metre away on the outside.
- `HouseProject.skylights?: Skylight[]` are outlines seen from above. Each must lie on one roof slope (`getSkylightHeights`); gable roofs get real holes.
- `HouseProject.dormers?: Dormer[]` are dormers with their own gable on the north or south slope of a gable roof. `getDormerShape` gives heights, valleys and windows to 3D (`buildDormer`), facades and plan. The ridge reaches the main ridge, so the main roof has to be steep (about 30 degrees or more) for the windows to fit.
- Inner walls of the top storey go up to the underside of a gable roof (requested by the user): `continueToRoof` in `HouseViewer3D.tsx` collects them while the storey is built and `buildWallToRoof` draws the upper part in the roof group. There is no flat ceiling upstairs.
- `FloorVoid.glazing: 'windows'` gives a row of smaller windows (`getVoidWindows`) instead of the tall glass front.
- `Room.furniture` and `Terrace.furniture` (`Furnishing[]`) place furniture piece by piece: `x`/`y` is the centre from the room's NW corner, `facing` is where the front points. Kinds and standard sizes are in `src/utils/furnishings.ts`, the plan symbols in `src/components/FurnishingSymbol.tsx`, the 3D models in `src/utils/furnishings3d.ts` (all pieces on a floor are merged to one mesh per surface, keep it that way for phones). Rooms without the field get standard furniture from their type. The furniture of Villa Björkhagen is in `src/data/bjorkhagenFurniture.ts`, written in house coordinates.
- Kitchen cabinets and appliances share one set of measurements at the top of `furnishings3d.ts` (0.6 m deep, fronts flush, same plinth, base top 0.9, tall and wall cabinets to 2.18). Place them edge to edge with backs and fronts in line, and close corners and gaps with `cabinet-end` / `tall-panel`. Only the kinds in `ROUND` (`furnishings.ts`) get their depth from their width.
- No furniture may cover a window (requested by the user): desks and tall pieces stand by walls without windows, only low pieces under a sill, and tall pieces on the same wall keep a gap about as wide as they are deep, so that they do not hide the glass seen at an angle. Windows above a worktop, sofa or outdoor kitchen get a higher `sill` instead.
- `getDiningSet` gives table size and seats: ten in large kitchens, otherwise six.
- A floor-2 terrace may lie on the roof of a projecting ground floor. `getBalconyRails` puts railings only on edges that face neither the house nor another balcony.
- U-turn stairs get their outer railing on `glassRailingSide`, i.e. the side that is not against a wall.
- `getChimney` handles stoves outside the upper floor (flue through the low roof). `getPorch` narrows the entrance porch beside a projecting wing.
- Keep `DISABLE_HMR` WebSocket fix in `server.ts`. No `window.alert`/`window.open` or `backdrop-filter` over WebGL.
- Verify Plan 1 & Plan 2 have zero room overlaps and zero out-of-bounds openings, then run `npm run build` and `npm run lint`.

### 3D tools
- `src/utils/sun.ts` gives the real position of the sun in Stockholm for three days of the year and the share of an area that the house leaves in the sun. The sun study in `HouseViewer3D.tsx` uses it instead of the light presets.
- "Gå runt i huset" (replaced the guided tour): `src/utils/walk.ts` builds a map of solid boxes, floors, steps and doors from the project data, `walkControls.ts` moves the camera, `WalkOverlay.tsx` has the stick and buttons. New walls, stairs or furniture kinds that are drawn in 3D must also be known to `walk.ts`.
- Every door leaf is marked with `markDoor` (`doors3d.ts`) and has the same id there as in the walk map. Doors, sliding glass doors, pool gates and the workshop door all open.

### Garden
- `HouseProject.garden` holds `areas` (deck, pool, gravel, bed, paving, carport) in project coordinates and `furniture` relative to the plot's north-west corner. Mirroring goes through `flipGarden`.
- `getDeckHeight`: ground decks are level with the indoor floor when the project has a glass wall, otherwise 0.26 m.
- `garden3d.ts` cuts holes for pools in the deck and the lawn. `plants3d.ts` builds trees and bed plants; `getBedPlants` gives the same plants to the plan and 3D.
- `clearView` hides trees that stand between the camera and what it looks at. Each tree is its own group for that reason; everything else is merged.
- A paved area that reaches the north or south edge of the plot is a drive, and 3D draws a road there.
- In the plan the button Trädgård frames the whole plot.

## Current State of Villa Björkhagen (v49)
- **The template is turned half a turn.** `presets.ts`, `bjorkhagenFurniture.ts` and `bjorkhagenGarden.ts` keep the coordinates the house was first drawn in, and `turnProjectAround` turns the result, so the pool deck faces south in the app. All coordinates and compass directions below are the ones in the source files: in the app north is south and east is west, and a point `(x, y)` ends up at `(19 - x, 18.6 - y)`. Half a turn is within 0.3 h of the best angle for sun on the deck, summed over midsummer, equinox and winter solstice.
- Carport `tr-carport` (`x:-8.2..-2.2, y:11.4..22.0`, 63.6 m2, 4.6 m from the plot edge) with a drive to the road. The closed room at the back is a 27 m2 workshop (`storage: 5`, `storageLabel`) with a window, a rooflight and a 2.2 m double door; its furniture is in the garden's list. It needs a building permit. `carport3d.ts` builds it, `workshop3d.ts` the tools.
- Outdoor stairs from the fire pit up to the jacuzzi: `stairs` on `vb2-veranda`, placed by `getTerraceStairs` (relative to the terrace). `getJacuzzi` places the tub; `jacuzziEnd` keeps it at the right end when the house is mirrored.
- Plan 1 (8 rooms): `vb-living` (`x:11.6..19.0, y:7.7..16.2`) and `vb-kitchen` (`x:6.4..11.6, y:7.7..16.2`) are one open space without inner walls. The whole ground floor projects 1.8 m south of the upper floor (to `y:16.2`), also `vb-hall` (3.0 x 7.0 m) and `vb-laundry` (3.4 x 4.2 m). Corner stove `vb-hornkamin` in the NE corner (`x:17.98, y:8.07`, in front of the east pocket). Open stair `vb-stair` along the east outer wall (`x:17.8..19.0, y:11.28..14.4`, starts south). Floating treads fixed in the wall (`floating`), and three turning steps in the corner (`winders`, 1.66 m deep) lead west into the living room. The user chose this from three proposals because the earlier platforms took too much floor; keep it slim, and the floor under it and in front of the turning steps free. The outer wall must carry the treads (a structural engineer sizes the fixings). The windows by the turning steps need safety glass. TV `vb-tv` on the windowless east outer wall under the high part of the stair (centre `y:11.0`, about 1.15 m clear of the hearth, which must not get closer: the user has found it too close before; a wall-mounted soundbar replaces the 5.1 speakers at the user's request, facing west, at a right angle to the glass wall to avoid glare). Reading corner with bookcases in the south. Floor-to-ceiling window `op-3c` between the kitchen and the bookcases (requested by the user, keep the floor in front of it free). `vb-hall` (2.1 m open arch `op-8b` to kitchen, `Huvudentré` south), `vb-laundry`, `vb-bed3`, `vb-passage`, `vb-bath`, `vb-bed2`.
- Plan 2 (10 rooms, `x:0..19.0, y:5.6..14.4`): `vb2-wic`, `vb2-master`, `vb2-sauna`, `vb2-bath`, `vb2-bath-hall` (`6.4..7.7, 7.7..9.9`), `vb2-loft-w`, `vb2-loft` (`7.7..11.0, 9.9..14.4`, sliding door to the balcony), `vb2-corridor` (`11.0..17.8, 9.9..11.1`), `vb2-stairs` (`17.8..19.0, 9.9..11.28`), `vb2-room2` (`11.0..17.8, 11.1..14.4`). `vb2-void` (`7.7..19.0, 7.7..9.9`).
- Garden in `src/data/bjorkhagenGarden.ts` (plot `x:-12.8, y:-15, 39.3 x 42 m`, house coordinates). Sun deck `x:6.4..19, y:-4.5..3.5` continues from the terrace, both level with the floor inside and with a 1.2 m glass fence round the sun deck; a glass door in `vb-passage` leads from the pool to the bathroom; pool `x:8..17.4, y:-3..0.6`; fire pit to the west; outdoor kitchen on the terrace against the west wing. Keep tall trees out of the line from the north to the glass wall.
- Glass wall towards the terrace in two halves (`vb-glasvagg` `x:8.11..12.58`, `vb-glasvagg-ost` `x:12.82..17.29`, `y:7.7`, three panels each) with a load-bearing pillar between them. Each half slides away from the pillar into its own pocket (`x:6.4..8.11` in the kitchen, `x:17.29..19` behind the stove). A structural engineer must size the pillar and beams, and the pocket wall behind the stove needs fire protection.
- Kitchen in L-form: tall units, sink and dishwasher along the south wall, with a low 2.6 m window (`op-5`, 1.0–1.4 m up) between the worktop and 2.74 m of wall cabinets, and a worktop with hob, oven and wine fridge towards the living room (`x:10.1..11.1, y:12.6..16.06`, bar stools on the living room side).
- Skylights: five over kitchen/living room (through the void), two over `vb2-master`. Dining table for ten.
- Office `vb2-room2` (requested by the user): two desks face to face with an acoustic screen (`desk-screen`) between them, centred on the window, and `library` shelves along the long wall all the way up to the ceiling (about 4.6 m) with a ladder on a rail (`getLadder`). The part above the walls is drawn in the roof group (`buildTallLibrary`), so it goes when the roof is hidden.
- Dormer `tk-allrum` over `vb2-loft` above the sliding door, towards the entrance, after a photo from the user. It replaced two skylights, and the roof pitch went from 22 to 32 degrees to make room for it.
- Balconies: `vb2-balcony-s` (`0..19.0, 14.4..16.2`, roof of the ground floor, along the whole entrance side with sliding doors from `vb2-master` and `vb2-loft`) and `vb2-veranda` (jacuzzi).
- Removed per user request (do NOT re-add): hallway built-in wardrobe/bench, under-stair storage, old living room wood stove, freestanding TV wall in the living room.
