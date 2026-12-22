import type {
  GeometryData,
  SculptBrush,
  SliceAxis,
  Vec3Tuple,
} from './types';

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function edgeKeyOf(a: number, b: number): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function parseEdgeKey(key: string): [number, number] {
  const [a, b] = key.split('_');
  return [Number(a), Number(b)];
}

export interface TriangulationResult {
  indices: number[];
  /**
   * Length = triCount * 3. For each triangle (a, b, c):
   * - slot 0 (opposite a -> edge b-c): 1 if internal diagonal, 0 if real polygon edge
   * - slot 1 (opposite b -> edge c-a): 1 if internal diagonal, 0 if real polygon edge
   * - slot 2 (opposite c -> edge a-b): 1 if internal diagonal, 0 if real polygon edge
   */
  edgeMasks: number[];
  /** Maps every emitted triangle index back to its source polygon face index. */
  triToFace: number[];
}

/**
 * Fan-triangulate polygon faces while tracking which triangle edges are real polygon borders
 * vs. internal triangulation diagonals so the wireframe shader can cleanly hide diagonals.
 */
export function triangulateFaces(faces: number[][]): TriangulationResult {
  const indices: number[] = [];
  const edgeMasks: number[] = [];
  const triToFace: number[] = [];

  for (let fIdx = 0; fIdx < faces.length; fIdx++) {
    const face = faces[fIdx];
    const n = face.length;
    if (n < 3) continue;

    if (n === 3) {
      indices.push(face[0], face[1], face[2]);
      // All 3 edges are real polygon borders
      edgeMasks.push(0, 0, 0);
      triToFace.push(fIdx);
      continue;
    }

    for (let i = 1; i < n - 1; i++) {
      const a = face[0];
      const b = face[i];
      const c = face[i + 1];
      indices.push(a, b, c);
      // Edge b-c (opposite a) is ALWAYS a real polygon border.
      // Edge c-a (opposite b) is a real border only on the last fan triangle (i === n - 2).
      // Edge a-b (opposite c) is a real border only on the first fan triangle (i === 1).
      const maskBC = 0;
      const maskCA = i === n - 2 ? 0 : 1;
      const maskAB = i === 1 ? 0 : 1;
      edgeMasks.push(maskBC, maskCA, maskAB);
      triToFace.push(fIdx);
    }
  }

  return { indices, edgeMasks, triToFace };
}

/**
 * Ensure a GeometryData object carries explicit polygon faces.
 * Automatically migrates legacy triangle-only meshes by merging coplanar adjacent triangle pairs into quads.
 */
export function ensureFaces(data: GeometryData): number[][] {
  if (data.faces && data.faces.length > 0) {
    return data.faces;
  }

  const triCount = Math.floor(data.indices.length / 3);
  const tris: [number, number, number][] = [];
  const edgeMap = new Map<string, number[]>();

  for (let i = 0; i < triCount; i++) {
    const a = data.indices[i * 3];
    const b = data.indices[i * 3 + 1];
    const c = data.indices[i * 3 + 2];
    tris.push([a, b, c]);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const ek = edgeKeyOf(u, v);
      const list = edgeMap.get(ek);
      if (list) list.push(i);
      else edgeMap.set(ek, [i]);
    }
  }

  const used = new Uint8Array(triCount);
  const faces: number[][] = [];

  for (let i = 0; i < triCount; i++) {
    if (used[i]) continue;
    const t1 = tris[i];
    const n1 = computeFaceNormal(data.positions, t1);
    let merged = false;

    const edges: [number, number, number][] = [
      [t1[0], t1[1], t1[2]],
      [t1[1], t1[2], t1[0]],
      [t1[2], t1[0], t1[1]],
    ];

    for (const [u, v, opp1] of edges) {
      const ek = edgeKeyOf(u, v);
      const adj = edgeMap.get(ek);
      if (!adj || adj.length !== 2) continue;
      const otherIdx = adj[0] === i ? adj[1] : adj[0];
      if (used[otherIdx]) continue;
      const t2 = tris[otherIdx];
      const n2 = computeFaceNormal(data.positions, t2);
      const dot = n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2];
      // Merge nearly-coplanar triangles sharing an edge into a clean quad
      if (dot > 0.96) {
        const opp2 = t2.find((idx) => idx !== u && idx !== v);
        if (opp2 !== undefined && opp2 !== opp1) {
          used[i] = 1;
          used[otherIdx] = 1;
          faces.push([opp1, u, opp2, v]);
          merged = true;
          break;
        }
      }
    }

    if (!merged) {
      used[i] = 1;
      faces.push([t1[0], t1[1], t1[2]]);
    }
  }

  return faces;
}

/**
 * Rebuild GeometryData with synchronized `faces` and triangulated `indices`.
 */
export function finalizeGeometry(
  positions: number[],
  faces: number[][],
  options: {
    uvs?: number[];
    colors?: number[];
    flatShading?: boolean;
  } = {}
): GeometryData {
  const cleanFaces = faces.filter((f) => f.length >= 3);
  const { indices } = triangulateFaces(cleanFaces);
  return {
    positions,
    indices,
    faces: cleanFaces,
    uvs: options.uvs,
    colors: options.colors,
    flatShading: options.flatShading ?? false,
  };
}

export interface MeshAdjacency {
  edgeToFaces: Map<string, number[]>;
  edgeVertices: Map<string, [number, number]>;
  vertexToEdges: Map<number, Set<string>>;
  vertexToFaces: Map<number, Set<number>>;
  vertToVerts: Map<number, Set<number>>;
}

export function buildAdjacency(faces: number[][]): MeshAdjacency {
  const edgeToFaces = new Map<string, number[]>();
  const edgeVertices = new Map<string, [number, number]>();
  const vertexToEdges = new Map<number, Set<string>>();
  const vertexToFaces = new Map<number, Set<number>>();
  const vertToVerts = new Map<number, Set<number>>();

  const addVertEdge = (v: number, ek: string) => {
    let set = vertexToEdges.get(v);
    if (!set) {
      set = new Set();
      vertexToEdges.set(v, set);
    }
    set.add(ek);
  };

  const addVertFace = (v: number, fIdx: number) => {
    let set = vertexToFaces.get(v);
    if (!set) {
      set = new Set();
      vertexToFaces.set(v, set);
    }
    set.add(fIdx);
  };

  const addVertNeighbor = (a: number, b: number) => {
    let set = vertToVerts.get(a);
    if (!set) {
      set = new Set();
      vertToVerts.set(a, set);
    }
    set.add(b);
  };

  for (let fIdx = 0; fIdx < faces.length; fIdx++) {
    const face = faces[fIdx];
    const n = face.length;
    for (let i = 0; i < n; i++) {
      const u = face[i];
      const v = face[(i + 1) % n];
      const ek = edgeKeyOf(u, v);
      if (!edgeVertices.has(ek)) {
        edgeVertices.set(ek, [Math.min(u, v), Math.max(u, v)]);
      }
      const list = edgeToFaces.get(ek);
      if (list) {
        if (!list.includes(fIdx)) list.push(fIdx);
      } else {
        edgeToFaces.set(ek, [fIdx]);
      }
      addVertEdge(u, ek);
      addVertEdge(v, ek);
      addVertFace(u, fIdx);
      addVertNeighbor(u, v);
      addVertNeighbor(v, u);
    }
  }

  return { edgeToFaces, edgeVertices, vertexToEdges, vertexToFaces, vertToVerts };
}

