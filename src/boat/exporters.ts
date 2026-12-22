import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { BoatExportTarget } from './types';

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
  wrapper.add(clone);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

const FILENAMES: Record<BoatExportTarget, string> = {
  full: 'wooden-small-boat-watercraft',
  motor: 'boat-outboard-motor-assembly',
};

export async function exportBoatGLB(
  sourceRoot: THREE.Object3D,
  target: BoatExportTarget
): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanClone(sourceRoot);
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

export function exportBoatOBJ(sourceRoot: THREE.Object3D, target: BoatExportTarget): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const label =
    target === 'full'
      ? 'Wooden Small Boat (Watercraft) — Full Utility Boat Assembly'
      : 'Standalone Low-Poly Outboard Motor & Propeller Assembly';
  const header = [
    `# ${label}`,
    '# Roblox Vehicle Specification Sheet — Low-Poly Watercraft Mesh',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = `${FILENAMES[target]}.obj`;
  triggerDownload(blob, filename);
  return filename;
}
