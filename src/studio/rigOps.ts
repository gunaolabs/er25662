import * as THREE from 'three';
import type {
  BoneData,
  BoneHandleEnd,
  GeometryData,
  IKChainData,
  SkinBinding,
  Vec3Tuple,
  WeightBrushMode,
} from './types';
import { computeBoundingBox, generateStudioId, roundCoord } from './meshOps';
import {
  buildAdjacency,
  computeVertexNormals,
  ensureFaces,
  round4,
} from './topology';

export interface BoneWorldSegment {
  boneId: string;
  boneIndex: number;
  head: Vec3Tuple;
  tail: Vec3Tuple;
}

/**
 * Compute world-space rest head & tail positions for every bone in the hierarchy.
 */
export function computeBoneRestSegments(bones: BoneData[]): BoneWorldSegment[] {
  const byId = new Map<string, BoneData>();
  bones.forEach((b) => byId.set(b.id, b));

  const headCache = new Map<string, Vec3Tuple>();

  const getHead = (id: string): Vec3Tuple => {
    const cached = headCache.get(id);
    if (cached) return cached;
    const bone = byId.get(id);
    if (!bone) return [0, 0, 0];
    if (!bone.parentId || !byId.has(bone.parentId)) {
      const p: Vec3Tuple = [...bone.restPosition];
      headCache.set(id, p);
      return p;
    }
    const parentHead = getHead(bone.parentId);
    const p: Vec3Tuple = [
      parentHead[0] + bone.restPosition[0],
      parentHead[1] + bone.restPosition[1],
      parentHead[2] + bone.restPosition[2],
    ];
    headCache.set(id, p);
    return p;
  };

  return bones.map((b, i) => {
    const head = getHead(b.id);
    const tail: Vec3Tuple = [
      head[0] + b.tailOffset[0],
      head[1] + b.tailOffset[1],
      head[2] + b.tailOffset[2],
    ];
    return {
      boneId: b.id,
      boneIndex: i,
      head,
      tail,
    };
  });
}

/**
 * Shortest Euclidean distance from point P to line segment AB, plus closest point.
 */
export function pointToSegmentClosest(
  p: Vec3Tuple,
  a: Vec3Tuple,
  b: Vec3Tuple
): { dist: number; closest: Vec3Tuple; t: number } {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    const dx = p[0] - a[0];
    const dy = p[1] - a[1];
    const dz = p[2] - a[2];
    return {
      dist: Math.sqrt(dx * dx + dy * dy + dz * dz),
      closest: [a[0], a[1], a[2]],
      t: 0,
    };
  }
  const apx = p[0] - a[0];
  const apy = p[1] - a[1];
  const apz = p[2] - a[2];
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));
  const cx = a[0] + abx * t;
  const cy = a[1] + aby * t;
  const cz = a[2] + abz * t;
  const dx = p[0] - cx;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  return {
    dist: Math.sqrt(dx * dx + dy * dy + dz * dz),
    closest: [cx, cy, cz],
    t,
  };
}

/**
 * Shortest Euclidean distance from point P to line segment AB.
 */
export function pointToSegmentDistance(p: Vec3Tuple, a: Vec3Tuple, b: Vec3Tuple): number {
  return pointToSegmentClosest(p, a, b).dist;
}

/**
 * Find the symmetric mirror partner bone index across X=0 (by naming convention or rest geometry).
 */
