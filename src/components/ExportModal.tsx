import React, { useRef } from 'react';
import { Download, FileJson, Image, Printer, Upload, X, Plus, Trash2 } from 'lucide-react';
import type { HouseProject } from '../types/architecture';
import { PRESET_PROJECTS } from '../data/presets';
import { calcTotalArea } from '../utils/geometry';

interface ExportModalProps {
  project: HouseProject;
  savedProjects: HouseProject[];
  onClose: () => void;
  onSelectProject: (proj: HouseProject) => void;
  onDeleteSavedProject: (id: string) => void;
  onDuplicateProject: () => void;
  onRenameProject: (name: string) => void;
  onExportSvg: () => void;
  onExportPng3d: () => void;
  onExportJson: () => void;
  onImportJson: (proj: HouseProject) => void;
  onPrint: () => void;
}

export function ExportModal({
  project,
  savedProjects,
  onClose,
  onSelectProject,
  onDeleteSavedProject,
  onDuplicateProject,
  onRenameProject,
  onExportSvg,
  onExportPng3d,
  onExportJson,
  onImportJson,
  onPrint,
}: ExportModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.rooms)) {
          onImportJson(parsed);
          onClose();
        }
      } catch {
        // Ignore invalid JSON file
      }
    };
    reader.readAsText(file);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17191D]/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white border border-[#DADDE2] rounded-xl shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EBEDF0]">
          <h2 className="font-display text-lg font-semibold text-[#17191D]">
            Projekt, mallar & export
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-[#555B66] hover:bg-[#F4F5F7] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Active project rename */}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[200px]">
              <span className="text-xs font-medium text-[#555B66] block mb-1">
                Projektnamn
              </span>
              <input
                type="text"
                value={project.name}
                onChange={(e) => onRenameProject(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F4F5F7] border border-[#DADDE2] rounded-md text-[#17191D] focus:outline-none focus:border-[#274C77]"
              />
            </label>
            <button
              onClick={onDuplicateProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#17191D] bg-[#F4F5F7] hover:bg-[#E7E9ED] border border-[#DADDE2] rounded-md cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Spara som kopia
            </button>
          </div>

          {/* Export actions */}
          <div>
            <h3 className="text-xs font-medium text-[#555B66] mb-2.5">Exportera ritning</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                onClick={onExportSvg}
                className="flex flex-col items-start gap-1 p-3 text-left bg-[#FAFBFD] hover:bg-[#F0F3F7] border border-[#DADDE2] rounded-lg cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-[#274C77]" />
                <span className="text-xs font-semibold text-[#17191D]">Planritning SVG</span>
                <span className="text-[11px] text-[#7A818C]">Vektorgrafik</span>
              </button>
              <button
                onClick={onExportPng3d}
                className="flex flex-col items-start gap-1 p-3 text-left bg-[#FAFBFD] hover:bg-[#F0F3F7] border border-[#DADDE2] rounded-lg cursor-pointer transition-colors"
              >
                <Image className="w-4 h-4 text-[#274C77]" />
                <span className="text-xs font-semibold text-[#17191D]">3D-bild PNG</span>
                <span className="text-[11px] text-[#7A818C]">Nuvarande vy</span>
              </button>
              <button
                onClick={onPrint}
                className="flex flex-col items-start gap-1 p-3 text-left bg-[#FAFBFD] hover:bg-[#F0F3F7] border border-[#DADDE2] rounded-lg cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4 text-[#274C77]" />
                <span className="text-xs font-semibold text-[#17191D]">Skriv ut / PDF</span>
                <span className="text-[11px] text-[#7A818C]">A4-utskrift</span>
              </button>
              <button
                onClick={onExportJson}
                className="flex flex-col items-start gap-1 p-3 text-left bg-[#FAFBFD] hover:bg-[#F0F3F7] border border-[#DADDE2] rounded-lg cursor-pointer transition-colors"
              >
                <FileJson className="w-4 h-4 text-[#274C77]" />
                <span className="text-xs font-semibold text-[#17191D]">Spara JSON</span>
                <span className="text-[11px] text-[#7A818C]">Projektfil</span>
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-4">
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs text-[#274C77] hover:underline cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importera sparad JSON-ritning
              </button>
              <a
                href="/floorplan.zip"
                download="floorplan.zip"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#274C77] hover:underline cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ladda ner alla filer (floorplan.zip)
              </a>
            </div>
          </div>

          {/* Saved projects */}
          <div>
            <h3 className="text-xs font-medium text-[#555B66] mb-2">
              Dina sparade ritningar
            </h3>
            <div className="divide-y divide-[#EBEDF0] border border-[#DADDE2] rounded-lg overflow-hidden">
              {savedProjects.map((p) => {
                const st = calcTotalArea(p);
                const active = p.id === project.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3.5 py-2.5 ${
                      active ? 'bg-[#F0F4F9]' : 'bg-white hover:bg-[#FAFBFD]'
                    }`}
                  >
                    <button
                      onClick={() => {
                        onSelectProject(p);
                        onClose();
                      }}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <div className="text-sm font-medium text-[#17191D]">
                        {p.name}
                        {active && (
                          <span className="ml-2 text-[11px] font-normal text-[#274C77]">
                            Aktiv
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#7A818C] tabular-nums">
                        {p.style} · {st.boa} m² · {p.rooms.length} rum
                      </div>
                    </button>
                    {savedProjects.length > 1 && (
                      <button
                        onClick={() => onDeleteSavedProject(p.id)}
                        title="Ta bort"
                        className="p-1.5 text-[#7A818C] hover:text-[#9B2C2C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Starter templates */}
          <div>
            <h3 className="text-xs font-medium text-[#555B66] mb-2">
              Starta från en svensk husmall
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRESET_PROJECTS.map((preset) => {
                const st = calcTotalArea(preset);
                return (
                  <button
                    key={preset.id}
                    onClick={() => {
                      onSelectProject({
                        ...JSON.parse(JSON.stringify(preset)),
                        id: `${preset.id}-${Date.now().toString(36)}`,
                      });
                      onClose();
                    }}
                    className="text-left p-3.5 bg-[#FAFBFD] hover:bg-[#F0F3F7] border border-[#DADDE2] rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#17191D]">
                        {preset.name}
                      </span>
                      <span className="text-xs font-mono-tabular text-[#555B66]">
                        {st.boa} m²
                      </span>
                    </div>
                    <p className="text-xs text-[#555B66] mt-0.5">{preset.style}</p>
                    <p className="text-[11px] text-[#7A818C] mt-1 line-clamp-2">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