/**
 * Find the opposite edge inside a quad face given one of its edges.
 */
function findOppositeQuadEdge(face: number[], u: number, v: number): [number, number] | null {
  if (face.length !== 4) return null;
  const idxU = face.indexOf(u);
  const idxV = face.indexOf(v);
  if (idxU === -1 || idxV === -1) return null;
  if ((idxU + 1) % 4 === idxV) {
    return [face[(idxU + 2) % 4], face[(idxU + 3) % 4]];
  }
  if ((idxV + 1) % 4 === idxU) {
    return [face[(idxV + 2) % 4], face[(idxV + 3) % 4]];
  }
  return null;
}

/**
 * Walk across parallel opposite edges through connected quads (used for Blender-style Loop Cut `Ctrl+R`).
 */
export function findEdgeRing(faces: number[][], startEdgeKey: string): string[] {
  const adj = buildAdjacency(faces);
  const startVerts = adj.edgeVertices.get(startEdgeKey);
  if (!startVerts) return [startEdgeKey];

  const ring = new Set<string>([startEdgeKey]);
  const walk = (initialFace: number, initialEdge: string) => {
    let currFace = initialFace;
    let currEdge = initialEdge;
    let guard = 0;
    while (guard++ < faces.length + 4) {
      const f = faces[currFace];
      const [u, v] = parseEdgeKey(currEdge);
      const opp = findOppositeQuadEdge(f, u, v);
      if (!opp) break;
      const oppKey = edgeKeyOf(opp[0], opp[1]);
      if (ring.has(oppKey)) break;
      ring.add(oppKey);
      const adjFaces = adj.edgeToFaces.get(oppKey) ?? [];
      const nextFace = adjFaces.find((fi) => fi !== currFace);
      if (nextFace === undefined) break;
      currFace = nextFace;
      currEdge = oppKey;
    }
  };

  const adjStart = adj.edgeToFaces.get(startEdgeKey) ?? [];
  if (adjStart[0] !== undefined) walk(adjStart[0], startEdgeKey);
  if (adjStart[1] !== undefined) walk(adjStart[1], startEdgeKey);

  return Array.from(ring);
}

/**
 * Walk along a continuous edge loop across valence-4 quad junctions (Blender `Alt+Click`).
 */
export function findEdgeLoop(faces: number[][], startEdgeKey: string): string[] {
  const adj = buildAdjacency(faces);
  const startVerts = adj.edgeVertices.get(startEdgeKey);
  if (!startVerts) return [startEdgeKey];

  const loop = new Set<string>([startEdgeKey]);

  const stepFromVertex = (edgeKey: string, vert: number): string | null => {
    const incidentEdges = adj.vertexToEdges.get(vert);
    if (!incidentEdges || incidentEdges.size !== 4) return null;
    const edgeFaces = new Set(adj.edgeToFaces.get(edgeKey) ?? []);
    // Pick the unique incident edge that does NOT share a face with edgeKey
    for (const cand of incidentEdges) {
      if (cand === edgeKey) continue;
      const candFaces = adj.edgeToFaces.get(cand) ?? [];
      const shares = candFaces.some((fi) => edgeFaces.has(fi));
      if (!shares) return cand;
    }
    return null;
  };

  const walk = (initialVert: number) => {
    let currEdge = startEdgeKey;
    let currVert = initialVert;
    let guard = 0;
    while (guard++ < faces.length * 2) {
      const nextEdge = stepFromVertex(currEdge, currVert);
      if (!nextEdge || loop.has(nextEdge)) break;
      loop.add(nextEdge);
      const [a, b] = parseEdgeKey(nextEdge);
      currVert = a === currVert ? b : a;
      currEdge = nextEdge;
    }
  };

  walk(startVerts[0]);
  walk(startVerts[1]);
  return Array.from(loop);
}

export function computeFaceCenter(positions: number[], face: number[]): Vec3Tuple {
  let x = 0,
    y = 0,
    z = 0;
  for (const idx of face) {
    x += positions[idx * 3];
    y += positions[idx * 3 + 1];
    z += positions[idx * 3 + 2];
  }
  const inv = face.length > 0 ? 1 / face.length : 1;
  return [x * inv, y * inv, z * inv];
}

export function computeFaceNormal(positions: number[], face: number[]): Vec3Tuple {
  if (face.length < 3) return [0, 1, 0];
  // Newell's method handles arbitrary non-planar quads robustly
  let nx = 0,
    ny = 0,
    nz = 0;
  const n = face.length;
  for (let i = 0; i < n; i++) {
    const a = face[i] * 3;
    const b = face[(i + 1) % n] * 3;
    const ax = positions[a],
      ay = positions[a + 1],
      az = positions[a + 2];
    const bx = positions[b],
      by = positions[b + 1],
      bz = positions[b + 2];
    nx += (ay - by) * (az + bz);
    ny += (az - bz) * (ax + bx);
    nz += (ax - bx) * (ay + by);
  }
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-8) return [0, 1, 0];
  return [nx / len, ny / len, nz / len];
}

export function computeVertexNormals(positions: number[], faces: number[][]): number[] {
  const vCount = Math.floor(positions.length / 3);
  const normals = new Float64Array(vCount * 3);

  for (const face of faces) {
    const [nx, ny, nz] = computeFaceNormal(positions, face);
    for (const idx of face) {
      normals[idx * 3] += nx;
      normals[idx * 3 + 1] += ny;
      normals[idx * 3 + 2] += nz;
    }
  }

  const out = new Array<number>(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-8) {
      out[i * 3] = 0;
      out[i * 3 + 1] = 1;
      out[i * 3 + 2] = 0;
    } else {
      out[i * 3] = nx / len;
      out[i * 3 + 1] = ny / len;
      out[i * 3 + 2] = nz / len;
    }
  }
  return out;
}

