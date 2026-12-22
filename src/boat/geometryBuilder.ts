import * as THREE from 'three';
import { BOAT_PALETTE, type BoatMeshStats, type BoatPartId } from './types';

export interface BoatExplodable {
  object: THREE.Object3D;
  partId: BoatPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface WoodenBoatRig {
  root: THREE.Group;
  /** Pure watercraft geometry root (excludes water plane & edge overlays for clean GLB/OBJ export) */
  exportRoot: THREE.Group;
  /** Standalone articulated outboard motor assembly for modular export */
  motorExportRoot: THREE.Group;
  pivots: {
    steeringWheel: THREE.Group;
    throttleLever: THREE.Group;
    motorSteer: THREE.Group;
    propeller: THREE.Group;
    oarPort: THREE.Group;
    oarStarboard: THREE.Group;
    lanternMat: THREE.MeshStandardMaterial;
  };
  explodables: BoatExplodable[];
  guideLinesGroup: THREE.Group;
  edgeMeshes: THREE.LineSegments[];
  partMaterials: Record<BoatPartId, THREE.MeshStandardMaterial[]>;
  stats: BoatMeshStats;
  dispose: () => void;
}

interface HullStation {
  x: number;
  topW: number;
  botW: number;
  keelY: number;
  sheerY: number;
}

const HULL_STATIONS: HullStation[] = [
  { x: -3.30, topW: 0.05, botW: 0.04, keelY: 0.56, sheerY: 1.50 },
  { x: -2.80, topW: 0.54, botW: 0.24, keelY: 0.20, sheerY: 1.40 },
  { x: -2.25, topW: 0.88, botW: 0.54, keelY: 0.08, sheerY: 1.31 },
  { x: -1.58, topW: 1.12, botW: 0.78, keelY: 0.04, sheerY: 1.23 },
  { x: -0.84, topW: 1.24, botW: 0.90, keelY: 0.03, sheerY: 1.18 },
  { x: -0.10, topW: 1.28, botW: 0.94, keelY: 0.03, sheerY: 1.15 },
  { x: +0.64, topW: 1.26, botW: 0.92, keelY: 0.03, sheerY: 1.15 },
  { x: +1.38, topW: 1.20, botW: 0.86, keelY: 0.04, sheerY: 1.17 },
  { x: +2.12, topW: 1.12, botW: 0.80, keelY: 0.05, sheerY: 1.20 },
  { x: +2.85, topW: 1.02, botW: 0.74, keelY: 0.07, sheerY: 1.24 },
];

function sampleHullHalfWidth(station: HullStation, v: number): number {
  return THREE.MathUtils.lerp(station.botW, station.topW, Math.pow(v, 0.74));
}

function sampleHullY(station: HullStation, v: number): number {
  return THREE.MathUtils.lerp(station.keelY, station.sheerY, v);
}

/** Stylized horizontal wood plank texture for hull & deck */
function createWoodPlankTexture(
  baseHex: string,
  grainHex: string,
  seamHex: string,
  plankRows: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const rowH = h / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const y0 = Math.floor(r * rowH);
    const rh = Math.ceil(rowH);

    // Subtle tonal variation per plank board
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,244,225,0.06)' : 'rgba(42,22,8,0.08)';
    ctx.fillRect(0, y0, w, rh);

    // Crisp wood grain streaks
    ctx.fillStyle = grainHex;
    for (let g = 0; g < 6; g++) {
      const gx = ((r * 53 + g * 41) % (w - 40));
      const gy = y0 + 4 + ((g * 9) % Math.max(8, rh - 8));
      const gw = 38 + ((r + g) % 4) * 18;
      ctx.fillRect(gx, gy, gw, 2);
    }

    // Plank horizontal lap seam
    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y0, w, 2.5);

    // Vertical butt joint stagger
    const buttX = ((r * 89 + 44) % (w - 24)) + 12;
    ctx.fillRect(buttX, y0, 2, rh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Stenciled wooden SUPPLIES crate panel texture matching Cockpit Inset */
function createSuppliesCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = BOAT_PALETTE.cratePine;
  ctx.fillRect(0, 0, size, size);

  // Horizontal crate slats
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.08)' : 'rgba(55,32,12,0.08)';
    ctx.fillRect(0, y, size, 64);
    ctx.fillStyle = 'rgba(72,44,18,0.45)';
    ctx.fillRect(0, y, size, 3);
  }

  // Crisp stenciled "SUPPLIES" label
  ctx.fillStyle = '#3B2614';
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUPPLIES', size / 2, size / 2 + 2);

  // Subtle corner frame darkening
  ctx.strokeStyle = 'rgba(65, 40, 16, 0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Analog marine dial gauge texture for the helm console */
function createMarineGaugeTexture(maxAnisotropy: number, needleAngleRad: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#2B3137';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#F3F1E8';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  // Dial ticks
  ctx.strokeStyle = '#36414C';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 1.2 + (i / 8) * Math.PI * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
    ctx.lineTo(cx + Math.cos(a) * 45, cy + Math.sin(a) * 45);
    ctx.stroke();
  }

  // Red indicator needle
  ctx.strokeStyle = '#D44734';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngleRad) * 34, cy + Math.sin(needleAngleRad) * 34);
  ctx.stroke();

  ctx.fillStyle = '#2A3138';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  tex.needsUpdate = true;
  return tex;
}

