import * as THREE from 'three';
import type {
  EditElementMode,
  GeometryData,
  ProportionalFalloff,
  Vec3Tuple,
} from './types';
import {
  buildAdjacency,
  computeFaceNormal,
  edgeKeyOf,
  ensureFaces,
  finalizeGeometry,
  parseEdgeKey,
  round4,
} from './topology';

/**
 * Evaluate proportional editing falloff weight in [0, 1] for normalized distance t = dist / radius.
 */
export function evaluateProportionalFalloff(
  t: number,
  curve: ProportionalFalloff
): number {
  if (t >= 1) return 0;
  if (t <= 0) return 1;
  const inv = 1 - t;
  switch (curve) {
    case 'linear':
      return inv;
    case 'sharp':
      return inv * inv;
    case 'sphere':
      return Math.sqrt(Math.max(0, 1 - t * t));
    case 'smooth':
    default:
      return inv * inv * (3 - 2 * inv);
  }
}

/**
 * Resolve the unique vertex indices belonging to the current Vertex/Edge/Face selection.
 */
export function resolveSelectedVertexIndices(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[]
): number[] {
  const vCount = Math.floor(data.positions.length / 3);
  const set = new Set<number>();

  if (elementMode === 'vertex') {
    for (const v of selectedVertices) {
      if (v >= 0 && v < vCount) set.add(v);
    }
  } else if (elementMode === 'edge') {
    for (const ek of selectedEdges) {
      const [a, b] = parseEdgeKey(ek);
      if (a >= 0 && a < vCount) set.add(a);
      if (b >= 0 && b < vCount) set.add(b);
    }
  } else {
    const faces = ensureFaces(data);
    for (const fi of selectedFaces) {
      const f = faces[fi];
      if (!f) continue;
      for (const v of f) {
        if (v >= 0 && v < vCount) set.add(v);
      }
    }
  }

  return Array.from(set);
}

/**
 * Compute the local-space centroid of a list of vertex indices.
 */
export function computeSelectionCentroid(
  data: GeometryData,
  vertexIndices: number[]
): Vec3Tuple | null {
  if (vertexIndices.length === 0) return null;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let count = 0;
  const vCount = Math.floor(data.positions.length / 3);
  for (const vi of vertexIndices) {
    if (vi < 0 || vi >= vCount) continue;
    sx += data.positions[vi * 3];
    sy += data.positions[vi * 3 + 1];
    sz += data.positions[vi * 3 + 2];
    count += 1;
  }
  if (count === 0) return null;
  return [round4(sx / count), round4(sy / count), round4(sz / count)];
}

export interface SelectionTransformDelta {
  translate?: Vec3Tuple;
  rotateEuler?: Vec3Tuple;
  scale?: Vec3Tuple;
}

export interface SelectionTransformOptions {
  pivot: Vec3Tuple;
  mirrorX?: boolean;
  proportionalEnabled?: boolean;
  proportionalRadius?: number;
  proportionalFalloff?: ProportionalFalloff;
}

/**
 * Apply translation, rotation, and/or scale around a pivot to a set of vertices,
 * with optional Mirror X symmetry and Proportional Editing falloff.
 */
