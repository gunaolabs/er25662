import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Check, ChevronDown, Download, Grid3X3, Image as ImageIcon, Palette } from 'lucide-react';
import { SerpentFishViewport, type SerpentFishViewportHandle } from './components/SerpentFishViewport';
import { MercusuarViewport, type MercusuarViewportHandle } from './components/MercusuarViewport';
import { KelpViewport, type KelpViewportHandle } from './components/KelpViewport';
import { SeaRocksViewport, type SeaRocksViewportHandle } from './components/SeaRocksViewport';
import { CoralsViewport, type CoralsViewportHandle } from './components/CoralsViewport';
import { LeviathanViewport, type LeviathanViewportHandle } from './components/LeviathanViewport';
import { MantaRayViewport, type MantaRayViewportHandle } from './components/MantaRayViewport';
import {
  MediumSailboatViewport,
  type MediumSailboatViewportHandle,
} from './components/MediumSailboatViewport';
import { FishingBoatViewport, type FishingBoatViewportHandle } from './components/FishingBoatViewport';
import { SailboatViewport, type SailboatViewportHandle } from './components/SailboatViewport';
import { BoatViewport, type BoatViewportHandle } from './components/BoatViewport';
import { HarpoonViewport, type HarpoonViewportHandle } from './components/HarpoonViewport';
import { RodViewport, type RodViewportHandle } from './components/RodViewport';
import { OctopusViewport, type OctopusViewportHandle } from './components/OctopusViewport';
import { SwordfishViewport, type SwordfishViewportHandle } from './components/SwordfishViewport';
import { ControlDock, type DockOption, type DockPartOption } from './components/ControlDock';
import { InspectionDrawer, type AssetModelId } from './components/InspectionDrawer';
import { ModelCatalog } from './components/ModelCatalog';
import {
  ANATOMY_PARTS,
  type AnatomyPartId,
  type AnimationMode,
  type CameraPreset,
  type FocusedPart,
  type MeshStats,
  type OverlayTab,
} from './swordfish/types';
import {
  OCTOPUS_PARTS,
  type FocusedOctopusPart,
  type OctopusAnimMode,
  type OctopusCameraPreset,
  type OctopusMeshStats,
  type OctopusPartId,
} from './octopus/types';
import {
  ROD_PARTS,
  type FocusedRodPart,
  type RodAnimMode,
  type RodCameraPreset,
  type RodMeshStats,
  type RodPartId,
} from './rod/types';
import {
  HARPOON_PARTS,
  type FocusedHarpoonPart,
  type HarpoonAnimMode,
  type HarpoonCameraPreset,
  type HarpoonExportTarget,
  type HarpoonMeshStats,
  type HarpoonPartId,
} from './harpoon/types';
import {
  BOAT_PARTS,
  type BoatAnimMode,
  type BoatCameraPreset,
  type BoatExportTarget,
  type BoatMeshStats,
  type BoatPartId,
  type FocusedBoatPart,
} from './boat/types';
import {
  SAILBOAT_PARTS,
  type FocusedSailboatPart,
  type SailboatAnimMode,
  type SailboatCameraPreset,
  type SailboatExportTarget,
  type SailboatMeshStats,
  type SailboatPartId,
} from './sailboat/types';
import {
  FISHING_BOAT_PARTS,
  type FishingBoatAnimMode,
  type FishingBoatCameraPreset,
  type FishingBoatExportTarget,
  type FishingBoatMeshStats,
  type FishingBoatPartId,
  type FocusedFishingBoatPart,
} from './fishingboat/types';
import {
  MEDIUM_SAILBOAT_PARTS,
  type FocusedMediumSailboatPart,
  type MediumSailboatAnimMode,
  type MediumSailboatCameraPreset,
  type MediumSailboatExportTarget,
  type MediumSailboatMeshStats,
  type MediumSailboatPartId,
} from './mediumsailboat/types';
import {
  MANTA_RAY_PARTS,
  type FocusedMantaRayPart,
  type MantaRayAnimMode,
  type MantaRayCameraPreset,
  type MantaRayExportTarget,
  type MantaRayMeshStats,
  type MantaRayPartId,
} from './mantaray/types';
import {
  LEVIATHAN_PARTS,
  type FocusedLeviathanPart,
  type LeviathanAnimMode,
  type LeviathanCameraPreset,
  type LeviathanExportTarget,
  type LeviathanMeshStats,
  type LeviathanPartId,
} from './leviathan/types';
import {
  CORAL_PACK_PARTS,
  type CoralPackAnimMode,
  type CoralPackCameraPreset,
  type CoralPackExportTarget,
  type CoralPackMeshStats,
  type CoralPackPartId,
  type FocusedCoralPackPart,
} from './corals/types';
import {
  SEAROCK_PACK_PARTS,
  type FocusedSeaRockPackPart,
  type SeaRockPackAnimMode,
  type SeaRockPackCameraPreset,
  type SeaRockPackExportTarget,
  type SeaRockPackMeshStats,
  type SeaRockPackPartId,
} from './searocks/types';
import {
  KELP_PACK_PARTS,
  type FocusedKelpPackPart,
  type KelpPackAnimMode,
  type KelpPackCameraPreset,
  type KelpPackExportTarget,
  type KelpPackMeshStats,
  type KelpPackPartId,
} from './kelp/types';
import {
  MERCUSUAR_PARTS,
  type FocusedMercusuarPart,
  type MercusuarAnimMode,
  type MercusuarCameraPreset,
  type MercusuarExportTarget,
  type MercusuarMeshStats,
  type MercusuarPartId,
} from './mercusuar/types';
import {
  SERPENT_FISH_PARTS,
  type FocusedSerpentFishPart,
  type SerpentFishAnimMode,
  type SerpentFishCameraPreset,
  type SerpentFishExportTarget,
  type SerpentFishMeshStats,
  type SerpentFishPartId,
} from './serpentfish/types';

const SERPENT_FISH_ANIM_OPTIONS: DockOption[] = [
  { id: 'swim', label: 'Swim' },
  { id: 'strike', label: 'Twin Strike' },
  { id: 'prowl', label: 'Prowl' },
  { id: 'static', label: 'Static' },
];

const SERPENT_FISH_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
];

const MERCUSUAR_ANIM_OPTIONS: DockOption[] = [
  { id: 'beacon', label: 'Beacon' },
  { id: 'turntable', label: 'Turntable' },
  { id: 'breeze', label: 'Coastal Breeze' },
  { id: 'static', label: 'Static' },
];

const MERCUSUAR_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'cutaway', label: 'Cutaway' },
  { id: 'lantern', label: 'Lantern' },
  { id: 'porch', label: 'Porch' },
  { id: 'top', label: 'Top' },
];

const KELP_ANIM_OPTIONS: DockOption[] = [
  { id: 'current', label: 'Current' },
  { id: 'turntable', label: 'Turntable' },
  { id: 'surge', label: 'Tidal Surge' },
  { id: 'static', label: 'Static' },
];

const KELP_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'closeup', label: 'Core 5' },
];

const SEAROCKS_ANIM_OPTIONS: DockOption[] = [
  { id: 'current', label: 'Current' },
  { id: 'turntable', label: 'Turntable' },
  { id: 'surge', label: 'Tidal Surge' },
  { id: 'static', label: 'Static' },
];

const SEAROCKS_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'closeup', label: 'Core 6' },
];

const CORALS_ANIM_OPTIONS: DockOption[] = [
  { id: 'sway', label: 'Current' },
  { id: 'turntable', label: 'Turntable' },
  { id: 'wave', label: 'Reef Wave' },
  { id: 'static', label: 'Static' },
];

const CORALS_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'closeup', label: 'Core 6' },
];

const LEVIATHAN_ANIM_OPTIONS: DockOption[] = [
  { id: 'current', label: 'Current' },
  { id: 'drift', label: 'Drift' },
  { id: 'jaw', label: 'Jaw Bite' },
  { id: 'static', label: 'Static' },
];

const LEVIATHAN_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
];

const MANTA_RAY_ANIM_OPTIONS: DockOption[] = [
  { id: 'glide', label: 'Glide' },
  { id: 'bank', label: 'Bank' },
  { id: 'feed', label: 'Feed' },
  { id: 'static', label: 'Static' },
];

const MANTA_RAY_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
];

const MEDIUM_SAILBOAT_ANIM_OPTIONS: DockOption[] = [
  { id: 'sail', label: 'Sail' },
  { id: 'tack', label: 'Tack' },
  { id: 'drift', label: 'Drift' },
  { id: 'static', label: 'Static' },
];

const MEDIUM_SAILBOAT_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Cutaway' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'stern', label: 'Stern' },
];

const FISHING_BOAT_ANIM_OPTIONS: DockOption[] = [
  { id: 'cruise', label: 'Cruise' },
  { id: 'trawl', label: 'Trawl' },
  { id: 'drift', label: 'Drift' },
  { id: 'static', label: 'Static' },
];

