export type RodPartId = 'handle' | 'shaft' | 'reel' | 'guides' | 'line';

export type FocusedRodPart = 'all' | RodPartId;

export type RodAnimMode = 'idle' | 'reel' | 'bite' | 'static';

export type RodCameraPreset = 'hero' | 'front' | 'side' | 'back';

export interface RodPartSpec {
  id: RodPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface RodMeshStats {
  partCount: number;
  triangleCount: number;
  styleTag: string;
}

export const ROD_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_669fa855.png';

/** Exact 6-color palette from the Roblox 3D Model Reference Sheet */
export const ROD_PALETTE = {
  woodDark: '#6A4224',
  woodMain: '#8C5B35',
  woodLight: '#A57147',
  gripTan: '#C9B690',
  gripShadow: '#A8946D',
  steelDark: '#656E77',
  steelMid: '#8F9AA4',
  steelLight: '#BCC5CE',
  lineCream: '#E5DBC2',
  lineBright: '#F2ECE0',
} as const;

export const ROD_PALETTE_SWATCHES = [
  { name: 'Oak Shaft', hex: ROD_PALETTE.woodMain, role: 'Curved low-poly wooden rod & pommel' },
  { name: 'Wrapped Grip', hex: ROD_PALETTE.gripTan, role: 'Overlapping rope handle wraps' },
  { name: 'Dark Steel', hex: ROD_PALETTE.steelDark, role: 'Crank knob & recessed reel hardware' },
  { name: 'Brushed Steel', hex: ROD_PALETTE.steelMid, role: 'Reel drum plates & ferrule collars' },
  { name: 'Bright Silver', hex: ROD_PALETTE.steelLight, role: 'Crank arm & guide ring eyelets' },
  { name: 'Spool Line', hex: ROD_PALETTE.lineBright, role: 'Wound reel twine & threaded fishing line' },
] as const;

export const ROD_PARTS: RodPartSpec[] = [
  {
    id: 'handle',
    index: 1,
    label: 'Wrapped Grip & Butt Cap',
    shortLabel: '1. Handle',
    dims: 'Octagonal Grip + Pommel',
    description: 'Beveled wooden butt cap, layered cloth-wrap grip bands, and dual metal reel-seat ferrules.',
  },
  {
    id: 'shaft',
    index: 2,
    label: 'Curved Wooden Shaft',
    shortLabel: '2. Shaft',
    dims: '4 Tapered Wood Segments',
    description: 'Low-poly faceted oak blank curving smoothly forward from the reel seat to the flexible tip.',
  },
  {
    id: 'reel',
    index: 3,
    label: 'Metallic Fishing Reel',
    shortLabel: '3. Reel',
    dims: 'Drum + Spool + Crank',
    description: 'Octagonal brushed-steel side plates, wound cream line spool, mounting bracket, and spinning crank.',
  },
  {
    id: 'guides',
    index: 4,
    label: 'Ferrule Collars & Guides',
    shortLabel: '4. Guides',
    dims: '4 Ring Assemblies',
    description: 'Metallic band collars with stand-off struts and low-poly eyelet rings aligned along the rod curve.',
  },
  {
    id: 'line',
    index: 5,
    label: 'Threaded Fishing Line',
    shortLabel: '5. Line',
    dims: 'Dynamic Spool-to-Tip Line',
    description: 'Taut fishing line running from the reel spool cleanly through all four guide rings to the tip.',
  },
];
