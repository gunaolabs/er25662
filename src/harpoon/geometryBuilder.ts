import * as THREE from 'three';
import { HARPOON_PALETTE, type HarpoonMeshStats, type HarpoonPartId } from './types';

export interface HarpoonExplodable {
  object: THREE.Object3D;
  partId: HarpoonPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface HarpoonGunRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  /** Separable Gun Body root (for standalone gun-only GLB/OBJ export) */
  gunBodyRoot: THREE.Group;
  /** Separable Detachable Harpoon Spear root (for standalone harpoon-only GLB/OBJ export) */
  harpoonRoot: THREE.Group;
  pivots: {
    trigger: THREE.Group;
    reelSpool: THREE.Group;
    reelCrank: THREE.Group;
    brassHookLeft: THREE.Group;
    brassHookRight: THREE.Group;
    /** Local rest position of the harpoon when seated/loaded inside the barrel */
    harpoonLoadedPos: THREE.Vector3;
    /** Local offset when harpoon is detached beside the gun for inspection */
    harpoonDetachedPos: THREE.Vector3;
  };
  /** Updates dynamic rubber power bands & hemp tether rope between moving anchors (zero GC) */
  updateDynamicCables: (bandSlideFactor: number, tetherConnected: boolean) => void;
  explodables: HarpoonExplodable[];
  guideLinesGroup: THREE.Group;
  detachGuideLine: THREE.Line;
  edgeMeshes: THREE.LineSegments[];
  partMaterials: Record<HarpoonPartId, THREE.MeshStandardMaterial[]>;
  stats: HarpoonMeshStats;
  dispose: () => void;
}

