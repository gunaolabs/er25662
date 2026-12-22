export type FishingBoatPartId = 'hull' | 'wheelhouse' | 'propulsion' | 'helm' | 'fishingGear';

export type FocusedFishingBoatPart = 'all' | FishingBoatPartId;

export type FishingBoatAnimMode = 'cruise' | 'trawl' | 'drift' | 'static';

export type FishingBoatCameraPreset = 'hero' | 'side' | 'top' | 'cockpit' | 'stern';

export type FishingBoatExportTarget = 'full' | 'wheelhouse' | 'gear';

export interface FishingBoatPartSpec {
  id: FishingBoatPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface FishingBoatMeshStats {
  partCount: number;
  triangleCount: number;
  seatingCapacity: string;
  speedRating: string;
}

export const FISHING_BOAT_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_92d20688.png';

/** Faithful palette sampled from the Small Fishing Boat (Iron) Specification Sheet */
export const FISHING_BOAT_PALETTE = {
  hullIron: '#7D8790',
  hullIronDark: '#5B646D',
  deckIron: '#8B949C',
  lowerHullRed: '#7B3C38',
  waterlineRed: '#98433E',
  cabinGrey: '#869098',
  windowGlass: '#3B4A54',
  brassGold: '#C69E4E',
  spotlightGlow: '#FFE48C',
  sonarGreen: '#34E878',
  seatCharcoal: '#3E454C',
  coolerOrange: '#DF7442',
  coolerWhite: '#F0EFEA',
  buoyOrange: '#DC613D',
  ropeTan: '#B6A27E',
  crateOak: '#A88255',
} as const;

export const FISHING_BOAT_PALETTE_SWATCHES = [
  {
    name: 'Riveted Iron Hull',
    hex: FISHING_BOAT_PALETTE.hullIron,
    role: 'Upper iron hull plates, wheelhouse, deck & exhaust',
  },
  {
    name: 'Anti-Fouling Red',
    hex: FISHING_BOAT_PALETTE.lowerHullRed,
    role: 'Dark red lower hull, waterline stripe & stern rudder',
  },
  {
    name: 'Marine Brass & Bronze',
    hex: FISHING_BOAT_PALETTE.brassGold,
    role: '3-blade propeller, roof spotlight & helm bezel',
  },
  {
    name: 'Sonar Phosphor Green',
    hex: FISHING_BOAT_PALETTE.sonarGreen,
    role: 'Helm sonar fish-finder display & seabed blips',
  },
  {
    name: 'Cooler & Buoy Orange',
    hex: FISHING_BOAT_PALETTE.coolerOrange,
    role: 'Stern fish cooler box & wheelhouse lifebuoy ring',
  },
  {
    name: 'Deck & Seat Charcoal',
    hex: FISHING_BOAT_PALETTE.seatCharcoal,
    role: 'Roblox VehicleSeat, rub-rails, winch frame & anchor',
  },
] as const;

export const FISHING_BOAT_PARTS: FishingBoatPartSpec[] = [
  {
    id: 'hull',
    index: 1,
    label: 'Riveted Iron Hull & Fish Hold',
    shortLabel: '1. Iron Hull',
    dims: 'Riveted + Red Lower',
    description:
      'Riveted steel trawler hull with dark red lower hull and waterline stripe, bow anchor locker, internal ribs, and recessed central fish hold.',
  },
  {
    id: 'wheelhouse',
    index: 2,
    label: 'Wheelhouse, Mast & Exhaust',
    shortLabel: '2. Wheelhouse',
    dims: 'Cabin + Mast + Stack',
    description:
      'Compact raked iron wheelhouse with framed glass windows, short mast & navigation beacon, brass spotlight, VHF box, exhaust stack, and port lifebuoy.',
  },
  {
    id: 'propulsion',
    index: 3,
    label: 'Stern Rudder & Brass Propeller',
    shortLabel: '3. Prop & Rudder',
    dims: '3-Blade + Rudder',
    description:
      'Submerged 3-blade bronze propeller on angled stern shaft with skeg housing and transom-hinged iron stern rudder.',
  },
  {
    id: 'helm',
    index: 4,
    label: 'Helm Console, Sonar & Seat',
    shortLabel: '4. Helm & Sonar',
    dims: '3 Seats + Sonar + Wheel',
    description:
      'Metal helm console with glowing green sonar fish-finder, 6-spoke wheel, gauges, red throttle lever, and Roblox VehicleSeat.',
  },
  {
    id: 'fishingGear',
    index: 5,
    label: 'Net Winch, Rods, Cooler & Crate',
    shortLabel: '5. Fishing Gear',
    dims: 'Winch + 2 Rods + Cooler',
    description:
      'Side-mounted trawling net winch with wound cable, starboard dual fishing rod racks & rods, orange fish cooler box, and wooden tackle & bait crate.',
  },
];
