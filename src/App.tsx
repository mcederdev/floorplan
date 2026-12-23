import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Building2,
  Download,
  LayoutDashboard,
  Loader2,
  MessageSquareText,
  PanelRightOpen,
  Table2,
} from 'lucide-react';
import { PRESET_PROJECTS } from './data/presets';
import {
  type ActiveTab,
  type ArchitectMessage,
  type FacadeMaterial,
  type HouseProject,
  type RoofType,
  type Room,
} from './types/architecture';
import { FloorPlan2D, type FloorPlan2DHandle } from './components/FloorPlan2D';
import type { HouseViewer3DHandle } from './components/HouseViewer3D';
import { ElevationView } from './components/ElevationView';
import { AreaSchedule } from './components/AreaSchedule';
import { ArchitectPanel } from './components/ArchitectPanel';
import { RoomInspector } from './components/RoomInspector';
import { ExportModal } from './components/ExportModal';
import {
  calcTotalArea,
  getBounds,
  getFloorRooms,
  makeId,
  mirrorProjectHorizontally,
  mirrorProjectVertically,
} from './utils/geometry';

// Three.js is by far the largest part of the app, so it loads when the 3D tab first opens
const HouseViewer3D = lazy(() =>
  import('./components/HouseViewer3D').then((m) => ({ default: m.HouseViewer3D }))
);

const TABS = [
  { id: 'plan', label: 'Planritning', short: 'Plan', icon: LayoutDashboard },
  { id: 'model3d', label: '3D-modell', short: '3D', icon: Box },
  { id: 'elevation', label: 'Fasader', short: 'Fasader', icon: Building2 },
  { id: 'schedule', label: 'Rum & yta', short: 'Ytor', icon: Table2 },
] as const satisfies readonly { id: ActiveTab; label: string; short: string; icon: unknown }[];

const STORAGE_KEY = 'ritstudio_projects_v24';
const ACTIVE_KEY = 'ritstudio_active_id_v24';

const INITIAL_SUGGESTIONS = [
  'Lägg till bastu och relaxavdelning vid badrummet',
  'Rita om huset som ett funkishus i 2 plan med platt tak',
  'Byt till Falu rödfärg och gör vardagsrummet större',
];

function createWelcomeMessage(project: HouseProject): ArchitectMessage {
  const stats = calcTotalArea(project);
  return {
    id: 'welcome',
    role: 'architect',
    content: `Välkommen! Här är **${project.name}**, ${stats.boa} m² boarea. Tryck på ett rum i planritningen för att ändra mått, fönster och dörrar, eller skriv här vad du vill göra så ritar jag om huset.`,
    timestamp: new Date().toISOString(),
  };
}

/**
 * When the storage version is bumped, untouched templates are replaced by the new ones, but
 * everything the user has drawn or changed is carried over from the latest older version.
 */
function loadOlderProjects(): HouseProject[] {
  const versionOf = (key: string) => Number(/^ritstudio_projects_v(\d+)$/.exec(key)?.[1] ?? NaN);
  const current = versionOf(STORAGE_KEY);
  const newest = Object.keys(localStorage)
    .filter((k) => versionOf(k) < current)
    .sort((a, b) => versionOf(b) - versionOf(a))[0];
  const parsed: unknown = newest ? JSON.parse(localStorage.getItem(newest) ?? '[]') : [];
  if (!Array.isArray(parsed)) return [];
  // Templates carry a whole-hour timestamp, saved edits always have milliseconds
  const isEdited = (p: HouseProject) => /\.\d+Z$/.test(p.updatedAt ?? '');
  return parsed
    .filter((p): p is HouseProject => Array.isArray(p?.rooms) && isEdited(p))
    .map((p) =>
      PRESET_PROJECTS.some((preset) => preset.id === p.id)
        ? { ...p, id: makeId(p.id), name: `${p.name} (tidigare version)` }
        : p
    );
}

