import * as THREE from 'three';
import { OCTOPUS_PALETTE, type OctopusMeshStats, type OctopusPartId } from './types';

/** World size of 1 Roblox stud (56 studs total width ≈ 8.1 world units) */
export const STUD = 0.145;

export interface TentacleJoint {
  pivot: THREE.Group;
  restRotX: number;
  restRotY: number;
  restRotZ: number;
  segIndex: number;
}

export interface TentacleChain {
  armIndex: number;
  angleRad: number;
  curlSign: 1 | -1;
  rootGroup: THREE.Group;
  joints: TentacleJoint[];
}

export interface OctopusExplodable {
  object: THREE.Object3D;
  partId: OctopusPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface OctopusRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  pivots: {
    bodyRoot: THREE.Group;
    mantlePivot: THREE.Group;
    beakUpper: THREE.Group;
    beakLower: THREE.Group;
    siphonPivot: THREE.Group;
    eyeLeftPivot: THREE.Group;
    eyeRightPivot: THREE.Group;
    tentacles: TentacleChain[];
  };
  explodables: OctopusExplodable[];
  guideLinesGroup: THREE.Group;
  edgeMeshes: THREE.LineSegments[];
  partMaterials: Record<OctopusPartId, THREE.MeshStandardMaterial[]>;
  stats: OctopusMeshStats;
  dispose: () => void;
}

/**
 * Builds the 100% solid-color (zero image texture) blocky Giant Octopus 3D mesh
 * with built 3D eyes, built 3D ventral mouth/beak, side siphon, stepped bulbous mantle,
 * 8 articulated curling blocky tentacles, and paired 2-tone blocky suction cups.
 */