function pushInterpolatedVertex(
  positions: number[],
  uvs: number[] | undefined,
  colors: number[] | undefined,
  indices: number[],
  weights?: number[]
): number {
  const count = indices.length;
  let px = 0, py = 0, pz = 0;
  let u = 0, v = 0;
  let cr = 0, cg = 0, cb = 0;
  let wSum = 0;

  for (let i = 0; i < count; i++) {
    const idx = indices[i];
    const w = weights ? weights[i] : 1;
    wSum += w;
    px += positions[idx * 3] * w;
    py += positions[idx * 3 + 1] * w;
    pz += positions[idx * 3 + 2] * w;
    if (uvs) {
      u += (uvs[idx * 2] ?? 0) * w;
      v += (uvs[idx * 2 + 1] ?? 0) * w;
    }
    if (colors) {
      cr += (colors[idx * 3] ?? 1) * w;
      cg += (colors[idx * 3 + 1] ?? 1) * w;
      cb += (colors[idx * 3 + 2] ?? 1) * w;
    }
  }

  const inv = wSum > 1e-8 ? 1 / wSum : 1;
  const newIdx = positions.length / 3;
  positions.push(round4(px * inv), round4(py * inv), round4(pz * inv));
  if (uvs) uvs.push(round4(u * inv), round4(v * inv));
  if (colors) colors.push(round4(cr * inv), round4(cg * inv), round4(cb * inv));
  return newIdx;
}

function cloneVertex(
  positions: number[],
  uvs: number[] | undefined,
  colors: number[] | undefined,
  srcIdx: number,
  offset: Vec3Tuple = [0, 0, 0]
): number {
  const newIdx = positions.length / 3;
  positions.push(
    round4(positions[srcIdx * 3] + offset[0]),
    round4(positions[srcIdx * 3 + 1] + offset[1]),
    round4(positions[srcIdx * 3 + 2] + offset[2])
  );
  if (uvs) uvs.push(uvs[srcIdx * 2] ?? 0, uvs[srcIdx * 2 + 1] ?? 0);
  if (colors) colors.push(colors[srcIdx * 3] ?? 1, colors[srcIdx * 3 + 1] ?? 1, colors[srcIdx * 3 + 2] ?? 1);
  return newIdx;
}

// ---------------------------------------------------------------------------
// Modeling Operators (Pure Quad-Preserving)
// ---------------------------------------------------------------------------

/**
 * Extrude selected faces outward along their averaged normal, building clean quad side walls.
 */
export function extrudeFaces(
  data: GeometryData,
  faceIndices: number[],
  amount = 0.22
): { geometry: GeometryData; newFaceIndices: number[] } {
  const faces = ensureFaces(data);
  const selected = new Set(faceIndices.filter((i) => i >= 0 && i < faces.length));
  if (selected.size === 0) return { geometry: data, newFaceIndices: [] };

  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  // Average outward normal across selected faces
  let nx = 0, ny = 0, nz = 0;
  for (const fi of selected) {
    const fn = computeFaceNormal(positions, faces[fi]);
    nx += fn[0];
    ny += fn[1];
    nz += fn[2];
  }
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const offset: Vec3Tuple = [(nx / nLen) * amount, (ny / nLen) * amount, (nz / nLen) * amount];

  // Count how many selected faces touch each directed edge to find outer boundary edges
  const directedCount = new Map<string, number>();
  const vertsToDuplicate = new Set<number>();
  for (const fi of selected) {
    const f = faces[fi];
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      vertsToDuplicate.add(a);
      const dk = `${a}->${b}`;
      directedCount.set(dk, (directedCount.get(dk) ?? 0) + 1);
    }
  }

  const dupMap = new Map<number, number>();
  for (const v of vertsToDuplicate) {
    dupMap.set(v, cloneVertex(positions, uvs, colors, v, offset));
  }

  // Keep unselected faces untouched
  const nextFaces: number[][] = [];
  for (let i = 0; i < faces.length; i++) {
    if (!selected.has(i)) nextFaces.push([...faces[i]]);
  }

  // Build quad side walls for every directed edge whose opposite is NOT in the selection
  for (const fi of selected) {
    const f = faces[fi];
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      if (!directedCount.has(`${b}->${a}`)) {
        const a2 = dupMap.get(a)!;
        const b2 = dupMap.get(b)!;
        // Maintain outward winding matching original face edge a->b
        nextFaces.push([a, b, b2, a2]);
      }
    }
  }

  // Add extruded top faces
  const newFaceIndices: number[] = [];
  for (const fi of selected) {
    const f = faces[fi];
    newFaceIndices.push(nextFaces.length);
    nextFaces.push(f.map((v) => dupMap.get(v)!));
  }

  return {
    geometry: finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading }),
    newFaceIndices,
  };
}

/**
 * Extrude selected edges along their averaged adjacent-face normal, creating clean new quad strips.
 */
export function extrudeEdges(
  data: GeometryData,
  edgeKeys: string[],
  amount = 0.2
): { geometry: GeometryData; newEdgeKeys: string[] } {
  const faces = ensureFaces(data);
  if (edgeKeys.length === 0) return { geometry: data, newEdgeKeys: [] };

  const adj = buildAdjacency(faces);
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  const validEdges = edgeKeys.filter((ek) => adj.edgeVertices.has(ek));
  if (validEdges.length === 0) return { geometry: data, newEdgeKeys: [] };

  // Compute average normal from adjacent faces
  let nx = 0, ny = 0, nz = 0;
  for (const ek of validEdges) {
    for (const fi of adj.edgeToFaces.get(ek) ?? []) {
      const fn = computeFaceNormal(positions, faces[fi]);
      nx += fn[0];
      ny += fn[1];
      nz += fn[2];
    }
  }
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const offset: Vec3Tuple = [(nx / nLen) * amount, (ny / nLen) * amount, (nz / nLen) * amount];

  const dupMap = new Map<number, number>();
  const getDup = (v: number) => {
    const ex = dupMap.get(v);
    if (ex !== undefined) return ex;
    const created = cloneVertex(positions, uvs, colors, v, offset);
    dupMap.set(v, created);
    return created;
  };

  const nextFaces = faces.map((f) => [...f]);
  const newEdgeKeys: string[] = [];

  for (const ek of validEdges) {
    const [u, v] = parseEdgeKey(ek);
    const u2 = getDup(u);
    const v2 = getDup(v);
    nextFaces.push([u, v, v2, u2]);
    newEdgeKeys.push(edgeKeyOf(u2, v2));
  }

  return {
    geometry: finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading }),
    newEdgeKeys,
  };
}

/**
 * Inset each selected face inward toward its centroid, bridging border to inner polygon with clean quads.
 */
