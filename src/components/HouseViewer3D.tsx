import React, {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  forwardRef,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Footprints, Sun, X } from 'lucide-react';
import {
  FACADE_META,
  ROOF_TYPE_LABELS,
  type CameraPreset,
  type FacadeMaterial,
  type GlassWall,
  type HouseProject,
  type RoofType,
  type SunPreset,
  type WallSide,
} from '../types/architecture';
import {
  getBounds,
  FLOOR_SLAB_H,
  OPPOSITE_SIDE,
  PLINTH_H,
  WALL_THICK,
  getBalconyRails,
  getChimney,
  getDiningSet,
  getGlassPanels,
  getGlassPillars,
  getPocketDepth,
  getPocketSpan,
  getVoidWindows,
  GLASS_WALL_H,
  VOID_WINDOW_SILL,
  getOpeningHeights,
  VOID_WINDOW_TOP,
  getExteriorRuns,
  getFireplaceShape,
  getFloorRooms,
  getMediaLayout,
  getDoorPocket,
  getOpeningWorldSegment,
  getPorch,
  getRoofHeightAt,
  getRoofModel,
  getRoomMediaWalls,
  getStoveChairs,
  isTerraceSouth,
  getShellRooms,
  getVoidGlazing,
  hasDiningArea,
  hasSecondFloor,
  isExteriorSide,
  isMediaWallFreestanding,
  MEDIA_WALL_THICK,
  PORCH_DEPTH,
  SIDE_NORMAL,
  getFirstFlight,
  getRailingSpan,
  getStairwell,
  getStairwellWalls,
  subtractRects,
} from '../utils/geometry';
import {
  createDeckTexture,
  createFacadeTexture,
  createFloorTexture,
  createGrassTexture,
  createRoofTexture,
} from '../utils/textures3d';
import {
  buildBed,
  buildDiningSet,
  buildMediaCorner,
  buildRug,
  buildSofa,
  buildTable,
  type FurnitureMaterials,
} from '../utils/furniture3d';
import { getFootprint, getFurnishings, type PlacedFurnishing } from '../utils/furnishings';
import { buildFurnishings, buildTallLibrary } from '../utils/furnishings3d';
import { getCarportParts, getDeckHeight } from '../utils/garden';
import { formatClock, getSun, getSunShare, SEASONS, type Season } from '../utils/sun';
import { getRoofPanels } from '../utils/solar';
import { buildRoofPanels } from '../utils/solar3d';
import { getCarportLayout } from '../utils/carport';
import { buildDeck, buildGarden, buildGround, clearView, POOL_WATER } from '../utils/garden3d';
import { getJacuzzi, getTerraceStairs } from '../utils/terraceStairs';
import { buildTerraceStairs } from '../utils/terraceStairs3d';
import { buildAwning, buildGlassShade, createScreenMaterial } from '../utils/shading3d';
import { buildStairs } from '../utils/stairs3d';
import { getDoorId, getDoorStart, markDoor, moveDoor } from '../utils/doors3d';
import { getCovers } from '../utils/covers';
import { buildCover } from '../utils/covers3d';
import { collectLamps, receiveLampLight, shineLamps, type Lamp } from '../utils/roomLight';
import { getNextValue, getRoomLevel, getStateOf, isThingId, type Thing } from '../utils/things';
import {
  buildWalkMap,
  getSlidingHalf,
  getStandpoint,
  GLASS_DOOR,
  isInTheWay,
  type Block,
  type WalkDoor,
  type WalkMap,
  type WalkPlace,
  type WalkThing,
} from '../utils/walk';
import { loadLook, saveLook } from '../utils/lookSettings';
import { WalkControls } from '../utils/walkControls';
import { WalkOverlay, type HouseSwitches } from './WalkOverlay';
import { applyMetricUv, buildDormer, buildGableRoof, buildSkylight, buildWallToRoof } from '../utils/roof3d';

/** Which way the views stand aside: towards the pool, and towards the front door. 1 is east. */
function getViewSides(project: HouseProject, cx: number): { open: 1 | -1; entry: 1 | -1 } {
  const pool = project.garden?.areas.find((a) => a.kind === 'pool');
  const hall = project.rooms.find((r) => r.openings.some((o) => o.type === 'front-door'));
  return {
    open: pool && pool.x + pool.width / 2 < cx ? -1 : 1,
    entry: pool && hall && hall.x + hall.width / 2 > cx ? 1 : -1,
  };
}

export interface HouseViewer3DHandle {
  captureSnapshot: () => string | null;
}

interface HouseViewer3DProps {
  project: HouseProject;
  onChangeFacade: (facade: FacadeMaterial) => void;
  onChangeRoof: (roofType: RoofType) => void;
  /** Called when someone starts or stops walking around in the house */
  onWalk?: (walking: boolean) => void;
}

const SUN_CONFIG: Record<
  SunPreset,
  {
    label: string;
    sky: number;
    fog: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    interiorGlow: number;
    /** Strength of the light that comes from all around */
    reflections: number;
  }
> = {
  morning: {
    label: 'Morgon',
    sky: 0xdce6f0,
    fog: 0xdce6f0,
    sunColor: 0xffeed6,
    sunIntensity: 2.2,
    sunPos: [26, 16, -12],
    hemiSky: 0xbdd4ee,
    hemiGround: 0x7c8574,
    hemiIntensity: 1.0,
    interiorGlow: 0.15,
    reflections: 1,
  },
  noon: {
    label: 'Mittdag',
    sky: 0xd6e4f2,
    fog: 0xd6e4f2,
    sunColor: 0xfffaf0,
    sunIntensity: 2.5,
    sunPos: [14, 30, 18],
    hemiSky: 0xc5daf2,
    hemiGround: 0x808a78,
    hemiIntensity: 1.05,
    interiorGlow: 0.05,
    reflections: 1,
  },
  golden: {
    label: 'Kvällssol',
    sky: 0xe6d4c3,
    fog: 0xe6d4c3,
    sunColor: 0xffcf99,
    sunIntensity: 2.6,
    sunPos: [-28, 12, 18],
    hemiSky: 0xd8c3b8,
    hemiGround: 0x6f6e5c,
    hemiIntensity: 0.9,
    interiorGlow: 0.5,
    reflections: 0.8,
  },
  dusk: {
    label: 'Skymning',
    sky: 0x3b495c,
    fog: 0x3b495c,
    sunColor: 0x9bb5d8,
    sunIntensity: 0.9,
    sunPos: [-18, 14, -22],
    hemiSky: 0x5c7191,
    hemiGround: 0x2c3330,
    hemiIntensity: 0.65,
    interiorGlow: 1.4,
    reflections: 0.35,
  },
};

/** Camera distance that fits the house, further away on narrow (portrait) screens */
function fitDistance(size: number, aspect: number): number {
  return Math.max(16, size * 1.4 * Math.min(2.1, Math.max(1, 1.15 / aspect)));
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      const std = m as THREE.MeshStandardMaterial;
      std.map?.dispose?.();
      std.emissiveMap?.dispose?.();
      std.dispose();
    }
  });
  group.clear();
}

function buildBirchTree(scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4df,
    roughness: 0.85,
  });
  const barkSpotMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d3e,
    roughness: 0.95,
  });
  const leafColor = seed % 2 === 0 ? 0x7b9862 : 0x8da66f;
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColor,
    roughness: 0.82,
  });

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.16, 2.8, 8),
    trunkMat
  );
  trunk.position.y = 1.4;
  trunk.castShadow = true;
  g.add(trunk);

  // Dark birch bands
  for (let i = 0; i < 3; i++) {
    const knot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115 + (2 - i) * 0.012, 0.12 + (2 - i) * 0.012, 0.14, 8),
      barkSpotMat
    );
    knot.position.y = 0.7 + i * 0.65;
    g.add(knot);
  }

  // Multi-cluster foliage crown
  const offsets: [number, number, number, number][] = [
    [0, 3.55, 0, 1.35],
    [0.65, 3.1, 0.4, 0.9],
    [-0.6, 3.25, -0.35, 0.95],
    [0.15, 4.35, -0.25, 0.85],
  ];
  for (const [ox, oy, oz, r] of offsets) {
    const cluster = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
    cluster.position.set(ox, oy, oz);
    cluster.scale.set(1, 0.92, 1);
    cluster.castShadow = true;
    cluster.receiveShadow = true;
    g.add(cluster);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildPineTree(scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4632,
    roughness: 0.92,
  });
  const needleMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x3b5842 : 0x43624a,
    roughness: 0.88,
  });

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.22, 1.9, 8),
    trunkMat
  );
  trunk.position.y = 0.95;
  trunk.castShadow = true;
  g.add(trunk);

  const tiers: [number, number, number][] = [
    [1.8, 2.5, 2.4],
    [1.4, 2.2, 3.65],
    [0.95, 1.9, 4.75],
  ];
  for (const [rad, h, y] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), needleMat);
    cone.position.y = y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Light for a sun at any height, blended from the presets */
function getStudyLight(elevation: number): (typeof SUN_CONFIG)[SunPreset] {
  const stops: [number, SunPreset][] = [[-5, 'dusk'], [4, 'golden'], [28, 'noon']];
  const next = elevation < stops[1][0] ? 1 : 2;
  const [e0, p0] = stops[next - 1];
  const [e1, p1] = stops[next];
  const a = SUN_CONFIG[p0];
  const b = SUN_CONFIG[p1];
  const t = Math.min(1, Math.max(0, (elevation - e0) / (e1 - e0)));
  const mix = (x: number, y: number) => x + (y - x) * t;
  const blend = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), t).getHex();
  return {
    ...b,
    sky: blend(a.sky, b.sky),
    fog: blend(a.fog, b.fog),
    sunColor: blend(a.sunColor, b.sunColor),
    sunIntensity: elevation <= 0 ? 0 : mix(a.sunIntensity, b.sunIntensity) * 1.7 * Math.min(1, elevation / 4),
    hemiSky: blend(a.hemiSky, b.hemiSky),
    hemiGround: blend(a.hemiGround, b.hemiGround),
    // Less light from around, so that the shadows are easy to read
    hemiIntensity: mix(a.hemiIntensity, b.hemiIntensity) * 0.55,
    interiorGlow: mix(a.interiorGlow, b.interiorGlow),
    reflections: mix(a.reflections, b.reflections) * 0.38,
  };
}

const GROUND_RADIUS = 115;

// Module-level scratch vectors to avoid GC in animation/render transitions
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

