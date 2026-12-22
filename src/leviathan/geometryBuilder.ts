import * as THREE from 'three';
import {
  LEVIATHAN_PALETTE,
  type LeviathanMeshStats,
  type LeviathanPartId,
} from './types';

export interface LeviathanExplodable {
  partId: LeviathanPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface LeviathanTailJoint {
  pivot: THREE.Group;
  segIndex: number;
  restRotX: number;
  restRotY: number;
}

export interface LeviathanKelpJoint {
  pivot: THREE.Group;
  strandIndex: number;
  segIndex: number;
  restRotX: number;
  restRotZ: number;
}

export interface LeviathanPivots {
  jawPivot: THREE.Group;
  restJawPitch: number;
  tailJoints: LeviathanTailJoint[];
  kelpJoints: LeviathanKelpJoint[];
  coralClusters: Array<{ group: THREE.Group; restRotX: number; restRotZ: number; phase: number }>;
}

export interface LeviathanRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  skullExportRoot: THREE.Group;
  ribcageExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  pivots: LeviathanPivots;
  explodables: LeviathanExplodable[];
  partMaterials: Record<LeviathanPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: LeviathanMeshStats;
  dispose: () => void;
}

interface SweepStation {
  pos: THREE.Vector3;
  rx: number;
  ry: number;
}

/**
 * Procedural weathered fossil bone texture with subtle longitudinal grain, mineral dappling,
 * and hairline age fractures matching the Master Model Sheet's warm ivory & stone tones.
 */
