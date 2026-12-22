import { useState } from 'react';
import { Download, Layers, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ATLAS_GRID_SIZE, ATLAS_REGION_LIST, SWORDFISH_PALETTE } from '../swordfish/textureAtlas';
import {
  ANATOMY_PARTS,
  REFERENCE_SHEET_URL,
  type AnatomyPartId,
  type OverlayTab,
} from '../swordfish/types';
import {
  OCTOPUS_PALETTE_SWATCHES,
  OCTOPUS_PARTS,
  OCTOPUS_REFERENCE_SHEET_URL,
  type OctopusPartId,
} from '../octopus/types';
import {
  ROD_PALETTE_SWATCHES,
  ROD_PARTS,
  ROD_REFERENCE_SHEET_URL,
  type RodPartId,
} from '../rod/types';
import {
  HARPOON_PALETTE_SWATCHES,
  HARPOON_PARTS,
  HARPOON_REFERENCE_SHEET_URL,
  type HarpoonPartId,
} from '../harpoon/types';
import {
  BOAT_PALETTE_SWATCHES,
  BOAT_PARTS,
  BOAT_REFERENCE_SHEET_URL,
  type BoatPartId,
} from '../boat/types';
import {
  SAILBOAT_PALETTE_SWATCHES,
  SAILBOAT_PARTS,
  SAILBOAT_REFERENCE_SHEET_URL,
  type SailboatPartId,
} from '../sailboat/types';
import {
  FISHING_BOAT_PALETTE_SWATCHES,
  FISHING_BOAT_PARTS,
  FISHING_BOAT_REFERENCE_SHEET_URL,
  type FishingBoatPartId,
} from '../fishingboat/types';
import {
  MEDIUM_SAILBOAT_PALETTE_SWATCHES,
  MEDIUM_SAILBOAT_PARTS,
  MEDIUM_SAILBOAT_REFERENCE_SHEET_URL,
  type MediumSailboatPartId,
} from '../mediumsailboat/types';
import {
  MANTA_RAY_PALETTE_SWATCHES,
  MANTA_RAY_PARTS,
  MANTA_RAY_REFERENCE_SHEET_URL,
  type MantaRayPartId,
} from '../mantaray/types';
import {
  LEVIATHAN_PALETTE_SWATCHES,
  LEVIATHAN_PARTS,
  LEVIATHAN_REFERENCE_SHEET_URL,
  type LeviathanPartId,
} from '../leviathan/types';
import {
  CORALS_PALETTE_SWATCHES,
  CORAL_PACK_PARTS,
  CORALS_REFERENCE_SHEET_URL,
  type CoralPackPartId,
} from '../corals/types';
import {
  SEAROCKS_PALETTE_SWATCHES,
  SEAROCK_PACK_PARTS,
  SEAROCKS_REFERENCE_SHEET_URL,
  type SeaRockPackPartId,
} from '../searocks/types';
import {
  KELP_PALETTE_SWATCHES,
  KELP_PACK_PARTS,
  KELP_REFERENCE_SHEET_URL,
  type KelpPackPartId,
} from '../kelp/types';
import {
  MERCUSUAR_PALETTE_SWATCHES,
  MERCUSUAR_PARTS,
  MERCUSUAR_REFERENCE_SHEET_URL,
  type MercusuarPartId,
} from '../mercusuar/types';
import {
  SERPENT_FISH_PALETTE_SWATCHES,
  SERPENT_FISH_PARTS,
  SERPENT_FISH_REFERENCE_SHEET_URL,
  type SerpentFishPartId,
} from '../serpentfish/types';

export type AssetModelId =
  | 'serpentfish'
  | 'mercusuar'
  | 'kelp'
  | 'searocks'
  | 'corals'
  | 'leviathan'
  | 'mantaray'
  | 'mediumsailboat'
  | 'fishingboat'
  | 'sailboat'
  | 'boat'
  | 'harpoon'
  | 'rod'
  | 'octopus'
  | 'swordfish';

interface InspectionDrawerProps {
  asset: AssetModelId;
  activeTab: OverlayTab;
  atlasPreviewUrl: string;
  onChangeTab: (tab: OverlayTab) => void;
  onDownloadAtlas: () => void;
  onFocusSerpentFishPart: (partId: SerpentFishPartId) => void;
  onFocusMercusuarPart: (partId: MercusuarPartId) => void;
  onFocusKelpPart: (partId: KelpPackPartId) => void;
  onFocusSeaRocksPart: (partId: SeaRockPackPartId) => void;
  onFocusCoralsPart: (partId: CoralPackPartId) => void;
  onFocusLeviathanPart: (partId: LeviathanPartId) => void;
  onFocusMantaRayPart: (partId: MantaRayPartId) => void;
  onFocusMediumSailboatPart: (partId: MediumSailboatPartId) => void;
  onFocusFishingBoatPart: (partId: FishingBoatPartId) => void;
  onFocusSailboatPart: (partId: SailboatPartId) => void;
  onFocusBoatPart: (partId: BoatPartId) => void;
  onFocusHarpoonPart: (partId: HarpoonPartId) => void;
  onFocusRodPart: (partId: RodPartId) => void;
  onFocusOctopusPart: (partId: OctopusPartId) => void;
  onFocusSwordfishPart: (partId: AnatomyPartId) => void;
}

