import * as THREE from 'three';
import type {
  CharacterPreset,
  GeometryData,
  MeshObjectData,
  MeshStats,
  PrimitiveType,
  Vec3Tuple,
} from './types';
import {
  buildQuadBox,
  buildQuadCapsule,
  buildQuadCone,
  buildQuadCylinder,
  buildQuadLathe,
  buildQuadPlane,
  buildQuadSphere,
  buildQuadTorus,
  catmullClarkSubdivide,
  computeVertexNormals,
  edgeKeyOf,
  ensureFaces,
  finalizeGeometry,
  mergePolygonParts,
  round4,
  transformGeometryData,
} from './topology';

let _uidCounter = 1;
export function generateStudioId(prefix: string): string {
  _uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${_uidCounter}`;
}

export function roundCoord(n: number): number {
  return round4(n);
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [round4(c.r), round4(c.g), round4(c.b)];
}

/**
 * Convert a Three.js BufferGeometry into serializable quad-aware GeometryData.
 */
export function geometryToData(
  geom: THREE.BufferGeometry,
  options?: { flatShading?: boolean; colorHex?: string }
): GeometryData {
  const posAttr = geom.getAttribute('position');
  const positions: number[] = [];
  for (let i = 0; i < posAttr.count; i++) {
    positions.push(
      roundCoord(posAttr.getX(i)),
      roundCoord(posAttr.getY(i)),
      roundCoord(posAttr.getZ(i))
    );
  }

  const indices: number[] = [];
  const indexAttr = geom.getIndex();
  if (indexAttr) {
    for (let i = 0; i < indexAttr.count; i++) {
      indices.push(indexAttr.getX(i));
    }
  } else {
    for (let i = 0; i < posAttr.count; i++) {
      indices.push(i);
    }
  }

  const uvAttr = geom.getAttribute('uv');
  const uvs: number[] = [];
  if (uvAttr) {
    for (let i = 0; i < uvAttr.count; i++) {
      uvs.push(roundCoord(uvAttr.getX(i)), roundCoord(uvAttr.getY(i)));
    }
  }

  let colors: number[] | undefined;
  const colorAttr = geom.getAttribute('color');
  if (colorAttr) {
    colors = [];
    for (let i = 0; i < colorAttr.count; i++) {
      colors.push(
        roundCoord(colorAttr.getX(i)),
        roundCoord(colorAttr.getY(i)),
        roundCoord(colorAttr.getZ(i))
      );
    }
  } else if (options?.colorHex) {
    const rgb = hexToRgbTuple(options.colorHex);
    colors = [];
    for (let i = 0; i < posAttr.count; i++) {
      colors.push(rgb[0], rgb[1], rgb[2]);
    }
  }

  const raw: GeometryData = {
    positions,
    indices,
    uvs: uvs.length > 0 ? uvs : undefined,
    colors,
    flatShading: options?.flatShading ?? false,
  };
  return finalizeGeometry(positions, ensureFaces(raw), {
    uvs: raw.uvs,
    colors,
    flatShading: raw.flatShading,
  });
}

/**
 * Rebuild an indexed Three.js BufferGeometry from serializable GeometryData (for GLB export & helpers).
 */
export function dataToBufferGeometry(data: GeometryData): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(data.positions), 3)
  );
  geom.setIndex(new THREE.BufferAttribute(new Uint32Array(data.indices), 1));
  if (data.uvs && data.uvs.length === (data.positions.length / 3) * 2) {
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data.uvs), 2));
  }
  if (data.colors && data.colors.length === data.positions.length) {
    geom.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(data.colors), 3)
    );
  }
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Compute full Blender-style polygon topology metrics (verts, edges, faces, quads, triangles).
 */
export function computeMeshStats(data: GeometryData): MeshStats {
  const vertices = Math.floor(data.positions.length / 3);
  const faces = ensureFaces(data);
  const edgeSet = new Set<string>();
  let quads = 0;
  let triangles = 0;

  for (const f of faces) {
    if (f.length === 4) quads += 1;
    else if (f.length === 3) triangles += 1;
    const n = f.length;
    for (let i = 0; i < n; i++) {
      edgeSet.add(edgeKeyOf(f[i], f[(i + 1) % n]));
    }
  }

  return {
    vertices,
    edges: edgeSet.size,
    faces: faces.length,
    quads,
    triangles,
    triCountRendered: Math.floor(data.indices.length / 3),
  };
}

export function computeBoundingBox(
  data: GeometryData,
  offset: Vec3Tuple = [0, 0, 0],
  scale: Vec3Tuple = [1, 1, 1]
): { min: Vec3Tuple; max: Vec3Tuple; size: Vec3Tuple; center: Vec3Tuple } {
  if (data.positions.length < 3) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      size: [0, 0, 0],
      center: [0, 0, 0],
    };
  }
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const count = data.positions.length / 3;
  for (let i = 0; i < count; i++) {
    const x = data.positions[i * 3] * scale[0] + offset[0];
    const y = data.positions[i * 3 + 1] * scale[1] + offset[1];
    const z = data.positions[i * 3 + 2] * scale[2] + offset[2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
    center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
  };
}

/**
 * Create a clean welded quad-dominant primitive mesh grounded bottom-center at Y=0.
 */
export function createPrimitiveGeometryData(
  type: PrimitiveType,
  params: { size?: number; segments?: number } = {}
): GeometryData {
  const size = params.size ?? 1;
  const seg = Math.max(4, Math.min(36, Math.round(params.segments ?? 12)));

  switch (type) {
    case 'cube': {
      const boxSeg = Math.max(1, Math.min(6, Math.round(seg / 6)));
      return transformGeometryData(buildQuadBox(size, size, size, boxSeg, boxSeg, boxSeg, true), {
        translate: [0, size / 2, 0],
      });
    }
    case 'sphere': {
      // 100% pure-quad cube-sphere (zero pole pinching!)
      const r = size * 0.55;
      const perFace = Math.max(2, Math.min(8, Math.round(seg / 3)));
      return transformGeometryData(buildQuadSphere(r, perFace), {
        translate: [0, r, 0],
      });
    }
    case 'cylinder': {
      const h = size * 1.4;
      const r = size * 0.4;
      return transformGeometryData(buildQuadCylinder(r, r, h, seg, 3, true), {
        translate: [0, h / 2, 0],
      });
    }
    case 'cone': {
      const h = size * 1.5;
      const r = size * 0.5;
      return transformGeometryData(buildQuadCone(r, h, seg, 3), {
        translate: [0, h / 2, 0],
      });
    }
    case 'torus': {
      const r = size * 0.5;
      const tube = size * 0.18;
      return transformGeometryData(
        buildQuadTorus(r, tube, seg, Math.max(6, Math.round(seg * 0.65))),
        { translate: [0, tube, 0] }
      );
    }
    case 'capsule': {
      const r = size * 0.3;
      const len = size * 0.9;
      return transformGeometryData(buildQuadCapsule(r, len, 3, seg), {
        translate: [0, len / 2 + r, 0],
      });
    }
    case 'plane': {
      const pSeg = Math.max(2, Math.min(12, Math.round(seg / 2)));
      return buildQuadPlane(size * 2, size * 2, pSeg, pSeg);
    }
  }
}

/**
 * Clean quad-dominant Studio Mannequin character grounded flush at Y=0.
 * Built with cube-spheres (zero poles), welded lathe torso, and extra joint loops
 * aligned to the 15-bone ~24° A-pose humanoid skeleton for smooth bending.
 */
export function buildMannequinGeometry(): GeometryData {
  const body = hexToRgbTuple('#c4b7a7');
  const joint = hexToRgbTuple('#3b4049');
  const accent = hexToRgbTuple('#d97828');
  const boot = hexToRgbTuple('#464a54');
  const visor = hexToRgbTuple('#1f242e');

  const parts: GeometryData[] = [];

  // Pelvis / Hips block (clean quad lathe)
  parts.push(
    transformGeometryData(
      buildQuadLathe(
        [
          [0.125, -0.09],
          [0.155, -0.02],
          [0.16, 0.09],
        ],
        12,
        true
      ),
      { scale: [1.24, 1, 0.84], translate: [0, 0.94, 0], color: joint }
    )
  );

  // Abdomen / Waist (tapered inside chest bottom for clean overlap)
  parts.push(
    transformGeometryData(buildQuadCylinder(0.142, 0.136, 0.21, 16, 2, true), {
      scale: [1.06, 1, 0.7],
      translate: [0, 1.125, 0],
      color: body,
    })
  );

  // Sculpted Chest / Torso (16 radial segments matching abdomen cleanly)
  parts.push(
    transformGeometryData(
      buildQuadLathe(
        [
          [0.146, 0],
          [0.188, 0.07],
          [0.222, 0.16],
          [0.228, 0.25],
          [0.195, 0.32],
          [0.145, 0.36],
          [0.088, 0.37],
        ],
        16,
        true
      ),
      { scale: [1.12, 1, 0.74], translate: [0, 1.19, 0], color: body }
    )
  );

  // Chest core emblem plate (2x1 clean quads)
  parts.push(
    transformGeometryData(buildQuadBox(0.16, 0.08, 0.036, 2, 1, 1, true), {
      translate: [0, 1.39, 0.161],
      color: accent,
    })
  );

  // Neck
  parts.push(
    transformGeometryData(buildQuadCylinder(0.056, 0.07, 0.12, 10, 2, true), {
      translate: [0, 1.58, 0],
      color: joint,
    })
  );

  // Sculpted Head — 100% pure-quad cube-sphere (zero pole pinching!)
  parts.push(
    transformGeometryData(buildQuadSphere(0.138, 4), {
      scale: [0.88, 1.12, 0.96],
      translate: [0, 1.75, 0.01],
      color: body,
    })
  );

  // Sleek curved quad visor projected flush onto the ellipsoid head surface
  const rawVisor = buildQuadBox(1, 0.048, 0.02, 8, 1, 1, false);
  const vPositions = [...rawVisor.positions];
  const rxHead = 0.138 * 0.88;
  const ryHead = 0.138 * 1.12;
  const rzHead = 0.138 * 0.96;
  for (let i = 0; i < vPositions.length / 3; i++) {
    const u = vPositions[i * 3]; // -0.5 .. +0.5
    const y = vPositions[i * 3 + 1]; // -0.024 .. +0.024
    const tDepth = (vPositions[i * 3 + 2] + 0.01) / 0.02; // 0 (inner) .. 1 (outer)
    const dy = (y + 0.01) / ryHead;
    const ringScale = Math.sqrt(Math.max(0.25, 1 - dy * dy));
    // Inner face sits slightly inside the skull (-0.008) so zero gaps appear;
    // outer face sits cleanly proud (+0.009) like a fitted visor band.
    const radialOffset = -0.008 + tDepth * 0.017;
    const theta = u * 1.38;
    const x = Math.sin(theta) * (rxHead * ringScale + radialOffset);
    const z = Math.cos(theta) * (rzHead * ringScale + radialOffset);
    vPositions[i * 3] = round4(x);
    vPositions[i * 3 + 1] = round4(y);
    vPositions[i * 3 + 2] = round4(z);
  }
  parts.push(
    transformGeometryData({ ...rawVisor, positions: vPositions }, {
      translate: [0, 1.76, 0.01],
      color: visor,
    })
  );

  // Collar / Shoulder crest (100% pure-quad torus)
  parts.push(
    transformGeometryData(buildQuadTorus(0.105, 0.025, 14, 6), {
      scale: [1.2, 1, 0.95],
      translate: [0, 1.54, 0],
      color: joint,
    })
  );

  // Symmetric A-pose Arms (~24 deg away from hips for zero hip-stretch) & Legs
  for (const side of [-1, 1]) {
    // Shoulder pauldron (quad cube-sphere)
    parts.push(
      transformGeometryData(buildQuadSphere(0.09, 3), {
        scale: [1.05, 0.92, 0.92],
        translate: [side * 0.285, 1.46, 0],
        color: accent,
      })
    );

    // Upper arm (extra mid loop for clean elbow/shoulder bends)
    parts.push(
      transformGeometryData(buildQuadCapsule(0.055, 0.21, 2, 10), {
        rotateEuler: [0, 0, side * 0.36],
        translate: [side * 0.355, 1.31, 0],
        color: body,
      })
    );

    // Elbow joint ball (quad cube-sphere)
    parts.push(
      transformGeometryData(buildQuadSphere(0.05, 2), {
        translate: [side * 0.415, 1.17, 0],
        color: joint,
      })
    );

    // Forearm
    parts.push(
      transformGeometryData(buildQuadCylinder(0.044, 0.054, 0.25, 10, 3, true), {
        rotateEuler: [0, 0, side * 0.32],
        translate: [side * 0.465, 1.03, 0.01],
        color: body,
      })
    );

    // Hand (bevel-ready quad box)
    parts.push(
      transformGeometryData(buildQuadBox(0.068, 0.1, 0.08, 1, 2, 1, false), {
        rotateEuler: [0, 0, side * 0.26],
        translate: [side * 0.515, 0.875, 0.02],
        color: joint,
      })
    );

    // Hip socket
    parts.push(
      transformGeometryData(buildQuadSphere(0.072, 2), {
        translate: [side * 0.115, 0.85, 0],
        color: joint,
      })
    );

    // Thigh (upper leg with 4 clean vertical loops)
    parts.push(
      transformGeometryData(buildQuadCylinder(0.082, 0.064, 0.36, 10, 3, true), {
        translate: [side * 0.12, 0.67, 0],
        color: body,
      })
    );

    // Knee cap
    parts.push(
      transformGeometryData(buildQuadSphere(0.058, 2), {
        translate: [side * 0.12, 0.47, 0.01],
        color: joint,
      })
    );

    // Shin (lower leg)
    parts.push(
      transformGeometryData(buildQuadCylinder(0.06, 0.048, 0.35, 10, 3, true), {
        translate: [side * 0.12, 0.28, -0.01],
        color: body,
      })
    );

    // Boot / Foot (flush at Y=0!)
    parts.push(
      transformGeometryData(buildQuadBox(0.11, 0.09, 0.23, 2, 1, 2, false), {
        translate: [side * 0.12, 0.045, 0.05],
        color: boot,
      })
    );

    // Toe accent block
    parts.push(
      transformGeometryData(buildQuadCylinder(0.054, 0.058, 0.055, 8, 1, true), {
        scale: [0.95, 1, 1.08],
        translate: [side * 0.12, 0.0275, 0.132],
        color: joint,
      })
    );
  }

  return mergePolygonParts(parts, false);
}

/**
 * Clean quad-dominant Armored Mecha Bot preset (95%+ quads).
 */
export function buildMechaGeometry(): GeometryData {
  const armor = hexToRgbTuple('#8f98a6');
  const dark = hexToRgbTuple('#2f343d');
  const accent = hexToRgbTuple('#d97828');
  const parts: GeometryData[] = [];

  parts.push(
    transformGeometryData(buildQuadBox(0.38, 0.2, 0.28, 2, 1, 2, true), {
      translate: [0, 0.9, 0],
      color: dark,
    })
  );
  parts.push(
    transformGeometryData(buildQuadBox(0.56, 0.48, 0.36, 3, 2, 2, true), {
      translate: [0, 1.26, 0],
      color: armor,
    })
  );
  parts.push(
    transformGeometryData(buildQuadCylinder(0.09, 0.09, 0.08, 10, 1, true), {
      rotateEuler: [Math.PI / 2, 0, 0],
      translate: [0, 1.3, 0.18],
      color: accent,
    })
  );
  parts.push(
    transformGeometryData(buildQuadBox(0.24, 0.2, 0.24, 2, 1, 2, true), {
      translate: [0, 1.63, 0.02],
      color: armor,
    })
  );
  parts.push(
    transformGeometryData(buildQuadBox(0.18, 0.06, 0.06, 2, 1, 1, true), {
      translate: [0, 1.65, 0.14],
      color: accent,
    })
  );

  for (const side of [-1, 1]) {
    parts.push(
      transformGeometryData(buildQuadBox(0.22, 0.22, 0.28, 2, 1, 2, true), {
        translate: [side * 0.39, 1.44, 0],
        color: accent,
      })
    );
    parts.push(
      transformGeometryData(buildQuadBox(0.14, 0.32, 0.14, 1, 2, 1, true), {
        translate: [side * 0.4, 1.18, 0],
        color: dark,
      })
    );
    parts.push(
      transformGeometryData(buildQuadBox(0.17, 0.34, 0.18, 1, 2, 1, true), {
        translate: [side * 0.4, 0.86, 0.02],
        color: armor,
      })
    );
    parts.push(
      transformGeometryData(buildQuadBox(0.18, 0.38, 0.2, 1, 2, 1, true), {
        translate: [side * 0.15, 0.64, 0],
        color: armor,
      })
    );
    parts.push(
      transformGeometryData(buildQuadBox(0.2, 0.36, 0.22, 1, 2, 1, true), {
        translate: [side * 0.15, 0.28, 0],
        color: dark,
      })
    );
    parts.push(
      transformGeometryData(buildQuadBox(0.22, 0.1, 0.32, 2, 1, 2, true), {
        translate: [side * 0.15, 0.05, 0.05],
        color: armor,
      })
    );
  }

  return mergePolygonParts(parts, true);
}

/**
 * Clean quad-dominant 4-legged Quadruped creature preset.
 */
export function buildQuadrupedGeometry(): GeometryData {
  const coat = hexToRgbTuple('#b9936c');
  const dark = hexToRgbTuple('#5a4636');
  const accent = hexToRgbTuple('#d97828');
  const parts: GeometryData[] = [];

  parts.push(
    transformGeometryData(buildQuadCapsule(0.21, 0.62, 3, 12), {
      rotateEuler: [Math.PI / 2, 0, 0],
      translate: [0, 0.62, 0],
      color: coat,
    })
  );
  parts.push(
    transformGeometryData(buildQuadTorus(0.19, 0.035, 14, 6), {
      rotateEuler: [Math.PI / 2, 0, 0],
      translate: [0, 0.68, 0.36],
      color: accent,
    })
  );
  parts.push(
    transformGeometryData(buildQuadCylinder(0.11, 0.15, 0.28, 10, 2, true), {
      rotateEuler: [0.45, 0, 0],
      translate: [0, 0.78, 0.44],
      color: coat,
    })
  );
  parts.push(
    transformGeometryData(buildQuadBox(0.22, 0.18, 0.28, 2, 1, 2, false), {
      translate: [0, 0.9, 0.56],
      color: coat,
    })
  );
  parts.push(
    transformGeometryData(buildQuadBox(0.12, 0.1, 0.18, 1, 1, 1, false), {
      translate: [0, 0.87, 0.75],
      color: dark,
    })
  );

  for (const side of [-1, 1]) {
    parts.push(
      transformGeometryData(buildQuadCone(0.055, 0.14, 6, 2), {
        translate: [side * 0.08, 1.03, 0.51],
        color: dark,
      })
    );
  }

  parts.push(
    transformGeometryData(buildQuadCylinder(0.03, 0.06, 0.4, 8, 2, true), {
      rotateEuler: [-0.9, 0, 0],
      translate: [0, 0.75, -0.58],
      color: dark,
    })
  );

  for (const z of [0.3, -0.3]) {
    for (const side of [-1, 1]) {
      parts.push(
        transformGeometryData(buildQuadCylinder(0.068, 0.05, 0.3, 8, 2, true), {
          translate: [side * 0.16, 0.42, z],
          color: coat,
        })
      );
      parts.push(
        transformGeometryData(buildQuadCylinder(0.046, 0.04, 0.26, 8, 2, true), {
          translate: [side * 0.16, 0.18, z],
          color: dark,
        })
      );
      parts.push(
        transformGeometryData(buildQuadBox(0.095, 0.065, 0.14, 1, 1, 1, false), {
          translate: [side * 0.16, 0.0325, z + 0.03],
          color: dark,
        })
      );
    }
  }

  return mergePolygonParts(parts, false);
}

export function buildCharacterGeometry(preset: CharacterPreset): GeometryData {
  switch (preset) {
    case 'mannequin':
      return buildMannequinGeometry();
    case 'mecha':
      return buildMechaGeometry();
    case 'quadruped':
      return buildQuadrupedGeometry();
  }
}

export function createPrimitiveMesh(
  type: PrimitiveType,
  name?: string,
  offset: Vec3Tuple = [0, 0, 0]
): MeshObjectData {
  const defaultName =
    name ?? `${type.charAt(0).toUpperCase()}${type.slice(1)}`;
  return {
    id: generateStudioId('mesh'),
    name: defaultName,
    primitive: type,
    visible: true,
    position: offset,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    geometry: createPrimitiveGeometryData(type, { size: 1, segments: 12 }),
    material: {
      color: '#c9b8a7',
      roughness: 0.62,
      metalness: 0.08,
    },
    params: { size: 1, segments: 12 },
  };
}

/**
 * Quad-preserving Catmull-Clark Subdivision Surface.
 * Produces 100% pure quads on every face, smoothly refining silhouettes like Blender's Subsurf modifier.
 */
export function subdivideGeometry(
  data: GeometryData,
  _smoothFactor = 0.28
): GeometryData {
  return catmullClarkSubdivide(data);
}

export function extrudeTopCap(data: GeometryData, amount = 0.28): GeometryData {
  const bounds = computeBoundingBox(data);
  const threshold = bounds.max[1] - Math.max(0.05, bounds.size[1] * 0.12);
  const positions = [...data.positions];
  const vCount = Math.floor(positions.length / 3);
  for (let i = 0; i < vCount; i++) {
    if (positions[i * 3 + 1] >= threshold) {
      positions[i * 3 + 1] = roundCoord(positions[i * 3 + 1] + amount);
    }
  }
  return { ...data, positions, faces: ensureFaces(data) };
}

export function moveVertexProportional(
  data: GeometryData,
  vertexIndex: number,
  newPos: Vec3Tuple,
  brushRadius = 0
): GeometryData {
  const positions = [...data.positions];
  const vCount = Math.floor(positions.length / 3);
  if (vertexIndex < 0 || vertexIndex >= vCount) return data;

  const oldX = positions[vertexIndex * 3];
  const oldY = positions[vertexIndex * 3 + 1];
  const oldZ = positions[vertexIndex * 3 + 2];
  const dx = newPos[0] - oldX;
  const dy = newPos[1] - oldY;
  const dz = newPos[2] - oldZ;

  positions[vertexIndex * 3] = roundCoord(newPos[0]);
  positions[vertexIndex * 3 + 1] = roundCoord(newPos[1]);
  positions[vertexIndex * 3 + 2] = roundCoord(newPos[2]);

  if (brushRadius > 0.001) {
    const r2 = brushRadius * brushRadius;
    for (let i = 0; i < vCount; i++) {
      if (i === vertexIndex) continue;
      const vx = data.positions[i * 3];
      const vy = data.positions[i * 3 + 1];
      const vz = data.positions[i * 3 + 2];
      const distSq =
        (vx - oldX) * (vx - oldX) +
        (vy - oldY) * (vy - oldY) +
        (vz - oldZ) * (vz - oldZ);
      if (distSq < r2) {
        const t = 1 - Math.sqrt(distSq) / brushRadius;
        const w = t * t * (3 - 2 * t);
        positions[i * 3] = roundCoord(vx + dx * w);
        positions[i * 3 + 1] = roundCoord(vy + dy * w);
        positions[i * 3 + 2] = roundCoord(vz + dz * w);
      }
    }
  }

  return { ...data, positions, faces: ensureFaces(data) };
}

export function deformGeometry(
  data: GeometryData,
  op: 'taper' | 'twist' | 'inflate' | 'mirrorX',
  amount: number
): GeometryData {
  if (op === 'mirrorX') {
    return mirrorGeometryX(data);
  }
  const faces = ensureFaces(data);
  const bounds = computeBoundingBox(data);
  const minY = bounds.min[1];
  const height = Math.max(0.001, bounds.size[1]);
  const positions = [...data.positions];
  const vCount = Math.floor(positions.length / 3);

  if (op === 'inflate') {
    const normals = computeVertexNormals(positions, faces);
    for (let i = 0; i < vCount; i++) {
      positions[i * 3] = roundCoord(positions[i * 3] + normals[i * 3] * amount);
      positions[i * 3 + 1] = roundCoord(positions[i * 3 + 1] + normals[i * 3 + 1] * amount);
      positions[i * 3 + 2] = roundCoord(positions[i * 3 + 2] + normals[i * 3 + 2] * amount);
    }
    return { ...data, positions, faces };
  }

  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = (y - minY) / height;

    if (op === 'taper') {
      const factor = Math.max(0.15, 1 + amount * (ny - 0.5));
      positions[i * 3] = roundCoord(x * factor);
      positions[i * 3 + 2] = roundCoord(z * factor);
    } else if (op === 'twist') {
      const angle = amount * ny;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      positions[i * 3] = roundCoord(x * cos - z * sin);
      positions[i * 3 + 2] = roundCoord(x * sin + z * cos);
    }
  }

  return { ...data, positions, faces };
}

/**
 * Quad-preserving X mirror: duplicates mesh vertices and reverses polygon winding.
 */
export function mirrorGeometryX(data: GeometryData): GeometryData {
  const faces = ensureFaces(data);
  const vCount = Math.floor(data.positions.length / 3);
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  for (let i = 0; i < vCount; i++) {
    positions.push(
      roundCoord(-data.positions[i * 3]),
      data.positions[i * 3 + 1],
      data.positions[i * 3 + 2]
    );
    if (uvs) uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
    if (colors) colors.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
  }

  const nextFaces = faces.map((f) => [...f]);
  for (const f of faces) {
    nextFaces.push([...f].reverse().map((idx) => idx + vCount));
  }

  return finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading });
}

/**
 * Merge multiple MeshObjectData entries into one world-space MeshObjectData preserving quad faces.
 */
export function mergeMeshes(meshes: MeshObjectData[], name = 'Merged Mesh'): MeshObjectData {
  const positions: number[] = [];
  const faces: number[][] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const v = new THREE.Vector3();

  let offset = 0;
  for (const m of meshes) {
    euler.set(m.rotation[0], m.rotation[1], m.rotation[2]);
    quat.setFromEuler(euler);
    pos.set(m.position[0], m.position[1], m.position[2]);
    scl.set(m.scale[0], m.scale[1], m.scale[2]);
    mat.compose(pos, quat, scl);

    const c = new THREE.Color(m.material.color);
    const vCount = Math.floor(m.geometry.positions.length / 3);
    for (let i = 0; i < vCount; i++) {
      v.set(
        m.geometry.positions[i * 3],
        m.geometry.positions[i * 3 + 1],
        m.geometry.positions[i * 3 + 2]
      ).applyMatrix4(mat);
      positions.push(roundCoord(v.x), roundCoord(v.y), roundCoord(v.z));

      if (m.geometry.uvs && m.geometry.uvs.length >= (i + 1) * 2) {
        uvs.push(m.geometry.uvs[i * 2], m.geometry.uvs[i * 2 + 1]);
      } else {
        uvs.push(0, 0);
      }

      if (m.geometry.colors && m.geometry.colors.length >= (i + 1) * 3) {
        colors.push(
          m.geometry.colors[i * 3],
          m.geometry.colors[i * 3 + 1],
          m.geometry.colors[i * 3 + 2]
        );
      } else {
        colors.push(roundCoord(c.r), roundCoord(c.g), roundCoord(c.b));
      }
    }

    for (const f of ensureFaces(m.geometry)) {
      faces.push(f.map((idx) => idx + offset));
    }
    offset += vCount;
  }

  return {
    id: generateStudioId('mesh'),
    name,
    primitive: 'custom',
    visible: true,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    geometry: finalizeGeometry(positions, faces, { uvs, colors, flatShading: false }),
    material: {
      color: '#ffffff',
      roughness: 0.55,
      metalness: 0.18,
    },
  };
}