export function insetFaces(
  data: GeometryData,
  faceIndices: number[],
  thickness = 0.25
): { geometry: GeometryData; newFaceIndices: number[] } {
  const faces = ensureFaces(data);
  const selected = new Set(faceIndices.filter((i) => i >= 0 && i < faces.length));
  if (selected.size === 0) return { geometry: data, newFaceIndices: [] };

  const t = Math.max(0.04, Math.min(0.85, thickness));
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  const nextFaces: number[][] = [];
  const newFaceIndices: number[] = [];

  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    if (!selected.has(fi)) {
      nextFaces.push([...f]);
      continue;
    }

    const center = computeFaceCenter(positions, f);
    const innerVerts: number[] = [];
    for (const vIdx of f) {
      const x = positions[vIdx * 3];
      const y = positions[vIdx * 3 + 1];
      const z = positions[vIdx * 3 + 2];
      const newIdx = positions.length / 3;
      positions.push(
        round4(x + (center[0] - x) * t),
        round4(y + (center[1] - y) * t),
        round4(z + (center[2] - z) * t)
      );
      if (uvs) uvs.push(uvs[vIdx * 2] ?? 0, uvs[vIdx * 2 + 1] ?? 0);
      if (colors) colors.push(colors[vIdx * 3] ?? 1, colors[vIdx * 3 + 1] ?? 1, colors[vIdx * 3 + 2] ?? 1);
      innerVerts.push(newIdx);
    }

    const n = f.length;
    for (let i = 0; i < n; i++) {
      const a = f[i];
      const b = f[(i + 1) % n];
      const bIn = innerVerts[(i + 1) % n];
      const aIn = innerVerts[i];
      nextFaces.push([a, b, bIn, aIn]);
    }
    newFaceIndices.push(nextFaces.length);
    nextFaces.push(innerVerts);
  }

  return {
    geometry: finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading }),
    newFaceIndices,
  };
}

/**
 * Bevel (chamfer) selected edges by pulling vertices slightly into each adjacent face and inserting a crisp bevel quad.
 */
export function bevelEdges(
  data: GeometryData,
  edgeKeys: string[],
  width = 0.08
): GeometryData {
  const faces = ensureFaces(data);
  if (edgeKeys.length === 0) return data;

  const adj = buildAdjacency(faces);
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  const targetEdgeSet = new Set(edgeKeys.filter((ek) => (adj.edgeToFaces.get(ek)?.length ?? 0) === 2));
  if (targetEdgeSet.size === 0) return data;

  const clampW = Math.max(0.01, Math.min(0.45, width));
  // Split vertex per (faceIndex, vertexIndex) for vertices on beveled edges
  const splitMap = new Map<string, number>();

  const nextFaces: number[][] = [];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    const center = computeFaceCenter(positions, f);
    const updatedFace: number[] = [];

    for (let i = 0; i < f.length; i++) {
      const v = f[i];
      const prev = f[(i - 1 + f.length) % f.length];
      const next = f[(i + 1) % f.length];
      const touchesBevel =
        targetEdgeSet.has(edgeKeyOf(v, prev)) || targetEdgeSet.has(edgeKeyOf(v, next));

      if (!touchesBevel) {
        updatedFace.push(v);
        continue;
      }

      const vx = positions[v * 3];
      const vy = positions[v * 3 + 1];
      const vz = positions[v * 3 + 2];
      const dx = center[0] - vx;
      const dy = center[1] - vy;
      const dz = center[2] - vz;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const step = Math.min(clampW, dist * 0.42);
      const newIdx = positions.length / 3;
      positions.push(
        round4(vx + (dx / dist) * step),
        round4(vy + (dy / dist) * step),
        round4(vz + (dz / dist) * step)
      );
      if (uvs) uvs.push(uvs[v * 2] ?? 0, uvs[v * 2 + 1] ?? 0);
      if (colors) colors.push(colors[v * 3] ?? 1, colors[v * 3 + 1] ?? 1, colors[v * 3 + 2] ?? 1);
      splitMap.set(`${fi}:${v}`, newIdx);
      updatedFace.push(newIdx);
    }

    nextFaces.push(updatedFace);
  }

  // Insert chamfer quad bridging each beveled edge between its two adjacent shrunk faces
  for (const ek of targetEdgeSet) {
    const [u, v] = parseEdgeKey(ek);
    const [f1, f2] = adj.edgeToFaces.get(ek)!;
    const u1 = splitMap.get(`${f1}:${u}`);
    const v1 = splitMap.get(`${f1}:${v}`);
    const u2 = splitMap.get(`${f2}:${u}`);
    const v2 = splitMap.get(`${f2}:${v}`);
    if (u1 !== undefined && v1 !== undefined && u2 !== undefined && v2 !== undefined) {
      // Match winding relative to f1
      const face1 = faces[f1];
      const iu = face1.indexOf(u);
      const iv = face1.indexOf(v);
      if ((iu + 1) % face1.length === iv) {
        nextFaces.push([v1, u1, u2, v2]);
      } else {
        nextFaces.push([u1, v1, v2, u2]);
      }
    }
  }

  return finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading });
}

/**
 * Bevel selected faces by shrinking them slightly inward and lifting along their normal.
 */
export function bevelFaces(
  data: GeometryData,
  faceIndices: number[],
  width = 0.08
): { geometry: GeometryData; newFaceIndices: number[] } {
  const { geometry: insetGeom, newFaceIndices } = insetFaces(data, faceIndices, Math.min(0.45, Math.max(0.06, width * 2.5)));
  if (newFaceIndices.length === 0) return { geometry: data, newFaceIndices: [] };
  const positions = [...insetGeom.positions];
  const faces = ensureFaces(insetGeom);
  const movedVerts = new Set<number>();

  for (const fi of newFaceIndices) {
    const fn = computeFaceNormal(positions, faces[fi]);
    for (const v of faces[fi]) {
      if (movedVerts.has(v)) continue;
      movedVerts.add(v);
      positions[v * 3] = round4(positions[v * 3] + fn[0] * width * 0.65);
      positions[v * 3 + 1] = round4(positions[v * 3 + 1] + fn[1] * width * 0.65);
      positions[v * 3 + 2] = round4(positions[v * 3 + 2] + fn[2] * width * 0.65);
    }
  }

  return {
    geometry: finalizeGeometry(positions, faces, {
      uvs: insetGeom.uvs,
      colors: insetGeom.colors,
      flatShading: data.flatShading,
    }),
    newFaceIndices,
  };
}

/**
 * Real Blender-style Loop Cut (`Ctrl+R`): splits the entire quad edge ring passing through `startEdgeKey`.
 */
