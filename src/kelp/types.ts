export type KelpPackPartId = 'giantkelp' | 'bush' | 'seagrass' | 'glowkelp' | 'reddulse';

export type FocusedKelpPackPart = 'all' | KelpPackPartId;

export type KelpPackAnimMode = 'current' | 'turntable' | 'surge' | 'static';

export type KelpPackCameraPreset = 'hero' | 'front' | 'side' | 'top' | 'closeup';

export type KelpPackExportTarget = 'full' | 'core5' | 'bonus5';

export interface KelpPackPartSpec {
  id: KelpPackPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface KelpPackMeshStats {
  modelCount: number;
  partCount: number;
  triangleCount: number;
  scaleLabel: string;
}

export const KELP_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_072cc759.png';

/** Master Model Sheet Sea Kelp & Seaweed flora palette (no holdfast rock/root colors) */
export const KELP_PALETTE = {
  deepKelpGreen: '#4A6D3A',
  deepKelpDark: '#345028',
  seaweedOlive: '#778C43',
  seaweedOliveDark: '#5B6E30',
  limeGreen: '#A2BF58',
  limeBright: '#BDDA71',
  amberGold: '#E6AE3C',
  amberDark: '#BF8824',
  bulbGlowCore: '#FFF2AC',
  bulbGlowRim: '#F2C95C',
  crimsonRed: '#A63C3F',
  crimsonDark: '#7C282B',
  crimsonBright: '#C95458',
} as const;

export const KELP_PALETTE_SWATCHES = [
  {
    name: 'Deep Kelp Green',
    hex: KELP_PALETTE.deepKelpGreen,
    role: 'Tall giant kelp central stalks, deep ribbon blades & stem bases',
  },
  {
    name: 'Seaweed Olive',
    hex: KELP_PALETTE.seaweedOlive,
    role: 'Seaweed bush clusters, giant kelp frond plates & seagrass blades',
  },
  {
    name: 'Lime Green',
    hex: KELP_PALETTE.limeGreen,
    role: 'Glowing kelp foliage, bright frond tips & lush fern highlights',
  },
  {
    name: 'Amber-Gold',
    hex: KELP_PALETTE.amberGold,
    role: 'Giant kelp gas bladder cubes & glowing bioluminescent bulb frames',
  },
  {
    name: 'Crimson-Red',
    hex: KELP_PALETTE.crimsonRed,
    role: 'Branching red dulse seaweed blades & crimson fan thicket lobes',
  },
] as const;

export const KELP_PACK_PARTS: KelpPackPartSpec[] = [
  {
    id: 'giantkelp',
    index: 1,
    label: 'Giant Kelp Stalks (01 & 06)',
    shortLabel: 'Giant Kelp',
    studDims: '2 Variants · Gas Bladders',
    description: '01 Tall giant kelp stalk with radial frond plates + 06 Twin-stalk kelp grove.',
  },
  {
    id: 'bush',
    index: 2,
    label: 'Seaweed Bushes (02 & 07)',
    shortLabel: 'Seaweed Bush',
    studDims: '2 Variants · Serrated Fronds',
    description: '02 Radial seaweed bush cluster + 07 Low-sprawling lush lime reef fern thicket.',
  },
  {
    id: 'seagrass',
    index: 3,
    label: 'Ribbon Seagrass (03 & 08)',
    shortLabel: 'Seagrass',
    studDims: '2 Variants · S-Curve Blades',
    description: '03 Swaying ribbon seagrass cluster + 08 Tall wind-swept 11-blade seagrass tuft.',
  },
  {
    id: 'glowkelp',
    index: 4,
    label: 'Glowing Bulb Kelp (04 & 09)',
    shortLabel: 'Glow Kelp',
    studDims: '2 Variants · Emissive Bulbs',
    description: '04 Bioluminescent glowing bulb kelp + 09 Twin-stem abyssal lantern kelp.',
  },
  {
    id: 'reddulse',
    index: 5,
    label: 'Red Dulse Seaweed (05 & 10)',
    shortLabel: 'Red Dulse',
    studDims: '2 Variants · Crimson Forks',
    description: '05 Crimson-red dulse seaweed + 10 Broad multi-frond crimson fan thicket.',
  },
];
