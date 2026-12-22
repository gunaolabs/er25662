export type SerpentFishPartId = 'heads' | 'torso' | 'dorsal' | 'fins' | 'tail';

export type FocusedSerpentFishPart = 'all' | SerpentFishPartId;

export type SerpentFishAnimMode = 'swim' | 'strike' | 'prowl' | 'static';

export type SerpentFishCameraPreset = 'hero' | 'side' | 'front' | 'back' | 'top' | 'bottom';

export type SerpentFishExportTarget = 'full' | 'heads' | 'tail';

export interface SerpentFishPartSpec {
  id: SerpentFishPartId;
  index: number;
  label: string;
  shortLabel: string;
  studDims: string;
  description: string;
}

export interface SerpentFishMeshStats {
  partCount: number;
  triangleCount: number;
  lengthLabel: string;
  scaleLabel: string;
}

export const SERPENT_FISH_REFERENCE_SHEET_URL = '/assets/aistudio/gambar_5d48e138.png';

/** Official Master Model Sheet 5-color palette for the Two-Headed Serpent Fish */
export const SERPENT_FISH_PALETTE = {
  deepTeal: '#2E6373',
  tealMid: '#3C7E90',
  abyssalNavy: '#1B323F',
  abyssalDark: '#12212A',
  bioCyan: '#5BEBFF',
  bioCyanDeep: '#2AC1D8',
  paleBelly: '#C0CCD3',
  bellyShadow: '#8B9BA6',
  eyeAmber: '#FFE466',
  eyeGlow: '#F7C938',
  fangIvory: '#EDF2F5',
} as const;

export const SERPENT_FISH_PALETTE_SWATCHES = [
  {
    name: 'Deep Sea Teal',
    hex: SERPENT_FISH_PALETTE.deepTeal,
    role: 'Primary armored dorsal plates, twin craniums, gill plates & fin spines',
  },
  {
    name: 'Abyssal Slate Navy',
    hex: SERPENT_FISH_PALETTE.abyssalNavy,
    role: 'Armor seam joints, brow crests, spine bases & recessed mouth cavities',
  },
  {
    name: 'Bioluminescent Cyan',
    hex: SERPENT_FISH_PALETTE.bioCyan,
    role: 'Glowing blocky pixel scale nodes & translucent webbed fin membranes',
  },
  {
    name: 'Pale Steel Belly',
    hex: SERPENT_FISH_PALETTE.paleBelly,
    role: 'Segmented ventral plastron plates, armored lower jaws & serrated fangs',
  },
  {
    name: 'Luminous Predator Amber',
    hex: SERPENT_FISH_PALETTE.eyeAmber,
    role: 'Emissive blocky lateral eyes set beneath armored twin brow ridges',
  },
] as const;

export const SERPENT_FISH_PARTS: SerpentFishPartSpec[] = [
  {
    id: 'heads',
    index: 1,
    label: 'Twin Heads & Hinged Fanged Jaws',
    shortLabel: '1. Twin Heads',
    studDims: '2 Heads · 44 Fangs · Glowing Eyes',
    description:
      'Bifurcated twin armored serpent craniums flaring from the chest fork, each with glowing amber eyes, flared gill plates, brow crests, and articulated steel-plated mandibles lined with razor fangs.',
  },
  {
    id: 'torso',
    index: 2,
    label: 'Armored Torso & Ventral Plastron',
    shortLabel: '2. Torso',
    studDims: '5 Interlocking Armor Rings',
    description:
      'Muscular segmented octagonal torso combining deep-teal scale armor, glowing cyan pixel nodes, lateral flank scutes, and broad pale steel-grey ventral belly plates.',
  },
  {
    id: 'dorsal',
    index: 3,
    label: 'Spiny Dorsal Sail & Spine Crests',
    shortLabel: '3. Dorsal Sail',
    studDims: '8 Main Spines · Head & Tail Crests',
    description:
      'Swept-back webbed dorsal sail bridged with bioluminescent cyan membranes across the back, paired with twin cranial ridge crests and hooked caudal spine fins.',
  },
  {
    id: 'fins',
    index: 4,
    label: 'Pectoral, Pelvic & Fan Caudal Fins',
    shortLabel: '4. Fins',
    studDims: '4 Swept Wing Fins · 5-Ray Tail Fan',
    description:
      'Anhedral swept-back pectoral wing fins, secondary rear pelvic fins, ventral keel fin, and a wide 5-ray crescent caudal fan with glowing cyan webbed panels.',
  },
  {
    id: 'tail',
    index: 5,
    label: 'Articulated Serpentine Tail',
    shortLabel: '5. Serpent Tail',
    studDims: '12 Interlocking S-Wave Segments',
    description:
      'Long tapering 12-segment watertight serpentine tail with nested ball-collar joints, dorsal scale plates, cyan glowing spots, and segmented pale ventral plates.',
  },
];