export function loopCutEdge(
  data: GeometryData,
  startEdgeKey: string,
  slide = 0 // -1 .. +1 (0 = center)
): { geometry: GeometryData; newLoopEdgeKeys: string[] } {
  const faces = ensureFaces(data);
  const ring = findEdgeRing(faces, startEdgeKey);
  if (ring.length === 0) return { geometry: data, newLoopEdgeKeys: [] };

  const ringSet = new Set(ring);
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  const t = Math.max(0.08, Math.min(0.92, 0.5 + slide * 0.42));
  const midCache = new Map<string, number>();

  const getSplitVert = (u: number, v: number): number => {
    const ek = edgeKeyOf(u, v);
    const ex = midCache.get(ek);
    if (ex !== undefined) return ex;
    const [a, b] = parseEdgeKey(ek);
    const created = pushInterpolatedVertex(positions, uvs, colors, [a, b], [1 - t, t]);
    midCache.set(ek, created);
    return created;
  };

  const nextFaces: number[][] = [];
  const newLoopEdgeKeys: string[] = [];

  for (const f of faces) {
    if (f.length === 4) {
      // Find which pair of opposite edges is in the ring
      const e0 = edgeKeyOf(f[0], f[1]);
      const e1 = edgeKeyOf(f[1], f[2]);
      const e2 = edgeKeyOf(f[2], f[3]);
      const e3 = edgeKeyOf(f[3], f[0]);

      if (ringSet.has(e0) && ringSet.has(e2)) {
        const m0 = getSplitVert(f[0], f[1]);
        const m2 = getSplitVert(f[2], f[3]);
        nextFaces.push([f[0], m0, m2, f[3]]);
        nextFaces.push([m0, f[1], f[2], m2]);
        newLoopEdgeKeys.push(edgeKeyOf(m0, m2));
        continue;
      }
      if (ringSet.has(e1) && ringSet.has(e3)) {
        const m1 = getSplitVert(f[1], f[2]);
        const m3 = getSplitVert(f[3], f[0]);
        nextFaces.push([f[0], f[1], m1, m3]);
        nextFaces.push([m3, m1, f[2], f[3]]);
        newLoopEdgeKeys.push(edgeKeyOf(m1, m3));
        continue;
      }
    }
    nextFaces.push([...f]);
  }

  return {
    geometry: finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading }),
    newLoopEdgeKeys,
  };
}

/**
 * Exact planar Knife Slice along X, Y, or Z axis at coordinate `offset`.
 * Splits every crossed polygon cleanly into two clean faces while keeping untouched polygons intact.
 */
export function knifeSlicePlane(
  data: GeometryData,
  axis: SliceAxis,
  offset: number
): GeometryData {
  const faces = ensureFaces(data);
  const axisIdx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  const eps = 1e-4;
  const splitCache = new Map<string, number>();

  const getIntersection = (u: number, v: number): number => {
    const ek = edgeKeyOf(u, v);
    const ex = splitCache.get(ek);
    if (ex !== undefined) return ex;
    const cu = positions[u * 3 + axisIdx] - offset;
    const cv = positions[v * 3 + axisIdx] - offset;
    const t = Math.max(0.01, Math.min(0.99, cu / (cu - cv || 1e-6)));
    const created = pushInterpolatedVertex(positions, uvs, colors, [u, v], [1 - t, t]);
    // Snap strictly onto cut plane
    positions[created * 3 + axisIdx] = round4(offset);
    splitCache.set(ek, created);
    return created;
  };

  const nextFaces: number[][] = [];

  for (const f of faces) {
    const signs = f.map((v) => {
      const d = positions[v * 3 + axisIdx] - offset;
      return Math.abs(d) <= eps ? 0 : d > 0 ? 1 : -1;
    });
    const hasPos = signs.some((s) => s > 0);
    const hasNeg = signs.some((s) => s < 0);
    if (!hasPos || !hasNeg) {
      nextFaces.push([...f]);
      continue;
    }

    const posLoop: number[] = [];
    const negLoop: number[] = [];

    for (let i = 0; i < f.length; i++) {
      const u = f[i];
      const v = f[(i + 1) % f.length];
      const su = signs[i];
      const sv = signs[(i + 1) % f.length];

      if (su >= 0) posLoop.push(u);
      if (su <= 0) negLoop.push(u);

      if ((su > 0 && sv < 0) || (su < 0 && sv > 0)) {
        const hit = getIntersection(u, v);
        posLoop.push(hit);
        negLoop.push(hit);
      }
    }

    if (posLoop.length >= 3) nextFaces.push(posLoop);
    if (negLoop.length >= 3) nextFaces.push(negLoop);
  }

  return finalizeGeometry(positions, nextFaces, { uvs, colors, flatShading: data.flatShading });
}

/**
 * True Catmull-Clark Subdivision Surface:
 * Produces 100% pure quads on every face, smoothing silhouette curvature dramatically like Blender's Subdivision Surface modifier.
 */
