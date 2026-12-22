import * as THREE from 'three';
import {
  CORALS_PALETTE,
  type CoralPackMeshStats,
  type CoralPackPartId,
} from './types';

export interface CoralExplodable {
  partId: CoralPackPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface AnimatedCoralItem {
  group: THREE.Group;
  partId: CoralPackPartId;
  swayStrength: number;
  pulseStrength: number;
  phase: number;
  gridX: number;
  gridZ: number;
}

export interface CoralPackRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  core6ExportRoot: THREE.Group;
  bonus6ExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  animatedCorals: AnimatedCoralItem[];
  explodables: CoralExplodable[];
  partMaterials: Record<CoralPackPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: CoralPackMeshStats;
  dispose: () => void;
}

/**
 * Watertight 4-sided tapered Roblox blocky prism connecting point `from` to `to`.
 * Includes an optional forward/backward overlap at `from` so angled coral forks never gap.
 */
function createTaperedBlockPrism(
  from: THREE.Vector3,
  to: THREE.Vector3,
  r0: number,
  r1: number,
  embedBase = 0.04
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.001, dir.length());
  dir.divideScalar(len);

  const start = from.clone().addScaledVector(dir, -embedBase);
  const end = to.clone();

  let refUp = new THREE.Vector3(0, 1, 0);
  if (Math.abs(dir.dot(refUp)) > 0.94) {
    refUp = new THREE.Vector3(0, 0, 1);
  }
  const right = new THREE.Vector3().crossVectors(refUp, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  if (new THREE.Vector3().crossVectors(right, up).dot(dir) < 0) {
    right.negate();
  }

  const makeRing = (center: THREE.Vector3, r: number): THREE.Vector3[] => [
    center.clone().addScaledVector(right, r).addScaledVector(up, r),
    center.clone().addScaledVector(right, -r).addScaledVector(up, r),
    center.clone().addScaledVector(right, -r).addScaledVector(up, -r),
    center.clone().addScaledVector(right, r).addScaledVector(up, -r),
  ];

  const rA = makeRing(start, r0);
  const rB = makeRing(end, r1);
  const pos: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  // Ring goes CCW around +dir: (+r,+r)->(-r,+r)->(-r,-r)->(+r,-r)
  // So (rA[jNext] - rA[j]) x (rB[j] - rA[j]) points strictly OUTWARD!
  for (let j = 0; j < 4; j++) {
    const jNext = (j + 1) % 4;
    pushTri(rA[j], rA[jNext], rB[jNext]);
    pushTri(rA[j], rB[jNext], rB[j]);
  }

  // Start cap (outward -dir)
  pushTri(rA[0], rA[2], rA[1]);
  pushTri(rA[0], rA[3], rA[2]);

  // End cap (outward +dir)
  pushTri(rB[0], rB[1], rB[2]);
  pushTri(rB[0], rB[2], rB[3]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight multi-material voxel cluster geometry builder with automatic neighbor face culling.
 * Emits ZERO internal coplanar faces, ZERO z-fighting, and razor-sharp exterior EdgesGeometry!
 */
function createCulledVoxelGeometry(
  voxels: Map<string, number>,
  voxelSize: number,
  matCount: number,
  offsetY = 0
): THREE.BufferGeometry {
  const buckets: number[][] = Array.from({ length: matCount }, () => []);
  const s = voxelSize;

  const faceDefs: Array<{
    dx: number;
    dy: number;
    dz: number;
    corners: Array<[number, number, number]>;
  }> = [
    // +X
    { dx: 1, dy: 0, dz: 0, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    // -X
    { dx: -1, dy: 0, dz: 0, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    // +Y
    { dx: 0, dy: 1, dz: 0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    // -Y
    { dx: 0, dy: -1, dz: 0, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    // +Z
    { dx: 0, dy: 0, dz: 1, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    // -Z
    { dx: 0, dy: 0, dz: -1, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];

  for (const [key, matIdx] of voxels.entries()) {
    const [gx, gy, gz] = key.split(',').map(Number);
    const bx = (gx - 0.5) * s;
    const by = gy * s + offsetY;
    const bz = (gz - 0.5) * s;
    const arr = buckets[matIdx];

    for (const f of faceDefs) {
      const nKey = `${gx + f.dx},${gy + f.dy},${gz + f.dz}`;
      if (voxels.has(nKey)) continue;

      const c = f.corners;
      const p0x = bx + c[0][0] * s;
      const p0y = by + c[0][1] * s;
      const p0z = bz + c[0][2] * s;
      const p1x = bx + c[1][0] * s;
      const p1y = by + c[1][1] * s;
      const p1z = bz + c[1][2] * s;
      const p2x = bx + c[2][0] * s;
      const p2y = by + c[2][1] * s;
      const p2z = bz + c[2][2] * s;
      const p3x = bx + c[3][0] * s;
      const p3y = by + c[3][1] * s;
      const p3z = bz + c[3][2] * s;

      arr.push(
        p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z,
        p0x, p0y, p0z, p2x, p2y, p2z, p3x, p3y, p3z
      );
    }
  }

  let totalFloats = 0;
  for (const b of buckets) totalFloats += b.length;
  const merged = new Float32Array(totalFloats);
  const geo = new THREE.BufferGeometry();

  let offsetFloats = 0;
  for (let m = 0; m < buckets.length; m++) {
    const b = buckets[m];
    if (b.length === 0) continue;
    merged.set(b, offsetFloats);
    geo.addGroup(offsetFloats / 3, b.length / 3, m);
    offsetFloats += b.length;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildBlockyCoralsPackRig(): CoralPackRig {
  const root = new THREE.Group();
  root.name = 'BlockyCoralsStudioRoot';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'BlockyCoralsModelPack_12x';
  root.add(exportRoot);

  const core6ExportRoot = new THREE.Group();
  core6ExportRoot.name = 'Core01_To_06_MasterSheet';
  exportRoot.add(core6ExportRoot);

  const bonus6ExportRoot = new THREE.Group();
  bonus6ExportRoot.name = 'Var07_To_12_BonusVariations';
  exportRoot.add(bonus6ExportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'CoralsExplodeGuides';
  root.add(guideGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: CoralExplodable[] = [];
  const animatedCorals: AnimatedCoralItem[] = [];
  const partMaterials: Record<CoralPackPartId, THREE.Material[]> = {
    staghorn: [],
    tube: [],
    table: [],
    brain: [],
    seafan: [],
    skeleton: [],
  };

  let partCount = 0;
  let triangleCount = 0;

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: 0x312c3c,
    transparent: true,
    opacity: 0.48,
  });
  disposables.push(edgeLineMat);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.16,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(guideLineMat);

  const createPartMat = (
    partId: CoralPackPartId,
    color: string,
    roughness = 0.72,
    metalness = 0.04
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      flatShading: true,
    });
    partMaterials[partId].push(mat);
    disposables.push(mat);
    return mat;
  };

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    partId: CoralPackPartId,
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

  const createCoralSlot = (
    parentPack: THREE.Group,
    name: string,
    partId: CoralPackPartId,
    gx: number,
    gz: number,
    swayStrength: number,
    pulseStrength: number,
    phase: number
  ): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(gx, 0.02, gz);
    parentPack.add(group);

    // Radial explosion vector outward from pack center (0, 0, 0)
    const dir = new THREE.Vector3(gx, 0, gz);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    const explodeDelta = new THREE.Vector3(gx * 0.42 + dir.x * 0.45, 0.25, gz * 0.48 + dir.z * 0.45);

    const guideGeo = trackGeo(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
    );
    const guideLine = new THREE.Line(guideGeo, guideLineMat);
    guideLine.visible = false;
    guideLine.frustumCulled = false;
    guideGroup.add(guideLine);

    explodables.push({
      partId,
      object: group,
      restPos: group.position.clone(),
      explodeDelta,
      guideLine,
    });

    animatedCorals.push({
      group,
      partId,
      swayStrength,
      pulseStrength,
      phase,
      gridX: gx,
      gridZ: gz,
    });

    return group;
  };

  /** Reusable True 4-Walled Hollow Square Coral Chimney Tube */
  const addHollowSquareTube = (
    parent: THREE.Object3D,
    partId: CoralPackPartId,
    name: string,
    pos: [number, number, number],
    rot: [number, number, number],
    outerW: number,
    wallT: number,
    height: number,
    outerMat: THREE.Material,
    rimMat: THREE.Material,
    cavityMat: THREE.Material
  ) => {
    const tube = new THREE.Group();
    tube.name = name;
    tube.position.set(...pos);
    tube.rotation.set(...rot);
    parent.add(tube);

    const innerW = Math.max(0.06, outerW - wallT * 2);
    const halfSpan = (outerW - wallT) * 0.5;
    const bodyH = height - 0.055;

    // 4 solid square walls forming a TRUE hollow open shaft!
    const wFront = addMesh(tube, new THREE.BoxGeometry(outerW, bodyH, wallT), outerMat, partId, `${name}_WallF`, 22);
    wFront.position.set(0, bodyH * 0.5, halfSpan);

    const wBack = addMesh(tube, new THREE.BoxGeometry(outerW, bodyH, wallT), outerMat, partId, `${name}_WallB`, 22);
    wBack.position.set(0, bodyH * 0.5, -halfSpan);

    const wLeft = addMesh(tube, new THREE.BoxGeometry(wallT, bodyH, innerW), outerMat, partId, `${name}_WallL`, 22);
    wLeft.position.set(halfSpan, bodyH * 0.5, 0);

    const wRight = addMesh(tube, new THREE.BoxGeometry(wallT, bodyH, innerW), outerMat, partId, `${name}_WallR`, 22);
    wRight.position.set(-halfSpan, bodyH * 0.5, 0);

    // Lighter highlighted top rim lip (4 non-overlapping rim strips around the square mouth!)
    const rimH = 0.055;
    const rimY = bodyH + rimH * 0.5;
    const rF = addMesh(tube, new THREE.BoxGeometry(outerW + 0.015, rimH, wallT + 0.01), rimMat, partId, `${name}_RimF`, 24);
    rF.position.set(0, rimY, halfSpan);
    const rB = addMesh(tube, new THREE.BoxGeometry(outerW + 0.015, rimH, wallT + 0.01), rimMat, partId, `${name}_RimB`, 24);
    rB.position.set(0, rimY, -halfSpan);
    const rL = addMesh(tube, new THREE.BoxGeometry(wallT + 0.01, rimH, innerW), rimMat, partId, `${name}_RimL`, 24);
    rL.position.set(halfSpan, rimY, 0);
    const rR = addMesh(tube, new THREE.BoxGeometry(wallT + 0.01, rimH, innerW), rimMat, partId, `${name}_RimR`, 24);
    rR.position.set(-halfSpan, rimY, 0);

    // Recessed dark interior bore floor deep inside the chimney
    const boreFloor = addMesh(
      tube,
      new THREE.BoxGeometry(innerW - 0.004, height * 0.42, innerW - 0.004),
      cavityMat,
      partId,
      `${name}_BoreShadow`,
      0
    );
    boreFloor.position.set(0, height * 0.21, 0);
  };

  /** Reusable Staghorn Branching Tree Builder */
  const buildStaghornTree = (
    parent: THREE.Object3D,
    partId: CoralPackPartId,
    prefix: string,
    trunkMat: THREE.Material,
    mainMat: THREE.Material,
    tipMat: THREE.Material,
    anglesDeg: number[],
    asymmetry = 0
  ) => {
    // Grounded stepped coral holdfast pedestal (sits flush on y = 0!)
    const base1 = addMesh(parent, new THREE.BoxGeometry(0.62, 0.14, 0.62), trunkMat, partId, `${prefix}_Base`, 20);
    base1.position.set(0, 0.07, 0);
    const base2 = addMesh(parent, new THREE.BoxGeometry(0.42, 0.16, 0.42), mainMat, partId, `${prefix}_Collar`, 20);
    base2.position.set(0, 0.22, 0);

    // Central trunk rising upward
    const trunkTop = new THREE.Vector3(asymmetry * 0.08, 0.72, 0);
    addMesh(
      parent,
      createTaperedBlockPrism(new THREE.Vector3(0, 0.24, 0), trunkTop, 0.15, 0.11, 0.05),
      mainMat,
      partId,
      `${prefix}_Trunk`,
      20
    );

    // Upper central crown fork
    const crownA = trunkTop.clone().add(new THREE.Vector3(0.18 + asymmetry * 0.15, 0.68, 0.14));
    const crownB = trunkTop.clone().add(new THREE.Vector3(-0.18 + asymmetry * 0.10, 0.74, -0.14));
    addMesh(parent, createTaperedBlockPrism(trunkTop, crownA, 0.095, 0.062), mainMat, partId, `${prefix}_CrownA`, 20);
    addMesh(parent, createTaperedBlockPrism(trunkTop, crownB, 0.095, 0.062), mainMat, partId, `${prefix}_CrownB`, 20);
    addMesh(
      parent,
      createTaperedBlockPrism(crownA, crownA.clone().add(new THREE.Vector3(0.10, 0.44, 0.06)), 0.060, 0.044),
      tipMat,
      partId,
      `${prefix}_CrownTipA`,
      22
    );
    addMesh(
      parent,
      createTaperedBlockPrism(crownB, crownB.clone().add(new THREE.Vector3(-0.08, 0.46, -0.06)), 0.060, 0.044),
      tipMat,
      partId,
      `${prefix}_CrownTipB`,
      22
    );

    // Radial stepped blocky arms (matching Top View 8-way star & Side View antlers!)
    for (let i = 0; i < anglesDeg.length; i++) {
      const rad = THREE.MathUtils.degToRad(anglesDeg[i]);
      const dirX = Math.cos(rad);
      const dirZ = Math.sin(rad);
      const isMajor = i % 2 === 0;
      const startY = isMajor ? 0.36 : 0.56;
      const reach1 = isMajor ? 0.54 : 0.42;
      const rise1 = isMajor ? 0.46 : 0.42;

      const p0 = new THREE.Vector3(dirX * 0.08, startY, dirZ * 0.08);
      const p1 = new THREE.Vector3(
        dirX * reach1 + asymmetry * 0.18,
        startY + rise1,
        dirZ * reach1
      );
      addMesh(
        parent,
        createTaperedBlockPrism(p0, p1, isMajor ? 0.105 : 0.085, 0.072, 0.05),
        mainMat,
        partId,
        `${prefix}_Arm_${i + 1}`,
        20
      );

      // Outer upward fork
      const p2 = p1.clone().add(new THREE.Vector3(dirX * 0.28 + asymmetry * 0.12, 0.56, dirZ * 0.28));
      addMesh(
        parent,
        createTaperedBlockPrism(p1, p2, 0.072, 0.048, 0.04),
        mainMat,
        partId,
        `${prefix}_ArmUpper_${i + 1}`,
        20
      );

      // Crisp pale growth tip
      const pTip = p2.clone().add(new THREE.Vector3(dirX * 0.08, 0.28, dirZ * 0.08));
      addMesh(
        parent,
        createTaperedBlockPrism(p2, pTip, 0.048, 0.038, 0.03),
        tipMat,
        partId,
        `${prefix}_ArmTip_${i + 1}`,
        22
      );

      // Secondary side tine branching inward/upward (authentic staghorn antlers!)
      const sideAngle = rad + (i % 2 === 0 ? 0.48 : -0.48);
      const pTine = p1.clone().add(
        new THREE.Vector3(Math.cos(sideAngle) * 0.26, 0.46, Math.sin(sideAngle) * 0.26)
      );
      addMesh(
        parent,
        createTaperedBlockPrism(p1, pTine, 0.062, 0.040, 0.04),
        tipMat,
        partId,
        `${prefix}_Tine_${i + 1}`,
        22
      );

      if (isMajor) {
        // Low horizontal spur matching Side & 3/4 Views
        const pSpur = p1.clone().add(new THREE.Vector3(dirX * 0.36, 0.08, dirZ * 0.36));
        addMesh(
          parent,
          createTaperedBlockPrism(p1, pSpur, 0.062, 0.042, 0.04),
          mainMat,
          partId,
          `${prefix}_Spur_${i + 1}`,
          22
        );
      }
    }
  };

  /** Reusable Voxel Table Coral Shelf Disk Stamp */
  const stampVoxelDisk = (
    map: Map<string, number>,
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    matIdx: number,
    rimMatIdx?: number
  ) => {
    const rCeil = Math.ceil(radius);
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      for (let dz = -rCeil; dz <= rCeil; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist <= radius + 0.15) {
          const isRim = rimMatIdx !== undefined && dist >= radius - 0.85;
          map.set(`${cx + dx},${cy},${cz + dz}`, isRim ? rimMatIdx : matIdx);
        }
      }
    }
  };

  /** Reusable 3D Voxel Labyrinth Brain Coral Dome Stamp */
  const stampBrainDome = (
    map: Map<string, number>,
    cx: number,
    cz: number,
    radX: number,
    radY: number,
    radZ: number,
    phase: number
  ) => {
    const rx = Math.ceil(radX) + 1;
    const ry = Math.ceil(radY) + 1;
    const rz = Math.ceil(radZ) + 1;

    for (let gy = 0; gy <= ry; gy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        for (let dz = -rz; dz <= rz; dz++) {
          const nx = dx / radX;
          const ny = gy / radY;
          const nz = dz / radZ;
          const d = Math.hypot(nx, ny, nz);

          if (d <= 0.86) {
            // Solid recessed groove core (mat 0 = valley base)
            map.set(`${cx + dx},${gy},${cz + dz}`, 0);
          } else if (d <= 1.04) {
            // Winding labyrinthine brain ridge pattern protruding 1 voxel proud (mat 1 = raised ridge!)
            const angle = Math.atan2(dz, dx);
            const waveA = Math.sin(dx * 0.95 + Math.cos(dz * 0.85 + phase) * 1.4 + gy * 0.65);
            const waveB = Math.cos(dz * 0.92 - Math.sin(dx * 0.78 + phase) * 1.3 + angle * 1.2);
            const isRidge = waveA + waveB * 0.55 > -0.05;
            if (isRidge) {
              map.set(`${cx + dx},${gy},${cz + dz}`, 1);
            } else if (d <= 0.94) {
              map.set(`${cx + dx},${gy},${cz + dz}`, 2);
            }
          }
        }
      }
    }
  };

  /** Reusable Voxel Planar Dendritic Sea Fan Lattice Stamp */
  const stampVoxelLine = (
    map: Map<string, number>,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    matIdx: number,
    tipMatIdx?: number
  ) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gx = Math.round(THREE.MathUtils.lerp(x0, x1, t));
      const gy = Math.round(THREE.MathUtils.lerp(y0, y1, t));
      const gz = Math.round(THREE.MathUtils.lerp(z0, z1, t));
      const isTip = tipMatIdx !== undefined && i === steps;
      map.set(`${gx},${gy},${gz}`, isTip ? tipMatIdx : matIdx);
    }
  };

  // =========================================================================
  // MATERIALS BY ISOLATABLE FAMILY (6 FAMILIES COVERING ALL 12 MODELS)
  // =========================================================================
  const stagPinkMat = createPartMat('staghorn', CORALS_PALETTE.coralPink, 0.70);
  const stagPinkDarkMat = createPartMat('staghorn', CORALS_PALETTE.coralPinkDark, 0.76);
  const stagPinkLightMat = createPartMat('staghorn', CORALS_PALETTE.coralPinkLight, 0.65);
  const stagOrangeMat = createPartMat('staghorn', CORALS_PALETTE.sunsetOrange, 0.70);
  const stagOrangeDarkMat = createPartMat('staghorn', CORALS_PALETTE.sunsetOrangeDark, 0.76);
  const stagYellowMat = createPartMat('staghorn', CORALS_PALETTE.warmYellow, 0.66);
  const stagMossMat = createPartMat('staghorn', CORALS_PALETTE.seaMossGreen, 0.86);

  const tubePurpleMat = createPartMat('tube', CORALS_PALETTE.deepPurple, 0.68);
  const tubePurpleLightMat = createPartMat('tube', CORALS_PALETTE.deepPurpleLight, 0.64);
  const tubeTealMat = createPartMat('tube', CORALS_PALETTE.turquoiseTeal, 0.66);
  const tubeTealLightMat = createPartMat('tube', CORALS_PALETTE.turquoiseTealLight, 0.62);
  const tubePinkMat = createPartMat('tube', CORALS_PALETTE.coralPink, 0.68);
  const tubePinkLightMat = createPartMat('tube', CORALS_PALETTE.coralPinkLight, 0.62);
  const tubeCavityMat = createPartMat('tube', CORALS_PALETTE.tubeCavity, 0.94);

  const tableOrangeMat = createPartMat('table', CORALS_PALETTE.sunsetOrange, 0.72);
  const tableOrangeDarkMat = createPartMat('table', CORALS_PALETTE.sunsetOrangeDark, 0.78);
  const tableYellowMat = createPartMat('table', CORALS_PALETTE.warmYellow, 0.66);
  const tableTealMat = createPartMat('table', CORALS_PALETTE.turquoiseTeal, 0.68);
  const tableTealDarkMat = createPartMat('table', CORALS_PALETTE.turquoiseTealDark, 0.76);
  const tablePurpleMat = createPartMat('table', CORALS_PALETTE.deepPurpleLight, 0.68);

  const brainPinkMat = createPartMat('brain', CORALS_PALETTE.coralPink, 0.74);
  const brainOrangeMat = createPartMat('brain', CORALS_PALETTE.sunsetOrange, 0.74);
  const brainYellowMat = createPartMat('brain', CORALS_PALETTE.warmYellow, 0.66);
  const brainPurpleMat = createPartMat('brain', CORALS_PALETTE.deepPurple, 0.74);
  const brainPurpleDarkMat = createPartMat('brain', CORALS_PALETTE.deepPurpleDark, 0.78);
  const brainTealMat = createPartMat('brain', CORALS_PALETTE.turquoiseTeal, 0.66);

  const fanTealMat = createPartMat('seafan', CORALS_PALETTE.turquoiseTeal, 0.68);
  const fanTealDarkMat = createPartMat('seafan', CORALS_PALETTE.turquoiseTealDark, 0.74);
  const fanPinkTipMat = createPartMat('seafan', CORALS_PALETTE.coralPink, 0.64);
  const fanOrangeMat = createPartMat('seafan', CORALS_PALETTE.sunsetOrange, 0.70);
  const fanYellowTipMat = createPartMat('seafan', CORALS_PALETTE.warmYellow, 0.64);
  const fanBoneBaseMat = createPartMat('seafan', CORALS_PALETTE.bleachedBoneDark, 0.82);

  const skelBoneMat = createPartMat('skeleton', CORALS_PALETTE.bleachedBone, 0.80);
  const skelBoneDarkMat = createPartMat('skeleton', CORALS_PALETTE.bleachedBoneDark, 0.84);
  const skelMossMat = createPartMat('skeleton', CORALS_PALETTE.seaMossGreen, 0.88);
  const skelMossDarkMat = createPartMat('skeleton', CORALS_PALETTE.seaMossDark, 0.90);
  const skelBubblePinkMat = createPartMat('skeleton', CORALS_PALETTE.coralPink, 0.52);
  const skelBubbleYellowMat = createPartMat('skeleton', CORALS_PALETTE.warmYellow, 0.52);
  const skelBubbleTealMat = createPartMat('skeleton', CORALS_PALETTE.turquoiseTeal, 0.56);

  // =========================================================================
  // ROW 1 (z = +3.1): CORE MASTER SHEET MODELS 01 — 04
  // =========================================================================

  // 01 | STAGHORN CORAL (Core Sheet #01 — Coral Pink 8-Way Radial Blocky Tree)
  const coral01 = createCoralSlot(core6ExportRoot, '01_StaghornCoral', 'staghorn', -4.65, 3.1, 0.055, 0, 0.2);
  buildStaghornTree(
    coral01,
    'staghorn',
    'Staghorn01',
    stagPinkDarkMat,
    stagPinkMat,
    stagPinkLightMat,
    [0, 45, 90, 135, 180, 225, 270, 315],
    0
  );

  // 02 | HOLLOW TUBE CORAL (Core Sheet #02 — 8 True Hollow Square Purple & Teal Pipes)
  const coral02 = createCoralSlot(core6ExportRoot, '02_HollowTubeCoral', 'tube', -1.55, 3.1, 0.025, 0.015, 0.9);
  const base02 = addMesh(coral02, new THREE.BoxGeometry(1.18, 0.14, 1.18), tubePurpleMat, 'tube', 'Tube02_Base', 22);
  base02.position.set(0, 0.07, 0);
  const coreTubeSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    w: number;
    h: number;
    isTeal: boolean;
  }> = [
    { pos: [-0.08, 0.04, -0.14], rot: [-0.04, 0.05, 0.04], w: 0.42, h: 1.98, isTeal: false },
    { pos: [-0.46, 0.04, 0.06], rot: [0.06, -0.08, 0.14], w: 0.36, h: 1.48, isTeal: false },
    { pos: [-0.36, 0.04, 0.42], rot: [0.14, 0.06, 0.10], w: 0.34, h: 1.12, isTeal: false },
    { pos: [0.06, 0.04, 0.34], rot: [0.10, -0.05, -0.04], w: 0.36, h: 1.32, isTeal: false },
    { pos: [0.42, 0.04, -0.04], rot: [-0.05, 0.10, -0.16], w: 0.38, h: 1.54, isTeal: true },
    { pos: [0.22, 0.04, 0.46], rot: [0.14, -0.10, -0.12], w: 0.32, h: 0.96, isTeal: true },
    { pos: [0.38, 0.04, -0.42], rot: [-0.14, 0.04, -0.12], w: 0.34, h: 1.18, isTeal: true },
    { pos: [-0.36, 0.04, -0.44], rot: [-0.12, -0.06, 0.12], w: 0.34, h: 1.28, isTeal: false },
  ];
  coreTubeSpecs.forEach((ts, idx) => {
    addHollowSquareTube(
      coral02,
      'tube',
      `Tube02_Pipe_${idx + 1}`,
      ts.pos,
      ts.rot,
      ts.w,
      0.068,
      ts.h,
      ts.isTeal ? tubeTealMat : tubePurpleMat,
      ts.isTeal ? tubeTealLightMat : tubePurpleLightMat,
      tubeCavityMat
    );
  });

  // 03 | LAYERED TABLE CORAL (Core Sheet #03 — Voxel Stepped Sunset Orange & Warm Yellow Shelves)
  const coral03 = createCoralSlot(core6ExportRoot, '03_LayeredTableCoral', 'table', 1.55, 3.1, 0.015, 0.018, 1.6);
  const table03Voxels = new Map<string, number>();
  // Pedestal base & narrow stepped trunk (mat 0 = orangeDark, mat 1 = orange, mat 2 = warmYellow)
  stampVoxelDisk(table03Voxels, 0, 0, 0, 2.2, 0);
  stampVoxelDisk(table03Voxels, 0, 1, 0, 1.4, 0);
  stampVoxelDisk(table03Voxels, 0, 2, 0, 1.2, 1);
  // Tier 1 lower overhanging shelf
  stampVoxelDisk(table03Voxels, 0, 3, 0, 3.6, 0, 1);
  stampVoxelDisk(table03Voxels, 0, 4, 0, 4.2, 1, 2);
  // Mid stem
  stampVoxelDisk(table03Voxels, 0, 5, 0, 2.0, 0);
  // Tier 2 grand widest overhanging shelf (exact match to Side, Top & 3/4 Views!)
  stampVoxelDisk(table03Voxels, 0, 6, 0, 5.2, 1, 0);
  stampVoxelDisk(table03Voxels, 0, 7, 0, 5.8, 2, 1);
  // Tier 3 upper shelf offset gently
  stampVoxelDisk(table03Voxels, 0, 8, 0, 3.2, 1);
  stampVoxelDisk(table03Voxels, 0, 9, 0, 3.8, 2, 1);
  // Crown plateau cap
  stampVoxelDisk(table03Voxels, 0, 10, 0, 1.9, 2);
  addMesh(
    coral03,
    createCulledVoxelGeometry(table03Voxels, 0.165, 3, 0),
    [tableOrangeDarkMat, tableOrangeMat, tableYellowMat],
    'table',
    'Table03_VoxelTerraces',
    20
  );

  // 04 | BRAIN CORAL MOUND (Core Sheet #04 — 3D Labyrinthine Yellow & Coral-Pink Voxel Dome)
  const coral04 = createCoralSlot(core6ExportRoot, '04_BrainCoralMound', 'brain', 4.65, 3.1, 0.01, 0.025, 2.3);
  const brain04Voxels = new Map<string, number>();
  stampBrainDome(brain04Voxels, 0, 0, 5.4, 4.6, 5.4, 0.4);
  addMesh(
    coral04,
    createCulledVoxelGeometry(brain04Voxels, 0.165, 3, 0),
    [brainPinkMat, brainYellowMat, brainOrangeMat],
    'brain',
    'Brain04_LabyrinthDome',
    20
  );

  // =========================================================================
  // ROW 2 (z = 0.0): CORE MASTER SHEET 05 — 06 + BONUS VARIATIONS 07 — 08
  // =========================================================================

  // 05 | SEA FAN CORAL (Core Sheet #05 — Planar Dendritic Turquoise Lattice with Pink Tips)
  const coral05 = createCoralSlot(core6ExportRoot, '05_SeaFanCoral', 'seafan', -4.65, 0.0, 0.085, 0, 3.0);
  const fan05Voxels = new Map<string, number>();
  // Blocky turquoise holdfast pedestal
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      fan05Voxels.set(`${gx},0,${gz}`, 0);
    }
  }
  fan05Voxels.set('0,1,0', 0);
  fan05Voxels.set('0,2,0', 0);
  // Main trunk + wide symmetrical dendritic fan branches (planar in X-Y with thickness 1-2 in Z!)
  stampVoxelLine(fan05Voxels, 0, 1, 0, 0, 15, 0, 1, 2);
  const fanBranches05: Array<[number, number, number, number]> = [
    // Primary sweeping arms left & right
    [0, 3, -6, 9], [0, 3, 6, 9],
    [0, 6, -7, 13], [0, 6, 7, 13],
    [0, 9, -5, 16], [0, 9, 5, 16],
    [0, 12, -3, 17], [0, 12, 3, 17],
    // Secondary forks off primary arms (gives authentic coral sea-fan lace!)
    [-3, 6, -8, 11], [3, 6, 8, 11],
    [-4, 8, -4, 14], [4, 8, 4, 14],
    [-6, 9, -9, 14], [6, 9, 9, 14],
    [-5, 11, -7, 16], [5, 11, 7, 16],
    [-3, 12, -2, 17], [3, 12, 2, 17],
    [-6, 12, -8, 16], [6, 12, 8, 16],
    [-2, 14, -4, 17], [2, 14, 4, 17],
    // Lower side twigs
    [-2, 5, -6, 6], [2, 5, 6, 6],
    [-5, 7, -8, 8], [5, 7, 8, 8],
  ];
  for (const [x0, y0, x1, y1] of fanBranches05) {
    stampVoxelLine(fan05Voxels, x0, y0, 0, x1, y1, 0, 1, 2);
  }
  // Subtle Z thickness on central spine only (matches thin Top View!)
  for (let y = 1; y <= 7; y++) {
    fan05Voxels.set(`0,${y},1`, 0);
    fan05Voxels.set(`0,${y},-1`, 0);
  }
  addMesh(
    coral05,
    createCulledVoxelGeometry(fan05Voxels, 0.115, 3, 0),
    [fanTealDarkMat, fanTealMat, fanPinkTipMat],
    'seafan',
    'SeaFan05_PlanarLattice',
    22
  );

  // 06 | WEATHERED IVORY SKELETON (Core Sheet #06 — Bleached Bone Staghorn + Sea Moss Patches)
  const coral06 = createCoralSlot(core6ExportRoot, '06_WeatheredIvorySkeleton', 'skeleton', -1.55, 0.0, 0.04, 0, 3.7);
  // Square stone-bone pedestal (exact match to 06 Side & 3/4 Views!)
  const skelBase = addMesh(coral06, new THREE.BoxGeometry(0.68, 0.16, 0.68), skelBoneDarkMat, 'skeleton', 'Skel06_Pedestal', 20);
  skelBase.position.set(0, 0.08, 0);
  const skelPlinth = addMesh(coral06, new THREE.BoxGeometry(0.46, 0.18, 0.46), skelBoneMat, 'skeleton', 'Skel06_Plinth', 20);
  skelPlinth.position.set(0, 0.25, 0);

  // Wide angular ivory branches (flat-ish V-spread matching 06 Side, Top & 3/4 Views!)
  const skelBranches: Array<[THREE.Vector3, THREE.Vector3, number, number]> = [
    [new THREE.Vector3(0, 0.28, 0), new THREE.Vector3(0, 0.96, 0), 0.13, 0.10],
    [new THREE.Vector3(0, 0.96, 0), new THREE.Vector3(-0.34, 1.56, 0.12), 0.095, 0.068],
    [new THREE.Vector3(0, 0.96, 0), new THREE.Vector3(0.38, 1.52, -0.10), 0.095, 0.068],
    [new THREE.Vector3(-0.34, 1.56, 0.12), new THREE.Vector3(-0.62, 2.02, 0.22), 0.066, 0.048],
    [new THREE.Vector3(-0.34, 1.56, 0.12), new THREE.Vector3(-0.14, 2.06, -0.06), 0.062, 0.044],
    [new THREE.Vector3(0.38, 1.52, -0.10), new THREE.Vector3(0.68, 1.98, -0.18), 0.066, 0.048],
    [new THREE.Vector3(0.38, 1.52, -0.10), new THREE.Vector3(0.24, 2.04, 0.16), 0.062, 0.044],
    // Lower sweeping bleached arms
    [new THREE.Vector3(0, 0.56, 0), new THREE.Vector3(-0.56, 0.96, -0.16), 0.095, 0.064],
    [new THREE.Vector3(-0.56, 0.96, -0.16), new THREE.Vector3(-0.92, 1.48, -0.26), 0.062, 0.044],
    [new THREE.Vector3(-0.56, 0.96, -0.16), new THREE.Vector3(-0.88, 0.88, 0.18), 0.058, 0.040],
    [new THREE.Vector3(0, 0.62, 0), new THREE.Vector3(0.58, 1.04, 0.18), 0.095, 0.064],
    [new THREE.Vector3(0.58, 1.04, 0.18), new THREE.Vector3(0.94, 1.54, 0.26), 0.062, 0.044],
    [new THREE.Vector3(0.58, 1.04, 0.18), new THREE.Vector3(0.86, 0.96, -0.16), 0.058, 0.040],
    // Front/back depth spurs visible in Top View
    [new THREE.Vector3(0, 0.72, 0), new THREE.Vector3(-0.12, 1.18, 0.52), 0.078, 0.048],
    [new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(0.16, 1.24, -0.50), 0.078, 0.048],
  ];
  skelBranches.forEach(([a, b, r0, r1], idx) => {
    addMesh(
      coral06,
      createTaperedBlockPrism(a, b, r0, r1, 0.05),
      idx % 3 === 0 ? skelBoneDarkMat : skelBoneMat,
      'skeleton',
      `Skel06_Branch_${idx + 1}`,
      20
    );
  });
  // Chunky Sea Moss Green tufts encrusted across the bleached bone joints (matches 06 Sheet!)
  const skelMossPatches: Array<[number, number, number, number, number, number]> = [
    [0.24, 0.22, 0.22, 0.26, 0.16, 0.24],
    [-0.22, 0.18, -0.20, 0.24, 0.14, 0.22],
    [0.06, 0.74, 0.10, 0.28, 0.20, 0.24],
    [-0.50, 0.96, -0.14, 0.24, 0.18, 0.22],
    [0.54, 1.04, 0.16, 0.24, 0.16, 0.20],
    [-0.32, 1.54, 0.12, 0.20, 0.15, 0.18],
    [0.36, 1.50, -0.08, 0.22, 0.14, 0.18],
  ];
  skelMossPatches.forEach(([x, y, z, sx, sy, sz], idx) => {
    const m = addMesh(
      coral06,
      new THREE.BoxGeometry(sx, sy, sz),
      idx % 2 === 0 ? skelMossMat : skelMossDarkMat,
      'skeleton',
      `Skel06_MossPatch_${idx + 1}`,
      24
    );
    m.position.set(x, y, z);
  });

  // 07 | BONUS VARIATION — SUNSET REEF STAGHORN (Asymmetrical Windswept Orange + Warm Yellow Tips)
  const coral07 = createCoralSlot(bonus6ExportRoot, '07_SunsetStaghornVar', 'staghorn', 1.55, 0.0, 0.06, 0, 4.4);
  buildStaghornTree(
    coral07,
    'staghorn',
    'Staghorn07',
    stagOrangeDarkMat,
    stagOrangeMat,
    stagYellowMat,
    [15, 70, 125, 195, 255, 310],
    0.55
  );
  // Subtle mossy accent tuft at the sunset staghorn base
  const m07 = addMesh(coral07, new THREE.BoxGeometry(0.32, 0.16, 0.28), stagMossMat, 'staghorn', 'Staghorn07_BaseMoss', 24);
  m07.position.set(-0.26, 0.14, 0.22);

  // 08 | BONUS VARIATION — TWIN-SPIRE PINK & PURPLE HOLLOW TUBES (9 Dramatic Chimneys)
  const coral08 = createCoralSlot(bonus6ExportRoot, '08_TwinSpireTubeVar', 'tube', 4.65, 0.0, 0.025, 0.015, 5.1);
  const base08 = addMesh(coral08, new THREE.BoxGeometry(1.32, 0.14, 1.16), tubePurpleMat, 'tube', 'Tube08_Base', 22);
  base08.position.set(0, 0.07, 0);
  const varTubeSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    w: number;
    h: number;
    palette: 'pink' | 'purple' | 'teal';
  }> = [
    { pos: [-0.26, 0.04, -0.06], rot: [-0.04, 0.08, 0.06], w: 0.40, h: 2.26, palette: 'pink' },
    { pos: [0.28, 0.04, -0.10], rot: [-0.06, -0.08, -0.08], w: 0.38, h: 2.04, palette: 'purple' },
    { pos: [0.02, 0.04, 0.26], rot: [0.10, 0.04, 0.0], w: 0.34, h: 1.56, palette: 'pink' },
    { pos: [-0.54, 0.04, 0.24], rot: [0.10, -0.05, 0.18], w: 0.32, h: 1.26, palette: 'purple' },
    { pos: [0.56, 0.04, 0.18], rot: [0.08, 0.10, -0.18], w: 0.32, h: 1.38, palette: 'pink' },
    { pos: [-0.14, 0.04, -0.44], rot: [-0.15, 0.04, 0.06], w: 0.34, h: 1.48, palette: 'purple' },
    { pos: [0.42, 0.04, -0.42], rot: [-0.14, -0.06, -0.12], w: 0.30, h: 1.12, palette: 'teal' },
    { pos: [-0.46, 0.04, -0.34], rot: [-0.10, 0.06, 0.14], w: 0.30, h: 1.04, palette: 'teal' },
    { pos: [0.22, 0.04, 0.46], rot: [0.16, -0.08, -0.10], w: 0.28, h: 0.88, palette: 'teal' },
  ];
  varTubeSpecs.forEach((ts, idx) => {
    const outer =
      ts.palette === 'pink' ? tubePinkMat : ts.palette === 'teal' ? tubeTealMat : tubePurpleMat;
    const rim =
      ts.palette === 'pink'
        ? tubePinkLightMat
        : ts.palette === 'teal'
          ? tubeTealLightMat
          : tubePurpleLightMat;
    addHollowSquareTube(
      coral08,
      'tube',
      `Tube08_Pipe_${idx + 1}`,
      ts.pos,
      ts.rot,
      ts.w,
      0.064,
      ts.h,
      outer,
      rim,
      tubeCavityMat
    );
  });

  // =========================================================================
  // ROW 3 (z = -3.1): BONUS VARIATIONS 09 — 12
  // =========================================================================

  // 09 | BONUS VARIATION — TWIN-TIER TEAL & PURPLE TABLE SHELF
  const coral09 = createCoralSlot(bonus6ExportRoot, '09_TealTableShelfVar', 'table', -4.65, -3.1, 0.015, 0.018, 5.8);
  const table09Voxels = new Map<string, number>();
  // Twin asymmetrical pedestals (left taller, right broader)
  stampVoxelDisk(table09Voxels, -2, 0, 0, 1.9, 0);
  stampVoxelDisk(table09Voxels, -2, 1, 0, 1.2, 0);
  stampVoxelDisk(table09Voxels, -2, 2, 0, 1.2, 1);
  stampVoxelDisk(table09Voxels, 3, 0, 1, 1.8, 0);
  stampVoxelDisk(table09Voxels, 3, 1, 1, 1.1, 0);
  // Lower broad right shelf
  stampVoxelDisk(table09Voxels, 2, 2, 1, 3.8, 0, 1);
  stampVoxelDisk(table09Voxels, 2, 3, 1, 4.4, 1, 2);
  // Upper dramatic left overhanging canopy
  stampVoxelDisk(table09Voxels, -2, 3, 0, 1.6, 0);
  stampVoxelDisk(table09Voxels, -2, 4, 0, 1.4, 1);
  stampVoxelDisk(table09Voxels, -2, 5, 0, 4.6, 0, 1);
  stampVoxelDisk(table09Voxels, -2, 6, 0, 5.2, 1, 2);
  stampVoxelDisk(table09Voxels, -2, 7, 0, 2.8, 2);
  addMesh(
    coral09,
    createCulledVoxelGeometry(table09Voxels, 0.155, 3, 0),
    [tableTealDarkMat, tableTealMat, tablePurpleMat],
    'table',
    'Table09_TwinTealShelves',
    20
  );

  // 10 | BONUS VARIATION — ABYSSAL PURPLE & TEAL TWIN-LOBED BRAIN BOULDER
  const coral10 = createCoralSlot(bonus6ExportRoot, '10_AbyssalBrainTwinVar', 'brain', -1.55, -3.1, 0.01, 0.025, 0.5);
  const brain10Voxels = new Map<string, number>();
  stampBrainDome(brain10Voxels, -2, 0, 4.4, 4.2, 4.2, 1.7);
  stampBrainDome(brain10Voxels, 3, 1, 3.4, 3.0, 3.4, 3.1);
  addMesh(
    coral10,
    createCulledVoxelGeometry(brain10Voxels, 0.16, 3, 0),
    [brainPurpleMat, brainTealMat, brainPurpleDarkMat],
    'brain',
    'Brain10_AbyssalTwinDome',
    20
  );

  // 11 | BONUS VARIATION — GOLDEN SUNSET CUPPED DUAL-PLANE SEA FAN
  const coral11 = createCoralSlot(bonus6ExportRoot, '11_GoldenSeaFanVar', 'seafan', 1.55, -3.1, 0.085, 0, 1.3);
  const fan11Voxels = new Map<string, number>();
  // Bleached bone reef holdfast base
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (Math.abs(gx) + Math.abs(gz) <= 3) fan11Voxels.set(`${gx},0,${gz}`, 0);
    }
  }
  fan11Voxels.set('0,1,0', 0);
  // Primary wide sunset fan cupped gently in Z + smaller angled secondary front frond!
  stampVoxelLine(fan11Voxels, 0, 1, 0, 0, 14, -1, 1, 2);
  const fanBranches11: Array<[number, number, number, number, number, number]> = [
    [0, 2, 0, -5, 8, 1], [0, 2, 0, 5, 8, 1],
    [0, 5, 0, -7, 13, 2], [0, 5, 0, 7, 13, 2],
    [0, 8, -1, -4, 16, 1], [0, 8, -1, 4, 16, 1],
    [-4, 7, 1, -8, 11, 2], [4, 7, 1, 8, 11, 2],
    [-5, 10, 1, -7, 15, 2], [5, 10, 1, 7, 15, 2],
    [-2, 11, 0, -2, 16, 0], [2, 11, 0, 2, 16, 0],
    // Secondary foreground fan frond angled slightly forward (+Z)
    [0, 2, 1, -3, 8, 3], [0, 2, 1, 3, 8, 3],
    [-2, 6, 2, -4, 10, 4], [2, 6, 2, 4, 10, 4],
    [0, 3, 1, 0, 10, 3],
  ];
  for (const [x0, y0, z0, x1, y1, z1] of fanBranches11) {
    stampVoxelLine(fan11Voxels, x0, y0, z0, x1, y1, z1, 1, 2);
  }
  addMesh(
    coral11,
    createCulledVoxelGeometry(fan11Voxels, 0.115, 3, 0),
    [fanBoneBaseMat, fanOrangeMat, fanYellowTipMat],
    'seafan',
    'SeaFan11_GoldenCuppedFan',
    22
  );

  // 12 | BONUS VARIATION — MIXED REEF BUBBLE POLYP, MOSS & FOSSIL CLUSTER
  const coral12 = createCoralSlot(bonus6ExportRoot, '12_ReefBubbleClusterVar', 'skeleton', 4.65, -3.1, 0.02, 0.03, 2.7);
  // Terraced sea-moss reef rock mound base
  const rock1 = addMesh(coral12, new THREE.BoxGeometry(1.52, 0.24, 1.38), skelMossDarkMat, 'skeleton', 'Reef12_BaseRock', 20);
  rock1.position.set(0, 0.12, 0);
  const rock2 = addMesh(coral12, new THREE.BoxGeometry(1.16, 0.22, 1.02), skelMossMat, 'skeleton', 'Reef12_MossTier', 20);
  rock2.position.set(-0.08, 0.34, -0.06);

  // Chunky faceted blocky bubble polyps (pink, warm yellow & teal) clustered like an anemone reef!
  const bubbleSpecs: Array<{ pos: [number, number, number]; r: number; mat: THREE.Material }> = [
    { pos: [-0.34, 0.62, 0.22], r: 0.28, mat: skelBubblePinkMat },
    { pos: [-0.04, 0.72, 0.30], r: 0.24, mat: skelBubbleYellowMat },
    { pos: [-0.46, 0.48, -0.14], r: 0.22, mat: skelBubbleYellowMat },
    { pos: [-0.14, 0.68, -0.18], r: 0.30, mat: skelBubblePinkMat },
    { pos: [0.24, 0.54, 0.28], r: 0.25, mat: skelBubbleTealMat },
    { pos: [0.46, 0.42, 0.12], r: 0.20, mat: skelBubblePinkMat },
    { pos: [-0.52, 0.42, 0.36], r: 0.18, mat: skelBubbleTealMat },
    { pos: [0.16, 0.56, -0.34], r: 0.22, mat: skelBubbleYellowMat },
  ];
  bubbleSpecs.forEach((bs, idx) => {
    const b = addMesh(
      coral12,
      new THREE.DodecahedronGeometry(bs.r, 0),
      bs.mat,
      'skeleton',
      `Reef12_BubblePolyp_${idx + 1}`,
      22
    );
    b.position.set(...bs.pos);
    b.scale.set(1.06, 0.88, 1.06);
  });

  // Mini bleached ivory fossil antler stubs emerging from the mossy reef boulder
  const miniStubs: Array<[THREE.Vector3, THREE.Vector3, number, number]> = [
    [new THREE.Vector3(0.32, 0.26, -0.14), new THREE.Vector3(0.56, 1.08, -0.34), 0.10, 0.055],
    [new THREE.Vector3(0.46, 0.76, -0.26), new THREE.Vector3(0.76, 1.24, -0.14), 0.06, 0.038],
    [new THREE.Vector3(0.38, 0.62, -0.22), new THREE.Vector3(0.24, 1.18, -0.52), 0.06, 0.038],
  ];
  miniStubs.forEach(([a, b, r0, r1], idx) => {
    addMesh(
      coral12,
      createTaperedBlockPrism(a, b, r0, r1, 0.05),
      idx === 0 ? skelBoneDarkMat : skelBoneMat,
      'skeleton',
      `Reef12_FossilStub_${idx + 1}`,
      20
    );
  });

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    exportRoot,
    core6ExportRoot,
    bonus6ExportRoot,
    guideGroup,
    animatedCorals,
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      modelCount: 12,
      partCount,
      triangleCount: Math.round(triangleCount),
      scaleLabel: '1 Stud Grid',
    },
    dispose,
  };
}
