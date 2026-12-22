import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { LeviathanExportTarget } from './types';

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
  wrapper.name = sourceRoot.name || 'GiantLeviathanSkeleton';
  const clone = sourceRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (obj.userData?.isEdgeOverlay || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) obj.parent?.remove(obj);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  wrapper.add(clone);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

function filenameForTarget(target: LeviathanExportTarget, ext: 'glb' | 'gltf' | 'obj'): string {
  if (target === 'skull') return `giant-leviathan-skull-jaw-module.${ext}`;
  if (target === 'ribcage') return `giant-leviathan-ribcage-reef-module.${ext}`;
  return `giant-leviathan-skeleton-full.${ext}`;
}

export async function exportLeviathanGLB(
  sourceRoot: THREE.Object3D,
  target: LeviathanExportTarget = 'full'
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

export function exportLeviathanOBJ(
  sourceRoot: THREE.Object3D,
  target: LeviathanExportTarget = 'full'
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Giant Leviathan Skeleton — Roblox Creature Remains 3D Mesh',
    '# Scale: 1 Stud = 0.145 units | Length: ~96 Studs',
    `# Export Module: ${target}`,
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = filenameForTarget(target, 'obj');
  triggerDownload(blob, filename);
  return filename;
}