const SWORDFISH_PART_COLORS: Record<AnatomyPartId, string> = {
  head: '#0EA5A4',
  bill: '#1E4E79',
  torso: '#284260',
  rear: '#496E92',
  fins: '#0284C7',
};

const SWORDFISH_SWATCHES = [
  { name: 'Abyssal Ink', hex: SWORDFISH_PALETTE.inkDark },
  { name: 'Dorsal Navy', hex: SWORDFISH_PALETTE.navyMid },
  { name: 'Steel Scale', hex: SWORDFISH_PALETTE.slateBlue },
  { name: 'Sea Teal', hex: SWORDFISH_PALETTE.tealMid },
  { name: 'Iridescent Cyan', hex: SWORDFISH_PALETTE.tealBright },
  { name: 'Eye Glow', hex: SWORDFISH_PALETTE.eyeOuter },
  { name: 'Scar Slate', hex: SWORDFISH_PALETTE.scarDark },
  { name: 'Pearl Belly', hex: SWORDFISH_PALETTE.bellyBright },
];

export function InspectionDrawer({
  asset,
  activeTab,
  atlasPreviewUrl,
  onChangeTab,
  onDownloadAtlas,
  onFocusSerpentFishPart,
  onFocusMercusuarPart,
  onFocusKelpPart,
  onFocusSeaRocksPart,
  onFocusCoralsPart,
  onFocusLeviathanPart,
  onFocusMantaRayPart,
  onFocusMediumSailboatPart,
  onFocusFishingBoatPart,
  onFocusSailboatPart,
  onFocusBoatPart,
  onFocusHarpoonPart,
  onFocusRodPart,
  onFocusOctopusPart,
  onFocusSwordfishPart,
}: InspectionDrawerProps) {
  const [sheetZoom, setSheetZoom] = useState<1 | 1.6>(1);
  const [showUvBoxes, setShowUvBoxes] = useState(true);
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [sheetFailed, setSheetFailed] = useState(false);

  if (activeTab === 'none') return null;

  const isSerpentFish = asset === 'serpentfish';
  const isMercusuar = asset === 'mercusuar';
  const isKelp = asset === 'kelp';
  const isSeaRocks = asset === 'searocks';
  const isCorals = asset === 'corals';
  const isLeviathan = asset === 'leviathan';
  const isMantaRay = asset === 'mantaray';
  const isMediumSailboat = asset === 'mediumsailboat';
  const isFishingBoat = asset === 'fishingboat';
  const isSailboat = asset === 'sailboat';
  const isBoat = asset === 'boat';
  const isHarpoon = asset === 'harpoon';
  const isRod = asset === 'rod';
  const isOctopus = asset === 'octopus';
  const sheetUrl = isSerpentFish
    ? SERPENT_FISH_REFERENCE_SHEET_URL
    : isMercusuar
      ? MERCUSUAR_REFERENCE_SHEET_URL
      : isKelp
        ? KELP_REFERENCE_SHEET_URL
        : isSeaRocks
          ? SEAROCKS_REFERENCE_SHEET_URL
          : isCorals
            ? CORALS_REFERENCE_SHEET_URL
            : isLeviathan
              ? LEVIATHAN_REFERENCE_SHEET_URL
              : isMantaRay
                ? MANTA_RAY_REFERENCE_SHEET_URL
                : isMediumSailboat
                  ? MEDIUM_SAILBOAT_REFERENCE_SHEET_URL
                  : isFishingBoat
                    ? FISHING_BOAT_REFERENCE_SHEET_URL
                    : isSailboat
                      ? SAILBOAT_REFERENCE_SHEET_URL
                      : isBoat
                        ? BOAT_REFERENCE_SHEET_URL
                        : isHarpoon
                          ? HARPOON_REFERENCE_SHEET_URL
                          : isRod
                            ? ROD_REFERENCE_SHEET_URL
                            : isOctopus
                              ? OCTOPUS_REFERENCE_SHEET_URL
                              : REFERENCE_SHEET_URL;
  const secondTabLabel =
    isSerpentFish ||
    isMercusuar ||
    isKelp ||
    isSeaRocks ||
    isCorals ||
    isLeviathan ||
    isMantaRay ||
    isMediumSailboat ||
    isFishingBoat ||
    isSailboat ||
    isBoat ||
    isHarpoon ||
    isRod
      ? 'Material Specs'
      : isOctopus
        ? 'Block Palette'
        : 'Texture Atlas';
  const hoveredRegion = ATLAS_REGION_LIST.find((r) => r.id === hoveredRegionId) ?? null;

  return (
    <aside
      role="dialog"
      aria-label={activeTab === 'sheet' ? 'Reference Model Sheet' : secondTabLabel}
      className="fixed top-[72px] right-5 bottom-[120px] z-30 w-[min(460px,calc(100vw-2.5rem))] bg-white border border-[#D5E0EA] rounded-xl shadow-[0_14px_40px_rgba(22,36,54,0.12)] flex flex-col overflow-hidden"
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#D5E0EA] bg-[#F8FAFC]">
        <div className="flex items-center gap-1 p-1 bg-[#EBF1F6] rounded-lg">
          <button
            type="button"
            onClick={() => onChangeTab('sheet')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'sheet'
                ? 'bg-white text-[#162436] shadow-xs'
                : 'text-[#52677D] hover:text-[#162436]'
            }`}
          >
            Model Sheet
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('atlas')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'atlas'
                ? 'bg-white text-[#162436] shadow-xs'
                : 'text-[#52677D] hover:text-[#162436]'
            }`}
          >
            {secondTabLabel}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeTab('none')}
          aria-label="Close inspection panel"
          className="p-1.5 rounded-lg text-[#52677D] hover:text-[#162436] hover:bg-[#EBF1F6] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Model Sheet Tab */}
      {activeTab === 'sheet' ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#E5EDF4] text-xs text-[#52677D]">
            <span>
              {isSerpentFish
                ? 'Two-Headed Serpent Fish Master Sheet · ~96 Studs · 360° Views'
                : isMercusuar
                  ? 'Mercusuar Tower Building Sheet · 84 Studs · 4 Interior Levels'
                : isKelp
                  ? 'Blocky Sea Kelp & Seaweed · 5 Core Species + 5 Variations (No Holdfast)'
                : isSeaRocks
                  ? 'Blocky Sea Rocks Master Sheet · 6 Core Rocks + 6 Variations'
                  : isCorals
                    ? 'Blocky Corals Master Sheet · 6 Core Species + 6 Variations'
                    : isLeviathan
                      ? 'Giant Leviathan Skeleton Master Sheet · ~96 Stud Remains'
                      : isMantaRay
                        ? 'Giant Manta Ray Master Sheet · ~64 Stud Wingspan'
                        : isMediumSailboat
                          ? 'Medium Sailboat Sheet · 6 Players · 34 SPS'
                          : isFishingBoat
                            ? 'Iron Fishing Boat Sheet · 3 Players · 26 SPS'
                            : isSailboat
                              ? 'Sailboat Specification Sheet · 4 Players · 28 SPS'
                              : isBoat
                                ? 'Vehicle Specification Sheet · 4 Players · 32 SPS'
                                : isHarpoon
                                  ? 'Harpoon Gun Reference · Detachable Spear Assembly'
                                  : isRod
                                    ? 'Roblox Low-Poly Reference · 4 Orthographic Views'
                                    : isOctopus
                                      ? 'Reference Sheet Only · Solid-Color Mesh'
                                      : 'Reference Papercraft Net · 5 Anatomy Sections'}
            </span>
            <button
              type="button"
              onClick={() => setSheetZoom((z) => (z === 1 ? 1.6 : 1))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#D5E0EA] text-[#162436] hover:bg-[#F4F7FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sheetZoom === 1 ? <ZoomIn className="w-3.5 h-3.5" /> : <ZoomOut className="w-3.5 h-3.5" />}
              <span>{sheetZoom === 1 ? 'Zoom 160%' : 'Fit Sheet'}</span>
            </button>
          </div>

          <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4">
            {sheetFailed ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center rounded-lg border border-[#D5E0EA] bg-white p-6 text-center">
                <Layers className="w-8 h-8 text-[#52677D] mb-2" />
                <p className="text-sm font-medium text-[#162436]">Reference sheet unavailable</p>
              </div>
            ) : (
              <div
                className="bg-white border border-[#D5E0EA] rounded-lg p-2 shadow-2xs transition-transform origin-top-left"
                style={{ width: sheetZoom === 1 ? '100%' : '160%' }}
              >
                <img
                  key={sheetUrl}
                  src={sheetUrl}
                  alt={
                    isSerpentFish
                      ? 'Two-Headed Serpent Fish Master Model Sheet 360 degree reference and parts breakdown'
                      : isMercusuar
                        ? 'Mercusuar Tower Lighthouse Roblox Building Specification Sheet with 4-level cutaway and floor plans'
                      : isKelp
                        ? 'Blocky Sea Kelp and Seaweed Master Model Sheet 360 degree reference and parts breakdown'
                      : isSeaRocks
                        ? 'Blocky Sea Rocks Master Model Sheet 360 degree reference and parts breakdown'
                        : isCorals
                          ? 'Blocky Corals Master Model Sheet 360 degree reference and parts breakdown'
                          : isLeviathan
                            ? 'Giant Leviathan Skeleton Master Model Sheet 360 degree reference'
                            : isMantaRay
                              ? 'Giant Manta Ray Master Model Sheet 360 degree reference'
                              : isMediumSailboat
                                ? 'Medium Sailboat Roblox Vehicle Specification Sheet'
                                : isFishingBoat
                                  ? 'Small Fishing Boat Iron Roblox Vehicle Specification Sheet'
                                  : isSailboat
                                    ? 'Sail Small Boat Roblox Vehicle Specification Sheet'
                                    : isBoat
                                      ? 'Wooden Small Boat Roblox Vehicle Specification Sheet'
                                      : isHarpoon
                                        ? 'Wooden Harpoon Gun Low-Poly Game Asset Reference Sheet'
                                        : isRod
                                          ? 'Wooden Fishing Rod Low-Poly Game Asset Reference Sheet'
                                          : isOctopus
                                            ? 'Giant Octopus Master Model Sheet 360 degree reference'
                                            : 'Giant Swordfish Blocky Model Sheet reference'
                  }
                  referrerPolicy="no-referrer"
                  onLoad={() => setSheetFailed(false)}
                  onError={() => setSheetFailed(true)}
                  className="w-full h-auto block rounded-sm"
                />
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#D5E0EA] bg-white">
            <p className="text-xs text-[#52677D] mb-2">Select a module to isolate it in the 3D viewport:</p>
            <div className="grid grid-cols-1 gap-1.5 max-h-[132px] overflow-y-auto pr-1">
              {isSerpentFish
                ? SERPENT_FISH_PARTS.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onFocusSerpentFishPart(part.id)}
                      className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[#162436] truncate">
                        {part.index}. {part.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                        {part.studDims}
                      </span>
                    </button>
                  ))
                : isMercusuar
                  ? MERCUSUAR_PARTS.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onFocusMercusuarPart(part.id)}
                      className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[#162436] truncate">
                        {part.index}. {part.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                        {part.dims}
                      </span>
                    </button>
                  ))
                : isKelp
                  ? KELP_PACK_PARTS.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onFocusKelpPart(part.id)}
                      className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[#162436] truncate">
                        {part.index}. {part.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                        {part.studDims}
                      </span>
                    </button>
                  ))
                : isSeaRocks
                  ? SEAROCK_PACK_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusSeaRocksPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.studDims}
                        </span>
                      </button>
                    ))
                : isCorals
                  ? CORAL_PACK_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusCoralsPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.studDims}
                        </span>
                      </button>
                    ))
                : isLeviathan
                  ? LEVIATHAN_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusLeviathanPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.studDims}
                        </span>
                      </button>
                    ))
                : isMantaRay
                  ? MANTA_RAY_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusMantaRayPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.studDims}
                        </span>
                      </button>
                    ))
                : isMediumSailboat
                  ? MEDIUM_SAILBOAT_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusMediumSailboatPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.dims}
                        </span>
                      </button>
                    ))
                : isFishingBoat
                  ? FISHING_BOAT_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusFishingBoatPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.dims}
                        </span>
                      </button>
                    ))
                : isSailboat
                  ? SAILBOAT_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusSailboatPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.dims}
                        </span>
                      </button>
                    ))
                : isBoat
                  ? BOAT_PARTS.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => onFocusBoatPart(part.id)}
                        className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#162436] truncate">
                          {part.index}. {part.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                          {part.dims}
                        </span>
                      </button>
                    ))
                  : isHarpoon
                    ? HARPOON_PARTS.map((part) => (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => onFocusHarpoonPart(part.id)}
                          className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                        >
                          <span className="text-xs font-medium text-[#162436] truncate">
                            {part.index}. {part.label}
                          </span>
                          <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                            {part.dims}
                          </span>
                        </button>
                      ))
                    : isRod
                      ? ROD_PARTS.map((part) => (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => onFocusRodPart(part.id)}
                            className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                          >
                            <span className="text-xs font-medium text-[#162436] truncate">
                              {part.index}. {part.label}
                            </span>
                            <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                              {part.dims}
                            </span>
                          </button>
                        ))
                      : isOctopus
                        ? OCTOPUS_PARTS.map((part) => (
                            <button
                              key={part.id}
                              type="button"
                              onClick={() => onFocusOctopusPart(part.id)}
                              className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                            >
                              <span className="text-xs font-medium text-[#162436] truncate">
                                {part.index}. {part.label}
                              </span>
                              <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                                {part.studDims}
                              </span>
                            </button>
                          ))
                        : ANATOMY_PARTS.map((part) => (
                            <button
                              key={part.id}
                              type="button"
                              onClick={() => onFocusSwordfishPart(part.id)}
                              className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md border border-[#E5EDF4] hover:border-[#1E4E79] hover:bg-[#F4F7FA] text-left transition-colors cursor-pointer"
                            >
                              <span className="text-xs font-medium text-[#162436] truncate">
                                {part.index}. {part.label}
                              </span>
                              <span className="font-mono text-[11px] text-[#52677D] tabular-nums whitespace-nowrap shrink-0">
                                {part.voxelDims}
                              </span>
                            </button>
                          ))}
            </div>
          </div>
        </div>
      ) : isSerpentFish ? (
        /* Two-Headed Serpent Fish Creature Specs & 5-Color Bioluminescent Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Two-Headed Serpent Fish Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Massive abyssal dual-headed predator (~96 studs long) built with bifurcated twin armored serpent heads flaring at ±15.5°, glowing amber lateral eyes under sharp brow ridges, flared gill operculum plates, hinged pale steel lower jaws with 44 interlocking fangs, five interlocking octagonal torso segments with deep sea teal dorsal scale armor, glowing bioluminescent cyan pixel nodes, pale steel segmented belly plastron, an 8-spine webbed dorsal sail, paired anhedral swept pectoral and pelvic wing-fins, and a watertight 12-segment S-curved serpentine tail ending in a 5-ray crescent fan caudal fin.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 5-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {SERPENT_FISH_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Creature Scale</span>
              <span className="font-mono text-[#162436]">1 Stud · ~96 Stud Length</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Articulated Rig</span>
              <span className="font-mono text-[#0EA5A4] font-medium">2 Heads · 2 Jaws · 12 Tail · 4 Fins</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full / Twin Heads / Tail GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isMercusuar ? (
        /* Mercusuar Tower (Lighthouse) Architectural Specs & 8-Color Coastal Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Mercusuar Tower (Lighthouse) Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Full 84-stud coastal landmark featuring a hollow 7-band red-and-white striped octagonal brick shaft with corner quoins and recessed windows, arched stone-and-timber entrance porch with warm wall lantern, dressed ashlar foundation parapet, rocky mossy cliff, wooden pier dock, coastal waterbase, 4 furnished cutaway interior levels (bunk beds, keeper desk, storage shelves, barrels, 3-story spiral staircase, Watch Room console & gear box), cantilevered corbel observation gallery, mullioned glass lantern drum with rotating stepped Fresnel lens & meshing pinion gear, and ribbed red dome roof with lightning rod weathervane.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Specification Sheet Material Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {MERCUSUAR_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Landmark Scale</span>
              <span className="font-mono text-[#162436]">84 Studs Tall · 4 Interior Levels</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Interactive Rig</span>
              <span className="font-mono text-[#0EA5A4] font-medium">Cutaway · Rotating Fresnel Gear</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Complete / Tower / Lantern GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isKelp ? (
        /* Blocky Sea Kelp & Seaweed 10-Model Pack Specs & 5-Color Flora Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Blocky Sea Kelp & Seaweed 10-Model Pack</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Unified single-file Roblox seabed flora pack combining 5 core Master Sheet species (01 Tall Giant Kelp Stalk, 02 Seaweed Bush Cluster, 03 Swaying Ribbon Seagrass, 04 Glowing Bulb Kelp, 05 Red Dulse Seaweed — with Anchored Holdfast & Mossy Kelp Root intentionally excluded) plus 5 matching variations (06 Twin Giant Kelp Grove, 07 Lush Lime Fern Thicket, 08 Tall Wind-Swept Seagrass Tuft, 09 Abyssal Twin Lantern Kelp, 10 Crimson Fan Dulse Thicket).
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 5-Color Flora Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {KELP_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Pack Contents</span>
              <span className="font-mono text-[#162436]">10 Pure Flora Models</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Grid Calibration</span>
              <span className="font-mono text-[#0EA5A4] font-medium">1 Stud · 5×2 Asset Grid</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">10-Pack / Core 5 / Var 5 GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isSeaRocks ? (
        /* Blocky Sea Rocks 12-Model Pack Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Blocky Sea Rocks 12-Model Pack Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Unified single-file Roblox seabed rock pack combining all 6 Master Sheet formations (01 Mossy Sea Boulder, 02 Barnacle-Crusted Spire, 03 Underwater Rock Arch, 04 Volcanic Basalt Columns, 05 Layered Reef Ledge, 06 Kelp & Pebble Cluster Rock) with 6 complementary variations (07 Twin Mossy Crag, 08 Twin Basalt Spire, 09 Collapsed Sea Arch, 10 Stepped Basalt Amphitheater, 11 Double-Tier Cove Overhang, 12 Barnacle & Kelp Reef Cairn). Built with watertight faceted rock wedges, hexagonal columns, 3D barnacle cubes with recessed apertures, moss overhang slabs, and articulated swaying kelp.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 6-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {SEAROCKS_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Pack Contents</span>
              <span className="font-mono text-[#162436]">12 Named Rock Formations</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Grid Calibration</span>
              <span className="font-mono text-[#0EA5A4] font-medium">1 Stud · 4×3 Asset Grid</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">12-Pack / Core 6 / Var 6 GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isCorals ? (
        /* Blocky Corals 12-Model Pack Specs & 7-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Blocky Corals 12-Model Pack Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Unified single-file Roblox reef asset pack combining all 6 Master Sheet coral species (01 Staghorn, 02 Hollow Tube, 03 Layered Table, 04 Brain Mound, 05 Sea Fan, 06 Weathered Ivory Skeleton) with 6 matching variations (07 Sunset Staghorn, 08 Twin-Spire Tubes, 09 Teal Table Shelf, 10 Abyssal Twin Brain, 11 Golden Cupped Sea Fan, 12 Reef Bubble Polyp Cluster). Every coral is grounded on a 4×3 stud grid with culled voxel mounds, true hollow tube bores, and watertight branching forks.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 7-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {CORALS_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Pack Contents</span>
              <span className="font-mono text-[#162436]">12 Named Coral Models</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Grid Calibration</span>
              <span className="font-mono text-[#0EA5A4] font-medium">1 Stud · 4×3 Asset Grid</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">12-Pack / Core 6 / Var 6 GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isLeviathan ? (
        /* Giant Leviathan Skeleton Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Giant Leviathan Skeleton Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Massive weathered serpentine fossil remains (~96 studs long) featuring a sculpted dragon-leviathan skull with deep recessed eye orbits, twin nostrils, swept curved brow horns, 26 sharp fangs on a hinged mandible, ten pairs of curved barrel-chest ribs anchored to tall-spined thoracic vertebrae, an 18-vertebra S-curved caudal tail spine, eleven branching reef coral colonies (rose pink, turquoise, tangerine, violet), blocky moss cushions, and seven articulated swaying kelp vines.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 6-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {LEVIATHAN_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Remains Scale</span>
              <span className="font-mono text-[#162436]">1 Stud · ~96 Stud Length</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Articulated Rig</span>
              <span className="font-mono text-[#0EA5A4] font-medium">Jaw · 18 Tail · 7 Kelp Vines</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full / Skull / Ribcage GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isMantaRay ? (
        /* Giant Manta Ray Creature Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Giant Manta Ray Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Watertight bi-color faceted diamond torso and four-segment curved dihedral pectoral wings (~64 stud wingspan) with crisp dorsal pixel-camo armor, ice-white ventral hull with blocky charcoal markings, five pairs of recessed 3D ventral gill slits, wide terminal filter-feeding mouth with inner gill rakers, twin articulated 2-segment cephalic lobes, built 3D amber-gold lateral eyes, swept dorsal fin, paired pelvic fins, and a 9-segment articulated whip tail.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Master Sheet 6-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {MANTA_RAY_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Creature Scale</span>
              <span className="font-mono text-[#162436]">1 Stud · ~64 Stud Wingspan</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Articulated Rig</span>
              <span className="font-mono text-[#0EA5A4] font-medium">8 Wing · 9 Tail · 4 Lobe Joints</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full / Head / Wings GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isMediumSailboat ? (
        /* Medium Sailboat Vehicle Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Medium Sailboat Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Reinforced planked oak hull with crisp white sheer band, navy trim stripe, swept deep fin keel, auxiliary 3-blade brass propeller, transom-hung stern rudder, bowsprit with anchor and lantern, full perimeter deck railings, raised cabin with 6 brass portholes and sliding entryway hatch, detailed cutaway cabin interior (twin forward bunk beds, chart desk, storage crate, mast pillar, saloon settees, glowing map table), tall mast with spreaders, billowing mainsail and jib, mainsheet traveler, 4 geared rope winches, wooden ship wheel, compass binnacle, and Roblox VehicleSeat.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Specification Sheet Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {MEDIUM_SAILBOAT_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Vehicle Class</span>
              <span className="font-mono text-[#162436]">Sailboat · Medium</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Seating & Speed</span>
              <span className="font-mono text-[#0EA5A4] font-medium">6 Players · 34 SPS</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full / Rig / Cabin GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isFishingBoat ? (
        /* Small Fishing Boat (Iron) Vehicle Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Iron Fishing Boat Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Riveted iron trawler hull with dark red anti-fouling lower hull and waterline stripe, bow anchor locker with forged iron anchor, recessed grated central fish hold, compact raked wheelhouse with short mast, amber beacon, brass spotlight, VHF antenna, diesel exhaust stack, port lifebuoy, glowing green sonar fish-finder, 6-spoke wheel, throttle lever, Roblox VehicleSeat, submerged 3-blade brass propeller, stern rudder, side net winch, dual fishing rod racks, orange cooler box, and tackle crate.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Specification Sheet Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {FISHING_BOAT_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Vehicle Class</span>
              <span className="font-mono text-[#162436]">Fishing Boat · Medium</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Seating & Speed</span>
              <span className="font-mono text-[#0EA5A4] font-medium">3 Players · 26 SPS</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full / Wheelhouse / Gear GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isSailboat ? (
        /* Sail Small Boat Vehicle Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Sailboat Watercraft Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Clinker oak hull with 12 internal ribs, centerboard trunk, submerged swept keel fin, hinged stern rudder with wooden tiller, tall bolted wooden mast, pivoting boom with billowing white mainsail and jib, standing shrouds, dynamic mainsheet pulley tackle, glowing bow lantern, bow anchor with coiled rope, port lifebuoy, compass binnacle, geared rope winch, Roblox VehicleSeat, and stenciled SUPPLIES crate.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Specification Sheet Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {SAILBOAT_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Vehicle Class</span>
              <span className="font-mono text-[#162436]">Sailboat · Light</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Seating & Speed</span>
              <span className="font-mono text-[#0EA5A4] font-medium">4 Players · 28 SPS</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full Sailboat / Rig GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isBoat ? (
        /* Wooden Small Boat Vehicle Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Roblox Utility Watercraft Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Multi-strake clinker oak hull with 12 internal wooden ribs, bow foredeck with iron anchor and glowing brass lantern, passenger benches, dual-gauge helm console with 6-spoke wheel and throttle, contoured Roblox VehicleSeat, stenciled SUPPLIES crate, gunwale fishing rod holder, twin wooden oars in oarlocks, port lifebuoy, and transom-clamped outboard motor with spinning 3-blade propeller.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Specification Sheet Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {BOAT_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Vehicle Class</span>
              <span className="font-mono text-[#162436]">Utility Boat · Light</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Seating & Speed</span>
              <span className="font-mono text-[#0EA5A4] font-medium">4 Players · 32 SPS</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Export Formats</span>
              <span className="font-mono text-[#162436]">Full Boat / Motor GLB & OBJ</span>
            </div>
          </div>
        </div>
      ) : isHarpoon ? (
        /* Wooden Harpoon Gun Material Specs & 5-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Detailed Modular Harpoon Assembly</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Built with a carved beveled oak rifle stock, steel buttplate and sling loop, cloth-wrapped pistol grip, riveted gunmetal receiver with functional trigger, hollow octagonal steel barrel, twin elastic power bands on brass hooks, under-barrel tether reel with crank, and a 100% detachable notched barbed steel harpoon spear.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Reference Sheet 5-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {HARPOON_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Barrel Architecture</span>
              <span className="font-mono text-[#162436]">Hollow Muzzle Bore</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Projectile Root</span>
              <span className="font-mono text-[#0EA5A4] font-medium">Separable Harpoon Mesh</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Split Exports</span>
              <span className="font-mono text-[#162436]">Full / Gun Body / Spear</span>
            </div>
          </div>
        </div>
      ) : isRod ? (
        /* Wooden Fishing Rod Material Specs & 6-Color Swatch Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Low-Poly Game Asset Breakdown</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Optimized for Roblox Studio with 8-sided faceted oak blank segments, overlapping cloth grip wraps, metallic brushed-steel baitcaster reel with rotating spool and crank, four stand-off guide rings, and dynamically threaded fishing line.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Reference Sheet 6-Color Palette</p>
            <div className="grid grid-cols-1 gap-2">
              {ROD_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Shading Profile</span>
              <span className="font-mono text-[#162436]">Flat-Shaded Low-Poly</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Guide Rings</span>
              <span className="font-mono text-[#162436] tabular-nums">4 Collars + Eyelets</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#52677D]">Target Platform</span>
              <span className="font-mono text-[#0EA5A4] font-medium">Roblox Studio / GLB / OBJ</span>
            </div>
          </div>
        </div>
      ) : isOctopus ? (
        /* Octopus Block Palette */
        <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
          <div className="bg-white border border-[#D5E0EA] rounded-lg p-3.5">
            <h3 className="text-xs font-semibold text-[#162436]">Pure Solid-Color Block Geometry</h3>
            <p className="text-xs text-[#52677D] mt-1 leading-relaxed">
              Every block—including the protruding amber eyes, horizontal slit pupils, side siphon, ventral cream oral collar, dark chitin beak, and paired suction cups—is built directly from solid-color 3D geometry with zero image textures.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#162436]">Roblox Stud Material Swatches</p>
            <div className="grid grid-cols-1 gap-2">
              {OCTOPUS_PALETTE_SWATCHES.map((sw) => (
                <div
                  key={sw.name}
                  className="bg-white border border-[#D5E0EA] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-7 h-7 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#162436]">{sw.name}</div>
                      <div className="text-[11px] text-[#52677D] truncate">{sw.role}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#52677D] tabular-nums shrink-0">
                    {sw.hex}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Swordfish Texture Atlas */
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E5EDF4] text-xs text-[#52677D]">
            <span className="font-mono tabular-nums">128×128 grid · 512×512 PNG</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUvBoxes((v) => !v)}
                className={`px-2.5 py-1 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showUvBoxes
                    ? 'border-[#1E4E79] bg-[#1E4E79] text-white'
                    : 'border-[#D5E0EA] text-[#162436] hover:bg-[#F4F7FA]'
                }`}
              >
                {showUvBoxes ? 'Hide UV Map' : 'Show UV Map'}
              </button>
              <button
                type="button"
                onClick={onDownloadAtlas}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0EA5A4] hover:bg-[#0C8C8B] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PNG</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-[#F4F7FA] p-4 space-y-4">
            <div className="relative w-full aspect-square bg-[#1E3148] border border-[#D5E0EA] rounded-lg overflow-hidden shadow-2xs">
              {atlasPreviewUrl ? (
                <img
                  src={atlasPreviewUrl}
                  alt="Procedural crisp Minecraft-style pixel texture atlas for the Giant Swordfish"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain pixelated block"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-white/70">
                  Generating pixel atlas...
                </div>
              )}

              {showUvBoxes && (
                <div className="absolute inset-0">
                  {ATLAS_REGION_LIST.map((reg) => {
                    const isHover = hoveredRegionId === reg.id;
                    return (
                      <button
                        key={reg.id}
                        type="button"
                        onMouseEnter={() => setHoveredRegionId(reg.id)}
                        onMouseLeave={() => setHoveredRegionId(null)}
                        onClick={() => onFocusSwordfishPart(reg.partId)}
                        title={`${reg.label} (${reg.w}×${reg.h}px)`}
                        style={{
                          left: `${(reg.x / ATLAS_GRID_SIZE) * 100}%`,
                          top: `${(reg.y / ATLAS_GRID_SIZE) * 100}%`,
                          width: `${(reg.w / ATLAS_GRID_SIZE) * 100}%`,
                          height: `${(reg.h / ATLAS_GRID_SIZE) * 100}%`,
                          borderColor: isHover ? '#FFFFFF' : SWORDFISH_PART_COLORS[reg.partId],
                          backgroundColor: isHover ? 'rgba(14, 165, 164, 0.25)' : 'transparent',
                        }}
                        className="absolute border transition-colors cursor-pointer"
                      />
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-white border border-[#D5E0EA]">
              {hoveredRegion ? (
                <>
                  <span className="font-medium text-[#162436]">{hoveredRegion.label}</span>
                  <span className="font-mono text-[#52677D] tabular-nums">
                    ({hoveredRegion.x}, {hoveredRegion.y}) · {hoveredRegion.w}×{hoveredRegion.h} px
                  </span>
                </>
              ) : (
                <span className="text-[#52677D]">
                  Hover or click any UV block above to inspect coordinates and isolate its 3D part.
                </span>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#162436] mb-2">Procedural Titan Palette</p>
              <div className="grid grid-cols-4 gap-2">
                {SWORDFISH_SWATCHES.map((sw) => (
                  <div
                    key={sw.name}
                    className="bg-white border border-[#E5EDF4] rounded-md p-1.5 flex items-center gap-2"
                  >
                    <span
                      className="w-4 h-4 rounded-xs border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <span className="text-[11px] text-[#52677D] truncate">{sw.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
