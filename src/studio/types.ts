export type Vec3Tuple = [number, number, number];

export type WorkspaceMode = 'mesh' | 'rig' | 'animate';
export type MeshSubMode = 'object' | 'edit' | 'sculpt';
export type EditElementMode = 'vertex' | 'edge' | 'face';
export type SculptBrush = 'grab' | 'smooth' | 'inflate' | 'crease';
export type RigSubMode = 'pose' | 'edit' | 'weight';
export type WeightBrushMode = 'add' | 'subtract' | 'smooth' | 'mix';
export type BoneHandleEnd = 'head' | 'tail';
export type ProportionalFalloff = 'smooth' | 'sharp' | 'linear' | 'sphere';
export type TransformTool = 'select' | 'translate' | 'rotate' | 'scale';
export type ShadingMode = 'solid' | 'wireframe' | 'matcap';
export type CameraPreset = 'persp' | 'front' | 'side' | 'top';
export type InterpolationMode = 'smooth' | 'linear' | 'step';
export type SliceAxis = 'x' | 'y' | 'z';

export type PrimitiveType =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'plane';

export type CharacterPreset = 'mannequin' | 'quadruped' | 'mecha';

export interface WireframeSettings {
  enabled: boolean;
  opacity: number; // 0.1 .. 1.0
  lineWidth: number; // 0.7 .. 2.2 pixels
  colorMode: 'auto' | 'dark' | 'light' | 'accent';
}

export interface MaterialData {
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface GeometryData {
  /** Flat XYZ vertex positions (length = vertexCount * 3) */
  positions: number[];
  /** Triangulated indices (length = triCount * 3), kept synchronized with faces for GPU/GLB/rig ops. */
  indices: number[];
  /** Explicit polygon faces (quads [a,b,c,d], triangles [a,b,c], or n-gons). Source of truth for topology & quad wireframe. */
  faces?: number[][];
  /** Optional flat UV coordinates (length = vertexCount * 2). */
  uvs?: number[];
  /** Optional vertex color RGB for multi-part sculpted presets (length = vertexCount * 3, 0..1). */
  colors?: number[];
  /** Flat or smooth shading flag. */
  flatShading: boolean;
}

export interface MirrorModifierData {
  id: string;
  type: 'mirror';
  enabled: boolean;
  axis: SliceAxis;
  bisect: boolean;
  mergeThreshold: number;
}

export interface SubsurfModifierData {
  id: string;
  type: 'subsurf';
  enabled: boolean;
  levels: 1 | 2;
}

export type MeshModifier = MirrorModifierData | SubsurfModifierData;

export interface SkinBinding {
  /** Bone indices per vertex (length = vertexCount * 4). */
  skinIndices: number[];
  /** Normalized bone weights per vertex (length = vertexCount * 4). */
  skinWeights: number[];
  /** Softness / falloff exponent used when binding. */
  falloff: number;
  /** Whether skinning is actively bound to the armature. */
  bound: boolean;
  /** Binding algorithm used ('heat' = topology-aware bone heat diffusion, 'distance' = inverse distance). */
  method?: 'heat' | 'distance';
  /** Heat diffusion smoothing iterations used during binding. */
  smoothing?: number;
  /** True when mesh topology changed after binding and weights were preserved via transfer. */
  weightsStale?: boolean;
}

export interface MeshObjectData {
  id: string;
  name: string;
  primitive: PrimitiveType | 'custom' | CharacterPreset;
  visible: boolean;
  position: Vec3Tuple;
  rotation: Vec3Tuple; // radians XYZ
  scale: Vec3Tuple;
  geometry: GeometryData;
  /** Optional non-destructive modifier stack evaluated for display, skinning, and export. */
  modifiers?: MeshModifier[];
  material: MaterialData;
  skin?: SkinBinding;
  params?: {
    size: number;
    segments: number;
    height?: number;
    radius?: number;
    tube?: number;
  };
}

export interface BoneData {
  id: string;
  name: string;
  parentId: string | null;
  restPosition: Vec3Tuple;
  restRotation: Vec3Tuple;
  tailOffset: Vec3Tuple;
  poseRotation: Vec3Tuple;
  posePosition: Vec3Tuple;
  visible: boolean;
}

export interface IKChainData {
  id: string;
  name: string;
  upperBoneId: string;
  lowerBoneId: string;
  /** Pole vector direction hint in rest/world space relative to limb midpoint (e.g. knees +Z, elbows -Z). */
  poleOffset: Vec3Tuple;
  enabled: boolean;
}

export interface BoneKeyframe {
  frame: number;
  rotation: Vec3Tuple;
  position: Vec3Tuple;
}

export interface BoneTrackData {
  boneId: string;
  keyframes: BoneKeyframe[];
}

export interface AnimationClipData {
  id: string;
  name: string;
  durationFrames: number;
  fps: number;
  loop: boolean;
  interpolation: InterpolationMode;
  tracks: BoneTrackData[];
}

export interface StudioProject {
  version: number;
  name: string;
  meshes: MeshObjectData[];
  bones: BoneData[];
  ikChains?: IKChainData[];
  clips: AnimationClipData[];
  activeClipId: string | null;
}

export interface MeshStats {
  vertices: number;
  edges: number;
  faces: number;
  quads: number;
  triangles: number;
  triCountRendered: number;
}

export interface MaterialPreset {
  id: string;
  label: string;
  material: MaterialData;
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  {
    id: 'studio-clay',
    label: 'Clay',
    material: { color: '#c9b8a7', roughness: 0.78, metalness: 0.04 },
  },
  {
    id: 'slate-armor',
    label: 'Slate',
    material: { color: '#6b7280', roughness: 0.42, metalness: 0.35 },
  },
  {
    id: 'brushed-steel',
    label: 'Steel',
    material: { color: '#b8bec7', roughness: 0.24, metalness: 0.92 },
  },
  {
    id: 'anodized-amber',
    label: 'Amber',
    material: { color: '#d97828', roughness: 0.34, metalness: 0.65 },
  },
  {
    id: 'matte-ceramic',
    label: 'Ceramic',
    material: { color: '#e6e4df', roughness: 0.22, metalness: 0.05 },
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    material: { color: '#2b2d34', roughness: 0.28, metalness: 0.55 },
  },
];
