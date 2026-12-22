import * as THREE from 'three';
import { SAILBOAT_PALETTE, type SailboatMeshStats, type SailboatPartId } from './types';

export interface SailboatExplodable {
  object: THREE.Object3D;
  partId: SailboatPartId;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface WoodenSailboatRig {
  root: THREE.Group;
  /** Pure sailboat geometry root (excludes water plane & edge overlays for clean GLB/OBJ export) */
  exportRoot: THREE.Group;
  /** Standalone Mast, Boom & Sails rig root for modular export */
  rigExportRoot: THREE.Group;
  pivots: {
    boomGroup: THREE.Group;
    mainsailMesh: THREE.Mesh;
    jibGroup: THREE.Group;
    rudderAssembly: THREE.Group;
    ropeWinch: THREE.Group;
    lanternMat: THREE.MeshStandardMaterial;
  };
  /** Updates dynamic mainsheet tackle cords & topping lift between moving boom & deck anchors (zero GC) */
  updateDynamicRigging: () => void;
  explodables: SailboatExplodable[];
  guideLinesGroup: THREE.Group;
  edgeMeshes: THREE.LineSegments[];
  partMaterials: Record<SailboatPartId, THREE.MeshStandardMaterial[]>;
  stats: SailboatMeshStats;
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

// Module-scoped reusable vectors for zero-GC rigging updates
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _invRoot = new THREE.Matrix4();

function orientCylinderBetween(mesh: THREE.Mesh, pA: THREE.Vector3, pB: THREE.Vector3) {
  _dir.subVectors(pB, pA);
  const len = Math.max(0.001, _dir.length());
  _mid.addVectors(pA, pB).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  mesh.scale.set(1, len, 1);
  _quat.setFromUnitVectors(_up, _dir.normalize());
  mesh.quaternion.copy(_quat);
}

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

    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,244,225,0.06)' : 'rgba(42,22,8,0.08)';
    ctx.fillRect(0, y0, w, rh);

    ctx.fillStyle = grainHex;
    for (let g = 0; g < 6; g++) {
      const gx = (r * 53 + g * 41) % (w - 40);
      const gy = y0 + 4 + ((g * 9) % Math.max(8, rh - 8));
      const gw = 38 + ((r + g) % 4) * 18;
      ctx.fillRect(gx, gy, gw, 2);
    }

    ctx.fillStyle = seamHex;
    ctx.fillRect(0, y0, w, 2.5);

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

/** Stitched canvas sail cloth texture */
function createSailCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = SAILBOAT_PALETTE.sailCanvas;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal stitched sail panels
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(218, 206, 185, 0.26)' : 'rgba(255, 253, 248, 0.25)';
    ctx.fillRect(0, y, size, 32);
    ctx.fillStyle = 'rgba(148, 134, 112, 0.36)';
    ctx.fillRect(0, y, size, 2);
  }

  // Subtle corner reinforcement patches
  ctx.fillStyle = 'rgba(195, 182, 158, 0.32)';
  ctx.fillRect(0, 0, 36, 36);
  ctx.fillRect(0, size - 36, 36, 36);
  ctx.fillRect(size - 36, size - 36, 36, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createSuppliesCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = SAILBOAT_PALETTE.cratePine;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.08)' : 'rgba(55,32,12,0.08)';
    ctx.fillRect(0, y, size, 64);
    ctx.fillStyle = 'rgba(72,44,18,0.45)';
    ctx.fillRect(0, y, size, 3);
  }

  ctx.fillStyle = '#3B2614';
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUPPLIES', size / 2, size / 2 + 2);

  ctx.strokeStyle = 'rgba(65, 40, 16, 0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp marine compass rose texture for the center compass binnacle */
function createCompassDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#2B3137';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#F5F2E8';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#36414C';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38);
    ctx.lineTo(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48);
    ctx.stroke();
  }

  // Compass diamond needle (Red North / Slate South)
  ctx.fillStyle = '#D44734';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 36);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#36414C';
  ctx.beginPath();
  ctx.moveTo(cx, cy + 36);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#C7A355';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  tex.needsUpdate = true;
  return tex;
}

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

  ctx.strokeStyle = '#36414C';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 1.2 + (i / 8) * Math.PI * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
    ctx.lineTo(cx + Math.cos(a) * 45, cy + Math.sin(a) * 45);
    ctx.stroke();
  }

  ctx.strokeStyle = '#D44734';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngleRad) * 34, cy + Math.sin(needleAngleRad) * 34);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  tex.needsUpdate = true;
  return tex;
}