export function findMirroredBoneIndex(bones: BoneData[], boneIndex: number): number {
  if (boneIndex < 0 || boneIndex >= bones.length) return -1;
  const bone = bones[boneIndex];
  const name = bone.name;

  const swapPairs: [RegExp, string][] = [
    [/^Left/, 'Right'],
    [/^Right/, 'Left'],
    [/^FrontLeft/, 'FrontRight'],
    [/^FrontRight/, 'FrontLeft'],
    [/^BackLeft/, 'BackRight'],
    [/^BackRight/, 'BackLeft'],
    [/_L$/, '_R'],
    [/_R$/, '_L'],
    [/\.L$/, '.R'],
    [/\.R$/, '.L'],
  ];

  for (const [rx, rep] of swapPairs) {
    if (rx.test(name)) {
      const targetName = name.replace(rx, rep);
      const found = bones.findIndex((b) => b.name === targetName);
      if (found >= 0) return found;
    }
  }

  // Geometric fallback based on world rest segment midpoint
  const segs = computeBoneRestSegments(bones);
  const seg = segs[boneIndex];
  const mx = (seg.head[0] + seg.tail[0]) * 0.5;
  const my = (seg.head[1] + seg.tail[1]) * 0.5;
  const mz = (seg.head[2] + seg.tail[2]) * 0.5;
  if (Math.abs(mx) < 0.03) return boneIndex;

  let bestIdx = boneIndex;
  let bestDist = 0.08;
  for (let i = 0; i < segs.length; i++) {
    if (i === boneIndex) continue;
    const ox = (segs[i].head[0] + segs[i].tail[0]) * 0.5;
    const oy = (segs[i].head[1] + segs[i].tail[1]) * 0.5;
    const oz = (segs[i].head[2] + segs[i].tail[2]) * 0.5;
    const d = Math.hypot(ox + mx, oy - my, oz - mz);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Topology-Aware Bone-Heat Diffusion Auto-Weighting.
 *
 * 1. Builds mesh adjacency and connected-component islands from polygon faces.
 * 2. Computes per-vertex bone affinities using segment proximity, outward-normal visibility,
 *    geometric lateral separation, and island dominance (eliminating air-gap bleed between
 *    adjacent limbs/parts without relying on hardcoded humanoid coordinates).
 * 3. Runs iterative sparse Laplacian heat diffusion across connected mesh edges so weights
 *    flow smoothly along quad edge loops while never crossing empty air gaps.
 * 4. Keeps top 4 bone influences per vertex and normalizes strictly to 1.0.
 */
export function computeBoneHeatSkinWeights(
  geometry: GeometryData,
  bones: BoneData[],
  meshOffset: Vec3Tuple = [0, 0, 0],
  meshScale: Vec3Tuple = [1, 1, 1],
  falloff = 4.2,
  smoothing = 6
): SkinBinding {
  const vertexCount = Math.floor(geometry.positions.length / 3);
  const skinIndices = new Array<number>(vertexCount * 4).fill(0);
  const skinWeights = new Array<number>(vertexCount * 4).fill(0);

  if (bones.length === 0 || vertexCount === 0) {
    return {
      skinIndices,
      skinWeights,
      falloff,
      bound: false,
      method: 'heat',
      smoothing,
      weightsStale: false,
    };
  }

  const segments = computeBoneRestSegments(bones);
  const activeSegments =
    segments.length > 1
      ? segments.filter((_, idx) => !(idx === 0 && bones[idx].name.toLowerCase() === 'root'))
      : segments;

  const numBones = activeSegments.length;
  const faces = ensureFaces(geometry);
  const adj = buildAdjacency(faces);
  const vNormals = computeVertexNormals(geometry.positions, faces);

  // World-space vertex positions
  const worldPos = new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    worldPos[v * 3] = geometry.positions[v * 3] * meshScale[0] + meshOffset[0];
    worldPos[v * 3 + 1] = geometry.positions[v * 3 + 1] * meshScale[1] + meshOffset[1];
    worldPos[v * 3 + 2] = geometry.positions[v * 3 + 2] * meshScale[2] + meshOffset[2];
  }

  // Partition vertices into connected topological islands (for clean multi-part limb isolation)
  const islandOf = new Int32Array(vertexCount).fill(-1);
  const islands: number[][] = [];
  for (let v = 0; v < vertexCount; v++) {
    if (islandOf[v] !== -1) continue;
    const islandId = islands.length;
    const members: number[] = [v];
    islandOf[v] = islandId;
    const queue = [v];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const nbs = adj.vertToVerts.get(curr);
      if (!nbs) continue;
      for (const nb of nbs) {
        if (islandOf[nb] === -1) {
          islandOf[nb] = islandId;
          members.push(nb);
          queue.push(nb);
        }
      }
    }
    islands.push(members);
  }

  // Precompute per-bone midpoint X for purely geometric left/right separation
  const boneMidX = activeSegments.map((s) => (s.head[0] + s.tail[0]) * 0.5);

  // Per-island closest bone distance baseline (helps isolate distinct limbs/armor plates cleanly)
  const islandBoneMinDist: Float32Array[] = islands.map((members) => {
    const mins = new Float32Array(numBones).fill(Infinity);
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const v of members) {
      cx += worldPos[v * 3];
      cy += worldPos[v * 3 + 1];
      cz += worldPos[v * 3 + 2];
    }
    const n = Math.max(1, members.length);
    const centroid: Vec3Tuple = [cx / n, cy / n, cz / n];
    for (let bi = 0; bi < numBones; bi++) {
      const seg = activeSegments[bi];
      const dC = pointToSegmentDistance(centroid, seg.head, seg.tail);
      mins[bi] = dC;
      // Sample up to 32 vertices in the island to catch bones that pass through an elongated limb
      const stride = Math.max(1, Math.floor(members.length / 32));
      for (let m = 0; m < members.length; m += stride) {
        const v = members[m];
        const d = pointToSegmentDistance(
          [worldPos[v * 3], worldPos[v * 3 + 1], worldPos[v * 3 + 2]],
          seg.head,
          seg.tail
        );
        if (d < mins[bi]) mins[bi] = d;
      }
    }
    return mins;
  });

  // Compute seed weight matrix (vertexCount x numBones)
  const power = Math.max(1.8, Math.min(10, falloff));
  const epsilon = 0.014;
  const seedW = new Float32Array(vertexCount * numBones);

  for (let v = 0; v < vertexCount; v++) {
    const px = worldPos[v * 3];
    const py = worldPos[v * 3 + 1];
    const pz = worldPos[v * 3 + 2];
    const nx = vNormals[v * 3];
    const ny = vNormals[v * 3 + 1];
    const nz = vNormals[v * 3 + 2];
    const p: Vec3Tuple = [px, py, pz];

    const islId = islandOf[v];
    const islMins = islandBoneMinDist[islId];
    let bestIslandDist = Infinity;
    for (let bi = 0; bi < numBones; bi++) {
      if (islMins[bi] < bestIslandDist) bestIslandDist = islMins[bi];
    }

    let rowSum = 0;
    const base = v * numBones;
    for (let bi = 0; bi < numBones; bi++) {
      const seg = activeSegments[bi];
      const { dist, closest } = pointToSegmentClosest(p, seg.head, seg.tail);

      // 1. Outward surface visibility check: surfaces facing away from a bone across an air gap
      //    (like the outer ribcage facing away from an arm bone) receive a visibility penalty.
      const toVx = px - closest[0];
      const toVy = py - closest[1];
      const toVz = pz - closest[2];
      const toLen = Math.hypot(toVx, toVy, toVz) || 1;
      const facing = (toVx * nx + toVy * ny + toVz * nz) / toLen;
      const visibilityPenalty = facing < -0.15 ? 1.85 : facing < 0.05 ? 1.2 : 1.0;

      // 2. Geometric lateral hemisphere isolation (purely spatial, works on any rig)
      const bmx = boneMidX[bi];
      let lateralPenalty = 1.0;
      if (bmx > 0.07 && px < -0.03) lateralPenalty = 4.5;
      else if (bmx < -0.07 && px > 0.03) lateralPenalty = 4.5;

      // 3. Connected-island dominance: if this island clearly belongs to a closer bone,
      //    attenuate distant bones across air gaps (e.g., upper arm vs. ribs or pelvis).
      let islandPenalty = 1.0;
      if (islands.length > 1 && islMins[bi] > bestIslandDist + 0.14) {
        islandPenalty = 2.8;
      }

      const effDist = dist * visibilityPenalty * lateralPenalty * islandPenalty + epsilon;
      const w = 1 / Math.pow(effDist, power);
      seedW[base + bi] = w;
      rowSum += w;
    }

    if (rowSum > 1e-12) {
      for (let bi = 0; bi < numBones; bi++) {
        seedW[base + bi] /= rowSum;
      }
    }
  }

  // Iterative Laplacian Heat Diffusion over connected mesh edges: (I + λ L) W = W_seed
  const iters = Math.max(0, Math.min(20, Math.round(smoothing)));
  let curW = new Float32Array(seedW);
  let nextW = new Float32Array(vertexCount * numBones);
  const diffAlpha = 0.54; // balance between edge diffusion and local bone heat anchor

  // Pre-cache neighbor arrays for tight inner loop
  const neighborLists: number[][] = new Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    const nbs = adj.vertToVerts.get(v);
    neighborLists[v] = nbs ? Array.from(nbs) : [];
  }

  for (let it = 0; it < iters; it++) {
    for (let v = 0; v < vertexCount; v++) {
      const nbs = neighborLists[v];
      const base = v * numBones;
      if (nbs.length === 0) {
        for (let bi = 0; bi < numBones; bi++) nextW[base + bi] = curW[base + bi];
        continue;
      }
      const invN = 1 / nbs.length;
      for (let bi = 0; bi < numBones; bi++) {
        let nbAvg = 0;
        for (let k = 0; k < nbs.length; k++) {
          nbAvg += curW[nbs[k] * numBones + bi];
        }
        nbAvg *= invN;
        // Screened Poisson / heat equilibrium step
        nextW[base + bi] = (1 - diffAlpha) * seedW[base + bi] + diffAlpha * nbAvg;
      }
    }
    const tmp = curW;
    curW = nextW;
    nextW = tmp;
  }

  // Extract top 4 influences per vertex & normalize strictly to 1.0
  const topBuf: { boneIndex: number; weight: number }[] = new Array(numBones);
  for (let v = 0; v < vertexCount; v++) {
    const base = v * numBones;
    for (let bi = 0; bi < numBones; bi++) {
      topBuf[bi] = {
        boneIndex: activeSegments[bi].boneIndex,
        weight: curW[base + bi],
      };
    }
    topBuf.sort((a, b) => b.weight - a.weight);

    const kMax = Math.min(4, numBones);
    let sum = 0;
    for (let k = 0; k < kMax; k++) sum += topBuf[k].weight;
    if (sum <= 1e-10) sum = 1;

    for (let k = 0; k < 4; k++) {
      if (k < kMax && topBuf[k].weight > 1e-5) {
        skinIndices[v * 4 + k] = topBuf[k].boneIndex;
        skinWeights[v * 4 + k] = roundCoord(topBuf[k].weight / sum);
      } else {
        skinIndices[v * 4 + k] = 0;
        skinWeights[v * 4 + k] = 0;
      }
    }

    const roundedSum =
      skinWeights[v * 4] +
      skinWeights[v * 4 + 1] +
      skinWeights[v * 4 + 2] +
      skinWeights[v * 4 + 3];
    if (roundedSum > 0) {
      skinWeights[v * 4] = roundCoord(Math.max(0, skinWeights[v * 4] + (1 - roundedSum)));
    } else {
      skinIndices[v * 4] = activeSegments[0].boneIndex;
      skinWeights[v * 4] = 1;
    }
  }

  return {
    skinIndices,
    skinWeights,
    falloff: power,
    bound: true,
    method: 'heat',
    smoothing: iters,
    weightsStale: false,
  };
}

