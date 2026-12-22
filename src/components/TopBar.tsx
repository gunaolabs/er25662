import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileJson,
  FolderOpen,
  Redo2,
  Undo2,
  Box,
  GitBranch,
  Film,
} from 'lucide-react';
import type { CharacterPreset, WorkspaceMode } from '../studio/types';

export interface TopBarProps {
  workspaceMode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onLoadPreset: (preset: CharacterPreset) => void;
  onExportGLB: () => void;
  onExportOBJ: () => void;
  onExportJSON: () => void;
  onImportJSON: () => void;
  exporting: boolean;
}

const MODE_TABS: { id: WorkspaceMode; label: string; icon: typeof Box }[] = [
  { id: 'mesh', label: 'Mesh', icon: Box },
  { id: 'rig', label: 'Rig', icon: GitBranch },
  { id: 'animate', label: 'Animate', icon: Film },
];

export function TopBar({
  workspaceMode,
  onChangeMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onLoadPreset,
  onExportGLB,
  onExportOBJ,
  onExportJSON,
  onImportJSON,
  exporting,
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const presetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
      if (presetRef.current && !presetRef.current.contains(e.target as Node)) {
        setPresetOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-[#38383c] bg-[#202023] px-2.5 sm:px-4 z-30">
      {/* Zone 1: Single-line brand wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-[14px] sm:text-[15px] font-semibold tracking-tight text-[#e6e6e9] whitespace-nowrap shrink-0">
          Forma3D
        </span>

        {/* Presets menu */}
        <div className="relative hidden sm:block" ref={presetRef}>
          <button
            type="button"
            onClick={() => setPresetOpen((v) => !v)}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-[#e6e6e9] transition-colors whitespace-nowrap shrink-0"
            aria-expanded={presetOpen}
          >
            <span>Templates</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {presetOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full mt-1 w-48 rounded-md border border-[#38383c] bg-[#252528] py-1 shadow-xl z-50"
            >
              {(
                [
                  { id: 'mannequin', label: 'Studio Mannequin', note: '15 bones' },
                  { id: 'mecha', label: 'Armored Mecha', note: '15 bones' },
                  { id: 'quadruped', label: 'Quadruped Bot', note: '14 bones' },
                ] as { id: CharacterPreset; label: string; note: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onLoadPreset(item.id);
                    setPresetOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#e6e6e9] hover:bg-[#38383d] transition-colors"
                >
                  <span>{item.label}</span>
                  <span className="text-[11px] text-[#9a9aa2]">{item.note}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Zone 2: Primary workspace switcher */}
      <nav
        aria-label="Workspace mode"
        className="flex items-center gap-0.5 rounded-md bg-[#18181a] p-0.5 border border-[#323236]"
      >
        {MODE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = workspaceMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeMode(tab.id)}
              aria-pressed={active}
              className={`flex items-center gap-1 sm:gap-1.5 rounded px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e87d2f] ${
                active
                  ? 'bg-[#38383d] text-white'
                  : 'text-[#9a9aa2] hover:text-[#e6e6e9] hover:bg-[#252528]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 hidden sm:block ${active ? 'text-[#e87d2f]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Undo/Redo & primary Export action */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden sm:flex items-center gap-0.5 mr-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="rounded p-1.5 text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            className="rounded p-1.5 text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative" ref={exportRef}>
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            disabled={exporting}
            aria-label="Export"
            aria-expanded={exportOpen}
            className="flex items-center gap-1 sm:gap-1.5 rounded bg-[#e87d2f] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#18120c] hover:bg-[#f28f46] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{exporting ? 'Exporting' : 'Export'}</span>
            <ChevronDown className="h-3 w-3 opacity-80 hidden sm:block" />
          </button>

          {exportOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 w-52 rounded-md border border-[#38383c] bg-[#252528] py-1 shadow-xl z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportGLB();
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#e6e6e9] hover:bg-[#38383d] transition-colors"
              >
                <span className="font-medium">Export .GLB</span>
                <span className="text-[11px] text-[#9a9aa2]">Rig + Anim</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportOBJ();
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#e6e6e9] hover:bg-[#38383d] transition-colors"
              >
                <span className="font-medium">Export .OBJ</span>
                <span className="text-[11px] text-[#9a9aa2]">Mesh only</span>
              </button>
              <div className="my-1 border-t border-[#38383c]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onExportJSON();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#d4d4dc] hover:bg-[#38383d] transition-colors"
              >
                <FileJson className="h-3.5 w-3.5 text-[#9a9aa2]" />
                <span>Save Project (.json)</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onImportJSON();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#d4d4dc] hover:bg-[#38383d] transition-colors"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#9a9aa2]" />
                <span>Open Project (.json)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
