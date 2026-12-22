export type MantaRayPartId = 'body' | 'head' | 'wings' | 'gills' | 'tail';

export type FocusedMantaRayPart = 'all' | MantaRayPartId;

export type MantaRayAnimMode = 'glide' | 'bank' | 'feed' | 'static';

export type MantaRayCameraPreset = 'hero' | 'side' | 'front' | 'back' | 'top' | 'bottom';

export type MantaRayExportTarget = 'full' | 'head' | 'wings';

export interface MantaRayPartSpec {
  id: MantaRayPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface MantaRayMeshStats {
  partCount: number;
  triangleCount: number;
  wingspanLabel: string;
  scaleLabel: string;
}

export const MANTA_RAY_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_c04f7ffe.png';

/** Official Master Model Sheet palette for the Giant Manta Ray */
export const MANTA_RAY_PALETTE = {
  abyssNavy: '#1E354D',
  slateBlue: '#3A4F66',
  camoSteel: '#68829E',
  paleSteel: '#9BB0C4',
  ventralWhite: '#E6EDF4',
  ventralShade: '#C7D3DF',
  gillCharcoal: '#24303D',
  mouthCavity: '#16202B',
  eyeAmber: '#E8A932',
  eyeHighlight: '#FFF2C6',
} as const;

export const MANTA_RAY_PALETTE_SWATCHES = [
  { name: 'Abyssal Navy', hex: MANTA_RAY_PALETTE.abyssNavy, role: 'Deep dorsal camo patches, spine & tail keel' },
  { name: 'Marine Slate', hex: MANTA_RAY_PALETTE.slateBlue, role: 'Primary dorsal armor plates & wing body' },
  { name: 'Steel Camo', hex: MANTA_RAY_PALETTE.camoSteel, role: 'Shoulder pixel-camo chevrons & wing bevels' },
  { name: 'Ventral Ice', hex: MANTA_RAY_PALETTE.ventralWhite, role: 'Belly plating, under-wings & inner lobes' },
  { name: 'Gill Charcoal', hex: MANTA_RAY_PALETTE.gillCharcoal, role: '5-pair ventral gill slits & belly spot markings' },
  { name: 'Amber Eye', hex: MANTA_RAY_PALETTE.eyeAmber, role: 'Recessed 3D lateral eyes with catchlight' },
] as const;

export const MANTA_RAY_PARTS: MantaRayPartSpec[] = [
  {
    id: 'body',
    index: 1,
    label: 'Diamond Torso & Dorsal Fin',
    shortLabel: '1. Torso',
    studDims: '20 × 7 × 28 studs',
    description: 'Faceted bi-color diamond fuselage with dorsal pixel-camo mosaic, swept dorsal fin, and paired pelvic fins.',
  },
  {
    id: 'head',
    index: 2,
    label: 'Head & Cephalic Lobes',
    shortLabel: '2. Head',
    studDims: 'Wide Mouth · 2 Lobes',
    description: 'Deeply recessed terminal filter-feeding mouth with jaw plates, twin articulated 2-segment cephalic horns, and 3D golden eyes.',
  },
  {
    id: 'wings',
    index: 3,
    label: 'Articulated Pectoral Wings',
    shortLabel: '3. Wings',
    studDims: '~64 Stud Wingspan',
    description: 'Four-segment swept dihedral wings per side (inner, mid, outer & tip fin modules) animating with traveling oceanic waves.',
  },
  {
    id: 'gills',
    index: 4,
    label: 'Ventral Gill Slits & Spots',
    shortLabel: '4. Gills',
    studDims: '5 Gill Pairs · Belly',
    description: 'Five pairs of recessed 3D horizontal ventral gill chambers and blocky under-wing dark charcoal spot markings.',
  },
  {
    id: 'tail',
    index: 5,
    label: 'Segmented Whip Tail',
    shortLabel: '5. Tail',
    studDims: '9 Tapered Segments',
    description: 'Long articulated low-poly whip tail extending aft from the pelvic base with two-tone dorsal/ventral plating.',
  },
];