export function buildGiantOctopusRig(): OctopusRig {
  const root = new THREE.Group();
  root.name = 'GiantOctopus_MasterBlocky';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'GiantOctopus_Mesh';
  root.add(exportRoot);

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'OctopusBlueprintGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];

  const partMaterials: Record<OctopusPartId, THREE.MeshStandardMaterial[]> = {
    mantle: [],
    eyes: [],
    mouth: [],
    tentacles: [],
    suckers: [],
  };

  // Pure solid-color PBR materials per anatomy group (NO image textures!)
  const makeMat = (
    partId: OctopusPartId,
    name: string,
    colorHex: string,
    roughness: number,
    metalness = 0.04
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      name,
      color: new THREE.Color(colorHex),
      roughness,
      metalness,
      transparent: false,
      opacity: 1,
    });
    partMaterials[partId].push(mat);
    disposableMaterials.push(mat);
    return mat;
  };

  // Part 1: Mantle materials
  const matMantleCoral = makeMat('mantle', 'Mantle_CoralMain', OCTOPUS_PALETTE.coralMain, 0.66, 0.04);
  const matMantleLight = makeMat('mantle', 'Mantle_CoralHighlight', OCTOPUS_PALETTE.coralLight, 0.62, 0.04);
  const matMantleCrimson = makeMat('mantle', 'Mantle_CrimsonRecess', OCTOPUS_PALETTE.crimsonDeep, 0.74, 0.03);
  const matMantleMidRed = makeMat('mantle', 'Mantle_CrimsonMid', OCTOPUS_PALETTE.crimsonMid, 0.7, 0.03);

  // Part 2: Eyes & Siphon materials
  const matEyeHood = makeMat('eyes', 'Eye_CrimsonHood', OCTOPUS_PALETTE.crimsonDeep, 0.68, 0.04);
  const matEyeBrow = makeMat('eyes', 'Eye_CoralBrow', OCTOPUS_PALETTE.coralMain, 0.64, 0.04);
  const matEyeSocket = makeMat('eyes', 'Eye_DarkSocket', OCTOPUS_PALETTE.inkDark, 0.55, 0.06);
  const matEyeGold = makeMat('eyes', 'Eye_AmberIris', OCTOPUS_PALETTE.eyeGold, 0.24, 0.08);
  const matEyeGoldBright = makeMat('eyes', 'Eye_AmberRim', OCTOPUS_PALETTE.eyeGoldBright, 0.2, 0.08);
  const matEyePupil = makeMat('eyes', 'Eye_HorizontalPupil', OCTOPUS_PALETTE.inkDark, 0.18, 0.05);
  const matEyeGlint = makeMat('eyes', 'Eye_SpecularGlint', OCTOPUS_PALETTE.glintWhite, 0.1, 0.0);

  // Part 3: Ventral Mouth & Beak materials
  const matMouthCream = makeMat('mouth', 'Mouth_OralLipCream', OCTOPUS_PALETTE.creamRim, 0.58, 0.02);
  const matMouthTan = makeMat('mouth', 'Mouth_InnerLipTan', OCTOPUS_PALETTE.tanRecess, 0.66, 0.02);
  const matMouthCoral = makeMat('mouth', 'Mouth_OralWebCoral', OCTOPUS_PALETTE.coralMain, 0.68, 0.03);
  const matMouthCavity = makeMat('mouth', 'Mouth_BuccalCavity', OCTOPUS_PALETTE.inkDark, 0.82, 0.02);
  const matMouthBeak = makeMat('mouth', 'Mouth_ChitinBeak', OCTOPUS_PALETTE.beakChitin, 0.34, 0.12);

  // Part 4: Tentacle materials
  const matArmCoral = makeMat('tentacles', 'Arm_CoralMain', OCTOPUS_PALETTE.coralMain, 0.65, 0.04);
  const matArmRidge = makeMat('tentacles', 'Arm_CoralLightRidge', OCTOPUS_PALETTE.coralLight, 0.6, 0.04);
  const matArmCrimson = makeMat('tentacles', 'Arm_CrimsonFlank', OCTOPUS_PALETTE.crimsonMid, 0.72, 0.03);
  const matArmUnder = makeMat('tentacles', 'Arm_VentralPadTan', OCTOPUS_PALETTE.tanRecess, 0.68, 0.02);

  // Part 5: Suction cup materials
  const matSuckerRim = makeMat('suckers', 'Sucker_CreamRim', OCTOPUS_PALETTE.creamRim, 0.54, 0.02);
  const matSuckerInner = makeMat('suckers', 'Sucker_TanDimple', OCTOPUS_PALETTE.tanDeep, 0.74, 0.02);

  // Crisp architectural block-mesh edge outline (matching Detail C: Wireframe / Block Mesh)
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x3a1c17,
    transparent: true,
    opacity: 0.42,
  });
  disposableMaterials.push(edgeMaterial);

  const guideMaterial = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.14,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.58,
  });
  disposableMaterials.push(guideMaterial);

  let blockCount = 0;
  let triangleCount = 0;

  const addBlock = (
    parent: THREE.Object3D,
    partId: OctopusPartId,
    mat: THREE.MeshStandardMaterial,
    name: string,
    sizeStuds: [number, number, number],
    posStuds: [number, number, number],
    rotRad?: [number, number, number],
    skipEdge = false
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(
      sizeStuds[0] * STUD,
      sizeStuds[1] * STUD,
      sizeStuds[2] * STUD
    );
    disposableGeometries.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.userData = { partId };
    mesh.position.set(posStuds[0] * STUD, posStuds[1] * STUD, posStuds[2] * STUD);
    if (rotRad) mesh.rotation.set(rotRad[0], rotRad[1], rotRad[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (!skipEdge) {
      const edgesGeo = new THREE.EdgesGeometry(geo, 30);
      disposableGeometries.push(edgesGeo);
      const edgeSeg = new THREE.LineSegments(edgesGeo, edgeMaterial);
      edgeSeg.name = `${name}_Edges`;
      edgeSeg.userData = { isEdgeOverlay: true };
      edgeSeg.visible = true;
      mesh.add(edgeSeg);
      edgeMeshes.push(edgeSeg);
    }

    blockCount += 1;
    triangleCount += 12;
    return mesh;
  };

  // ===========================================================================
  // ROOT BODY ASSEMBLY (Elevated cleanly above blueprint floor y = 0)
  // ===========================================================================
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'Octopus_BodyRoot';
  exportRoot.add(bodyRoot);

  // ===========================================================================
  // PART 1: HEAD BRIDGE & STEPPED BULBOUS MANTLE (Tilted backward ~32°)
  // ===========================================================================
  // Cranial Bridge / Neck Hub connecting the 8 arms, eye sockets, and bulbous mantle
  const headHubGroup = new THREE.Group();
  headHubGroup.name = 'Part1_HeadBridge';
  bodyRoot.add(headHubGroup);

  addBlock(headHubGroup, 'mantle', matMantleCoral, 'Head_CoreBlock', [10.4, 7.6, 10.4], [0, 5.2, 0.2]);
  addBlock(headHubGroup, 'mantle', matMantleLight, 'Head_ForeheadCap', [8.0, 1.4, 8.6], [0, 9.2, 0.8]);
  addBlock(headHubGroup, 'mantle', matMantleMidRed, 'Head_FrontSnoutStep', [7.6, 5.4, 2.2], [0, 4.4, 5.5]);
  addBlock(headHubGroup, 'mantle', matMantleCrimson, 'Head_CollarRear', [9.2, 5.2, 2.6], [0, 4.2, -5.0]);

  // Tilted Bulbous Mantle Assembly (Detail B: Mantle Module)
  const mantlePivot = new THREE.Group();
  mantlePivot.name = 'Pivot_BulbousMantle';
  mantlePivot.position.set(0, 7.6 * STUD, -1.6 * STUD);
  mantlePivot.rotation.set(-0.56, 0, 0); // Iconic ~32° backward lean matching Side View!
  bodyRoot.add(mantlePivot);

  const mantleGroup = new THREE.Group();
  mantleGroup.name = 'Part1_BulbousMantleDome';
  mantlePivot.add(mantleGroup);

  // Core bulbous stepped blocky dome (multi-tier faceted Roblox blocks)
  addBlock(mantleGroup, 'mantle', matMantleCoral, 'Mantle_CoreHull', [11.6, 11.4, 15.6], [0, 4.6, -5.2]);
  // Stepped top dorsal ridge tiers
  addBlock(mantleGroup, 'mantle', matMantleLight, 'Mantle_TopTier1', [8.8, 1.8, 13.4], [0, 10.9, -5.3]);
  addBlock(mantleGroup, 'mantle', matMantleCoral, 'Mantle_TopTier2', [6.0, 1.2, 10.4], [0, 12.1, -5.4]);
  // Stepped front forehead slope tier
  addBlock(mantleGroup, 'mantle', matMantleCoral, 'Mantle_FrontSlope', [9.2, 8.8, 2.2], [0, 4.4, 3.1]);
  // Stepped rear rounded-block dome cap (2 crisp stepped tiers)
  addBlock(mantleGroup, 'mantle', matMantleMidRed, 'Mantle_RearCap1', [9.2, 9.0, 2.4], [0, 4.6, -13.6]);
  addBlock(mantleGroup, 'mantle', matMantleCrimson, 'Mantle_RearCap2', [6.2, 6.2, 1.9], [0, 4.6, -15.3]);
  // Stepped ventral belly of mantle
  addBlock(mantleGroup, 'mantle', matMantleCrimson, 'Mantle_UnderBelly', [8.8, 1.6, 12.6], [0, -1.5, -5.6]);

  // Stepped side flank armor tiers (Left -X and Right +X)
  for (const side of [-1, 1] as const) {
    const tag = side === 1 ? 'R' : 'L';
    addBlock(mantleGroup, 'mantle', matMantleMidRed, `Mantle_FlankTier1_${tag}`, [1.7, 9.0, 12.8], [side * 6.3, 4.6, -5.4]);
    addBlock(mantleGroup, 'mantle', matMantleCrimson, `Mantle_FlankTier2_${tag}`, [1.1, 6.2, 9.4], [side * 7.3, 4.6, -5.6]);

    // Raised 3D solid-color organic skin patches (recreates blocky surface mottling with ZERO image texture!)
    addBlock(mantleGroup, 'mantle', matMantleLight, `Mantle_PatchLightA_${tag}`, [0.3, 2.2, 2.6], [side * 7.9, 5.8, -3.4], undefined, true);
    addBlock(mantleGroup, 'mantle', matMantleCoral, `Mantle_PatchLightB_${tag}`, [0.3, 2.0, 2.4], [side * 7.9, 3.4, -7.4], undefined, true);
  }
  // Top dorsal raised skin patches
  addBlock(mantleGroup, 'mantle', matMantleMidRed, 'Mantle_TopSpot1', [2.2, 0.28, 2.4], [-1.4, 12.75, -3.2], undefined, true);
  addBlock(mantleGroup, 'mantle', matMantleLight, 'Mantle_TopSpot2', [2.4, 0.28, 2.2], [1.2, 12.75, -7.2], undefined, true);
  addBlock(mantleGroup, 'mantle', matMantleMidRed, 'Mantle_TopSpot3', [1.8, 0.28, 2.0], [-0.8, 12.75, -8.8], undefined, true);

  // ===========================================================================
  // PART 2: BUILT 3D BLOCKY EYES & SIDE SIPHON MODULE (Detail B)
  // ===========================================================================
  const buildEyeModule = (side: -1 | 1) => {
    const tag = side === 1 ? 'Right' : 'Left';
    const pivot = new THREE.Group();
    pivot.name = `Pivot_Eye_${tag}`;
    // Mounted high on the brow bridge just in front of the mantle base, angled slightly forward
    pivot.position.set(side * 5.25 * STUD, 6.9 * STUD, 2.65 * STUD);
    pivot.rotation.set(0, -side * 0.34, 0);
    bodyRoot.add(pivot);

    const eyeGroup = new THREE.Group();
    eyeGroup.name = `Part2_EyeModule_${tag}`;
    pivot.add(eyeGroup);

    // Outer armored blocky socket housing (protruding cheek + brow ridge)
    addBlock(eyeGroup, 'eyes', matEyeBrow, `Eye_${tag}_HousingBase`, [2.6, 4.4, 4.8], [0, 0, 0]);
    // Stepped upper crimson brow hood overhanging eye
    addBlock(eyeGroup, 'eyes', matEyeHood, `Eye_${tag}_UpperBrow`, [3.2, 1.1, 5.2], [side * 0.25, 2.15, 0.05]);
    // Lower eyelid ledge
    addBlock(eyeGroup, 'eyes', matEyeHood, `Eye_${tag}_LowerLid`, [3.0, 0.85, 4.8], [side * 0.15, -2.05, 0]);
    // Rear & front vertical socket bevel rims
    addBlock(eyeGroup, 'eyes', matEyeHood, `Eye_${tag}_FrontRim`, [2.9, 3.6, 0.85], [side * 0.15, 0, 2.25]);
    addBlock(eyeGroup, 'eyes', matEyeHood, `Eye_${tag}_RearRim`, [2.9, 3.6, 0.85], [side * 0.15, 0, -2.25]);

    // Deep dark recessed inner eye socket cavity
    addBlock(eyeGroup, 'eyes', matEyeSocket, `Eye_${tag}_SocketCavity`, [0.65, 3.25, 3.7], [side * 1.18, 0, 0]);

    // Built 3D Golden-Amber Eyeball / Iris (protruding cleanly from socket)
    addBlock(eyeGroup, 'eyes', matEyeGold, `Eye_${tag}_AmberIris`, [0.6, 2.55, 2.95], [side * 1.48, 0, 0]);
    addBlock(eyeGroup, 'eyes', matEyeGoldBright, `Eye_${tag}_InnerIrisGlow`, [0.22, 1.95, 2.35], [side * 1.72, 0.05, 0], undefined, true);

    // Built 3D Signature Horizontal Rectangular Octopus Slit Pupil
    addBlock(eyeGroup, 'eyes', matEyePupil, `Eye_${tag}_SlitPupil`, [0.3, 0.78, 1.95], [side * 1.82, 0.0, 0.02], undefined, true);
    // Crisp 3D white specular highlight block at upper-front corner of iris
    addBlock(eyeGroup, 'eyes', matEyeGlint, `Eye_${tag}_Glint`, [0.26, 0.48, 0.52], [side * 1.88, 0.62, 0.68], undefined, true);

    return { pivot, eyeGroup };
  };

  const eyeRight = buildEyeModule(1);
  const eyeLeft = buildEyeModule(-1);

  // Built 3D Side Siphon / Funnel Nozzle (clearly visible below/behind the eye in Side View & Detail B!)
  const siphonPivot = new THREE.Group();
  siphonPivot.name = 'Pivot_Siphon';
  siphonPivot.position.set(5.4 * STUD, 4.9 * STUD, -2.2 * STUD);
  siphonPivot.rotation.set(0.18, 0.35, -0.22);
  bodyRoot.add(siphonPivot);

  const siphonGroup = new THREE.Group();
  siphonGroup.name = 'Part2_SiphonFunnel';
  siphonPivot.add(siphonGroup);

  addBlock(siphonGroup, 'eyes', matEyeBrow, 'Siphon_BaseCollar', [2.2, 2.7, 2.7], [0.6, 0, 0]);
  addBlock(siphonGroup, 'eyes', matEyeHood, 'Siphon_NozzleRim', [1.4, 2.2, 2.2], [1.9, 0, 0]);
  addBlock(siphonGroup, 'eyes', matEyeSocket, 'Siphon_InnerBore', [0.6, 1.25, 1.25], [2.42, 0, 0], undefined, true);

  // ===========================================================================
  // PART 3: BUILT 3D VENTRAL MOUTH / BEAK & 8-WAY ORAL CROWN (Bottom View!)
  // ===========================================================================
  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'Part3_VentralMouthAndBeak';
  mouthGroup.position.set(0, 1.55 * STUD, 0);
  bodyRoot.add(mouthGroup);

  // Central dark recessed buccal throat cavity facing downward (-Y)
  addBlock(mouthGroup, 'mouth', matMouthCavity, 'Mouth_RecessedCavity', [4.4, 2.2, 4.4], [0, 0.5, 0], [0, Math.PI / 8, 0]);
  addBlock(mouthGroup, 'mouth', matMouthCavity, 'Mouth_RecessedCavityB', [4.4, 2.2, 4.4], [0, 0.5, 0], [0, (3 * Math.PI) / 8, 0]);

  // 8-Way Radial Octagonal Cream Oral Lip Collar & Interbrachial Webbing (matches Bottom View!)
  for (let i = 0; i < 8; i++) {
    const theta = (i * Math.PI) / 4; // 0°, 45°, 90°...
    const wedge = new THREE.Group();
    wedge.name = `Mouth_OralWedge_${i + 1}`;
    wedge.rotation.y = theta;
    mouthGroup.add(wedge);

    // Inner tan muscular lip ring around beak cavity
    addBlock(wedge, 'mouth', matMouthTan, `Mouth_InnerLip_${i + 1}`, [2.25, 1.25, 1.35], [0, -0.35, 2.55]);
    // Broad pale cream radial oral plate
    addBlock(wedge, 'mouth', matMouthCream, `Mouth_CreamCollar_${i + 1}`, [3.2, 1.35, 2.45], [0, -0.15, 4.3]);
    // Outer coral webbing bridge linking into tentacle bases
    addBlock(wedge, 'mouth', matMouthCoral, `Mouth_WebBridge_${i + 1}`, [3.4, 1.8, 2.1], [0, 0.55, 5.75]);
  }

  // Built 3D Sharp Parrot-Style Stepped Blocky Beak (Articulated Upper + Lower Mandibles!)
  const beakUpper = new THREE.Group();
  beakUpper.name = 'Pivot_BeakUpper';
  beakUpper.position.set(0, -0.25 * STUD, 0.45 * STUD);
  mouthGroup.add(beakUpper);
  addBlock(beakUpper, 'mouth', matMouthBeak, 'Beak_UpperBase', [2.1, 1.1, 1.5], [0, -0.25, 0.2]);
  addBlock(beakUpper, 'mouth', matMouthBeak, 'Beak_UpperHook', [1.35, 0.95, 1.1], [0, -0.78, -0.15], [0.28, 0, 0]);

  const beakLower = new THREE.Group();
  beakLower.name = 'Pivot_BeakLower';
  beakLower.position.set(0, -0.25 * STUD, -0.55 * STUD);
  mouthGroup.add(beakLower);
  addBlock(beakLower, 'mouth', matMouthBeak, 'Beak_LowerBase', [1.85, 1.0, 1.35], [0, -0.22, -0.15]);
  addBlock(beakLower, 'mouth', matMouthBeak, 'Beak_LowerTip', [1.15, 0.8, 0.95], [0, -0.66, 0.18], [-0.26, 0, 0]);

  // ===========================================================================
  // PART 4 & PART 5: EIGHT ARTICULATED BLOCKY TENTACLES + 2-TONE SUCTION CUPS
  // ===========================================================================
  const tentacles: TentacleChain[] = [];
  const suckerGroups: Array<{ group: THREE.Group; armAngle: number }> = [];

  /**
   * 10-segment tentacle profile matching the Master Model Sheet:
   * - Sweeps out & down from the oral hub (segs 0–2)
   * - Glides horizontally along the ground plane (segs 3–5)
   * - Curls upward & sideways into iconic blocky spiral tips (segs 6–9)
   */
  const SEG_PROFILES: Array<{
    w: number;
    h: number;
    len: number;
    pitch: number; // X rotation (positive bends down, negative curls UP!)
    yawMul: number; // Y rotation multiplier by curlSign for horizontal spiral curl
    suckerPairs: 2 | 1 | 0;
  }> = [
    { w: 3.45, h: 3.05, len: 3.3, pitch: 0.42, yawMul: 0.04, suckerPairs: 2 },
    { w: 3.15, h: 2.8, len: 3.3, pitch: 0.14, yawMul: 0.07, suckerPairs: 2 },
    { w: 2.85, h: 2.55, len: 3.2, pitch: -0.28, yawMul: 0.12, suckerPairs: 2 },
    { w: 2.55, h: 2.3, len: 3.1, pitch: -0.26, yawMul: 0.2, suckerPairs: 2 },
    { w: 2.25, h: 2.0, len: 2.9, pitch: -0.18, yawMul: 0.3, suckerPairs: 1 },
    { w: 1.95, h: 1.75, len: 2.7, pitch: -0.26, yawMul: 0.42, suckerPairs: 1 },
    { w: 1.65, h: 1.5, len: 2.4, pitch: -0.44, yawMul: 0.54, suckerPairs: 1 },
    { w: 1.38, h: 1.25, len: 2.1, pitch: -0.52, yawMul: 0.62, suckerPairs: 1 },
    { w: 1.12, h: 1.0, len: 1.8, pitch: -0.58, yawMul: 0.68, suckerPairs: 0 },
    { w: 0.88, h: 0.82, len: 1.45, pitch: -0.62, yawMul: 0.72, suckerPairs: 0 },
  ];

  // 8 arms placed symmetrically at ±22.5°, ±67.5°, ±112.5°, ±157.5° (exact Front/Back/Top/Bottom symmetry!)
  const ARM_CONFIGS: Array<{ angleDeg: number; curlSign: 1 | -1; liftBias: number }> = [
    { angleDeg: 22.5, curlSign: 1, liftBias: 0.0 },    // Front-Right
    { angleDeg: -22.5, curlSign: -1, liftBias: 0.0 },  // Front-Left
    { angleDeg: 67.5, curlSign: 1, liftBias: 0.06 },   // Mid-Front Right
    { angleDeg: -67.5, curlSign: -1, liftBias: 0.06 }, // Mid-Front Left
    { angleDeg: 112.5, curlSign: -1, liftBias: 0.08 }, // Mid-Rear Right
    { angleDeg: -112.5, curlSign: 1, liftBias: 0.08 }, // Mid-Rear Left
    { angleDeg: 157.5, curlSign: -1, liftBias: 0.04 }, // Rear-Right
    { angleDeg: -157.5, curlSign: 1, liftBias: 0.04 }, // Rear-Left
  ];

  ARM_CONFIGS.forEach((cfg, armIdx) => {
    const angleRad = THREE.MathUtils.degToRad(cfg.angleDeg);
    const armRoot = new THREE.Group();
    armRoot.name = `Part4_TentacleArm_${armIdx + 1}`;
    // Anchor radially around the base of the cranial/oral hub
    const anchorR = 4.65 * STUD;
    armRoot.position.set(Math.sin(angleRad) * anchorR, 2.75 * STUD, Math.cos(angleRad) * anchorR);
    armRoot.rotation.y = angleRad;
    bodyRoot.add(armRoot);

    const joints: TentacleJoint[] = [];
    let parentObj: THREE.Object3D = armRoot;
    let prevLen = 0;

    SEG_PROFILES.forEach((seg, segIdx) => {
      const jointPivot = new THREE.Group();
      jointPivot.name = `Arm${armIdx + 1}_Joint_${segIdx + 1}`;
      if (segIdx > 0) {
        jointPivot.position.set(0, 0, prevLen * 0.94 * STUD);
      }

      const restRotX = seg.pitch - (segIdx >= 5 ? cfg.liftBias : 0);
      const restRotY = seg.yawMul * cfg.curlSign;
      const restRotZ = segIdx >= 5 ? -0.1 * cfg.curlSign : 0;

      jointPivot.rotation.set(restRotX, restRotY, restRotZ);
      parentObj.add(jointPivot);

      joints.push({
        pivot: jointPivot,
        restRotX,
        restRotY,
        restRotZ,
        segIndex: segIdx,
      });

      const halfZ = seg.len * 0.5;
      // Primary blocky coral arm segment
      const bodyMat = segIdx % 3 === 1 ? matArmCrimson : matArmCoral;
      addBlock(
        jointPivot,
        'tentacles',
        bodyMat,
        `Arm${armIdx + 1}_Seg${segIdx + 1}_Core`,
        [seg.w, seg.h, seg.len],
        [0, 0, halfZ]
      );

      // Stepped dorsal lighter coral highlight ridge on segments 0–6 (matches Detail A)
      if (segIdx <= 6) {
        addBlock(
          jointPivot,
          'tentacles',
          matArmRidge,
          `Arm${armIdx + 1}_Seg${segIdx + 1}_DorsalCap`,
          [seg.w * 0.72, seg.h * 0.22, seg.len * 0.86],
          [0, seg.h * 0.55, halfZ],
          undefined,
          true
        );
      }

      // Ventral tan cushion strip on underside
      if (segIdx <= 7) {
        addBlock(
          jointPivot,
          'tentacles',
          matArmUnder,
          `Arm${armIdx + 1}_Seg${segIdx + 1}_VentralPad`,
          [seg.w * 0.88, seg.h * 0.2, seg.len * 0.9],
          [0, -seg.h * 0.52, halfZ],
          undefined,
          true
        );
      }

      // PART 5: Built 3D 2-Tone Blocky Suction Cups (Detail A: Tentacle & Suction Cups)
      if (seg.suckerPairs > 0) {
        const segSuckerGroup = new THREE.Group();
        segSuckerGroup.name = `Part5_Arm${armIdx + 1}_Seg${segIdx + 1}_Suckers`;
        jointPivot.add(segSuckerGroup);
        suckerGroups.push({ group: segSuckerGroup, armAngle: angleRad });

        const cupY = -(seg.h * 0.64);
        if (seg.suckerPairs === 2) {
          // Twin side-by-side blocky suction cups (2 along width × 2 along length on proximal blocks, or 1 pair)
          const rows = segIdx <= 1 ? [0.28, 0.72] : [0.5];
          const cupSize = seg.w * 0.38;
          const xOff = seg.w * 0.25;
          for (const rz of rows) {
            for (const sSide of [-1, 1] as const) {
              const cz = seg.len * rz;
              addBlock(
                segSuckerGroup,
                'suckers',
                matSuckerRim,
                `Sucker_A${armIdx + 1}_S${segIdx + 1}_Rim`,
                [cupSize, 0.52, cupSize],
                [sSide * xOff, cupY, cz]
              );
              addBlock(
                segSuckerGroup,
                'suckers',
                matSuckerInner,
                `Sucker_A${armIdx + 1}_S${segIdx + 1}_Dimple`,
                [cupSize * 0.54, 0.2, cupSize * 0.54],
                [sSide * xOff, cupY - 0.22, cz],
                undefined,
                true
              );
            }
          }
        } else {
          // Single centered blocky suction cup on thinner curling distal segments
          const cupSize = seg.w * 0.64;
          addBlock(
            segSuckerGroup,
            'suckers',
            matSuckerRim,
            `Sucker_A${armIdx + 1}_S${segIdx + 1}_Rim`,
            [cupSize, 0.42, cupSize],
            [0, cupY, halfZ]
          );
          addBlock(
            segSuckerGroup,
            'suckers',
            matSuckerInner,
            `Sucker_A${armIdx + 1}_S${segIdx + 1}_Dimple`,
            [cupSize * 0.52, 0.16, cupSize * 0.52],
            [0, cupY - 0.18, halfZ],
            undefined,
            true
          );
        }
      }

      parentObj = jointPivot;
      prevLen = seg.len;
    });

    tentacles.push({
      armIndex: armIdx,
      angleRad,
      curlSign: cfg.curlSign,
      rootGroup: armRoot,
      joints,
    });
  });

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: OctopusExplodable[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: OctopusPartId,
    delta: [number, number, number],
    addGuide = true
  ) => {
    const restPos = object.position.clone();
    const explodeDelta = new THREE.Vector3(delta[0], delta[1], delta[2]);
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
    explodables.push({ object, partId, restPos, explodeDelta, guideLine });
  };

  // Part 1: Mantle lifts up & backward cleanly
  registerExplodable(mantleGroup, 'mantle', [0, 1.15, -0.55], true);
  // Part 2: Eyes pop outward along their socket axes + Siphon pops sideways
  registerExplodable(eyeRight.eyeGroup, 'eyes', [0.85, 0.25, 0.2], true);
  registerExplodable(eyeLeft.eyeGroup, 'eyes', [-0.85, 0.25, 0.2], true);
  registerExplodable(siphonGroup, 'eyes', [0.9, -0.1, -0.25], true);
  // Part 3: Ventral Mouth & Beak drops cleanly downward for instant inspection!
  registerExplodable(mouthGroup, 'mouth', [0, -1.05, 0], true);
  // Part 4: All 8 tentacles slide radially outward from the oral hub!
  for (const chain of tentacles) {
    registerExplodable(
      chain.rootGroup,
      'tentacles',
      [Math.sin(chain.angleRad) * 0.78, -0.12, Math.cos(chain.angleRad) * 0.78],
      true
    );
  }
  // Part 5: Suction cups float slightly below each tentacle segment!
  for (const sg of suckerGroups) {
    registerExplodable(sg.group, 'suckers', [0, -0.34, 0], false);
  }

  // Ground the Giant Octopus cleanly above the blueprint drafting mat (y = 0)
  // Lowest tentacle suction cup touches near y ≈ 0.14 so it rests firmly with zero clipping
  exportRoot.position.set(0, 0.62, 0.15);

  return {
    root,
    exportRoot,
    pivots: {
      bodyRoot,
      mantlePivot,
      beakUpper,
      beakLower,
      siphonPivot,
      eyeLeftPivot: eyeLeft.pivot,
      eyeRightPivot: eyeRight.pivot,
      tentacles,
    },
    explodables,
    guideLinesGroup,
    edgeMeshes,
    partMaterials,
    stats: {
      blockCount,
      triangleCount,
      materialCount: disposableMaterials.length - 2, // Exclude edge & guide line materials
    },
    dispose: () => {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
    },
  };
}