function loadInitialState(): { projects: HouseProject[]; active: HouseProject } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].rooms) {
        const activeId = localStorage.getItem(ACTIVE_KEY);
        const found = parsed.find((p: HouseProject) => p.id === activeId) ?? parsed[0];
        return { projects: parsed, active: found };
      }
    }
  } catch {
    // Fallback to default preset
  }
  const starter = JSON.parse(JSON.stringify(PRESET_PROJECTS[0])) as HouseProject;
  let older: HouseProject[] = [];
  try {
    older = loadOlderProjects();
  } catch {
    // Unreadable older data must never stop the app from starting
  }
  return { projects: [starter, ...older], active: starter };
}

export default function App() {
  const initial = useRef(loadInitialState());
  const [savedProjects, setSavedProjects] = useState<HouseProject[]>(
    initial.current.projects
  );
  const [project, setProject] = useState<HouseProject>(initial.current.active);
  const [historyPast, setHistoryPast] = useState<HouseProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HouseProject[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('plan');
  const [activeFloor, setActiveFloor] = useState<1 | 2>(1);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [showArchitect, setShowArchitect] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [showExport, setShowExport] = useState(false);

  const [messages, setMessages] = useState<ArchitectMessage[]>(() => [
    createWelcomeMessage(initial.current.active),
  ]);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(INITIAL_SUGGESTIONS);
  const [architectLoading, setArchitectLoading] = useState(false);
  const [architectError, setArchitectError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const planRef = useRef<FloorPlan2DHandle | null>(null);
  const viewer3dRef = useRef<HouseViewer3DHandle | null>(null);

  // Persist projects to localStorage
  useEffect(() => {
    try {
      const exists = savedProjects.some((p) => p.id === project.id);
      const next = exists
        ? savedProjects.map((p) => (p.id === project.id ? project : p))
        : [project, ...savedProjects];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(ACTIVE_KEY, project.id);
      if (!exists) setSavedProjects(next);
    } catch {
      // Ignore storage quota errors
    }
  }, [project, savedProjects]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((cur) => (cur === text ? null : cur)), 2800);
  }, []);

  const commitProjectChange = useCallback(
    (next: HouseProject, pushHistory = true) => {
      if (pushHistory) {
        setHistoryPast((prev) => [...prev.slice(-24), project]);
        setHistoryFuture([]);
      }
      const stamped = { ...next, updatedAt: new Date().toISOString() };
      setProject(stamped);
      setSavedProjects((list) =>
        list.some((p) => p.id === stamped.id)
          ? list.map((p) => (p.id === stamped.id ? stamped : p))
          : [stamped, ...list]
      );
    },
    [project]
  );

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [project, ...f.slice(0, 24)]);
    setProject(prev);
  }, [historyPast, project]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-24), project]);
    setProject(next);
  }, [historyFuture, project]);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo]);

  const handleUpdateRoom = useCallback(
    (roomId: string, patch: Partial<Room>, pushHistory = true) => {
      const next: HouseProject = {
        ...project,
        rooms: project.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
      };
      commitProjectChange(next, pushHistory);
    },
    [project, commitProjectChange]
  );

  const handleAddRoom = useCallback(() => {
    const floorRooms = getFloorRooms(project, activeFloor);
    const bounds = getBounds(floorRooms);
    const newRoom: Room = {
      id: makeId('room'),
      name: 'Nytt rum',
      type: 'bedroom',
      floor: activeFloor,
      x: bounds.maxX,
      y: bounds.minY,
      width: 3.5,
      depth: 3.5,
      floorFinish: 'oak',
      openings: [
        { id: makeId('op'), side: 'south', type: 'window', offset: 1.0, width: 1.4 },
      ],
    };
    commitProjectChange({ ...project, rooms: [...project.rooms, newRoom] }, true);
    setSelectedRoomId(newRoom.id);
    setActiveTab('plan');
    showToast('Nytt rum tillagt på ritningen');
  }, [project, activeFloor, commitProjectChange, showToast]);

  const handleDeleteRoom = useCallback(
    (roomId: string) => {
      if (project.rooms.length <= 1) {
        showToast('Huset måste ha minst ett rum');
        return;
      }
      commitProjectChange(
        { ...project, rooms: project.rooms.filter((r) => r.id !== roomId) },
        true
      );
      if (selectedRoomId === roomId) setSelectedRoomId(null);
    },
    [project, selectedRoomId, commitProjectChange, showToast]
  );

  const handleSendToArchitect = useCallback(
    async (text: string) => {
      const userMsg: ArchitectMessage = {
        id: makeId('msg-u'),
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setArchitectLoading(true);
      setArchitectError(null);

      try {
        const res = await fetch('/api/architect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            currentProject: project,
            history: messages.slice(-6).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Kunde inte nå arkitekten.');
        }

        let didUpdate = false;
        if (data.project && Array.isArray(data.project.rooms) && data.project.rooms.length > 0) {
          commitProjectChange(data.project as HouseProject, true);
          setSelectedRoomId(null);
          didUpdate = true;
          const hasF2 = data.project.rooms.some((r: Room) => r.floor === 2);
          if (!hasF2 && activeFloor === 2) setActiveFloor(1);
          showToast('Ritningen har uppdaterats');
        }

        setMessages((prev) => [
          ...prev,
          {
            id: makeId('msg-a'),
            role: 'architect',
            content: data.reply,
            timestamp: new Date().toISOString(),
            didUpdatePlan: didUpdate,
          },
        ]);
        if (Array.isArray(data.suggestedPrompts) && data.suggestedPrompts.length > 0) {
          setSuggestedPrompts(data.suggestedPrompts);
        }
      } catch (err: any) {
        setArchitectError(err?.message || 'Ett fel uppstod vid kontakt med arkitekten.');
      } finally {
        setArchitectLoading(false);
      }
    },
    [project, messages, activeFloor, commitProjectChange, showToast]
  );

  function triggerDownload(filename: string, url: string) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function handleExportSvg() {
    if (activeTab !== 'plan') {
      setActiveTab('plan');
      showToast('Växla till Planritning och klicka exportera SVG igen');
      return;
    }
    const markup = planRef.current?.getSvgMarkup();
    if (!markup) {
      showToast('Kunde inte skapa SVG-fil');
      return;
    }
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(`${project.name.toLowerCase().replace(/\s+/g, '-')}-plan-${activeFloor}.svg`, url);
    URL.revokeObjectURL(url);
    showToast('Planritning nedladdad (SVG)');
  }

  function handleExportPng3d() {
    if (activeTab !== 'model3d') {
      setActiveTab('model3d');
      showToast('Öppnade 3D-modellen — klicka 3D-bild PNG igen');
      return;
    }
    const dataUrl = viewer3dRef.current?.captureSnapshot();
    if (!dataUrl) {
      showToast('Kunde inte ta bild av 3D-vyn');
      return;
    }
    triggerDownload(`${project.name.toLowerCase().replace(/\s+/g, '-')}-3d.png`, dataUrl);
    showToast('3D-bild sparad (PNG)');
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    triggerDownload(`${project.name.toLowerCase().replace(/\s+/g, '-')}.json`, url);
    URL.revokeObjectURL(url);
    showToast('Projekt sparat som JSON');
  }

  const selectedRoom = project.rooms.find((r) => r.id === selectedRoomId) ?? null;

  return (
    <div className="flex flex-col h-dvh w-full overflow-hidden bg-[#F4F5F7]">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="no-print h-14 px-5 bg-white border-b border-[#DADDE2] flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('plan');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#17191D] whitespace-nowrap shrink-0"
        >
          Ritstudio
        </a>

        {/* Zone 2: Clean single-line navigation tabs */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {TABS.map(({ id: tab, label }) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab
                  ? 'border-[#274C77] text-[#17191D]'
                  : 'border-transparent text-[#555B66] hover:text-[#17191D]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            onClick={() => setShowExport(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-[#274C77] hover:bg-[#1E3B5C] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="hidden sm:inline">Spara & exportera</span>
            <span className="sm:hidden inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Spara
            </span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Primary Canvas Viewport */}
        <main className="flex-1 min-w-0 h-full relative">
          {activeTab === 'plan' && (
            <FloorPlan2D
              ref={planRef}
              project={project}
              activeFloor={activeFloor}
              onChangeFloor={setActiveFloor}
              selectedRoomId={selectedRoomId}
              onSelectRoom={setSelectedRoomId}
              onUpdateRoom={handleUpdateRoom}
              onAddRoom={handleAddRoom}
              onMirrorHorizontal={() => {
                commitProjectChange(mirrorProjectHorizontally(project), true);
                showToast('Huset spegelvänt i sidled');
              }}
              onMirrorVertical={() => {
                commitProjectChange(mirrorProjectVertically(project), true);
                showToast('Huset vänt norr/söder');
              }}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={historyPast.length > 0}
              canRedo={historyFuture.length > 0}
            />
          )}

          {activeTab === 'model3d' && (
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center gap-2 text-sm text-[#555B66]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Bygger 3D-modellen…
                </div>
              }
            >
            <HouseViewer3D
              ref={viewer3dRef}
              project={project}
              onChangeFacade={(facadeMaterial: FacadeMaterial) =>
                commitProjectChange(
                  {
                    ...project,
                    facadeMaterial,
                    trimColor: facadeMaterial === 'falu-red' ? '#F2EFE9' : '#22252A',
                  },
                  true
                )
              }
              onChangeRoof={(roofType: RoofType) =>
                commitProjectChange(
                  {
                    ...project,
                    roofType,
                    roofPitchDeg:
                      roofType === 'flat'
                        ? 0
                        : roofType === 'shed'
                        ? 10
                        : project.roofPitchDeg || 22,
                  },
                  true
                )
              }
            />
            </Suspense>
          )}

          {activeTab === 'elevation' && <ElevationView project={project} />}

          {activeTab === 'schedule' && (
            <AreaSchedule
              project={project}
              onSelectRoomAndOpenPlan={(roomId) => {
                const room = project.rooms.find((r) => r.id === roomId);
                if (room) setActiveFloor(room.floor);
                setSelectedRoomId(roomId);
                setActiveTab('plan');
              }}
              onDeleteRoom={handleDeleteRoom}
              onAddRoom={handleAddRoom}
            />
          )}

          {/* Reopen architect button when panel collapsed */}
          {!showArchitect && (
            <button
              onClick={() => setShowArchitect(true)}
              className="no-print absolute top-4 right-4 z-20 hidden lg:inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#DADDE2] shadow-sm rounded-md text-xs font-medium text-[#17191D] hover:bg-[#F4F5F7] cursor-pointer"
            >
              <PanelRightOpen className="w-4 h-4 text-[#274C77]" />
              Arkitekt
            </button>
          )}
        </main>

        {/* Right Side Panel: Architect Chat + Contextual Room Inspector */}
        {showArchitect && (
          <aside className="no-print hidden lg:flex flex-col w-[360px] shrink-0 border-l border-[#DADDE2] bg-white h-full overflow-hidden">
            <div className="flex-1 min-h-0">
              <ArchitectPanel
                messages={messages}
                suggestedPrompts={suggestedPrompts}
                loading={architectLoading}
                error={architectError}
                onSend={handleSendToArchitect}
                onCollapse={() => setShowArchitect(false)}
                onClearError={() => setArchitectError(null)}
                onResetChat={() => {
                  setMessages([createWelcomeMessage(project)]);
                  setSuggestedPrompts(INITIAL_SUGGESTIONS);
                  setArchitectError(null);
                }}
              />
            </div>

            {selectedRoom && activeTab === 'plan' && (
              <RoomInspector
                room={selectedRoom}
                onUpdate={(patch, commit) =>
                  handleUpdateRoom(selectedRoom.id, patch, commit ?? true)
                }
                onDelete={() => handleDeleteRoom(selectedRoom.id)}
                onClose={() => setSelectedRoomId(null)}
              />
            )}
          </aside>
        )}
      </div>

      {/* Bottom navigation on phones */}
      <nav className="no-print md:hidden shrink-0 grid grid-cols-5 bg-white border-t border-[#DADDE2] pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ id: tab, short, icon: Icon }) => (
          <button
            key={tab}
            onClick={() => {
              setActiveTab(tab);
              setShowArchitect(false);
            }}
            aria-current={activeTab === tab ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium cursor-pointer ${
              activeTab === tab ? 'text-[#274C77]' : 'text-[#555B66]'
            }`}
          >
            <Icon className="w-5 h-5" />
            {short}
          </button>
        ))}
        <button
          onClick={() => {
            setSelectedRoomId(null);
            setShowArchitect(true);
          }}
          className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-[#555B66] cursor-pointer"
        >
          <MessageSquareText className="w-5 h-5" />
          Arkitekt
        </button>
      </nav>
      {/* Tablets have the top tabs but no side panel */}
      {!showArchitect && (
        <button
          onClick={() => setShowArchitect(true)}
          className="no-print hidden md:inline-flex lg:hidden fixed bottom-14 right-4 z-30 items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#DADDE2] shadow-md rounded-full text-xs font-medium text-[#17191D] cursor-pointer"
        >
          <MessageSquareText className="w-4 h-4 text-[#274C77]" />
          Arkitekt
        </button>
      )}

      {/* Room editor when the side panel is closed: a sheet on small screens, a card on large ones */}
      {selectedRoom && activeTab === 'plan' && !showArchitect && (
        <div className="no-print fixed inset-x-0 bottom-0 z-40 max-h-[48dvh] lg:left-auto lg:right-4 lg:bottom-12 lg:w-[340px] lg:max-h-[70dvh] lg:rounded-lg overflow-y-auto bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]">
          <RoomInspector
            room={selectedRoom}
            onUpdate={(patch, commit) => handleUpdateRoom(selectedRoom.id, patch, commit ?? true)}
            onDelete={() => handleDeleteRoom(selectedRoom.id)}
            onClose={() => setSelectedRoomId(null)}
          />
        </div>
      )}

      {/* Mobile slide-up sheet for Architect when narrow screen */}
      {showArchitect && (
        <div className="no-print lg:hidden fixed inset-x-0 bottom-0 z-40 h-[60dvh] border-t border-[#DADDE2] shadow-2xl bg-white">
          <ArchitectPanel
            messages={messages}
            suggestedPrompts={suggestedPrompts}
            loading={architectLoading}
            error={architectError}
            onSend={handleSendToArchitect}
            onCollapse={() => setShowArchitect(false)}
            onClearError={() => setArchitectError(null)}
            onResetChat={() => {
              setMessages([createWelcomeMessage(project)]);
              setSuggestedPrompts(INITIAL_SUGGESTIONS);
              setArchitectError(null);
            }}
          />
        </div>
      )}

      {/* Export & Project Management Modal */}
      {showExport && (
        <ExportModal
          project={project}
          savedProjects={savedProjects}
          onClose={() => setShowExport(false)}
          onSelectProject={(proj) => {
            setProject(proj);
            setActiveFloor(1);
            setSelectedRoomId(null);
            setHistoryPast([]);
            setHistoryFuture([]);
            setMessages([createWelcomeMessage(proj)]);
            showToast(`Öppnade ${proj.name}`);
          }}
          onDeleteSavedProject={(id) => {
            const next = savedProjects.filter((p) => p.id !== id);
            setSavedProjects(next);
            if (project.id === id && next.length > 0) {
              setProject(next[0]);
            }
          }}
          onDuplicateProject={() => {
            const copy: HouseProject = {
              ...JSON.parse(JSON.stringify(project)),
              id: makeId('proj'),
              name: `${project.name} (kopia)`,
              updatedAt: new Date().toISOString(),
            };
            setSavedProjects((prev) => [copy, ...prev]);
            setProject(copy);
            showToast('Kopia skapad');
          }}
          onRenameProject={(name) => commitProjectChange({ ...project, name }, false)}
          onExportSvg={handleExportSvg}
          onExportPng3d={handleExportPng3d}
          onExportJson={handleExportJson}
          onImportJson={(proj) => {
            const imported: HouseProject = {
              ...proj,
              id: proj.id || makeId('imp'),
              updatedAt: new Date().toISOString(),
            };
            setSavedProjects((prev) => [imported, ...prev]);
            setProject(imported);
            setActiveFloor(1);
            setSelectedRoomId(null);
            showToast(`Importerade ${imported.name}`);
          }}
          onPrint={() => {
            setShowExport(false);
            window.setTimeout(() => window.print(), 150);
          }}
        />
      )}

      {/* Subtle transient feedback toast */}
      {toast && (
        <div className="no-print fixed bottom-20 md:bottom-5 left-5 z-50 px-3.5 py-2 bg-[#17191D] text-white text-xs font-medium rounded-md shadow-lg pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
