export type SeaRockPackPartId = 'boulder' | 'spire' | 'arch' | 'basalt' | 'ledge' | 'kelprock';

export type FocusedSeaRockPackPart = 'all' | SeaRockPackPartId;

export type SeaRockPackAnimMode = 'current' | 'turntable' | 'surge' | 'static';

export type SeaRockPackCameraPreset = 'hero' | 'front' | 'side' | 'top' | 'closeup';

export type SeaRockPackExportTarget = 'full' | 'core6' | 'bonus6';

export interface SeaRockPackPartSpec {
  id: SeaRockPackPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface SeaRockPackMeshStats {
  modelCount: number;
  partCount: number;
  triangleCount: number;
  scaleLabel: string;
}

export const SEAROCKS_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_cf15d406.png';

/** Official Master Model Sheet 6-color palette for the Blocky Sea Rocks Model Pack */
export const SEAROCKS_PALETTE = {
  slateGray: '#7D8891',
  slateGrayDark: '#5B656E',
  slateGrayLight: '#9AA5AE',
  basaltCharcoal: '#3A434B',
  basaltMid: '#4C5660',
  basaltLight: '#636F7A',
  limestoneBeige: '#C9BEAA',
  limestoneDark: '#A59984',
  limestoneLight: '#DFD6C4',
  mossGreen: '#4A6644',
  mossBright: '#618257',
  mossDark: '#354C31',
  barnacleOffWhite: '#EAE3D2',
  barnacleShade: '#CFC6B2',
  barnacleCavity: '#3A3A36',
  kelpOlive: '#6A7E45',
  kelpDark: '#4D5E30',
  kelpTip: '#849B58',
} as const;

export const SEAROCKS_PALETTE_SWATCHES = [
  {
    name: 'Weathered Slate Gray',
    hex: SEAROCKS_PALETTE.slateGray,
    role: 'Mossy boulders, barnacle spires, arch keystones & kelp crags',
  },
  {
    name: 'Deep Ocean Charcoal',
    hex: SEAROCKS_PALETTE.basaltCharcoal,
    role: 'Hexagonal volcanic basalt columns, dark undercuts & vent stacks',
  },
  {
    name: 'Sandy Limestone Beige',
    hex: SEAROCKS_PALETTE.limestoneBeige,
    role: 'Underwater rock arch blocks & overhanging layered reef shelves',
  },
  {
    name: 'Dark Sea Moss Green',
    hex: SEAROCKS_PALETTE.mossGreen,
    role: 'Stepped blocky moss plates draping over boulders, spires & ledges',
  },
  {
    name: 'Pale Barnacle Off-White',
    hex: SEAROCKS_PALETTE.barnacleOffWhite,
    role: '3D barnacle cubes with recessed apertures crusted on flanks',
  },
  {
    name: 'Kelp Olive Green',
    hex: SEAROCKS_PALETTE.kelpOlive,
    role: 'Articulated hanging arch vines & upright swaying reef kelp fronds',
  },
] as const;

export const SEAROCK_PACK_PARTS: SeaRockPackPartSpec[] = [
  {
    id: 'boulder',
    index: 1,
    label: 'Mossy Sea Boulders (01 & 07)',
    shortLabel: 'Boulders',
    studDims: '2 Variants · Slate & Moss',
    description: '01 Master Sheet terraced mossy sea boulder + 07 Twin-peak cleft boulder crag.',
  },
  {
    id: 'spire',
    index: 2,
    label: 'Barnacle Spires (02 & 08)',
    shortLabel: 'Spires',
    studDims: '2 Variants · Tall Stacks',
    description: '02 Barnacle-crusted sea spire + 08 Twin basalt-and-slate barnacle stack.',
  },
  {
    id: 'arch',
    index: 3,
    label: 'Underwater Arches (03 & 09)',
    shortLabel: 'Arches',
    studDims: '2 Variants · Span & Ruin',
    description: '03 Intact limestone & slate rock arch with hanging kelp + 09 Collapsed sea arch.',
  },
  {
    id: 'basalt',
    index: 4,
    label: 'Basalt Columns (04 & 10)',
    shortLabel: 'Basalt',
    studDims: '2 Variants · Hex Pillars',
    description: '04 Honeycomb volcanic basalt columns + 10 Stepped basalt amphitheater terrace.',
  },
  {
    id: 'ledge',
    index: 5,
    label: 'Layered Reef Ledges (05 & 11)',
    shortLabel: 'Ledges',
    studDims: '2 Variants · Strata Shelves',
    description: '05 Alternating limestone/slate reef ledge + 11 Double-tier overhanging cove shelf.',
  },
  {
    id: 'kelprock',
    index: 6,
    label: 'Kelp & Pebble Rocks (06 & 12)',
    shortLabel: 'Kelp Rocks',
    studDims: '2 Variants · Swaying Kelp',
    description: '06 Kelp & pebble cluster rock + 12 Barnacle & kelp reef cairn grove.',
  },
];