/**
 * Automatic skinning entry point (defaults to Topology-Aware Bone-Heat Diffusion).
 */
export function computeAutoSkinWeights(
  geometry: GeometryData,
  bones: BoneData[],
  meshOffset: Vec3Tuple = [0, 0, 0],
  meshScale: Vec3Tuple = [1, 1, 1],
  falloff = 4.2,
  options?: { method?: 'heat' | 'distance'; smoothing?: number }
): SkinBinding {
  const smoothing = options?.method === 'distance' ? 0 : (options?.smoothing ?? 6);
  const binding = computeBoneHeatSkinWeights(
    geometry,
    bones,
    meshOffset,
    meshScale,
    falloff,
    smoothing
  );
  if (options?.method === 'distance') {
    return { ...binding, method: 'distance', smoothing: 0 };
  }
  return binding;
}

/**
 * Preserve existing skin weights (including hand-painted weights!) across mesh edits.
 * - Position-only edits (same vertex count, topology unchanged): keeps exact weights without staleness.
 * - Topology edits (extrude, bevel, inset, subdivide, loop cut, merge, apply modifier):
 *   copies exact weights for unchanged vertex positions and transfers weights to newly created
 *   vertices via k-nearest rest-space inverse-distance interpolation, setting `weightsStale: true`.
 */
export function preserveSkinWeights(
  prevGeometry: GeometryData,
  prevSkin: SkinBinding | undefined,
  nextGeometry: GeometryData,
  topologyChanged = true
): SkinBinding | undefined {
  if (!prevSkin || !prevSkin.bound) return prevSkin;

  const prevVCount = Math.floor(prevGeometry.positions.length / 3);
  const nextVCount = Math.floor(nextGeometry.positions.length / 3);
  if (prevVCount === 0 || nextVCount === 0) return prevSkin;

  if (
    !topologyChanged &&
    prevVCount === nextVCount &&
    prevSkin.skinIndices.length === nextVCount * 4
  ) {
    return prevSkin;
  }

  // Spatial map for exact coordinate matches (O(1) preservation of untouched painted vertices)
  const exactMap = new Map<string, number>();
  const pPos = prevGeometry.positions;
  for (let i = 0; i < prevVCount; i++) {
    const key = `${round4(pPos[i * 3])}_${round4(pPos[i * 3 + 1])}_${round4(pPos[i * 3 + 2])}`;
    if (!exactMap.has(key)) exactMap.set(key, i);
  }

  const nextIndices = new Array<number>(nextVCount * 4).fill(0);
  const nextWeights = new Array<number>(nextVCount * 4).fill(0);
  const nPos = nextGeometry.positions;

  for (let v = 0; v < nextVCount; v++) {
    const vx = nPos[v * 3];
    const vy = nPos[v * 3 + 1];
    const vz = nPos[v * 3 + 2];
    const key = `${round4(vx)}_${round4(vy)}_${round4(vz)}`;
    const exactIdx = exactMap.get(key);

    if (exactIdx !== undefined && exactIdx * 4 + 3 < prevSkin.skinIndices.length) {
      for (let k = 0; k < 4; k++) {
        nextIndices[v * 4 + k] = prevSkin.skinIndices[exactIdx * 4 + k];
        nextWeights[v * 4 + k] = prevSkin.skinWeights[exactIdx * 4 + k];
      }
      continue;
    }

    // Transfer via 3 nearest vertices in pre-edit rest space
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    let d0 = Infinity,
      d1 = Infinity,
      d2 = Infinity;

    for (let i = 0; i < prevVCount; i++) {
      const dx = vx - pPos[i * 3];
      const dy = vy - pPos[i * 3 + 1];
      const dz = vz - pPos[i * 3 + 2];
      const d2Cur = dx * dx + dy * dy + dz * dz;
      if (d2Cur < d0) {
        d2 = d1;
        b2 = b1;
        d1 = d0;
        b1 = b0;
        d0 = d2Cur;
        b0 = i;
      } else if (d2Cur < d1) {
        d2 = d1;
        b2 = b1;
        d1 = d2Cur;
        b1 = i;
      } else if (d2Cur < d2) {
        d2 = d2Cur;
        b2 = i;
      }
    }

    const accum = new Map<number, number>();
    const samples: [number, number][] = [
      [b0, d0],
      [b1, d1],
      [b2, d2],
    ];
    for (const [idx, distSq] of samples) {
      if (!Number.isFinite(distSq) || idx * 4 + 3 >= prevSkin.skinIndices.length) continue;
      const factor = 1 / (Math.sqrt(distSq) + 0.005) ** 2;
      for (let k = 0; k < 4; k++) {
        const bw = prevSkin.skinWeights[idx * 4 + k];
        if (bw <= 1e-5) continue;
        const bi = prevSkin.skinIndices[idx * 4 + k];
        accum.set(bi, (accum.get(bi) ?? 0) + bw * factor);
      }
    }

    const sorted = Array.from(accum.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = sorted.reduce((acc, [, w]) => acc + w, 0) || 1;
    for (let k = 0; k < 4; k++) {
      if (k < sorted.length) {
        nextIndices[v * 4 + k] = sorted[k][0];
        nextWeights[v * 4 + k] = roundCoord(sorted[k][1] / sum);
      } else {
        nextIndices[v * 4 + k] = 0;
        nextWeights[v * 4 + k] = 0;
      }
    }
    const rSum =
      nextWeights[v * 4] +
      nextWeights[v * 4 + 1] +
      nextWeights[v * 4 + 2] +
      nextWeights[v * 4 + 3];
    if (rSum > 0) {
      nextWeights[v * 4] = roundCoord(Math.max(0, nextWeights[v * 4] + (1 - rSum)));
    } else {
      nextWeights[v * 4] = 1;
    }
  }

  return {
    ...prevSkin,
    skinIndices: nextIndices,
    skinWeights: nextWeights,
    weightsStale: topologyChanged ? true : prevSkin.weightsStale,
  };
}

/**
 * Helper to write a vertex's updated weight for `targetBoneIndex` while maintaining top-4 slots
 * and optionally auto-normalizing the remaining bone weights to sum strictly to 1.0.
 */
function setVertexBoneWeightNormalized(
  skinIndices: number[],
  skinWeights: number[],
  vertexIndex: number,
  targetBoneIndex: number,
  nextTargetWeight: number,
  fallbackBoneIndex: number,
  autoNormalize: boolean
): void {
  const base = vertexIndex * 4;
  const clamped = Math.max(0, Math.min(1, nextTargetWeight));

  // Collect existing non-target weights into map
  const map = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    const bi = skinIndices[base + k];
    const bw = skinWeights[base + k];
    if (bw > 1e-5 && bi !== targetBoneIndex) {
      map.set(bi, (map.get(bi) ?? 0) + bw);
    }
  }

  if (autoNormalize) {
    const remaining = 1 - clamped;
    const otherSum = Array.from(map.values()).reduce((a, b) => a + b, 0);
    if (remaining > 1e-5) {
      if (otherSum > 1e-5) {
        const scale = remaining / otherSum;
        for (const [bi, bw] of map.entries()) {
          map.set(bi, bw * scale);
        }
      } else {
        // Assign remainder to fallback bone (parent or root) so vertex stays validly weighted
        const fb = fallbackBoneIndex !== targetBoneIndex ? fallbackBoneIndex : 0;
        map.set(fb, remaining);
      }
    } else {
      map.clear();
    }
  }

  if (clamped > 1e-5) {
    map.set(targetBoneIndex, clamped);
  }

  const entries = Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  if (entries.length === 0) {
    entries.push([fallbackBoneIndex, 1]);
  }

  const sum = entries.reduce((acc, [, w]) => acc + w, 0) || 1;
  for (let k = 0; k < 4; k++) {
    if (k < entries.length) {
      skinIndices[base + k] = entries[k][0];
      skinWeights[base + k] = roundCoord(
        autoNormalize ? entries[k][1] / sum : Math.min(1, entries[k][1])
      );
    } else {
      skinIndices[base + k] = 0;
      skinWeights[base + k] = 0;
    }
  }

  if (autoNormalize) {
    const rSum =
      skinWeights[base] + skinWeights[base + 1] + skinWeights[base + 2] + skinWeights[base + 3];
    if (rSum > 0) {
      skinWeights[base] = roundCoord(Math.max(0, skinWeights[base] + (1 - rSum)));
    }
  }
}

