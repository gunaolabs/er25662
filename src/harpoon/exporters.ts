import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { HarpoonExportTarget } from './types';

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

function buildCleanClone(sourceRoot: THREE.Object3D, centerAtOrigin = true): THREE.Group {
  sourceRoot.updateMatrixWorld(true);
  const wrapper = new THREE.Group();
  const clone = sourceRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (obj.userData?.isEdgeOverlay || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) obj.parent?.remove(obj);

  if (centerAtOrigin) {
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
  }
  wrapper.add(clone);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

const FILENAMES: Record<HarpoonExportTarget, string> = {
  full: 'wooden-harpoon-gun-full',
  gun: 'wooden-harpoon-gun-body',
  harpoon: 'detachable-harpoon-spear',
};

export async function exportHarpoonGLB(
  sourceRoot: THREE.Object3D,
  target: HarpoonExportTarget
): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanClone(sourceRoot, true);
  const filename = `${FILENAMES[target]}.glb`;

  return new Promise((resolve, reject) => {
    exporter.parse(
      cleanClone,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          triggerDownload(blob, filename);
          resolve(filename);
        } else {
          const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
          triggerDownload(blob, `${FILENAMES[target]}.gltf`);
          resolve(`${FILENAMES[target]}.gltf`);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

export function exportHarpoonOBJ(
  sourceRoot: THREE.Object3D,
  target: HarpoonExportTarget
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot, true);
  const objText = exporter.parse(cleanClone);
  const label =
    target === 'full'
      ? 'Full Assembly (Gun + Detachable Harpoon Spear)'
      : target === 'gun'
        ? 'Harpoon Gun Body Only (Harpoon Detached)'
        : 'Standalone Detachable Barbed Harpoon Spear';
  const header = [
    `# Wooden Harpoon Gun — ${label}`,
    '# Low-Poly Roblox Game Asset',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = `${FILENAMES[target]}.obj`;
  triggerDownload(blob, filename);
  return filename;
}