export function transformSelectedVertices(
  data: GeometryData,
  vertexIndices: number[],
  delta: SelectionTransformDelta,
  options: SelectionTransformOptions
): GeometryData {
  if (vertexIndices.length === 0) return data;
  const vCount = Math.floor(data.positions.length / 3);
  const srcPos = data.positions;
  const positions = [...srcPos];

  const tx = delta.translate?.[0] ?? 0;
  const ty = delta.translate?.[1] ?? 0;
  const tz = delta.translate?.[2] ?? 0;
  const rx = delta.rotateEuler?.[0] ?? 0;
  const ry = delta.rotateEuler?.[1] ?? 0;
  const rz = delta.rotateEuler?.[2] ?? 0;
  const sx = delta.scale?.[0] ?? 1;
  const sy = delta.scale?.[1] ?? 1;
  const sz = delta.scale?.[2] ?? 1;

  const hasRot = Math.abs(rx) + Math.abs(ry) + Math.abs(rz) > 1e-6;
  const hasScale = Math.abs(sx - 1) + Math.abs(sy - 1) + Math.abs(sz - 1) > 1e-6;
  const hasTrans = Math.abs(tx) + Math.abs(ty) + Math.abs(tz) > 1e-6;
  if (!hasRot && !hasScale && !hasTrans) return data;

  const pivot = options.pivot;
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  const identityQuat = new THREE.Quaternion();
  const workQuat = new THREE.Quaternion();
  const tmpVec = new THREE.Vector3();

  // Compute influence weight per vertex: 1.0 for directly selected, falloff for proportional neighbors
  const weights = new Float32Array(vCount);
  const selectedSet = new Set<number>();
  for (const vi of vertexIndices) {
    if (vi >= 0 && vi < vCount) {
      weights[vi] = 1;
      selectedSet.add(vi);
    }
  }

  if (options.proportionalEnabled && (options.proportionalRadius ?? 0) > 0.005) {
    const radius = options.proportionalRadius!;
    const r2 = radius * radius;
    const curve = options.proportionalFalloff ?? 'smooth';
    for (let i = 0; i < vCount; i++) {
      if (selectedSet.has(i)) continue;
      const vx = srcPos[i * 3];
      const vy = srcPos[i * 3 + 1];
      const vz = srcPos[i * 3 + 2];
      let minDistSq = Infinity;
      for (const si of selectedSet) {
        const dx = vx - srcPos[si * 3];
        const dy = vy - srcPos[si * 3 + 1];
        const dz = vz - srcPos[si * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < minDistSq) minDistSq = d2;
      }
      if (minDistSq < r2) {
        const w = evaluateProportionalFalloff(Math.sqrt(minDistSq) / radius, curve);
        if (w > 1e-4) weights[i] = w;
      }
    }
  }

  const applyAtVertex = (
    idx: number,
    w: number,
    mirrored: boolean,
    localPivot: Vec3Tuple
  ) => {
    const ox = srcPos[idx * 3];
    const oy = srcPos[idx * 3 + 1];
    const oz = srcPos[idx * 3 + 2];

    tmpVec.set(ox - localPivot[0], oy - localPivot[1], oz - localPivot[2]);

    if (hasScale) {
      tmpVec.x *= 1 + (sx - 1) * w;
      tmpVec.y *= 1 + (sy - 1) * w;
      tmpVec.z *= 1 + (sz - 1) * w;
    }

    if (hasRot) {
      if (mirrored) {
        // Mirror rotation across YZ plane: flip Y and Z rotations
        workQuat.setFromEuler(new THREE.Euler(rx * w, -ry * w, -rz * w, 'XYZ'));
      } else {
        workQuat.copy(identityQuat).slerp(quat, w);
      }
      tmpVec.applyQuaternion(workQuat);
    }

    const dx = (mirrored ? -tx : tx) * w;
    const dy = ty * w;
    const dz = tz * w;

    positions[idx * 3] = round4(localPivot[0] + tmpVec.x + dx);
    positions[idx * 3 + 1] = round4(localPivot[1] + tmpVec.y + dy);
    positions[idx * 3 + 2] = round4(localPivot[2] + tmpVec.z + dz);
  };

  const transformed = new Set<number>();
  for (let i = 0; i < vCount; i++) {
    const w = weights[i];
    if (w <= 0) continue;
    applyAtVertex(i, w, false, pivot);
    transformed.add(i);
  }

  if (options.mirrorX) {
    const mirrorPivot: Vec3Tuple = [-pivot[0], pivot[1], pivot[2]];
    for (let i = 0; i < vCount; i++) {
      const w = weights[i];
      if (w <= 0) continue;
      const mx = -srcPos[i * 3];
      const my = srcPos[i * 3 + 1];
      const mz = srcPos[i * 3 + 2];
      if (Math.abs(mx) < 0.012) continue;

      let best = -1;
      let bestDist = 0.04;
      for (let j = 0; j < vCount; j++) {
        if (transformed.has(j)) continue;
        const d =
          Math.abs(srcPos[j * 3] - mx) +
          Math.abs(srcPos[j * 3 + 1] - my) +
          Math.abs(srcPos[j * 3 + 2] - mz);
        if (d < bestDist) {
          bestDist = d;
          best = j;
        }
      }
      if (best >= 0) {
        applyAtVertex(best, w, true, mirrorPivot);
        transformed.add(best);
      }
    }
  }

  return {
    ...data,
    positions,
    faces: ensureFaces(data),
  };
}

/**
 * Flood-fill connected mesh islands from the current selection (Blender "Select Linked" / L).
 */
