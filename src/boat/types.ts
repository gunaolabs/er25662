export type BoatPartId = 'hull' | 'interior' | 'motor' | 'rigging' | 'cargo';

export type FocusedBoatPart = 'all' | BoatPartId;

export type BoatAnimMode = 'cruise' | 'drift' | 'row' | 'static';

export type BoatCameraPreset = 'hero' | 'side' | 'top' | 'cockpit' | 'motor';

export type BoatExportTarget = 'full' | 'motor';

export interface BoatPartSpec {
  id: BoatPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface BoatMeshStats {
  partCount: number;
  triangleCount: number;
  seatingCapacity: string;
  speedRating: string;
}

export const BOAT_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_c991f6e5.png';

/** Faithful palette sampled directly from the Roblox Vehicle Specification Sheet */
export const BOAT_PALETTE = {
  hullOak: '#9E734A',
  hullOakDark: '#7C5735',
  deckPlank: '#B4885D',
  gunwaleTrim: '#8A613D',
  motorLight: '#B4BDC5',
  motorMid: '#7D8790',
  motorDark: '#474F57',
  seatCharcoal: '#3E454C',
  brassLantern: '#C7A355',
  lanternGlow: '#FFE38E',
  ropeTan: '#CBB893',
  buoyRed: '#D4543E',
  buoyWhite: '#EDEAE2',
  cratePine: '#BC9363',
  waterBlue: '#69B4D4',
} as const;

export const BOAT_PALETTE_SWATCHES = [
  { name: 'Hull Oak Planks', hex: BOAT_PALETTE.hullOak, role: 'Clinker hull strakes, ribs & benches' },
  { name: 'Deck Cedar', hex: BOAT_PALETTE.deckPlank, role: 'Planked cockpit floor, oars & SUPPLIES crate' },
  { name: 'Outboard Steel', hex: BOAT_PALETTE.motorMid, role: 'Motor cowling, lower unit, prop & anchor' },
  { name: 'VehicleSeat Vinyl', hex: BOAT_PALETTE.seatCharcoal, role: 'Contoured pilot seat, gauges & tiller grip' },
  { name: 'Lantern Brass', hex: BOAT_PALETTE.brassLantern, role: 'Bow oil lantern cage, hub & marine fittings' },
  { name: 'Safety Buoy Red', hex: BOAT_PALETTE.buoyRed, role: 'Port lifebuoy quarters & dash indicators' },
] as const;

export const BOAT_PARTS: BoatPartSpec[] = [
  {
    id: 'hull',
    index: 1,
    label: 'Reinforced Wood Hull',
    shortLabel: '1. Hull',
    dims: 'Clinker Strakes + Ribs',
    description: 'Curved multi-strake planked wooden hull with pointed bow stem, flat transom, gunwales, and internal ribs.',
  },
  {
    id: 'interior',
    index: 2,
    label: 'Helm, Benches & VehicleSeat',
    shortLabel: '2. Interior',
    dims: '4 Seats + Dash + Wheel',
    description: 'Passenger benches, contoured Roblox VehicleSeat, dual-gauge helm console, 6-spoke wheel, and throttle.',
  },
  {
    id: 'motor',
    index: 3,
    label: 'Outboard Motor & Prop',
    shortLabel: '3. Motor',
    dims: '32 SPS · Rudder + Prop',
    description: 'Transom-clamped low-poly outboard motor with pivoting steering tiller, gearcase skeg, and 3-blade prop.',
  },
  {
    id: 'rigging',
    index: 4,
    label: 'Oars, Lantern, Anchor & Buoy',
    shortLabel: '4. Rigging',
    dims: '2 Oars + Anchor + Buoy',
    description: 'Glowing brass bow lantern, bow iron anchor, twin wooden oars in oarlocks, draped side rope, and lifebuoy.',
  },
  {
    id: 'cargo',
    index: 5,
    label: 'Supplies Crate & Rod',
    shortLabel: '5. Cargo',
    dims: 'Crate + Rod Holder',
    description: 'Framed wooden SUPPLIES equipment crate and gunwale-mounted steel rod holder with curved fishing rod.',
  },
];
