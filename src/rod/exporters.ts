import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';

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

function buildCleanRodClone(sourceRoot: THREE.Group): THREE.Group {
  sourceRoot.updateMatrixWorld(true);
  const clone = sourceRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (obj.userData?.isEdgeOverlay || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) obj.parent?.remove(obj);
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);
  return clone;
}

export async function exportRodGLB(sourceRoot: THREE.Group): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanRodClone(sourceRoot);
  const filename = 'wooden-fishing-rod-lowpoly.glb';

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
          triggerDownload(blob, 'wooden-fishing-rod-lowpoly.gltf');
          resolve('wooden-fishing-rod-lowpoly.gltf');
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

export function exportRodOBJ(sourceRoot: THREE.Group): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanRodClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Wooden Fishing Rod — Low-Poly Roblox Game Asset',
    '# Parts: Wrapped Handle, Curved Wooden Shaft, Metallic Reel, 4 Guide Rings, Threaded Line',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = 'wooden-fishing-rod-lowpoly.obj';
  triggerDownload(blob, filename);
  return filename;
}
