import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { SeaRockPackExportTarget } from './types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getBaseFilename(target: SeaRockPackExportTarget): string {
  if (target === 'core6') return 'blocky-sea-rocks-core-6-pack';
  if (target === 'bonus6') return 'blocky-sea-rocks-variations-6-pack';
  return 'blocky-sea-rocks-complete-12-pack';
}

function prepareCleanExportClone(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);

  const toRemove: THREE.Object3D[] = [];
  clone.traverse((child) => {
    if (child.userData?.excludeFromExport) {
      toRemove.push(child);
      return;
    }
    if (child instanceof THREE.Mesh) {
      const mat = child.material;
      if (Array.isArray(mat)) {
        child.material = mat.map((m) => {
          const mc = m.clone();
          mc.transparent = false;
          mc.opacity = 1;
          mc.depthWrite = true;
          return mc;
        });
      } else if (mat) {
        const mc = mat.clone();
        mc.transparent = false;
        mc.opacity = 1;
        mc.depthWrite = true;
        child.material = mc;
      }
    }
  });

  for (const node of toRemove) {
    node.parent?.remove(node);
  }

  clone.updateMatrixWorld(true);
  return clone;
}

export async function exportSeaRockPackGLB(
  sourceRoot: THREE.Object3D,
  target: SeaRockPackExportTarget = 'full'
): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanRoot = prepareCleanExportClone(sourceRoot);
  const filename = `${getBaseFilename(target)}.glb`;

  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      cleanRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });

  triggerDownload(new Blob([glbBuffer], { type: 'model/gltf-binary' }), filename);
  return filename;
}

export function exportSeaRockPackOBJ(
  sourceRoot: THREE.Object3D,
  target: SeaRockPackExportTarget = 'full'
): string {
  const exporter = new OBJExporter();
  const cleanRoot = prepareCleanExportClone(sourceRoot);
  const filename = `${getBaseFilename(target)}.obj`;
  const objText = exporter.parse(cleanRoot);

  triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), filename);
  return filename;
}
