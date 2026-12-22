import * as THREE from 'three';
import {
  KELP_PALETTE,
  type KelpPackMeshStats,
  type KelpPackPartId,
} from './types';

export interface KelpExplodable {
  partId: KelpPackPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface AnimatedFloraJoint {
  pivot: THREE.Group;
  restRotX: number;
  restRotZ: number;
  segIndex: number;
  phase: number;
  swayScale: number;
  gridX: number;
  gridZ: number;
}

export interface GlowingBulbPulse {
  material: THREE.MeshStandardMaterial;
  baseEmissive: number;
  phase: number;
}

export interface KelpPackRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  core5ExportRoot: THREE.Group;
  bonus5ExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  floraJoints: AnimatedFloraJoint[];
  bulbPulses: GlowingBulbPulse[];
  explodables: KelpExplodable[];
  partMaterials: Record<KelpPackPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: KelpPackMeshStats;
  dispose: () => void;
}

interface FamilyMatSet {
  deepKelp: THREE.MeshStandardMaterial;
  deepKelpDark: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  oliveDark: THREE.MeshStandardMaterial;
  lime: THREE.MeshStandardMaterial;
  limeBright: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  amberDark: THREE.MeshStandardMaterial;
  bulbCore: THREE.MeshStandardMaterial;
  bulbRim: THREE.MeshStandardMaterial;
  crimson: THREE.MeshStandardMaterial;
  crimsonDark: THREE.MeshStandardMaterial;
  crimsonBright: THREE.MeshStandardMaterial;
}

function createFamilyMaterials(): FamilyMatSet {
  return {
    deepKelp: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.deepKelpGreen,
      roughness: 0.64,
      metalness: 0.02,
      flatShading: true,
    }),
    deepKelpDark: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.deepKelpDark,
      roughness: 0.72,
      metalness: 0.02,
      flatShading: true,
    }),
    olive: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.seaweedOlive,
      roughness: 0.58,
      metalness: 0.02,
      flatShading: true,
    }),
    oliveDark: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.seaweedOliveDark,
      roughness: 0.66,
      metalness: 0.02,
      flatShading: true,
    }),
    lime: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.limeGreen,
      roughness: 0.52,
      metalness: 0.02,
      flatShading: true,
    }),
    limeBright: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.limeBright,
      roughness: 0.48,
      metalness: 0.02,
      flatShading: true,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.amberGold,
      roughness: 0.42,
      metalness: 0.04,
      flatShading: true,
    }),
    amberDark: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.amberDark,
      roughness: 0.5,
      metalness: 0.04,
      flatShading: true,
    }),
    bulbCore: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.bulbGlowCore,
      emissive: new THREE.Color('#FFD95A'),
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.0,
      flatShading: true,
    }),
    bulbRim: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.bulbGlowRim,
      emissive: new THREE.Color('#E8A825'),
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.04,
      flatShading: true,
    }),
    crimson: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.crimsonRed,
      roughness: 0.6,
      metalness: 0.02,
      flatShading: true,
    }),
    crimsonDark: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.crimsonDark,
      roughness: 0.68,
      metalness: 0.02,
      flatShading: true,
    }),
    crimsonBright: new THREE.MeshStandardMaterial({
      color: KELP_PALETTE.crimsonBright,
      roughness: 0.52,
      metalness: 0.02,
      flatShading: true,
    }),
  };
}