/**
 * Interactive 3D Weight Painting Brush (Add, Subtract, Smooth, Mix) with Auto-Normalize & Mirror X Symmetry.
 */
export function applyWeightPaintBrush(
  geometry: GeometryData,
  skin: SkinBinding,
  bones: BoneData[],
  boneIndex: number,
  mode: WeightBrushMode,
  hitLocal: Vec3Tuple,
  radius: number,
  strength: number,
  targetWeight = 1.0,
  options?: { autoNormalize?: boolean; mirrorX?: boolean }
): SkinBinding {
  if (!skin.bound || boneIndex < 0 || boneIndex >= bones.length) return skin;
  const vCount = Math.floor(geometry.positions.length / 3);
  if (skin.skinIndices.length !== vCount * 4) return skin;

  const autoNormalize = options?.autoNormalize ?? true;
  const mirrorX = options?.mirrorX ?? false;

  const skinIndices = [...skin.skinIndices];
  const skinWeights = [...skin.skinWeights];
  const positions = geometry.positions;
  const r = Math.max(0.03, radius);
  const r2 = r * r;
  const str = Math.max(0.02, Math.min(1, strength));

  const adj = mode === 'smooth' ? buildAdjacency(ensureFaces(geometry)) : null;

  const getFallbackBone = (bIdx: number): number => {
    const b = bones[bIdx];
    if (b?.parentId) {
      const pIdx = bones.findIndex((x) => x.id === b.parentId);
      if (pIdx >= 0 && pIdx !== bIdx) return pIdx;
    }
    return bIdx === 0 && bones.length > 1 ? 1 : 0;
  };

  const applyAtPoint = (center: Vec3Tuple, targetBone: number) => {
    const fallback = getFallbackBone(targetBone);
    // Snapshot current bone weights for stable Smooth brush reads
    const preWeights =
      mode === 'smooth'
        ? Float32Array.from({ length: vCount }, (_, vi) =>
            getVertexBoneWeight({ ...skin, skinIndices, skinWeights }, vi, targetBone)
          )
        : null;

    for (let v = 0; v < vCount; v++) {
      const dx = positions[v * 3] - center[0];
      const dy = positions[v * 3 + 1] - center[1];
      const dz = positions[v * 3 + 2] - center[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;

      const t = 1 - Math.sqrt(d2) / r;
      const falloffW = t * t * (3 - 2 * t) * str;
      const curW = preWeights
        ? preWeights[v]
        : getVertexBoneWeight({ ...skin, skinIndices, skinWeights }, v, targetBone);

      let nextW = curW;
      if (mode === 'add') {
        nextW = Math.min(1, curW + falloffW * 0.42);
      } else if (mode === 'subtract') {
        nextW = Math.max(0, curW - falloffW * 0.42);
      } else if (mode === 'mix') {
        nextW = curW + (targetWeight - curW) * Math.min(1, falloffW * 0.55);
      } else if (mode === 'smooth' && adj && preWeights) {
        const nbs = adj.vertToVerts.get(v);
        if (nbs && nbs.size > 0) {
          let sum = 0;
          nbs.forEach((nb) => {
            sum += preWeights[nb];
          });
          const avg = sum / nbs.size;
          nextW = curW + (avg - curW) * Math.min(1, falloffW * 0.65);
        }
      }

      if (Math.abs(nextW - curW) > 1e-4) {
        setVertexBoneWeightNormalized(
          skinIndices,
          skinWeights,
          v,
          targetBone,
          nextW,
          fallback,
          autoNormalize
        );
      }
    }
  };

  applyAtPoint(hitLocal, boneIndex);

  if (mirrorX) {
    const mirrorCenter: Vec3Tuple = [-hitLocal[0], hitLocal[1], hitLocal[2]];
    const mirrorBone = findMirroredBoneIndex(bones, boneIndex);
    // Avoid double-stroking the exact same bone on the center seam
    if (mirrorBone >= 0 && (mirrorBone !== boneIndex || Math.abs(hitLocal[0]) > 0.02)) {
      applyAtPoint(mirrorCenter, mirrorBone);
    }
  }

  return {
    ...skin,
    skinIndices,
    skinWeights,
  };
}

/**
 * Convert a 0..1 skin weight value into Blender-style heatmap RGB (blue -> cyan -> green -> yellow -> red).
 */
export function weightToHeatmapRGB(weight: number): [number, number, number] {
  const w = Math.max(0, Math.min(1, weight));
  if (w < 0.25) {
    const t = w / 0.25;
    return [0.05, 0.2 + t * 0.7, 0.85];
  }
  if (w < 0.5) {
    const t = (w - 0.25) / 0.25;
    return [t * 0.2, 0.9, 0.85 - t * 0.75];
  }
  if (w < 0.75) {
    const t = (w - 0.5) / 0.25;
    return [0.2 + t * 0.8, 0.9, 0.1];
  }
  const t = (w - 0.75) / 0.25;
  return [1.0, 0.9 - t * 0.78, 0.1];
}

/**
 * Get the weight of a specific bone index on a given vertex.
 */
export function getVertexBoneWeight(
  skin: SkinBinding | undefined,
  vertexIndex: number,
  boneIndex: number
): number {
  if (!skin || !skin.bound || boneIndex < 0) return 0;
  let total = 0;
  const base = vertexIndex * 4;
  for (let k = 0; k < 4; k++) {
    if (skin.skinIndices[base + k] === boneIndex) {
      total += skin.skinWeights[base + k];
    }
  }
  return total;
}

/**
 * Move a bone's Head or Tail joint directly in world space (Rig Edit Mode),
 * optionally keeping connected children anchored and mirroring across X=0.
 */
export function moveBoneJointInWorld(
  bones: BoneData[],
  boneId: string,
  handle: BoneHandleEnd,
  worldPos: Vec3Tuple,
  options?: { keepChildrenConnected?: boolean; mirrorX?: boolean }
): BoneData[] {
  const keepConnected = options?.keepChildrenConnected ?? true;
  const mirrorX = options?.mirrorX ?? false;

  const applySingle = (list: BoneData[], targetId: string, targetPos: Vec3Tuple): BoneData[] => {
    const segs = computeBoneRestSegments(list);
    const segById = new Map(segs.map((s) => [s.boneId, s]));
    const targetSeg = segById.get(targetId);
    const targetBone = list.find((b) => b.id === targetId);
    if (!targetSeg || !targetBone) return list;

    const oldHead = targetSeg.head;
    const oldTail = targetSeg.tail;
    const parentHead: Vec3Tuple = targetBone.parentId
      ? segById.get(targetBone.parentId)?.head ?? [0, 0, 0]
      : [0, 0, 0];

    if (handle === 'tail') {
      let tx = targetPos[0] - oldHead[0];
      let ty = targetPos[1] - oldHead[1];
      let tz = targetPos[2] - oldHead[2];
      const len = Math.hypot(tx, ty, tz);
      if (len < 0.04) {
        const s = 0.04 / Math.max(1e-5, len);
        tx *= s;
        ty *= s;
        tz *= s;
      }
      const nextTailOffset: Vec3Tuple = [roundCoord(tx), roundCoord(ty), roundCoord(tz)];
      const newWorldTail: Vec3Tuple = [
        oldHead[0] + nextTailOffset[0],
        oldHead[1] + nextTailOffset[1],
        oldHead[2] + nextTailOffset[2],
      ];

      return list.map((b) => {
        if (b.id === targetId) {
          return { ...b, tailOffset: nextTailOffset };
        }
        // Keep connected children glued to the moved tail while keeping their own tails steady
        if (keepConnected && b.parentId === targetId) {
          const childSeg = segById.get(b.id);
          if (childSeg) {
            const wasConnected =
              Math.hypot(
                childSeg.head[0] - oldTail[0],
                childSeg.head[1] - oldTail[1],
                childSeg.head[2] - oldTail[2]
              ) < 0.06;
            if (wasConnected) {
              const newChildTailOffset: Vec3Tuple = [
                roundCoord(childSeg.tail[0] - newWorldTail[0]),
                roundCoord(childSeg.tail[1] - newWorldTail[1]),
                roundCoord(childSeg.tail[2] - newWorldTail[2]),
              ];
              return {
                ...b,
                restPosition: [...nextTailOffset],
                tailOffset:
                  Math.hypot(...newChildTailOffset) >= 0.04 ? newChildTailOffset : b.tailOffset,
              };
            }
          }
        }
        return b;
      });
    }

    // Moving 'head' joint
    const nextRestPos: Vec3Tuple = [
      roundCoord(targetPos[0] - parentHead[0]),
      roundCoord(targetPos[1] - parentHead[1]),
      roundCoord(targetPos[2] - parentHead[2]),
    ];
    let tx = oldTail[0] - targetPos[0];
    let ty = oldTail[1] - targetPos[1];
    let tz = oldTail[2] - targetPos[2];
    const len = Math.hypot(tx, ty, tz);
    if (len < 0.04) {
      tx = targetBone.tailOffset[0];
      ty = targetBone.tailOffset[1];
      tz = targetBone.tailOffset[2];
    }
    const nextTailOffset: Vec3Tuple = [roundCoord(tx), roundCoord(ty), roundCoord(tz)];
    const dHeadX = oldHead[0] - targetPos[0];
    const dHeadY = oldHead[1] - targetPos[1];
    const dHeadZ = oldHead[2] - targetPos[2];

    return list.map((b) => {
      if (b.id === targetId) {
        return { ...b, restPosition: nextRestPos, tailOffset: nextTailOffset };
      }
      // Keep direct children's world heads stable when parent head moves
      if (b.parentId === targetId) {
        return {
          ...b,
          restPosition: [
            roundCoord(b.restPosition[0] + dHeadX),
            roundCoord(b.restPosition[1] + dHeadY),
            roundCoord(b.restPosition[2] + dHeadZ),
          ],
        };
      }
      return b;
    });
  };

  let next = applySingle(bones, boneId, worldPos);
  if (mirrorX) {
    const idx = bones.findIndex((b) => b.id === boneId);
    const mIdx = findMirroredBoneIndex(bones, idx);
    if (mIdx >= 0 && mIdx !== idx) {
      const mirrorId = bones[mIdx].id;
      next = applySingle(next, mirrorId, [-worldPos[0], worldPos[1], worldPos[2]]);
    }
  }
  return next;
}

/**
 * Reparent a bone to a new parent (or null for root) while preserving its world rest position.
 */
export function reparentBone(
  bones: BoneData[],
  boneId: string,
  newParentId: string | null
): BoneData[] {
  if (boneId === newParentId) return bones;
  const subtree = collectBoneSubtreeIds(bones, boneId);
  if (newParentId && subtree.has(newParentId)) return bones; // Prevent hierarchy cycle

  const segs = computeBoneRestSegments(bones);
  const segById = new Map(segs.map((s) => [s.boneId, s]));
  const curSeg = segById.get(boneId);
  if (!curSeg) return bones;

  const newParentHead: Vec3Tuple = newParentId
    ? segById.get(newParentId)?.head ?? [0, 0, 0]
    : [0, 0, 0];

  return bones.map((b) =>
    b.id === boneId
      ? {
          ...b,
          parentId: newParentId,
          restPosition: [
            roundCoord(curSeg.head[0] - newParentHead[0]),
            roundCoord(curSeg.head[1] - newParentHead[1]),
            roundCoord(curSeg.head[2] - newParentHead[2]),
          ],
        }
      : b
  );
}

/**
 * Compute posed world head, tail, and orientation for every bone (mirrors Three.js Bone hierarchy).
 */
export interface PosedBoneWorld {
  boneId: string;
  worldHead: THREE.Vector3;
  worldTail: THREE.Vector3;
  worldQuat: THREE.Quaternion;
  parentWorldQuat: THREE.Quaternion;
}

export function computePosedBoneWorldTransforms(
  bones: BoneData[],
  poseOverride?: Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }> | null
): Map<string, PosedBoneWorld> {
  const byId = new Map(bones.map((b) => [b.id, b]));
  const result = new Map<string, PosedBoneWorld>();

  const evalBone = (id: string): PosedBoneWorld => {
    const cached = result.get(id);
    if (cached) return cached;
    const b = byId.get(id)!;
    const ov = poseOverride?.get(id);
    const posePos = ov ? ov.position : b.posePosition;
    const poseRot = ov ? ov.rotation : b.poseRotation;

    const localPos = new THREE.Vector3(
      b.restPosition[0] + posePos[0],
      b.restPosition[1] + posePos[1],
      b.restPosition[2] + posePos[2]
    );
    const localQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        b.restRotation[0] + poseRot[0],
        b.restRotation[1] + poseRot[1],
        b.restRotation[2] + poseRot[2],
        'XYZ'
      )
    );

    let parentWorldPos = new THREE.Vector3(0, 0, 0);
    let parentWorldQuat = new THREE.Quaternion();
    if (b.parentId && byId.has(b.parentId)) {
      const p = evalBone(b.parentId);
      parentWorldPos = p.worldHead;
      parentWorldQuat = p.worldQuat;
    }

    const worldHead = localPos.clone().applyQuaternion(parentWorldQuat).add(parentWorldPos);
    const worldQuat = parentWorldQuat.clone().multiply(localQuat);
    const worldTail = new THREE.Vector3(b.tailOffset[0], b.tailOffset[1], b.tailOffset[2])
      .applyQuaternion(worldQuat)
      .add(worldHead);

    const entry: PosedBoneWorld = {
      boneId: id,
      worldHead,
      worldTail,
      worldQuat,
      parentWorldQuat: parentWorldQuat.clone(),
    };
    result.set(id, entry);
    return entry;
  };

  for (const b of bones) evalBone(b.id);
  return result;
}

