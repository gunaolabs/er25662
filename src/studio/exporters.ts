import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { BoneData, MeshObjectData, StudioProject } from './types';
import { dataToBufferGeometry } from './meshOps';
import { computeVertexNormals, ensureFaces } from './topology';
import { evaluateMeshModifiers, hasActiveModifiers } from './modifiers';
import { preserveSkinWeights } from './rigOps';
import { buildThreeAnimationClip } from './animOps';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Construct a standalone exportable Three.js Group containing evaluated skinned meshes, skeleton, and animations.
 */
function buildExportHierarchy(project: StudioProject): {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = project.name.replace(/\s+/g, '_') || 'Forma3D_Asset';

  const disposables: { dispose: () => void }[] = [];

  // Build Bone hierarchy
  const threeBones: THREE.Bone[] = [];
  const boneMap = new Map<string, THREE.Bone>();

  for (const b of project.bones) {
    const tb = new THREE.Bone();
    tb.name = b.name;
    tb.position.set(b.restPosition[0], b.restPosition[1], b.restPosition[2]);
    tb.rotation.set(b.restRotation[0], b.restRotation[1], b.restRotation[2]);
    threeBones.push(tb);
    boneMap.set(b.id, tb);
  }

  for (const b of project.bones) {
    const tb = boneMap.get(b.id)!;
    if (b.parentId && boneMap.has(b.parentId)) {
      boneMap.get(b.parentId)!.add(tb);
    } else {
      root.add(tb);
    }
  }

  root.updateMatrixWorld(true);
  const skeleton = threeBones.length > 0 ? new THREE.Skeleton(threeBones) : null;

  for (const m of project.meshes) {
    if (!m.visible) continue;
    const activeMods = hasActiveModifiers(m.modifiers);
    const evalGeom = activeMods ? evaluateMeshModifiers(m.geometry, m.modifiers) : m.geometry;
    const evalSkin =
      activeMods && m.skin?.bound
        ? preserveSkinWeights(m.geometry, m.skin, evalGeom, true)
        : m.skin;

    const geom = dataToBufferGeometry(evalGeom);
    const hasVertexColors = Boolean(
      evalGeom.colors && evalGeom.colors.length === evalGeom.positions.length
    );
    const mat = new THREE.MeshStandardMaterial({
      color: hasVertexColors ? 0xffffff : new THREE.Color(m.material.color),
      roughness: m.material.roughness,
      metalness: m.material.metalness,
      flatShading: evalGeom.flatShading,
      vertexColors: hasVertexColors,
    });
    disposables.push(geom, mat);

    if (
      skeleton &&
      evalSkin?.bound &&
      evalSkin.skinIndices.length === (evalGeom.positions.length / 3) * 4
    ) {
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(evalSkin.skinIndices, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(evalSkin.skinWeights, 4));
      const skinned = new THREE.SkinnedMesh(geom, mat);
      skinned.name = m.name;
      skinned.position.set(m.position[0], m.position[1], m.position[2]);
      skinned.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
      skinned.scale.set(m.scale[0], m.scale[1], m.scale[2]);
      root.add(skinned);
      skinned.updateMatrixWorld(true);
      skinned.bind(skeleton);
    } else {
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = m.name;
      mesh.position.set(m.position[0], m.position[1], m.position[2]);
      mesh.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
      mesh.scale.set(m.scale[0], m.scale[1], m.scale[2]);
      root.add(mesh);
    }
  }

  const animations = project.clips
    .filter((c) => c.tracks.length > 0)
    .map((c) => buildThreeAnimationClip(c, project.bones));

  return {
    root,
    animations,
    dispose: () => {
      skeleton?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export async function exportProjectGLB(project: StudioProject): Promise<void> {
  const { root, animations, dispose } = buildExportHierarchy(project);
  const exporter = new GLTFExporter();
  const safeName = (project.name || 'forma3d-asset').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');

  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        try {
          if (result instanceof ArrayBuffer) {
            triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${safeName}.glb`);
          } else {
            const json = JSON.stringify(result, null, 2);
            triggerDownload(new Blob([json], { type: 'application/json' }), `${safeName}.gltf`);
          }
          dispose();
          resolve();
        } catch (err) {
          dispose();
          reject(err);
        }
      },
      (err) => {
        dispose();
        reject(err);
      },
      { binary: true, animations }
    );
  });
}

export function exportProjectOBJ(meshes: MeshObjectData[], projectName: string): void {
  const lines: string[] = [
    '# Forma3D Quad-Dominant OBJ Export',
    `# Asset: ${projectName || 'Forma3D Asset'}`,
    '',
  ];

  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const v = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  let vOffset = 1;
  let vtOffset = 1;
  let vnOffset = 1;

  for (const m of meshes) {
    if (!m.visible) continue;
    const evalGeom = hasActiveModifiers(m.modifiers)
      ? evaluateMeshModifiers(m.geometry, m.modifiers)
      : m.geometry;
    const faces = ensureFaces(evalGeom);
    const vCount = Math.floor(evalGeom.positions.length / 3);
    const hasUvs = Boolean(evalGeom.uvs && evalGeom.uvs.length === vCount * 2);
    const vNormals = computeVertexNormals(evalGeom.positions, faces);

    euler.set(m.rotation[0], m.rotation[1], m.rotation[2]);
    quat.setFromEuler(euler);
    pos.set(m.position[0], m.position[1], m.position[2]);
    scl.set(m.scale[0], m.scale[1], m.scale[2]);
    mat.compose(pos, quat, scl);
    normalMat.getNormalMatrix(mat);

    lines.push(`o ${m.name.replace(/\s+/g, '_') || 'Mesh'}`);

    for (let i = 0; i < vCount; i++) {
      v.set(
        evalGeom.positions[i * 3],
        evalGeom.positions[i * 3 + 1],
        evalGeom.positions[i * 3 + 2]
      ).applyMatrix4(mat);
      lines.push(`v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}`);
    }

    if (hasUvs && evalGeom.uvs) {
      for (let i = 0; i < vCount; i++) {
        lines.push(`vt ${evalGeom.uvs[i * 2].toFixed(5)} ${evalGeom.uvs[i * 2 + 1].toFixed(5)}`);
      }
    }

    for (let i = 0; i < vCount; i++) {
      nVec
        .set(vNormals[i * 3], vNormals[i * 3 + 1], vNormals[i * 3 + 2])
        .applyMatrix3(normalMat)
        .normalize();
      lines.push(`vn ${nVec.x.toFixed(5)} ${nVec.y.toFixed(5)} ${nVec.z.toFixed(5)}`);
    }

    // Emit true quad / polygon faces preserving clean topology
    for (const f of faces) {
      const tokens = f.map((idx) =>
        hasUvs
          ? `${idx + vOffset}/${idx + vtOffset}/${idx + vnOffset}`
          : `${idx + vOffset}//${idx + vnOffset}`
      );
      lines.push(`f ${tokens.join(' ')}`);
    }

    lines.push('');
    vOffset += vCount;
    if (hasUvs) vtOffset += vCount;
    vnOffset += vCount;
  }

  const text = lines.join('\n');
  const safeName = (projectName || 'forma3d-mesh').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  triggerDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${safeName}.obj`);
}

export function exportProjectJSON(project: StudioProject): void {
  const safeName = (project.name || 'forma3d-project').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  const text = JSON.stringify(project, null, 2);
  triggerDownload(new Blob([text], { type: 'application/json' }), `${safeName}.forma3d.json`);
}

export type { BoneData };
