export type LeviathanPartId = 'skull' | 'ribcage' | 'tail' | 'coral' | 'foliage';

export type FocusedLeviathanPart = 'all' | LeviathanPartId;

export type LeviathanAnimMode = 'current' | 'drift' | 'jaw' | 'static';

export type LeviathanCameraPreset = 'hero' | 'side' | 'front' | 'back' | 'top' | 'bottom';

export type LeviathanExportTarget = 'full' | 'skull' | 'ribcage';

export interface LeviathanPartSpec {
  id: LeviathanPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface LeviathanMeshStats {
  partCount: number;
  triangleCount: number;
  lengthLabel: string;
  scaleLabel: string;
}

export const LEVIATHAN_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_4c67b8de.png';

/** Official Master Model Sheet palette for the Giant Leviathan Skeleton */
export const LEVIATHAN_PALETTE = {
  ivoryBone: '#E9E2CE',
  agedBone: '#CFC6B0',
  stoneBone: '#A7A08F',
  cavityDark: '#2D2824',
  mossGreen: '#566F45',
  mossHighlight: '#6E8B57',
  kelpDark: '#3F5533',
  coralPink: '#DF7A8E',
  coralTeal: '#3EA7A5',
  coralOrange: '#E68553',
  coralViolet: '#8E6AA8',
} as const;

export const LEVIATHAN_PALETTE_SWATCHES = [
  { name: 'Weathered Ivory', hex: LEVIATHAN_PALETTE.ivoryBone, role: 'Primary skull cranium, curved ribs, fangs & dorsal spines' },
  { name: 'Aged Fossil Stone', hex: LEVIATHAN_PALETTE.stoneBone, role: 'Recessed bone joints, vertebral sockets & horn shading' },
  { name: 'Deep Sea Moss', hex: LEVIATHAN_PALETTE.mossGreen, role: 'Blocky reef moss pads & draped hanging kelp strands' },
  { name: 'Rose Reef Coral', hex: LEVIATHAN_PALETTE.coralPink, role: 'Branching staghorn pink coral on brow, spine & flanks' },
  { name: 'Turquoise Coral', hex: LEVIATHAN_PALETTE.coralTeal, role: 'Branching teal coral clusters across thoracic ribs' },
  { name: 'Tangerine Coral', hex: LEVIATHAN_PALETTE.coralOrange, role: 'Warm reef coral branches & violet brow crown accents' },
] as const;

export const LEVIATHAN_PARTS: LeviathanPartSpec[] = [
  {
    id: 'skull',
    index: 1,
    label: 'Skull, Jaw & Swept Horns',
    shortLabel: '1. Skull',
    studDims: '26 Fangs · Hinged Jaw',
    description: 'Faceted leviathan cranium with deep dark eye sockets, twin nostril cavities, twin curved brow horns, and articulated fanged mandible.',
  },
  {
    id: 'ribcage',
    index: 2,
    label: 'Thoracic Spine & Ribcage',
    shortLabel: '2. Ribcage',
    studDims: '10 Rib Pairs · 10 Vertebrae',
    description: 'Massive interlocking thoracic vertebrae with tall dorsal neural spines and ten pairs of sweeping curved faceted bone ribs.',
  },
  {
    id: 'tail',
    index: 3,
    label: 'Serpentine Caudal Tail Spine',
    shortLabel: '3. Tail',
    studDims: '18 Tapered Vertebrae',
    description: 'Long undulating skeletal tail curving gracefully aft with watertight interlocking vertebral joints, dorsal fins, and lateral ridges.',
  },
  {
    id: 'coral',
    index: 4,
    label: 'Encrusted Reef Corals',
    shortLabel: '4. Coral',
    studDims: '4 Reef Species · 11 Clusters',
    description: 'Multi-branched low-poly staghorn coral colonies in rose pink, turquoise, tangerine orange, and violet anchored across skull and ribs.',
  },
  {
    id: 'foliage',
    index: 5,
    label: 'Sea Moss & Hanging Kelp',
    shortLabel: '5. Moss & Kelp',
    studDims: 'Moss Pads · 7 Kelp Vines',
    description: 'Terraced blocky moss cushions perched on the ribcage with seven articulated hanging seaweed strands swaying in ocean currents.',
  },
];
