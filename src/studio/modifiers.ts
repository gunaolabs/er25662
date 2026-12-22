import type {
  GeometryData,
  MeshModifier,
  MirrorModifierData,
  SliceAxis,
} from './types';
import {
  catmullClarkSubdivide,
  ensureFaces,
  finalizeGeometry,
  round4,
} from './topology';
import { mergeByDistance } from './modelingOps';

const AXIS_INDEX: Record<SliceAxis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

export function createDefaultModifier(
  type: 'mirror' | 'subsurf',
  id: string
): MeshModifier {
  if (type === 'mirror') {
    return {
      id,
      type: 'mirror',
      enabled: true,
      axis: 'x',
      bisect: true,
      mergeThreshold: 0.015,
    };
  }
  return {
    id,
    type: 'subsurf',
    enabled: true,
    levels: 1,
  };
}

export function hasActiveModifiers(modifiers?: MeshModifier[]): boolean {
  if (!modifiers || modifiers.length === 0) return false;
  return modifiers.some((m) => m.enabled);
}

/**
 * Non-destructive Mirror Modifier: optionally clips the negative side along `axis`,
 * mirrors positive geometry with reversed winding, and welds center-plane seam vertices.
 */
export function evaluateMirrorModifier(
  data: GeometryData,
  mod: MirrorModifierData
): GeometryData {
  const axisIdx = AXIS_INDEX[mod.axis];
  const srcFaces = ensureFaces(data);
  const srcVCount = Math.floor(data.positions.length / 3);
  if (srcVCount === 0 || srcFaces.length === 0) return data;

  const snapTol = Math.max(0.002, mod.mergeThreshold);

  let basePos = [...data.positions];
  let baseUvs = data.uvs ? [...data.uvs] : undefined;
  let baseColors = data.colors ? [...data.colors] : undefined;
  let baseFaces = srcFaces.map((f) => [...f]);

  if (mod.bisect) {
    // Keep faces that lie predominantly on the >= 0 side and clip crossing faces cleanly onto plane = 0
    const nextPos = [...basePos];
    const nextUvs = baseUvs ? [...baseUvs] : undefined;
    const nextColors = baseColors ? [...baseColors] : undefined;
    const clippedFaces: number[][] = [];
    const cutCache = new Map<string, number>();

    const getClippedVert = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const existing = cutCache.get(key);
      if (existing !== undefined) return existing;
      const va = nextPos[a * 3 + axisIdx];
      const vb = nextPos[b * 3 + axisIdx];
      const denom = vb - va;
      const t = Math.abs(denom) < 1e-8 ? 0.5 : Math.max(0, Math.min(1, -va / denom));
      const idx = Math.floor(nextPos.length / 3);
      for (let k = 0; k < 3; k++) {
        nextPos.push(
          k === axisIdx
            ? 0
            : round4(nextPos[a * 3 + k] + (nextPos[b * 3 + k] - nextPos[a * 3 + k]) * t)
        );
      }
      if (nextUvs) {
        nextUvs.push(
          round4((nextUvs[a * 2] ?? 0) + ((nextUvs[b * 2] ?? 0) - (nextUvs[a * 2] ?? 0)) * t),
          round4((nextUvs[a * 2 + 1] ?? 0) + ((nextUvs[b * 2 + 1] ?? 0) - (nextUvs[a * 2 + 1] ?? 0)) * t)
        );
      }
      if (nextColors) {
        for (let k = 0; k < 3; k++) {
          const ca = nextColors[a * 3 + k] ?? 1;
          const cb = nextColors[b * 3 + k] ?? 1;
          nextColors.push(round4(ca + (cb - ca) * t));
        }
      }
      cutCache.set(key, idx);
      return idx;
    };

    for (const f of baseFaces) {
      const poly: number[] = [];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        const da = nextPos[a * 3 + axisIdx];
        const db = nextPos[b * 3 + axisIdx];
        const inA = da >= -1e-4;
        const inB = db >= -1e-4;
        if (inA) poly.push(a);
        if (inA !== inB) {
          poly.push(getClippedVert(a, b));
        }
      }
      // Deduplicate consecutive
      const dedup: number[] = [];
      for (const v of poly) {
        if (dedup.length === 0 || dedup[dedup.length - 1] !== v) dedup.push(v);
      }
      if (dedup.length > 1 && dedup[0] === dedup[dedup.length - 1]) dedup.pop();
      if (dedup.length >= 3 && new Set(dedup).size >= 3) {
        clippedFaces.push(dedup);
      }
    }

    if (clippedFaces.length > 0) {
      basePos = nextPos;
      baseUvs = nextUvs;
      baseColors = nextColors;
      baseFaces = clippedFaces;
    }
  }

  // Snap vertices within mergeThreshold of the mirror plane to exact 0
  const halfVCount = Math.floor(basePos.length / 3);
  for (let i = 0; i < halfVCount; i++) {
    if (Math.abs(basePos[i * 3 + axisIdx]) <= snapTol) {
      basePos[i * 3 + axisIdx] = 0;
    }
  }

  const combinedPos = [...basePos];
  const combinedUvs = baseUvs ? [...baseUvs] : undefined;
  const combinedColors = baseColors ? [...baseColors] : undefined;
  const mirrorMap = new Int32Array(halfVCount);

  for (let i = 0; i < halfVCount; i++) {
    if (Math.abs(basePos[i * 3 + axisIdx]) <= 1e-4) {
      // Weld center-plane vertices directly!
      mirrorMap[i] = i;
    } else {
      const idx = Math.floor(combinedPos.length / 3);
      mirrorMap[i] = idx;
      combinedPos.push(
        axisIdx === 0 ? round4(-basePos[i * 3]) : basePos[i * 3],
        axisIdx === 1 ? round4(-basePos[i * 3 + 1]) : basePos[i * 3 + 1],
        axisIdx === 2 ? round4(-basePos[i * 3 + 2]) : basePos[i * 3 + 2]
      );
      if (combinedUvs && baseUvs) {
        combinedUvs.push(baseUvs[i * 2] ?? 0, baseUvs[i * 2 + 1] ?? 0);
      }
      if (combinedColors && baseColors) {
        combinedColors.push(
          baseColors[i * 3] ?? 1,
          baseColors[i * 3 + 1] ?? 1,
          baseColors[i * 3 + 2] ?? 1
        );
      }
    }
  }

  const combinedFaces = baseFaces.map((f) => [...f]);
  for (const f of baseFaces) {
    combinedFaces.push([...f].reverse().map((v) => mirrorMap[v]));
  }

  const raw = finalizeGeometry(combinedPos, combinedFaces, {
    uvs: combinedUvs,
    colors: combinedColors,
    flatShading: data.flatShading,
  });

  if (mod.mergeThreshold > 0.0005) {
    return mergeByDistance(raw, mod.mergeThreshold).geometry;
  }
  return raw;
}

/**
 * Evaluate a mesh's non-destructive Modifier Stack in order.
 */
export function evaluateMeshModifiers(
  geometry: GeometryData,
  modifiers?: MeshModifier[]
): GeometryData {
  if (!modifiers || modifiers.length === 0) return geometry;
  let current = geometry;

  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    if (mod.type === 'mirror') {
      current = evaluateMirrorModifier(current, mod);
    } else if (mod.type === 'subsurf') {
      const levels = Math.max(1, Math.min(2, mod.levels));
      for (let lv = 0; lv < levels; lv++) {
        // Safety cap so interactive viewport never freezes on huge meshes
        if (ensureFaces(current).length > 5500) break;
        current = catmullClarkSubdivide(current);
      }
    }
  }

  return current;
}
