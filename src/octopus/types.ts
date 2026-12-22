export type OctopusPartId = 'mantle' | 'eyes' | 'mouth' | 'tentacles' | 'suckers';

export type FocusedOctopusPart = 'all' | OctopusPartId;

export type OctopusAnimMode = 'drift' | 'wave' | 'curl' | 'static';

export type OctopusCameraPreset = 'hero' | 'side' | 'front' | 'back' | 'top' | 'bottom';

export interface OctopusPartSpec {
  id: OctopusPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface OctopusMeshStats {
  blockCount: number;
  triangleCount: number;
  materialCount: number;
}

export const OCTOPUS_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_334cd950.png';

/** Solid-color Roblox blocky material palette (zero image textures) */
export const OCTOPUS_PALETTE = {
  crimsonDeep: '#AD342B',
  crimsonMid: '#C34234',
  coralMain: '#DE5E44',
  coralLight: '#EA785B',
  creamRim: '#EFE0C2',
  creamWarm: '#E6D2AE',
  tanRecess: '#BE7D5A',
  tanDeep: '#995E42',
  eyeGold: '#F0BC38',
  eyeGoldBright: '#F9D86A',
  inkDark: '#1E1516',
  beakChitin: '#34201E',
  glintWhite: '#FFFFFF',
} as const;

export const OCTOPUS_PALETTE_SWATCHES = [
  { name: 'Crimson Mantle', hex: OCTOPUS_PALETTE.crimsonDeep, role: 'Mantle recesses & brow hoods' },
  { name: 'Coral Body', hex: OCTOPUS_PALETTE.coralMain, role: 'Primary head & tentacle blocks' },
  { name: 'Warm Cream', hex: OCTOPUS_PALETTE.creamRim, role: 'Suction cup rims & oral collar' },
  { name: 'Ochre Tan', hex: OCTOPUS_PALETTE.tanRecess, role: 'Suction dimples & ventral pads' },
  { name: 'Amber Iris', hex: OCTOPUS_PALETTE.eyeGold, role: 'Built 3D blocky eyes' },
  { name: 'Chitin Beak', hex: OCTOPUS_PALETTE.beakChitin, role: 'Built 3D ventral mouth & pupils' },
] as const;

export const OCTOPUS_PARTS: OctopusPartSpec[] = [
  {
    id: 'mantle',
    index: 1,
    label: 'Bulbous Mantle',
    shortLabel: '1. Mantle',
    studDims: '14 × 14 × 19 studs',
    description: 'Backward-tilted stepped blocky mantle dome with raised crimson and coral surface plates.',
  },
  {
    id: 'eyes',
    index: 2,
    label: 'Eyes & Siphon Module',
    shortLabel: '2. Eyes',
    studDims: '2 Eyes · 1 Siphon',
    description: 'Built 3D protruding eye sockets with amber irises, horizontal octopus slit pupils, and side siphon.',
  },
  {
    id: 'mouth',
    index: 3,
    label: 'Ventral Mouth & Beak',
    shortLabel: '3. Mouth',
    studDims: '8-Way Oral Crown',
    description: 'Built 3D radial cream oral lip plates framing a recessed dark buccal cavity and dual-tip beak.',
  },
  {
    id: 'tentacles',
    index: 4,
    label: 'Eight Articulated Arms',
    shortLabel: '4. Arms',
    studDims: '8 × 10 segments',
    description: 'Radial blocky tentacles sweeping outward from the oral hub into alternating curled spiral tips.',
  },
  {
    id: 'suckers',
    index: 5,
    label: 'Suction Cup Rows',
    shortLabel: '5. Suckers',
    studDims: '2-Tone Stud Cups',
    description: 'Paired cream rim blocks with recessed tan dimples mounted along all eight ventral arms.',
  },
];
