import * as THREE from 'three';
import {
  MANTA_RAY_PALETTE,
  type MantaRayMeshStats,
  type MantaRayPartId,
} from './types';

export interface MantaRayExplodable {
  partId: MantaRayPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface MantaWingJoint {
  pivot: THREE.Group;
  segIndex: number;
  side: 1 | -1; // +1 = Left (+X), -1 = Right (-X)
  restRotZ: number;
  restRotY: number;
}

export interface MantaTailJoint {
  pivot: THREE.Group;
  segIndex: number;
  restRotX: number;
  restRotY: number;
}

export interface MantaLobeJoint {
  basePivot: THREE.Group;
  tipPivot: THREE.Group;
  side: 1 | -1;
  restBaseYaw: number;
  restBasePitch: number;
  restTipYaw: number;
  restTipPitch: number;
}

export interface MantaRayPivots {
  leftWingJoints: MantaWingJoint[];
  rightWingJoints: MantaWingJoint[];
  tailJoints: MantaTailJoint[];
  cephalicLobes: MantaLobeJoint[];
  lowerJawPivot: THREE.Group;
  dorsalFinGroup: THREE.Group;
  eyeIrisMat: THREE.MeshStandardMaterial;
}

export interface MantaRayRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  headExportRoot: THREE.Group;
  wingsExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  pivots: MantaRayPivots;
  explodables: MantaRayExplodable[];
  partMaterials: Record<MantaRayPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: MantaRayMeshStats;
  dispose: () => void;
}

interface AirfoilStation {
  x: number;
  yMid: number;
  yTop: number;
  yTopBack: number;
  yTrail: number;
  yBotBack: number;
  yBot: number;
  zFront: number;
  zDorFront: number;
  zDorBack: number;
  zBack: number;
  zVenBack: number;
  zVenFront: number;
  /** World-space reference X & Z for seamless dorsal/ventral UV projection across articulated segments */
  uvX: number;
  uvZOffset?: number;
}

/**
 * Crisp Roblox pixel-camo dorsal carapace texture (128x128 NearestFilter).
 * Symmetrical across u = 0.5 (body centerline), featuring deep abyssal navy spine & wingtips,
 * marine slate body armor, and light steel-blue shoulder pixel-camo chevrons matching the Model Sheet.
 */
function createDorsalCamoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cNavy = MANTA_RAY_PALETTE.abyssNavy;
  const cDarkSlate = '#293E54';
  const cMidSlate = MANTA_RAY_PALETTE.slateBlue;
  const cLightSlate = '#526B86';
  const cCamo = MANTA_RAY_PALETTE.camoSteel;
  const cBrightCamo = '#859EB6';

  ctx.fillStyle = cMidSlate;
  ctx.fillRect(0, 0, size, size);

  const cell = 4; // Crisp 4px stud-aligned pixel blocks on a 32x32 grid
  const cols = size / cell; // 32
  const rows = size / cell; // 32

  // Deterministic pseudo-noise helper for crisp blocky digital camo patches
  const hash = (a: number, b: number): number => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  for (let row = 0; row < rows; row++) {
    // v = row / rows: 0 = forward (+Z head), 1 = aft (-Z tail)
    const nz = row / (rows - 1);
    for (let col = 0; col < cols; col++) {
      // Symmetrical distance from centerline (0 at spine, 1 at wingtip)
      const symCol = col < cols / 2 ? cols / 2 - 1 - col : col - cols / 2;
      const nx = symCol / (cols / 2 - 1);

      const n1 = hash(Math.floor(symCol / 1), Math.floor(row / 1));
      const n2 = hash(Math.floor(symCol / 2), Math.floor(row / 2));

      // Signature light steel-blue shoulder/mid-wing chevron bands (clearly seen in Top & 3/4 Views!)
      const chevronDist = Math.abs(nz - (0.20 + nx * 0.42));
      const innerShoulderPatch = nx < 0.34 && nz > 0.14 && nz < 0.48;
      const outerWingChevron = nx >= 0.34 && nx < 0.86 && chevronDist < 0.15;

      let fill: string = cMidSlate;

      // Dark abyssal navy dorsal spine stripe & rump tail root
      if (nx < 0.10 && nz > 0.30) {
        fill = n1 > 0.35 ? cNavy : cDarkSlate;
      } else if (nz > 0.66) {
        // Darker navy/slate trailing wing & pelvic rear zone
        fill = n2 > 0.45 ? cNavy : cDarkSlate;
      } else if (innerShoulderPatch && (n2 > 0.32 || chevronDist < 0.10)) {
        // Prominent blocky pale steel-blue shoulder camo blocks
        fill = n1 > 0.62 ? cBrightCamo : cCamo;
      } else if (outerWingChevron && n2 > 0.28) {
        // Sweeping mid-wing digital camo band
        fill = n1 > 0.72 ? cBrightCamo : n1 > 0.30 ? cCamo : cLightSlate;
      } else if (nx > 0.78) {
        // Darkened wingtips with crisp pixel dither
        fill = n1 > 0.55 ? cDarkSlate : cNavy;
      } else if (n2 < 0.28) {
        fill = cNavy;
      } else if (n2 < 0.52) {
        fill = cDarkSlate;
      } else if (n2 < 0.78) {
        fill = cMidSlate;
      } else {
        fill = cLightSlate;
      }

      ctx.fillStyle = fill;
      ctx.fillRect(col * cell, row * cell, cell, cell);
    }
  }

  // Subtle dark armor panel seam accents matching Top View blocky segmentation
  ctx.fillStyle = 'rgba(18, 30, 44, 0.28)';
  ctx.fillRect(size / 2 - 1, 0, 2, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp ventral ice-white plating & symmetrical blocky charcoal spot texture (128x128 NearestFilter).
 * Matches Bottom View (Ventral) of the Giant Manta Ray Master Model Sheet.
 */
function createVentralBellyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = MANTA_RAY_PALETTE.ventralWhite;
  ctx.fillRect(0, 0, size, size);

  const cell = 4;
  // Subtle cool off-white panel shading variation across ventral armor blocks
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 32; col++) {
      const symCol = col < 16 ? 15 - col : col - 16;
      if ((symCol + row) % 5 === 0) {
        ctx.fillStyle = '#DCE5EE';
        ctx.fillRect(col * cell, row * cell, cell, cell);
      }
      // Faint cool border near trailing edges
      if (row > 22 || symCol > 13) {
        ctx.fillStyle = 'rgba(176, 192, 208, 0.28)';
        ctx.fillRect(col * cell, row * cell, cell, cell);
      }
    }
  }

  // Symmetrical blocky charcoal ventral markings (exact Bottom View pattern!)
  // Coordinates are (symColFromCenter [0..15], row [0..31], wBlocks, hBlocks)
  const spots: Array<[number, number, number, number]> = [
    // Abdominal spot clusters aft of the 5 gill pairs
    [1, 16, 1, 2],
    [3, 18, 1, 1],
    [1, 20, 1, 2],
    [2, 22, 1, 1],
    // Under-wing diagonal dark charcoal markings (matches Bottom View!)
    [6, 16, 1, 2],
    [7, 17, 1, 1],
    [8, 15, 2, 1],
    [10, 15, 1, 2],
    [12, 16, 1, 1],
    [13, 17, 1, 1],
    // Outer wingtip small charcoal speckles
    [9, 19, 1, 1],
    [11, 18, 1, 1],
    [5, 20, 1, 1],
  ];

  ctx.fillStyle = MANTA_RAY_PALETTE.gillCharcoal;
  for (const [sc, r, wb, hb] of spots) {
    // Left half & mirrored right half
    const cRight = 16 + sc;
    const cLeft = 16 - sc - wb;
    ctx.fillRect(cRight * cell, r * cell, wb * cell, hb * cell);
    ctx.fillRect(cLeft * cell, r * cell, wb * cell, hb * cell);
  }

  // Subtle geometric panel seam lines across ventral wing plates
  ctx.fillStyle = 'rgba(70, 88, 108, 0.22)';
  for (const seamCol of [12, 20, 8, 24, 4, 28]) {
    ctx.fillRect(seamCol * cell, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Watertight 6-face faceted airfoil/diamond loft with TWO clean material groups:
 *   Group 0 = Dorsal carapace (leading bevel, top crown, trailing dorsal bevel + dorsal end caps)
 *   Group 1 = Ventral hull (trailing ventral bevel, belly bottom, leading ventral bevel + ventral end caps)
 * Every facet is flat-shaded with mathematically outward normals and world-space (x, z) UVs
 * so pixel-camo and ventral spots align continuously across articulated wing segments with zero z-fighting.
 */
function createBiColorFacetedLoft(
  stations: AirfoilStation[],
  reverseWinding: boolean
): THREE.BufferGeometry {
  const dorsalPositions: number[] = [];
  const dorsalUvs: number[] = [];
  const ventralPositions: number[] = [];
  const ventralUvs: number[] = [];

  const getRingPts = (s: AirfoilStation): THREE.Vector3[] => [
    new THREE.Vector3(s.x, s.yMid, s.zFront),      // 0: Leading edge
    new THREE.Vector3(s.x, s.yTop, s.zDorFront),   // 1: Dorsal leading shoulder
    new THREE.Vector3(s.x, s.yTopBack, s.zDorBack),// 2: Dorsal trailing shoulder
    new THREE.Vector3(s.x, s.yTrail, s.zBack),     // 3: Trailing edge
    new THREE.Vector3(s.x, s.yBotBack, s.zVenBack),// 4: Ventral trailing shoulder
    new THREE.Vector3(s.x, s.yBot, s.zVenFront),   // 5: Ventral leading shoulder
  ];

  const getUv = (s: AirfoilStation, p: THREE.Vector3): [number, number] => {
    const worldX = s.uvX;
    const worldZ = p.z + (s.uvZOffset ?? 0);
    // Map worldX in [-4.85, +4.85] -> u in [0, 1]
    // Map worldZ in [+2.4, -2.8] -> v in [0, 1] (top of canvas = forward +Z, bottom = aft -Z)
    const u = THREE.MathUtils.clamp((worldX + 4.85) / 9.7, 0.005, 0.995);
    const v = THREE.MathUtils.clamp(1 - (2.4 - worldZ) / 5.2, 0.005, 0.995);
    return [u, v];
  };

  const pushTri = (
    targetPos: number[],
    targetUv: number[],
    p0: THREE.Vector3,
    uv0: [number, number],
    p1: THREE.Vector3,
    uv1: [number, number],
    p2: THREE.Vector3,
    uv2: [number, number]
  ) => {
    targetPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    targetUv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  };

  const pushQuad = (
    isDorsal: boolean,
    sA: AirfoilStation,
    sB: AirfoilStation,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3
  ) => {
    const pos = isDorsal ? dorsalPositions : ventralPositions;
    const uv = isDorsal ? dorsalUvs : ventralUvs;
    const ua = getUv(sA, a);
    const ub = getUv(sB, b);
    const uc = getUv(sB, c);
    const ud = getUv(sA, d);
    if (reverseWinding) {
      pushTri(pos, uv, a, ua, c, uc, b, ub);
      pushTri(pos, uv, a, ua, d, ud, c, uc);
    } else {
      pushTri(pos, uv, a, ua, b, ub, c, uc);
      pushTri(pos, uv, a, ua, c, uc, d, ud);
    }
  };

  const rings = stations.map(getRingPts);

  for (let i = 0; i < stations.length - 1; i++) {
    const sA = stations[i];
    const sB = stations[i + 1];
    const rA = rings[i];
    const rB = rings[i + 1];

    for (let j = 0; j < 6; j++) {
      const jNext = (j + 1) % 6;
      const isDorsal = j < 3; // 0->1, 1->2, 2->3 = dorsal; 3->4, 4->5, 5->0 = ventral
      pushQuad(isDorsal, sA, sB, rA[j], rB[j], rB[jNext], rA[jNext]);
    }
  }

  // Watertight bi-color end caps split cleanly along the 0--3 leading-to-trailing seam
  const addEndCap = (ringIdx: number, flipCap: boolean) => {
    const s = stations[ringIdx];
    const r = rings[ringIdx];
    const uvs = r.map((pt) => getUv(s, pt));

    const emitCapTri = (isDorsal: boolean, i0: number, i1: number, i2: number) => {
      const pos = isDorsal ? dorsalPositions : ventralPositions;
      const uv = isDorsal ? dorsalUvs : ventralUvs;
      if (flipCap) {
        pushTri(pos, uv, r[i0], uvs[i0], r[i2], uvs[i2], r[i1], uvs[i1]);
      } else {
        pushTri(pos, uv, r[i0], uvs[i0], r[i1], uvs[i1], r[i2], uvs[i2]);
      }
    };

    // Dorsal cap: 0-1-2, 0-2-3
    emitCapTri(true, 0, 1, 2);
    emitCapTri(true, 0, 2, 3);
    // Ventral cap: 0-3-4, 0-4-5
    emitCapTri(false, 0, 3, 4);
    emitCapTri(false, 0, 4, 5);
  };

  addEndCap(0, reverseWinding);
  addEndCap(stations.length - 1, !reverseWinding);

  const dorsalVertCount = dorsalPositions.length / 3;
  const ventralVertCount = ventralPositions.length / 3;
  const allPositions = new Float32Array(dorsalPositions.length + ventralPositions.length);
  allPositions.set(dorsalPositions, 0);
  allPositions.set(ventralPositions, dorsalPositions.length);

  const allUvs = new Float32Array(dorsalUvs.length + ventralUvs.length);
  allUvs.set(dorsalUvs, 0);
  allUvs.set(ventralUvs, dorsalUvs.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(allPositions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(allUvs, 2));
  geo.addGroup(0, dorsalVertCount, 0);
  geo.addGroup(dorsalVertCount, ventralVertCount, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight tapered blocky 6-sided tail segment with separate dorsal (group 0) & ventral (group 1) faces.
 * Extends from z = +plugForward (slightly recessed internal plug that nests inside the parent joint/body
 * to guarantee zero gap at any pitch or yaw bend) through z = 0 (hinge cross-section) to z = -len (tip).
 */
function createBiColorTailSegment(
  len: number,
  w0: number,
  h0: number,
  w1: number,
  h1: number,
  plugForward = 0.06
): THREE.BufferGeometry {
  const makeRing = (z: number, w: number, h: number): THREE.Vector3[] => [
    new THREE.Vector3(-w, 0, z),               // 0: Right seam
    new THREE.Vector3(-w * 0.55, h, z),        // 1: Dorsal right
    new THREE.Vector3(w * 0.55, h, z),         // 2: Dorsal left
    new THREE.Vector3(w, 0, z),                // 3: Left seam
    new THREE.Vector3(w * 0.62, -h * 0.72, z), // 4: Ventral left
    new THREE.Vector3(-w * 0.62, -h * 0.72, z),// 5: Ventral right
  ];

  // Build 2-span loft: internal plug (+plugForward) -> hinge root (0) -> tapered tip (-len)
  const rings: THREE.Vector3[][] =
    plugForward > 0.001
      ? [
          makeRing(plugForward, w0 * 0.9, h0 * 0.9),
          makeRing(0, w0, h0),
          makeRing(-len, w1, h1),
        ]
      : [makeRing(0, w0, h0), makeRing(-len, w1, h1)];

  const dorsalPos: number[] = [];
  const ventralPos: number[] = [];

  const pushTri = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  // Side spans: (d - a) x (c - a) = (+X) x (-Z) = +Y (outward on all 6 faces)
  for (let s = 0; s < rings.length - 1; s++) {
    const rA = rings[s];
    const rB = rings[s + 1];
    for (let j = 0; j < 6; j++) {
      const jNext = (j + 1) % 6;
      const arr = j < 3 ? dorsalPos : ventralPos;
      const a = rA[j];
      const b = rB[j];
      const c = rB[jNext];
      const d = rA[jNext];
      pushTri(arr, a, d, c);
      pushTri(arr, a, c, b);
    }
  }

  // Front cap (outward +Z): ring indices 0..5 run clockwise from +Z, so CCW from +Z is (0, 2, 1) etc.
  const rFront = rings[0];
  pushTri(dorsalPos, rFront[0], rFront[2], rFront[1]);
  pushTri(dorsalPos, rFront[0], rFront[3], rFront[2]);
  pushTri(ventralPos, rFront[0], rFront[4], rFront[3]);
  pushTri(ventralPos, rFront[0], rFront[5], rFront[4]);

  // Tip cap (outward -Z): CW from +Z is CCW from -Z, so (0, 1, 2) etc. faces strictly outward (-Z).
  const rTip = rings[rings.length - 1];
  pushTri(dorsalPos, rTip[0], rTip[1], rTip[2]);
  pushTri(dorsalPos, rTip[0], rTip[2], rTip[3]);
  pushTri(ventralPos, rTip[0], rTip[3], rTip[4]);
  pushTri(ventralPos, rTip[0], rTip[4], rTip[5]);

  const dCount = dorsalPos.length / 3;
  const vCount = ventralPos.length / 3;
  const merged = new Float32Array(dorsalPos.length + ventralPos.length);
  merged.set(dorsalPos, 0);
  merged.set(ventralPos, dorsalPos.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geo.addGroup(0, dCount, 0);
  geo.addGroup(dCount, vCount, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight tapered blocky cephalic lobe horn segment (dark dorsal outer face, crisp white inner & ventral faces).
 */
function createCephalicLobeSegment(
  len: number,
  side: 1 | -1, // +1 = Left (+X), -1 = Right (-X)
  w0: number,
  h0: number,
  w1: number,
  h1: number
): THREE.BufferGeometry {
  // Extends forward along +Z from z = 0 to z = +len
  const makeRing = (z: number, w: number, h: number): THREE.Vector3[] => {
    const outerX = side * w;
    const innerX = -side * w;
    return [
      new THREE.Vector3(outerX, h * 0.92, z),     // 0: Outer top
      new THREE.Vector3(innerX, h * 0.72, z),     // 1: Inner top
      new THREE.Vector3(innerX, -h * 0.90, z),    // 2: Inner bottom
      new THREE.Vector3(outerX, -h * 0.75, z),    // 3: Outer bottom
    ];
  };

  const r0 = makeRing(0, w0, h0);
  const r1 = makeRing(len, w1, h1);

  const darkPos: number[] = [];
  const lightPos: number[] = [];

  const pushTri = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  // For side = +1 (Left):
  //   0 -> 1 is -X (top face). b - a = +Z. (-X) x (+Z) = +Y (UP)!
  //   So (a, d, c) and (a, c, b) points OUTWARD for side = +1!
  // For side = -1 (Right):
  //   0 -> 1 is +X (top face). (+X) x (+Z) = -Y (INWARD), so flip to (a, c, d) and (a, b, c)!
  const flip = side === -1;
  for (let j = 0; j < 4; j++) {
    const jNext = (j + 1) % 4;
    // j = 0 (top) & j = 3 (outer cheek) -> dark slate-navy; j = 1 (inner mouth face) & j = 2 (ventral underside) -> crisp ice white!
    const arr = j === 0 || j === 3 ? darkPos : lightPos;
    const a = r0[j];
    const b = r1[j];
    const c = r1[jNext];
    const d = r0[jNext];
    if (flip) {
      pushTri(arr, a, c, d);
      pushTri(arr, a, b, c);
    } else {
      pushTri(arr, a, d, c);
      pushTri(arr, a, c, b);
    }
  }

  // End caps (back z = 0 dark, front tip z = +len ice-white beveled face matching Inset B!)
  if (flip) {
    pushTri(darkPos, r0[0], r0[1], r0[2]);
    pushTri(darkPos, r0[0], r0[2], r0[3]);
    pushTri(lightPos, r1[0], r1[2], r1[1]);
    pushTri(lightPos, r1[0], r1[3], r1[2]);
  } else {
    pushTri(darkPos, r0[0], r0[2], r0[1]);
    pushTri(darkPos, r0[0], r0[3], r0[2]);
    pushTri(lightPos, r1[0], r1[1], r1[2]);
    pushTri(lightPos, r1[0], r1[2], r1[3]);
  }

  const dCount = darkPos.length / 3;
  const lCount = lightPos.length / 3;
  const merged = new Float32Array(darkPos.length + lightPos.length);
  merged.set(darkPos, 0);
  merged.set(lightPos, darkPos.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geo.addGroup(0, dCount, 0);
  geo.addGroup(dCount, lCount, 1);
  geo.computeVertexNormals();
  return geo;
}

export function buildGiantMantaRayRig(maxAnisotropy = 4): MantaRayRig {
  const root = new THREE.Group();
  root.name = 'GiantMantaRayRoot';

  // Floating gracefully above the studio blueprint floor so wings & ventral belly are fully visible!
  const exportRoot = new THREE.Group();
  exportRoot.name = 'GiantMantaRayCreature';
  exportRoot.position.set(0, 2.05, 0.65);
  root.add(exportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'MantaRayExplodeGuides';
  root.add(guideGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: MantaRayExplodable[] = [];
  const partMaterials: Record<MantaRayPartId, THREE.Material[]> = {
    body: [],
    head: [],
    wings: [],
    gills: [],
    tail: [],
  };

  let partCount = 0;
  let triangleCount = 0;

  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    disposables.push(tex);
    return tex;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: 0x162230,
    transparent: true,
    opacity: 0.54,
  });
  disposables.push(edgeLineMat);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.14,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(guideLineMat);

  const dorsalCamoTex = trackTex(createDorsalCamoTexture(maxAnisotropy));
  const ventralBellyTex = trackTex(createVentralBellyTexture(maxAnisotropy));

  const createPartMat = (
    partId: MantaRayPartId,
    params: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      flatShading: true,
      ...params,
    });
    partMaterials[partId].push(mat);
    disposables.push(mat);
    return mat;
  };

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    partId: MantaRayPartId,
    name: string,
    edgeThreshold = 20
  ): THREE.Mesh => {
    trackGeo(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = partId;
    parent.add(mesh);

    partCount += 1;
    if (geo.index) {
      triangleCount += geo.index.count / 3;
    } else if (geo.attributes.position) {
      triangleCount += geo.attributes.position.count / 3;
    }

    if (edgeThreshold > 0) {
      const edgesGeo = trackGeo(new THREE.EdgesGeometry(geo, edgeThreshold));
      const lines = new THREE.LineSegments(edgesGeo, edgeLineMat);
      lines.userData.isEdgeOverlay = true;
      lines.renderOrder = 2;
      mesh.add(lines);
      edgeMeshes.push(lines);
    }

    return mesh;
  };

  const registerExplodable = (
    partId: MantaRayPartId,
    object: THREE.Object3D,
    delta: [number, number, number]
  ) => {
    const guideGeo = trackGeo(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
    );
    const guideLine = new THREE.Line(guideGeo, guideLineMat);
    guideLine.visible = false;
    guideLine.frustumCulled = false;
    guideGroup.add(guideLine);

    explodables.push({
      partId,
      object,
      restPos: object.position.clone(),
      explodeDelta: new THREE.Vector3(...delta),
      guideLine,
    });
  };

  // =========================================================================
  // MODULE 1: CENTRAL DIAMOND TORSO, DORSAL FIN & PELVIC FINS
  // =========================================================================
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'DiamondTorsoAndDorsalFin';
  exportRoot.add(bodyGroup);
  registerExplodable('body', bodyGroup, [0, 0.35, 0]);

  const bodyDorsalMat = createPartMat('body', {
    map: dorsalCamoTex,
    roughness: 0.62,
    metalness: 0.08,
  });
  const bodyVentralMat = createPartMat('body', {
    map: ventralBellyTex,
    roughness: 0.68,
    metalness: 0.04,
  });
  const bodyNavyMat = createPartMat('body', {
    color: MANTA_RAY_PALETTE.abyssNavy,
    roughness: 0.56,
    metalness: 0.12,
  });
  const bodySlateMat = createPartMat('body', {
    color: MANTA_RAY_PALETTE.slateBlue,
    roughness: 0.60,
    metalness: 0.10,
  });
  const bodyWhiteMat = createPartMat('body', {
    color: MANTA_RAY_PALETTE.ventralWhite,
    roughness: 0.68,
    metalness: 0.04,
  });

  // Central Diamond Fuselage (x: -0.96 .. +0.96) matching Top, Bottom, Side & Front Views!
  const torsoStations: AirfoilStation[] = [
    {
      x: -0.96, uvX: -0.96,
      yMid: 0.04, yTop: 0.24, yTopBack: 0.18, yTrail: -0.02, yBotBack: -0.22, yBot: -0.24,
      zFront: 1.54, zDorFront: 1.24, zDorBack: -1.30, zBack: -1.84, zVenBack: -1.32, zVenFront: 1.18,
    },
    {
      x: -0.58, uvX: -0.58,
      yMid: 0.04, yTop: 0.36, yTopBack: 0.30, yTrail: -0.02, yBotBack: -0.32, yBot: -0.34,
      zFront: 1.66, zDorFront: 1.44, zDorBack: -1.72, zBack: -2.26, zVenBack: -1.68, zVenFront: 1.38,
    },
    {
      x: 0.0, uvX: 0.0,
      yMid: 0.04, yTop: 0.42, yTopBack: 0.35, yTrail: -0.02, yBotBack: -0.35, yBot: -0.36,
      zFront: 1.68, zDorFront: 1.50, zDorBack: -1.96, zBack: -2.48, zVenBack: -1.88, zVenFront: 1.44,
    },
    {
      x: 0.58, uvX: 0.58,
      yMid: 0.04, yTop: 0.36, yTopBack: 0.30, yTrail: -0.02, yBotBack: -0.32, yBot: -0.34,
      zFront: 1.66, zDorFront: 1.44, zDorBack: -1.72, zBack: -2.26, zVenBack: -1.68, zVenFront: 1.38,
    },
    {
      x: 0.96, uvX: 0.96,
      yMid: 0.04, yTop: 0.24, yTopBack: 0.18, yTrail: -0.02, yBotBack: -0.22, yBot: -0.24,
      zFront: 1.54, zDorFront: 1.24, zDorBack: -1.30, zBack: -1.84, zVenBack: -1.32, zVenFront: 1.18,
    },
  ];
  const torsoGeo = createBiColorFacetedLoft(torsoStations, false);
  addMesh(bodyGroup, torsoGeo, [bodyDorsalMat, bodyVentralMat], 'body', 'CentralDiamondTorso', 18);

  // Subtle Dorsal Spine Crest running down centerline (gives sharp iconic Roblox dorsal ridge!)
  const spineCrestGeo = new THREE.BoxGeometry(0.24, 0.075, 2.75);
  const spineCrest = addMesh(bodyGroup, spineCrestGeo, bodyNavyMat, 'body', 'DorsalSpineKeel', 22);
  spineCrest.position.set(0, 0.415, -0.32);
  spineCrest.rotation.x = 0.032;

  // Swept Blocky Dorsal Fin (Side, Front, Back, Top & 3/4 Views — right above the pelvic tail root!)
  const dorsalFinGroup = new THREE.Group();
  dorsalFinGroup.name = 'SweptDorsalFin';
  dorsalFinGroup.position.set(0, 0.26, -1.92);
  bodyGroup.add(dorsalFinGroup);

  const finShape = new THREE.Shape();
  finShape.moveTo(0.42, -0.04);   // Leading base (+Z)
  finShape.lineTo(-0.34, -0.04);  // Trailing base (-Z)
  finShape.lineTo(-0.46, 0.46);   // Swept back tip
  finShape.lineTo(-0.24, 0.48);   // Flat blocky fin crown
  finShape.lineTo(0.18, 0.14);    // Swept leading edge bevel
  finShape.closePath();

  const dorsalFinGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  dorsalFinGeo.rotateY(-Math.PI / 2); // Shape X -> +Z forward, Extrude depth -> -X
  dorsalFinGeo.translate(0.05, 0, 0);
  addMesh(dorsalFinGroup, dorsalFinGeo, bodyNavyMat, 'body', 'DorsalFinBlade', 20);

  // Paired Blocky Pelvic Fins flanking the tail base (visible clearly in Top, Bottom & Back Views!)
  for (const side of [1, -1] as const) {
    const pelvShape = new THREE.Shape();
    pelvShape.moveTo(0, 0.28);
    pelvShape.lineTo(side * 0.44, 0.06);
    pelvShape.lineTo(side * 0.34, -0.34);
    pelvShape.lineTo(0, -0.26);
    pelvShape.closePath();

    const pelvTopGeo = new THREE.ExtrudeGeometry(pelvShape, { depth: 0.042, bevelEnabled: false });
    pelvTopGeo.rotateX(Math.PI / 2);
    const pelvTop = addMesh(
      bodyGroup,
      pelvTopGeo,
      bodySlateMat,
      'body',
      `PelvicFinDorsal_${side > 0 ? 'Left' : 'Right'}`,
      22
    );
    pelvTop.position.set(side * 0.20, -0.04, -2.14);
    pelvTop.rotation.z = side * 0.08;

    const pelvBotGeo = new THREE.ExtrudeGeometry(pelvShape, { depth: 0.036, bevelEnabled: false });
    pelvBotGeo.rotateX(Math.PI / 2);
    const pelvBot = addMesh(
      bodyGroup,
      pelvBotGeo,
      bodyWhiteMat,
      'body',
      `PelvicFinVentral_${side > 0 ? 'Left' : 'Right'}`,
      22
    );
    pelvBot.position.set(side * 0.20, -0.084, -2.14);
    pelvBot.rotation.z = side * 0.08;
  }

  // Solid Rear Tail Peduncle Socket bridging the diamond torso & pelvic fins seamlessly into the whip tail!
  const tailPeduncleGeo = createBiColorTailSegment(0.42, 0.28, 0.20, 0.195, 0.15, 0.14);
  const tailPeduncle = addMesh(
    bodyGroup,
    tailPeduncleGeo,
    [bodyNavyMat, bodyWhiteMat],
    'body',
    'TailBasePeduncleSocket',
    20
  );
  tailPeduncle.position.set(0, -0.015, -2.02);

  // =========================================================================
  // MODULE 2: HEAD, FILTER-FEEDING MOUTH, CEPHALIC LOBES & 3D GOLDEN EYES
  // (Faithful 3D build of Inset B, Front View, Side View & 3/4 Perspective!)
  // =========================================================================
  const headExportRoot = new THREE.Group();
  headExportRoot.name = 'HeadAndCephalicLobesModule';
  headExportRoot.position.set(0, 0, 1.62);
  exportRoot.add(headExportRoot);
  registerExplodable('head', headExportRoot, [0, 0.12, 1.35]);

  const headNavyMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.abyssNavy,
    roughness: 0.56,
    metalness: 0.12,
  });
  const headSlateMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.slateBlue,
    roughness: 0.60,
    metalness: 0.10,
  });
  const headWhiteMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.ventralWhite,
    roughness: 0.66,
    metalness: 0.04,
  });
  const headShadeMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.ventralShade,
    roughness: 0.68,
    metalness: 0.05,
  });
  const mouthInteriorMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.mouthCavity,
    roughness: 0.88,
    metalness: 0.04,
  });
  const eyeSocketMat = createPartMat('head', {
    color: '#19222C',
    roughness: 0.52,
    metalness: 0.20,
  });
  const eyeIrisMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.eyeAmber,
    emissive: new THREE.Color('#D98C1A'),
    emissiveIntensity: 0.36,
    roughness: 0.24,
    metalness: 0.15,
  });
  const eyeGlintMat = createPartMat('head', {
    color: MANTA_RAY_PALETTE.eyeHighlight,
    emissive: new THREE.Color('#FFF4CE'),
    emissiveIntensity: 0.65,
    roughness: 0.15,
    metalness: 0.05,
  });

  // 2A. Broad Squared Terminal Filter-Feeding Mouth Frame (Inset B & Front View!)
  // Dark dorsal brow cap above the mouth
  const headBrowCap = addMesh(
    headExportRoot,
    new THREE.BoxGeometry(1.56, 0.12, 0.42),
    headSlateMat,
    'head',
    'HeadDorsalBrowPlate',
    22
  );
  headBrowCap.position.set(0, 0.25, -0.02);
  headBrowCap.rotation.x = 0.16;

  // Crisp pale ice-white Upper Jaw Lip Plate
  const upperJawLip = addMesh(
    headExportRoot,
    new THREE.BoxGeometry(1.32, 0.095, 0.26),
    headWhiteMat,
    'head',
    'UpperJawLipPlate',
    22
  );
  upperJawLip.position.set(0, 0.145, 0.14);

  // Deep Recessed Dark Buccal Mouth Cavity Backwall + Side Walls + Inner Gill Raker Bars
  const mouthBackWall = addMesh(
    headExportRoot,
    new THREE.BoxGeometry(1.16, 0.36, 0.12),
    mouthInteriorMat,
    'head',
    'MouthCavityThroat',
    0
  );
  mouthBackWall.position.set(0, -0.06, -0.14);

  const mouthCeiling = addMesh(
    headExportRoot,
    new THREE.BoxGeometry(1.16, 0.06, 0.34),
    mouthInteriorMat,
    'head',
    'MouthCavityRoof',
    0
  );
  mouthCeiling.position.set(0, 0.085, 0.04);

  const mouthFloor = addMesh(
    headExportRoot,
    new THREE.BoxGeometry(1.16, 0.06, 0.34),
    mouthInteriorMat,
    'head',
    'MouthCavityFloor',
    0
  );
  mouthFloor.position.set(0, -0.21, 0.04);

  // Recessed internal horizontal filter-feeding gill raker ridges visible deep inside the mouth
  for (let r = 0; r < 3; r++) {
    const raker = addMesh(
      headExportRoot,
      new THREE.BoxGeometry(1.06, 0.026, 0.05),
      headShadeMat,
      'head',
      `FilterGillRaker_${r}`,
      0
    );
    raker.position.set(0, 0.02 - r * 0.08, -0.05);
  }

  // Left & Right pale vertical Mouth Cheek Jambs framing the recessed cavity
  for (const side of [1, -1] as const) {
    const jamb = addMesh(
      headExportRoot,
      new THREE.BoxGeometry(0.11, 0.42, 0.30),
      headWhiteMat,
      'head',
      `MouthCheekJamb_${side > 0 ? 'Left' : 'Right'}`,
      22
    );
    jamb.position.set(side * 0.62, -0.05, 0.08);
  }

  // Articulated Pale Lower Jaw Chin Plate (opens gently in Feed mode!)
  const lowerJawPivot = new THREE.Group();
  lowerJawPivot.name = 'LowerJawChinPivot';
  lowerJawPivot.position.set(0, -0.26, -0.04);
  headExportRoot.add(lowerJawPivot);

  const lowerJawLip = addMesh(
    lowerJawPivot,
    new THREE.BoxGeometry(1.30, 0.095, 0.32),
    headWhiteMat,
    'head',
    'LowerJawChinPlate',
    22
  );
  lowerJawLip.position.set(0, 0, 0.16);

  // 2B. Twin Articulated 2-Segment Cephalic Lobes ("Devil Horns") + Built 3D Golden Eyes!
  const cephalicLobes: MantaLobeJoint[] = [];

  for (const side of [1, -1] as const) {
    // Cheek housing supporting both the Cephalic Lobe root & the recessed lateral Golden Eye
    const cheekBlock = addMesh(
      headExportRoot,
      new THREE.BoxGeometry(0.28, 0.36, 0.46),
      headSlateMat,
      'head',
      `HeadLateralCheek_${side > 0 ? 'Left' : 'Right'}`,
      20
    );
    cheekBlock.position.set(side * 0.78, -0.04, 0.02);

    const cheekVentral = addMesh(
      headExportRoot,
      new THREE.BoxGeometry(0.26, 0.10, 0.44),
      headWhiteMat,
      'head',
      `HeadCheekVentral_${side > 0 ? 'Left' : 'Right'}`,
      22
    );
    cheekVentral.position.set(side * 0.78, -0.255, 0.02);

    // Built 3D Recessed Golden Eye Assembly on outer cheek (Side, Front, 3/4 & Inset B!)
    const eyeGroup = new THREE.Group();
    eyeGroup.name = `GoldenEyeAssembly_${side > 0 ? 'Left' : 'Right'}`;
    eyeGroup.position.set(side * 0.925, 0.01, 0.10);
    headExportRoot.add(eyeGroup);

    // Dark beveled recessed eye housing frame
    const eyeFrame = addMesh(
      eyeGroup,
      new THREE.BoxGeometry(0.06, 0.17, 0.22),
      eyeSocketMat,
      'head',
      `EyeSocketFrame_${side > 0 ? 'Left' : 'Right'}`,
      24
    );
    eyeFrame.position.set(side * 0.015, 0, 0);

    // Amber-gold blocky iris recessed crisply inside socket
    const iris = addMesh(
      eyeGroup,
      new THREE.BoxGeometry(0.036, 0.115, 0.155),
      eyeIrisMat,
      'head',
      `EyeAmberIris_${side > 0 ? 'Left' : 'Right'}`,
      0
    );
    iris.position.set(side * 0.038, 0, 0);

    // Deep obsidian square pupil centered forward
    const pupil = addMesh(
      eyeGroup,
      new THREE.BoxGeometry(0.022, 0.068, 0.072),
      eyeSocketMat,
      'head',
      `EyePupil_${side > 0 ? 'Left' : 'Right'}`,
      0
    );
    pupil.position.set(side * 0.052, -0.005, 0.018);

    // Crisp specular white catchlight block
    const glint = addMesh(
      eyeGroup,
      new THREE.BoxGeometry(0.016, 0.028, 0.028),
      eyeGlintMat,
      'head',
      `EyeCatchlight_${side > 0 ? 'Left' : 'Right'}`,
      0
    );
    glint.position.set(side * 0.058, 0.028, 0.044);

    // Articulated 2-Segment Cephalic Lobe projecting forward & slightly down (matches Side, Front, Top & Inset B!)
    const restBaseYaw = -side * 0.06;
    const restBasePitch = 0.16; // Angles gently downward ahead of the mouth!
    const restTipYaw = -side * 0.08;
    const restTipPitch = 0.08;

    const basePivot = new THREE.Group();
    basePivot.name = `CephalicLobeBasePivot_${side > 0 ? 'Left' : 'Right'}`;
    basePivot.position.set(side * 0.78, -0.03, 0.22);
    basePivot.rotation.set(restBasePitch, restBaseYaw, 0);
    headExportRoot.add(basePivot);

    const seg1Len = 0.56;
    const lobeGeo1 = createCephalicLobeSegment(seg1Len, side, 0.135, 0.175, 0.115, 0.145);
    addMesh(
      basePivot,
      lobeGeo1,
      [headNavyMat, headWhiteMat],
      'head',
      `CephalicLobeBase_${side > 0 ? 'Left' : 'Right'}`,
      18
    );

    const tipPivot = new THREE.Group();
    tipPivot.name = `CephalicLobeTipPivot_${side > 0 ? 'Left' : 'Right'}`;
    tipPivot.position.set(0, 0, seg1Len - 0.01);
    tipPivot.rotation.set(restTipPitch, restTipYaw, 0);
    basePivot.add(tipPivot);

    const seg2Len = 0.54;
    const lobeGeo2 = createCephalicLobeSegment(seg2Len, side, 0.112, 0.142, 0.082, 0.095);
    addMesh(
      tipPivot,
      lobeGeo2,
      [headSlateMat, headWhiteMat],
      'head',
      `CephalicLobeTip_${side > 0 ? 'Left' : 'Right'}`,
      18
    );

    cephalicLobes.push({
      basePivot,
      tipPivot,
      side,
      restBaseYaw,
      restBasePitch,
      restTipYaw,
      restTipPitch,
    });
  }

  // =========================================================================
  // MODULE 3: ARTICULATED 4-SEGMENT PECTORAL WINGS (~64-STUD WINGSPAN!)
  // (Faithful 3D build of Inset A, Front, Back, Top, Bottom & 3/4 Perspective!)
  // =========================================================================
  const wingsExportRoot = new THREE.Group();
  wingsExportRoot.name = 'ArticulatedPectoralWingsModule';
  exportRoot.add(wingsExportRoot);

  const wingDorsalMat = createPartMat('wings', {
    map: dorsalCamoTex,
    roughness: 0.62,
    metalness: 0.08,
  });
  const wingVentralMat = createPartMat('wings', {
    map: ventralBellyTex,
    roughness: 0.68,
    metalness: 0.04,
  });

  // Spanwise wing station specs (local X starts at 0 for each articulated child segment!)
  interface WingSegSpec {
    name: string;
    xStartWorld: number;
    xEndWorld: number;
    restDihedral: number; // incremental upward Z rotation (rad)
    zFront0: number;
    zFront1: number;
    zBack0: number;
    zBack1: number;
    thick0: number;
    thick1: number;
  }

  const WING_SEGMENTS: WingSegSpec[] = [
    {
      name: 'WingInnerPlate',
      xStartWorld: 0.96,
      xEndWorld: 2.08,
      restDihedral: 0.10,
      zFront0: 1.54,
      zFront1: 0.86,
      zBack0: -1.84,
      zBack1: -1.36,
      thick0: 0.24,
      thick1: 0.165,
    },
    {
      name: 'WingMidPlate',
      xStartWorld: 2.08,
      xEndWorld: 3.16,
      restDihedral: 0.18,
      zFront0: 0.86,
      zFront1: 0.14,
      zBack0: -1.36,
      zBack1: -1.04,
      thick0: 0.162,
      thick1: 0.112,
    },
    {
      name: 'WingOuterPlate',
      xStartWorld: 3.16,
      xEndWorld: 4.08,
      restDihedral: 0.24,
      zFront0: 0.14,
      zFront1: -0.46,
      zBack0: -1.04,
      zBack1: -0.98,
      thick0: 0.110,
      thick1: 0.072,
    },
    {
      // Inset A: Wing Tip & Fin Module (tapers cleanly to a crisp beveled wingtip!)
      name: 'WingTipFinModule',
      xStartWorld: 4.08,
      xEndWorld: 4.74,
      restDihedral: 0.20,
      zFront0: -0.46,
      zFront1: -0.90,
      zBack0: -0.98,
      zBack1: -1.06,
      thick0: 0.070,
      thick1: 0.036,
    },
  ];

  const leftWingJoints: MantaWingJoint[] = [];
  const rightWingJoints: MantaWingJoint[] = [];

  for (const side of [1, -1] as const) {
    const sideLabel = side > 0 ? 'Left' : 'Right';
    const wingRoot = new THREE.Group();
    wingRoot.name = `PectoralWingAssembly_${sideLabel}`;
    wingRoot.position.set(side * 0.945, 0.02, 0);
    wingsExportRoot.add(wingRoot);
    registerExplodable('wings', wingRoot, [side * 1.45, 0.22, -0.1]);

    let parentNode: THREE.Object3D = wingRoot;

    for (let sIdx = 0; sIdx < WING_SEGMENTS.length; sIdx++) {
      const spec = WING_SEGMENTS[sIdx];
      const segLen = spec.xEndWorld - spec.xStartWorld;
      const restRotZ = side * spec.restDihedral; // +Z rotates +X wing UP; -Z rotates -X wing UP!

      const joint = new THREE.Group();
      joint.name = `${spec.name}Pivot_${sideLabel}`;
      if (sIdx === 0) {
        joint.position.set(0, 0, 0);
      } else {
        const prevLen = WING_SEGMENTS[sIdx - 1].xEndWorld - WING_SEGMENTS[sIdx - 1].xStartWorld;
        joint.position.set(side * (prevLen - 0.03), 0, 0);
      }
      joint.rotation.set(0, 0, restRotZ);
      parentNode.add(joint);

      const chord0 = spec.zFront0 - spec.zBack0;
      const chord1 = spec.zFront1 - spec.zBack1;

      const s0: AirfoilStation = {
        x: 0,
        uvX: side * spec.xStartWorld,
        yMid: 0.02,
        yTop: spec.thick0,
        yTopBack: spec.thick0 * 0.78,
        yTrail: -0.02,
        yBotBack: -spec.thick0 * 0.85,
        yBot: -spec.thick0 * 0.96,
        zFront: spec.zFront0,
        zDorFront: spec.zFront0 - chord0 * 0.14,
        zDorBack: spec.zBack0 + chord0 * 0.18,
        zBack: spec.zBack0,
        zVenBack: spec.zBack0 + chord0 * 0.18,
        zVenFront: spec.zFront0 - chord0 * 0.16,
      };

      const s1: AirfoilStation = {
        x: side * segLen,
        uvX: side * spec.xEndWorld,
        yMid: 0.015,
        yTop: spec.thick1,
        yTopBack: spec.thick1 * 0.78,
        yTrail: -0.015,
        yBotBack: -spec.thick1 * 0.85,
        yBot: -spec.thick1 * 0.96,
        zFront: spec.zFront1,
        zDorFront: spec.zFront1 - chord1 * 0.15,
        zDorBack: spec.zBack1 + chord1 * 0.18,
        zBack: spec.zBack1,
        zVenBack: spec.zBack1 + chord1 * 0.18,
        zVenFront: spec.zFront1 - chord1 * 0.16,
      };

      const segGeo = createBiColorFacetedLoft([s0, s1], side === -1);
      addMesh(
        joint,
        segGeo,
        [wingDorsalMat, wingVentralMat],
        'wings',
        `${spec.name}_${sideLabel}`,
        16
      );

      const jointEntry: MantaWingJoint = {
        pivot: joint,
        segIndex: sIdx,
        side,
        restRotZ,
        restRotY: 0,
      };
      if (side === 1) leftWingJoints.push(jointEntry);
      else rightWingJoints.push(jointEntry);

      parentNode = joint;
    }
  }

  // =========================================================================
  // MODULE 4: 5 PAIRS OF RECESSED 3D VENTRAL GILL SLITS & VENTRAL KEEL PLATES
  // (Faithful 3D build of Bottom View & Side View gill notches!)
  // =========================================================================
  const gillsGroup = new THREE.Group();
  gillsGroup.name = 'VentralGillSlitsAssembly';
  exportRoot.add(gillsGroup);
  registerExplodable('gills', gillsGroup, [0, -1.05, 0.1]);

  const gillSlotMat = createPartMat('gills', {
    color: MANTA_RAY_PALETTE.gillCharcoal,
    roughness: 0.78,
    metalness: 0.08,
  });
  const gillFrameMat = createPartMat('gills', {
    color: MANTA_RAY_PALETTE.ventralShade,
    roughness: 0.68,
    metalness: 0.05,
  });
  const gillBellyPlateMat = createPartMat('gills', {
    color: MANTA_RAY_PALETTE.ventralWhite,
    roughness: 0.66,
    metalness: 0.04,
  });

  // Central flat ventral sternal armor plate framing the twin 5-slit gill rows
  const sternumPlate = addMesh(
    gillsGroup,
    new THREE.BoxGeometry(0.46, 0.042, 1.56),
    gillBellyPlateMat,
    'gills',
    'VentralSternumPlate',
    22
  );
  sternumPlate.position.set(0, -0.358, 0.34);

  // 5 Pairs of bold horizontal recessed ventral gill slits (widest forward, tapering gently aft like Bottom View!)
  const gillRows = [
    { z: 0.94, width: 0.56, xCenter: 0.60, y: -0.335 },
    { z: 0.66, width: 0.54, xCenter: 0.59, y: -0.342 },
    { z: 0.38, width: 0.50, xCenter: 0.57, y: -0.345 },
    { z: 0.10, width: 0.45, xCenter: 0.55, y: -0.342 },
    { z: -0.18, width: 0.38, xCenter: 0.52, y: -0.335 },
  ];

  for (const side of [1, -1] as const) {
    const sideLabel = side > 0 ? 'Left' : 'Right';
    for (let g = 0; g < gillRows.length; g++) {
      const row = gillRows[g];
      const gillPod = new THREE.Group();
      gillPod.name = `VentralGillSlit_${sideLabel}_${g + 1}`;
      gillPod.position.set(side * row.xCenter, row.y, row.z);
      gillPod.rotation.z = side * 0.14; // Hugs the curved ventral hull bevel cleanly!
      gillPod.rotation.y = -side * 0.06;
      gillsGroup.add(gillPod);

      // Raised pale gill lip frame
      addMesh(
        gillPod,
        new THREE.BoxGeometry(row.width + 0.06, 0.036, 0.125),
        gillFrameMat,
        'gills',
        `GillFrame_${sideLabel}_${g + 1}`,
        24
      );

      // Deep dark charcoal gill opening slot seated cleanly proud on underside (zero z-fighting!)
      const slot = addMesh(
        gillPod,
        new THREE.BoxGeometry(row.width, 0.022, 0.068),
        gillSlotMat,
        'gills',
        `GillOpening_${sideLabel}_${g + 1}`,
        0
      );
      slot.position.set(0, -0.018, 0);
    }
  }

  // Two crisp blocky abdominal dark spot studs on the lower ventral chest (matching Bottom View!)
  for (const side of [1, -1] as const) {
    const bellyMark = addMesh(
      gillsGroup,
      new THREE.BoxGeometry(0.11, 0.018, 0.24),
      gillSlotMat,
      'gills',
      `VentralMidlineMark_${side > 0 ? 'Left' : 'Right'}`,
      0
    );
    bellyMark.position.set(side * 0.12, -0.376, -0.14);
  }

  // =========================================================================
  // MODULE 5: 9-SEGMENT ARTICULATED BLOCKY WHIP TAIL
  // (Anchored solidly inside TailBasePeduncleSocket with watertight internal joint plugs!)
  // =========================================================================
  const tailRoot = new THREE.Group();
  tailRoot.name = 'ArticulatedWhipTailModule';
  tailRoot.position.set(0, -0.015, -2.36);
  exportRoot.add(tailRoot);
  registerExplodable('tail', tailRoot, [0, 0.04, -1.55]);

  const tailDorsalMat = createPartMat('tail', {
    color: MANTA_RAY_PALETTE.abyssNavy,
    roughness: 0.56,
    metalness: 0.12,
  });
  const tailVentralMat = createPartMat('tail', {
    color: MANTA_RAY_PALETTE.ventralShade,
    roughness: 0.68,
    metalness: 0.05,
  });

  const tailJoints: MantaTailJoint[] = [];
  const tailSegCount = 9;
  // Subtle graceful S-curve rest pose matching Side View & 3/4 Perspective!
  const restTailPitch = [-0.03, 0.025, 0.04, 0.035, -0.02, -0.055, -0.045, -0.035, -0.025];
  const restTailYaw = [0.015, 0.025, 0.02, -0.02, -0.035, -0.025, 0.015, 0.025, 0.02];

  const widthAt = (t: number) => THREE.MathUtils.lerp(0.185, 0.024, Math.pow(t, 0.88));
  const heightAt = (t: number) => THREE.MathUtils.lerp(0.142, 0.020, Math.pow(t, 0.88));

  let tailParent: THREE.Object3D = tailRoot;
  let prevLen = 0;

  for (let i = 0; i < tailSegCount; i++) {
    const t0 = i / tailSegCount;
    const t1 = (i + 1) / tailSegCount;
    const segLen = 0.43 - t0 * 0.06;
    const w0 = widthAt(t0);
    const w1 = widthAt(t1);
    const h0 = heightAt(t0);
    const h1 = heightAt(t1);
    // Root segment embeds 0.24 units inside the rear torso peduncle; child segments embed 0.065 inside parent!
    const plugForward = i === 0 ? 0.24 : 0.065;

    const joint = new THREE.Group();
    joint.name = `WhipTailJoint_${i + 1}`;
    joint.position.set(0, 0, i === 0 ? 0 : -prevLen);
    joint.rotation.set(restTailPitch[i], restTailYaw[i], 0);
    tailParent.add(joint);

    const segGeo = createBiColorTailSegment(segLen, w0, h0, w1, h1, plugForward);
    addMesh(
      joint,
      segGeo,
      [tailDorsalMat, tailVentralMat],
      'tail',
      `WhipTailSegment_${i + 1}`,
      20
    );

    tailJoints.push({
      pivot: joint,
      segIndex: i,
      restRotX: restTailPitch[i],
      restRotY: restTailYaw[i],
    });

    tailParent = joint;
    prevLen = segLen;
  }

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    exportRoot,
    headExportRoot,
    wingsExportRoot,
    guideGroup,
    pivots: {
      leftWingJoints,
      rightWingJoints,
      tailJoints,
      cephalicLobes,
      lowerJawPivot,
      dorsalFinGroup,
      eyeIrisMat,
    },
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount: Math.round(triangleCount),
      wingspanLabel: '~64 Studs',
      scaleLabel: 'Scale 1 Stud',
    },
    dispose,
  };
}
