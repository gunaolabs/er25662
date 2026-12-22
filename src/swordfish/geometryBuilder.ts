import * as THREE from 'three';
import { ATLAS_GRID_SIZE, ATLAS_REGIONS, type AtlasRegionKey, type SwordfishTextureBundle } from './textureAtlas';
import type { AnatomyPartId, MeshStats } from './types';

/** World size of 1 logical voxel unit */
export const VOXEL = 0.14;

export interface FaceUVSpec {
  region: AtlasRegionKey;
  flipX?: boolean;
  flipY?: boolean;
  rotate90?: boolean;
}

export interface BoxFaceMap {
  px: FaceUVSpec; // +X (Front / Nose)
  nx: FaceUVSpec; // -X (Back / Tail)
  py: FaceUVSpec; // +Y (Top / Dorsal)
  ny: FaceUVSpec; // -Y (Bottom / Ventral)
  pz: FaceUVSpec; // +Z (Right / Starboard Flank)
  nz: FaceUVSpec; // -Z (Left / Port Flank)
}

export interface ExplodableNode {
  object: THREE.Object3D;
  partId: AnatomyPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface SwordfishRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  /** Articulated animation joints */
  pivots: {
    bodyRoot: THREE.Group;
    head: THREE.Group;
    jaw: THREE.Group;
    aftTorso: THREE.Group;
    rearBody: THREE.Group;
    peduncle: THREE.Group;
    tailFin: THREE.Group;
    pecLeft: THREE.Group;
    pecRight: THREE.Group;
    pelvicLeft: THREE.Group;
    pelvicRight: THREE.Group;
  };
  /** Explodable anatomy assemblies & blueprint guide lines */
  explodables: ExplodableNode[];
  guideLinesGroup: THREE.Group;
  edgeLinesGroup: THREE.Group;
  /** Per-part materials for clean highlight/focus isolation */
  partMaterials: Record<AnatomyPartId, THREE.MeshStandardMaterial>;
  stats: MeshStats;
  dispose: () => void;
}

/**
 * Creates a Three.js BoxGeometry with pixel-accurate UV rectangles mapped into the
 * 128x128 logical pixel atlas for all 6 faces (+X, -X, +Y, -Y, +Z, -Z).
 */
function createUVMappedBox(w: number, h: number, d: number, faces: BoxFaceMap): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  const faceOrder: FaceUVSpec[] = [faces.px, faces.nx, faces.py, faces.ny, faces.pz, faces.nz];
  const inset = 0.08 / ATLAS_GRID_SIZE;

  for (let f = 0; f < 6; f++) {
    const spec = faceOrder[f];
    const reg = ATLAS_REGIONS[spec.region];

    let u0 = reg.x / ATLAS_GRID_SIZE + inset;
    let u1 = (reg.x + reg.w) / ATLAS_GRID_SIZE - inset;
    let vTop = 1 - (reg.y / ATLAS_GRID_SIZE + inset);
    let vBot = 1 - ((reg.y + reg.h) / ATLAS_GRID_SIZE - inset);

    if (spec.flipX) {
      const tmp = u0;
      u0 = u1;
      u1 = tmp;
    }
    if (spec.flipY) {
      const tmp = vTop;
      vTop = vBot;
      vBot = tmp;
    }

    const base = f * 4;
    if (spec.rotate90) {
      uv.setXY(base + 0, u0, vBot);
      uv.setXY(base + 1, u0, vTop);
      uv.setXY(base + 2, u1, vBot);
      uv.setXY(base + 3, u1, vTop);
    } else {
      // Three.js BoxGeometry face vertex order: 0=top-left, 1=top-right, 2=bottom-left, 3=bottom-right
      uv.setXY(base + 0, u0, vTop);
      uv.setXY(base + 1, u1, vTop);
      uv.setXY(base + 2, u0, vBot);
      uv.setXY(base + 3, u1, vBot);
    }
  }

  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds the complete articulated, 5-part blocky Giant Swordfish 3D mesh
 * faithfully reconstructed from the Titan Series Blocky Model Sheet.
 */
