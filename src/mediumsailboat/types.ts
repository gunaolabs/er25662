export type MediumSailboatPartId = 'hull' | 'cabin' | 'interior' | 'rig' | 'cockpit';
export type FocusedMediumSailboatPart = MediumSailboatPartId | 'all';
export type MediumSailboatAnimMode = 'sail' | 'tack' | 'drift' | 'static';
export type MediumSailboatCameraPreset = 'hero' | 'side' | 'top' | 'cockpit' | 'stern';
export type MediumSailboatExportTarget = 'full' | 'rig' | 'cabin';

export interface MediumSailboatPartSpec {
  id: MediumSailboatPartId;
  index: number;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface MediumSailboatMeshStats {
  partCount: number;
  triangleCount: number;
  seatingCapacity: string;
  speedRating: string;
}

export const MEDIUM_SAILBOAT_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_afc0e027.png';

export const MEDIUM_SAILBOAT_PALETTE = {
  hullOak: '#9B6F46',
  hullOakDark: '#6E4B2B',
  hullWhite: '#EEF2F5',
  navyTrim: '#1F3A56',
  deckTeak: '#B68958',
  cabinOak: '#A87A4D',
  sailCanvas: '#F4F0E4',
  sailShadow: '#DCD5C2',
  railSteel: '#CBD4DC',
  brassGold: '#C8A048',
  setteeNavy: '#3A516B',
  bunkSlate: '#5F778E',
  seatCharcoal: '#3E4752',
  buoyOrange: '#E26236',
  ropeTan: '#C9B182',
  portholeGlass: '#4B6B82',
} as const;

export const MEDIUM_SAILBOAT_PALETTE_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Varnished Hull Oak', hex: '#9B6F46', role: 'Reinforced lower hull, raised cabin, mast & boom' },
  { name: 'Hull White Sheer', hex: '#EEF2F5', role: 'Upper topsides band & life preserver straps' },
  { name: 'Navy Trim Stripe', hex: '#1F3A56', role: 'Waterline navy trim band & interior saloon upholstery' },
  { name: 'Canvas Mainsail', hex: '#F4F0E4', role: 'Large battened mainsail & bowsprit jib sail' },
  { name: 'Teak Deck & Trim', hex: '#B68958', role: 'Walkaround decking, cockpit benches & map table' },
  { name: 'Marine Brass & Steel', hex: '#C8A048', role: '6 portholes, deck railings, winches, compass & prop' },
];

export const MEDIUM_SAILBOAT_PARTS: MediumSailboatPartSpec[] = [
  {
    id: 'hull',
    index: 1,
    label: 'Reinforced Hull, Keel & Rudder',
    shortLabel: 'Hull & Keel',
    dims: 'Navy Trim · Fin Keel',
    description:
      'Planked oak hull with white sheer band, navy trim stripe, bowsprit, iron anchor, perimeter deck railings, port lifebuoy, deep fin keel, auxiliary prop & stern rudder.',
  },
  {
    id: 'cabin',
    index: 2,
    label: 'Raised Cabin & Sliding Hatch',
    shortLabel: 'Cabin Roof',
    dims: '6 Portholes · Hatch',
    description:
      'Coachroof superstructure with six brass portholes, forward skylight hatch, roof handrails, and sliding companionway entryway hatch.',
  },
  {
    id: 'interior',
    index: 3,
    label: 'Forward Cabin & Saloon Interior',
    shortLabel: 'Interior',
    dims: '2 Bunks · Map Table',
    description:
      'Detailed cutaway cabin interior featuring twin forward bunk beds, chart desk, storage crate, mast pillar, opposing saloon sofas, and glowing nautical map table.',
  },
  {
    id: 'rig',
    index: 4,
    label: 'Tall Mast, Spreaders & Sails',
    shortLabel: 'Mast & Sails',
    dims: 'Spreaders · Traveler',
    description:
      'Tall tapered wooden mast with crosstree spreaders, full standing shrouds, billowing mainsail, jib sail, wooden boom, pulley blocks & mainsheet traveler.',
  },
  {
    id: 'cockpit',
    index: 5,
    label: 'Aft Cockpit, Helm & Winches',
    shortLabel: 'Aft Cockpit',
    dims: '6 Seats · Wheel',
    description:
      'Recessed aft cockpit with passenger benches, wooden ship wheel, brass compass binnacle, twin rigging levers, Roblox VehicleSeat, and 4 rope winches.',
  },
];