export function catmullClarkSubdivide(data: GeometryData): GeometryData {
  const faces = ensureFaces(data);
  const adj = buildAdjacency(faces);
  const origVCount = Math.floor(data.positions.length / 3);

  const positions = [...data.positions];
  const uvs = data.uvs ? [...data.uvs] : undefined;
  const colors = data.colors ? [...data.colors] : undefined;

  // 1. Face points
  const facePoints: number[] = [];
  for (const f of faces) {
    facePoints.push(pushInterpolatedVertex(positions, uvs, colors, f));
  }

  // 2. Edge points (average of endpoints + adjacent face points, or midpoint on boundary)
  const edgePoints = new Map<string, number>();
  for (const [ek, [u, v]] of adj.edgeVertices.entries()) {
    const fList = adj.edgeToFaces.get(ek) ?? [];
    if (fList.length === 2) {
      edgePoints.set(
        ek,
        pushInterpolatedVertex(positions, uvs, colors, [
          u,
          v,
          facePoints[fList[0]],
          facePoints[fList[1]],
        ])
      );
    } else {
      edgePoints.set(ek, pushInterpolatedVertex(positions, uvs, colors, [u, v]));
    }
  }

  // 3. Reposition original vertices using Catmull-Clark formula: (F + 2R + (n-3)P) / n
  const newOrigPositions = positions.slice();
  for (let v = 0; v < origVCount; v++) {
    const incEdges = adj.vertexToEdges.get(v);
    const incFaces = adj.vertexToFaces.get(v);
    if (!incEdges || !incFaces || incEdges.size === 0) continue;

    // Detect boundary edges
    const boundaryEdges: [number, number][] = [];
    for (const ek of incEdges) {
      if ((adj.edgeToFaces.get(ek)?.length ?? 0) === 1) {
        boundaryEdges.push(parseEdgeKey(ek));
      }
    }

    if (boundaryEdges.length >= 2) {
      // Crease / boundary rule: 3/4 * P + 1/8 * neighborA + 1/8 * neighborB
      const nA = boundaryEdges[0][0] === v ? boundaryEdges[0][1] : boundaryEdges[0][0];
      const nB = boundaryEdges[1][0] === v ? boundaryEdges[1][1] : boundaryEdges[1][0];
      for (let c = 0; c < 3; c++) {
        newOrigPositions[v * 3 + c] = round4(
          positions[v * 3 + c] * 0.75 +
            (positions[nA * 3 + c] + positions[nB * 3 + c]) * 0.125
        );
      }
      continue;
    }

    const n = incFaces.size;
    if (n < 3) continue;

    let fx = 0, fy = 0, fz = 0;
    for (const fi of incFaces) {
      const fp = facePoints[fi];
      fx += positions[fp * 3];
      fy += positions[fp * 3 + 1];
      fz += positions[fp * 3 + 2];
    }
    fx /= n;
    fy /= n;
    fz /= n;

    let rx = 0, ry = 0, rz = 0;
    const ne = incEdges.size;
    for (const ek of incEdges) {
      const [u, w] = parseEdgeKey(ek);
      rx += (positions[u * 3] + positions[w * 3]) * 0.5;
      ry += (positions[u * 3 + 1] + positions[w * 3 + 1]) * 0.5;
      rz += (positions[u * 3 + 2] + positions[w * 3 + 2]) * 0.5;
    }
    rx /= ne;
    ry /= ne;
    rz /= ne;

    newOrigPositions[v * 3] = round4((fx + 2 * rx + (n - 3) * positions[v * 3]) / n);
    newOrigPositions[v * 3 + 1] = round4((fy + 2 * ry + (n - 3) * positions[v * 3 + 1]) / n);
    newOrigPositions[v * 3 + 2] = round4((fz + 2 * rz + (n - 3) * positions[v * 3 + 2]) / n);
  }

  // 4. Emit pure quads for every polygon face
  const nextFaces: number[][] = [];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    const fp = facePoints[fi];
    const k = f.length;
    for (let i = 0; i < k; i++) {
      const curr = f[i];
      const next = f[(i + 1) % k];
      const prev = f[(i - 1 + k) % k];
      const epNext = edgePoints.get(edgeKeyOf(curr, next))!;
      const epPrev = edgePoints.get(edgeKeyOf(prev, curr))!;
      nextFaces.push([curr, epNext, fp, epPrev]);
    }
  }

  return finalizeGeometry(newOrigPositions, nextFaces, {
    uvs,
    colors,
    flatShading: false,
  });
}

// ---------------------------------------------------------------------------
// Interactive Sculpt Brush Kernel (Grab / Smooth / Inflate / Crease)
// ---------------------------------------------------------------------------

