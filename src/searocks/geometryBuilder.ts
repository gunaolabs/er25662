import * as THREE from 'three';
import {
  SEAROCKS_PALETTE,
  type SeaRockPackMeshStats,
  type SeaRockPackPartId,
} from './types';

export interface SeaRockExplodable {
  partId: SeaRockPackPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface AnimatedKelpJoint {
  pivot: THREE.Group;
  restRotX: number;
  restRotZ: number;
  segIndex: number;
  strandPhase: number;
  hangDown: boolean;
  gridX: number;
  gridZ: number;
}

export interface SeaRockPackRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  core6ExportRoot: THREE.Group;
  bonus6ExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  kelpJoints: AnimatedKelpJoint[];
  explodables: SeaRockExplodable[];
  partMaterials: Record<SeaRockPackPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: SeaRockPackMeshStats;
  dispose: () => void;
}

interface FamilyMatSet {
  slate: THREE.MeshStandardMaterial;
  slateDark: THREE.MeshStandardMaterial;
  slateLight: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  basaltMid: THREE.MeshStandardMaterial;
  basaltLight: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  limestoneDark: THREE.MeshStandardMaterial;
  limestoneLight: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  mossBright: THREE.MeshStandardMaterial;
  mossDark: THREE.MeshStandardMaterial;
  barnacle: THREE.MeshStandardMaterial;
  barnacleShade: THREE.MeshStandardMaterial;
  barnacleCavity: THREE.MeshStandardMaterial;
  kelp: THREE.MeshStandardMaterial;
  kelpDark: THREE.MeshStandardMaterial;
  kelpTip: THREE.MeshStandardMaterial;
}

function createFamilyMaterials(): FamilyMatSet {
  return {
    slate: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.slateGray,
      roughness: 0.84,
      metalness: 0.04,
      flatShading: true,
    }),
    slateDark: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.slateGrayDark,
      roughness: 0.87,
      metalness: 0.05,
      flatShading: true,
    }),
    slateLight: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.slateGrayLight,
      roughness: 0.82,
      metalness: 0.03,
      flatShading: true,
    }),
    basalt: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.basaltCharcoal,
      roughness: 0.68,
      metalness: 0.1,
      flatShading: true,
    }),
    basaltMid: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.basaltMid,
      roughness: 0.72,
      metalness: 0.08,
      flatShading: true,
    }),
    basaltLight: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.basaltLight,
      roughness: 0.75,
      metalness: 0.06,
      flatShading: true,
    }),
    limestone: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.limestoneBeige,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    }),
    limestoneDark: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.limestoneDark,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    }),
    limestoneLight: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.limestoneLight,
      roughness: 0.88,
      metalness: 0.01,
      flatShading: true,
    }),
    moss: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.mossGreen,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: true,
    }),
    mossBright: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.mossBright,
      roughness: 0.91,
      metalness: 0.0,
      flatShading: true,
    }),
    mossDark: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.mossDark,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
    }),
    barnacle: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.barnacleOffWhite,
      roughness: 0.76,
      metalness: 0.02,
      flatShading: true,
    }),
    barnacleShade: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.barnacleShade,
      roughness: 0.8,
      metalness: 0.02,
      flatShading: true,
    }),
    barnacleCavity: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.barnacleCavity,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
    }),
    kelp: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.kelpOlive,
      roughness: 0.56,
      metalness: 0.02,
      flatShading: true,
    }),
    kelpDark: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.kelpDark,
      roughness: 0.62,
      metalness: 0.02,
      flatShading: true,
    }),
    kelpTip: new THREE.MeshStandardMaterial({
      color: SEAROCKS_PALETTE.kelpTip,
      roughness: 0.52,
      metalness: 0.02,
      flatShading: true,
    }),
  };
}

/** Deterministic PRNG for consistent sculpted facets and organic barnacle/pebble scatter */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Watertight flat-shaded convex prism connecting two N-vertex rings with automatic outward winding.
 */
function createMultiRingPrism(rings: THREE.Vector3[][]): THREE.BufferGeometry {
  const n = rings[0].length;
  const positions: number[] = [];

  // Overall centroid for outward winding check
  const centroid = new THREE.Vector3();
  let totalPts = 0;
  for (const ring of rings) {
    for (const p of ring) {
      centroid.add(p);
      totalPts++;
    }
  }
  centroid.divideScalar(Math.max(1, totalPts));

  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();
  const faceCenter = new THREE.Vector3();
  const outward = new THREE.Vector3();

  const pushOutwardTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceNormal.crossVectors(ab, ac);
    if (faceNormal.lengthSq() < 1e-10) return;
    faceCenter.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    outward.subVectors(faceCenter, centroid);
    if (faceNormal.dot(outward) < 0) {
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    } else {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  };

  // Side quads between consecutive rings
  for (let r = 0; r < rings.length - 1; r++) {
    const r0 = rings[r];
    const r1 = rings[r + 1];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      pushOutwardTri(r0[i], r0[next], r1[next]);
      pushOutwardTri(r0[i], r1[next], r1[i]);
    }
  }

  // Bottom cap fan around bottom ring centroid
  const bottomRing = rings[0];
  const botCenter = new THREE.Vector3();
  for (const p of bottomRing) botCenter.add(p);
  botCenter.divideScalar(n);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    pushOutwardTri(botCenter, bottomRing[next], bottomRing[i]);
  }

  // Top cap fan around top ring centroid
  const topRing = rings[rings.length - 1];
  const topCenter = new THREE.Vector3();
  for (const p of topRing) topCenter.add(p);
  topCenter.divideScalar(n);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    pushOutwardTri(topCenter, topRing[i], topRing[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Regular or irregular N-gon rock slab/block (origin at bottom center y=0) */
function createPolygonalRockBlock(opts: {
  sides: number;
  rx: number;
  rz: number;
  height: number;
  topScaleX?: number;
  topScaleZ?: number;
  skewX?: number;
  skewZ?: number;
  slopeX?: number;
  slopeZ?: number;
  rotOffset?: number;
  bevelTop?: number;
  jitterSeed?: number;
  jitterAmp?: number;
}): THREE.BufferGeometry {
  const {
    sides,
    rx,
    rz,
    height,
    topScaleX = 0.9,
    topScaleZ = 0.9,
    skewX = 0,
    skewZ = 0,
    slopeX = 0,
    slopeZ = 0,
    rotOffset = Math.PI / sides,
    bevelTop = 0,
    jitterSeed = 0,
    jitterAmp = 0,
  } = opts;

  const rng = jitterSeed ? mulberry32(jitterSeed) : null;
  const radiiScale: number[] = [];
  for (let i = 0; i < sides; i++) {
    radiiScale.push(rng ? 1 + (rng() - 0.5) * 2 * jitterAmp : 1);
  }

  const makeRing = (
    yBase: number,
    sx: number,
    sz: number,
    ox: number,
    oz: number,
    applySlope: boolean
  ): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i / sides) * Math.PI * 2;
      const j = radiiScale[i];
      const px = Math.cos(ang) * rx * sx * j + ox;
      const pz = Math.sin(ang) * rz * sz * j + oz;
      const py = Math.max(0.02, yBase + (applySlope ? px * slopeX + pz * slopeZ : 0));
      pts.push(new THREE.Vector3(px, py, pz));
    }
    return pts;
  };

  const bot = makeRing(0, 1, 1, 0, 0, false);
  if (bevelTop > 0 && bevelTop < height * 0.45) {
    const t = (height - bevelTop) / height;
    const midSx = THREE.MathUtils.lerp(1, topScaleX, t);
    const midSz = THREE.MathUtils.lerp(1, topScaleZ, t);
    const mid = makeRing(height - bevelTop, midSx, midSz, skewX * t, skewZ * t, true);
    const cap = makeRing(height, topScaleX * 0.88, topScaleZ * 0.88, skewX, skewZ, true);
    return createMultiRingPrism([bot, mid, cap]);
  }

  const top = makeRing(height, topScaleX, topScaleZ, skewX, skewZ, true);
  return createMultiRingPrism([bot, top]);
}

/** Sculpted rectangular/chamfered rock slab or slanted wedge (origin at bottom center y=0) */
function createSlantedRockBlock(opts: {
  w: number;
  h: number;
  d: number;
  topScaleX?: number;
  topScaleZ?: number;
  skewX?: number;
  skewZ?: number;
  slopeX?: number;
  slopeZ?: number;
  chamfer?: number;
}): THREE.BufferGeometry {
  const {
    w,
    h,
    d,
    topScaleX = 0.92,
    topScaleZ = 0.92,
    skewX = 0,
    skewZ = 0,
    slopeX = 0,
    slopeZ = 0,
    chamfer = 0,
  } = opts;

  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(chamfer, hw * 0.42, hd * 0.42);

  const makeRectRing = (
    y: number,
    sx: number,
    sz: number,
    ox: number,
    oz: number,
    applySlope: boolean
  ): THREE.Vector3[] => {
    const ax = hw * sx;
    const az = hd * sz;
    const ccx = c * sx;
    const ccz = c * sz;
    const raw: Array<[number, number]> =
      c > 0.002
        ? [
            [ax - ccx, -az],
            [ax, -az + ccz],
            [ax, az - ccz],
            [ax - ccx, az],
            [-ax + ccx, az],
            [-ax, az - ccz],
            [-ax, -az + ccz],
            [-ax + ccx, -az],
          ]
        : [
            [ax, -az],
            [ax, az],
            [-ax, az],
            [-ax, -az],
          ];
    return raw.map(([rx, rz]) => {
      const px = rx + ox;
      const pz = rz + oz;
      const py = Math.max(0.01, y + (applySlope ? px * slopeX + pz * slopeZ : 0));
      return new THREE.Vector3(px, py, pz);
    });
  };

  return createMultiRingPrism([
    makeRectRing(0, 1, 1, 0, 0, false),
    makeRectRing(h, topScaleX, topScaleZ, skewX, skewZ, true),
  ]);
}

