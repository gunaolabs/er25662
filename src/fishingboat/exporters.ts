import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { FishingBoatExportTarget } from './types';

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
    if (
      obj.userData?.isEdgeOverlay ||
      obj.userData?.excludeFromExport ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Line
    ) {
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

const FILENAMES: Record<FishingBoatExportTarget, string> = {
  full: 'small-fishing-boat-iron',
  wheelhouse: 'fishing-boat-wheelhouse-cabin',
  gear: 'fishing-boat-winch-rods-cooler',
};

export async function exportFishingBoatGLB(
  sourceRoot: THREE.Object3D,
  target: FishingBoatExportTarget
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

export function exportFishingBoatOBJ(
  sourceRoot: THREE.Object3D,
  target: FishingBoatExportTarget
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const label =
    target === 'full'
      ? 'Small Fishing Boat (Iron) — Full Commercial Trawler Watercraft Assembly'
      : target === 'wheelhouse'
        ? 'Fishing Boat Compact Wheelhouse, Short Mast, Spotlight & Exhaust Stack'
        : 'Fishing Boat Deck Equipment Pack (Side Net Winch, Dual Rods, Cooler & Tackle Crate)';
  const header = [
    `# ${label}`,
    '# Roblox Vehicle Specification Sheet — Low-Poly Iron Fishing Boat',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = `${FILENAMES[target]}.obj`;
  triggerDownload(blob, filename);
  return filename;
}