/**
 * Automatically build sensible 2-bone IK chains for Humanoid (hands & feet) or Quadruped (4 paws) skeletons.
 */
export function buildDefaultIKChains(bones: BoneData[]): IKChainData[] {
  const byName = new Map(bones.map((b) => [b.name, b]));
  const defs: {
    id: string;
    name: string;
    upper: string;
    lower: string;
    pole: Vec3Tuple;
  }[] = [
    // Humanoid arms (elbows bend backward -Z, slightly outward)
    { id: 'ik_l_hand', name: 'Left Hand', upper: 'LeftUpperArm', lower: 'LeftLowerArm', pole: [0.15, 0, -0.55] },
    { id: 'ik_r_hand', name: 'Right Hand', upper: 'RightUpperArm', lower: 'RightLowerArm', pole: [-0.15, 0, -0.55] },
    // Humanoid legs (knees bend forward +Z)
    { id: 'ik_l_foot', name: 'Left Foot', upper: 'LeftUpperLeg', lower: 'LeftLowerLeg', pole: [0.05, 0, 0.55] },
    { id: 'ik_r_foot', name: 'Right Foot', upper: 'RightUpperLeg', lower: 'RightLowerLeg', pole: [-0.05, 0, 0.55] },
    // Quadruped legs
    { id: 'ik_fl_paw', name: 'Front Left', upper: 'FrontLeftUpper', lower: 'FrontLeftLower', pole: [0, 0, -0.45] },
    { id: 'ik_fr_paw', name: 'Front Right', upper: 'FrontRightUpper', lower: 'FrontRightLower', pole: [0, 0, -0.45] },
    { id: 'ik_bl_paw', name: 'Back Left', upper: 'BackLeftUpper', lower: 'BackLeftLower', pole: [0, 0, 0.45] },
    { id: 'ik_br_paw', name: 'Back Right', upper: 'BackRightUpper', lower: 'BackRightLower', pole: [0, 0, 0.45] },
  ];

  const chains: IKChainData[] = [];
  for (const d of defs) {
    const upper = byName.get(d.upper);
    const lower = byName.get(d.lower);
    if (upper && lower && lower.parentId === upper.id) {
      chains.push({
        id: d.id,
        name: d.name,
        upperBoneId: upper.id,
        lowerBoneId: lower.id,
        poleOffset: d.pole,
        enabled: true,
      });
    }
  }
  return chains;
}

