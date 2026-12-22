export type CoralPackPartId = 'staghorn' | 'tube' | 'table' | 'brain' | 'seafan' | 'skeleton';

export type FocusedCoralPackPart = 'all' | CoralPackPartId;

export type CoralPackAnimMode = 'sway' | 'turntable' | 'wave' | 'static';

export type CoralPackCameraPreset = 'hero' | 'front' | 'side' | 'top' | 'closeup';

export type CoralPackExportTarget = 'full' | 'core6' | 'bonus6';

export interface CoralPackPartSpec {
  id: CoralPackPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface CoralPackMeshStats {
  modelCount: number;
  partCount: number;
  triangleCount: number;
  scaleLabel: string;
}

export const CORALS_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_6706a4d0.png';

/** Official Master Model Sheet 7-color palette for the Blocky Corals Model Pack */
export const CORALS_PALETTE = {
  coralPink: '#F1828D',
  coralPinkDark: '#D26070',
  coralPinkLight: '#FFA6AF',
  sunsetOrange: '#EE9055',
  sunsetOrangeDark: '#C96D36',
  turquoiseTeal: '#49A9AE',
  turquoiseTealDark: '#307E84',
  turquoiseTealLight: '#72C9CE',
  deepPurple: '#7A5B9A',
  deepPurpleDark: '#573D73',
  deepPurpleLight: '#9A7BBD',
  warmYellow: '#F3C85E',
  warmYellowDark: '#D5A33A',
  bleachedBone: '#E6E2D1',
  bleachedBoneDark: '#C1BAA4',
  seaMossGreen: '#5F7A4D',
  seaMossDark: '#455C36',
  tubeCavity: '#2D253A',
} as const;

export const CORALS_PALETTE_SWATCHES = [
  { name: 'Coral Pink', hex: CORALS_PALETTE.coralPink, role: 'Staghorn trees, sea fan tips & brain coral valleys' },
  { name: 'Sunset Orange', hex: CORALS_PALETTE.sunsetOrange, role: 'Table coral bases, sunset staghorn & golden fan' },
  { name: 'Turquoise Teal', hex: CORALS_PALETTE.turquoiseTeal, role: 'Sea fan lattice, hollow tubes & teal shelf variation' },
  { name: 'Deep Purple', hex: CORALS_PALETTE.deepPurple, role: 'Tall hollow tube chimneys & abyssal brain coral' },
  { name: 'Warm Yellow', hex: CORALS_PALETTE.warmYellow, role: 'Table coral rims, raised brain ridges & polyp tips' },
  { name: 'Bleached Bone', hex: CORALS_PALETTE.bleachedBone, role: 'Weathered ivory coral skeleton & fossil reef stubs' },
  { name: 'Sea Moss Green', hex: CORALS_PALETTE.seaMossGreen, role: 'Mossy encrustations on ivory skeleton & reef bases' },
] as const;

export const CORAL_PACK_PARTS: CoralPackPartSpec[] = [
  {
    id: 'staghorn',
    index: 1,
    label: 'Staghorn Corals (01 + Var 07)',
    shortLabel: '1. Staghorn',
    studDims: 'Core Pink · Sunset Var',
    description: 'Symmetrical radial branching blocky staghorn coral in coral pink plus an asymmetrical windswept sunset-orange reef variation.',
  },
  {
    id: 'tube',
    index: 2,
    label: 'Hollow Tube Corals (02 + Var 08)',
    shortLabel: '2. Tubes',
    studDims: 'True Hollow Pipes · 2 Sets',
    description: 'True 4-walled hollow square organ-pipe tube clusters in purple/teal and a taller twin-spire pink/purple reef chimney variation.',
  },
  {
    id: 'table',
    index: 3,
    label: 'Layered Table Corals (03 + Var 09)',
    shortLabel: '3. Tables',
    studDims: 'Terraced Shelves · 2 Sets',
    description: 'Overhanging voxel-stepped orange & yellow table coral terraces plus a wide twin-pedestal turquoise & purple reef shelf variation.',
  },
  {
    id: 'brain',
    index: 4,
    label: 'Brain Coral Mounds (04 + Var 10)',
    shortLabel: '4. Brain',
    studDims: '3D Maze Ridges · 2 Sets',
    description: 'Hemispherical yellow-and-pink labyrinth brain coral dome plus a conjoined twin-lobed abyssal purple & teal boulder variation.',
  },
  {
    id: 'seafan',
    index: 5,
    label: 'Sea Fan Corals (05 + Var 11)',
    shortLabel: '5. Sea Fans',
    studDims: 'Planar Lattice · 2 Sets',
    description: 'Delicate blocky turquoise dendritic sea fan with coral-pink polyp buds plus a cupped dual-plane golden sunset sea fan variation.',
  },
  {
    id: 'skeleton',
    index: 6,
    label: 'Ivory Skeleton & Reef Cluster (06 + Var 12)',
    shortLabel: '6. Ivory + Reef',
    studDims: 'Bleached Bone · Bubble Reef',
    description: 'Weathered bleached-ivory staghorn skeleton encrusted with sea moss plus a mixed reef bubble-polyp & moss boulder cluster.',
  },
];