export function buildGiantSwordfishRig(textures: SwordfishTextureBundle): SwordfishRig {
  const root = new THREE.Group();
  root.name = 'GiantSwordfish_TitanSeries';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'GiantSwordfish_Mesh';
  root.add(exportRoot);

  const edgeLinesGroup = new THREE.Group();
  edgeLinesGroup.name = 'VoxelEdgeOverlay';

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'BlueprintExplodeGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  // Create calibrated PBR materials per anatomy part (sharing the unified pixel-art atlas)
  const makePartMat = (
    name: string,
    opts: { roughness: number; metalness: number; emissiveIntensity?: number }
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      name,
      map: textures.diffuseMap,
      roughnessMap: textures.roughnessMap,
      emissiveMap: opts.emissiveIntensity ? textures.emissiveMap : null,
      emissive: opts.emissiveIntensity ? new THREE.Color('#6CEEFF') : new THREE.Color('#000000'),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      roughness: opts.roughness,
      metalness: opts.metalness,
      transparent: false,
      opacity: 1,
    });
    disposableMaterials.push(mat);
    return mat;
  };

  const partMaterials: Record<AnatomyPartId, THREE.MeshStandardMaterial> = {
    head: makePartMat('Mat_01_HeadAndGillPlates', { roughness: 0.92, metalness: 0.08, emissiveIntensity: 0.9 }),
    bill: makePartMat('Mat_02_SwordBillAndJaw', { roughness: 0.72, metalness: 0.24 }),
    torso: makePartMat('Mat_03_MainTorso', { roughness: 0.94, metalness: 0.06 }),
    rear: makePartMat('Mat_04_RearBodyAndPeduncle', { roughness: 0.94, metalness: 0.06 }),
    fins: makePartMat('Mat_05_FinsAndTailPlates', { roughness: 0.88, metalness: 0.1 }),
  };

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x162436,
    transparent: true,
    opacity: 0.28,
  });
  disposableMaterials.push(edgeMaterial);

  const guideMaterial = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.14,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.55,
  });
  disposableMaterials.push(guideMaterial);

  let blockCount = 0;
  let triangleCount = 0;
  const edgeMeshes: THREE.LineSegments[] = [];

  /** Helper to create a UV-mapped blocky cuboid, wire shadow/edge overlay, and attach to a parent */
  const addBlock = (
    parent: THREE.Object3D,
    partId: AnatomyPartId,
    name: string,
    sizeVox: [number, number, number],
    posVox: [number, number, number],
    faces: BoxFaceMap,
    rotRad?: [number, number, number]
  ): THREE.Mesh => {
    const geo = createUVMappedBox(sizeVox[0] * VOXEL, sizeVox[1] * VOXEL, sizeVox[2] * VOXEL, faces);
    disposableGeometries.push(geo);

    const mesh = new THREE.Mesh(geo, partMaterials[partId]);
    mesh.name = name;
    mesh.userData = { partId };
    mesh.position.set(posVox[0] * VOXEL, posVox[1] * VOXEL, posVox[2] * VOXEL);
    if (rotRad) mesh.rotation.set(rotRad[0], rotRad[1], rotRad[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    // Optional crisp architectural voxel edges attached as child so they follow animation & explode!
    const edgesGeo = new THREE.EdgesGeometry(geo, 30);
    disposableGeometries.push(edgesGeo);
    const edgeSeg = new THREE.LineSegments(edgesGeo, edgeMaterial);
    edgeSeg.name = `${name}_Edges`;
    edgeSeg.userData = { isEdgeOverlay: true };
    edgeSeg.visible = false;
    mesh.add(edgeSeg);
    edgeMeshes.push(edgeSeg);

    blockCount += 1;
    triangleCount += 12; // 6 quads = 12 triangles per cuboid
    return mesh;
  };

  // ===========================================================================
  // SKELETAL HIERARCHY (Root -> Torso -> Head/Bill, AftTorso -> Rear -> Peduncle -> Tail)
  // ===========================================================================
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'Part3_MainTorso_Root';
  exportRoot.add(bodyRoot);

  // ---------------------------------------------------------------------------
  // PART 3: MAIN TORSO (Stepped blocky hull with X-scar & diagonal slashes)
  // ---------------------------------------------------------------------------
  // Anterior Shoulder Block (widest & tallest torso block right under dorsal sail)
  addBlock(bodyRoot, 'torso', 'Torso_AnteriorShoulder', [7.0, 8.6, 7.6], [7.2, 0.1, 0], {
    px: { region: 'torsoCap' },
    nx: { region: 'torsoCap' },
    py: { region: 'torsoTop' },
    ny: { region: 'torsoBottom' },
    pz: { region: 'torsoFlankFront' },
    nz: { region: 'torsoFlankFront', flipX: true },
  });

  // Stepped Dorsal Shoulder Arch
  addBlock(bodyRoot, 'torso', 'Torso_ShoulderArch', [5.6, 0.9, 5.8], [6.8, 4.75, 0], {
    px: { region: 'headTop' },
    nx: { region: 'headTop' },
    py: { region: 'torsoTop' },
    ny: { region: 'torsoTop' },
    pz: { region: 'headTop' },
    nz: { region: 'headTop' },
  });

  // Central Main Torso Block (bears signature X-scar on both flanks!)
  addBlock(bodyRoot, 'torso', 'Torso_CentralHull', [8.4, 8.0, 7.2], [0.0, 0.0, 0], {
    px: { region: 'torsoCap' },
    nx: { region: 'torsoCap' },
    py: { region: 'torsoTop' },
    ny: { region: 'torsoBottom' },
    pz: { region: 'torsoFlankMain' },
    nz: { region: 'torsoFlankMain', flipX: true },
  });

  // Aft Torso Pivot (articulated mid-body flex)
  const aftTorsoPivot = new THREE.Group();
  aftTorsoPivot.name = 'Pivot_AftTorso';
  aftTorsoPivot.position.set(-4.2 * VOXEL, 0, 0);
  bodyRoot.add(aftTorsoPivot);

  addBlock(aftTorsoPivot, 'torso', 'Torso_AftHull', [6.2, 6.7, 6.0], [-2.9, -0.15, 0], {
    px: { region: 'torsoCap' },
    nx: { region: 'torsoCap' },
    py: { region: 'torsoTop' },
    ny: { region: 'torsoBottom' },
    pz: { region: 'torsoFlankAft' },
    nz: { region: 'torsoFlankAft', flipX: true },
  });

  // ---------------------------------------------------------------------------
  // PART 1: HEAD & GILL PLATES
  // ---------------------------------------------------------------------------
  const headPivot = new THREE.Group();
  headPivot.name = 'Pivot_Head';
  headPivot.position.set(10.7 * VOXEL, 0, 0);
  bodyRoot.add(headPivot);

  const headAssembly = new THREE.Group();
  headAssembly.name = 'Part1_HeadAndGillPlates';
  headPivot.add(headAssembly);

  // Main Cranium Block (Front: glowing cyan eyes & arched mouth; Sides: eye corner & 3 curved gill slits)
  addBlock(headAssembly, 'head', 'Head_Cranium', [6.8, 7.2, 6.8], [3.2, -0.1, 0], {
    px: { region: 'headFront' },
    nx: { region: 'headBack' },
    py: { region: 'headTop' },
    ny: { region: 'headBottom' },
    pz: { region: 'headSide', flipX: true }, // Nose on right (+X), so eye on right, gills on left
    nz: { region: 'headSide', flipX: false }, // Nose on left (+X), so eye on left, gills on right
  });

  // Stepped Gill Plate Cheek Panels (slightly proud of cranium, matching blocky papercraft net)
  addBlock(headAssembly, 'head', 'Head_GillPlates', [4.2, 5.8, 7.3], [1.9, -0.3, 0], {
    px: { region: 'headBack' },
    nx: { region: 'headBack' },
    py: { region: 'headTop' },
    ny: { region: 'headBottom' },
    pz: { region: 'headSide', flipX: true },
    nz: { region: 'headSide', flipX: false },
  });

  // Armored Forehead Brow Crest
  addBlock(headAssembly, 'head', 'Head_BrowCrest', [5.4, 0.95, 5.4], [2.7, 3.85, 0], {
    px: { region: 'headTop' },
    nx: { region: 'headTop' },
    py: { region: 'headTop' },
    ny: { region: 'headTop' },
    pz: { region: 'headTop' },
    nz: { region: 'headTop' },
  });

  // ---------------------------------------------------------------------------
  // PART 2: SWORD BILL & LOWER JAW
  // ---------------------------------------------------------------------------
  const billAssembly = new THREE.Group();
  billAssembly.name = 'Part2_SwordBillAndJaw';
  billAssembly.position.set(6.5 * VOXEL, 0, 0);
  headAssembly.add(billAssembly);

  const billFaces: BoxFaceMap = {
    px: { region: 'billTop' },
    nx: { region: 'billTop' },
    py: { region: 'billTop' },
    ny: { region: 'billBottom' },
    pz: { region: 'billSide' },
    nz: { region: 'billSide', flipX: true },
  };

  // Stepped tapering sword rostrum (5 precision-stepped cuboids matching Panel 2 & side silhouettes)
  addBlock(billAssembly, 'bill', 'Bill_SnoutBase', [3.6, 2.7, 4.4], [1.7, 0.65, 0], billFaces);
  addBlock(billAssembly, 'bill', 'Bill_Step1_Root', [4.2, 1.95, 2.9], [5.4, 0.55, 0], billFaces);
  addBlock(billAssembly, 'bill', 'Bill_Step2_Mid', [5.8, 1.4, 1.85], [10.2, 0.5, 0], billFaces);
  addBlock(billAssembly, 'bill', 'Bill_Step3_Blade', [5.8, 1.0, 1.2], [15.8, 0.48, 0], billFaces);
  addBlock(billAssembly, 'bill', 'Bill_Step4_Tip', [3.8, 0.68, 0.78], [20.4, 0.48, 0], billFaces);

  // Lower Jaw (Articulated Mandible Pivot)
  const jawPivot = new THREE.Group();
  jawPivot.name = 'Pivot_LowerJaw';
  jawPivot.position.set(0.2 * VOXEL, -1.65 * VOXEL, 0);
  billAssembly.add(jawPivot);

  const jawFaces: BoxFaceMap = {
    px: { region: 'jawSide' },
    nx: { region: 'jawBottom' },
    py: { region: 'jawSide' },
    ny: { region: 'jawBottom' },
    pz: { region: 'jawSide' },
    nz: { region: 'jawSide', flipX: true },
  };
  addBlock(jawPivot, 'bill', 'Jaw_BaseMandible', [4.2, 1.65, 3.8], [2.0, 0.0, 0], jawFaces);
  addBlock(jawPivot, 'bill', 'Jaw_FrontTip', [2.2, 1.15, 2.4], [4.9, 0.2, 0], jawFaces);

  // ---------------------------------------------------------------------------
  // PART 4: REAR BODY & TAIL PEDUNCLE
  // ---------------------------------------------------------------------------
  const rearBodyPivot = new THREE.Group();
  rearBodyPivot.name = 'Pivot_RearBody';
  rearBodyPivot.position.set(-6.0 * VOXEL, 0, 0);
  aftTorsoPivot.add(rearBodyPivot);

  const rearAssembly = new THREE.Group();
  rearAssembly.name = 'Part4_RearBodyAndPeduncle';
  rearBodyPivot.add(rearAssembly);

  const rearFaces: BoxFaceMap = {
    px: { region: 'torsoCap' },
    nx: { region: 'torsoCap' },
    py: { region: 'rearTop' },
    ny: { region: 'rearBottom' },
    pz: { region: 'rearSide' },
    nz: { region: 'rearSide', flipX: true },
  };

  addBlock(rearAssembly, 'rear', 'Rear_Taper1', [5.0, 5.2, 4.6], [-2.4, -0.1, 0], rearFaces);
  addBlock(rearAssembly, 'rear', 'Rear_Taper2', [4.4, 3.8, 3.4], [-6.8, -0.05, 0], rearFaces);

  // Articulated Caudal Peduncle Pivot
  const pedunclePivot = new THREE.Group();
  pedunclePivot.name = 'Pivot_TailPeduncle';
  pedunclePivot.position.set(-9.0 * VOXEL, 0, 0);
  rearAssembly.add(pedunclePivot);

  const peduncleFaces: BoxFaceMap = {
    px: { region: 'torsoCap' },
    nx: { region: 'tailHub' },
    py: { region: 'rearTop' },
    ny: { region: 'rearBottom' },
    pz: { region: 'peduncleSide' },
    nz: { region: 'peduncleSide', flipX: true },
  };

  addBlock(pedunclePivot, 'rear', 'Peduncle_Wrist', [4.6, 2.5, 2.3], [-2.2, 0, 0], peduncleFaces);
  // Lateral Keel Stabilizer Strips (authentic swordfish peduncle anatomy)
  addBlock(pedunclePivot, 'rear', 'Peduncle_Keel', [3.8, 0.72, 3.1], [-2.1, 0, 0], {
    px: { region: 'rearTop' },
    nx: { region: 'rearTop' },
    py: { region: 'rearTop' },
    ny: { region: 'rearTop' },
    pz: { region: 'peduncleSide' },
    nz: { region: 'peduncleSide' },
  });

  // ---------------------------------------------------------------------------
  // PART 5: FINS & TAIL SILHOUETTE PLATES (True Stepped Blocky Voxel Plates!)
  // ---------------------------------------------------------------------------
  const dorsalFaces: BoxFaceMap = {
    px: { region: 'dorsalFin' },
    nx: { region: 'dorsalFin' },
    py: { region: 'dorsalFin' },
    ny: { region: 'dorsalFin' },
    pz: { region: 'dorsalFin', flipX: true },
    nz: { region: 'dorsalFin', flipX: false },
  };

  // 5A. Primary Tall Curved Dorsal Sail Fin (8 stepped voxel tiers matching Panel 5)
  const dorsalSailGroup = new THREE.Group();
  dorsalSailGroup.name = 'Part5_DorsalSailFin';
  bodyRoot.add(dorsalSailGroup);

  const dorsalSteps: Array<{ x: number; y: number; w: number; h: number }> = [
    { x: 6.2, y: 5.5, w: 7.4, h: 1.3 },
    { x: 5.4, y: 6.7, w: 6.0, h: 1.3 },
    { x: 4.5, y: 7.9, w: 5.0, h: 1.3 },
    { x: 3.7, y: 9.1, w: 4.1, h: 1.3 },
    { x: 2.9, y: 10.3, w: 3.3, h: 1.3 },
    { x: 2.1, y: 11.5, w: 2.6, h: 1.3 },
    { x: 1.3, y: 12.6, w: 2.0, h: 1.1 },
    { x: 0.5, y: 13.5, w: 1.4, h: 0.9 },
  ];
  dorsalSteps.forEach((s, idx) => {
    addBlock(dorsalSailGroup, 'fins', `Fin_DorsalSail_Step${idx + 1}`, [s.w, s.h, 0.95], [s.x, s.y, 0], dorsalFaces);
  });

  // 5B. Second Small Dorsal Finlet (atop Rear Taper 2)
  const dorsalRearGroup = new THREE.Group();
  dorsalRearGroup.name = 'Part5_SecondDorsalFin';
  rearAssembly.add(dorsalRearGroup);
  addBlock(dorsalRearGroup, 'fins', 'Fin_DorsalRear_Step1', [2.6, 1.1, 0.78], [-6.5, 2.3, 0], dorsalFaces);
  addBlock(dorsalRearGroup, 'fins', 'Fin_DorsalRear_Step2', [1.8, 1.0, 0.74], [-7.2, 3.25, 0], dorsalFaces);
  addBlock(dorsalRearGroup, 'fins', 'Fin_DorsalRear_Step3', [1.1, 0.85, 0.7], [-7.8, 4.05, 0], dorsalFaces);

  // 5C. Pectoral Wing Fins (Left & Right, long swept downward V-blades)
  const pecFaces: BoxFaceMap = {
    px: { region: 'pectoralFin' },
    nx: { region: 'pectoralFin' },
    py: { region: 'pectoralFin' },
    ny: { region: 'pectoralFin' },
    pz: { region: 'pectoralFin' },
    nz: { region: 'pectoralFin', flipX: true },
  };

  const buildPectoralFin = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.name = side === 1 ? 'Pivot_PectoralRight' : 'Pivot_PectoralLeft';
    pivot.position.set(8.8 * VOXEL, -2.5 * VOXEL, side * 3.6 * VOXEL);
    // Downward outward angle matching the dramatic V-silhouette in Front & Back model sheet views
    pivot.rotation.set(side * 0.74, -side * 0.34, -0.32);
    bodyRoot.add(pivot);

    const bladeGroup = new THREE.Group();
    bladeGroup.name = side === 1 ? 'Part5_PectoralRight' : 'Part5_PectoralLeft';
    pivot.add(bladeGroup);

    const steps = [
      { l: 2.2, w: 3.1, t: 0.82, offsetL: 1.1, sweepX: -0.3 },
      { l: 2.2, w: 2.7, t: 0.78, offsetL: 3.1, sweepX: -0.9 },
      { l: 2.2, w: 2.2, t: 0.72, offsetL: 5.1, sweepX: -1.6 },
      { l: 2.0, w: 1.65, t: 0.66, offsetL: 7.0, sweepX: -2.2 },
      { l: 1.7, w: 1.1, t: 0.58, offsetL: 8.6, sweepX: -2.7 },
    ];
    steps.forEach((s, i) => {
      addBlock(
        bladeGroup,
        'fins',
        `Fin_Pectoral_${side === 1 ? 'R' : 'L'}_${i + 1}`,
        [s.w, s.t, s.l],
        [s.sweepX, 0, side * s.offsetL],
        pecFaces
      );
    });

    return { pivot, bladeGroup };
  };

  const pecRight = buildPectoralFin(1);
  const pecLeft = buildPectoralFin(-1);

  // 5D. Pelvic / Ventral Fins (Twin inner fins visible in Front & Back views)
  const smallFinFaces: BoxFaceMap = {
    px: { region: 'smallFin' },
    nx: { region: 'smallFin' },
    py: { region: 'smallFin' },
    ny: { region: 'smallFin' },
    pz: { region: 'smallFin' },
    nz: { region: 'smallFin', flipX: true },
  };

  const buildPelvicFin = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.name = side === 1 ? 'Pivot_PelvicRight' : 'Pivot_PelvicLeft';
    pivot.position.set(6.4 * VOXEL, -4.1 * VOXEL, side * 1.45 * VOXEL);
    pivot.rotation.set(side * 0.28, 0, -0.36);
    bodyRoot.add(pivot);

    const group = new THREE.Group();
    group.name = side === 1 ? 'Part5_PelvicRight' : 'Part5_PelvicLeft';
    pivot.add(group);

    addBlock(group, 'fins', `Fin_Pelvic_${side === 1 ? 'R' : 'L'}_1`, [1.8, 2.2, 0.72], [-0.4, -1.0, 0], smallFinFaces);
    addBlock(group, 'fins', `Fin_Pelvic_${side === 1 ? 'R' : 'L'}_2`, [1.3, 2.1, 0.66], [-1.0, -2.9, 0], smallFinFaces);
    addBlock(group, 'fins', `Fin_Pelvic_${side === 1 ? 'R' : 'L'}_3`, [0.9, 1.4, 0.6], [-1.5, -4.3, 0], smallFinFaces);
    return { pivot, group };
  };
  const pelvicRight = buildPelvicFin(1);
  const pelvicLeft = buildPelvicFin(-1);

  // 5E. Primary Anal Fin (beneath Aft Torso) & Rear Anal Finlet
  const analFinGroup = new THREE.Group();
  analFinGroup.name = 'Part5_AnalFin';
  aftTorsoPivot.add(analFinGroup);
  addBlock(analFinGroup, 'fins', 'Fin_Anal_Step1', [3.6, 1.3, 0.8], [-2.5, -3.9, 0], smallFinFaces);
  addBlock(analFinGroup, 'fins', 'Fin_Anal_Step2', [2.6, 1.2, 0.74], [-3.3, -5.0, 0], smallFinFaces);
  addBlock(analFinGroup, 'fins', 'Fin_Anal_Step3', [1.7, 1.1, 0.68], [-4.1, -6.0, 0], smallFinFaces);

  const analRearGroup = new THREE.Group();
  analRearGroup.name = 'Part5_SecondAnalFin';
  rearAssembly.add(analRearGroup);
  addBlock(analRearGroup, 'fins', 'Fin_AnalRear_Step1', [2.1, 1.0, 0.72], [-6.6, -2.2, 0], smallFinFaces);
  addBlock(analRearGroup, 'fins', 'Fin_AnalRear_Step2', [1.3, 0.9, 0.66], [-7.2, -3.0, 0], smallFinFaces);

  // 5F. Forked Crescent Caudal (Tail) Fin (attached to tailFinPivot at end of peduncle)
  const tailFinPivot = new THREE.Group();
  tailFinPivot.name = 'Pivot_CaudalTailFin';
  tailFinPivot.position.set(-4.3 * VOXEL, 0, 0);
  pedunclePivot.add(tailFinPivot);

  const tailFinGroup = new THREE.Group();
  tailFinGroup.name = 'Part5_ForkedTailFin';
  tailFinPivot.add(tailFinGroup);

  const tailHubFaces: BoxFaceMap = {
    px: { region: 'tailHub' },
    nx: { region: 'tailHub' },
    py: { region: 'rearTop' },
    ny: { region: 'rearBottom' },
    pz: { region: 'tailHub' },
    nz: { region: 'tailHub', flipX: true },
  };

  const tailLobeFaces: BoxFaceMap = {
    px: { region: 'tailLobe' },
    nx: { region: 'tailLobe' },
    py: { region: 'tailLobe' },
    ny: { region: 'tailLobe' },
    pz: { region: 'tailLobe', flipX: true },
    nz: { region: 'tailLobe', flipX: false },
  };

  // Tail Base Hub carrying the white & teal stripe right into the tail fork
  addBlock(tailFinGroup, 'fins', 'Tail_BaseHub', [2.8, 4.1, 1.15], [-1.2, 0, 0], tailHubFaces);

  // Symmetric Stepped Forked Crescent Lobes (Upper +1 and Lower -1)
  const tailLobeSteps: Array<{ x: number; y: number; w: number; h: number }> = [
    { x: -1.9, y: 2.5, w: 3.1, h: 1.4 },
    { x: -2.7, y: 3.8, w: 2.9, h: 1.4 },
    { x: -3.5, y: 5.1, w: 2.6, h: 1.4 },
    { x: -4.4, y: 6.3, w: 2.3, h: 1.3 },
    { x: -5.2, y: 7.4, w: 2.0, h: 1.2 },
    { x: -6.0, y: 8.4, w: 1.6, h: 1.1 },
    { x: -6.8, y: 9.2, w: 1.2, h: 0.9 },
  ];

  for (const dir of [1, -1] as const) {
    const label = dir === 1 ? 'Upper' : 'Lower';
    tailLobeSteps.forEach((s, i) => {
      addBlock(
        tailFinGroup,
        'fins',
        `Tail_${label}Lobe_Step${i + 1}`,
        [s.w, s.h, 0.92],
        [s.x, dir * s.y, 0],
        tailLobeFaces
      );
    });
  }

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: ExplodableNode[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: AnatomyPartId,
    explodeDelta: [number, number, number],
    addGuide = true
  ) => {
    const restPos = object.position.clone();
    const delta = new THREE.Vector3(explodeDelta[0], explodeDelta[1], explodeDelta[2]);
    let guideLine: THREE.Line | undefined;

    if (addGuide) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 0),
      ]);
      disposableGeometries.push(lineGeo);
      guideLine = new THREE.Line(lineGeo, guideMaterial);
      guideLine.visible = false;
      guideLinesGroup.add(guideLine);
    }

    explodables.push({
      object,
      partId,
      restPos,
      explodeDelta: delta,
      guideLine,
    });
  };

  // Register every anatomical group so Explode (0–100%) fans them out like a clean technical blueprint
  registerExplodable(headAssembly, 'head', [0.85, 0.25, 0], true);
  registerExplodable(billAssembly, 'bill', [1.35, 0.0, 0], true);
  registerExplodable(rearAssembly, 'rear', [-0.95, 0.0, 0], true);
  registerExplodable(dorsalSailGroup, 'fins', [0.0, 1.05, 0], true);
  registerExplodable(dorsalRearGroup, 'fins', [0.0, 0.65, 0], false);
  registerExplodable(pecRight.bladeGroup, 'fins', [0.0, -0.35, 0.85], true);
  registerExplodable(pecLeft.bladeGroup, 'fins', [0.0, -0.35, -0.85], true);
  registerExplodable(pelvicRight.group, 'fins', [0.0, -0.55, 0.3], false);
  registerExplodable(pelvicLeft.group, 'fins', [0.0, -0.55, -0.3], false);
  registerExplodable(analFinGroup, 'fins', [0.0, -0.75, 0], true);
  registerExplodable(analRearGroup, 'fins', [0.0, -0.55, 0], false);
  registerExplodable(tailFinGroup, 'fins', [-1.05, 0.0, 0], true);

  // Elevate swordfish neatly above the bright blueprint drafting table (y = 0)
  exportRoot.position.set(-0.25, 1.85, 0);

  // Store edge overlay toggle helper on edgeLinesGroup userData
  edgeLinesGroup.userData = { edgeMeshes };

  return {
    root,
    exportRoot,
    pivots: {
      bodyRoot,
      head: headPivot,
      jaw: jawPivot,
      aftTorso: aftTorsoPivot,
      rearBody: rearBodyPivot,
      peduncle: pedunclePivot,
      tailFin: tailFinPivot,
      pecLeft: pecLeft.pivot,
      pecRight: pecRight.pivot,
      pelvicLeft: pelvicLeft.pivot,
      pelvicRight: pelvicRight.pivot,
    },
    explodables,
    guideLinesGroup,
    edgeLinesGroup,
    partMaterials,
    stats: {
      blockCount,
      triangleCount,
      atlasResolution: `${ATLAS_GRID_SIZE}×${ATLAS_GRID_SIZE} px`,
    },
    dispose: () => {
      for (const geo of disposableGeometries) geo.dispose();
      for (const mat of disposableMaterials) mat.dispose();
    },
  };
}