const FISHING_BOAT_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'cockpit', label: 'Helm' },
  { id: 'stern', label: 'Stern' },
];

const SAILBOAT_ANIM_OPTIONS: DockOption[] = [
  { id: 'sail', label: 'Sail' },
  { id: 'tack', label: 'Tack' },
  { id: 'drift', label: 'Drift' },
  { id: 'static', label: 'Static' },
];

const SAILBOAT_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'stern', label: 'Stern' },
];

const BOAT_ANIM_OPTIONS: DockOption[] = [
  { id: 'cruise', label: 'Cruise' },
  { id: 'drift', label: 'Drift' },
  { id: 'row', label: 'Row' },
  { id: 'static', label: 'Static' },
];

const BOAT_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'motor', label: 'Motor' },
];

const HARPOON_ANIM_OPTIONS: DockOption[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'fire', label: 'Fire' },
  { id: 'reel', label: 'Reel' },
  { id: 'static', label: 'Static' },
];

const HARPOON_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
];

const ROD_ANIM_OPTIONS: DockOption[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'reel', label: 'Reel In' },
  { id: 'bite', label: 'Fish Bite' },
  { id: 'static', label: 'Static' },
];

const ROD_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
];

const OCTOPUS_ANIM_OPTIONS: DockOption[] = [
  { id: 'drift', label: 'Drift' },
  { id: 'wave', label: 'Wave' },
  { id: 'curl', label: 'Curl' },
  { id: 'static', label: 'Static' },
];

const OCTOPUS_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Side' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
];

const SWORDFISH_ANIM_OPTIONS: DockOption[] = [
  { id: 'swim', label: 'Swim' },
  { id: 'idle', label: 'Idle' },
  { id: 'lunge', label: 'Lunge' },
  { id: 'static', label: 'Static' },
];

const SWORDFISH_CAMERA_OPTIONS: DockOption[] = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'back', label: 'Back' },
  { id: 'right', label: 'Right' },
];