export interface TwoBoneIKSolution {
  upperBoneId: string;
  upperPoseRotation: Vec3Tuple;
  lowerBoneId: string;
  lowerPoseRotation: Vec3Tuple;
  jointWorld: Vec3Tuple;
  effectorWorld: Vec3Tuple;
}

/**
 * Closed-form Analytical 2-Bone IK Solver (Law of Cosines + Pole Vector Alignment).
 * Computes exact local XYZ poseRotation Eulers for both the upper and lower bones so
 * solved poses integrate natively with keyframes, playback, and GLB export.
 */
export function solveTwoBoneIK(
  bones: BoneData[],
  chain: IKChainData,
  worldTarget: Vec3Tuple,
  poseOverride?: Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }> | null
): TwoBoneIKSolution | null {
  const upper = bones.find((b) => b.id === chain.upperBoneId);
  const lower = bones.find((b) => b.id === chain.lowerBoneId);
  if (!upper || !lower) return null;

  const posed = computePosedBoneWorldTransforms(bones, poseOverride);
  const upperPose = posed.get(upper.id);
  if (!upperPose) return null;

  const A = upperPose.worldHead.clone();
  const uRestVec = new THREE.Vector3(upper.tailOffset[0], upper.tailOffset[1], upper.tailOffset[2]);
  const lRestVec = new THREE.Vector3(lower.tailOffset[0], lower.tailOffset[1], lower.tailOffset[2]);
  const L1 = uRestVec.length();
  const L2 = lRestVec.length();
  if (L1 < 1e-4 || L2 < 1e-4) return null;

  const targetVec = new THREE.Vector3(worldTarget[0], worldTarget[1], worldTarget[2]);
  const toTarget = targetVec.clone().sub(A);
  const rawDist = toTarget.length();
  if (rawDist < 1e-5) return null;

  const minReach = Math.abs(L1 - L2) + 0.012;
  const maxReach = (L1 + L2) * 0.998;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));
  const dirT = toTarget.clone().normalize();

  // Law of cosines for interior angle at shoulder/hip
  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
  const alpha = Math.acos(cosAlpha);

  // Build bend plane perpendicular to dirT oriented toward pole vector
  const poleWorld = A.clone()
    .addScaledVector(dirT, dist * 0.5)
    .add(new THREE.Vector3(chain.poleOffset[0], chain.poleOffset[1], chain.poleOffset[2]));
  const poleVec = poleWorld.sub(A);
  const bendDir = poleVec.clone().addScaledVector(dirT, -poleVec.dot(dirT));
  if (bendDir.lengthSq() < 1e-6) {
    // Fallback perpendicular axis
    bendDir.set(Math.abs(dirT.z) < 0.9 ? 0 : 1, 0, Math.abs(dirT.z) < 0.9 ? 1 : 0);
    bendDir.addScaledVector(dirT, -bendDir.dot(dirT));
  }
  bendDir.normalize();

  // Solved elbow/knee world position B and clamped effector world position C
  const B = A.clone()
    .addScaledVector(dirT, L1 * Math.cos(alpha))
    .addScaledVector(bendDir, L1 * Math.sin(alpha));
  const C = A.clone().addScaledVector(dirT, dist);

  // Convert desired upper direction into upper bone's parent-local space
  const invParentQuat = upperPose.parentWorldQuat.clone().invert();
  const desiredUpperLocalDir = B.clone().sub(A).normalize().applyQuaternion(invParentQuat);
  const restUpperDir = uRestVec.clone().normalize();

  const upperLocalQuat = new THREE.Quaternion().setFromUnitVectors(
    restUpperDir,
    desiredUpperLocalDir
  );
  const upperEuler = new THREE.Euler().setFromQuaternion(upperLocalQuat, 'XYZ');
  const upperPoseRotation: Vec3Tuple = [
    roundCoord(upperEuler.x - upper.restRotation[0]),
    roundCoord(upperEuler.y - upper.restRotation[1]),
    roundCoord(upperEuler.z - upper.restRotation[2]),
  ];

  // Now compute exact world orientation of the upper bone after applying upperPoseRotation
  const nextUpperWorldQuat = upperPose.parentWorldQuat.clone().multiply(upperLocalQuat);
  const invUpperWorldQuat = nextUpperWorldQuat.clone().invert();
  const desiredLowerLocalDir = C.clone().sub(B).normalize().applyQuaternion(invUpperWorldQuat);
  const restLowerDir = lRestVec.clone().normalize();

  const lowerLocalQuat = new THREE.Quaternion().setFromUnitVectors(
    restLowerDir,
    desiredLowerLocalDir
  );
  const lowerEuler = new THREE.Euler().setFromQuaternion(lowerLocalQuat, 'XYZ');
  const lowerPoseRotation: Vec3Tuple = [
    roundCoord(lowerEuler.x - lower.restRotation[0]),
    roundCoord(lowerEuler.y - lower.restRotation[1]),
    roundCoord(lowerEuler.z - lower.restRotation[2]),
  ];

  return {
    upperBoneId: upper.id,
    upperPoseRotation,
    lowerBoneId: lower.id,
    lowerPoseRotation,
    jointWorld: [roundCoord(B.x), roundCoord(B.y), roundCoord(B.z)],
    effectorWorld: [roundCoord(C.x), roundCoord(C.y), roundCoord(C.z)],
  };
}