/** Watertight 4-sided tapered prism connecting `from` to `to`, with optional flat ribbon ratio */
function createTaperedBranchPrism(
  from: THREE.Vector3,
  to: THREE.Vector3,
  rx0: number,
  rz0: number,
  rx1: number,
  rz1: number,
  embedBase = 0.035
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.001, dir.length());
  dir.divideScalar(len);

  const start = from.clone().addScaledVector(dir, -embedBase);
  const end = to.clone();

  let refUp = new THREE.Vector3(0, 0, 1);
  if (Math.abs(dir.dot(refUp)) > 0.92) {
    refUp = new THREE.Vector3(1, 0, 0);
  }
  const right = new THREE.Vector3().crossVectors(refUp, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  if (new THREE.Vector3().crossVectors(right, up).dot(dir) < 0) {
    right.negate();
  }

  const makeRing = (center: THREE.Vector3, rx: number, rz: number): THREE.Vector3[] => [
    center.clone().addScaledVector(right, rx).addScaledVector(up, rz),
    center.clone().addScaledVector(right, -rx).addScaledVector(up, rz),
    center.clone().addScaledVector(right, -rx).addScaledVector(up, -rz),
    center.clone().addScaledVector(right, rx).addScaledVector(up, -rz),
  ];

  const rA = makeRing(start, rx0, rz0);
  const rB = makeRing(end, rx1, rz1);

  const centroid = start.clone().add(end).multiplyScalar(0.5);
  const positions: number[] = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  const fc = new THREE.Vector3();
  const out = new THREE.Vector3();

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    if (n.lengthSq() < 1e-10) return;
    fc.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    out.subVectors(fc, centroid);
    if (n.dot(out) < 0) {
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    } else {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  };

  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushTri(rA[i], rA[next], rB[next]);
    pushTri(rA[i], rB[next], rB[i]);
  }
  pushTri(rA[0], rA[2], rA[1]);
  pushTri(rA[0], rA[3], rA[2]);
  pushTri(rB[0], rB[1], rB[2]);
  pushTri(rB[0], rB[2], rB[3]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildBlockySeaKelpPackRig(): KelpPackRig {
  const root = new THREE.Group();
  root.name = 'BlockySeaKelpPackRig';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'BlockySeaKelpModelPack_10x';
  root.add(exportRoot);

  const core5ExportRoot = new THREE.Group();
  core5ExportRoot.name = 'Core01_To_05_MasterSheet';
  exportRoot.add(core5ExportRoot);

  const bonus5ExportRoot = new THREE.Group();
  bonus5ExportRoot.name = 'Var06_To_10_BonusVariations';
  exportRoot.add(bonus5ExportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'ExplodeGuides';
  guideGroup.userData.excludeFromExport = true;
  root.add(guideGroup);

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const floraJoints: AnimatedFloraJoint[] = [];
  const bulbPulses: GlowingBulbPulse[] = [];
  const explodables: KelpExplodable[] = [];

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: '#223222',
    transparent: true,
    opacity: 0.34,
  });
  materialsToDispose.push(edgeLineMat);

  const guideMat = new THREE.LineDashedMaterial({
    color: '#5E8070',
    dashSize: 0.14,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.65,
  });
  materialsToDispose.push(guideMat);

  const familyMatSets: Record<KelpPackPartId, FamilyMatSet> = {
    giantkelp: createFamilyMaterials(),
    bush: createFamilyMaterials(),
    seagrass: createFamilyMaterials(),
    glowkelp: createFamilyMaterials(),
    reddulse: createFamilyMaterials(),
  };

  const partMaterials: Record<KelpPackPartId, THREE.Material[]> = {
    giantkelp: Object.values(familyMatSets.giantkelp),
    bush: Object.values(familyMatSets.bush),
    seagrass: Object.values(familyMatSets.seagrass),
    glowkelp: Object.values(familyMatSets.glowkelp),
    reddulse: Object.values(familyMatSets.reddulse),
  };

  for (const list of Object.values(partMaterials)) {
    materialsToDispose.push(...list);
  }

  bulbPulses.push({
    material: familyMatSets.glowkelp.bulbCore,
    baseEmissive: 0.92,
    phase: 0,
  });

  let partCount = 0;
  let triangleCount = 0;

  const trackMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    partId: KelpPackPartId,
    name: string,
    withEdges = true,
    edgeThreshold = 26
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

  /** Add a stepped blocky Roblox Leaf Frond Plate jutting outward along +X */
  const addLeafFrondPlate = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    bladeMat: THREE.Material,
    tipMat: THREE.Material,
    opts: {
      yaw: number;
      pitch: number;
      length: number;
      width: number;
      thick: number;
      droop?: number;
      yOffset?: number;
    }
  ) => {
    const { yaw, pitch, length, width, thick, droop = 0.22, yOffset = 0 } = opts;
    const holder = new THREE.Group();
    holder.position.set(0, yOffset, 0);
    holder.rotation.set(0, yaw, pitch);
    parent.add(holder);

    // 3 stepped serrated segments along +X with natural downward arch
    const segs = [
      { x0: 0.0, x1: length * 0.36, y0: 0, y1: length * 0.04, w: width * 0.88 },
      { x0: length * 0.32, x1: length * 0.72, y0: length * 0.03, y1: -length * droop * 0.35, w: width },
      { x0: length * 0.68, x1: length, y0: -length * droop * 0.32, y1: -length * droop, w: width * 0.56 },
    ];

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const len = s.x1 - s.x0;
      const midX = (s.x0 + s.x1) * 0.5;
      const midY = (s.y0 + s.y1) * 0.5;
      const angle = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
      const geo = new THREE.BoxGeometry(len, thick, s.w);
      const mesh = trackMesh(
        holder,
        geo,
        i === 2 ? tipMat : bladeMat,
        partId,
        `LeafFrondSeg_${i}`,
        true,
        28
      );
      mesh.position.set(midX, midY, 0);
      mesh.rotation.z = angle;
    }

    // Small blocky serrated side tooth notches on the middle blade segment
    const toothGeo = new THREE.BoxGeometry(length * 0.2, thick * 0.92, width * 1.32);
    const tooth = trackMesh(holder, toothGeo, bladeMat, partId, 'LeafFrondSerration', true, 28);
    tooth.position.set(length * 0.48, -length * droop * 0.1, 0);
  };

  /** Add a glowing bioluminescent Bulb Block (glowing core + chamfered golden frame) */
  const addGlowingBulb = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    mats: FamilyMatSet,
    pos: THREE.Vector3,
    size: number
  ) => {
    const holder = new THREE.Group();
    holder.position.copy(pos);
    parent.add(holder);

    // Outer translucent-warm golden rim blocks on top/bottom/sides + bright luminous center cube
    const coreGeo = new THREE.BoxGeometry(size, size, size);
    trackMesh(holder, coreGeo, mats.bulbCore, partId, 'GlowBulbCore', true, 30);

    const bandH = new THREE.BoxGeometry(size * 1.12, size * 0.28, size * 1.12);
    trackMesh(holder, bandH, mats.bulbRim, partId, 'GlowBulbRimH', true, 30);

    const bandV = new THREE.BoxGeometry(size * 0.28, size * 1.12, size * 1.12);
    trackMesh(holder, bandV, mats.bulbRim, partId, 'GlowBulbRimV', false);
  };

  /** Build a tall segmented articulated kelp stalk (used for 01, 04, 06, 09) */
  const buildTallKelpStalk = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    mats: FamilyMatSet,
    opts: {
      baseX: number;
      baseZ: number;
      segments: number;
      segHeight: number;
      stalkRadius: number;
      leafLen: number;
      leafWidth: number;
      leanX?: number;
      leanZ?: number;
      glowing: boolean;
      crownBulb?: boolean;
      phase: number;
      gridX: number;
      gridZ: number;
      stalkMat: THREE.Material;
      bladeMat: THREE.Material;
      tipMat: THREE.Material;
    }
  ) => {
    const {
      baseX,
      baseZ,
      segments,
      segHeight,
      stalkRadius,
      leafLen,
      leafWidth,
      leanX = 0,
      leanZ = 0,
      glowing,
      crownBulb = false,
      phase,
      gridX,
      gridZ,
      stalkMat,
      bladeMat,
      tipMat,
    } = opts;

    const anchor = new THREE.Group();
    anchor.position.set(baseX, 0, baseZ);
    parent.add(anchor);

    // Clean minimal stem collar pad (no rock or holdfast roots!)
    const padGeo = new THREE.BoxGeometry(stalkRadius * 3.1, 0.08, stalkRadius * 3.1);
    const pad = trackMesh(anchor, padGeo, mats.deepKelpDark, partId, 'StemBasePad');
    pad.position.y = 0.04;

    let currentParent: THREE.Object3D = anchor;

    for (let i = 0; i < segments; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0.06 : segHeight * 0.94, 0);
      const t = i / Math.max(1, segments - 1);
      const restRotX = leanX * (0.25 + t * 0.4) + Math.sin(i * 1.1 + phase) * 0.045;
      const restRotZ = leanZ * (0.25 + t * 0.4) + Math.cos(i * 1.05 + phase) * 0.045;
      pivot.rotation.set(restRotX, 0, restRotZ);
      currentParent.add(pivot);

      floraJoints.push({
        pivot,
        restRotX,
        restRotZ,
        segIndex: i,
        phase,
        swayScale: 0.75,
        gridX,
        gridZ,
      });

      const r = stalkRadius * (1 - t * 0.26);
      const stalkGeo = new THREE.BoxGeometry(r * 2, segHeight, r * 2);
      const stalkMesh = trackMesh(pivot, stalkGeo, stalkMat, partId, `KelpStalkSeg_${i}`);
      stalkMesh.position.y = segHeight * 0.5;

      // Radial whorls of stepped leaf frond plates spiraling cleanly (matching Top View starburst!)
      const yawBase = i * 1.22 + phase;
      const leavesHere = i === segments - 1 ? 3 : 2;
      for (let l = 0; l < leavesHere; l++) {
        const yaw = yawBase + (l * Math.PI * 2) / leavesHere;
        const lenScale = i === segments - 1 ? 0.72 : 0.85 + Math.sin(t * Math.PI) * 0.3;
        addLeafFrondPlate(pivot, partId, bladeMat, tipMat, {
          yaw,
          pitch: i === segments - 1 ? 0.58 : 0.14 - t * 0.08,
          length: leafLen * lenScale,
          width: leafWidth * (0.85 + (1 - t) * 0.25),
          thick: 0.055,
          droop: i === segments - 1 ? -0.18 : 0.26,
          yOffset: segHeight * (0.45 + l * 0.18),
        });
      }

      // Gas Bladder Cubes (for Giant Kelp) OR Glowing Bulb Blocks (for Glowing Bulb Kelp)
      if (glowing && i >= 1 && i <= segments - 2) {
        const bulbYaw = yawBase + 0.65;
        const dist = r + 0.14;
        addGlowingBulb(
          pivot,
          partId,
          mats,
          new THREE.Vector3(Math.cos(bulbYaw) * dist, segHeight * 0.62, Math.sin(bulbYaw) * dist),
          0.19
        );
      } else if (!glowing && i >= 1 && i <= segments - 2 && i % 2 === 1) {
        const bYaw = yawBase + 0.55;
        const bDist = r + 0.08;
        const bladderGeo = new THREE.BoxGeometry(0.115, 0.125, 0.115);
        const bladder = trackMesh(pivot, bladderGeo, mats.amber, partId, `GasBladderCube_${i}`);
        bladder.position.set(Math.cos(bYaw) * bDist, segHeight * 0.58, Math.sin(bYaw) * bDist);
        bladder.rotation.set(0.2, bYaw, 0.25);
      }

      // Optional glowing crown apex bulb
      if (glowing && crownBulb && i === segments - 1) {
        addGlowingBulb(pivot, partId, mats, new THREE.Vector3(0, segHeight + 0.1, 0), 0.21);
      }

      currentParent = pivot;
    }
  };

  /** Build a branching serrated seaweed bush arm (used for 02 & 07) */
  const buildBushBranch = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    stemMat: THREE.Material,
    leafMat: THREE.Material,
    tipMat: THREE.Material,
    opts: {
      yaw: number;
      tiltOut: number;
      segments: number;
      segLen: number;
      stemW: number;
      phase: number;
      gridX: number;
      gridZ: number;
    }
  ) => {
    const { yaw, tiltOut, segments, segLen, stemW, phase, gridX, gridZ } = opts;
    const holder = new THREE.Group();
    holder.rotation.y = yaw;
    parent.add(holder);

    let currentParent: THREE.Object3D = holder;
    for (let i = 0; i < segments; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0.04 : segLen * 0.9, 0);
      const restRotZ = i === 0 ? -tiltOut : 0.12 - i * 0.025;
      const restRotX = Math.sin(i * 1.3 + phase) * 0.06;
      pivot.rotation.set(restRotX, 0, restRotZ);
      currentParent.add(pivot);

      floraJoints.push({
        pivot,
        restRotX,
        restRotZ,
        segIndex: i,
        phase,
        swayScale: 0.9,
        gridX,
        gridZ,
      });

      const t = i / Math.max(1, segments - 1);
      const w = stemW * (1 - t * 0.35);
      const segGeo = new THREE.BoxGeometry(w, segLen, w);
      const mesh = trackMesh(
        pivot,
        segGeo,
        i === segments - 1 ? tipMat : stemMat,
        partId,
        `BushStemSeg_${i}`
      );
      mesh.position.y = segLen * 0.5;

      // Alternating left/right blocky serrated leaflets jutting upward-outward
      const side = i % 2 === 0 ? 1 : -1;
      const leafletLen = segLen * (0.95 - t * 0.25);
      const leafletGeo = new THREE.BoxGeometry(leafletLen, w * 0.85, w * 0.78);
      const leaflet = trackMesh(
        pivot,
        leafletGeo,
        i >= segments - 2 ? tipMat : leafMat,
        partId,
        `BushLeafletA_${i}`
      );
      leaflet.position.set(side * (w * 0.4 + leafletLen * 0.36), segLen * 0.55, 0);
      leaflet.rotation.z = side * 0.58;

      if (i < segments - 1) {
        const oppGeo = new THREE.BoxGeometry(leafletLen * 0.75, w * 0.78, w * 0.72);
        const opp = trackMesh(pivot, oppGeo, leafMat, partId, `BushLeafletB_${i}`);
        opp.position.set(-side * (w * 0.35 + leafletLen * 0.28), segLen * 0.78, 0.02 * side);
        opp.rotation.z = -side * 0.64;
      }

      currentParent = pivot;
    }
  };

  /** Build an articulated S-curved Ribbon Seagrass blade (used for 03 & 08) */
  const buildRibbonSeagrassBlade = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    baseMat: THREE.Material,
    tipMat: THREE.Material,
    opts: {
      baseX: number;
      baseZ: number;
      yaw: number;
      segments: number;
      segLen: number;
      width: number;
      thick: number;
      curveAmp: number;
      leanOut: number;
      phase: number;
      gridX: number;
      gridZ: number;
    }
  ) => {
    const {
      baseX,
      baseZ,
      yaw,
      segments,
      segLen,
      width,
      thick,
      curveAmp,
      leanOut,
      phase,
      gridX,
      gridZ,
    } = opts;

    const anchor = new THREE.Group();
    anchor.position.set(baseX, 0, baseZ);
    anchor.rotation.y = yaw;
    parent.add(anchor);

    let currentParent: THREE.Object3D = anchor;
    for (let i = 0; i < segments; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0.0 : segLen * 0.94, 0);

      // Sweeping S-wave curve along the blade height
      const restRotZ =
        i === 0 ? -leanOut : Math.sin(i * 0.92 + phase) * curveAmp;
      const restRotX = Math.cos(i * 0.78 + phase) * (curveAmp * 0.42);
      pivot.rotation.set(restRotX, 0, restRotZ);
      currentParent.add(pivot);

      floraJoints.push({
        pivot,
        restRotX,
        restRotZ,
        segIndex: i,
        phase,
        swayScale: 1.25,
        gridX,
        gridZ,
      });

      const t = i / Math.max(1, segments - 1);
      const w0 = width * (1 - t * 0.52);
      const w1 = width * (1 - ((i + 1) / segments) * 0.58);
      const ribbonGeo = createTaperedBranchPrism(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, segLen, 0),
        thick * 0.5,
        w0 * 0.5,
        thick * 0.42,
        w1 * 0.5,
        0.02
      );
      trackMesh(
        pivot,
        ribbonGeo,
        i >= segments - 2 ? tipMat : baseMat,
        partId,
        `RibbonSeg_${i}`,
        true,
        28
      );

      currentParent = pivot;
    }
  };

  /** Build a flat-lobed branching Red Dulse Seaweed fan frond (used for 05 & 10) */
  const buildRedDulseFan = (
    parent: THREE.Object3D,
    partId: KelpPackPartId,
    stemMat: THREE.Material,
    bladeMat: THREE.Material,
    tipMat: THREE.Material,
    opts: {
      yaw: number;
      tiltOut: number;
      scale: number;
      phase: number;
      gridX: number;
      gridZ: number;
      amberTips?: boolean;
      amberMat?: THREE.Material;
    }
  ) => {
    const { yaw, tiltOut, scale, phase, gridX, gridZ, amberTips = false, amberMat } = opts;
    const holder = new THREE.Group();
    holder.rotation.y = yaw;
    parent.add(holder);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.05, 0);
    pivot.rotation.set(0, 0, -tiltOut);
    holder.add(pivot);

    floraJoints.push({
      pivot,
      restRotX: 0,
      restRotZ: -tiltOut,
      segIndex: 1,
      phase,
      swayScale: 0.85,
      gridX,
      gridZ,
    });

    // Recursive dichotomous flat-lobed seaweed fork
    const addFork = (
      from: THREE.Vector3,
      dir: THREE.Vector3,
      len: number,
      w0: number,
      depth: number
    ) => {
      const to = from.clone().addScaledVector(dir, len);
      const w1 = w0 * (depth === 0 ? 0.62 : 0.82);
      const thick = 0.045 * scale;
      const geo = createTaperedBranchPrism(from, to, w0 * 0.5, thick, w1 * 0.5, thick * 0.85, 0.03);
      const mat = depth === 2 ? stemMat : depth === 1 ? bladeMat : tipMat;
      trackMesh(pivot, geo, mat, partId, `DulseFork_d${depth}`, true, 26);

      if (depth === 0) {
        if (amberTips && amberMat) {
          const dotGeo = new THREE.BoxGeometry(0.065 * scale, 0.065 * scale, 0.065 * scale);
          const dot = trackMesh(pivot, dotGeo, amberMat, partId, 'DulseTipSpore', false);
          dot.position.copy(to);
        }
        return;
      }

      const spread = depth === 2 ? 0.44 : 0.36;
      const leftDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), spread).normalize();
      const rightDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -spread).normalize();
      // Slight Z-offset twist so top view reads as sculptural 3D ribbons
      leftDir.z += 0.12;
      rightDir.z -= 0.12;
      leftDir.normalize();
      rightDir.normalize();

      addFork(to, leftDir, len * 0.78, w1 * 0.92, depth - 1);
      addFork(to, rightDir, len * 0.74, w1 * 0.88, depth - 1);
    };

    addFork(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 1, 0).normalize(),
      0.56 * scale,
      0.16 * scale,
      2
    );
  };

  /** Register one of the 10 models on the 5×2 architectural blueprint grid */
  const registerKelpModel = (
    parentContainer: THREE.Group,
    name: string,
    partId: KelpPackPartId,
    gridX: number,
    gridZ: number
  ): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(gridX, 0.02, gridZ);
    parentContainer.add(group);

    const explodeDelta = new THREE.Vector3(gridX * 0.34, 0.16, gridZ * 0.45);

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
  // FRONT ROW (z = +2.1) — CORE 5 MASTER SHEET MODELS (01–05, NO HOLDFAST 06!)
  // ═══════════════════════════════════════════════════════════════════════════

  // ── 01 | TALL GIANT KELP STALK (-5.6, +2.1) ───────────────────────────────
  {
    const m = familyMatSets.giantkelp;
    const g = registerKelpModel(core5ExportRoot, '01_TallGiantKelpStalk', 'giantkelp', -5.6, 2.1);

    buildTallKelpStalk(g, 'giantkelp', m, {
      baseX: 0,
      baseZ: 0,
      segments: 8,
      segHeight: 0.32,
      stalkRadius: 0.085,
      leafLen: 0.72,
      leafWidth: 0.19,
      glowing: false,
      phase: 0.2,
      gridX: -5.6,
      gridZ: 2.1,
      stalkMat: m.deepKelp,
      bladeMat: m.olive,
      tipMat: m.lime,
    });
  }

  // ── 02 | SEAWEED BUSH CLUSTER (-2.8, +2.1) ────────────────────────────────
  {
    const m = familyMatSets.bush;
    const g = registerKelpModel(core5ExportRoot, '02_SeaweedBushCluster', 'bush', -2.8, 2.1);

    // Compact mossy clump base (pure seaweed base, no rock holdfast)
    const clumpGeo = new THREE.BoxGeometry(0.46, 0.12, 0.46);
    const clump = trackMesh(g, clumpGeo, m.oliveDark, 'bush', 'SeaweedBaseClump');
    clump.position.y = 0.06;

    // 8 radial upright serrated seaweed branches matching the Master Sheet starburst top view
    const branchCount = 8;
    for (let i = 0; i < branchCount; i++) {
      const yaw = (i / branchCount) * Math.PI * 2 + 0.18;
      const tall = i % 2 === 0;
      buildBushBranch(g, 'bush', m.oliveDark, m.olive, m.lime, {
        yaw,
        tiltOut: tall ? 0.36 : 0.52,
        segments: tall ? 5 : 4,
        segLen: tall ? 0.34 : 0.3,
        stemW: 0.105,
        phase: i * 0.75,
        gridX: -2.8,
        gridZ: 2.1,
      });
    }
    // Center upright spire shoot
    buildBushBranch(g, 'bush', m.oliveDark, m.olive, m.limeBright, {
      yaw: 0.5,
      tiltOut: 0.08,
      segments: 5,
      segLen: 0.36,
      stemW: 0.11,
      phase: 3.1,
      gridX: -2.8,
      gridZ: 2.1,
    });
  }

  // ── 03 | SWAYING RIBBON SEAGRASS (0.0, +2.1) ──────────────────────────────
  {
    const m = familyMatSets.seagrass;
    const g = registerKelpModel(core5ExportRoot, '03_SwayingRibbonSeagrass', 'seagrass', 0.0, 2.1);

    const blades = [
      { x: 0.0, z: 0.0, yaw: 0.2, segs: 8, len: 0.29, w: 0.16, amp: 0.25, lean: 0.12, phase: 0.2, mat: m.deepKelp },
      { x: 0.22, z: 0.12, yaw: 0.9, segs: 7, len: 0.28, w: 0.15, amp: 0.28, lean: 0.22, phase: 1.1, mat: m.olive },
      { x: -0.24, z: 0.14, yaw: 2.1, segs: 8, len: 0.27, w: 0.15, amp: 0.26, lean: 0.24, phase: 2.0, mat: m.deepKelp },
      { x: 0.18, z: -0.22, yaw: 3.4, segs: 7, len: 0.27, w: 0.14, amp: 0.27, lean: 0.2, phase: 2.9, mat: m.olive },
      { x: -0.2, z: -0.2, yaw: 4.5, segs: 6, len: 0.26, w: 0.14, amp: 0.28, lean: 0.25, phase: 3.8, mat: m.deepKelp },
      { x: 0.34, z: -0.04, yaw: 5.5, segs: 6, len: 0.25, w: 0.14, amp: 0.29, lean: 0.32, phase: 4.7, mat: m.olive },
      { x: -0.34, z: -0.02, yaw: 1.5, segs: 7, len: 0.26, w: 0.14, amp: 0.27, lean: 0.3, phase: 5.4, mat: m.olive },
      { x: 0.02, z: 0.28, yaw: 3.9, segs: 6, len: 0.24, w: 0.13, amp: 0.28, lean: 0.28, phase: 0.8, mat: m.deepKelp },
    ];

    for (const b of blades) {
      buildRibbonSeagrassBlade(g, 'seagrass', b.mat, m.lime, {
        baseX: b.x,
        baseZ: b.z,
        yaw: b.yaw,
        segments: b.segs,
        segLen: b.len,
        width: b.w,
        thick: 0.055,
        curveAmp: b.amp,
        leanOut: b.lean,
        phase: b.phase,
        gridX: 0.0,
        gridZ: 2.1,
      });
    }
  }

  // ── 04 | GLOWING BULB KELP (+2.8, +2.1) ───────────────────────────────────
  {
    const m = familyMatSets.glowkelp;
    const g = registerKelpModel(core5ExportRoot, '04_GlowingBulbKelp', 'glowkelp', 2.8, 2.1);

    buildTallKelpStalk(g, 'glowkelp', m, {
      baseX: 0,
      baseZ: 0,
      segments: 7,
      segHeight: 0.33,
      stalkRadius: 0.085,
      leafLen: 0.68,
      leafWidth: 0.18,
      glowing: true,
      crownBulb: true,
      phase: 1.2,
      gridX: 2.8,
      gridZ: 2.1,
      stalkMat: m.olive,
      bladeMat: m.lime,
      tipMat: m.limeBright,
    });
  }

  // ── 05 | RED DULSE SEAWEED (+5.6, +2.1) ───────────────────────────────────
  {
    const m = familyMatSets.reddulse;
    const g = registerKelpModel(core5ExportRoot, '05_RedDulseSeaweed', 'reddulse', 5.6, 2.1);

    // Compact dark crimson stem node at base
    const baseNodeGeo = new THREE.BoxGeometry(0.32, 0.12, 0.32);
    const baseNode = trackMesh(g, baseNodeGeo, m.crimsonDark, 'reddulse', 'RedDulseBaseStem');
    baseNode.position.y = 0.06;

    const fanCount = 6;
    for (let i = 0; i < fanCount; i++) {
      const yaw = (i / fanCount) * Math.PI * 2 + 0.3;
      buildRedDulseFan(g, 'reddulse', m.crimsonDark, m.crimson, m.crimsonBright, {
        yaw,
        tiltOut: 0.34 + (i % 2) * 0.14,
        scale: i % 2 === 0 ? 1.02 : 0.88,
        phase: i * 0.9,
        gridX: 5.6,
        gridZ: 2.1,
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BACK ROW (z = -2.1) — BONUS 5 VARIATIONS (06–10, NO HOLDFAST/ROOTS!)
  // ═══════════════════════════════════════════════════════════════════════════

  // ── 06 | TWIN GIANT KELP GROVE VARIATION (-5.6, -2.1) ─────────────────────
  {
    const m = familyMatSets.giantkelp;
    const g = registerKelpModel(bonus5ExportRoot, '06_TwinGiantKelpGroveVar', 'giantkelp', -5.6, -2.1);

    // Tall primary giant kelp stalk leaning subtly left
    buildTallKelpStalk(g, 'giantkelp', m, {
      baseX: -0.24,
      baseZ: -0.1,
      segments: 8,
      segHeight: 0.33,
      stalkRadius: 0.088,
      leafLen: 0.74,
      leafWidth: 0.2,
      leanZ: 0.05,
      glowing: false,
      phase: 0.8,
      gridX: -5.6,
      gridZ: -2.1,
      stalkMat: m.deepKelp,
      bladeMat: m.olive,
      tipMat: m.lime,
    });

    // Shorter companion giant kelp stalk leaning gently right
    buildTallKelpStalk(g, 'giantkelp', m, {
      baseX: 0.3,
      baseZ: 0.18,
      segments: 6,
      segHeight: 0.3,
      stalkRadius: 0.075,
      leafLen: 0.6,
      leafWidth: 0.17,
      leanZ: -0.06,
      glowing: false,
      phase: 2.6,
      gridX: -5.6,
      gridZ: -2.1,
      stalkMat: m.deepKelpDark,
      bladeMat: m.deepKelp,
      tipMat: m.olive,
    });
  }

  // ── 07 | LUSH LIME FERN THICKET VARIATION (-2.8, -2.1) ────────────────────
  {
    const m = familyMatSets.bush;
    const g = registerKelpModel(bonus5ExportRoot, '07_LushLimeFernBushVar', 'bush', -2.8, -2.1);

    const clumpGeo = new THREE.BoxGeometry(0.62, 0.1, 0.58);
    const clump = trackMesh(g, clumpGeo, m.deepKelpDark, 'bush', 'FernBaseClump');
    clump.position.y = 0.05;

    // Wide low outer rosette of 8 spreading lime-bright serrated fronds
    for (let i = 0; i < 8; i++) {
      const yaw = (i / 8) * Math.PI * 2;
      buildBushBranch(g, 'bush', m.deepKelp, m.lime, m.limeBright, {
        yaw,
        tiltOut: 0.74,
        segments: 4,
        segLen: 0.32,
        stemW: 0.1,
        phase: i * 0.7 + 0.5,
        gridX: -2.8,
        gridZ: -2.1,
      });
    }
    // Inner upright crown of 5 dense fronds
    for (let i = 0; i < 5; i++) {
      const yaw = (i / 5) * Math.PI * 2 + 0.4;
      buildBushBranch(g, 'bush', m.oliveDark, m.olive, m.limeBright, {
        yaw,
        tiltOut: 0.28,
        segments: 5,
        segLen: 0.3,
        stemW: 0.095,
        phase: i * 1.1 + 1.4,
        gridX: -2.8,
        gridZ: -2.1,
      });
    }
  }

  // ── 08 | TALL WIND-SWEPT SEAGRASS TUFT VARIATION (0.0, -2.1) ──────────────
  {
    const m = familyMatSets.seagrass;
    const g = registerKelpModel(bonus5ExportRoot, '08_TallSwirlSeagrassTuftVar', 'seagrass', 0.0, -2.1);

    // 11 sweeping tall seagrass ribbons leaning gracefully in a shared reef current
    for (let i = 0; i < 11; i++) {
      const ring = i < 4 ? 0.16 : 0.4;
      const ang = (i / (i < 4 ? 4 : 7)) * Math.PI * 2 + (i < 4 ? 0.3 : 0.7);
      const bx = Math.cos(ang) * ring;
      const bz = Math.sin(ang) * ring;
      const isTall = i < 5;
      buildRibbonSeagrassBlade(
        g,
        'seagrass',
        i % 3 === 0 ? m.deepKelp : i % 3 === 1 ? m.olive : m.lime,
        m.limeBright,
        {
          baseX: bx,
          baseZ: bz,
          yaw: ang * 0.55 + 0.35,
          segments: isTall ? 9 : 7,
          segLen: isTall ? 0.29 : 0.26,
          width: isTall ? 0.16 : 0.14,
          thick: 0.052,
          curveAmp: 0.28,
          leanOut: 0.18 + (i % 3) * 0.06,
          phase: i * 0.62,
          gridX: 0.0,
          gridZ: -2.1,
        }
      );
    }
  }

  // ── 09 | ABYSSAL TWIN LANTERN KELP VARIATION (+2.8, -2.1) ─────────────────
  {
    const m = familyMatSets.glowkelp;
    const g = registerKelpModel(bonus5ExportRoot, '09_AbyssalLanternKelpVar', 'glowkelp', 2.8, -2.1);

    // Dual-stem bioluminescent kelp pairing deep emerald stems with glowing golden lantern crowns
    buildTallKelpStalk(g, 'glowkelp', m, {
      baseX: -0.22,
      baseZ: -0.08,
      segments: 7,
      segHeight: 0.34,
      stalkRadius: 0.082,
      leafLen: 0.64,
      leafWidth: 0.17,
      leanZ: 0.045,
      glowing: true,
      crownBulb: true,
      phase: 0.5,
      gridX: 2.8,
      gridZ: -2.1,
      stalkMat: m.deepKelp,
      bladeMat: m.olive,
      tipMat: m.limeBright,
    });

    buildTallKelpStalk(g, 'glowkelp', m, {
      baseX: 0.28,
      baseZ: 0.16,
      segments: 5,
      segHeight: 0.32,
      stalkRadius: 0.072,
      leafLen: 0.54,
      leafWidth: 0.16,
      leanZ: -0.06,
      glowing: true,
      crownBulb: true,
      phase: 2.4,
      gridX: 2.8,
      gridZ: -2.1,
      stalkMat: m.deepKelpDark,
      bladeMat: m.lime,
      tipMat: m.limeBright,
    });
  }

  // ── 10 | CRIMSON FAN DULSE THICKET VARIATION (+5.6, -2.1) ─────────────────
  {
    const m = familyMatSets.reddulse;
    const g = registerKelpModel(bonus5ExportRoot, '10_CrimsonFanDulseVar', 'reddulse', 5.6, -2.1);

    const baseNodeGeo = new THREE.BoxGeometry(0.46, 0.11, 0.44);
    const baseNode = trackMesh(g, baseNodeGeo, m.crimsonDark, 'reddulse', 'CrimsonThicketStem');
    baseNode.position.y = 0.055;

    // 8 wide layered crimson fan fronds accented with golden-amber tip spores
    for (let i = 0; i < 8; i++) {
      const yaw = (i / 8) * Math.PI * 2 + 0.15;
      buildRedDulseFan(g, 'reddulse', m.crimsonDark, m.crimson, m.crimsonBright, {
        yaw,
        tiltOut: i % 2 === 0 ? 0.26 : 0.56,
        scale: i % 2 === 0 ? 1.12 : 0.86,
        phase: i * 0.78 + 0.4,
        gridX: 5.6,
        gridZ: -2.1,
        amberTips: i % 2 === 0,
        amberMat: m.amber,
      });
    }
  }

  const stats: KelpPackMeshStats = {
    modelCount: 10,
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
    core5ExportRoot,
    bonus5ExportRoot,
    guideGroup,
    floraJoints,
    bulbPulses,
    explodables,
    partMaterials,
    edgeMeshes,
    stats,
    dispose,
  };
}