export function selectLinkedElements(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[]
): { vertices: number[]; edges: string[]; faces: number[] } {
  const faces = ensureFaces(data);
  const adj = buildAdjacency(faces);
  const seedVerts = resolveSelectedVertexIndices(
    data,
    elementMode,
    selectedVertices,
    selectedEdges,
    selectedFaces
  );
  if (seedVerts.length === 0) {
    return { vertices: [], edges: [], faces: [] };
  }

  // BFS over vertex adjacency
  const visited = new Set<number>(seedVerts);
  const queue = [...seedVerts];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adj.vertToVerts.get(curr);
    if (!neighbors) continue;
    for (const nb of neighbors) {
      if (!visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }

  const linkedVerts = Array.from(visited);
  const linkedEdges: string[] = [];
  for (const ek of adj.edgeToFaces.keys()) {
    const [a, b] = parseEdgeKey(ek);
    if (visited.has(a) && visited.has(b)) linkedEdges.push(ek);
  }
  const linkedFaces: number[] = [];
  faces.forEach((f, idx) => {
    if (f.every((v) => visited.has(v))) linkedFaces.push(idx);
  });

  return {
    vertices: elementMode === 'vertex' ? linkedVerts : [],
    edges: elementMode === 'edge' ? linkedEdges : [],
    faces: elementMode === 'face' ? linkedFaces : [],
  };
}

/**
 * Expand (grow) or contract (shrink) the active Vertex/Edge/Face selection by one topological ring.
 */
export function growOrShrinkSelection(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[],
  direction: 'grow' | 'shrink'
): { vertices: number[]; edges: string[]; faces: number[] } {
  const faces = ensureFaces(data);
  const adj = buildAdjacency(faces);

  if (elementMode === 'vertex') {
    const cur = new Set(selectedVertices);
    if (cur.size === 0) return { vertices: [], edges: [], faces: [] };
    if (direction === 'grow') {
      const next = new Set(cur);
      for (const v of cur) {
        const nbs = adj.vertToVerts.get(v);
        if (nbs) nbs.forEach((nb) => next.add(nb));
      }
      return { vertices: Array.from(next), edges: [], faces: [] };
    } else {
      const next: number[] = [];
      for (const v of cur) {
        const nbs = adj.vertToVerts.get(v);
        if (nbs && nbs.size > 0 && Array.from(nbs).every((nb) => cur.has(nb))) {
          next.push(v);
        }
      }
      return { vertices: next, edges: [], faces: [] };
    }
  }

  if (elementMode === 'edge') {
    const cur = new Set(selectedEdges);
    if (cur.size === 0) return { vertices: [], edges: [], faces: [] };
    const touchedVerts = new Set<number>();
    for (const ek of cur) {
      const [a, b] = parseEdgeKey(ek);
      touchedVerts.add(a);
      touchedVerts.add(b);
    }

    if (direction === 'grow') {
      const next = new Set(cur);
      for (const ek of adj.edgeToFaces.keys()) {
        const [a, b] = parseEdgeKey(ek);
        if (touchedVerts.has(a) || touchedVerts.has(b)) next.add(ek);
      }
      return { vertices: [], edges: Array.from(next), faces: [] };
    } else {
      // Keep only edges whose endpoints have all incident edges selected
      const next: string[] = [];
      const vertAllSelected = new Map<number, boolean>();
      for (const v of touchedVerts) {
        const nbs = adj.vertToVerts.get(v);
        let all = true;
        if (nbs) {
          for (const nb of nbs) {
            if (!cur.has(edgeKeyOf(v, nb))) {
              all = false;
              break;
            }
          }
        }
        vertAllSelected.set(v, all);
      }
      for (const ek of cur) {
        const [a, b] = parseEdgeKey(ek);
        if (vertAllSelected.get(a) && vertAllSelected.get(b)) next.push(ek);
      }
      return { vertices: [], edges: next, faces: [] };
    }
  }

  // Face mode
  const cur = new Set(selectedFaces);
  if (cur.size === 0) return { vertices: [], edges: [], faces: [] };
  if (direction === 'grow') {
    const next = new Set(cur);
    for (const fi of cur) {
      const f = faces[fi];
      if (!f) continue;
      for (const v of f) {
        const inc = adj.vertexToFaces.get(v);
        if (inc) inc.forEach((nf) => next.add(nf));
      }
    }
    return { vertices: [], edges: [], faces: Array.from(next) };
  } else {
    const next: number[] = [];
    for (const fi of cur) {
      const f = faces[fi];
      if (!f) continue;
      let allNeighborsSelected = true;
      for (let i = 0; i < f.length; i++) {
        const ek = edgeKeyOf(f[i], f[(i + 1) % f.length]);
        const inc = adj.edgeToFaces.get(ek) ?? [];
        for (const nf of inc) {
          if (!cur.has(nf)) {
            allNeighborsSelected = false;
            break;
          }
        }
        if (!allNeighborsSelected) break;
      }
      if (allNeighborsSelected) next.push(fi);
    }
    return { vertices: [], edges: [], faces: next };
  }
}

export function selectAllElements(
  data: GeometryData,
  elementMode: EditElementMode
): { vertices: number[]; edges: string[]; faces: number[] } {
  const faces = ensureFaces(data);
  if (elementMode === 'vertex') {
    const vCount = Math.floor(data.positions.length / 3);
    return {
      vertices: Array.from({ length: vCount }, (_, i) => i),
      edges: [],
      faces: [],
    };
  }
  if (elementMode === 'edge') {
    const adj = buildAdjacency(faces);
    return {
      vertices: [],
      edges: Array.from(adj.edgeToFaces.keys()),
      faces: [],
    };
  }
  return {
    vertices: [],
    edges: [],
    faces: Array.from({ length: faces.length }, (_, i) => i),
  };
}

export function invertSelection(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[]
): { vertices: number[]; edges: string[]; faces: number[] } {
  const all = selectAllElements(data, elementMode);
  if (elementMode === 'vertex') {
    const cur = new Set(selectedVertices);
    return { vertices: all.vertices.filter((v) => !cur.has(v)), edges: [], faces: [] };
  }
  if (elementMode === 'edge') {
    const cur = new Set(selectedEdges);
    return { vertices: [], edges: all.edges.filter((e) => !cur.has(e)), faces: [] };
  }
  const cur = new Set(selectedFaces);
  return { vertices: [], edges: [], faces: all.faces.filter((f) => !cur.has(f)) };
}

/**
 * Compact geometry by dropping unreferenced vertices and cleaning degenerate faces.
 */
function compactGeometry(
  positions: number[],
  faces: number[][],
  uvs: number[] | undefined,
  colors: number[] | undefined,
  flatShading: boolean
): GeometryData {
  const vCount = Math.floor(positions.length / 3);
  const used = new Int32Array(vCount).fill(-1);
  const cleanFaces: number[][] = [];

  for (const f of faces) {
    // Strip consecutive duplicates and wrap-around duplicates
    const dedup: number[] = [];
    for (let i = 0; i < f.length; i++) {
      const v = f[i];
      if (v < 0 || v >= vCount) continue;
      if (dedup.length === 0 || dedup[dedup.length - 1] !== v) {
        dedup.push(v);
      }
    }
    if (dedup.length > 1 && dedup[0] === dedup[dedup.length - 1]) {
      dedup.pop();
    }
    const unique = new Set(dedup);
    if (dedup.length >= 3 && unique.size >= 3) {
      cleanFaces.push(dedup);
      for (const v of dedup) {
        used[v] = 1;
      }
    }
  }

  const nextPositions: number[] = [];
  const nextUvs = uvs ? [] as number[] : undefined;
  const nextColors = colors ? [] as number[] : undefined;
  let nextIdx = 0;

  for (let i = 0; i < vCount; i++) {
    if (used[i] === 1) {
      used[i] = nextIdx++;
      nextPositions.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      if (nextUvs && uvs) nextUvs.push(uvs[i * 2] ?? 0, uvs[i * 2 + 1] ?? 0);
      if (nextColors && colors) {
        nextColors.push(colors[i * 3] ?? 1, colors[i * 3 + 1] ?? 1, colors[i * 3 + 2] ?? 1);
      }
    }
  }

  const remappedFaces = cleanFaces.map((f) => f.map((v) => used[v]));
  return finalizeGeometry(nextPositions, remappedFaces, {
    uvs: nextUvs,
    colors: nextColors,
    flatShading,
  });
}

/**
 * Merge by Distance (Weld): merges vertices within `threshold` using spatial bucketing,
 * remapping faces and removing degenerate edges/faces while keeping clean quad topology.
 */
export function mergeByDistance(
  data: GeometryData,
  threshold = 0.02,
  restrictToVertices?: number[]
): { geometry: GeometryData; mergedCount: number } {
  const faces = ensureFaces(data);
  const vCount = Math.floor(data.positions.length / 3);
  if (vCount === 0) return { geometry: data, mergedCount: 0 };

  const eps = Math.max(0.0005, threshold);
  const eps2 = eps * eps;
  const allowed =
    restrictToVertices && restrictToVertices.length > 1 ? new Set(restrictToVertices) : null;

  const remap = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) remap[i] = i;

  // Spatial hash buckets of cell size eps
  const buckets = new Map<string, number[]>();
  const cellOf = (x: number, y: number, z: number) => [
    Math.floor(x / eps),
    Math.floor(y / eps),
    Math.floor(z / eps),
  ];

  // Accumulate merged cluster sums for centered weld coordinates
  const sumsX = new Float64Array(vCount);
  const sumsY = new Float64Array(vCount);
  const sumsZ = new Float64Array(vCount);
  const counts = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    sumsX[i] = data.positions[i * 3];
    sumsY[i] = data.positions[i * 3 + 1];
    sumsZ[i] = data.positions[i * 3 + 2];
    counts[i] = 1;
  }

  let mergedCount = 0;
  for (let i = 0; i < vCount; i++) {
    if (allowed && !allowed.has(i)) continue;
    const x = data.positions[i * 3];
    const y = data.positions[i * 3 + 1];
    const z = data.positions[i * 3 + 2];
    const [cx, cy, cz] = cellOf(x, y, z);

    let target = -1;
    let bestD2 = eps2;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = buckets.get(`${cx + dx}_${cy + dy}_${cz + dz}`);
          if (!list) continue;
          for (const cand of list) {
            const ddx = x - data.positions[cand * 3];
            const ddy = y - data.positions[cand * 3 + 1];
            const ddz = z - data.positions[cand * 3 + 2];
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 <= bestD2) {
              bestD2 = d2;
              target = cand;
            }
          }
        }
      }
    }

    if (target >= 0) {
      remap[i] = target;
      sumsX[target] += x;
      sumsY[target] += y;
      sumsZ[target] += z;
      counts[target] += 1;
      mergedCount += 1;
    } else {
      const key = `${cx}_${cy}_${cz}`;
      const list = buckets.get(key);
      if (list) list.push(i);
      else buckets.set(key, [i]);
    }
  }

  if (mergedCount === 0) return { geometry: data, mergedCount: 0 };

  const positions = [...data.positions];
  for (let i = 0; i < vCount; i++) {
    if (remap[i] === i && counts[i] > 1) {
      positions[i * 3] = round4(sumsX[i] / counts[i]);
      positions[i * 3 + 1] = round4(sumsY[i] / counts[i]);
      positions[i * 3 + 2] = round4(sumsZ[i] / counts[i]);
    }
  }

  const nextFaces = faces.map((f) => f.map((v) => remap[v]));
  const compacted = compactGeometry(
    positions,
    nextFaces,
    data.uvs,
    data.colors,
    data.flatShading
  );
  return { geometry: compacted, mergedCount };
}

