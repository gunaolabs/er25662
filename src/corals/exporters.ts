import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { CoralPackExportTarget } from './types';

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
  wrapper.name = sourceRoot.name || 'BlockyCoralsModelPack';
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

function filenameForTarget(target: CoralPackExportTarget, ext: 'glb' | 'gltf' | 'obj'): string {
  if (target === 'core6') return `blocky-corals-core-6-pack.${ext}`;
  if (target === 'bonus6') return `blocky-corals-variations-6-pack.${ext}`;
  return `blocky-corals-complete-12-pack.${ext}`;
}

export async function exportCoralPackGLB(
  sourceRoot: THREE.Object3D,
  target: CoralPackExportTarget = 'full'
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

export function exportCoralPackOBJ(
  sourceRoot: THREE.Object3D,
  target: CoralPackExportTarget = 'full'
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Blocky Corals — Complete 12-Model Roblox Asset Pack (Single File)',
    '# Scale: 1 Stud Grid | Includes 01-06 Core Sheet Models + 07-12 Bonus Variations',
    `# Export Pack: ${target}`,
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = filenameForTarget(target, 'obj');
  triggerDownload(blob, filename);
  return filename;
}