/** Stylized low-poly carved oak wood grain texture */
function createHarpoonWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = HARPOON_PALETTE.woodMain;
  ctx.fillRect(0, 0, w, h);

  const bands = [
    { x: 0, w: 14, col: '#7A4D2A' },
    { x: 18, w: 14, col: '#9B683F' },
    { x: 38, w: 18, col: '#774928' },
    { x: 64, w: 14, col: '#A37046' },
    { x: 86, w: 16, col: '#7D4F2C' },
    { x: 108, w: 20, col: '#98653C' },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.col;
    ctx.fillRect(b.x, 0, b.w, h);
  }

  ctx.fillStyle = 'rgba(62, 34, 15, 0.24)';
  for (let i = 0; i < 20; i++) {
    const sx = (i * 17 + 7) % w;
    const sy = (i * 31) % (h - 50);
    ctx.fillRect(sx, sy, 3, 44 + (i % 4) * 16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Stylized cloth wrap texture for the pistol grip */
function createGripWrapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = HARPOON_PALETTE.ropeTan;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(130, 108, 72, 0.22)';
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }
  ctx.fillStyle = 'rgba(246, 238, 220, 0.2)';
  for (let y = 3; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Coiled hemp rope spool texture */
function createRopeSpoolTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = HARPOON_PALETTE.ropeTan;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#B5A17C' : '#E7DBBF';
    ctx.fillRect(0, y, size, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

// Module-scoped reusable math helpers (zero GC per frame)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _invRoot = new THREE.Matrix4();

function orientCylinderBetween(
  mesh: THREE.Mesh,
  pA: THREE.Vector3,
  pB: THREE.Vector3
) {
  _dir.subVectors(pB, pA);
  const len = Math.max(0.001, _dir.length());
  _mid.addVectors(pA, pB).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  mesh.scale.set(1, len, 1);
  _quat.setFromUnitVectors(_up, _dir.normalize());
  mesh.quaternion.copy(_quat);
}

/**
 * Builds the detailed Roblox-style low-poly Wooden Harpoon Gun with a 100% detachable
 * barbed steel harpoon spear, hollow barrel bore, carved wooden stock & buttplate,
 * riveted steel receiver & trigger, twin dynamic rubber power bands on brass hooks,
 * and under-barrel hemp tether reel with spinning crank and dynamic tether cord.
 */
export function buildWoodenHarpoonGunRig(maxAnisotropy = 4): HarpoonGunRig {
  const root = new THREE.Group();
  root.name = 'WoodenHarpoonGun_LowPoly';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'WoodenHarpoonGun_FullAssembly';
  root.add(exportRoot);

  // Clean separable roots so Gun Body and Detachable Harpoon Spear can be exported independently!
  const gunBodyRoot = new THREE.Group();
  gunBodyRoot.name = 'HarpoonGun_BodyOnly';
  exportRoot.add(gunBodyRoot);

  const harpoonRoot = new THREE.Group();
  harpoonRoot.name = 'HarpoonSpear_Detachable';
  exportRoot.add(harpoonRoot);

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'HarpoonBlueprintGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];

  const woodTex = createHarpoonWoodTexture(maxAnisotropy);
  const gripTex = createGripWrapTexture(maxAnisotropy);
  const spoolTex = createRopeSpoolTexture(maxAnisotropy);
  disposableTextures.push(woodTex, gripTex, spoolTex);

  const partMaterials: Record<HarpoonPartId, THREE.MeshStandardMaterial[]> = {
    stock: [],
    barrel: [],
    bands: [],
    reel: [],
    harpoon: [],
  };

  const makeMat = (
    partId: HarpoonPartId,
    name: string,
    opts: THREE.MeshStandardMaterialParameters
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      name,
      flatShading: true,
      ...opts,
    });
    partMaterials[partId].push(mat);
    disposableMaterials.push(mat);
    return mat;
  };

  // Part 1: Stock & Forend materials
  const matWoodStock = makeMat('stock', 'Stock_CarvedOak', {
    map: woodTex,
    color: new THREE.Color('#B58357'),
    roughness: 0.72,
    metalness: 0.04,
  });
  const matWoodDark = makeMat('stock', 'Stock_DarkOakTrim', {
    color: new THREE.Color(HARPOON_PALETTE.woodDark),
    roughness: 0.76,
    metalness: 0.04,
  });
  const matGripCloth = makeMat('stock', 'Stock_WrappedGripCloth', {
    map: gripTex,
    color: new THREE.Color('#E3D5B7'),
    roughness: 0.88,
    metalness: 0.02,
  });
  const matButtSteel = makeMat('stock', 'Stock_SteelButtplate', {
    color: new THREE.Color(HARPOON_PALETTE.steelDark),
    roughness: 0.42,
    metalness: 0.72,
  });

  // Part 2: Steel Barrel, Receiver & Clamps materials
  const matBarrelSteel = makeMat('barrel', 'Barrel_BrushedGunmetal', {
    color: new THREE.Color(HARPOON_PALETTE.steelMid),
    roughness: 0.32,
    metalness: 0.82,
  });
  const matBarrelBright = makeMat('barrel', 'Barrel_BrightSteel', {
    color: new THREE.Color(HARPOON_PALETTE.steelLight),
    roughness: 0.24,
    metalness: 0.86,
  });
  const matBarrelDark = makeMat('barrel', 'Barrel_DarkSteel', {
    color: new THREE.Color(HARPOON_PALETTE.steelDark),
    roughness: 0.44,
    metalness: 0.7,
  });
  const matBoreBlack = makeMat('barrel', 'Barrel_HollowBore', {
    color: new THREE.Color('#1B1E22'),
    roughness: 0.9,
    metalness: 0.1,
  });

  // Part 3: Elastic Bands & Brass Hardware materials
  const matBrass = makeMat('bands', 'Bands_AgedBrass', {
    color: new THREE.Color(HARPOON_PALETTE.brassMain),
    roughness: 0.3,
    metalness: 0.84,
  });
  const matBrassBright = makeMat('bands', 'Bands_PolishedBrass', {
    color: new THREE.Color(HARPOON_PALETTE.brassBright),
    roughness: 0.24,
    metalness: 0.88,
  });
  const matRubberBand = makeMat('bands', 'Bands_ElasticRubber', {
    color: new THREE.Color(HARPOON_PALETTE.rubberCharcoal),
    roughness: 0.84,
    metalness: 0.06,
  });

  // Part 4: Tether Reel & Hemp Rope materials
  const matReelSteel = makeMat('reel', 'Reel_GunmetalPlate', {
    color: new THREE.Color(HARPOON_PALETTE.steelMid),
    roughness: 0.32,
    metalness: 0.8,
  });
  const matReelBright = makeMat('reel', 'Reel_SilverBevel', {
    color: new THREE.Color(HARPOON_PALETTE.steelLight),
    roughness: 0.26,
    metalness: 0.84,
  });
  const matReelDark = makeMat('reel', 'Reel_DarkHardware', {
    color: new THREE.Color(HARPOON_PALETTE.steelDark),
    roughness: 0.44,
    metalness: 0.65,
  });
  const matReelBrass = makeMat('reel', 'Reel_BrassEyelet', {
    color: new THREE.Color(HARPOON_PALETTE.brassMain),
    roughness: 0.3,
    metalness: 0.84,
  });
  const matRopeSpool = makeMat('reel', 'Reel_WoundHempSpool', {
    map: spoolTex,
    color: new THREE.Color('#EAE0C8'),
    roughness: 0.86,
    metalness: 0.02,
  });
  const matTetherRope = makeMat('reel', 'Reel_TetherRope', {
    color: new THREE.Color(HARPOON_PALETTE.ropeTan),
    roughness: 0.88,
    metalness: 0.02,
  });

  // Part 5: Detachable Harpoon Spear materials
  const matHarpoonShaft = makeMat('harpoon', 'Harpoon_SteelShaft', {
    color: new THREE.Color('#8E99A3'),
    roughness: 0.26,
    metalness: 0.88,
  });
  const matHarpoonBlade = makeMat('harpoon', 'Harpoon_ForgedSpearhead', {
    color: new THREE.Color(HARPOON_PALETTE.steelLight),
    roughness: 0.2,
    metalness: 0.92,
  });
  const matHarpoonDark = makeMat('harpoon', 'Harpoon_NotchedCollar', {
    color: new THREE.Color(HARPOON_PALETTE.steelDark),
    roughness: 0.36,
    metalness: 0.78,
  });
  const matHarpoonBrass = makeMat('harpoon', 'Harpoon_TetherRing', {
    color: new THREE.Color(HARPOON_PALETTE.brassMain),
    roughness: 0.28,
    metalness: 0.86,
  });

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x24201c,
    transparent: true,
    opacity: 0.44,
  });
  disposableMaterials.push(edgeMaterial);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.12,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.58,
  });
  disposableMaterials.push(guideLineMat);

  const detachGuideMat = new THREE.LineDashedMaterial({
    color: 0x0ea5a4,
    dashSize: 0.12,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.75,
  });
  disposableMaterials.push(detachGuideMat);

  let partCount = 0;
  let triangleCount = 0;
  let harpoonTriangles = 0;

  const addMesh = (
    parent: THREE.Object3D,
    partId: HarpoonPartId,
    geo: THREE.BufferGeometry,
    mat: THREE.MeshStandardMaterial,
    name: string,
    pos?: [number, number, number],
    rot?: [number, number, number],
    edgeThreshold = 26,
    skipEdge = false
  ): THREE.Mesh => {
    disposableGeometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.userData = { partId };
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (!skipEdge) {
      const eGeo = new THREE.EdgesGeometry(geo, edgeThreshold);
      disposableGeometries.push(eGeo);
      const eSeg = new THREE.LineSegments(eGeo, edgeMaterial);
      eSeg.name = `${name}_Edges`;
      eSeg.userData = { isEdgeOverlay: true };
      eSeg.visible = true;
      mesh.add(eSeg);
      edgeMeshes.push(eSeg);
    }

    const idx = geo.index;
    const tris = idx
      ? Math.round(idx.count / 3)
      : Math.round(geo.attributes.position.count / 3);
    partCount += 1;
    triangleCount += tris;
    if (partId === 'harpoon') harpoonTriangles += tris;
    return mesh;
  };

  /** Helper to extrude a 2D YZ side-profile centered cleanly on X = 0 */
  const extrudeSideProfile = (
    pointsYZ: Array<[number, number]>,
    thicknessX: number,
    bevel = 0.018
  ): THREE.ExtrudeGeometry => {
    const shape = new THREE.Shape();
    pointsYZ.forEach(([z, y], idx) => {
      if (idx === 0) shape.moveTo(z, y);
      else shape.lineTo(z, y);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thicknessX,
      bevelEnabled: bevel > 0,
      bevelSegments: 1,
      steps: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    // ExtrudeGeometry extrudes along +Z with shape in XY.
    // We drew shape with x=Z_world, y=Y_world -> rotateY(-PI/2) maps shape +X -> +Z, extrude +Z -> -X!
    geo.translate(0, 0, -thicknessX / 2);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  };

  // ===========================================================================
  // COORDINATE SYSTEM (Matching all 4 Reference Sheet Views!)
  //   +Y = Up toward Muzzle & Harpoon Tip (standing upright on buttplate y = 0!)
  //   +Z = Underside / Front (Wooden Forend, Reel, Trigger, Wrapped Pistol Grip)
  //   -Z = Top Spine / Back (Steel Barrel, Receiver Back, Rear Sight)
  //   +X = Right Side (Reel Crank Arm projects +X in Front View, faces viewer in Side View!)
  // ===========================================================================

  // ===========================================================================
  // PART 1: CARVED WOODEN STOCK, FOREND BEAM & WRAPPED PISTOL GRIP
  // ===========================================================================
  const stockGroup = new THREE.Group();
  stockGroup.name = 'Part1_CarvedWoodenStock';
  gunBodyRoot.add(stockGroup);

  // 1A. Carved Rifle Buttstock (Extruded beveled side silhouette matching Side View!)
  const buttStockGeo = extrudeSideProfile(
    [
      [-0.36, 0.14], // Rear heel bottom
      [0.24, 0.08],  // Front toe bottom
      [0.14, 0.72],  // Lower grip neck
      [0.22, 1.38],  // Receiver wrist front
      [-0.18, 1.48], // Receiver wrist rear
      [-0.24, 0.95], // Comb taper
    ],
    0.26,
    0.022
  );
  addMesh(stockGroup, 'stock', buttStockGeo, matWoodStock, 'Stock_CarvedButt');

  // Heavy Metallic Buttplate capping bottom of stock + 2 mounting bolts
  const buttPlateGeo = extrudeSideProfile(
    [
      [-0.38, 0.06],
      [0.26, 0.0],
      [0.24, 0.1],
      [-0.36, 0.16],
    ],
    0.29,
    0.015
  );
  addMesh(stockGroup, 'stock', buttPlateGeo, matButtSteel, 'Stock_SteelButtplate');

  // Rear Sling Swivel Bracket & Metal Loop on front toe of stock (clearly visible in Side & 3/4 views!)
  addMesh(
    stockGroup,
    'stock',
    new THREE.BoxGeometry(0.11, 0.14, 0.11),
    matButtSteel,
    'Stock_SlingMount',
    [0, 0.34, 0.24],
    [-0.24, 0, 0]
  );
  addMesh(
    stockGroup,
    'stock',
    new THREE.TorusGeometry(0.068, 0.02, 5, 8),
    matButtSteel,
    'Stock_SlingLoop',
    [0, 0.32, 0.31],
    [0, Math.PI / 2, 0]
  );

  // 1B. Angled Pistol Grip + 6 Overlapping Wrapped Tan Cloth Grip Bands
  const gripPivot = new THREE.Group();
  gripPivot.name = 'Stock_PistolGripGroup';
  gripPivot.position.set(0, 1.38, 0.18);
  gripPivot.rotation.x = 0.88; // Angles cleanly forward-downward matching Side & 3/4 views!
  stockGroup.add(gripPivot);

  // Carved wooden grip core & dark pommel cap
  addMesh(
    gripPivot,
    'stock',
    new THREE.BoxGeometry(0.21, 0.78, 0.23),
    matWoodStock,
    'Grip_OakCore',
    [0, -0.36, 0]
  );
  addMesh(
    gripPivot,
    'stock',
    new THREE.BoxGeometry(0.24, 0.11, 0.27),
    matWoodDark,
    'Grip_PommelCap',
    [0, -0.78, 0]
  );

  // 6 Overlapping tilted tan bandage/rope wraps on the pistol grip
  for (let i = 0; i < 6; i++) {
    const tilt = i % 2 === 0 ? 0.09 : -0.08;
    addMesh(
      gripPivot,
      'stock',
      new THREE.BoxGeometry(0.242, 0.098, 0.262),
      matGripCloth,
      `Grip_ClothWrap_${i + 1}`,
      [0, -0.14 - i * 0.102, 0],
      [tilt, 0, tilt * 0.65]
    );
  }

  // 1C. Long Beveled Wooden Forend Chassis running parallel beneath the steel barrel (y: 1.85 .. 4.75)
  const forendGeo = extrudeSideProfile(
    [
      [0.02, 1.84],
      [0.27, 1.84],
      [0.24, 4.76],
      [0.03, 4.76],
    ],
    0.26,
    0.022
  );
  addMesh(stockGroup, 'stock', forendGeo, matWoodStock, 'Forend_OakChassis');

  // Subtle dark oak muzzle tip trim block right above upper clamp
  addMesh(
    stockGroup,
    'stock',
    new THREE.BoxGeometry(0.25, 0.12, 0.24),
    matWoodDark,
    'Forend_MuzzleCapWood',
    [0, 4.82, 0.13]
  );

  // ===========================================================================
  // PART 2: HEAVY STEEL RECEIVER, TRIGGER, HOLLOW BARREL & DUAL CLAMP YOKES
  // ===========================================================================
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'Part2_SteelBarrelAndReceiver';
  gunBodyRoot.add(barrelGroup);

  // 2A. Detailed Beveled Steel Receiver Casing (y: 1.32 .. 2.38)
  const receiverGeo = extrudeSideProfile(
    [
      [-0.31, 1.48],
      [-0.22, 1.34],
      [0.23, 1.34],
      [0.28, 1.88],
      [0.14, 2.38],
      [-0.25, 2.34],
      [-0.32, 1.92],
    ],
    0.31,
    0.02
  );
  addMesh(barrelGroup, 'barrel', receiverGeo, matBarrelSteel, 'Receiver_MainHousing');

  // Side armored cheek plates + 6 mechanical steel rivets on Left & Right receiver flanks
  for (const side of [-1, 1] as const) {
    const tag = side === 1 ? 'R' : 'L';
    addMesh(
      barrelGroup,
      'barrel',
      new THREE.BoxGeometry(0.035, 0.62, 0.38),
      matBarrelDark,
      `Receiver_SidePlate_${tag}`,
      [side * 0.175, 1.78, -0.02]
    );

    const rivetCoords: Array<[number, number]> = [
      [1.46, -0.14],
      [1.46, 0.11],
      [1.76, 0.14],
      [2.12, -0.11],
    ];
    rivetCoords.forEach(([ry, rz], idx) => {
      addMesh(
        barrelGroup,
        'barrel',
        new THREE.CylinderGeometry(0.026, 0.026, 0.04, 6),
        matBarrelBright,
        `Receiver_Rivet_${tag}_${idx + 1}`,
        [side * 0.195, ry, rz],
        [0, 0, Math.PI / 2],
        34,
        true
      );
    });
  }

  // Rear Iron Sight Crest & Breech Block on Back Spine (-Z)
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.BoxGeometry(0.18, 0.34, 0.14),
    matBarrelDark,
    'Receiver_RearSightBase',
    [0, 1.72, -0.32]
  );
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.BoxGeometry(0.06, 0.14, 0.08),
    matBarrelBright,
    'Receiver_SightPostL',
    [-0.065, 1.76, -0.38]
  );
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.BoxGeometry(0.06, 0.14, 0.08),
    matBarrelBright,
    'Receiver_SightPostR',
    [0.065, 1.76, -0.38]
  );

  // 2B. Faceted Steel Trigger Guard & Articulated Curved Trigger
  const guardTop = new THREE.BoxGeometry(0.09, 0.055, 0.32);
  addMesh(barrelGroup, 'barrel', guardTop, matBarrelDark, 'TriggerGuard_Top', [0, 1.94, 0.35]);
  const guardFront = new THREE.BoxGeometry(0.09, 0.44, 0.06);
  addMesh(barrelGroup, 'barrel', guardFront, matBarrelDark, 'TriggerGuard_Front', [0, 1.72, 0.48], [-0.14, 0, 0]);
  const guardBot = new THREE.BoxGeometry(0.09, 0.055, 0.28);
  addMesh(barrelGroup, 'barrel', guardBot, matBarrelDark, 'TriggerGuard_Bottom', [0, 1.52, 0.36], [0.24, 0, 0]);

  const triggerPivot = new THREE.Group();
  triggerPivot.name = 'Pivot_Trigger';
  triggerPivot.position.set(0, 1.78, 0.25);
  barrelGroup.add(triggerPivot);

  addMesh(
    triggerPivot,
    'barrel',
    new THREE.BoxGeometry(0.055, 0.22, 0.07),
    matBarrelBright,
    'Trigger_Blade',
    [0, -0.09, 0.09],
    [-0.42, 0, 0]
  );

  // 2C. Heavy Octagonal Steel Barrel with HOLLOW Muzzle Bore (visible when Harpoon is detached!)
  // Built from outer octagonal barrel + dark recessed inner bore wall so detaching the harpoon looks authentic!
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.CylinderGeometry(0.145, 0.155, 2.52, 8),
    matBarrelSteel,
    'Barrel_MainOctagonalTube',
    [0, 3.55, -0.11]
  );
  // Top aiming rib running along the -Z barrel spine
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.BoxGeometry(0.075, 2.48, 0.065),
    matBarrelBright,
    'Barrel_TopSpineRib',
    [0, 3.55, -0.255]
  );
  // Muzzle steel rim & deep hollow dark bore opening at y = 4.82
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.TorusGeometry(0.122, 0.032, 6, 8),
    matBarrelBright,
    'Barrel_MuzzleLipRim',
    [0, 4.81, -0.11],
    [Math.PI / 2, 0, 0]
  );
  addMesh(
    barrelGroup,
    'barrel',
    new THREE.CylinderGeometry(0.098, 0.098, 0.12, 8),
    matBoreBlack,
    'Barrel_HollowBoreCavity',
    [0, 4.77, -0.11],
    undefined,
    36,
    true
  );

  // 2D. Mid-Barrel Clamp Yoke (y: 2.98) & Upper Muzzle Clamp Yoke (y: 4.65)
  const buildClampYoke = (namePrefix: string, yPos: number, thicknessY: number, isMuzzle: boolean) => {
    const g = new THREE.Group();
    g.name = `${namePrefix}_Group`;
    g.position.set(0, yPos, 0);
    barrelGroup.add(g);

    // Main wraparound steel strap binding barrel (-Z) and wooden forend (+Z) together
    addMesh(
      g,
      'barrel',
      new THREE.BoxGeometry(0.35, thicknessY, 0.56),
      matBarrelSteel,
      `${namePrefix}_MainCollar`,
      [0, 0, 0.01]
    );
    // Barrel ring reinforcement boss on -Z spine
    addMesh(
      g,
      'barrel',
      new THREE.CylinderGeometry(0.178, 0.178, thicknessY + 0.04, 8),
      matBarrelBright,
      `${namePrefix}_BarrelRing`,
      [0, 0, -0.11]
    );
    // Side clamping bolts on both flanks
    for (const side of [-1, 1] as const) {
      addMesh(
        g,
        'barrel',
        new THREE.CylinderGeometry(0.035, 0.035, 0.06, 6),
        matBarrelDark,
        `${namePrefix}_ClampBolt_${side === 1 ? 'R' : 'L'}`,
        [side * 0.195, 0, 0.12],
        [0, 0, Math.PI / 2]
      );
      if (isMuzzle) {
        // Protruding heavy side anchor lugs for the twin elastic propulsion bands!
        addMesh(
          g,
          'barrel',
          new THREE.CylinderGeometry(0.056, 0.062, 0.14, 6),
          matBarrelDark,
          `${namePrefix}_BandLug_${side === 1 ? 'R' : 'L'}`,
          [side * 0.24, 0, -0.05],
          [0, 0, Math.PI / 2]
        );
      }
    }
    return g;
  };

  buildClampYoke('Clamp_MidBarrel', 2.96, 0.18, false);
  buildClampYoke('Clamp_MuzzleYoke', 4.66, 0.22, true);

  // ===========================================================================
  // PART 3: TWIN ELASTIC RUBBER POWER BANDS & BRASS CATCH HARDWARE
  // ===========================================================================
  const bandsGroup = new THREE.Group();
  bandsGroup.name = 'Part3_PowerBandsAndBrassHooks';
  gunBodyRoot.add(bandsGroup);

  const brassHookLeft = new THREE.Group();
  brassHookLeft.name = 'Pivot_BrassHookLeft';
  brassHookLeft.position.set(-0.24, 1.72, -0.08);
  bandsGroup.add(brassHookLeft);

  const brassHookRight = new THREE.Group();
  brassHookRight.name = 'Pivot_BrassHookRight';
  brassHookRight.position.set(0.24, 1.72, -0.08);
  bandsGroup.add(brassHookRight);

  const bandAnchorsRear: THREE.Object3D[] = [];
  const bandAnchorsFront: THREE.Object3D[] = [];

  for (const [side, hookPivot] of [
    [-1, brassHookLeft],
    [1, brassHookRight],
  ] as const) {
    const tag = side === 1 ? 'R' : 'L';

    // Brass receiver catch stud & lever arm (clearly visible in Side, Back, and 3/4 views!)
    addMesh(
      hookPivot,
      'bands',
      new THREE.CylinderGeometry(0.062, 0.068, 0.12, 8),
      matBrass,
      `Brass_CatchStud_${tag}`,
      [0, 0, 0],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      hookPivot,
      'bands',
      new THREE.CylinderGeometry(0.042, 0.042, 0.06, 6),
      matBrassBright,
      `Brass_CatchCap_${tag}`,
      [side * 0.075, 0, 0],
      [0, 0, Math.PI / 2]
    );
    // Brass catch yoke loop
    addMesh(
      hookPivot,
      'bands',
      new THREE.BoxGeometry(0.05, 0.2, 0.07),
      matBrass,
      `Brass_CatchLever_${tag}`,
      [side * 0.04, 0.1, 0]
    );

    const rearAnchor = new THREE.Object3D();
    rearAnchor.position.set(side * 0.06, 0.16, 0);
    hookPivot.add(rearAnchor);
    bandAnchorsRear.push(rearAnchor);

    // Front brass muzzle band pin
    addMesh(
      bandsGroup,
      'bands',
      new THREE.CylinderGeometry(0.044, 0.044, 0.08, 6),
      matBrassBright,
      `Brass_MuzzlePin_${tag}`,
      [side * 0.31, 4.66, -0.05],
      [0, 0, Math.PI / 2]
    );

    const frontAnchor = new THREE.Object3D();
    frontAnchor.position.set(side * 0.3, 4.66, -0.05);
    bandsGroup.add(frontAnchor);
    bandAnchorsFront.push(frontAnchor);
  }

  // Twin dynamic dark rubber propulsion bands (Left & Right)
  const rubberBandMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const tag = i === 1 ? 'R' : 'L';
    const bandMesh = addMesh(
      bandsGroup,
      'bands',
      new THREE.CylinderGeometry(0.036, 0.036, 1, 6),
      matRubberBand,
      `PowerBand_Rubber_${tag}`,
      [0, 0, 0],
      undefined,
      36,
      true
    );
    rubberBandMeshes.push(bandMesh);
  }

  // ===========================================================================
  // PART 4: UNDER-BARREL TETHER REEL, SPINNING CRANK & DYNAMIC HEMP CORD
  // ===========================================================================
  const reelGroup = new THREE.Group();
  reelGroup.name = 'Part4_TetherReelAndCord';
  reelGroup.position.set(0, 2.38, 0.56);
  gunBodyRoot.add(reelGroup);

  // Heavy Swept Steel Mounting Yoke bolting reel to forend beam
  addMesh(
    reelGroup,
    'reel',
    new THREE.BoxGeometry(0.2, 0.24, 0.36),
    matReelDark,
    'Reel_MountStem',
    [0, 0.06, -0.22],
    [0.24, 0, 0]
  );
  addMesh(
    reelGroup,
    'reel',
    new THREE.BoxGeometry(0.36, 0.14, 0.12),
    matReelSteel,
    'Reel_ForendClampFoot',
    [0, 0.1, -0.38]
  );

  // Twin Octagonal Gunmetal Reel Side Plates (Left & Right) + rivets
  for (const side of [-1, 1] as const) {
    const tag = side === 1 ? 'R' : 'L';
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.32, 0.32, 0.08, 8),
      matReelSteel,
      `Reel_DrumPlate_${tag}`,
      [side * 0.21, 0, 0.04],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.24, 0.27, 0.045, 8),
      matReelBright,
      `Reel_DrumBevel_${tag}`,
      [side * 0.26, 0, 0.04],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.085, 0.092, 0.055, 6),
      matReelDark,
      `Reel_HubNut_${tag}`,
      [side * 0.295, 0, 0.04],
      [0, 0, Math.PI / 2]
    );
  }

  // Structural steel tie-bars spanning between drum plates
  addMesh(
    reelGroup,
    'reel',
    new THREE.CylinderGeometry(0.032, 0.032, 0.4, 6),
    matReelDark,
    'Reel_TieBarTop',
    [0, 0.23, -0.04],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    reelGroup,
    'reel',
    new THREE.CylinderGeometry(0.032, 0.032, 0.4, 6),
    matReelDark,
    'Reel_TieBarBottom',
    [0, -0.22, 0.04],
    [0, 0, Math.PI / 2]
  );

  // Rotating Wound Hemp Rope Spool
  const reelSpool = new THREE.Group();
  reelSpool.name = 'Pivot_ReelSpool';
  reelSpool.position.set(0, 0, 0.04);
  reelGroup.add(reelSpool);

  addMesh(
    reelSpool,
    'reel',
    new THREE.CylinderGeometry(0.235, 0.235, 0.34, 10),
    matRopeSpool,
    'Reel_WoundRopeSpool',
    [0, 0, 0],
    [0, 0, Math.PI / 2],
    34
  );

  const spoolLineExitAnchor = new THREE.Object3D();
  spoolLineExitAnchor.position.set(0, 0.22, 0.1);
  reelGroup.add(spoolLineExitAnchor);

  // Articulated Crank Arm & Dark Knob on Right (+X) Side (matching Front, Side, Back, 3/4 views!)
  const reelCrank = new THREE.Group();
  reelCrank.name = 'Pivot_ReelCrank';
  reelCrank.position.set(0.32, 0, 0.04);
  reelGroup.add(reelCrank);

  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.062, 0.062, 0.075, 6),
    matReelBright,
    'Reel_CrankHub',
    [0.02, 0, 0],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    reelCrank,
    'reel',
    new THREE.BoxGeometry(0.052, 0.34, 0.088),
    matReelBright,
    'Reel_CrankLever',
    [0.07, -0.14, 0.05],
    [0.36, 0, 0]
  );
  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.03, 0.03, 0.09, 6),
    matReelSteel,
    'Reel_CrankPin',
    [0.12, -0.27, 0.11],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.074, 0.06, 0.21, 7),
    matReelDark,
    'Reel_CrankKnob',
    [0.23, -0.27, 0.11],
    [0, 0, Math.PI / 2]
  );

  // Front Brass Tether Eyelet & Braided Hemp Knot mounted on upper wooden forend (y: 4.35, z: 0.32)
  const eyeletGroup = new THREE.Group();
  eyeletGroup.name = 'Reel_FrontBrassEyelet';
  eyeletGroup.position.set(0, 4.34, 0.28);
  gunBodyRoot.add(eyeletGroup);

  addMesh(
    eyeletGroup,
    'reel',
    new THREE.CylinderGeometry(0.048, 0.054, 0.09, 6),
    matReelBrass,
    'Eyelet_BrassBase',
    [0, 0, -0.02],
    [Math.PI / 2, 0, 0]
  );
  addMesh(
    eyeletGroup,
    'reel',
    new THREE.TorusGeometry(0.072, 0.022, 5, 8),
    matReelBrass,
    'Eyelet_BrassRing',
    [0, 0, 0.055],
    [0, Math.PI / 2, 0]
  );
  // Sculpted 3D braided rope knot wrapping the brass eyelet (clearly visible in Front & 3/4 views!)
  addMesh(
    eyeletGroup,
    'reel',
    new THREE.TorusGeometry(0.048, 0.024, 5, 7),
    matTetherRope,
    'Eyelet_HempKnotLoop',
    [0, -0.055, 0.07],
    [0.25, 0, 0]
  );
  addMesh(
    eyeletGroup,
    'reel',
    new THREE.CylinderGeometry(0.04, 0.036, 0.095, 6),
    matTetherRope,
    'Eyelet_HempKnotWrap',
    [0, -0.11, 0.08]
  );

  const forendEyeletAnchor = new THREE.Object3D();
  forendEyeletAnchor.position.set(0, -0.14, 0.08);
  eyeletGroup.add(forendEyeletAnchor);

  const forendUpperExitAnchor = new THREE.Object3D();
  forendUpperExitAnchor.position.set(0, 0.02, 0.08);
  eyeletGroup.add(forendUpperExitAnchor);

  // Dynamic Hemp Tether Cord (Span 1: Reel Spool -> Brass Eyelet; Span 2: Brass Eyelet -> Harpoon Spear when launched!)
  const tetherLowerMesh = addMesh(
    gunBodyRoot,
    'reel',
    new THREE.CylinderGeometry(0.02, 0.02, 1, 5),
    matTetherRope,
    'Tether_SpoolToEyeletCord',
    [0, 0, 0],
    undefined,
    40,
    true
  );

  const tetherUpperMesh = addMesh(
    exportRoot,
    'reel',
    new THREE.CylinderGeometry(0.018, 0.018, 1, 5),
    matTetherRope,
    'Tether_EyeletToHarpoonCord',
    [0, 0, 0],
    undefined,
    40,
    true
  );

  // ===========================================================================
  // PART 5: DETACHABLE BARBED STEEL HARPOON SPEAR (100% Standalone Removable Assembly!)
  // ===========================================================================
  // Local origin of harpoonRoot is the muzzle collar seating line!
  // Loaded position seats the harpoon shaft deeply inside the steel barrel bore (-Z = -0.11, Y = 4.82)
  const harpoonLoadedPos = new THREE.Vector3(0, 4.82, -0.11);
  const harpoonDetachedPos = new THREE.Vector3(1.15, 3.65, -0.11);
  harpoonRoot.position.copy(harpoonLoadedPos);

  // 5A. Long Machined Steel Harpoon Shaft (extends down into the barrel bore when loaded, fully revealed when detached!)
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.056, 0.056, 2.75, 8),
    matHarpoonShaft,
    'Harpoon_MainSteelShaft',
    [0, -0.78, 0]
  );

  // Machined Tail Trigger-Catch Collar & Twin Latch Notches (exposed dramatically when detached!)
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.068, 0.068, 0.14, 8),
    matHarpoonDark,
    'Harpoon_TailCatchCollar',
    [0, -2.14, 0]
  );
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.044, 0.064, 0.12, 8),
    matHarpoonDark,
    'Harpoon_TailConicalCap',
    [0, -2.26, 0]
  );
  // Twin machined mid-shaft catch rings
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.068, 0.068, 0.075, 8),
    matHarpoonDark,
    'Harpoon_NotchRing1',
    [0, -1.62, 0]
  );
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.068, 0.068, 0.075, 8),
    matHarpoonDark,
    'Harpoon_NotchRing2',
    [0, -0.52, 0]
  );

  // Brass Sliding Tether Collar & Eye Ring on upper harpoon shaft
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.072, 0.072, 0.09, 8),
    matHarpoonBrass,
    'Harpoon_TetherCollar',
    [0, 0.24, 0]
  );
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.TorusGeometry(0.052, 0.017, 5, 8),
    matHarpoonBrass,
    'Harpoon_TetherEyeRing',
    [0, 0.24, 0.095],
    [0, Math.PI / 2, 0]
  );

  const harpoonTetherAnchor = new THREE.Object3D();
  harpoonTetherAnchor.position.set(0, 0.24, 0.13);
  harpoonRoot.add(harpoonTetherAnchor);

  // 5B. Forged Multi-Faceted Barbed Steel Spearhead (y: 0.56 .. 1.48 above muzzle!)
  // Spearhead socket ferrule
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.CylinderGeometry(0.084, 0.066, 0.18, 8),
    matHarpoonDark,
    'Harpoon_HeadSocket',
    [0, 0.64, 0]
  );

  // Central razor-sharp 4-faceted diamond spear tip
  addMesh(
    harpoonRoot,
    'harpoon',
    new THREE.ConeGeometry(0.115, 0.78, 4),
    matHarpoonBlade,
    'Harpoon_SpearTipCore',
    [0, 1.09, 0],
    [0, Math.PI / 4, 0]
  );

  // Swept-back forged steel barb blade (extruded flat barbed arrowhead silhouette visible from Side & 3/4!)
  const barbGeo = extrudeSideProfile(
    [
      [0.0, 1.48],   // Razor tip apex
      [0.24, 0.68],  // Front barb sharp hook tip (+Z)
      [0.08, 0.84],  // Inner notch front
      [0.06, 0.62],  // Collar base front
      [-0.06, 0.62], // Collar base back
      [-0.08, 0.84], // Inner notch back
      [-0.24, 0.68], // Rear barb sharp hook tip (-Z)
    ],
    0.055,
    0.014
  );
  addMesh(harpoonRoot, 'harpoon', barbGeo, matHarpoonBlade, 'Harpoon_PrimaryBarbBlades');

  // Cross-axis secondary stabilizing barb fins (visible cleanly in Front & Back views!)
  const crossBarbGeo = extrudeSideProfile(
    [
      [0.0, 1.44],
      [0.14, 0.78],
      [0.05, 0.88],
      [-0.05, 0.88],
      [-0.14, 0.78],
    ],
    0.042,
    0.01
  );
  crossBarbGeo.rotateY(Math.PI / 2);
  addMesh(harpoonRoot, 'harpoon', crossBarbGeo, matHarpoonShaft, 'Harpoon_CrossStabilizerBarbs');

  // Dashed teal blueprint guide line showing the detach vector when harpoon is detached!
  const detachGuideGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
  ]);
  disposableGeometries.push(detachGuideGeo);
  const detachGuideLine = new THREE.Line(detachGuideGeo, detachGuideMat);
  detachGuideLine.visible = false;
  guideLinesGroup.add(detachGuideLine);

  // ===========================================================================
  // DYNAMIC POWER BANDS & HEMP TETHER CORD UPDATER (Zero GC)
  // ===========================================================================
  const updateDynamicCables = (bandSlideFactor: number, tetherConnected: boolean) => {
    exportRoot.updateMatrixWorld(true);
    _invRoot.copy(gunBodyRoot.matrixWorld).invert();

    // 1. Update Twin Elastic Rubber Power Bands
    for (let i = 0; i < 2; i++) {
      bandAnchorsFront[i].getWorldPosition(_vA).applyMatrix4(_invRoot);
      bandAnchorsRear[i].getWorldPosition(_vB).applyMatrix4(_invRoot);
      // When firing (bandSlideFactor > 0), bands snap forward toward the muzzle!
      if (bandSlideFactor > 0.001) {
        _vB.lerp(_vA, bandSlideFactor * 0.72);
      }
      orientCylinderBetween(rubberBandMeshes[i], _vA, _vB);
    }

    // 2. Update Lower Hemp Tether Cord (Reel Spool -> Front Brass Eyelet)
    spoolLineExitAnchor.getWorldPosition(_vA).applyMatrix4(_invRoot);
    forendEyeletAnchor.getWorldPosition(_vB).applyMatrix4(_invRoot);
    orientCylinderBetween(tetherLowerMesh, _vA, _vB);

    // 3. Update Upper Tether Cord (Front Brass Eyelet -> Detachable Harpoon Ring when connected)
    tetherUpperMesh.visible = tetherConnected;
    if (tetherConnected) {
      _invRoot.copy(exportRoot.matrixWorld).invert();
      forendUpperExitAnchor.getWorldPosition(_vA).applyMatrix4(_invRoot);
      harpoonTetherAnchor.getWorldPosition(_vB).applyMatrix4(_invRoot);
      orientCylinderBetween(tetherUpperMesh, _vA, _vB);
    }
  };

  // Run initial cable threading
  updateDynamicCables(0, true);

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: HarpoonExplodable[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: HarpoonPartId,
    delta: [number, number, number],
    addGuide = true
  ) => {
    const restPos = object.position.clone();
    const explodeDelta = new THREE.Vector3(delta[0], delta[1], delta[2]);
    let guideLine: THREE.Line | undefined;
    if (addGuide) {
      const lGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 0),
      ]);
      disposableGeometries.push(lGeo);
      guideLine = new THREE.Line(lGeo, guideLineMat);
      guideLine.visible = false;
      guideLinesGroup.add(guideLine);
    }
    explodables.push({ object, partId, restPos, explodeDelta, guideLine });
  };

  // Clean architectural exploded offsets for Gun Body parts (Harpoon handles its own detach + explode!)
  registerExplodable(stockGroup, 'stock', [0, -0.45, 0.35], true);
  registerExplodable(barrelGroup, 'barrel', [0, 0.35, -0.55], true);
  registerExplodable(bandsGroup, 'bands', [0, 0.15, -0.95], true);
  registerExplodable(reelGroup, 'reel', [0, -0.05, 0.95], true);

  // Rest buttplate cleanly at y = 0.02 above the studio floor
  exportRoot.position.set(0, 0.02, 0);

  return {
    root,
    exportRoot,
    gunBodyRoot,
    harpoonRoot,
    pivots: {
      trigger: triggerPivot,
      reelSpool,
      reelCrank,
      brassHookLeft,
      brassHookRight,
      harpoonLoadedPos,
      harpoonDetachedPos,
    },
    updateDynamicCables,
    explodables,
    guideLinesGroup,
    detachGuideLine,
    edgeMeshes,
    partMaterials,
    stats: {
      partCount,
      triangleCount,
      harpoonTriangles,
    },
    dispose: () => {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
