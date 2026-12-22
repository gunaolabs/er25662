import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { MercusuarExportTarget } from './types';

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
      obj instanceof THREE.Line ||
      obj instanceof THREE.Light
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

const FILENAMES: Record<MercusuarExportTarget, string> = {
  complete: 'mercusuar-lighthouse-complete',
  tower: 'mercusuar-lighthouse-tower',
  lantern: 'mercusuar-lantern-room',
};

export async function exportMercusuarGLB(
  sourceRoot: THREE.Object3D,
  target: MercusuarExportTarget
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
      { binary: true, onlyVisible: false }
    );
  });
}

export function exportMercusuarOBJ(
  sourceRoot: THREE.Object3D,
  target: MercusuarExportTarget
): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const label =
    target === 'complete'
      ? 'Mercusuar Tower (Lighthouse) — Complete Coastal Landmark (Tower, Cliff, Dock & Waterbase)'
      : target === 'tower'
        ? 'Mercusuar Tower (Lighthouse) — Standalone 84-Stud Octagonal Lighthouse Tower'
        : 'Mercusuar Tower — Watch Room, Glass Lantern Drum, Rotating Fresnel Beacon & Red Dome';
  const header = [
    `# ${label}`,
    '# Roblox Building Specification Sheet — 640 Bricks · 84 Studs Tall · 4 Interior Levels',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = `${FILENAMES[target]}.obj`;
  triggerDownload(blob, filename);
  return filename;
}