export function applySculptBrush(
  data: GeometryData,
  brush: SculptBrush,
  hitPos: Vec3Tuple,
  hitNormal: Vec3Tuple,
  grabDelta: Vec3Tuple,
  radius: number,
  strength: number,
  mirrorX = true
): GeometryData {
  const faces = ensureFaces(data);
  const vCount = Math.floor(data.positions.length / 3);
  const positions = [...data.positions];
  const r = Math.max(0.05, radius);
  const r2 = r * r;
  const str = Math.max(0.02, Math.min(1.0, strength));

  const stamps: { pos: Vec3Tuple; norm: Vec3Tuple; delta: Vec3Tuple }[] = [
    { pos: hitPos, norm: hitNormal, delta: grabDelta },
  ];
  if (mirrorX && Math.abs(hitPos[0]) > 0.015) {
    stamps.push({
      pos: [-hitPos[0], hitPos[1], hitPos[2]],
      norm: [-hitNormal[0], hitNormal[1], hitNormal[2]],
      delta: [-grabDelta[0], grabDelta[1], grabDelta[2]],
    });
  }

  const vNormals = brush === 'inflate' || brush === 'crease' ? computeVertexNormals(positions, faces) : null;
  const adj = brush === 'smooth' ? buildAdjacency(faces) : null;

  for (const stamp of stamps) {
    for (let i = 0; i < vCount; i++) {
      const vx = positions[i * 3];
      const vy = positions[i * 3 + 1];
      const vz = positions[i * 3 + 2];
      const dx = vx - stamp.pos[0];
      const dy = vy - stamp.pos[1];
      const dz = vz - stamp.pos[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;

      const u = 1 - Math.sqrt(d2) / r;
      const falloff = u * u * (3 - 2 * u); // smoothstep

      if (brush === 'grab') {
        positions[i * 3] = round4(vx + stamp.delta[0] * falloff * str);
        positions[i * 3 + 1] = round4(vy + stamp.delta[1] * falloff * str);
        positions[i * 3 + 2] = round4(vz + stamp.delta[2] * falloff * str);
      } else if (brush === 'inflate' && vNormals) {
        const push = falloff * str * 0.045;
        positions[i * 3] = round4(vx + vNormals[i * 3] * push);
        positions[i * 3 + 1] = round4(vy + vNormals[i * 3 + 1] * push);
        positions[i * 3 + 2] = round4(vz + vNormals[i * 3 + 2] * push);
      } else if (brush === 'crease' && vNormals) {
        // Pinch slightly toward brush center + sharp inward carve
        const pinch = falloff * falloff * str * 0.08;
        const carve = falloff * falloff * str * 0.032;
        positions[i * 3] = round4(vx - dx * pinch - vNormals[i * 3] * carve);
        positions[i * 3 + 1] = round4(vy - dy * pinch - vNormals[i * 3 + 1] * carve);
        positions[i * 3 + 2] = round4(vz - dz * pinch - vNormals[i * 3 + 2] * carve);
      } else if (brush === 'smooth' && adj) {
        const inc = adj.vertexToEdges.get(i);
        if (!inc || inc.size === 0) continue;
        let ax = 0, ay = 0, az = 0, c = 0;
        for (const ek of inc) {
          const [p, q] = parseEdgeKey(ek);
          const nIdx = p === i ? q : p;
          ax += data.positions[nIdx * 3];
          ay += data.positions[nIdx * 3 + 1];
          az += data.positions[nIdx * 3 + 2];
          c++;
        }
        if (c > 0) {
          const w = falloff * str * 0.35;
          positions[i * 3] = round4(vx + (ax / c - vx) * w);
          positions[i * 3 + 1] = round4(vy + (ay / c - vy) * w);
          positions[i * 3 + 2] = round4(vz + (az / c - vz) * w);
        }
      }
    }
  }

  return { ...data, positions, faces };
}

// ---------------------------------------------------------------------------
// Clean Welded Quad-Dominant Primitive Builders
// ---------------------------------------------------------------------------

/** Helper to transform a GeometryData inline. */
export function transformGeometryData(
  data: GeometryData,
  opts: {
    scale?: Vec3Tuple;
    rotateEuler?: Vec3Tuple;
    translate?: Vec3Tuple;
    color?: [number, number, number];
  }
): GeometryData {
  const sx = opts.scale?.[0] ?? 1;
  const sy = opts.scale?.[1] ?? 1;
  const sz = opts.scale?.[2] ?? 1;
  const rx = opts.rotateEuler?.[0] ?? 0;
  const ry = opts.rotateEuler?.[1] ?? 0;
  const rz = opts.rotateEuler?.[2] ?? 0;
  const tx = opts.translate?.[0] ?? 0;
  const ty = opts.translate?.[1] ?? 0;
  const tz = opts.translate?.[2] ?? 0;

  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  const vCount = Math.floor(data.positions.length / 3);
  const positions = new Array<number>(data.positions.length);

  for (let i = 0; i < vCount; i++) {
    let x = data.positions[i * 3] * sx;
    let y = data.positions[i * 3 + 1] * sy;
    let z = data.positions[i * 3 + 2] * sz;

    // XYZ Euler rotation
    if (rx !== 0) {
      const y1 = y * cx - z * sxr;
      const z1 = y * sxr + z * cx;
      y = y1;
      z = z1;
    }
    if (ry !== 0) {
      const x1 = x * cy + z * syr;
      const z1 = -x * syr + z * cy;
      x = x1;
      z = z1;
    }
    if (rz !== 0) {
      const x1 = x * cz - y * szr;
      const y1 = x * szr + y * cz;
      x = x1;
      y = y1;
    }

    positions[i * 3] = round4(x + tx);
    positions[i * 3 + 1] = round4(y + ty);
    positions[i * 3 + 2] = round4(z + tz);
  }

  let colors = data.colors;
  if (opts.color) {
    colors = [];
    for (let i = 0; i < vCount; i++) {
      colors.push(opts.color[0], opts.color[1], opts.color[2]);
    }
  }

  return {
    ...data,
    positions,
    colors,
  };
}

/** Merge multiple GeometryData blocks preserving clean quad faces. */
export function mergePolygonParts(
  parts: GeometryData[],
  flatShading = false
): GeometryData {
  const positions: number[] = [];
  const faces: number[][] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  let vOff = 0;

  for (const part of parts) {
    const pFaces = ensureFaces(part);
    const vCount = Math.floor(part.positions.length / 3);
    for (let i = 0; i < part.positions.length; i++) positions.push(part.positions[i]);
    if (part.uvs && part.uvs.length === vCount * 2) {
      for (let i = 0; i < part.uvs.length; i++) uvs.push(part.uvs[i]);
    } else {
      for (let i = 0; i < vCount; i++) uvs.push(0, 0);
    }
    if (part.colors && part.colors.length === vCount * 3) {
      for (let i = 0; i < part.colors.length; i++) colors.push(part.colors[i]);
    } else {
      for (let i = 0; i < vCount; i++) colors.push(1, 1, 1);
    }
    for (const f of pFaces) {
      faces.push(f.map((idx) => idx + vOff));
    }
    vOff += vCount;
  }

  return finalizeGeometry(positions, faces, { uvs, colors, flatShading });
}

/** Welded 100% pure-quad Box. */
export function buildQuadBox(
  width = 1,
  height = 1,
  depth = 1,
  sx = 1,
  sy = 1,
  sz = 1,
  flatShading = true
): GeometryData {
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: number[][] = [];
  const vertCache = new Map<string, number>();

  const addVert = (x: number, y: number, z: number, u: number, v: number): number => {
    const qx = round4(x);
    const qy = round4(y);
    const qz = round4(z);
    const key = `${qx},${qy},${qz}`;
    const ex = vertCache.get(key);
    if (ex !== undefined) return ex;
    const idx = positions.length / 3;
    positions.push(qx, qy, qz);
    uvs.push(round4(u), round4(v));
    vertCache.set(key, idx);
    return idx;
  };

  const buildSide = (
    uSegs: number,
    vSegs: number,
    evalPos: (u: number, v: number) => Vec3Tuple
  ) => {
    const grid: number[][] = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const row: number[] = [];
      const tv = iv / vSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const tu = iu / uSegs;
        const [x, y, z] = evalPos(tu, tv);
        row.push(addVert(x, y, z, tu, tv));
      }
      grid.push(row);
    }
    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = grid[iv][iu];
        const b = grid[iv][iu + 1];
        const c = grid[iv + 1][iu + 1];
        const d = grid[iv + 1][iu];
        faces.push([a, b, c, d]);
      }
    }
  };

  const hx = width / 2;
  const hy = height / 2;
  const hz = depth / 2;

  // +Z front
  buildSide(sx, sy, (u, v) => [-hx + u * width, -hy + v * height, hz]);
  // -Z back
  buildSide(sx, sy, (u, v) => [hx - u * width, -hy + v * height, -hz]);
  // +X right
  buildSide(sz, sy, (u, v) => [hx, -hy + v * height, hz - u * depth]);
  // -X left
  buildSide(sz, sy, (u, v) => [-hx, -hy + v * height, -hz + u * depth]);
  // +Y top
  buildSide(sx, sz, (u, v) => [-hx + u * width, hy, hz - v * depth]);
  // -Y bottom
  buildSide(sx, sz, (u, v) => [-hx + u * width, -hy, -hz + v * depth]);

  return finalizeGeometry(positions, faces, { uvs, flatShading });
}

/** Welded 100% ALL-QUAD Cube-Sphere (subdivided box projected onto sphere — zero pole pinching!). */
export function buildQuadSphere(radius = 0.5, segmentsPerFace = 4): GeometryData {
  const seg = Math.max(2, Math.min(10, Math.round(segmentsPerFace)));
  const box = buildQuadBox(2, 2, 2, seg, seg, seg, false);
  const positions = [...box.positions];
  const vCount = positions.length / 3;
  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    positions[i * 3] = round4((x / len) * radius);
    positions[i * 3 + 1] = round4((y / len) * radius);
    positions[i * 3 + 2] = round4((z / len) * radius);
  }
  return finalizeGeometry(positions, ensureFaces(box), { uvs: box.uvs, flatShading: false });
}