/** Builds a clean solid 3D slab / plank segment between two 4-point cross-sections */
function createLoftedSectionGeometry(
  ringA: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  ringB: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  capEnds = false,
  reverseWinding = false
): THREE.BufferGeometry {
  // ring order: [outerBot, outerTop, innerTop, innerBot]
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    u0 = 0,
    u1 = 1,
    v0 = 0,
    v1 = 1
  ) => {
    if (!reverseWinding) {
      positions.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
      );
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    } else {
      positions.push(
        a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z,
        a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z
      );
      uvs.push(u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1);
    }
  };

  // Connect the 4 faces around the perimeter
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushQuad(ringA[i], ringB[i], ringB[next], ringA[next], 0, 1, 0, 0.25);
  }

  if (capEnds) {
    pushQuad(ringA[0], ringA[3], ringA[2], ringA[1]);
    pushQuad(ringB[0], ringB[1], ringB[2], ringB[3]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Builds a solid multi-station lofted curved plank or rail along the hull stations */
function createHullStripGeometry(
  rings: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]>,
  reverseWinding: boolean,
  uRepeat = 2.4
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    u0: number,
    u1: number,
    v0: number,
    v1: number
  ) => {
    if (!reverseWinding) {
      positions.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
      );
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    } else {
      positions.push(
        a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z,
        a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z
      );
      uvs.push(u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1);
    }
  };

  const count = rings.length - 1;
  for (let s = 0; s < count; s++) {
    const rA = rings[s];
    const rB = rings[s + 1];
    const u0 = (s / count) * uRepeat;
    const u1 = ((s + 1) / count) * uRepeat;

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      pushQuad(rA[i], rB[i], rB[next], rA[next], u0, u1, 0, 0.25);
    }
  }

  // Cap bow & stern ends cleanly
  const first = rings[0];
  const last = rings[rings.length - 1];
  pushQuad(first[0], first[3], first[2], first[1], 0, 0.2, 0, 0.2);
  pushQuad(last[0], last[1], last[2], last[3], 0, 0.2, 0, 0.2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the detailed Roblox Vehicle Specification Sheet Wooden Small Boat (~150 low-poly parts)
 * with curved clinker-planked hull, internal ribs, foredeck, passenger benches, dual-gauge helm
 * console, 6-spoke wheel, throttle lever, Roblox VehicleSeat, pivoting outboard motor with
 * tiller and spinning 3-blade prop, glowing bow lantern, iron anchor, twin oars in oarlocks,
 * draped side hemp rope, red-and-white lifebuoy, SUPPLIES crate, and gunwale fishing rod.
 */
export function buildWoodenSmallBoatRig(maxAnisotropy = 4): WoodenBoatRig {
  const root = new THREE.Group();
  root.name = 'WoodenSmallBoat_Watercraft';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'WoodenSmallBoat_FullAssembly';
  root.add(exportRoot);

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'BoatBlueprintGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];

  const hullWoodTex = createWoodPlankTexture(
    BOAT_PALETTE.hullOak,
    'rgba(82, 50, 22, 0.24)',
    'rgba(58, 34, 14, 0.42)',
    5,
    maxAnisotropy
  );
  const deckWoodTex = createWoodPlankTexture(
    BOAT_PALETTE.deckPlank,
    'rgba(96, 62, 30, 0.2)',
    'rgba(68, 42, 18, 0.38)',
    6,
    maxAnisotropy
  );
  const crateTex = createSuppliesCrateTexture(maxAnisotropy);
  const gaugeLeftTex = createMarineGaugeTexture(maxAnisotropy, -0.75);
  const gaugeRightTex = createMarineGaugeTexture(maxAnisotropy, 0.45);
  disposableTextures.push(hullWoodTex, deckWoodTex, crateTex, gaugeLeftTex, gaugeRightTex);

  const partMaterials: Record<BoatPartId, THREE.MeshStandardMaterial[]> = {
    hull: [],
    interior: [],
    motor: [],
    rigging: [],
    cargo: [],
  };

  const makeMat = (
    partId: BoatPartId,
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

  // Part 1: Reinforced Wood Hull materials
  const matHullPlank = makeMat('hull', 'Hull_ClinkerOak', {
    map: hullWoodTex,
    color: new THREE.Color('#D4B08A'),
    roughness: 0.78,
    metalness: 0.03,
  });
  const matHullDark = makeMat('hull', 'Hull_DarkOakTrim', {
    color: new THREE.Color(BOAT_PALETTE.hullOakDark),
    roughness: 0.8,
    metalness: 0.03,
  });
  const matDeckFloor = makeMat('hull', 'Hull_DeckPlanks', {
    map: deckWoodTex,
    color: new THREE.Color('#DEC19E'),
    roughness: 0.8,
    metalness: 0.02,
  });
  const matGunwale = makeMat('hull', 'Hull_GunwaleRail', {
    color: new THREE.Color(BOAT_PALETTE.gunwaleTrim),
    roughness: 0.74,
    metalness: 0.04,
  });
  const matHullBolt = makeMat('hull', 'Hull_IronRivets', {
    color: new THREE.Color('#3D444B'),
    roughness: 0.46,
    metalness: 0.72,
  });

  // Part 2: Interior Seating, Helm Console & VehicleSeat materials
  const matBenchWood = makeMat('interior', 'Interior_BenchWood', {
    map: deckWoodTex,
    color: new THREE.Color('#E0C4A1'),
    roughness: 0.76,
    metalness: 0.02,
  });
  const matConsoleWood = makeMat('interior', 'Interior_HelmWood', {
    color: new THREE.Color(BOAT_PALETTE.hullOak),
    roughness: 0.74,
    metalness: 0.03,
  });
  const matWheelWood = makeMat('interior', 'Interior_SteeringWheelWood', {
    color: new THREE.Color('#7E512E'),
    roughness: 0.62,
    metalness: 0.06,
  });
  const matDashDark = makeMat('interior', 'Interior_DashPanel', {
    color: new THREE.Color('#2B3137'),
    roughness: 0.64,
    metalness: 0.22,
  });
  const matSeatVinyl = makeMat('interior', 'Interior_VehicleSeatVinyl', {
    color: new THREE.Color(BOAT_PALETTE.seatCharcoal),
    roughness: 0.72,
    metalness: 0.08,
  });
  const matSeatCushion = makeMat('interior', 'Interior_VehicleSeatCushion', {
    color: new THREE.Color('#535C65'),
    roughness: 0.74,
    metalness: 0.06,
  });
  const matInteriorSteel = makeMat('interior', 'Interior_ChromeBezel', {
    color: new THREE.Color('#AEB7C0'),
    roughness: 0.28,
    metalness: 0.85,
  });
  const matInteriorBrass = makeMat('interior', 'Interior_BrassHub', {
    color: new THREE.Color(BOAT_PALETTE.brassLantern),
    roughness: 0.3,
    metalness: 0.84,
  });
  const matGaugeLeft = makeMat('interior', 'Interior_GaugeLeft', {
    map: gaugeLeftTex,
    roughness: 0.35,
    metalness: 0.1,
  });
  const matGaugeRight = makeMat('interior', 'Interior_GaugeRight', {
    map: gaugeRightTex,
    roughness: 0.35,
    metalness: 0.1,
  });
  const matSwitchGreen = makeMat('interior', 'Interior_SwitchGreen', {
    color: new THREE.Color('#44A863'),
    roughness: 0.35,
    metalness: 0.1,
  });
  const matSwitchRed = makeMat('interior', 'Interior_SwitchRed', {
    color: new THREE.Color('#D64B3A'),
    roughness: 0.35,
    metalness: 0.1,
  });

  // Part 3: Outboard Motor & Propeller materials
  const matMotorLight = makeMat('motor', 'Motor_CowlLightGray', {
    color: new THREE.Color(BOAT_PALETTE.motorLight),
    roughness: 0.34,
    metalness: 0.62,
  });
  const matMotorMid = makeMat('motor', 'Motor_LowerMidGray', {
    color: new THREE.Color(BOAT_PALETTE.motorMid),
    roughness: 0.38,
    metalness: 0.7,
  });
  const matMotorDark = makeMat('motor', 'Motor_TrimCharcoal', {
    color: new THREE.Color(BOAT_PALETTE.motorDark),
    roughness: 0.52,
    metalness: 0.45,
  });
  const matPropSteel = makeMat('motor', 'Motor_PropellerSteel', {
    color: new THREE.Color('#97A2AC'),
    roughness: 0.26,
    metalness: 0.86,
  });

  // Part 4: Rigging (Oars, Bow Lantern, Anchor, Side Rope, Lifebuoy) materials
  const matOarWood = makeMat('rigging', 'Rigging_OarOak', {
    color: new THREE.Color('#B78B5B'),
    roughness: 0.7,
    metalness: 0.04,
  });
  const matOarSleeve = makeMat('rigging', 'Rigging_OarCollar', {
    color: new THREE.Color('#5C432C'),
    roughness: 0.85,
    metalness: 0.02,
  });
  const matRiggingMetal = makeMat('rigging', 'Rigging_ForgedIron', {
    color: new THREE.Color('#66707A'),
    roughness: 0.42,
    metalness: 0.78,
  });
  const matLanternBrass = makeMat('rigging', 'Rigging_LanternBrass', {
    color: new THREE.Color(BOAT_PALETTE.brassLantern),
    roughness: 0.3,
    metalness: 0.84,
  });
  const matLanternGlass = makeMat('rigging', 'Rigging_LanternWarmGlass', {
    color: new THREE.Color(BOAT_PALETTE.lanternGlow),
    emissive: new THREE.Color('#FFBE45'),
    emissiveIntensity: 0.75,
    roughness: 0.22,
    metalness: 0.05,
  });
  const matRope = makeMat('rigging', 'Rigging_HempRope', {
    color: new THREE.Color(BOAT_PALETTE.ropeTan),
    roughness: 0.9,
    metalness: 0.02,
  });
  const matBuoyRed = makeMat('rigging', 'Rigging_LifebuoyRed', {
    color: new THREE.Color(BOAT_PALETTE.buoyRed),
    roughness: 0.65,
    metalness: 0.04,
  });
  const matBuoyWhite = makeMat('rigging', 'Rigging_LifebuoyWhite', {
    color: new THREE.Color(BOAT_PALETTE.buoyWhite),
    roughness: 0.68,
    metalness: 0.04,
  });

  // Part 5: Cargo (SUPPLIES Crate & Fishing Rod Holder) materials
  const matCratePanel = makeMat('cargo', 'Cargo_SuppliesCratePanel', {
    map: crateTex,
    color: new THREE.Color('#E3C8A4'),
    roughness: 0.82,
    metalness: 0.02,
  });
  const matCrateFrame = makeMat('cargo', 'Cargo_CrateFrameWood', {
    color: new THREE.Color('#9E7348'),
    roughness: 0.78,
    metalness: 0.03,
  });
  const matCargoSteel = makeMat('cargo', 'Cargo_RodHolderSteel', {
    color: new THREE.Color('#A6B0BA'),
    roughness: 0.28,
    metalness: 0.85,
  });
  const matCargoRodWood = makeMat('cargo', 'Cargo_FishingRodWood', {
    color: new THREE.Color('#8D5D36'),
    roughness: 0.68,
    metalness: 0.04,
  });
  const matCargoLine = makeMat('cargo', 'Cargo_FishingLine', {
    color: new THREE.Color('#E2D7BE'),
    roughness: 0.8,
    metalness: 0.02,
  });

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x261d15,
    transparent: true,
    opacity: 0.4,
  });
  disposableMaterials.push(edgeMaterial);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.14,
    gapSize: 0.09,
    transparent: true,
    opacity: 0.58,
  });
  disposableMaterials.push(guideLineMat);

  let partCount = 0;
  let triangleCount = 0;

  const addMesh = (
    parent: THREE.Object3D,
    partId: BoatPartId,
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
    return mesh;
  };

  // ===========================================================================
  // PART 1: REINFORCED WOOD HULL (Clinker Strakes, Keel, Deck, Transom, Ribs, Gunwales)
  // Coordinate System: -X = Bow, +X = Stern, +Y = Up, +Z = Port (Side View), -Z = Starboard
  // ===========================================================================
  const hullGroup = new THREE.Group();
  hullGroup.name = 'Part1_ReinforcedWoodHull';
  exportRoot.add(hullGroup);

  const wallThickness = 0.095;
  const numStrakes = 4;

  // 1A. Port (+Z) & Starboard (-Z) Multi-Tier Clinker Hull Strakes (4 overlapping horizontal bands per side!)
  for (const side of [1, -1] as const) {
    const tag = side === 1 ? 'Port' : 'Starboard';
    for (let tier = 0; tier < numStrakes; tier++) {
      const v0 = tier / numStrakes;
      const v1 = (tier + 1) / numStrakes;
      const lapOut = tier * 0.012; // Authentic clinker lapstrake step-out!

      const rings: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [];
      for (let s = 0; s < HULL_STATIONS.length; s++) {
        const st = HULL_STATIONS[s];
        const w0 = sampleHullHalfWidth(st, v0) + lapOut;
        const w1 = sampleHullHalfWidth(st, v1) + lapOut + 0.014;
        const y0 = sampleHullY(st, v0);
        const y1 = sampleHullY(st, v1);

        const inW0 = Math.max(0.015, w0 - wallThickness);
        const inW1 = Math.max(0.015, w1 - wallThickness);

        rings.push([
          new THREE.Vector3(st.x, y0, side * w0),
          new THREE.Vector3(st.x, y1, side * w1),
          new THREE.Vector3(st.x, y1, side * inW1),
          new THREE.Vector3(st.x, y0, side * inW0),
        ]);
      }

      const strakeGeo = createHullStripGeometry(rings, side === -1, 3.0);
      addMesh(
        hullGroup,
        'hull',
        strakeGeo,
        tier === 0 ? matHullDark : matHullPlank,
        `Hull_Strake_${tag}_${tier + 1}`,
        undefined,
        undefined,
        24
      );
    }

    // 1B. Thick Overhanging Wooden Gunwale Rub Rail capping top sheerline
    const gunwaleRings: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [];
    for (let s = 0; s < HULL_STATIONS.length; s++) {
      const st = HULL_STATIONS[s];
      const topOut = st.topW + 0.085;
      const topIn = Math.max(0.01, st.topW - wallThickness - 0.03);
      const yBot = st.sheerY - 0.03;
      const yTop = st.sheerY + 0.075;
      gunwaleRings.push([
        new THREE.Vector3(st.x, yBot, side * topOut),
        new THREE.Vector3(st.x, yTop, side * topOut),
        new THREE.Vector3(st.x, yTop, side * topIn),
        new THREE.Vector3(st.x, yBot, side * topIn),
      ]);
    }
    const gunwaleGeo = createHullStripGeometry(gunwaleRings, side === -1, 3.2);
    addMesh(hullGroup, 'hull', gunwaleGeo, matGunwale, `Hull_GunwaleRail_${tag}`);
  }

  // 1C. Hull Bottom Outer Shell & Planked Interior Cockpit Floor Deck
  {
    const botPositions: number[] = [];
    const botUvs: number[] = [];
    const floorPositions: number[] = [];
    const floorUvs: number[] = [];

    const pushBiQuad = (
      arr: number[],
      uvArr: number[],
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      u0: number,
      u1: number
    ) => {
      arr.push(
        a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
        a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z
      );
      uvArr.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    };

    for (let s = 0; s < HULL_STATIONS.length - 1; s++) {
      const sA = HULL_STATIONS[s];
      const sB = HULL_STATIONS[s + 1];
      const u0 = s * 0.45;
      const u1 = (s + 1) * 0.45;

      // Exterior bottom skin (faces downward -Y)
      pushBiQuad(
        botPositions,
        botUvs,
        new THREE.Vector3(sA.x, sA.keelY, -sA.botW),
        new THREE.Vector3(sB.x, sB.keelY, -sB.botW),
        new THREE.Vector3(sB.x, sB.keelY, sB.botW),
        new THREE.Vector3(sA.x, sA.keelY, sA.botW),
        u0,
        u1
      );

      // Interior flat planked cockpit deck (y = 0.22 for main cockpit, rises slightly at bow)
      const fYA = Math.max(0.22, sA.keelY + 0.14);
      const fYB = Math.max(0.22, sB.keelY + 0.14);
      const wA = Math.max(0.03, sampleHullHalfWidth(sA, 0.14) - 0.04);
      const wB = Math.max(0.03, sampleHullHalfWidth(sB, 0.14) - 0.04);

      pushBiQuad(
        floorPositions,
        floorUvs,
        new THREE.Vector3(sA.x, fYA, wA),
        new THREE.Vector3(sB.x, fYB, wB),
        new THREE.Vector3(sB.x, fYB, -wB),
        new THREE.Vector3(sA.x, fYA, -wA),
        u0,
        u1
      );
    }

    const botGeo = new THREE.BufferGeometry();
    botGeo.setAttribute('position', new THREE.Float32BufferAttribute(botPositions, 3));
    botGeo.setAttribute('uv', new THREE.Float32BufferAttribute(botUvs, 2));
    botGeo.computeVertexNormals();
    addMesh(hullGroup, 'hull', botGeo, matHullDark, 'Hull_OuterBottomSkin');

    const floorGeo = new THREE.BufferGeometry();
    floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(floorPositions, 3));
    floorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(floorUvs, 2));
    floorGeo.computeVertexNormals();
    addMesh(hullGroup, 'hull', floorGeo, matDeckFloor, 'Hull_PlankedCockpitFloor');
  }

  // 1D. Structural Exterior Keel Beam & Pointed Bow Stem Finial Post
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(5.1, 0.12, 0.14),
    matHullDark,
    'Hull_ExternalKeelBeam',
    [0.2, 0.01, 0]
  );
  // Angled bow stem timber post rising slightly above bow gunwale (visible in Side & 3/4 views!)
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(0.18, 1.18, 0.16),
    matGunwale,
    'Hull_BowStemPost',
    [-3.27, 1.08, 0],
    [0, 0, 0.24]
  );
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(0.22, 0.16, 0.2),
    matHullDark,
    'Hull_BowStemFinial',
    [-3.38, 1.62, 0],
    [0, 0, 0.2]
  );

  // 1E. Raised Triangular Bow Foredeck Platform (Stations 0..2 at y = 1.22 for Lantern & Anchor!)
  {
    const s0 = HULL_STATIONS[0];
    const s1 = HULL_STATIONS[1];
    const s2 = HULL_STATIONS[2];
    const shape = new THREE.Shape();
    shape.moveTo(s0.x + 0.04, 0);
    shape.lineTo(s1.x, s1.topW - 0.08);
    shape.lineTo(s2.x + 0.15, s2.topW - 0.12);
    shape.lineTo(s2.x + 0.15, -(s2.topW - 0.12));
    shape.lineTo(s1.x, -(s1.topW - 0.08));
    shape.closePath();

    const foredeckGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: false,
    });
    foredeckGeo.rotateX(Math.PI / 2);
    foredeckGeo.computeVertexNormals();
    addMesh(hullGroup, 'hull', foredeckGeo, matDeckFloor, 'Hull_BowForedeck', [0, 1.24, 0]);

    // Foredeck front bulkhead apron wall
    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.08, 0.96, (s2.topW - 0.12) * 1.9),
      matHullDark,
      'Hull_BowBulkhead',
      [s2.x + 0.13, 0.72, 0]
    );
  }

  // 1F. Flat Stern Transom Wall, Top Cap & Motor Clamp Reinforcement Pad
  {
    const st = HULL_STATIONS[HULL_STATIONS.length - 1];
    const transomShape = new THREE.Shape();
    transomShape.moveTo(-st.botW - 0.02, st.keelY);
    transomShape.lineTo(st.botW + 0.02, st.keelY);
    transomShape.lineTo(st.topW + 0.05, st.sheerY);
    transomShape.lineTo(-(st.topW + 0.05), st.sheerY);
    transomShape.closePath();

    const transomGeo = new THREE.ExtrudeGeometry(transomShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    transomGeo.rotateY(Math.PI / 2);
    transomGeo.computeVertexNormals();
    addMesh(hullGroup, 'hull', transomGeo, matHullPlank, 'Hull_SternTransom', [st.x - 0.07, 0, 0]);

    // Stern transom top cap timber
    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.24, 0.11, st.topW * 2 + 0.2),
      matGunwale,
      'Hull_SternTransomCap',
      [st.x, st.sheerY + 0.02, 0]
    );
    // Exterior transom motor mounting pad
    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.06, 0.42, 0.64),
      matHullDark,
      'Hull_TransomMotorPad',
      [st.x + 0.1, st.sheerY - 0.24, 0]
    );
  }

  // 1G. 12 Internal Wooden Hull Ribs / Frames (6 Port + 6 Starboard matching 3/4, Top & Cockpit views!)
  for (let s = 2; s <= 7; s++) {
    const st = HULL_STATIONS[s];
    for (const side of [1, -1] as const) {
      const tag = side === 1 ? 'P' : 'S';
      const wBot = st.botW - wallThickness - 0.02;
      const wTop = st.topW - wallThickness - 0.02;
      const yBot = 0.22;
      const yTop = st.sheerY - 0.02;

      const ribRings: [
        [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
        [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
      ] = [
        [
          new THREE.Vector3(st.x - 0.045, yBot, side * wBot),
          new THREE.Vector3(st.x - 0.045, yTop, side * wTop),
          new THREE.Vector3(st.x - 0.045, yTop, side * (wTop - 0.085)),
          new THREE.Vector3(st.x - 0.045, yBot, side * (wBot - 0.085)),
        ],
        [
          new THREE.Vector3(st.x + 0.045, yBot, side * wBot),
          new THREE.Vector3(st.x + 0.045, yTop, side * wTop),
          new THREE.Vector3(st.x + 0.045, yTop, side * (wTop - 0.085)),
          new THREE.Vector3(st.x + 0.045, yBot, side * (wBot - 0.085)),
        ],
      ];
      const ribGeo = createLoftedSectionGeometry(ribRings[0], ribRings[1], true, side === -1);
      addMesh(hullGroup, 'hull', ribGeo, matHullDark, `Hull_InternalRib_${tag}_${s}`, undefined, undefined, 30);

      // Exterior forged iron hull rivet bolts along the plank seams (visible in Side & 3/4 views!)
      for (const vBolt of [0.35, 0.72]) {
        const bw = sampleHullHalfWidth(st, vBolt) + 0.032;
        const by = sampleHullY(st, vBolt);
        addMesh(
          hullGroup,
          'hull',
          new THREE.BoxGeometry(0.038, 0.038, 0.03),
          matHullBolt,
          `Hull_PlankBolt_${tag}_${s}_${vBolt > 0.5 ? 'U' : 'L'}`,
          [st.x, by, side * bw],
          undefined,
          45,
          true
        );
      }
    }
  }

  // ===========================================================================
  // PART 2: INTERIOR PASSENGER BENCHES, HELM CONSOLE, WHEEL, THROTTLE & VEHICLESEAT
  // ===========================================================================
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'Part2_InteriorHelmAndSeating';
  exportRoot.add(interiorGroup);

  // 2A. Forward Passenger Bench Seat (x = -1.24, y = 0.74)
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.52, 0.085, 2.08),
    matBenchWood,
    'Bench_ForwardSeatTop',
    [-1.24, 0.76, 0]
  );
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.07, 0.5, 1.92),
    matConsoleWood,
    'Bench_ForwardApron',
    [-1.02, 0.48, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      interiorGroup,
      'interior',
      new THREE.BoxGeometry(0.46, 0.52, 0.09),
      matConsoleWood,
      `Bench_ForwardSupport_${side === 1 ? 'P' : 'S'}`,
      [-1.24, 0.48, side * 0.88]
    );
  }

  // 2B. Mid Passenger Bench / Console Step (x = +0.26, y = 0.72)
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.52, 0.085, 2.22),
    matBenchWood,
    'Bench_MidSeatTop',
    [0.24, 0.74, 0]
  );
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.07, 0.48, 2.02),
    matConsoleWood,
    'Bench_MidFrontApron',
    [0.02, 0.47, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      interiorGroup,
      'interior',
      new THREE.BoxGeometry(0.46, 0.5, 0.09),
      matConsoleWood,
      `Bench_MidSupport_${side === 1 ? 'P' : 'S'}`,
      [0.24, 0.47, side * 0.96]
    );
  }

  // 2C. Rear Stern Deck Bench (x = +2.44, y = 0.76)
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.62, 0.09, 1.92),
    matBenchWood,
    'Bench_SternDeckTop',
    [2.44, 0.76, 0]
  );
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.07, 0.52, 1.78),
    matConsoleWood,
    'Bench_SternFrontPanel',
    [2.16, 0.48, 0]
  );

  // 2D. Helm Steering Console & Dual-Gauge Instrument Panel (matching Cockpit Inset!)
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'Helm_SteeringConsole';
  consoleGroup.position.set(0.62, 0.22, 0);
  interiorGroup.add(consoleGroup);

  // Main wooden pedestal cabinet
  addMesh(
    consoleGroup,
    'interior',
    new THREE.BoxGeometry(0.56, 0.76, 0.76),
    matConsoleWood,
    'Helm_PedestalBase',
    [0, 0.38, 0]
  );
  // Sloped upper instrument binnacle hood
  addMesh(
    consoleGroup,
    'interior',
    new THREE.BoxGeometry(0.52, 0.34, 0.78),
    matBenchWood,
    'Helm_BinnacleHood',
    [-0.02, 0.84, 0],
    [0, 0, -0.22]
  );
  // Recessed dark charcoal dash faceplate facing aft (+X) toward pilot
  addMesh(
    consoleGroup,
    'interior',
    new THREE.BoxGeometry(0.04, 0.3, 0.66),
    matDashDark,
    'Helm_InstrumentFaceplate',
    [0.25, 0.86, 0],
    [0, 0, -0.22]
  );

  // Twin Round Analog Marine Gauges (Silver Bezels + White Dials + Red Needles)
  const gaugePositions: Array<{ z: number; mat: THREE.MeshStandardMaterial; tag: string }> = [
    { z: 0.16, mat: matGaugeLeft, tag: 'Speedometer' },
    { z: -0.06, mat: matGaugeRight, tag: 'Tachometer' },
  ];
  for (const g of gaugePositions) {
    addMesh(
      consoleGroup,
      'interior',
      new THREE.CylinderGeometry(0.088, 0.088, 0.032, 12),
      matInteriorSteel,
      `Helm_GaugeBezel_${g.tag}`,
      [0.275, 0.87, g.z],
      [0, 0, Math.PI / 2 - 0.22]
    );
    addMesh(
      consoleGroup,
      'interior',
      new THREE.CylinderGeometry(0.072, 0.072, 0.036, 12),
      g.mat,
      `Helm_GaugeDial_${g.tag}`,
      [0.28, 0.87, g.z],
      [0, 0, Math.PI / 2 - 0.22],
      40,
      true
    );
  }

  // Green & Red Toggle Indicator Buttons on dash right
  addMesh(
    consoleGroup,
    'interior',
    new THREE.CylinderGeometry(0.026, 0.026, 0.035, 8),
    matSwitchGreen,
    'Helm_IndicatorGreen',
    [0.272, 0.92, -0.23],
    [0, 0, Math.PI / 2 - 0.22],
    40,
    true
  );
  addMesh(
    consoleGroup,
    'interior',
    new THREE.CylinderGeometry(0.026, 0.026, 0.035, 8),
    matSwitchRed,
    'Helm_IndicatorRed',
    [0.272, 0.83, -0.23],
    [0, 0, Math.PI / 2 - 0.22],
    40,
    true
  );

  // Articulated 6-Spoke Classic Wooden Ship's Steering Wheel (facing +X toward VehicleSeat!)
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'Pivot_SteeringWheel';
  steeringWheel.position.set(0.38, 0.68, 0.02);
  steeringWheel.rotation.z = -0.18;
  consoleGroup.add(steeringWheel);

  addMesh(
    steeringWheel,
    'interior',
    new THREE.CylinderGeometry(0.042, 0.048, 0.16, 8),
    matInteriorSteel,
    'Wheel_SteeringColumn',
    [-0.07, 0, 0],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    steeringWheel,
    'interior',
    new THREE.CylinderGeometry(0.056, 0.062, 0.075, 8),
    matInteriorBrass,
    'Wheel_BrassHub',
    [0.02, 0, 0],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    steeringWheel,
    'interior',
    new THREE.TorusGeometry(0.24, 0.026, 6, 12),
    matWheelWood,
    'Wheel_WoodenRim',
    [0.02, 0, 0],
    [0, Math.PI / 2, 0]
  );
  // 6 Spokes with protruding wooden handles
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const spokeG = new THREE.Group();
    spokeG.rotation.x = angle;
    steeringWheel.add(spokeG);

    addMesh(
      spokeG,
      'interior',
      new THREE.CylinderGeometry(0.014, 0.017, 0.31, 6),
      matWheelWood,
      `Wheel_Spoke_${i + 1}`,
      [0.02, 0.16, 0]
    );
    addMesh(
      spokeG,
      'interior',
      new THREE.CylinderGeometry(0.018, 0.014, 0.07, 6),
      matInteriorBrass,
      `Wheel_SpokeGrip_${i + 1}`,
      [0.02, 0.32, 0],
      undefined,
      36,
      true
    );
  }

  // 2E. Side-Mounted Throttle Control Quadrant & Lever (on Starboard -Z gunwale matching Cockpit Inset!)
  const throttleBase = new THREE.Group();
  throttleBase.name = 'Helm_ThrottleQuadrant';
  throttleBase.position.set(0.76, 0.92, -0.92);
  interiorGroup.add(throttleBase);

  addMesh(
    throttleBase,
    'interior',
    new THREE.BoxGeometry(0.26, 0.24, 0.12),
    matInteriorSteel,
    'Throttle_HousingBox',
    [0, 0, 0]
  );
  addMesh(
    throttleBase,
    'interior',
    new THREE.BoxGeometry(0.22, 0.04, 0.04),
    matDashDark,
    'Throttle_GuideSlot',
    [0, 0.11, 0]
  );

  const throttleLever = new THREE.Group();
  throttleLever.name = 'Pivot_ThrottleLever';
  throttleLever.position.set(0, 0.06, 0);
  throttleLever.rotation.z = 0.22; // Slightly forward throttle position
  throttleBase.add(throttleLever);

  addMesh(
    throttleLever,
    'interior',
    new THREE.CylinderGeometry(0.018, 0.022, 0.32, 6),
    matInteriorSteel,
    'Throttle_ArmShaft',
    [0, 0.16, 0]
  );
  addMesh(
    throttleLever,
    'interior',
    new THREE.CylinderGeometry(0.042, 0.042, 0.13, 8),
    matSeatVinyl,
    'Throttle_GripKnob',
    [0, 0.32, 0.05],
    [Math.PI / 2, 0, 0]
  );

  // 2F. Contoured Roblox VehicleSeat (behind steering wheel on centerline, matching all views!)
  const seatGroup = new THREE.Group();
  seatGroup.name = 'Interior_RobloxVehicleSeat';
  seatGroup.position.set(1.48, 0.22, 0.06);
  interiorGroup.add(seatGroup);

  // Steel seat pedestal & base flange
  addMesh(
    seatGroup,
    'interior',
    new THREE.CylinderGeometry(0.18, 0.21, 0.06, 8),
    matDashDark,
    'Seat_PedestalFlange',
    [0, 0.03, 0]
  );
  addMesh(
    seatGroup,
    'interior',
    new THREE.CylinderGeometry(0.08, 0.09, 0.32, 8),
    matInteriorSteel,
    'Seat_PedestalPost',
    [0, 0.2, 0]
  );
  // Contoured dark vinyl seat pan + side bolsters
  addMesh(
    seatGroup,
    'interior',
    new THREE.BoxGeometry(0.66, 0.13, 0.68),
    matSeatVinyl,
    'Seat_PanBase',
    [0, 0.4, 0]
  );
  addMesh(
    seatGroup,
    'interior',
    new THREE.BoxGeometry(0.56, 0.06, 0.54),
    matSeatCushion,
    'Seat_PanInsert',
    [-0.02, 0.48, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      seatGroup,
      'interior',
      new THREE.BoxGeometry(0.62, 0.12, 0.11),
      matSeatVinyl,
      `Seat_ThighBolster_${side === 1 ? 'P' : 'S'}`,
      [0.01, 0.49, side * 0.32]
    );
  }
  // Ergonomic angled backrest + side shoulder bolsters
  const backrestGroup = new THREE.Group();
  backrestGroup.position.set(0.28, 0.46, 0);
  backrestGroup.rotation.z = -0.14;
  seatGroup.add(backrestGroup);

  addMesh(
    backrestGroup,
    'interior',
    new THREE.BoxGeometry(0.14, 0.72, 0.64),
    matSeatVinyl,
    'Seat_BackrestShell',
    [0, 0.36, 0]
  );
  addMesh(
    backrestGroup,
    'interior',
    new THREE.BoxGeometry(0.06, 0.58, 0.48),
    matSeatCushion,
    'Seat_BackrestPad',
    [-0.06, 0.36, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      backrestGroup,
      'interior',
      new THREE.BoxGeometry(0.16, 0.64, 0.1),
      matSeatVinyl,
      `Seat_ShoulderBolster_${side === 1 ? 'P' : 'S'}`,
      [-0.03, 0.35, side * 0.29]
    );
  }

  // ===========================================================================
  // PART 3: LOW-POLY OUTBOARD MOTOR, RUDDER TILLER & SPINNING 3-BLADE PROPELLER
  // ===========================================================================
  const motorExportRoot = new THREE.Group();
  motorExportRoot.name = 'Part3_OutboardMotorAssembly';
  motorExportRoot.position.set(2.9, 1.18, 0);
  exportRoot.add(motorExportRoot);

  // Fixed Transom Clamp Bracket gripping stern transom + twin clamp screws
  addMesh(
    motorExportRoot,
    'motor',
    new THREE.BoxGeometry(0.26, 0.34, 0.38),
    matMotorDark,
    'Motor_TransomClampBracket',
    [-0.04, -0.06, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      motorExportRoot,
      'motor',
      new THREE.CylinderGeometry(0.034, 0.034, 0.16, 6),
      matPropSteel,
      `Motor_ClampScrew_${side === 1 ? 'P' : 'S'}`,
      [-0.2, -0.1, side * 0.12],
      [0, 0, Math.PI / 2]
    );
  }

  // Pivoting Outboard Motor Rudder Assembly (turns left/right synced with helm wheel!)
  const motorSteer = new THREE.Group();
  motorSteer.name = 'Pivot_OutboardMotorSteer';
  motorSteer.position.set(0.22, 0.02, 0);
  motorExportRoot.add(motorSteer);

  // Swivel mounting shaft housing
  addMesh(
    motorSteer,
    'motor',
    new THREE.CylinderGeometry(0.085, 0.085, 0.44, 8),
    matMotorDark,
    'Motor_SwivelColumn',
    [-0.08, -0.04, 0]
  );

  // Upper Low-Poly Rounded Cowling Hood (light gray top + dark trim stripe + mid-gray skirt!)
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.74, 0.46, 0.54),
    matMotorLight,
    'Motor_UpperCowlingMain',
    [0.14, 0.44, 0]
  );
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.64, 0.12, 0.44),
    matMotorLight,
    'Motor_CowlingTopCrown',
    [0.14, 0.72, 0]
  );
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.77, 0.075, 0.57),
    matMotorDark,
    'Motor_CowlingTrimStripe',
    [0.14, 0.24, 0]
  );
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.64, 0.16, 0.46),
    matMotorMid,
    'Motor_LowerCowlingPan',
    [0.12, 0.12, 0]
  );
  // Rear exhaust air vent grille on aft cowl face
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.04, 0.16, 0.34),
    matMotorDark,
    'Motor_RearVentLouver',
    [0.51, 0.46, 0]
  );

  // Steering / Rudder Tiller Handle extending forward into cockpit (matches Side, Top & Motor views!)
  const tillerGroup = new THREE.Group();
  tillerGroup.name = 'Motor_SteeringTiller';
  tillerGroup.position.set(-0.18, 0.16, 0.16);
  tillerGroup.rotation.set(0, -0.14, -0.16);
  motorSteer.add(tillerGroup);

  addMesh(
    tillerGroup,
    'motor',
    new THREE.CylinderGeometry(0.032, 0.044, 0.56, 6),
    matMotorMid,
    'Motor_TillerArm',
    [-0.26, 0, 0],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    tillerGroup,
    'motor',
    new THREE.CylinderGeometry(0.048, 0.044, 0.32, 8),
    matMotorDark,
    'Motor_TillerRubberGrip',
    [-0.68, 0, 0],
    [0, 0, Math.PI / 2]
  );

  // Mid-Section Drive Shaft Housing Leg descending below waterline
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.32, 0.96, 0.18),
    matMotorMid,
    'Motor_DriveShaftLeg',
    [0.06, -0.44, 0]
  );
  // Anti-Cavitation Horizontal Fin Plate
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.46, 0.045, 0.36),
    matMotorDark,
    'Motor_AntiCavitationPlate',
    [0.14, -0.84, 0]
  );
  // Streamlined Lower Torpedo Gearcase
  addMesh(
    motorSteer,
    'motor',
    new THREE.CylinderGeometry(0.095, 0.11, 0.48, 8),
    matMotorMid,
    'Motor_LowerTorpedoHousing',
    [0.12, -1.0, 0],
    [0, 0, Math.PI / 2]
  );
  // Nose cone on front of gearcase
  addMesh(
    motorSteer,
    'motor',
    new THREE.ConeGeometry(0.11, 0.18, 8),
    matMotorMid,
    'Motor_GearcaseNoseCone',
    [-0.2, -1.0, 0],
    [0, 0, Math.PI / 2]
  );
  // Vertical Lower Rudder Skeg Fin
  addMesh(
    motorSteer,
    'motor',
    new THREE.BoxGeometry(0.28, 0.24, 0.055),
    matMotorDark,
    'Motor_LowerSkegFin',
    [0.06, -1.18, 0],
    [0, 0, 0.24]
  );

  // Articulated 3-Blade Spinning Propeller Assembly (at aft end of torpedo gearcase!)
  const propeller = new THREE.Group();
  propeller.name = 'Pivot_OutboardPropeller';
  propeller.position.set(0.39, -1.0, 0);
  motorSteer.add(propeller);

  addMesh(
    propeller,
    'motor',
    new THREE.CylinderGeometry(0.048, 0.068, 0.16, 8),
    matPropSteel,
    'Prop_CenterHub',
    [0.04, 0, 0],
    [0, 0, -Math.PI / 2]
  );
  for (let i = 0; i < 3; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.x = (i / 3) * Math.PI * 2;
    propeller.add(bladeHolder);

    addMesh(
      bladeHolder,
      'motor',
      new THREE.BoxGeometry(0.036, 0.24, 0.11),
      matPropSteel,
      `Prop_Blade_${i + 1}`,
      [0.02, 0.14, 0],
      [0, 0.42, 0]
    );
  }

  // ===========================================================================
  // PART 4: BOW LANTERN, IRON ANCHOR, TWIN OARS & OARLOCKS, SIDE ROPE & LIFEBUOY
  // ===========================================================================
  const riggingGroup = new THREE.Group();
  riggingGroup.name = 'Part4_MarineRiggingAndOars';
  exportRoot.add(riggingGroup);

  // 4A. Glowing Brass Bow Lantern (mounted prominently on bow foredeck behind stem!)
  const lanternGroup = new THREE.Group();
  lanternGroup.name = 'Rigging_BowLantern';
  lanternGroup.position.set(-2.98, 1.33, 0);
  riggingGroup.add(lanternGroup);

  addMesh(
    lanternGroup,
    'rigging',
    new THREE.CylinderGeometry(0.11, 0.135, 0.08, 8),
    matLanternBrass,
    'Lantern_BrassBase',
    [0, 0.04, 0]
  );
  addMesh(
    lanternGroup,
    'rigging',
    new THREE.CylinderGeometry(0.088, 0.095, 0.24, 8),
    matLanternGlass,
    'Lantern_WarmGlassCore',
    [0, 0.2, 0]
  );
  // 4 vertical brass guard cages around the glass
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addMesh(
      lanternGroup,
      'rigging',
      new THREE.CylinderGeometry(0.011, 0.011, 0.26, 5),
      matLanternBrass,
      `Lantern_CageStrut_${i + 1}`,
      [Math.cos(a) * 0.102, 0.2, Math.sin(a) * 0.102],
      undefined,
      40,
      true
    );
  }
  addMesh(
    lanternGroup,
    'rigging',
    new THREE.CylinderGeometry(0.06, 0.125, 0.09, 8),
    matLanternBrass,
    'Lantern_BrassHoodDome',
    [0, 0.36, 0]
  );
  addMesh(
    lanternGroup,
    'rigging',
    new THREE.TorusGeometry(0.065, 0.014, 5, 8, Math.PI),
    matLanternBrass,
    'Lantern_TopBailRing',
    [0, 0.42, 0]
  );

  // 4B. Forged Iron Bow Anchor & Rope lying flat on Bow Foredeck (matching Top View!)
  const anchorGroup = new THREE.Group();
  anchorGroup.name = 'Rigging_BowIronAnchor';
  anchorGroup.position.set(-2.52, 1.29, 0);
  riggingGroup.add(anchorGroup);

  // Main iron shank along X
  addMesh(
    anchorGroup,
    'rigging',
    new THREE.BoxGeometry(0.56, 0.055, 0.055),
    matRiggingMetal,
    'Anchor_Shank',
    [0, 0, 0]
  );
  // Crossbar stock near bow ring
  addMesh(
    anchorGroup,
    'rigging',
    new THREE.CylinderGeometry(0.026, 0.026, 0.44, 6),
    matRiggingMetal,
    'Anchor_StockBar',
    [-0.18, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  // Bow shackle ring
  addMesh(
    anchorGroup,
    'rigging',
    new THREE.TorusGeometry(0.06, 0.018, 5, 8),
    matRiggingMetal,
    'Anchor_ShackleRing',
    [-0.31, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  // Twin curved fluke arms + pointed triangular fluke palms
  for (const side of [1, -1] as const) {
    addMesh(
      anchorGroup,
      'rigging',
      new THREE.BoxGeometry(0.24, 0.048, 0.05),
      matRiggingMetal,
      `Anchor_FlukeArm_${side === 1 ? 'P' : 'S'}`,
      [0.2, 0, side * 0.14],
      [0, side * 0.72, 0]
    );
    addMesh(
      anchorGroup,
      'rigging',
      new THREE.ConeGeometry(0.072, 0.14, 4),
      matRiggingMetal,
      `Anchor_FlukePalm_${side === 1 ? 'P' : 'S'}`,
      [0.09, 0, side * 0.25],
      [0, 0, Math.PI / 2]
    );
  }
  // Bow rope coil tying anchor ring toward bow cleat
  const bowRopeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.85, 1.31, 0),
    new THREE.Vector3(-3.04, 1.35, 0.16),
    new THREE.Vector3(-3.26, 1.54, 0.04),
  ]);
  addMesh(
    riggingGroup,
    'rigging',
    new THREE.TubeGeometry(bowRopeCurve, 10, 0.026, 6, false),
    matRope,
    'Rigging_BowAnchorLine',
    undefined,
    undefined,
    40,
    true
  );

  // 4C. Twin Wooden Oars & Metallic U-Bracket Oarlocks (Port +Z and Starboard -Z!)
  const buildOarAndLocks = (side: 1 | -1): THREE.Group => {
    const tag = side === 1 ? 'Port' : 'Starboard';

    // Two metallic U-shaped oarlock mounts bolted to the gunwale rail
    for (const [idx, ox] of [
      [1, -0.78],
      [2, 0.56],
    ] as const) {
      const st = idx === 1 ? HULL_STATIONS[4] : HULL_STATIONS[6];
      const gz = side * (st.topW + 0.02);
      const gy = st.sheerY + 0.09;

      addMesh(
        riggingGroup,
        'rigging',
        new THREE.BoxGeometry(0.11, 0.06, 0.11),
        matRiggingMetal,
        `Oarlock_Base_${tag}_${idx}`,
        [ox, gy, gz]
      );
      addMesh(
        riggingGroup,
        'rigging',
        new THREE.TorusGeometry(0.056, 0.018, 5, 8, Math.PI),
        matRiggingMetal,
        `Oarlock_Cradle_${tag}_${idx}`,
        [ox, gy + 0.075, gz],
        [Math.PI, Math.PI / 2, 0]
      );
    }

    // Articulated Wooden Oar Pivot (rests smoothly inside the twin oarlocks, swings out in Row mode!)
    const oarPivot = new THREE.Group();
    oarPivot.name = `Pivot_WoodenOar_${tag}`;
    oarPivot.position.set(-0.1, 1.34, side * 1.29);
    riggingGroup.add(oarPivot);

    // Turned wooden grip handle (forward -X end)
    addMesh(
      oarPivot,
      'rigging',
      new THREE.CylinderGeometry(0.026, 0.032, 0.34, 6),
      matOarSleeve,
      `Oar_Grip_${tag}`,
      [-1.28, 0, 0],
      [0, 0, Math.PI / 2]
    );
    // Main tapered wooden loom shaft
    addMesh(
      oarPivot,
      'rigging',
      new THREE.CylinderGeometry(0.036, 0.038, 2.04, 7),
      matOarWood,
      `Oar_ShaftLoom_${tag}`,
      [-0.1, 0, 0],
      [0, 0, Math.PI / 2]
    );
    // Leather oarlock wear collar sleeve
    addMesh(
      oarPivot,
      'rigging',
      new THREE.CylinderGeometry(0.044, 0.044, 0.24, 7),
      matOarSleeve,
      `Oar_LeatherCollar_${tag}`,
      [-0.68, 0, 0],
      [0, 0, Math.PI / 2]
    );
    // Flat beveled wooden paddle blade (aft +X end, matching Side, 3/4 & Top views!)
    addMesh(
      oarPivot,
      'rigging',
      new THREE.BoxGeometry(0.92, 0.042, 0.24),
      matOarWood,
      `Oar_PaddleBlade_${tag}`,
      [1.34, 0, 0]
    );
    addMesh(
      oarPivot,
      'rigging',
      new THREE.BoxGeometry(0.45, 0.06, 0.11),
      matOarWood,
      `Oar_BladeSpine_${tag}`,
      [1.1, 0, 0]
    );

    return oarPivot;
  };

  const oarPort = buildOarAndLocks(1);
  const oarStarboard = buildOarAndLocks(-1);

  // 4D. Draped Side Hemp Rope hanging gracefully along Port (+Z) exterior hull!
  for (const [idx, cx, cz, cy] of [
    [1, -0.96, 1.32, 1.24],
    [2, 0.52, 1.34, 1.21],
  ] as const) {
    addMesh(
      riggingGroup,
      'rigging',
      new THREE.BoxGeometry(0.16, 0.055, 0.07),
      matRiggingMetal,
      `Rigging_PortCleat_${idx}`,
      [cx, cy, cz]
    );
  }
  const sideRopeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.96, 1.22, 1.32),
    new THREE.Vector3(-0.62, 0.94, 1.35),
    new THREE.Vector3(-0.22, 0.80, 1.36),
    new THREE.Vector3(0.18, 0.92, 1.35),
    new THREE.Vector3(0.52, 1.19, 1.34),
  ]);
  addMesh(
    riggingGroup,
    'rigging',
    new THREE.TubeGeometry(sideRopeCurve, 18, 0.036, 6, false),
    matRope,
    'Rigging_DrapedPortHempRope',
    undefined,
    undefined,
    40,
    true
  );

  // 4E. Iconic Red & White Safety Lifebuoy Ring mounted on Port (+Z) aft hull flank!
  const buoyGroup = new THREE.Group();
  buoyGroup.name = 'Rigging_PortLifebuoy';
  buoyGroup.position.set(1.38, 0.86, 1.27);
  buoyGroup.rotation.set(-0.26, 0.12, 0); // Hugs the curved hull flare seamlessly!
  riggingGroup.add(buoyGroup);

  // 4 Alternating Red & White Torus Quarter Arcs
  for (let q = 0; q < 4; q++) {
    const startAngle = (q * Math.PI) / 2 + Math.PI / 4;
    const isRed = q % 2 === 0;
    const arcGeo = new THREE.TorusGeometry(0.28, 0.095, 7, 8, Math.PI / 2);
    arcGeo.rotateZ(startAngle);
    addMesh(
      buoyGroup,
      'rigging',
      arcGeo,
      isRed ? matBuoyRed : matBuoyWhite,
      `Lifebuoy_Quarter_${q + 1}`
    );

    // 4 White canvas grab straps at the quarter seams
    const strapA = q * (Math.PI / 2);
    addMesh(
      buoyGroup,
      'rigging',
      new THREE.TorusGeometry(0.105, 0.018, 5, 8),
      matBuoyWhite,
      `Lifebuoy_Strap_${q + 1}`,
      [Math.cos(strapA) * 0.28, Math.sin(strapA) * 0.28, 0],
      [Math.PI / 2, strapA, 0],
      36,
      true
    );
  }
  // Wall bracket peg securing buoy to hull
  addMesh(
    buoyGroup,
    'rigging',
    new THREE.BoxGeometry(0.09, 0.12, 0.12),
    matRiggingMetal,
    'Lifebuoy_HullBracket',
    [0, 0.27, -0.05]
  );

  // ===========================================================================
  // PART 5: WOODEN "SUPPLIES" EQUIPMENT CRATE & GUNWALE FISHING ROD HOLDER
  // ===========================================================================
  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'Part5_SuppliesCrateAndFishingGear';
  exportRoot.add(cargoGroup);

  // 5A. Framed Wooden "SUPPLIES" Equipment Crate (beside VehicleSeat on Starboard -Z deck!)
  const crateGroup = new THREE.Group();
  crateGroup.name = 'Cargo_SuppliesEquipmentCrate';
  crateGroup.position.set(1.56, 0.56, -0.68);
  crateGroup.rotation.y = 0.06;
  cargoGroup.add(crateGroup);

  const cSize = 0.66;
  // Stenciled inner crate body
  addMesh(
    crateGroup,
    'cargo',
    new THREE.BoxGeometry(cSize - 0.04, cSize - 0.04, cSize - 0.04),
    matCratePanel,
    'Crate_StenciledCore'
  );
  // 4 Vertical Corner Posts
  const halfC = cSize / 2 - 0.03;
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      addMesh(
        crateGroup,
        'cargo',
        new THREE.BoxGeometry(0.075, cSize, 0.075),
        matCrateFrame,
        `Crate_CornerPost_${sx > 0 ? 'A' : 'F'}_${sz > 0 ? 'P' : 'S'}`,
        [sx * halfC, 0, sz * halfC]
      );
    }
  }
  // Top & Bottom Horizontal Frame Rails
  for (const sy of [-1, 1] as const) {
    const tag = sy > 0 ? 'Top' : 'Bot';
    for (const sz of [-1, 1] as const) {
      addMesh(
        crateGroup,
        'cargo',
        new THREE.BoxGeometry(cSize, 0.07, 0.07),
        matCrateFrame,
        `Crate_RailX_${tag}_${sz > 0 ? 'P' : 'S'}`,
        [0, sy * halfC, sz * halfC]
      );
    }
    for (const sx of [-1, 1] as const) {
      addMesh(
        crateGroup,
        'cargo',
        new THREE.BoxGeometry(0.07, 0.07, cSize),
        matCrateFrame,
        `Crate_RailZ_${tag}_${sx > 0 ? 'A' : 'F'}`,
        [sx * halfC, sy * halfC, 0]
      );
    }
  }
  // Diagonal cross-brace slat on crate lid & aft side
  addMesh(
    crateGroup,
    'cargo',
    new THREE.BoxGeometry(0.065, 0.72, 0.04),
    matCrateFrame,
    'Crate_DiagonalBraceAft',
    [0, 0, -halfC - 0.015],
    [0, 0, Math.PI / 4]
  );

  // 5B. Gunwale-Mounted Steel Fishing Rod Holder & Curved Miniature Fishing Rod (Cockpit Inset!)
  const rodHolderGroup = new THREE.Group();
  rodHolderGroup.name = 'Cargo_FishingRodAndHolder';
  rodHolderGroup.position.set(1.52, 0.96, -1.04);
  rodHolderGroup.rotation.set(0.08, 0, -0.22);
  cargoGroup.add(rodHolderGroup);

  // Cylindrical stainless steel rod holder tube & mounting clamp
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.CylinderGeometry(0.056, 0.052, 0.36, 8),
    matCargoSteel,
    'RodHolder_SteelTube',
    [0, 0, 0]
  );
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.BoxGeometry(0.12, 0.08, 0.14),
    matCargoSteel,
    'RodHolder_GunwaleClamp',
    [0, 0.08, -0.06]
  );

  // Miniature Curved Low-Poly Wooden Fishing Rod seated inside the holder!
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.CylinderGeometry(0.028, 0.032, 0.52, 6),
    matCargoRodWood,
    'BoatRod_HandleShaft',
    [0, 0.32, 0]
  );
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.CylinderGeometry(0.02, 0.026, 0.62, 6),
    matCargoRodWood,
    'BoatRod_MidSection',
    [0.05, 0.86, 0],
    [0, 0, -0.14]
  );
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.CylinderGeometry(0.012, 0.018, 0.56, 6),
    matCargoRodWood,
    'BoatRod_TipSection',
    [0.19, 1.4, 0],
    [0, 0, -0.34]
  );
  // Mini metallic fishing reel & taut fishing line
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.CylinderGeometry(0.052, 0.052, 0.08, 8),
    matCargoSteel,
    'BoatRod_MiniReel',
    [-0.06, 0.44, 0],
    [Math.PI / 2, 0, 0]
  );
  const miniLineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.06, 0.48, 0),
    new THREE.Vector3(0.04, 0.92, 0),
    new THREE.Vector3(0.28, 1.65, 0),
    new THREE.Vector3(0.32, 0.95, 0),
  ]);
  addMesh(
    rodHolderGroup,
    'cargo',
    new THREE.TubeGeometry(miniLineCurve, 12, 0.008, 4, false),
    matCargoLine,
    'BoatRod_FishingLine',
    undefined,
    undefined,
    40,
    true
  );

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: BoatExplodable[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: BoatPartId,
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

  registerExplodable(hullGroup, 'hull', [0, -0.35, 0], true);
  registerExplodable(interiorGroup, 'interior', [0, 1.15, 0], true);
  registerExplodable(motorExportRoot, 'motor', [1.15, 0.18, 0], true);
  registerExplodable(riggingGroup, 'rigging', [-0.45, 0.92, 0.45], true);
  registerExplodable(cargoGroup, 'cargo', [0.35, 0.95, -0.85], true);

  // Seat keel cleanly above floor plane
  exportRoot.position.set(0, 0.08, 0);

  return {
    root,
    exportRoot,
    motorExportRoot,
    pivots: {
      steeringWheel,
      throttleLever,
      motorSteer,
      propeller,
      oarPort,
      oarStarboard,
      lanternMat: matLanternGlass,
    },
    explodables,
    guideLinesGroup,
    edgeMeshes,
    partMaterials,
    stats: {
      partCount,
      triangleCount,
      seatingCapacity: '4 Players',
      speedRating: '32 SPS',
    },
    dispose: () => {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
