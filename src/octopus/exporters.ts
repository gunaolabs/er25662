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

/** Clones pure solid-color blocky meshes (stripping visual edge & guide line overlays) */
function buildCleanOctopusClone(sourceRoot: THREE.Group): THREE.Group {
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

export async function exportOctopusGLB(sourceRoot: THREE.Group): Promise<string> {
  const exporter = new GLTFExporter();
  const cleanClone = buildCleanOctopusClone(sourceRoot);
  const filename = 'giant-octopus-blocky.glb';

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
          triggerDownload(blob, 'giant-octopus-blocky.gltf');
          resolve('giant-octopus-blocky.gltf');
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}

export function exportOctopusOBJ(sourceRoot: THREE.Group): string {
  const exporter = new OBJExporter();
  const cleanClone = buildCleanOctopusClone(sourceRoot);
  const objText = exporter.parse(cleanClone);
  const header = [
    '# Giant Octopus — Roblox Blocky Creature Mesh (Pure Solid-Color Geometry, Zero Image Textures)',
    '# Scale: 1 Stud = 0.145 units | Total Width: ~56 Studs',
    '',
  ].join('\n');
  const blob = new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
  const filename = 'giant-octopus-blocky.obj';
  triggerDownload(blob, filename);
  return filename;
}
