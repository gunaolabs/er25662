export type MercusuarPartId =
  | 'foundation'
  | 'tower'
  | 'interior'
  | 'gallery'
  | 'lantern'
  | 'roof'
  | 'coastal';

export type FocusedMercusuarPart = 'all' | MercusuarPartId;

export type MercusuarAnimMode = 'beacon' | 'turntable' | 'breeze' | 'static';

export type MercusuarCameraPreset = 'hero' | 'cutaway' | 'lantern' | 'porch' | 'top';

export type MercusuarExportTarget = 'complete' | 'tower' | 'lantern';

export interface MercusuarPartSpec {
  id: MercusuarPartId;
  index: string;
  label: string;
  shortLabel: string;
  dims: string;
  description: string;
}

export interface MercusuarMeshStats {
  partCount: number;
  triangleCount: number;
  heightLabel: string;
  floorsLabel: string;
}

export const MERCUSUAR_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_c4f751b0.png';

export const MERCUSUAR_PALETTE = {
  terracottaRed: '#C44B3A',
  terracottaDark: '#9A3628',
  limestoneWhite: '#DDD6C7',
  limestoneShadow: '#C2B9A8',
  ashlarGray: '#8D9398',
  ashlarDark: '#6A7177',
  cliffSlate: '#5D666D',
  cliffDeep: '#444C52',
  coastalMoss: '#6C844B',
  coastalMossBright: '#80995A',
  cedarTimber: '#9B6A3F',
  cedarDark: '#6E4728',
  shingleBrown: '#874D32',
  ironDark: '#3E464E',
  brassGold: '#C79B44',
  fresnelCore: '#FFE47A',
  fresnelGlow: '#FFB830',
  lanternGlass: '#CFE9F4',
  bunkBlue: '#5E88B5',
  coastalWater: '#5CA6C8',
  waterFoam: '#DCEFF7',
} as const;

export interface MercusuarSwatch {
  name: string;
  hex: string;
  role: string;
}

export const MERCUSUAR_PALETTE_SWATCHES: MercusuarSwatch[] = [
  {
    name: 'Terracotta Brick Red',
    hex: MERCUSUAR_PALETTE.terracottaRed,
    role: 'Striped tower brick bands & ribbed domed roof',
  },
  {
    name: 'Limestone Cream',
    hex: MERCUSUAR_PALETTE.limestoneWhite,
    role: 'Alternating masonry bands, corner quoins & pillows',
  },
  {
    name: 'Dressed Ashlar Stone',
    hex: MERCUSUAR_PALETTE.ashlarGray,
    role: 'Octagonal foundation plinth, terrace parapet & steps',
  },
  {
    name: 'Cliff Slate & Moss',
    hex: MERCUSUAR_PALETTE.cliffSlate,
    role: 'Faceted coastal sea cliff, boulders & mossy grass cap',
  },
  {
    name: 'Weathered Cedar Timber',
    hex: MERCUSUAR_PALETTE.cedarTimber,
    role: 'Arched porch door, spiral stairs, interior bunks & dock',
  },
  {
    name: 'Wrought Iron & Trim',
    hex: MERCUSUAR_PALETTE.ironDark,
    role: 'Lantern mullions, gallery railings, hinges & lightning rod',
  },
  {
    name: 'Glowing Fresnel Gold',
    hex: MERCUSUAR_PALETTE.fresnelCore,
    role: 'Stepped blocky Fresnel lens core, brass gears & wall lantern',
  },
  {
    name: 'Coastal Sea Blue',
    hex: MERCUSUAR_PALETTE.coastalWater,
    role: 'Stylized ocean waterbase, wave bands & shoreline foam',
  },
];

export const MERCUSUAR_PARTS: MercusuarPartSpec[] = [
  {
    id: 'foundation',
    index: '01',
    label: 'Stone Foundation & Arched Porch',
    shortLabel: 'Porch & Base',
    dims: 'Ashlar Plinth · Entry Steps',
    description:
      'Octagonal stone terrace parapet, ashlar tower base, stone-masonry arched entrance porch with pitched timber roof, planked door, iron hinges, and warm wall lantern.',
  },
  {
    id: 'tower',
    index: '02',
    label: 'Striped Octagonal Brick Tower',
    shortLabel: 'Tower Shell',
    dims: '7 Bands · Recessed Windows',
    description:
      'Tapered 8-sided hollow brick masonry shaft in alternating terracotta-red and limestone-white courses with corner quoins, recessed multi-pane windows, and cutaway front facets.',
  },
  {
    id: 'interior',
    index: '03',
    label: '4-Level Interior & Spiral Stairs',
    shortLabel: '4-Lvl Interior',
    dims: 'Quarters · 2 Storage · Watch',
    description:
      'Ground floor keeper quarters (bunk beds, desk, lamp, crates), two timber storage decks with barrels, shelving, and tool racks, and a central 3-story spiral staircase.',
  },
  {
    id: 'gallery',
    index: '04',
    label: 'Upper Observation Gallery',
    shortLabel: 'Gallery Deck',
    dims: '16 Corbels · Iron Railing',
    description:
      'Cantilevered octagonal catwalk supported by stepped masonry corbels with perimeter stanchions, iron safety rails, and exterior access from the Watch Room.',
  },
  {
    id: 'lantern',
    index: '05',
    label: 'Watch Room & Fresnel Beacon',
    shortLabel: 'Lantern & Lens',
    dims: 'Rotating Gear · 8 Glass Panes',
    description:
      'Level 4 control console with gauges, levers, stool, gear box, and timber ladder leading up into the mullioned glass lantern drum housing the rotating stepped Fresnel beacon.',
  },
  {
    id: 'roof',
    index: '06',
    label: 'Red Domed Roof & Lightning Rod',
    shortLabel: 'Dome & Rod',
    dims: 'Ribbed Cupola · Weathervane',
    description:
      'Octagonal curved red metal dome with standing-seam ribs, cupola ventilator ball, forged lightning rod spire, and rotating crossbar weathervane.',
  },
  {
    id: 'coastal',
    index: '07',
    label: 'Rocky Cliff, Dock & Waterbase',
    shortLabel: 'Cliff & Dock',
    dims: 'Sea Cliff · Pier · Waterbase',
    description:
      'Layered mossy coastal rock cliff with grassy plateau, stepped shoreline boulders, timber-piling wooden pier dock, and stylized ocean waterbase with white shoreline foam.',
  },
];
