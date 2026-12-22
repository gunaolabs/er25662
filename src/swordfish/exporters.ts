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

/**
 * Clones only real meshes (excluding helper edge overlays) into a clean export scene
 * so exported GLB/OBJ files are game-engine ready for Blender, Roblox, or Blockbench.
 */
function buildCleanExportClone(sourceRoot: THREE.Group): THREE.Group {
  sourceRoot.updateMatrixWorld(true);
  const clone = sourceRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];

  clone.traverse((obj) => {
    if (obj.userData?.isEdgeOverlay || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.parent?.remove(obj);
  }
  // Reset elevation offset so the exported model sits centered cleanly at origin
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);
  return clone;
}

export async function exportSwordfishGLB(sourceRoot: THREE.Group): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanExportClone(sourceRoot);
  const filename = 'giant-swordfish-titan.glb';

  return new Promise((resolve, reject) => {
    exporter.parse(
      cleanClone,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          triggerDownload(blob, filename);
          resolve(filename);
        } else {
          const json = JSON.stringify(result, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          triggerDownload(blob, 'giant-swordfish-titan.gltf');
          resolve('giant-swordfish-titan.gltf');
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

export function exportSwordfishOBJ(sourceRoot: THREE.Group): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanExportClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Giant Swordfish — Titan Series Blocky Mesh',
    '# UV-mapped to giant-swordfish-atlas.png (128x128 pixel grid / 512x512 nearest-neighbor PNG)',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = 'giant-swordfish-titan.obj';
  triggerDownload(blob, filename);
  return filename;
}

export function exportTextureAtlasPNG(canvas: HTMLCanvasElement): string {
  const filename = 'giant-swordfish-atlas.png';
  canvas.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, filename);
  }, 'image/png');
  return filename;
}
