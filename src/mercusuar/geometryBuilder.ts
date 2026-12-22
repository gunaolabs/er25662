import * as THREE from 'three';
import { createMercusuarTextures, type MercusuarTextureBank } from './textures';
import { MERCUSUAR_PALETTE, type MercusuarMeshStats, type MercusuarPartId } from './types';

export interface MercusuarExplodable {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface MercusuarCutawayEntry {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  slideOffset: THREE.Vector3;
}

export interface MercusuarRig {
  root: THREE.Group;
  completeExportRoot: THREE.Group;
  towerExportRoot: THREE.Group;
  lanternExportRoot: THREE.Group;
  waterGroup: THREE.Group;
  guideGroup: THREE.Group;
  fresnelAssembly: THREE.Group;
  pinionGear: THREE.Group;
  weatherVane: THREE.Group;
  fresnelCoreMat: THREE.MeshStandardMaterial;
  wallLanternMat: THREE.MeshStandardMaterial;
  waterSurfaceMat: THREE.MeshStandardMaterial;
  textures: MercusuarTextureBank;
  cutawayEntries: MercusuarCutawayEntry[];
  explodables: MercusuarExplodable[];
  partMaterials: Record<MercusuarPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: MercusuarMeshStats;
  dispose: () => void;
}

const OCT_TAN = Math.tan(Math.PI / 8); // ~0.41421356
const CUTAWAY_FACES = new Set([1, 2, 3]); // Front 3 facets facing +Z (45°, 90°, 135°)

function towerOuterRadiusAt(y: number): number {
  // Smooth taper from stone plinth top (y=2.08, R=2.22) to gallery corbel neck (y=9.52, R=1.48)
  const t = THREE.MathUtils.clamp((y - 2.08) / (9.52 - 2.08), 0, 1);
  return THREE.MathUtils.lerp(2.22, 1.48, t);
}

function towerInnerRadiusAt(y: number): number {
  return towerOuterRadiusAt(y) - 0.34;
}

/**
 * Builds an exact mitered trapezoidal prism for one facet of a hollow octagonal wall.
 * Local space: +X = outward face normal, +Y = up, +Z = tangent along face width.
 * u0, u1 in [-1, 1] let us split a face cleanly around recessed windows or doorways.
 */
function createOctagonWallPanelGeo(
  rOut0: number,
  rOut1: number,
  rIn0: number,
  rIn1: number,
  y0: number,
  y1: number,
  u0 = -1,
  u1 = 1
): THREE.BufferGeometry {
  const zO0L = u0 * rOut0 * OCT_TAN;
  const zO0R = u1 * rOut0 * OCT_TAN;
  const zO1L = u0 * rOut1 * OCT_TAN;
  const zO1R = u1 * rOut1 * OCT_TAN;

  const zI0L = u0 * rIn0 * OCT_TAN;
  const zI0R = u1 * rIn0 * OCT_TAN;
  const zI1L = u0 * rIn1 * OCT_TAN;
  const zI1R = u1 * rIn1 * OCT_TAN;

  // 8 corner vertices
  const p = {
    o0L: [rOut0, y0, zO0L],
    o0R: [rOut0, y0, zO0R],
    o1R: [rOut1, y1, zO1R],
    o1L: [rOut1, y1, zO1L],
    i0L: [rIn0, y0, zI0L],
    i0R: [rIn0, y0, zI0R],
    i1R: [rIn1, y1, zI1R],
    i1L: [rIn1, y1, zI1L],
  };

  const positions: number[] = [];
  const uvs: number[] = [];

  const hScale = Math.max(0.25, (y1 - y0) * 0.9);
  const wScale = Math.max(0.25, (u1 - u0) * 0.5 * rOut0 * OCT_TAN * 1.15);

  const pushQuad = (a: number[], b: number[], c: number[], d: number[], uSpan: number, vSpan: number) => {
    // Two CCW triangles: (a, b, c) and (a, c, d)
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(0, 0, uSpan, 0, uSpan, vSpan, 0, 0, uSpan, vSpan, 0, vSpan);
  };

  // Outer face (+X outward: look from +X, right is -Z, left is +Z -> CCW is o0R -> o0L -> o1L -> o1R)
  pushQuad(p.o0R, p.o0L, p.o1L, p.o1R, wScale, hScale);
  // Inner face (-X inward: CCW looking from -X is i0L -> i0R -> i1R -> i1L)
  pushQuad(p.i0L, p.i0R, p.i1R, p.i1L, wScale, hScale);
  // Top face (+Y)
  pushQuad(p.o1R, p.o1L, p.i1L, p.i1R, wScale, 0.35);
  // Bottom face (-Y)
  pushQuad(p.o0L, p.o0R, p.i0R, p.i0L, wScale, 0.35);
  // Left miter side (u0)
  pushQuad(p.o0L, p.i0L, p.i1L, p.o1L, 0.35, hScale);
  // Right miter side (u1)
  pushQuad(p.i0R, p.o0R, p.o1R, p.i1R, 0.35, hScale);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

type FloorCutoutSpec =
  | { kind: 'circle'; cx: number; cz: number; r: number }
  | { kind: 'rect'; cx: number; cz: number; w: number; d: number };

/**
 * Builds an octagonal solid floor slab with an optional circular stairwell
 * or rectangular ladder-hatch cutout.
 * Note: rotateX(-PI/2) maps 2D shape (sx, sy) -> 3D world (x = sx, z = -sy).
 */
function createOctagonFloorGeo(
  apothem: number,
  thickness: number,
  cutout?: FloorCutoutSpec
): THREE.BufferGeometry {
  const rCorner = apothem / Math.cos(Math.PI / 8);
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI / 4) + Math.PI / 8;
    const x = Math.cos(a) * rCorner;
    const y = Math.sin(a) * rCorner;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  if (cutout) {
    const hole = new THREE.Path();
    if (cutout.kind === 'circle') {
      hole.absarc(cutout.cx, -cutout.cz, cutout.r, 0, Math.PI * 2, true);
    } else {
      const hw = cutout.w * 0.5;
      const hd = cutout.d * 0.5;
      const hx = cutout.cx;
      const hy = -cutout.cz;
      // Clockwise hole winding for Three.js Shape holes
      hole.moveTo(hx - hw, hy - hd);
      hole.lineTo(hx - hw, hy + hd);
      hole.lineTo(hx + hw, hy + hd);
      hole.lineTo(hx + hw, hy - hd);
      hole.closePath();
    }
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 20,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a chunky extruded wedge sector block for solid-riser spiral staircase steps.
 * Local space: wedge radiates along +X spanning [-halfAngle, +halfAngle], extruded upward along +Y [0, height].
 */
function createSpiralWedgeStepGeo(
  rInner: number,
  rOuter: number,
  angularSpan: number,
  height: number
): THREE.BufferGeometry {
  const half = angularSpan * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(Math.cos(-half) * rInner, Math.sin(-half) * rInner);
  shape.lineTo(Math.cos(-half) * rOuter, Math.sin(-half) * rOuter);
  shape.absarc(0, 0, rOuter, -half, half, false);
  shape.lineTo(Math.cos(half) * rInner, Math.sin(half) * rInner);
  shape.absarc(0, 0, rInner, half, -half, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildMercusuarRig(maxAnisotropy: number, isSoftwareGl: boolean): MercusuarRig {
  const textures = createMercusuarTextures(maxAnisotropy);
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: MercusuarExplodable[] = [];
  const cutawayEntries: MercusuarCutawayEntry[] = [];

  const partMaterials: Record<MercusuarPartId, THREE.Material[]> = {
    foundation: [],
    tower: [],
    interior: [],
    gallery: [],
    lantern: [],
    roof: [],
    coastal: [],
  };

  let partCount = 0;
  let triangleCount = 0;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

  const makeMat = (
    partId: MercusuarPartId,
    params: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial(params);
    mat.userData.baseOpacity = params.opacity ?? 1;
    mat.userData.baseTransparent = params.transparent ?? false;
    materialsToDispose.push(mat);
    partMaterials[partId].push(mat);
    return mat;
  };

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: 0x26313d,
    transparent: true,
    opacity: 0.34,
  });
  materialsToDispose.push(edgeLineMat);

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    partId: MercusuarPartId,
    pos?: [number, number, number],
    rot?: [number, number, number],
    addEdges = true,
    edgeThreshold = 26
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = partId;
    parent.add(mesh);

    partCount += 1;
    const tri = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
    triangleCount += Math.round(tri);

    if (addEdges) {
      const eGeo = trackGeo(new THREE.EdgesGeometry(geo, edgeThreshold));
      const lines = new THREE.LineSegments(eGeo, edgeLineMat);
      lines.userData.isEdgeOverlay = true;
      lines.userData.excludeFromExport = true;
      mesh.add(lines);
      edgeMeshes.push(lines);
    }

    return mesh;
  };

  // Shared PBR Materials per Part Group (so part-isolation dimming works cleanly per assembly!)
  // 01. Foundation & Porch Materials
  const mFoundStone = makeMat('foundation', {
    map: textures.ashlarStone,
    roughness: 0.88,
    metalness: 0.04,
  });
  const mFoundStoneDark = makeMat('foundation', {
    color: MERCUSUAR_PALETTE.ashlarDark,
    roughness: 0.9,
    metalness: 0.05,
  });
  const mPorchWood = makeMat('foundation', {
    map: textures.timberPlank,
    roughness: 0.8,
    metalness: 0.04,
  });
  const mPorchWoodDark = makeMat('foundation', {
    color: MERCUSUAR_PALETTE.cedarDark,
    roughness: 0.84,
    metalness: 0.05,
  });
  const mPorchShingle = makeMat('foundation', {
    map: textures.shingleRoof,
    roughness: 0.82,
    metalness: 0.05,
  });
  const mPorchIron = makeMat('foundation', {
    color: MERCUSUAR_PALETTE.ironDark,
    roughness: 0.45,
    metalness: 0.72,
  });
  const wallLanternMat = makeMat('foundation', {
    color: MERCUSUAR_PALETTE.fresnelCore,
    emissive: new THREE.Color(MERCUSUAR_PALETTE.fresnelGlow),
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.05,
  });

  // 02. Tower Shell Materials
  const mTowerRed = makeMat('tower', {
    map: textures.redBrick,
    roughness: 0.84,
    metalness: 0.04,
  });
  const mTowerWhite = makeMat('tower', {
    map: textures.whiteBrick,
    roughness: 0.82,
    metalness: 0.03,
  });
  const mTowerQuoin = makeMat('tower', {
    color: MERCUSUAR_PALETTE.limestoneShadow,
    roughness: 0.86,
    metalness: 0.04,
  });
  const mTowerWoodTrim = makeMat('tower', {
    color: MERCUSUAR_PALETTE.cedarDark,
    roughness: 0.78,
    metalness: 0.06,
  });
  const mWindowGlass = makeMat('tower', {
    color: '#2B4257',
    roughness: 0.18,
    metalness: 0.35,
  });

  // 03. Interior 4-Level Materials
  const mIntFloor = makeMat('interior', {
    map: textures.timberPlank,
    roughness: 0.78,
    metalness: 0.04,
  });
  const mIntWood = makeMat('interior', {
    color: MERCUSUAR_PALETTE.cedarTimber,
    roughness: 0.76,
    metalness: 0.05,
  });
  const mIntWoodDark = makeMat('interior', {
    color: MERCUSUAR_PALETTE.cedarDark,
    roughness: 0.82,
    metalness: 0.05,
  });
  const mIntIron = makeMat('interior', {
    color: MERCUSUAR_PALETTE.ironDark,
    roughness: 0.44,
    metalness: 0.75,
  });
  const mIntBunkBlue = makeMat('interior', {
    color: MERCUSUAR_PALETTE.bunkBlue,
    roughness: 0.88,
    metalness: 0.02,
  });
  const mIntLinen = makeMat('interior', {
    color: '#EFEBE2',
    roughness: 0.9,
    metalness: 0.02,
  });
  const mIntBrass = makeMat('interior', {
    color: MERCUSUAR_PALETTE.brassGold,
    roughness: 0.32,
    metalness: 0.8,
  });
  const mIntLampGlow = makeMat('interior', {
    color: '#FFF0B0',
    emissive: new THREE.Color('#FFBE45'),
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.05,
  });
  const mIntRug = makeMat('interior', {
    color: '#9F5243',
    roughness: 0.92,
    metalness: 0.02,
  });
  const mIntWoodLight = makeMat('interior', {
    color: '#CA9A66',
    roughness: 0.72,
    metalness: 0.04,
  });
  const mIntPlaster = makeMat('interior', {
    color: '#E6DEC9',
    roughness: 0.88,
    metalness: 0.02,
  });
  const mIntCopper = makeMat('interior', {
    color: '#B86E46',
    roughness: 0.34,
    metalness: 0.78,
  });
  const mIntGreenGlass = makeMat('interior', {
    color: '#3B6F5C',
    roughness: 0.24,
    metalness: 0.18,
  });
  const mIntCrimson = makeMat('interior', {
    color: '#A93C32',
    roughness: 0.74,
    metalness: 0.05,
  });
  const mIntSlate = makeMat('interior', {
    color: '#46586B',
    roughness: 0.84,
    metalness: 0.04,
  });

  // 04. Observation Gallery Materials
  const mGalStone = makeMat('gallery', {
    map: textures.ashlarStone,
    roughness: 0.86,
    metalness: 0.04,
  });
  const mGalDeck = makeMat('gallery', {
    map: textures.timberPlank,
    roughness: 0.78,
    metalness: 0.05,
  });
  const mGalIron = makeMat('gallery', {
    color: MERCUSUAR_PALETTE.ironDark,
    roughness: 0.42,
    metalness: 0.76,
  });

  // 05. Watch Room & Lantern Beacon Materials
  const mLanIron = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.ironDark,
    roughness: 0.42,
    metalness: 0.78,
  });
  const mLanStone = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.ashlarGray,
    roughness: 0.84,
    metalness: 0.06,
  });
  const mLanWood = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.cedarTimber,
    roughness: 0.76,
    metalness: 0.05,
  });
  const mLanBrass = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.brassGold,
    roughness: 0.26,
    metalness: 0.88,
  });
  const mLanConsoleFace = makeMat('lantern', {
    map: textures.consoleFace,
    roughness: 0.46,
    metalness: 0.32,
  });
  const mLanRedKnob = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.terracottaRed,
    roughness: 0.4,
    metalness: 0.2,
  });
  const fresnelCoreMat = makeMat('lantern', {
    color: MERCUSUAR_PALETTE.fresnelCore,
    emissive: new THREE.Color(MERCUSUAR_PALETTE.fresnelGlow),
    emissiveIntensity: 1.85,
    roughness: 0.16,
    metalness: 0.12,
  });
  const mFresnelRing = makeMat('lantern', {
    color: '#F5CB5C',
    emissive: new THREE.Color('#D9911E'),
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.48,
  });
  const mLanternGlass = new THREE.MeshPhysicalMaterial({
    color: MERCUSUAR_PALETTE.lanternGlass,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.3,
    depthWrite: false,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
  });
  mLanternGlass.userData.baseOpacity = mLanternGlass.opacity;
  mLanternGlass.userData.baseTransparent = true;
  materialsToDispose.push(mLanternGlass);
  partMaterials.lantern.push(mLanternGlass);

  // 06. Red Domed Roof & Finial Materials
  const mRoofRed = makeMat('roof', {
    color: MERCUSUAR_PALETTE.terracottaRed,
    roughness: 0.52,
    metalness: 0.18,
  });
  const mRoofRedDark = makeMat('roof', {
    color: MERCUSUAR_PALETTE.terracottaDark,
    roughness: 0.48,
    metalness: 0.26,
  });
  const mRoofIron = makeMat('roof', {
    color: MERCUSUAR_PALETTE.ironDark,
    roughness: 0.36,
    metalness: 0.82,
  });
  const mRoofBrass = makeMat('roof', {
    color: MERCUSUAR_PALETTE.brassGold,
    roughness: 0.28,
    metalness: 0.85,
  });

  // 07. Coastal Cliff, Dock & Waterbase Materials
  const mCliffRock = makeMat('coastal', {
    map: textures.cliffRock,
    roughness: 0.92,
    metalness: 0.04,
  });
  const mCliffDark = makeMat('coastal', {
    color: MERCUSUAR_PALETTE.cliffDeep,
    roughness: 0.94,
    metalness: 0.04,
  });
  const mCliffMoss = makeMat('coastal', {
    color: MERCUSUAR_PALETTE.coastalMoss,
    roughness: 0.88,
    metalness: 0.02,
  });
  const mCliffMossBright = makeMat('coastal', {
    color: MERCUSUAR_PALETTE.coastalMossBright,
    roughness: 0.86,
    metalness: 0.02,
  });
  const mDockWood = makeMat('coastal', {
    map: textures.timberPlank,
    roughness: 0.82,
    metalness: 0.04,
  });
  const mDockWoodDark = makeMat('coastal', {
    color: MERCUSUAR_PALETTE.cedarDark,
    roughness: 0.86,
    metalness: 0.04,
  });
  const waterSurfaceMat = makeMat('coastal', {
    map: textures.coastalWater,
    roughness: 0.28,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const mWaterSide = makeMat('coastal', {
    color: '#3F7D9E',
    roughness: 0.38,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const mWaterFoam = makeMat('coastal', {
    color: MERCUSUAR_PALETTE.waterFoam,
    roughness: 0.65,
    metalness: 0.04,
    transparent: true,
    opacity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Scene Graph Roots
  const root = new THREE.Group();
  root.name = 'MercusuarRoot';

  const completeExportRoot = new THREE.Group();
  completeExportRoot.name = 'MercusuarCompleteLandmark';
  root.add(completeExportRoot);

  const coastalGroup = new THREE.Group();
  coastalGroup.name = 'CoastalEnvironmentGroup';
  completeExportRoot.add(coastalGroup);

  const towerExportRoot = new THREE.Group();
  towerExportRoot.name = 'MercusuarStandaloneTower';
  completeExportRoot.add(towerExportRoot);

  // ============================================================================
  // 07. COASTAL ROCKY CLIFF, GRASSY PLATEAU, WOODEN PIER DOCK & WATERBASE
  // ============================================================================
  const waterGroup = new THREE.Group();
  waterGroup.name = 'CoastalWaterbase';
  coastalGroup.add(waterGroup);

  // Stylized coastal water slab resting cleanly at y = 0.0
  const waterBaseGeo = trackGeo(new THREE.BoxGeometry(11.6, 0.38, 11.6));
  const waterBaseMesh = addMesh(
    waterGroup,
    waterBaseGeo,
    mWaterSide,
    'coastal',
    [0, 0.19, 0],
    undefined,
    true,
    40
  );
  waterBaseMesh.castShadow = false;

  const waterTopGeo = trackGeo(new THREE.PlaneGeometry(11.58, 11.58));
  const waterTopMesh = addMesh(
    waterGroup,
    waterTopGeo,
    waterSurfaceMat,
    'coastal',
    [0, 0.405, 0],
    [-Math.PI / 2, 0, 0],
    false
  );
  waterTopMesh.castShadow = false;

  // Stepped white coastal shoreline foam band encircling the rocky cliff
  const foamRingGeo = trackGeo(new THREE.RingGeometry(3.85, 4.42, 12));
  const foamRing = addMesh(
    waterGroup,
    foamRingGeo,
    mWaterFoam,
    'coastal',
    [0.05, 0.425, 0],
    [-Math.PI / 2, 0, Math.PI / 12],
    false
  );
  foamRing.castShadow = false;

  // Rocky Coastal Cliff Massif (rooted at y = 0.02 so Dry/No-Water mode stays grounded!)
  const cliffGroup = new THREE.Group();
  cliffGroup.name = 'RockyCoastalCliff';
  coastalGroup.add(cliffGroup);

  // Core stepped rocky cliff core
  const cliffCore1 = trackGeo(new THREE.CylinderGeometry(3.45, 4.28, 1.18, 10));
  addMesh(cliffGroup, cliffCore1, mCliffRock, 'coastal', [0, 0.61, 0], [0, Math.PI / 10, 0]);
  const cliffCore2 = trackGeo(new THREE.CylinderGeometry(3.32, 3.68, 0.72, 8));
  addMesh(cliffGroup, cliffCore2, mCliffRock, 'coastal', [0, 1.54, 0], [0, Math.PI / 8, 0]);

  // 16 angular faceted rock crags & coastal buttresses around the perimeter
  const cragGeoA = trackGeo(new THREE.BoxGeometry(1.45, 1.52, 1.25));
  const cragGeoB = trackGeo(new THREE.CylinderGeometry(0.68, 1.08, 1.48, 6));
  const cragGeoC = trackGeo(new THREE.BoxGeometry(1.12, 0.96, 1.05));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.14;
    // Leave dock corridor on +X (angle near 0) slightly lower so steps & dock connect cleanly
    const isDockSide = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.34;
    const rad = isDockSide ? 3.25 : 3.35 + (i % 3) * 0.24;
    const hScale = isDockSide ? 0.56 : 0.78 + ((i * 7) % 5) * 0.11;
    const cx = Math.cos(a) * rad;
    const cz = Math.sin(a) * rad;
    const geo = i % 3 === 0 ? cragGeoB : i % 2 === 0 ? cragGeoA : cragGeoC;
    const mat = i % 4 === 0 ? mCliffDark : mCliffRock;
    const m = addMesh(
      cliffGroup,
      geo,
      mat,
      'coastal',
      [cx, 0.58 * hScale + 0.12, cz],
      [(i % 2 === 0 ? 1 : -1) * 0.08, a + i * 0.2, (i % 3 - 1) * 0.06]
    );
    m.scale.set(0.88 + (i % 3) * 0.14, hScale, 0.86 + ((i + 1) % 3) * 0.14);
  }

  // Lush blocky Coastal Moss & Grass Cap atop cliff rim (surrounding the octagonal stone terrace)
  const grassCapGeo = trackGeo(new THREE.CylinderGeometry(3.48, 3.62, 0.18, 8));
  addMesh(cliffGroup, grassCapGeo, mCliffMoss, 'coastal', [0, 1.88, 0], [0, Math.PI / 8, 0]);

  // Stepped mossy turf overhang tufts along cliff shoulders
  const turfTuftGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.14, 0.72));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.35) continue;
    const rad = 3.38 + (i % 2) * 0.22;
    addMesh(
      cliffGroup,
      turfTuftGeo,
      i % 2 === 0 ? mCliffMoss : mCliffMossBright,
      'coastal',
      [Math.cos(a) * rad, 1.82 - (i % 3) * 0.12, Math.sin(a) * rad],
      [0, -a, 0]
    );
  }

  // Scattered Shoreline Sea Boulders emerging through the coastal water + local foam rings
  const seaRocks: Array<[number, number, number, number]> = [
    [4.65, 2.35, 0.62, 0.54],
    [3.85, 3.65, 0.74, 0.62],
    [-4.35, 2.85, 0.82, 0.68],
    [-4.65, -2.15, 0.72, 0.58],
    [2.15, -4.45, 0.86, 0.64],
    [-1.45, 4.45, 0.68, 0.52],
    [0.85, 4.72, 0.52, 0.44],
    [4.45, -2.65, 0.76, 0.58],
  ];
  const seaBoulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.75, 0));
  const rockFoamGeo = trackGeo(new THREE.RingGeometry(0.55, 0.92, 8));
  for (let i = 0; i < seaRocks.length; i++) {
    const [rx, rz, sx, sy] = seaRocks[i];
    const rock = addMesh(
      cliffGroup,
      seaBoulderGeo,
      i % 2 === 0 ? mCliffRock : mCliffDark,
      'coastal',
      [rx, 0.36 * sy + 0.18, rz],
      [i * 0.4, i * 0.9, i * 0.2]
    );
    rock.scale.set(sx * 1.15, sy * 0.95, sx * 0.95);

    const rf = addMesh(
      waterGroup,
      rockFoamGeo,
      mWaterFoam,
      'coastal',
      [rx, 0.422, rz],
      [-Math.PI / 2, 0, i * 0.5],
      false
    );
    rf.scale.setScalar(sx * 1.05);
    rf.castShadow = false;
  }

  // Wooden Pier / Dock extending out from +X entry stair corridor into the water
  const dockGroup = new THREE.Group();
  dockGroup.name = 'WoodenCoastalDock';
  coastalGroup.add(dockGroup);

  // Connecting continuous 6-step solid-riser timber staircase from stone terrace edge (x=3.40, y=1.98) down to pier deck (x=4.34, y=0.92)
  const dockStepGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, 1.32));
  for (let s = 0; s < 6; s++) {
    const sx = 3.47 + s * 0.15;
    const topY = 1.84 - s * 0.16;
    addMesh(
      dockGroup,
      dockStepGeo,
      s % 2 === 0 ? mDockWood : mDockWoodDark,
      'coastal',
      [sx, topY - 0.08, 0.0],
      undefined,
      true
    );
  }
  // Stair side stringers, newel posts & continuous wooden handrails on both sides
  const stairStringerGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.18, 0.1));
  const stairRailGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.065, 0.07));
  const stairPostGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.62, 0.09));
  const stairSlope = -Math.atan2(0.96, 0.9);
  for (const sz of [-0.67, 0.67]) {
    addMesh(dockGroup, stairStringerGeo, mDockWoodDark, 'coastal', [3.85, 1.34, sz], [0, 0, stairSlope]);
    addMesh(dockGroup, stairPostGeo, mDockWoodDark, 'coastal', [3.42, 2.08, sz]);
    addMesh(dockGroup, stairPostGeo, mDockWoodDark, 'coastal', [4.32, 1.18, sz]);
    addMesh(dockGroup, stairRailGeo, mDockWood, 'coastal', [3.87, 1.88, sz], [0, 0, stairSlope]);
    addMesh(dockGroup, stairRailGeo, mDockWoodDark, 'coastal', [3.87, 1.62, sz], [0, 0, stairSlope], false);
  }

  // Main pier longitudinal beams (x = 4.30..5.72)
  const pierBeamGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.14, 0.14));
  addMesh(dockGroup, pierBeamGeo, mDockWoodDark, 'coastal', [5.0, 0.78, 0.62]);
  addMesh(dockGroup, pierBeamGeo, mDockWoodDark, 'coastal', [5.0, 0.78, -0.62]);
  addMesh(dockGroup, pierBeamGeo, mDockWoodDark, 'coastal', [5.0, 0.78, 0.0]);

  // 8 Individual weathered timber deck planks meeting the bottom timber step flush at y = 0.92
  const pierPlankGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.08, 1.54));
  for (let p = 0; p < 8; p++) {
    addMesh(
      dockGroup,
      pierPlankGeo,
      p % 3 === 0 ? mDockWoodDark : mDockWood,
      'coastal',
      [4.36 + p * 0.185, 0.89 + (p % 2) * 0.005, 0]
    );
  }

  // 6 vertical timber pilings rooted down into the waterbed + mooring bollards & coiled rope
  const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.11, 1.18, 6));
  const pilingCapGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 6));
  const pilingCoords: Array<[number, number, boolean]> = [
    [4.4, 0.72, false],
    [4.4, -0.72, false],
    [5.0, 0.72, false],
    [5.0, -0.72, false],
    [5.58, 0.72, true],
    [5.58, -0.72, true],
  ];
  for (const [px, pz, tall] of pilingCoords) {
    const h = tall ? 1.28 : 1.06;
    const pMesh = addMesh(dockGroup, pilingGeo, mDockWoodDark, 'coastal', [px, h * 0.5 + 0.02, pz]);
    pMesh.scale.y = h / 1.18;
    if (tall) {
      addMesh(dockGroup, pilingCapGeo, mPorchIron, 'coastal', [px, h + 0.04, pz]);
      addMesh(dockGroup, trackGeo(new THREE.TorusGeometry(0.13, 0.028, 6, 10)), mIntWoodLight, 'coastal', [px, 1.02, pz], [Math.PI / 2, 0, 0], false);
    }
  }

  explodables.push({
    object: coastalGroup,
    basePos: coastalGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, -1.65, 0),
  });

  // ============================================================================
  // 01. STONE FOUNDATION, OCTAGONAL TERRACE PARAPET & ARCHED ENTRANCE PORCH
  // ============================================================================
  const foundationGroup = new THREE.Group();
  foundationGroup.name = 'StoneFoundationAndPorch';
  towerExportRoot.add(foundationGroup);

  // Octagonal stone terrace deck resting cleanly atop the grassy cliff plateau
  const terraceGeo = trackGeo(new THREE.CylinderGeometry(3.26, 3.38, 0.24, 8));
  addMesh(foundationGroup, terraceGeo, mFoundStone, 'foundation', [0, 2.02, 0], [0, Math.PI / 8, 0]);

  // Perimeter low stone parapet walls & corner ashlar piers around all 8 facets (open at +X entry stairs)
  const pierGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.64, 0.32));
  const pierCapGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.08, 0.38));
  const parapetSideGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.48, 2.15));
  const parapetCopingGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.07, 2.22));
  const cornerDist = 3.04 / Math.cos(Math.PI / 8);

  for (let k = 0; k < 8; k++) {
    const cornerAngle = k * (Math.PI / 4) + Math.PI / 8;
    const cx = Math.cos(cornerAngle) * cornerDist;
    const cz = Math.sin(cornerAngle) * cornerDist;

    const pierGroup = new THREE.Group();
    addMesh(pierGroup, pierGeo, mFoundStone, 'foundation', [cx, 2.42, cz], [0, -cornerAngle, 0]);
    addMesh(pierGroup, pierCapGeo, mFoundStoneDark, 'foundation', [cx, 2.77, cz], [0, -cornerAngle, 0]);
    foundationGroup.add(pierGroup);

    // Front two terrace piers slide smoothly in cutaway mode so the interior ground floor is unobstructed
    if (k === 1 || k === 2) {
      cutawayEntries.push({
        object: pierGroup,
        basePos: pierGroup.position.clone(),
        slideOffset: new THREE.Vector3(0, -0.35, 1.45),
      });
    }

    // Parapet wall along face k (skip face k=0 where entry stairs descend to the dock!)
    if (k !== 0) {
      const fAngle = k * (Math.PI / 4);
      const wallHolder = new THREE.Group();
      wallHolder.rotation.y = -fAngle;
      addMesh(wallHolder, parapetSideGeo, mFoundStone, 'foundation', [3.04, 2.34, 0]);
      addMesh(wallHolder, parapetCopingGeo, mFoundStoneDark, 'foundation', [3.04, 2.61, 0]);
      foundationGroup.add(wallHolder);

      if (CUTAWAY_FACES.has(k)) {
        cutawayEntries.push({
          object: wallHolder,
          basePos: wallHolder.position.clone(),
          slideOffset: new THREE.Vector3(Math.cos(fAngle) * 1.4, -0.25, Math.sin(fAngle) * 1.4),
        });
      }
    }
  }

  // Hollow Octagonal Ashlar Stone Base Plinth of the Tower (y = 2.08 to 3.18)
  for (let k = 0; k < 8; k++) {
    const fAngle = k * (Math.PI / 4);
    const holder = new THREE.Group();
    holder.rotation.y = -fAngle;
    foundationGroup.add(holder);

    const rO0 = towerOuterRadiusAt(2.08) + 0.08;
    const rO1 = towerOuterRadiusAt(3.18) + 0.04;
    const rI0 = towerInnerRadiusAt(2.08);
    const rI1 = towerInnerRadiusAt(3.18);

    if (k === 0) {
      // Split plinth on +X for the arched entrance doorway opening!
      const leftJamb = trackGeo(createOctagonWallPanelGeo(rO0, rO1, rI0, rI1, 2.08, 3.18, -1, -0.46));
      const rightJamb = trackGeo(createOctagonWallPanelGeo(rO0, rO1, rI0, rI1, 2.08, 3.18, 0.46, 1));
      addMesh(holder, leftJamb, mFoundStone, 'foundation');
      addMesh(holder, rightJamb, mFoundStone, 'foundation');
    } else {
      const plinthGeo = trackGeo(createOctagonWallPanelGeo(rO0, rO1, rI0, rI1, 2.08, 3.18));
      addMesh(holder, plinthGeo, mFoundStone, 'foundation');
    }

    // Chamfered water-table stone cornice ledge at top of stone plinth (y = 3.16)
    const ledgeW = rO1 * OCT_TAN * 2 + 0.06;
    const ledgeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.1, ledgeW));
    addMesh(holder, ledgeGeo, mFoundStoneDark, 'foundation', [rO1 + 0.02, 3.18, 0]);

    if (CUTAWAY_FACES.has(k)) {
      cutawayEntries.push({
        object: holder,
        basePos: holder.position.clone(),
        slideOffset: new THREE.Vector3(Math.cos(fAngle) * 1.45, 0, Math.sin(fAngle) * 1.45),
      });
    }
  }

  // Arched Entrance Porch Assembly (mounted on +X face k = 0)
  const porchGroup = new THREE.Group();
  porchGroup.name = 'ArchedEntrancePorch';
  foundationGroup.add(porchGroup);

  // Foundation plinth & 2 crisp descending stone entry steps meeting the timber dock stairs cleanly at x = 3.40, y = 1.98
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(0.92, 0.24, 1.54)), mFoundStoneDark, 'foundation', [2.56, 2.16, 0]);
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.16, 1.4)), mFoundStone, 'foundation', [3.09, 2.04, 0]);
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.14, 1.44)), mFoundStone, 'foundation', [3.29, 1.91, 0]);

  // Porch stone masonry side walls & corner buttress piers
  const porchSideGeo = trackGeo(new THREE.BoxGeometry(0.84, 1.62, 0.26));
  addMesh(porchGroup, porchSideGeo, mFoundStone, 'foundation', [2.58, 3.06, 0.62]);
  addMesh(porchGroup, porchSideGeo, mFoundStone, 'foundation', [2.58, 3.06, -0.62]);

  // Stepped stone archway voussoir blocks over doorway
  const archTopGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.24, 1.48));
  addMesh(porchGroup, archTopGeo, mFoundStoneDark, 'foundation', [2.58, 3.84, 0]);
  const archCornerGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.28));
  addMesh(porchGroup, archCornerGeo, mFoundStoneDark, 'foundation', [2.88, 3.64, 0.44], [Math.PI / 4, 0, 0]);
  addMesh(porchGroup, archCornerGeo, mFoundStoneDark, 'foundation', [2.88, 3.64, -0.44], [Math.PI / 4, 0, 0]);

  // Recessed Arched Wooden Plank Door + Iron Hinges + Ring Handle
  const doorMainGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.24, 0.88));
  addMesh(porchGroup, doorMainGeo, mPorchWood, 'foundation', [2.46, 2.92, 0]);
  const doorArchGeo = trackGeo(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 10, 1, false, 0, Math.PI));
  addMesh(porchGroup, doorArchGeo, mPorchWood, 'foundation', [2.46, 3.52, 0], [Math.PI / 2, 0, -Math.PI / 2]);

  // Door outer wooden arch frame & forged iron strap hinges
  const hingeGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.07, 0.34));
  addMesh(porchGroup, hingeGeo, mPorchIron, 'foundation', [2.54, 3.24, -0.26]);
  addMesh(porchGroup, hingeGeo, mPorchIron, 'foundation', [2.54, 2.62, -0.26]);
  const handleRingGeo = trackGeo(new THREE.TorusGeometry(0.075, 0.022, 6, 10));
  addMesh(porchGroup, handleRingGeo, mPorchIron, 'foundation', [2.56, 2.92, 0.26], [0, Math.PI / 2, 0]);

  // Pitched Cedar-Timber Gable Roof over Entrance Porch
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.82, 0);
  gableShape.lineTo(0.82, 0);
  gableShape.lineTo(0, 0.68);
  gableShape.closePath();
  const gableGeo = trackGeo(
    new THREE.ExtrudeGeometry(gableShape, { depth: 1.06, bevelEnabled: false })
  );
  gableGeo.rotateY(Math.PI / 2);
  addMesh(porchGroup, gableGeo, mPorchWoodDark, 'foundation', [2.08, 3.92, 0]);

  // Front decorative timber truss beams on gable triangle
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(0.08, 0.56, 0.09)), mPorchWood, 'foundation', [3.14, 4.22, 0]);
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(0.08, 0.09, 1.48)), mPorchWood, 'foundation', [3.14, 3.96, 0]);

  // Two angled shingled roof slopes + timber ridge beam
  const roofSlopeGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.12, 1.18));
  addMesh(porchGroup, roofSlopeGeo, mPorchShingle, 'foundation', [2.62, 4.28, 0.45], [0.68, 0, 0]);
  addMesh(porchGroup, roofSlopeGeo, mPorchShingle, 'foundation', [2.62, 4.28, -0.45], [-0.68, 0, 0]);
  addMesh(porchGroup, trackGeo(new THREE.BoxGeometry(1.3, 0.14, 0.14)), mPorchWoodDark, 'foundation', [2.62, 4.64, 0]);

  // Hanging Warm Wall Lantern on right porch pillar (matching Porch Detail callout)
  const lanternBracket = new THREE.Group();
  lanternBracket.position.set(3.08, 3.52, 0.72);
  addMesh(lanternBracket, trackGeo(new THREE.BoxGeometry(0.24, 0.05, 0.05)), mPorchIron, 'foundation', [0.06, 0.1, 0]);
  addMesh(lanternBracket, trackGeo(new THREE.BoxGeometry(0.04, 0.16, 0.04)), mPorchIron, 'foundation', [0.16, 0.02, 0]);
  addMesh(lanternBracket, trackGeo(new THREE.ConeGeometry(0.14, 0.12, 4)), mPorchIron, 'foundation', [0.16, -0.06, 0], [0, Math.PI / 4, 0]);
  addMesh(lanternBracket, trackGeo(new THREE.BoxGeometry(0.14, 0.18, 0.14)), wallLanternMat, 'foundation', [0.16, -0.18, 0]);
  addMesh(lanternBracket, trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.18)), mPorchIron, 'foundation', [0.16, -0.28, 0]);
  porchGroup.add(lanternBracket);

  explodables.push({
    object: foundationGroup,
    basePos: foundationGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, -0.45, 0),
  });

  // ============================================================================
  // 02. RED-AND-WHITE STRIPED OCTAGONAL BRICK TOWER & RECESSED WINDOWS
  // ============================================================================
  const towerShellGroup = new THREE.Group();
  towerShellGroup.name = 'StripedOctagonalBrickTower';
  towerExportRoot.add(towerShellGroup);

  const bands: Array<{ y0: number; y1: number; red: boolean; windowFaces: number[] }> = [
    { y0: 3.18, y1: 4.12, red: true, windowFaces: [4] },
    { y0: 4.12, y1: 5.04, red: false, windowFaces: [0, 2, 6] },
    { y0: 5.04, y1: 5.94, red: true, windowFaces: [] },
    { y0: 5.94, y1: 6.84, red: false, windowFaces: [1, 4, 7] },
    { y0: 6.84, y1: 7.72, red: true, windowFaces: [] },
    { y0: 7.72, y1: 8.62, red: false, windowFaces: [0, 2, 5] },
    { y0: 8.62, y1: 9.52, red: true, windowFaces: [4, 7] },
  ];

  // Create one face holder per octagon facet so cutaway affects the front 3 facets cleanly
  const towerFaceGroups: THREE.Group[] = [];
  for (let k = 0; k < 8; k++) {
    const fAngle = k * (Math.PI / 4);
    const fg = new THREE.Group();
    fg.name = `TowerFacet_${k}`;
    fg.rotation.y = -fAngle;
    towerShellGroup.add(fg);
    towerFaceGroups.push(fg);

    if (CUTAWAY_FACES.has(k)) {
      cutawayEntries.push({
        object: fg,
        basePos: fg.position.clone(),
        slideOffset: new THREE.Vector3(Math.cos(fAngle) * 1.65, 0.15, Math.sin(fAngle) * 1.65),
      });
    }
  }

  for (const band of bands) {
    const mat = band.red ? mTowerRed : mTowerWhite;
    const rO0 = towerOuterRadiusAt(band.y0);
    const rO1 = towerOuterRadiusAt(band.y1);
    const rI0 = towerInnerRadiusAt(band.y0);
    const rI1 = towerInnerRadiusAt(band.y1);

    for (let k = 0; k < 8; k++) {
      const fg = towerFaceGroups[k];
      const hasWindow = band.windowFaces.includes(k);
      // Skip porch roof intersection doorway opening on band 0 face 0
      const isPorchDoorTop = band.y0 < 3.5 && k === 0;

      if (isPorchDoorTop) {
        // Leave inner archway clear up to y = 3.68
        const yArch = 3.68;
        const rOA = towerOuterRadiusAt(yArch);
        const rIA = towerInnerRadiusAt(yArch);
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rO0, rOA, rI0, rIA, band.y0, yArch, -1, -0.46)), mat, 'tower');
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rO0, rOA, rI0, rIA, band.y0, yArch, 0.46, 1)), mat, 'tower');
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rOA, rO1, rIA, rI1, yArch, band.y1, -1, 1)), mat, 'tower');
      } else if (hasWindow) {
        const wy0 = band.y0 + 0.16;
        const wy1 = band.y1 - 0.16;
        const wu = 0.36;
        const rOW0 = towerOuterRadiusAt(wy0);
        const rOW1 = towerOuterRadiusAt(wy1);
        const rIW0 = towerInnerRadiusAt(wy0);
        const rIW1 = towerInnerRadiusAt(wy1);

        // Sill, Left Jamb, Right Jamb, Lintel masonry blocks
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rO0, rOW0, rI0, rIW0, band.y0, wy0, -1, 1)), mat, 'tower');
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rOW0, rOW1, rIW0, rIW1, wy0, wy1, -1, -wu)), mat, 'tower');
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rOW0, rOW1, rIW0, rIW1, wy0, wy1, wu, 1)), mat, 'tower');
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rOW1, rO1, rIW1, rI1, wy1, band.y1, -1, 1)), mat, 'tower');

        // Recessed Window Assembly (dark timber frame, 4-pane mullions, glass & projecting sill)
        const midY = (wy0 + wy1) * 0.5;
        const winH = wy1 - wy0;
        const midR = towerOuterRadiusAt(midY);
        const winW = wu * midR * OCT_TAN * 2;
        const tiltZ = Math.atan2(rOW0 - rOW1, winH);

        const winGroup = new THREE.Group();
        winGroup.position.set(midR - 0.12, midY, 0);
        winGroup.rotation.z = tiltZ;
        fg.add(winGroup);

        // Dark recessed window glass pane
        addMesh(winGroup, trackGeo(new THREE.BoxGeometry(0.06, winH - 0.06, winW - 0.06)), mWindowGlass, 'tower', [0, 0, 0], undefined, false);
        // Cross mullions
        addMesh(winGroup, trackGeo(new THREE.BoxGeometry(0.09, winH - 0.04, 0.045)), mTowerWoodTrim, 'tower', [0.02, 0, 0], undefined, false);
        addMesh(winGroup, trackGeo(new THREE.BoxGeometry(0.09, 0.045, winW - 0.04)), mTowerWoodTrim, 'tower', [0.02, 0, 0], undefined, false);
        // Projecting stone sill & timber lintel
        addMesh(winGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.08, winW + 0.14)), mTowerQuoin, 'tower', [0.1, -winH * 0.5 - 0.02, 0]);
        addMesh(winGroup, trackGeo(new THREE.BoxGeometry(0.2, 0.08, winW + 0.1)), mTowerWoodTrim, 'tower', [0.08, winH * 0.5 + 0.02, 0]);
      } else {
        addMesh(fg, trackGeo(createOctagonWallPanelGeo(rO0, rO1, rI0, rI1, band.y0, band.y1)), mat, 'tower');
      }

      // Vertical corner stone quoin blocks along the right edge of each facet
      const midY = (band.y0 + band.y1) * 0.5;
      const midR = towerOuterRadiusAt(midY);
      const qZ = midR * OCT_TAN;
      const quoinH = (band.y1 - band.y0) * 0.44;
      const quoinGeo = trackGeo(new THREE.BoxGeometry(0.09, quoinH, 0.14));
      addMesh(
        fg,
        quoinGeo,
        mTowerQuoin,
        'tower',
        [midR - 0.01, midY + (band.red ? 0.14 : -0.14), qZ - 0.04],
        [0, 0, 0.095],
        false
      );
    }
  }

  explodables.push({
    object: towerShellGroup,
    basePos: towerShellGroup.position.clone(),
    explodeOffset: new THREE.Vector3(-1.15, 0.45, 0),
  });

  // ============================================================================
  // 03. FOUR-LEVEL INTERIOR QUARTERS, STORAGE LEVELS & CENTRAL SPIRAL STAIRCASE
  // ============================================================================
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'FourLevelInteriorAndStairs';
  towerExportRoot.add(interiorGroup);

  const STAIR_CX = 0.0;
  const STAIR_CZ = -0.12;

  // Level Floor Slabs with real circular stairwell cutouts on Levels 2, 3, AND 4!
  const lvl1Floor = trackGeo(createOctagonFloorGeo(towerInnerRadiusAt(2.18) + 0.06, 0.14));
  addMesh(interiorGroup, lvl1Floor, mIntFloor, 'interior', [0, 2.08, 0]);

  const lvl2Floor = trackGeo(
    createOctagonFloorGeo(towerInnerRadiusAt(4.38) + 0.06, 0.14, {
      kind: 'circle',
      cx: STAIR_CX,
      cz: STAIR_CZ,
      r: 0.68,
    })
  );
  addMesh(interiorGroup, lvl2Floor, mIntFloor, 'interior', [0, 4.28, 0]);

  const lvl3Floor = trackGeo(
    createOctagonFloorGeo(towerInnerRadiusAt(6.28) + 0.06, 0.14, {
      kind: 'circle',
      cx: STAIR_CX,
      cz: STAIR_CZ,
      r: 0.66,
    })
  );
  addMesh(interiorGroup, lvl3Floor, mIntFloor, 'interior', [0, 6.18, 0]);

  const lvl4Floor = trackGeo(
    createOctagonFloorGeo(towerInnerRadiusAt(8.12) + 0.06, 0.14, {
      kind: 'circle',
      cx: STAIR_CX,
      cz: STAIR_CZ,
      r: 0.62,
    })
  );
  addMesh(interiorGroup, lvl4Floor, mIntFloor, 'interior', [0, 8.02, 0]);

  // --- ARCHITECTURAL INTERIOR FRAMING (Ceiling Joists, Wall Baseboards, Pilasters & Warm Sconces) ---
  const ceilingLevels: Array<{ y: number; r: number }> = [
    { y: 4.23, r: towerInnerRadiusAt(4.28) - 0.06 },
    { y: 6.13, r: towerInnerRadiusAt(6.18) - 0.06 },
    { y: 7.97, r: towerInnerRadiusAt(8.02) - 0.06 },
    { y: 9.49, r: towerInnerRadiusAt(9.54) - 0.06 },
  ];
  for (const cl of ceilingLevels) {
    // Twin heavy main timber girders framing left & right of central stairwell
    for (const bx of [-0.82, 0.82]) {
      if (Math.abs(bx) < cl.r - 0.16) {
        const span = Math.sqrt(Math.max(0.25, cl.r * cl.r - bx * bx)) * 1.84;
        addMesh(
          interiorGroup,
          trackGeo(new THREE.BoxGeometry(0.09, 0.1, span)),
          mIntWoodDark,
          'interior',
          [bx, cl.y, 0],
          undefined,
          false
        );
      }
    }
    // Cross ceiling joists at front & back
    for (const bz of [-0.9, 0.68]) {
      if (Math.abs(bz) < cl.r - 0.16) {
        const span = Math.sqrt(Math.max(0.25, cl.r * cl.r - bz * bz)) * 1.82;
        addMesh(
          interiorGroup,
          trackGeo(new THREE.BoxGeometry(span, 0.08, 0.08)),
          mIntWood,
          'interior',
          [0, cl.y + 0.01, bz],
          undefined,
          false
        );
      }
    }
  }

  // Interior timber baseboards & corner pilasters on the 5 solid back facets (k = 0, 4, 5, 6, 7)
  const solidBackFacets = [0, 4, 5, 6, 7];
  const floorBandRanges: Array<[number, number]> = [
    [2.22, 4.28],
    [4.42, 6.18],
    [6.32, 8.02],
    [8.16, 9.54],
  ];
  for (const [fy0, fy1] of floorBandRanges) {
    const rBot = towerInnerRadiusAt(fy0) - 0.03;
    const rMid = towerInnerRadiusAt((fy0 + fy1) * 0.5) - 0.03;
    const h = fy1 - fy0;
    const tilt = Math.atan2(towerInnerRadiusAt(fy0) - towerInnerRadiusAt(fy1), h);
    for (const k of solidBackFacets) {
      const fAngle = k * (Math.PI / 4);
      const trimHolder = new THREE.Group();
      trimHolder.rotation.y = -fAngle;
      interiorGroup.add(trimHolder);

      const faceW = rBot * OCT_TAN * 2 - 0.04;
      // Skip baseboard across ground floor entrance doorway on k=0
      if (!(fy0 < 2.5 && k === 0)) {
        addMesh(
          trimHolder,
          trackGeo(new THREE.BoxGeometry(0.06, 0.14, faceW)),
          mIntWoodDark,
          'interior',
          [rBot - 0.01, fy0 + 0.07, 0],
          undefined,
          false
        );
      }
      // Corner timber pilaster beam along facet miter
      addMesh(
        trimHolder,
        trackGeo(new THREE.BoxGeometry(0.07, h - 0.06, 0.07)),
        mIntWoodDark,
        'interior',
        [rMid - 0.02, (fy0 + fy1) * 0.5, rMid * OCT_TAN - 0.03],
        [0, 0, tilt],
        false
      );
    }
  }

  // Helper to mount a warm glowing wall sconce lantern on interior walls
  const addWallSconce = (x: number, y: number, z: number, rotY: number) => {
    const sconce = new THREE.Group();
    sconce.position.set(x, y, z);
    sconce.rotation.y = rotY;
    interiorGroup.add(sconce);
    addMesh(sconce, trackGeo(new THREE.BoxGeometry(0.12, 0.18, 0.04)), mIntIron, 'interior', [0, 0, 0], undefined, false);
    addMesh(sconce, trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.12)), mIntIron, 'interior', [0, 0.02, 0.06], undefined, false);
    addMesh(sconce, trackGeo(new THREE.CylinderGeometry(0.055, 0.045, 0.13, 6)), mIntLampGlow, 'interior', [0, 0.07, 0.11], undefined, false);
    addMesh(sconce, trackGeo(new THREE.ConeGeometry(0.075, 0.06, 6)), mIntBrass, 'interior', [0, 0.15, 0.11], undefined, false);
  };

  addWallSconce(0.0, 3.62, -1.62, 0);
  addWallSconce(-0.08, 5.56, -1.44, 0);
  addWallSconce(-0.62, 7.42, -1.04, Math.PI * 0.22);

  // Warm Interior Cutaway Fill PointLights (excluded from GLB/OBJ export!)
  const interiorLightConfigs: Array<{ pos: [number, number, number]; intensity: number; dist: number }> = [
    { pos: [0.0, 3.55, 0.25], intensity: 2.4, dist: 4.8 },
    { pos: [0.0, 5.48, 0.18], intensity: 2.2, dist: 4.4 },
    { pos: [0.0, 7.36, 0.16], intensity: 2.1, dist: 4.0 },
    { pos: [0.0, 9.05, 0.12], intensity: 2.2, dist: 3.8 },
  ];
  for (const cfg of interiorLightConfigs) {
    const pLight = new THREE.PointLight(0xffd79b, cfg.intensity, cfg.dist, 1.5);
    pLight.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    pLight.userData.excludeFromExport = true;
    interiorGroup.add(pLight);
  }

  // --- BOLD SOLID-RISER CENTRAL SPIRAL STAIRCASE (Levels 1 -> 4, y = 2.22 to 8.16) ---
  const stairGroup = new THREE.Group();
  stairGroup.name = 'CentralSpiralStaircase';
  stairGroup.position.set(STAIR_CX, 0, STAIR_CZ);
  interiorGroup.add(stairGroup);

  // Heavy Stone & Timber Spiral Stair Base Plinth (matches Ground Floor Plan "SPIRAL STAIR BASE")
  addMesh(stairGroup, trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 8)), mIntIron, 'interior', [0, 2.31, 0]);
  // Sturdy Central Newel Column spanning Ground Floor plinth up to Level 4 Watch Room finial!
  addMesh(
    stairGroup,
    trackGeo(new THREE.CylinderGeometry(0.135, 0.155, 6.66, 10)),
    mIntWoodDark,
    'interior',
    [0, 5.55, 0]
  );
  // Decorative forged-iron collar bands at every floor & brass finial orb atop Level 4 newel
  for (const cy of [2.42, 4.35, 6.25, 8.09, 8.86]) {
    addMesh(stairGroup, trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.08, 10)), mIntIron, 'interior', [0, cy, 0], undefined, false);
  }
  addMesh(stairGroup, trackGeo(new THREE.SphereGeometry(0.13, 10, 8)), mIntBrass, 'interior', [0, 8.98, 0], undefined, false);

  // 35 Chunky Watertight Extruded Wedge Steps (Solid Riser + Overhanging Light Oak Tread Nosing)
  const totalSteps = 35;
  const stairStartY = 2.22;
  const stairEndY = 8.16;
  const stepRise = (stairEndY - stairStartY) / totalSteps; // ~0.1697 u per step
  const stepAngStep = 0.222; // ~12.7° per step -> starts at +X door (14°), arrives cleanly at +Z on Level 4 (87°)!
  const stepAng0 = 0.25;

  const wedgeBodyGeo = trackGeo(createSpiralWedgeStepGeo(0.12, 0.58, stepAngStep + 0.055, stepRise + 0.03));
  const wedgeTopGeo = trackGeo(createSpiralWedgeStepGeo(0.12, 0.615, stepAngStep + 0.075, 0.048));
  const wedgeTopUpperGeo = trackGeo(createSpiralWedgeStepGeo(0.12, 0.56, stepAngStep + 0.075, 0.048));
  const wedgeBodyUpperGeo = trackGeo(createSpiralWedgeStepGeo(0.12, 0.53, stepAngStep + 0.055, stepRise + 0.03));
  const outerSkirtGeo = trackGeo(new THREE.BoxGeometry(0.055, stepRise + 0.07, 0.175));
  const balusterGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.56, 0.036));
  const handrailNodes: THREE.Vector3[] = [];

  for (let s = 0; s < totalSteps; s++) {
    const baseY = stairStartY + s * stepRise;
    const ang = stepAng0 + s * stepAngStep;
    const isTopFlight = s >= 29; // slightly trimmer radius for top 6 steps entering Level 4 opening (r=0.62)
    const rOut = isTopFlight ? 0.56 : 0.615;

    // Solid dark cedar riser wedge (zero floating air gap between steps!)
    addMesh(
      stairGroup,
      isTopFlight ? wedgeBodyUpperGeo : wedgeBodyGeo,
      mIntWoodDark,
      'interior',
      [0, Math.max(stairStartY, baseY - 0.02), 0],
      [0, -ang, 0],
      true,
      30
    );

    // Contrasting lighter honey-oak overhanging tread cap so every single step reads crisply!
    addMesh(
      stairGroup,
      isTopFlight ? wedgeTopUpperGeo : wedgeTopGeo,
      s % 2 === 0 ? mIntWoodLight : mIntWood,
      'interior',
      [0, baseY + stepRise - 0.045, 0],
      [0, -ang, 0],
      true,
      28
    );

    // Outer stepped timber stringer skirt fascia
    const sx = Math.cos(ang) * (rOut - 0.01);
    const sz = Math.sin(ang) * (rOut - 0.01);
    addMesh(
      stairGroup,
      outerSkirtGeo,
      mIntWoodDark,
      'interior',
      [sx, baseY + stepRise * 0.48, sz],
      [0, -ang, 0],
      false
    );

    // Vertical iron/wood baluster post rising cleanly to the helical handrail
    const bx = Math.cos(ang) * (rOut - 0.02);
    const bz = Math.sin(ang) * (rOut - 0.02);
    addMesh(
      stairGroup,
      balusterGeo,
      s % 4 === 0 ? mIntWoodDark : mIntIron,
      'interior',
      [bx, baseY + stepRise + 0.27, bz],
      [0, -ang, 0],
      false
    );
    handrailNodes.push(new THREE.Vector3(bx, baseY + stepRise + 0.56, bz));
  }

  // Heavy Starter Newel Post at Ground Floor Spiral Stair Base
  const startNewelX = Math.cos(stepAng0 - 0.14) * 0.62;
  const startNewelZ = Math.sin(stepAng0 - 0.14) * 0.62;
  addMesh(stairGroup, trackGeo(new THREE.BoxGeometry(0.11, 0.86, 0.11)), mIntWoodDark, 'interior', [startNewelX, 2.65, startNewelZ]);
  addMesh(stairGroup, trackGeo(new THREE.SphereGeometry(0.075, 8, 6)), mIntBrass, 'interior', [startNewelX, 3.12, startNewelZ], undefined, false);
  handrailNodes.unshift(new THREE.Vector3(startNewelX, 3.04, startNewelZ));

  // Bold Smooth Continuous Helical Timber Handrail
  const railCurve = new THREE.CatmullRomCurve3(handrailNodes);
  const railTubeGeo = trackGeo(new THREE.TubeGeometry(railCurve, 96, 0.045, 8, false));
  addMesh(stairGroup, railTubeGeo, mIntWoodDark, 'interior', undefined, undefined, false);

  // Helper to build protective curved Stairwell Floor Curbs & Guardrail Balustrades around Level 2, 3, & 4 openings
  const addStairwellGuardrail = (floorY: number, holeR: number, exitAngle: number) => {
    const segs = 14;
    const curbR = holeR + 0.02;
    const guardPostGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.56, 0.045));
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      // Leave a ~105° open walk-off gap centered around exitAngle
      const a = exitAngle + 0.92 + (i / segs) * (Math.PI * 2 - 1.84);
      const px = Math.cos(a) * curbR;
      const pz = Math.sin(a) * curbR;
      if (i % 2 === 0 || i === segs) {
        addMesh(stairGroup, guardPostGeo, mIntWoodDark, 'interior', [px, floorY + 0.28, pz], [0, -a, 0], false);
      }
      railPts.push(new THREE.Vector3(px, floorY + 0.56, pz));
    }
    const gCurve = new THREE.CatmullRomCurve3(railPts);
    addMesh(stairGroup, trackGeo(new THREE.TubeGeometry(gCurve, 24, 0.036, 6, false)), mIntWood, 'interior', undefined, undefined, false);
    // Low floor trim ring around stairwell rim
    addMesh(
      stairGroup,
      trackGeo(new THREE.TorusGeometry(holeR + 0.01, 0.028, 6, 24)),
      mIntWoodDark,
      'interior',
      [0, floorY + 0.015, 0],
      [Math.PI / 2, 0, 0],
      false
    );
  };

  // Level 2 landing exit ~ 167° (2.91 rad), Level 3 exit ~ 307° (5.36 rad), Level 4 Watch Room exit ~ 87° (1.52 rad)
  addStairwellGuardrail(4.42, 0.68, 2.91);
  addStairwellGuardrail(6.32, 0.66, 5.36);
  addStairwellGuardrail(8.16, 0.62, 1.52);

  // --- REUSABLE HIGH-DETAIL INTERIOR PROP HELPERS ---
  const addBracedCrate = (x: number, y: number, z: number, size = 0.4, rotY = 0) => {
    const cg = new THREE.Group();
    cg.position.set(x, y + size * 0.5, z);
    cg.rotation.y = rotY;
    interiorGroup.add(cg);

    // Core wood plank box
    addMesh(cg, trackGeo(new THREE.BoxGeometry(size - 0.04, size - 0.04, size - 0.04)), mIntWoodLight, 'interior', [0, 0, 0], undefined, false);
    // Protruding corner framing slats + diagonal brace on front/sides
    const frameT = 0.045;
    const h = size * 0.5 - frameT * 0.45;
    const barGeoX = trackGeo(new THREE.BoxGeometry(size, frameT, frameT));
    const barGeoY = trackGeo(new THREE.BoxGeometry(frameT, size, frameT));
    const barGeoZ = trackGeo(new THREE.BoxGeometry(frameT, frameT, size));
    for (const sy of [-h, h]) {
      for (const sz of [-h, h]) addMesh(cg, barGeoX, mIntWoodDark, 'interior', [0, sy, sz], undefined, false);
      for (const sx of [-h, h]) addMesh(cg, barGeoZ, mIntWoodDark, 'interior', [sx, sy, 0], undefined, false);
    }
    for (const sx of [-h, h]) {
      for (const sz of [-h, h]) addMesh(cg, barGeoY, mIntWoodDark, 'interior', [sx, 0, sz], undefined, false);
    }
    // Crisp outer outline proxy on front diagonal brace
    addMesh(cg, trackGeo(new THREE.BoxGeometry(size * 1.15, frameT * 0.9, 0.03)), mIntWood, 'interior', [0, 0, h + 0.005], [0, 0, Math.PI / 4], true);
  };

  const barrelBodyGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.175, 0.44, 10));
  const barrelHoopGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.036, 10));
  const barrelLidGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 10));

  const addBarrel = (x: number, y: number, z: number, copper = false) => {
    addMesh(interiorGroup, barrelBodyGeo, copper ? mIntCopper : mIntWoodDark, 'interior', [x, y + 0.22, z], undefined, true, 35);
    addMesh(interiorGroup, barrelHoopGeo, mIntIron, 'interior', [x, y + 0.1, z], undefined, false);
    addMesh(interiorGroup, barrelHoopGeo, mIntIron, 'interior', [x, y + 0.34, z], undefined, false);
    addMesh(interiorGroup, barrelLidGeo, copper ? mIntBrass : mIntWoodLight, 'interior', [x, y + 0.445, z], undefined, false);
  };

  const addRopeCoil = (x: number, y: number, z: number) => {
    for (let r = 0; r < 3; r++) {
      addMesh(
        interiorGroup,
        trackGeo(new THREE.TorusGeometry(0.12 - r * 0.01, 0.025, 6, 12)),
        mIntWoodLight,
        'interior',
        [x, y + 0.025 + r * 0.038, z],
        [Math.PI / 2, 0, r * 0.4],
        false
      );
    }
  };

  // --- LEVEL 1: GROUND FLOOR QUARTERS (y = 2.22..4.28) ---
  // Striped Woven Nautical Rug + Framed Cellar Floor Hatch with iron pull ring
  addMesh(interiorGroup, trackGeo(new THREE.BoxGeometry(0.86, 0.024, 0.62)), mIntRug, 'interior', [0.46, 2.232, 0.62], [0, -0.18, 0], false);
  addMesh(interiorGroup, trackGeo(new THREE.BoxGeometry(0.74, 0.028, 0.5)), mIntPlaster, 'interior', [0.46, 2.234, 0.62], [0, -0.18, 0], false);
  addMesh(interiorGroup, trackGeo(new THREE.BoxGeometry(0.62, 0.032, 0.38)), mIntRug, 'interior', [0.46, 2.236, 0.62], [0, -0.18, 0], false);

  const cellarHatch = new THREE.Group();
  cellarHatch.position.set(-0.24, 2.22, 0.92);
  interiorGroup.add(cellarHatch);
  addMesh(cellarHatch, trackGeo(new THREE.BoxGeometry(0.56, 0.04, 0.48)), mIntWoodDark, 'interior', [0, 0.02, 0], undefined, true);
  addMesh(cellarHatch, trackGeo(new THREE.BoxGeometry(0.46, 0.05, 0.38)), mIntWood, 'interior', [0, 0.025, 0], undefined, false);
  addMesh(cellarHatch, trackGeo(new THREE.TorusGeometry(0.045, 0.012, 6, 10)), mIntIron, 'interior', [0.12, 0.055, 0], [Math.PI / 2, 0, 0], false);

  // Detailed Double Wooden Bunk Beds (posts, headboards, guardrails, ladders, footlockers, quilts & pillows)
  const addBunkBed = (x: number, y: number, z: number, rotY: number) => {
    const bunk = new THREE.Group();
    bunk.position.set(x, y, z);
    bunk.rotation.y = rotY;
    interiorGroup.add(bunk);

    const postGeo = trackGeo(new THREE.BoxGeometry(0.065, 1.38, 0.065));
    const posts: Array<[number, number]> = [
      [-0.43, -0.23],
      [0.43, -0.23],
      [-0.43, 0.23],
      [0.43, 0.23],
    ];
    for (const [px, pz] of posts) {
      addMesh(bunk, postGeo, mIntWoodDark, 'interior', [px, 0.69, pz], undefined, true);
    }
    // Slatted headboard & footboard panels
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.05, 0.42, 0.46)), mIntWood, 'interior', [-0.43, 0.48, 0], undefined, false);
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.05, 0.36, 0.46)), mIntWood, 'interior', [-0.43, 1.12, 0], undefined, false);
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.05, 0.28, 0.46)), mIntWood, 'interior', [0.43, 0.4, 0], undefined, false);
    // Upper bunk safety guardrail
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.58, 0.05, 0.04)), mIntWoodDark, 'interior', [-0.12, 1.14, 0.23], undefined, false);
    // Under-bed wooden footlocker chest
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.52, 0.18, 0.38)), mIntWoodDark, 'interior', [-0.08, 0.09, 0.02], undefined, true);
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.08, 0.05, 0.03)), mIntBrass, 'interior', [-0.08, 0.14, 0.22], undefined, false);

    // Lower & Upper mattresses, folded blankets & plump pillows
    for (const by of [0.24, 0.88]) {
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.88, 0.07, 0.48)), mIntWood, 'interior', [0, by, 0], undefined, true);
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.82, 0.095, 0.42)), mIntLinen, 'interior', [0, by + 0.075, 0], undefined, false);
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.58, 0.105, 0.44)), mIntBunkBlue, 'interior', [0.11, by + 0.088, 0], undefined, false);
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.445)), mIntCrimson, 'interior', [-0.14, by + 0.09, 0], undefined, false);
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.2, 0.085, 0.32)), mIntLinen, 'interior', [-0.28, by + 0.15, 0], [0, 0, -0.14], false);
    }
    // Framed side access ladder
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.035, 1.02, 0.035)), mIntWoodDark, 'interior', [0.16, 0.56, 0.25], undefined, false);
    addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.035, 1.02, 0.035)), mIntWoodDark, 'interior', [0.36, 0.56, 0.25], undefined, false);
    for (let r = 0; r < 4; r++) {
      addMesh(bunk, trackGeo(new THREE.BoxGeometry(0.2, 0.035, 0.035)), mIntWoodLight, 'interior', [0.26, 0.22 + r * 0.24, 0.25], undefined, false);
    }
  };

  addBunkBed(-0.98, 2.22, -0.66, 0.65);
  addBunkBed(0.84, 2.22, -0.96, -0.45);

  // Keeper's Writing Desk, Drawers, Logbook, Rolled Chart, Banker's Lamp, Slatted Chair & Wall Map
  const deskGroup = new THREE.Group();
  deskGroup.position.set(-1.06, 2.22, 0.44);
  deskGroup.rotation.y = Math.PI * 0.34;
  interiorGroup.add(deskGroup);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.7, 0.065, 0.4)), mIntWoodLight, 'interior', [0, 0.52, 0], undefined, true);
  // 3-Drawer right pedestal with brass pull knobs
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.49, 0.36)), mIntWoodDark, 'interior', [0.2, 0.245, 0], undefined, true);
  for (let d = 0; d < 3; d++) {
    addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.2, 0.11, 0.03)), mIntWood, 'interior', [0.2, 0.11 + d * 0.145, 0.18], undefined, false);
    addMesh(deskGroup, trackGeo(new THREE.SphereGeometry(0.018, 6, 6)), mIntBrass, 'interior', [0.2, 0.11 + d * 0.145, 0.205], undefined, false);
  }
  // Left turned legs
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.055, 0.49, 0.055)), mIntWoodDark, 'interior', [-0.3, 0.245, -0.15], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.055, 0.49, 0.055)), mIntWoodDark, 'interior', [-0.3, 0.245, 0.15], undefined, false);
  // Open leather-bound Logbook, inkwell, rolled coastal chart & glowing brass desk lamp
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.22, 0.025, 0.16)), mIntCrimson, 'interior', [-0.1, 0.562, 0.03], [0, 0.14, 0], false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.19, 0.03, 0.13)), mIntPlaster, 'interior', [-0.1, 0.57, 0.03], [0, 0.14, 0], false);
  addMesh(deskGroup, trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6)), mIntPlaster, 'interior', [-0.26, 0.575, -0.06], [0, 0.4, Math.PI / 2], false);
  addMesh(deskGroup, trackGeo(new THREE.CylinderGeometry(0.025, 0.03, 0.05, 6)), mIntIron, 'interior', [0.04, 0.58, -0.06], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.05, 8)), mIntBrass, 'interior', [0.22, 0.575, -0.08], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6)), mIntBrass, 'interior', [0.22, 0.64, -0.08], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.CylinderGeometry(0.065, 0.095, 0.11, 8)), mIntLampGlow, 'interior', [0.22, 0.72, -0.08], undefined, false);
  // Slatted Wooden Keeper's Chair
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.28, 0.045, 0.28)), mIntWoodLight, 'interior', [-0.08, 0.31, 0.34], undefined, true);
  for (const [lx, lz] of [[-0.11, 0.23], [0.11, 0.23], [-0.11, 0.45], [0.11, 0.45]]) {
    addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.04, 0.31, 0.04)), mIntWoodDark, 'interior', [-0.08 + lx, 0.155, lz], undefined, false);
  }
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.04, 0.38, 0.04)), mIntWoodDark, 'interior', [-0.19, 0.5, 0.45], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.04, 0.38, 0.04)), mIntWoodDark, 'interior', [0.03, 0.5, 0.45], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.26, 0.07, 0.035)), mIntWood, 'interior', [-0.08, 0.64, 0.45], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.26, 0.06, 0.035)), mIntWood, 'interior', [-0.08, 0.5, 0.45], undefined, false);
  // Framed Coastal Navigation Chart & Small Bookshelf above desk
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.04)), mIntWoodDark, 'interior', [-0.02, 1.18, -0.22], undefined, true);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.48, 0.3, 0.045)), mIntPlaster, 'interior', [-0.02, 1.18, -0.215], undefined, false);
  addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.14)), mIntWood, 'interior', [-0.02, 0.88, -0.17], undefined, false);
  const bookColors = [mIntCrimson, mIntBunkBlue, mIntGreenGlass, mIntWoodDark, mIntCrimson];
  for (let b = 0; b < 5; b++) {
    addMesh(deskGroup, trackGeo(new THREE.BoxGeometry(0.055, 0.14 + (b % 2) * 0.03, 0.1)), bookColors[b], 'interior', [-0.16 + b * 0.07, 0.97, -0.17], undefined, false);
  }

  // Level 1 Braced Supply Crates, Banded Oak Barrel, Rope Coil & Wall Lifebuoy Ring
  addBracedCrate(1.12, 2.22, -0.34, 0.42, 0.18);
  addBracedCrate(1.1, 2.64, -0.32, 0.31, -0.22);
  addBarrel(1.08, 2.22, 0.46);
  addRopeCoil(0.92, 2.22, 0.86);

  // Maritime Red & White Lifebuoy Ring mounted on back-right wall
  const buoyGroup = new THREE.Group();
  buoyGroup.position.set(1.18, 3.55, -0.94);
  buoyGroup.rotation.y = -Math.PI * 0.25;
  interiorGroup.add(buoyGroup);
  addMesh(buoyGroup, trackGeo(new THREE.TorusGeometry(0.22, 0.062, 8, 16)), mIntLinen, 'interior', [0, 0, 0], undefined, false);
  for (let q = 0; q < 4; q++) {
    const qa = q * (Math.PI / 2);
    addMesh(buoyGroup, trackGeo(new THREE.BoxGeometry(0.13, 0.13, 0.135)), mIntCrimson, 'interior', [Math.cos(qa) * 0.22, Math.sin(qa) * 0.22, 0], [0, 0, qa], false);
  }

  // --- LEVEL 2: LOWER STORAGE LEVEL (y = 4.42..6.18) ---
  // Tall 4-Tier Timber Storage Shelving Unit on back-left wall
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-0.98, 4.42, -0.38);
  shelfGroup.rotation.y = Math.PI * 0.36;
  interiorGroup.add(shelfGroup);
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-0.14, 0.14]) {
      addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.055, 1.44, 0.055)), mIntWoodDark, 'interior', [sx, 0.72, sz], undefined, false);
    }
  }
  for (const sy of [0.18, 0.56, 0.96, 1.36]) {
    addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.92, 0.045, 0.34)), mIntWoodLight, 'interior', [0, sy, 0], undefined, true);
  }
  // Detailed Supply Inventory on Shelves: copper oil cans, wooden boxes, spare lantern globes, folded blue canvas, green bottles
  addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.22)), mIntWoodDark, 'interior', [-0.24, 0.31, 0], undefined, true);
  addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8)), mIntCopper, 'interior', [0.12, 0.31, 0.02], undefined, false);
  addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8)), mIntCopper, 'interior', [0.3, 0.31, -0.02], undefined, false);
  // Tier 2: brass oil drum + folded navy sailcloth stack
  addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 8)), mIntBrass, 'interior', [-0.26, 0.7, 0], undefined, false);
  addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.32, 0.09, 0.24)), mIntBunkBlue, 'interior', [0.14, 0.63, 0], undefined, false);
  addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.3, 0.09, 0.22)), mIntPlaster, 'interior', [0.14, 0.72, 0], undefined, false);
  addMesh(shelfGroup, trackGeo(new THREE.BoxGeometry(0.28, 0.08, 0.2)), mIntBunkBlue, 'interior', [0.14, 0.8, 0], undefined, false);
  // Tier 3: glowing spare glass lantern globes + green maritime bottles
  addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 8)), mIntLampGlow, 'interior', [-0.26, 1.07, 0], undefined, false);
  addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 8)), mIntLampGlow, 'interior', [-0.08, 1.07, 0], undefined, false);
  for (let gb = 0; gb < 3; gb++) {
    addMesh(shelfGroup, trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 0.18, 6)), mIntGreenGlass, 'interior', [0.12 + gb * 0.1, 1.07, 0], undefined, false);
  }

  // Iron-Strapped Maritime Sea Chest at back-center
  const chestGroup = new THREE.Group();
  chestGroup.position.set(-0.22, 4.42, -1.16);
  chestGroup.rotation.y = 0.08;
  interiorGroup.add(chestGroup);
  addMesh(chestGroup, trackGeo(new THREE.BoxGeometry(0.58, 0.3, 0.34)), mIntWoodDark, 'interior', [0, 0.15, 0], undefined, true);
  addMesh(chestGroup, trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.58, 8, 1, false, 0, Math.PI)), mIntWood, 'interior', [0, 0.3, 0], [0, 0, Math.PI / 2], false);
  for (const bx of [-0.2, 0.2]) {
    addMesh(chestGroup, trackGeo(new THREE.BoxGeometry(0.045, 0.34, 0.36)), mIntIron, 'interior', [bx, 0.18, 0], undefined, false);
  }
  addMesh(chestGroup, trackGeo(new THREE.BoxGeometry(0.08, 0.09, 0.04)), mIntBrass, 'interior', [0, 0.24, 0.18], undefined, false);

  // Horizontal Oak Cask on Timber Cradle with Brass Tap + Drip Bucket (back-right)
  const caskGroup = new THREE.Group();
  caskGroup.position.set(0.84, 4.42, -0.66);
  caskGroup.rotation.y = -0.58;
  interiorGroup.add(caskGroup);
  addMesh(caskGroup, trackGeo(new THREE.BoxGeometry(0.36, 0.18, 0.08)), mIntWoodDark, 'interior', [0, 0.09, -0.14], undefined, false);
  addMesh(caskGroup, trackGeo(new THREE.BoxGeometry(0.36, 0.18, 0.08)), mIntWoodDark, 'interior', [0, 0.09, 0.14], undefined, false);
  addMesh(caskGroup, trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.52, 10)), mIntWood, 'interior', [0, 0.34, 0], [Math.PI / 2, 0, 0], true, 35);
  addMesh(caskGroup, trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 10)), mIntIron, 'interior', [0, 0.34, -0.16], [Math.PI / 2, 0, 0], false);
  addMesh(caskGroup, trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 10)), mIntIron, 'interior', [0, 0.34, 0.16], [Math.PI / 2, 0, 0], false);
  addMesh(caskGroup, trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6)), mIntBrass, 'interior', [0, 0.28, 0.3], [Math.PI / 2, 0, 0], false);
  addMesh(caskGroup, trackGeo(new THREE.CylinderGeometry(0.11, 0.085, 0.18, 8)), mIntWoodDark, 'interior', [0, 0.09, 0.36], undefined, false);

  // Right-side Braced Supply Crates, Upright Oak Barrels & Coiled Rope
  addBarrel(0.98, 4.42, 0.08);
  addBracedCrate(0.88, 4.42, 0.56, 0.4, -0.25);
  addBracedCrate(0.86, 4.82, 0.54, 0.28, 0.15);
  addRopeCoil(-0.88, 4.42, 0.62);

  // --- LEVEL 3: UPPER STORAGE & KEEPER'S WORKSHOP (y = 6.32..8.02) ---
  // Heavy Timber Maintenance Workbench with Vise, Spare Brass Gear, Oil Can & Work Lantern (left wall)
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-0.9, 6.32, -0.22);
  benchGroup.rotation.y = Math.PI * 0.46;
  interiorGroup.add(benchGroup);
  addMesh(benchGroup, trackGeo(new THREE.BoxGeometry(0.76, 0.07, 0.36)), mIntWoodLight, 'interior', [0, 0.56, 0], undefined, true);
  addMesh(benchGroup, trackGeo(new THREE.BoxGeometry(0.68, 0.04, 0.28)), mIntWoodDark, 'interior', [0, 0.18, 0], undefined, false);
  for (const [bx, bz] of [[-0.33, -0.14], [0.33, -0.14], [-0.33, 0.14], [0.33, 0.14]]) {
    addMesh(benchGroup, trackGeo(new THREE.BoxGeometry(0.06, 0.54, 0.06)), mIntWoodDark, 'interior', [bx, 0.27, bz], undefined, false);
  }
  // Cast-iron bench vise on front-right corner
  addMesh(benchGroup, trackGeo(new THREE.BoxGeometry(0.12, 0.11, 0.14)), mIntIron, 'interior', [0.28, 0.64, 0.15], undefined, true);
  addMesh(benchGroup, trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6)), mIntIron, 'interior', [0.28, 0.63, 0.24], [0, 0, Math.PI / 2], false);
  // Spare brass gear cog, copper oil can, mallet & glowing bench lantern
  addMesh(benchGroup, trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 10)), mIntBrass, 'interior', [0.02, 0.615, 0.02], undefined, false);
  addMesh(benchGroup, trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8)), mIntCopper, 'interior', [-0.18, 0.655, 0.04], undefined, false);
  addMesh(benchGroup, trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 6)), mIntLampGlow, 'interior', [-0.28, 0.68, -0.06], undefined, false);
  addMesh(benchGroup, trackGeo(new THREE.ConeGeometry(0.075, 0.06, 6)), mIntBrass, 'interior', [-0.28, 0.78, -0.06], undefined, false);
  // Lower shelf wooden toolbox
  addMesh(benchGroup, trackGeo(new THREE.BoxGeometry(0.34, 0.18, 0.2)), mIntCrimson, 'interior', [-0.08, 0.29, 0], undefined, true);

  // Wall Tool Pegboard Rack on back-right wall (saw, hammer, wrench, axe & brass pulley)
  const toolBoard = new THREE.Group();
  toolBoard.position.set(0.62, 7.18, -0.84);
  toolBoard.rotation.y = -Math.PI * 0.22;
  interiorGroup.add(toolBoard);
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.74, 0.46, 0.05)), mIntWoodDark, 'interior', [0, 0, 0], undefined, true);
  // Hand Saw
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.025)), mIntIron, 'interior', [-0.24, -0.04, 0.04], [0, 0, 0.08], false);
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.04)), mIntWoodLight, 'interior', [-0.22, 0.12, 0.045], undefined, false);
  // Forged Hammer
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.04, 0.28, 0.04)), mIntWoodLight, 'interior', [-0.06, -0.02, 0.04], undefined, false);
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.15, 0.065, 0.055)), mIntIron, 'interior', [-0.06, 0.12, 0.04], undefined, false);
  // Heavy Wrench
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.045, 0.28, 0.03)), mIntIron, 'interior', [0.1, 0.0, 0.04], [0, 0, -0.12], false);
  addMesh(toolBoard, trackGeo(new THREE.BoxGeometry(0.1, 0.06, 0.035)), mIntIron, 'interior', [0.12, 0.13, 0.04], undefined, false);
  // Hanging Brass Pulley Block
  addMesh(toolBoard, trackGeo(new THREE.TorusGeometry(0.085, 0.024, 6, 10)), mIntBrass, 'interior', [0.25, 0.02, 0.045], undefined, false);
  addMesh(toolBoard, trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8)), mIntIron, 'interior', [0.25, 0.02, 0.045], [Math.PI / 2, 0, 0], false);

  // Back Wall Shelf with Spare Glass Lamp Chimneys & Signal Flag Rolls
  const backShelf3 = new THREE.Group();
  backShelf3.position.set(-0.18, 7.26, -1.08);
  interiorGroup.add(backShelf3);
  addMesh(backShelf3, trackGeo(new THREE.BoxGeometry(0.62, 0.045, 0.22)), mIntWood, 'interior', [0, 0, 0], undefined, true);
  addMesh(backShelf3, trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8)), mIntLampGlow, 'interior', [-0.18, 0.11, 0], undefined, false);
  addMesh(backShelf3, trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8)), mIntLampGlow, 'interior', [-0.02, 0.11, 0], undefined, false);
  addMesh(backShelf3, trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6)), mIntCrimson, 'interior', [0.16, 0.06, 0], [0, 0, Math.PI / 2], false);

  // Level 3 Copper Kerosene Drums & Stacked Braced Crates
  addBarrel(0.86, 6.32, -0.26, true);
  addBarrel(0.82, 6.32, 0.18, false);
  addBracedCrate(-0.76, 6.32, 0.44, 0.38, 0.24);
  addBracedCrate(-0.75, 6.7, 0.42, 0.28, -0.16);
  addRopeCoil(0.56, 6.32, 0.68);

  explodables.push({
    object: interiorGroup,
    basePos: interiorGroup.position.clone(),
    explodeOffset: new THREE.Vector3(1.25, 0.55, 0),
  });

  // ============================================================================
  // 04. UPPER OBSERVATION GALLERY (Corbels, Octagonal Catwalk & Iron Railings)
  // ============================================================================
  const galleryGroup = new THREE.Group();
  galleryGroup.name = 'UpperObservationGallery';
  towerExportRoot.add(galleryGroup);

  // Cantilevered octagonal gallery platform slab (y = 9.54..9.84, apothem = 1.94 -> R = 2.10)
  // Built with a REAL rectangular Ladder Hatch cutout on +X so the Watch Room ladder enters the Lantern Room cleanly!
  const hatchSpec: FloorCutoutSpec = { kind: 'rect', cx: 0.78, cz: 0.06, w: 0.4, d: 0.52 };
  const galDeckGeo = trackGeo(createOctagonFloorGeo(1.94, 0.24, hatchSpec));
  addMesh(galleryGroup, galDeckGeo, mGalStone, 'gallery', [0, 9.54, 0]);
  const galWalkGeo = trackGeo(createOctagonFloorGeo(1.88, 0.06, hatchSpec));
  addMesh(galleryGroup, galWalkGeo, mGalDeck, 'gallery', [0, 9.78, 0]);

  // 16 Stepped architectural corbel brackets supporting the cantilevered gallery
  const corbelTopGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.18, 0.18));
  const corbelMidGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.2, 0.16));
  const corbelBotGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.2, 0.14));

  for (let k = 0; k < 8; k++) {
    const fAngle = k * (Math.PI / 4);
    const facetGal = new THREE.Group();
    facetGal.rotation.y = -fAngle;
    galleryGroup.add(facetGal);

    // Pair of corbels per facet
    for (const cz of [-0.36, 0.36]) {
      addMesh(facetGal, corbelTopGeo, mGalStone, 'gallery', [1.7, 9.45, cz], undefined, false);
      addMesh(facetGal, corbelMidGeo, mGalStone, 'gallery', [1.61, 9.26, cz], undefined, false);
      addMesh(facetGal, corbelBotGeo, mGalStone, 'gallery', [1.53, 9.07, cz], undefined, false);
    }

    // Perimeter iron observation safety railing (stanchions + top/mid rails + vertical balusters)
    const railR = 1.94;
    const spanW = railR * OCT_TAN * 2;
    const railHolder = new THREE.Group();
    facetGal.add(railHolder);

    addMesh(railHolder, trackGeo(new THREE.BoxGeometry(0.06, 0.06, spanW + 0.06)), mGalIron, 'gallery', [railR, 10.52, 0], undefined, false);
    addMesh(railHolder, trackGeo(new THREE.BoxGeometry(0.045, 0.045, spanW + 0.04)), mGalIron, 'gallery', [railR, 10.18, 0], undefined, false);
    // Corner post + 3 intermediate balusters
    for (let b = -2; b <= 2; b++) {
      const bz = (b / 2) * (spanW * 0.48);
      const isCorner = Math.abs(b) === 2;
      addMesh(
        railHolder,
        trackGeo(new THREE.BoxGeometry(isCorner ? 0.08 : 0.04, 0.72, isCorner ? 0.08 : 0.04)),
        mGalIron,
        'gallery',
        [railR, 10.18, bz],
        undefined,
        false
      );
    }

    if (CUTAWAY_FACES.has(k)) {
      cutawayEntries.push({
        object: railHolder,
        basePos: railHolder.position.clone(),
        slideOffset: new THREE.Vector3(1.15, 0.25, 0),
      });
    }
  }

  explodables.push({
    object: galleryGroup,
    basePos: galleryGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, 1.35, 0),
  });

  // ============================================================================
  // 05. WATCH ROOM CONTROLS, GLASS LANTERN DRUM & ROTATING FRESNEL BEACON
  // ============================================================================
  const lanternExportRoot = new THREE.Group();
  lanternExportRoot.name = 'WatchAndLanternRoomAssembly';
  towerExportRoot.add(lanternExportRoot);

  const watchAndLanternGroup = new THREE.Group();
  watchAndLanternGroup.name = 'WatchRoomAndFresnelBeacon';
  lanternExportRoot.add(watchAndLanternGroup);

  // --- LEVEL 4: WATCH ROOM CONTROLS, ARMCHAIR, CLOCKWORK GEAR BOX & LANTERN LADDER (y = 8.16..9.54) ---
  // Sloped Cast-Iron Control Console with procedural dial face, 3 levers, brass telegraph & status lamp
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-0.76, 8.16, -0.34);
  consoleGroup.rotation.y = Math.PI * 0.36;
  watchAndLanternGroup.add(consoleGroup);

  addMesh(consoleGroup, trackGeo(new THREE.BoxGeometry(0.66, 0.6, 0.38)), mLanIron, 'lantern', [0, 0.3, 0], undefined, true);
  addMesh(consoleGroup, trackGeo(new THREE.BoxGeometry(0.64, 0.32, 0.055)), mLanConsoleFace, 'lantern', [0, 0.64, 0.04], [-0.52, 0, 0], false);
  // Brass side trim bars & status warning lamp hood
  addMesh(consoleGroup, trackGeo(new THREE.BoxGeometry(0.68, 0.045, 0.4)), mLanBrass, 'lantern', [0, 0.025, 0], undefined, false);
  addMesh(consoleGroup, trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.08, 6)), mIntLampGlow, 'lantern', [-0.24, 0.78, -0.06], undefined, false);
  addMesh(consoleGroup, trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 6)), mLanBrass, 'lantern', [-0.24, 0.83, -0.06], undefined, false);
  // 3 Physical throttle levers on console
  for (let lv = 0; lv < 3; lv++) {
    const lx = 0.08 + lv * 0.085;
    addMesh(consoleGroup, trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 5)), mLanBrass, 'lantern', [lx, 0.7, 0.1], [0.35 - lv * 0.25, 0, 0], false);
    addMesh(consoleGroup, trackGeo(new THREE.SphereGeometry(0.032, 6, 6)), lv === 0 ? mLanRedKnob : mLanBrass, 'lantern', [lx, 0.78, 0.13 - lv * 0.02], undefined, false);
  }
  // Copper conduit pipe rising from console up to gallery ceiling
  addMesh(consoleGroup, trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 6)), mIntCopper, 'lantern', [-0.14, 1.0, -0.14], undefined, false);

  // Round Wooden Keeper's Stool right in front of Control Console
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(-0.46, 8.16, 0.12);
  watchAndLanternGroup.add(stoolGroup);
  addMesh(stoolGroup, trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 8)), mLanWood, 'lantern', [0, 0.42, 0], undefined, true);
  for (let lg = 0; lg < 4; lg++) {
    const la = (lg / 4) * Math.PI * 2 + Math.PI / 4;
    addMesh(stoolGroup, trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 5)), mLanWood, 'lantern', [Math.cos(la) * 0.1, 0.21, Math.sin(la) * 0.1], [Math.sin(la) * 0.12, 0, -Math.cos(la) * 0.12], false);
  }

  // Keeper's Cushioned Watch Armchair & Side Mug Table (matching Level 4 cutaway drawing on spec sheet!)
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-0.62, 8.16, 0.56);
  chairGroup.rotation.y = Math.PI * 0.72;
  watchAndLanternGroup.add(chairGroup);
  addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.42)), mIntSlate, 'lantern', [0, 0.18, 0], undefined, true);
  addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.46, 0.42, 0.12)), mIntSlate, 'lantern', [0, 0.44, -0.16], [-0.12, 0, 0], true);
  addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.1, 0.26, 0.4)), mIntSlate, 'lantern', [-0.21, 0.34, 0.01], undefined, false);
  addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.1, 0.26, 0.4)), mIntSlate, 'lantern', [0.21, 0.34, 0.01], undefined, false);
  addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.32)), mIntBunkBlue, 'lantern', [0, 0.31, 0.02], undefined, false);
  for (const [cx, cz] of [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]]) {
    addMesh(chairGroup, trackGeo(new THREE.BoxGeometry(0.045, 0.1, 0.045)), mLanWood, 'lantern', [cx, 0.05, cz], undefined, false);
  }

  // Framed Brass Ship's Clock & Barometer on Watch Room Back Wall
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 12)), mLanBrass, 'lantern', [-0.32, 9.06, -1.06], [Math.PI / 2, 0, 0], false);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.045, 12)), mIntPlaster, 'lantern', [-0.32, 9.06, -1.055], [Math.PI / 2, 0, 0], false);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.BoxGeometry(0.015, 0.07, 0.01)), mLanIron, 'lantern', [-0.32, 9.08, -1.03], [0, 0, -0.4], false);

  // Mechanical Clockwork Gear Box Cabinet (back-center) + Aligned Vertical Brass Drive Shaft to Pinion Gear!
  const gearBoxGroup = new THREE.Group();
  gearBoxGroup.position.set(0.0, 8.16, -0.82);
  watchAndLanternGroup.add(gearBoxGroup);
  addMesh(gearBoxGroup, trackGeo(new THREE.BoxGeometry(0.54, 0.66, 0.38)), mLanIron, 'lantern', [0, 0.33, 0], undefined, true);
  addMesh(gearBoxGroup, trackGeo(new THREE.BoxGeometry(0.58, 0.05, 0.42)), mLanBrass, 'lantern', [0, 0.67, 0], undefined, false);
  // Exposed brass flywheel & gauge dial on front face of gear box
  addMesh(gearBoxGroup, trackGeo(new THREE.TorusGeometry(0.12, 0.025, 6, 12)), mLanBrass, 'lantern', [-0.1, 0.38, 0.21], undefined, false);
  addMesh(gearBoxGroup, trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 10)), mIntPlaster, 'lantern', [0.14, 0.44, 0.2], [Math.PI / 2, 0, 0], false);
  // Vertical brass drive shaft & copper oil conduit running straight up into Lantern Room Meshing Pinion Gear at (0, 10.74, -0.75)!
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 2.02, 10)), mLanBrass, 'lantern', [0.0, 9.78, -0.75], undefined, false);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 8)), mLanIron, 'lantern', [0.0, 9.86, -0.75], undefined, false);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.38, 6)), mIntCopper, 'lantern', [0.16, 9.48, -0.84], undefined, false);

  // Sturdy Framed Wooden Ladder climbing from Watch Room Floor (y=8.16) cleanly THROUGH the real Lantern Floor Hatch (y=9.84)!
  const ladderGroup = new THREE.Group();
  ladderGroup.position.set(0.72, 9.18, 0.06);
  ladderGroup.rotation.z = -0.1; // leans smoothly from x=0.62 at floor (y=8.16) through hatch x=0.78 (y=9.84) up to grab rails (y=10.22)!
  watchAndLanternGroup.add(ladderGroup);
  addMesh(ladderGroup, trackGeo(new THREE.BoxGeometry(0.075, 2.12, 0.06)), mLanWood, 'lantern', [0, 0, -0.19], undefined, true);
  addMesh(ladderGroup, trackGeo(new THREE.BoxGeometry(0.075, 2.12, 0.06)), mLanWood, 'lantern', [0, 0, 0.19], undefined, true);
  for (let r = 0; r < 9; r++) {
    addMesh(ladderGroup, trackGeo(new THREE.BoxGeometry(0.06, 0.042, 0.36)), mIntWoodLight, 'lantern', [0, -0.92 + r * 0.22, 0], undefined, true);
  }

  // Lantern Room Raised Timber Hatch Coaming, Open Hinged Trapdoor Lid & 3-Sided Iron Safety Railing around Hatch!
  const hatchFrame = new THREE.Group();
  hatchFrame.position.set(0.78, 9.84, 0.06);
  watchAndLanternGroup.add(hatchFrame);
  // Coaming rim borders around the 0.40 x 0.52 cutout
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.46, 0.07, 0.045)), mLanWood, 'lantern', [0, 0.035, -0.27], undefined, true);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.46, 0.07, 0.045)), mLanWood, 'lantern', [0, 0.035, 0.27], undefined, true);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.045, 0.07, 0.58)), mLanWood, 'lantern', [-0.21, 0.035, 0], undefined, true);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.045, 0.07, 0.58)), mLanWood, 'lantern', [0.21, 0.035, 0], undefined, true);
  // Open hinged wooden hatch lid resting open toward back (-Z) with iron strap hinges
  const hatchLid = new THREE.Group();
  hatchLid.position.set(0, 0.07, -0.26);
  hatchLid.rotation.x = -1.32;
  hatchFrame.add(hatchLid);
  addMesh(hatchLid, trackGeo(new THREE.BoxGeometry(0.42, 0.045, 0.52)), mLanWood, 'lantern', [0, 0.02, 0.26], undefined, true);
  addMesh(hatchLid, trackGeo(new THREE.BoxGeometry(0.05, 0.055, 0.38)), mLanIron, 'lantern', [-0.12, 0.02, 0.22], undefined, false);
  addMesh(hatchLid, trackGeo(new THREE.BoxGeometry(0.05, 0.055, 0.38)), mLanIron, 'lantern', [0.12, 0.02, 0.22], undefined, false);
  // 2-sided iron hatch guard rail (left & front edges of opening inside Lantern Room)
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.038, 0.58, 0.038)), mLanIron, 'lantern', [-0.22, 0.29, -0.26], undefined, false);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.038, 0.58, 0.038)), mLanIron, 'lantern', [-0.22, 0.29, 0.26], undefined, false);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.038, 0.58, 0.038)), mLanIron, 'lantern', [0.22, 0.29, 0.26], undefined, false);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.038, 0.038, 0.55)), mLanBrass, 'lantern', [-0.22, 0.58, 0], undefined, false);
  addMesh(hatchFrame, trackGeo(new THREE.BoxGeometry(0.46, 0.038, 0.038)), mLanBrass, 'lantern', [0, 0.58, 0.26], undefined, false);

  // Detailed Observation Balcony Doorway on +X side of lantern knee wall (with timber frame & upper window pane)
  const balcDoor = new THREE.Group();
  balcDoor.position.set(1.28, 10.42, 0.0);
  watchAndLanternGroup.add(balcDoor);
  addMesh(balcDoor, trackGeo(new THREE.BoxGeometry(0.16, 1.14, 0.58)), mLanIron, 'lantern', [0, 0, 0], undefined, true);
  addMesh(balcDoor, trackGeo(new THREE.BoxGeometry(0.18, 1.04, 0.48)), mLanWood, 'lantern', [0.01, -0.02, 0], undefined, true);
  addMesh(balcDoor, trackGeo(new THREE.BoxGeometry(0.2, 0.36, 0.32)), mWindowGlass, 'lantern', [0.01, 0.22, 0], undefined, false);
  addMesh(balcDoor, trackGeo(new THREE.SphereGeometry(0.036, 6, 6)), mLanBrass, 'lantern', [0.11, -0.06, 0.16], undefined, false);

  // --- GLASS LANTERN ROOM DRUM (y = 9.84..12.14) ---
  // Octagonal cast-iron & masonry knee wall + 8-sided Mullioned Glass Panes
  const lanR = 1.32;
  const lanPaneW = lanR * OCT_TAN * 2;
  for (let k = 0; k < 8; k++) {
    const fAngle = k * (Math.PI / 4);
    const lf = new THREE.Group();
    lf.rotation.y = -fAngle;
    watchAndLanternGroup.add(lf);

    // Lower knee wall panel
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.16, 0.48, lanPaneW + 0.04)), mLanStone, 'lantern', [lanR, 10.08, 0]);
    // Iron sill & cornice band
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.22, 0.08, lanPaneW + 0.08)), mLanIron, 'lantern', [lanR, 10.35, 0], undefined, false);
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.26, 0.12, lanPaneW + 0.14)), mLanIron, 'lantern', [lanR, 12.04, 0], undefined, false);

    // Vertical iron corner mullion & center glass muntin bar
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.11, 1.66, 0.11)), mLanIron, 'lantern', [lanR, 11.18, lanPaneW * 0.5], undefined, false);
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.05, 1.62, 0.045)), mLanIron, 'lantern', [lanR, 11.18, 0], undefined, false);
    addMesh(lf, trackGeo(new THREE.BoxGeometry(0.05, 0.045, lanPaneW)), mLanIron, 'lantern', [lanR, 11.2, 0], undefined, false);

    // Clear crisp optical Glass Pane (depthWrite: false, renderOrder: 5 so Fresnel lens gleams cleanly inside)
    const glassMesh = addMesh(
      lf,
      trackGeo(new THREE.PlaneGeometry(lanPaneW - 0.06, 1.56)),
      mLanternGlass,
      'lantern',
      [lanR - 0.01, 11.18, 0],
      [0, Math.PI / 2, 0],
      false
    );
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = false;
    glassMesh.renderOrder = 5;

    if (CUTAWAY_FACES.has(k)) {
      cutawayEntries.push({
        object: lf,
        basePos: lf.position.clone(),
        slideOffset: new THREE.Vector3(Math.cos(fAngle) * 1.45, 0.2, Math.sin(fAngle) * 1.45),
      });
    }
  }

  // Central Cast-Iron Beacon Pedestal + Brass Inspection Gauge Box & Hand Crank
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.36, 0.5, 0.14, 8)), mLanIron, 'lantern', [0, 9.91, 0]);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.62, 8)), mLanIron, 'lantern', [0, 10.28, 0]);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.46, 0.34, 0.12, 8)), mLanIron, 'lantern', [0, 10.62, 0]);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.14)), mLanBrass, 'lantern', [-0.26, 10.32, 0.08], [0, -0.35, 0], true);
  addMesh(watchAndLanternGroup, trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10)), mIntPlaster, 'lantern', [-0.34, 10.34, 0.12], [0, -0.35, Math.PI / 2], false);

  // --- ROTATING BLOCKY FRESNEL LENS & MAIN RING GEAR ASSEMBLY ---
  const fresnelAssembly = new THREE.Group();
  fresnelAssembly.name = 'RotatingFresnelBeaconAssembly';
  fresnelAssembly.position.set(0, 10.72, 0);
  watchAndLanternGroup.add(fresnelAssembly);

  // Main Horizontal Toothed Brass Ring Gear (20 extruded crisp teeth!)
  addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16)), mLanBrass, 'lantern', [0, 0.02, 0]);
  const mainToothGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.09, 0.075));
  for (let t = 0; t < 20; t++) {
    const ta = (t / 20) * Math.PI * 2;
    addMesh(
      fresnelAssembly,
      mainToothGeo,
      mLanBrass,
      'lantern',
      [Math.cos(ta) * 0.53, 0.02, Math.sin(ta) * 0.53],
      [0, -ta, 0],
      false
    );
  }

  // Stepped Blocky Glowing Fresnel Lens Drum (faithful to Lantern Detail callout!)
  // Bottom & Top Brass Optic Crowns
  addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.46, 0.48, 0.1, 8)), mLanBrass, 'lantern', [0, 0.12, 0]);
  addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.34, 0.44, 0.14, 8)), mLanBrass, 'lantern', [0, 1.02, 0]);
  addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.2, 0.3, 0.12, 8)), mLanBrass, 'lantern', [0, 1.14, 0]);

  // Glowing inner golden cylindrical-octagonal Fresnel core
  addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.84, 8)), fresnelCoreMat, 'lantern', [0, 0.56, 0], [0, Math.PI / 8, 0], false);

  // 4 Stepped concentric golden prism rings wrapping the core
  for (const ry of [0.26, 0.46, 0.66, 0.86]) {
    addMesh(fresnelAssembly, trackGeo(new THREE.CylinderGeometry(0.455, 0.455, 0.06, 8)), mFresnelRing, 'lantern', [0, ry, 0], [0, Math.PI / 8, 0], false);
  }

  // 4 Cardinal Bullseye Prism Lens Projectors (stepped Roblox blocky golden rings)
  const bullOuterGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.46, 0.46));
  const bullMidGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.32, 0.32));
  const bullCoreGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.18, 0.18));
  for (let side = 0; side < 4; side++) {
    const sa = side * (Math.PI / 2);
    const lensSide = new THREE.Group();
    lensSide.rotation.y = sa;
    fresnelAssembly.add(lensSide);

    addMesh(lensSide, bullOuterGeo, mFresnelRing, 'lantern', [0.42, 0.56, 0], undefined, false);
    addMesh(lensSide, bullMidGeo, fresnelCoreMat, 'lantern', [0.45, 0.56, 0], undefined, false);
    addMesh(lensSide, bullCoreGeo, fresnelCoreMat, 'lantern', [0.48, 0.56, 0], undefined, false);
  }

  // 8 Vertical brass optic cage ribs
  for (let r = 0; r < 8; r++) {
    const ra = r * (Math.PI / 4) + Math.PI / 8;
    addMesh(
      fresnelAssembly,
      trackGeo(new THREE.BoxGeometry(0.045, 0.86, 0.045)),
      mLanBrass,
      'lantern',
      [Math.cos(ra) * 0.45, 0.56, Math.sin(ra) * 0.45],
      [0, -ra, 0],
      false
    );
  }

  // Meshing Secondary Brass Pinion Gear (counter-rotates against Main Ring Gear, aligned with vertical drive shaft at z = -0.75!)
  const pinionGear = new THREE.Group();
  pinionGear.name = 'MeshingPinionGear';
  pinionGear.position.set(0.0, 10.74, -0.75);
  watchAndLanternGroup.add(pinionGear);

  addMesh(pinionGear, trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 10)), mLanBrass, 'lantern', [0, 0, 0]);
  const pinToothGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.085, 0.065));
  for (let pt = 0; pt < 10; pt++) {
    const pa = (pt / 10) * Math.PI * 2;
    addMesh(
      pinionGear,
      pinToothGeo,
      mLanBrass,
      'lantern',
      [Math.cos(pa) * 0.19, 0, Math.sin(pa) * 0.19],
      [0, -pa, 0],
      false
    );
  }

  // Subtle warm localized PointLight inside the lantern room (excluded from export)
  const beaconLight = new THREE.PointLight(0xffcb66, 2.2, 6.8, 1.8);
  beaconLight.position.set(0, 11.28, 0);
  beaconLight.userData.excludeFromExport = true;
  watchAndLanternGroup.add(beaconLight);

  explodables.push({
    object: watchAndLanternGroup,
    basePos: watchAndLanternGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, 2.45, 0),
  });

  // ============================================================================
  // 06. RED DOMED ROOF, STANDING-SEAM RIBS & LIGHTNING ROD WEATHERVANE
  // ============================================================================
  const roofGroup = new THREE.Group();
  roofGroup.name = 'RedDomedRoofAndLightningRod';
  lanternExportRoot.add(roofGroup);

  // Curved 3-tier octagonal red dome built per facet so front 3 gores open cleanly in Cutaway!
  const domeTiers: Array<[number, number, number, number]> = [
    // [y0, y1, rOut0, rOut1]
    [12.12, 12.64, 1.48, 1.24],
    [12.64, 13.06, 1.24, 0.84],
    [13.06, 13.38, 0.84, 0.34],
  ];

  for (let k = 0; k < 8; k++) {
    const fAngle = k * (Math.PI / 4);
    const gore = new THREE.Group();
    gore.rotation.y = -fAngle;
    roofGroup.add(gore);

    for (const [dy0, dy1, dr0, dr1] of domeTiers) {
      const goreGeo = trackGeo(
        createOctagonWallPanelGeo(dr0, dr1, Math.max(0.14, dr0 - 0.14), Math.max(0.1, dr1 - 0.14), dy0, dy1)
      );
      addMesh(gore, goreGeo, mRoofRed, 'roof');

      // Standing-seam dark red rib along facet edge
      const midR = (dr0 + dr1) * 0.5;
      const midY = (dy0 + dy1) * 0.5;
      const segLen = Math.hypot(dr0 - dr1, dy1 - dy0);
      const slopeAng = Math.atan2(dr0 - dr1, dy1 - dy0);
      addMesh(
        gore,
        trackGeo(new THREE.BoxGeometry(0.08, segLen + 0.04, 0.08)),
        mRoofRedDark,
        'roof',
        [midR + 0.01, midY, midR * OCT_TAN],
        [0, 0, slopeAng],
        false
      );
    }

    // Overhanging eaves trim cornice
    const eavesW = 1.54 * OCT_TAN * 2 + 0.06;
    addMesh(gore, trackGeo(new THREE.BoxGeometry(0.24, 0.11, eavesW)), mRoofRedDark, 'roof', [1.46, 12.12, 0]);

    if (CUTAWAY_FACES.has(k)) {
      cutawayEntries.push({
        object: gore,
        basePos: gore.position.clone(),
        slideOffset: new THREE.Vector3(Math.cos(fAngle) * 1.3, 0.75, Math.sin(fAngle) * 1.3),
      });
    }
  }

  // Cupola Cap, Ventilator Sphere & Tall Lightning Rod Spire
  addMesh(roofGroup, trackGeo(new THREE.CylinderGeometry(0.38, 0.42, 0.12, 8)), mRoofRedDark, 'roof', [0, 13.42, 0], [0, Math.PI / 8, 0]);
  addMesh(roofGroup, trackGeo(new THREE.SphereGeometry(0.22, 10, 8)), mRoofRed, 'roof', [0, 13.62, 0]);
  addMesh(roofGroup, trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 0.76, 8)), mRoofIron, 'roof', [0, 14.08, 0]);
  addMesh(roofGroup, trackGeo(new THREE.ConeGeometry(0.075, 0.18, 6)), mRoofBrass, 'roof', [0, 14.52, 0]);

  // Rotating Brass & Iron Weathervane Crossbar & Arrow
  const weatherVane = new THREE.Group();
  weatherVane.name = 'RooftopWeathervane';
  weatherVane.position.set(0, 14.18, 0);
  roofGroup.add(weatherVane);
  addMesh(weatherVane, trackGeo(new THREE.BoxGeometry(0.76, 0.04, 0.04)), mRoofBrass, 'roof', [0, 0, 0], undefined, false);
  addMesh(weatherVane, trackGeo(new THREE.ConeGeometry(0.09, 0.22, 4)), mRoofBrass, 'roof', [0.42, 0, 0], [0, 0, -Math.PI / 2], false);
  addMesh(weatherVane, trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.03)), mRoofIron, 'roof', [-0.36, 0, 0], undefined, false);
  addMesh(weatherVane, trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.54)), mRoofIron, 'roof', [0, -0.14, 0], undefined, false);

  explodables.push({
    object: roofGroup,
    basePos: roofGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, 4.15, 0),
  });

  // ============================================================================
  // DASHED ARCHITECTURAL EXPLODE ALIGNMENT GUIDES (Excluded from Export)
  // ============================================================================
  const guideGroup = new THREE.Group();
  guideGroup.userData.excludeFromExport = true;
  guideGroup.visible = false;
  root.add(guideGroup);

  const guideMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.22,
    gapSize: 0.14,
    transparent: true,
    opacity: 0.55,
  });
  materialsToDispose.push(guideMat);

  const addGuideLine = (a: THREE.Vector3, b: THREE.Vector3) => {
    const g = trackGeo(new THREE.BufferGeometry().setFromPoints([a, b]));
    const line = new THREE.Line(g, guideMat);
    line.computeLineDistances();
    line.userData.excludeFromExport = true;
    guideGroup.add(line);
  };

  // Vertical central axis guide + radial interior/tower guide lines
  addGuideLine(new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(0, 18.6, 0));
  addGuideLine(new THREE.Vector3(-1.8, 6.2, 0), new THREE.Vector3(1.8, 6.2, 0));
  addGuideLine(new THREE.Vector3(-1.4, 3.2, 0), new THREE.Vector3(1.4, 3.2, 0));

  const dispose = () => {
    textures.dispose();
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
  };

  return {
    root,
    completeExportRoot,
    towerExportRoot,
    lanternExportRoot,
    waterGroup,
    guideGroup,
    fresnelAssembly,
    pinionGear,
    weatherVane,
    fresnelCoreMat,
    wallLanternMat,
    waterSurfaceMat,
    textures,
    cutawayEntries,
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount,
      heightLabel: '84 Studs',
      floorsLabel: '4 Levels',
    },
    dispose,
  };
}
