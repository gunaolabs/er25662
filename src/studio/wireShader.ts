import * as THREE from 'three';
import type { GeometryData, SkinBinding, WireframeSettings } from './types';
import { computeFaceNormal, computeVertexNormals, ensureFaces, triangulateFaces } from './topology';

export interface WireframeRenderBuildResult {
  geometry: THREE.BufferGeometry;
  /** Maps every emitted triangle index (0 .. triCount-1) to its source polygon face index. */
  triToFace: number[];
  /** Non-indexed vertex count = triCount * 3. */
  triCount: number;
}

export interface WireframeShaderUniforms {
  uWireColor: { value: THREE.Vector3 };
  uWireOpacity: { value: number };
  uWireWidth: { value: number };
}

function hexToSrgbVec3(hex: string, target = new THREE.Vector3()): THREE.Vector3 {
  const clean = hex.replace('#', '');
  const n = clean.length === 6 ? parseInt(clean, 16) : 0x181c22;
  return target.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * Compute sRGB luminance of a hex color (0..1) so Auto wireframe ink always reads cleanly
 * against both dark obsidian armor and pale studio clay.
 */
export function resolveWireColor(
  settings: WireframeSettings,
  baseHex: string,
  hasVertexColors: boolean,
  target = new THREE.Vector3()
): THREE.Vector3 {
  if (settings.colorMode === 'dark') return hexToSrgbVec3('#14171c', target);
  if (settings.colorMode === 'light') return hexToSrgbVec3('#e5ebf3', target);
  if (settings.colorMode === 'accent') return hexToSrgbVec3('#e87d2f', target);

  // Auto mode: dark charcoal ink on light/multi-part clay surfaces, cool silver on dark materials
  if (hasVertexColors) {
    return hexToSrgbVec3('#1c2028', target);
  }
  const srgb = hexToSrgbVec3(baseHex || '#c9b8a7', new THREE.Vector3());
  const lum = 0.2126 * srgb.x + 0.7152 * srgb.y + 0.0722 * srgb.z;
  return lum < 0.36 ? hexToSrgbVec3('#dce4ef', target) : hexToSrgbVec3('#181c22', target);
}

/**
 * Expand polygon-based GeometryData into a non-indexed Three.js BufferGeometry carrying:
 * - position, normal (smooth or flat), uv
 * - optional color (or overrideColors for Weight Paint Heatmap)
 * - optional skinIndex / skinWeight (copied cleanly per corner so SkinnedMesh deforms wireframes!)
 * - aBarycentric (vec3) & aEdgeMask (vec3) for crisp anti-aliased quad-clean wireframe rendering.
 */
export function buildWireframeRenderGeometry(
  data: GeometryData,
  options?: {
    skin?: SkinBinding;
    overrideColors?: Float32Array;
    forceFlat?: boolean;
  }
): WireframeRenderBuildResult {
  const faces = ensureFaces(data);
  const { indices, edgeMasks, triToFace } = triangulateFaces(faces);
  const triCount = Math.floor(indices.length / 3);
  const vTotal = triCount * 3;
  const flat = options?.forceFlat ?? data.flatShading;

  const positions = new Float32Array(vTotal * 3);
  const normals = new Float32Array(vTotal * 3);
  const uvs = new Float32Array(vTotal * 2);
  const bary = new Float32Array(vTotal * 3);
  const maskAttr = new Float32Array(vTotal * 3);

  const srcVCount = Math.floor(data.positions.length / 3);
  const hasUvs = Boolean(data.uvs && data.uvs.length === srcVCount * 2);
  const hasOverrideColors = Boolean(options?.overrideColors && options.overrideColors.length === srcVCount * 3);
  const hasVertColors = Boolean(data.colors && data.colors.length === srcVCount * 3);
  const colors = hasOverrideColors || hasVertColors ? new Float32Array(vTotal * 3) : null;

  const hasSkin = Boolean(
    options?.skin?.bound &&
      options.skin.skinIndices.length === srcVCount * 4 &&
      options.skin.skinWeights.length === srcVCount * 4
  );
  const skinIndices = hasSkin ? new Uint16Array(vTotal * 4) : null;
  const skinWeights = hasSkin ? new Float32Array(vTotal * 4) : null;

  const smoothNormals = !flat ? computeVertexNormals(data.positions, faces) : null;

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    const corners = [i0, i1, i2];

    const m0 = edgeMasks[t * 3];
    const m1 = edgeMasks[t * 3 + 1];
    const m2 = edgeMasks[t * 3 + 2];

    let fn: [number, number, number] | null = null;
    if (flat) {
      fn = computeFaceNormal(data.positions, corners);
    }

    for (let k = 0; k < 3; k++) {
      const src = corners[k];
      const dst = t * 3 + k;

      positions[dst * 3] = data.positions[src * 3];
      positions[dst * 3 + 1] = data.positions[src * 3 + 1];
      positions[dst * 3 + 2] = data.positions[src * 3 + 2];

      if (flat && fn) {
        normals[dst * 3] = fn[0];
        normals[dst * 3 + 1] = fn[1];
        normals[dst * 3 + 2] = fn[2];
      } else if (smoothNormals) {
        normals[dst * 3] = smoothNormals[src * 3];
        normals[dst * 3 + 1] = smoothNormals[src * 3 + 1];
        normals[dst * 3 + 2] = smoothNormals[src * 3 + 2];
      }

      if (hasUvs && data.uvs) {
        uvs[dst * 2] = data.uvs[src * 2];
        uvs[dst * 2 + 1] = data.uvs[src * 2 + 1];
      }

      if (colors) {
        if (hasOverrideColors && options?.overrideColors) {
          colors[dst * 3] = options.overrideColors[src * 3];
          colors[dst * 3 + 1] = options.overrideColors[src * 3 + 1];
          colors[dst * 3 + 2] = options.overrideColors[src * 3 + 2];
        } else if (data.colors) {
          colors[dst * 3] = data.colors[src * 3];
          colors[dst * 3 + 1] = data.colors[src * 3 + 1];
          colors[dst * 3 + 2] = data.colors[src * 3 + 2];
        }
      }

      if (skinIndices && skinWeights && options?.skin) {
        for (let w = 0; w < 4; w++) {
          skinIndices[dst * 4 + w] = options.skin.skinIndices[src * 4 + w];
          skinWeights[dst * 4 + w] = options.skin.skinWeights[src * 4 + w];
        }
      }

      // Corner barycentric coordinate
      bary[dst * 3] = k === 0 ? 1 : 0;
      bary[dst * 3 + 1] = k === 1 ? 1 : 0;
      bary[dst * 3 + 2] = k === 2 ? 1 : 0;

      // Same edge mask on all three corners of the triangle
      maskAttr[dst * 3] = m0;
      maskAttr[dst * 3 + 1] = m1;
      maskAttr[dst * 3 + 2] = m2;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('aBarycentric', new THREE.BufferAttribute(bary, 3));
  geom.setAttribute('aEdgeMask', new THREE.BufferAttribute(maskAttr, 3));
  if (colors) {
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  if (skinIndices && skinWeights) {
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return { geometry: geom, triToFace, triCount };
}

/**
 * Inject crisp screen-space anti-aliased quad wireframe overlay into a Three.js PBR or MatCap material.
 * Compatible with SkinnedMesh, shadows, vertex colors, and weight-paint heatmaps in ONE draw pass (zero z-fighting).
 */
export function applyQuadWireframeShader<
  T extends THREE.MeshStandardMaterial | THREE.MeshMatcapMaterial,
>(
  material: T,
  settings: WireframeSettings,
  baseHex: string,
  hasVertexColors: boolean,
  variantKey: string
): T {
  const uniforms: WireframeShaderUniforms = {
    uWireColor: { value: resolveWireColor(settings, baseHex, hasVertexColors) },
    uWireOpacity: { value: settings.enabled ? settings.opacity : 0 },
    uWireWidth: { value: settings.lineWidth },
  };
  material.userData.wireUniforms = uniforms;
  material.customProgramCacheKey = () => `forma3d_quad_wire_${variantKey}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWireColor = uniforms.uWireColor;
    shader.uniforms.uWireOpacity = uniforms.uWireOpacity;
    shader.uniforms.uWireWidth = uniforms.uWireWidth;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aBarycentric;
attribute vec3 aEdgeMask;
varying vec3 vBarycentric;
varying vec3 vEdgeMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vBarycentric = aBarycentric;
vEdgeMask = aEdgeMask;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uWireColor;
uniform float uWireOpacity;
uniform float uWireWidth;
varying vec3 vBarycentric;
varying vec3 vEdgeMask;`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uWireOpacity > 0.005) {
  vec3 b = vBarycentric + vEdgeMask * 2.0;
  vec3 d = max(fwidth(b), vec3(1e-5));
  vec3 a = smoothstep(vec3(0.0), d * max(0.55, uWireWidth), b);
  float minEdge = min(min(a.x, a.y), a.z);
  float wireFactor = (1.0 - minEdge) * uWireOpacity;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uWireColor, clamp(wireFactor, 0.0, 1.0));
}
#include <dithering_fragment>`
      );
  };

  return material;
}

