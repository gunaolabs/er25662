export type SailboatPartId = 'hull' | 'sails' | 'rigging' | 'interior' | 'cargo';

export type FocusedSailboatPart = 'all' | SailboatPartId;

export type SailboatAnimMode = 'sail' | 'tack' | 'drift' | 'static';

export type SailboatCameraPreset = 'hero' | 'side' | 'top' | 'cockpit' | 'stern';

export type SailboatExportTarget = 'full' | 'rig';

export interface SailboatPartSpec {
  id: SailboatPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface SailboatMeshStats {
  partCount: number;
  triangleCount: number;
  seatingCapacity: string;
  speedRating: string;
}

export const SAILBOAT_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_eb4163f9.png';

/** Faithful palette sampled from the Sail Small Boat Vehicle Specification Sheet */
export const SAILBOAT_PALETTE = {
  hullOak: '#9E734A',
  hullOakDark: '#7A5433',
  deckCedar: '#B78C61',
  gunwaleTrim: '#8A613D',
  sparOak: '#91633B',
  sailCanvas: '#F3EFE4',
  sailShadow: '#DFD8C6',
  ironDark: '#576069',
  seatCharcoal: '#3E454C',
  brassGold: '#C7A355',
  lanternGlow: '#FFE38E',
  ropeTan: '#CBB893',
  buoyRed: '#D4543E',
  buoyWhite: '#EDEAE2',
  cratePine: '#BC9363',
} as const;

export const SAILBOAT_PALETTE_SWATCHES = [
  { name: 'Hull Oak Planks', hex: SAILBOAT_PALETTE.hullOak, role: 'Clinker hull strakes, keel, rudder & mast' },
  { name: 'Sail Canvas White', hex: SAILBOAT_PALETTE.sailCanvas, role: 'Curved triangular mainsail & jib sail' },
  { name: 'Deck Cedar', hex: SAILBOAT_PALETTE.deckCedar, role: 'Cockpit floor, benches, trunk & SUPPLIES crate' },
  { name: 'Forged Marine Iron', hex: SAILBOAT_PALETTE.ironDark, role: 'Anchor, rudder pintles, cleats & blocks' },
  { name: 'Lantern & Winch Brass', hex: SAILBOAT_PALETTE.brassGold, role: 'Bow lantern, compass bezel & rope winch' },
  { name: 'Safety Buoy Red', hex: SAILBOAT_PALETTE.buoyRed, role: 'Port lifebuoy ring & compass north needle' },
] as const;

export const SAILBOAT_PARTS: SailboatPartSpec[] = [
  {
    id: 'hull',
    index: 1,
    label: 'Wooden Hull, Keel & Rudder',
    shortLabel: '1. Hull & Keel',
    dims: 'Clinker + Keel + Rudder',
    description: 'Clinker-planked oak hull with internal ribs, centerboard trunk, submerged keel fin, and pivoting stern rudder.',
  },
  {
    id: 'sails',
    index: 2,
    label: 'Tall Mast, Boom & Sails',
    shortLabel: '2. Mast & Sails',
    dims: 'Mainsail + Jib + Boom',
    description: 'Tall tapered wooden mast on bolted deck base, pivoting wooden boom, billowing white mainsail, and forward jib.',
  },
  {
    id: 'rigging',
    index: 3,
    label: 'Shrouds, Blocks, Anchor & Buoy',
    shortLabel: '3. Rigging',
    dims: 'Shrouds + Tackle + Lantern',
    description: 'Standing shrouds, forestay, dynamic mainsheet pulley block, bow lantern, iron anchor, side rope, and lifebuoy.',
  },
  {
    id: 'interior',
    index: 4,
    label: 'Compass, Winch & VehicleSeat',
    shortLabel: '4. Cockpit',
    dims: '4 Seats + Compass + Winch',
    description: 'Cockpit benches, center compass & gauge binnacle, geared rope winch, and contoured Roblox VehicleSeat.',
  },
  {
    id: 'cargo',
    index: 5,
    label: 'Supplies Equipment Crate',
    shortLabel: '5. Crate',
    dims: 'Framed Stenciled Crate',
    description: 'Framed wooden SUPPLIES cargo crate stowed beside the VehicleSeat on the aft cockpit deck.',
  },
];