/**
 * Order a set of edges into connected vertex chains/loops.
 */
function extractEdgeLoops(edgeKeys: string[]): { vertices: number[]; closed: boolean }[] {
  const adj = new Map<number, number[]>();
  const edgeSet = new Set<string>();
  for (const ek of edgeKeys) {
    const [a, b] = parseEdgeKey(ek);
    if (a === b) continue;
    edgeSet.add(ek);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }

  const usedEdges = new Set<string>();
  const loops: { vertices: number[]; closed: boolean }[] = [];

  // Start open chains from degree-1 vertices first
  const degree1 = Array.from(adj.entries())
    .filter(([, nbs]) => nbs.length === 1)
    .map(([v]) => v);

  const traceFrom = (start: number) => {
    const nbs = adj.get(start) ?? [];
    for (const firstNext of nbs) {
      const ek0 = edgeKeyOf(start, firstNext);
      if (usedEdges.has(ek0)) continue;
      usedEdges.add(ek0);
      const chain = [start, firstNext];
      let prev = start;
      let curr = firstNext;

      while (true) {
        const nextNbs = (adj.get(curr) ?? []).filter(
          (n) => n !== prev && !usedEdges.has(edgeKeyOf(curr, n))
        );
        if (nextNbs.length === 0) break;
        const next = nextNbs[0];
        usedEdges.add(edgeKeyOf(curr, next));
        if (next === start) {
          loops.push({ vertices: chain, closed: true });
          return;
        }
        chain.push(next);
        prev = curr;
        curr = next;
      }

      // Check if endpoints close directly
      const closed = (adj.get(curr) ?? []).includes(start) && chain.length >= 3;
      if (closed) usedEdges.add(edgeKeyOf(curr, start));
      loops.push({ vertices: chain, closed });
    }
  };

  for (const v of degree1) traceFrom(v);
  for (const v of adj.keys()) traceFrom(v);

  return loops;
}