/**
 * Fast live update for wireframe shader uniforms without recompiling shaders.
 */
export function updateQuadWireframeUniforms(
  material: THREE.Material | undefined,
  settings: WireframeSettings,
  baseHex: string,
  hasVertexColors: boolean
): void {
  const uniforms = material?.userData?.wireUniforms as WireframeShaderUniforms | undefined;
  if (!uniforms) return;
  resolveWireColor(settings, baseHex, hasVertexColors, uniforms.uWireColor.value);
  uniforms.uWireOpacity.value = settings.enabled ? settings.opacity : 0;
  uniforms.uWireWidth.value = settings.lineWidth;
}

/**
 * Build pure-polygon perimeter LineSegments geometry for "Wire" shading mode
 * (zero internal triangulation diagonals!).
 */
export function buildQuadWireLinesGeometry(
  data: GeometryData,
  options?: { skin?: SkinBinding }
): THREE.BufferGeometry {
  const faces = ensureFaces(data);
  const seen = new Set<string>();
  const linePos: number[] = [];
  const lineSkinIdx: number[] = [];
  const lineSkinWgt: number[] = [];

  const srcVCount = Math.floor(data.positions.length / 3);
  const hasSkin = Boolean(
    options?.skin?.bound &&
      options.skin.skinIndices.length === srcVCount * 4 &&
      options.skin.skinWeights.length === srcVCount * 4
  );

  const pushVert = (idx: number) => {
    linePos.push(
      data.positions[idx * 3],
      data.positions[idx * 3 + 1],
      data.positions[idx * 3 + 2]
    );
    if (hasSkin && options?.skin) {
      for (let w = 0; w < 4; w++) {
        lineSkinIdx.push(options.skin.skinIndices[idx * 4 + w]);
        lineSkinWgt.push(options.skin.skinWeights[idx * 4 + w]);
      }
    }
  };

  for (const f of faces) {
    const n = f.length;
    for (let i = 0; i < n; i++) {
      const u = f[i];
      const v = f[(i + 1) % n];
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pushVert(u);
      pushVert(v);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  if (hasSkin) {
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(lineSkinIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(lineSkinWgt, 4));
  }
  return geom;
}
