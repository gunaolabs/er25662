import * as THREE from 'three';
import { ROD_PALETTE, type RodMeshStats, type RodPartId } from './types';

export interface RodExplodable {
  object: THREE.Object3D;
  partId: RodPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface RodShaftSegment {
  pivot: THREE.Group;
  restRotX: number;
  flexWeight: number;
}

export interface FishingRodRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  pivots: {
    rodRoot: THREE.Group;
    shaftSegments: RodShaftSegment[];
    reelSpool: THREE.Group;
    reelCrank: THREE.Group;
    lineAnchors: THREE.Object3D[];
    spoolAnchor: THREE.Object3D;
  };
  /** Updates the low-poly fishing line segments so they stay taut through every guide ring as the rod flexes */
  updateFishingLine: () => void;
  explodables: RodExplodable[];
  guideLinesGroup: THREE.Group;
  edgeMeshes: THREE.LineSegments[];
  partMaterials: Record<RodPartId, THREE.MeshStandardMaterial[]>;
  stats: RodMeshStats;
  dispose: () => void;
}

/** Stylized crisp low-poly oak wood grain CanvasTexture */
function createStylizedWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = ROD_PALETTE.woodMain;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical stylized wood grain bands (low-poly game asset aesthetic)
  const stripes = [
    { x: 0, w: 12, col: '#7F502D' },
    { x: 18, w: 10, col: '#9B683F' },
    { x: 36, w: 16, col: '#7B4C2A' },
    { x: 60, w: 12, col: '#A06D43' },
    { x: 80, w: 18, col: '#7E502D' },
    { x: 106, w: 12, col: '#99663D' },
  ];
  for (const s of stripes) {
    ctx.fillStyle = s.col;
    ctx.fillRect(s.x, 0, s.w, h);
  }

  // Soft darker grain streak lines
  ctx.fillStyle = 'rgba(72, 40, 18, 0.22)';
  for (let i = 0; i < 16; i++) {
    const sx = (i * 19 + 5) % w;
    const sy = (i * 37) % (h - 60);
    ctx.fillRect(sx, sy, 3, 46 + (i % 3) * 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Stylized cloth/rope grip texture for wrapped handle */
function createWrappedGripTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = ROD_PALETTE.gripTan;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven fabric diagonal grain
  ctx.fillStyle = 'rgba(138, 114, 78, 0.2)';
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(0, y, w, 2);
  }
  ctx.fillStyle = 'rgba(244, 236, 214, 0.18)';
  for (let y = 3; y < h; y += 8) {
    ctx.fillRect(0, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Wound cream fishing line texture for the reel spool */
function createSpoolLineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = ROD_PALETTE.lineCream;
  ctx.fillRect(0, 0, w, h);

  // Crisp parallel wound cord grooves around the spool drum
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#CFC09E' : '#EFE7D4';
    ctx.fillRect(0, y, w, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

// Reusable vectors for zero-GC dynamic line updates
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _invRoot = new THREE.Matrix4();

/**
 * Builds the Roblox-style low-poly Wooden Fishing Rod matching all 4 reference views:
 * wrapped grip + butt cap, curved tapered wooden shaft, metallic baitcaster reel with
 * spooled twine & crank, 4 ferrule guide rings, and dynamically threaded fishing line.
 */
export function buildWoodenFishingRodRig(maxAnisotropy = 4): FishingRodRig {
  const root = new THREE.Group();
  root.name = 'WoodenFishingRod_LowPoly';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'WoodenFishingRod_Mesh';
  root.add(exportRoot);

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'RodBlueprintGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];

  const woodTex = createStylizedWoodTexture(maxAnisotropy);
  const gripTex = createWrappedGripTexture(maxAnisotropy);
  const spoolTex = createSpoolLineTexture(maxAnisotropy);
  disposableTextures.push(woodTex, gripTex, spoolTex);

  const partMaterials: Record<RodPartId, THREE.MeshStandardMaterial[]> = {
    handle: [],
    shaft: [],
    reel: [],
    guides: [],
    line: [],
  };

  const makeMat = (
    partId: RodPartId,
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

  // Part 1: Handle & Butt Cap materials
  const matWoodButt = makeMat('handle', 'Handle_OakPommel', {
    map: woodTex,
    color: new THREE.Color('#8E603A'),
    roughness: 0.72,
    metalness: 0.04,
  });
  const matGripWrap = makeMat('handle', 'Handle_WrappedGrip', {
    map: gripTex,
    color: new THREE.Color('#E3D5B7'),
    roughness: 0.86,
    metalness: 0.02,
  });
  const matGripSeam = makeMat('handle', 'Handle_GripCore', {
    color: new THREE.Color(ROD_PALETTE.gripShadow),
    roughness: 0.9,
    metalness: 0.02,
  });
  const matHandleFerrule = makeMat('handle', 'Handle_SteelFerrule', {
    color: new THREE.Color(ROD_PALETTE.steelMid),
    roughness: 0.34,
    metalness: 0.76,
  });

  // Part 2: Curved Wooden Shaft materials
  const matShaftWood = makeMat('shaft', 'Shaft_OakWood', {
    map: woodTex,
    color: new THREE.Color('#B58152'),
    roughness: 0.68,
    metalness: 0.04,
  });
  const matShaftTip = makeMat('shaft', 'Shaft_TipWood', {
    color: new THREE.Color(ROD_PALETTE.woodDark),
    roughness: 0.72,
    metalness: 0.04,
  });

  // Part 3: Metallic Reel materials
  const matReelPlate = makeMat('reel', 'Reel_BrushedSteel', {
    color: new THREE.Color(ROD_PALETTE.steelMid),
    roughness: 0.32,
    metalness: 0.8,
  });
  const matReelBright = makeMat('reel', 'Reel_SilverBevel', {
    color: new THREE.Color(ROD_PALETTE.steelLight),
    roughness: 0.25,
    metalness: 0.84,
  });
  const matReelDark = makeMat('reel', 'Reel_DarkSteel', {
    color: new THREE.Color(ROD_PALETTE.steelDark),
    roughness: 0.42,
    metalness: 0.65,
  });
  const matReelSpool = makeMat('reel', 'Reel_SpoolLine', {
    map: spoolTex,
    color: new THREE.Color('#EFE6D2'),
    roughness: 0.82,
    metalness: 0.02,
  });

  // Part 4: Guide Rings & Collars materials
  const matGuideCollar = makeMat('guides', 'Guide_SteelBand', {
    color: new THREE.Color(ROD_PALETTE.steelMid),
    roughness: 0.3,
    metalness: 0.82,
  });
  const matGuideEyelet = makeMat('guides', 'Guide_SilverRing', {
    color: new THREE.Color(ROD_PALETTE.steelLight),
    roughness: 0.24,
    metalness: 0.86,
  });

  // Part 5: Dynamic Fishing Line material
  const matLine = makeMat('line', 'Line_FishingTwine', {
    color: new THREE.Color(ROD_PALETTE.lineBright),
    roughness: 0.65,
    metalness: 0.04,
  });

  // Crisp low-poly stylized outline edge material (matching reference sheet ink lines)
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x2a241f,
    transparent: true,
    opacity: 0.44,
  });
  disposableMaterials.push(edgeMaterial);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.12,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.56,
  });
  disposableMaterials.push(guideLineMat);

  let partCount = 0;
  let triangleCount = 0;

  const addMesh = (
    parent: THREE.Object3D,
    partId: RodPartId,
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

    partCount += 1;
    const idx = geo.index;
    triangleCount += idx ? Math.round(idx.count / 3) : Math.round(geo.attributes.position.count / 3);
    return mesh;
  };

  // ===========================================================================
  // ROOT ROD CONTAINER (Bottom butt cap rests cleanly at y = 0.02!)
  // ===========================================================================
  const rodRoot = new THREE.Group();
  rodRoot.name = 'Rod_AssemblyRoot';
  exportRoot.add(rodRoot);

  // ===========================================================================
  // PART 1: WRAPPED HANDLE & WOODEN BUTT CAP (y: 0.0 .. 1.92)
  // ===========================================================================
  const handleGroup = new THREE.Group();
  handleGroup.name = 'Part1_WrappedHandle';
  rodRoot.add(handleGroup);

  // Chunky octagonal wooden butt pommel cap (y: 0.02 .. 0.24)
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.185, 0.165, 0.22, 8),
    matWoodButt,
    'Handle_ButtCap',
    [0, 0.13, 0]
  );
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.16, 0.185, 0.05, 8),
    matWoodButt,
    'Handle_ButtCapTopBevel',
    [0, 0.265, 0]
  );

  // Inner grip core cylinder (y: 0.28 .. 1.18)
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.132, 0.145, 0.9, 8),
    matGripSeam,
    'Handle_GripCore',
    [0, 0.73, 0],
    undefined,
    30,
    true
  );

  // 7 Overlapping slanted cloth/rope bandage wraps (iconic wrapped grip from sheet!)
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const rTop = THREE.MathUtils.lerp(0.156, 0.142, t);
    const rBot = rTop + 0.004;
    const yPos = 0.34 + i * 0.125;
    const tilt = i % 2 === 0 ? 0.08 : -0.07;
    addMesh(
      handleGroup,
      'handle',
      new THREE.CylinderGeometry(rTop, rBot, 0.115, 8),
      matGripWrap,
      `Handle_WrapBand_${i + 1}`,
      [0, yPos, 0],
      [tilt, (i * Math.PI) / 8, tilt * 0.6],
      28
    );
  }

  // Lower metallic ferrule collar above grip (y: 1.21)
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.168, 0.168, 0.13, 8),
    matHandleFerrule,
    'Handle_LowerReelFerrule',
    [0, 1.22, 0]
  );

  // Wooden reel-seat shaft section between lower & upper ferrules (y: 1.28 .. 2.02)
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.128, 0.138, 0.76, 8),
    matWoodButt,
    'Handle_ReelSeatWood',
    [0, 1.66, 0]
  );

  // Upper metallic ferrule collar above reel seat (y: 2.06)
  addMesh(
    handleGroup,
    'handle',
    new THREE.CylinderGeometry(0.158, 0.162, 0.13, 8),
    matHandleFerrule,
    'Handle_UpperReelFerrule',
    [0, 2.06, 0]
  );

  // ===========================================================================
  // PART 3: METALLIC BAITCASTER / CONVENTIONAL REEL (mounted on +Z front of reel seat!)
  // ===========================================================================
  const reelGroup = new THREE.Group();
  reelGroup.name = 'Part3_MetallicReel';
  // Positioned right between the two ferrules on the +Z front side
  reelGroup.position.set(0, 1.66, 0.27);
  rodRoot.add(reelGroup);

  // Steel Mounting Bracket clamping reel to wooden reel seat
  addMesh(
    reelGroup,
    'reel',
    new THREE.BoxGeometry(0.14, 0.24, 0.24),
    matReelDark,
    'Reel_MountBracket',
    [0, 0, -0.14]
  );
  addMesh(
    reelGroup,
    'reel',
    new THREE.BoxGeometry(0.24, 0.1, 0.1),
    matReelPlate,
    'Reel_MountClamp',
    [0, 0, -0.22]
  );

  // Twin Octagonal Brushed-Steel Reel Side Drum Plates (Left -X and Right +X)
  for (const side of [-1, 1] as const) {
    const tag = side === 1 ? 'Right' : 'Left';
    // Outer chunky octagonal drum wall (oriented along X axle -> rotate Z by 90°)
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.32, 0.32, 0.085, 8),
      matReelPlate,
      `Reel_DrumPlate_${tag}`,
      [side * 0.225, 0, 0.08],
      [0, 0, Math.PI / 2]
    );
    // Raised bevel rim cap
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.245, 0.275, 0.045, 8),
      matReelBright,
      `Reel_DrumBevel_${tag}`,
      [side * 0.275, 0, 0.08],
      [0, 0, Math.PI / 2]
    );
    // Center axle hub nut
    addMesh(
      reelGroup,
      'reel',
      new THREE.CylinderGeometry(0.085, 0.095, 0.06, 6),
      matReelDark,
      `Reel_AxleCap_${tag}`,
      [side * 0.315, 0, 0.08],
      [0, 0, Math.PI / 2]
    );
  }

  // Structural steel crossbars bridging left & right drum plates
  addMesh(
    reelGroup,
    'reel',
    new THREE.CylinderGeometry(0.036, 0.036, 0.42, 6),
    matReelDark,
    'Reel_CrossbarTop',
    [0, 0.23, -0.02],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    reelGroup,
    'reel',
    new THREE.CylinderGeometry(0.036, 0.036, 0.42, 6),
    matReelDark,
    'Reel_CrossbarBottom',
    [0, -0.23, 0.04],
    [0, 0, Math.PI / 2]
  );

  // Spinning Cream Fishing-Line Spool Drum centered between plates
  const reelSpool = new THREE.Group();
  reelSpool.name = 'Pivot_ReelSpool';
  reelSpool.position.set(0, 0, 0.08);
  reelGroup.add(reelSpool);

  addMesh(
    reelSpool,
    'reel',
    new THREE.CylinderGeometry(0.235, 0.235, 0.36, 10),
    matReelSpool,
    'Reel_WoundLineSpool',
    [0, 0, 0],
    [0, 0, Math.PI / 2],
    34
  );

  // Anchor point at top-front tangent of spool where the fishing line departs upward
  const spoolAnchor = new THREE.Object3D();
  spoolAnchor.name = 'Anchor_SpoolLineExit';
  spoolAnchor.position.set(0, 0.21, 0.14);
  reelGroup.add(spoolAnchor);

  // Articulated Metallic Crank Arm & Dark Slate Knob (on +X Right side, matching Front & Side views!)
  const reelCrank = new THREE.Group();
  reelCrank.name = 'Pivot_ReelCrank';
  reelCrank.position.set(0.34, 0, 0.08);
  reelGroup.add(reelCrank);

  // Crank stem hub
  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.068, 0.068, 0.08, 6),
    matReelBright,
    'Reel_CrankHub',
    [0.02, 0, 0],
    [0, 0, Math.PI / 2]
  );
  // Swept low-poly steel crank lever extending down-forward (matches Side & 3/4 view angle)
  addMesh(
    reelCrank,
    'reel',
    new THREE.BoxGeometry(0.055, 0.38, 0.095),
    matReelBright,
    'Reel_CrankArm',
    [0.075, -0.15, 0.08],
    [0.48, 0, 0]
  );
  // Handle axle pin
  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.032, 0.032, 0.1, 6),
    matReelPlate,
    'Reel_KnobPin',
    [0.13, -0.3, 0.16],
    [0, 0, Math.PI / 2]
  );
  // Faceted dark-slate octagonal grip knob
  addMesh(
    reelCrank,
    'reel',
    new THREE.CylinderGeometry(0.078, 0.062, 0.22, 7),
    matReelDark,
    'Reel_CrankKnob',
    [0.24, -0.3, 0.16],
    [0, 0, Math.PI / 2]
  );

  // ===========================================================================
  // PART 2 (CURVED WOODEN SHAFT) + PART 4 (4 METALLIC GUIDE RING ASSEMBLIES)
  // ===========================================================================
  const shaftAssemblyRoot = new THREE.Group();
  shaftAssemblyRoot.name = 'Part2_CurvedWoodenShaft';
  shaftAssemblyRoot.position.set(0, 2.11, 0);
  rodRoot.add(shaftAssemblyRoot);

  const shaftSegments: RodShaftSegment[] = [];
  const lineAnchors: THREE.Object3D[] = [];
  const guideGroups: Array<{ group: THREE.Group; index: number }> = [];

  /**
   * 4 Tapered Wooden Rod Sections matching the exact 4 horizontal guide tiers
   * and graceful forward (+Z) parabolic arc from Side View & 3/4 Perspective!
   * Note: Positive rotation.x tilts local +Y cleanly toward +Z (front/reel side)!
   */
  const SHAFT_SEGS = [
    { len: 1.05, rBot: 0.122, rTop: 0.104, bendX: 0.075, guideStandOff: 0.175, ringR: 0.058, flexWeight: 0.14 },
    { len: 1.02, rBot: 0.104, rTop: 0.086, bendX: 0.095, guideStandOff: 0.15, ringR: 0.05, flexWeight: 0.28 },
    { len: 0.98, rBot: 0.086, rTop: 0.068, bendX: 0.115, guideStandOff: 0.125, ringR: 0.044, flexWeight: 0.48 },
    { len: 0.94, rBot: 0.068, rTop: 0.048, bendX: 0.135, guideStandOff: 0.1, ringR: 0.038, flexWeight: 0.72 },
  ];

  let segParent: THREE.Object3D = shaftAssemblyRoot;
  let prevLen = 0;

  SHAFT_SEGS.forEach((seg, idx) => {
    const pivot = new THREE.Group();
    pivot.name = `Shaft_Joint_${idx + 1}`;
    if (idx > 0) {
      pivot.position.set(0, prevLen, 0);
    }
    pivot.rotation.x = seg.bendX;
    segParent.add(pivot);

    shaftSegments.push({
      pivot,
      restRotX: seg.bendX,
      flexWeight: seg.flexWeight,
    });

    // Tapered 8-sided low-poly oak shaft segment
    addMesh(
      pivot,
      'shaft',
      new THREE.CylinderGeometry(seg.rTop, seg.rBot, seg.len + 0.02, 8),
      matShaftWood,
      `Shaft_WoodSeg_${idx + 1}`,
      [0, seg.len * 0.5, 0]
    );

    // Optional wooden tip-cap knob right above the very last ferrule (matches Front/Side/Back tip!)
    if (idx === SHAFT_SEGS.length - 1) {
      addMesh(
        pivot,
        'shaft',
        new THREE.CylinderGeometry(0.038, 0.056, 0.095, 8),
        matShaftTip,
        'Shaft_TipCap',
        [0, seg.len + 0.055, 0]
      );
    }

    // PART 4: Metallic Ferrule Collar + Stand-Off Bracket + Low-Poly Eyelet Ring at top of each segment
    const guideGroup = new THREE.Group();
    guideGroup.name = `Part4_GuideRing_${idx + 1}`;
    const collarY = idx === SHAFT_SEGS.length - 1 ? seg.len - 0.02 : seg.len - 0.04;
    guideGroup.position.set(0, collarY, 0);
    pivot.add(guideGroup);
    guideGroups.push({ group: guideGroup, index: idx });

    const collarR = seg.rTop + 0.026;
    const collarH = idx === SHAFT_SEGS.length - 1 ? 0.095 : 0.115;

    // Octagonal metallic ferrule band tightly wrapping the shaft
    addMesh(
      guideGroup,
      'guides',
      new THREE.CylinderGeometry(collarR, collarR * 1.03, collarH, 8),
      matGuideCollar,
      `Guide_${idx + 1}_CollarBand`,
      [0, 0, 0]
    );

    // Protruding low-poly stand-off foot projecting toward +Z (reel side)
    addMesh(
      guideGroup,
      'guides',
      new THREE.BoxGeometry(0.038, 0.045, seg.guideStandOff),
      matGuideCollar,
      `Guide_${idx + 1}_StandOff`,
      [0, -0.01, collarR + seg.guideStandOff * 0.42]
    );

    // Low-poly 8-sided metallic guide eyelet ring (horizontal torus so line threads right through center!)
    const ringZ = collarR + seg.guideStandOff;
    addMesh(
      guideGroup,
      'guides',
      new THREE.TorusGeometry(seg.ringR, 0.017, 5, 8),
      matGuideEyelet,
      `Guide_${idx + 1}_EyeletRing`,
      [0, -0.01, ringZ],
      [Math.PI / 2, 0, 0],
      34
    );

    // Exact center anchor of this eyelet ring for threading the dynamic fishing line!
    const anchor = new THREE.Object3D();
    anchor.name = `Anchor_GuideEyelet_${idx + 1}`;
    anchor.position.set(0, -0.01, ringZ);
    guideGroup.add(anchor);
    lineAnchors.push(anchor);

    segParent = pivot;
    prevLen = seg.len;
  });

  // ===========================================================================
  // PART 5: DYNAMICALLY THREADED LOW-POLY FISHING LINE (Spool → G1 → G2 → G3 → Tip)
  // ===========================================================================
  const lineGroup = new THREE.Group();
  lineGroup.name = 'Part5_FishingLine';
  rodRoot.add(lineGroup);

  // 4 taut low-poly cylindrical line segments connecting Spool → Guide 1 → Guide 2 → Guide 3 → Guide 4 (Tip)
  const lineSegmentMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < lineAnchors.length; i++) {
    const cylGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 5);
    const mesh = addMesh(
      lineGroup,
      'line',
      cylGeo,
      matLine,
      `FishingLine_Span_${i + 1}`,
      [0, 0, 0],
      undefined,
      40,
      true
    );
    lineSegmentMeshes.push(mesh);
  }

  /** Recomputes each line span between world-space anchors in rodRoot local space (zero GC) */
  const updateFishingLine = () => {
    rodRoot.updateMatrixWorld(true);
    _invRoot.copy(rodRoot.matrixWorld).invert();

    const orderedAnchors = [spoolAnchor, ...lineAnchors];
    for (let i = 0; i < lineSegmentMeshes.length; i++) {
      orderedAnchors[i].getWorldPosition(_pA).applyMatrix4(_invRoot);
      orderedAnchors[i + 1].getWorldPosition(_pB).applyMatrix4(_invRoot);

      _dir.subVectors(_pB, _pA);
      const len = Math.max(0.001, _dir.length());
      _mid.addVectors(_pA, _pB).multiplyScalar(0.5);

      const segMesh = lineSegmentMeshes[i];
      segMesh.position.copy(_mid);
      segMesh.scale.set(1, len, 1);
      _quat.setFromUnitVectors(_up, _dir.normalize());
      segMesh.quaternion.copy(_quat);
    }
  };

  // Run initial line threading so static pose & immediate exports are taut & accurate
  updateFishingLine();

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: RodExplodable[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: RodPartId,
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

  // 1. Handle drops slightly down along -Y
  registerExplodable(handleGroup, 'handle', [0, -0.55, 0], true);
  // 2. Curved Shaft lifts cleanly upward along +Y
  registerExplodable(shaftAssemblyRoot, 'shaft', [0, 0.55, 0], true);
  // 3. Metallic Reel glides straight out forward along +Z
  registerExplodable(reelGroup, 'reel', [0, 0, 1.05], true);
  // 4. All 4 metallic guide rings slide forward out along +Z
  for (const gg of guideGroups) {
    registerExplodable(gg.group, 'guides', [0, 0, 0.58 + gg.index * 0.08], true);
  }

  // Stand the wooden fishing rod cleanly grounded at y = 0.02 above the blueprint floor
  exportRoot.position.set(0, 0.02, -0.22);

  return {
    root,
    exportRoot,
    pivots: {
      rodRoot,
      shaftSegments,
      reelSpool,
      reelCrank,
      lineAnchors,
      spoolAnchor,
    },
    updateFishingLine,
    explodables,
    guideLinesGroup,
    edgeMeshes,
    partMaterials,
    stats: {
      partCount,
      triangleCount,
      styleTag: 'Low-Poly Roblox',
    },
    dispose: () => {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