/**
 * Build the default 15-bone humanoid armature perfectly fitted to our Mannequin & Mecha presets.
 */
export function buildHumanoidBones(scaleY = 1, widthScale = 1): BoneData[] {
  const make = (
    id: string,
    name: string,
    parentId: string | null,
    restPosition: Vec3Tuple,
    tailOffset: Vec3Tuple
  ): BoneData => ({
    id,
    name,
    parentId,
    restPosition: [
      roundCoord(restPosition[0] * widthScale),
      roundCoord(restPosition[1] * scaleY),
      roundCoord(restPosition[2]),
    ],
    restRotation: [0, 0, 0],
    tailOffset: [
      roundCoord(tailOffset[0] * widthScale),
      roundCoord(tailOffset[1] * scaleY),
      roundCoord(tailOffset[2]),
    ],
    poseRotation: [0, 0, 0],
    posePosition: [0, 0, 0],
    visible: true,
  });

  return [
    make('b_root', 'Root', null, [0, 0, 0], [0, 0.16, 0]),
    make('b_hips', 'Hips', 'b_root', [0, 0.9, 0], [0, 0.16, 0]),
    make('b_spine', 'Spine', 'b_hips', [0, 0.16, 0], [0, 0.2, 0]),
    make('b_chest', 'Chest', 'b_spine', [0, 0.2, 0], [0, 0.26, 0]),
    make('b_head', 'Head', 'b_chest', [0, 0.31, 0], [0, 0.28, 0]),

    // Left Arm (+X is character's left in right-handed +Z forward view, aligned to A-pose)
    make('b_l_shoulder', 'LeftShoulder', 'b_chest', [0.1, 0.2, 0], [0.18, 0, 0]),
    make('b_l_upper_arm', 'LeftUpperArm', 'b_l_shoulder', [0.185, 0, 0], [0.13, -0.29, 0]),
    make('b_l_lower_arm', 'LeftLowerArm', 'b_l_upper_arm', [0.13, -0.29, 0], [0.1, -0.295, 0.02]),

    // Right Arm (-X, aligned to A-pose)
    make('b_r_shoulder', 'RightShoulder', 'b_chest', [-0.1, 0.2, 0], [-0.18, 0, 0]),
    make('b_r_upper_arm', 'RightUpperArm', 'b_r_shoulder', [-0.185, 0, 0], [-0.13, -0.29, 0]),
    make('b_r_lower_arm', 'RightLowerArm', 'b_r_upper_arm', [-0.13, -0.29, 0], [-0.1, -0.295, 0.02]),

    // Left Leg (+X)
    make('b_l_upper_leg', 'LeftUpperLeg', 'b_hips', [0.12, -0.05, 0], [0, -0.38, 0]),
    make('b_l_lower_leg', 'LeftLowerLeg', 'b_l_upper_leg', [0, -0.38, 0], [0, -0.4, 0.04]),

    // Right Leg (-X)
    make('b_r_upper_leg', 'RightUpperLeg', 'b_hips', [-0.12, -0.05, 0], [0, -0.38, 0]),
    make('b_r_lower_leg', 'RightLowerLeg', 'b_r_upper_leg', [0, -0.38, 0], [0, -0.4, 0.04]),
  ];
}