function createBoneTexture(
  baseHex: string,
  shadeHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const hash = (a: number, b: number): number => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  // Subtle blocky Roblox mineral dappling & aged striations
  const cell = 4;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const n = hash(x * 0.25, y * 0.25);
      if (n < 0.22) {
        ctx.fillStyle = 'rgba(138, 128, 110, 0.16)';
        ctx.fillRect(x, y, cell, cell);
      } else if (n > 0.84) {
        ctx.fillStyle = 'rgba(255, 252, 240, 0.20)';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }

  // Longitudinal fossil bone fibers
  ctx.strokeStyle = shadeHex;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const y = Math.floor(hash(i, 7) * size) + 0.5;
    const x0 = Math.floor(hash(i, 19) * size * 0.5);
    const len = 18 + Math.floor(hash(i, 31) * 64);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(Math.min(size, x0 + len), y);
    ctx.stroke();
  }

  // Crisp subtle fossil hairline cracks
  ctx.strokeStyle = '#6E6658';
  ctx.globalAlpha = 0.28;
  for (let c = 0; c < 6; c++) {
    let cx = 14 + hash(c, 41) * (size - 28);
    let cy = 14 + hash(c, 53) * (size - 28);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (hash(c * 7 + s, 61) - 0.5) * 16;
      cy += (hash(c * 7 + s, 73) - 0.5) * 16;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp blocky pixel-dappled sea moss texture (NearestFilter) matching Inset B's mossy ribcage cushion.
 */
function createMossTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const palette = [
    LEVIATHAN_PALETTE.kelpDark,
    LEVIATHAN_PALETTE.mossGreen,
    '#637E4D',
    LEVIATHAN_PALETTE.mossHighlight,
  ];
  const hash = (a: number, b: number): number => {
    const n = Math.sin(a * 91.7 + b * 241.3) * 43758.5453;
    return n - Math.floor(n);
  };

  const cell = 4;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const idx = Math.min(3, Math.floor(hash(x / cell, y / cell) * 4));
      ctx.fillStyle = palette[idx];
      ctx.fillRect(x, y, cell, cell);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Watertight faceted bone/horn/rib sweep along a 3D polyline with parallel-transport frames
 * and mathematically verified outward-facing side faces and end caps.
 */
function createFacetedSweep(
  stations: SweepStation[],
  sides = 6,
  hintUp = new THREE.Vector3(0, 1, 0)
): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = [];
  const uvsPerRing: number[] = [];

  let prevTan = new THREE.Vector3();
  let curRight = new THREE.Vector3();
  let curUp = new THREE.Vector3();
  let accDist = 0;

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (i > 0) accDist += st.pos.distanceTo(stations[i - 1].pos);
    uvsPerRing.push(accDist);

    const tan = new THREE.Vector3();
    if (i === 0) {
      tan.subVectors(stations[1].pos, st.pos).normalize();
    } else if (i === stations.length - 1) {
      tan.subVectors(st.pos, stations[i - 1].pos).normalize();
    } else {
      const t1 = new THREE.Vector3().subVectors(st.pos, stations[i - 1].pos).normalize();
      const t2 = new THREE.Vector3().subVectors(stations[i + 1].pos, st.pos).normalize();
      tan.addVectors(t1, t2).normalize();
      if (tan.lengthSq() < 1e-6) tan.copy(t1);
    }

    if (i === 0) {
      let ref = hintUp.clone();
      if (Math.abs(tan.dot(ref)) > 0.94) {
        ref = new THREE.Vector3(0, 0, 1);
      }
      curRight.crossVectors(ref, tan).normalize();
      curUp.crossVectors(tan, curRight).normalize();
      // Guarantee right x up = +tangent (right-handed basis)
      if (new THREE.Vector3().crossVectors(curRight, curUp).dot(tan) < 0) {
        curRight.negate();
      }
    } else {
      const q = new THREE.Quaternion().setFromUnitVectors(prevTan, tan);
      curRight.applyQuaternion(q).normalize();
      curUp.crossVectors(tan, curRight).normalize();
      if (new THREE.Vector3().crossVectors(curRight, curUp).dot(tan) < 0) {
        curUp.negate();
      }
    }
    prevTan.copy(tan);

    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < sides; j++) {
      const theta = (j / sides) * Math.PI * 2 + Math.PI / sides;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const pt = st.pos
        .clone()
        .addScaledVector(curRight, cosT * st.rx)
        .addScaledVector(curUp, sinT * st.ry);
      ring.push(pt);
    }
    rings.push(ring);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const totalLen = Math.max(0.001, accDist);

  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  // Side quads: (rA[j], rA[jNext], rB[jNext]) & (rA[j], rB[jNext], rB[j]) -> strictly outward!
  for (let i = 0; i < rings.length - 1; i++) {
    const rA = rings[i];
    const rB = rings[i + 1];
    const vA = uvsPerRing[i] / totalLen;
    const vB = uvsPerRing[i + 1] / totalLen;
    for (let j = 0; j < sides; j++) {
      const jNext = (j + 1) % sides;
      const u0 = j / sides;
      const u1 = (j + 1) / sides;
      pushTri(rA[j], rA[jNext], rB[jNext], [u0, vA], [u1, vA], [u1, vB]);
      pushTri(rA[j], rB[jNext], rB[j], [u0, vA], [u1, vB], [u0, vB]);
    }
  }

  // Start cap (outward -tangent): (center0, r0[jNext], r0[j])
  const c0 = stations[0].pos;
  const r0 = rings[0];
  for (let j = 0; j < sides; j++) {
    const jNext = (j + 1) % sides;
    pushTri(c0, r0[jNext], r0[j], [0.5, 0], [1, 0], [0, 0]);
  }

  // End cap (outward +tangent): (centerLast, rLast[j], rLast[jNext])
  const cLast = stations[stations.length - 1].pos;
  const rLast = rings[rings.length - 1];
  for (let j = 0; j < sides; j++) {
    const jNext = (j + 1) % sides;
    pushTri(cLast, rLast[j], rLast[jNext], [0.5, 1], [0, 1], [1, 1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight interlocking vertebral centrum segment with internal forward plug (+plugForward)
 * so articulated caudal tail joints never show gaps even under deep serpentine undulation.
 */
function createVertebraCentrum(
  len: number,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  plugForward = 0.08
): THREE.BufferGeometry {
  const stations: SweepStation[] = [];
  if (plugForward > 0.001) {
    stations.push({
      pos: new THREE.Vector3(0, 0, plugForward),
      rx: rx0 * 0.86,
      ry: ry0 * 0.86,
    });
  }
  // Flared front rim -> pinched hourglass waist -> flared rear rim (iconic skeletal bone look!)
  stations.push(
    { pos: new THREE.Vector3(0, 0, 0), rx: rx0, ry: ry0 },
    {
      pos: new THREE.Vector3(0, 0, -len * 0.5),
      rx: (rx0 + rx1) * 0.43,
      ry: (ry0 + ry1) * 0.43,
    },
    { pos: new THREE.Vector3(0, 0, -len), rx: rx1, ry: ry1 }
  );
  return createFacetedSweep(stations, 6, new THREE.Vector3(0, 1, 0));
}

export function buildGiantLeviathanRig(maxAnisotropy = 4): LeviathanRig {
  const root = new THREE.Group();
  root.name = 'GiantLeviathanSkeletonRoot';

  // Positioned cleanly above the drafting mat so even the longest hanging kelp strands clear y = 0
  const exportRoot = new THREE.Group();
  exportRoot.name = 'GiantLeviathanSkeletonCreature';
  exportRoot.position.set(0, 2.48, 1.35);
  root.add(exportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'LeviathanExplodeGuides';
  root.add(guideGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: LeviathanExplodable[] = [];
  const partMaterials: Record<LeviathanPartId, THREE.Material[]> = {
    skull: [],
    ribcage: [],
    tail: [],
    coral: [],
    foliage: [],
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
    color: 0x3a342c,
    transparent: true,
    opacity: 0.48,
  });
  disposables.push(edgeLineMat);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.18,
    gapSize: 0.1,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(guideLineMat);

  const ivoryBoneTex = trackTex(
    createBoneTexture(LEVIATHAN_PALETTE.ivoryBone, LEVIATHAN_PALETTE.stoneBone, maxAnisotropy)
  );
  const agedBoneTex = trackTex(
    createBoneTexture(LEVIATHAN_PALETTE.agedBone, '#8E8675', maxAnisotropy)
  );
  const mossTex = trackTex(createMossTexture(maxAnisotropy));

  const createPartMat = (
    partId: LeviathanPartId,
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
    partId: LeviathanPartId,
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
    partId: LeviathanPartId,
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
  // MODULE 1: SKULL, HINGED FANGED JAW & TWIN SWEPT HORNS (INSET A)
  // =========================================================================
  const skullExportRoot = new THREE.Group();
  skullExportRoot.name = 'SkullAndJawModule';
  skullExportRoot.position.set(0, 0.24, 2.74);
  exportRoot.add(skullExportRoot);
  registerExplodable('skull', skullExportRoot, [0, 0.35, 1.85]);

  const skullIvoryMat = createPartMat('skull', {
    map: ivoryBoneTex,
    roughness: 0.76,
    metalness: 0.04,
  });
  const skullAgedMat = createPartMat('skull', {
    map: agedBoneTex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const skullStoneMat = createPartMat('skull', {
    color: LEVIATHAN_PALETTE.stoneBone,
    roughness: 0.86,
    metalness: 0.04,
  });
  const skullFangMat = createPartMat('skull', {
    color: '#F4EFE0',
    roughness: 0.46,
    metalness: 0.06,
  });
  const skullCavityMat = createPartMat('skull', {
    color: LEVIATHAN_PALETTE.cavityDark,
    roughness: 0.94,
    metalness: 0.02,
  });

  // 1A. Occipital Neck Socket locking skull cleanly onto Thoracic Vertebra 0
  const occipitalSocket = addMesh(
    skullExportRoot,
    createVertebraCentrum(0.42, 0.36, 0.30, 0.30, 0.24, 0.06),
    skullStoneMat,
    'skull',
    'OccipitalNeckSocket',
    22
  );
  occipitalSocket.position.set(0, 0.02, -0.02);

  // 1B. Sculpted Rear Cranium Dome & Brow Crown
  const craniumStations: SweepStation[] = [
    { pos: new THREE.Vector3(0, 0.14, -0.18), rx: 0.62, ry: 0.42 },
    { pos: new THREE.Vector3(0, 0.24, 0.32), rx: 0.76, ry: 0.50 },
    { pos: new THREE.Vector3(0, 0.22, 0.88), rx: 0.72, ry: 0.44 },
    { pos: new THREE.Vector3(0, 0.08, 1.38), rx: 0.58, ry: 0.30 },
    { pos: new THREE.Vector3(0, -0.02, 2.02), rx: 0.48, ry: 0.24 },
    { pos: new THREE.Vector3(0, -0.08, 2.38), rx: 0.38, ry: 0.18 },
  ];
  addMesh(
    skullExportRoot,
    createFacetedSweep(craniumStations, 6, new THREE.Vector3(0, 1, 0)),
    skullIvoryMat,
    'skull',
    'LeviathanCraniumCore',
    18
  );

  // Bold Stepped Forehead Crown & Nasal Bridge Crest (gives the iconic angular Roblox dragon-leviathan skull!)
  const browCrown = addMesh(
    skullExportRoot,
    new THREE.BoxGeometry(1.16, 0.22, 1.18),
    skullIvoryMat,
    'skull',
    'SupraorbitalCrownPlate',
    20
  );
  browCrown.position.set(0, 0.54, 0.44);
  browCrown.rotation.x = 0.08;

  const nasalBridge = addMesh(
    skullExportRoot,
    new THREE.BoxGeometry(0.68, 0.22, 1.24),
    skullIvoryMat,
    'skull',
    'NasalBridgeCrest',
    20
  );
  nasalBridge.position.set(0, 0.20, 1.66);
  nasalBridge.rotation.x = 0.19;

  const snoutTipBlock = addMesh(
    skullExportRoot,
    new THREE.BoxGeometry(0.76, 0.26, 0.44),
    skullIvoryMat,
    'skull',
    'PremaxillaSnoutTip',
    20
  );
  snoutTipBlock.position.set(0, -0.04, 2.26);
  snoutTipBlock.rotation.x = 0.12;

  // Recessed Dark Palate & Hollow Cranium Interior (visible from Front, Back & Bottom Views!)
  const palateVoid = addMesh(
    skullExportRoot,
    new THREE.BoxGeometry(0.74, 0.16, 1.72),
    skullCavityMat,
    'skull',
    'UpperPalateCavity',
    0
  );
  palateVoid.position.set(0, -0.18, 1.24);

  const rearBraincaseVoid = addMesh(
    skullExportRoot,
    new THREE.BoxGeometry(0.72, 0.42, 0.28),
    skullCavityMat,
    'skull',
    'ForamenMagnumHollow',
    0
  );
  rearBraincaseVoid.position.set(0, 0.06, -0.14);

  // 1C. Left & Right Deep Sunken Eye Orbits, Brow Ridges, Cheek Arches, Nostrils & Upper Fangs
  for (const side of [1, -1] as const) {
    const sLabel = side > 0 ? 'Left' : 'Right';

    // Heavy jutting Supraorbital Brow Ridge above eye socket
    const browRidge = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.24, 0.17, 0.72),
      skullIvoryMat,
      'skull',
      `SupraorbitalBrowRidge_${sLabel}`,
      20
    );
    browRidge.position.set(side * 0.62, 0.42, 0.96);
    browRidge.rotation.set(0.14, -side * 0.18, -side * 0.18);

    // Zygomatic Cheekbone Arch flanking the lower eye socket & extending back to the jaw hinge
    const cheekArch = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.22, 0.22, 1.18),
      skullAgedMat,
      'skull',
      `ZygomaticCheekArch_${sLabel}`,
      20
    );
    cheekArch.position.set(side * 0.66, -0.10, 0.64);
    cheekArch.rotation.set(-0.04, -side * 0.10, 0);

    // Postorbital Rear Eye Pillar
    const postOrbital = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.22, 0.56, 0.24),
      skullAgedMat,
      'skull',
      `PostorbitalPillar_${sLabel}`,
      20
    );
    postOrbital.position.set(side * 0.66, 0.16, 0.52);
    postOrbital.rotation.z = -side * 0.10;

    // Deep Recessed Dark Eye Socket (clearly readable from Front, Side, Top & 3/4 Views!)
    const eyeSocket = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.24, 0.34, 0.46),
      skullCavityMat,
      'skull',
      `RecessedEyeSocket_${sLabel}`,
      0
    );
    eyeSocket.position.set(side * 0.54, 0.14, 1.00);
    eyeSocket.rotation.y = -side * 0.22;

    // Deep Recessed Dark Nostril Socket on Snout Tip (Front, Top & 3/4 Views!)
    const nostril = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.16, 0.15, 0.22),
      skullCavityMat,
      'skull',
      `NostrilCavity_${sLabel}`,
      0
    );
    nostril.position.set(side * 0.22, 0.08, 2.18);
    nostril.rotation.y = -side * 0.15;

    // Upper Maxilla Dental Rail carrying the upper fangs
    const maxillaRail = addMesh(
      skullExportRoot,
      new THREE.BoxGeometry(0.18, 0.18, 1.48),
      skullIvoryMat,
      'skull',
      `UpperMaxillaRail_${sLabel}`,
      20
    );
    maxillaRail.position.set(side * 0.44, -0.17, 1.56);
    maxillaRail.rotation.y = -side * 0.11;

    // 7 Staggered Sharp Faceted Upper Fangs per side (14 total!)
    const upperFangSpecs = [
      { z: 2.34, x: 0.28, len: 0.28, r: 0.062 }, // Dominant front canine
      { z: 2.10, x: 0.35, len: 0.22, r: 0.052 },
      { z: 1.86, x: 0.39, len: 0.25, r: 0.056 },
      { z: 1.62, x: 0.42, len: 0.20, r: 0.048 },
      { z: 1.38, x: 0.46, len: 0.22, r: 0.050 },
      { z: 1.14, x: 0.50, len: 0.18, r: 0.046 },
      { z: 0.90, x: 0.54, len: 0.15, r: 0.042 },
    ];
    for (let f = 0; f < upperFangSpecs.length; f++) {
      const spec = upperFangSpecs[f];
      const fangGeo = new THREE.ConeGeometry(spec.r, spec.len, 4);
      fangGeo.rotateX(Math.PI); // Point downward
      const fang = addMesh(
        skullExportRoot,
        fangGeo,
        skullFangMat,
        'skull',
        `UpperFang_${sLabel}_${f + 1}`,
        26
      );
      fang.position.set(side * spec.x, -0.24 - spec.len * 0.42, spec.z);
      fang.rotation.z = -side * 0.08;
      fang.rotation.x = 0.06;
    }

    // 1D. Twin Swept-Back Faceted Brow Horns (5-station curved sweep matching Side, Front, Back, Top & 3/4 Views!)
    const hornBoss = addMesh(
      skullExportRoot,
      new THREE.CylinderGeometry(0.20, 0.26, 0.22, 6),
      skullStoneMat,
      'skull',
      `HornCranialBoss_${sLabel}`,
      20
    );
    hornBoss.position.set(side * 0.56, 0.54, 0.16);
    hornBoss.rotation.set(-0.55, 0, -side * 0.45);

    const hornStations: SweepStation[] = [
      { pos: new THREE.Vector3(side * 0.54, 0.50, 0.20), rx: 0.21, ry: 0.19 },
      { pos: new THREE.Vector3(side * 0.88, 0.78, -0.14), rx: 0.175, ry: 0.16 },
      { pos: new THREE.Vector3(side * 1.18, 1.16, -0.58), rx: 0.14, ry: 0.13 },
      { pos: new THREE.Vector3(side * 1.24, 1.58, -1.04), rx: 0.095, ry: 0.09 },
      { pos: new THREE.Vector3(side * 1.06, 1.94, -1.42), rx: 0.035, ry: 0.035 },
    ];
    addMesh(
      skullExportRoot,
      createFacetedSweep(hornStations, 6, new THREE.Vector3(0, 1, 0)),
      skullAgedMat,
      'skull',
      `SweptLeviathanHorn_${sLabel}`,
      18
    );
  }

  // 1E. Articulated Hinged Lower Mandible (rests slightly agape ~20°, exact match to Side, Front, Bottom & Inset A!)
  const restJawPitch = 0.34;
  const jawPivot = new THREE.Group();
  jawPivot.name = 'HingedMandiblePivot';
  jawPivot.position.set(0, -0.32, 0.34);
  jawPivot.rotation.set(restJawPitch, 0, 0);
  skullExportRoot.add(jawPivot);

  // Left & right jaw condyle hinge knuckles
  for (const side of [1, -1] as const) {
    const sLabel = side > 0 ? 'Left' : 'Right';
    const condyle = addMesh(
      jawPivot,
      new THREE.BoxGeometry(0.24, 0.26, 0.32),
      skullStoneMat,
      'skull',
      `JawCondyleHinge_${sLabel}`,
      22
    );
    condyle.position.set(side * 0.56, 0.06, -0.02);

    // Swept faceted mandible ramus arm curving forward to the angular chin
    const ramusStations: SweepStation[] = [
      { pos: new THREE.Vector3(side * 0.56, 0.04, -0.02), rx: 0.13, ry: 0.15 },
      { pos: new THREE.Vector3(side * 0.52, -0.06, 0.56), rx: 0.125, ry: 0.15 },
      { pos: new THREE.Vector3(side * 0.42, -0.08, 1.22), rx: 0.115, ry: 0.135 },
      { pos: new THREE.Vector3(side * 0.30, -0.04, 1.80), rx: 0.105, ry: 0.125 },
      { pos: new THREE.Vector3(side * 0.16, 0.00, 1.98), rx: 0.10, ry: 0.115 },
    ];
    addMesh(
      jawPivot,
      createFacetedSweep(ramusStations, 6, new THREE.Vector3(0, 1, 0)),
      skullIvoryMat,
      'skull',
      `MandibleRamus_${sLabel}`,
      18
    );

    // 6 Staggered Sharp Lower Fangs per side (12 total, interlocking with upper teeth!)
    const lowerFangSpecs = [
      { z: 1.88, x: 0.24, len: 0.24, r: 0.054 },
      { z: 1.64, x: 0.32, len: 0.20, r: 0.048 },
      { z: 1.40, x: 0.37, len: 0.22, r: 0.050 },
      { z: 1.16, x: 0.41, len: 0.18, r: 0.045 },
      { z: 0.92, x: 0.45, len: 0.19, r: 0.045 },
      { z: 0.68, x: 0.48, len: 0.15, r: 0.040 },
    ];
    for (let f = 0; f < lowerFangSpecs.length; f++) {
      const spec = lowerFangSpecs[f];
      const fangGeo = new THREE.ConeGeometry(spec.r, spec.len, 4);
      const fang = addMesh(
        jawPivot,
        fangGeo,
        skullFangMat,
        'skull',
        `LowerFang_${sLabel}_${f + 1}`,
        26
      );
      fang.position.set(side * spec.x, 0.06 + spec.len * 0.42, spec.z);
      fang.rotation.z = side * 0.08;
      fang.rotation.x = -0.06;
    }
  }

  // Squared Beveled Mandible Chin Symphysis joining both rami cleanly at the tip
  const chinBlock = addMesh(
    jawPivot,
    new THREE.BoxGeometry(0.56, 0.24, 0.32),
    skullIvoryMat,
    'skull',
    'MandibleChinSymphysis',
    20
  );
  chinBlock.position.set(0, -0.02, 1.92);

  // Recessed dark interior jaw floor (creates hollow open-jaw depth visible from Front & Bottom Views!)
  const jawFloorRecess = addMesh(
    jawPivot,
    new THREE.BoxGeometry(0.54, 0.07, 1.56),
    skullCavityMat,
    'skull',
    'MandibleInnerTrough',
    0
  );
  jawFloorRecess.position.set(0, -0.10, 1.06);

  // =========================================================================
  // MODULE 2: THORACIC SPINE & 10-PAIR CURVED RIBCAGE (INSET B CORE)
  // =========================================================================
  const ribcageExportRoot = new THREE.Group();
  ribcageExportRoot.name = 'ThoracicSpineAndRibcageModule';
  exportRoot.add(ribcageExportRoot);
  registerExplodable('ribcage', ribcageExportRoot, [0, 0.15, 0]);

  const ribIvoryMat = createPartMat('ribcage', {
    map: ivoryBoneTex,
    roughness: 0.76,
    metalness: 0.04,
  });
  const ribAgedMat = createPartMat('ribcage', {
    map: agedBoneTex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const ribStoneMat = createPartMat('ribcage', {
    color: LEVIATHAN_PALETTE.stoneBone,
    roughness: 0.86,
    metalness: 0.04,
  });

  // 10 Thoracic Vertebrae marching smoothly from neck (z = +2.44) to lumbar waist (z = -2.16)
  // Subtle dorsal arch matches Side View silhouette!
  const thoracicSpecs = [
    { z: 2.38, y: 0.26, rx: 0.34, ry: 0.27, spineH: 0.34, ribSpanX: 0.96, ribDropY: 1.06, ribSweepZ: -0.18, ribRad: 0.105 },
    { z: 1.90, y: 0.33, rx: 0.37, ry: 0.29, spineH: 0.44, ribSpanX: 1.24, ribDropY: 1.38, ribSweepZ: -0.22, ribRad: 0.115 },
    { z: 1.40, y: 0.40, rx: 0.40, ry: 0.31, spineH: 0.54, ribSpanX: 1.44, ribDropY: 1.56, ribSweepZ: -0.24, ribRad: 0.122 },
    { z: 0.90, y: 0.45, rx: 0.42, ry: 0.32, spineH: 0.58, ribSpanX: 1.54, ribDropY: 1.66, ribSweepZ: -0.26, ribRad: 0.126 },
    { z: 0.38, y: 0.47, rx: 0.42, ry: 0.32, spineH: 0.58, ribSpanX: 1.56, ribDropY: 1.68, ribSweepZ: -0.28, ribRad: 0.125 },
    { z: -0.14, y: 0.46, rx: 0.41, ry: 0.31, spineH: 0.56, ribSpanX: 1.50, ribDropY: 1.62, ribSweepZ: -0.28, ribRad: 0.120 },
    { z: -0.64, y: 0.43, rx: 0.39, ry: 0.30, spineH: 0.52, ribSpanX: 1.38, ribDropY: 1.50, ribSweepZ: -0.28, ribRad: 0.114 },
    { z: -1.14, y: 0.38, rx: 0.36, ry: 0.28, spineH: 0.46, ribSpanX: 1.22, ribDropY: 1.32, ribSweepZ: -0.26, ribRad: 0.106 },
    { z: -1.62, y: 0.32, rx: 0.33, ry: 0.26, spineH: 0.40, ribSpanX: 1.02, ribDropY: 1.08, ribSweepZ: -0.24, ribRad: 0.098 },
    { z: -2.08, y: 0.26, rx: 0.30, ry: 0.24, spineH: 0.34, ribSpanX: 0.80, ribDropY: 0.84, ribSweepZ: -0.20, ribRad: 0.088 },
  ];

  // Continuous shaded inner spinal chord linking every thoracic vertebra solidly (zero floating bones!)
  const spineCoreStations: SweepStation[] = thoracicSpecs.map((sp) => ({
    pos: new THREE.Vector3(0, sp.y, sp.z),
    rx: sp.rx * 0.72,
    ry: sp.ry * 0.72,
  }));
  addMesh(
    ribcageExportRoot,
    createFacetedSweep(spineCoreStations, 6, new THREE.Vector3(0, 1, 0)),
    ribStoneMat,
    'ribcage',
    'ThoracicSpinalCore',
    24
  );

  for (let i = 0; i < thoracicSpecs.length; i++) {
    const sp = thoracicSpecs[i];
    const nextSp = thoracicSpecs[Math.min(i + 1, thoracicSpecs.length - 1)];
    const segLen = i < thoracicSpecs.length - 1 ? sp.z - nextSp.z : 0.46;

    // Articulated Thoracic Vertebra Centrum
    const vert = addMesh(
      ribcageExportRoot,
      createVertebraCentrum(segLen * 0.92, sp.rx, sp.ry, sp.rx * 0.96, sp.ry * 0.96, 0.05),
      i % 2 === 0 ? ribIvoryMat : ribAgedMat,
      'ribcage',
      `ThoracicVertebra_${i + 1}`,
      20
    );
    vert.position.set(0, sp.y, sp.z + 0.14);

    // Tall Raked Blocky Dorsal Neural Spine (signature serrated spine ridge in Side & 3/4 Views!)
    const neuralSpine = addMesh(
      ribcageExportRoot,
      new THREE.BoxGeometry(0.16, sp.spineH, 0.24),
      ribIvoryMat,
      'ribcage',
      `ThoracicNeuralSpine_${i + 1}`,
      20
    );
    neuralSpine.position.set(0, sp.y + sp.ry + sp.spineH * 0.42, sp.z - 0.08);
    neuralSpine.rotation.x = -0.24; // Raked gracefully aft

    // Ventral Vertebral Keel Block (visible clearly in Bottom View!)
    const ventralKeel = addMesh(
      ribcageExportRoot,
      new THREE.BoxGeometry(0.28, 0.12, 0.26),
      ribStoneMat,
      'ribcage',
      `ThoracicVentralKeel_${i + 1}`,
      22
    );
    ventralKeel.position.set(0, sp.y - sp.ry * 0.92, sp.z - 0.04);

    // Paired Massive Curved Faceted Ribs sweeping outward, down & curving inward ventrally!
    for (const side of [1, -1] as const) {
      const sLabel = side > 0 ? 'Left' : 'Right';
      const r = sp.ribRad;
      const sx = sp.ribSpanX;
      const dy = sp.ribDropY;
      const sz = sp.ribSweepZ;

      const ribStations: SweepStation[] = [
        // Seated solidly inside the vertebral socket (x = side * 0.18)
        { pos: new THREE.Vector3(side * 0.18, sp.y + 0.04, sp.z), rx: r * 1.05, ry: r * 1.15 },
        // Upper shoulder arch curving outward & slightly upward
        { pos: new THREE.Vector3(side * (sx * 0.56), sp.y + 0.12, sp.z + sz * 0.22), rx: r * 1.02, ry: r * 1.12 },
        // Broadest outer barrel flank
        { pos: new THREE.Vector3(side * sx, sp.y - dy * 0.28, sp.z + sz * 0.52), rx: r * 0.98, ry: r * 1.10 },
        // Lower side sweep curving back inward
        { pos: new THREE.Vector3(side * (sx * 0.92), sp.y - dy * 0.72, sp.z + sz * 0.80), rx: r * 0.86, ry: r * 0.96 },
        // Ventral chest hook curving cleanly inward (matches Front, Back & Bottom Views!)
        { pos: new THREE.Vector3(side * (sx * 0.54), sp.y - dy * 0.98, sp.z + sz * 1.02), rx: r * 0.68, ry: r * 0.78 },
        // Tapered sternal bone tip
        { pos: new THREE.Vector3(side * (sx * 0.34), sp.y - dy * 1.02, sp.z + sz * 1.12), rx: r * 0.44, ry: r * 0.52 },
      ];

      addMesh(
        ribcageExportRoot,
        createFacetedSweep(ribStations, 6, new THREE.Vector3(0, 0, 1)),
        i % 2 === 0 ? ribIvoryMat : ribAgedMat,
        'ribcage',
        `CurvedRib_${i + 1}_${sLabel}`,
        18
      );
    }
  }

  // =========================================================================
  // MODULE 3: LONG SERPENTINE 18-VERTEBRA CAUDAL TAIL SPINE
  // (Watertight interlocking plugs — 100% connected from lumbar socket to tip!)
  // =========================================================================
  const tailRoot = new THREE.Group();
  tailRoot.name = 'SerpentineCaudalTailModule';
  // Anchored solidly into Thoracic Vertebra 10 at (0, 0.26, -2.18)
  tailRoot.position.set(0, 0.26, -2.18);
  exportRoot.add(tailRoot);
  registerExplodable('tail', tailRoot, [0, 0.1, -1.95]);

  const tailIvoryMat = createPartMat('tail', {
    map: ivoryBoneTex,
    roughness: 0.76,
    metalness: 0.04,
  });
  const tailAgedMat = createPartMat('tail', {
    map: agedBoneTex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const tailStoneMat = createPartMat('tail', {
    color: LEVIATHAN_PALETTE.stoneBone,
    roughness: 0.86,
    metalness: 0.04,
  });

  const tailJoints: LeviathanTailJoint[] = [];
  const tailSegCount = 18;

  // Graceful iconic S-curve matching Side, Top, Bottom & 3/4 Views!
  // Pitch dips downward behind the ribcage, then arches smoothly up toward the curled tip!
  const restTailPitch = [
    -0.14, -0.11, -0.08, -0.05, -0.02, 0.02, 0.06, 0.09, 0.10,
    0.09, 0.06, 0.02, -0.02, -0.05, -0.06, -0.05, -0.04, -0.03,
  ];
  // Subtle serpentine horizontal weave matching Top & Bottom Views!
  const restTailYaw = [
    0.01, 0.02, 0.03, 0.035, 0.03, 0.015, -0.01, -0.03, -0.04,
    -0.035, -0.02, 0.005, 0.025, 0.035, 0.03, 0.015, -0.01, -0.02,
  ];

  const rxAt = (t: number) => THREE.MathUtils.lerp(0.28, 0.045, Math.pow(t, 0.82));
  const ryAt = (t: number) => THREE.MathUtils.lerp(0.23, 0.040, Math.pow(t, 0.82));

  let tailParent: THREE.Object3D = tailRoot;
  let prevTailLen = 0;

  for (let i = 0; i < tailSegCount; i++) {
    const t0 = i / tailSegCount;
    const t1 = (i + 1) / tailSegCount;
    const segLen = THREE.MathUtils.lerp(0.42, 0.24, t0);
    const rx0 = rxAt(t0);
    const ry0 = ryAt(t0);
    const rx1 = rxAt(t1);
    const ry1 = ryAt(t1);
    const plugForward = i === 0 ? 0.24 : 0.085;

    const joint = new THREE.Group();
    joint.name = `CaudalVertebraJoint_${i + 1}`;
    joint.position.set(0, 0, i === 0 ? 0 : -prevTailLen);
    joint.rotation.set(restTailPitch[i], restTailYaw[i], 0);
    tailParent.add(joint);

    // Watertight interlocking vertebra bone
    addMesh(
      joint,
      createVertebraCentrum(segLen, rx0, ry0, rx1, ry1, plugForward),
      i % 2 === 0 ? tailIvoryMat : tailAgedMat,
      'tail',
      `CaudalVertebra_${i + 1}`,
      20
    );

    // Tapered Dorsal Neural Spine Fin on every caudal vertebra (Side & 3/4 Views!)
    const spineH = THREE.MathUtils.lerp(0.32, 0.055, Math.pow(t0, 0.85));
    const spineW = THREE.MathUtils.lerp(0.12, 0.032, t0);
    const spineD = segLen * 0.56;
    const dorsalFin = addMesh(
      joint,
      new THREE.BoxGeometry(spineW, spineH, spineD),
      tailIvoryMat,
      'tail',
      `CaudalDorsalSpine_${i + 1}`,
      22
    );
    dorsalFin.position.set(0, ry0 * 0.88 + spineH * 0.42, -segLen * 0.48);
    dorsalFin.rotation.x = -0.28;

    // Paired Lateral Transverse Bone Wings (clearly visible in Top & Bottom Views on first 13 tail segments!)
    if (i < 13) {
      const wingSpan = THREE.MathUtils.lerp(0.56, 0.14, i / 13);
      const wingThick = THREE.MathUtils.lerp(0.09, 0.04, i / 13);
      const transverseBar = addMesh(
        joint,
        new THREE.BoxGeometry(wingSpan, wingThick, segLen * 0.38),
        tailStoneMat,
        'tail',
        `CaudalTransverseProcess_${i + 1}`,
        22
      );
      transverseBar.position.set(0, -ry0 * 0.05, -segLen * 0.42);
    }

    // Small Ventral Chevron Haemal Arch on first 10 tail segments (Side View detail!)
    if (i < 10) {
      const chevH = THREE.MathUtils.lerp(0.16, 0.05, i / 10);
      const chevron = addMesh(
        joint,
        new THREE.BoxGeometry(0.08, chevH, segLen * 0.34),
        tailStoneMat,
        'tail',
        `CaudalChevron_${i + 1}`,
        24
      );
      chevron.position.set(0, -ry0 * 0.85 - chevH * 0.35, -segLen * 0.52);
      chevron.rotation.x = 0.25;
    }

    tailJoints.push({
      pivot: joint,
      segIndex: i,
      restRotX: restTailPitch[i],
      restRotY: restTailYaw[i],
    });

    tailParent = joint;
    prevTailLen = segLen;
  }

  // Pointed terminal bony tail tip cap
  const tipBoneGeo = new THREE.ConeGeometry(0.045, 0.28, 5);
  tipBoneGeo.rotateX(-Math.PI / 2);
  const tipBone = addMesh(
    tailParent,
    tipBoneGeo,
    tailIvoryMat,
    'tail',
    'CaudalTailTipBone',
    22
  );
  tipBone.position.set(0, 0, -prevTailLen - 0.10);

  // =========================================================================
  // MODULE 4: ENCRUSTED REEF CORALS (PINK, TEAL, ORANGE & VIOLET COLONIES)
  // =========================================================================
  const coralGroup = new THREE.Group();
  coralGroup.name = 'EncrustedReefCoralsModule';
  exportRoot.add(coralGroup);
  registerExplodable('coral', coralGroup, [0, 1.35, 0.1]);

  const coralPinkMat = createPartMat('coral', {
    color: LEVIATHAN_PALETTE.coralPink,
    roughness: 0.72,
    metalness: 0.04,
  });
  const coralTealMat = createPartMat('coral', {
    color: LEVIATHAN_PALETTE.coralTeal,
    roughness: 0.68,
    metalness: 0.05,
  });
  const coralOrangeMat = createPartMat('coral', {
    color: LEVIATHAN_PALETTE.coralOrange,
    roughness: 0.70,
    metalness: 0.04,
  });
  const coralVioletMat = createPartMat('coral', {
    color: LEVIATHAN_PALETTE.coralViolet,
    roughness: 0.72,
    metalness: 0.05,
  });

  const coralClusters: Array<{
    group: THREE.Group;
    restRotX: number;
    restRotZ: number;
    phase: number;
  }> = [];

  /** Builds a multi-branched low-poly staghorn reef coral colony anchored cleanly onto bone */
  const addCoralCluster = (
    name: string,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: number,
    phase: number,
    branchSpecs: Array<{
      dx: number;
      dy: number;
      dz: number;
      forkDx?: number;
      forkDy?: number;
      forkDz?: number;
      r: number;
    }>
  ) => {
    const cluster = new THREE.Group();
    cluster.name = name;
    cluster.position.set(...pos);
    cluster.rotation.set(...rot);
    cluster.scale.setScalar(scale);
    coralGroup.add(cluster);

    // Solid calcified coral holdfast base seated directly onto bone
    const baseMound = addMesh(
      cluster,
      new THREE.DodecahedronGeometry(0.18, 0),
      mat,
      'coral',
      `${name}_Base`,
      22
    );
    baseMound.scale.set(1.2, 0.62, 1.2);
    baseMound.position.set(0, 0.02, 0);

    for (let b = 0; b < branchSpecs.length; b++) {
      const bs = branchSpecs[b];
      const mid = new THREE.Vector3(bs.dx * 0.52, bs.dy * 0.56, bs.dz * 0.52);
      const tip = new THREE.Vector3(bs.dx, bs.dy, bs.dz);
      const mainStations: SweepStation[] = [
        { pos: new THREE.Vector3(0, 0.02, 0), rx: bs.r * 1.15, ry: bs.r * 1.15 },
        { pos: mid, rx: bs.r * 0.88, ry: bs.r * 0.88 },
        { pos: tip, rx: bs.r * 0.54, ry: bs.r * 0.54 },
      ];
      addMesh(
        cluster,
        createFacetedSweep(mainStations, 5, new THREE.Vector3(0, 0, 1)),
        mat,
        'coral',
        `${name}_Branch_${b + 1}`,
        22
      );

      if (bs.forkDx !== undefined && bs.forkDy !== undefined && bs.forkDz !== undefined) {
        const forkStations: SweepStation[] = [
          { pos: mid.clone(), rx: bs.r * 0.78, ry: bs.r * 0.78 },
          {
            pos: new THREE.Vector3(mid.x + bs.forkDx, mid.y + bs.forkDy, mid.z + bs.forkDz),
            rx: bs.r * 0.45,
            ry: bs.r * 0.45,
          },
        ];
        addMesh(
          cluster,
          createFacetedSweep(forkStations, 5, new THREE.Vector3(0, 0, 1)),
          mat,
          'coral',
          `${name}_Fork_${b + 1}`,
          22
        );
      }
    }

    coralClusters.push({
      group: cluster,
      restRotX: rot[0],
      restRotZ: rot[2],
      phase,
    });
  };

  const fanBranches = [
    { dx: 0.0, dy: 0.68, dz: 0.02, forkDx: 0.22, forkDy: 0.28, forkDz: 0.05, r: 0.075 },
    { dx: -0.28, dy: 0.54, dz: 0.10, forkDx: -0.18, forkDy: 0.22, forkDz: -0.06, r: 0.068 },
    { dx: 0.30, dy: 0.50, dz: -0.08, forkDx: 0.16, forkDy: 0.20, forkDz: 0.10, r: 0.066 },
    { dx: 0.08, dy: 0.44, dz: 0.26, r: 0.060 },
    { dx: -0.14, dy: 0.40, dz: -0.24, r: 0.058 },
  ];

  const compactBranches = [
    { dx: 0.02, dy: 0.54, dz: 0.0, forkDx: -0.16, forkDy: 0.22, forkDz: 0.08, r: 0.072 },
    { dx: 0.24, dy: 0.42, dz: 0.12, forkDx: 0.14, forkDy: 0.18, forkDz: -0.08, r: 0.064 },
    { dx: -0.22, dy: 0.38, dz: -0.10, r: 0.060 },
    { dx: 0.06, dy: 0.34, dz: -0.22, r: 0.056 },
  ];

  // 1. Violet Crown Coral between the twin skull horns (Front, Top, 3/4 & Inset A!)
  addCoralCluster('SkullBrowVioletCoral', coralVioletMat, [0.02, 0.82, 3.06], [0.08, 0.2, 0], 0.92, 0.3, compactBranches);
  // 2. Rose Pink Skull Cheek / Horn-Base Coral (Side, Front, Top, 3/4 & Inset A!)
  addCoralCluster('SkullCheekPinkCoral', coralPinkMat, [-0.66, 0.52, 2.66], [0.1, 0.4, 0.52], 0.96, 1.1, fanBranches);
  // 3. Turquoise Front-Left Rib Coral (Front, Top, Back & 3/4 Views!)
  addCoralCluster('FrontLeftTealCoral', coralTealMat, [0.92, 0.42, 1.44], [0.05, 0.3, -0.42], 1.12, 1.9, fanBranches);
  // 4. Tangerine Front-Right Shoulder Coral (Front, Back, Top & Inset B!)
  addCoralCluster('FrontRightOrangeCoral', coralOrangeMat, [-0.94, 0.38, 1.76], [0.08, -0.4, 0.46], 0.94, 2.5, compactBranches);
  // 5. Tangerine Mid-Right Ribcage Bold Coral (Side, Back, Top, 3/4 & Inset B!)
  addCoralCluster('MidRightOrangeCoral', coralOrangeMat, [-1.06, 0.34, -0.14], [-0.08, 0.2, 0.54], 1.24, 3.1, fanBranches);
  // 6. Rose Pink Iconic Tall Rear-Dorsal Coral Fan (Side, Front, Back, Top & 3/4 Views!)
  addCoralCluster('DorsalCrestPinkCoral', coralPinkMat, [0.34, 0.62, -1.04], [-0.14, 0.5, -0.22], 1.32, 3.8, fanBranches);
  // 7. Rose Pink Mid-Left Rib Flank Coral (Top & Bottom Views!)
  addCoralCluster('MidLeftPinkCoral', coralPinkMat, [1.28, -0.04, -0.58], [0.0, -0.2, -0.78], 0.86, 4.4, compactBranches);
  // 8. Turquoise Rear-Right Thoracic Spine Coral (Top, Back & 3/4 Views!)
  addCoralCluster('RearRightTealCoral', coralTealMat, [-0.74, 0.42, -1.24], [-0.1, -0.3, 0.44], 0.96, 5.0, compactBranches);
  // 9. Violet Rear-Left Lumbar Coral (Top & Bottom Views!)
  addCoralCluster('LumbarLeftVioletCoral', coralVioletMat, [0.76, 0.16, -1.86], [-0.12, 0.6, -0.62], 0.92, 5.6, compactBranches);
  // 10. Turquoise Tail-Base Right Coral (Top & Bottom Views!)
  addCoralCluster('TailBaseRightTealCoral', coralTealMat, [-0.48, 0.24, -2.26], [-0.16, -0.2, 0.58], 0.84, 6.1, compactBranches);
  // 11. Rose Pink Mid-Right Upper Accent (Side & Inset B!)
  addCoralCluster('MidRightPinkAccent', coralPinkMat, [-0.78, 0.52, 0.58], [0.06, 0.1, 0.36], 0.88, 0.8, compactBranches);

  // =========================================================================
  // MODULE 5: BLOCKY SEA MOSS CUSHIONS & 7 ARTICULATED HANGING KELP STRANDS
  // =========================================================================
  const foliageGroup = new THREE.Group();
  foliageGroup.name = 'SeaMossAndHangingKelpModule';
  exportRoot.add(foliageGroup);
  registerExplodable('foliage', foliageGroup, [0, -1.15, 0.1]);

  const mossBlockMat = createPartMat('foliage', {
    map: mossTex,
    roughness: 0.90,
    metalness: 0.02,
  });
  const mossTopMat = createPartMat('foliage', {
    color: LEVIATHAN_PALETTE.mossHighlight,
    roughness: 0.86,
    metalness: 0.02,
  });
  const kelpMat = createPartMat('foliage', {
    color: LEVIATHAN_PALETTE.mossGreen,
    roughness: 0.84,
    metalness: 0.02,
  });
  const kelpDarkMat = createPartMat('foliage', {
    color: LEVIATHAN_PALETTE.kelpDark,
    roughness: 0.88,
    metalness: 0.02,
  });

  // 5A. Prominent Chunky Terraced Sea Moss Cushion draped over Upper-Mid Left Ribcage (Side, Top, 3/4 & Inset B!)
  const mainMossPad = new THREE.Group();
  mainMossPad.name = 'MainRibcageMossCushion';
  mainMossPad.position.set(0.84, 0.36, 0.24);
  mainMossPad.rotation.set(0.04, 0.06, -0.34);
  foliageGroup.add(mainMossPad);

  const mossPadBase = addMesh(
    mainMossPad,
    new THREE.BoxGeometry(0.96, 0.36, 1.32),
    mossBlockMat,
    'foliage',
    'MossCushionBaseTier',
    22
  );
  mossPadBase.position.set(0, 0, 0);

  const mossPadTop = addMesh(
    mainMossPad,
    new THREE.BoxGeometry(0.76, 0.22, 1.04),
    mossTopMat,
    'foliage',
    'MossCushionCrownTier',
    22
  );
  mossPadTop.position.set(-0.04, 0.24, -0.04);

  const mossPadLip = addMesh(
    mainMossPad,
    new THREE.BoxGeometry(0.32, 0.38, 0.84),
    mossBlockMat,
    'foliage',
    'MossCushionOverhang',
    24
  );
  mossPadLip.position.set(0.42, -0.14, 0.08);

  // Secondary Sea Moss Cushion perched on Opposite Right Mid-Ribcage (Top & Bottom Views!)
  const rightMossPad = new THREE.Group();
  rightMossPad.name = 'RightFlankMossCushion';
  rightMossPad.position.set(-1.14, 0.04, 0.36);
  rightMossPad.rotation.set(-0.04, -0.08, 0.42);
  foliageGroup.add(rightMossPad);

  addMesh(
    rightMossPad,
    new THREE.BoxGeometry(0.74, 0.30, 1.06),
    mossBlockMat,
    'foliage',
    'RightMossBaseTier',
    22
  );
  const rightMossTop = addMesh(
    rightMossPad,
    new THREE.BoxGeometry(0.54, 0.18, 0.78),
    mossTopMat,
    'foliage',
    'RightMossCrownTier',
    22
  );
  rightMossTop.position.set(0.02, 0.20, 0.02);

  // Small Moss Tufts nestled at Right Horn Base & Anterior Spine Crevice
  const hornMoss = addMesh(
    foliageGroup,
    new THREE.BoxGeometry(0.34, 0.22, 0.36),
    mossBlockMat,
    'foliage',
    'HornBaseMossTuft',
    24
  );
  hornMoss.position.set(0.38, 0.66, 2.66);

  const spineMoss = addMesh(
    foliageGroup,
    new THREE.BoxGeometry(0.42, 0.20, 0.48),
    mossBlockMat,
    'foliage',
    'AnteriorSpineMossTuft',
    24
  );
  spineMoss.position.set(-0.28, 0.56, 1.18);

  // 5B. 7 Articulated Hanging Seaweed / Kelp Strands draping below skull, ribcage & tail!
  const kelpJoints: LeviathanKelpJoint[] = [];

  const kelpSpecs: Array<{
    name: string;
    anchor: [number, number, number];
    segCount: number;
    segLen: number;
    baseWidth: number;
    leanZ: number;
  }> = [
    // Anterior neck/rib draped kelp garlands (Side, Front, 3/4 & Inset A!)
    { name: 'NeckKelpLeft', anchor: [0.76, -0.58, 1.72], segCount: 5, segLen: 0.24, baseWidth: 0.18, leanZ: 0.06 },
    { name: 'NeckKelpRight', anchor: [-0.82, -0.54, 1.62], segCount: 5, segLen: 0.25, baseWidth: 0.19, leanZ: -0.05 },
    // Twin long ragged kelp vines dangling under the main mid-ribcage moss pad (Side, Front, Back, 3/4 & Inset B!)
    { name: 'MidRibKelpPrimary', anchor: [1.06, -0.84, 0.32], segCount: 6, segLen: 0.24, baseWidth: 0.21, leanZ: 0.04 },
    { name: 'MidRibKelpSecondary', anchor: [0.84, -0.92, -0.08], segCount: 5, segLen: 0.23, baseWidth: 0.17, leanZ: -0.04 },
    // Opposite right mid-rib hanging kelp vine (Front & Back Views!)
    { name: 'RightRibKelp', anchor: [-1.14, -0.78, 0.24], segCount: 5, segLen: 0.24, baseWidth: 0.18, leanZ: -0.06 },
    // Rear thoracic & tail-base hanging kelp curtains (Side & 3/4 Views!)
    { name: 'RearRibKelp', anchor: [0.66, -0.62, -1.24], segCount: 5, segLen: 0.22, baseWidth: 0.17, leanZ: 0.05 },
    { name: 'TailRootKelp', anchor: [-0.28, -0.14, -2.26], segCount: 5, segLen: 0.23, baseWidth: 0.16, leanZ: -0.04 },
  ];

  for (let s = 0; s < kelpSpecs.length; s++) {
    const ks = kelpSpecs[s];
    const strandRoot = new THREE.Group();
    strandRoot.name = ks.name;
    strandRoot.position.set(...ks.anchor);
    foliageGroup.add(strandRoot);

    let parent: THREE.Object3D = strandRoot;
    for (let j = 0; j < ks.segCount; j++) {
      const t = j / ks.segCount;
      const w = THREE.MathUtils.lerp(ks.baseWidth, 0.055, t);
      const d = THREE.MathUtils.lerp(0.08, 0.035, t);
      const restRotZ = ks.leanZ * (j % 2 === 0 ? 1 : -0.7);
      const restRotX = (j % 2 === 0 ? 0.06 : -0.05);

      const pivot = new THREE.Group();
      pivot.name = `${ks.name}_Joint_${j + 1}`;
      pivot.position.set(0, j === 0 ? 0 : -(ks.segLen - 0.03), 0);
      pivot.rotation.set(restRotX, 0, restRotZ);
      parent.add(pivot);

      const leaf = addMesh(
        pivot,
        new THREE.BoxGeometry(w, ks.segLen, d),
        j % 2 === 0 ? kelpMat : kelpDarkMat,
        'foliage',
        `${ks.name}_Leaf_${j + 1}`,
        24
      );
      leaf.position.set(0, -ks.segLen * 0.48, 0);

      // Ragged side kelp frond spur on alternating segments for rich silhouette!
      if (j > 0 && j < ks.segCount - 1) {
        const spurSide = j % 2 === 0 ? 1 : -1;
        const spur = addMesh(
          pivot,
          new THREE.BoxGeometry(w * 0.72, ks.segLen * 0.65, d * 0.85),
          kelpDarkMat,
          'foliage',
          `${ks.name}_Frond_${j + 1}`,
          26
        );
        spur.position.set(spurSide * w * 0.46, -ks.segLen * 0.54, 0);
        spur.rotation.z = spurSide * 0.28;
      }

      kelpJoints.push({
        pivot,
        strandIndex: s,
        segIndex: j,
        restRotX,
        restRotZ,
      });

      parent = pivot;
    }
  }

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    exportRoot,
    skullExportRoot,
    ribcageExportRoot,
    guideGroup,
    pivots: {
      jawPivot,
      restJawPitch,
      tailJoints,
      kelpJoints,
      coralClusters,
    },
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount: Math.round(triangleCount),
      lengthLabel: '~96 Studs',
      scaleLabel: 'Scale 1 Stud',
    },
    dispose,
  };
}
