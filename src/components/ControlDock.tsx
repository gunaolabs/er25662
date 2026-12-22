import { ChevronDown, ChevronUp, Layers, Link2, Pause, Play, RotateCcw, Unlink, Waves } from 'lucide-react';
import type { AssetModelId } from './InspectionDrawer';

export interface DockOption {
  id: string;
  label: string;
}

export interface DockPartOption {
  id: string;
  label: string;
  shortLabel: string;
  dims: string;
}

interface ControlDockProps {
  asset: AssetModelId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  animOptions: DockOption[];
  animationMode: string;
  onChangeAnimationMode: (mode: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  animSpeed: number;
  onChangeAnimSpeed: (speed: number) => void;
  explodeAmount: number;
  onChangeExplodeAmount: (val: number) => void;
  showWaterline?: boolean;
  onToggleWaterline?: () => void;
  cabinCutaway?: boolean;
  onToggleCabinCutaway?: () => void;
  harpoonDetached?: boolean;
  onToggleDetachHarpoon?: () => void;
  partOptions: DockPartOption[];
  focusedPart: string;
  onChangeFocusedPart: (part: string) => void;
  cameraOptions: DockOption[];
  activeCamera: string;
  onSelectCamera: (preset: string) => void;
}

export function ControlDock({
  asset,
  collapsed,
  onToggleCollapse,
  animOptions,
  animationMode,
  onChangeAnimationMode,
  isPlaying,
  onTogglePlay,
  animSpeed,
  onChangeAnimSpeed,
  explodeAmount,
  onChangeExplodeAmount,
  showWaterline = true,
  onToggleWaterline,
  cabinCutaway = false,
  onToggleCabinCutaway,
  harpoonDetached = false,
  onToggleDetachHarpoon,
  partOptions,
  focusedPart,
  onChangeFocusedPart,
  cameraOptions,
  activeCamera,
  onSelectCamera,
}: ControlDockProps) {
  const activePartSpec =
    focusedPart === 'all' ? null : partOptions.find((p) => p.id === focusedPart) ?? null;

  return (
    <div className="fixed bottom-4 left-4 xl:left-1/2 xl:-translate-x-1/2 z-20 w-[min(820px,calc(100vw-220px))] flex flex-col items-center pointer-events-none">
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-lg bg-white border border-b-0 border-[#D5E0EA] text-xs font-medium text-[#52677D] hover:text-[#162436] shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {/* Main Dock Surface (Solid opaque surface over WebGL, no backdrop-filter) */}
      <div
        className={`pointer-events-auto w-full bg-white border border-[#D5E0EA] rounded-xl shadow-[0_12px_32px_rgba(22,36,54,0.1)] transition-all duration-200 ease-out overflow-hidden ${
          collapsed
            ? 'max-h-0 opacity-0 border-transparent pointer-events-none translate-y-3'
            : 'max-h-[340px] opacity-100 translate-y-0'
        }`}
      >
        <div className="px-4 py-3 space-y-3">
          {/* Row 1: Animation + Mode Action + Exploded View + Camera Views */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTogglePlay}
                disabled={animationMode === 'static'}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#1E4E79] hover:bg-[#163C5E] disabled:bg-[#C6D4E1] text-white transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isPlaying && animationMode !== 'static' ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>

              <div className="flex items-center gap-0.5 p-1 bg-[#EBF1F6] rounded-lg">
                {animOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAnimationMode(opt.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      animationMode === opt.id
                        ? 'bg-white text-[#162436] shadow-2xs'
                        : 'text-[#52677D] hover:text-[#162436]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {(asset === 'mercusuar' ||
                asset === 'mediumsailboat' ||
                asset === 'fishingboat' ||
                asset === 'sailboat' ||
                asset === 'boat') &&
                onToggleWaterline && (
                  <button
                    type="button"
                    onClick={onToggleWaterline}
                    aria-pressed={showWaterline}
                    title={
                      asset === 'mercusuar'
                        ? 'Toggle coastal waterbase and shoreline foam (Shortcut: W)'
                        : 'Toggle translucent waterline diorama (Shortcut: W)'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showWaterline
                        ? 'bg-[#0EA5A4] hover:bg-[#0C8C8B] text-white shadow-2xs'
                        : 'bg-[#F4F7FA] hover:bg-[#EBF1F6] text-[#162436] border border-[#D5E0EA]'
                    }`}
                  >
                    <Waves className="w-3.5 h-3.5" />
                    <span>
                      {asset === 'mercusuar'
                        ? showWaterline
                          ? 'Waterbase'
                          : 'Dry Cliff'
                        : showWaterline
                          ? 'Waterline'
                          : 'Dry Dock'}
                    </span>
                  </button>
                )}

              {(asset === 'mercusuar' || asset === 'mediumsailboat') && onToggleCabinCutaway && (
                <button
                  type="button"
                  onClick={onToggleCabinCutaway}
                  aria-pressed={cabinCutaway}
                  title={
                    asset === 'mercusuar'
                      ? 'Slice open front octagonal walls to inspect all 4 interior levels, spiral stairs & watch room (Shortcut: C)'
                      : 'Lift cabin roof to inspect forward bunks, chart desk & saloon interior (Shortcut: C)'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cabinCutaway
                      ? 'bg-[#1E4E79] hover:bg-[#163C5E] text-white shadow-2xs'
                      : 'bg-[#F4F7FA] hover:bg-[#EBF1F6] text-[#162436] border border-[#D5E0EA]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{cabinCutaway ? 'Cutaway On' : 'Cutaway'}</span>
                </button>
              )}

              {asset === 'harpoon' && onToggleDetachHarpoon && (
                <button
                  type="button"
                  onClick={onToggleDetachHarpoon}
                  aria-pressed={harpoonDetached}
                  title="Detach or attach the barbed steel harpoon spear (Shortcut: D)"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    harpoonDetached
                      ? 'bg-[#0EA5A4] hover:bg-[#0C8C8B] text-white shadow-2xs'
                      : 'bg-[#F4F7FA] hover:bg-[#EBF1F6] text-[#162436] border border-[#D5E0EA]'
                  }`}
                >
                  {harpoonDetached ? (
                    <Link2 className="w-3.5 h-3.5" />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" />
                  )}
                  <span>{harpoonDetached ? 'Attach Harpoon' : 'Detach Harpoon'}</span>
                </button>
              )}

              <div className="hidden xl:flex items-center gap-1.5 pl-1">
                <span className="text-xs text-[#52677D] whitespace-nowrap">Speed</span>
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  value={animSpeed}
                  aria-label="Animation speed"
                  onChange={(e) => onChangeAnimSpeed(parseFloat(e.target.value))}
                  className="draft-slider w-12"
                />
                <span className="font-mono text-[11px] text-[#52677D] tabular-nums w-7">
                  {animSpeed.toFixed(1)}×
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-1 min-w-[140px] max-w-[205px]">
              <label
                htmlFor="explode-slider"
                className="text-xs font-medium text-[#162436] whitespace-nowrap shrink-0"
              >
                Explode
              </label>
              <input
                id="explode-slider"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeAmount}
                onChange={(e) => onChangeExplodeAmount(parseFloat(e.target.value))}
                className="draft-slider flex-1"
              />
              <span className="font-mono text-xs text-[#1E4E79] font-medium tabular-nums w-9 text-right shrink-0">
                {Math.round(explodeAmount * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-0.5 p-1 bg-[#EBF1F6] rounded-lg">
              {cameraOptions.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCamera(cam.id)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeCamera === cam.id
                      ? 'bg-[#1E4E79] text-white shadow-2xs'
                      : 'text-[#52677D] hover:text-[#162436]'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px bg-[#E5EDF4]" />

          {/* Row 2: Part Isolation Filters + Active Part Info + Asset Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => onChangeFocusedPart('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusedPart === 'all'
                    ? 'bg-[#162436] text-white'
                    : 'bg-[#F4F7FA] text-[#52677D] hover:text-[#162436] border border-[#E5EDF4]'
                }`}
              >
                All Parts
              </button>
              {partOptions.map((part) => (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => onChangeFocusedPart(focusedPart === part.id ? 'all' : part.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    focusedPart === part.id
                      ? 'bg-[#0EA5A4] text-white'
                      : 'bg-[#F4F7FA] text-[#52677D] hover:text-[#162436] border border-[#E5EDF4]'
                  }`}
                >
                  {part.shortLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 min-w-0">
              {activePartSpec && (
                <div className="hidden lg:flex items-center gap-1.5 text-xs text-[#52677D]">
                  <span className="font-medium text-[#162436]">{activePartSpec.label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activePartSpec.dims}</span>
                </div>
              )}

              {(explodeAmount > 0 || focusedPart !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeExplodeAmount(0);
                    onChangeFocusedPart('all');
                  }}
                  title="Reset exploded view and part filter"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#1E4E79] hover:bg-[#EBF1F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