/**
 * Build a 4-legged quadruped armature fitted to the Quadruped preset.
 */
export function buildQuadrupedBones(): BoneData[] {
  const make = (
    id: string,
    name: string,
    parentId: string | null,
    restPosition: Vec3Tuple,
    tailOffset: Vec3Tuple
  ): BoneData => ({
    id,
    name,
    parentId,
    restPosition,
    restRotation: [0, 0, 0],
    tailOffset,
    poseRotation: [0, 0, 0],
    posePosition: [0, 0, 0],
    visible: true,
  });

  return [
    make('b_root', 'Root', null, [0, 0, 0], [0, 0.14, 0]),
    make('b_hips', 'Hips', 'b_root', [0, 0.62, -0.2], [0, 0, 0.25]),
    make('b_spine', 'Spine', 'b_hips', [0, 0, 0.25], [0, 0, 0.28]),
    make('b_neck', 'Neck', 'b_spine', [0, 0.08, 0.3], [0, 0.16, 0.16]),
    make('b_head', 'Head', 'b_neck', [0, 0.18, 0.18], [0, 0, 0.24]),
    make('b_tail', 'Tail', 'b_hips', [0, 0.04, -0.2], [0, 0.18, -0.26]),

    make('b_fl_upper', 'FrontLeftUpper', 'b_spine', [0.16, -0.06, 0.24], [0, -0.28, 0]),
    make('b_fl_lower', 'FrontLeftLower', 'b_fl_upper', [0, -0.28, 0], [0, -0.24, 0.02]),
    make('b_fr_upper', 'FrontRightUpper', 'b_spine', [-0.16, -0.06, 0.24], [0, -0.28, 0]),
    make('b_fr_lower', 'FrontRightLower', 'b_fr_upper', [0, -0.28, 0], [0, -0.24, 0.02]),

    make('b_bl_upper', 'BackLeftUpper', 'b_hips', [0.16, -0.06, -0.1], [0, -0.28, 0]),
    make('b_bl_lower', 'BackLeftLower', 'b_bl_upper', [0, -0.28, 0], [0, -0.24, 0.02]),
    make('b_br_upper', 'BackRightUpper', 'b_hips', [-0.16, -0.06, -0.1], [0, -0.28, 0]),
    make('b_br_lower', 'BackRightLower', 'b_br_upper', [0, -0.28, 0], [0, -0.24, 0.02]),
  ];
}

/**
 * Build a simple vertical spine chain fitted to any arbitrary mesh bounding box.
 */
export function buildSpineChainBones(
  geometry: GeometryData,
  segments = 4
): BoneData[] {
  const bounds = computeBoundingBox(geometry);
  const count = Math.max(2, Math.min(8, segments));
  const stepY = Math.max(0.2, bounds.size[1] / count);
  const bones: BoneData[] = [];

  for (let i = 0; i < count; i++) {
    const id = generateStudioId('bone');
    bones.push({
      id,
      name: i === 0 ? 'Root' : `Spine_${i}`,
      parentId: i === 0 ? null : bones[i - 1].id,
      restPosition: i === 0 ? [bounds.center[0], bounds.min[1], bounds.center[2]] : [0, stepY, 0],
      restRotation: [0, 0, 0],
      tailOffset: [0, stepY * 0.92, 0],
      poseRotation: [0, 0, 0],
      posePosition: [0, 0, 0],
      visible: true,
    });
  }
  return bones;
}

/**
 * Add a child bone extending from the tail of the selected bone.
 */
export function createChildBone(parent: BoneData | null, count: number): BoneData {
  return {
    id: generateStudioId('bone'),
    name: `Bone_${count + 1}`,
    parentId: parent ? parent.id : null,
    restPosition: parent ? [...parent.tailOffset] : [0, 0.5, 0],
    restRotation: [0, 0, 0],
    tailOffset: [0, 0.32, 0],
    poseRotation: [0, 0, 0],
    posePosition: [0, 0, 0],
    visible: true,
  };
}

/**
 * Mirror a selected Left/Right bone across X=0.
 */
export function mirrorBoneX(bone: BoneData, existing: BoneData[]): BoneData | null {
  let mirroredName = `${bone.name}_Mirror`;
  if (bone.name.startsWith('Left')) mirroredName = bone.name.replace(/^Left/, 'Right');
  else if (bone.name.startsWith('Right')) mirroredName = bone.name.replace(/^Right/, 'Left');

  const already = existing.find((b) => b.name === mirroredName);
  if (already) return null;

  let mirroredParentId = bone.parentId;
  if (bone.parentId) {
    const parent = existing.find((b) => b.id === bone.parentId);
    if (parent) {
      const mParentName = parent.name.startsWith('Left')
        ? parent.name.replace(/^Left/, 'Right')
        : parent.name.startsWith('Right')
          ? parent.name.replace(/^Right/, 'Left')
          : null;
      if (mParentName) {
        const mParent = existing.find((b) => b.name === mParentName);
        if (mParent) mirroredParentId = mParent.id;
      }
    }
  }

  return {
    id: generateStudioId('bone'),
    name: mirroredName,
    parentId: mirroredParentId,
    restPosition: [-bone.restPosition[0], bone.restPosition[1], bone.restPosition[2]],
    restRotation: [bone.restRotation[0], -bone.restRotation[1], -bone.restRotation[2]],
    tailOffset: [-bone.tailOffset[0], bone.tailOffset[1], bone.tailOffset[2]],
    poseRotation: [bone.poseRotation[0], -bone.poseRotation[1], -bone.poseRotation[2]],
    posePosition: [-bone.posePosition[0], bone.posePosition[1], bone.posePosition[2]],
    visible: bone.visible,
  };
}

/**
 * Return a bone's ID plus all recursive descendant IDs (for cascading delete).
 */
export function collectBoneSubtreeIds(bones: BoneData[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const b of bones) {
      if (b.parentId && result.has(b.parentId) && !result.has(b.id)) {
        result.add(b.id);
        changed = true;
      }
    }
  }
  return result;
}