/**
 * Fill / Grid Fill (Blender `F`): creates a face (or quad-filled cap for even >= 6 loops)
 * from selected boundary edges or vertices.
 */
export function fillSelection(
  data: GeometryData,
  selectedVertices: number[],
  selectedEdges: string[]
): { geometry: GeometryData; addedFaces: number } {
  const faces = ensureFaces(data).map((f) => [...f]);
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  let loop: number[] = [];

  if (selectedEdges.length >= 2) {
    const loops = extractEdgeLoops(selectedEdges);
    if (loops.length > 0) {
      loops.sort((a, b) => b.vertices.length - a.vertices.length);
      loop = loops[0].vertices;
    }
  } else if (selectedVertices.length >= 3) {
    // Sort selected vertices angularly around their best-fit centroid plane
    const uniq = Array.from(new Set(selectedVertices));
    const center = computeSelectionCentroid(data, uniq);
    if (center && uniq.length >= 3) {
      // Compute rough plane normal from first 3 non-collinear verts
      const p0 = new THREE.Vector3(
        positions[uniq[0] * 3],
        positions[uniq[0] * 3 + 1],
        positions[uniq[0] * 3 + 2]
      );
      const p1 = new THREE.Vector3(
        positions[uniq[1] * 3],
        positions[uniq[1] * 3 + 1],
        positions[uniq[1] * 3 + 2]
      );
      const p2 = new THREE.Vector3(
        positions[uniq[2] * 3],
        positions[uniq[2] * 3 + 1],
        positions[uniq[2] * 3 + 2]
      );
      const n = new THREE.Vector3()
        .subVectors(p1, p0)
        .cross(new THREE.Vector3().subVectors(p2, p0));
      if (n.lengthSq() < 1e-8) n.set(0, 1, 0);
      n.normalize();
      const tangent = new THREE.Vector3(
        Math.abs(n.y) < 0.9 ? 0 : 1,
        Math.abs(n.y) < 0.9 ? 1 : 0,
        0
      )
        .cross(n)
        .normalize();
      const bitangent = new THREE.Vector3().crossVectors(n, tangent).normalize();
      const cVec = new THREE.Vector3(center[0], center[1], center[2]);

      loop = [...uniq].sort((a, b) => {
        const va = new THREE.Vector3(
          positions[a * 3] - cVec.x,
          positions[a * 3 + 1] - cVec.y,
          positions[a * 3 + 2] - cVec.z
        );
        const vb = new THREE.Vector3(
          positions[b * 3] - cVec.x,
          positions[b * 3 + 1] - cVec.y,
          positions[b * 3 + 2] - cVec.z
        );
        return (
          Math.atan2(va.dot(bitangent), va.dot(tangent)) -
          Math.atan2(vb.dot(bitangent), vb.dot(tangent))
        );
      });
    }
  }

  if (loop.length < 3) {
    return { geometry: data, addedFaces: 0 };
  }

  // Orient loop to match opposite half-edge direction of existing neighbor faces (if any)
  const existingHalfEdges = new Set<string>();
  for (const f of faces) {
    for (let i = 0; i < f.length; i++) {
      existingHalfEdges.add(`${f[i]}->${f[(i + 1) % f.length]}`);
    }
  }
  let sameDirCount = 0;
  let oppDirCount = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    if (existingHalfEdges.has(`${a}->${b}`)) sameDirCount++;
    if (existingHalfEdges.has(`${b}->${a}`)) oppDirCount++;
  }
  if (sameDirCount > oppDirCount) {
    loop.reverse();
  }

  let addedFaces = 0;
  if (loop.length === 3 || loop.length === 4) {
    faces.push(loop);
    addedFaces = 1;
  } else if (loop.length >= 6 && loop.length % 2 === 0) {
    // Pure-quad grid cap around centroid vertex!
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let cu = 0;
    let cv = 0;
    let cr = 0;
    let cg = 0;
    let cb = 0;
    for (const v of loop) {
      cx += positions[v * 3];
      cy += positions[v * 3 + 1];
      cz += positions[v * 3 + 2];
      if (uvs) {
        cu += uvs[v * 2] ?? 0;
        cv += uvs[v * 2 + 1] ?? 0;
      }
      if (colors) {
        cr += colors[v * 3] ?? 1;
        cg += colors[v * 3 + 1] ?? 1;
        cb += colors[v * 3 + 2] ?? 1;
      }
    }
    const n = loop.length;
    const centerIdx = Math.floor(positions.length / 3);
    positions.push(round4(cx / n), round4(cy / n), round4(cz / n));
    if (uvs) uvs.push(round4(cu / n), round4(cv / n));
    if (colors) colors.push(round4(cr / n), round4(cg / n), round4(cb / n));

    for (let i = 0; i < n; i += 2) {
      faces.push([centerIdx, loop[i], loop[(i + 1) % n], loop[(i + 2) % n]]);
      addedFaces += 1;
    }
  } else {
    faces.push(loop);
    addedFaces = 1;
  }

  return {
    geometry: finalizeGeometry(positions, faces, {
      uvs,
      colors,
      flatShading: data.flatShading,
    }),
    addedFaces,
  };
}