export default function App() {
  const serpentFishRef = useRef<SerpentFishViewportHandle | null>(null);
  const mercusuarRef = useRef<MercusuarViewportHandle | null>(null);
  const kelpRef = useRef<KelpViewportHandle | null>(null);
  const seaRocksRef = useRef<SeaRocksViewportHandle | null>(null);
  const coralsRef = useRef<CoralsViewportHandle | null>(null);
  const leviathanRef = useRef<LeviathanViewportHandle | null>(null);
  const mantaRayRef = useRef<MantaRayViewportHandle | null>(null);
  const mediumSailboatRef = useRef<MediumSailboatViewportHandle | null>(null);
  const fishingBoatRef = useRef<FishingBoatViewportHandle | null>(null);
  const sailboatRef = useRef<SailboatViewportHandle | null>(null);
  const boatRef = useRef<BoatViewportHandle | null>(null);
  const harpoonRef = useRef<HarpoonViewportHandle | null>(null);
  const rodRef = useRef<RodViewportHandle | null>(null);
  const octopusRef = useRef<OctopusViewportHandle | null>(null);
  const swordfishRef = useRef<SwordfishViewportHandle | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Default directly to the Two-Headed Serpent Fish creature model
  const [asset, setAsset] = useState<AssetModelId>('serpentfish');

  // Shared UI chrome
  const [isPlaying, setIsPlaying] = useState(true);
  const [animSpeed, setAnimSpeed] = useState(1.0);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [showEdges, setShowEdges] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showWaterline, setShowWaterline] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<OverlayTab>('none');
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Two-Headed Serpent Fish state
  const [serpentFishAnim, setSerpentFishAnim] = useState<SerpentFishAnimMode>('swim');
  const [serpentFishPart, setSerpentFishPart] = useState<FocusedSerpentFishPart>('all');
  const [serpentFishCamera, setSerpentFishCamera] = useState<{
    preset: SerpentFishCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [serpentFishStats, setSerpentFishStats] = useState<SerpentFishMeshStats>({
    partCount: 248,
    triangleCount: 7420,
    lengthLabel: '~96 Studs',
    scaleLabel: 'Scale 1 Stud',
  });

  // Mercusuar Tower (Lighthouse) state
  const [mercusuarAnim, setMercusuarAnim] = useState<MercusuarAnimMode>('beacon');
  const [mercusuarPart, setMercusuarPart] = useState<FocusedMercusuarPart>('all');
  const [mercusuarCutaway, setMercusuarCutaway] = useState(false);
  const [mercusuarCamera, setMercusuarCamera] = useState<{
    preset: MercusuarCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [mercusuarStats, setMercusuarStats] = useState<MercusuarMeshStats>({
    partCount: 640,
    triangleCount: 9800,
    heightLabel: '84 Studs',
    floorsLabel: '4 Levels',
  });

  // Blocky Sea Kelp & Seaweed 10-Model Pack state
  const [kelpAnim, setKelpAnim] = useState<KelpPackAnimMode>('current');
  const [kelpPart, setKelpPart] = useState<FocusedKelpPackPart>('all');
  const [kelpCamera, setKelpCamera] = useState<{
    preset: KelpPackCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [kelpStats, setKelpStats] = useState<KelpPackMeshStats>({
    modelCount: 10,
    partCount: 520,
    triangleCount: 6800,
    scaleLabel: 'Scale 1 Stud',
  });

  // Blocky Sea Rocks 12-Model Pack state
  const [seaRocksAnim, setSeaRocksAnim] = useState<SeaRockPackAnimMode>('current');
  const [seaRocksPart, setSeaRocksPart] = useState<FocusedSeaRockPackPart>('all');
  const [seaRocksCamera, setSeaRocksCamera] = useState<{
    preset: SeaRockPackCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [seaRocksStats, setSeaRocksStats] = useState<SeaRockPackMeshStats>({
    modelCount: 12,
    partCount: 410,
    triangleCount: 9800,
    scaleLabel: 'Scale 1 Stud',
  });

  // Blocky Corals 12-Model Pack state
  const [coralsAnim, setCoralsAnim] = useState<CoralPackAnimMode>('sway');
  const [coralsPart, setCoralsPart] = useState<FocusedCoralPackPart>('all');
  const [coralsCamera, setCoralsCamera] = useState<{
    preset: CoralPackCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [coralsStats, setCoralsStats] = useState<CoralPackMeshStats>({
    modelCount: 12,
    partCount: 380,
    triangleCount: 9200,
    scaleLabel: 'Scale 1 Stud',
  });

  // Giant Leviathan Skeleton state
  const [leviathanAnim, setLeviathanAnim] = useState<LeviathanAnimMode>('current');
  const [leviathanPart, setLeviathanPart] = useState<FocusedLeviathanPart>('all');
  const [leviathanCamera, setLeviathanCamera] = useState<{
    preset: LeviathanCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [leviathanStats, setLeviathanStats] = useState<LeviathanMeshStats>({
    partCount: 280,
    triangleCount: 8420,
    lengthLabel: '~96 Studs',
    scaleLabel: 'Scale 1 Stud',
  });

  // Giant Manta Ray state
  const [mantaAnim, setMantaAnim] = useState<MantaRayAnimMode>('glide');
  const [mantaPart, setMantaPart] = useState<FocusedMantaRayPart>('all');
  const [mantaCamera, setMantaCamera] = useState<{
    preset: MantaRayCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [mantaStats, setMantaStats] = useState<MantaRayMeshStats>({
    partCount: 58,
    triangleCount: 1620,
    wingspanLabel: '~64 Studs',
    scaleLabel: 'Scale 1 Stud',
  });

  // Medium Sailboat (Watercraft) state
  const [mediumSailboatAnim, setMediumSailboatAnim] = useState<MediumSailboatAnimMode>('sail');
  const [mediumSailboatPart, setMediumSailboatPart] = useState<FocusedMediumSailboatPart>('all');
  const [cabinCutaway, setCabinCutaway] = useState(false);
  const [mediumSailboatCamera, setMediumSailboatCamera] = useState<{
    preset: MediumSailboatCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [mediumSailboatStats, setMediumSailboatStats] = useState<MediumSailboatMeshStats>({
    partCount: 310,
    triangleCount: 7420,
    seatingCapacity: '6 Players',
    speedRating: '34 SPS',
  });

  // Small Fishing Boat (Iron) state
  const [fishingBoatAnim, setFishingBoatAnim] = useState<FishingBoatAnimMode>('cruise');
  const [fishingBoatPart, setFishingBoatPart] = useState<FocusedFishingBoatPart>('all');
  const [fishingBoatCamera, setFishingBoatCamera] = useState<{
    preset: FishingBoatCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [fishingBoatStats, setFishingBoatStats] = useState<FishingBoatMeshStats>({
    partCount: 215,
    triangleCount: 5280,
    seatingCapacity: '3 Players',
    speedRating: '26 SPS',
  });

  // Wooden Small Sailboat state
  const [sailboatAnim, setSailboatAnim] = useState<SailboatAnimMode>('sail');
  const [sailboatPart, setSailboatPart] = useState<FocusedSailboatPart>('all');
  const [sailboatCamera, setSailboatCamera] = useState<{
    preset: SailboatCameraPreset;
    rev: number;
  }>({
    preset: 'hero',
    rev: 0,
  });
  const [sailboatStats, setSailboatStats] = useState<SailboatMeshStats>({
    partCount: 172,
    triangleCount: 4120,
    seatingCapacity: '4 Players',
    speedRating: '28 SPS',
  });

  // Wooden Small Boat state
  const [boatAnim, setBoatAnim] = useState<BoatAnimMode>('cruise');
  const [boatPart, setBoatPart] = useState<FocusedBoatPart>('all');
  const [boatCamera, setBoatCamera] = useState<{ preset: BoatCameraPreset; rev: number }>({
    preset: 'hero',
    rev: 0,
  });
  const [boatStats, setBoatStats] = useState<BoatMeshStats>({
    partCount: 152,
    triangleCount: 3640,
    seatingCapacity: '4 Players',
    speedRating: '32 SPS',
  });

  // Wooden Harpoon Gun state
  const [harpoonAnim, setHarpoonAnim] = useState<HarpoonAnimMode>('idle');
  const [harpoonDetached, setHarpoonDetached] = useState(false);
  const [harpoonPart, setHarpoonPart] = useState<FocusedHarpoonPart>('all');
  const [harpoonCamera, setHarpoonCamera] = useState<{ preset: HarpoonCameraPreset; rev: number }>({
    preset: 'hero',
    rev: 0,
  });
  const [harpoonStats, setHarpoonStats] = useState<HarpoonMeshStats>({
    partCount: 68,
    triangleCount: 1480,
    harpoonTriangles: 260,
  });

  // Fishing Rod state
  const [rodAnim, setRodAnim] = useState<RodAnimMode>('reel');
  const [rodPart, setRodPart] = useState<FocusedRodPart>('all');
  const [rodCamera, setRodCamera] = useState<{ preset: RodCameraPreset; rev: number }>({
    preset: 'hero',
    rev: 0,
  });
  const [rodStats, setRodStats] = useState<RodMeshStats>({
    partCount: 42,
    triangleCount: 820,
    styleTag: 'Low-Poly Roblox',
  });

  // Octopus state
  const [octoAnim, setOctoAnim] = useState<OctopusAnimMode>('drift');
  const [octoPart, setOctoPart] = useState<FocusedOctopusPart>('all');
  const [octoCamera, setOctoCamera] = useState<{ preset: OctopusCameraPreset; rev: number }>({
    preset: 'hero',
    rev: 0,
  });
  const [octoStats, setOctoStats] = useState<OctopusMeshStats>({
    blockCount: 310,
    triangleCount: 3720,
    materialCount: 19,
  });

  // Swordfish state
  const [swordAnim, setSwordAnim] = useState<AnimationMode>('swim');
  const [swordPart, setSwordPart] = useState<FocusedPart>('all');
  const [swordCamera, setSwordCamera] = useState<{ preset: CameraPreset; rev: number }>({
    preset: 'hero',
    rev: 0,
  });
  const [atlasPreviewUrl, setAtlasPreviewUrl] = useState('');
  const [swordStats, setSwordStats] = useState<MeshStats>({
    blockCount: 54,
    triangleCount: 648,
    atlasResolution: '128×128 px',
  });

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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const handleChangeAsset = useCallback((next: AssetModelId) => {
    setAsset(next);
    setExplodeAmount(0);
    setExportMenuOpen(false);
    setShowEdges(next !== 'swordfish');
  }, []);

  const handleSerpentFishStatsReady = useCallback((stats: SerpentFishMeshStats) => {
    setSerpentFishStats(stats);
  }, []);

  const handleMercusuarStatsReady = useCallback((stats: MercusuarMeshStats) => {
    setMercusuarStats(stats);
  }, []);

  const handleKelpStatsReady = useCallback((stats: KelpPackMeshStats) => {
    setKelpStats(stats);
  }, []);

  const handleSeaRocksStatsReady = useCallback((stats: SeaRockPackMeshStats) => {
    setSeaRocksStats(stats);
  }, []);

  const handleCoralsStatsReady = useCallback((stats: CoralPackMeshStats) => {
    setCoralsStats(stats);
  }, []);

  const handleLeviathanStatsReady = useCallback((stats: LeviathanMeshStats) => {
    setLeviathanStats(stats);
  }, []);

  const handleMantaStatsReady = useCallback((stats: MantaRayMeshStats) => {
    setMantaStats(stats);
  }, []);

  const handleMediumSailboatStatsReady = useCallback((stats: MediumSailboatMeshStats) => {
    setMediumSailboatStats(stats);
  }, []);

  const handleFishingBoatStatsReady = useCallback((stats: FishingBoatMeshStats) => {
    setFishingBoatStats(stats);
  }, []);

  const handleSailboatStatsReady = useCallback((stats: SailboatMeshStats) => {
    setSailboatStats(stats);
  }, []);

  const handleBoatStatsReady = useCallback((stats: BoatMeshStats) => {
    setBoatStats(stats);
  }, []);

  const handleHarpoonStatsReady = useCallback((stats: HarpoonMeshStats) => {
    setHarpoonStats(stats);
  }, []);

  const handleRodStatsReady = useCallback((stats: RodMeshStats) => {
    setRodStats(stats);
  }, []);

  const handleOctoStatsReady = useCallback((stats: OctopusMeshStats) => {
    setOctoStats(stats);
  }, []);

  const handleAtlasReady = useCallback((dataUrl: string, stats: MeshStats) => {
    setAtlasPreviewUrl(dataUrl);
    setSwordStats(stats);
  }, []);

  const handleSelectCamera = useCallback(
    (preset: string) => {
      if (isSerpentFish) {
        setSerpentFishCamera((prev) => ({ preset: preset as SerpentFishCameraPreset, rev: prev.rev + 1 }));
      } else if (isMercusuar) {
        const nextPreset = preset as MercusuarCameraPreset;
        setMercusuarCamera((prev) => ({ preset: nextPreset, rev: prev.rev + 1 }));
        if (nextPreset === 'cutaway') setMercusuarCutaway(true);
      } else if (isKelp) {
        setKelpCamera((prev) => ({ preset: preset as KelpPackCameraPreset, rev: prev.rev + 1 }));
      } else if (isSeaRocks) {
        setSeaRocksCamera((prev) => ({ preset: preset as SeaRockPackCameraPreset, rev: prev.rev + 1 }));
      } else if (isCorals) {
        setCoralsCamera((prev) => ({ preset: preset as CoralPackCameraPreset, rev: prev.rev + 1 }));
      } else if (isLeviathan) {
        setLeviathanCamera((prev) => ({ preset: preset as LeviathanCameraPreset, rev: prev.rev + 1 }));
      } else if (isMantaRay) {
        setMantaCamera((prev) => ({ preset: preset as MantaRayCameraPreset, rev: prev.rev + 1 }));
      } else if (isMediumSailboat) {
        const nextPreset = preset as MediumSailboatCameraPreset;
        setMediumSailboatCamera((prev) => ({ preset: nextPreset, rev: prev.rev + 1 }));
        if (nextPreset === 'top') setCabinCutaway(true);
      } else if (isFishingBoat) {
        setFishingBoatCamera((prev) => ({
          preset: preset as FishingBoatCameraPreset,
          rev: prev.rev + 1,
        }));
      } else if (isSailboat) {
        setSailboatCamera((prev) => ({ preset: preset as SailboatCameraPreset, rev: prev.rev + 1 }));
      } else if (isBoat) {
        setBoatCamera((prev) => ({ preset: preset as BoatCameraPreset, rev: prev.rev + 1 }));
      } else if (isHarpoon) {
        setHarpoonCamera((prev) => ({ preset: preset as HarpoonCameraPreset, rev: prev.rev + 1 }));
      } else if (isRod) {
        setRodCamera((prev) => ({ preset: preset as RodCameraPreset, rev: prev.rev + 1 }));
      } else if (isOctopus) {
        setOctoCamera((prev) => ({ preset: preset as OctopusCameraPreset, rev: prev.rev + 1 }));
      } else {
        setSwordCamera((prev) => ({ preset: preset as CameraPreset, rev: prev.rev + 1 }));
      }
    },
    [
      isSerpentFish,
      isMercusuar,
      isKelp,
      isSeaRocks,
      isCorals,
      isLeviathan,
      isMantaRay,
      isMediumSailboat,
      isFishingBoat,
      isSailboat,
      isBoat,
      isHarpoon,
      isRod,
      isOctopus,
    ]
  );

  const handleChangeAnimMode = useCallback(
    (mode: string) => {
      if (isSerpentFish) {
        setSerpentFishAnim(mode as SerpentFishAnimMode);
      } else if (isMercusuar) {
        setMercusuarAnim(mode as MercusuarAnimMode);
      } else if (isKelp) {
        setKelpAnim(mode as KelpPackAnimMode);
      } else if (isSeaRocks) {
        setSeaRocksAnim(mode as SeaRockPackAnimMode);
      } else if (isCorals) {
        setCoralsAnim(mode as CoralPackAnimMode);
      } else if (isLeviathan) {
        setLeviathanAnim(mode as LeviathanAnimMode);
      } else if (isMantaRay) {
        setMantaAnim(mode as MantaRayAnimMode);
      } else if (isMediumSailboat) {
        setMediumSailboatAnim(mode as MediumSailboatAnimMode);
      } else if (isFishingBoat) {
        setFishingBoatAnim(mode as FishingBoatAnimMode);
      } else if (isSailboat) {
        setSailboatAnim(mode as SailboatAnimMode);
      } else if (isBoat) {
        setBoatAnim(mode as BoatAnimMode);
      } else if (isHarpoon) {
        const nextMode = mode as HarpoonAnimMode;
        setHarpoonAnim(nextMode);
        if (nextMode === 'fire') {
          setHarpoonDetached(false);
        }
      } else if (isRod) {
        setRodAnim(mode as RodAnimMode);
      } else if (isOctopus) {
        setOctoAnim(mode as OctopusAnimMode);
      } else {
        setSwordAnim(mode as AnimationMode);
      }
      if (mode !== 'static') setIsPlaying(true);
    },
    [
      isSerpentFish,
      isMercusuar,
      isKelp,
      isSeaRocks,
      isCorals,
      isLeviathan,
      isMantaRay,
      isMediumSailboat,
      isFishingBoat,
      isSailboat,
      isBoat,
      isHarpoon,
      isRod,
      isOctopus,
    ]
  );

  const handleToggleDetachHarpoon = useCallback(() => {
    setHarpoonDetached((prev) => {
      const next = !prev;
      if (next && harpoonAnim === 'fire') {
        setHarpoonAnim('idle');
      }
      return next;
    });
  }, [harpoonAnim]);

  const handleChangeFocusedPart = useCallback(
    (part: string) => {
      if (isSerpentFish) {
        const next = part as FocusedSerpentFishPart;
        setSerpentFishPart(next);
        if (next === 'heads') {
          setSerpentFishCamera((prev) => ({ preset: 'front', rev: prev.rev + 1 }));
        } else if (next === 'tail') {
          setSerpentFishCamera((prev) => ({ preset: 'side', rev: prev.rev + 1 }));
        }
      } else if (isMercusuar) {
        const next = part as FocusedMercusuarPart;
        setMercusuarPart(next);
        if (next === 'interior') {
          setMercusuarCutaway(true);
          setMercusuarCamera((prev) => ({ preset: 'cutaway', rev: prev.rev + 1 }));
        } else if (next === 'lantern') {
          setMercusuarCamera((prev) => ({ preset: 'lantern', rev: prev.rev + 1 }));
        } else if (next === 'foundation') {
          setMercusuarCamera((prev) => ({ preset: 'porch', rev: prev.rev + 1 }));
        }
      } else if (isKelp) {
        setKelpPart(part as FocusedKelpPackPart);
      } else if (isSeaRocks) {
        setSeaRocksPart(part as FocusedSeaRockPackPart);
      } else if (isCorals) {
        setCoralsPart(part as FocusedCoralPackPart);
      } else if (isLeviathan) {
        const next = part as FocusedLeviathanPart;
        setLeviathanPart(next);
        if (next === 'skull') {
          setLeviathanCamera((prev) => ({ preset: 'front', rev: prev.rev + 1 }));
        } else if (next === 'tail') {
          setLeviathanCamera((prev) => ({ preset: 'side', rev: prev.rev + 1 }));
        }
      } else if (isMantaRay) {
        const next = part as FocusedMantaRayPart;
        setMantaPart(next);
        if (next === 'gills') {
          setMantaCamera((prev) => ({ preset: 'bottom', rev: prev.rev + 1 }));
        } else if (next === 'head') {
          setMantaCamera((prev) => ({ preset: 'front', rev: prev.rev + 1 }));
        }
      } else if (isMediumSailboat) {
        const next = part as FocusedMediumSailboatPart;
        setMediumSailboatPart(next);
        if (next === 'interior') setCabinCutaway(true);
        else if (next === 'cabin') setCabinCutaway(false);
      } else if (isFishingBoat) {
        setFishingBoatPart(part as FocusedFishingBoatPart);
      } else if (isSailboat) {
        setSailboatPart(part as FocusedSailboatPart);
      } else if (isBoat) {
        setBoatPart(part as FocusedBoatPart);
      } else if (isHarpoon) {
        setHarpoonPart(part as FocusedHarpoonPart);
      } else if (isRod) {
        setRodPart(part as FocusedRodPart);
      } else if (isOctopus) {
        const next = part as FocusedOctopusPart;
        setOctoPart(next);
        if (next === 'mouth') {
          setOctoCamera((prev) => ({ preset: 'bottom', rev: prev.rev + 1 }));
        }
      } else {
        setSwordPart(part as FocusedPart);
      }
    },
    [
      isSerpentFish,
      isMercusuar,
      isKelp,
      isSeaRocks,
      isCorals,
      isLeviathan,
      isMantaRay,
      isMediumSailboat,
      isFishingBoat,
      isSailboat,
      isBoat,
      isHarpoon,
      isRod,
      isOctopus,
    ]
  );

  const handleFocusSerpentFishPartFromDrawer = useCallback((partId: SerpentFishPartId) => {
    setSerpentFishPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'heads') {
        setSerpentFishCamera((c) => ({ preset: 'front', rev: c.rev + 1 }));
      } else if (next === 'tail') {
        setSerpentFishCamera((c) => ({ preset: 'side', rev: c.rev + 1 }));
      }
      return next;
    });
  }, []);

  const handleFocusMercusuarPartFromDrawer = useCallback((partId: MercusuarPartId) => {
    setMercusuarPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'interior') {
        setMercusuarCutaway(true);
        setMercusuarCamera((c) => ({ preset: 'cutaway', rev: c.rev + 1 }));
      } else if (next === 'lantern') {
        setMercusuarCamera((c) => ({ preset: 'lantern', rev: c.rev + 1 }));
      } else if (next === 'foundation') {
        setMercusuarCamera((c) => ({ preset: 'porch', rev: c.rev + 1 }));
      }
      return next;
    });
  }, []);

  const handleFocusKelpPartFromDrawer = useCallback((partId: KelpPackPartId) => {
    setKelpPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusSeaRocksPartFromDrawer = useCallback((partId: SeaRockPackPartId) => {
    setSeaRocksPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusCoralsPartFromDrawer = useCallback((partId: CoralPackPartId) => {
    setCoralsPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusLeviathanPartFromDrawer = useCallback((partId: LeviathanPartId) => {
    setLeviathanPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'skull') {
        setLeviathanCamera((c) => ({ preset: 'front', rev: c.rev + 1 }));
      } else if (next === 'tail') {
        setLeviathanCamera((c) => ({ preset: 'side', rev: c.rev + 1 }));
      }
      return next;
    });
  }, []);

  const handleFocusMantaRayPartFromDrawer = useCallback((partId: MantaRayPartId) => {
    setMantaPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'gills') {
        setMantaCamera((c) => ({ preset: 'bottom', rev: c.rev + 1 }));
      } else if (next === 'head') {
        setMantaCamera((c) => ({ preset: 'front', rev: c.rev + 1 }));
      }
      return next;
    });
  }, []);

  const handleFocusMediumSailboatPartFromDrawer = useCallback((partId: MediumSailboatPartId) => {
    setMediumSailboatPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'interior') setCabinCutaway(true);
      else if (next === 'cabin') setCabinCutaway(false);
      return next;
    });
  }, []);

  const handleFocusFishingBoatPartFromDrawer = useCallback((partId: FishingBoatPartId) => {
    setFishingBoatPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusSailboatPartFromDrawer = useCallback((partId: SailboatPartId) => {
    setSailboatPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusBoatPartFromDrawer = useCallback((partId: BoatPartId) => {
    setBoatPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusHarpoonPartFromDrawer = useCallback((partId: HarpoonPartId) => {
    setHarpoonPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusRodPartFromDrawer = useCallback((partId: RodPartId) => {
    setRodPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleFocusOctopusPartFromDrawer = useCallback((partId: OctopusPartId) => {
    setOctoPart((prev) => {
      const next = prev === partId ? 'all' : partId;
      if (next === 'mouth') {
        setOctoCamera((c) => ({ preset: 'bottom', rev: c.rev + 1 }));
      }
      return next;
    });
  }, []);

  const handleFocusSwordfishPartFromDrawer = useCallback((partId: AnatomyPartId) => {
    setSwordPart((prev) => (prev === partId ? 'all' : partId));
  }, []);

  const handleExportSerpentFishGLB = useCallback(
    async (target: SerpentFishExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await serpentFishRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportSerpentFishOBJ = useCallback(
    (target: SerpentFishExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = serpentFishRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportMercusuarGLB = useCallback(
    async (target: MercusuarExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await mercusuarRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportMercusuarOBJ = useCallback(
    (target: MercusuarExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = mercusuarRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportKelpGLB = useCallback(
    async (target: KelpPackExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await kelpRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB pack. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportKelpOBJ = useCallback(
    (target: KelpPackExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = kelpRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ pack. Try again.');
      }
    },
    [showToast]
  );

  const handleExportSeaRocksGLB = useCallback(
    async (target: SeaRockPackExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await seaRocksRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB pack. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportSeaRocksOBJ = useCallback(
    (target: SeaRockPackExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = seaRocksRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ pack. Try again.');
      }
    },
    [showToast]
  );

  const handleExportCoralsGLB = useCallback(
    async (target: CoralPackExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await coralsRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB pack. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportCoralsOBJ = useCallback(
    (target: CoralPackExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = coralsRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ pack. Try again.');
      }
    },
    [showToast]
  );

  const handleExportLeviathanGLB = useCallback(
    async (target: LeviathanExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await leviathanRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportLeviathanOBJ = useCallback(
    (target: LeviathanExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = leviathanRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportMantaRayGLB = useCallback(
    async (target: MantaRayExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await mantaRayRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportMantaRayOBJ = useCallback(
    (target: MantaRayExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = mantaRayRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportMediumSailboatGLB = useCallback(
    async (target: MediumSailboatExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await mediumSailboatRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportMediumSailboatOBJ = useCallback(
    (target: MediumSailboatExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = mediumSailboatRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportFishingBoatGLB = useCallback(
    async (target: FishingBoatExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await fishingBoatRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportFishingBoatOBJ = useCallback(
    (target: FishingBoatExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = fishingBoatRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportSailboatGLB = useCallback(
    async (target: SailboatExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await sailboatRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportSailboatOBJ = useCallback(
    (target: SailboatExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = sailboatRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportBoatGLB = useCallback(
    async (target: BoatExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await boatRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportBoatOBJ = useCallback(
    (target: BoatExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = boatRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportHarpoonGLB = useCallback(
    async (target: HarpoonExportTarget) => {
      if (exporting) return;
      setExportMenuOpen(false);
      setExporting(true);
      try {
        const filename = await harpoonRef.current?.exportGLB(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export GLB mesh. Try again.');
      } finally {
        setExporting(false);
      }
    },
    [exporting, showToast]
  );

  const handleExportHarpoonOBJ = useCallback(
    (target: HarpoonExportTarget) => {
      setExportMenuOpen(false);
      try {
        const filename = harpoonRef.current?.exportOBJ(target);
        if (filename) showToast(`Exported ${filename}`);
      } catch {
        showToast('Could not export OBJ mesh. Try again.');
      }
    },
    [showToast]
  );

  const handleExportGLB = useCallback(async () => {
    if (exporting) return;
    setExportMenuOpen(false);
    setExporting(true);
    try {
      const filename = isRod
        ? await rodRef.current?.exportGLB()
        : isOctopus
          ? await octopusRef.current?.exportGLB()
          : await swordfishRef.current?.exportGLB();
      if (filename) showToast(`Exported ${filename}`);
    } catch {
      showToast('Could not export GLB mesh. Try again.');
    } finally {
      setExporting(false);
    }
  }, [exporting, isRod, isOctopus, showToast]);

  const handleExportOBJ = useCallback(() => {
    setExportMenuOpen(false);
    try {
      const filename = isRod
        ? rodRef.current?.exportOBJ()
        : isOctopus
          ? octopusRef.current?.exportOBJ()
          : swordfishRef.current?.exportOBJ();
      if (filename) showToast(`Exported ${filename}`);
    } catch {
      showToast('Could not export OBJ mesh. Try again.');
    }
  }, [isRod, isOctopus, showToast]);

  const handleExportTexturePNG = useCallback(() => {
    setExportMenuOpen(false);
    if (asset !== 'swordfish' || !swordfishRef.current) return;
    try {
      const filename = swordfishRef.current.exportTexturePNG();
      showToast(`Downloaded ${filename}`);
    } catch {
      showToast('Could not export texture PNG.');
    }
  }, [asset, showToast]);

  const partOptions: DockPartOption[] = useMemo(() => {
    if (isSerpentFish) {
      return SERPENT_FISH_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isMercusuar) {
      return MERCUSUAR_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isKelp) {
      return KELP_PACK_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isSeaRocks) {
      return SEAROCK_PACK_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isCorals) {
      return CORAL_PACK_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isLeviathan) {
      return LEVIATHAN_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isMantaRay) {
      return MANTA_RAY_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    if (isMediumSailboat) {
      return MEDIUM_SAILBOAT_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isFishingBoat) {
      return FISHING_BOAT_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isSailboat) {
      return SAILBOAT_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isBoat) {
      return BOAT_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isHarpoon) {
      return HARPOON_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isRod) {
      return ROD_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.dims,
      }));
    }
    if (isOctopus) {
      return OCTOPUS_PARTS.map((p) => ({
        id: p.id,
        label: p.label,
        shortLabel: p.shortLabel,
        dims: p.studDims,
      }));
    }
    return ANATOMY_PARTS.map((p) => ({
      id: p.id,
      label: p.label,
      shortLabel: p.shortLabel,
      dims: p.voxelDims,
    }));
  }, [
    isSerpentFish,
    isMercusuar,
    isKelp,
    isSeaRocks,
    isCorals,
    isLeviathan,
    isMantaRay,
    isMediumSailboat,
    isFishingBoat,
    isSailboat,
    isBoat,
    isHarpoon,
    isRod,
    isOctopus,
  ]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'm' || e.key === 'M') {
        setCatalogOpen((open) => {
          const next = !open;
          if (next) setActiveOverlay('none');
          return next;
        });
      } else if (
        (e.key === 'w' || e.key === 'W') &&
        (isMercusuar || isMediumSailboat || isFishingBoat || isSailboat || isBoat)
      ) {
        setShowWaterline((w) => !w);
      } else if ((e.key === 'c' || e.key === 'C') && isMercusuar) {
        setMercusuarCutaway((c) => !c);
      } else if ((e.key === 'c' || e.key === 'C') && isMediumSailboat) {
        setCabinCutaway((c) => !c);
      } else if ((e.key === 'd' || e.key === 'D') && isHarpoon) {
        handleToggleDetachHarpoon();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'Escape') {
        setActiveOverlay('none');
        setCatalogOpen(false);
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMercusuar, isMediumSailboat, isFishingBoat, isSailboat, isBoat, isHarpoon, handleToggleDetachHarpoon]);

  const brandTitle = isSerpentFish
    ? 'Two-Headed Serpent Fish'
    : isMercusuar
      ? 'Mercusuar Tower (Lighthouse)'
      : isKelp
        ? 'Blocky Sea Kelp Pack (10×)'
        : isSeaRocks
          ? 'Blocky Sea Rocks Pack (12×)'
          : isCorals
            ? 'Blocky Corals Pack (12×)'
            : isLeviathan
              ? 'Giant Leviathan Skeleton'
              : isMantaRay
                ? 'Giant Manta Ray'
                : isMediumSailboat
                  ? 'Medium Sailboat'
                  : isFishingBoat
                    ? 'Small Fishing Boat'
                    : isSailboat
                      ? 'Sail Small Boat'
                      : isBoat
                        ? 'Wooden Small Boat'
                        : isHarpoon
                          ? 'Wooden Harpoon Gun'
                          : isRod
                            ? 'Wooden Fishing Rod'
                            : isOctopus
                              ? 'Giant Octopus'
                              : 'Giant Swordfish';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F2F6FA] text-[#162436]">
      {/* 100% Unobstructed Full-Viewport 3D Stage */}
      <main className="w-full h-full">
        {isSerpentFish ? (
          <SerpentFishViewport
            ref={serpentFishRef}
            animationMode={serpentFishAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={serpentFishPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={serpentFishCamera}
            onSelectPart={setSerpentFishPart}
            onStatsReady={handleSerpentFishStatsReady}
          />
        ) : isMercusuar ? (
          <MercusuarViewport
            ref={mercusuarRef}
            animationMode={mercusuarAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            showWaterline={showWaterline}
            cutawayEnabled={mercusuarCutaway}
            focusedPart={mercusuarPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={mercusuarCamera}
            onSelectPart={setMercusuarPart}
            onStatsReady={handleMercusuarStatsReady}
          />
        ) : isKelp ? (
          <KelpViewport
            ref={kelpRef}
            animationMode={kelpAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={kelpPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={kelpCamera}
            onSelectPart={setKelpPart}
            onStatsReady={handleKelpStatsReady}
          />
        ) : isSeaRocks ? (
          <SeaRocksViewport
            ref={seaRocksRef}
            animationMode={seaRocksAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={seaRocksPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={seaRocksCamera}
            onSelectPart={setSeaRocksPart}
            onStatsReady={handleSeaRocksStatsReady}
          />
        ) : isCorals ? (
          <CoralsViewport
            ref={coralsRef}
            animationMode={coralsAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={coralsPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={coralsCamera}
            onSelectPart={setCoralsPart}
            onStatsReady={handleCoralsStatsReady}
          />
        ) : isLeviathan ? (
          <LeviathanViewport
            ref={leviathanRef}
            animationMode={leviathanAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={leviathanPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={leviathanCamera}
            onSelectPart={setLeviathanPart}
            onStatsReady={handleLeviathanStatsReady}
          />
        ) : isMantaRay ? (
          <MantaRayViewport
            ref={mantaRayRef}
            animationMode={mantaAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={mantaPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={mantaCamera}
            onSelectPart={setMantaPart}
            onStatsReady={handleMantaStatsReady}
          />
        ) : isMediumSailboat ? (
          <MediumSailboatViewport
            ref={mediumSailboatRef}
            animationMode={mediumSailboatAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            showWaterline={showWaterline}
            cabinCutaway={cabinCutaway}
            focusedPart={mediumSailboatPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={mediumSailboatCamera}
            onSelectPart={setMediumSailboatPart}
            onStatsReady={handleMediumSailboatStatsReady}
          />
        ) : isFishingBoat ? (
          <FishingBoatViewport
            ref={fishingBoatRef}
            animationMode={fishingBoatAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            showWaterline={showWaterline}
            focusedPart={fishingBoatPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={fishingBoatCamera}
            onSelectPart={setFishingBoatPart}
            onStatsReady={handleFishingBoatStatsReady}
          />
        ) : isSailboat ? (
          <SailboatViewport
            ref={sailboatRef}
            animationMode={sailboatAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            showWaterline={showWaterline}
            focusedPart={sailboatPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={sailboatCamera}
            onSelectPart={setSailboatPart}
            onStatsReady={handleSailboatStatsReady}
          />
        ) : isBoat ? (
          <BoatViewport
            ref={boatRef}
            animationMode={boatAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            showWaterline={showWaterline}
            focusedPart={boatPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={boatCamera}
            onSelectPart={setBoatPart}
            onStatsReady={handleBoatStatsReady}
          />
        ) : isHarpoon ? (
          <HarpoonViewport
            ref={harpoonRef}
            animationMode={harpoonAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            harpoonDetached={harpoonDetached}
            focusedPart={harpoonPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={harpoonCamera}
            onSelectPart={setHarpoonPart}
            onStatsReady={handleHarpoonStatsReady}
          />
        ) : isRod ? (
          <RodViewport
            ref={rodRef}
            animationMode={rodAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={rodPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={rodCamera}
            onSelectPart={setRodPart}
            onStatsReady={handleRodStatsReady}
          />
        ) : isOctopus ? (
          <OctopusViewport
            ref={octopusRef}
            animationMode={octoAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={octoPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={octoCamera}
            onSelectPart={setOctoPart}
            onStatsReady={handleOctoStatsReady}
          />
        ) : (
          <SwordfishViewport
            ref={swordfishRef}
            animationMode={swordAnim}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            explodeAmount={explodeAmount}
            focusedPart={swordPart}
            showEdges={showEdges}
            showGrid={showGrid}
            cameraRequest={swordCamera}
            onSelectPart={setSwordPart}
            onAtlasReady={handleAtlasReady}
          />
        )}
      </main>

      {/* Clean 3-Zone Top Drafting Bar */}
      <header className="fixed top-0 inset-x-0 z-30 h-14 px-5 bg-white border-b border-[#D5E0EA] flex items-center justify-between gap-8">
        <h1 className="font-display text-base font-bold tracking-tight text-[#162436] whitespace-nowrap shrink-0">
          {brandTitle}
        </h1>

        <nav aria-label="Viewport tools" className="flex items-center gap-5 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setCatalogOpen(false);
              setActiveOverlay((cur) => (cur === 'sheet' ? 'none' : 'sheet'));
            }}
            className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              activeOverlay === 'sheet'
                ? 'text-[#1E4E79] border-[#1E4E79]'
                : 'text-[#52677D] border-transparent hover:text-[#162436]'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Model Sheet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCatalogOpen(false);
              setActiveOverlay((cur) => (cur === 'atlas' ? 'none' : 'atlas'));
            }}
            className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              activeOverlay === 'atlas'
                ? 'text-[#1E4E79] border-[#1E4E79]'
                : 'text-[#52677D] border-transparent hover:text-[#162436]'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>
              {isSerpentFish ||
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
                  : 'Texture Atlas'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowEdges((v) => !v)}
            className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              showEdges
                ? 'text-[#0EA5A4] border-[#0EA5A4]'
                : 'text-[#52677D] border-transparent hover:text-[#162436]'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Mesh Edges</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              showGrid
                ? 'text-[#0EA5A4] border-[#0EA5A4]'
                : 'text-[#52677D] border-transparent hover:text-[#162436]'
            }`}
          >
            <Grid3X3 className="w-4 h-4" />
            <span>Studio Grid</span>
          </button>
        </nav>

        <div ref={exportMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setExportMenuOpen((o) => !o)}
            disabled={exporting}
            aria-haspopup="menu"
            aria-expanded={exportMenuOpen}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E4E79] hover:bg-[#163C5E] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exporting...' : 'Export Mesh'}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {exportMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-64 bg-white border border-[#D5E0EA] rounded-xl shadow-[0_12px_32px_rgba(22,36,54,0.14)] py-1.5 z-40"
            >
              {isSerpentFish ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Serpent Fish (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete ~96-stud twin-headed creature, fins & tail
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishGLB('heads')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Twin Head & Jaw Module (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Bifurcated armored heads, glowing eyes & 44 fangs
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishGLB('tail')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Serpent Tail & Fin Module (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      12-segment articulated S-wave tail & 5-ray fan caudal
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Serpent Fish (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishOBJ('heads')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Twin Head & Jaw Module (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSerpentFishOBJ('tail')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#0EA5A4]">
                      Serpent Tail & Fin Module (.obj)
                    </div>
                  </button>
                </>
              ) : isMercusuar ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarGLB('complete')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete Coastal Landmark (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      84-stud tower, 4-level interior, cliff, dock & waterbase
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarGLB('tower')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Lighthouse Tower Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Stone terrace, porch, 4 floors, lantern & dome (no cliff)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarGLB('lantern')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Watch & Lantern Room (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Control console, Fresnel lens, gears, glass & red dome
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarOBJ('complete')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete Coastal Landmark (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarOBJ('tower')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Lighthouse Tower Only (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMercusuarOBJ('lantern')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#0EA5A4]">
                      Watch & Lantern Room (.obj)
                    </div>
                  </button>
                </>
              ) : isKelp ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 10-Model Pack (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      All 5 sheet kelp species + 5 variations in one file
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpOBJ('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 10-Model Pack (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Unified 10-asset Wavefront OBJ flora pack
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpGLB('core5')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Core 5 Sheet Species (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Models 01–05 from Master Sheet (no holdfast)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpGLB('bonus5')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Bonus 5 Variations (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Models 06–10 groves, ferns & lantern kelp
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpOBJ('core5')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Core 5 Sheet Species (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportKelpOBJ('bonus5')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Bonus 5 Variations (.obj)
                    </div>
                  </button>
                </>
              ) : isSeaRocks ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 12-Model Pack (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      All 6 sheet sea rocks + 6 variations in one file
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksOBJ('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 12-Model Pack (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Unified 12-asset Wavefront OBJ mesh pack
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksGLB('core6')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Core 6 Sheet Rocks (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Formations 01–06 directly from the Master Sheet
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksGLB('bonus6')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Bonus 6 Variations (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Formations 07–12 twin stacks, ruins & cove shelves
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksOBJ('core6')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Core 6 Sheet Rocks (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSeaRocksOBJ('bonus6')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Bonus 6 Variations (.obj)
                    </div>
                  </button>
                </>
              ) : isCorals ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 12-Model Pack (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      All 6 sheet corals + 6 variations in one file
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsOBJ('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Complete 12-Model Pack (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Unified 12-asset Wavefront OBJ mesh pack
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsGLB('core6')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Core 6 Sheet Models (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Corals 01–06 directly from the Master Sheet
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsGLB('bonus6')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Bonus 6 Variations (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Corals 07–12 reef color & silhouette variants
                    </div>
                  </button>

                  <div className="my-1 border-t border-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsOBJ('core6')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Core 6 Sheet Models (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportCoralsOBJ('bonus6')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#162436]">
                      Bonus 6 Variations (.obj)
                    </div>
                  </button>
                </>
              ) : isLeviathan ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Leviathan Skeleton (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete ~96-stud remains, skull, ribs, tail, coral & kelp
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanGLB('skull')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Skull & Jaw Module (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Horned cranium, eye sockets, hinged jaw & 26 fangs
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanGLB('ribcage')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Ribcage & Spine Module (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      10 thoracic vertebrae & 20 curved faceted bone ribs
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Leviathan Skeleton (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanOBJ('skull')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Skull & Jaw Module (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportLeviathanOBJ('ribcage')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Ribcage & Spine Module (.obj)
                    </div>
                  </button>
                </>
              ) : isMantaRay ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Giant Manta Ray (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete ~64-stud creature, wings, gills, lobes & tail
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayGLB('head')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Head & Cephalic Lobes (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Mouth cavity, gill rakers, twin lobes & 3D golden eyes
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayGLB('wings')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Articulated Wing Modules (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Left & right 4-segment swept dihedral pectoral wings
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Giant Manta Ray (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayOBJ('head')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Head & Cephalic Lobes (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMantaRayOBJ('wings')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Articulated Wing Modules (.obj)
                    </div>
                  </button>
                </>
              ) : isMediumSailboat ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Medium Sailboat (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Navy-trim hull, fin keel, cabin, bunks, mast & sails
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatGLB('rig')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Tall Mast & Sails Rig (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Mast with spreaders, shrouds, boom, mainsail & jib
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatGLB('cabin')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Cabin & Interior Cutaway (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Coachroof, 6 portholes, bunk beds, chart & map table
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Medium Sailboat (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatOBJ('rig')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Tall Mast & Sails Rig (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportMediumSailboatOBJ('cabin')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Cabin & Interior Cutaway (.obj)
                    </div>
                  </button>
                </>
              ) : isFishingBoat ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Iron Fishing Boat (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete riveted hull, wheelhouse, sonar, prop & winch
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatGLB('wheelhouse')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Wheelhouse Cabin Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Raked iron cabin, mast, spotlight, exhaust & lifebuoy
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatGLB('gear')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Fishing Gear & Winch Pack (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Net winch, dual rods, orange cooler & tackle crate
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Iron Fishing Boat (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatOBJ('wheelhouse')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Wheelhouse Cabin Only (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportFishingBoatOBJ('gear')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Fishing Gear & Winch Pack (.obj)
                    </div>
                  </button>
                </>
              ) : isSailboat ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSailboatGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Sailboat Watercraft (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete hull, keel, rudder, mast, sails & cockpit
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSailboatGLB('rig')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Mast & Sails Rig Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Standalone tall wooden mast, boom, mainsail & jib
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSailboatOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Sailboat Watercraft (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportSailboatOBJ('rig')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Mast & Sails Rig Only (.obj)
                    </div>
                  </button>
                </>
              ) : isBoat ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportBoatGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Boat Watercraft (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Roblox-ready boat mesh (hull, helm, motor, gear)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportBoatGLB('motor')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Outboard Motor Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Standalone transom motor, tiller & 3-blade prop
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportBoatOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Boat Watercraft (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportBoatOBJ('motor')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Outboard Motor Only (.obj)
                    </div>
                  </button>
                </>
              ) : isHarpoon ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonGLB('full')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Assembly (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Complete gun body + detachable harpoon
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonGLB('gun')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Gun Body Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Hollow-bore wooden gun without spear
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonGLB('harpoon')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Harpoon Spear Only (.glb)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Standalone detachable barbed projectile
                    </div>
                  </button>

                  <div className="my-1 h-px bg-[#E5EDF4]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonOBJ('full')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Full Assembly (.obj)
                    </div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonOBJ('gun')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">
                      Gun Body Only (.obj)
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportHarpoonOBJ('harpoon')}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#0EA5A4]">
                      Harpoon Spear Only (.obj)
                    </div>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleExportGLB}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">Export 3D Mesh (.glb)</div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      {isRod
                        ? 'Roblox-ready low-poly binary glTF'
                        : isOctopus
                          ? 'Solid-color blocky glTF (no image texture)'
                          : 'Binary glTF with embedded pixel atlas'}
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleExportOBJ}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#162436]">Export Geometry (.obj)</div>
                    <div className="text-[11px] text-[#52677D] mt-0.5">
                      Grouped Wavefront mesh for Roblox / Blender
                    </div>
                  </button>

                  {asset === 'swordfish' && (
                    <>
                      <div className="my-1 h-px bg-[#E5EDF4]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleExportTexturePNG}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4F7FA] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[#0EA5A4]">
                          Download Texture (.png)
                        </div>
                        <div className="text-[11px] text-[#52677D] mt-0.5">
                          512×512 nearest-neighbor pixel atlas
                        </div>
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Quiet Unboxed Spec Metadata (Top-Left below header, zero pills) */}
      <div className="fixed top-[68px] left-5 z-10 pointer-events-none select-none">
        {isSerpentFish ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{serpentFishStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{serpentFishStats.lengthLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{serpentFishStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{serpentFishStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Twin Heads · 12 Tail Segments</span>
          </div>
        ) : isMercusuar ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{mercusuarStats.heightLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{mercusuarStats.floorsLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{mercusuarStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{mercusuarStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Coastal Landmark</span>
            {mercusuarCutaway && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0EA5A4] font-medium">Cutaway Active</span>
              </>
            )}
          </div>
        ) : isKelp ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{kelpStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{kelpStats.modelCount} Models</span>
            <span aria-hidden="true">·</span>
            <span>5 Sheet + 5 Variations</span>
            <span aria-hidden="true">·</span>
            <span>{kelpStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{kelpStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Single-File Pack</span>
          </div>
        ) : isSeaRocks ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{seaRocksStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{seaRocksStats.modelCount} Models</span>
            <span aria-hidden="true">·</span>
            <span>6 Sheet + 6 Variations</span>
            <span aria-hidden="true">·</span>
            <span>{seaRocksStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{seaRocksStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Single-File Pack</span>
          </div>
        ) : isCorals ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{coralsStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{coralsStats.modelCount} Models</span>
            <span aria-hidden="true">·</span>
            <span>6 Sheet + 6 Variations</span>
            <span aria-hidden="true">·</span>
            <span>{coralsStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{coralsStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Single-File Pack</span>
          </div>
        ) : isLeviathan ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{leviathanStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{leviathanStats.lengthLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{leviathanStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{leviathanStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>10 Rib Pairs</span>
          </div>
        ) : isMantaRay ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{mantaStats.scaleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{mantaStats.wingspanLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{mantaStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{mantaStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>5 Gill Pairs</span>
          </div>
        ) : isMediumSailboat ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Medium Sailboat</span>
            <span aria-hidden="true">·</span>
            <span>{mediumSailboatStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{mediumSailboatStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>{mediumSailboatStats.seatingCapacity}</span>
            <span aria-hidden="true">·</span>
            <span>{mediumSailboatStats.speedRating}</span>
            {cabinCutaway && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0EA5A4] font-medium">Cabin Cutaway</span>
              </>
            )}
          </div>
        ) : isFishingBoat ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Fishing Boat (Iron)</span>
            <span aria-hidden="true">·</span>
            <span>{fishingBoatStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{fishingBoatStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>{fishingBoatStats.seatingCapacity}</span>
            <span aria-hidden="true">·</span>
            <span>{fishingBoatStats.speedRating}</span>
          </div>
        ) : isSailboat ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Sailboat</span>
            <span aria-hidden="true">·</span>
            <span>{sailboatStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{sailboatStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>{sailboatStats.seatingCapacity}</span>
            <span aria-hidden="true">·</span>
            <span>{sailboatStats.speedRating}</span>
          </div>
        ) : isBoat ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Utility Boat</span>
            <span aria-hidden="true">·</span>
            <span>{boatStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{boatStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>{boatStats.seatingCapacity}</span>
            <span aria-hidden="true">·</span>
            <span>{boatStats.speedRating}</span>
          </div>
        ) : isHarpoon ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Low-Poly Roblox</span>
            <span aria-hidden="true">·</span>
            <span>{harpoonStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{harpoonStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span className={harpoonDetached ? 'text-[#0EA5A4] font-medium' : ''}>
              {harpoonDetached ? 'Harpoon Detached' : 'Harpoon Loaded'}
            </span>
          </div>
        ) : isRod ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>{rodStats.styleTag}</span>
            <span aria-hidden="true">·</span>
            <span>{rodStats.partCount} parts</span>
            <span aria-hidden="true">·</span>
            <span>{rodStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>4 Guide Rings</span>
          </div>
        ) : isOctopus ? (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Scale 1 Stud</span>
            <span aria-hidden="true">·</span>
            <span>~56 Studs</span>
            <span aria-hidden="true">·</span>
            <span>{octoStats.blockCount} blocks</span>
            <span aria-hidden="true">·</span>
            <span>{octoStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>Solid PBR</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-[#52677D] font-mono tabular-nums">
            <span>Titan Series</span>
            <span aria-hidden="true">·</span>
            <span>{swordStats.blockCount} blocks</span>
            <span aria-hidden="true">·</span>
            <span>{swordStats.triangleCount} tris</span>
            <span aria-hidden="true">·</span>
            <span>{swordStats.atlasResolution}</span>
          </div>
        )}
      </div>

      {/* Inspection Drawer */}
      <InspectionDrawer
        asset={asset}
        activeTab={activeOverlay}
        atlasPreviewUrl={atlasPreviewUrl}
        onChangeTab={setActiveOverlay}
        onDownloadAtlas={handleExportTexturePNG}
        onFocusSerpentFishPart={handleFocusSerpentFishPartFromDrawer}
        onFocusMercusuarPart={handleFocusMercusuarPartFromDrawer}
        onFocusKelpPart={handleFocusKelpPartFromDrawer}
        onFocusSeaRocksPart={handleFocusSeaRocksPartFromDrawer}
        onFocusCoralsPart={handleFocusCoralsPartFromDrawer}
        onFocusLeviathanPart={handleFocusLeviathanPartFromDrawer}
        onFocusMantaRayPart={handleFocusMantaRayPartFromDrawer}
        onFocusMediumSailboatPart={handleFocusMediumSailboatPartFromDrawer}
        onFocusFishingBoatPart={handleFocusFishingBoatPartFromDrawer}
        onFocusSailboatPart={handleFocusSailboatPartFromDrawer}
        onFocusBoatPart={handleFocusBoatPartFromDrawer}
        onFocusHarpoonPart={handleFocusHarpoonPartFromDrawer}
        onFocusRodPart={handleFocusRodPartFromDrawer}
        onFocusOctopusPart={handleFocusOctopusPartFromDrawer}
        onFocusSwordfishPart={handleFocusSwordfishPartFromDrawer}
      />

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        asset={asset}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        animOptions={
          isSerpentFish
            ? SERPENT_FISH_ANIM_OPTIONS
            : isMercusuar
              ? MERCUSUAR_ANIM_OPTIONS
              : isKelp
                ? KELP_ANIM_OPTIONS
                : isSeaRocks
                  ? SEAROCKS_ANIM_OPTIONS
                  : isCorals
                    ? CORALS_ANIM_OPTIONS
                    : isLeviathan
                      ? LEVIATHAN_ANIM_OPTIONS
                      : isMantaRay
                        ? MANTA_RAY_ANIM_OPTIONS
                        : isMediumSailboat
                          ? MEDIUM_SAILBOAT_ANIM_OPTIONS
                          : isFishingBoat
                            ? FISHING_BOAT_ANIM_OPTIONS
                            : isSailboat
                              ? SAILBOAT_ANIM_OPTIONS
                              : isBoat
                                ? BOAT_ANIM_OPTIONS
                                : isHarpoon
                                  ? HARPOON_ANIM_OPTIONS
                                  : isRod
                                    ? ROD_ANIM_OPTIONS
                                    : isOctopus
                                      ? OCTOPUS_ANIM_OPTIONS
                                      : SWORDFISH_ANIM_OPTIONS
        }
        animationMode={
          isSerpentFish
            ? serpentFishAnim
            : isMercusuar
              ? mercusuarAnim
              : isKelp
                ? kelpAnim
                : isSeaRocks
                  ? seaRocksAnim
                  : isCorals
                    ? coralsAnim
                    : isLeviathan
                      ? leviathanAnim
                      : isMantaRay
                        ? mantaAnim
                        : isMediumSailboat
                          ? mediumSailboatAnim
                          : isFishingBoat
                            ? fishingBoatAnim
                            : isSailboat
                              ? sailboatAnim
                              : isBoat
                                ? boatAnim
                                : isHarpoon
                                  ? harpoonAnim
                                  : isRod
                                    ? rodAnim
                                    : isOctopus
                                      ? octoAnim
                                      : swordAnim
        }
        onChangeAnimationMode={handleChangeAnimMode}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        animSpeed={animSpeed}
        onChangeAnimSpeed={setAnimSpeed}
        explodeAmount={explodeAmount}
        onChangeExplodeAmount={setExplodeAmount}
        showWaterline={showWaterline}
        onToggleWaterline={() => setShowWaterline((w) => !w)}
        cabinCutaway={isMercusuar ? mercusuarCutaway : cabinCutaway}
        onToggleCabinCutaway={() => {
          if (isMercusuar) setMercusuarCutaway((c) => !c);
          else setCabinCutaway((c) => !c);
        }}
        harpoonDetached={harpoonDetached}
        onToggleDetachHarpoon={handleToggleDetachHarpoon}
        partOptions={partOptions}
        focusedPart={
          isSerpentFish
            ? serpentFishPart
            : isMercusuar
              ? mercusuarPart
              : isKelp
                ? kelpPart
                : isSeaRocks
                  ? seaRocksPart
                  : isCorals
                    ? coralsPart
                    : isLeviathan
                      ? leviathanPart
                      : isMantaRay
                        ? mantaPart
                        : isMediumSailboat
                          ? mediumSailboatPart
                          : isFishingBoat
                            ? fishingBoatPart
                            : isSailboat
                              ? sailboatPart
                              : isBoat
                                ? boatPart
                                : isHarpoon
                                  ? harpoonPart
                                  : isRod
                                    ? rodPart
                                    : isOctopus
                                      ? octoPart
                                      : swordPart
        }
        onChangeFocusedPart={handleChangeFocusedPart}
        cameraOptions={
          isSerpentFish
            ? SERPENT_FISH_CAMERA_OPTIONS
            : isMercusuar
              ? MERCUSUAR_CAMERA_OPTIONS
              : isKelp
                ? KELP_CAMERA_OPTIONS
                : isSeaRocks
                  ? SEAROCKS_CAMERA_OPTIONS
                  : isCorals
                    ? CORALS_CAMERA_OPTIONS
                    : isLeviathan
                      ? LEVIATHAN_CAMERA_OPTIONS
                      : isMantaRay
                        ? MANTA_RAY_CAMERA_OPTIONS
                        : isMediumSailboat
                          ? MEDIUM_SAILBOAT_CAMERA_OPTIONS
                          : isFishingBoat
                            ? FISHING_BOAT_CAMERA_OPTIONS
                            : isSailboat
                              ? SAILBOAT_CAMERA_OPTIONS
                              : isBoat
                                ? BOAT_CAMERA_OPTIONS
                                : isHarpoon
                                  ? HARPOON_CAMERA_OPTIONS
                                  : isRod
                                    ? ROD_CAMERA_OPTIONS
                                    : isOctopus
                                      ? OCTOPUS_CAMERA_OPTIONS
                                      : SWORDFISH_CAMERA_OPTIONS
        }
        activeCamera={
          isSerpentFish
            ? serpentFishCamera.preset
            : isMercusuar
              ? mercusuarCamera.preset
              : isKelp
                ? kelpCamera.preset
                : isSeaRocks
                  ? seaRocksCamera.preset
                  : isCorals
                    ? coralsCamera.preset
                    : isLeviathan
                      ? leviathanCamera.preset
                      : isMantaRay
                        ? mantaCamera.preset
                        : isMediumSailboat
                          ? mediumSailboatCamera.preset
                          : isFishingBoat
                            ? fishingBoatCamera.preset
                            : isSailboat
                              ? sailboatCamera.preset
                              : isBoat
                                ? boatCamera.preset
                                : isHarpoon
                                  ? harpoonCamera.preset
                                  : isRod
                                    ? rodCamera.preset
                                    : isOctopus
                                      ? octoCamera.preset
                                      : swordCamera.preset
        }
        onSelectCamera={handleSelectCamera}
      />

      {/* Bottom-Right Stored 3D Model Catalog */}
      <ModelCatalog
        activeAsset={asset}
        open={catalogOpen}
        onToggleOpen={() => {
          setCatalogOpen((prev) => {
            const next = !prev;
            if (next) setActiveOverlay('none');
            return next;
          });
        }}
        onClose={() => setCatalogOpen(false)}
        onSelectAsset={handleChangeAsset}
      />

      {/* Subtle Export Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[68px] left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#162436] text-white text-xs font-medium shadow-md"
        >
          <Check className="w-3.5 h-3.5 text-[#5EEAD4]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
