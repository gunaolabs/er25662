export type HarpoonPartId = 'stock' | 'barrel' | 'bands' | 'reel' | 'harpoon';

export type FocusedHarpoonPart = 'all' | HarpoonPartId;

export type HarpoonAnimMode = 'idle' | 'fire' | 'reel' | 'static';

export type HarpoonCameraPreset = 'hero' | 'front' | 'side' | 'back';

export type HarpoonExportTarget = 'full' | 'gun' | 'harpoon';

export interface HarpoonPartSpec {
  id: HarpoonPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface HarpoonMeshStats {
  partCount: number;
  triangleCount: number;
  harpoonTriangles: number;
}

export const HARPOON_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_3e40a652.png';

/** Exact 5-color palette from the Roblox 3D Model Reference Sheet */
export const HARPOON_PALETTE = {
  woodDark: '#694022',
  woodMain: '#8A5934',
  woodLight: '#A26D44',
  steelDark: '#4D555E',
  steelMid: '#76808A',
  steelLight: '#AEB8C2',
  brassDark: '#947438',
  brassMain: '#BF9B54',
  brassBright: '#D8B770',
  ropeTan: '#CBB994',
  ropeLight: '#E1D4B8',
  rubberCharcoal: '#33383E',
} as const;

export const HARPOON_PALETTE_SWATCHES = [
  { name: 'Carved Oak', hex: HARPOON_PALETTE.woodMain, role: 'Rifle stock, forend beam & grip core' },
  { name: 'Gunmetal Steel', hex: HARPOON_PALETTE.steelMid, role: 'Slotted barrel, receiver, reel & harpoon' },
  { name: 'Aged Brass', hex: HARPOON_PALETTE.brassMain, role: 'Band catch hooks, studs & tether eyelet' },
  { name: 'Hemp Cord & Wrap', hex: HARPOON_PALETTE.ropeTan, role: 'Pistol grip wrap, spool & tether rope' },
  { name: 'Charcoal Rubber', hex: HARPOON_PALETTE.rubberCharcoal, role: 'Twin power bands, bore & crank knob' },
] as const;

export const HARPOON_PARTS: HarpoonPartSpec[] = [
  {
    id: 'stock',
    index: 1,
    label: 'Wooden Stock & Grip',
    shortLabel: '1. Stock',
    dims: 'Carved Oak + Buttplate',
    description: 'Beveled rifle buttstock with steel buttplate, sling swivel, wrapped pistol grip, and forend chassis.',
  },
  {
    id: 'barrel',
    index: 2,
    label: 'Barrel, Receiver & Clamps',
    shortLabel: '2. Barrel',
    dims: 'Hollow Bore + 2 Clamps',
    description: 'Riveted steel receiver, trigger guard, curved trigger, hollow octagonal barrel, and dual clamp yokes.',
  },
  {
    id: 'bands',
    index: 3,
    label: 'Power Bands & Brass Hooks',
    shortLabel: '3. Bands',
    dims: 'Twin Elastic + Brass',
    description: 'Symmetric dark rubber propulsion bands anchored between front muzzle lugs and rear brass catches.',
  },
  {
    id: 'reel',
    index: 4,
    label: 'Tether Reel & Rope',
    shortLabel: '4. Reel',
    dims: 'Drum + Crank + Knot',
    description: 'Under-barrel steel tether reel with wound hemp spool, spinning crank, brass eyelet, and dynamic cord.',
  },
  {
    id: 'harpoon',
    index: 5,
    label: 'Detachable Harpoon Spear',
    shortLabel: '5. Harpoon',
    dims: 'Detachable Projectile',
    description: 'Forged barbed steel spearhead on a notched steel shaft with brass tether loop—fully detachable & exportable.',
  },
];
