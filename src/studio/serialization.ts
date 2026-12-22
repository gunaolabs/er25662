import type { CharacterPreset, MeshObjectData, StudioProject } from './types';
import { buildCharacterGeometry } from './meshOps';
import {
  buildDefaultIKChains,
  buildHumanoidBones,
  buildQuadrupedBones,
  computeAutoSkinWeights,
} from './rigOps';
import {
  buildHumanoidPresetClips,
  buildQuadrupedPresetClips,
} from './animOps';
import { ensureFaces, finalizeGeometry } from './topology';

const STORAGE_KEY = 'forma3d_studio_project_v4';
const LEGACY_STORAGE_KEY = 'forma3d_studio_project_v3';

function migrateProjectMeshes(project: StudioProject): StudioProject {
  const meshes = project.meshes.map((m) => {
    const geom =
      m.geometry.faces && m.geometry.faces.length > 0
        ? m.geometry
        : finalizeGeometry(m.geometry.positions, ensureFaces(m.geometry), {
            uvs: m.geometry.uvs,
            colors: m.geometry.colors,
            flatShading: m.geometry.flatShading,
          });
    return {
      ...m,
      geometry: geom,
      modifiers: Array.isArray(m.modifiers) ? m.modifiers : [],
    };
  });

  const ikChains =
    Array.isArray(project.ikChains) && project.ikChains.length > 0
      ? project.ikChains
      : buildDefaultIKChains(project.bones);

  return {
    ...project,
    version: 4,
    meshes,
    ikChains,
  };
}

export function buildPresetProject(preset: CharacterPreset): StudioProject {
  const geometry = buildCharacterGeometry(preset);
  const bones =
    preset === 'quadruped'
      ? buildQuadrupedBones()
      : preset === 'mecha'
        ? buildHumanoidBones(1.0, 1.25)
        : buildHumanoidBones(1.0, 1.0);

  const skin = computeAutoSkinWeights(geometry, bones, [0, 0, 0], [1, 1, 1], 4.2, {
    method: 'heat',
    smoothing: 6,
  });

  const mesh: MeshObjectData = {
    id: `mesh_${preset}`,
    name:
      preset === 'mannequin'
        ? 'Studio Mannequin'
        : preset === 'mecha'
          ? 'Armored Mecha'
          : 'Quadruped Bot',
    primitive: preset,
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    geometry,
    modifiers: [],
    material: {
      color: '#ffffff',
      roughness: preset === 'mecha' ? 0.36 : 0.52,
      metalness: preset === 'mecha' ? 0.62 : 0.14,
    },
    skin,
  };

  const clips =
    preset === 'quadruped'
      ? buildQuadrupedPresetClips()
      : buildHumanoidPresetClips();

  return {
    version: 4,
    name: mesh.name,
    meshes: [mesh],
    bones,
    ikChains: buildDefaultIKChains(bones),
    clips,
    activeClipId: clips[0]?.id ?? null,
  };
}

export function saveProjectToLocalStorage(project: StudioProject): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadProjectFromLocalStorage(): StudioProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioProject;
    if (!isValidProject(parsed)) return null;
    return migrateProjectMeshes(parsed);
  } catch {
    return null;
  }
}

export function isValidProject(data: unknown): data is StudioProject {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Partial<StudioProject>;
  return (
    Array.isArray(obj.meshes) &&
    Array.isArray(obj.bones) &&
    Array.isArray(obj.clips) &&
    typeof obj.name === 'string'
  );
}

export function parseProjectJson(text: string): StudioProject | null {
  try {
    const parsed = JSON.parse(text);
    return isValidProject(parsed) ? migrateProjectMeshes(parsed) : null;
  } catch {
    return null;
  }
}