/**
 * Bridge Edge Loops: stitches two selected edge loops (or the outer boundary loops of two selected face groups)
 * together using twist-minimized pure quads.
 */
export function bridgeEdgeLoops(
  data: GeometryData,
  selectedEdges: string[],
  selectedFaces: number[] = []
): { geometry: GeometryData; addedQuads: number } {
  const faces = ensureFaces(data);
  let candidateEdges = [...selectedEdges];
  const dropFaceIndices = new Set<number>();

  // If called in face mode with >= 2 faces, extract their open boundary edge loops & remove the cap faces
  if (candidateEdges.length === 0 && selectedFaces.length >= 2) {
    const selSet = new Set(selectedFaces);
    const edgeCount = new Map<string, number>();
    for (const fi of selSet) {
      const f = faces[fi];
      if (!f) continue;
      dropFaceIndices.add(fi);
      for (let i = 0; i < f.length; i++) {
        const ek = edgeKeyOf(f[i], f[(i + 1) % f.length]);
        edgeCount.set(ek, (edgeCount.get(ek) ?? 0) + 1);
      }
    }
    candidateEdges = Array.from(edgeCount.entries())
      .filter(([, count]) => count === 1)
      .map(([ek]) => ek);
  }

  const loops = extractEdgeLoops(candidateEdges).filter((l) => l.vertices.length >= 3);
  if (loops.length < 2) {
    return { geometry: data, addedQuads: 0 };
  }

  const loopA = [...loops[0].vertices];
  let loopB = [...loops[1].vertices];
  const n = Math.min(loopA.length, loopB.length);
  if (n < 3) return { geometry: data, addedQuads: 0 };

  // Find optimal orientation (forward vs reversed) and rotation shift minimizing total squared distance
  const pos = data.positions;
  const distSq = (a: number, b: number) => {
    const dx = pos[a * 3] - pos[b * 3];
    const dy = pos[a * 3 + 1] - pos[b * 3 + 1];
    const dz = pos[a * 3 + 2] - pos[b * 3 + 2];
    return dx * dx + dy * dy + dz * dz;
  };

  let bestCost = Infinity;
  let bestB = loopB;
  for (const rev of [false, true]) {
    const cand = rev ? [...loopB].reverse() : [...loopB];
    for (let shift = 0; shift < cand.length; shift++) {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        const idxA = Math.floor((i * loopA.length) / n);
        const idxB = (shift + Math.floor((i * cand.length) / n)) % cand.length;
        cost += distSq(loopA[idxA], cand[idxB]);
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestB = cand.slice(shift).concat(cand.slice(0, shift));
      }
    }
  }
  loopB = bestB;

  const nextFaces = faces.filter((_, idx) => !dropFaceIndices.has(idx)).map((f) => [...f]);
  const closed = loops[0].closed && loops[1].closed;
  const segCount = closed ? n : n - 1;
  let addedQuads = 0;

  for (let i = 0; i < segCount; i++) {
    const a0 = loopA[Math.floor((i * loopA.length) / n) % loopA.length];
    const a1 = loopA[Math.floor(((i + 1) * loopA.length) / n) % loopA.length];
    const b0 = loopB[Math.floor((i * loopB.length) / n) % loopB.length];
    const b1 = loopB[Math.floor(((i + 1) * loopB.length) / n) % loopB.length];
    if (a0 !== a1 && b0 !== b1 && a0 !== b0 && a1 !== b1) {
      nextFaces.push([a0, a1, b1, b0]);
      addedQuads += 1;
    }
  }

  return {
    geometry: finalizeGeometry(data.positions, nextFaces, {
      uvs: data.uvs,
      colors: data.colors,
      flatShading: data.flatShading,
    }),
    addedQuads,
  };
}