function createLoftedSectionGeometry(
  ringA: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  ringB: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  capEnds = false,
  reverseWinding = false
): THREE.BufferGeometry {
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
 * Builds a subtly billowing 3D triangular canvas sail mesh between 3 corners (tack, head, clew)
 * with smooth aerodynamic wind camber along +Z so it catches studio lighting like real sailcloth!
 */
function createBillowingSailGeometry(
  tack: THREE.Vector3,
  head: THREE.Vector3,
  clew: THREE.Vector3,
  bellyZ: number,
  segs = 6
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];

  const samplePoint = (i: number, j: number): THREE.Vector3 => {
    const u = i / segs; // 0 along luff (tack->head), 1 toward clew
    const v = j / segs; // 0 at foot (tack->clew), 1 at head
    const wTack = Math.max(0, 1 - u - v);
    const pt = new THREE.Vector3()
      .addScaledVector(tack, wTack)
      .addScaledVector(clew, u)
      .addScaledVector(head, v);

    // Smooth zero-at-edges wind belly!
    const camber = Math.sin(Math.min(1, u + 0.001) * Math.PI) * Math.sin(Math.min(1, v + 0.001) * Math.PI);
    const edgeFade = Math.max(0, 1 - Math.abs(u + v - 0.5) * 0.6);
    pt.z += bellyZ * camber * edgeFade * 1.65;
    return pt;
  };

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < segs - i; j++) {
      const p00 = samplePoint(i, j);
      const p10 = samplePoint(i + 1, j);
      const p01 = samplePoint(i, j + 1);

      positions.push(
        p00.x, p00.y, p00.z,
        p10.x, p10.y, p10.z,
        p01.x, p01.y, p01.z
      );
      uvs.push(
        i / segs, j / segs,
        (i + 1) / segs, j / segs,
        i / segs, (j + 1) / segs
      );

      if (i + j + 1 < segs) {
        const p11 = samplePoint(i + 1, j + 1);
        positions.push(
          p10.x, p10.y, p10.z,
          p11.x, p11.y, p11.z,
          p01.x, p01.y, p01.z
        );
        uvs.push(
          (i + 1) / segs, j / segs,
          (i + 1) / segs, (j + 1) / segs,
          i / segs, (j + 1) / segs
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the detailed Roblox Vehicle Specification Sheet Sail Small Boat (~172 low-poly parts):
 * clinker wooden hull, internal ribs, centerboard trunk & submerged keel fin, hinged stern
 * rudder with wooden tiller, tall wooden mast & bolted step, pivoting wooden boom, billowing
 * white mainsail & jib sail, standing shrouds, dynamic mainsheet pulley tackle, glowing bow
 * lantern, iron anchor & coiled bow rope, draped side rope, port lifebuoy, cockpit benches,
 * center compass & dual-gauge pedestal, geared rope winch, Roblox VehicleSeat, and SUPPLIES crate.
 */
export function buildWoodenSailboatRig(maxAnisotropy = 4): WoodenSailboatRig {
  const root = new THREE.Group();
  root.name = 'SailSmallBoat_Watercraft';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'SailSmallBoat_FullAssembly';
  root.add(exportRoot);

  const guideLinesGroup = new THREE.Group();
  guideLinesGroup.name = 'SailboatBlueprintGuides';
  root.add(guideLinesGroup);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const edgeMeshes: THREE.LineSegments[] = [];

  const hullWoodTex = createWoodPlankTexture(
    SAILBOAT_PALETTE.hullOak,
    'rgba(82, 50, 22, 0.24)',
    'rgba(58, 34, 14, 0.42)',
    5,
    maxAnisotropy
  );
  const deckWoodTex = createWoodPlankTexture(
    SAILBOAT_PALETTE.deckCedar,
    'rgba(96, 62, 30, 0.2)',
    'rgba(68, 42, 18, 0.38)',
    6,
    maxAnisotropy
  );
  const sailTex = createSailCanvasTexture(maxAnisotropy);
  const crateTex = createSuppliesCrateTexture(maxAnisotropy);
  const compassTex = createCompassDialTexture(maxAnisotropy);
  const gaugeLeftTex = createMarineGaugeTexture(maxAnisotropy, -0.7);
  const gaugeRightTex = createMarineGaugeTexture(maxAnisotropy, 0.52);
  disposableTextures.push(
    hullWoodTex,
    deckWoodTex,
    sailTex,
    crateTex,
    compassTex,
    gaugeLeftTex,
    gaugeRightTex
  );

  const partMaterials: Record<SailboatPartId, THREE.MeshStandardMaterial[]> = {
    hull: [],
    sails: [],
    rigging: [],
    interior: [],
    cargo: [],
  };

  const makeMat = (
    partId: SailboatPartId,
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

  // Part 1: Hull, Keel & Rudder materials
  const matHullPlank = makeMat('hull', 'SailHull_ClinkerOak', {
    map: hullWoodTex,
    color: new THREE.Color('#D4B08A'),
    roughness: 0.78,
    metalness: 0.03,
  });
  const matHullDark = makeMat('hull', 'SailHull_DarkOakKeel', {
    color: new THREE.Color(SAILBOAT_PALETTE.hullOakDark),
    roughness: 0.8,
    metalness: 0.03,
  });
  const matDeckFloor = makeMat('hull', 'SailHull_DeckCedar', {
    map: deckWoodTex,
    color: new THREE.Color('#DEC19E'),
    roughness: 0.8,
    metalness: 0.02,
  });
  const matGunwale = makeMat('hull', 'SailHull_GunwaleTrim', {
    color: new THREE.Color(SAILBOAT_PALETTE.gunwaleTrim),
    roughness: 0.74,
    metalness: 0.04,
  });
  const matHullIron = makeMat('hull', 'SailHull_ForgedIron', {
    color: new THREE.Color(SAILBOAT_PALETTE.ironDark),
    roughness: 0.44,
    metalness: 0.76,
  });
  const matTrunkSlot = makeMat('hull', 'SailHull_CenterboardSlot', {
    color: new THREE.Color('#2A1F16'),
    roughness: 0.92,
    metalness: 0.02,
  });

  // Part 2: Tall Mast, Boom & Sails materials
  const matMastWood = makeMat('sails', 'Sails_OakMastSpar', {
    color: new THREE.Color(SAILBOAT_PALETTE.sparOak),
    roughness: 0.68,
    metalness: 0.04,
  });
  const matSailCanvas = makeMat('sails', 'Sails_WhiteCanvas', {
    map: sailTex,
    color: new THREE.Color('#FAF7F0'),
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matSparIron = makeMat('sails', 'Sails_SparHardware', {
    color: new THREE.Color(SAILBOAT_PALETTE.ironDark),
    roughness: 0.4,
    metalness: 0.8,
  });
  const matSparBrass = makeMat('sails', 'Sails_BrassFittings', {
    color: new THREE.Color(SAILBOAT_PALETTE.brassGold),
    roughness: 0.28,
    metalness: 0.85,
  });

  // Part 3: Rigging, Shrouds, Blocks, Bow Lantern, Anchor & Lifebuoy
  const matRiggingRope = makeMat('rigging', 'Rigging_HempLines', {
    color: new THREE.Color(SAILBOAT_PALETTE.ropeTan),
    roughness: 0.9,
    metalness: 0.02,
  });
  const matRiggingSteel = makeMat('rigging', 'Rigging_SteelWireHardware', {
    color: new THREE.Color('#6C7680'),
    roughness: 0.38,
    metalness: 0.8,
  });
  const matBlockWood = makeMat('rigging', 'Rigging_PulleyBlockWood', {
    color: new THREE.Color('#8E623C'),
    roughness: 0.74,
    metalness: 0.04,
  });
  const matLanternBrass = makeMat('rigging', 'Rigging_LanternBrass', {
    color: new THREE.Color(SAILBOAT_PALETTE.brassGold),
    roughness: 0.3,
    metalness: 0.84,
  });
  const matLanternGlass = makeMat('rigging', 'Rigging_LanternWarmGlass', {
    color: new THREE.Color(SAILBOAT_PALETTE.lanternGlow),
    emissive: new THREE.Color('#FFBE45'),
    emissiveIntensity: 0.75,
    roughness: 0.22,
    metalness: 0.05,
  });
  const matBuoyRed = makeMat('rigging', 'Rigging_LifebuoyRed', {
    color: new THREE.Color(SAILBOAT_PALETTE.buoyRed),
    roughness: 0.65,
    metalness: 0.04,
  });
  const matBuoyWhite = makeMat('rigging', 'Rigging_LifebuoyWhite', {
    color: new THREE.Color(SAILBOAT_PALETTE.buoyWhite),
    roughness: 0.68,
    metalness: 0.04,
  });

  // Part 4: Interior Cockpit, Compass Binnacle, Rope Winch & VehicleSeat
  const matBenchWood = makeMat('interior', 'Interior_BenchCedar', {
    map: deckWoodTex,
    color: new THREE.Color('#E0C4A1'),
    roughness: 0.76,
    metalness: 0.02,
  });
  const matPedestalWood = makeMat('interior', 'Interior_CompassPedestal', {
    color: new THREE.Color(SAILBOAT_PALETTE.hullOak),
    roughness: 0.74,
    metalness: 0.03,
  });
  const matSeatVinyl = makeMat('interior', 'Interior_VehicleSeatVinyl', {
    color: new THREE.Color(SAILBOAT_PALETTE.seatCharcoal),
    roughness: 0.72,
    metalness: 0.08,
  });
  const matSeatCushion = makeMat('interior', 'Interior_VehicleSeatCushion', {
    color: new THREE.Color('#535C65'),
    roughness: 0.74,
    metalness: 0.06,
  });
  const matInteriorSteel = makeMat('interior', 'Interior_ChromeHardware', {
    color: new THREE.Color('#AEB7C0'),
    roughness: 0.28,
    metalness: 0.84,
  });
  const matInteriorBrass = makeMat('interior', 'Interior_WinchCompassBrass', {
    color: new THREE.Color(SAILBOAT_PALETTE.brassGold),
    roughness: 0.28,
    metalness: 0.85,
  });
  const matWinchRope = makeMat('interior', 'Interior_WinchCoilRope', {
    color: new THREE.Color(SAILBOAT_PALETTE.ropeTan),
    roughness: 0.88,
    metalness: 0.02,
  });
  const matCompassDial = makeMat('interior', 'Interior_CompassDialFace', {
    map: compassTex,
    roughness: 0.3,
    metalness: 0.1,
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

  // Part 5: Supplies Crate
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

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x261d15,
    transparent: true,
    opacity: 0.38,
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
    partId: SailboatPartId,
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
  // PART 1: BLOCKY CLINKER WOODEN HULL, CENTERBOARD TRUNK, KEEL FIN & STERN RUDDER
  // ===========================================================================
  const hullGroup = new THREE.Group();
  hullGroup.name = 'Part1_WoodenHullKeelAndRudder';
  exportRoot.add(hullGroup);

  const wallThickness = 0.095;
  const numStrakes = 4;

  // 1A. Port (+Z) & Starboard (-Z) 4-Tier Clinker Hull Strakes & Gunwale Rails
  for (const side of [1, -1] as const) {
    const tag = side === 1 ? 'Port' : 'Starboard';
    for (let tier = 0; tier < numStrakes; tier++) {
      const v0 = tier / numStrakes;
      const v1 = (tier + 1) / numStrakes;
      const lapOut = tier * 0.012;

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

  // 1B. Bottom Outer Shell & Planked Interior Cockpit Floor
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

  // 1C. Keel Beam, Submerged Swept-Back Keel / Centerboard Fin & Interior Centerboard Trunk!
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(5.1, 0.12, 0.15),
    matHullDark,
    'Hull_ExternalKeelBeam',
    [0.2, 0.01, 0]
  );

  // Submerged Swept-Back Wooden Keel / Centerboard Fin (clearly visible in Side View!)
  {
    const keelShape = new THREE.Shape();
    keelShape.moveTo(-0.32, 0.06);
    keelShape.lineTo(0.42, 0.06);
    keelShape.lineTo(0.84, -0.78);
    keelShape.lineTo(0.42, -0.78);
    keelShape.closePath();

    const keelGeo = new THREE.ExtrudeGeometry(keelShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 1,
    });
    keelGeo.translate(0, 0, -0.055);
    keelGeo.computeVertexNormals();
    addMesh(hullGroup, 'hull', keelGeo, matHullDark, 'Hull_SubmergedKeelCenterboardFin');
  }

  // Interior Centerboard Trunk Housing on cockpit floor centerline (Top View & Cockpit Inset!)
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(1.06, 0.38, 0.24),
    matHullPlank,
    'Hull_CenterboardTrunkBox',
    [-0.18, 0.41, 0]
  );
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(1.12, 0.06, 0.28),
    matGunwale,
    'Hull_CenterboardTrunkCap',
    [-0.18, 0.61, 0]
  );
  addMesh(
    hullGroup,
    'hull',
    new THREE.BoxGeometry(0.92, 0.04, 0.075),
    matTrunkSlot,
    'Hull_CenterboardTopSlot',
    [-0.18, 0.635, 0]
  );

  // Bow Stem Post & Raised Triangular Foredeck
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

    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.08, 0.96, (s2.topW - 0.12) * 1.9),
      matHullDark,
      'Hull_BowBulkhead',
      [s2.x + 0.13, 0.72, 0]
    );
  }

  // Flat Stern Transom Wall & Cap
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

    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.24, 0.11, st.topW * 2 + 0.2),
      matGunwale,
      'Hull_SternTransomCap',
      [st.x, st.sheerY + 0.02, 0]
    );
  }

  // 12 Internal Wooden Hull Ribs & Exterior Plank Bolts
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

      for (const vBolt of [0.35, 0.72]) {
        const bw = sampleHullHalfWidth(st, vBolt) + 0.032;
        const by = sampleHullY(st, vBolt);
        addMesh(
          hullGroup,
          'hull',
          new THREE.BoxGeometry(0.038, 0.038, 0.03),
          matHullIron,
          `Hull_PlankBolt_${tag}_${s}_${vBolt > 0.5 ? 'U' : 'L'}`,
          [st.x, by, side * bw],
          undefined,
          45,
          true
        );
      }
    }
  }

  // 1D. Stern Rudder Assembly, Forged Iron Hinges & Wooden Rudder Tiller (Side, Top & Stern Inset!)
  // Fixed transom gudgeon straps
  for (const [idx, hy] of [
    [1, 0.96],
    [2, 0.42],
  ] as const) {
    addMesh(
      hullGroup,
      'hull',
      new THREE.BoxGeometry(0.1, 0.11, 0.24),
      matHullIron,
      `Rudder_TransomGudgeon_${idx}`,
      [2.93, hy, 0]
    );
  }

  const rudderAssembly = new THREE.Group();
  rudderAssembly.name = 'Pivot_SternRudderAssembly';
  rudderAssembly.position.set(2.96, 0.68, 0);
  hullGroup.add(rudderAssembly);

  // Carved beveled wooden rudder blade extending cleanly below waterline
  {
    const rudderShape = new THREE.Shape();
    rudderShape.moveTo(0.0, 0.68);
    rudderShape.lineTo(0.24, 0.68);
    rudderShape.lineTo(0.38, -0.96);
    rudderShape.lineTo(0.32, -1.14);
    rudderShape.lineTo(0.04, -1.14);
    rudderShape.lineTo(0.0, -0.78);
    rudderShape.closePath();

    const rudderGeo = new THREE.ExtrudeGeometry(rudderShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelSize: 0.014,
      bevelThickness: 0.014,
      bevelSegments: 1,
    });
    rudderGeo.translate(0, 0, -0.0475);
    rudderGeo.computeVertexNormals();
    addMesh(rudderAssembly, 'hull', rudderGeo, matGunwale, 'Rudder_CarvedWoodBlade');
  }

  // Forged iron pintle hinge straps embracing the rudder blade
  for (const [idx, hy] of [
    [1, 0.28],
    [2, -0.26],
  ] as const) {
    addMesh(
      rudderAssembly,
      'hull',
      new THREE.BoxGeometry(0.22, 0.085, 0.145),
      matHullIron,
      `Rudder_PintleStrap_${idx}`,
      [0.09, hy, 0]
    );
  }

  // Rudder head cap + long Wooden Rudder Tiller extending forward over transom into cockpit!
  addMesh(
    rudderAssembly,
    'hull',
    new THREE.BoxGeometry(0.24, 0.16, 0.18),
    matHullIron,
    'Rudder_TillerHeadCollar',
    [0.08, 0.72, 0]
  );
  addMesh(
    rudderAssembly,
    'hull',
    new THREE.CylinderGeometry(0.036, 0.052, 1.38, 7),
    matGunwale,
    'Rudder_WoodenTillerArm',
    [-0.56, 0.76, 0],
    [0, 0, Math.PI / 2 - 0.06]
  );
  addMesh(
    rudderAssembly,
    'hull',
    new THREE.CylinderGeometry(0.044, 0.038, 0.22, 7),
    matHullDark,
    'Rudder_TillerGripEnd',
    [-1.26, 0.8, 0],
    [0, 0, Math.PI / 2 - 0.06]
  );

  // ===========================================================================
  // PART 2: TALL WOODEN MAST, BOLTED STEP, PIVOTING BOOM, WHITE MAINSAIL & JIB SAIL
  // ===========================================================================
  const rigExportRoot = new THREE.Group();
  rigExportRoot.name = 'Part2_MastBoomAndSailsRig';
  exportRoot.add(rigExportRoot);

  const mastX = -1.16;

  // 2A. Mast Base Collar & 4 Iron Bolts (explicitly labeled "MAST BASE & CLEATS" in Top View!)
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.BoxGeometry(0.42, 0.12, 0.42),
    matMastWood,
    'Mast_BoltedStepBase',
    [mastX, 0.82, 0]
  );
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.CylinderGeometry(0.14, 0.16, 0.14, 8),
    matSparIron,
    'Mast_DeckCollarRing',
    [mastX, 0.92, 0]
  );
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      addMesh(
        rigExportRoot,
        'sails',
        new THREE.CylinderGeometry(0.024, 0.024, 0.04, 6),
        matSparIron,
        `Mast_StepBolt_${sx > 0 ? 'A' : 'F'}_${sz > 0 ? 'P' : 'S'}`,
        [mastX + sx * 0.14, 0.89, sz * 0.14],
        undefined,
        40,
        true
      );
    }
  }

  // Twin Iron Halyard Cleats mounted on lower mast flanks
  for (const side of [1, -1] as const) {
    addMesh(
      rigExportRoot,
      'sails',
      new THREE.BoxGeometry(0.05, 0.22, 0.06),
      matSparIron,
      `Mast_HalyardCleat_${side === 1 ? 'P' : 'S'}`,
      [mastX, 1.38, side * 0.13]
    );
  }

  // 2B. Tall Tapered Octagonal Wooden Mast (y: 0.22 .. 6.38)
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.CylinderGeometry(0.068, 0.118, 6.16, 8),
    matMastWood,
    'Mast_TallWoodenSpar',
    [mastX, 3.3, 0]
  );
  // Brass masthead truck cap & spreader crosstrees
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.SphereGeometry(0.095, 8, 6),
    matSparBrass,
    'Mast_BrassTruckFinial',
    [mastX, 6.42, 0]
  );
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.CylinderGeometry(0.026, 0.026, 0.92, 6),
    matMastWood,
    'Mast_SpreaderCrosstree',
    [mastX, 4.35, 0],
    [Math.PI / 2, 0, 0]
  );
  // Gooseneck iron band & upper jib hound collar
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.CylinderGeometry(0.118, 0.118, 0.16, 8),
    matSparIron,
    'Mast_GooseneckCollar',
    [mastX, 1.9, 0]
  );
  addMesh(
    rigExportRoot,
    'sails',
    new THREE.CylinderGeometry(0.088, 0.088, 0.12, 8),
    matSparIron,
    'Mast_ForestayHoundCollar',
    [mastX, 5.45, 0]
  );

  // 2C. Pivoting Wooden Boom & Billowing White Mainsail (hinged cleanly at mast gooseneck!)
  const boomGroup = new THREE.Group();
  boomGroup.name = 'Pivot_WoodenBoomAndMainsail';
  boomGroup.position.set(mastX, 1.9, 0);
  rigExportRoot.add(boomGroup);

  // Iron gooseneck jaw fitting
  addMesh(
    boomGroup,
    'sails',
    new THREE.BoxGeometry(0.22, 0.12, 0.14),
    matSparIron,
    'Boom_GooseneckJaw',
    [0.14, 0, 0]
  );
  // Long cylindrical wooden boom spar extending aft over cockpit (length 3.82 -> x = +2.66!)
  addMesh(
    boomGroup,
    'sails',
    new THREE.CylinderGeometry(0.056, 0.068, 3.82, 8),
    matMastWood,
    'Boom_WoodenSpar',
    [2.05, 0, 0],
    [0, 0, Math.PI / 2]
  );
  // Iron boom bands & aft end cap
  addMesh(
    boomGroup,
    'sails',
    new THREE.CylinderGeometry(0.066, 0.066, 0.1, 8),
    matSparIron,
    'Boom_MidBailCollar',
    [3.38, 0, 0],
    [0, 0, Math.PI / 2]
  );
  addMesh(
    boomGroup,
    'sails',
    new THREE.CylinderGeometry(0.064, 0.064, 0.12, 8),
    matSparIron,
    'Boom_EndCapFitting',
    [3.96, 0, 0],
    [0, 0, Math.PI / 2]
  );

  // Dynamic Anchors on the moving Boom for Mainsheet Block & Topping Lift!
  const boomSheetAnchor = new THREE.Object3D();
  boomSheetAnchor.position.set(3.38, -0.09, 0);
  boomGroup.add(boomSheetAnchor);

  const boomTipAnchor = new THREE.Object3D();
  boomTipAnchor.position.set(3.94, 0.05, 0);
  boomGroup.add(boomTipAnchor);

  // Billowing White Mainsail Mesh attached to Mast & Boom!
  const mainsailGeo = createBillowingSailGeometry(
    new THREE.Vector3(0.14, 0.08, 0),   // Tack near gooseneck
    new THREE.Vector3(0.08, 4.35, 0),   // Head near masthead
    new THREE.Vector3(3.84, 0.08, 0),   // Clew near boom tip
    0.26,
    7
  );
  const mainsailMesh = addMesh(
    boomGroup,
    'sails',
    mainsailGeo,
    matSailCanvas,
    'Sail_WhiteMainsailCanvas',
    undefined,
    undefined,
    45,
    true
  );

  // 7 Brass Mast Hoops lacing mainsail luff cleanly to the mast!
  for (let h = 0; h < 7; h++) {
    const hy = 0.42 + h * 0.56;
    addMesh(
      rigExportRoot,
      'sails',
      new THREE.TorusGeometry(0.115 - h * 0.005, 0.015, 5, 8),
      matSparBrass,
      `Sail_MastHoop_${h + 1}`,
      [mastX, 1.9 + hy, 0],
      [Math.PI / 2, 0, 0],
      40,
      true
    );
  }

  // 2D. Forward Triangular White Jib Sail (bow stem -> upper mast forestay hound -> clew!)
  const jibGroup = new THREE.Group();
  jibGroup.name = 'Pivot_ForwardJibSail';
  jibGroup.position.set(-3.16, 1.48, 0);
  rigExportRoot.add(jibGroup);

  const jibGeo = createBillowingSailGeometry(
    new THREE.Vector3(0.0, 0.0, 0),     // Tack at bow stem
    new THREE.Vector3(1.94, 3.94, 0),   // Head at mast hound
    new THREE.Vector3(1.74, 0.36, 0),   // Clew aft toward mast
    0.2,
    6
  );
  addMesh(
    jibGroup,
    'sails',
    jibGeo,
    matSailCanvas,
    'Sail_ForwardJibCanvas',
    undefined,
    undefined,
    45,
    true
  );

  // ===========================================================================
  // PART 3: SHROUDS, MAINSHEET PULLEY BLOCK, BOW LANTERN, ANCHOR, ROPE & LIFEBUOY
  // ===========================================================================
  const riggingGroup = new THREE.Group();
  riggingGroup.name = 'Part3_RiggingShroudsAndMarineGear';
  exportRoot.add(riggingGroup);

  // 3A. Forestay & Twin Port/Starboard Wire Shrouds + Iron Chainplate Turnbuckles
  const addStaticCable = (pA: THREE.Vector3, pB: THREE.Vector3, radius: number, name: string, mat: THREE.MeshStandardMaterial) => {
    const mesh = addMesh(
      riggingGroup,
      'rigging',
      new THREE.CylinderGeometry(radius, radius, 1, 5),
      mat,
      name,
      undefined,
      undefined,
      40,
      true
    );
    orientCylinderBetween(mesh, pA, pB);
    return mesh;
  };

  // Forestay from bow stem to mast hound
  addStaticCable(
    new THREE.Vector3(-3.22, 1.48, 0),
    new THREE.Vector3(mastX - 0.05, 5.45, 0),
    0.016,
    'Rigging_ForestayCable',
    matRiggingSteel
  );

  // Twin Shrouds per side (Upper shroud over spreader + Lower shroud) + Deck Chainplates
  for (const side of [1, -1] as const) {
    const tag = side === 1 ? 'Port' : 'Starboard';
    const deckAnchorA = new THREE.Vector3(-1.12, 1.24, side * 1.22);
    const deckAnchorB = new THREE.Vector3(-0.74, 1.22, side * 1.26);
    const spreaderTip = new THREE.Vector3(mastX, 4.35, side * 0.46);
    const mastTop = new THREE.Vector3(mastX, 5.95, side * 0.06);
    const mastMid = new THREE.Vector3(mastX, 4.35, side * 0.08);

    // Gunwale chainplate brackets & turnbuckles
    addMesh(
      riggingGroup,
      'rigging',
      new THREE.BoxGeometry(0.14, 0.14, 0.06),
      matRiggingSteel,
      `Rigging_Chainplate_${tag}_1`,
      [deckAnchorA.x, deckAnchorA.y, deckAnchorA.z]
    );
    addMesh(
      riggingGroup,
      'rigging',
      new THREE.BoxGeometry(0.14, 0.14, 0.06),
      matRiggingSteel,
      `Rigging_Chainplate_${tag}_2`,
      [deckAnchorB.x, deckAnchorB.y, deckAnchorB.z]
    );

    // Upper shroud (deck -> spreader tip -> masthead)
    addStaticCable(deckAnchorA, spreaderTip, 0.016, `Rigging_UpperShroudLower_${tag}`, matRiggingRope);
    addStaticCable(spreaderTip, mastTop, 0.015, `Rigging_UpperShroudTop_${tag}`, matRiggingRope);
    // Lower aft shroud (deck -> mast spreader collar)
    addStaticCable(deckAnchorB, mastMid, 0.015, `Rigging_LowerShroud_${tag}`, matRiggingRope);
  }

  // 3B. Dynamic Mainsheet Pulley Block Tackle & Stern Cleat (Bottom-Right Stern Inset!)
  // Upper wooden/iron double-sheave block attached directly beneath the boom
  const upperBlock = new THREE.Group();
  upperBlock.name = 'Rigging_MainsheetUpperBlock';
  upperBlock.position.set(3.38, -0.14, 0);
  boomGroup.add(upperBlock);

  addMesh(
    upperBlock,
    'rigging',
    new THREE.BoxGeometry(0.12, 0.18, 0.09),
    matBlockWood,
    'Mainsheet_UpperBlockCheeks'
  );
  addMesh(
    upperBlock,
    'rigging',
    new THREE.CylinderGeometry(0.055, 0.055, 0.105, 8),
    matRiggingSteel,
    'Mainsheet_UpperSheave',
    [0, 0, 0],
    [Math.PI / 2, 0, 0]
  );

  // Lower deck mainsheet block + Stern Iron Cleat on aft transom rail!
  const deckSheetPos = new THREE.Vector3(2.44, 1.24, 0.36);
  const deckSheetAnchor = new THREE.Object3D();
  deckSheetAnchor.position.copy(deckSheetPos);
  riggingGroup.add(deckSheetAnchor);

  addMesh(
    riggingGroup,
    'rigging',
    new THREE.BoxGeometry(0.11, 0.15, 0.085),
    matBlockWood,
    'Mainsheet_LowerBlockCheeks',
    [deckSheetPos.x, deckSheetPos.y + 0.05, deckSheetPos.z]
  );
  addMesh(
    riggingGroup,
    'rigging',
    new THREE.BoxGeometry(0.22, 0.06, 0.09),
    matRiggingSteel,
    'Rigging_SternHornCleat',
    [2.78, 1.32, 0.44]
  );

  // Masthead anchor for Topping Lift line
  const mastheadAnchor = new THREE.Object3D();
  mastheadAnchor.position.set(mastX + 0.06, 6.26, 0);
  rigExportRoot.add(mastheadAnchor);

  // Dynamic cylinders updated every frame (zero GC!)
  const mainsheetRopeA = addMesh(
    exportRoot,
    'rigging',
    new THREE.CylinderGeometry(0.016, 0.016, 1, 5),
    matRiggingRope,
    'Mainsheet_TackleCordA',
    undefined,
    undefined,
    40,
    true
  );
  const mainsheetRopeB = addMesh(
    exportRoot,
    'rigging',
    new THREE.CylinderGeometry(0.015, 0.015, 1, 5),
    matRiggingRope,
    'Mainsheet_TackleCordB',
    undefined,
    undefined,
    40,
    true
  );
  const toppingLiftRope = addMesh(
    exportRoot,
    'rigging',
    new THREE.CylinderGeometry(0.013, 0.013, 1, 5),
    matRiggingRope,
    'Rigging_ToppingLiftLine',
    undefined,
    undefined,
    40,
    true
  );

  const updateDynamicRigging = () => {
    exportRoot.updateMatrixWorld(true);
    _invRoot.copy(exportRoot.matrixWorld).invert();

    // Mainsheet tackle strand A & slightly offset strand B (authentic block & tackle!)
    boomSheetAnchor.getWorldPosition(_vA).applyMatrix4(_invRoot);
    deckSheetAnchor.getWorldPosition(_vB).applyMatrix4(_invRoot);
    orientCylinderBetween(mainsheetRopeA, _vA, _vB);

    _vA.x += 0.07;
    _vB.x += 0.05;
    orientCylinderBetween(mainsheetRopeB, _vA, _vB);

    // Topping lift from masthead down to aft boom end
    mastheadAnchor.getWorldPosition(_vA).applyMatrix4(_invRoot);
    boomTipAnchor.getWorldPosition(_vB).applyMatrix4(_invRoot);
    orientCylinderBetween(toppingLiftRope, _vA, _vB);
  };

  // 3C. Glowing Brass Bow Lantern perched on bow foredeck behind stem!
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

  // 3D. Bow Deck Forged Iron Anchor & Coiled Rope Stack (Top View & 3/4 View!)
  const anchorGroup = new THREE.Group();
  anchorGroup.name = 'Rigging_BowIronAnchor';
  anchorGroup.position.set(-2.52, 1.29, -0.06);
  riggingGroup.add(anchorGroup);

  addMesh(anchorGroup, 'rigging', new THREE.BoxGeometry(0.54, 0.055, 0.055), matRiggingSteel, 'Anchor_Shank');
  addMesh(
    anchorGroup,
    'rigging',
    new THREE.CylinderGeometry(0.026, 0.026, 0.42, 6),
    matRiggingSteel,
    'Anchor_StockBar',
    [-0.17, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  addMesh(
    anchorGroup,
    'rigging',
    new THREE.TorusGeometry(0.058, 0.018, 5, 8),
    matRiggingSteel,
    'Anchor_ShackleRing',
    [-0.3, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  for (const side of [1, -1] as const) {
    addMesh(
      anchorGroup,
      'rigging',
      new THREE.BoxGeometry(0.24, 0.048, 0.05),
      matRiggingSteel,
      `Anchor_FlukeArm_${side === 1 ? 'P' : 'S'}`,
      [0.2, 0, side * 0.14],
      [0, side * 0.72, 0]
    );
    addMesh(
      anchorGroup,
      'rigging',
      new THREE.ConeGeometry(0.072, 0.14, 4),
      matRiggingSteel,
      `Anchor_FlukePalm_${side === 1 ? 'P' : 'S'}`,
      [0.09, 0, side * 0.25],
      [0, 0, Math.PI / 2]
    );
  }
  // Sculpted concentric hemp rope coil resting on the bow foredeck
  for (let r = 0; r < 3; r++) {
    addMesh(
      riggingGroup,
      'rigging',
      new THREE.TorusGeometry(0.09 + r * 0.042, 0.022, 5, 10),
      matRiggingRope,
      `Rigging_BowRopeCoil_${r + 1}`,
      [-2.42, 1.28, 0.34],
      [Math.PI / 2, 0, 0],
      40,
      true
    );
  }

  // 3E. Draped Exterior Hemp Rope & Cleats along Port (+Z) Hull Flank
  for (const [idx, cx, cz, cy] of [
    [1, -0.92, 1.32, 1.24],
    [2, 0.44, 1.34, 1.21],
  ] as const) {
    addMesh(
      riggingGroup,
      'rigging',
      new THREE.BoxGeometry(0.18, 0.055, 0.075),
      matRiggingSteel,
      `Rigging_PortGunwaleCleat_${idx}`,
      [cx, cy, cz]
    );
  }
  const sideRopeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 1.22, 1.32),
    new THREE.Vector3(-0.58, 0.94, 1.35),
    new THREE.Vector3(-0.22, 0.80, 1.36),
    new THREE.Vector3(0.14, 0.92, 1.35),
    new THREE.Vector3(0.44, 1.19, 1.34),
  ]);
  addMesh(
    riggingGroup,
    'rigging',
    new THREE.TubeGeometry(sideRopeCurve, 18, 0.036, 6, false),
    matRiggingRope,
    'Rigging_DrapedPortHempRope',
    undefined,
    undefined,
    40,
    true
  );

  // 3F. Red & White Life Preserver Ring on Port (+Z) Aft Flank
  const buoyGroup = new THREE.Group();
  buoyGroup.name = 'Rigging_PortLifebuoy';
  buoyGroup.position.set(1.38, 0.86, 1.27);
  buoyGroup.rotation.set(-0.26, 0.12, 0);
  riggingGroup.add(buoyGroup);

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
  addMesh(
    buoyGroup,
    'rigging',
    new THREE.BoxGeometry(0.09, 0.12, 0.12),
    matRiggingSteel,
    'Lifebuoy_HullBracket',
    [0, 0.27, -0.05]
  );

  // ===========================================================================
  // PART 4: INTERIOR BENCHES, COMPASS PEDESTAL, ROPE WINCH & ROBLOX VEHICLESEAT
  // ===========================================================================
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'Part4_InteriorCockpitCompassAndSeat';
  exportRoot.add(interiorGroup);

  // 4A. Forward Transverse Mast Bench + Port & Starboard Side Seating Benches + Rear Stern Bench
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.56, 0.085, 2.08),
    matBenchWood,
    'Bench_ForwardMastThwart',
    [mastX, 0.76, 0]
  );
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.07, 0.5, 1.92),
    matPedestalWood,
    'Bench_ForwardApron',
    [mastX - 0.24, 0.48, 0]
  );

  // Longitudinal Port & Starboard Cockpit Seating Benches (matching Top View & Cockpit Inset!)
  for (const side of [1, -1] as const) {
    const tag = side === 1 ? 'Port' : 'Starboard';
    addMesh(
      interiorGroup,
      'interior',
      new THREE.BoxGeometry(3.05, 0.085, 0.46),
      matBenchWood,
      `Bench_SideSeat_${tag}`,
      [0.64, 0.74, side * 0.88]
    );
    addMesh(
      interiorGroup,
      'interior',
      new THREE.BoxGeometry(2.96, 0.48, 0.07),
      matPedestalWood,
      `Bench_SideApron_${tag}`,
      [0.64, 0.47, side * 0.68]
    );
  }

  // Rear Stern Bench Deck
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.56, 0.09, 1.9),
    matBenchWood,
    'Bench_SternAftSeat',
    [2.46, 0.76, 0]
  );
  addMesh(
    interiorGroup,
    'interior',
    new THREE.BoxGeometry(0.07, 0.52, 1.78),
    matPedestalWood,
    'Bench_SternFrontPanel',
    [2.2, 0.48, 0]
  );

  // 4B. Center Compass & Dual-Gauge Binnacle Pedestal (Top View & Cockpit Inset!)
  const compassGroup = new THREE.Group();
  compassGroup.name = 'Interior_CompassBinnaclePedestal';
  compassGroup.position.set(0.62, 0.22, 0);
  interiorGroup.add(compassGroup);

  addMesh(
    compassGroup,
    'interior',
    new THREE.BoxGeometry(0.46, 0.72, 0.48),
    matPedestalWood,
    'Compass_PedestalCabinet',
    [0, 0.36, 0]
  );
  addMesh(
    compassGroup,
    'interior',
    new THREE.BoxGeometry(0.5, 0.08, 0.52),
    matBenchWood,
    'Compass_PedestalTopCap',
    [0, 0.74, 0]
  );

  // Top-Mounted Brass Marine Compass Bowl + Compass Rose Card!
  addMesh(
    compassGroup,
    'interior',
    new THREE.CylinderGeometry(0.145, 0.16, 0.08, 12),
    matInteriorBrass,
    'Compass_BrassBowlHousing',
    [0, 0.82, 0]
  );
  addMesh(
    compassGroup,
    'interior',
    new THREE.CylinderGeometry(0.125, 0.125, 0.086, 12),
    matCompassDial,
    'Compass_RoseDialCard',
    [0, 0.825, 0],
    undefined,
    40,
    true
  );

  // Twin Slanted Analog Marine Gauges on aft pedestal face (+X)
  for (const [zOff, gMat, tag] of [
    [0.11, matGaugeLeft, 'WindSpeed'],
    [-0.11, matGaugeRight, 'Heading'],
  ] as const) {
    addMesh(
      compassGroup,
      'interior',
      new THREE.CylinderGeometry(0.074, 0.074, 0.032, 10),
      matInteriorSteel,
      `Binnacle_GaugeBezel_${tag}`,
      [0.24, 0.56, zOff],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      compassGroup,
      'interior',
      new THREE.CylinderGeometry(0.06, 0.06, 0.036, 10),
      gMat,
      `Binnacle_GaugeDial_${tag}`,
      [0.245, 0.56, zOff],
      [0, 0, Math.PI / 2],
      40,
      true
    );
  }

  // 4C. Geared Brass & Steel Rope Winch mounted on Starboard (-Z) Bench (Cockpit Inset & Top View!)
  const ropeWinch = new THREE.Group();
  ropeWinch.name = 'Pivot_MarineRopeWinch';
  ropeWinch.position.set(0.64, 0.79, -0.84);
  interiorGroup.add(ropeWinch);

  addMesh(
    ropeWinch,
    'interior',
    new THREE.CylinderGeometry(0.16, 0.18, 0.06, 10),
    matInteriorSteel,
    'Winch_BaseFlange',
    [0, 0.03, 0]
  );
  addMesh(
    ropeWinch,
    'interior',
    new THREE.CylinderGeometry(0.11, 0.12, 0.24, 10),
    matInteriorBrass,
    'Winch_BrassDrumCore',
    [0, 0.18, 0]
  );
  // 4 Wrapped hemp rope coils around the winch drum
  for (let c = 0; c < 4; c++) {
    addMesh(
      ropeWinch,
      'interior',
      new THREE.TorusGeometry(0.125, 0.022, 5, 10),
      matWinchRope,
      `Winch_WrappedRopeCoil_${c + 1}`,
      [0, 0.095 + c * 0.042, 0],
      [Math.PI / 2, 0, 0],
      40,
      true
    );
  }
  addMesh(
    ropeWinch,
    'interior',
    new THREE.CylinderGeometry(0.155, 0.135, 0.065, 10),
    matInteriorSteel,
    'Winch_TopCrownCap',
    [0, 0.31, 0]
  );
  // Coiled rope tail lying neatly beside the winch on the starboard bench
  for (let r = 0; r < 2; r++) {
    addMesh(
      interiorGroup,
      'interior',
      new THREE.TorusGeometry(0.08 + r * 0.04, 0.02, 5, 9),
      matWinchRope,
      `Winch_BenchTailCoil_${r + 1}`,
      [0.34, 0.8, -0.84],
      [Math.PI / 2, 0, 0],
      40,
      true
    );
  }

  // 4D. Contoured Roblox VehicleSeat (centerline behind compass, next to wooden rudder tiller!)
  const seatGroup = new THREE.Group();
  seatGroup.name = 'Interior_RobloxVehicleSeat';
  seatGroup.position.set(1.48, 0.22, -0.02);
  interiorGroup.add(seatGroup);

  addMesh(
    seatGroup,
    'interior',
    new THREE.CylinderGeometry(0.18, 0.21, 0.06, 8),
    matSeatVinyl,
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
  // PART 5: FRAMED WOODEN "SUPPLIES" EQUIPMENT CRATE (Port Aft Deck — Top & Cockpit Views!)
  // ===========================================================================
  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'Part5_SuppliesEquipmentCrate';
  exportRoot.add(cargoGroup);

  const crateGroup = new THREE.Group();
  crateGroup.name = 'Cargo_SuppliesCrate';
  crateGroup.position.set(1.62, 0.56, 0.72);
  crateGroup.rotation.y = -0.05;
  cargoGroup.add(crateGroup);

  const cSize = 0.64;
  addMesh(
    crateGroup,
    'cargo',
    new THREE.BoxGeometry(cSize - 0.04, cSize - 0.04, cSize - 0.04),
    matCratePanel,
    'Crate_StenciledCore'
  );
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
  addMesh(
    crateGroup,
    'cargo',
    new THREE.BoxGeometry(0.065, 0.7, 0.04),
    matCrateFrame,
    'Crate_DiagonalBrace',
    [0, 0, halfC + 0.015],
    [0, 0, Math.PI / 4]
  );

  // Initial dynamic rigging threading
  updateDynamicRigging();

  // ===========================================================================
  // EXPLODED VIEW REGISTRATION & BLUEPRINT CONNECTOR GUIDE LINES
  // ===========================================================================
  const explodables: SailboatExplodable[] = [];

  const registerExplodable = (
    object: THREE.Object3D,
    partId: SailboatPartId,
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
  registerExplodable(rigExportRoot, 'sails', [0, 1.45, 0], true);
  registerExplodable(riggingGroup, 'rigging', [-0.45, 0.85, 0.55], true);
  registerExplodable(interiorGroup, 'interior', [0.25, 0.95, -0.35], true);
  registerExplodable(cargoGroup, 'cargo', [0.55, 0.95, 0.95], true);

  // Lift sailboat cleanly so the deepest submerged keel fin (y = -0.78) rests right above the studio floor (y = 0.08)!
  exportRoot.position.set(0, 0.86, 0);

  return {
    root,
    exportRoot,
    rigExportRoot,
    pivots: {
      boomGroup,
      mainsailMesh,
      jibGroup,
      rudderAssembly,
      ropeWinch,
      lanternMat: matLanternGlass,
    },
    updateDynamicRigging,
    explodables,
    guideLinesGroup,
    edgeMeshes,
    partMaterials,
    stats: {
      partCount,
      triangleCount,
      seatingCapacity: '4 Players',
      speedRating: '28 SPS',
    },
    dispose: () => {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