export const HouseViewer3D = forwardRef<HouseViewer3DHandle, HouseViewer3DProps>(
  function HouseViewer3D({ project, onChangeFacade, onChangeRoof, onWalk }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const groundRef = useRef<THREE.Mesh | null>(null);
    const houseGroupRef = useRef<THREE.Group | null>(null);
    const roofGroupRef = useRef<THREE.Group | null>(null);
    const floor2GroupRef = useRef<THREE.Group | null>(null);
    const envTreesGroupRef = useRef<THREE.Group | null>(null);
    const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
    const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
    /** How brightly windows and pool shine at the chosen time */
    const glowRef = useRef(SUN_CONFIG.noon.interiorGlow);
    const windowGlowMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
    const requestRenderRef = useRef<() => void>(() => {});
    const isSoftwareGlRef = useRef(false);
    const cameraTransitionRef = useRef<{ active: boolean }>({ active: false });
    const hasCenteredRef = useRef(false);
    const cutawayTargetRef = useRef(0);
    const cutawayCurrentRef = useRef(0);
    const glassTargetRef = useRef(0);
    const glassCurrentRef = useRef(0);
    const glassPanelsRef = useRef<{ wall: GlassWall; panels: THREE.Group[] }[]>([]);
    const boundsCenterRef = useRef<{ cx: number; cz: number; size: number }>({
      cx: 8,
      cz: 5,
      size: 16,
    });

    const [sunPreset, setSunPreset] = useState<SunPreset>('noon');
    /** Sun study: a day and a time on the clock, instead of one of the presets */
    const [study, setStudy] = useState<{ season: Season; clock: number } | null>(null);
    /** Walking around at eye level, instead of looking at the model from outside */
    const [walking, setWalking] = useState(false);
    const [walkMap, setWalkMap] = useState<WalkMap | null>(null);
    const [walkPlace, setWalkPlace] = useState<WalkPlace | undefined>();
    const [walkDoor, setWalkDoor] = useState<{ door: WalkDoor; open: boolean } | undefined>();
    /** What someone who walks around looks at, and which state it is in or on its way to */
    const [walkThing, setWalkThing] = useState<{ thing: WalkThing; value: number } | undefined>();
    const [look, setLook] = useState(loadLook);
    const [walkHint, setWalkHint] = useState(true);
    const walkRef = useRef<WalkControls | null>(null);
    /** Standard furniture of rooms without furniture of their own, as solid boxes */
    const roomBlocksRef = useRef<Block[]>([]);
    // Sun shading is rolled up until it is asked for
    const [shadesDown, setShadesDown] = useState(false);
    const shadesDownRef = useRef(false);
    const shadesRef = useRef<THREE.Object3D[]>([]);
    /** Pocket doors between the rooms: 0 closed, 1 inside the walls */
    const [innerDoorsOpen, setInnerDoorsOpen] = useState(false);
    /** Every door that can be opened, with its leaves. 0 is closed, 1 is open. */
    const doorsRef = useRef(new Map<string, { target: number; current: number; leaves: THREE.Object3D[] }>());
    /** Every light in the drawn house */
    const lampsRef = useRef<Lamp[]>([]);
    // What the switches for the whole house were last set to
    const [allLamps, setAllLamps] = useState(false);
    const [allCovers, setAllCovers] = useState(false);
    const [glassPct, setGlassPct] = useState(0); // 0 = closed glass wall, 100 = fully open
    const [cutawayPct, setCutawayPct] = useState(0); // 0 = closed roof, 100 = roof lifted
    const [storyFilter, setStoryFilter] = useState<'all' | 1 | 2>('all');
    const [showRoof, setShowRoof] = useState(true);
    const showRoofRef = useRef(true);
    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [contextLost, setContextLost] = useState(false);

    const twoStory = hasSecondFloor(project);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      },
    }));

    // 1. Initialize WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      isSoftwareGlRef.current = isSoftwareGl;

      const scene = new THREE.Scene();
      const sunInit = SUN_CONFIG.noon;
      scene.background = new THREE.Color(sunInit.sky);
      scene.fog = new THREE.Fog(sunInit.fog, 42, 115);

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 560;

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 220);
      camera.position.set(22, 15, 24);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.appendChild(renderer.domElement);

      // Studio environment reflections (PMREM)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // Lighting rig
      const hemi = new THREE.HemisphereLight(
        sunInit.hemiSky,
        sunInit.hemiGround,
        sunInit.hemiIntensity
      );
      hemi.position.set(0, 40, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(sunInit.sunColor, sunInit.sunIntensity);
      keyLight.position.set(...sunInit.sunPos);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 90;
      const d = 30;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
      scene.add(keyLight, keyLight.target);

      const rimLight = new THREE.DirectionalLight(0xd2e2f7, 0.5);
      rimLight.position.set(-20, 12, -24);
      scene.add(rimLight);

      // Continuous lawn ground plane fading to horizon fog
      const grassTex = createGrassTexture(renderer.capabilities.getMaxAnisotropy());
      const groundMat = new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.94,
        metalness: 0.0,
      });
      const ground = new THREE.Mesh(buildGround(GROUND_RADIUS, []), groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.02;
      ground.receiveShadow = true;
      scene.add(ground);
      groundRef.current = ground;

      // Subtle architectural contact shadow plane under house area
      const houseGroup = new THREE.Group();
      scene.add(houseGroup);
      const envTreesGroup = new THREE.Group();
      scene.add(envTreesGroup);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI / 2 - 0.06;
      controls.minDistance = 0.6;
      controls.maxDistance = 90;
      controls.target.set(8, 1.5, 5);

      sceneRef.current = scene;
      cameraRef.current = camera;
      rendererRef.current = renderer;
      controlsRef.current = controls;
      houseGroupRef.current = houseGroup;
      envTreesGroupRef.current = envTreesGroup;
      keyLightRef.current = keyLight;
      hemiLightRef.current = hemi;

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) return;
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;

          // Smooth roof cutaway damping
          const diffCut = cutawayTargetRef.current - cutawayCurrentRef.current;
          if (Math.abs(diffCut) > 0.005) {
            cutawayCurrentRef.current = THREE.MathUtils.lerp(
              cutawayCurrentRef.current,
              cutawayTargetRef.current,
              isSoftwareGl ? 1 : 0.14
            );
            if (roofGroupRef.current) {
              roofGroupRef.current.position.y = cutawayCurrentRef.current * 5.2;
              roofGroupRef.current.visible =
                showRoofRef.current && cutawayCurrentRef.current < 0.96;
            }
            renderDirty = true;
          } else {
            cutawayCurrentRef.current = cutawayTargetRef.current;
            if (roofGroupRef.current) {
              roofGroupRef.current.position.y = cutawayCurrentRef.current * 5.2;
              roofGroupRef.current.visible =
                showRoofRef.current && cutawayCurrentRef.current < 0.96;
            }
          }

          // Glass panels sliding towards their new position
          const diffGlass = glassTargetRef.current - glassCurrentRef.current;
          if (diffGlass !== 0) {
            const settled = isSoftwareGl || Math.abs(diffGlass) < 0.003;
            glassCurrentRef.current = settled
              ? glassTargetRef.current
              : glassCurrentRef.current + Math.max(-0.02, Math.min(0.02, diffGlass * 0.16));
            for (const { wall, panels } of glassPanelsRef.current) {
              getGlassPanels(wall, glassCurrentRef.current).forEach((panel, i) => {
                panels[i].position.x = panel.x + panel.width / 2;
              });
            }
            if (!settled) renderDirty = true;
          }

          // Doors on their way open or shut
          for (const door of doorsRef.current.values()) {
            const diff = door.target - door.current;
            if (diff === 0) continue;
            const settled = isSoftwareGl || Math.abs(diff) < 0.003;
            door.current = settled ? door.target : door.current + Math.max(-0.03, Math.min(0.03, diff * 0.16));
            for (const leaf of door.leaves) moveDoor(leaf, door.current);
            if (!settled) renderDirty = true;
          }

          // Smooth camera preset transition
          if (cameraTransitionRef.current.active && !walkRef.current) {
            const distP = camera.position.distanceTo(_camTargetPos);
            const distT = controls.target.distanceTo(_camTargetLook);
            if (distP > 0.12 || distT > 0.08) {
              const alpha = isSoftwareGl ? 1 : 0.12;
              camera.position.lerp(_camTargetPos, alpha);
              controls.target.lerp(_camTargetLook, alpha);
              renderDirty = true;
            } else {
              camera.position.copy(_camTargetPos);
              controls.target.copy(_camTargetLook);
              cameraTransitionRef.current.active = false;
            }
          }

          if (walkRef.current) {
            if (walkRef.current.update(performance.now())) renderDirty = true;
            camera.getWorldDirection(controls.target).add(camera.position);
          } else {
            controls.update();
          }
          if (scene.fog instanceof THREE.Fog) {
            // Haze belongs to the horizon; on a phone the camera stands far off and the house must stay clear
            const distance = camera.position.distanceTo(controls.target);
            scene.fog.near = Math.max(42, distance * 1.25);
            scene.fog.far = scene.fog.near + 73;
          }
          clearView(houseGroup, camera.position, controls.target);
          const levelOf = (id: string) => doorsRef.current.get(id)?.current ?? 0;
          shineLamps(lampsRef.current, levelOf, camera.position);
          // Seen from outside, the windows shine with the lamps behind them
          const share = lampsRef.current.reduce((sum, l) => sum + levelOf(l.id), 0) / (lampsRef.current.length || 1);
          for (const m of windowGlowMatsRef.current) {
            m.emissiveIntensity = glowRef.current * (m.name === POOL_WATER ? 1 : walkRef.current ? 0 : share);
          }
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      requestRenderRef.current = requestRender;

      controls.addEventListener('start', () => {
        cameraTransitionRef.current.active = false;
      });
      controls.addEventListener('change', () => requestRender());

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const handleResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 560;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        if (houseGroupRef.current) disposeGroup(houseGroupRef.current);
        if (envTreesGroupRef.current) disposeGroup(envTreesGroupRef.current);
        groundMat.map?.dispose();
        groundMat.dispose();
        ground.geometry.dispose();
        envTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // 2. Rebuild house 3D geometry whenever project or story filter changes
    useEffect(() => {
      const renderer = rendererRef.current;
      const houseGroup = houseGroupRef.current;
      const treesGroup = envTreesGroupRef.current;
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      if (!renderer || !houseGroup || !treesGroup || !controls || !camera) return;

      disposeGroup(houseGroup);
      disposeGroup(treesGroup);
      windowGlowMatsRef.current = [];
      roomBlocksRef.current = [];

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const facadeTex = createFacadeTexture(project.facadeMaterial, maxAniso);
      const roofTex = createRoofTexture(project.roofColor, maxAniso);
      const deckTex = createDeckTexture(maxAniso);

      const extWallMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        roughness: project.facadeMaterial === 'plaster' ? 0.92 : 0.78,
        metalness: 0.02,
      });
      const intWallMat = new THREE.MeshStandardMaterial({
        color: 0xf0eee9,
        roughness: 0.9,
      });
      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0x9ca1a7,
        roughness: 0.92,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: project.trimColor,
        roughness: 0.65,
        metalness: 0.08,
      });
      const roofMat = new THREE.MeshStandardMaterial({
        map: roofTex,
        roughness: 0.45,
        metalness: 0.42,
      });
      const deckMat = new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.85,
      });
      // Boards of the same size on every ground-level deck, whatever shape it has
      const outdoorDeckTex = createDeckTexture(maxAniso);
      outdoorDeckTex.repeat.set(1 / 1.7, 1 / 1.7);
      const screenMat = createScreenMaterial();
      const outdoorDeckMat = new THREE.MeshStandardMaterial({ map: outdoorDeckTex, color: 0xc2a88c, roughness: 0.8 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xaecae0,
        metalness: 0.08,
        roughness: 0.12,
        transparent: true,
        opacity: 0.62,
        emissive: 0xffd599,
        emissiveIntensity: glowRef.current,
      });
      windowGlowMatsRef.current.push(glassMat);

      const doorMat = new THREE.MeshStandardMaterial({
        color: 0x3b4048,
        roughness: 0.52,
        metalness: 0.18,
      });
      const furnitureMat = new THREE.MeshStandardMaterial({
        color: 0xd8d3ca,
        roughness: 0.86,
      });
      const accentFurnMat = new THREE.MeshStandardMaterial({
        color: 0x6f7c8a,
        roughness: 0.88,
      });
      const woodFurnMat = new THREE.MeshStandardMaterial({
        color: 0xa6825b,
        roughness: 0.72,
      });
      const intCasingMat = new THREE.MeshStandardMaterial({
        color: 0xe6e2da,
        roughness: 0.65,
      });
      const innerDoorLeafMat = new THREE.MeshStandardMaterial({
        color: 0xcab89e,
        roughness: 0.58,
      });
      const frontDoorWoodMat = new THREE.MeshStandardMaterial({
        color: 0x8f6b48,
        roughness: 0.52,
      });
      const handleMat = new THREE.MeshStandardMaterial({
        color: 0xcab082,
        metalness: 0.85,
        roughness: 0.26,
      });
      const porcelainMat = new THREE.MeshStandardMaterial({
        color: 0xf4f5f6,
        roughness: 0.25,
      });
      const applianceMat = new THREE.MeshStandardMaterial({
        color: 0xedeff2,
        roughness: 0.35,
      });

      const soffitMat = new THREE.MeshStandardMaterial({
        color: 0xe4d6c0,
        roughness: 0.82,
      });
      const furniture: FurnitureMaterials = {
        linen: furnitureMat,
        accent: accentFurnMat,
        wood: woodFurnMat,
        dark: trimMat,
        rug: new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.96 }),
      };

      const floorMats: Record<string, THREE.MeshStandardMaterial> = {};
      const getFloorMat = (finish: HouseProject['rooms'][number]['floorFinish']) => {
        if (!floorMats[finish]) {
          floorMats[finish] = new THREE.MeshStandardMaterial({
            map: createFloorTexture(finish, maxAniso),
            roughness: finish === 'tile' || finish === 'stone' ? 0.55 : 0.75,
          });
        }
        return floorMats[finish];
      };

      const f1Rooms = getFloorRooms(project, 1);
      const f2Rooms = getFloorRooms(project, 2);
      const allBounds = getBounds(f1Rooms, project.terraces);
      const houseBounds = getBounds(f1Rooms);
      const cx = (houseBounds.minX + houseBounds.maxX) / 2;
      const cz = (houseBounds.minY + houseBounds.maxY) / 2;
      const houseSpan = Math.max(allBounds.width, allBounds.depth);
      boundsCenterRef.current = { cx, cz, size: houseSpan };

      const plinthH = PLINTH_H;
      const wallThick = WALL_THICK;
      const innerThick = 0.12;
      const floorSlabH = FLOOR_SLAB_H;
      const ceilingH = project.ceilingHeight;

      // Panes with a real opening behind them
      const clearGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0xcfe2ee,
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      // Windows you see through, still lit from inside in the evening
      const windowGlassMat = clearGlassMat.clone();
      // Clear glass shows little of its own light, so it needs more
      windowGlassMat.emissive.set(0xffd599).multiplyScalar(2.4);
      windowGlassMat.emissiveIntensity = glowRef.current;
      windowGlowMatsRef.current.push(windowGlassMat);
      const railMat = new THREE.MeshPhysicalMaterial({
        color: 0xc2d8e8,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.42,
      });

      /** Light plasterboard on the inside of an exterior wall, just proud of the cladding box */
      const addLining = (
        side: WallSide,
        coord: number,
        from: number,
        to: number,
        y0: number,
        height: number,
        target: THREE.Group
      ) => {
        const horizontal = side === 'north' || side === 'south';
        const inward = side === 'north' || side === 'west' ? 1 : -1;
        const c = coord + inward * (wallThick / 2 + 0.005);
        const panel = new THREE.Mesh(
          horizontal
            ? new THREE.BoxGeometry(to - from, height, 0.02)
            : new THREE.BoxGeometry(0.02, height, to - from),
          intWallMat
        );
        panel.position.set(
          horizontal ? (from + to) / 2 : c,
          y0 + height / 2,
          horizontal ? c : (from + to) / 2
        );
        panel.receiveShadow = true;
        target.add(panel);
      };

      // Inner walls of the top storey go on up to the underside of a gable roof
      const topFloor = f2Rooms.length > 0 ? 2 : 1;
      const wallsToRoof: { horizontal: boolean; coord: number; from: number; to: number; thick: number }[] = [];
      const partsInRoof: THREE.Object3D[] = [];
      const continueToRoof = (room: HouseProject['rooms'][number], side: WallSide, thick: number) => {
        if (room.floor !== topFloor || project.roofType !== 'gable') return;
        const horizontal = side === 'north' || side === 'south';
        const edgeOf = (r: typeof room, s: WallSide) =>
          s === 'north' ? r.y : s === 'south' ? r.y + r.depth : s === 'west' ? r.x : r.x + r.width;
        const spanOf = (r: typeof room) => (horizontal ? [r.x, r.x + r.width] : [r.y, r.y + r.depth]);
        const coord = edgeOf(room, side);
        const [start, end] = spanOf(room);
        for (const other of getShellRooms(project)) {
          if (other.id === room.id || Math.abs(edgeOf(other, OPPOSITE_SIDE[side]) - coord) > 0.08) continue;
          const [o0, o1] = spanOf(other);
          // The same wall also belongs to the room on its other side
          const drawn = wallsToRoof
            .filter((w) => w.horizontal === horizontal && Math.abs(w.coord - coord) < 0.08)
            .sort((a, b) => a.from - b.from);
          let from = Math.max(start, o0);
          const to = Math.min(end, o1);
          const add = (a: number, b: number) => {
            if (b > a + 0.05) wallsToRoof.push({ horizontal, coord, from: a - 0.02, to: b + 0.02, thick });
          };
          for (const w of drawn) {
            if (w.to <= from || w.from >= to) continue;
            add(from, w.from);
            from = Math.max(from, w.to);
          }
          add(from, to);
        }
      };

      const buildFloor = (rooms: HouseProject['rooms'], baseY: number, target: THREE.Group) => {
        const placed: PlacedFurnishing[] = rooms.flatMap(getFurnishings);
        // Shelves that go up to the ceiling follow the open roof on the top storey
        const isOpen = (f: PlacedFurnishing) => f.kind === 'library' && rooms[0].floor === topFloor && project.roofType === 'gable';
        const standard = placed.filter((f) => !isOpen(f));
        // Lamps under a sloping roof hang from it
        const underRoof =
          rooms[0]?.floor === topFloor && project.roofType === 'gable'
            ? (f: PlacedFurnishing) =>
                Math.max(ceilingH, getRoofHeightAt(getRoofModel(project), 'gable', f.x, f.y) - 0.17 - baseY - 0.027)
            : undefined;
        if (standard.length > 0) {
          target.add(buildFurnishings(standard, baseY + 0.027, ceilingH - 0.03, getRoomLevel(rooms[0].floor), underRoof));
        }
        for (const f of placed.filter(isOpen)) {
          const model = getRoofModel(project);
          const { w, d } = getFootprint(f);
          const under = Math.min(
            ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => getRoofHeightAt(model, 'gable', f.x + (sx * w) / 2, f.y + (sy * d) / 2)))
          );
          const library = buildTallLibrary(f, baseY + 0.027, under - 0.17 - baseY, ceilingH - 0.03);
          target.add(library.lower);
          partsInRoof.push(library.upper);
        }
        for (const room of rooms) {
          // Floor slab + interior finish
          const slabY = baseY === plinthH ? plinthH / 2 : baseY - floorSlabH / 2;
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(
              room.width,
              baseY === plinthH ? plinthH : floorSlabH,
              room.depth
            ),
            plinthMat
          );
          slab.position.set(room.x + room.width / 2, slabY, room.y + room.depth / 2);
          slab.castShadow = true;
          slab.receiveShadow = true;
          target.add(slab);

          // Floor top surface slightly offset on Y to prevent Z-fighting
          const fSurf = new THREE.Mesh(
            new THREE.PlaneGeometry(room.width, room.depth),
            getFloorMat(room.floorFinish)
          );
          fSurf.rotation.x = -Math.PI / 2;
          fSurf.position.set(room.x + room.width / 2, baseY + 0.025, room.y + room.depth / 2);
          fSurf.receiveShadow = true;
          target.add(fSurf);

          // White ceiling under the upper floor, seen from the rooms below
          if (room.floor === 2 && storyFilter === 'all') {
            const ceiling = new THREE.Mesh(
              new THREE.PlaneGeometry(room.width, room.depth),
              intWallMat
            );
            ceiling.rotation.x = Math.PI / 2;
            ceiling.position.set(
              room.x + room.width / 2,
              baseY - floorSlabH - 0.004,
              room.y + room.depth / 2
            );
            target.add(ceiling);
          }

          const before = target.children.length;
          // Interior furniture & fixtures positioned clear of doors & windows
          // A TV wall brings its own sofa, placed further down
          if (room.furniture) {
            // Furnished piece by piece, added for the whole floor above
          } else if (room.type === 'living' && getRoomMediaWalls(project, room).length === 0) {
            const isMainLiving = room.width >= 4.8 && room.depth >= 5.5;
            const sofaX = isMainLiving ? room.x + 1.5 : room.x + room.width / 2;
            const sofaZ = isMainLiving ? room.y + room.depth * 0.72 : room.y + room.depth * 0.54;
            const sofaW = Math.min(2.4, room.width * 0.5);
            const placeFurniture = (piece: THREE.Group, x: number, z: number) => {
              piece.position.set(x, baseY + 0.027, z);
              target.add(piece);
            };
            placeFurniture(buildRug(sofaW + 0.5, 2.2, furniture), sofaX, sofaZ - 0.55);
            placeFurniture(buildSofa(sofaW, furniture), sofaX, sofaZ);
            placeFurniture(buildTable(1.1, 0.6, 0.4, furniture), sofaX, sofaZ - 1.0);
          } else if (room.type === 'master') {
            // King bed against serene west wall clear of west window & SE corner door
            const bedZ = room.y + room.depth - 1.55;
            const bed = buildBed(2.0, 1.85, furniture);
            bed.position.set(room.x + 1.2, baseY + 0.027, bedZ);
            target.add(bed);
            const headboard = new THREE.Mesh(
              new THREE.BoxGeometry(0.12, 1.08, 1.95),
              woodFurnMat
            );
            headboard.position.set(room.x + 0.16, baseY + 0.56, bedZ);
            target.add(headboard);
            for (const nz of [bedZ - 1.12, bedZ + 1.12]) {
              const ns = new THREE.Mesh(
                new THREE.BoxGeometry(0.42, 0.48, 0.36),
                woodFurnMat
              );
              ns.position.set(room.x + 0.35, baseY + 0.26, nz);
              target.add(ns);
            }
            if (room.depth > 4.2) {
              const chair = new THREE.Mesh(
                new THREE.CylinderGeometry(0.36, 0.34, 0.58, 14),
                accentFurnMat
              );
              chair.position.set(room.x + room.width - 0.85, baseY + 0.32, room.y + 0.85);
              target.add(chair);
            }
          } else if (room.type === 'bedroom') {
            const hasNorthDoor = room.openings.some((o) => o.side === 'north' && (o.type === 'door' || o.type === 'pocket-door'));
            const hasNorthWin = room.openings.some((o) => o.side === 'north' && o.type === 'window');
            const hasEastWin = room.openings.some((o) => o.side === 'east' && o.type === 'window');
            if ((hasNorthDoor && hasEastWin) || (!hasNorthDoor && hasNorthWin)) {
              const bed = buildBed(2.0, 1.2, furniture);
              bed.position.set(room.x + 1.15, baseY + 0.027, room.y + room.depth - 0.78);
              target.add(bed);
            } else if (!hasNorthDoor && !hasNorthWin) {
              const bed = buildBed(2.0, 1.2, furniture);
              bed.position.set(room.x + 1.15, baseY + 0.027, room.y + 0.78);
              target.add(bed);
            } else {
              const bed = buildBed(Math.min(1.95, room.depth * 0.62), 1.2, furniture);
              bed.rotation.y = Math.PI / 2;
              bed.position.set(room.x + room.width - 0.85, baseY + 0.027, room.y + room.depth - 1.08);
              target.add(bed);
            }
          } else if (room.type === 'kitchen') {
            // South-wall kitchen cabinetry so north sliding door stays 100% open!
            const counter = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(1.2, room.width - 0.6), 0.9, 0.65),
              furnitureMat
            );
            counter.position.set(room.x + room.width / 2, baseY + 0.47, room.y + room.depth - 0.45);
            counter.castShadow = true;
            target.add(counter);
            if (room.depth > 3.5) {
              const island = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(2.6, room.width * 0.56), 0.9, 0.9),
                woodFurnMat
              );
              island.position.set(room.x + room.width / 2, baseY + 0.47, room.y + room.depth - 2.25);
              island.castShadow = true;
              target.add(island);
              const islandTop = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(2.6, room.width * 0.56) + 0.08, 0.04, 0.98),
                furnitureMat
              );
              islandTop.position.set(room.x + room.width / 2, baseY + 0.94, room.y + room.depth - 2.25);
              target.add(islandTop);
              for (const off of [-0.7, 0, 0.7]) {
                const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.66, 16), trimMat);
                stool.position.set(
                  room.x + room.width / 2 + off,
                  baseY + 0.36,
                  room.y + room.depth - 2.98
                );
                target.add(stool);
              }
            }
            const worktop = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(1.2, room.width - 0.6) + 0.02, 0.04, 0.68),
              woodFurnMat
            );
            worktop.position.set(room.x + room.width / 2, baseY + 0.94, room.y + room.depth - 0.46);
            target.add(worktop);
            const hob = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.012, 0.5), trimMat);
            hob.position.set(room.x + room.width * 0.3, baseY + 0.967, room.y + room.depth - 0.46);
            target.add(hob);
            if (hasDiningArea(room)) {
              const set = getDiningSet(room);
              const dining = buildDiningSet(set, furniture);
              dining.position.set(room.x + set.x, baseY + 0.027, room.y + set.y);
              target.add(dining);
            }
          } else if (room.type === 'sauna') {
            // Warm aspen benches along south wall facing north glass window
            const upperBench = new THREE.Mesh(
              new THREE.BoxGeometry(room.width - 0.3, 0.12, 0.55),
              woodFurnMat
            );
            upperBench.position.set(room.x + room.width / 2, baseY + 0.95, room.y + room.depth - 0.42);
            target.add(upperBench);
            const lowerBench = new THREE.Mesh(
              new THREE.BoxGeometry(room.width - 0.3, 0.12, 0.48),
              woodFurnMat
            );
            lowerBench.position.set(room.x + room.width / 2, baseY + 0.52, room.y + room.depth - 0.85);
            target.add(lowerBench);
            const stove = new THREE.Mesh(
              new THREE.CylinderGeometry(0.24, 0.24, 0.85, 16),
              trimMat
            );
            stove.position.set(room.x + room.width - 0.45, baseY + 0.44, room.y + 0.48);
            target.add(stove);
          } else if (room.type === 'storage' && room.name.toLowerCase().includes('walk-in')) {
            const isVertical = room.depth > room.width;
            if (isVertical) {
              // West wall wardrobe split cleanly around west daylight window
              const wTop = new THREE.Mesh(
                new THREE.BoxGeometry(0.56, 2.2, room.depth * 0.33),
                furnitureMat
              );
              wTop.position.set(room.x + 0.34, baseY + 1.12, room.y + room.depth * 0.19);
              target.add(wTop);
              const wBot = new THREE.Mesh(
                new THREE.BoxGeometry(0.56, 2.2, room.depth * 0.3),
                furnitureMat
              );
              wBot.position.set(room.x + 0.34, baseY + 1.12, room.y + room.depth * 0.8);
              target.add(wBot);
              // Continuous east wall wardrobe stopping cleanly south of Master corner door
              const eBank = new THREE.Mesh(
                new THREE.BoxGeometry(0.56, 2.2, room.depth * 0.64),
                furnitureMat
              );
              eBank.position.set(room.x + room.width - 0.34, baseY + 1.12, room.y + room.depth * 0.63);
              target.add(eBank);
              // Cozy dressing pouf near south window
              const pouf = new THREE.Mesh(
                new THREE.CylinderGeometry(0.28, 0.28, 0.42, 16),
                accentFurnMat
              );
              pouf.position.set(room.x + room.width * 0.5, baseY + 0.23, room.y + room.depth - 0.85);
              target.add(pouf);
            } else {
              for (const sideX of [room.x + 0.9, room.x + room.width - 0.9]) {
                const ward = new THREE.Mesh(
                  new THREE.BoxGeometry(1.5, 2.2, room.depth - 0.3),
                  furnitureMat
                );
                ward.position.set(sideX, baseY + 1.12, room.y + room.depth / 2);
                target.add(ward);
              }
            }
          } else if (room.type === 'bathroom' || room.type === 'wc') {
            const hasNorthSlide =
              room.type === 'bathroom' &&
              room.openings.some((o) => o.side === 'north' && o.type === 'sliding-door');
            if (hasNorthSlide) {
              // Spa master bath: walk-in glass shower NE, double vanity SW, WC SE
              const vanity = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(1.55, room.width * 0.38), 0.84, 0.48),
                furnitureMat
              );
              vanity.position.set(room.x + 0.95, baseY + 0.44, room.y + room.depth - 0.38);
              target.add(vanity);
              const wcBowl = new THREE.Mesh(
                new THREE.BoxGeometry(0.38, 0.44, 0.55),
                porcelainMat
              );
              wcBowl.position.set(room.x + room.width * 0.68, baseY + 0.24, room.y + room.depth - 0.46);
              target.add(wcBowl);
              const showerGlass = new THREE.Mesh(
                new THREE.BoxGeometry(0.04, 2.05, 0.94),
                railMat
              );
              showerGlass.position.set(room.x + room.width - 0.96, baseY + 1.03, room.y + 0.52);
              target.add(showerGlass);
            } else {
              const vanity = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(1.0, room.width * 0.4), 0.82, 0.46),
                furnitureMat
              );
              vanity.position.set(room.x + room.width / 2, baseY + 0.43, room.y + room.depth - 0.38);
              target.add(vanity);
              const wcBowl = new THREE.Mesh(
                new THREE.BoxGeometry(0.38, 0.44, 0.55),
                porcelainMat
              );
              wcBowl.position.set(room.x + room.width - 0.42, baseY + 0.24, room.y + room.depth - 0.45);
              target.add(wcBowl);
              if (room.type === 'bathroom') {
                const showerGlass = new THREE.Mesh(
                  new THREE.BoxGeometry(0.04, 2.0, 0.88),
                  railMat
                );
                showerGlass.position.set(room.x + 0.92, baseY + 1.0, room.y + room.depth - 0.56);
                target.add(showerGlass);
              }
            }
          } else if (room.type === 'laundry') {
            for (const ox of [0.48, 1.14]) {
              const app = new THREE.Mesh(
                new THREE.BoxGeometry(0.6, 0.88, 0.6),
                applianceMat
              );
              app.position.set(room.x + ox, baseY + 0.46, room.y + 0.44);
              target.add(app);
            }
            const techCabinet = new THREE.Mesh(
              new THREE.BoxGeometry(0.65, 1.95, 0.62),
              trimMat
            );
            techCabinet.position.set(room.x + 2.35, baseY + 0.99, room.y + 0.44);
            target.add(techCabinet);
          } else if (room.type === 'dining') {
            const dtable = new THREE.Mesh(
              new THREE.BoxGeometry(Math.min(2.0, room.width * 0.6), 0.76, 0.95),
              woodFurnMat
            );
            dtable.position.set(room.x + room.width / 2, baseY + 0.4, room.y + room.depth / 2);
            target.add(dtable);
          } else if (room.type === 'office') {
            if (room.width >= 4.5) {
              const bookColors = [0x274c77, 0x8c2f26, 0x5c7c57, 0xd8c8ae, 0x3b4048, 0xb88b5a];
              const bookMats = bookColors.map(
                (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 })
              );
              const shelfMat = woodFurnMat;

              // West wall full-height library bookcase + colorful book rows
              const wShelf = new THREE.Mesh(
                new THREE.BoxGeometry(0.36, 2.25, room.depth - 0.2),
                shelfMat
              );
              wShelf.position.set(room.x + 0.24, baseY + 1.13, room.y + room.depth / 2);
              wShelf.castShadow = true;
              target.add(wShelf);
              for (let s = 0; s < 4; s++) {
                const rowY = baseY + 0.55 + s * 0.44;
                for (let b = 0; b < 5; b++) {
                  const book = new THREE.Mesh(
                    new THREE.BoxGeometry(0.24, 0.26, 0.28),
                    bookMats[(s * 5 + b) % bookMats.length]
                  );
                  book.position.set(
                    room.x + 0.34,
                    rowY,
                    room.y + 0.34 + b * 0.38
                  );
                  target.add(book);
                }
              }

              // North wall library bookcase (east of door, scales cleanly with room width)
              const nStartX = Math.min(room.width - 1.2, 2.5);
              const nStart = room.x + nStartX;
              const nLen = Math.max(1.1, room.width - nStartX - 0.15);
              const nShelf = new THREE.Mesh(
                new THREE.BoxGeometry(nLen, 2.25, 0.36),
                shelfMat
              );
              nShelf.position.set(nStart + nLen / 2, baseY + 1.13, room.y + 0.24);
              nShelf.castShadow = true;
              target.add(nShelf);
              for (let s = 0; s < 4; s++) {
                const rowY = baseY + 0.55 + s * 0.44;
                const count = Math.max(4, Math.floor(nLen / 0.46));
                for (let b = 0; b < count; b++) {
                  const book = new THREE.Mesh(
                    new THREE.BoxGeometry(0.32, 0.26, 0.24),
                    bookMats[(s * 7 + b + 2) % bookMats.length]
                  );
                  book.position.set(
                    nStart + 0.25 + b * ((nLen - 0.5) / Math.max(1, count - 1)),
                    rowY,
                    room.y + 0.34
                  );
                  target.add(book);
                }
              }

              // Cozy SW reading lounge: rug + 2 armchairs + round oak side table
              const loungeW = Math.min(1.7, room.width * 0.32);
              const loungeCx = room.x + 0.46 + loungeW / 2;
              const rug = new THREE.Mesh(
                new THREE.BoxGeometry(loungeW, 0.025, 0.96),
                new THREE.MeshStandardMaterial({ color: 0xcfc8bc, roughness: 0.95 })
              );
              rug.position.set(loungeCx, baseY + 0.038, room.y + room.depth - 0.6);
              target.add(rug);

              const armOff = Math.min(0.48, loungeW * 0.29);
              for (const cxOff of [loungeCx - armOff, loungeCx + armOff]) {
                const seat = new THREE.Mesh(
                  new THREE.BoxGeometry(0.58, 0.42, 0.58),
                  accentFurnMat
                );
                seat.position.set(cxOff, baseY + 0.24, room.y + room.depth - 0.58);
                seat.castShadow = true;
                target.add(seat);
                const back = new THREE.Mesh(
                  new THREE.BoxGeometry(0.58, 0.38, 0.14),
                  accentFurnMat
                );
                back.position.set(cxOff, baseY + 0.56, room.y + room.depth - 0.34);
                target.add(back);
              }
              const sideTbl = new THREE.Mesh(
                new THREE.CylinderGeometry(0.2, 0.2, 0.46, 14),
                woodFurnMat
              );
              sideTbl.position.set(loungeCx, baseY + 0.26, room.y + room.depth - 0.46);
              target.add(sideTbl);

              // Dual workstations along sunny south window wall scaled dynamically to room.width
              const deskW = Math.min(1.48, (room.width - 2.46) / 2);
              const dGap = 0.1;
              const d1Cx = room.x + room.width - 0.12 - deskW / 2 - deskW - dGap;
              const d2Cx = room.x + room.width - 0.12 - deskW / 2;
              for (const dxPos of [d1Cx, d2Cx]) {
                const desk = new THREE.Mesh(
                  new THREE.BoxGeometry(deskW, 0.06, 0.6),
                  woodFurnMat
                );
                desk.position.set(dxPos, baseY + 0.74, room.y + room.depth - 0.4);
                desk.castShadow = true;
                target.add(desk);
                // Legs
                for (const lx of [-(deskW / 2 - 0.08), deskW / 2 - 0.08]) {
                  const leg = new THREE.Mesh(
                    new THREE.BoxGeometry(0.05, 0.72, 0.52),
                    trimMat
                  );
                  leg.position.set(dxPos + lx, baseY + 0.38, room.y + room.depth - 0.4);
                  target.add(leg);
                }
                // Sleek monitor
                const monitor = new THREE.Mesh(
                  new THREE.BoxGeometry(Math.min(0.56, deskW * 0.42), 0.34, 0.04),
                  trimMat
                );
                monitor.position.set(dxPos, baseY + 0.99, room.y + room.depth - 0.2);
                target.add(monitor);
                // Ergonomic chair
                const chair = new THREE.Mesh(
                  new THREE.CylinderGeometry(0.24, 0.22, 0.48, 12),
                  accentFurnMat
                );
                chair.position.set(dxPos, baseY + 0.26, room.y + room.depth - 0.92);
                target.add(chair);
              }
            } else {
              const desk = new THREE.Mesh(
                new THREE.BoxGeometry(Math.min(1.6, room.width - 0.4), 0.74, 0.62),
                woodFurnMat
              );
              desk.position.set(room.x + room.width / 2, baseY + 0.39, room.y + 0.45);
              target.add(desk);
            }
          }

          for (const piece of target.children.slice(before)) {
            const { min, max } = new THREE.Box3().setFromObject(piece);
            roomBlocksRef.current.push({ x0: min.x, x1: max.x, y0: min.z, y1: max.z, z0: min.y, z1: max.y });
          }

          // Walls for all 4 sides
          const sides: ('north' | 'south' | 'east' | 'west')[] = [
            'north',
            'south',
            'east',
            'west',
          ];
          for (const side of sides) {
            if (room.openPlanSides?.includes(side)) {
              continue;
            }
            const isOpenRailing = room.openSides?.includes(side);
            if (isOpenRailing) {
              const rH = 1.05;
              const isHoriz = side === 'north' || side === 'south';
              // Stairs that arrive at the end of a railing leave a gap in it
              const [spanFrom, spanTo] = getRailingSpan(project, room, side);
              const spanLen = spanTo - spanFrom;
              const spanMid = (spanFrom + spanTo) / 2;
              const rx =
                side === 'west'
                  ? room.x + 0.05
                  : side === 'east'
                  ? room.x + room.width - 0.05
                  : spanMid;
              const rz =
                side === 'north'
                  ? room.y + 0.05
                  : side === 'south'
                  ? room.y + room.depth - 0.05
                  : spanMid;

              const glassRail = new THREE.Mesh(
                isHoriz
                  ? new THREE.BoxGeometry(spanLen, rH, 0.04)
                  : new THREE.BoxGeometry(0.04, rH, spanLen),
                railMat
              );
              glassRail.position.set(rx, baseY + rH / 2, rz);
              target.add(glassRail);

              const topCap = new THREE.Mesh(
                isHoriz
                  ? new THREE.BoxGeometry(spanLen + 0.04, 0.06, 0.08)
                  : new THREE.BoxGeometry(0.08, 0.06, spanLen + 0.04),
                trimMat
              );
              topCap.position.set(rx, baseY + rH, rz);
              target.add(topCap);

              const postCount = Math.max(2, Math.round(spanLen / 2.1));
              for (let p = 0; p <= postCount; p++) {
                const t = p / postCount;
                const post = new THREE.Mesh(
                  new THREE.BoxGeometry(0.06, rH, 0.06),
                  trimMat
                );
                if (isHoriz) {
                  post.position.set(spanFrom + t * spanLen, baseY + rH / 2, rz);
                } else {
                  post.position.set(rx, baseY + rH / 2, spanFrom + t * spanLen);
                }
                target.add(post);
              }
              continue;
            }

            if (room.glassWallSides?.includes(side)) {
              const isHorizGlass = side === 'north' || side === 'south';
              const spanLen = isHorizGlass ? room.width : room.depth;
              const sideDoors = room.openings
                .filter((o) => o.side === side && o.type === 'door')
                .sort((a, b) => a.offset - b.offset);
              const wallC =
                side === 'west'
                  ? room.x
                  : side === 'east'
                  ? room.x + room.width
                  : side === 'north'
                  ? room.y
                  : room.y + room.depth;
              const startC = isHorizGlass ? room.x : room.y;

              // Only draw physical geometry once when both adjacent rooms mark glassWallSides
              const otherGlassShare = rooms.some(
                (other) =>
                  other.id !== room.id &&
                  ((side === 'west' &&
                    other.glassWallSides?.includes('east') &&
                    Math.abs(other.x + other.width - wallC) < 0.08 &&
                    other.y < room.y + room.depth - 0.05 &&
                    other.y + other.depth > room.y + 0.05) ||
                    (side === 'north' &&
                      other.glassWallSides?.includes('south') &&
                      Math.abs(other.y + other.depth - wallC) < 0.08 &&
                      other.x < room.x + room.width - 0.05 &&
                      other.x + other.width > room.x + 0.05))
              );
              if (otherGlassShare && sideDoors.length === 0) {
                continue;
              }
              continueToRoof(room, side, innerThick);

              const saunaGlassMat = new THREE.MeshPhysicalMaterial({
                color: 0xdff2fa,
                roughness: 0.06,
                metalness: 0.05,
                transparent: true,
                opacity: 0.32,
                depthWrite: false,
              });
              const frameH = 0.05;
              const doorH = 2.12;
              const placeAt = (mesh: THREE.Mesh, posAlong: number, yCenter: number) => {
                mesh.position.set(
                  isHorizGlass ? startC + posAlong : wallC,
                  baseY + yCenter,
                  isHorizGlass ? wallC : startC + posAlong
                );
                target.add(mesh);
              };

              // Perimeter top & bottom slim black aluminum U-channels
              for (const yCh of [frameH / 2, ceilingH - frameH / 2]) {
                const ch = new THREE.Mesh(
                  isHorizGlass
                    ? new THREE.BoxGeometry(spanLen, frameH, 0.055)
                    : new THREE.BoxGeometry(0.055, frameH, spanLen),
                  trimMat
                );
                placeAt(ch, spanLen / 2, yCh);
              }
              // Vertical perimeter end posts
              for (const pEnd of [0.025, spanLen - 0.025]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, ceilingH, 0.05), trimMat);
                placeAt(post, pEnd, ceilingH / 2);
              }

              // Split glass wall cleanly around any glass door opening(s)
              let cur = 0;
              for (const dp of sideDoors) {
                const d0 = Math.max(0, dp.offset);
                const d1 = Math.min(spanLen, dp.offset + dp.width);
                if (d0 > cur + 0.04) {
                  const pLen = d0 - cur;
                  const glass = new THREE.Mesh(
                    isHorizGlass
                      ? new THREE.BoxGeometry(pLen, ceilingH - frameH * 2, 0.022)
                      : new THREE.BoxGeometry(0.022, ceilingH - frameH * 2, pLen),
                    saunaGlassMat
                  );
                  placeAt(glass, cur + pLen / 2, ceilingH / 2);
                }

                // Slim vertical jamb mullions flanking the frameless glass door
                for (const jPos of [d0, d1]) {
                  const jamb = new THREE.Mesh(
                    new THREE.BoxGeometry(0.048, ceilingH, 0.048),
                    trimMat
                  );
                  placeAt(jamb, jPos, ceilingH / 2);
                }
                // Slim transom rail above glass door + fixed glass transom above
                const transRail = new THREE.Mesh(
                  isHorizGlass
                    ? new THREE.BoxGeometry(d1 - d0, 0.042, 0.05)
                    : new THREE.BoxGeometry(0.05, 0.042, d1 - d0),
                  trimMat
                );
                placeAt(transRail, (d0 + d1) / 2, doorH + 0.02);
                if (ceilingH - doorH > 0.14) {
                  const tH = ceilingH - doorH - frameH - 0.04;
                  const transom = new THREE.Mesh(
                    isHorizGlass
                      ? new THREE.BoxGeometry(d1 - d0 - 0.04, tH, 0.022)
                      : new THREE.BoxGeometry(0.022, tH, d1 - d0 - 0.04),
                    saunaGlassMat
                  );
                  placeAt(transom, (d0 + d1) / 2, doorH + 0.04 + tH / 2);
                }

                // Frameless hinged tempered glass sauna door leaf
                const doorLen = Math.max(0.5, d1 - d0 - 0.06);
                const hinged = new THREE.Group();
                hinged.position.set(isHorizGlass ? startC + d0 + 0.03 : wallC, baseY, isHorizGlass ? wallC : startC + d0 + 0.03);
                // Local x runs from the hinges to the handle
                const turned = new THREE.Group();
                if (!isHorizGlass) turned.rotation.y = -Math.PI / 2;
                hinged.add(turned);
                target.add(hinged);
                const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorLen, doorH - 0.04, 0.024), saunaGlassMat);
                doorLeaf.position.set(doorLen / 2, doorH / 2, 0);
                turned.add(doorLeaf);
                // Always opens out of the room
                markDoor(hinged, { id: dp.id, swing: side === 'south' || side === 'west' ? -1.5 : 1.5 });

                // Two crisp black hinges
                for (const hy of [0.38, 1.72]) {
                  const hinge = new THREE.Mesh(
                    new THREE.BoxGeometry(0.048, 0.075, 0.048),
                    trimMat
                  );
                  placeAt(hinge, d0 + 0.03, hy);
                }

                // Signature Nordic vertical aspen wood pull handles on BOTH sides of sauna glass door
                for (const sign of [-1, 1] as const) {
                  const pull = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.022, 0.022, 0.42, 12),
                    woodFurnMat
                  );
                  pull.position.set(doorLen - 0.09, 1.04, sign * 0.055);
                  turned.add(pull);
                }

                cur = d1;
              }
              if (spanLen > cur + 0.04) {
                const pLen = spanLen - cur;
                const glass = new THREE.Mesh(
                  isHorizGlass
                    ? new THREE.BoxGeometry(pLen, ceilingH - frameH * 2, 0.022)
                    : new THREE.BoxGeometry(0.022, ceilingH - frameH * 2, pLen),
                  saunaGlassMat
                );
                placeAt(glass, cur + pLen / 2, ceilingH / 2);
              }
              continue;
            }

            // Walls towards a void or stairwell are indoors too
            const neighbours = room.floor === 2 ? getShellRooms(project) : rooms;
            const isExt = isExteriorSide(room, side, neighbours);
            const thick = isExt ? wallThick : innerThick;
            const mat = isExt ? extWallMat : intWallMat;
            const wallLen = side === 'north' || side === 'south' ? room.width : room.depth;

            // Detect arches and doors along this exact wall line across BOTH adjacent rooms so wall splits cleanly!
            const isHorizWall = side === 'north' || side === 'south';
            const wallCoord =
              side === 'west'
                ? room.x
                : side === 'east'
                ? room.x + room.width
                : side === 'north'
                ? room.y
                : room.y + room.depth;
            const segStart = isHorizWall ? room.x : room.y;
            const segEnd = segStart + wallLen;
            continueToRoof(room, side, thick);
            const archH = 2.25;

            // Holes in the wall: where along it, and their lower and upper edge
            const cuts: { from: number; to: number; y0: number; y1: number }[] = [];
            let hasWideOpening = false;
            for (const rr of rooms) {
              for (const ao of rr.openings) {
                if (ao.type === 'window' || ao.type === 'sliding-door') continue;
                const aSeg = getOpeningWorldSegment(rr, ao);
                if (aSeg.horizontal !== isHorizWall) continue;
                const aCoord = isHorizWall ? aSeg.y1 : aSeg.x1;
                if (Math.abs(aCoord - wallCoord) > 0.08) continue;
                const a0 = Math.max(segStart, isHorizWall ? Math.min(aSeg.x1, aSeg.x2) : Math.min(aSeg.y1, aSeg.y2));
                const a1 = Math.min(segEnd, isHorizWall ? Math.max(aSeg.x1, aSeg.x2) : Math.max(aSeg.y1, aSeg.y2));
                if (a1 <= a0 + 0.05) continue;
                if (ao.type === 'arch') hasWideOpening = true;
                cuts.push({ from: a0, to: a1, y0: 0, y1: ao.type === 'arch' ? archH : getOpeningHeights(ao).head });
              }
            }
            if (room.floor === 1) {
              for (const w of project.glassWalls ?? []) {
                if (w.facing !== side || Math.abs(w.y - wallCoord) > 0.08) continue;
                const a0 = Math.max(segStart, w.x);
                const a1 = Math.min(segEnd, w.x + w.width);
                if (a1 <= a0 + 0.05) continue;
                hasWideOpening = true;
                cuts.push({ from: a0, to: a1, y0: 0, y1: GLASS_WALL_H });
              }
            }
            // A wall with only doors is still a whole wall with holes in it
            const open = hasWideOpening;
            const doorCuts = [...cuts].sort((a, b) => a.from - b.from);
            if (isExt) {
              for (const op of room.openings) {
                if (op.side !== side || (op.type !== 'window' && op.type !== 'sliding-door')) continue;
                const { sill, head } = getOpeningHeights(op);
                cuts.push({
                  from: segStart + op.offset,
                  to: segStart + op.offset + op.width,
                  y0: sill,
                  y1: Math.min(head, ceilingH),
                });
              }
            }
            cuts.sort((a, b) => a.from - b.from);
            // Reaches into the crossing wall without coming out on its other side
            const wallEnd = thick * 0.21;

            const wx =
              side === 'west'
                ? room.x
                : side === 'east'
                ? room.x + room.width
                : room.x + room.width / 2;
            const wz =
              side === 'north'
                ? room.y
                : side === 'south'
                ? room.y + room.depth
                : room.y + room.depth / 2;

            if (cuts.length === 0) {
              const wMesh = new THREE.Mesh(
                isHorizWall
                  ? new THREE.BoxGeometry(wallLen + wallEnd * 2, ceilingH, thick)
                  : new THREE.BoxGeometry(thick, ceilingH, wallLen + wallEnd * 2),
                mat
              );
              wMesh.position.set(wx, baseY + ceilingH / 2, wz);
              wMesh.castShadow = isExt;
              wMesh.receiveShadow = true;
              target.add(wMesh);
              if (isExt) addLining(side, wallCoord, segStart, segEnd, baseY, ceilingH, target);
            } else {
              // Solid wall between the holes, and above and below each of them
              const end = open ? 0 : wallEnd;
              let cur = segStart - end;
              const addWallBar = (p0: number, p1: number, y0: number, y1: number) => {
                const len = p1 - p0;
                const h = y1 - y0;
                if (len <= 0.02 || h <= 0.02) return;
                const mid = (p0 + p1) / 2;
                const bar = new THREE.Mesh(
                  isHorizWall
                    ? new THREE.BoxGeometry(len, h, thick)
                    : new THREE.BoxGeometry(thick, h, len),
                  mat
                );
                bar.position.set(isHorizWall ? mid : wallCoord, baseY + y0 + h / 2, isHorizWall ? wallCoord : mid);
                bar.castShadow = isExt;
                bar.receiveShadow = true;
                target.add(bar);
                if (isExt) addLining(side, wallCoord, p0, p1, baseY + y0, h, target);
              };
              for (const { from, to, y0, y1 } of cuts) {
                addWallBar(cur, from, 0, ceilingH);
                addWallBar(from, to, 0, y0);
                addWallBar(from, to, y1, ceilingH);
                cur = to;
              }
              addWallBar(cur, segEnd + end, 0, ceilingH);
            }
            if (isExt && !open) {
              // The outer face is indoors wherever another room, void or stairwell touches it
              for (const other of neighbours) {
                if (other.id === room.id) continue;
                const touching =
                  side === 'west'
                    ? other.x + other.width
                    : side === 'east'
                    ? other.x
                    : side === 'north'
                    ? other.y + other.depth
                    : other.y;
                if (Math.abs(touching - wallCoord) > 0.08) continue;
                const o0 = Math.max(segStart, isHorizWall ? other.x : other.y);
                const o1 = Math.min(
                  segEnd,
                  isHorizWall ? other.x + other.width : other.y + other.depth
                );
                if (o1 > o0 + 0.05) {
                  const past = wallEnd + 0.016;
                  const lineTo = o1 === segEnd ? o1 + past : o1;
                  let lineFrom = o0 === segStart ? o0 - past : o0;
                  const line = (from: number, to: number, y: number, h: number) => {
                    if (to > from + 0.02) addLining(OPPOSITE_SIDE[side], wallCoord, from, to, baseY + y, h, target);
                  };
                  for (const { from, to, y1 } of doorCuts) {
                    if (to < lineFrom || from > lineTo) continue;
                    line(lineFrom, from, 0, ceilingH);
                    line(Math.max(lineFrom, from), Math.min(lineTo, to), y1, ceilingH - y1);
                    lineFrom = to;
                  }
                  line(lineFrom, lineTo, 0, ceilingH);
                  // The wall end shows inside when the other room goes on past it
                  const otherStart = isHorizWall ? other.x : other.y;
                  const otherEnd = otherStart + (isHorizWall ? other.width : other.depth);
                  for (const [end, dir, goesOn] of [
                    [segStart, -1, otherStart < segStart - 0.3],
                    [segEnd, 1, otherEnd > segEnd + 0.3],
                  ] as const) {
                    if (!goesOn) continue;
                    const at = end + dir * (wallEnd + 0.006);
                    const cap = new THREE.Mesh(
                      isHorizWall
                        ? new THREE.BoxGeometry(0.02, ceilingH, thick + 0.03)
                        : new THREE.BoxGeometry(thick + 0.03, ceilingH, 0.02),
                      intWallMat
                    );
                    cap.position.set(isHorizWall ? at : wallCoord, baseY + ceilingH / 2, isHorizWall ? wallCoord : at);
                    target.add(cap);
                  }
                }
              }
            }

            // Clad any exposed sub-segment of a partially-shared wall (e.g. projecting sauna/bath side wall) in exterior material
            if (!isExt) {
              const adjIntervals: [number, number][] = [];
              for (const other of neighbours) {
                if (other.id === room.id) continue;
                const oppCoord =
                  side === 'west'
                    ? other.x + other.width
                    : side === 'east'
                    ? other.x
                    : side === 'north'
                    ? other.y + other.depth
                    : other.y;
                if (Math.abs(oppCoord - wallCoord) > 0.08) continue;
                const o0 = Math.max(segStart, isHorizWall ? other.x : other.y);
                const o1 = Math.min(segEnd, isHorizWall ? other.x + other.width : other.y + other.depth);
                if (o1 > o0 + 0.05) adjIntervals.push([o0, o1]);
              }
              adjIntervals.sort((a, b) => a[0] - b[0]);
              let expCur = segStart;
              const expGaps: [number, number][] = [];
              for (const [o0, o1] of adjIntervals) {
                if (o0 > expCur + 0.08) expGaps.push([expCur, o0]);
                expCur = Math.max(expCur, o1);
              }
              if (segEnd > expCur + 0.08) expGaps.push([expCur, segEnd]);

              const outSign = side === 'east' || side === 'south' ? 1 : -1;
              const cladThick = wallThick * 0.58;
              for (const [g0, g1] of expGaps) {
                const gLen = g1 - g0;
                const gMid = (g0 + g1) / 2;
                const clad = new THREE.Mesh(
                  isHorizWall
                    ? new THREE.BoxGeometry(gLen + wallThick * 0.35, ceilingH, cladThick)
                    : new THREE.BoxGeometry(cladThick, ceilingH, gLen + wallThick * 0.35),
                  extWallMat
                );
                clad.position.set(
                  isHorizWall ? gMid : wallCoord + outSign * (cladThick / 2 - innerThick / 2 + 0.01),
                  baseY + ceilingH / 2,
                  isHorizWall ? wallCoord + outSign * (cladThick / 2 - innerThick / 2 + 0.01) : gMid
                );
                clad.castShadow = true;
                clad.receiveShadow = true;
                target.add(clad);
              }
            }

            // Render windows, doors, AND open arch trim casings on BOTH exterior AND interior walls!
            const sideOpenings = room.openings.filter((o) => o.side === side);
            for (const op of sideOpenings) {
              const seg = getOpeningWorldSegment(room, op);
              const ox = (seg.x1 + seg.x2) / 2;
              const oz = (seg.y1 + seg.y2) / 2;
              const ow = Math.max(0.5, Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1));

              if (op.type === 'arch') {
                // Crisp open walkthrough portal with warm casing lining jambs + overhead lintel
                const archGroup = new THREE.Group();
                archGroup.position.set(ox, baseY, oz);
                if (!seg.horizontal) archGroup.rotation.y = Math.PI / 2;
                const jambGeo = new THREE.BoxGeometry(0.11, archH, thick + 0.08);
                for (const jx of [-ow / 2, ow / 2]) {
                  const jamb = new THREE.Mesh(jambGeo, intCasingMat);
                  jamb.position.set(jx, archH / 2, 0);
                  archGroup.add(jamb);
                }
                const soffit = new THREE.Mesh(
                  new THREE.BoxGeometry(ow + 0.11, 0.11, thick + 0.08),
                  intCasingMat
                );
                soffit.position.set(0, archH, 0);
                archGroup.add(soffit);
                target.add(archGroup);
                continue;
              }

              if (op.type === 'pocket-door') {
                const { head } = getOpeningHeights(op);
                const { dir } = getDoorPocket(room, op);
                // The room on the other side may have a thicker wall on this line
                const mid = seg.horizontal ? ox : oz;
                const behind = rooms.some((other) => {
                  if (other.id === room.id) return false;
                  const facing = OPPOSITE_SIDE[side];
                  const line =
                    (facing === 'east' ? other.width : facing === 'south' ? other.depth : 0) +
                    (seg.horizontal ? other.y : other.x);
                  const from = seg.horizontal ? other.x : other.y;
                  const span = seg.horizontal ? other.width : other.depth;
                  return (
                    Math.abs(line - wallCoord) < 0.08 && mid > from && mid < from + span && isExteriorSide(other, facing, neighbours)
                  );
                });
                const deep = Math.max(thick, behind ? wallThick : 0) + 0.05;
                // Local x runs the other way along walls that go north to south
                const slide = seg.horizontal ? dir : -dir;
                const door = new THREE.Group();
                door.position.set(ox, baseY, oz);
                if (!seg.horizontal) door.rotation.y = Math.PI / 2;
                const part = (w: number, h: number, d: number, x: number, y: number, mat: THREE.Material) => {
                  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                  mesh.position.set(x, y, 0);
                  return mesh;
                };
                for (const jx of [-ow / 2, ow / 2]) door.add(part(0.06, head, deep, jx, head / 2, intCasingMat));
                door.add(part(ow + 0.06, 0.06, deep, 0, head, intCasingMat));
                // The slot that the door comes out of
                door.add(part(0.064, head - 0.03, 0.056, (slide * ow) / 2, (head - 0.03) / 2, trimMat));

                const leaf = new THREE.Group();
                leaf.add(part(ow, head - 0.04, 0.04, slide * 0.02, (head - 0.04) / 2 + 0.01, innerDoorLeafMat));
                // Flush pull, so that the whole door fits in the wall
                const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.044, 20), handleMat);
                pull.rotation.x = Math.PI / 2;
                pull.position.set(-slide * (ow / 2 - 0.1), 1.02, 0);
                leaf.add(pull);
                door.add(leaf);
                markDoor(leaf, { id: op.id, slide: slide * ow });
                target.add(door);
                continue;
              }

              const isFrontDoor = op.type === 'front-door';
              const isDoor = isFrontDoor || op.type === 'door';
              const isSliding = op.type === 'sliding-door';
              const { sill, head } = getOpeningHeights(op);
              const oh = head - sill;
              const oy = baseY + (sill + head) / 2;
              const seeThrough = isExt && !isDoor;

              const frameGroup = new THREE.Group();
              frameGroup.position.set(ox, oy, oz);
              if (!seg.horizontal) frameGroup.rotation.y = Math.PI / 2;

              const casingMat = isExt ? trimMat : intCasingMat;

              if (seeThrough) {
                const bar = (w: number, high: number, x: number, y: number) => {
                  const part = new THREE.Mesh(new THREE.BoxGeometry(w, high, thick + 0.08), trimMat);
                  part.position.set(x, y, 0);
                  frameGroup.add(part);
                };
                for (const s of [-1, 1]) {
                  bar(0.07, oh + 0.07, (s * ow) / 2, 0);
                  bar(ow + 0.07, 0.07, 0, (s * oh) / 2);
                }
                const half = isSliding ? getSlidingHalf(project, room, op) : undefined;
                if (!half) {
                  frameGroup.add(new THREE.Mesh(new THREE.BoxGeometry(ow, oh, 0.05), windowGlassMat));
                } else {
                  // One pane slides past the other. Local x runs the other way along walls that go north to south.
                  const sash = (width: number, x: number, z: number) => {
                    const group = new THREE.Group();
                    group.position.set(x, 0, z);
                    group.add(new THREE.Mesh(new THREE.BoxGeometry(width, oh - 0.06, 0.03), windowGlassMat));
                    for (const s of [-1, 1]) {
                      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.05, oh - 0.06, 0.045), trimMat);
                      stile.position.x = s * (width / 2 - 0.025);
                      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, 0.045), trimMat);
                      rail.position.y = s * (oh / 2 - 0.055);
                      group.add(stile, rail);
                    }
                    frameGroup.add(group);
                    return group;
                  };
                  const outward = side === 'south' || side === 'east' ? 1 : -1;
                  const end = (half === 'start' ? -1 : 1) * (seg.horizontal ? 1 : -1);
                  if (half === 'all') {
                    markDoor(sash(ow, 0, outward * (thick / 2 + 0.07)), { id: op.id, slide: ow * 0.95 });
                  } else {
                    const width = ow / 2 + 0.03;
                    sash(width, (-end * (ow - width)) / 2, outward * 0.03);
                    markDoor(sash(width, (end * (ow - width)) / 2, outward * -0.03), { id: op.id, slide: -end * (ow - width) });
                  }
                }
              } else if (isDoor) {
                // Casing around a real opening, and a leaf on hinges
                for (const s of [-1, 1]) {
                  const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.07, oh + 0.05, thick + 0.08), casingMat);
                  jamb.position.set((s * ow) / 2, 0.025, 0);
                  frameGroup.add(jamb);
                }
                const top = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.07, 0.07, thick + 0.08), casingMat);
                top.position.y = oh / 2 + 0.015;
                frameGroup.add(top);

                const outward = side === 'south' || side === 'east' ? 1 : -1;
                // Outer doors open outwards, inner doors into the room they belong to
                const opens = isExt ? outward : -outward;
                const leafW = ow - 0.08;
                const leaf = new THREE.Group();
                leaf.position.set(-leafW / 2, 0, opens * (thick / 2 - 0.03));
                frameGroup.add(leaf);
                const add = (size: [number, number, number], x: number, y: number, z: number, mat: THREE.Material) => {
                  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
                  mesh.position.set(x, y, z);
                  mesh.castShadow = isExt;
                  leaf.add(mesh);
                };
                add([leafW, oh - 0.04, 0.05], leafW / 2, 0, 0, isFrontDoor ? frontDoorWoodMat : isExt ? doorMat : innerDoorLeafMat);
                if (isFrontDoor) add([0.22, oh - 0.34, 0.06], leafW * 0.26, 0.02, 0, glassMat);
                for (const s of [-1, 1]) {
                  add([0.14, 0.03, 0.03], leafW - 0.12, -0.05, s * 0.065, handleMat);
                  add([0.03, 0.03, 0.05], leafW - 0.07, -0.05, s * 0.045, handleMat);
                }
                markDoor(leaf, { id: op.id, swing: -opens * 1.5 });
              } else {
                // Outer door/window casing slightly proud of wall thickness so zero Z-fighting
                const frameOuter = new THREE.Mesh(
                  new THREE.BoxGeometry(ow + 0.14, oh + 0.1, thick + 0.08),
                  casingMat
                );
                frameGroup.add(frameOuter);

                const pane = new THREE.Mesh(
                  new THREE.BoxGeometry(ow - 0.04, oh - 0.06, thick + 0.11),
                  glassMat
                );
                frameGroup.add(pane);
              }

              // Vertical mullion for wide windows / sliding doors
              if (!isDoor && !(isSliding && seeThrough) && ow >= 1.5) {
                const mullion = new THREE.Mesh(
                  new THREE.BoxGeometry(0.06, oh - 0.02, thick + (seeThrough ? 0.08 : 0.13)),
                  trimMat
                );
                frameGroup.add(mullion);
              }

              target.add(frameGroup);
            }
          }
        }
      };

      const floor1Group = new THREE.Group();
      if (storyFilter !== 2) {
        buildFloor(f1Rooms, plinthH, floor1Group);
      }
      houseGroup.add(floor1Group);

      // Garden, with holes in the lawn for the pools
      if (groundRef.current) {
        groundRef.current.geometry.dispose();
        groundRef.current.geometry = buildGround(
          GROUND_RADIUS,
          storyFilter === 2 ? [] : (project.garden?.areas.filter((a) => a.kind === 'pool') ?? [])
        );
      }
      if (project.garden && storyFilter !== 2) {
        const garden = buildGarden(
          project.garden,
          getDeckHeight(project),
          project.terraces.filter((t) => (t.floor ?? 1) === 1),
          { deck: outdoorDeckMat, facade: extWallMat, trim: trimMat }
        );
        houseGroup.add(garden);
        // The roofs of the outbuildings are hidden and lifted together with the main one
        garden.traverse((o) => {
          if (o.userData.roof) partsInRoof.push(o);
        });
        garden.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || o.material.name !== POOL_WATER) return;
          o.material.emissiveIntensity = glowRef.current;
          windowGlowMatsRef.current.push(o.material);
        });
      }

      // Terraces, Pergolas & Plan 2 Verandas with glass railings
      for (const t of project.terraces) {
        const isUpper = (t.floor ?? 1) === 2;
        if (isUpper && storyFilter === 1) continue;
        if (!isUpper && storyFilter === 2) continue;
        const deckH = isUpper ? 0.18 : getDeckHeight(project);
        const deckBaseY = isUpper ? plinthH + ceilingH + floorSlabH - 0.12 : 0;
        const deck = isUpper
          ? new THREE.Mesh(new THREE.BoxGeometry(t.width, deckH, t.depth), deckMat)
          : buildDeck(t, deckH, [], outdoorDeckMat);
        if (isUpper) deck.position.set(t.x + t.width / 2, deckBaseY + deckH / 2, t.y + t.depth / 2);
        deck.castShadow = true;
        deck.receiveShadow = true;
        houseGroup.add(deck);
        const outdoor = getFurnishings(t);
        if (outdoor.length > 0) houseGroup.add(buildFurnishings(outdoor, deckBaseY + deckH, ceilingH, t.id));

        if (isUpper) {
          // Modelled with the house to the south, then turned around if the house is to the north
          const south = isTerraceSouth(project, t);
          const balcony = new THREE.Group();
          if (south) {
            balcony.scale.z = -1;
            balcony.position.z = 2 * t.y + t.depth;
          }
          houseGroup.add(balcony);
          // Check if balcony projects past ground-floor footprint underneath
          const underlyingF1 = f1Rooms.filter(
            (r) =>
              r.x < t.x + t.width - 0.1 &&
              r.x + r.width > t.x + 0.1 &&
              r.y < t.y + t.depth - 0.1 &&
              r.y + r.depth > t.y + 0.1
          );
          const overhangDepth =
            underlyingF1.length === 0
              ? 0
              : south
              ? t.y + t.depth - Math.max(...underlyingF1.map((r) => r.y + r.depth))
              : Math.min(...underlyingF1.map((r) => r.y)) - t.y;

          if (overhangDepth > 0.15) {
            // Crisp dark-steel fascia rim wrapping the projecting balcony slab
            const fRimH = deckH + 0.1;
            const northRim = new THREE.Mesh(
              new THREE.BoxGeometry(t.width + 0.12, fRimH, 0.09),
              trimMat
            );
            northRim.position.set(t.x + t.width / 2, deckBaseY + deckH / 2 - 0.03, t.y - 0.02);
            northRim.castShadow = true;
            balcony.add(northRim);

            for (const sx of [t.x - 0.02, t.x + t.width + 0.02]) {
              const sideRim = new THREE.Mesh(
                new THREE.BoxGeometry(0.09, fRimH, t.depth + 0.04),
                trimMat
              );
              sideRim.position.set(sx, deckBaseY + deckH / 2 - 0.03, t.y + t.depth / 2);
              sideRim.castShadow = true;
              balcony.add(sideRim);
            }

            // Dark underside soffit under the cantilevered balcony overhang
            const soffit = new THREE.Mesh(
              new THREE.BoxGeometry(t.width + 0.02, 0.08, overhangDepth + 0.12),
              trimMat
            );
            soffit.position.set(t.x + t.width / 2, deckBaseY - 0.04, t.y + overhangDepth / 2);
            soffit.castShadow = true;
            soffit.receiveShadow = true;
            balcony.add(soffit);

            // Recessed structural steel beams under the overhang corners
            for (const bx of [t.x + 0.16, t.x + t.width - 0.16]) {
              const beam = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, 0.16, overhangDepth + 0.25),
                trimMat
              );
              beam.position.set(bx, deckBaseY - 0.14, t.y + overhangDepth / 2 + 0.05);
              beam.castShadow = true;
              balcony.add(beam);
            }

            // Slender dark-steel outer corner columns down to ground footings in full-house view
            if (storyFilter === 'all') {
              const colH = deckBaseY - 0.04;
              for (const cxPos of [t.x + 0.16, t.x + t.width - 0.16]) {
                const col = new THREE.Mesh(
                  new THREE.BoxGeometry(0.12, colH, 0.12),
                  trimMat
                );
                col.position.set(cxPos, colH / 2, t.y + 0.16);
                col.castShadow = true;
                col.receiveShadow = true;
                balcony.add(col);

                const footing = new THREE.Mesh(
                  new THREE.BoxGeometry(0.28, 0.1, 0.28),
                  new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.9 })
                );
                footing.position.set(cxPos, 0.05, t.y + 0.16);
                footing.receiveShadow = true;
                balcony.add(footing);
              }
            }
          }

          // Glass balustrade along the edges that face neither the house nor another balcony
          const rH = 1.05;
          const rY = deckBaseY + deckH + rH / 2;
          for (const rail of getBalconyRails(project, t)) {
            const alongX = rail.side === 'north' || rail.side === 'south';
            const n = SIDE_NORMAL[rail.side];
            const line = rail.coord - (alongX ? n.y : n.x) * 0.04;
            const len = rail.to - rail.from;
            const mid = (rail.from + rail.to) / 2;
            const place = (mesh: THREE.Mesh, along: number, y: number) => {
              mesh.position.set(alongX ? along : line, y, alongX ? line : along);
              houseGroup.add(mesh);
            };
            place(
              new THREE.Mesh(
                alongX ? new THREE.BoxGeometry(len, rH, 0.04) : new THREE.BoxGeometry(0.04, rH, len),
                railMat
              ),
              mid,
              rY
            );
            place(
              new THREE.Mesh(
                alongX
                  ? new THREE.BoxGeometry(len + 0.04, 0.06, 0.08)
                  : new THREE.BoxGeometry(0.08, 0.06, len + 0.04),
                trimMat
              ),
              mid,
              deckBaseY + deckH + rH
            );
            const spans = Math.max(1, Math.round(len / 2.4));
            for (let i = 0; i <= spans; i++) {
              place(
                new THREE.Mesh(new THREE.BoxGeometry(0.055, rH, 0.055), trimMat),
                rail.from + 0.04 + ((len - 0.08) * i) / spans,
                rY
              );
            }
          }

          const stairs = storyFilter === 'all' && getTerraceStairs(project, t);
          if (stairs) houseGroup.add(buildTerraceStairs(stairs));

          if (t.hasJacuzzi) {
            const { size: jSize, x: jWest, y: jNorth, step: jStep } = getJacuzzi(project, t);
            const jBaseY = deckBaseY + deckH;
            const jx = jWest + jSize / 2;
            const jz = jNorth + jSize / 2;
            const jH = 0.86;

            // Cedar-clad outer spa cabinet
            const cabinet = new THREE.Mesh(
              new THREE.BoxGeometry(jSize, jH, jSize),
              woodFurnMat
            );
            cabinet.position.set(jx, jBaseY + jH / 2, jz);
            cabinet.castShadow = true;
            cabinet.receiveShadow = true;
            houseGroup.add(cabinet);

            // Clean white sculpted acrylic lip
            const shell = new THREE.Mesh(
              new THREE.BoxGeometry(jSize - 0.14, 0.09, jSize - 0.14),
              porcelainMat
            );
            shell.position.set(jx, jBaseY + jH + 0.03, jz);
            houseGroup.add(shell);

            // Warm glowing turquoise spa water surface
            const waterMat = new THREE.MeshPhysicalMaterial({
              color: 0x62becb,
              emissive: 0x3b9aa8,
              emissiveIntensity: 0.45,
              roughness: 0.08,
              metalness: 0.05,
              transparent: true,
              opacity: 0.88,
            });
            const water = new THREE.Mesh(
              new THREE.BoxGeometry(jSize - 0.34, 0.05, jSize - 0.34),
              waterMat
            );
            water.position.set(jx, jBaseY + jH + 0.06, jz);
            houseGroup.add(water);

            // Wide wooden entry step facing bathroom sliding door
            const step = new THREE.Mesh(
              new THREE.BoxGeometry(0.38, 0.36, 1.1),
              woodFurnMat
            );
            step.position.set(jx + jStep * (jSize / 2 + 0.2), jBaseY + 0.18, jz);
            step.castShadow = true;
            houseGroup.add(step);

            // Two simple lounge chairs on the open deck when it has no furniture of its own
            if (!t.furniture) {
              for (const lxOff of [t.width - 2.05, t.width - 0.95]) {
                const lChair = new THREE.Mesh(
                  new THREE.BoxGeometry(0.68, 0.46, 0.72),
                  accentFurnMat
                );
                lChair.position.set(t.x + lxOff, jBaseY + 0.23, t.y + 0.75);
                lChair.castShadow = true;
                balcony.add(lChair);
              }
              const sideTable = new THREE.Mesh(
                new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12),
                woodFurnMat
              );
              sideTable.position.set(t.x + t.width - 1.5, jBaseY + 0.21, t.y + 0.75);
              balcony.add(sideTable);
            }
          }
        } else if (t.hasPergola) {
          const postH = ceilingH - 0.1;
          // Posts carry the outer edge, the other end of the rafters rests on the house
          const outerY = isTerraceSouth(project, t) ? t.y + t.depth - 0.15 : t.y + 0.15;
          const postPositions: [number, number][] = [
            [t.x + 0.15, outerY],
            [t.x + t.width - 0.15, outerY],
          ];
          for (const [px, pz] of postPositions) {
            const post = new THREE.Mesh(
              new THREE.BoxGeometry(0.16, postH, 0.16),
              trimMat
            );
            post.position.set(px, deckH + postH / 2, pz);
            post.castShadow = true;
            houseGroup.add(post);
          }
          // Outer beam
          const beam = new THREE.Mesh(
            new THREE.BoxGeometry(t.width, 0.22, 0.16),
            trimMat
          );
          beam.position.set(
            t.x + t.width / 2,
            deckH + postH,
            outerY
          );
          beam.castShadow = true;
          houseGroup.add(beam);
          // Pergola rafters
          const count = Math.max(4, Math.floor(t.width / 0.75));
          for (let i = 0; i <= count; i++) {
            const rx = t.x + (i / count) * t.width;
            const rafter = new THREE.Mesh(
              new THREE.BoxGeometry(0.08, 0.14, t.depth),
              woodFurnMat
            );
            rafter.position.set(rx, deckH + postH + 0.12, t.y + t.depth / 2);
            rafter.castShadow = true;
            houseGroup.add(rafter);
          }
          if (project.shading?.pergola) {
            houseGroup.add(buildAwning(t, !isTerraceSouth(project, t), deckH + postH - 0.02));
          }
        }
      }

      const f2Voids = project.voids ?? [];

      // Low roof over the parts of Plan 1 that neither the upper floor nor a void covers
      if (f2Rooms.length > 0 && storyFilter === 'all') {
        const covers = [...getShellRooms(project), ...f2Voids];
        for (const part of f1Rooms.flatMap((r) => subtractRects(r, covers))) {
          const px = part.x + part.width / 2;
          const pz = part.y + part.depth / 2;
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(part.width, floorSlabH, part.depth),
            roofMat
          );
          cap.position.set(px, plinthH + ceilingH + floorSlabH / 2, pz);
          cap.castShadow = true;
          cap.receiveShadow = true;
          houseGroup.add(cap);
          const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(part.width + 0.04, part.depth + 0.04), intWallMat);
          ceiling.rotation.x = Math.PI / 2;
          ceiling.position.set(px, plinthH + ceilingH - 0.006, pz);
          houseGroup.add(ceiling);
        }
      }

      // Floor 2 if present
      const floor2Group = new THREE.Group();
      const showF2Rooms = f2Rooms.length > 0 && storyFilter !== 1;
      if (showF2Rooms) {
        buildFloor(f2Rooms, plinthH + ceilingH + floorSlabH, floor2Group);

        // Build double-height glass courtyard facade & side walls around Floor 2 voids
        const voidBaseY =
          storyFilter === 2 ? plinthH + ceilingH + floorSlabH : plinthH + ceilingH;
        const voidTopY = plinthH + ceilingH + floorSlabH + ceilingH;
        const voidWallH = voidTopY - voidBaseY;
        const voidMidY = voidBaseY + voidWallH / 2;

        for (const v of f2Voids) {
          // Tall glazed curtain wall looking out toward courtyard terrace
          const { side: glassSide, y: glassY, x0: glassX0, x1: glassX1 } = getVoidGlazing(project, v);
          const glassW = glassX1 - glassX0;
          const inset = glassSide === 'north' ? 0.06 : -0.06;
          const smallWindows = getVoidWindows(v, glassX0, glassX1);
          const addWallPart = (s0: number, s1: number, y0: number, y1: number) => {
            if (s1 - s0 < 0.05 || y1 - y0 < 0.05) return;
            const part = new THREE.Mesh(
              new THREE.BoxGeometry(s1 - s0, y1 - y0, wallThick),
              extWallMat
            );
            part.position.set((s0 + s1) / 2, (y0 + y1) / 2, glassY);
            part.castShadow = true;
            part.receiveShadow = true;
            floor2Group.add(part);
            addLining(glassSide, glassY, s0, s1, y0, y1 - y0, floor2Group);
          };
          const partTop = voidTopY - 0.22;
          if (smallWindows.length > 0) {
            const upperFloorY = plinthH + ceilingH + floorSlabH;
            const sill = upperFloorY + VOID_WINDOW_SILL;
            const head = upperFloorY + VOID_WINDOW_TOP;
            addWallPart(v.x, v.x + v.width, voidBaseY, sill);
            addWallPart(v.x, v.x + v.width, head, voidTopY);
            let cur = v.x;
            for (const [w0, w1] of smallWindows) {
              addWallPart(cur, w0, sill, head);
              cur = w1;
              const mid = (w0 + w1) / 2;
              const midY = (sill + head) / 2;
              const addBar = (w: number, h: number, x: number, y: number) => {
                const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallThick + 0.08), trimMat);
                bar.position.set(x, y, glassY);
                floor2Group.add(bar);
              };
              for (const x of [w0, w1]) addBar(0.07, head - sill + 0.07, x, midY);
              for (const y of [sill, head]) addBar(w1 - w0 + 0.07, 0.07, mid, y);
              addBar(0.05, head - sill, mid, midY);
              const pane = new THREE.Mesh(
                new THREE.BoxGeometry(w1 - w0, head - sill, 0.05),
                clearGlassMat
              );
              pane.position.set(mid, midY, glassY);
              floor2Group.add(pane);
            }
            addWallPart(cur, v.x + v.width, sill, head);
          } else {
            addWallPart(v.x, glassX0, voidBaseY, partTop);
            addWallPart(glassX1, v.x + v.width, voidBaseY, partTop);
            const glazing = new THREE.Mesh(
              new THREE.BoxGeometry(glassW, voidWallH - 0.18, 0.08),
              glassMat
            );
            glazing.position.set(glassX0 + glassW / 2, voidMidY - 0.06, glassY + inset);
            floor2Group.add(glazing);
          }

          // Top fascia / header beam along the eave
          const header = new THREE.Mesh(
            new THREE.BoxGeometry(v.width + 0.24, 0.22, wallThick),
            extWallMat
          );
          header.position.set(v.x + v.width / 2, voidTopY - 0.11, glassY);
          header.castShadow = true;
          floor2Group.add(header);

          // Vertical mullions dividing the tall void window bay
          const bays = Math.max(3, Math.round(glassW / 2.1));
          for (let b = 0; b <= bays && smallWindows.length === 0; b++) {
            const mx = glassX0 + (b / bays) * glassW;
            const mullion = new THREE.Mesh(
              new THREE.BoxGeometry(0.11, voidWallH, 0.18),
              trimMat
            );
            mullion.position.set(mx, voidMidY, glassY + inset);
            mullion.castShadow = true;
            floor2Group.add(mullion);
          }

          // East exterior side wall enclosing the double-height void (if no adjacent F2 room or stairwell)
          const beside = [...f2Rooms, ...(project.staircases ?? []).map(getStairwell)];
          const hasEastRoom = beside.some(
            (r) => Math.abs(r.x - (v.x + v.width)) < 0.2 && r.y < v.y + v.depth && r.y + r.depth > v.y
          );
          if (!hasEastRoom) {
            const eastWall = new THREE.Mesh(
              new THREE.BoxGeometry(wallThick, voidWallH, v.depth + wallThick * 0.5),
              extWallMat
            );
            eastWall.position.set(v.x + v.width, voidMidY, v.y + v.depth / 2);
            eastWall.castShadow = true;
            eastWall.receiveShadow = true;
            floor2Group.add(eastWall);
            addLining('east', v.x + v.width, v.y, v.y + v.depth, voidBaseY, voidWallH, floor2Group);
            if (storyFilter === 'all') {
              // Underside, seen where the ground floor continues beneath the wall
              const underside = new THREE.Mesh(
                new THREE.BoxGeometry(wallThick - 0.02, 0.02, v.depth),
                intWallMat
              );
              underside.position.set(v.x + v.width, voidBaseY - 0.01, v.y + v.depth / 2);
              floor2Group.add(underside);
            }
          }

          // West exterior side wall enclosing any uncovered portion of the void (e.g. beside Plan 2 veranda)
          const westCoveredIntervals = beside
            .filter((r) => Math.abs(r.x + r.width - v.x) < 0.2)
            .map((r) => [Math.max(v.y, r.y), Math.min(v.y + v.depth, r.y + r.depth)] as [number, number])
            .filter(([s, e]) => e > s + 0.05)
            .sort((a, b) => a[0] - b[0]);

          let westCur = v.y;
          const westGaps: [number, number][] = [];
          for (const [s, e] of westCoveredIntervals) {
            if (s > westCur + 0.1) westGaps.push([westCur, s]);
            westCur = Math.max(westCur, e);
          }
          if (v.y + v.depth > westCur + 0.1) westGaps.push([westCur, v.y + v.depth]);

          for (const [gs, ge] of westGaps) {
            const gLen = ge - gs;
            const westWall = new THREE.Mesh(
              new THREE.BoxGeometry(wallThick, voidWallH, gLen + wallThick * 0.5),
              extWallMat
            );
            westWall.position.set(v.x, voidMidY, (gs + ge) / 2);
            westWall.castShadow = true;
            westWall.receiveShadow = true;
            floor2Group.add(westWall);
            addLining('west', v.x, gs, ge, voidBaseY, voidWallH, floor2Group);
          }
        }

        // Enclose upper-level exterior perimeter walls of any stairwell extending outside Floor 2 rooms/voids (e.g. SE corner)
        for (const st of project.staircases ?? []) {
          const well = getStairwell(st);
          const swBaseY = plinthH + ceilingH + floorSlabH;
          for (const side of getStairwellWalls(project, st)) {
            const across = side === 'north' || side === 'south';
            const x = side === 'east' ? well.x + well.width : side === 'west' ? well.x : well.x + well.width / 2;
            const z = side === 'south' ? well.y + well.depth : side === 'north' ? well.y : well.y + well.depth / 2;
            const mid = across ? x : z;
            const half = (across ? well.width : well.depth) / 2;
            const top = ceilingH;
            /** Part of the wall between two points along it and two heights above the floor */
            const addPart = (s0: number, s1: number, y0: number, y1: number, depth = wallThick, material: THREE.Material = extWallMat) => {
              const size: [number, number, number] = across ? [s1 - s0, y1 - y0, depth] : [depth, y1 - y0, s1 - s0];
              const part = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
              const along = (s0 + s1) / 2;
              part.position.set(across ? along : x, swBaseY + (y0 + y1) / 2, across ? z : along);
              part.castShadow = material === extWallMat;
              part.receiveShadow = true;
              floor2Group.add(part);
            };
            const line = (s0: number, s1: number, y0: number, y1: number) =>
              addLining(side, across ? z : x, s0, s1, swBaseY + y0, y1 - y0, floor2Group);
            const outer = half + wallThick * 0.25;
            if (across) {
              addPart(mid - outer, mid + outer, 0, top);
              line(mid - half, mid + half, -floorSlabH, top);
              continue;
            }
            // Tall daylight window in the wall along the stairs
            const w = Math.min(1.2, well.depth - 0.8) / 2;
            const [sill, head] = [0.83, 2.21];
            addPart(mid - outer, mid - w, 0, top);
            addPart(mid + w, mid + outer, 0, top);
            addPart(mid - w, mid + w, 0, sill);
            addPart(mid - w, mid + w, head, top);
            line(mid - half, mid - w, -floorSlabH, top);
            line(mid + w, mid + half, -floorSlabH, top);
            line(mid - w, mid + w, -floorSlabH, sill);
            line(mid - w, mid + w, head, top);
            const frame = wallThick + 0.08;
            for (const s of [-w, w]) addPart(mid + s - 0.035, mid + s + 0.035, sill - 0.035, head + 0.035, frame, trimMat);
            for (const y of [sill, head]) addPart(mid - w, mid + w, y - 0.035, y + 0.035, frame, trimMat);
            addPart(mid - w, mid + w, sill, head, 0.05, windowGlassMat);
          }
        }
      }
      // Continuous cladding across the floor structure between the two storeys
      if (f2Rooms.length > 0 && storyFilter === 'all') {
        for (const side of ['north', 'south', 'east', 'west'] as WallSide[]) {
          const horizontal = side === 'north' || side === 'south';
          for (const run of getExteriorRuns(f1Rooms, side)) {
            const len = run.to - run.from;
            const mid = (run.from + run.to) / 2;
            const band = new THREE.Mesh(
              horizontal
                ? new THREE.BoxGeometry(len + wallThick, floorSlabH + 0.02, wallThick)
                : new THREE.BoxGeometry(wallThick, floorSlabH + 0.02, len + wallThick),
              extWallMat
            );
            band.position.set(
              horizontal ? mid : run.coord,
              plinthH + ceilingH + floorSlabH / 2,
              horizontal ? run.coord : mid
            );
            band.castShadow = true;
            band.receiveShadow = true;
            houseGroup.add(band);
            addLining(side, run.coord, run.from, run.to, plinthH + ceilingH, floorSlabH, houseGroup);
          }
        }
      }
      houseGroup.add(floor2Group);
      floor2GroupRef.current = floor2Group;

      // Feature Staircases connecting Floor 1 to Floor 2 with sloping glass balustrade
      const stairBaseY = plinthH;
      const stairTopY = plinthH + ceilingH + floorSlabH;
      const totalRise = stairTopY - stairBaseY;

      for (const st of project.staircases ?? []) {
        if (st.shape === 'u-turn') {
          const landD = st.depth * 0.34;
          const runD = st.depth - landD;
          const flightW = (st.width - 0.12) / 2;
          const midY = stairBaseY + totalRise / 2;
          const rH = 1.05;
          const halfRise = totalRise / 2;
          const slopeLen = Math.hypot(runD, halfRise);
          const slopeAng = Math.atan2(halfRise, runD);

          // Wrap U-turn staircase in a centered group so startSide === 'north' rotates exactly 180°
          const stairGrp = new THREE.Group();
          stairGrp.position.set(st.x + st.width / 2, 0, st.y + st.depth / 2);
          if (st.startSide === 'north') {
            stairGrp.rotation.y = Math.PI;
          }
          const ox = -st.width / 2;
          const oz = -st.depth / 2;
          // The railing follows flight 1 (local west) or flight 2 (local east), whichever side is open
          const firstFlightSide = getFirstFlight(st);
          // Built with flight 1 to the local west, mirrored when it should be on the other half
          if (firstFlightSide !== (st.startSide === 'north' ? 'east' : 'west')) stairGrp.scale.x = -1;
          const railOnSecond =
            st.glassRailingSide === OPPOSITE_SIDE[firstFlightSide];
          const railX = railOnSecond ? -ox - 0.04 : ox + 0.04;

          // Wide mid-landing (`vilplan`) at local north end (rotates to south SE corner when startSide === 'north')
          const landing = new THREE.Mesh(
            new THREE.BoxGeometry(st.width, 0.12, landD),
            woodFurnMat
          );
          landing.position.set(0, midY - 0.04, oz + landD / 2);
          landing.castShadow = true;
          landing.receiveShadow = true;
          stairGrp.add(landing);

          // Landing glass railings (open side + local north edge)
          const lNorth = new THREE.Mesh(new THREE.BoxGeometry(st.width, rH, 0.04), railMat);
          lNorth.position.set(0, midY + rH / 2, oz + 0.04);
          stairGrp.add(lNorth);
          const lNorthCap = new THREE.Mesh(new THREE.BoxGeometry(st.width + 0.04, 0.06, 0.08), trimMat);
          lNorthCap.position.set(0, midY + rH, oz + 0.04);
          stairGrp.add(lNorthCap);

          const lWest = new THREE.Mesh(new THREE.BoxGeometry(0.04, rH, landD), railMat);
          lWest.position.set(railX, midY + rH / 2, oz + landD / 2);
          stairGrp.add(lWest);
          const lWestCap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, landD + 0.04), trimMat);
          lWestCap.position.set(railX, midY + rH, oz + landD / 2);
          stairGrp.add(lWestCap);

          // Flight 1 (local west side): climbs local south -> north (east north -> south when rotated 180°)
          const numPerFlight = 8;
          const stepD = runD / numPerFlight;
          const stepR = halfRise / numPerFlight;
          for (let i = 0; i < numPerFlight; i++) {
            const t = (i + 0.5) / numPerFlight;
            const zPos = oz + landD + (1 - t) * runD;
            const yPos = stairBaseY + (i + 0.5) * stepR;
            const tr = new THREE.Mesh(
              new THREE.BoxGeometry(flightW - 0.04, 0.06, stepD * 1.08),
              woodFurnMat
            );
            tr.position.set(ox + flightW / 2, yPos, zPos);
            tr.castShadow = true;
            stairGrp.add(tr);
          }
          const str1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, slopeLen), trimMat);
          str1.position.set(ox + flightW / 2, stairBaseY + halfRise / 2 - 0.12, oz + landD + runD / 2);
          str1.rotation.x = slopeAng;
          stairGrp.add(str1);

          // Outer glass railing sloping along the flight on the open side
          const g1Shape = new THREE.Shape();
          const riseAtLanding = railOnSecond ? 0 : halfRise;
          const riseAtEnd = halfRise - riseAtLanding;
          g1Shape.moveTo(0, riseAtLanding);
          g1Shape.lineTo(runD, riseAtEnd);
          g1Shape.lineTo(runD, riseAtEnd + rH);
          g1Shape.lineTo(0, riseAtLanding + rH);
          g1Shape.closePath();
          const g1Geo = new THREE.ExtrudeGeometry(g1Shape, { depth: 0.04, bevelEnabled: false });
          g1Geo.rotateY(-Math.PI / 2);
          g1Geo.translate(railX + 0.02, railOnSecond ? midY : stairBaseY, oz + landD);
          stairGrp.add(new THREE.Mesh(g1Geo, railMat));

          const hr1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, slopeLen + 0.06), trimMat);
          hr1.position.set(railX, (railOnSecond ? midY : stairBaseY) + halfRise / 2 + rH, oz + landD + runD / 2);
          hr1.rotation.x = railOnSecond ? -slopeAng : slopeAng;
          stairGrp.add(hr1);

          // Flight 2 (local east side): climbs landing -> Floor 2 (west south -> north when rotated 180°)
          for (let i = 0; i < numPerFlight; i++) {
            const t = (i + 0.5) / numPerFlight;
            const zPos = oz + landD + t * runD;
            const yPos = midY + (i + 0.5) * stepR;
            const tr = new THREE.Mesh(
              new THREE.BoxGeometry(flightW - 0.04, 0.06, stepD * 1.08),
              woodFurnMat
            );
            tr.position.set(-ox - flightW / 2, yPos, zPos);
            tr.castShadow = true;
            stairGrp.add(tr);
          }
          const str2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, slopeLen), trimMat);
          str2.position.set(-ox - flightW / 2, midY + halfRise / 2 - 0.12, oz + landD + runD / 2);
          str2.rotation.x = -slopeAng;
          stairGrp.add(str2);

          // Flight 2 inner center glass railing connecting seamlessly to Floor 2 gallery
          const g2Shape = new THREE.Shape();
          g2Shape.moveTo(0, 0);
          g2Shape.lineTo(runD, halfRise);
          g2Shape.lineTo(runD, halfRise + rH);
          g2Shape.lineTo(0, rH);
          g2Shape.closePath();
          const g2Geo = new THREE.ExtrudeGeometry(g2Shape, { depth: 0.04, bevelEnabled: false });
          g2Geo.rotateY(-Math.PI / 2);
          g2Geo.translate(0.02, midY, oz + landD);
          stairGrp.add(new THREE.Mesh(g2Geo, railMat));

          const hr2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, slopeLen + 0.06), trimMat);
          hr2.position.set(0, midY + halfRise / 2 + rH, oz + landD + runD / 2);
          hr2.rotation.x = -slopeAng;
          stairGrp.add(hr2);

          // Slender vertical posts on landing corners & flights
          for (const [px, py, pz] of [
            [ox + 0.04, midY, oz + 0.04],
            [-ox - 0.04, midY, oz + 0.04],
            [railX, midY, oz + landD],
            [railX, railOnSecond ? stairTopY : stairBaseY, -oz],
            [0, midY, oz + landD],
            [0, stairTopY, -oz],
          ] as [number, number, number][]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, rH, 0.06), trimMat);
            p.position.set(px, py + rH / 2, pz);
            stairGrp.add(p);
          }

          houseGroup.add(stairGrp);
          continue;
        }

        const stairs = buildStairs(st, totalRise, { wood: woodFurnMat, steel: trimMat, glass: railMat });
        stairs.position.y = stairBaseY;
        houseGroup.add(stairs);
      }

      // Welcoming Scandinavian Main Entrance (`Huvudentré`) + Canopy + Steps + Planters + Sconces
      const walkMat = new THREE.MeshStandardMaterial({
        color: 0xaeb2b8,
        roughness: 0.88,
      });
      const porch = getPorch(project);
      if (porch) {
        const { door: frontDoor, dir, wall: wallZ, center: wx } = porch;
        const porchD = PORCH_DEPTH;
        if (storyFilter !== 2) {
          const porchW = porch.x1 - porch.x0;
          const porchX = (porch.x0 + porch.x1) / 2;
          const warmLightMat = new THREE.MeshStandardMaterial({
            color: 0xffe4b5,
            emissive: 0xffc66e,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          });
          const planterMat = new THREE.MeshStandardMaterial({
            color: 0x35393f,
            roughness: 0.82,
          });
          const shrubMat = new THREE.MeshStandardMaterial({
            color: 0x456b43,
            roughness: 0.88,
          });

          // Elevated welcoming entry deck
          const deckTop = plinthH - 0.06;
          const eDeck = new THREE.Mesh(
            new THREE.BoxGeometry(porchW, deckTop, porchD),
            deckMat
          );
          eDeck.position.set(porchX, deckTop / 2, wallZ + dir * (porchD / 2));
          eDeck.castShadow = true;
          eDeck.receiveShadow = true;
          houseGroup.add(eDeck);

          // Broad welcoming floating step down to walkway
          const step1 = new THREE.Mesh(
            new THREE.BoxGeometry(porch.step1 - porch.step0, 0.16, 0.55),
            deckMat
          );
          step1.position.set((porch.step0 + porch.step1) / 2, 0.08, wallZ + dir * (porchD + 0.26));
          step1.castShadow = true;
          step1.receiveShadow = true;
          houseGroup.add(step1);

          // Architectural cantilevered entrance canopy with warm wood soffit
          const canopyY = plinthH + 2.48;
          const canopyFascia = new THREE.Mesh(
            new THREE.BoxGeometry(porchW + 0.3, 0.18, porchD + 0.1),
            trimMat
          );
          canopyFascia.position.set(porchX, canopyY + 0.09, wallZ + dir * ((porchD + 0.1) / 2));
          canopyFascia.castShadow = true;
          houseGroup.add(canopyFascia);

          const canopySoffit = new THREE.Mesh(
            new THREE.BoxGeometry(porchW + 0.12, 0.05, porchD - 0.04),
            woodFurnMat
          );
          canopySoffit.position.set(porchX, canopyY - 0.02, wallZ + dir * (porchD / 2));
          houseGroup.add(canopySoffit);

          // Slender steel corner posts framing the porch
          for (const sxOff of [-porchW / 2 + 0.12, porchW / 2 - 0.12]) {
            const postH = canopyY - deckTop;
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, postH, 0.11), trimMat);
            col.position.set(porchX + sxOff, deckTop + postH / 2, wallZ + dir * (porchD - 0.12));
            col.castShadow = true;
            houseGroup.add(col);
          }

          // Two warm recessed canopy downlights
          for (const lxOff of [-0.85, 0.85]) {
            const downlight = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12), warmLightMat);
            downlight.position.set(wx + lxOff, canopyY - 0.045, wallZ + dir * 0.95);
            houseGroup.add(downlight);
          }

          // Flanking exterior wall sconces beside front door
          for (const fxOff of [-frontDoor.width / 2 - 0.32, frontDoor.width / 2 + 0.32]) {
            const onGlass = porch.room.openings.some((o) => {
              const from = porch.room.x + o.offset;
              return o.type === 'window' && o.side === frontDoor.side && wx + fxOff > from - 0.1 && wx + fxOff < from + o.width + 0.1;
            });
            if (onGlass) continue;
            const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.1), trimMat);
            sconce.position.set(wx + fxOff, plinthH + 1.68, wallZ + dir * 0.18);
            houseGroup.add(sconce);
            const glow = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.08), warmLightMat);
            glow.position.set(wx + fxOff, plinthH + 1.56, wallZ + dir * 0.18);
            houseGroup.add(glow);
          }

          // Dark slate planter boxes with lush green shrubs flanking the steps
          for (const pxOff of [-porchW / 2 + 0.35, porchW / 2 - 0.35]) {
            const planter = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.56), planterMat);
            planter.position.set(porchX + pxOff, deckTop + 0.22, wallZ + dir * (porchD - 0.45));
            planter.castShadow = true;
            houseGroup.add(planter);
            const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), shrubMat);
            shrub.position.set(porchX + pxOff, deckTop + 0.62, wallZ + dir * (porchD - 0.45));
            shrub.castShadow = true;
            houseGroup.add(shrub);
          }
        }

        // Wide slate stone walkway leading welcomingly up to the steps
        const walkLen = 4.6;
        const wz = wallZ + dir * (porchD + 0.5 + walkLen / 2);
        const walkway = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, walkLen), walkMat);
        walkway.position.set(wx, 0.02, wz);
        walkway.receiveShadow = true;
        // A garden can have a path of its own to the steps, coming from the side
        const foot = wallZ + dir * (porchD + 0.9);
        const ownPath = project.garden?.areas.some(
          (a) => a.kind === 'paving' && a.width > a.depth && a.x < wx && a.x + a.width > wx && a.y < foot && a.y + a.depth > foot
        );
        if (!ownPath) houseGroup.add(walkway);
      } else {
        const walkway = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 5.2), walkMat);
        walkway.position.set(cx, 0.02, houseBounds.maxY + 2.6);
        walkway.receiveShadow = true;
        houseGroup.add(walkway);
      }

      // Build dynamic Roof Group (liftable via cutaway slider!) — supports true L-shaped intersecting wings
      const roofGroup = new THREE.Group();
      const roof = getRoofModel(project);
      const { wings, eaveY, overhang } = roof;
      const pitchRad = (project.roofPitchDeg * Math.PI) / 180;

      if (project.roofType === 'gable') {
        buildGableRoof(
          roof,
          {
            roof: roofMat,
            facade: extWallMat,
            trim: trimMat,
            soffit: soffitMat,
            lining: intWallMat,
            ridgeBeam: woodFurnMat,
          },
          roofGroup,
          project.skylights,
          project.dormers
        );
        for (const run of wallsToRoof) roofGroup.add(buildWallToRoof(roof, run, intWallMat));
        const gutterMat = new THREE.MeshStandardMaterial({ color: 0x5d6268, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
        // Duller than the main roof, whose sheen turns these steep slopes almost white
        const dormerRoofMat = roofMat.clone();
        dormerRoofMat.metalness = 0.1;
        dormerRoofMat.roughness = 0.85;
        for (const d of project.dormers ?? []) {
          const dormer = buildDormer(roof, d, {
            roof: dormerRoofMat,
            facade: extWallMat,
            trim: trimMat,
            soffit: soffitMat,
            lining: intWallMat,
            glass: clearGlassMat,
            gutter: gutterMat,
          });
          if (dormer) roofGroup.add(dormer);
        }
      }

      wings.forEach((wing) => {
        const rW = wing.width + overhang * 2;
        const rD = wing.depth + overhang * 2;
        const rCx = (wing.minX + wing.maxX) / 2;
        const rCz = (wing.minY + wing.maxY) / 2;

        if (project.roofType === 'flat') {
          const flatRoof = new THREE.Mesh(
            new THREE.BoxGeometry(rW, 0.36, rD),
            roofMat
          );
          flatRoof.position.set(rCx, eaveY + 0.18, rCz);
          flatRoof.castShadow = true;
          flatRoof.receiveShadow = true;
          roofGroup.add(flatRoof);
          const coping = new THREE.Mesh(
            new THREE.BoxGeometry(rW + 0.08, 0.1, rD + 0.08),
            trimMat
          );
          coping.position.set(rCx, eaveY + 0.38, rCz);
          roofGroup.add(coping);
        } else if (project.roofType === 'shed') {
          const span = wing.ridgeAxis === 'x' ? rD : rW;
          const length = wing.ridgeAxis === 'x' ? rW : rD;
          const rise = Math.max(0.65, span * Math.tan(Math.min(pitchRad, (14 * Math.PI) / 180)));
          const shape = new THREE.Shape();
          shape.moveTo(-span / 2, 0);
          shape.lineTo(span / 2, 0);
          shape.lineTo(span / 2, rise + 0.26);
          shape.lineTo(-span / 2, 0.26);
          shape.closePath();
          const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
          if (wing.ridgeAxis === 'x') {
            geo.rotateY(Math.PI / 2);
            geo.translate(rCx - length / 2, eaveY, rCz);
          } else {
            geo.translate(rCx, eaveY, rCz - length / 2);
          }
          const mesh = new THREE.Mesh(geo, roofMat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          roofGroup.add(mesh);
        } else if (project.roofType === 'hip') {
          const rise = Math.max(1.15, (Math.min(rW, rD) / 2) * Math.tan(pitchRad));
          const maxDim = Math.max(rW, rD);
          const roofGeo = new THREE.ConeGeometry(maxDim * 0.72, rise, 4);
          roofGeo.rotateY(Math.PI / 4);
          roofGeo.scale(rW / maxDim, 1, rD / maxDim);
          const roof = new THREE.Mesh(roofGeo, roofMat);
          roof.position.set(rCx, eaveY + rise / 2, rCz);
          roof.castShadow = true;
          roof.receiveShadow = true;
          roofGroup.add(roof);
        }
      });

      for (const s of project.skylights ?? []) {
        const skylight = buildSkylight(roof, project.roofType, s, {
          frame: trimMat,
          lining: intWallMat,
          glass: clearGlassMat,
          shade: project.shading?.skylights ? screenMat : undefined,
        });
        if (skylight) roofGroup.add(skylight);
      }

      const roofPanels = getRoofPanels(project);
      if (roofPanels.length > 0) roofGroup.add(buildRoofPanels(roofPanels));

      // Plain chimney for houses without a stove of their own, unless they are heated by a heat pump
      const hasHeatPump = project.rooms.some((r) => r.furniture?.some((f) => f.kind === 'heat-pump'));
      if (!hasHeatPump && wings.length > 0 && !project.fireplaces?.length && project.roofType === 'gable') {
        const wing = wings[0];
        const chX = wing.minX + wing.width * 0.24;
        const chZ = (wing.minY + wing.maxY) / 2 - wing.depth * 0.1;
        const chH = 1.9;
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, chH, 0.65), trimMat);
        chimney.position.set(chX, getRoofHeightAt(roof, project.roofType, chX, chZ) + chH / 2 - 0.7, chZ);
        chimney.castShadow = true;
        roofGroup.add(chimney);
      }

      // Corner stoves (`hörnkamin`): hearth, log niche, glowing firebox and flue up through the roof
      for (const fp of project.fireplaces ?? []) {
        const shape = getFireplaceShape(fp);
        const { flue, dirX, dirY, cornerX, cornerY } = shape;
        const f2BaseY = plinthH + ceilingH + floorSlabH;
        const stoveBaseY = fp.floor === 2 ? f2BaseY : plinthH;
        const showStove = storyFilter === 'all' || storyFilter === fp.floor;
        const showFlue = showStove || storyFilter === 2;
        if (!showFlue) continue;

        const stoveSteelMat = new THREE.MeshStandardMaterial({
          color: 0x2a2d31,
          roughness: 0.5,
          metalness: 0.45,
        });
        const stoveGroup = new THREE.Group();
        const addPrism = (
          pts: { x: number; y: number }[],
          y0: number,
          y1: number,
          mat: THREE.Material
        ) => {
          const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y)));
          const geo = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
          geo.rotateX(-Math.PI / 2);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.y = y0;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          stoveGroup.add(mesh);
        };

        const chimney = getChimney(project, fp, roof);
        const lowRoof = chimney.throughLowRoof;
        const interiorTopY =
          storyFilter === 1 || lowRoof ? plinthH + ceilingH : storyFilter === 2 ? eaveY : chimney.base + 0.1;
        const flueR = 0.085;
        const stoveH = 1.32;

        // Light plastered fire wall (`brandmur`) on both walls behind stove and flue
        const fireWallY0 = storyFilter === 2 ? f2BaseY : stoveBaseY + 0.03;
        const fireWallY1 = Math.min(
          interiorTopY,
          plinthH + ceilingH + (f2Rooms.length > 0 && storyFilter !== 1 && !lowRoof ? floorSlabH + ceilingH : 0)
        );
        const fireWallH = fireWallY1 - fireWallY0;
        const panelT = 0.05;
        const fireWallMat = new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.92 });
        // In front of a wall pocket the panel ends where the pocket does, at the ceiling
        const atPocket =
          fp.floor === 1 &&
          (project.glassWalls ?? []).some((w) => {
            const [p0, p1] = getPocketSpan(w);
            return fp.x < p1 && fp.x + fp.width > p0 && Math.abs(Math.abs(cornerY - w.y) - getPocketDepth(w)) < 0.1;
          });
        const panelXH = atPocket ? Math.min(fireWallH, plinthH + ceilingH - fireWallY0) : fireWallH;
        const panelX = new THREE.Mesh(
          new THREE.BoxGeometry(fp.width, Math.max(0.01, panelXH), panelT),
          fireWallMat
        );
        panelX.position.set(fp.x + fp.width / 2, fireWallY0 + panelXH / 2, cornerY + (dirY * panelT) / 2);
        const panelZ = new THREE.Mesh(
          new THREE.BoxGeometry(panelT, fireWallH, fp.depth),
          fireWallMat
        );
        panelZ.position.set(cornerX + (dirX * panelT) / 2, fireWallY0 + fireWallH / 2, fp.y + fp.depth / 2);
        for (const panel of storyFilter === 2 && lowRoof ? [] : panelXH > 0 ? [panelX, panelZ] : [panelZ]) {
          panel.receiveShadow = true;
          stoveGroup.add(panel);
        }

        if (showStove) {
          const y = (h: number) => stoveBaseY + h;
          const hearthMat = new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.6 });
          const emberMat = new THREE.MeshStandardMaterial({
            color: 0x4a1c08,
            roughness: 0.9,
            emissive: 0xff5a14,
            emissiveIntensity: 0.32,
          });
          const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa63a });
          const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
          const fireGlassMat = new THREE.MeshStandardMaterial({
            color: 0xffb070,
            roughness: 0.08,
            transparent: true,
            opacity: 0.16,
          });

          addPrism(shape.hearth, y(0.026), y(0.06), hearthMat);
          // Full-depth steel sections with two recesses between them (log niche + firebox)
          addPrism(shape.body, y(0.06), y(0.12), stoveSteelMat);
          addPrism(shape.body, y(0.42), y(0.5), stoveSteelMat);
          addPrism(shape.body, y(1.04), y(stoveH), stoveSteelMat);
          const recess = shape.pentagon(0.8, 0.02);
          addPrism(recess, y(0.12), y(0.42), stoveSteelMat);
          addPrism(recess, y(0.5), y(1.04), emberMat);

          // Everything on the diagonal front lives in a group facing out into the room
          const [, , doorA, doorB] = shape.body;
          const doorW = Math.hypot(doorB.x - doorA.x, doorB.y - doorA.y);
          const front = new THREE.Group();
          front.position.set((doorA.x + doorB.x) / 2, stoveBaseY, (doorA.y + doorB.y) / 2);
          front.rotation.y = Math.atan2(dirX * fp.depth, dirY * fp.width);
          const addFront = (mesh: THREE.Mesh, px: number, py: number, pz: number) => {
            mesh.position.set(px, py, pz);
            front.add(mesh);
          };
          for (const s of [-1, 1]) {
            addFront(
              new THREE.Mesh(new THREE.BoxGeometry(0.05, stoveH - 0.06, 0.05), stoveSteelMat),
              s * (doorW / 2 - 0.025),
              0.06 + (stoveH - 0.06) / 2,
              -0.022
            );
          }
          addFront(
            new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.1, 0.54, 0.012), fireGlassMat),
            0,
            0.77,
            -0.01
          );
          addFront(
            new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.03), handleMat),
            doorW / 2 - 0.03,
            0.77,
            0.02
          );
          const logGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.13, 10);
          logGeo.rotateX(Math.PI / 2);
          for (let row = 0; row < 3; row++) {
            for (let i = 0; i < 5 - row; i++) {
              addFront(
                new THREE.Mesh(logGeo, woodFurnMat),
                (i - (4 - row) / 2) * 0.09,
                0.165 + row * 0.078,
                -0.08
              );
            }
          }
          const fireLogGeo = new THREE.CylinderGeometry(0.035, 0.035, doorW * 0.6, 10);
          fireLogGeo.rotateZ(Math.PI / 2);
          addFront(new THREE.Mesh(fireLogGeo, woodFurnMat), 0, 0.54, -0.07);
          for (const [fxOff, fh] of [
            [-0.15, 0.2],
            [-0.06, 0.34],
            [0.04, 0.27],
            [0.14, 0.18],
          ]) {
            addFront(new THREE.Mesh(new THREE.ConeGeometry(0.05, fh, 10), flameMat), fxOff, 0.56 + fh / 2, -0.09);
            addFront(
              new THREE.Mesh(new THREE.ConeGeometry(0.026, fh * 0.6, 10), flameCoreMat),
              fxOff,
              0.56 + fh * 0.3,
              -0.055
            );
          }
          const fireLight = new THREE.PointLight(0xff8a3c, 2.4, 4.5, 2);
          fireLight.position.set(0, 0.8, 0.5);
          front.add(fireLight);
          stoveGroup.add(front);
        }

        const flueY0 = storyFilter === 2 && fp.floor === 1 ? f2BaseY : stoveBaseY + stoveH;
        const flueTopY = storyFilter === 2 ? fireWallY1 : interiorTopY;
        if (flueTopY > flueY0) {
          const pipe = new THREE.Mesh(
            new THREE.CylinderGeometry(flueR, flueR, flueTopY - flueY0, 20),
            stoveSteelMat
          );
          pipe.position.set(flue.x, (flueY0 + flueTopY) / 2, flue.y);
          pipe.castShadow = true;
          stoveGroup.add(pipe);
        }
        houseGroup.add(stoveGroup);

        // Insulated chimney above the roof lifts together with the roof, unless it stands on the low roof
        if (lowRoof && storyFilter === 1) continue;
        const chimneyParent = lowRoof ? houseGroup : roofGroup;
        const outerR = 0.15;
        const outerH = chimney.top - chimney.base;
        const chimneyPipe = new THREE.Mesh(
          new THREE.CylinderGeometry(outerR, outerR, outerH, 20),
          stoveSteelMat
        );
        chimneyPipe.position.set(flue.x, chimney.base + outerH / 2, flue.y);
        chimneyPipe.castShadow = true;
        chimneyParent.add(chimneyPipe);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.05, 20), trimMat);
        cap.position.set(flue.x, chimney.top + 0.07, flue.y);
        chimneyParent.add(cap);
      }

      // Sliding glass walls: panels on their own tracks and the wall that hides them
      glassPanelsRef.current = [];
      if (storyFilter !== 2) {
        for (const w of project.glassWalls ?? []) {
          if (project.shading?.glassWalls) houseGroup.add(buildGlassShade(w, trimMat, screenMat));
          const inward = w.facing === 'north' ? 1 : -1;
          const depth = getPocketDepth(w);
          const [p0, p1] = getPocketSpan(w);
          const inner = wallThick / 2;
          const pocket = new THREE.Mesh(
            new THREE.BoxGeometry(p1 - p0 + 0.02, ceilingH, depth),
            intWallMat
          );
          // Reaches just past the end of the facade, whose dark edge would otherwise flicker through
          pocket.position.set((p0 + p1) / 2 + (w.pocket === 'west' ? 0.01 : -0.01), plinthH + ceilingH / 2, w.y + (inward * depth) / 2 + inward * 0.02);
          pocket.receiveShadow = true;
          houseGroup.add(pocket);
          // Recessed track in the floor and a lintel over the panels
          const track = new THREE.Mesh(new THREE.BoxGeometry(w.width, 0.02, depth), trimMat);
          track.position.set(w.x + w.width / 2, plinthH + 0.025, w.y + (inward * depth) / 2);
          houseGroup.add(track);
          const lintel = new THREE.Mesh(
            new THREE.BoxGeometry(w.width, ceilingH - GLASS_WALL_H, depth - inner),
            intWallMat
          );
          lintel.position.set(
            w.x + w.width / 2,
            plinthH + (ceilingH + GLASS_WALL_H) / 2,
            w.y + inward * (inner + (depth - inner) / 2)
          );
          houseGroup.add(lintel);

          const panels = getGlassPanels(w, glassCurrentRef.current).map((panel) => {
            const group = new THREE.Group();
            const h = GLASS_WALL_H - 0.05;
            const width = panel.width + 0.03;
            const pane = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.02), clearGlassMat);
            pane.position.y = h / 2;
            group.add(pane);
            for (const s of [-1, 1]) {
              const stile = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), trimMat);
              stile.position.set(s * (width / 2 - 0.025), h / 2, 0);
              const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.05), trimMat);
              rail.position.set(0, h / 2 + s * (h / 2 - 0.03), 0);
              group.add(stile, rail);
            }
            group.position.set(panel.x + panel.width / 2, plinthH + 0.035, panel.y);
            houseGroup.add(group);
            return group;
          });
          glassPanelsRef.current.push({ wall: w, panels });
        }
        for (const p of getGlassPillars(project)) {
          const inward = p.facing === 'north' ? 1 : -1;
          // From just outside the facade to the inside of the lintel, so both halves meet it
          const outer = wallThick / 2 + 0.03;
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(p.width + 0.01, GLASS_WALL_H + 0.02, p.depth + outer + 0.01),
            trimMat
          );
          pillar.position.set(
            p.x + p.width / 2,
            plinthH + GLASS_WALL_H / 2 + 0.01,
            p.y + (inward * (p.depth + 0.01 - outer)) / 2
          );
          pillar.castShadow = true;
          houseGroup.add(pillar);
          const above = new THREE.Mesh(
            new THREE.BoxGeometry(p.width, ceilingH - GLASS_WALL_H, p.depth - wallThick / 2),
            intWallMat
          );
          above.position.set(
            p.x + p.width / 2,
            plinthH + (ceilingH + GLASS_WALL_H) / 2,
            p.y + (inward * (p.depth + wallThick / 2)) / 2
          );
          houseGroup.add(above);
        }
      }

      // TV walls with speakers and sofa, and armchairs by the stove
      const floorBase = (floor: 1 | 2) => (floor === 2 ? plinthH + ceilingH + floorSlabH : plinthH);
      for (const m of project.mediaWalls ?? []) {
        if (storyFilter !== 'all' && storyFilter !== m.floor) continue;
        const n = SIDE_NORMAL[m.facing];
        const corner = buildMediaCorner(m, getMediaLayout(m), furniture);
        if (isMediaWallFreestanding(project, m)) {
          const wall = new THREE.Mesh(
            new THREE.BoxGeometry(m.length, ceilingH, MEDIA_WALL_THICK),
            intWallMat
          );
          wall.position.set(0, ceilingH / 2, -MEDIA_WALL_THICK / 2);
          wall.receiveShadow = true;
          corner.add(wall);
        }
        corner.position.set(m.x, floorBase(m.floor), m.y);
        corner.rotation.y = Math.atan2(n.x, n.y);
        houseGroup.add(corner);
      }
      for (const c of getStoveChairs(project)) {
        if (storyFilter !== 'all' && storyFilter !== c.floor) continue;
        const chair = buildFurnishings(
          [{ kind: 'armchair', x: 0, y: 0, facing: 'north', width: 0.8, depth: 0.82, color: '#C79A4B' }],
          0,
          ceilingH
        );
        chair.position.set(c.x, floorBase(c.floor) + 0.027, c.y);
        chair.rotation.y = Math.atan2(c.x - c.toX, c.y - c.toY);
        houseGroup.add(chair);
      }

      for (const cover of getCovers(project)) {
        if (storyFilter !== 'all' && storyFilter !== cover.floor) continue;
        houseGroup.add(buildCover(cover, floorBase(cover.floor), trimMat));
      }

      // Applied before the meshes are drawn, so planks keep their real width everywhere
      const metricUv = new Map<THREE.Material, number>([
        [extWallMat, project.facadeMaterial === 'plaster' ? 6 : 4.9],
        [deckMat, 3.4],
      ]);
      for (const mat of Object.values(floorMats)) metricUv.set(mat, 3.2);
      applyMetricUv(houseGroup, metricUv);
      applyMetricUv(roofGroup, metricUv);

      const effectiveShowRoof = storyFilter === 'all' && showRoof;
      showRoofRef.current = effectiveShowRoof;
      for (const part of partsInRoof) roofGroup.attach(part);
      roofGroup.position.y = cutawayCurrentRef.current * 5.2;
      roofGroup.visible = effectiveShowRoof && cutawayCurrentRef.current < 0.96;
      houseGroup.add(roofGroup);
      roofGroupRef.current = roofGroup;

      const doors = new Map<string, { target: number; current: number; leaves: THREE.Object3D[] }>();
      houseGroup.traverse((o) => {
        const id = getDoorId(o);
        if (!id) return;
        const door = doors.get(id) ?? { ...(doorsRef.current.get(id) ?? { target: getDoorStart(o), current: getDoorStart(o) }), leaves: [] };
        door.leaves.push(o);
        doors.set(id, door);
        moveDoor(o, door.current);
      });
      // What is not drawn right now keeps its state until it is
      for (const [id, door] of doorsRef.current) if (!doors.has(id)) doors.set(id, { ...door, leaves: [] });
      doorsRef.current = doors;

      lampsRef.current = collectLamps(houseGroup, project);
      receiveLampLight(houseGroup);
      if (groundRef.current) receiveLampLight(groundRef.current);

      shadesRef.current = [];
      houseGroup.traverse((o) => {
        if (!o.userData.shade) return;
        o.visible = shadesDownRef.current;
        shadesRef.current.push(o);
      });

      // Scandinavian trees placed nicely outside house + terrace footprint
      const treeSpots: { dx: number; dz: number; kind: 'birch' | 'pine'; s: number }[] = [
        { dx: -allBounds.width * 0.5 - 5.2, dz: -4.5, kind: 'birch', s: 1.05 },
        { dx: -allBounds.width * 0.5 - 6.8, dz: 3.8, kind: 'pine', s: 1.15 },
        { dx: allBounds.width * 0.5 + 5.8, dz: -3.6, kind: 'pine', s: 1.05 },
        { dx: allBounds.width * 0.5 + 6.4, dz: 4.5, kind: 'birch', s: 0.95 },
        { dx: -11, dz: -allBounds.depth * 0.5 - 7.8, kind: 'birch', s: 1.1 },
        { dx: 11.5, dz: -allBounds.depth * 0.5 - 8.4, kind: 'pine', s: 1.25 },
        { dx: -allBounds.width * 0.5 - 4.0, dz: allBounds.depth * 0.5 + 5.2, kind: 'birch', s: 0.88 },
      ];
      // A project with a garden of its own has its trees there
      if (!project.garden) treeSpots.forEach((sp, i) => {
        const tree =
          sp.kind === 'birch'
            ? buildBirchTree(sp.s, i)
            : buildPineTree(sp.s, i);
        tree.position.set(cx + sp.dx, 0, cz + sp.dz);
        treesGroup.add(tree);
      });

      // Aim camera gently only on initial mount
      if (!hasCenteredRef.current) {
        hasCenteredRef.current = true;
        const dist = fitDistance(houseSpan, camera.aspect);
        camera.position.set(cx + getViewSides(project, cx).open * dist * 0.78, dist * 0.56, cz + dist * 0.88);
        controls.target.set(cx, 1.5, cz);
        controls.update();
      }

      requestRenderRef.current();
    }, [project, storyFilter, showRoof]);

    // 3. Apply lighting / sun preset changes
    useEffect(() => {
      const scene = sceneRef.current;
      const key = keyLightRef.current;
      const hemi = hemiLightRef.current;
      if (!scene || !key || !hemi) return;
      const sun = study && getSun(study.season, study.clock);
      const cfg = sun ? getStudyLight(sun.elevation) : SUN_CONFIG[sunPreset];
      scene.background = new THREE.Color(cfg.sky);
      scene.fog = new THREE.Fog(cfg.fog, 42, 115);
      key.color.setHex(cfg.sunColor);
      key.intensity = cfg.sunIntensity;
      if (sun) {
        const { cx, cz } = boundsCenterRef.current;
        key.target.position.set(cx, 0, cz - 2);
        key.position.set(cx + sun.x * 60, Math.max(0.5, sun.z * 60), cz - 2 + sun.y * 60);
        key.shadow.camera.far = 130;
      } else {
        key.target.position.set(0, 0, 0);
        key.position.set(...cfg.sunPos);
        key.shadow.camera.far = 90;
      }
      key.target.updateMatrixWorld();
      key.shadow.camera.updateProjectionMatrix();
      hemi.color.setHex(cfg.hemiSky);
      hemi.groundColor.setHex(cfg.hemiGround);
      hemi.intensity = cfg.hemiIntensity;
      scene.environmentIntensity = cfg.reflections;
      glowRef.current = cfg.interiorGlow;
      requestRenderRef.current();
    }, [sunPreset, study]);

    // 4. Cutaway roof lift slider
    useEffect(() => {
      cutawayTargetRef.current = cutawayPct / 100;
      requestRenderRef.current();
    }, [cutawayPct]);

    useEffect(() => {
      shadesDownRef.current = shadesDown;
      for (const o of shadesRef.current) o.visible = shadesDown;
      requestRenderRef.current();
    }, [shadesDown]);

    /** The doors as the switch says, with all others shut */
    function resetDoors() {
      const pocket = new Set(
        project.rooms.flatMap((r) => r.openings.filter((o) => o.type === 'pocket-door').map((o) => o.id))
      );
      for (const [id, door] of doorsRef.current) if (!isThingId(id)) door.target = innerDoorsOpen && pocket.has(id) ? 1 : 0;
      requestRenderRef.current();
    }

    useEffect(resetDoors, [innerDoorsOpen]);

    useEffect(() => {
      glassTargetRef.current = glassPct / 100;
      requestRenderRef.current();
    }, [glassPct]);

    const things = useMemo(() => buildWalkMap(project).things, [project]);
    const hasLamps = things.some((t) => t.thing.group === 'lamp');
    const hasCovers = things.some((t) => t.thing.group === 'cover');

    /** Turns on all lamps or draws all blinds, or the other way round */
    function switchAll(group: NonNullable<Thing['group']>, on: boolean) {
      for (const t of things) {
        const state = t.thing.group === group && doorsRef.current.get(t.id);
        if (state) state.target = on ? 1 : 0;
      }
      (group === 'lamp' ? setAllLamps : setAllCovers)(on);
      setWalkThing((w) => (w?.thing.thing.group === group ? { ...w, value: on ? 1 : 0 } : w));
      requestRenderRef.current();
    }

    /** The lamps come on by themselves in the evening */
    function changeSun(preset: SunPreset) {
      setStudy(null);
      if ((preset === 'dusk') !== (sunPreset === 'dusk')) switchAll('lamp', preset === 'dusk');
      setSunPreset(preset);
    }

    function changeHouse({ dusk, lamps, covers }: Partial<HouseSwitches>) {
      if (dusk !== undefined) changeSun(dusk ? 'dusk' : 'noon');
      if (lamps !== undefined) switchAll('lamp', lamps);
      if (covers !== undefined) switchAll('cover', covers);
    }

    const livingRoom = project.rooms.find((r) => r.floor === 1 && r.type === 'living');
    const mediaWall = project.mediaWalls?.find((m) => m.floor === 1);
    // Glass walls side by side are looked at as one
    const firstGlass = project.glassWalls?.[0];
    const glassRow = (project.glassWalls ?? []).filter((w) => w.y === firstGlass?.y);
    const glassX = Math.min(...glassRow.map((w) => w.x));
    const glassWall = firstGlass && {
      y: firstGlass.y,
      facing: firstGlass.facing,
      x: glassX,
      width: Math.max(...glassRow.map((w) => w.x + w.width)) - glassX,
    };
    const hasPocketDoors = project.rooms.some((r) => r.openings.some((o) => o.type === 'pocket-door'));
    const hasShading = Boolean(
      (project.shading?.glassWalls && glassWall) ||
        (project.shading?.skylights && project.skylights?.length) ||
        (project.shading?.pergola && project.terraces.some((t) => t.hasPergola))
    );
    const upperVoid = twoStory ? project.voids?.[0] : undefined;

    const entrySide = project.rooms
      .flatMap((r) => r.openings)
      .find((o) => o.type === 'front-door')?.side;
    // Entrance and garden views swap sides when the house is turned around
    const front = entrySide === 'north' ? -1 : 1;

    const pool = project.garden?.areas.find((a) => a.kind === 'pool');
    const carport = project.garden?.areas.find((a) => a.kind === 'carport');

    const workshop = Boolean(carport?.storage && carport.storageLabel);

    function goToCamera(preset: CameraPreset) {
      const { cx, cz, size } = boundsCenterRef.current;
      const camera = cameraRef.current;
      if (!camera) return;
      const dist = fitDistance(size, camera.aspect);
      let fov = 40;
      const { open, entry } = getViewSides(project, cx);
      if (preset === 'overview') {
        _camTargetPos.set(cx + open * dist * 0.78, dist * 0.56, cz + dist * 0.88);
        _camTargetLook.set(cx, 1.6, cz);
      } else if (preset === 'entrance') {
        _camTargetPos.set(cx + entry * dist * 0.42, 4.6, cz + front * dist * 0.92);
        _camTargetLook.set(cx, 2.4, cz);
      } else if (preset === 'garden') {
        _camTargetPos.set(cx + open * dist * 0.5, 7.5, cz - front * dist * 0.85);
        _camTargetLook.set(cx, 2, cz);
      } else if (preset === 'pool' && pool) {
        const out = pool.y + pool.depth / 2 < cz ? -1 : 1;
        // Stands back further on a phone held upright, to get the whole pool in
        const away = camera.aspect < 1 ? 11 : 7.5;
        fov = camera.aspect < 1 ? 62 : 50;
        if (storyFilter === 2) setStoryFilter('all');
        _camTargetPos.set(pool.x + pool.width * (0.5 + open * 0.42), 3.9, pool.y + pool.depth / 2 + out * away);
        _camTargetLook.set(pool.x + pool.width * (0.5 - open * 0.08), 0.9, pool.y + pool.depth / 2 - out * 3);
      } else if (preset === 'carport' && carport) {
        const c = carport;
        const out = c.facing === 'north' ? -1 : 1;
        const house = c.screen === 'east' ? -1 : 1;
        const away = camera.aspect < 1 ? 13 : 8.5;
        fov = camera.aspect < 1 ? 55 : 48;
        if (storyFilter === 2) setStoryFilter('all');
        _camTargetPos.set(
          c.x + c.width / 2 + house * away * 0.28,
          2.9,
          (out > 0 ? c.y + c.depth : c.y) + out * away
        );
        _camTargetLook.set(c.x + c.width / 2 + house * 0.2, 1.3, c.y + c.depth / 2);
      } else if (preset === 'workshop' && carport) {
        const r = getCarportLayout(carport).rooms.workshop ?? getCarportParts(carport).storage;
        const house = carport.screen === 'east' ? -1 : 1;
        const out = carport.facing === 'north' ? -1 : 1;
        fov = camera.aspect < 1 ? 78 : 66;
        if (storyFilter === 2) setStoryFilter('all');
        // From the corner by the door, towards the window and the tools
        _camTargetPos.set(r.x + r.width / 2 + house * (r.width / 2 - 0.45), 1.75, r.y + r.depth / 2 + out * (r.depth / 2 - 0.5));
        _camTargetLook.set(r.x + r.width / 2 - house * 1.6, 1.15, r.y + r.depth / 2 - out * 1.0);
      } else if (preset === 'plot' && project.garden) {
        const g = project.garden;
        const far = fitDistance(Math.max(g.width, g.depth) * 0.72, camera.aspect);
        const mx = g.x + g.width / 2;
        const mz = g.y + g.depth / 2;
        if (storyFilter === 2) setStoryFilter('all');
        _camTargetPos.set(mx + open * far * 0.42, far * 0.66, mz - front * far * 0.78);
        _camTargetLook.set(mx, 0, mz - front * 2);
      } else if (preset === 'living' && livingRoom) {
        const r = livingRoom;
        fov = 68;
        setStoryFilter('all');
        const stove = project.fireplaces?.find((f) => f.floor === 1);
        // Stand by the wall furthest from the stove and look towards it
        const lookX = stove ? stove.x + stove.width / 2 : r.x + r.width * 0.75;
        const lookZ = stove ? stove.y + stove.depth / 2 : r.y + r.depth * 0.3;
        const west = lookX > r.x + r.width / 2;
        const north = lookZ > r.y + r.depth / 2;
        const blocked = getRoomMediaWalls(project, r).length > 0;
        _camTargetPos.set(
          west ? r.x + 0.3 : r.x + r.width - 0.3,
          PLINTH_H + 1.65,
          // A TV wall stands in the deeper part of the room, so look past its end
          north ? r.y + r.depth * (blocked ? 0.65 : 0.18) : r.y + r.depth * (blocked ? 0.35 : 0.66)
        );
        _camTargetLook.set(lookX, PLINTH_H + 1.55, lookZ);
      } else if (preset === 'media' && mediaWall) {
        const n = SIDE_NORMAL[mediaWall.facing];
        const back = mediaWall.seatDistance + 1.9;
        fov = 62;
        setStoryFilter('all');
        _camTargetPos.set(
          mediaWall.x + n.x * back - n.y * 1.1,
          PLINTH_H + 1.75,
          mediaWall.y + n.y * back - n.x * 1.1
        );
        _camTargetLook.set(mediaWall.x, PLINTH_H + 1.05, mediaWall.y);
      } else if (preset === 'glass' && glassWall) {
        const w = glassWall;
        const out = w.facing === 'north' ? -1 : 1;
        const mid = w.x + w.width / 2;
        if (storyFilter === 2) setStoryFilter('all');
        // Far enough for the whole width to fit in the view, also on a phone held upright
        const away = Math.max(8.5, (w.width * 0.6) / (Math.tan((fov * Math.PI) / 360) * camera.aspect));
        _camTargetPos.set(mid + open * w.width * 0.12, 2.6, w.y + out * away);
        _camTargetLook.set(mid, 1.9, w.y);
      } else if (preset === 'gallery' && upperVoid) {
        const v = upperVoid;
        fov = 68;
        setStoryFilter('all');
        const eye = PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H + 1.65;
        const north = getVoidGlazing(project, v).side === 'north';
        _camTargetPos.set(v.x + 0.6, eye, north ? v.y + v.depth + 0.9 : v.y - 0.9);
        _camTargetLook.set(v.x + v.width, eye - 1.6, v.y + v.depth * (north ? 0.3 : 0.7));
      } else {
        _camTargetPos.set(cx, dist * 1.35, cz + 0.01);
        _camTargetLook.set(cx, 0.5, cz);
      }
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      cameraTransitionRef.current.active = true;
      requestRenderRef.current();
    }

    /** Opens or closes the glass wall, first turning to it if it is out of sight */
    function changeGlass(pct: number) {
      const camera = cameraRef.current;
      if (camera && glassWall) {
        const w = glassWall;
        const beyond = (camera.position.z - w.y) * (w.facing === 'north' ? 1 : -1);
        const b = getBounds(getFloorRooms(project, 1));
        const { x, y, z } = camera.position;
        const indoors = x > b.minX && x < b.maxX && z > b.minY && z < b.maxY && y < 6;
        if (beyond > 0 && !indoors && !cameraTransitionRef.current.active) goToCamera('glass');
      }
      if (storyFilter === 2) setStoryFilter('all');
      setGlassPct(pct);
    }

    const terrace = project.terraces.find((t) => (t.floor ?? 1) === 1);
    const sunNow = study && getSun(study.season, study.clock);
    const sunSpots = !sunNow
      ? []
      : [
          ...(pool ? [{ label: 'Poolen', share: getSunShare(project, pool, sunNow) }] : []),
          ...(terrace ? [{ label: 'Altanen', share: getSunShare(project, terrace, sunNow) }] : []),
        ];

    const isDoorOpen = (id: string) =>
      id === GLASS_DOOR ? glassCurrentRef.current > 0.85 : (doorsRef.current.get(id)?.current ?? 1) > (isThingId(id) ? 0.2 : 0.7);

    /** Opens or shuts a door for whoever walks around, unless they stand in the way */
    function operateDoor(door: WalkDoor) {
      const state = doorsRef.current.get(door.id);
      const glass = door.id === GLASS_DOOR;
      const open = glass ? glassTargetRef.current < 0.5 : state?.target !== 1;
      if (!open && walkMap && walkRef.current && isInTheWay(walkMap, walkRef.current.position, door.id)) return;
      if (glass) setGlassPct(open ? 100 : 0);
      else if (state) state.target = open ? 1 : 0;
      setWalkDoor((d) => (d?.door.id === door.id ? { door: d.door, open } : d));
      setWalkHint(false);
      requestRenderRef.current();
    }
    const operateDoorRef = useRef(operateDoor);
    operateDoorRef.current = operateDoor;

    /** Goes on to the next state of a lamp, a blind or whatever it is */
    function operateThing(thing: WalkThing) {
      const state = doorsRef.current.get(thing.id);
      if (!state) return;
      const value = getNextValue(thing.thing, state.target);
      if (value && walkMap && walkRef.current && isInTheWay(walkMap, walkRef.current.position, thing.id)) return;
      state.target = value;
      setWalkThing((w) => (w?.thing.id === thing.id ? { thing, value } : w));
      setWalkHint(false);
      requestRenderRef.current();
    }
    const operateThingRef = useRef(operateThing);
    operateThingRef.current = operateThing;

    useEffect(() => {
      onWalk?.(walking);
      return () => onWalk?.(false);
    }, [walking, onWalk]);

    function startWalk() {
      setStudy(null);
      setStoryFilter('all');
      setShowRoof(true);
      setCutawayPct(0);
      setWalkHint(true);
      setWalking(true);
    }

    // The walk itself: the camera is lent to someone who stands in the house
    useEffect(() => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const renderer = rendererRef.current;
      if (!walking || !camera || !controls || !renderer) return;
      const before = { position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, near: camera.near };
      cameraTransitionRef.current.active = false;
      controls.enabled = false;
      // Walls are looked at from close by
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      const map = buildWalkMap(project);
      map.blocks.push(...roomBlocksRef.current);
      setWalkMap(map);
      const walk = new WalkControls(map, camera, renderer.domElement, {
        isOpen: isDoorOpen,
        onDoor: (door) => operateDoorRef.current(door),
        onThing: (thing) => operateThingRef.current(thing),
        onSight: (place, door, thing) => {
          setWalkPlace(place);
          setWalkThing(thing && { thing, value: doorsRef.current.get(thing.id)?.target ?? 0 });
          setWalkDoor(
            door && {
              door,
              open: door.id === GLASS_DOOR ? glassTargetRef.current > 0.5 : doorsRef.current.get(door.id)?.target === 1,
            }
          );
        },
        requestRender: () => requestRenderRef.current(),
      });
      walk.look = look;
      walkRef.current = walk;
      requestRenderRef.current();
      const timer = window.setTimeout(() => setWalkHint(false), 12000);
      return () => {
        window.clearTimeout(timer);
        walk.dispose();
        walkRef.current = null;
        setWalkMap(null);
        setWalkPlace(undefined);
        setWalkDoor(undefined);
        setWalkThing(undefined);
        controls.enabled = true;
        camera.position.copy(before.position);
        controls.target.copy(before.target);
        camera.fov = before.fov;
        camera.near = before.near;
        camera.updateProjectionMatrix();
        resetDoors();
      };
    }, [walking, project]);

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#D6E4F2]">
        {/* Isolated WebGL mount container */}
        <div ref={mountRef} className="w-full h-full" />

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F4F5F7] text-[#17191D] p-6 text-center">
            <div>
              <p className="font-display text-lg font-semibold">3D-vyn pausades tillfälligt</p>
              <p className="text-sm text-[#555B66] mt-1">
                WebGL-kontexten återställs. Prova att ladda om sidan om vyn förblir tom.
              </p>
            </div>
          </div>
        )}

        {walking && walkMap && (
          <WalkOverlay
            places={walkMap.places}
            place={walkPlace}
            door={
              walkDoor && {
                label: walkDoor.door.id === GLASS_DOOR ? 'glasväggen' : walkDoor.door.kind === 'gate' ? 'grinden' : walkDoor.door.kind === 'port' ? 'garageporten' : 'dörren',
                open: walkDoor.open,
              }
            }
            thing={
              walkThing && {
                action: walkThing.thing.thing.actions[getStateOf(walkThing.thing.thing, walkThing.value)],
                kind: walkThing.thing.thing.group,
              }
            }
            house={{ dusk: sunPreset === 'dusk', lamps: allLamps, covers: allCovers }}
            hasCovers={hasCovers}
            onHouse={changeHouse}
            onThing={() => walkThing && operateThing(walkThing.thing)}
            showHint={walkHint}
            look={look}
            onLook={(next) => {
              setLook(next);
              saveLook(next);
              if (walkRef.current) walkRef.current.look = next;
            }}
            onGoTo={(place) => {
              const spot = getStandpoint(walkMap, place);
              if (spot) walkRef.current?.goTo(spot);
            }}
            onDoor={() => walkDoor && operateDoor(walkDoor.door)}
            onStick={(x, y) => {
              if (walkRef.current) walkRef.current.stick = { x, y };
              requestRenderRef.current();
            }}
            onLeave={() => setWalking(false)}
          />
        )}

        {/* Top-left house label + always-visible floor & roof visibility controls */}
        <div className={`absolute top-4 left-4 z-20 flex-wrap items-center gap-2 ${walking ? 'hidden' : 'flex'}`}>
          <div className="pointer-events-none px-3 py-1.5 rounded-lg bg-[#17191D]/80 text-white text-xs">
            <span className="font-semibold">{project.name}</span>
            <span className="mx-1.5 opacity-55">·</span>
            <span className="opacity-90">{ROOF_TYPE_LABELS[project.roofType]}</span>
          </div>

          {twoStory && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#DADDE2] shadow-sm">
              {(
                [
                  ['all', 'Alla plan'],
                  [1, 'Plan 1'],
                  [2, 'Plan 2'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={String(mode)}
                  onClick={() => setStoryFilter(mode)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                    storyFilter === mode
                      ? 'bg-[#274C77] text-white'
                      : 'text-[#555B66] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {label}
                </button>
              ))}
              {storyFilter === 'all' && (
                <>
                  <div className="h-4 w-px bg-[#E1E4E8] mx-0.5" />
                  <button
                    onClick={() => setShowRoof((r) => !r)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                      !showRoof
                        ? 'bg-[#17191D] text-white'
                        : 'text-[#555B66] hover:bg-[#F0F2F5]'
                    }`}
                  >
                    {showRoof ? 'Dölj tak' : 'Visa tak'}
                  </button>
                </>
              )}
            </div>
          )}

          {glassWall && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#DADDE2] shadow-sm">
              <span className="pl-2 pr-1 text-[11px] font-medium text-[#555B66] whitespace-nowrap">
                Glasvägg
              </span>
              <button
                onClick={() => changeGlass(0)}
                aria-pressed={glassPct === 0}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                  glassPct === 0 ? 'bg-[#274C77] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                }`}
              >
                Stängd
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={glassPct}
                onChange={(e) => changeGlass(Number(e.target.value))}
                className="w-20 accent-[#274C77] cursor-pointer"
                aria-label="Hur öppen glasväggen är"
              />
              <button
                onClick={() => changeGlass(100)}
                aria-pressed={glassPct === 100}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                  glassPct === 100 ? 'bg-[#274C77] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                }`}
              >
                Öppen
              </button>
            </div>
          )}

          {hasPocketDoors && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#DADDE2] shadow-sm">
              <span className="pl-2 pr-1 text-[11px] font-medium text-[#555B66] whitespace-nowrap">
                Innerdörrar
              </span>
              {[false, true].map((open) => (
                <button
                  key={String(open)}
                  onClick={() => setInnerDoorsOpen(open)}
                  aria-pressed={innerDoorsOpen === open}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    innerDoorsOpen === open ? 'bg-[#274C77] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {open ? 'Öppna' : 'Stängda'}
                </button>
              ))}
            </div>
          )}

          {(
            [
              ...(hasLamps ? [['lamp', 'Lampor', 'Släckta', 'Tända', allLamps]] : []),
              ...(hasCovers ? [['cover', 'Gardiner', 'Uppe', 'Nere', allCovers]] : []),
            ] as ['lamp' | 'cover', string, string, string, boolean][]
          ).map(([group, label, off, on, state]) => (
            <div key={group} className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#DADDE2] shadow-sm">
              <span className="pl-2 pr-1 text-[11px] font-medium text-[#555B66] whitespace-nowrap">{label}</span>
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  onClick={() => switchAll(group, value)}
                  aria-pressed={state === value}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    state === value ? 'bg-[#274C77] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {value ? on : off}
                </button>
              ))}
            </div>
          ))}

          {hasShading && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#DADDE2] shadow-sm">
              <span className="pl-2 pr-1 text-[11px] font-medium text-[#555B66] whitespace-nowrap">
                Solskydd
              </span>
              {[false, true].map((down) => (
                <button
                  key={String(down)}
                  onClick={() => setShadesDown(down)}
                  aria-pressed={shadesDown === down}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    shadesDown === down ? 'bg-[#274C77] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {down ? 'Nere' : 'Uppe'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible Unified Bottom Control Dock (solid/rgba surface — no backdrop-blur over WebGL) */}
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex-col items-center ${walking ? 'hidden' : 'flex'}`}
          style={{ maxWidth: 'min(920px, 94vw)' }}
        >
          {study && sunNow && (
            <div className="mb-2 w-full max-w-[440px] rounded-xl border border-[#DADDE2] bg-white px-4 py-3 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(Object.keys(SEASONS) as Season[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => setStudy({ ...study, season: s })}
                      aria-pressed={study.season === s}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                        study.season === s ? 'bg-[#17191D] text-white' : 'text-[#555B66] hover:bg-[#F0F2F5]'
                      }`}
                    >
                      {SEASONS[s].label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setStudy(null)}
                  title="Stäng solstudien"
                  className="p-1 text-[#555B66] hover:text-[#17191D] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="w-11 text-sm font-semibold font-mono-tabular text-[#17191D]">
                  {formatClock(study.clock)}
                </span>
                <input
                  type="range"
                  min={4}
                  max={22}
                  step={0.25}
                  value={study.clock}
                  onChange={(e) => setStudy({ ...study, clock: Number(e.target.value) })}
                  className="flex-1 min-w-0 accent-[#274C77] cursor-pointer"
                  aria-label="Klockslag"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#555B66]">
                {sunNow.elevation <= 0.5
                  ? 'Solen är nere.'
                  : sunSpots.length > 0
                  ? sunSpots.map((s) => `${s.label} ${Math.round(s.share * 100)} % sol`).join(' · ')
                  : `Solen står ${Math.round(sunNow.elevation)}° över horisonten.`}
              </p>
              <p className="text-[11px] text-[#7A818C]">Räknat för Stockholm med husets skugga, inte trädens.</p>
            </div>
          )}
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-t-md bg-[#17191D]/85 text-white text-[11px] font-medium hover:bg-[#17191D] transition-colors cursor-pointer whitespace-nowrap"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Visa kontroller
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Dölj kontroller
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full overflow-x-auto bg-[#FFFFFF]/96 border border-[#DADDE2] rounded-xl shadow-lg px-4 py-3">
              <div className="flex items-center gap-5 min-w-max">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={startWalk}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap bg-[#274C77] text-white hover:bg-[#1E3B5C] cursor-pointer transition-colors"
                  >
                    <Footprints className="w-3 h-3" />
                    Gå runt i huset
                  </button>
                  <button
                    onClick={() => {
                      setStudy(study ? null : { season: 'summer', clock: 15 });
                      if (!study) goToCamera(project.garden ? 'plot' : 'overview');
                    }}
                    aria-pressed={study !== null}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                      study ? 'bg-[#17191D] text-white' : 'bg-[#F4F5F7] text-[#17191D] hover:bg-[#E7E9ED]'
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    Solstudie
                  </button>
                </div>

                <div className="h-6 w-px bg-[#E1E4E8]" />

                {/* Roof Cutaway Slider */}
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-medium text-[#555B66] whitespace-nowrap">
                    Taklyft
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={cutawayPct}
                    onChange={(e) => setCutawayPct(Number(e.target.value))}
                    className="w-20 accent-[#274C77] cursor-pointer"
                    aria-label="Taklyft genomskärning"
                  />
                  <span className="text-[11px] font-mono-tabular text-[#17191D] w-8">
                    {cutawayPct}%
                  </span>
                </div>

                <div className="h-6 w-px bg-[#E1E4E8]" />

                {/* Facade Swatches */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#555B66] mr-1 whitespace-nowrap">
                    Fasad
                  </span>
                  {(Object.keys(FACADE_META) as FacadeMaterial[]).map((key) => {
                    const meta = FACADE_META[key];
                    const active = project.facadeMaterial === key;
                    return (
                      <button
                        key={key}
                        onClick={() => onChangeFacade(key)}
                        title={meta.label}
                        className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                          active
                            ? 'border-[#274C77] scale-110'
                            : 'border-[#CFD4DC] hover:scale-105'
                        }`}
                        style={{ backgroundColor: meta.hex }}
                      />
                    );
                  })}
                </div>

                <div className="h-6 w-px bg-[#E1E4E8]" />

                {/* Roof Type */}
                <div className="flex items-center gap-1">
                  {(['gable', 'shed', 'flat', 'hip'] as RoofType[]).map((rt) => (
                    <button
                      key={rt}
                      onClick={() => onChangeRoof(rt)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                        project.roofType === rt
                          ? 'bg-[#274C77] text-white'
                          : 'text-[#555B66] hover:bg-[#F0F2F5]'
                      }`}
                    >
                      {ROOF_TYPE_LABELS[rt].replace(' tak', '')}
                    </button>
                  ))}
                </div>

                <div className="h-6 w-px bg-[#E1E4E8]" />

                {/* Sun presets */}
                <div className="flex items-center gap-1">
                  {(Object.keys(SUN_CONFIG) as SunPreset[]).map((sp) => (
                    <button
                      key={sp}
                      onClick={() => changeSun(sp)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                        !study && sunPreset === sp
                          ? 'bg-[#17191D] text-white'
                          : 'text-[#555B66] hover:bg-[#F0F2F5]'
                      }`}
                    >
                      {SUN_CONFIG[sp].label}
                    </button>
                  ))}
                </div>

                <div className="h-6 w-px bg-[#E1E4E8]" />

                {/* Camera Presets */}
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['overview', 'Översikt'],
                      ['entrance', 'Entré'],
                      ['garden', 'Altan'],
                      ...(pool ? [['pool', 'Poolen']] : []),
                      ...(project.garden ? [['plot', 'Trädgården']] : []),
                      ...(carport ? [['carport', 'Carport']] : []),
                      ...(workshop ? [['workshop', 'Verkstaden']] : []),
                      ['top', 'Ovanifrån'],
                      ...(glassWall ? [['glass', 'Glasväggen']] : []),
                      ...(livingRoom ? [['living', 'Vardagsrum inne']] : []),
                      ...(mediaWall ? [['media', 'Tv-väggen']] : []),
                      ...(upperVoid ? [['gallery', 'Galleriet inne']] : []),
                    ] as [CameraPreset, string][]
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      onClick={() => {
                        goToCamera(preset);
                      }}
                      className="px-2 py-1 text-[11px] font-medium text-[#17191D] bg-[#F4F5F7] hover:bg-[#E7E9ED] rounded-md whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Floor filter lives in top-left overlay bar */}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