/** Welded Quad Plane (100% pure quads). */
export function buildQuadPlane(width = 2, depth = 2, sx = 4, sz = 4): GeometryData {
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: number[][] = [];
  for (let iz = 0; iz <= sz; iz++) {
    const tz = iz / sz;
    for (let ix = 0; ix <= sx; ix++) {
      const tx = ix / sx;
      positions.push(round4((tx - 0.5) * width), 0.01, round4((tz - 0.5) * depth));
      uvs.push(round4(tx), round4(tz));
    }
  }
  const stride = sx + 1;
  for (let iz = 0; iz < sz; iz++) {
    for (let ix = 0; ix < sx; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      faces.push([a, d, c, b]);
    }
  }
  return finalizeGeometry(positions, faces, { uvs, flatShading: false });
}

/** Welded Quad-ring Lathe (clean quads around every ring, optional closed ends). */
export function buildQuadLathe(
  profile: [number, number][],
  radialSegs = 12,
  closeEnds = true
): GeometryData {
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: number[][] = [];

  const rSeg = Math.max(4, radialSegs);
  const ringCount = profile.length;
  const rings: number[][] = [];

  for (let iy = 0; iy < ringCount; iy++) {
    const [rad, y] = profile[iy];
    const v = iy / Math.max(1, ringCount - 1);
    const ring: number[] = [];
    for (let ir = 0; ir < rSeg; ir++) {
      const u = ir / rSeg;
      const angle = u * Math.PI * 2;
      positions.push(round4(Math.cos(angle) * rad), round4(y), round4(Math.sin(angle) * rad));
      uvs.push(round4(u), round4(v));
      ring.push(positions.length / 3 - 1);
    }
    rings.push(ring);
  }

  for (let iy = 0; iy < ringCount - 1; iy++) {
    for (let ir = 0; ir < rSeg; ir++) {
      const next = (ir + 1) % rSeg;
      const a = rings[iy][ir];
      const b = rings[iy][next];
      const c = rings[iy + 1][next];
      const d = rings[iy + 1][ir];
      faces.push([a, d, c, b]);
    }
  }

  if (closeEnds && profile[0][0] > 0.005) {
    const botCenter = positions.length / 3;
    positions.push(0, round4(profile[0][1]), 0);
    uvs.push(0.5, 0);
    if (rSeg >= 6 && rSeg % 2 === 0) {
      for (let ir = 0; ir < rSeg; ir += 2) {
        const mid = (ir + 1) % rSeg;
        const end = (ir + 2) % rSeg;
        faces.push([botCenter, rings[0][ir], rings[0][mid], rings[0][end]]);
      }
    } else {
      for (let ir = 0; ir < rSeg; ir++) {
        const next = (ir + 1) % rSeg;
        faces.push([botCenter, rings[0][ir], rings[0][next]]);
      }
    }
  }
  if (closeEnds && profile[ringCount - 1][0] > 0.005) {
    const topCenter = positions.length / 3;
    positions.push(0, round4(profile[ringCount - 1][1]), 0);
    uvs.push(0.5, 1);
    const topRing = rings[ringCount - 1];
    if (rSeg >= 6 && rSeg % 2 === 0) {
      for (let ir = 0; ir < rSeg; ir += 2) {
        const mid = (ir + 1) % rSeg;
        const end = (ir + 2) % rSeg;
        faces.push([topCenter, topRing[end], topRing[mid], topRing[ir]]);
      }
    } else {
      for (let ir = 0; ir < rSeg; ir++) {
        const next = (ir + 1) % rSeg;
        faces.push([topCenter, topRing[next], topRing[ir]]);
      }
    }
  }

  return finalizeGeometry(positions, faces, { uvs, flatShading: false });
}

/** Welded Quad Cylinder. */
export function buildQuadCylinder(
  rTop = 0.4,
  rBot = 0.4,
  height = 1.2,
  radialSegs = 12,
  heightSegs = 2,
  closeEnds = true
): GeometryData {
  const profile: [number, number][] = [];
  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const r = rBot + (rTop - rBot) * t;
    const y = -height / 2 + t * height;
    profile.push([r, y]);
  }
  return buildQuadLathe(profile, radialSegs, closeEnds);
}

/** Welded Quad Cone (tiny top cap ring so topology stays clean). */
export function buildQuadCone(
  radius = 0.5,
  height = 1.4,
  radialSegs = 12,
  heightSegs = 2
): GeometryData {
  return buildQuadCylinder(0.015, radius, height, radialSegs, heightSegs, true);
}

/** Welded Quad Capsule. */
export function buildQuadCapsule(
  radius = 0.25,
  cylinderLen = 0.6,
  capSegs = 2,
  radialSegs = 12
): GeometryData {
  const profile: [number, number][] = [];
  const half = cylinderLen / 2;
  // Bottom cap
  for (let i = 0; i <= capSegs; i++) {
    const ang = -Math.PI / 2 + (i / capSegs) * (Math.PI / 2);
    const r = Math.max(0.012, Math.cos(ang) * radius);
    const y = -half + Math.sin(ang) * radius;
    profile.push([r, y]);
  }
  // Mid loop for cleaner joint bending!
  profile.push([radius, 0]);
  // Top cap
  for (let i = 0; i <= capSegs; i++) {
    const ang = (i / capSegs) * (Math.PI / 2);
    const r = Math.max(0.012, Math.cos(ang) * radius);
    const y = half + Math.sin(ang) * radius;
    profile.push([r, y]);
  }
  return buildQuadLathe(profile, radialSegs, true);
}

/** Welded 100% pure-quad Torus. */
export function buildQuadTorus(
  majorR = 0.5,
  minorR = 0.16,
  tubularSegs = 16,
  radialSegs = 10
): GeometryData {
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: number[][] = [];
  const grid: number[][] = [];

  for (let iu = 0; iu < tubularSegs; iu++) {
    const u = (iu / tubularSegs) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const ring: number[] = [];
    for (let iv = 0; iv < radialSegs; iv++) {
      const v = (iv / radialSegs) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const x = (majorR + minorR * cv) * cu;
      const y = minorR * sv;
      const z = (majorR + minorR * cv) * su;
      positions.push(round4(x), round4(y), round4(z));
      uvs.push(round4(iu / tubularSegs), round4(iv / radialSegs));
      ring.push(positions.length / 3 - 1);
    }
    grid.push(ring);
  }

  for (let iu = 0; iu < tubularSegs; iu++) {
    const nu = (iu + 1) % tubularSegs;
    for (let iv = 0; iv < radialSegs; iv++) {
      const nv = (iv + 1) % radialSegs;
      faces.push([grid[iu][iv], grid[iu][nv], grid[nu][nv], grid[nu][iv]]);
    }
  }

  return finalizeGeometry(positions, faces, { uvs, flatShading: false });
}