/**
 * Delete selected vertices, edges, or faces cleanly and compact unreferenced vertices.
 */
export function deleteSelectedElements(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[]
): { geometry: GeometryData; deletedCount: number } {
  const faces = ensureFaces(data);
  let nextFaces: number[][] = [];
  let deletedCount = 0;

  if (elementMode === 'face') {
    const drop = new Set(selectedFaces);
    nextFaces = faces.filter((_, idx) => {
      if (drop.has(idx)) {
        deletedCount++;
        return false;
      }
      return true;
    });
  } else if (elementMode === 'edge') {
    const drop = new Set(selectedEdges);
    nextFaces = faces.filter((f) => {
      for (let i = 0; i < f.length; i++) {
        if (drop.has(edgeKeyOf(f[i], f[(i + 1) % f.length]))) {
          deletedCount++;
          return false;
        }
      }
      return true;
    });
  } else {
    const drop = new Set(selectedVertices);
    nextFaces = faces.filter((f) => {
      if (f.some((v) => drop.has(v))) {
        deletedCount++;
        return false;
      }
      return true;
    });
  }

  if (nextFaces.length === 0) {
    // Keep mesh non-empty so scene never breaks
    return { geometry: data, deletedCount: 0 };
  }

  return {
    geometry: compactGeometry(
      data.positions,
      nextFaces,
      data.uvs,
      data.colors,
      data.flatShading
    ),
    deletedCount,
  };
}

/**
 * Dissolve selected interior edges (merges the two adjacent faces without leaving a hole)
 * or selected interior vertices (merges surrounding fan into one polygon).
 */
export function dissolveSelectedElements(
  data: GeometryData,
  elementMode: EditElementMode,
  selectedVertices: number[],
  selectedEdges: string[],
  selectedFaces: number[]
): { geometry: GeometryData; dissolvedCount: number } {
  if (elementMode === 'face') {
    // Dissolving faces removes interior shared edges among selected faces!
    const faces = ensureFaces(data);
    const selSet = new Set(selectedFaces);
    const edgeUse = new Map<string, number>();
    for (const fi of selSet) {
      const f = faces[fi];
      if (!f) continue;
      for (let i = 0; i < f.length; i++) {
        const ek = edgeKeyOf(f[i], f[(i + 1) % f.length]);
        edgeUse.set(ek, (edgeUse.get(ek) ?? 0) + 1);
      }
    }
    const interiorEdges = Array.from(edgeUse.entries())
      .filter(([, c]) => c === 2)
      .map(([ek]) => ek);
    if (interiorEdges.length === 0) return { geometry: data, dissolvedCount: 0 };
    return dissolveSelectedElements(data, 'edge', [], interiorEdges, []);
  }

  const faces = ensureFaces(data).map((f) => [...f]);
  let dissolvedCount = 0;

  if (elementMode === 'edge') {
    const edgeQueue = [...selectedEdges];
    for (const ek of edgeQueue) {
      const [u, v] = parseEdgeKey(ek);
      const incident: number[] = [];
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        if (!f || f.length < 3) continue;
        for (let i = 0; i < f.length; i++) {
          const a = f[i];
          const b = f[(i + 1) % f.length];
          if ((a === u && b === v) || (a === v && b === u)) {
            incident.push(fi);
            break;
          }
        }
      }
      if (incident.length !== 2) continue;

      const f1 = faces[incident[0]];
      const f2 = faces[incident[1]];
      // Find shared directed edge in f1 (a -> b) and opposite in f2 (b -> a)
      let i1 = -1;
      let a = u;
      let b = v;
      for (let i = 0; i < f1.length; i++) {
        const ca = f1[i];
        const cb = f1[(i + 1) % f1.length];
        if ((ca === u && cb === v) || (ca === v && cb === u)) {
          i1 = i;
          a = ca;
          b = cb;
          break;
        }
      }
      let i2 = -1;
      for (let i = 0; i < f2.length; i++) {
        if (f2[i] === b && f2[(i + 1) % f2.length] === a) {
          i2 = i;
          break;
        }
      }
      if (i1 < 0 || i2 < 0) continue;

      // Splice f1 and f2 along shared edge (a -> b) / (b -> a)
      const merged: number[] = [];
      // From f1 starting after b around to a (inclusive)
      for (let step = 1; step < f1.length; step++) {
        merged.push(f1[(i1 + 1 + step) % f1.length]);
      }
      // From f2 starting after a around to b (inclusive)
      for (let step = 1; step < f2.length; step++) {
        merged.push(f2[(i2 + 1 + step) % f2.length]);
      }

      if (merged.length >= 3 && new Set(merged).size >= 3) {
        faces[incident[0]] = merged;
        faces[incident[1]] = [];
        dissolvedCount += 1;
      }
    }

    const surviving = faces.filter((f) => f.length >= 3);
    if (dissolvedCount === 0 || surviving.length === 0) {
      return { geometry: data, dissolvedCount: 0 };
    }
    return {
      geometry: compactGeometry(
        data.positions,
        surviving,
        data.uvs,
        data.colors,
        data.flatShading
      ),
      dissolvedCount,
    };
  }

  // Vertex dissolve: dissolve all edges incident to each selected vertex
  const adj = buildAdjacency(faces);
  const incidentEdges = new Set<string>();
  for (const v of selectedVertices) {
    const nbs = adj.vertToVerts.get(v);
    if (!nbs) continue;
    for (const nb of nbs) {
      incidentEdges.add(edgeKeyOf(v, nb));
    }
  }
  if (incidentEdges.size === 0) return { geometry: data, dissolvedCount: 0 };
  const res = dissolveSelectedElements(data, 'edge', [], Array.from(incidentEdges), []);
  // Also strip the dissolved vertex from any merged polygons that still reference it cleanly
  const dropSet = new Set(selectedVertices);
  const cleanedFaces = ensureFaces(res.geometry)
    .map((f) => f.filter((v) => !dropSet.has(v)))
    .filter((f) => f.length >= 3);
  if (cleanedFaces.length === 0) return res;

  return {
    geometry: compactGeometry(
      res.geometry.positions,
      cleanedFaces,
      res.geometry.uvs,
      res.geometry.colors,
      res.geometry.flatShading
    ),
    dissolvedCount: Math.max(res.dissolvedCount, selectedVertices.length),
  };
}

