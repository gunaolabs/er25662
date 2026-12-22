export type AnatomyPartId = 'head' | 'bill' | 'torso' | 'rear' | 'fins';

export type FocusedPart = 'all' | AnatomyPartId;

export type AnimationMode = 'swim' | 'idle' | 'lunge' | 'static';

export type CameraPreset = 'hero' | 'front' | 'left' | 'back' | 'right';

export type OverlayTab = 'none' | 'sheet' | 'atlas';

export interface AnatomyPartSpec {
  id: AnatomyPartId;
  index: number;
  label: string;
  shortLabel: string;
  voxelDims: string;
  description: string;
  explodeOffset: [number, number, number];
}

export interface AtlasRegion {
  id: string;
  label: string;
  partId: AnatomyPartId;
  /** Logical pixel coordinates in the 128x128 pixel-art grid (origin top-left) */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MeshStats {
  blockCount: number;
  triangleCount: number;
  atlasResolution: string;
}

export const ANATOMY_PARTS: AnatomyPartSpec[] = [
  {
    id: 'head',
    index: 1,
    label: 'Head & Gill Plates',
    shortLabel: '1. Head',
    voxelDims: '7 × 8 × 8 vox',
    description: 'Armored cranium with glowing cyan pixel eyes, arched mouth seam, and curved gill slits.',
    explodeOffset: [1.15, 0.32, 0],
  },
  {
    id: 'bill',
    index: 2,
    label: 'Sword Bill & Lower Jaw',
    shortLabel: '2. Bill',
    voxelDims: '22 × 3 × 5 vox',
    description: 'Stepped tapering rostrum blade projecting forward over an ivory-trimmed lower mandible.',
    explodeOffset: [2.65, 0.06, 0],
  },
  {
    id: 'torso',
    index: 3,
    label: 'Main Torso',
    shortLabel: '3. Torso',
    voxelDims: '21 × 9 × 8 vox',
    description: 'Stepped hull with checkered navy scales, teal lateral band, pearl belly, and X-slash battle scars.',
    explodeOffset: [0, 0, 0],
  },
  {
    id: 'rear',
    index: 4,
    label: 'Rear Body & Tail Peduncle',
    shortLabel: '4. Rear',
    voxelDims: '14 × 5 × 5 vox',
    description: 'Tapered aft body narrowing into the keeled caudal peduncle wrist.',
    explodeOffset: [-1.45, -0.1, 0],
  },
  {
    id: 'fins',
    index: 5,
    label: 'Fins & Tail Silhouette Plates',
    shortLabel: '5. Fins',
    voxelDims: '9 Plates · 16 vox tall',
    description: 'Stepped voxel dorsal sail, swept pectoral wings, pelvic & anal fins, and deeply forked crescent tail.',
    explodeOffset: [-0.35, 1.05, 0],
  },
];

export const REFERENCE_SHEET_URL = '/assets/aistudio/gambar_e69d86eb.png';