/** Tapered 4-sided arch block connecting cross-section at p0 to cross-section at p1 */
function createArchVoussoir(
  p0: THREE.Vector3,
  t0: THREE.Vector3,
  p1: THREE.Vector3,
  t1: THREE.Vector3,
  halfThick0: number,
  halfThick1: number,
  halfDepth0: number,
  halfDepth1: number
): THREE.BufferGeometry {
  const zAxis = new THREE.Vector3(0, 0, 1);

  const makeSection = (
    center: THREE.Vector3,
    tangent: THREE.Vector3,
    ht: number,
    hd: number
  ): THREE.Vector3[] => {
    // Radial normal in XY plane perpendicular to tangent
    const radial = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize();
    return [
      center.clone().addScaledVector(radial, ht).addScaledVector(zAxis, hd),
      center.clone().addScaledVector(radial, -ht).addScaledVector(zAxis, hd),
      center.clone().addScaledVector(radial, -ht).addScaledVector(zAxis, -hd),
      center.clone().addScaledVector(radial, ht).addScaledVector(zAxis, -hd),
    ];
  };

  return createMultiRingPrism([
    makeSection(p0, t0, halfThick0, halfDepth0),
    makeSection(p1, t1, halfThick1, halfDepth1),
  ]);
}

export function buildBlockySeaRocksPackRig(): SeaRockPackRig {
  const root = new THREE.Group();
  root.name = 'BlockySeaRocksPackRig';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'BlockySeaRocksModelPack_12x';
  root.add(exportRoot);

  const core6ExportRoot = new THREE.Group();
  core6ExportRoot.name = 'Core01_To_06_MasterSheet';
  exportRoot.add(core6ExportRoot);

  const bonus6ExportRoot = new THREE.Group();
  bonus6ExportRoot.name = 'Var07_To_12_BonusVariations';
  exportRoot.add(bonus6ExportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'ExplodeGuides';
  guideGroup.userData.excludeFromExport = true;
  root.add(guideGroup);

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const kelpJoints: AnimatedKelpJoint[] = [];
  const explodables: SeaRockExplodable[] = [];

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: '#25313E',
    transparent: true,
    opacity: 0.34,
  });
  materialsToDispose.push(edgeLineMat);

  const guideMat = new THREE.LineDashedMaterial({
    color: '#647E96',
    dashSize: 0.14,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.65,
  });
  materialsToDispose.push(guideMat);

  // Dedicated material sets per family for independent click/drawer isolation
  const familyMatSets: Record<SeaRockPackPartId, FamilyMatSet> = {
    boulder: createFamilyMaterials(),
    spire: createFamilyMaterials(),
    arch: createFamilyMaterials(),
    basalt: createFamilyMaterials(),
    ledge: createFamilyMaterials(),
    kelprock: createFamilyMaterials(),
  };

  const partMaterials: Record<SeaRockPackPartId, THREE.Material[]> = {
    boulder: Object.values(familyMatSets.boulder),
    spire: Object.values(familyMatSets.spire),
    arch: Object.values(familyMatSets.arch),
    basalt: Object.values(familyMatSets.basalt),
    ledge: Object.values(familyMatSets.ledge),
    kelprock: Object.values(familyMatSets.kelprock),
  };

  for (const list of Object.values(partMaterials)) {
    materialsToDispose.push(...list);
  }

  let partCount = 0;
  let triangleCount = 0;

  const trackMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    partId: SeaRockPackPartId,
    name: string,
    withEdges = true,
    edgeThreshold = 24
  ): THREE.Mesh => {
    geometriesToDispose.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = partId;
    parent.add(mesh);

    partCount++;
    const idx = geo.getIndex();
    triangleCount += idx ? idx.count / 3 : geo.attributes.position.count / 3;

    if (withEdges) {
      const eGeo = new THREE.EdgesGeometry(geo, edgeThreshold);
      geometriesToDispose.push(eGeo);
      const lines = new THREE.LineSegments(eGeo, edgeLineMat);
      lines.userData.excludeFromExport = true;
      mesh.add(lines);
      edgeMeshes.push(lines);
    }

    return mesh;
  };

  /** Add a cluster of 1–4 Roblox 3D Barnacle Cubes (pale tapered cube + dark crater mouth) */
  const addBarnacleCluster = (
    parent: THREE.Object3D,
    partId: SeaRockPackPartId,
    mats: FamilyMatSet,
    center: THREE.Vector3,
    normal: THREE.Vector3,
    baseSize: number,
    count: number,
    seed: number
  ) => {
    const rng = mulberry32(seed);
    const nDir = normal.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nDir);
    const cluster = new THREE.Group();
    cluster.position.copy(center);
    cluster.quaternion.copy(quat);
    parent.add(cluster);

    for (let i = 0; i < count; i++) {
      const s = baseSize * (0.72 + rng() * 0.56);
      const h = s * (0.72 + rng() * 0.45);
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + rng() * 0.8;
      const dist = i === 0 ? 0 : baseSize * (0.78 + rng() * 0.55);
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;

      const bodyGeo = createPolygonalRockBlock({
        sides: 6,
        rx: s * 0.54,
        rz: s * 0.52,
        height: h,
        topScaleX: 0.72,
        topScaleZ: 0.72,
        rotOffset: rng() * Math.PI,
      });
      const bMesh = trackMesh(
        cluster,
        bodyGeo,
        i % 2 === 0 ? mats.barnacle : mats.barnacleShade,
        partId,
        'BarnacleCube',
        true,
        28
      );
      bMesh.position.set(bx, -s * 0.14, bz);

      // Recessed dark barnacle aperture inset slightly above top face
      const holeGeo = new THREE.BoxGeometry(s * 0.34, s * 0.14, s * 0.34);
      const holeMesh = trackMesh(
        bMesh,
        holeGeo,
        mats.barnacleCavity,
        partId,
        'BarnacleAperture',
        false
      );
      holeMesh.position.set(0, h - s * 0.04, 0);
    }
  };

  /** Add blocky overhanging moss layer slab with optional cascading edge drips */
  const addMossSlab = (
    parent: THREE.Object3D,
    partId: SeaRockPackPartId,
    mats: FamilyMatSet,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    drips: Array<[number, number, number, number]> = []
  ) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;
    parent.add(group);

    const slabGeo = createSlantedRockBlock({
      w,
      h,
      d,
      topScaleX: 0.94,
      topScaleZ: 0.94,
      chamfer: Math.min(w, d) * 0.16,
    });
    trackMesh(group, slabGeo, mats.moss, partId, 'MossLayerPlate', true, 24);

    // Subtle raised bright-moss tuft on top
    const tuftGeo = createSlantedRockBlock({
      w: w * 0.54,
      h: h * 0.45,
      d: d * 0.52,
      topScaleX: 0.88,
      topScaleZ: 0.88,
      chamfer: Math.min(w, d) * 0.08,
    });
    const tuft = trackMesh(group, tuftGeo, mats.mossBright, partId, 'MossTuft', true, 26);
    tuft.position.set(w * 0.06, h - 0.008, -d * 0.05);

    // Cascading edge drips over rock rims
    for (const [dx, dz, dw, dropH] of drips) {
      const dripGeo = new THREE.BoxGeometry(dw, dropH, dw * 0.85);
      const drip = trackMesh(group, dripGeo, mats.mossDark, partId, 'MossOverhang', true, 28);
      drip.position.set(dx, -dropH * 0.42 + h * 0.3, dz);
    }
  };

  /** Add an articulated multi-segment blocky olive kelp frond (hanging or upright) */
  const addKelpFrond = (
    parent: THREE.Object3D,
    partId: SeaRockPackPartId,
    mats: FamilyMatSet,
    basePos: THREE.Vector3,
    opts: {
      segments: number;
      segLen: number;
      width: number;
      hangDown: boolean;
      leanX?: number;
      leanZ?: number;
      rotY?: number;
      phase: number;
      gridX: number;
      gridZ: number;
    }
  ) => {
    const {
      segments,
      segLen,
      width,
      hangDown,
      leanX = 0,
      leanZ = 0,
      rotY = 0,
      phase,
      gridX,
      gridZ,
    } = opts;

    const anchor = new THREE.Group();
    anchor.position.copy(basePos);
    anchor.rotation.y = rotY;
    parent.add(anchor);

    let currentParent: THREE.Object3D = anchor;
    const dirSign = hangDown ? -1 : 1;

    for (let i = 0; i < segments; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0 : dirSign * segLen * 0.92, 0);

      const restRotZ = i === 0 ? leanZ : Math.sin(i * 1.45 + phase) * 0.24;
      const restRotX = i === 0 ? leanX : Math.cos(i * 1.2 + phase) * 0.14;
      pivot.rotation.set(restRotX, 0, restRotZ);
      currentParent.add(pivot);

      kelpJoints.push({
        pivot,
        restRotX,
        restRotZ,
        segIndex: i,
        strandPhase: phase,
        hangDown,
        gridX,
        gridZ,
      });

      const t = i / Math.max(1, segments - 1);
      const segW = width * (1 - t * 0.48);
      const segD = width * 0.42 * (1 - t * 0.38);
      const bladeGeo = createSlantedRockBlock({
        w: segW,
        h: segLen,
        d: segD,
        topScaleX: i === segments - 1 ? 0.35 : 0.86,
        topScaleZ: i === segments - 1 ? 0.45 : 0.88,
        skewX: (i % 2 === 0 ? 1 : -1) * segW * 0.18,
      });

      const mat = i === 0 ? mats.kelpDark : i === segments - 1 ? mats.kelpTip : mats.kelp;
      const mesh = trackMesh(pivot, bladeGeo, mat, partId, `KelpSeg_${i}`, true, 26);
      if (hangDown) {
        mesh.rotation.z = Math.PI;
        mesh.position.y = 0.02;
      } else {
        mesh.position.y = -0.02;
      }

      // Small blocky side kelp leaf nub on mid segments
      if (i > 0 && i < segments - 1) {
        const leafGeo = new THREE.BoxGeometry(segW * 0.65, segLen * 0.44, segD * 0.78);
        const leaf = trackMesh(pivot, leafGeo, mats.kelpTip, partId, `KelpLeaf_${i}`, true, 28);
        const side = i % 2 === 0 ? 1 : -1;
        leaf.position.set(side * segW * 0.48, dirSign * segLen * 0.48, 0);
        leaf.rotation.z = side * (hangDown ? 0.45 : -0.45);
      }

      currentParent = pivot;
    }
  };

  /** Add scattered faceted angular pebble blocks around a rock base */
  const addPebbleScatter = (
    parent: THREE.Object3D,
    partId: SeaRockPackPartId,
    mats: FamilyMatSet,
    entries: Array<{ x: number; z: number; rx: number; rz: number; h: number; rot: number; dark?: boolean; limestone?: boolean }>
  ) => {
    for (let i = 0; i < entries.length; i++) {
      const p = entries[i];
      const geo = createPolygonalRockBlock({
        sides: i % 2 === 0 ? 5 : 6,
        rx: p.rx,
        rz: p.rz,
        height: p.h,
        topScaleX: 0.72,
        topScaleZ: 0.74,
        slopeX: (i % 2 === 0 ? 1 : -1) * 0.16,
        slopeZ: 0.08,
        rotOffset: p.rot,
        jitterSeed: 400 + i * 31,
        jitterAmp: 0.12,
      });
      const mat = p.limestone ? mats.limestone : p.dark ? mats.slateDark : mats.slate;
      const mesh = trackMesh(parent, geo, mat, partId, `PebbleBlock_${i}`, true, 24);
      mesh.position.set(p.x, 0, p.z);
    }
  };

  /** Register a placed sea rock model into the 4x3 grid + explode list */
  const registerRockModel = (
    parentContainer: THREE.Group,
    name: string,
    partId: SeaRockPackPartId,
    gridX: number,
    gridZ: number
  ): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(gridX, 0.02, gridZ);
    parentContainer.add(group);

    // Radial explode outward + slight vertical lift for variations
    const explodeDelta = new THREE.Vector3(gridX * 0.38, 0.18, gridZ * 0.38);

    const gGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 0.01, 0),
    ]);
    geometriesToDispose.push(gGeo);
    const guideLine = new THREE.Line(gGeo, guideMat);
    guideLine.visible = false;
    guideLine.userData.excludeFromExport = true;
    guideGroup.add(guideLine);

    explodables.push({
      partId,
      object: group,
      restPos: group.position.clone(),
      explodeDelta,
      guideLine,
    });

    return group;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // CORE 6 MASTER SHEET MODELS (Row 0 + Left Half of Row 1)
  // ═══════════════════════════════════════════════════════════════════════════

  // ── 01 | MOSSY SEA BOULDER (-4.8, +3.2) ───────────────────────────────────
  {
    const m = familyMatSets.boulder;
    const g = registerRockModel(core6ExportRoot, '01_MossySeaBoulder', 'boulder', -4.8, 3.2);

    // Broad terraced central blocky slate mass
    const baseGeo = createSlantedRockBlock({
      w: 1.55,
      h: 0.58,
      d: 1.48,
      topScaleX: 0.9,
      topScaleZ: 0.9,
      chamfer: 0.24,
    });
    trackMesh(g, baseGeo, m.slateDark, 'boulder', 'BoulderBaseMass');

    // Upper terraced crown block
    const midGeo = createSlantedRockBlock({
      w: 1.18,
      h: 0.62,
      d: 1.12,
      topScaleX: 0.8,
      topScaleZ: 0.82,
      skewX: -0.05,
      skewZ: -0.04,
      slopeX: 0.1,
      chamfer: 0.18,
    });
    const mid = trackMesh(g, midGeo, m.slate, 'boulder', 'BoulderMidTier');
    mid.position.set(-0.04, 0.46, -0.04);

    // Top angled rock cap
    const capGeo = createSlantedRockBlock({
      w: 0.84,
      h: 0.36,
      d: 0.78,
      topScaleX: 0.76,
      topScaleZ: 0.78,
      slopeX: -0.14,
      slopeZ: 0.08,
      chamfer: 0.12,
    });
    const cap = trackMesh(g, capGeo, m.slateLight, 'boulder', 'BoulderCrownCap');
    cap.position.set(-0.06, 0.98, -0.06);

    // 4 stepped blocky side buttress wedges (chunky faceted silhouette from sheet)
    const buttresses = [
      { x: 0.56, z: 0.44, w: 0.72, h: 0.62, d: 0.66, sx: -0.1, sz: -0.1, slopeX: -0.26, slopeZ: -0.2, mat: m.slate },
      { x: -0.58, z: 0.38, w: 0.68, h: 0.74, d: 0.68, sx: 0.12, sz: -0.08, slopeX: 0.22, slopeZ: -0.14, mat: m.slate },
      { x: 0.48, z: -0.46, w: 0.72, h: 0.78, d: 0.66, sx: -0.1, sz: 0.1, slopeX: -0.2, slopeZ: 0.18, mat: m.slateDark },
      { x: -0.48, z: -0.46, w: 0.66, h: 0.56, d: 0.62, sx: 0.1, sz: 0.1, slopeX: 0.18, slopeZ: 0.18, mat: m.slateDark },
    ];
    for (let i = 0; i < buttresses.length; i++) {
      const b = buttresses[i];
      const bGeo = createSlantedRockBlock({
        w: b.w,
        h: b.h,
        d: b.d,
        topScaleX: 0.76,
        topScaleZ: 0.76,
        skewX: b.sx,
        skewZ: b.sz,
        slopeX: b.slopeX,
        slopeZ: b.slopeZ,
        chamfer: 0.1,
      });
      const mesh = trackMesh(g, bGeo, b.mat, 'boulder', `BoulderButtress_${i}`);
      mesh.position.set(b.x, 0, b.z);
    }

    // Thick blocky Dark Sea Moss Green top cap & terrace moss plates with edge drips
    addMossSlab(g, 'boulder', m, -0.06, 1.28, -0.06, 0.68, 0.1, 0.62, 0.08, [
      [0.28, 0.12, 0.12, 0.16],
      [-0.24, 0.22, 0.11, 0.14],
      [0.05, -0.26, 0.12, 0.14],
    ]);
    addMossSlab(g, 'boulder', m, 0.44, 0.58, 0.36, 0.48, 0.08, 0.44, 0.12, [
      [0.16, 0.16, 0.1, 0.14],
    ]);
    addMossSlab(g, 'boulder', m, -0.48, 0.7, 0.32, 0.46, 0.08, 0.42, -0.1, [
      [-0.18, 0.12, 0.1, 0.16],
    ]);
    addMossSlab(g, 'boulder', m, 0.4, 0.74, -0.4, 0.46, 0.08, 0.42, 0.2, [
      [0.14, -0.16, 0.1, 0.13],
    ]);

    // 2 small angular pebbles nestled at base
    addPebbleScatter(g, 'boulder', m, [
      { x: -0.92, z: 0.54, rx: 0.18, rz: 0.15, h: 0.18, rot: 0.3, dark: true },
      { x: 0.86, z: -0.32, rx: 0.16, rz: 0.14, h: 0.15, rot: 1.1 },
    ]);
  }

  // ── 02 | BARNACLE-CRUSTED SPIRE (-1.6, +3.2) ──────────────────────────────
  {
    const m = familyMatSets.spire;
    const g = registerRockModel(core6ExportRoot, '02_BarnacleCrustedSpire', 'spire', -1.6, 3.2);

    // Tall 4-tier tapering faceted slate sea stack
    const tier1 = createPolygonalRockBlock({
      sides: 7,
      rx: 0.86,
      rz: 0.82,
      height: 0.62,
      topScaleX: 0.78,
      topScaleZ: 0.78,
      jitterSeed: 101,
      jitterAmp: 0.1,
    });
    trackMesh(g, tier1, m.slateDark, 'spire', 'SpireBase');

    const tier2 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.66,
      rz: 0.64,
      height: 0.76,
      topScaleX: 0.74,
      topScaleZ: 0.74,
      skewX: -0.04,
      skewZ: 0.03,
      jitterSeed: 102,
      jitterAmp: 0.09,
    });
    const t2 = trackMesh(g, tier2, m.slate, 'spire', 'SpireMidLower');
    t2.position.set(0, 0.54, 0);

    const tier3 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.48,
      rz: 0.46,
      height: 0.68,
      topScaleX: 0.68,
      topScaleZ: 0.68,
      skewX: 0.04,
      skewZ: -0.03,
      jitterSeed: 103,
      jitterAmp: 0.08,
    });
    const t3 = trackMesh(g, tier3, m.slate, 'spire', 'SpireMidUpper');
    t3.position.set(-0.04, 1.22, 0.02);

    const peak = createPolygonalRockBlock({
      sides: 6,
      rx: 0.31,
      rz: 0.3,
      height: 0.56,
      topScaleX: 0.52,
      topScaleZ: 0.52,
      bevelTop: 0.08,
      slopeX: 0.12,
      jitterSeed: 104,
      jitterAmp: 0.06,
    });
    const t4 = trackMesh(g, peak, m.slateLight, 'spire', 'SpireCrown');
    t4.position.set(0.0, 1.82, -0.01);

    // Flared angular vertical rock buttress ribs around the lower flanks
    const fins = [
      { ang: 0.35, dist: 0.58, w: 0.46, h: 1.05, d: 0.42 },
      { ang: 2.15, dist: 0.56, w: 0.44, h: 1.18, d: 0.4 },
      { ang: 3.95, dist: 0.54, w: 0.42, h: 0.92, d: 0.38 },
      { ang: 5.3, dist: 0.52, w: 0.4, h: 0.84, d: 0.36 },
    ];
    for (let i = 0; i < fins.length; i++) {
      const f = fins[i];
      const fGeo = createSlantedRockBlock({
        w: f.w,
        h: f.h,
        d: f.d,
        topScaleX: 0.42,
        topScaleZ: 0.45,
        skewX: -Math.cos(f.ang) * 0.18,
        skewZ: -Math.sin(f.ang) * 0.18,
        chamfer: 0.08,
      });
      const mesh = trackMesh(g, fGeo, i % 2 === 0 ? m.slateDark : m.slate, 'spire', `SpireRib_${i}`);
      mesh.position.set(Math.cos(f.ang) * f.dist, 0, Math.sin(f.ang) * f.dist);
    }

    // Pale Barnacle Off-White 3D barnacle cubes encrusted richly around lower & mid spire
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.62, 0.34, 0.38), new THREE.Vector3(0.8, 0.3, 0.5), 0.11, 4, 201);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(-0.56, 0.42, 0.46), new THREE.Vector3(-0.7, 0.3, 0.6), 0.11, 4, 202);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.12, 0.28, 0.72), new THREE.Vector3(0.15, 0.3, 0.95), 0.12, 4, 203);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.42, 0.95, 0.34), new THREE.Vector3(0.75, 0.35, 0.55), 0.095, 3, 204);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(-0.46, 1.05, -0.26), new THREE.Vector3(-0.8, 0.35, -0.45), 0.095, 3, 205);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.28, 1.48, -0.34), new THREE.Vector3(0.6, 0.35, -0.7), 0.085, 2, 206);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(-0.24, 0.36, -0.68), new THREE.Vector3(-0.3, 0.3, -0.9), 0.11, 3, 207);

    // Moss ledges hugging upper shelves
    addMossSlab(g, 'spire', m, -0.28, 1.24, 0.22, 0.32, 0.07, 0.26, 0.4, [[-0.1, 0.08, 0.08, 0.14]]);
    addMossSlab(g, 'spire', m, 0.22, 1.78, -0.14, 0.26, 0.07, 0.22, -0.3, [[0.08, -0.06, 0.07, 0.12]]);
    addMossSlab(g, 'spire', m, 0.34, 0.86, -0.34, 0.34, 0.07, 0.28, 0.6);
  }

  // ── 03 | UNDERWATER ROCK ARCH (+1.6, +3.2) ────────────────────────────────
  {
    const m = familyMatSets.arch;
    const g = registerRockModel(core6ExportRoot, '03_UnderwaterRockArch', 'arch', 1.6, 3.2);

    // Flared left and right limestone/slate footing plinths
    const leftFoot = createSlantedRockBlock({
      w: 0.72,
      h: 0.48,
      d: 0.78,
      topScaleX: 0.82,
      topScaleZ: 0.84,
      skewX: 0.06,
      chamfer: 0.11,
    });
    const lf = trackMesh(g, leftFoot, m.limestoneDark, 'arch', 'ArchLeftFooting');
    lf.position.set(-0.92, 0, 0);

    const rightFoot = createSlantedRockBlock({
      w: 0.76,
      h: 0.5,
      d: 0.8,
      topScaleX: 0.82,
      topScaleZ: 0.84,
      skewX: -0.06,
      chamfer: 0.11,
    });
    const rf = trackMesh(g, rightFoot, m.limestoneDark, 'arch', 'ArchRightFooting');
    rf.position.set(0.92, 0, 0);

    // Outer stabilizer rock wedges on each pier
    const lWedge = createSlantedRockBlock({
      w: 0.38,
      h: 0.36,
      d: 0.52,
      topScaleX: 0.55,
      topScaleZ: 0.78,
      skewX: 0.08,
      slopeX: 0.35,
    });
    const lw = trackMesh(g, lWedge, m.slate, 'arch', 'ArchLeftBrace');
    lw.position.set(-1.18, 0, 0.06);

    const rWedge = createSlantedRockBlock({
      w: 0.4,
      h: 0.4,
      d: 0.54,
      topScaleX: 0.55,
      topScaleZ: 0.78,
      skewX: -0.08,
      slopeX: -0.35,
    });
    const rw = trackMesh(g, rWedge, m.slate, 'arch', 'ArchRightBrace');
    rw.position.set(1.18, 0, -0.04);

    // 9 interlocking tapered voussoir stone blocks tracing a dramatic horseshoe/parabolic arch
    const archSteps = 9;
    const spanX = 0.88;
    const archBaseY = 0.42;
    const archPeakH = 1.24;
    const evalArchPos = (u: number): THREE.Vector3 => {
      const theta = Math.PI * (1 - u); // PI (left) -> 0 (right)
      return new THREE.Vector3(Math.cos(theta) * spanX, archBaseY + Math.sin(theta) * archPeakH, 0);
    };
    const evalArchTan = (u: number): THREE.Vector3 => {
      const eps = 0.005;
      const a = evalArchPos(Math.max(0, u - eps));
      const b = evalArchPos(Math.min(1, u + eps));
      return b.sub(a).normalize();
    };

    const voussoirMats = [
      m.limestone,
      m.slate,
      m.limestoneLight,
      m.slateLight,
      m.limestone,
      m.slate,
      m.limestoneLight,
      m.limestone,
      m.slateDark,
    ];

    for (let i = 0; i < archSteps; i++) {
      const u0 = Math.max(0, i / archSteps - 0.012);
      const u1 = Math.min(1, (i + 1) / archSteps + 0.012);
      const p0 = evalArchPos(u0);
      const p1 = evalArchPos(u1);
      const t0 = evalArchTan(u0);
      const t1 = evalArchTan(u1);
      const midDist = Math.abs((i + 0.5) / archSteps - 0.5);
      const ht0 = 0.25 + midDist * 0.08 + (i % 2 === 0 ? 0.025 : 0);
      const ht1 = 0.25 + midDist * 0.08 + ((i + 1) % 2 === 0 ? 0.025 : 0);
      const hd0 = 0.30 + (i % 2 === 0 ? 0.03 : -0.015);
      const hd1 = 0.30 + ((i + 1) % 2 === 0 ? 0.03 : -0.015);

      const vGeo = createArchVoussoir(p0, t0, p1, t1, ht0, ht1, hd0, hd1);
      trackMesh(g, vGeo, voussoirMats[i % voussoirMats.length], 'arch', `ArchVoussoir_${i}`);
    }

    // Moss cap draping over left shoulder & crown
    addMossSlab(g, 'arch', m, -0.44, 1.66, 0.0, 0.52, 0.09, 0.52, 0.14, [
      [-0.18, 0.18, 0.1, 0.16],
      [0.14, -0.18, 0.1, 0.14],
    ]);
    addMossSlab(g, 'arch', m, 0.26, 1.72, -0.04, 0.36, 0.08, 0.42, -0.12);

    // Pale barnacle clusters on the arch legs & haunches
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(0.76, 0.72, 0.32), new THREE.Vector3(0.2, 0.1, 0.95), 0.1, 4, 301);
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(0.95, 0.36, -0.34), new THREE.Vector3(0.3, 0.1, -0.9), 0.1, 3, 302);
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(-0.78, 0.62, 0.32), new THREE.Vector3(-0.2, 0.1, 0.95), 0.095, 3, 303);
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(0.56, 1.38, 0.3), new THREE.Vector3(0.3, 0.3, 0.9), 0.09, 3, 304);

    // Articulated hanging olive kelp vines draping down from arch underside
    addKelpFrond(g, 'arch', m, new THREE.Vector3(-0.34, 1.32, 0.14), {
      segments: 4,
      segLen: 0.18,
      width: 0.1,
      hangDown: true,
      phase: 0.4,
      gridX: 1.6,
      gridZ: 3.2,
    });
    addKelpFrond(g, 'arch', m, new THREE.Vector3(0.18, 1.4, -0.12), {
      segments: 5,
      segLen: 0.17,
      width: 0.095,
      hangDown: true,
      phase: 1.7,
      gridX: 1.6,
      gridZ: 3.2,
    });
    addKelpFrond(g, 'arch', m, new THREE.Vector3(-0.08, 1.42, 0.18), {
      segments: 3,
      segLen: 0.16,
      width: 0.09,
      hangDown: true,
      phase: 2.9,
      gridX: 1.6,
      gridZ: 3.2,
    });
  }

  // ── 04 | VOLCANIC BASALT COLUMNS (+4.8, +3.2) ─────────────────────────────
  {
    const m = familyMatSets.basalt;
    const g = registerRockModel(core6ExportRoot, '04_VolcanicBasaltColumns', 'basalt', 4.8, 3.2);

    // Tightly packed hexagonal honeycomb lattice of 12 dark volcanic basalt pillars
    const hexR = 0.27;
    const dx = hexR * 1.72;
    const dz = hexR * 1.5;

    const columns: Array<{ x: number; z: number; h: number; moss?: boolean; matIdx: number }> = [
      // Tall center spire
      { x: 0, z: 0, h: 2.08, moss: false, matIdx: 0 },
      // Inner honeycomb ring (6 columns)
      { x: dx, z: 0, h: 1.58, moss: true, matIdx: 1 },
      { x: -dx, z: 0, h: 1.68, moss: false, matIdx: 0 },
      { x: dx * 0.5, z: dz, h: 1.32, moss: false, matIdx: 2 },
      { x: -dx * 0.5, z: dz, h: 1.46, moss: true, matIdx: 1 },
      { x: dx * 0.5, z: -dz, h: 1.74, moss: false, matIdx: 0 },
      { x: -dx * 0.5, z: -dz, h: 1.38, moss: true, matIdx: 1 },
      // Outer stepped perimeter pillars (5 shorter columns)
      { x: 0, z: dz * 2, h: 0.88, moss: true, matIdx: 2 },
      { x: dx * 1.5, z: dz, h: 0.96, moss: false, matIdx: 0 },
      { x: -dx * 1.5, z: dz, h: 0.82, moss: false, matIdx: 1 },
      { x: dx * 1.5, z: -dz, h: 1.12, moss: true, matIdx: 1 },
      { x: -dx * 1.5, z: -dz, h: 1.04, moss: false, matIdx: 2 },
    ];

    const colMats = [m.basalt, m.basaltMid, m.basaltLight];
    for (let i = 0; i < columns.length; i++) {
      const c = columns[i];
      const geo = createPolygonalRockBlock({
        sides: 6,
        rx: hexR,
        rz: hexR,
        height: c.h,
        topScaleX: 0.98,
        topScaleZ: 0.98,
        bevelTop: 0.045,
        rotOffset: Math.PI / 6,
      });
      const mesh = trackMesh(g, geo, colMats[c.matIdx], 'basalt', `BasaltHexColumn_${i}`);
      mesh.position.set(c.x, 0, c.z);

      if (c.moss) {
        const capGeo = createPolygonalRockBlock({
          sides: 6,
          rx: hexR * 0.86,
          rz: hexR * 0.86,
          height: 0.075,
          topScaleX: 0.9,
          topScaleZ: 0.9,
          rotOffset: Math.PI / 6,
        });
        const cap = trackMesh(g, capGeo, i % 2 === 0 ? m.moss : m.mossBright, 'basalt', `BasaltMossCap_${i}`);
        cap.position.set(c.x, c.h - 0.01, c.z);
      }
    }
  }

  // ── 05 | LAYERED REEF LEDGE (-4.8, 0.0) ───────────────────────────────────
  {
    const m = familyMatSets.ledge;
    const g = registerRockModel(core6ExportRoot, '05_LayeredReefLedge', 'ledge', -4.8, 0.0);

    // Alternating overhanging limestone beige strata slabs & recessed slate undercut strata
    const strata = [
      { y: 0.0, rx: 1.08, rz: 0.94, h: 0.24, ox: 0.0, oz: 0.0, mat: m.limestoneDark, sides: 8, seed: 501 },
      { y: 0.22, rx: 0.82, rz: 0.72, h: 0.24, ox: -0.04, oz: 0.02, mat: m.slateDark, sides: 7, seed: 502 },
      { y: 0.44, rx: 0.94, rz: 0.84, h: 0.20, ox: 0.06, oz: -0.03, mat: m.slate, sides: 8, seed: 503 },
      { y: 0.62, rx: 0.76, rz: 0.68, h: 0.24, ox: -0.03, oz: 0.04, mat: m.limestoneDark, sides: 7, seed: 504 },
      { y: 0.84, rx: 1.18, rz: 1.02, h: 0.24, ox: 0.08, oz: 0.02, mat: m.limestone, sides: 8, seed: 505 },
      { y: 1.06, rx: 0.98, rz: 0.86, h: 0.18, ox: -0.06, oz: -0.04, mat: m.limestoneLight, sides: 8, seed: 506 },
      { y: 1.22, rx: 0.70, rz: 0.62, h: 0.15, ox: -0.14, oz: -0.08, mat: m.limestone, sides: 7, seed: 507 },
    ];

    for (let i = 0; i < strata.length; i++) {
      const s = strata[i];
      const geo = createPolygonalRockBlock({
        sides: s.sides,
        rx: s.rx,
        rz: s.rz,
        height: s.h,
        topScaleX: 0.96,
        topScaleZ: 0.96,
        bevelTop: 0.03,
        jitterSeed: s.seed,
        jitterAmp: 0.1,
      });
      const mesh = trackMesh(g, geo, s.mat, 'ledge', `ReefStrata_${i}`);
      mesh.position.set(s.ox, s.y, s.oz);
    }

    // Blocky moss turf plates on top two shelf tiers
    addMossSlab(g, 'ledge', m, -0.16, 1.36, -0.08, 0.56, 0.08, 0.46, 0.18, [
      [0.2, 0.14, 0.09, 0.13],
    ]);
    addMossSlab(g, 'ledge', m, 0.46, 1.07, 0.24, 0.42, 0.07, 0.36, -0.22, [
      [0.14, 0.12, 0.08, 0.12],
    ]);

    // Barnacle clusters along exposed overhanging limestone rims
    addBarnacleCluster(g, 'ledge', m, new THREE.Vector3(0.84, 1.06, -0.14), new THREE.Vector3(0.5, 0.8, -0.1), 0.095, 3, 511);
    addBarnacleCluster(g, 'ledge', m, new THREE.Vector3(-0.78, 0.24, 0.44), new THREE.Vector3(-0.6, 0.7, 0.4), 0.095, 3, 512);
    addBarnacleCluster(g, 'ledge', m, new THREE.Vector3(0.32, 0.24, 0.74), new THREE.Vector3(0.2, 0.75, 0.6), 0.09, 2, 513);
  }

  // ── 06 | KELP AND PEBBLE CLUSTER ROCK (-1.6, 0.0) ─────────────────────────
  {
    const m = familyMatSets.kelprock;
    const g = registerRockModel(core6ExportRoot, '06_KelpAndPebbleClusterRock', 'kelprock', -1.6, 0.0);

    // Tall angular central faceted slate rock peak
    const centerRock = createPolygonalRockBlock({
      sides: 6,
      rx: 0.72,
      rz: 0.68,
      height: 1.38,
      topScaleX: 0.52,
      topScaleZ: 0.54,
      skewX: -0.05,
      slopeX: 0.18,
      bevelTop: 0.12,
      jitterSeed: 601,
      jitterAmp: 0.12,
    });
    trackMesh(g, centerRock, m.slate, 'kelprock', 'KelpCragMain');

    // Secondary angular flanking rocks
    const flank1 = createPolygonalRockBlock({
      sides: 5,
      rx: 0.54,
      rz: 0.48,
      height: 0.76,
      topScaleX: 0.62,
      topScaleZ: 0.64,
      slopeX: -0.22,
      jitterSeed: 602,
      jitterAmp: 0.12,
    });
    const f1 = trackMesh(g, flank1, m.slateDark, 'kelprock', 'KelpCragFlankA');
    f1.position.set(0.46, 0, 0.26);

    const flank2 = createPolygonalRockBlock({
      sides: 5,
      rx: 0.48,
      rz: 0.44,
      height: 0.66,
      topScaleX: 0.65,
      topScaleZ: 0.62,
      slopeZ: 0.2,
      jitterSeed: 603,
      jitterAmp: 0.12,
    });
    const f2 = trackMesh(g, flank2, m.slateLight, 'kelprock', 'KelpCragFlankB');
    f2.position.set(-0.5, 0, 0.34);

    const flank3 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.44,
      rz: 0.42,
      height: 0.58,
      topScaleX: 0.66,
      topScaleZ: 0.66,
      jitterSeed: 604,
      jitterAmp: 0.1,
    });
    const f3 = trackMesh(g, flank3, m.slateDark, 'kelprock', 'KelpCragFlankC');
    f3.position.set(0.18, 0, -0.52);

    // Scattered angular pebble blocks around the base
    addPebbleScatter(g, 'kelprock', m, [
      { x: 0.94, z: 0.44, rx: 0.22, rz: 0.18, h: 0.22, rot: 0.4 },
      { x: -0.88, z: 0.58, rx: 0.20, rz: 0.16, h: 0.20, rot: 1.2, dark: true },
      { x: 0.24, z: 0.76, rx: 0.24, rz: 0.19, h: 0.24, rot: 2.1 },
      { x: -0.32, z: 0.82, rx: 0.16, rz: 0.14, h: 0.15, rot: 0.9, dark: true },
      { x: 0.78, z: -0.36, rx: 0.19, rz: 0.16, h: 0.18, rot: 1.8 },
      { x: -0.76, z: -0.38, rx: 0.21, rz: 0.17, h: 0.21, rot: 2.7, dark: true },
    ]);

    // 6 upright waving olive-green blocky kelp fronds growing out of rock crevices
    const kelpSpecs = [
      { x: -0.86, z: 0.14, segs: 5, len: 0.25, leanZ: 0.16, rotY: 0.2, phase: 0.3 },
      { x: -0.68, z: -0.26, segs: 4, len: 0.23, leanZ: 0.12, rotY: 1.1, phase: 1.4 },
      { x: 0.84, z: 0.06, segs: 5, len: 0.24, leanZ: -0.18, rotY: 2.4, phase: 2.1 },
      { x: 0.64, z: -0.44, segs: 4, len: 0.22, leanZ: -0.14, rotY: 3.2, phase: 3.3 },
      { x: -0.14, z: 0.54, segs: 3, len: 0.20, leanZ: 0.1, rotY: 0.8, phase: 4.1 },
      { x: 0.42, z: 0.56, segs: 4, len: 0.21, leanZ: -0.12, rotY: 4.5, phase: 5.0 },
    ];
    for (const k of kelpSpecs) {
      addKelpFrond(g, 'kelprock', m, new THREE.Vector3(k.x, 0.04, k.z), {
        segments: k.segs,
        segLen: k.len,
        width: 0.14,
        hangDown: false,
        leanZ: k.leanZ,
        rotY: k.rotY,
        phase: k.phase,
        gridX: -1.6,
        gridZ: 0.0,
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BONUS 6 VARIATIONS (Right Half of Row 1 + Row 2)
  // ═══════════════════════════════════════════════════════════════════════════

  // ── 07 | TWIN MOSSY CRAG VARIATION (+1.6, 0.0) ────────────────────────────
  {
    const m = familyMatSets.boulder;
    const g = registerRockModel(bonus6ExportRoot, '07_TwinMossyCragVar', 'boulder', 1.6, 0.0);

    // Broad shared slate reef footing
    const plinth = createSlantedRockBlock({
      w: 1.88,
      h: 0.44,
      d: 1.32,
      topScaleX: 0.9,
      topScaleZ: 0.88,
      chamfer: 0.22,
    });
    trackMesh(g, plinth, m.slateDark, 'boulder', 'TwinCragPlinth');

    // Left taller split boulder crag
    const leftPeak = createSlantedRockBlock({
      w: 0.92,
      h: 1.16,
      d: 0.98,
      topScaleX: 0.68,
      topScaleZ: 0.72,
      skewX: -0.1,
      slopeX: 0.22,
      chamfer: 0.14,
    });
    const lp = trackMesh(g, leftPeak, m.slate, 'boulder', 'TwinCragLeftPeak');
    lp.position.set(-0.46, 0.34, -0.04);

    // Right broader split boulder crag leaving a diagonal sea cleft
    const rightPeak = createSlantedRockBlock({
      w: 0.88,
      h: 0.88,
      d: 0.92,
      topScaleX: 0.72,
      topScaleZ: 0.74,
      skewX: 0.12,
      slopeX: -0.2,
      chamfer: 0.14,
    });
    const rp = trackMesh(g, rightPeak, m.slateLight, 'boulder', 'TwinCragRightPeak');
    rp.position.set(0.48, 0.32, 0.08);

    // Saddle stone wedged inside the cleft
    const saddle = createSlantedRockBlock({
      w: 0.54,
      h: 0.56,
      d: 0.68,
      topScaleX: 0.85,
      topScaleZ: 0.85,
      chamfer: 0.08,
    });
    const sd = trackMesh(g, saddle, m.limestoneDark, 'boulder', 'TwinCragSaddle');
    sd.position.set(0.02, 0.36, 0.02);

    // Lush stepped moss blankets across both peaks & the saddle
    addMossSlab(g, 'boulder', m, -0.52, 1.44, -0.04, 0.62, 0.09, 0.66, 0.1, [
      [0.24, 0.14, 0.11, 0.18],
      [-0.22, -0.18, 0.1, 0.15],
    ]);
    addMossSlab(g, 'boulder', m, 0.52, 1.15, 0.08, 0.6, 0.08, 0.62, -0.14, [
      [-0.22, 0.18, 0.1, 0.16],
    ]);
    addMossSlab(g, 'boulder', m, 0.02, 0.9, 0.02, 0.42, 0.07, 0.52, 0.05);

    addPebbleScatter(g, 'boulder', m, [
      { x: 0.04, z: 0.78, rx: 0.22, rz: 0.18, h: 0.2, rot: 0.5 },
      { x: -0.96, z: 0.42, rx: 0.2, rz: 0.16, h: 0.18, rot: 1.6, dark: true },
      { x: 0.96, z: -0.44, rx: 0.18, rz: 0.15, h: 0.16, rot: 2.3, limestone: true },
    ]);
  }

  // ── 08 | TWIN BASALT & BARNACLE SPIRE VARIATION (+4.8, 0.0) ───────────────
  {
    const m = familyMatSets.spire;
    const g = registerRockModel(bonus6ExportRoot, '08_TwinBasaltSpireVar', 'spire', 4.8, 0.0);

    // Broad dark basalt & slate reef plinth
    const base = createPolygonalRockBlock({
      sides: 7,
      rx: 1.02,
      rz: 0.88,
      height: 0.46,
      topScaleX: 0.86,
      topScaleZ: 0.84,
      jitterSeed: 801,
      jitterAmp: 0.1,
    });
    trackMesh(g, base, m.basaltMid, 'spire', 'TwinSpireBase');

    // Primary leaning charcoal-slate sea stack
    const tall1 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.52,
      rz: 0.5,
      height: 1.2,
      topScaleX: 0.64,
      topScaleZ: 0.66,
      skewX: -0.12,
      jitterSeed: 802,
      jitterAmp: 0.08,
    });
    const m1 = trackMesh(g, tall1, m.basalt, 'spire', 'PrimarySpireLower');
    m1.position.set(-0.26, 0.4, -0.06);

    const tall2 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.34,
      rz: 0.33,
      height: 0.84,
      topScaleX: 0.46,
      topScaleZ: 0.48,
      skewX: -0.08,
      bevelTop: 0.07,
      jitterSeed: 803,
      jitterAmp: 0.07,
    });
    const m2 = trackMesh(g, tall2, m.slateDark, 'spire', 'PrimarySpireCrown');
    m2.position.set(-0.38, 1.54, -0.06);

    // Secondary sister spire tilting opposite
    const side1 = createPolygonalRockBlock({
      sides: 6,
      rx: 0.42,
      rz: 0.4,
      height: 1.32,
      topScaleX: 0.48,
      topScaleZ: 0.5,
      skewX: 0.14,
      bevelTop: 0.07,
      jitterSeed: 804,
      jitterAmp: 0.09,
    });
    const s1 = trackMesh(g, side1, m.slate, 'spire', 'SisterSpire');
    s1.position.set(0.42, 0.36, 0.12);

    // Third low angular shoulder crag
    const shoulder = createSlantedRockBlock({
      w: 0.56,
      h: 0.72,
      d: 0.54,
      topScaleX: 0.58,
      topScaleZ: 0.62,
      slopeZ: 0.28,
      chamfer: 0.08,
    });
    const sh = trackMesh(g, shoulder, m.basaltLight, 'spire', 'ShoulderCrag');
    sh.position.set(0.06, 0.24, 0.48);

    // Rich barnacle colonies across both stacks
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(-0.62, 0.78, 0.24), new THREE.Vector3(-0.85, 0.25, 0.45), 0.105, 4, 811);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.68, 0.84, 0.34), new THREE.Vector3(0.8, 0.3, 0.5), 0.1, 4, 812);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.06, 0.56, 0.72), new THREE.Vector3(0.1, 0.35, 0.92), 0.11, 3, 813);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(-0.38, 1.56, 0.24), new THREE.Vector3(-0.3, 0.3, 0.9), 0.09, 3, 814);
    addBarnacleCluster(g, 'spire', m, new THREE.Vector3(0.46, 0.64, -0.44), new THREE.Vector3(0.6, 0.25, -0.75), 0.1, 3, 815);

    addMossSlab(g, 'spire', m, 0.52, 1.64, 0.12, 0.34, 0.07, 0.32, 0.25);
    addMossSlab(g, 'spire', m, 0.06, 0.94, 0.48, 0.32, 0.07, 0.28, -0.2);
  }

  // ── 09 | COLLAPSED SEA ARCH VARIATION (-4.8, -3.2) ────────────────────────
  {
    const m = familyMatSets.arch;
    const g = registerRockModel(bonus6ExportRoot, '09_CollapsedSeaArchVar', 'arch', -4.8, -3.2);

    // Tall intact left cantilever arch arm (first 5 of 9 voussoirs)
    const leftFoot = createSlantedRockBlock({
      w: 0.78,
      h: 0.5,
      d: 0.8,
      topScaleX: 0.82,
      topScaleZ: 0.84,
      chamfer: 0.12,
    });
    const lf = trackMesh(g, leftFoot, m.limestoneDark, 'arch', 'RuinedArchLeftPier');
    lf.position.set(-0.92, 0, 0);

    const evalRuinedPos = (u: number): THREE.Vector3 => {
      const theta = Math.PI * (1 - u);
      return new THREE.Vector3(Math.cos(theta) * 0.9, 0.44 + Math.sin(theta) * 1.24, 0);
    };
    const evalRuinedTan = (u: number): THREE.Vector3 => {
      const eps = 0.005;
      return evalRuinedPos(Math.min(1, u + eps)).sub(evalRuinedPos(Math.max(0, u - eps))).normalize();
    };

    const ruinMats = [m.limestone, m.slate, m.limestoneLight, m.slateDark, m.limestone];
    for (let i = 0; i < 5; i++) {
      const u0 = Math.max(0, i / 9 - 0.012);
      const u1 = Math.min(1, (i + 1) / 9 + 0.01);
      const vGeo = createArchVoussoir(
        evalRuinedPos(u0),
        evalRuinedTan(u0),
        evalRuinedPos(u1),
        evalRuinedTan(u1),
        0.29 - i * 0.015,
        0.27 - i * 0.015,
        0.32,
        0.3
      );
      trackMesh(g, vGeo, ruinMats[i], 'arch', `RuinedArchArm_${i}`);
    }

    // Broken opposite stub pier on the right
    const rightStub = createSlantedRockBlock({
      w: 0.74,
      h: 0.74,
      d: 0.76,
      topScaleX: 0.76,
      topScaleZ: 0.78,
      slopeX: 0.32,
      chamfer: 0.1,
    });
    const rs = trackMesh(g, rightStub, m.limestone, 'arch', 'RuinedArchRightStub');
    rs.position.set(0.92, 0, 0.04);

    // Fallen keystone & shattered voussoir rubble blocks resting on the seabed in the gap
    const fallen1 = createSlantedRockBlock({
      w: 0.56,
      h: 0.36,
      d: 0.52,
      topScaleX: 0.84,
      topScaleZ: 0.84,
      slopeX: -0.22,
      chamfer: 0.08,
    });
    const f1 = trackMesh(g, fallen1, m.slate, 'arch', 'FallenKeystoneA');
    f1.position.set(0.18, 0, 0.14);
    f1.rotation.y = 0.42;

    const fallen2 = createSlantedRockBlock({
      w: 0.46,
      h: 0.28,
      d: 0.44,
      topScaleX: 0.82,
      topScaleZ: 0.82,
      slopeZ: 0.18,
      chamfer: 0.07,
    });
    const f2 = trackMesh(g, fallen2, m.limestoneLight, 'arch', 'FallenKeystoneB');
    f2.position.set(-0.22, 0, -0.24);
    f2.rotation.y = -0.58;

    addMossSlab(g, 'arch', m, -0.36, 1.66, 0, 0.54, 0.09, 0.52, 0.12, [
      [0.2, 0.16, 0.1, 0.16],
    ]);
    addMossSlab(g, 'arch', m, 0.88, 0.7, 0.04, 0.44, 0.08, 0.46, -0.2);

    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(-0.78, 0.66, 0.34), new THREE.Vector3(-0.2, 0.1, 0.95), 0.1, 4, 901);
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(0.84, 0.38, 0.36), new THREE.Vector3(0.2, 0.1, 0.95), 0.1, 3, 902);
    addBarnacleCluster(g, 'arch', m, new THREE.Vector3(0.24, 0.34, 0.22), new THREE.Vector3(0.2, 0.9, 0.3), 0.09, 3, 903);

    // Hanging kelp curtain under the broken cantilevered arm
    addKelpFrond(g, 'arch', m, new THREE.Vector3(-0.14, 1.38, 0.12), {
      segments: 5,
      segLen: 0.17,
      width: 0.1,
      hangDown: true,
      phase: 1.1,
      gridX: -4.8,
      gridZ: -3.2,
    });
    addKelpFrond(g, 'arch', m, new THREE.Vector3(-0.44, 1.24, -0.14), {
      segments: 4,
      segLen: 0.16,
      width: 0.09,
      hangDown: true,
      phase: 2.5,
      gridX: -4.8,
      gridZ: -3.2,
    });
  }

  // ── 10 | STEPPED BASALT AMPHITHEATER VARIATION (-1.6, -3.2) ───────────────
  {
    const m = familyMatSets.basalt;
    const g = registerRockModel(bonus6ExportRoot, '10_BasaltAmphitheaterVar', 'basalt', -1.6, -3.2);

    // Sweeping terraced crescent of 14 hexagonal basalt columns rising toward the back
    const hexR = 0.245;
    const dx = hexR * 1.72;
    const dz = hexR * 1.5;

    const amphitheater: Array<{ x: number; z: number; h: number; moss?: boolean; matIdx: number }> = [
      // Back tall ridge
      { x: -dx, z: -dz * 1.4, h: 1.94, matIdx: 0 },
      { x: 0, z: -dz * 1.4, h: 2.18, matIdx: 0 },
      { x: dx, z: -dz * 1.4, h: 1.82, moss: true, matIdx: 1 },
      { x: -dx * 2, z: -dz * 0.4, h: 1.52, moss: true, matIdx: 1 },
      { x: dx * 2, z: -dz * 0.4, h: 1.44, matIdx: 0 },
      // Mid stepped terrace
      { x: -dx * 1.5, z: dz * 0.4, h: 1.16, matIdx: 1 },
      { x: -dx * 0.5, z: -dz * 0.4, h: 1.48, moss: true, matIdx: 2 },
      { x: dx * 0.5, z: -dz * 0.4, h: 1.38, matIdx: 1 },
      { x: dx * 1.5, z: dz * 0.4, h: 1.08, moss: true, matIdx: 2 },
      // Low front reef steps
      { x: -dx, z: dz * 1.2, h: 0.68, matIdx: 2 },
      { x: 0, z: dz * 0.6, h: 0.86, matIdx: 1 },
      { x: dx, z: dz * 1.2, h: 0.62, moss: true, matIdx: 2 },
      { x: -dx * 2, z: dz * 1.2, h: 0.56, matIdx: 0 },
      { x: 0, z: dz * 1.8, h: 0.44, matIdx: 2 },
    ];

    const colMats = [m.basalt, m.basaltMid, m.basaltLight];
    for (let i = 0; i < amphitheater.length; i++) {
      const c = amphitheater[i];
      const geo = createPolygonalRockBlock({
        sides: 6,
        rx: hexR,
        rz: hexR,
        height: c.h,
        topScaleX: 0.97,
        topScaleZ: 0.97,
        bevelTop: 0.04,
        rotOffset: Math.PI / 6,
      });
      const mesh = trackMesh(g, geo, colMats[c.matIdx], 'basalt', `TerraceHex_${i}`);
      mesh.position.set(c.x, 0, c.z);

      if (c.moss) {
        const capGeo = createPolygonalRockBlock({
          sides: 6,
          rx: hexR * 0.85,
          rz: hexR * 0.85,
          height: 0.07,
          topScaleX: 0.9,
          topScaleZ: 0.9,
          rotOffset: Math.PI / 6,
        });
        const cap = trackMesh(g, capGeo, m.moss, 'basalt', `TerraceMoss_${i}`);
        cap.position.set(c.x, c.h - 0.01, c.z);
      }
    }

    // Small barnacle cluster clinging to front-left low basalt step
    addBarnacleCluster(g, 'basalt', m, new THREE.Vector3(-dx, 0.34, dz * 1.2 + hexR * 0.88), new THREE.Vector3(-0.1, 0.2, 0.95), 0.09, 3, 1011);
  }

  // ── 11 | DOUBLE-TIER COVE OVERHANG LEDGE VARIATION (+1.6, -3.2) ───────────
  {
    const m = familyMatSets.ledge;
    const g = registerRockModel(bonus6ExportRoot, '11_CoveOverhangLedgeVar', 'ledge', 1.6, -3.2);

    // Back spine piers supporting a dramatic cantilevered sandy-limestone alcove roof
    const backPier = createSlantedRockBlock({
      w: 1.56,
      h: 0.92,
      d: 0.66,
      topScaleX: 0.92,
      topScaleZ: 0.9,
      chamfer: 0.14,
    });
    const bp = trackMesh(g, backPier, m.slateDark, 'ledge', 'CoveBackWall');
    bp.position.set(0, 0, -0.44);

    const sidePierL = createSlantedRockBlock({
      w: 0.48,
      h: 0.82,
      d: 0.92,
      topScaleX: 0.86,
      topScaleZ: 0.86,
      chamfer: 0.08,
    });
    const spl = trackMesh(g, sidePierL, m.slate, 'ledge', 'CoveLeftPier');
    spl.position.set(-0.62, 0, -0.06);

    // Lower terraced stepping shelf on right
    const lowShelf = createPolygonalRockBlock({
      sides: 7,
      rx: 0.66,
      rz: 0.56,
      height: 0.26,
      topScaleX: 0.96,
      topScaleZ: 0.96,
      jitterSeed: 1101,
      jitterAmp: 0.08,
    });
    const ls = trackMesh(g, lowShelf, m.limestoneDark, 'ledge', 'CoveLowerStep');
    ls.position.set(0.46, 0, 0.26);

    // Massive cantilevered overhanging sandy-limestone slab roof (creates sea-cave recess beneath)
    const roofLower = createPolygonalRockBlock({
      sides: 8,
      rx: 1.16,
      rz: 0.94,
      height: 0.24,
      topScaleX: 1.04,
      topScaleZ: 1.04,
      bevelTop: 0.03,
      jitterSeed: 1102,
      jitterAmp: 0.08,
    });
    const rl = trackMesh(g, roofLower, m.limestone, 'ledge', 'CoveOverhangRoofA');
    rl.position.set(0.06, 0.84, 0.08);

    const roofUpper = createPolygonalRockBlock({
      sides: 8,
      rx: 1.02,
      rz: 0.82,
      height: 0.22,
      topScaleX: 0.92,
      topScaleZ: 0.92,
      bevelTop: 0.03,
      jitterSeed: 1103,
      jitterAmp: 0.09,
    });
    const ru = trackMesh(g, roofUpper, m.limestoneLight, 'ledge', 'CoveOverhangRoofB');
    ru.position.set(-0.08, 1.06, -0.04);

    // Thick moss turf crowning the cove overhang
    addMossSlab(g, 'ledge', m, -0.1, 1.26, -0.04, 0.88, 0.09, 0.68, 0.06, [
      [0.34, 0.24, 0.11, 0.16],
      [-0.36, 0.18, 0.1, 0.14],
    ]);

    // Barnacles & dangling kelp fronds framing the cave alcove lip
    addBarnacleCluster(g, 'ledge', m, new THREE.Vector3(-0.82, 0.44, 0.34), new THREE.Vector3(-0.4, 0.15, 0.9), 0.095, 3, 1111);
    addBarnacleCluster(g, 'ledge', m, new THREE.Vector3(0.82, 0.98, 0.48), new THREE.Vector3(0.6, 0.3, 0.7), 0.095, 3, 1112);

    addKelpFrond(g, 'ledge', m, new THREE.Vector3(0.24, 0.86, 0.72), {
      segments: 4,
      segLen: 0.16,
      width: 0.095,
      hangDown: true,
      phase: 0.8,
      gridX: 1.6,
      gridZ: -3.2,
    });
    addKelpFrond(g, 'ledge', m, new THREE.Vector3(-0.18, 0.86, 0.78), {
      segments: 3,
      segLen: 0.16,
      width: 0.09,
      hangDown: true,
      phase: 2.3,
      gridX: 1.6,
      gridZ: -3.2,
    });
  }

  // ── 12 | BARNACLE & KELP REEF CAIRN VARIATION (+4.8, -3.2) ────────────────
  {
    const m = familyMatSets.kelprock;
    const g = registerRockModel(bonus6ExportRoot, '12_BarnacleKelpCairnVar', 'kelprock', 4.8, -3.2);

    // Wide low-profile reef floor cairn mixing limestone base slabs & slate boulders
    const basePad = createPolygonalRockBlock({
      sides: 7,
      rx: 1.06,
      rz: 0.92,
      height: 0.32,
      topScaleX: 0.88,
      topScaleZ: 0.88,
      jitterSeed: 1201,
      jitterAmp: 0.11,
    });
    trackMesh(g, basePad, m.limestoneDark, 'kelprock', 'ReefCairnBase');

    const rockA = createPolygonalRockBlock({
      sides: 6,
      rx: 0.56,
      rz: 0.52,
      height: 0.84,
      topScaleX: 0.56,
      topScaleZ: 0.58,
      slopeX: -0.18,
      bevelTop: 0.08,
      jitterSeed: 1202,
      jitterAmp: 0.1,
    });
    const ra = trackMesh(g, rockA, m.slate, 'kelprock', 'ReefCairnStoneA');
    ra.position.set(-0.22, 0.24, -0.1);

    const rockB = createPolygonalRockBlock({
      sides: 5,
      rx: 0.48,
      rz: 0.44,
      height: 0.62,
      topScaleX: 0.62,
      topScaleZ: 0.62,
      slopeX: 0.2,
      jitterSeed: 1203,
      jitterAmp: 0.12,
    });
    const rb = trackMesh(g, rockB, m.limestone, 'kelprock', 'ReefCairnStoneB');
    rb.position.set(0.42, 0.22, 0.18);

    // Dense pebble scatter
    addPebbleScatter(g, 'kelprock', m, [
      { x: -0.84, z: 0.52, rx: 0.22, rz: 0.18, h: 0.22, rot: 0.3, dark: true },
      { x: 0.88, z: 0.48, rx: 0.2, rz: 0.17, h: 0.19, rot: 1.4, limestone: true },
      { x: 0.12, z: 0.82, rx: 0.24, rz: 0.18, h: 0.2, rot: 2.2 },
      { x: -0.58, z: -0.68, rx: 0.21, rz: 0.18, h: 0.22, rot: 0.8, limestone: true },
      { x: 0.66, z: -0.58, rx: 0.19, rz: 0.16, h: 0.18, rot: 1.9, dark: true },
    ]);

    // Barnacle colonies & moss patch
    addBarnacleCluster(g, 'kelprock', m, new THREE.Vector3(-0.34, 0.66, 0.26), new THREE.Vector3(-0.3, 0.35, 0.9), 0.105, 4, 1211);
    addBarnacleCluster(g, 'kelprock', m, new THREE.Vector3(0.64, 0.52, 0.42), new THREE.Vector3(0.6, 0.35, 0.7), 0.1, 4, 1212);
    addMossSlab(g, 'kelprock', m, -0.22, 1.04, -0.1, 0.44, 0.08, 0.38, 0.22);

    // Lush swaying grove of 8 tall olive-green kelp stalks around the cairn
    const groveSpecs = [
      { x: -0.82, z: 0.04, segs: 6, len: 0.26, leanZ: 0.14, rotY: 0.1, phase: 0.2 },
      { x: -0.58, z: -0.44, segs: 5, len: 0.25, leanZ: 0.1, rotY: 1.2, phase: 1.0 },
      { x: 0.04, z: -0.66, segs: 6, len: 0.25, leanZ: -0.08, rotY: 2.1, phase: 1.8 },
      { x: 0.72, z: -0.26, segs: 5, len: 0.24, leanZ: -0.16, rotY: 3.0, phase: 2.7 },
      { x: 0.86, z: 0.18, segs: 4, len: 0.23, leanZ: -0.14, rotY: 3.9, phase: 3.5 },
      { x: 0.22, z: 0.56, segs: 4, len: 0.22, leanZ: -0.06, rotY: 4.8, phase: 4.3 },
      { x: -0.46, z: 0.62, segs: 5, len: 0.23, leanZ: 0.12, rotY: 5.4, phase: 5.1 },
      { x: 0.18, z: 0.04, segs: 6, len: 0.27, leanZ: -0.05, rotY: 0.6, phase: 5.9 },
    ];
    for (const k of groveSpecs) {
      addKelpFrond(g, 'kelprock', m, new THREE.Vector3(k.x, 0.14, k.z), {
        segments: k.segs,
        segLen: k.len,
        width: 0.14,
        hangDown: false,
        leanZ: k.leanZ,
        rotY: k.rotY,
        phase: k.phase,
        gridX: 4.8,
        gridZ: -3.2,
      });
    }
  }

  const stats: SeaRockPackMeshStats = {
    modelCount: 12,
    partCount,
    triangleCount: Math.round(triangleCount),
    scaleLabel: 'Scale 1 Stud',
  };

  const dispose = () => {
    for (const g of geometriesToDispose) g.dispose();
    for (const mat of materialsToDispose) mat.dispose();
  };

  return {
    root,
    exportRoot,
    core6ExportRoot,
    bonus6ExportRoot,
    guideGroup,
    kelpJoints,
    explodables,
    partMaterials,
    edgeMeshes,
    stats,
    dispose,
  };
}
