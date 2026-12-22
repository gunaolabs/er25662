import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { SerpentFishExportTarget } from './types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildCleanClone(sourceRoot: THREE.Object3D): THREE.Group {
  sourceRoot.updateMatrixWorld(true);
  const wrapper = new THREE.Group();
  wrapper.name = sourceRoot.name || 'TwoHeadedSerpentFish';
  const clone = sourceRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (
      obj.userData?.excludeFromExport ||
      obj.userData?.isEdgeOverlay ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Light
    ) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) obj.parent?.remove(obj);

  // Recenter exported submodule cleanly at origin so heads/tail modules import right at (0,0,0)
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  wrapper.add(clone);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrapper);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    clone.position.set(-center.x, -box.min.y, -center.z);
    wrapper.updateMatrixWorld(true);
  }
  return wrapper;
}

function filenameForTarget(target: SerpentFishExportTarget, ext: 'glb' | 'gltf' | 'obj'): string {
  if (target === 'heads') return `two-headed-serpent-fish-heads-module.${ext}`;
  if (target === 'tail') return `two-headed-serpent-fish-tail-module.${ext}`;
  return `two-headed-serpent-fish-full.${ext}`;
}

export async function exportSerpentFishGLB(
  sourceRoot: THREE.Object3D,
  target: SerpentFishExportTarget = 'full'
): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const filename = filenameForTarget(target, 'glb');

  return new Promise((resolve, reject) => {
    exporter.parse(
      cleanClone,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          triggerDownload(blob, filename);
          resolve(filename);
        } else {
          const fallback = filenameForTarget(target, 'gltf');
          const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
          triggerDownload(blob, fallback);
          resolve(fallback);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

export function exportSerpentFishOBJ(
  sourceRoot: THREE.Object3D,
  target: SerpentFishExportTarget = 'full'
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Two-Headed Serpent Fish — Roblox Creature 3D Mesh',
    '# Scale: 1 Stud = 0.144 units | Total Length: ~96 Studs',
    `# Export Module: ${target}`,
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = filenameForTarget(target, 'obj');
  triggerDownload(blob, filename);
  return filename;
}
