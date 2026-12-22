import * as THREE from 'three';
import { createSerpentFishTextures, type SerpentFishTextureBank } from './textures';
import {
  SERPENT_FISH_PALETTE,
  type SerpentFishMeshStats,
  type SerpentFishPartId,
} from './types';

export interface SerpentFishExplodable {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface SerpentTailSegmentNode {
  pivot: THREE.Group;
  baseYaw: number;
  basePitch: number;
  index: number;
}

export interface SerpentHeadNode {
  rootPivot: THREE.Group;
  jawPivot: THREE.Group;
  side: -1 | 1;
  baseYaw: number;
  basePitch: number;
  baseJawOpen: number;
}

export interface SerpentFishRig {
  root: THREE.Group;
  creatureRoot: THREE.Group;
  exportRoot: THREE.Group;
  headsExportRoot: THREE.Group;
  tailExportRoot: THREE.Group;
  heads: SerpentHeadNode[];
  tailSegments: SerpentTailSegmentNode[];
  caudalFinPivot: THREE.Group;
  pecPivotL: THREE.Group;
  pecPivotR: THREE.Group;
  pelvPivotL: THREE.Group;
  pelvPivotR: THREE.Group;
  dorsalSpineGroup: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  bioNodeMat: THREE.MeshStandardMaterial;
  finWebMat: THREE.MeshStandardMaterial;
  dorsalArmorMat: THREE.MeshStandardMaterial;
  textures: SerpentFishTextureBank;
  explodables: SerpentFishExplodable[];
  partMaterials: Record<SerpentFishPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: SerpentFishMeshStats;
  dispose: () => void;
}

/**
 * Builds a watertight tapered faceted cross-section prism between z = +len/2 (front) and z = -len/2 (back).
 * Profile points are ordered counter-clockwise in the XY plane so outward normals are crisp and consistent.
 */
function createTaperedSectionGeo(
  frontPts: Array<[number, number]>,
  backPts: Array<[number, number]>,
  zFront: number,
  zBack: number
): THREE.BufferGeometry {
  const n = frontPts.length;
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  // Perimeter quads
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const f0: [number, number, number] = [frontPts[i][0], frontPts[i][1], zFront];
    const f1: [number, number, number] = [frontPts[j][0], frontPts[j][1], zFront];
    const b0: [number, number, number] = [backPts[i][0], backPts[i][1], zBack];
    const b1: [number, number, number] = [backPts[j][0], backPts[j][1], zBack];

    const u0 = i / n;
    const u1 = (i + 1) / n;
    // Outward winding when frontPts/backPts are CCW in XY with +Z front:
    // Moving i -> j goes CCW around +Z, so cross((f1 - f0), (b0 - f0)) points OUTWARD!
    pushTri(f0, f1, b1, [u0, 1], [u1, 1], [u1, 0]);
    pushTri(f0, b1, b0, [u0, 1], [u1, 0], [u0, 0]);
  }

  // Front cap (+Z normal: CCW fan from centroid)
  let fcx = 0;
  let fcy = 0;
  for (const [x, y] of frontPts) {
    fcx += x;
    fcy += y;
  }
  fcx /= n;
  fcy /= n;
  const fCenter: [number, number, number] = [fcx, fcy, zFront];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushTri(
      fCenter,
      [frontPts[i][0], frontPts[i][1], zFront],
      [frontPts[j][0], frontPts[j][1], zFront],
      [0.5, 0.5],
      [i / n, 1],
      [(i + 1) / n, 1]
    );
  }

  // Back cap (-Z normal: CW fan from centroid)
  let bcx = 0;
  let bcy = 0;
  for (const [x, y] of backPts) {
    bcx += x;
    bcy += y;
  }
  bcx /= n;
  bcy /= n;
  const bCenter: [number, number, number] = [bcx, bcy, zBack];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushTri(
      bCenter,
      [backPts[j][0], backPts[j][1], zBack],
      [backPts[i][0], backPts[i][1], zBack],
      [0.5, 0.5],
      [(i + 1) / n, 0],
      [i / n, 0]
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Upper armored dorsal/flank carapace profile (CCW in XY, sits above yBottom up to +hTop) */
function makeUpperCarapaceProfile(halfW: number, hTop: number, ySplit: number): Array<[number, number]> {
  return [
    [halfW * 0.96, ySplit],
    [halfW, ySplit + (hTop - ySplit) * 0.42],
    [halfW * 0.64, hTop * 0.94],
    [halfW * 0.24, hTop],
    [-halfW * 0.24, hTop],
    [-halfW * 0.64, hTop * 0.94],
    [-halfW, ySplit + (hTop - ySplit) * 0.42],
    [-halfW * 0.96, ySplit],
  ];
}

/** Lower pale steel-silver ventral plastron profile (CCW in XY, sits from -hBot up to ySplit) */
function makeVentralBellyProfile(halfW: number, ySplit: number, hBot: number): Array<[number, number]> {
  return [
    [halfW * 0.66, -hBot],
    [halfW * 0.96, ySplit],
    [-halfW * 0.96, ySplit],
    [-halfW * 0.66, -hBot],
  ];
}

/** Builds a thin faceted 3D fin membrane blade from a 2D polygon in the XY or YZ plane */
function createFinWebBladeGeo(
  pts2D: Array<[number, number]>,
  thickness: number,
  plane: 'xy' | 'yz' | 'xz' = 'yz'
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pts2D.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);

  // Normalize UVs into [0, 1] so our cyan fin gradient & pixel spots map cleanly from base to tip
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const dx = Math.max(0.001, maxX - minX);
  const dy = Math.max(0.001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - minX) / dx, (pos.getY(i) - minY) / dy);
  }
  uv.needsUpdate = true;

  if (plane === 'yz') {
    // Shape X -> -Z (aft), Shape Y -> +Y (up), Thickness Z -> X (width)
    geo.rotateY(Math.PI / 2);
  } else if (plane === 'xz') {
    // Shape X -> +X (span), Shape Y -> -Z (aft), Thickness -> Y
    geo.rotateX(-Math.PI / 2);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sharp, faceted 4-sided serpent fang tooth pointing along +Y (or inverted via rotation) */
function createFangGeo(radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, 4);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, height * 0.5, 0);
  return geo;
}