/**
 * Recalculate Normals Outside: enforces consistent CCW winding across each connected component
 * via BFS edge orientation matching, then verifies positive signed volume per component.
 */
export function recalculateNormalsOutside(
  data: GeometryData
): { geometry: GeometryData; flippedCount: number } {
  const faces = ensureFaces(data).map((f) => [...f]);
  const fCount = faces.length;
  if (fCount === 0) return { geometry: data, flippedCount: 0 };

  const adj = buildAdjacency(faces);
  const visited = new Uint8Array(fCount);
  let flippedCount = 0;

  const hasDirectedEdge = (f: number[], a: number, b: number) => {
    for (let i = 0; i < f.length; i++) {
      if (f[i] === a && f[(i + 1) % f.length] === b) return true;
    }
    return false;
  };

  for (let start = 0; start < fCount; start++) {
    if (visited[start]) continue;
    const comp: number[] = [start];
    visited[start] = 1;
    const queue: number[] = [start];

    while (queue.length > 0) {
      const fi = queue.shift()!;
      const f = faces[fi];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        const ek = edgeKeyOf(a, b);
        const inc = adj.edgeToFaces.get(ek) ?? [];
        for (const nb of inc) {
          if (visited[nb]) continue;
          visited[nb] = 1;
          // Neighbor should traverse shared edge in opposite direction (b -> a)
          if (hasDirectedEdge(faces[nb], a, b)) {
            faces[nb].reverse();
            flippedCount += 1;
          }
          comp.push(nb);
          queue.push(nb);
        }
      }
    }

    // Compute signed volume of this connected component to ensure outward orientation
    let signedVol = 0;
    const pos = data.positions;
    for (const fi of comp) {
      const f = faces[fi];
      const v0 = f[0];
      const ax = pos[v0 * 3];
      const ay = pos[v0 * 3 + 1];
      const az = pos[v0 * 3 + 2];
      for (let i = 1; i < f.length - 1; i++) {
        const v1 = f[i];
        const v2 = f[i + 1];
        const bx = pos[v1 * 3];
        const by = pos[v1 * 3 + 1];
        const bz = pos[v1 * 3 + 2];
        const cx = pos[v2 * 3];
        const cy = pos[v2 * 3 + 1];
        const cz = pos[v2 * 3 + 2];
        signedVol +=
          ax * (by * cz - bz * cy) +
          ay * (bz * cx - bx * cz) +
          az * (bx * cy - by * cx);
      }
    }

    // For open planar shells where volume ~ 0, align average normal away from centroid
    if (signedVol < -1e-5) {
      for (const fi of comp) {
        faces[fi].reverse();
        flippedCount += 1;
      }
    } else if (Math.abs(signedVol) <= 1e-5) {
      // Check face normal alignment against component centroid
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let cnt = 0;
      for (const fi of comp) {
        for (const v of faces[fi]) {
          cx += pos[v * 3];
          cy += pos[v * 3 + 1];
          cz += pos[v * 3 + 2];
          cnt++;
        }
      }
      if (cnt > 0) {
        cx /= cnt;
        cy /= cnt;
        cz /= cnt;
        let dotSum = 0;
        for (const fi of comp) {
          const n = computeFaceNormal(pos, faces[fi]);
          const v0 = faces[fi][0];
          dotSum +=
            (pos[v0 * 3] - cx) * n[0] +
            (pos[v0 * 3 + 1] - cy) * n[1] +
            (pos[v0 * 3 + 2] - cz) * n[2];
        }
        if (dotSum < -1e-4) {
          for (const fi of comp) {
            faces[fi].reverse();
            flippedCount += 1;
          }
        }
      }
    }
  }

  return {
    geometry: finalizeGeometry(data.positions, faces, {
      uvs: data.uvs,
      colors: data.colors,
      flatShading: data.flatShading,
    }),
    flippedCount,
  };
}