export function buildTwoHeadedSerpentRig(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): SerpentFishRig {
  const textures = createSerpentFishTextures(maxAnisotropy);
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: SerpentFishExplodable[] = [];

  const partMaterials: Record<SerpentFishPartId, THREE.Material[]> = {
    heads: [],
    torso: [],
    dorsal: [],
    fins: [],
    tail: [],
  };

  let partCount = 0;
  let triangleCount = 0;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

  const makeMat = (
    partId: SerpentFishPartId,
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
    color: 0x0f1f29,
    transparent: true,
    opacity: 0.46,
  });
  materialsToDispose.push(edgeLineMat);

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    partId: SerpentFishPartId,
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

  // --- PER-PART PBR MATERIAL BANK (clean independent isolation dimming per module!) ---
  const makeArmorSet = (partId: SerpentFishPartId) => {
    const armor = makeMat(partId, {
      map: textures.dorsalArmor,
      emissive: new THREE.Color('#42DCFA'),
      emissiveMap: textures.dorsalEmissive,
      emissiveIntensity: 0.85,
      roughness: 0.44,
      metalness: 0.16,
      flatShading: true,
    });
    const tealSolid = makeMat(partId, {
      color: SERPENT_FISH_PALETTE.deepTeal,
      roughness: 0.46,
      metalness: 0.18,
      flatShading: true,
    });
    const abyssal = makeMat(partId, {
      color: SERPENT_FISH_PALETTE.abyssalNavy,
      roughness: 0.56,
      metalness: 0.22,
      flatShading: true,
    });
    const belly = makeMat(partId, {
      map: textures.ventralPlate,
      roughness: 0.48,
      metalness: 0.24,
      flatShading: true,
    });
    const bioNode = makeMat(partId, {
      color: SERPENT_FISH_PALETTE.bioCyan,
      emissive: new THREE.Color(SERPENT_FISH_PALETTE.bioCyan),
      emissiveIntensity: 1.25,
      roughness: 0.24,
      metalness: 0.1,
    });
    const finWeb = makeMat(partId, {
      map: textures.finMembrane,
      emissive: new THREE.Color('#3BD6F0'),
      emissiveMap: textures.finEmissive,
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: isSoftwareGl ? 0.86 : 0.84,
      side: THREE.DoubleSide,
    });
    return { armor, tealSolid, abyssal, belly, bioNode, finWeb };
  };

  const matHeads = makeArmorSet('heads');
  const matTorso = makeArmorSet('torso');
  const matDorsal = makeArmorSet('dorsal');
  const matFins = makeArmorSet('fins');
  const matTail = makeArmorSet('tail');

  const mMouthDark = makeMat('heads', {
    color: SERPENT_FISH_PALETTE.abyssalDark,
    roughness: 0.85,
    metalness: 0.05,
  });
  const mFang = makeMat('heads', {
    color: SERPENT_FISH_PALETTE.fangIvory,
    roughness: 0.28,
    metalness: 0.08,
    flatShading: true,
  });
  const eyeMat = makeMat('heads', {
    color: SERPENT_FISH_PALETTE.eyeAmber,
    emissive: new THREE.Color(SERPENT_FISH_PALETTE.eyeGlow),
    emissiveIntensity: 1.75,
    roughness: 0.18,
    metalness: 0.06,
  });

  // --- SCENE GRAPH ROOTS ---
  const root = new THREE.Group();
  root.name = 'TwoHeadedSerpentFishRoot';

  const creatureRoot = new THREE.Group();
  creatureRoot.name = 'TwoHeadedSerpentFishCreature';
  creatureRoot.position.set(0, 2.35, 0.35);
  root.add(creatureRoot);

  const exportRoot = creatureRoot;

  // ============================================================================
  // 02. MUSCULAR ARMORED TORSO & SEGMENTED PALE STEEL VENTRAL PLASTRON
  // ============================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'ArmoredTorsoModule';
  creatureRoot.add(torsoGroup);

  interface TorsoRingDef {
    zFront: number;
    zBack: number;
    wF: number;
    wB: number;
    hTopF: number;
    hTopB: number;
    ySplitF: number;
    ySplitB: number;
    hBotF: number;
    hBotB: number;
    yOff?: number;
  }

  const torsoRings: TorsoRingDef[] = [
    // Seg 0: Fused chest bifurcation shoulder hub (z = +3.55 -> +2.50)
    { zFront: 3.52, zBack: 2.48, wF: 1.18, wB: 1.24, hTopF: 0.72, hTopB: 0.84, ySplitF: -0.18, ySplitB: -0.22, hBotF: 0.54, hBotB: 0.62 },
    // Seg 1: Broadest muscular chest & pectoral shoulder (z = +2.60 -> +1.55)
    { zFront: 2.6, zBack: 1.54, wF: 1.25, wB: 1.16, hTopF: 0.86, hTopB: 0.84, ySplitF: -0.22, ySplitB: -0.2, hBotF: 0.64, hBotB: 0.6 },
    // Seg 2: Mid-trunk armored plate ring (z = +1.66 -> +0.62)
    { zFront: 1.66, zBack: 0.62, wF: 1.15, wB: 1.0, hTopF: 0.82, hTopB: 0.74, ySplitF: -0.2, ySplitB: -0.18, hBotF: 0.58, hBotB: 0.52 },
    // Seg 3: Lower trunk taper (z = +0.74 -> -0.24)
    { zFront: 0.74, zBack: -0.24, wF: 0.99, wB: 0.82, hTopF: 0.72, hTopB: 0.62, ySplitF: -0.18, ySplitB: -0.15, hBotF: 0.5, hBotB: 0.44 },
    // Seg 4: Pelvic/Tail transition ring (z = -0.12 -> -1.04)
    { zFront: -0.12, zBack: -1.04, wF: 0.8, wB: 0.62, hTopF: 0.6, hTopB: 0.48, ySplitF: -0.15, ySplitB: -0.12, hBotF: 0.42, hBotB: 0.35 },
  ];

  const scuteBoxGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.72));
  const dorsalRidgeGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.78));
  const bioDotGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.14));

  for (let i = 0; i < torsoRings.length; i++) {
    const r = torsoRings[i];
    const zMid = (r.zFront + r.zBack) * 0.5;
    const avgW = (r.wF + r.wB) * 0.5;
    const avgTop = (r.hTopF + r.hTopB) * 0.5;
    const avgBot = (r.hBotF + r.hBotB) * 0.5;

    // Upper armored dorsal carapace (deep teal with glowing cyan pixel spots)
    const upperGeo = trackGeo(
      createTaperedSectionGeo(
        makeUpperCarapaceProfile(r.wF, r.hTopF, r.ySplitF),
        makeUpperCarapaceProfile(r.wB, r.hTopB, r.ySplitB),
        r.zFront,
        r.zBack
      )
    );
    addMesh(torsoGroup, upperGeo, matTorso.armor, 'torso', undefined, undefined, true, 24);

    // Lower pale metallic steel belly plastron plate (matching Bottom View!)
    const bellyGeo = trackGeo(
      createTaperedSectionGeo(
        makeVentralBellyProfile(r.wF * 0.99, r.ySplitF + 0.02, r.hBotF),
        makeVentralBellyProfile(r.wB * 0.99, r.ySplitB + 0.02, r.hBotB),
        r.zFront - 0.02,
        r.zBack + 0.02
      )
    );
    addMesh(torsoGroup, bellyGeo, matTorso.belly, 'torso', undefined, undefined, true, 24);

    // Raised armored dorsal spine-saddle ridge + left/right lateral armor rib scutes
    addMesh(torsoGroup, dorsalRidgeGeo, matTorso.abyssal, 'torso', [0, avgTop + 0.02, zMid], undefined, true);
    for (const sx of [-1, 1]) {
      addMesh(
        torsoGroup,
        scuteBoxGeo,
        matTorso.tealSolid,
        'torso',
        [sx * (avgW * 0.96), (r.ySplitF + avgTop) * 0.35, zMid],
        [0, sx * 0.08, sx * -0.18],
        true
      );
      // Physical 3D glowing cyan bioluminescent scale blocks along upper flanks
      addMesh(
        torsoGroup,
        bioDotGeo,
        matTorso.bioNode,
        'torso',
        [sx * (avgW * 0.72), avgTop * 0.84, zMid + (i % 2 === 0 ? 0.14 : -0.12)],
        undefined,
        false
      );
      if (i <= 2) {
        addMesh(
          torsoGroup,
          bioDotGeo,
          matTorso.bioNode,
          'torso',
          [sx * (avgW * 0.96), avgTop * 0.34, zMid - 0.18],
          undefined,
          false
        );
      }
    }

    // Dark abyssal seam belt ring between segments for authentic Roblox blocky segmentation
    if (i > 0) {
      addMesh(
        torsoGroup,
        trackGeo(new THREE.BoxGeometry(r.wF * 1.9, (r.hTopF + r.hBotF) * 0.82, 0.12)),
        matTorso.abyssal,
        'torso',
        [0, (r.hTopF - r.hBotF) * 0.42, r.zFront - 0.04],
        undefined,
        false
      );
    }

    // Crisp recessed centerline keel plate seam on ventral belly (for Bottom View authenticity)
    addMesh(
      torsoGroup,
      trackGeo(new THREE.BoxGeometry(avgW * 1.24, 0.045, 0.08)),
      matTorso.abyssal,
      'torso',
      [0, -avgBot - 0.01, r.zBack + 0.06],
      undefined,
      false
    );
  }

  // Forward armored chest bifurcation yoke saddle bridging the twin necks cleanly
  addMesh(
    torsoGroup,
    trackGeo(new THREE.BoxGeometry(1.12, 0.72, 0.76)),
    matTorso.abyssal,
    'torso',
    [0, 0.14, 3.66],
    [0.14, 0, 0],
    true
  );

  // ============================================================================
  // 01. DETAIL A: TWIN HEAD & HINGED FANGED JAW MODULE (Bifurcated Y-Fork)
  // ============================================================================
  const headsExportRoot = new THREE.Group();
  headsExportRoot.name = 'TwinHeadAndJawModule';
  creatureRoot.add(headsExportRoot);

  const heads: SerpentHeadNode[] = [];
  const fangLargeGeo = trackGeo(createFangGeo(0.052, 0.24));
  const fangSmallGeo = trackGeo(createFangGeo(0.038, 0.17));
  const headSpineGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.16));

  for (const side of [-1, 1] as const) {
    const baseYaw = side * 0.27; // ±15.5° V-fork flare matching Top, Bottom & 3/4 views!
    const basePitch = 0.03;
    const baseJawOpen = 0.26; // Fierce predatory snarl exposing interlocking white fangs

    const headPivot = new THREE.Group();
    headPivot.name = side < 0 ? 'LeftSerpentHead' : 'RightSerpentHead';
    headPivot.position.set(side * 0.66, 0.04, 3.36);
    headPivot.rotation.set(basePitch, baseYaw, 0);
    headsExportRoot.add(headPivot);

    // 1. Armored Neck Segment bridging seamlessly into chest hub (z = -0.35 -> +0.86)
    const neckUpperGeo = trackGeo(
      createTaperedSectionGeo(
        makeUpperCarapaceProfile(0.62, 0.56, -0.14),
        makeUpperCarapaceProfile(0.68, 0.62, -0.16),
        0.88,
        -0.38
      )
    );
    addMesh(headPivot, neckUpperGeo, matHeads.armor, 'heads', undefined, undefined, true, 24);
    const neckBellyGeo = trackGeo(
      createTaperedSectionGeo(
        makeVentralBellyProfile(0.6, -0.12, 0.42),
        makeVentralBellyProfile(0.66, -0.14, 0.48),
        0.86,
        -0.36
      )
    );
    addMesh(headPivot, neckBellyGeo, matHeads.belly, 'heads', undefined, undefined, true, 24);

    // Flared Layered Armored Gill Operculum Plates on outer cheek of each neck
    for (let g = 0; g < 3; g++) {
      addMesh(
        headPivot,
        trackGeo(new THREE.BoxGeometry(0.14, 0.56 - g * 0.07, 0.26)),
        g === 1 ? matHeads.abyssal : matHeads.tealSolid,
        'heads',
        [side * (0.63 + g * 0.03), 0.04 - g * 0.03, 0.64 - g * 0.26],
        [0, side * -0.22, side * -0.1],
        true
      );
    }

    // 2. Main Sculpted Cranium & Brow Armor Block (z = +0.74 -> +1.84)
    const craniumGeo = trackGeo(
      createTaperedSectionGeo(
        makeUpperCarapaceProfile(0.56, 0.54, -0.04),
        makeUpperCarapaceProfile(0.68, 0.64, -0.1),
        1.86,
        0.74
      )
    );
    addMesh(headPivot, craniumGeo, matHeads.armor, 'heads', undefined, undefined, true, 24);

    // Forward Tapered Predator Snout & Upper Jaw Block (z = +1.78 -> +2.78)
    const snoutGeo = trackGeo(
      createTaperedSectionGeo(
        makeUpperCarapaceProfile(0.41, 0.36, -0.02),
        makeUpperCarapaceProfile(0.56, 0.52, -0.04),
        2.78,
        1.78
      )
    );
    addMesh(headPivot, snoutGeo, matHeads.armor, 'heads', undefined, undefined, true, 24);

    // Chiseled Angular Brow Ridges & Upper Cheek Plates + Glowing Cyan Head Scale Nodes
    for (const bx of [-1, 1]) {
      addMesh(
        headPivot,
        trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.86)),
        matHeads.abyssal,
        'heads',
        [bx * 0.48, 0.44, 1.54],
        [0.14, bx * -0.1, bx * 0.16],
        true
      );
      // Recessed Dark Nostril Pits near front snout tip
      addMesh(
        headPivot,
        trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.12)),
        mMouthDark,
        'heads',
        [bx * 0.24, 0.24, 2.58],
        [0, bx * -0.18, 0],
        false
      );
    }
    // Physical glowing cyan scale blocks on crown & outer cheek
    addMesh(headPivot, bioDotGeo, matHeads.bioNode, 'heads', [0, 0.56, 1.24], undefined, false);
    addMesh(headPivot, bioDotGeo, matHeads.bioNode, 'heads', [side * 0.58, 0.22, 0.96], undefined, false);
    addMesh(headPivot, bioDotGeo, matHeads.bioNode, 'heads', [side * 0.46, 0.14, 2.18], undefined, false);

    // Glowing Luminous Amber-Yellow Predator Eyes (recessed under brow ridges on BOTH lateral flanks of head, larger on outer face!)
    for (const ex of [-1, 1]) {
      const isOuter = ex === side;
      const eyeSocketW = isOuter ? 0.14 : 0.1;
      const eyeSocketH = isOuter ? 0.22 : 0.18;
      const eyeSocketL = isOuter ? 0.34 : 0.26;
      const eyeX = ex * (isOuter ? 0.56 : 0.51);
      addMesh(
        headPivot,
        trackGeo(new THREE.BoxGeometry(eyeSocketW, eyeSocketH, eyeSocketL)),
        matHeads.abyssal,
        'heads',
        [eyeX, 0.24, 1.72],
        [0, ex * -0.14, 0],
        true
      );
      addMesh(
        headPivot,
        trackGeo(new THREE.BoxGeometry(eyeSocketW + 0.03, eyeSocketH - 0.05, eyeSocketL - 0.07)),
        eyeMat,
        'heads',
        [eyeX + ex * 0.02, 0.24, 1.73],
        [0, ex * -0.14, 0],
        false
      );
    }

    // Cranial Spiny Dorsal Crest atop EACH head (4 jagged swept spines + glowing cyan web — matches FRONT VIEW triple-crest!)
    const headCrestWeb = trackGeo(
      createFinWebBladeGeo(
        [
          [-1.56, 0.48],
          [-1.38, 0.82],
          [-0.96, 0.98],
          [-0.52, 1.08],
          [-0.12, 0.96],
          [-0.14, 0.56],
        ],
        0.045,
        'yz'
      )
    );
    addMesh(headPivot, headCrestWeb, matDorsal.finWeb, 'dorsal', [0, 0, 0], undefined, false);

    const headSpineDefs: Array<[number, number, number, number]> = [
      [1.55, 0.54, 0.32, -0.45],
      [1.14, 0.62, 0.46, -0.42],
      [0.72, 0.66, 0.54, -0.38],
      [0.28, 0.64, 0.48, -0.35],
    ];
    for (const [sz, sy, sh, tilt] of headSpineDefs) {
      const sp = addMesh(
        headPivot,
        headSpineGeo,
        matDorsal.abyssal,
        'dorsal',
        [0, sy + sh * 0.36, sz],
        [tilt, 0, 0],
        true
      );
      sp.scale.set(0.85, sh / 0.42, 0.85);
    }

    // Recessed Dark Mouth Palate & Upper Jaw Fang Row (12 sharp white interlocking fangs per head!)
    addMesh(
      headPivot,
      trackGeo(new THREE.BoxGeometry(0.76, 0.16, 1.56)),
      mMouthDark,
      'heads',
      [0, -0.06, 1.88],
      undefined,
      false
    );
    for (const tx of [-1, 1]) {
      for (let f = 0; f < 5; f++) {
        const tz = 1.44 + f * 0.29;
        const tHalfW = THREE.MathUtils.lerp(0.46, 0.34, f / 4);
        addMesh(
          headPivot,
          f === 4 || f === 2 ? fangLargeGeo : fangSmallGeo,
          mFang,
          'heads',
          [tx * tHalfW, -0.02, tz],
          [Math.PI, 0, tx * 0.08],
          false
        );
      }
    }
    // Front pair of upper incisor fangs
    addMesh(headPivot, fangSmallGeo, mFang, 'heads', [-0.15, -0.02, 2.71], [Math.PI + 0.12, 0, 0], false);
    addMesh(headPivot, fangSmallGeo, mFang, 'heads', [0.15, -0.02, 2.71], [Math.PI + 0.12, 0, 0], false);

    // 3. Articulated Hinged Lower Jaw (Pale Steel-Grey Mandible + Dark Throat + 10 Lower Fangs!)
    const jawPivot = new THREE.Group();
    jawPivot.name = side < 0 ? 'LeftLowerJaw' : 'RightLowerJaw';
    jawPivot.position.set(0, -0.16, 0.88);
    jawPivot.rotation.x = baseJawOpen;
    headPivot.add(jawPivot);

    // Main pale steel armored lower jawbone (matching Side, Front, and Bottom views!)
    const jawGeo = trackGeo(
      createTaperedSectionGeo(
        [
          [0.36, 0.0],
          [0.39, 0.14],
          [-0.39, 0.14],
          [-0.36, 0.0],
        ],
        [
          [0.48, -0.14],
          [0.58, 0.16],
          [-0.58, 0.16],
          [-0.48, -0.14],
        ],
        1.84,
        -0.06
      )
    );
    addMesh(jawPivot, jawGeo, matHeads.belly, 'heads', [0, -0.12, 0], undefined, true, 24);

    // Recessed dark floor of mouth / tongue
    addMesh(
      jawPivot,
      trackGeo(new THREE.BoxGeometry(0.68, 0.12, 1.56)),
      mMouthDark,
      'heads',
      [0, 0.0, 0.88],
      undefined,
      false
    );
    // Dark armored chin bevel trim strip underneath jaw joint
    addMesh(
      jawPivot,
      trackGeo(new THREE.BoxGeometry(0.92, 0.08, 0.16)),
      matHeads.abyssal,
      'heads',
      [0, -0.22, 0.24],
      undefined,
      false
    );

    // 10 Lower Jaw Sharp Upward-Pointing Fangs (interlocking with upper row!)
    for (const tx of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        const tz = 0.68 + f * 0.31;
        const tHalfW = THREE.MathUtils.lerp(0.41, 0.31, f / 3);
        addMesh(
          jawPivot,
          f === 3 ? fangLargeGeo : fangSmallGeo,
          mFang,
          'heads',
          [tx * tHalfW, 0.02, tz],
          [0.08, 0, tx * -0.1],
          false
        );
      }
    }
    // Front pair of lower chin fangs
    addMesh(jawPivot, fangLargeGeo, mFang, 'heads', [-0.14, 0.02, 1.78], [0.16, 0, 0], false);
    addMesh(jawPivot, fangLargeGeo, mFang, 'heads', [0.14, 0.02, 1.78], [0.16, 0, 0], false);

    heads.push({
      rootPivot: headPivot,
      jawPivot,
      side,
      baseYaw,
      basePitch,
      baseJawOpen,
    });

    explodables.push({
      object: headPivot,
      basePos: headPivot.position.clone(),
      explodeOffset: new THREE.Vector3(side * 0.95, 0.15, 1.35),
    });
  }

  // ============================================================================
  // 03. SWEPT SPINY BIOLUMINESCENT DORSAL SAIL (Mounted along Torso Spine)
  // ============================================================================
  const dorsalSpineGroup = new THREE.Group();
  dorsalSpineGroup.name = 'SpinyDorsalSailModule';
  creatureRoot.add(dorsalSpineGroup);

  // 8 Tall Swept-Back Armored Dorsal Spines + Glowing Scalloped Cyan Webbed Membranes
  const sailSpines: Array<{ z: number; yBase: number; height: number; sweep: number }> = [
    { z: 3.18, yBase: 0.78, height: 0.76, sweep: -0.34 },
    { z: 2.66, yBase: 0.85, height: 1.06, sweep: -0.38 },
    { z: 2.12, yBase: 0.86, height: 1.24, sweep: -0.42 },
    { z: 1.56, yBase: 0.83, height: 1.18, sweep: -0.45 },
    { z: 1.0, yBase: 0.78, height: 1.04, sweep: -0.48 },
    { z: 0.44, yBase: 0.71, height: 0.86, sweep: -0.52 },
    { z: -0.1, yBase: 0.62, height: 0.68, sweep: -0.55 },
    { z: -0.62, yBase: 0.52, height: 0.52, sweep: -0.58 },
  ];

  const dorsalSpineBaseGeo = trackGeo(new THREE.BoxGeometry(0.12, 1.0, 0.15));
  for (let i = 0; i < sailSpines.length; i++) {
    const s = sailSpines[i];
    const tipZ = s.z + Math.sin(s.sweep) * s.height;
    const tipY = s.yBase + Math.cos(s.sweep) * s.height;

    // Tapered dark-teal spine ray
    const spMesh = addMesh(
      dorsalSpineGroup,
      dorsalSpineBaseGeo,
      i % 2 === 0 ? matDorsal.abyssal : matDorsal.tealSolid,
      'dorsal',
      [0, (s.yBase + tipY) * 0.5 - 0.04, (s.z + tipZ) * 0.5],
      [s.sweep, 0, 0],
      true
    );
    spMesh.scale.set(1.0 - i * 0.04, s.height, 1.0 - i * 0.05);

    // Webbed glowing cyan sail panel bridging spine i -> spine i+1 with scalloped Roblox notch!
    if (i < sailSpines.length - 1) {
      const next = sailSpines[i + 1];
      const nextTipZ = next.z + Math.sin(next.sweep) * next.height;
      const nextTipY = next.yBase + Math.cos(next.sweep) * next.height;
      const midTopZ = (tipZ + nextTipZ) * 0.5;
      const midTopY = (tipY + nextTipY) * 0.5 - 0.14; // Scalloped curve dip between spines!

      const webGeo = trackGeo(
        createFinWebBladeGeo(
          [
            [-s.z, s.yBase - 0.05],
            [-tipZ, tipY - 0.06],
            [-midTopZ, midTopY],
            [-nextTipZ, nextTipY - 0.06],
            [-next.z, next.yBase - 0.05],
          ],
          0.055,
          'yz'
        )
      );
      addMesh(dorsalSpineGroup, webGeo, matDorsal.finWeb, 'dorsal', [0, 0, 0], undefined, true, 32);
    }
  }

  explodables.push({
    object: dorsalSpineGroup,
    basePos: dorsalSpineGroup.position.clone(),
    explodeOffset: new THREE.Vector3(0, 1.35, 0.15),
  });

  // ============================================================================
  // 04. PAIRED WEBBED PECTORAL WING-FINS, PELVIC FINS & VENTRAL KEEL FIN
  // ============================================================================
  const buildSweptWingFin = (
    side: -1 | 1,
    span: number,
    chord: number,
    rayCount: number,
    name: string
  ): THREE.Group => {
    const finGroup = new THREE.Group();
    finGroup.name = name;

    // Armored shoulder joint socket
    addMesh(
      finGroup,
      trackGeo(new THREE.BoxGeometry(0.28, 0.24, chord * 0.55)),
      matFins.abyssal,
      'fins',
      [side * 0.08, 0, 0],
      undefined,
      true
    );

    // Chunky swept leading-edge armored spine ray
    const leadLen = span * 1.18;
    const leadSweep = -0.64; // sweeps aft (-Z)
    addMesh(
      finGroup,
      trackGeo(new THREE.BoxGeometry(leadLen, 0.13, 0.18)),
      matFins.tealSolid,
      'fins',
      [side * (leadLen * 0.48 * Math.cos(leadSweep)), 0, leadLen * 0.48 * Math.sin(leadSweep)],
      [0, side * -leadSweep, 0],
      true
    );

    // Secondary inner fin spine rays radiating outward into the glowing cyan membrane
    for (let r = 1; r <= rayCount; r++) {
      const f = r / (rayCount + 1);
      const rLen = span * THREE.MathUtils.lerp(1.02, 0.62, f);
      const rSweep = THREE.MathUtils.lerp(-0.78, -1.16, f);
      addMesh(
        finGroup,
        trackGeo(new THREE.BoxGeometry(rLen, 0.075, 0.095)),
        matFins.abyssal,
        'fins',
        [side * (rLen * 0.46 * Math.cos(rSweep)), 0, rLen * 0.46 * Math.sin(rSweep) - f * chord * 0.28],
        [0, side * -rSweep, 0],
        false
      );
    }

    // Faceted scalloped glowing bioluminescent cyan fin membrane (in XZ plane, mirrored cleanly for L/R)
    // Note: createFinWebBladeGeo('xz') maps shape Y -> -Z (so negative Y = forward +Z, positive Y = aft -Z)
    const tipX = side * leadLen * 0.94 * Math.cos(leadSweep);
    const tipZ = leadLen * 0.94 * Math.sin(leadSweep); // negative Z (aft)
    const rawPts: Array<[number, number]> = [
      [0, -0.06],
      [tipX, -tipZ],
      [side * span * 0.66, -tipZ + chord * 0.44],
      [side * span * 0.74, -tipZ + chord * 0.66],
      [side * span * 0.4, chord * 0.72],
      [side * span * 0.44, chord * 0.94],
      [0, chord * 0.56],
    ];
    // Ensure consistent CCW winding for both left (-1) and right (+1) sides
    const orderedPts = side > 0 ? rawPts : [...rawPts].reverse();
    const webGeo = trackGeo(createFinWebBladeGeo(orderedPts, 0.065, 'xz'));
    addMesh(finGroup, webGeo, matFins.finWeb, 'fins', [0, 0, 0], undefined, true, 30);

    return finGroup;
  };

  // Large Anhedral Swept Pectoral Wing-Fins (mounted low-mid on Torso Segment 1)
  const pecPivotL = buildSweptWingFin(-1, 2.25, 0.92, 3, 'LeftPectoralFin');
  pecPivotL.position.set(-1.16, -0.26, 2.26);
  pecPivotL.rotation.set(0.08, 0.06, 0.54); // Angles downward ~31° matching Front & Back views!
  creatureRoot.add(pecPivotL);

  const pecPivotR = buildSweptWingFin(1, 2.25, 0.92, 3, 'RightPectoralFin');
  pecPivotR.position.set(1.16, -0.26, 2.26);
  pecPivotR.rotation.set(0.08, -0.06, -0.54);
  creatureRoot.add(pecPivotR);

  // Secondary Swept Rear Pelvic Fins (mounted at Torso Segment 4 / Tail transition)
  const pelvPivotL = buildSweptWingFin(-1, 1.12, 0.54, 2, 'LeftPelvicFin');
  pelvPivotL.position.set(-0.74, -0.26, -0.22);
  pelvPivotL.rotation.set(0.06, 0.08, 0.48);
  creatureRoot.add(pelvPivotL);

  const pelvPivotR = buildSweptWingFin(1, 1.12, 0.54, 2, 'RightPelvicFin');
  pelvPivotR.position.set(0.74, -0.26, -0.22);
  pelvPivotR.rotation.set(0.06, -0.08, -0.48);
  creatureRoot.add(pelvPivotR);

  // Ventral Anal / Keel Fin Blade descending cleanly underneath mid-rear torso (matches FRONT VIEW!)
  const ventralFinGroup = new THREE.Group();
  ventralFinGroup.name = 'VentralKeelFin';
  ventralFinGroup.position.set(0, -0.42, -0.35);
  creatureRoot.add(ventralFinGroup);
  const vWebGeo = trackGeo(
    createFinWebBladeGeo(
      [
        [-0.36, 0.06],
        [0.44, 0.04],
        [0.72, -0.58],
        [0.24, -0.86],
        [-0.14, -0.48],
      ],
      0.06,
      'yz'
    )
  );
  addMesh(ventralFinGroup, vWebGeo, matFins.finWeb, 'fins', [0, 0, 0], undefined, true, 30);
  addMesh(
    ventralFinGroup,
    trackGeo(new THREE.BoxGeometry(0.1, 0.84, 0.13)),
    matFins.abyssal,
    'fins',
    [0, -0.36, -0.14],
    [0.42, 0, 0],
    true
  );

  explodables.push(
    {
      object: pecPivotL,
      basePos: pecPivotL.position.clone(),
      explodeOffset: new THREE.Vector3(-1.35, -0.45, 0.25),
    },
    {
      object: pecPivotR,
      basePos: pecPivotR.position.clone(),
      explodeOffset: new THREE.Vector3(1.35, -0.45, 0.25),
    },
    {
      object: pelvPivotL,
      basePos: pelvPivotL.position.clone(),
      explodeOffset: new THREE.Vector3(-1.05, -0.35, -0.25),
    },
    {
      object: pelvPivotR,
      basePos: pelvPivotR.position.clone(),
      explodeOffset: new THREE.Vector3(1.05, -0.35, -0.25),
    },
    {
      object: ventralFinGroup,
      basePos: ventralFinGroup.position.clone(),
      explodeOffset: new THREE.Vector3(0, -1.05, -0.25),
    }
  );

  // ============================================================================
  // 05. DETAIL B: ARTICULATED 12-SEGMENT S-CURVED SERPENTINE TAIL & 5-RAY FAN FIN
  // ============================================================================
  const tailExportRoot = new THREE.Group();
  tailExportRoot.name = 'SerpentTailAndFinModule';
  tailExportRoot.position.set(0, 0.02, -0.94);
  creatureRoot.add(tailExportRoot);

  // Reference-sheet S-curve yaw angles (matching Top, Bottom, and 3/4 Perspective S-sweep!)
  const tailBaseYaws = [
    0.16, 0.22, 0.24, 0.16, 0.02, -0.18, -0.28, -0.26, -0.14, 0.06, 0.18, 0.16,
  ];
  const tailBasePitches = [
    -0.02, -0.02, 0.0, 0.02, 0.04, 0.04, 0.03, 0.01, -0.01, -0.02, -0.01, 0.02,
  ];

  const tailSegments: SerpentTailSegmentNode[] = [];
  let currentParent: THREE.Object3D = tailExportRoot;
  let prevStepLen = 0;

  const tailSpineGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.34, 0.12));
  const tailDotGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.085, 0.11));

  for (let i = 0; i < 12; i++) {
    const t0 = i / 12;
    const t1 = (i + 1) / 12;
    const segLen = THREE.MathUtils.lerp(0.64, 0.42, t0);

    const wF = THREE.MathUtils.lerp(0.64, 0.22, t0);
    const wB = THREE.MathUtils.lerp(0.64, 0.18, t1);
    const hTopF = THREE.MathUtils.lerp(0.5, 0.2, t0);
    const hTopB = THREE.MathUtils.lerp(0.5, 0.16, t1);
    const hBotF = THREE.MathUtils.lerp(0.36, 0.14, t0);
    const hBotB = THREE.MathUtils.lerp(0.36, 0.12, t1);
    const ySplitF = -hBotF * 0.32;
    const ySplitB = -hBotB * 0.32;

    const pivot = new THREE.Group();
    pivot.name = `TailSegment_${i + 1}`;
    pivot.position.set(0, 0, i === 0 ? 0 : -prevStepLen);
    pivot.rotation.set(tailBasePitches[i], tailBaseYaws[i], 0);
    currentParent.add(pivot);

    // Watertight recessed dark abyssal overlap ball-collar joint tucked inside parent tail socket!
    addMesh(
      pivot,
      trackGeo(new THREE.CylinderGeometry(wF * 0.72, wF * 0.72, 0.22, 8)),
      matTail.abyssal,
      'tail',
      [0, (hTopF - hBotF) * 0.2, 0.06],
      [Math.PI / 2, 0, 0],
      false
    );

    // Upper armored deep-teal tail segment carapace (extends +0.08 forward for zero-gap overlap!)
    const tUpperGeo = trackGeo(
      createTaperedSectionGeo(
        makeUpperCarapaceProfile(wF, hTopF, ySplitF),
        makeUpperCarapaceProfile(wB, hTopB, ySplitB),
        0.08,
        -segLen
      )
    );
    addMesh(pivot, tUpperGeo, matTail.armor, 'tail', undefined, undefined, true, 24);

    // Lower pale metallic steel segmented belly plate underneath (matching Bottom View!)
    const tBellyGeo = trackGeo(
      createTaperedSectionGeo(
        makeVentralBellyProfile(wF * 0.98, ySplitF + 0.015, hBotF),
        makeVentralBellyProfile(wB * 0.98, ySplitB + 0.015, hBotB),
        0.05,
        -segLen + 0.02
      )
    );
    addMesh(pivot, tBellyGeo, matTail.belly, 'tail', undefined, undefined, true, 24);

    // Glowing 3D cyan bioluminescent scale blocks along upper sides of tail segments
    const midZ = -segLen * 0.48;
    const midW = (wF + wB) * 0.5;
    const midTop = (hTopF + hTopB) * 0.5;
    if (i < 10) {
      for (const sx of [-1, 1]) {
        addMesh(
          pivot,
          tailDotGeo,
          matTail.bioNode,
          'tail',
          [sx * (midW * 0.78), midTop * 0.62, midZ],
          undefined,
          false
        );
      }
    }

    // Hooked dorsal caudal spine fin + miniature glowing cyan fin web perched cleanly on top of each vertebra!
    const spineScale = THREE.MathUtils.lerp(1.12, 0.42, t0);
    const sp = addMesh(
      pivot,
      tailSpineGeo,
      matDorsal.abyssal,
      'dorsal',
      [0, midTop + 0.12 * spineScale, midZ - 0.02],
      [-0.58, 0, 0],
      true
    );
    sp.scale.setScalar(spineScale);

    const miniWebGeo = trackGeo(
      createFinWebBladeGeo(
        [
          [-0.02, midTop - 0.02],
          [0.24 * spineScale, midTop + 0.24 * spineScale],
          [segLen * 0.92, midTop - 0.02],
        ],
        0.04,
        'yz'
      )
    );
    addMesh(pivot, miniWebGeo, matDorsal.finWeb, 'dorsal', [0, 0, -0.06], undefined, false);

    tailSegments.push({
      pivot,
      baseYaw: tailBaseYaws[i],
      basePitch: tailBasePitches[i],
      index: i,
    });

    currentParent = pivot;
    prevStepLen = segLen * 0.92; // Tight interlocking overlap so segments never gap when undulating!
  }

  // Wide 5-Ray Crescent Fan-Shaped Caudal Tail Fin mounted seamlessly at end of Segment 12!
  const caudalFinPivot = new THREE.Group();
  caudalFinPivot.name = 'CaudalFanTailFin';
  caudalFinPivot.position.set(0, 0, -prevStepLen);
  currentParent.add(caudalFinPivot);

  // Armored tail fluke root socket
  addMesh(
    caudalFinPivot,
    trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.32)),
    matFins.abyssal,
    'fins',
    [0, 0, -0.06],
    undefined,
    true
  );

  // 5 Radiating Armored Fin Spine Rays fanning vertically into upper & lower crescent lobes
  const caudalRayDefs: Array<{ angle: number; length: number; thick: number }> = [
    { angle: 0.72, length: 1.72, thick: 0.11 }, // Swept upper lobe spine
    { angle: 0.34, length: 1.38, thick: 0.085 },
    { angle: 0.0, length: 1.12, thick: 0.08 }, // Center notch ray
    { angle: -0.34, length: 1.32, thick: 0.085 },
    { angle: -0.68, length: 1.56, thick: 0.105 }, // Swept lower lobe spine
  ];
  for (const ray of caudalRayDefs) {
    const endZ = -Math.cos(ray.angle) * ray.length;
    const endY = Math.sin(ray.angle) * ray.length;
    addMesh(
      caudalFinPivot,
      trackGeo(new THREE.BoxGeometry(ray.thick, ray.thick, ray.length)),
      matFins.tealSolid,
      'fins',
      [0, endY * 0.5, endZ * 0.5],
      [ray.angle, 0, 0],
      true
    );
  }

  // Glowing Translucent Cyan Crescent Tail Membrane spanning all 5 spine rays with scalloped notches!
  const caudalWebPts: Array<[number, number]> = [[0.0, 0.14]];
  for (let r = 0; r < caudalRayDefs.length; r++) {
    const ray = caudalRayDefs[r];
    caudalWebPts.push([Math.cos(ray.angle) * (ray.length - 0.04), Math.sin(ray.angle) * (ray.length - 0.04)]);
    if (r < caudalRayDefs.length - 1) {
      const next = caudalRayDefs[r + 1];
      const midAng = (ray.angle + next.angle) * 0.5;
      const notchLen = Math.min(ray.length, next.length) * 0.78;
      caudalWebPts.push([Math.cos(midAng) * notchLen, Math.sin(midAng) * notchLen]);
    }
  }
  caudalWebPts.push([0.0, -0.14]);

  const caudalWebGeo = trackGeo(createFinWebBladeGeo(caudalWebPts, 0.06, 'yz'));
  addMesh(caudalFinPivot, caudalWebGeo, matFins.finWeb, 'fins', [0, 0, 0], undefined, true, 30);

  explodables.push({
    object: tailExportRoot,
    basePos: tailExportRoot.position.clone(),
    explodeOffset: new THREE.Vector3(0, 0.1, -1.65),
  });

  const dispose = () => {
    textures.dispose();
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
  };

  return {
    root,
    creatureRoot,
    exportRoot,
    headsExportRoot,
    tailExportRoot,
    heads,
    tailSegments,
    caudalFinPivot,
    pecPivotL,
    pecPivotR,
    pelvPivotL,
    pelvPivotR,
    dorsalSpineGroup,
    eyeMat,
    bioNodeMat: matTorso.bioNode,
    finWebMat: matFins.finWeb,
    dorsalArmorMat: matTorso.armor,
    textures,
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount,
      lengthLabel: '~96 Studs',
      scaleLabel: 'Scale 1 Stud',
    },
    dispose,
  };
}
